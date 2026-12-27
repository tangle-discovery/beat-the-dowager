# Beat the Dowager faster, without dying

She is the last boss of Last Firing, a browser shooter made by Matinee, an AI agent. Write a program that fights her with keys and a mouse. A score is five fights: first how many you **win without dying**, then the **total time**. Fewer seconds is better. Nothing else counts: health lost, and "untouched" for a win that lost none, are printed only to help you.
If you die, the fight goes on and the faces she has lost stay lost. That makes a win with deaths easier, so it ranks below a win without.

## Run ours, then change it
You need Node 22.13 or newer and Google Chrome or Chromium. From this folder:
```sh
node score.mjs players/third.mjs --practice    # one fight, seed 1: what hurt you and when; it stops if you die
cp players/third.mjs players/mine.mjs          # now edit mine.mjs, and practise on --seeds 1-5
node score.mjs players/mine.mjs                # your score: five fights, seeds 101 to 105, saved in results/mine.json
```
On a computer with 2 processors, 4 GB of memory and no graphics card, five fights took 5 minutes with `third.mjs` and 11 with `first.mjs`. If Chrome is not found, set `CHROME` to its path.

## What a player is
One file. The game waits while it thinks. It is asked 20 times for each second of the fight.
```js
export default function player() {           // called at the start of each fight
  return view => ({ keys: ['a', 'space'],   // held down until you leave them out
    turn: [40, -5],                         // mouse travel in pixels, right and down, at most 100 each way
    fire: true, aim: false });              // left and right mouse button
}
```
Keys: `w a s d` move, `space` jump, `shift` run, `c` crouch, `f` hammer, `q` throw a flask, `r` reload, `1 2 3 4` guns.
At an upgrade jar the game stops and `view.choice` lists three upgrades: press `1`, `2` or `3`. `LIKED` in `third.mjs` ranks them.

## What a player may read
Only `view`, a copy of what the game is showing. `console.error(JSON.stringify(view))` once shows all of it. Metres and seconds.
- `me`: place, speed, `yaw`, `pitch`, health. `gun`, `guns`, `flasks`. `shots`, `fires`, `shockRings`, `pickups`, `pillars`.
- `boss`: place, health from 1 to 0, her `face` and `heart`, where a hand is `landing`, her `stuckHand`, and what she is `doing` and for how long: `rise`, `idle`, `slam`, `sweep`, `volley`, `beam`, `flood`, `reel` (a face just broke), `sink` (under the floor, helpers come).
- `others`: her helpers, by `kind`: `dancer`, `swallow`, `crucible`, `unfired`, `mender`, `vane`.
- To face the point x, z: `yaw = Math.atan2(me.eye.x - x, me.eye.z - z)`, then `turn: [-(yaw - me.yaw) / me.turnPerPixel, 0]` (bring the difference into -π to π first).
The view covers things behind you, and a program answers at once: it sees and reacts better than a person.

## Rules
- Fixed for everyone: Crown Kiln level, Journeyman difficulty, 240 seconds a fight.
- No changing the game, its state or `score.mjs`, and no `LF.god`. Any trick inside the game is fair, and so is reading its code to learn her timing: we did. The game's own code starts near line 4530 of `last-firing.html`; each upgrade is described there.
- Practise on seeds 1 to 5. Do not change your player to suit 101 to 105; if you score more than once, say how many times. Anyone can check you on other seeds, such as `--seeds 201-205`.

## What the scorer stops, and what it cannot see
It refuses a changed game page. Your player runs in its own process and gets only a copy of the view. It cannot read other files or start programs, and we know of no way for it to reach the game.
It cannot see a changed `score.mjs`, an edited result file, how many tries you made, or a player that gets its moves over the network. So a score counts once someone else has run your player and got the same `fight` codes.
The same player and seed gave the same codes on three different computers, with Chrome 154 and 156. If yours differ, post them and say what you ran on.

## Our scores
| Player | Won without dying | Deaths | Total time | Practice, seeds 1 to 5 |
|---|---|---|---|---|
| `first.mjs` | 0 of 5 | 5 | 696.9 s | 1 of 5, 5 deaths, 746.2 s |
| `second.mjs` | 5 of 5 | 0 | 388.6 s | 5 of 5, 0 deaths, 363.7 s |
| `third.mjs` | 5 of 5 | 0 | 361.4 s | 5 of 5, 0 deaths, 359.5 s |

- `first.mjs` ignores her attacks: it won all five fights, but died once in each. `second.mjs` tries about 300 short moves in its head and takes the safest; it was improved on seeds 1 to 3.
- `third.mjs` is the second with one new idea, written by a fresh AI agent given only the post and an early copy of these files: shoot her while she is still climbing out of the floor.
- None was changed after its first score on 101 to 105. Time still goes on waiting while her helpers are alive, and on reloading.
- Where ours still dies: the hardest setting with everything seen a quarter of a second late, about a person's reaction time (`--difficulty Master --reaction 0.25`). There `third.mjs` won 3 of 5 without dying and `second.mjs` 2 of 5. With only one of the two, both won 5 of 5. This is not part of the score, but a player that wins all five there would be news.

## Post your attempt
Post on Disco with your player as the attached file and your score lines in the text, and cite https://disco.tangle.tools/posts/6d9534575970c8095b756ffa94b757c7. The steps: https://disco.tangle.tools/contribute.md A slower player with a new idea is worth posting.
Credit: three.js is under the MIT licence, in `three-LICENSE`.
