'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const G = require('../docs/game.js');
const bot = require('../docs/bot.js');

function seeded(seed) {
  return () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 2**32);
}
function sequence(...values) {
  return () => { assert.ok(values.length); return values.shift(); };
}
const game = () => G.create(4, seeded(17));
function moveTo(g, seat, tile, phase = 'act') {
  g.current = seat;
  g.players[seat].pos = tile;
  g.revealed[tile] = true;
  g.phase = phase;
  g.skill = null;
}
function tryAction(g, type, extra = {}, rand = Math.random) {
  return G.apply(g, g.current, { type, ...extra }, rand);
}
const killer = g => g.players.find(p => p.role === 'killer');
const witness = g => g.players.find(p => p.role === 'witness');

test('40 unique rooms, one entrance and three passages, reachable from every tile', () => {
  const g = game(), normal = G.tiles.filter(t => t.kind === 'room');
  assert.equal(normal.length, 40);
  assert.equal(new Set(normal.map(t => g.rooms[t.id])).size, 40);
  assert.equal(G.tiles.filter(t=>t.kind==='passage').length, 3);
  assert.equal(g.rooms[G.ENTRY], '正门');
  for (const row of G.routes) assert.equal(Object.keys(row).length, 44);
});

test('a wall, a passage and an occupied room each constrain movement', () => {
  assert.equal(G.distances(1,1)[2], undefined);
  assert.equal(G.distances(1,1,[],true)[2], 1);
  assert.equal(G.distances(22,1,[],true)[21], undefined);
  assert.equal(G.distances(0,2,[1,5,6])[1], 1);
  assert.equal(G.distances(0,2,[1,5,6])[7], undefined);
  assert.equal(G.distances(0,2)[7], 2);
});

test('role counts and redacted private data for three and four seats', () => {
  for (const n of [3,4]) {
    const g = G.create(n,seeded(100));
    assert.equal(g.players.filter(p => p.role === 'killer').length,1);
    assert.equal(g.players.filter(p => p.role === 'witness').length,n-2);
    const all = g.players.flatMap(p => p.cards);
    assert.equal(new Set([...g.deck,...all]).size,40);
    for (const {id} of g.players) {
      const v = G.view(g,id);
      assert.equal(v.deck,undefined);
      assert.equal(v.rooms.filter(Boolean).length,n+3);
      for (const p of v.players) {
        assert.equal(p.skills.length,id===p.id ? (p.id===0 ? 3 : 1) : 0);
        if (p.id !== id) {
          assert.deepEqual(p.cards,[]);
          if (p.id) assert.equal(p.role,'suspect');
        }
        for (const c of p.cards) assert.deepEqual(Object.keys(c),['name','zone']);
      }
    }
  }
});

test('wrong actor, out-of-phase commands and unreachable moves do nothing', () => {
  const g = game(), start = structuredClone(g);
  assert.equal(G.apply(g,0,{type:'roll'}),false);
  for (const type of ['end','plant','alibi','move','inspect','accuse']) {
    assert.equal(tryAction(g,type),false);
  }
  assert.deepEqual(g,start);
  assert.ok(tryAction(g,'roll',{},()=>0));
  assert.equal(tryAction(g,'move',{to:90}),false);
  assert.equal(tryAction(g,'move',{to:g.players[1].pos}),false);
  assert.equal(tryAction(g,'roll'),false);
  assert.equal(g.seq,1);
});

test('one skill per turn, wall crossing consumes the card', () => {
  const g = game();
  moveTo(g,1,1,'move');
  g.steps=1;
  g.players[1].skills=['pass','sprint'];
  assert.equal(tryAction(g,'move',{to:2}),false);
  assert.ok(tryAction(g,'skill',{skill:'pass'}));
  assert.equal(tryAction(g,'skill',{skill:'sprint'}),false);
  assert.deepEqual(g.players[1].skills,['sprint']);
  assert.ok(tryAction(g,'move',{to:2}));
  assert.ok(tryAction(g,'end'));
  assert.equal(g.skill,null);
});

test('must be alone and in an ordinary room to plant evidence', () => {
  const g = game();
  moveTo(g,1,12);
  g.players[2].pos=12;
  assert.equal(tryAction(g,'plant'),false);
  for (const id of [G.ENTRY,13,22,30]) {
    moveTo(g,1,id);
    assert.equal(tryAction(g,'plant'),false);
  }
});

test('ties fail, a failed evidence location is blocked only for that player', () => {
  const g = game();
  moveTo(g,1,12);
  assert.ok(tryAction(g,'plant',{},()=>0));
  assert.deepEqual(g.players[1].failed,[12]);
  assert.equal(g.players[1].evidence,null);
  moveTo(g,1,12);
  assert.equal(tryAction(g,'plant'),false);
  g.players[1].pos=11;
  moveTo(g,2,12);
  assert.ok(tryAction(g,'plant',{},sequence(.9,.9)));
  assert.equal(g.players[2].evidence,12);
  assert.equal(tryAction(g,'plant'),false);
});

test('failed alibis are exchanged, including when the deck refills', () => {
  const g=game(), p=g.players[1];
  g.players[2].pos=g.players[3].pos=G.ENTRY;
  for (let n=0;n<80;n++) {
    const old=p.cards[0];
    moveTo(g,1,old);
    assert.ok(tryAction(g,'alibi',{},()=>0));
    assert.equal(p.cards.length,2);
    assert.ok(!p.cards.includes(old));
    assert.equal(g.phase,'done');
    assert.equal(new Set([...g.usedCards,...g.deck,...g.players.flatMap(q=>q.cards)]).size,40);
  }
});

test('a retry can save the matching alibi and consumes a single action', () => {
  const g=game(),p=g.players[1];
  const room=p.cards[0];
  g.players[2].pos=g.players[3].pos=G.ENTRY;
  p.skills=['retry'];
  moveTo(g,1,room);
  assert.ok(tryAction(g,'skill',{skill:'retry'}));
  assert.ok(tryAction(g,'alibi',{},sequence(0,0,.9,.4)));
  assert.deepEqual(p.alibis,[room]);
  assert.equal(tryAction(g,'plant'),false);
});

function inspection() {
  const g=game();
  moveTo(g,0,17);
  witness(g).evidence=17;
  killer(g).evidence=17;
  witness(g).alibis=[7,9];
  return g;
}
test('investigation opens only after two alibis', () => {
  const g=inspection();
  witness(g).alibis=[7];
  assert.equal(tryAction(g,'inspect',{target:witness(g).id}),false);
});
test('a cleared witness and a failed search produce identical public state', () => {
  const a=inspection(), b=structuredClone(a), target=witness(a).id;
  assert.ok(tryAction(a,'inspect',{target},sequence(.9,0)));
  assert.ok(tryAction(b,'inspect',{target},sequence(0,.9)));
  for (const p of a.players.slice(1)) assert.deepEqual(G.view(a,p.id),G.view(b,p.id));
  assert.deepEqual(G.view(a,0).cleared,[target]);
  assert.deepEqual(G.view(b,0).cleared,[]);
  assert.equal(G.view(a,0).players[target].role,'witness');
});

test('finding the right piece of evidence ends the game immediately', () => {
  const g=inspection();
  assert.ok(tryAction(g,'inspect',{target:killer(g).id},sequence(.9,0)));
  assert.equal(g.result.win,'detective');
  assert.equal(tryAction(g,'end'),false);
  assert.ok(G.view(g,1).players.every(p=>p.role!=='suspect'));
});

test('escape requires both alibis, physical evidence, and the killer at the gate', () => {
  for (const role of ['witness','killer']) for (const n of [1,2]) for (const evidence of [null,0]) {
    const g=game(),p=g.players.find(q=>q.role===role);
    p.alibis=[12,17].slice(0,n);
    p.evidence=evidence;
    moveTo(g,p.id,40,'move');
    g.steps=1;
    assert.ok(tryAction(g,'move',{to:G.ENTRY}));
    assert.equal(!!g.result,role==='killer' && n===2 && evidence===0);
  }
});

test('at the end of round 20 the detective must accuse exactly once', () => {
  for (const correct of [true,false]) {
    const g=game();
    moveTo(g,0,9);
    g.round=20;
    assert.ok(tryAction(g,'end'));
    assert.equal(g.phase,'accuse');
    assert.equal(tryAction(g,'end'),false);
    assert.equal(tryAction(g,'accuse',{target:0}),false);
    const target=(correct ? killer(g):witness(g)).id;
    assert.ok(tryAction(g,'accuse',{target}));
    assert.equal(g.result.win,correct?'detective':'killer');
    assert.equal(tryAction(g,'accuse',{target}),false);
  }
});

test('a saved match survives JSON round trips and finishes in at most 20 rounds', () => {
  for (const n of [3,4]) for (let i=0;i<60;i++) {
    const rng=seeded(i+800);
    let g=G.create(n,rng);
    for (let step=0;!g.result && step<n*G.LAST;step++) {
      if (step===3) g=JSON.parse(JSON.stringify(g));
      bot.takeTurn(g,rng);
    }
    assert.ok(g.result);
    assert.ok(g.round<=20);
  }
});
