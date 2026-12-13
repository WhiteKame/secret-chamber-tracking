'use strict';

// Only receive the same redacted snapshot as a person sitting in this seat.
const Investigator = (() => {
  const G = typeof module === 'undefined' ? Chamber : require('./game.js');

  function choose(v, rng = Math.random) {
    const { tiles, routes } = G.board(v);
    const p = v.players[v.me], detective = p.id === 0;
    const actions = G.legal(v), get = type => actions.find(a => a.type === type);
    const best = (list, score) => list.map(a => [a, score(a) + rng() * 0.2])
      .sort((a, b) => b[1] - a[1])[0]?.[0];
    if (actions.length < 2) return actions[0];
    if (v.phase === 'accuse') return best(actions, a => {
      const q = v.players[a.target];
      return q.alibis.length + (q.evidence === null ? 0 : 1) - routes[q.pos][G.ENTRY] * 0.24;
    });
    if (v.phase === 'act') {
      if (get('skill')) return get('skill');
      if (get('inspect')) return get('inspect');
      if (get('alibi')) return get('alibi');
      // Both roles may conceal their evidence early. Delay alone shouldn't identify a killer.
      const far = routes[p.pos][v.players[0].pos] >= 4;
      const odds = p.role === 'witness' ? .28 : far ? .095 : .025;
      if (get('plant') && (p.alibis.length >= 2 || v.round >= 17 || rng() < odds)) {
        return get('plant');
      }
      return get('end');
    }

    const skill = s => actions.find(a => a.skill === s);
    const fresh = tiles.filter(t => !v.rooms[t.id]).map(t => t.id);
    const cases = v.players.filter(q => q.evidence !== null && !v.cleared.includes(q.id));
    const targets = p.cards.map(c => v.rooms.indexOf(c.name)).filter(i => i !== -1);
    const hints = fresh.filter(i => p.cards.some(c => c.zone === tiles[i].zone));
    const escape = G.ready(p) && p.role === 'killer';
    const chase = detective && G.progress(v) >= 2 && cases.length;
    const goals = escape ? [G.ENTRY] : chase ? cases.map(q => q.evidence)
      : targets.length ? targets : hints.length ? hints : fresh;
    if (skill('scout') && !chase && !targets.length && !escape) return skill('scout');
    if (skill('stride') && v.steps < 3) return skill('stride');
    if (skill('sprint') && (chase || escape || v.steps === 1)) return skill('sprint');
    if (skill('pass') && rng() < .3) return skill('pass');

    return best(actions.filter(a => a.type === 'move'), a => {
      const to = a.to, dist = routes[to];
      const occupied = v.players.some(q => q.pos === to);
      const unknown = !v.rooms[to];
      if (escape && to === G.ENTRY) return 100;
      if (chase && goals.includes(to)) return 70;
      if (targets.includes(to) && !occupied) return 65;
      if (G.ready(p) && p.role === 'witness') {
        const suspects = v.players.filter(q => q.id && q.id !== p.id);
        return Math.max(...suspects.map(q => 3 * q.alibis.length - dist[q.pos])) + (unknown ? 1 : 0);
      }
      let score = goals.length ? -Math.min(...goals.map(i => dist[i])) * 3 : 0;
      if (unknown && !chase && !escape) score += 1.7;
      if (occupied && !detective && !escape) score -= 3;
      if (!detective && !escape && !p.cards.length && p.evidence === null) {
        score = -dist[G.ENTRY] + (occupied || p.failed.includes(to) || tiles[to].kind !== 'room' ? -10 : 0);
      }
      return score;
    });
  }

  function takeTurn(game, rng = Math.random) {
    const start = game.current;
    for (let step = 0; !game.result && game.current === start; step++) {
      const action = choose(G.view(game, start), rng);
      if (step >= 8 || !G.apply(game, start, action, rng)) throw new Error('电脑行动无效');
    }
  }
  return { choose, takeTurn };
})();
if (typeof module !== 'undefined') module.exports = Investigator;
