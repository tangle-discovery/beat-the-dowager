// The third player: the second player with one new idea, written by a fresh agent that was given only this pack. She can be hurt while she climbs out of the floor, about three seconds, three times a fight.
// The second player waits until she is up. This one opens fire as soon as her face clears the floor. Marked NEW below.
// From the second player: look at every attack that is already on its way, try some 300 short walks and jumps in its head,
// and take the one that should cost the least health. Shoot whatever is loaded; hammer her hand when it sticks.
const TAU = Math.PI * 2, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const HURT = .598;                                   // what a blow costs on Journeyman in this level, against its full strength
const GUNKEY = { kestrel: '1', saggar: '2', tuyere: '3', jigger: '4' };
const LIKED = ['second', 'bone', 'gold', 'feet', 'hands', 'hot', 'mag', 'slow', 'arm', 'cold', 'ring', 'plate'];
// Things to walk round: seven low walls and the jars behind them. They are in plain sight and never move.
const WALLS = Array.from({ length: 7 }, (_, i) => { const a = Math.PI / 2 + (i + .22) / 7 * TAU; return [[Math.cos(a) * 21, Math.sin(a) * 21, 1.5], [Math.cos(a) * 23.5, Math.sin(a) * 23.5, 1]]; }).flat();
const WALKS = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];   // right, back
const JUMPS = [-1, 0, .2, .4], DT = .05, STEPS = 32;

export default function player() {
  let lastWalk = 0, coldAt = -99, jumped = -9, slow = 0, tick = 0;

  // Every danger as a function: (seconds from now, x, z, height) -> health lost in this twentieth of a second.
  function dangers(v) {
    const list = [], b = v.boss, me = v.me;
    for (const f of v.fires) list.push((t, x, z, y) => f.left - t > .2 && y < .8 && Math.hypot(x - f.x, z - f.z) < f.radius * .9 + .25 ? 17 * HURT * DT : 0);
    for (const s of v.shots) { const T = (s.vy + Math.sqrt(Math.max(0, s.vy * s.vy + 2 * s.gravity * s.y))) / s.gravity, X = s.x + s.vx * T, Z = s.z + s.vz * T;
      list.push((t, x, z, y) => { const d = Math.hypot(x - X, z - Z); if (t >= T && t < T + DT) return d < 2.9 ? 16 * HURT * clamp(1.35 - d / 2.9, .2, 1) : 0; return t > T + .1 && y < .8 && d < 1.8 ? 17 * HURT * DT : 0; }); }
    const ring = (X, Z, r0, from, max) => list.push((t, x, z, y) => { if (t < from) return 0; const r = r0 + 13 * (t - from); if (r > max) return 0; return Math.abs(Math.hypot(x - X, z - Z) - r) < .7 + .33 && y < .5 ? 15 * HURT * .55 : 0; });
    for (const r of v.shockRings) ring(r.x, r.z, r.radius, 0, r.max);
    if (b) {
      const quick = 1 + b.facesGone * .28;
      if (b.landing) { const T = 1.1 / quick - b.since, { x: X, z: Z } = b.landing; list.push((t, x, z) => { if (t < T || t >= T + DT) return 0; const d = Math.hypot(x - X, z - Z); return d < 3.5 ? 30 * HURT * clamp(1.35 - d / 3.5, .25, 1) : 0; }); ring(X, Z, 1, Math.max(0, T), 15); }
      for (const w of b.floorAboutToBurn) { const T = 1.7 - w.since; list.push((t, x, z, y) => { const r = Math.hypot(x, z); if (r < 8.6) return 0; const off = Math.abs(wrap(w.angle - Math.atan2(x, z))); if (t >= T && t < T + DT) return off < .36 && y < 1.02 && r > 8.9 ? 24 * HURT : 0; return t > T + .1 && t < T + 3.4 && y < .8 && off < .28 + 1.9 / r ? 17 * HURT * DT : 0; }); }
      if (b.sweep) list.push((t, x, z, y) => { const s = b.since + t; if (s < .6 || s > 1.4) return 0; const a = b.sweep.from + (b.sweep.to - b.sweep.from) * (s - .6) / .8; return Math.abs(wrap(a - Math.atan2(x, z))) < .16 + .09 && y < .95 ? 24 * HURT * .4 : 0; });
      if (b.doing === 'beam') { let yaw = b.facing; const line = []; for (let i = 0; i <= STEPS; i++) { const s = b.since + i * DT; if (s > .9 && s < 3.3) yaw += wrap(Math.atan2(me.x, me.z) - yaw) * DT * .4 + DT * .62; line.push(s > .85 && s < 3.35 ? yaw : null); }
        const f = b.face; list.push((t, x, z, y) => { const a = line[Math.min(STEPS, Math.round(t / DT))]; if (a === null) return 0; const dx = Math.sin(a) * 17 - f.x, dy = .9 - f.y, dz = Math.cos(a) * 17 - f.z, l = Math.hypot(dx, dy, dz), ux = dx / l, uy = dy / l, uz = dz / l, wx = x - f.x, wy = y + 1.64 - f.y, wz = z - f.z, al = wx * ux + wy * uy + wz * uz; if (al < 0 || al > -f.y / uy + .5) return 0; return Math.hypot(wx - ux * al, wy - uy * al, wz - uz * al) < 1.25 ? 44 * HURT * DT * 1.3 : 0; }); }
    }
    for (const e of v.others) {
      if (e.kind === 'dancer') { const quickly = e.doing === 'rush' || e.doing === 'strike'; list.push((t, x, z) => { const d = Math.hypot(x - e.x, z - e.z); return d < (quickly ? 3 : 2.4) ? .35 : 0; }); }
      if (e.kind === 'unfired') list.push((t, x, z) => { const d = Math.hypot(x - e.x, z - e.z); return d < 5 ? (5 - d) * .25 : 0; });
      if (e.kind === 'crucible') list.push((t, x, z) => { const d = Math.hypot(x - e.x, z - e.z); return d < 4.6 ? (4.6 - d) * .3 : 0; });
    }
    return list;
  }

  // Try each walk, changed once after .45 s, with and without a jump. Return the first step of the best one.
  function plan(v, goal, facing) {
    const me = v.me, list = dangers(v), solid = [...v.pillars.filter(p => p.standing).map(p => [p.x, p.z, 1.42]), ...WALLS]; let best = null;
    const top = v.upgrades.includes('feet') ? 6 : 5.2;
    for (let i = 0; i < WALKS.length; i++) for (let j = 0; j < WALKS.length; j++) for (const J of JUMPS) {
      if (J >= 0 && !me.onFloor && J < .2) continue; if (!list.length && (J >= 0 || i !== j)) continue;
      let x = me.x, z = me.z, y = Math.max(0, me.y), vx = me.vx, vz = me.vz, vy = me.vy, air = !me.onFloor, cost = i === lastWalk ? 0 : .12, up = false; if (J >= 0) cost += .15;
      for (let k = 0; k < STEPS && (!best || cost < best.cost); k++) {
        const t = k * DT, w = WALKS[t < .45 ? i : j], yaw = facing ? Math.atan2(x - facing.x, z - facing.z) : me.yaw, c = Math.cos(yaw), s = Math.sin(yaw), l = Math.hypot(...w) || 1, wx = (w[0] * c + w[1] * s) / l * top, wz = (-w[0] * s + w[1] * c) / l * top, a = 1 - Math.exp(-(air ? 2.4 : 12) * DT);
        vx += (wx - vx) * a; vz += (wz - vz) * a; if (!up && J >= 0 && t >= J && !air) { vy = 6.6; air = true; up = true; }
        if (air) { y += vy * DT - 8.75 * DT * DT; vy -= 17.5 * DT; if (y <= 0) { y = 0; vy = 0; air = false; } }
        const nx = x + vx * DT, nz = z + vz * DT, r = Math.hypot(nx, nz); let hit = r > 26; for (const o of solid) if (Math.hypot(nx - o[0], nz - o[1]) < o[2] && Math.hypot(nx - o[0], nz - o[1]) < Math.hypot(x - o[0], z - o[1])) hit = true;
        if (hit) { vx *= .3; vz *= .3; cost += .02; } else { x = nx; z = nz; } if (r < 9.1) cost += (9.1 - r) * .8 + .15;
        for (const f of list) cost += f(t, x, z, y);
      }
      if (goal) cost += goal.pull * Math.hypot(x - goal.x, z - goal.z); else { const r = Math.hypot(x, z); cost += .22 * Math.abs(r - 11.6); }
      if (!best || cost < best.cost) best = { cost, i, jump: J === 0 };
    }
    return best ?? { i: 0, jump: false };
  }

  return v => {
    tick++; const me = v.me, b = v.boss, keys = [];
    if (v.choice) { let n = 0; for (const k of LIKED) { const i = v.choice.indexOf(k); if (i >= 0) { n = i; break; } } return { keys: tick % 3 === 0 ? [String(n + 1)] : [] }; }
    if (me.dead) { coldAt = -99; return {}; }
    const dist = p => Math.hypot(p.x - me.eye.x, p.y - me.eye.y, p.z - me.eye.z), climbing = b?.doing === 'rise' && !b.shielded && b.face.clear && b.face.y > .5,   // NEW
      open = b && !b.underTheFloor && (b.doing !== 'rise' || climbing) && b.doing !== 'dying' && b.doing !== 'sink';

    // What to shoot
    let target = null, kind = null; const crowd = v.others.filter(e => e.clear && e.doing !== 'posed');
    if (crowd.length) { const worth = e => dist(e) * (e.ringing ? .5 : 1) + (e.kind === 'dancer' && (e.doing === 'rush' || e.doing === 'strike') ? -12 : 0) + (e.kind === 'swallow' ? (e.doing === 'dive' ? -8 : -2) : 0) + (e.kind === 'mender' ? -6 : 0) + (e.kind === 'unfired' ? 6 : 0) + (e.kind === 'crucible' ? 3 : 0); target = crowd.sort((p, q) => worth(p) - worth(q))[0]; kind = target.kind; }
    if (open && (!target || dist(target) > 14)) { target = b.face.clear || !b.heart.clear ? b.face : b.heart; kind = 'boss'; }
    if (b?.stuckHand && b.stuckHand.clear && dist(b.stuckHand) < 14 && b.doing !== 'dying') { target = b.stuckHand; kind = 'hand'; }

    // Where to be
    let goal = null; const jar = v.pickups.find(p => p.kind === 'glaze' && p.there), gold = v.pickups.filter(p => p.kind === 'glim' && p.there).sort((p, q) => Math.hypot(p.x - me.x, p.z - me.z) - Math.hypot(q.x - me.x, q.z - me.z))[0], quiet = !b || !open;
    if (jar && v.time < 6) goal = { ...jar, pull: 1 };
    else if (kind === 'hand') goal = { ...b.stuckHand, pull: dist(b.stuckHand) > 6 ? .8 : 0 };
    else if (gold && (me.health < 45 || quiet && me.health < 80)) goal = { ...gold, pull: me.health < 45 ? .5 : .3 };
    else if (quiet) { const low = v.pickups.filter(p => p.there && (p.kind === 'quench' && v.flasks < 3 || p.kind === 'ammo' && v.guns.kestrel.spare < 100)).sort((p, q) => Math.hypot(p.x - me.x, p.z - me.z) - Math.hypot(q.x - me.x, q.z - me.z))[0]; if (low) goal = { ...low, pull: .25 }; }
    const { i, jump } = plan(v, goal, kind === 'boss' ? { x: 0, z: 0 } : null); lastWalk = i; const w = WALKS[i];
    if (w[0] > 0) keys.push('d'); if (w[0] < 0) keys.push('a'); if (w[1] > 0) keys.push('s'); if (w[1] < 0) keys.push('w');
    if (jump && v.time - jumped > .3) { keys.push('space'); jumped = v.time; }
    if (i && Math.hypot(me.vx, me.vz) < 1) { if (++slow > 10) { keys.push('space'); if (slow > 14) slow = 0; } } else slow = 0;

    // Guns: empty one after another while she is up, reload when nothing is in sight
    const loaded = k => v.guns[k]?.loaded > 0, has = k => v.guns[k] && v.guns[k].loaded + v.guns[k].spare > 0; let gun = v.gun.name;
    if (kind === 'boss' || kind === 'hand') { if (!loaded(gun) || gun === 'saggar') gun = ['jigger', 'kestrel', 'tuyere'].find(loaded) ?? ['kestrel', 'tuyere', 'jigger'].find(has) ?? 'saggar'; }
    else if (target) { const d = dist(target); gun = d < 7.5 && !target.wet && has('saggar') && kind !== 'mender' && (loaded('saggar') || !loaded('kestrel')) ? 'saggar' : kind === 'unfired' && loaded('tuyere') ? 'tuyere' : loaded('kestrel') || !loaded('jigger') ? 'kestrel' : 'jigger'; if (!has(gun)) gun = Object.keys(v.guns).find(has) ?? gun; }
    else { const empty = ['kestrel', 'jigger', 'tuyere', 'saggar'].find(k => v.guns[k].spare > 0 && v.guns[k].loaded < { kestrel: 32, jigger: 6, tuyere: 5, saggar: 2 }[k]); if (empty) { gun = empty; if (v.gun.name === empty && !v.gun.reloading && !v.gun.changing && tick % 4 === 0) keys.push('r'); } }
    if (gun !== v.gun.name && !v.gun.changing && !v.gun.reloading | !loaded(v.gun.name)) keys.push(GUNKEY[gun]);

    if (!target) { const p = goal ?? { x: 0, z: 0 }, yaw = wrap(Math.atan2(me.x - p.x, me.z - p.z) - me.yaw); return { keys, turn: [-yaw * .3 / me.turnPerPixel, me.pitch * .3 / me.turnPerPixel] }; }
    const dx = target.x - me.eye.x, dy = target.y - me.eye.y, dz = target.z - me.eye.z, yaw = wrap(Math.atan2(-dx, -dz) - me.yaw), pitch = Math.atan2(dy, Math.hypot(dx, dz)) - me.pitch, off = Math.hypot(yaw, pitch), far = Math.hypot(dx, dy, dz);
    if (me.hammerReaches && (kind === 'hand' || kind !== 'boss') && tick % 2) keys.push('f');
    if (kind === 'boss' && !b.shielded && !(climbing && b.since < 2.6) && v.flasks > 0 && v.time - coldAt > 10 && off < .12 && far < 18) { keys.push('q'); coldAt = v.time; }
    const close = off < Math.max(.05, .8 / far); let fire = close && !(kind === 'boss' && b.shielded && b.doing === 'reel');
    if (v.gun.name === 'tuyere') fire = v.gun.charge > 0 ? v.gun.charge < 1 || !close : fire; if (v.gun.name === 'saggar') fire = fire && tick % 2 === 0;
    return { keys, fire, turn: [-yaw * .7 / me.turnPerPixel, -pitch * .7 / me.turnPerPixel] };
  };
}
