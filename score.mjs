#!/usr/bin/env node
// Score a player against the Dowager, the last boss of Last Firing. Read CHALLENGE.md first.
//   node score.mjs players/first.mjs                 the score: five fights, seeds 101 to 105
//   node score.mjs players/mine.mjs --practice       one fight, seed 1, stopped at the first death; prints what hurt you, not a score
//   --seeds 1-5       fight these seeds instead; practise on 1 to 5 and leave 101 to 105 for the score
//   --difficulty Master   the hardest setting: she hits 1.8 times as hard, has a fifth more health and moves faster
//   --reaction 0.25   the player sees everything but itself this many seconds late, as a person does
//   --out file.json   where to write the result      --film folder   save a picture every tenth of a second
// The score is the number of fights won without dying, then the total time: fewer seconds is better.
// Needs Node 22.13 or newer and Google Chrome or Chromium with WebGL2. If yours is somewhere unusual, set CHROME to its path.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const GAME = 'a3188b4e205bf21c14d2917446136ac3f10efb78364831009c19960305fa5f4b'; // SHA-256 of the game page in the public post
const SET = { level: 'Crown Kiln', difficulty: 'Journeyman', limitSeconds: 240, decisionsPerSecond: 20, width: 640, height: 360 };
const KEYS = { w: 'KeyW', a: 'KeyA', s: 'KeyS', d: 'KeyD', shift: 'ShiftLeft', space: 'Space', c: 'KeyC', r: 'KeyR', f: 'KeyF', q: 'KeyQ', 1: 'Digit1', 2: 'Digit2', 3: 'Digit3', 4: 'Digit4' };

// ---- the player's side: a separate process that is given what is on the screen and answers with keys and mouse ----------
if (process.argv[2] === '--host') {
  const self = process, send = self.send.bind(self), file = pathToFileURL(self.argv[3]).href; let play = null;
  globalThis.process = undefined;
  const { default: create } = await import(file);
  self.on('message', async m => {
    try { if (m.start) { play = create(m.start); send({ ready: true }); } else send({ act: (await play(m.view)) ?? {} }); }
    catch (error) { send({ error: String(error?.stack ?? error) }); }
  });
  send({ loaded: true });
} else await main();

// ---- what runs inside the page before the game does -------------------------------------------------------------------
// One clock for everything: the game moves 1/60 of a second per frame (17067/1024 ms, a number that adds up without rounding) and waits while the player thinks, so a slow computer
// and a fast one play the same fight. Chance comes from the seed. Sound is off. __view reads the game and changes nothing.
function inPage(size) {
  let now = 0, id = 0, s = 1; const frames = new Map(), timers = new Map();
  performance.now = () => now; Date.now = () => 1.8e12 + now;
  globalThis.requestAnimationFrame = f => (frames.set(++id, f), id); globalThis.cancelAnimationFrame = i => frames.delete(i);
  globalThis.setTimeout = (f, ms = 0, ...a) => (timers.set(++id, { at: now + Math.max(0, +ms || 0), f, a }), id); globalThis.clearTimeout = i => timers.delete(i);
  Math.random = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  globalThis.AudioContext = globalThis.webkitAudioContext = undefined;
  // A player never sees the picture, so it is only painted when filming. The game itself runs the same either way.
  if (!size.paint) for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements', 'clear', 'blitFramebuffer', 'generateMipmap']) WebGL2RenderingContext.prototype[k] = () => {};
  globalThis.__seed = n => { s = Math.imul(n, 2654435761) | 0; };
  globalThis.__tick = n => { for (let i = 0; i < n; i++) { now += 17067 / 1024; for (const [k, t] of [...timers].sort((a, b) => a[1].at - b[1].at)) if (t.at <= now && timers.delete(k)) t.f(...t.a); const l = [...frames.values()]; frames.clear(); for (const f of l) f(now); } };
  const r = x => Math.round(x * 1000) / 1000, p3 = p => ({ x: r(p.x), y: r(p.y), z: r(p.z) });
  globalThis.__view = t0 => {
    const g = globalThis.LF, P = g.player, A = g.arsenal, b = g.boss, S = g.level.world.solids, clear = p => S.los(P.eye, p), st = g.state;
    return {
      time: r((now - t0) / 1000), limit: size.limit, deaths: g.stats.deaths, won: !!g.won, choice: st === 'glaze' ? [...g.offered] : null, upgrades: [...g.gl],
      me: { ...p3(P.pos), eye: p3(P.eye), vx: r(P.vel.x), vy: r(P.vel.y), vz: r(P.vel.z), yaw: r(P.yaw), pitch: r(P.pitch), health: r(P.hp), dead: !!P.dead, onFloor: !!P.on, turnPerPixel: .0031 * (g.camera.fov / 66) * (g.onTarget ? .62 : 1), crosshairOnTarget: !!g.onTarget, hammerReaches: !!A.lungeable },
      gun: { name: A.cur, loaded: A.own[A.cur].mag, spare: A.own[A.cur].res, reloading: A.rel > 0, changing: !!A.next, charge: r(A.ch) }, flasks: A.quench,
      guns: Object.fromEntries(Object.entries(A.own).map(([k, q]) => [k, { loaded: q.mag, spare: q.res }])),
      boss: !b ? null : { ...p3(b.pos), health: r(b.hp / b.max), facesGone: b.phase, facing: r(b.yaw), doing: b.state, since: r(b.st), underTheFloor: !!b.under, shielded: b.guard > 0,
        face: { ...p3(b.hits.at(-1).p), clear: clear(b.hits.at(-1).p) }, heart: { ...p3(b.hits.at(-2).p), clear: clear(b.hits.at(-2).p) }, hands: b.arms.filter(a => !a.h.gone).map(a => p3(a.h.p)),
        stuckHand: b.stuck && !b.stuck.h.gone && b.stuck.tipW ? { ...p3(b.stuck.tipW), clear: clear(b.stuck.tipW) } : null, landing: b.state === 'slam' && !b.n ? { x: r(b.mark.x), z: r(b.mark.z), radius: 3.1 } : null,
        sweep: b.state === 'sweep' ? { from: r(b.sa - 1.2 * b.arm.s), to: r(b.sa + 1.2 * b.arm.s) } : null, floorAboutToBurn: (b.wedges ?? []).map(w => ({ angle: r(w.a), since: r(w.t) })) },
      others: g.enemies.filter(e => !e.boss && !e.dead).map(e => ({ kind: e.kind, ...p3(e.center), radius: r(e.radius), doing: e.state, since: r(e.st), hot: r(e.heat), ringing: !!e.ripe, wet: !!e.wet, clear: clear(e.center) })),
      shots: g.fx.blobs.filter(q => !q.o.mine).map(q => ({ ...p3(q.p), vx: r(q.v.x), vy: r(q.v.y), vz: r(q.v.z), gravity: q.o.grav ?? 13 })),
      fires: g.fx.pools.map(q => ({ x: r(q.p.x), z: r(q.p.z), radius: r(q.r), left: r(q.life - q.t) })), shockRings: g.waves.map(w => ({ x: r(w.p.x), z: r(w.p.z), radius: r(w.r), max: w.max })),
      pickups: g.picks.map(q => ({ kind: q.kind, x: r(q.o.position.x), z: r(q.o.position.z), there: !q.taken })), pillars: (g.level.pillars ?? []).map(q => ({ x: r(q.x), z: r(q.z), radius: 1.02, standing: !q.c.off })),
    };
  };
}

async function main() {
  const args = process.argv.slice(2), flag = name => { const i = args.indexOf('--' + name); return i < 0 ? undefined : args.splice(i, 2)[1]; };
  const practice = args.includes('--practice'), seedText = flag('seeds') ?? (practice ? '1' : '101-105'), film = flag('film'), level = flag('difficulty') ?? SET.difficulty, reaction = Number(flag('reaction') ?? 0), outFile = flag('out'), file = args.find(a => !a.startsWith('--'));
  if (!file) { console.error('usage: node score.mjs <player.mjs> [--practice] [--seeds 1-5] [--difficulty Master] [--reaction 0.25] [--out result.json] [--film folder]'); process.exit(2); }
  if (!['Apprentice', 'Journeyman', 'Master'].includes(level)) { console.error('--difficulty is Apprentice, Journeyman or Master'); process.exit(2); } SET.difficulty = level; if (!(reaction >= 0 && reaction <= 2)) { console.error('--reaction is a number of seconds from 0 to 2'); process.exit(2); } SET.reactionSeconds = reaction;
  const [lo, hi = lo] = seedText.split('-').map(Number), seeds = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  const here = path.dirname(fileURLToPath(import.meta.url)), sha = b => createHash('sha256').update(b).digest('hex'), refuse = why => { console.error('REFUSED: ' + why); process.exit(3); };

  // Only the page from the public post is scored, and it is served from the bytes that were checked.
  const page = fs.readFileSync(path.join(here, 'last-firing.html'));
  if (sha(page) !== GAME) refuse('last-firing.html is not the page from the public post, so the score would not compare.\n  expected ' + GAME + '\n  found    ' + sha(page));
  // A player is one file with no way to reach the browser. The process it runs in may read only that file, write nothing and start nothing.
  const player = path.resolve(file), code = fs.readFileSync(player, 'utf8'), bare = code.replace(/\/\*[\s\S]*?\*\/|(^|[^:])\/\/.*$/gm, '$1');
  const bad = /\bimport\b|\brequire\b|\bprocess\b|\bLF\b|\bWebSocket\b|\bWebAssembly\b|\beval\b|\bFunction\s*\(|\bgetBuiltinModule\b/.exec(bare);
  if (bad) refuse(`the player mentions "${bad[0]}". A player is one file: no imports, no process, no way into the game. It gets a view and returns keys and mouse movement.`);

  const server = http.createServer((q, a) => { if (q.url !== '/') { a.writeHead(404).end(); return; } a.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': "sandbox allow-scripts; default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:" }); a.end(page); });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const chrome = process.env.CHROME ?? ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', ...(process.env.PATH ?? '').split(path.delimiter).flatMap(d => ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'chrome'].map(n => path.join(d, n)))].find(f => fs.existsSync(f));
  if (!chrome) { console.error('Chrome was not found. Set CHROME to its path.'); process.exit(2); }
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'dowager-')), linux = process.platform === 'linux', card = !linux || fs.existsSync('/dev/nvidia0') || fs.existsSync('/dev/dri') && fs.readdirSync('/dev/dri').some(f => f.startsWith('renderD'));
  // The browser is driven through a private pipe, not a port, so the player's process has nothing to connect to.
  const open = more => spawn(chrome, ['--headless=new', '--remote-debugging-pipe', `--user-data-dir=${profile}`, `--window-size=${SET.width},${SET.height}`, ...(card ? linux ? ['--use-angle=vulkan'] : [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']), '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--hide-scrollbars', '--use-mock-keychain', '--password-store=basic', '--disable-background-networking', '--disable-component-update', '--disable-dev-shm-usage', '--disable-sync', '--no-default-browser-check', '--no-first-run', ...more, 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const starts = b => new Promise(ok => { const end = v => { clearTimeout(timer); b.stdio[4].removeAllListeners('data'); ok(v); }, timer = setTimeout(end, 30_000, false); for (const s of [b, b.stdio[3], b.stdio[4]]) s.on('error', () => end(false)); b.on('exit', () => end(false)); b.stdio[4].on('data', () => end(true)); b.stdio[3].write('{"id":0,"method":"Browser.getVersion"}\0'); });
  let browser = open([]), note = '';
  if (!await starts(browser)) { browser.kill('SIGKILL'); browser = open(['--no-sandbox']); note = ', browser without its own sandbox, as in most containers'; if (!await starts(browser)) { browser.kill('SIGKILL'); console.error('Chrome did not start: ' + chrome); process.exit(2); } }
  let host = null; const stop = code => { host?.kill('SIGKILL'); browser.kill('SIGKILL'); server.close(); try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 100 }); } catch { /* the system clears it */ } process.exit(code); };
  for (const e of ['uncaughtException', 'unhandledRejection']) process.on(e, error => { console.error(error); stop(1); }); for (const e of ['SIGINT', 'SIGTERM']) process.on(e, () => stop(130));
  let next = 0, text = ''; const waiting = new Map(), problems = new Set();
  browser.stdio[4].on('data', chunk => { text += chunk; let i; while ((i = text.indexOf('\0')) >= 0) { const m = JSON.parse(text.slice(0, i)); text = text.slice(i + 1); if (m.id) { waiting.get(m.id)?.(m); waiting.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') problems.add(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text); } });
  let session; const call = (method, params = {}) => new Promise((done, fail) => { const id = ++next; waiting.set(id, m => m.error ? fail(new Error(method + ': ' + m.error.message)) : done(m.result)); browser.stdio[3].write(JSON.stringify({ id, method, params, ...(session && { sessionId: session }) }) + '\0'); });
  const target = (await call('Target.getTargets')).targetInfos.find(t => t.type === 'page'); session = (await call('Target.attachToTarget', { targetId: target.targetId, flatten: true })).sessionId;
  const run = async expression => { const a = await call('Runtime.evaluate', { expression, returnByValue: true }); if (a.exceptionDetails) throw new Error(a.exceptionDetails.exception?.description ?? a.exceptionDetails.text); return a.result.value; };
  await call('Page.enable'); await call('Runtime.enable'); await call('Emulation.setDeviceMetricsOverride', { width: SET.width, height: SET.height, deviceScaleFactor: 1, mobile: false }); await call('Emulation.setFocusEmulationEnabled', { enabled: true });
  await call('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})(${JSON.stringify({ limit: SET.limitSeconds, paint: !!film })})` });

  const allow = process.allowedNodeEnvironmentFlags.has('--permission') ? '--permission' : '--experimental-permission';
  const ask = (() => { let done = null; const fork = () => { host = spawn(process.execPath, [allow, `--allow-fs-read=${player}`, `--allow-fs-read=${fileURLToPath(import.meta.url)}`, '--disallow-code-generation-from-strings', '--disable-warning=ExperimentalWarning', fileURLToPath(import.meta.url), '--host', player], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'], env: Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith('PLAYER_'))) }); host.on('message', m => done?.(m)); host.on('exit', c => { if (c) done?.({ error: 'the player stopped with code ' + c }); }); return new Promise(ok => { done = ok; }); }; return { fork, send: m => new Promise(ok => { done = ok; host.send(m); }) }; })();
  const say = async m => { const a = await m; if (a.error) { console.error('The player failed: ' + a.error); stop(4); } return a; };
  await say(ask.fork());

  const { width: W, height: H } = SET, rows = [], step = 60 / SET.decisionsPerSecond; if (film) fs.mkdirSync(film, { recursive: true });
  console.log(`game ${GAME.slice(0, 16)}  ${SET.level}, ${SET.difficulty}, ${SET.limitSeconds} s limit${reaction ? `, ${reaction} s reaction time` : ''}${practice ? '  PRACTICE, not a score' : ''}${card ? '' : '  (no graphics card' + note + ')'}`);
  for (const seed of seeds) {
    await call('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/` }); const wall = Date.now(), wait = async (test, what) => { while (!await run(`${test}`)) { await run('globalThis.__tick?.(1)'); if (Date.now() - wall > 120_000) throw new Error('The game did not reach ' + what + ' in two minutes. ' + [...problems].join(' ')); } };
    await wait(`!!globalThis.LF&&LF.state==='menu'&&document.querySelectorAll('#nav button').length>5`, 'its title');
    const press = name => run(`(()=>{const b=[...document.querySelectorAll('#nav button')].find(b=>b.textContent===${JSON.stringify(name)});if(!b)throw new Error('no button');b.click();return 1})()`);
    await press(SET.difficulty); await run(`__seed(${seed})`); await press(SET.level); await wait(`LF.state==='play'`, 'the fight'); await run(`__seed(${seed})`); if (await run('LF.diffName') !== SET.difficulty) throw new Error('The game did not take the difficulty.'); const t0 = await run('performance.now()'); await say(ask.send({ start: { limit: SET.limitSeconds, decisionsPerSecond: SET.decisionsPerSecond } }));
    let hurt = 0, at = [W / 2, H / 2], held = new Set(), fire = false, aim = false, view, lowest = 1, n = 0; const late = Math.round(reaction * SET.decisionsPerSecond), seen = [], deaths = [], hash = createHash('sha256'), hurts = []; let last = null;
    const mouse = (type, extra = {}) => call('Input.dispatchMouseEvent', { type, x: at[0], y: at[1], ...extra }); await mouse('mouseMoved');
    const picture = async (v, i) => { const shot = await call('Page.captureScreenshot', { format: 'webp', quality: 62 }), name = `${seed}-${String(i).padStart(5, '0')}.webp`; fs.writeFileSync(path.join(film, name), Buffer.from(shot.data, 'base64')); fs.appendFileSync(path.join(film, `${seed}.jsonl`), JSON.stringify({ name, time: v.time, health: v.me.health, boss: v.boss?.health ?? null, doing: v.boss?.doing ?? null, deaths: v.deaths, won: v.won }) + '\n'); };
    for (;; n++) {
      view = await run(`__view(${t0})`); hash.update(JSON.stringify(view)); if (view.boss) lowest = Math.min(lowest, view.boss.health);
      if (last && view.deaths > last.deaths) deaths.push(view.time); if (last && view.me.health < last.me.health - .1) { const lost = last.me.health - view.me.health, h = hurts.at(-1); hurt += lost; if (h && view.time - h.at < .4) { h.lost += lost; h.at = view.time; h.left = view.me.health; } else hurts.push({ from: view.time, at: view.time, lost, left: view.me.health, doing: view.boss?.doing ?? 'gone', near: [...new Set(view.others.filter(e => Math.hypot(e.x - view.me.x, e.z - view.me.z) < 9).map(e => e.kind))] }); } last = view;
      if (film && (n % 2 === 0 || view.won)) await picture(view, n);
      if (view.won || view.time >= SET.limitSeconds || practice && view.deaths) break;
      if (late) { seen.push(view); if (seen.length > late + 1) seen.shift(); }
      const { act } = await say(ask.send({ view: late ? { ...seen.at(0), me: view.me, gun: view.gun, guns: view.guns, flasks: view.flasks, choice: view.choice } : view })), want = new Set((act.keys ?? []).map(k => String(k).toLowerCase() === ' ' ? 'space' : String(k).toLowerCase()).filter(k => KEYS[k]));
      // Real key and mouse events. The turn is capped at 100 pixels a decision; the pointer is lifted and put back when it nears an edge, as with a mouse on a desk.
      const cap = v => Math.max(-100, Math.min(100, Number.isFinite(+v) ? +v : 0)), [dx, dy] = (act.turn ?? [0, 0]).map(cap), key = (type, k) => call('Input.dispatchKeyEvent', { type, code: KEYS[k], key: k.length > 1 ? (k === 'space' ? ' ' : 'Shift') : k, windowsVirtualKeyCode: k === 'space' ? 32 : k === 'shift' ? 16 : k.toUpperCase().charCodeAt(0) });
      for (const k of held) if (!want.has(k)) await key('keyUp', k); for (const k of want) if (!held.has(k)) await key('keyDown', k); held = want;
      if (Math.abs(at[0] + dx - W / 2) > 180 || Math.abs(at[1] + dy - H / 2) > 100) { at = [W / 2, H / 2]; await mouse('mouseMoved', { x: W + 400, y: H / 2 }); await mouse('mouseMoved'); }
      if (dx || dy) { at = [at[0] + dx, at[1] + dy]; await mouse('mouseMoved', { buttons: (fire ? 1 : 0) | (aim ? 2 : 0) }); }
      for (const [on, was, button, bit] of [[!!act.fire, fire, 'left', 1], [!!act.aim, aim, 'right', 2]]) if (on !== was) await mouse(on ? 'mousePressed' : 'mouseReleased', { button, buttons: bit, clickCount: 1 }); fire = !!act.fire; aim = !!act.aim;
      await run(`__tick(${step})`);
    }
    if (film && view.won) for (let i = 1; i < 230; i++) { await run('__tick(6)'); await picture({ ...await run(`__view(${t0})`), won: true }, n + i * 2); } // the ending, and the game's own count of deaths
    for (const k of held) await call('Input.dispatchKeyEvent', { type: 'keyUp', code: KEYS[k] }); if (fire) await mouse('mouseReleased', { button: 'left' }); if (aim) await mouse('mouseReleased', { button: 'right' });
    const row = { seed, won: view.won, deaths: view.deaths, seconds: view.time, healthLost: Math.ceil(hurt), diedAt: deaths, bossLeft: view.won ? 0 : lowest, fight: hash.digest('hex').slice(0, 16) }; rows.push(row);
    console.log(`seed ${seed}  ${row.won ? 'WON ' : 'lost'}  deaths ${row.deaths}  ${row.seconds.toFixed(1).padStart(6)} s  health lost ${String(row.healthLost).padStart(3)}  boss left ${Math.round(row.bossLeft * 100)}%  fight ${row.fight}${deaths.length ? '  died at ' + deaths.map(d => d.toFixed(0)).join(', ') : ''}   (took ${((Date.now() - wall) / 1000).toFixed(0)} s)`);
    if (practice) for (const h of hurts) console.log(`    ${h.from.toFixed(1).padStart(6)} s  lost ${h.lost.toFixed(0).padStart(3)}  left ${h.left.toFixed(0).padStart(3)}  she was in: ${h.doing}${h.near.length ? ', helpers close by: ' + h.near.join(' ') : ''}`);
  }
  const clean = rows.filter(r => r.won && !r.deaths), untouched = clean.filter(r => !r.healthLost).length, sum = k => rows.reduce((a, r) => a + r[k], 0), result = { player: path.basename(player), playerSha256: sha(code), scorerSha256: sha(fs.readFileSync(fileURLToPath(import.meta.url))), gameSha256: GAME, settings: SET, seeds, runs: rows, total: { runs: rows.length, wins: rows.filter(r => r.won).length, deaths: sum('deaths'), winsWithoutDying: clean.length, winsUntouched: untouched, healthLost: sum('healthLost'), seconds: Math.round(sum('seconds') * 1000) / 1000, bestCleanSeconds: clean.length ? Math.min(...clean.map(r => r.seconds)) : null }, chrome: (await call('Browser.getVersion').catch(() => ({}))).product ?? null, pageErrors: [...problems].slice(0, 5) };
  console.log(`${practice ? 'PRACTICE' : 'SCORE'}  won without dying ${clean.length} of ${rows.length}, total time ${sum('seconds').toFixed(1)} s   (wins ${result.total.wins}, deaths ${result.total.deaths}${clean.length ? ', best clean win ' + result.total.bestCleanSeconds.toFixed(1) + ' s' : ''}, untouched ${untouched}, health lost ${result.total.healthLost})`);
  if (problems.size) console.log('page errors: ' + [...problems].join(' | ').slice(0, 400));
  if (!practice) { const o = outFile ?? path.join(here, 'results', path.basename(player, '.mjs') + (level === 'Journeyman' ? '' : '.' + level.toLowerCase()) + (reaction ? '.reaction-' + reaction : '') + (seedText === '101-105' ? '' : '.seeds-' + seedText) + '.json'); fs.mkdirSync(path.dirname(o), { recursive: true }); fs.writeFileSync(o, JSON.stringify(result, null, 1) + '\n'); console.log('wrote ' + path.relative(process.cwd(), o)); }
  stop(0);
}
