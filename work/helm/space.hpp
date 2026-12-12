#pragma once

// All distances are in board units, velocities in units/s. Headings are
// clockwise from +X. Keep the core freestanding, with no JS math imports.
constexpr float W = 1600, H = 1000, PI = 3.141592654f, INF = 1e8f;
constexpr int MAX_ROCKS = 16, MAX_POINTS = 8, MAX_SHIPS = 108;
constexpr float max(float a, float b) { return a > b ? a : b; }
constexpr float min(float a, float b) { return a < b ? a : b; }
constexpr float clamp(float v, float a, float b) { return max(a, min(v, b)); }
constexpr float sq(float v) { return v * v; }
constexpr float absf(float a) { return a < 0 ? -a : a; }
inline float root(float v) { return __builtin_sqrtf(v); }

struct Vec {
    float x, y;
    Vec operator+(Vec b) const { return {x + b.x, y + b.y}; }
    Vec operator-(Vec b) const { return {x - b.x, y - b.y}; }
    Vec operator*(float n) const { return {x * n, y * n}; }
    Vec right() const { return {-y, x}; }
    float dot(Vec b) const { return x*b.x + y*b.y; }
    float normSq() const { return dot(*this); }
    float length() const { return root(normSq()); }
    Vec unit() const {
        float d = length();
        return d < .0001f ? Vec{1, 0} : *this * (1/d);
    }
    Vec limit(float speed) const {
        return normSq() <= sq(speed) ? *this : unit() * speed;
    }
    // A tick turns at most a fraction of a radian. Use unit vectors for
    // decisions and convert to an angle only when exporting a snapshot.
    Vec turnToward(Vec to, float amount) const {
        float s = amount * (1 - sq(amount)/6);
        float c = 1 - sq(amount)/2 + sq(sq(amount))/24;
        if (dot(to) >= c) return to;
        return (*this * c + right() * (right().dot(to) < 0 ? -s : s)).unit();
    }
    float angle() const {
        float a = absf(x), b = absf(y);
        float v = min(a, b)/max(max(a,b), .00001f);
        float t = v * (PI/4 - (v-1)*(.2447f + .0663f*v));
        if (a < b) t = PI/2 - t;
        if (x < 0) t = PI - t;
        return y < 0 ? -t : t;
    }
};

struct Circle { Vec p; float r; };
struct Route {
    Vec waypoint, destination;
    bool active;
};

struct Space {
    Circle rocks[MAX_ROCKS];
    int count;
    static constexpr int SIDES = 12, MAX_NODES = MAX_ROCKS * SIDES;
    int nodes;
    Vec node[MAX_NODES];
    float cost[MAX_NODES][MAX_NODES];

    bool clear(Vec a, Vec b, float margin) const {
        Vec ab = b-a;
        float denom = max(ab.normSq(), .001f);
        for (int i = 0; i < count; ++i) {
            Vec ac = rocks[i].p-a;
            float t = clamp(ac.dot(ab)/denom, 0, 1);
            if ((ab*t - ac).normSq() < sq(rocks[i].r + margin))
                return false;
        }
        return true;
    }

    static Vec bounds(Vec p, float r) {
        return {clamp(p.x, r, W-r), clamp(p.y, r, H-r)};
    }

    // Keep destinations and hulls in navigable space, even for a tap in
    // the middle of a rock or a formation straddling the edge of the map.
    Vec freePoint(Vec p, float r) const {
        p = bounds(p, r);
        for (int tries = 0; tries < 4; ++tries) {
            bool moved = false;
            for (int i = 0; i < count; ++i) {
                Vec away = p-rocks[i].p;
                float separation = r+rocks[i].r;
                if (away.normSq() < sq(separation)) {
                    p = bounds(rocks[i].p + away.unit() * (separation+.1f), r);
                    moved = true;
                }
            }
            if (!moved) break;
        }
        return p;
    }

    // Build a sparse set of waypoints once. The polygon circumscribes
    // each rock expanded by the largest hull. Reuse visibility for all
    // ships. The common case (unobstructed travel) skips graph search.
    void build(float radius) {
        nodes = 0;
        for (int i = 0; i < count; ++i) {
            Vec axis{1, 0};
            for (int j = 0; j < SIDES; ++j) {
                Vec n = rocks[i].p + axis * ((rocks[i].r + radius + 4) * 1.036f);
                axis = axis * .8660254f + axis.right() * .5f;
                if ((bounds(n, radius)-n).normSq() < .01f && clear(n, n, radius))
                    node[nodes++] = n;
            }
        }
        for (int i = 0; i < nodes; ++i)
            for (int j = 0; j < i; ++j) {
                float d = clear(node[i], node[j], radius)
                    ? (node[i]-node[j]).length() : INF;
                cost[i][j] = cost[j][i] = d;
            }
    }

    // Dijkstra with the straight-line distance to the goal as lower bound.
    // We need just the first waypoint, since commands may move while en route.
    Vec next(Vec p, Vec goal, float r, float minLeg) const {
        float dist[MAX_NODES], remaining[MAX_NODES];
        bool used[MAX_NODES];
        int first[MAX_NODES];
        for (int i = 0; i < nodes; ++i) {
            used[i] = false;
            first[i] = i;
            float d = (p-node[i]).length();
            dist[i] = d > minLeg && clear(p,node[i],r) ? d : INF;
            remaining[i] = (node[i]-goal).length();
        }
        for (;;) {
            int best = -1;
            float shortest = INF;
            for (int i = 0; i < nodes; ++i) {
                float estimate = dist[i] + remaining[i];
                if (!used[i] && estimate < shortest) {
                    shortest = estimate;
                    best = i;
                }
            }
            if (best < 0) return goal;
            if (clear(node[best],goal,r))
                return node[first[best]];
            used[best] = true;
            for (int i = 0; i < nodes; ++i) {
                float d = dist[best] + cost[best][i];
                if (!used[i] && d < dist[i]) {
                    first[i] = first[best];
                    dist[i] = d;
                }
            }
        }
    }

    Vec steer(Vec p, Vec goal, float radius, Route &route, bool detour) const {
        if (!count) return goal;
        float r = radius-.2f;
        if (clear(p,goal,r)) {
            route.active = false;
            return goal;
        }
        // On a stall, look beyond the immediate collision for a visible
        // first leg. Leave normal routing and the final slot unchanged.
        if (detour || !route.active || (route.waypoint-p).normSq() < 16 ||
            (goal-route.destination).normSq() > 1600 || !clear(p,route.waypoint,r))
            route = {next(p,goal,r,detour ? 2*radius+4 : 4), goal, true};
        return route.waypoint;
    }
};
