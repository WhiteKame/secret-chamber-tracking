'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const B = require('../docs/blueprint.js');
const G = require('../docs/game.js');
const bot = require('../docs/bot.js');

function seeded(n) {
  return () => ((n=(1664525*n+1013904223)>>>0)/2**32);
}
const room = (x,y,card=0)=>({type:'room',x,y,card});
const passage = (x,y,turn=0)=>({type:'passage',x,y,turn});

test('gate starts with six choices and no player has a role or a private hand', () => {
  const g=B.create(4), v=B.view(g,0);
  assert.equal(B.sites(v).length,6);
  assert.equal(B.sites(v,0).length,0);
  assert.equal(v.offer.length,3);
  for (const key of ['deck','players','rooms','roles','notes']) assert.equal(key in v,false);
  assert.throws(()=>B.finish(g));
});
test('placement follows seat order and rejects occupied, detached and invalid tiles', () => {
  const g=B.create(3);
  const before=structuredClone(g);
  assert.equal(B.apply(g,2,room(2,0)),false);
  for (const cmd of [room(5,5), room(0,0), room(0,1), room(1,1,3),
    room(-1,1,-1), passage(2,0), {type:'skip'}, {type:'wall',a:0,b:1}]) {
    assert.equal(B.apply(g,0,cmd),false);
  }
  assert.deepEqual(g,before);
  const second=g.deck[1];
  assert.ok(B.apply(g,0,room(2,0,1)));
  assert.equal(g.cells[1].name,second);
  assert.equal(g.current,1);
  assert.equal(B.apply(g,1,room(2,0)),false);
  assert.ok(B.apply(g,1,room(3,-1)));
  assert.ok(B.apply(g,2,room(5,-1)));
  assert.equal(g.current,0);
});
test('corridor rotation controls both placement and future movement',()=>{
  const g=B.create(4,true,seeded(30));
  assert.ok(B.apply(g,0,room(2,0)));
  // At (1,1) only the NW and NE sides can connect to the existing rooms.
  assert.equal(B.apply(g,0,passage(1,1,0)),false);
  assert.equal(B.apply(g,0,passage(1,1,1)),false);
  assert.ok(B.apply(g,0,passage(1,1,2)));
  assert.equal(g.current,0);
  assert.ok(B.apply(g,0,room(2,2)));
  const saved=JSON.parse(JSON.stringify(g));
  B.complete(saved,seeded(354));
  const assembled=B.finish(saved), map=B.geometry(assembled.plan);
  const corridor=map.tiles.find(t=>t.x===1 && t.y===1);
  assert.deepEqual(map.channels[corridor.id],B.openings(2));
  const immediate=map.distances(corridor.id,1,[],true);
  for (const [x,y] of [[0,0],[2,0],[2,2]]) assert.equal(immediate[map.tiles.find(t=>t.x===x && t.y===y).id],1);
});
test('a wall cannot isolate a wing or seal the last route',()=>{
  const mock={phase:'build',stage:'walls',current:0,seq:0,passes:0,solo:false,count:3,
    cells:[{x:0,y:0},{x:2,y:0},{x:1,y:1},{x:4,y:0}],walls:[]};
  assert.equal(B.wallSites(mock).length,3);
  assert.equal(B.apply(mock,0,{type:'wall',a:1,b:3}),false);
  assert.ok(B.apply(mock,0,{type:'wall',a:0,b:1}));
  assert.equal(mock.stage,'ready');
  assert.deepEqual(mock.walls,[[0,1]]);
});

test('consecutive wall passes end setup and an intervening wall resets the count',()=>{
  const rng=seeded(18), g=B.create(3,false,rng);
  while (g.stage==='tiles') assert.ok(B.apply(g,g.current,B.pick(g,rng)));
  const next=action=>assert.ok(B.apply(g,g.current,action));
  const skip={type:'skip'};
  next(skip); next(skip);
  assert.equal(g.stage,'walls');
  next(B.pick(g,rng));
  assert.equal(g.passes,0);
  next(skip); next(skip); next(skip);
  assert.equal(g.stage,'ready');
  assert.equal(g.walls.length,1);
  assert.equal(g.current,0);
  assert.equal(B.apply(g,0,skip),false);
});
test('no fixed footprint, even a 40-room straight wing can be completed',()=>{
  const g=B.create(3,true,seeded(1));
  for(let i=1;i<=40;i++) assert.ok(B.apply(g,0,room(i*2,0)));
  const first=g.cells[1].name;
  B.complete(g,seeded(15));
  const deal=G.create(3,seeded(2),B.finish(g));
  const map=G.board(deal);
  assert.ok(map.tiles.find(t=>t.x===80 && t.y===0));
  assert.equal(deal.rooms[map.tiles.find(t=>t.x===2 && t.y===0).id],first);
  assert.equal(Object.keys(map.routes[G.ENTRY]).length,44);
  assert.equal(map.distances(G.ENTRY,1)[0],1);
  assert.ok(!Object.keys(G.distances(G.ENTRY,1)).includes('0'));
});
test('turnover preserves the faces, positions and walls, and strips unexposed room names',()=>{
  const rng=seeded(29), g=B.create(4,false,rng);
  assert.ok(B.apply(g,0,room(-2,0,2)));
  const first=g.cells[1].name;
  B.complete(g,rng);
  const game=G.create(4,rng,B.finish(g)), v=G.view(game,0);
  assert.equal(game.rooms[0],first);
  assert.equal(v.rooms.filter(Boolean).length,7);
  assert.equal(new Set(game.players.map(p=>p.pos)).size,4);
  assert.equal(game.players[0].pos,G.ENTRY);
  const board=G.board(v);
  assert.equal(board.ordinary.length,40);
  assert.equal(new Set(board.ordinary.map(i=>game.rooms[i])).size,40);
  for (const t of g.cells) {
    const i=board.tiles.find(c=>t.x===c.x && t.y===c.y).id;
    assert.equal(game.rooms[i],t.name);
    assert.ok(!('name' in v.plan.cells[i]));
  }
  for (const [a,b] of board.walls) {
    assert.equal(board.distances(a,1)[b],undefined);
    assert.equal(board.distances(a,1,[],true)[b],1);
  }
  const restored=JSON.parse(JSON.stringify(game));
  assert.deepEqual(G.board(restored).routes,board.routes);
  G.board(G.create(3));
  assert.equal(G.board(game),board);
});
test('new layouts vary, remain connected, and play to completion using their own geometry',()=>{
  const rng=seeded(101), shapes=new Set();
  for (let i=0;i<36;i++) {
    const n=3+i%2;
    const draft=B.create(n,false,rng);
    B.complete(draft,rng);
    const game=G.create(n,rng,B.finish(draft));
    const {tiles,routes,distances,channels}=G.board(game);
    shapes.add(tiles.map(t=>[t.x,t.y].join()).sort().join('|'));
    assert.ok(B.validLayout(game.plan));
    assert.equal(Object.keys(channels).length,3);
    for (const c of Object.keys(channels)) assert.ok(Object.keys(distances(+c,1)).length>=2);
    for (const row of routes) assert.equal(Object.keys(row).length,44);
    for (let turn=0;!game.result && turn<G.LAST*n;turn++) bot.takeTurn(game,rng);
    assert.ok(game.result);
  }
  assert.ok(shapes.size>30);
});
