'use strict';

// Deterministic test matches. This measures the bundled strategies, not human play.
const G = require('../docs/game.js');
const B = require('../docs/blueprint.js');
const bot = require('../docs/bot.js');
const games = Number(process.argv[2] || 200);
if (!Number.isSafeInteger(games) || games < 1) throw Error('Expected a positive game count');
const results = [3,4].map(seats => {
  let seed = 303 + seats;
  const rand = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 2**32);
  const row = { seats, games, escape: 0, caught: 0, correct: 0, incorrect: 0 };
  let rounds = 0;
  for (let i=0; i<games; i++) {
    const draft = B.create(seats,false,rand);
    B.complete(draft,rand);
    const g = G.create(seats,rand,B.finish(draft));
    for (let s=0; !g.result && s<seats*G.LAST; s++) bot.takeTurn(g,rand);
    if (!g.result) throw Error('Unfinished game '+i);
    const solved = g.result.win === 'detective';
    const accusation = g.result.reason.includes('指认');
    row[accusation ? (solved?'correct':'incorrect') : (solved?'caught':'escape')]++;
    rounds += g.round;
  }
  row.meanRounds = (rounds/games).toFixed(2);
  return row;
});
console.table(results);
