// Helm — deterministic, fixed-step fleet encounters.
// One module instance owns one battle. No heap, imports, timers or callbacks.
#include "space.hpp"

#ifdef __wasm__
#define API(name) extern "C" __attribute__((export_name(#name)))
// Clang may lower value initialization and larger copies to these intrinsics.
extern "C" void *memset(void *dst, int value, unsigned n) {
    auto out = static_cast<unsigned char *>(dst);
    for (unsigned i=0; i<n; ++i) out[i] = (unsigned char)value;
    return dst;
}
extern "C" void *memcpy(void *dst, const void *src, unsigned n) {
    auto out = static_cast<unsigned char *>(dst);
    auto in = static_cast<const unsigned char *>(src);
    for (unsigned i=0; i<n; ++i) out[i] = in[i];
    return dst;
}
#else
#define API(name) extern "C"
#endif

namespace helm {

constexpr int HZ = 30, CAPTURE = HZ*4, EVENTS = 1024;
constexpr float DT = 1.f/HZ, DEPLOY_ZONE = 420;
enum Class { Scout, Frigate, Cruiser, Carrier, Colony };
enum Order { Hold, Move, Focus, Escort, Regroup, Retreat, AttackMove, Auto, Deploy };
enum Formation { Line, Wedge, Column, Loose };
enum EventType { Shot, Hit, Destroy, Ability, Escape, Capture };
enum Reason { Ongoing, Elimination, Withdrawal, Control, Timeout };

struct Ship {
    int id, side, type, rank;
    float r, maxHp, maxShield, speed, damage, range, turn, interval, recharge, duration;
    Vec p, v, facing;
    float hp, shield, cooldown, active, abilityCooldown, sinceHit, screen;
    int order, focus, target, relayWait;
    Vec goal, slot;
    Route route;
    Vec checkpoint;
    int stalledTicks;
    bool escaped, engaged;
    int kills;
    float dealt;

    bool alive() const { return hp > 0 && !escaped; }
    Vec forward() const { return side ? Vec{-1,0} : Vec{1,0}; }
    float thrust() const { return speed * (type == Scout && active > 0 ? 1.85f : 1); }
    float absorb() const {
        if (active > 0 && type == Cruiser) return .3f;
        if (active > 0 && type == Scout) return .5f;
        return 1;
    }
};

struct Point {
    Vec p;
    float r;
    int owner, influence;
};
struct Event {
    float type, source, target, x, y, tx, ty, value, side, time;
};
struct UnitView {
    Vec pos, velocity;
    float heading, hp, shield, order;
    Vec destination;
    float target, focus, alive, escaped, cooldown, abilityCooldown, abilityDuration,
          kills, dealt;
};
struct PointView { float owner, progress; };
struct Placement { float id; Vec pos; float heading; };
static_assert(sizeof(Event) == 10*4 && sizeof(UnitView) == 19*4 && sizeof(PointView) == 2*4);
static_assert(sizeof(Placement) == 4*4);

Space space;
Ship fleet[MAX_SHIPS];
Point points[MAX_POINTS];
int size, beacons, clockTicks, timeLimit, goal, score[2], ranks[2], winner, reason;
float startingHull[2];
unsigned rng;
Event events[EVENTS];
int eventCount;
UnitView shipsView[MAX_SHIPS];
PointView pointsView[MAX_POINTS];
Placement plan[MAX_SHIPS];
int selected[MAX_SHIPS];

API(shipData) UnitView *shipData() { return shipsView; }
API(pointData) PointView *pointData() { return pointsView; }
API(eventData) Event *eventData() { return events; }
API(previewData) Placement *previewData() { return plan; }
API(selection) int *selection() { return selected; }
API(getTime) int getTime() { return clockTicks; }
API(getScore) int getScore(int side) { return score[side]; }
API(getWinner) int getWinner() { return winner; }
API(getReason) int getReason() { return reason; }
API(drain) int drain() {
    int n = eventCount;
    eventCount = 0;
    return n;
}

static void report() {
    for (int i = 0; i < size; ++i) {
        const Ship &u = fleet[i];
        shipsView[i] = {u.p, u.v, u.facing.angle(), u.hp, u.shield, float(u.order),
                        u.goal, float(u.target), float(u.focus), float(u.alive()),
                        float(u.escaped), u.cooldown, u.abilityCooldown, u.active,
                        float(u.kills), u.dealt};
    }
    for (int j = 0; j < beacons; ++j)
        pointsView[j] = {float(points[j].owner), float(points[j].influence)/CAPTURE};
}

static void emit(EventType type, int source, int target, Vec p, Vec end, float value, int side) {
    if (eventCount < EVENTS)
        events[eventCount++] = {float(type), float(source), float(target),
            p.x,p.y, end.x,end.y, value,float(side),float(clockTicks)/HZ};
}

API(reset) void reset(int ticks, int goalTicks, unsigned seed) {
    clockTicks = eventCount = size = beacons = space.count = 0;
    score[0] = score[1] = ranks[0] = ranks[1] = 0;
    startingHull[0] = startingHull[1] = 0;
    winner = -2;
    reason = Ongoing;
    timeLimit = ticks;
    goal = goalTicks;
    rng = seed;
}

API(addRock) void addRock(float x, float y, float r) {
    if (space.count < MAX_ROCKS) space.rocks[space.count++] = {{x,y},r};
}

API(addPoint) void addPoint(float x, float y, float r, int owner) {
    if (beacons < MAX_POINTS)
        points[beacons++] = {{x,y},r,owner,owner < 0 ? 0 : (owner ? -CAPTURE : CAPTURE)};
}

API(spawn) void spawn(int side, int type, int ai, float x, float y, float dx, float dy,
                      float r, float hp, float maxHp, float shield, float maxShield,
                      float speed, float damage, float range, float turn, float interval,
                      float recharge, float duration) {
    if (size >= MAX_SHIPS || side < 0 || side > 1) return;
    Ship &u = fleet[size];
    u = {};
    u.side = side;
    u.type = type;
    u.id = size++;
    u.rank = ranks[side]++;
    u.p = u.goal = space.freePoint({x,y},r);
    u.r = r;
    u.facing = Vec{dx,dy}.unit();
    u.order = ai ? Auto : Hold;
    u.focus = u.target = -1;
    u.hp = hp;
    u.maxHp = maxHp;
    u.shield = shield;
    u.maxShield = maxShield;
    u.speed = speed;
    u.damage = damage;
    u.range = range;
    u.turn = turn;
    u.interval = interval;
    u.recharge = recharge;
    u.duration = duration;
    startingHull[side] += hp;
    // Mix the full seed so even consecutive scenario IDs produce distinct
    // first-contact delays. No random variation after the opening exchange.
    unsigned z = (rng += 0x9e3779b9u);
    z = (z ^ (z >> 16)) * 0x21f0aaadu;
    z = (z ^ (z >> 15)) * 0x735a2d97u;
    u.cooldown = ((z ^ (z >> 15)) & 1023) * (.65f/1024);
}

API(begin) void begin() {
    float widest = 0;
    for (int i = 0; i < size; ++i) widest = max(widest,fleet[i].r);
    space.build(widest);
    report();
}

static bool valid(int id) { return id >= 0 && id < size && fleet[id].alive(); }
static bool activate(Ship &u) {
    if (u.abilityCooldown > 0 || !u.alive()) return false;
    u.abilityCooldown = u.recharge;
    u.active = u.duration;
    emit(Ability,u.id,-1,u.p,u.p,u.duration,u.side);
    return true;
}

API(trigger) int trigger(int n) {
    if (reason) return 0;
    int count = 0;
    for (int i = 0; i < n; ++i)
        if (valid(selected[i]) && activate(fleet[selected[i]])) ++count;
    report();
    return count;
}

static Vec place(int index, int n, int formation) {
    // Build in local coordinates, heading +X. Limit row length so large
    // groups stay usable both near the map edge and in narrow corridors.
    int cols = formation == Loose ? int(root(float(n))+.99f) : 8;
    if (formation == Wedge && n > 64) cols = 10;
    int row = index/cols, col = index%cols;
    int width = n-row*cols < cols ? n-row*cols : cols;
    float lateral = col - .5f*(width-1);
    if (formation == Wedge) return {-.75f*absf(lateral) - row, lateral};
    if (formation == Column) return {-lateral,float(row)};
    if (formation == Loose) return {-1.55f*row,1.55f*lateral};
    return {-float(row), lateral};
}

static void setOrder(Ship &u, int kind, Vec goalPos, Vec slot, int focus) {
    u.order = kind;
    u.screen = 0;
    u.route.active = false;
    u.stalledTicks = 0;
    u.slot = kind == Auto ? Vec{} : slot;
    u.target = -1;
    u.focus = -1;
    if (kind == Retreat) u.goal = {u.side ? W-u.r : u.r, u.p.y};
    else if (kind == Escort || kind == Focus) {
        u.focus = focus;
        u.goal = fleet[focus].p;
        if (kind == Focus) u.target = focus;
    } else if (kind == Auto || kind == Hold) u.goal = u.p;
    else u.goal = goalPos;
}

// Minimize total squared travel with the Hungarian algorithm. Greedily
// swapping ships into the closest free slot can send the last ship all
// the way across an otherwise tidy line. Row/column 0 are sentinels.
static void matchSlots(int n, const int *ids, Vec center, const Vec *slots, int *match) {
    float rowCost[MAX_SHIPS+1]{}, colCost[MAX_SHIPS+1]{};
    int previous[MAX_SHIPS+1];
    for (int row = 1; row <= n; ++row) {
        match[0] = row;
        float delta[MAX_SHIPS+1];
        bool visited[MAX_SHIPS+1]{};
        for (int j = 1; j <= n; ++j) delta[j] = INF;
        int col = 0;
        do {
            visited[col] = true;
            int i = match[col], next = 0;
            float best = INF;
            for (int j = 1; j <= n; ++j) {
                if (visited[j]) continue;
                Vec travel = fleet[ids[j-1]].p-center-slots[i-1];
                float cost = travel.normSq() - rowCost[i] - colCost[j];
                if (cost < delta[j]) {
                    delta[j] = cost;
                    previous[j] = col;
                }
                if (delta[j] < best) { best = delta[j]; next = j; }
            }
            for (int j = 0; j <= n; ++j) {
                if (visited[j]) {
                    rowCost[match[j]] += best;
                    colCost[j] -= best;
                } else delta[j] -= best;
            }
            col = next;
        } while (match[col]);
        do {
            int from = previous[col];
            match[col] = match[from];
            col = from;
        } while (col);
    }
}

// During deployment only, seek a nearby translation that keeps the whole
// formation intact. Never push unselected hulls aside, even for one tick.
static bool deployAt(int count, const int *ids, const bool *moving,
                     const Vec *slots, Vec at, float heading) {
    for (int i = 0; i < count; ++i) {
        const Ship &u = fleet[ids[i]];
        Vec p = Space::bounds(at + slots[i],u.r);
        p.x = u.side ? max(p.x,W-DEPLOY_ZONE) : min(p.x,DEPLOY_ZONE);
        if (!space.clear(p,p,u.r+.01f)) return false;
        for (int j = 0; j < size; ++j) {
            const Ship &other = fleet[j];
            if (!moving[j] && other.alive() &&
                (other.p-p).normSq() < sq(other.r+u.r+3)) return false;
        }
        plan[i] = {float(u.id),p,heading};
    }
    return true;
}

static bool planDeployment(int count, const int *ids, const bool *moving, const Vec *slots,
                           Vec at, Vec low, Vec high, float heading) {
    // A compressed or unusually large formation can overlap itself.
    // Translating cannot solve that, so reject it before searching.
    for (int i = 0; i < count; ++i)
        for (int j = 0; j < i; ++j)
            if ((slots[i]-slots[j]).normSq() < sq(fleet[ids[i]].r+fleet[ids[j]].r+3.01f))
                return false;
    if (deployAt(count,ids,moving,slots,at,heading)) return true;
    for (int distance = 8; distance <= 120; distance += 8) {
        Vec delta = fleet[ids[0]].forward() * -float(distance);
        for (int i = 0; i < 16; ++i) {
            Vec p = at+delta;
            p = {clamp(p.x,low.x,high.x),clamp(p.y,low.y,high.y)};
            if (deployAt(count,ids,moving,slots,p,heading)) return true;
            delta = delta*.92387953f + delta.right()*.38268343f;
        }
    }
    return false;
}

// A projection out of one rock can land in another rock or on a neighbor's
// destination. Reserve the least displaced slots first, then move only the
// blocked ones. The moving fleet may pass through currently occupied space.
static bool slotClear(Vec p, const Ship &u, int n, const int *ids, const int *placed, float pad) {
    if (!space.clear(p,p,u.r+pad)) return false;
    for (int j = 0; j < n; ++j) {
        int i = placed[j];
        if ((p-plan[i].pos).normSq() < sq(u.r+fleet[ids[i]].r+pad)) return false;
    }
    return true;
}

static bool repairPlan(int n, const int *ids, const Vec *slots, Vec at) {
    // Stable insertion order breaks ties without changing ship IDs.
    int order[MAX_SHIPS], placed[MAX_SHIPS], pending[MAX_SHIPS];
    float displacement[MAX_SHIPS];
    for (int i = 0; i < n; ++i) {
        displacement[i] = (plan[i].pos-(at+slots[i])).normSq();
        int j = i;
        while (j && displacement[order[j-1]] > displacement[i]) {
            order[j] = order[j-1];
            --j;
        }
        order[j] = i;
    }
    int kept = 0, count = 0;
    for (int j = 0; j < n; ++j) {
        int i = order[j];
        if (slotClear(plan[i].pos,fleet[ids[i]],kept,ids,placed,0)) placed[kept++] = i;
        else pending[count++] = i;
    }
    // Center the search on the original formation slot.
    // Keep one Hold tolerance of clear space. Prefer shorter travel among
    // candidates on the nearest viable ring. Cap work on impossible maps.
    constexpr int spacing = 8;
    for (int j = 0; j < count; ++j) {
        int i = pending[j];
        const Ship &u = fleet[ids[i]];
        Vec origin = at+slots[i], axis = (u.p-origin).unit();
        bool found = false;
        for (int radius = spacing; radius <= H/2 && !found; radius += spacing) {
            Vec offset = axis*float(radius);
            float best = INF;
            for (int step = 0; step < 16; ++step) {
                Vec p = Space::bounds(origin+offset,u.r);
                float travel = (p-u.p).normSq();
                if (travel < best && slotClear(p,u,kept,ids,placed,spacing)) {
                    best = travel;
                    plan[i].pos = p;
                    found = true;
                }
                offset = offset*.92387953f + offset.right()*.38268343f;
            }
        }
        if (!found) return false;
        placed[kept++] = i;
    }
    return true;
}

// Preview and commit share selection filtering, matching, clamping and
// collision checks. Nothing in the fleet changes until a whole plan is valid.
static int arrange(int n, int kind, float x, float y, int focus,
                   int formation, float dx, float dy, bool commit) {
    if (reason || n < 1 || n > MAX_SHIPS) return 0;
    const bool deploying = kind == Deploy;
    if (deploying && clockTicks != 0) return 0;
    if (!commit && !deploying && kind != Move && kind != AttackMove && kind != Regroup) return 0;
    bool targeted = kind == Focus || kind == Escort;
    if (targeted && !valid(focus)) return 0;
    int ids[MAX_SHIPS];
    bool moving[MAX_SHIPS]{};
    int count = 0, side = -1;
    float largest = 0;
    Vec center{};
    for (int i = 0; i < n; ++i) {
        int id = selected[i];
        if (!valid(id) || moving[id]) continue;
        const Ship &u = fleet[id];
        if (targeted && ((u.side == fleet[focus].side) != (kind == Escort) || id == focus))
            continue;
        if (side < 0) side = u.side;
        if (u.side != side) {
            if (deploying) return 0;
            continue;
        }
        center = center + u.p;
        largest = max(largest,u.r);
        ids[count++] = id;
        moving[id] = true;
    }
    if (!count) return 0;
    if (kind == Hold || kind == Auto || kind == Retreat) {
        for (int i = 0; i < count; ++i)
            setOrder(fleet[ids[i]],kind,{},{},-1);
        report();
        return count;
    }
    center = center * (1.f/count);
    Vec at = targeted ? fleet[focus].p : (x < 0 ? center : Vec{x,y});
    Vec axis{dx,dy};
    if (!deploying && axis.normSq() < .5f) axis = at-center;
    if (axis.normSq() < .5f) axis = fleet[ids[0]].forward();
    axis = axis.unit();
    Vec slots[MAX_SHIPS], offset{};
    for (int i = 0; i < count; ++i) {
        Vec local = place(i,count,formation);
        slots[i] = (axis*local.x + axis.right()*local.y) * (2*largest+16);
        offset = offset + slots[i];
    }
    offset = offset * (1.f/count);
    // Shift the formation as one when a destination overlaps a map edge.
    Vec lo{W,H}, hi{-W,-H};
    for (int i = 0; i < count; ++i) {
        Vec v = slots[i] - offset;
        slots[i] = v;
        lo = {min(lo.x,v.x),min(lo.y,v.y)};
        hi = {max(hi.x,v.x),max(hi.y,v.y)};
    }
    // A very large group at a diagonal can be wider than the board.
    // Compress its spacing uniformly so edge slots stay distinct.
    float left = deploying && side ? W-DEPLOY_ZONE : largest;
    float right = deploying && !side ? DEPLOY_ZONE : W-largest;
    float fit = min(1,min((deploying ? right-left : W-2*largest)/max(1,hi.x-lo.x),
                          (H-2*largest)/max(1,hi.y-lo.y)));
    if (fit < 1) {
        for (int i = 0; i < count; ++i) slots[i] = slots[i]*fit;
        lo = lo*fit;
        hi = hi*fit;
    }
    const Vec low{left-lo.x,largest-lo.y}, high{right-hi.x,H-largest-hi.y};
    at = {clamp(at.x,low.x,high.x),clamp(at.y,low.y,high.y)};
    int match[MAX_SHIPS+1]{};
    matchSlots(count,ids,center,slots,match);
    Vec assigned[MAX_SHIPS];
    for (int i = 0; i < count; ++i) assigned[i] = slots[match[i+1]-1];
    float heading = axis.angle();
    if (deploying) {
        if (!planDeployment(count,ids,moving,assigned,at,low,high,heading)) return 0;
    } else if (!targeted) {
        for (int i = 0; i < count; ++i)
            plan[i] = {float(ids[i]),space.freePoint(at+assigned[i],fleet[ids[i]].r),heading};
        if (!repairPlan(count,ids,assigned,at)) return 0;
    }
    if (!commit) return count;
    for (int i = 0; i < count; ++i) {
        Ship &u = fleet[ids[i]];
        if (deploying) {
            u.p = plan[i].pos;
            u.facing = axis;
            u.v = {};
            setOrder(u,Auto,u.p,{},-1);
        } else setOrder(u,kind,targeted ? at : plan[i].pos,assigned[i],focus);
    }
    report();
    return count;
}

API(command) int command(int n, int kind, float x, float y, int focus,
                         int formation, float dx, float dy) {
    return arrange(n,kind,x,y,focus,formation,dx,dy,true);
}

API(preview) int preview(int n, int kind, float x, float y, int formation, float dx, float dy) {
    return arrange(n,kind,x,y,-1,formation,dx,dy,false);
}

API(deploy) int deploy(int n, float x, float y, int formation, float dx, float dy) {
    return arrange(n,Deploy,x,y,-1,formation,dx,dy,true);
}

static bool canShoot(const Ship &u, const Ship &v) {
    Vec delta = v.p - u.p;
    if (delta.normSq() > sq(u.range)) return false;
    // Carriers and colony craft can aim in any direction. Frigates and
    // cruisers need time to bring a crossing opponent back into their arc.
    float arc = u.type == Cruiser ? .26f : u.type == Frigate ? 0.f :
                u.type == Scout ? -.5f : -1.01f;
    return u.facing.dot(delta.unit()) >= arc && space.clear(u.p,v.p,0);
}

static int chooseTarget(const Ship &u, bool inArc) {
    int best = -1;
    float lowest = INF;
    for (int j = 0; j < size; ++j) {
        const Ship &v = fleet[j];
        if (u.side == v.side || !v.alive()) continue;
        if (inArc && !canShoot(u,v)) continue;
        float cost = (v.p-u.p).normSq();
        if (!inArc && cost < sq(u.range+40) && !space.clear(u.p,v.p,0)) cost *= 3;
        cost *= .65f + .35f*v.hp/v.maxHp;
        if (j == u.target) cost *= .8f; // avoid switching every tick
        if (cost < lowest) { best = j; lowest = cost; }
    }
    return best;
}

static bool needsSupport(const Ship &u) {
    for (int i = 0; i < size; ++i) {
        const Ship &v = fleet[i];
        if (u.side != v.side || !v.alive() || (u.p-v.p).normSq() > sq(200)) continue;
        if (u.type == Carrier && v.shield < .6f*v.maxShield) return true;
        if (u.type == Colony && v.hp < .82f*v.maxHp) return true;
    }
    return false;
}

static void manageAbility(Ship &u, float distance) {
    if (u.abilityCooldown > 0) return;
    bool use = false;
    switch (u.type) {
        case Scout: use = distance > u.range && distance < 550; break;
        case Frigate: use = valid(u.target) && canShoot(u,fleet[u.target]); break;
        case Cruiser: use = u.sinceHit < .5f && u.shield < u.maxShield*.5f; break;
        case Colony: case Carrier: use = needsSupport(u); break;
    }
    if (use) activate(u);
}

static void support(const Ship &u) {
    if (u.active <= 0 || (u.type != Carrier && u.type != Colony)) return;
    for (int i = 0; i < size; ++i) {
        Ship &v = fleet[i];
        if (u.side != v.side || !v.alive() || (u.p-v.p).normSq() > sq(200)) continue;
        if (u.type == Carrier) v.shield = min(v.maxShield,v.shield+DT*10);
        else v.hp = min(v.maxHp,v.hp+DT*5);
    }
}

// Scouts prefer the nearest unsecured beacon. Heavier ships divide lanes
// by rank to spread the fleet, while every fourth ship hunts instead.
static int objective(const Ship &u) {
    if (!beacons || u.rank%4 == 3) return -1;
    int closest = -1;
    float distance = INF;
    for (int offset = 0; offset < beacons; ++offset) {
        int i = (u.rank + offset) % beacons;
        const Point &point = points[i];
        if (point.owner == u.side && point.influence == (u.side ? -CAPTURE : CAPTURE)) continue;
        if (u.type != Scout) return i;
        float d = (point.p-u.p).normSq();
        if (d < distance) { closest = i; distance = d; }
    }
    return closest;
}

// A damaged scout can break contact behind a heavier ally. It stays on
// the field, turning back after a short recovery even if shields are low.
static bool takeCover(Ship &u, const Ship &enemy) {
    if (u.type != Scout) return false;
    u.screen = max(0,u.screen-DT);
    bool vulnerable = u.maxShield > 0 ? u.shield <= .25f*u.maxShield : u.hp < .5f*u.maxHp;
    if (!u.screen && (u.sinceHit >= .25f || !vulnerable)) return false;
    int ally = -1;
    float best = INF;
    for (int i = 0; i < size; ++i) {
        const Ship &v = fleet[i];
        if (!v.alive() || v.side != u.side || v.type == Scout || v.order == Retreat) continue;
        float distance = (v.p-u.p).normSq();
        if (distance < best) { ally = i; best = distance; }
    }
    if (ally < 0 || best > sq(300)) { u.screen = 0; return false; }
    if (!u.screen) u.screen = 8;
    Vec anchor = fleet[ally].p;
    Vec away = (anchor-enemy.p).unit();
    u.goal = space.freePoint(anchor + away * 120, u.r);
    return true;
}

static void decide(Ship &u) {
    int previousWait = u.relayWait;
    u.relayWait = 0;
    if ((u.order == Focus || u.order == Escort) && !valid(u.focus))
        setOrder(u,Auto,u.p,{},-1);
    u.target = u.order == Focus ? u.focus : chooseTarget(u,false);
    if (u.order == Hold || u.order == Move || u.order == Regroup || u.order == Retreat)
        return;
    if (u.order == Escort) {
        const Ship &lead = fleet[u.focus];
        u.goal = space.freePoint(lead.p - lead.facing * (lead.r+u.r+30) + u.slot, u.r);
        return;
    }
    if (!valid(u.target)) return;
    const Ship &enemy = fleet[u.target];
    if (u.order == Auto) {
        manageAbility(u,(enemy.p-u.p).length());
        if (takeCover(u,enemy)) return;
        int beacon = objective(u);
        if (beacon >= 0) {
            const Point &point = points[beacon];
            u.goal = point.p;
            if ((u.p-point.p).normSq() < sq(point.r*.76f)) {
                // Close inside the relay if its far side stays out of reach
                // for a full capture interval. Any shot resets this wait.
                if ((enemy.p-u.p).normSq() > sq(u.range) &&
                    (enemy.p-point.p).normSq() <= sq(point.r))
                    u.relayWait = previousWait + 1;
                if (u.relayWait < CAPTURE) u.goal = u.p;
            }
            return;
        }
    }
    if (u.order != AttackMove)
        u.goal = space.freePoint(enemy.p + u.slot.limit(u.range*.55f),u.r);
}

// Hull separation can push a ship past a route node. Two ships trying to
// return to that same node can oppose each other indefinitely. Measure
// actual movement, since the engines may still show full thrust.
static bool needsDetour(Ship &u, bool sail) {
    bool manual = u.order == Move || u.order == Regroup ||
                  u.order == AttackMove || u.order == Retreat;
    if (!sail || !manual || !u.route.active || u.v.normSq() <= sq(4)) {
        u.stalledTicks = 0;
        return false;
    }
    if (!u.stalledTicks || (u.p-u.checkpoint).normSq() > sq(2)) {
        u.checkpoint = u.p;
        u.stalledTicks = 0;
    }
    if (++u.stalledTicks < HZ) return false;
    u.stalledTicks = 0;
    return true;
}

static void steer(Ship &u) {
    Vec aim = u.facing, goalPos = u.goal;
    bool contact = false;
    if (valid(u.target)) {
        const Ship &v = fleet[u.target];
        aim = (v.p-u.p).unit();
        contact = (u.p-v.p).normSq() <= sq(u.range*.91f) && space.clear(u.p,v.p,0);
    }
    if ((u.order == Move || u.order == Regroup || u.order == AttackMove) &&
        (goalPos-u.p).normSq() < sq(5)) u.order = Hold;

    bool engage = u.order == Focus || u.order == AttackMove ||
                  (u.order == Auto && !u.screen && objective(u) < 0);
    bool sail = u.speed > 0 && !(engage && contact) &&
                (goalPos-u.p).normSq() > sq(u.order == Hold ? 8 : 2);
    float speed = u.thrust(), desired = 0;
    bool detour = needsDetour(u,sail);
    if (sail) {
        Vec next = space.steer(u.p,goalPos,u.r,u.route,detour);
        aim = (next-u.p).unit();
        desired = min(speed, (next-u.p).length()*3);
    }
    float turn = u.turn * (u.active > 0 && u.type == Scout ? 1.5f : 1);
    u.facing = u.facing.turnToward(aim,turn*DT);
    // Thrust fades during turns. Lateral velocity takes time to dissipate.
    Vec drive = u.facing * (desired * max(0,u.facing.dot(aim)));
    u.v = u.v + (drive-u.v).limit(speed*3.5f*DT);
    if (u.v.normSq() < .01f) u.v = {};
}

static void integrate(Ship &u) {
    u.p = space.freePoint(u.p + u.v*DT,u.r);
    if (u.order == Retreat && (u.side ? W-u.p.x : u.p.x) <= u.r+4) {
        u.escaped = true;
        u.v = {};
        emit(Escape,u.id,-1,u.p,u.p,0,u.side);
    }
}

static void separate() {
    for (int i = 0; i < size; ++i) {
        Ship &u = fleet[i];
        if (!u.alive()) continue;
        for (int j = 0; j < i; ++j) {
            Ship &v = fleet[j];
            if (!v.alive() || (u.speed == 0 && v.speed == 0)) continue;
            float separation = u.r+v.r+3;
            Vec delta = u.p-v.p;
            if (delta.normSq() >= sq(separation)) continue;
            float nudge = u.speed == 0 ? 0 : v.speed == 0 ? 1 : v.maxHp/(u.maxHp+v.maxHp);
            Vec shift = delta.unit() * (separation-delta.length());
            u.p = space.freePoint(u.p + shift*nudge,u.r);
            v.p = space.freePoint(v.p - shift*(1-nudge),v.r);
        }
    }
}

// Accumulate a complete volley before removing any units. This lets
// simultaneous final hits produce a draw regardless of spawn order.
static void exchange() {
    float incoming[MAX_SHIPS] = {}, strongest[MAX_SHIPS] = {};
    int attacker[MAX_SHIPS];
    struct Pulse { int from, to; float amount; };
    Pulse pulses[MAX_SHIPS];
    int count = 0;
    for (int i = 0; i < size; ++i) {
        Ship &u = fleet[i];
        if (!u.alive() || u.damage <= 0 || (u.engaged && u.cooldown > 0)) continue;
        int id = u.target;
        if (!valid(id) || !canShoot(u,fleet[id])) id = chooseTarget(u,true);
        if (id < 0) continue;
        u.engaged = true;
        if (u.cooldown > 0) continue;
        const Ship &v = fleet[id];
        bool rear = v.facing.dot((u.p-v.p).unit()) < -.5f;
        float amount = u.damage * (rear ? 1.25f : 1) * v.absorb();
        incoming[id] += amount;
        if (amount > strongest[id]) { strongest[id] = amount; attacker[id] = i; }
        u.cooldown = u.interval;
        u.relayWait = 0;
        pulses[count++] = {i,id,amount};
    }
    for (int i = 0; i < count; ++i) {
        const auto &pulse = pulses[i];
        Ship &u = fleet[pulse.from];
        const Ship &v = fleet[pulse.to];
        // Split overkill proportionally so reports only count lost shields and hull.
        float dealt = pulse.amount * min(1,(v.hp+v.shield)/incoming[v.id]);
        u.dealt += dealt;
        emit(Shot,u.id,v.id,u.p,v.p,dealt,u.side);
        emit(Hit,u.id,v.id,v.p,v.p,dealt,u.side);
    }
    for (int i = 0; i < size; ++i) {
        if (incoming[i] <= 0) continue;
        Ship &u = fleet[i];
        u.sinceHit = 0;
        u.hp = max(0,u.hp-max(0,incoming[i]-u.shield));
        u.shield = max(0,u.shield-incoming[i]);
        if (u.hp > 0) continue;
        u.v = {};
        ++fleet[attacker[i]].kills;
        emit(Destroy,attacker[i],i,u.p,u.p,0,u.side);
    }
}

static void capture() {
    for (int j = 0; j < beacons; ++j) {
        Point &b = points[j];
        int present = 0;
        for (int i = 0; i < size; ++i) {
            const Ship &u = fleet[i];
            if (u.alive() && (u.p-b.p).normSq() <= sq(b.r)) present |= 1 << u.side;
        }
        if (present == 1 && b.influence < CAPTURE) ++b.influence;
        if (present == 2 && b.influence > -CAPTURE) --b.influence;
        if (b.influence == 0) b.owner = -1;
        if (b.owner < 0 && (b.influence == CAPTURE || b.influence == -CAPTURE)) {
            b.owner = b.influence > 0 ? 0 : 1;
            emit(Capture,-1,j,b.p,b.p,0,b.owner);
        }
        if (b.owner >= 0 && (present == 0 || present == (1 << b.owner))) ++score[b.owner];
    }
}

static void outcome() {
    float hull[2]{};
    bool escaped[2]{};
    for (int i = 0; i < size; ++i) {
        const Ship &u = fleet[i];
        if (u.alive()) hull[u.side] += u.hp;
        if (u.escaped) escaped[u.side] = true;
    }
    if (!hull[0] || !hull[1]) {
        winner = hull[0] ? 0 : hull[1] ? 1 : -1;
        reason = (!hull[0] && escaped[0]) || (!hull[1] && escaped[1]) ? Withdrawal : Elimination;
        return;
    }
    if (goal > 0 && (score[0] >= goal || score[1] >= goal)) reason = Control;
    else if (clockTicks >= timeLimit) reason = Timeout;
    if (!reason) return;
    float lead = float(score[0]-score[1]);
    if (!lead) lead = hull[0]/startingHull[0] - hull[1]/startingHull[1];
    winner = lead > .00001f ? 0 : lead < -.00001f ? 1 : -1;
}

static float decay(float value, float rate = 1) {
    float remaining = value-rate*DT;
    return remaining < .0002f ? 0 : remaining;
}

static void tick() {
    ++clockTicks;
    for (int i = 0; i < size; ++i) {
        Ship &u = fleet[i];
        if (!u.alive()) continue;
        if (u.engaged)
            u.cooldown = decay(u.cooldown, u.type == Frigate && u.active > 0 ? 2 : 1);
        u.abilityCooldown = decay(u.abilityCooldown);
        u.sinceHit += DT;
        if (u.sinceHit >= 6) u.shield = min(u.maxShield,u.shield + u.maxShield*.05f*DT);
        decide(u);
    }
    for (int i = 0; i < size; ++i) if (fleet[i].alive()) support(fleet[i]);
    // Every helm sees positions from the same instant, independent of ID.
    for (int i = 0; i < size; ++i) if (fleet[i].alive()) steer(fleet[i]);
    for (int i = 0; i < size; ++i) if (fleet[i].alive()) integrate(fleet[i]);
    separate();
    exchange();
    for (int i = 0; i < size; ++i) fleet[i].active = decay(fleet[i].active);
    capture();
    outcome();
}

API(run) int run(int ticks) {
    int start = clockTicks;
    while (ticks-- > 0 && !reason) tick();
    report();
    return clockTicks-start;
}

API(delegate) int delegate() {
    if (reason) return 0;
    int changed = 0;
    for (int i = 0; i < size; ++i) {
        Ship &u = fleet[i];
        if (u.alive() && u.order != Retreat && u.order != Auto) {
            setOrder(u,Auto,u.p,{},-1);
            ++changed;
        }
    }
    if (changed) report();
    return changed;
}

API(resolve) void resolve() {
    if (reason) return;
    delegate();
    run(timeLimit-clockTicks);
    eventCount = 0;
}

} // namespace helm
