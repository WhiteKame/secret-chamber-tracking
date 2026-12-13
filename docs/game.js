'use strict';

// All rule changes go through apply(). A remote browser only gets its own view().
const Chamber = (() => {
  const names = ['霍尔', '薇拉', '伯纳德', '林澄'];
  const roles = { detective: '侦探', killer: '真凶', witness: '目击者', suspect: '嫌疑人' };
  const skills = {
    sprint: ['疾行', '额外掷一枚四面骰，增加步数'],
    pass: ['穿墙', '本次移动可穿过砖墙，仍须沿通道行走'],
    stride: ['定步', '将本次移动上限改为 4 步'],
    scout: ['洞察', '翻开距离最近的 3 间未知房间'],
    retry: ['再试', '本次判定失败时自动重掷一次']
  };
  const B=typeof module==='undefined' ? Blueprint : require('./blueprint.js');
  const {ENTRY,shuffle} = B, LAST=20;
  // Old saves lack a plan and still use the v0.1 layout.
  function classicPlan() {
    const cells=[], turns={13:0,22:2,30:1};
    [5,6,7,8,7,6,5].forEach((width,y)=>{
      for (let c=0;c<width;c++) cells.push({x:2*c+8-width,y,turn:turns[cells.length]});
    });
    const walls=[[1,2],[8,14],[11,12],[16,23],[19,26],[20,27],[23,24],[27,28],[31,37],[36,37],[39,40]];
    return {cells,walls};
  }
  const classic=B.geometry(classicPlan());
  const board = g=>g.plan ? B.geometry(g.plan) : classic;

  function startingRooms(map,count,rng) {
    const chosen=[ENTRY];
    while (chosen.length<count) {
      const far=shuffle(map.ordinary,rng).filter(i=>!chosen.includes(i)).map(i=>({
        i, distance:Math.min(...chosen.map(pos=>map.routes[i][pos]))
      })).sort((a,b)=>b.distance-a.distance);
      chosen.push(far[0].i);
    }
    return shuffle(chosen.slice(1),rng);
  }
  function create(count = 4, rng = Math.random, built = null) {
    if (count !== 3 && count !== 4) throw new Error('仅支持 3 或 4 人对局');
    const plan = built?.plan, map=board({plan}), {tiles,ordinary}=map;
    const deck = shuffle(ordinary, rng), titles = built ? null : shuffle(B.names, rng);
    const picker = built ? startingRooms(map,count,rng) : shuffle([0, 4, 25, 18], rng);
    const killer = 1 + Math.floor(rng() * (count - 1));
    const players = names.slice(0, count).map((name, id) => ({
      id, name, pos: id ? picker.pop() : ENTRY,
      role: !id ? 'detective' : id === killer ? 'killer' : 'witness',
      cards: id ? [deck.pop(), deck.pop()] : [],
      skills: shuffle(Object.keys(skills), rng).slice(0, id ? 1 : 3),
      alibis: [], evidence: null, failed: []
    }));
    const rooms = built?.rooms || tiles.map(t => t.kind === 'room' ? titles.pop() : t.id === ENTRY ? '正门' : '通道');
    const revealed = tiles.map(t => t.kind !== 'room' || players.some(p => p.pos === t.id));
    return {
      plan, players, deck, usedCards: [], rooms, revealed,
      seq: 0, round: 1, current: 1, phase: 'roll', steps: 0, skill: null,
      cleared: [], notes: players.map(() => []), result: null,
      log: [{ round: 1, who: -1, text: '庄园大门已锁。第 20 轮结束时，侦探须作出指认。' }]
    };
  }
  const progress = g => g.players.reduce((total, p) => total + p.alibis.length, 0);
  const ready = p => p.alibis.length === 2 && p.evidence !== null;
  const evidenceAt = (g, id) => g.players.filter(p => p.evidence === id);
  const reachable = g => board(g).distances(g.players[g.current].pos, g.steps,
    g.players.map(p => p.pos), g.skill === 'pass');

  // Use explicit fields here. Even the hidden room IDs in a hand would reveal its coordinates.
  function view(g, me) {
    if (!g.players[me]) throw new Error('未知座位');
    const {tiles} = board(g);
    const players = g.players.map(p => ({
      id: p.id, name: p.name, pos: p.pos, alibis: p.alibis.slice(),
      evidence: p.evidence, failed: p.failed.slice(),
      role: p.id === 0 || p.id === me || g.result || (me === 0 && g.cleared.includes(p.id))
        ? p.role : 'suspect',
      skillCount: p.skills.length,
      skills: p.id === me ? p.skills.slice() : [],
      cards: p.id === me ? p.cards.map(id => ({ name: g.rooms[id], zone: tiles[id].zone })) : []
    }));
    return {
      plan: g.plan, me, players, seq: g.seq, phase: g.phase, current: g.current, round: g.round,
      steps: g.steps, skill: g.skill, result: g.result,
      rooms: g.rooms.map((r, i) => g.revealed[i] ? r : null),
      cleared: me === 0 ? g.cleared.slice() : [], notes: g.notes[me].slice(), log: g.log.slice()
    };
  }

  // Enumerate from public state and the active player's own hand only.
  function legal(v) {
    if (v.me !== v.current || v.result) return [];
    const p = v.players[v.me], at = p.pos;
    if (v.phase === 'roll') return [{ type: 'roll' }];
    if (v.phase === 'accuse') return v.players.slice(1).filter(q => !v.cleared.includes(q.id))
      .map(q => ({ type: 'accuse', target: q.id }));
    if (v.phase === 'move') {
      const moves = Object.keys(reachable(v)).map(Number).map(to => ({ type: 'move', to }));
      const usable = p.skills.filter(s => s !== 'retry' && (s !== 'stride' || v.steps < 4)
        && (s !== 'scout' || v.rooms.includes(null)));
      if (!v.skill) moves.push(...usable.map(skill => ({ type: 'skill', skill })));
      return moves;
    }
    const actions = [];
    if (v.phase === 'act' && board(v).tiles[at].kind === 'room') {
      if (p.id === 0 && progress(v) >= 2) {
        evidenceAt(v, at).filter(q => !v.cleared.includes(q.id))
          .forEach(q => actions.push({ type: 'inspect', target: q.id }));
      } else if (p.id && v.players.every(q => q.id === p.id || q.pos !== at)) {
        if (p.cards.some(c => c.name === v.rooms[at])) actions.push({ type: 'alibi' });
        if (p.evidence === null && !p.failed.includes(at)) actions.push({ type: 'plant' });
      }
      if (actions.length && !v.skill && p.skills.includes('retry')) actions.push({ type: 'skill', skill: 'retry' });
    }
    return [...actions, { type: 'end' }];
  }
  function finish(g, win, reason) {
    g.phase = 'over';
    g.result = { win, reason, killer: g.players.find(p => p.role === 'killer').id };
  }
  function apply(g, seat, cmd, rng = Math.random) {
    if (seat !== g.current || g.result || !cmd || typeof cmd !== 'object') return false;
    const action = legal(view(g, seat)).find(a => Object.keys(a).every(k => a[k] === cmd[k]));
    if (!action) return false;
    const p = g.players[seat], at = p.pos;
    const die = n => Math.floor(rng() * n) + 1;
    const log = (text, who = seat) => {
      g.log.unshift({ round: g.round, who, text });
      g.log.length = Math.min(70, g.log.length);
    };
    const whisper = text => g.notes[seat].unshift({ round: g.round, text });
    const check = () => {
      let d10, d6;
      const results = [];
      do {
        d10 = die(10);
        d6 = die(6);
        results.push(`${d10} ${d10 > d6 ? '>' : '≤'} ${d6}`);
      } while (d10 <= d6 && g.skill === 'retry' && results.length === 1);
      return { ok: d10 > d6, roll: results.join(' → ') };
    };
    g.seq++;
    switch (action.type) {
      case 'roll':
        g.steps = die(4);
        g.phase = 'move';
        break;
      case 'skill': {
        const s = action.skill;
        g.skill = s;
        p.skills.splice(p.skills.indexOf(s), 1);
        if (s === 'sprint') g.steps += die(4);
        if (s === 'stride') g.steps = 4;
        if (s === 'scout') {
          const {ordinary,routes}=board(g);
          const list = ordinary.filter(id => !g.revealed[id])
            .sort((a, b) => routes[at][a] - routes[at][b]).slice(0, 3);
          list.forEach(id => { g.revealed[id] = true; });
        }
        log(`发动「${skills[s][0]}」`);
        break;
      }
      case 'move': {
        const to = action.to, fresh = !g.revealed[to];
        p.pos = to;
        g.revealed[to] = true;
        g.phase = 'act';
        log(`${fresh ? '发现' : '前往'}${g.rooms[to]}${encounter(g, to)}`);
        if (to === ENTRY && p.role === 'killer' && ready(p)) {
          finish(g, 'killer', `${p.name} 布置了两份不在场证明和物证，已从正门逃离。`);
        }
        break;
      }
      case 'plant':
      case 'alibi': {
        const { ok, roll } = check(), alibi = action.type === 'alibi';
        if (alibi) {
          p.cards.splice(p.cards.indexOf(at), 1);
          if (ok) p.alibis.push(at);
          else {
            if (!g.deck.length) g.deck = shuffle(g.usedCards.splice(0), rng);
            // A failed card cannot be redrawn immediately.
            p.cards.push(g.deck.pop());
            g.usedCards.push(at);
          }
        } else if (ok) p.evidence = at;
        else p.failed.push(at);
        g.phase = 'done';
        const what = alibi ? '不在场证明' : '物证';
        const msg = ok ? '已放置' : alibi ? '失败，已换牌' : '失败，此处不可再试';
        log(`${g.rooms[at]} · ${what}${msg}（${roll}）`);
        break;
      }
      case 'inspect': {
        const { ok, roll } = check(), owner = g.players[action.target];
        // A search is public. The die result and whether a card was cleared are private.
        g.phase = 'done';
        log(`在${g.rooms[at]}查验了物证`);
        const lead = `${g.rooms[at]} · ${owner.name}（${roll}）`;
        if (!ok) whisper(lead + ' 未能辨认，可再次前来查验。');
        else if (owner.role === 'killer') finish(g, 'detective', `${lead}，物证确认了真凶。`);
        else {
          g.cleared.push(owner.id);
          whisper(lead + ' 已排除嫌疑。');
        }
        break;
      }
      case 'end':
        g.steps = 0;
        g.skill = null;
        if (seat === 0 && g.round === LAST) {
          g.phase = 'accuse';
          log('天亮了。侦探必须作出最后指认。', -1);
        } else {
          if (seat === 0) g.round++;
          g.current = (seat + 1) % g.players.length;
          g.phase = 'roll';
        }
        break;
      case 'accuse': {
        const q = g.players[action.target], right = q.role === 'killer';
        finish(g, right ? 'detective' : 'killer', `侦探指认了${q.name}，${right ? '推理正确。' : '真凶趁机脱身。'}`);
        break;
      }
    }
    return true;
  }

  function encounter(g, to) {
    const other = g.players.find(p => p.pos === to && p.id !== g.current);
    return other ? `，遇到${other.name}` : '';
  }
  return { ...classic, board, create, apply, view, legal, progress, ready, reachable, evidenceAt,
    names, roles, skills, shuffle, ENTRY, LAST };
})();
if (typeof module !== 'undefined') module.exports = Chamber;
