// Native white-box tests exercise exactly the same translation unit as WASM.
#include <cassert>
#include <cstdio>
#include <cstring>
#include "helm.cpp"

using namespace helm;

static void vessel(int side, float x, float y, bool ai = false, int type = Frigate) {
    spawn(side,type,ai,x,y,side ? -1.f : 1.f,0,16,150,150,65,65,106,12,235,2.1f,1.25f,22,5);
}

static void navigation() {
    reset(40*HZ,0,1);
    addRock(650,500,110);
    addRock(920,420,90);
    vessel(0,180,500);
    vessel(1,1500,950);
    begin();
    selected[0] = 0;
    Ship &u = fleet[0];
    assert(command(1,Move,100,500,-1,Line,0,0) == 1);
    run(1);
    assert(u.facing.x < 1 && u.facing.x > .99f && u.v.normSq() == 0);
    assert(command(1,Move,1400,500,-1,Line,0,0) == 1);
    for (int i = 0; i < 25*HZ && u.order == Move; ++i) {
        run(1);
        assert(space.clear(u.p,u.p,u.r-.01f));
        assert(u.v.length() < u.speed+.01f);
        assert(absf(u.facing.length()-1) < .0001f);
    }
    assert(u.order == Hold && (u.p-Vec{1400,500}).length() < 6);
    assert(command(1,Focus,0,0,0,Line,0,0)==0); // self
    assert(command(1,Escort,0,0,1,Line,0,0)==0); // enemy
    assert(command(1,Focus,0,0,1,Line,0,0)==1);
    assert(u.focus == 1 && u.target == 1);
}

static void simultaneous() {
    reset(30*HZ,0,2);
    vessel(0,730,500);
    vessel(1,870,500);
    begin();
    for (int i = 0; i < 2; ++i) {
        fleet[i].cooldown = 0;
        fleet[i].hp = 4;
        fleet[i].shield = 2;
    }
    assert(run(30) == 1);
    assert(reason == Elimination && winner == -1);
    assert(fleet[0].dealt == 6 && fleet[1].dealt == 6);
    assert(fleet[0].kills == 1 && fleet[1].kills == 1);
    assert(drain() == 6 && drain() == 0);
    assert(run(1) == 0 && trigger(1) == 0);
}

static void protection() {
    reset(30*HZ,0,3);
    addRock(800,500,50);
    vessel(0,690,500);
    vessel(1,910,500);
    begin();
    run(3*HZ);
    assert(!eventCount && fleet[0].shield == 65);
    fleet[0].p = fleet[0].goal = {690,400};
    fleet[1].p = fleet[1].goal = {910,400};
    fleet[0].cooldown = 0;
    fleet[1].facing = {1,0};
    fleet[1].damage = 0;
    run(1);
    assert(fleet[1].shield == 50); // 12 * 1.25 on an exposed rear
    fleet[0].damage = 0;
    run(5*HZ);
    assert(fleet[1].shield == 50);
    run(2*HZ);
    assert(fleet[1].shield > 53 && fleet[1].shield < 54);
}

static void occupation() {
    reset(60*HZ,3*HZ,4);
    addPoint(800,500,100,-1);
    vessel(0,730,500);
    vessel(1,870,500);
    fleet[0].damage = fleet[1].damage = 0;
    begin();
    run(5*HZ);
    assert(points[0].owner == -1 && points[0].influence == 0);
    selected[0] = 1;
    assert(command(1,Move,1260,500,-1,Line,0,0)==1);
    run(6*HZ);
    assert(points[0].owner == 0 && points[0].influence == CAPTURE);
    assert(score[0] > 0 && score[1] == 0);
    run(4*HZ);
    assert(winner == 0 && reason == Control && score[0] == goal);
}

static void evacuation() {
    reset(60*HZ,0,5);
    vessel(0,400,500,false,Scout);
    vessel(1,1400,500);
    begin();
    selected[0] = 0;
    assert(command(1,Retreat,0,0,-1,Line,0,0)==1);
    assert(trigger(1)==1 && trigger(1)==0);
    assert(clockTicks == 0 && fleet[0].active == 5);
    resolve(); // preserves an explicit withdrawal
    assert(winner == 1 && reason == Withdrawal);
    assert(!fleet[0].alive() && fleet[0].escaped && fleet[0].hp == 150);
}

static void previews() {
    reset(HZ*60,0,6);
    addRock(750,500,80);
    vessel(0,160,400);
    vessel(0,200,490);
    vessel(0,180,560);
    vessel(1,1400,500);
    begin();
    selected[0] = 2;
    selected[1] = 0;
    selected[2] = 1;
    assert(trigger(1) == 1);
    const int kinds[] = {Move, AttackMove, Regroup};
    for (int kind : kinds) {
        for (int layout = Line; layout <= Loose; ++layout) {
            UnitView before[4];
            std::memcpy(before,shipsView,sizeof before);
            assert(preview(3,kind,750,500,layout,0,1) == 3);
            assert(!std::memcmp(shipsView,before,sizeof before));
            assert(clockTicks == 0 && eventCount == 1);
            Placement ghosts[3];
            std::memcpy(ghosts,plan,sizeof ghosts);
            assert(command(3,kind,750,500,-1,layout,0,1) == 3);
            for (int i = 0; i < 3; ++i) {
                const Ship &u = fleet[selected[i]];
                assert(ghosts[i].id == u.id && ghosts[i].heading == PI/2);
                assert(ghosts[i].pos.x == u.goal.x && ghosts[i].pos.y == u.goal.y);
                assert(space.clear(u.goal,u.goal,u.r));
            }
        }
    }
}

static void deployment() {
    reset(60*HZ,0,7);
    addRock(200,500,150);
    vessel(0,150,110);
    vessel(0,180,180);
    vessel(0,350,150);
    vessel(1,1470,440);
    begin();
    selected[0] = 0;
    selected[1] = 1;
    assert(command(2,Focus,0,0,3,Line,0,0) == 2);
    UnitView before[4];
    std::memcpy(before,shipsView,sizeof before);
    // All nearby translations of this group touch the same obstacle.
    assert(preview(2,Deploy,200,500,Line,0,0) == 0);
    assert(deploy(2,200,500,Line,0,0) == 0);
    assert(!std::memcmp(shipsView,before,sizeof before));
    assert(fleet[0].focus == 3 && fleet[1].focus == 3);
    assert(preview(2,Deploy,900,0,Wedge,0,1) == 2);
    Placement ghosts[2] = {plan[0],plan[1]};
    assert(deploy(2,900,0,Wedge,0,1) == 2);
    for (int i = 0; i < 2; ++i) {
        const auto &u = fleet[i];
        assert(u.order == Auto && u.focus == -1 && u.target == -1);
        assert(u.p.x == ghosts[i].pos.x && u.p.y == ghosts[i].pos.y);
        assert(u.p.x <= DEPLOY_ZONE && u.p.y >= u.r && u.facing.angle() == ghosts[i].heading);
    }
    assert(!std::memcmp(&shipsView[2],&before[2],2*sizeof(UnitView)));
    selected[0] = 3;
    assert(deploy(1,100,1200,Line,0,0) == 1);
    assert(fleet[3].p.x == W-DEPLOY_ZONE && fleet[3].facing.x == -1);
    assert(clockTicks == 0);
    run(1);
    assert(preview(1,Deploy,1440,120,Line,0,0) == 0);
    assert(deploy(1,1440,120,Line,0,0) == 0);
}

static void delegation() {
    auto prepare = [] {
        reset(60*HZ,0,8);
        vessel(0,500,400);
        vessel(0,550,500);
        vessel(1,1100,500,true);
        begin();
        selected[0] = 0;
        assert(command(1,Retreat,0,0,-1,Line,0,0) == 1);
        selected[0] = 1;
        assert(command(1,Move,800,500,-1,Line,0,0) == 1);
        assert(trigger(1) == 1);
        run(9);
    };
    prepare();
    resolve();
    int finalTick = clockTicks, verdict = winner;
    UnitView saved[3];
    std::memcpy(saved,shipsView,sizeof saved);
    prepare();
    Vec start = fleet[1].p;
    assert(delegate() == 1 && delegate() == 0);
    assert(clockTicks == 9 && !reason && eventCount == 1);
    assert(fleet[0].order == Retreat && fleet[1].order == Auto);
    assert(fleet[1].p.x == start.x && fleet[1].p.y == start.y);
    while (!reason) run(7);
    assert(clockTicks == finalTick && winner == verdict);
    assert(!std::memcmp(saved,shipsView,sizeof saved));
}

static void scenario(unsigned seed) {
    reset(120*HZ,45*HZ,seed);
    addPoint(800,300,100,-1);
    addPoint(800,700,100,-1);
    addRock(700,480,60);
    addRock(930,520,80);
    for (int side = 0; side < 2; ++side)
        for (int i = 0; i < 4; ++i)
            vessel(side,side ? 1450 : 150,350+i*100,true);
    begin();
}

static void replay() {
    int victories[2]{};
    for (unsigned seed = 1; seed <= 32; ++seed) {
        scenario(seed);
        resolve();
        assert(reason && clockTicks <= timeLimit && winner >= -1 && winner <= 1);
        if (winner >= 0) ++victories[winner];
        int finalTick = clockTicks, victorious = winner;
        UnitView saved[8];
        for (int i = 0; i < 8; ++i) saved[i] = shipsView[i];
        scenario(seed);
        while (!reason) { run(7); drain(); }
        assert(clockTicks == finalTick && winner == victorious);
        for (int i = 0; i < 8; ++i) {
            const Ship &u = fleet[i];
            assert(u.hp == saved[i].hp && u.shield == saved[i].shield);
            assert(u.p.x == saved[i].pos.x && u.p.y == saved[i].pos.y);
            assert(u.hp >= 0 && u.hp <= u.maxHp && u.shield >= 0 && u.shield <= u.maxShield);
            assert(u.p.x >= u.r && u.p.x <= W-u.r && u.p.y >= u.r && u.p.y <= H-u.r);
        }
    }
    assert(victories[0] > 0 && victories[1] > 0);
}

int main() {
    navigation();
    simultaneous();
    protection();
    occupation();
    evacuation();
    previews();
    deployment();
    delegation();
    replay();
    std::puts("Native Helm tests passed");
}
