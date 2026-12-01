// World Boss balance sim: the balance bot's build order in World Boss runs (every boss and map, Normal and Elite).
// Usage: node tools/wb-sim.js [normal,elite] [bossId,...] [seconds-per-step] [start-cash multiplier, e.g. 3 for a stronger player]
// Prints one row per run: tiers popped, won, round reached, damage score, and the most bosses on the map at once.
'use strict';
const { loadEngine } = require('../tests/harness');
const { spender, samples } = require('./bot');

const kinds = (process.argv[2] || 'normal,elite').split(',');
const E0 = loadEngine();
const bosses = (process.argv[3] || E0.WB_BOSSES.map(b => b.id).join(',')).split(',');
const dt = +process.argv[4] || 1 / 20;
const cashMul = +process.argv[5] || 1;

/** Plays one World Boss run headlessly. Returns its result. */
function playWb(E, bossId, mapId, elite) {
  E.DEV.unlockAll = true;
  E.SETTINGS.autoStart = false;
  E.createGame({ mode: 'worldboss', wbBoss: bossId, wbMap: mapId, wbElite: elite }); // no week: no closing time
  E.game.cash *= cashMul;
  const g = () => E.game, pts = samples(E), spend = spender();
  spend(E, pts);
  E.startRound();
  let lastRound = -1, maxOut = 0, firstOverlap = 0;
  while (!g().over && g().time < 4 * 3600) {
    if (g().round !== lastRound) { // a new round: spend
      lastRound = g().round;
      spend(E, pts);
    }
    E.update(dt);
    const out = g().balloons.filter(b => !b.dead && E.BT[b.type].wb).length;
    if (out > maxOut) maxOut = out;
    if (out > 1 && !firstOverlap) firstOverlap = g().round;
    for (const tw of g().towers) if (E.abilityProblem(tw) === '') E.useAbility(tw);
  }
  const w = g().wb;
  return { tiers: w.tiers, won: !!w.killed, round: g().round, end: w.killed ? 'won' : w.escaped ? 'boss at END' : g().lives <= 0 ? 'lives' : g().round >= E.WB_LAST_ROUND ? 'round ' + E.WB_LAST_ROUND : 'time',
    score: E.wbScore(), maxOut, firstOverlap, minutes: Math.round(w.t / 60) };
}

const rows = [];
for (const kind of kinds) for (const bossId of bosses) {
  const E = loadEngine();
  const map = E.WB_MAPS[E.WB_BOSSES.findIndex(b => b.id === bossId) % E.WB_MAPS.length].id;
  const t0 = Date.now();
  const r = playWb(E, bossId, map, kind === 'elite');
  const row = Object.assign({ boss: bossId, kind, map }, r, { sec: ((Date.now() - t0) / 1000).toFixed(0) });
  rows.push(row);
  console.log(JSON.stringify(row));
}
console.table(rows);
