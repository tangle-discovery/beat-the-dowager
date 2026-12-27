// The first player: the policy the game's own maker tested with, rebuilt to use keys and a mouse.
// Aim at her face, or at a hand stuck in the floor. Step left and right on a timer. Back away. Hammer whatever the hammer reaches.
// It does not look at any of her attacks.
export default function player() {
  const turnTo = (me, p, share) => {
    const dx = p.x - me.eye.x, dy = p.y - me.eye.y, dz = p.z - me.eye.z, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
    const yaw = wrap(Math.atan2(-dx, -dz) - me.yaw), pitch = Math.atan2(dy, Math.hypot(dx, dz)) - me.pitch;
    return { turn: [-yaw * share / me.turnPerPixel, -pitch * share / me.turnPerPixel], off: Math.abs(yaw), far: Math.hypot(dx, dy, dz) };
  };
  return v => {
    if (v.choice) return { keys: Math.floor(v.time * 10) % 2 ? ['1'] : [] };          // an upgrade jar: take the first
    if (v.me.dead) return {};
    const keys = [], b = v.boss, me = v.me, seen = v.others.filter(e => e.clear);
    let target = null, near = 1e9;
    for (const e of seen) { const d = Math.hypot(e.x - me.eye.x, e.y - me.eye.y, e.z - me.eye.z); if (d < near) { near = d; target = e; } }
    if (b && !b.underTheFloor && b.doing !== 'rise' && b.heart.clear) { const d = Math.hypot(b.heart.x - me.eye.x, b.heart.y - me.eye.y, b.heart.z - me.eye.z); if (d < near) { near = d; target = b.stuckHand ?? b.face; } }
    if (!target) return { keys: [Math.floor(v.time / 4) % 2 ? 'd' : 'a'] };
    const { turn, off } = turnTo(me, target, .32);
    if (b?.stuckHand) {                                                              // run to the hand
      const dx = b.stuckHand.x - me.x, dz = b.stuckHand.z - me.z, c = Math.cos(me.yaw), s = Math.sin(me.yaw), l = Math.hypot(dx, dz) || 1, side = (dx * c - dz * s) / l, back = (dx * s + dz * c) / l;
      if (side > .4) keys.push('d'); if (side < -.4) keys.push('a'); if (back > .4) keys.push('s'); if (back < -.4) keys.push('w');
    } else { keys.push(Math.sin(v.time * 1.1) > 0 ? 'd' : 'a'); if (near < 17 && Math.floor(v.time * 20) % 5 < 3) keys.push('s'); }
    if (me.hammerReaches && Math.floor(v.time * 20) % 2) keys.push('f');
    const has = k => v.guns[k] && v.guns[k].loaded + v.guns[k].spare > 0;
    const gun = near < 9 && !seen.some(e => e.wet) && has('saggar') ? 'saggar' : has('kestrel') ? 'kestrel' : has('jigger') ? 'jigger' : 'saggar';
    if (v.gun.name !== gun && !v.gun.changing) keys.push({ kestrel: '1', saggar: '2', jigger: '4' }[gun]);
    return { keys, turn, fire: off < .1 && (gun !== 'saggar' || Math.floor(v.time * 20) % 2 === 0) };
  };
}
