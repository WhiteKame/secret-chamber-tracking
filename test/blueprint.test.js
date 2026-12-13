'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const B = require('../docs/blueprint.js');
const G = require('../docs/game.js');
const bot = require('../docs/bot.js');

function seeded(n) {
  return () => ((n=(1664525*n+1013904223)>>>0)/2**32);
}
const room = (x,y)=>({type:'room',x,y});
const passage = (x,y,turn=0)=>({type:'passage',x,y,turn});

test('gate starts with six choices and no player has a role or a private hand', () => {
  const g=B.create(4), v=B.view(g,0);
  assert.equal(B.sites(v).length,6);
  assert.equal(B.sites(v,0).length,0);
  assert.equal(v.remaining,40);
  assert.equal('offer' in v,false);
  for (const key of ['deck','players','rooms','roles','notes']) assert.equal(key in v,false);
  assert.throws(()=>B.finish(g));
});
test('placement follows seat order and rejects occupied, detached and invalid tiles', () => {
  const g=B.create(3);
  const before=structuredClone(g);
  assert.equal(B.apply(g,2,room(2,0)),false);
  for (const cmd of [room(5,5), room(0,0), room(0,1), {...room(1,1),card:0},
    {...room(-1,1),name:'厨房'}, passage(2,0), {type:'skip'}, {type:'wall',a:0,b:1}]) {
    assert.equal(B.apply(g,0,cmd),false);
  }
  assert.deepEqual(g,before);
  assert.ok(B.apply(g,0,room(2,0)));
  assert.deepEqual(g.cells[1],{x:2,y:0});
  assert.equal(B.view(g,1).remaining,39);
  assert.equal(g.current,1);
  assert.equal(B.apply(g,1,room(2,0)),false);
  assert.ok(B.apply(g,1,room(3,-1)));
  assert.ok(B.apply(g,2,room(5,-1)));
  assert.equal(g.current,0);
});
test('corridor rotation controls both placement and future movement',()=>{
  const g=B.create(4,true);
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
  const rng=seeded(18), g=B.create(3);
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
  const g=B.create(3,true);
  for(let i=1;i<=40;i++) assert.ok(B.apply(g,0,room(i*2,0)));
  B.complete(g,seeded(15));
  const deal=G.create(3,seeded(2),B.finish(g));
  const map=G.board(deal);
  assert.ok(map.tiles.find(t=>t.x===80 && t.y===0));
  assert.ok(B.names.includes(deal.rooms[map.tiles.find(t=>t.x===2 && t.y===0).id]));
  assert.equal(Object.keys(map.routes[G.ENTRY]).length,44);
  assert.equal(map.distances(G.ENTRY,1)[0],1);
  assert.ok(!Object.keys(G.distances(G.ENTRY,1)).includes('0'));
});
test('dealing preserves the layout and assigns hidden room names only after confirmation',()=>{
  const rng=seeded(29), g=B.create(4);
  assert.ok(B.apply(g,0,room(-2,0)));
  B.complete(g,rng);
  const game=G.create(4,rng,B.finish(g)), v=G.view(game,0);
  const other=G.create(4,seeded(816),B.finish(g));
  assert.notDeepEqual(other.rooms,game.rooms);
  assert.deepEqual(other.plan,game.plan);
  for(const seat of game.players) {
    const snapshot=G.view(game,seat.id);
    assert.deepEqual(snapshot.rooms,game.rooms.map((name,i)=>game.revealed[i]?name:null));
  }
  assert.equal(v.rooms.filter(Boolean).length,7);
  assert.equal(new Set(game.players.map(p=>p.pos)).size,4);
  assert.equal(game.players[0].pos,G.ENTRY);
  const board=G.board(v);
  assert.equal(board.ordinary.length,40);
  assert.equal(new Set(board.ordinary.map(i=>game.rooms[i])).size,40);
  for (const t of g.cells) {
    const i=board.tiles.find(c=>t.x===c.x && t.y===c.y).id;
    assert.equal(board.tiles[i].kind,t.turn!==undefined?'passage':t===g.cells[0]?'entry':'room');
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
test('drafts, all seat views, saved games and final confirmation contain no room faces',()=>{
  const rng=seeded(451), g=B.create(4);
  const hidden=value=>{
    const json=JSON.stringify(value);
    assert.equal(B.names.some(name=>json.includes(name)),false);
    assert.doesNotMatch(json,/"(name|rooms|deck|offer|card)":/);
  };
  do {
    hidden(g);
    for (let id=0;id<4;id++) hidden(B.view(g,id));
    if (g.stage==='ready') break;
    assert.ok(B.apply(g,g.current,B.pick(g,rng)));
  } while (true);
  hidden(B.finish(g));
});
test('resuming a labelled draft strips its deck and faces but keeps coordinates',()=>{
  const old=B.create(3);
  old.deck=B.names.slice(1);
  old.cells.push({x:2,y:0,name:B.names[0]});
  const restored=B.restore(old);
  assert.deepEqual(restored.cells,[{x:0,y:0},{x:2,y:0}]);
  assert.equal('deck' in restored,false);
  assert.deepEqual(B.view(old,0),B.view(restored,0));
  assert.equal(B.view(restored,1).remaining,39);
  B.complete(restored,seeded(8));
  assert.equal(B.finish(restored).plan.cells.length,44);
});
test('a move reveals its destination to every seat without exposing the other rooms',()=>{
  const draft=B.create(4);
  B.complete(draft,seeded(36));
  const g=G.create(4,seeded(501),B.finish(draft));
  const before=G.view(g,0).rooms;
  assert.ok(G.apply(g,1,{type:'roll'},()=>.99));
  const dest=G.legal(G.view(g,1)).find(a=>a.type==='move' && !before[a.to]).to;
  assert.ok(G.apply(g,1,{type:'move',to:dest}));
  before[dest]=g.rooms[dest];
  for (const {id} of g.players) assert.deepEqual(G.view(g,id).rooms,before);
});
test('new layouts vary, remain connected, and play to completion using their own geometry',()=>{
  const rng=seeded(101), shapes=new Set();
  for (let i=0;i<36;i++) {
    const n=3+i%2;
    const draft=B.create(n);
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
