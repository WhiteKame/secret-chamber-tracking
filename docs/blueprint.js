'use strict';

// A public construction round precedes dealing. Coordinates are unbounded,
// with doubled horizontal units so all six neighbours use integer arithmetic.
const Blueprint = (() => {
  const ENTRY = 41, MAX_WALLS = 11, TOTAL = 44;
  const names = ('藏书室 餐厅 温室 主卧 客卧 游戏室 酒窖 露台 旧仓库 舞厅 画廊 日光室 缝纫室 育婴室 洗衣房 密室 书房 浴室 会客厅 厨房 花园 阳台 地下室 琴房 衣帽间 阅览室 客厅 办公室 阁楼 长廊 壁炉厅 祈祷室 茶室 台球室 钟楼 更衣室 门房 展览厅 储藏室 放映厅').split(' ');
  const directions = [[2,0],[1,1],[-1,1],[-2,0],[-1,-1],[1,-1]];
  const openings = turn => [0,2,3,5].map(n => (n+turn)%6);
  const accepts = (cell, dir) => cell.turn === undefined || openings(cell.turn).includes(dir);
  const shuffle = (list, rng = Math.random) => {
    const arr = list.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };

  // The same graph is used when placing walls, computing moves, and routing bots.
  function graphFor(cells, walls) {
    const at = new Map(cells.map(({x,y},i) => [[x,y].join(),i]));
    const closed = new Set(walls.map(([a,b])=>Math.min(a,b)*TOTAL+Math.max(a,b)));
    return cells.map((t,id) => directions.flatMap(([dx,dy],d) => {
      const to = at.get([t.x+dx,t.y+dy].join());
      if (to===undefined || !accepts(t,d) || !accepts(cells[to],(d+3)%6)) return [];
      return [{to, wall:closed.has(Math.min(id,to)*TOTAL+Math.max(id,to))}];
    }));
  }

  function walk(graph, from, max=Infinity, blocked=[], pass=false, skip=null) {
    const dist = { [from]:0 }, queue = [from];
    for (const id of queue) {
      if (dist[id]>=max || (id!==from && blocked.includes(id))) continue;
      for (const {to,wall} of graph[id]) {
        if ((wall && !pass) || to in dist || (skip && skip.includes(id) && skip.includes(to))) continue;
        queue.push(to);
        dist[to] = dist[id]+1;
      }
    }
    delete dist[from];
    return dist;
  }

  function bounds(cells) {
    const xs=cells.map(t=>t.x), ys=cells.map(t=>t.y);
    return { left:Math.min(...xs), right:Math.max(...xs), top:Math.min(...ys), bottom:Math.max(...ys) };
  }
  const cache = new WeakMap();
  function geometry(plan) {
    if (cache.has(plan)) return cache.get(plan);
    const {cells,walls} = plan, graph = graphFor(cells,walls), channels = {};
    const {left,right,top,bottom} = bounds(cells);
    const tiles = cells.map(({x,y,turn},id) => {
      if (turn!==undefined) channels[id] = openings(turn);
      const kind = id===ENTRY ? 'entry' : channels[id] ? 'passage' : 'room';
      const row = (y-top+.5)/(bottom-top+1);
      const zone = (x<(left+right)/2?'西':'东') + (row<.3?'北区':row>.7?'南区':'区');
      return {x,y,id,kind,zone};
    });
    const distances = (...args) => walk(graph,...args);
    const routes = tiles.map(t => ({ ...distances(t.id), [t.id]:0 }));
    const ordinary = tiles.filter(t=>t.kind==='room').map(t=>t.id);
    const obj={tiles,walls,channels,distances,routes,ordinary};
    cache.set(plan,obj);
    return obj;
  }

  function create(count, solo=false, rng=Math.random) {
    if (![3,4].includes(count)) throw Error('无效的玩家人数');
    return {phase:'build',stage:'tiles',count,solo,seq:0,current:0,
      cells:[{x:0,y:0,name:'正门'}], deck:shuffle(names,rng), walls:[], passes:0, passages:0};
  }
  function view(g, me) {
    const {phase,stage,count,solo,seq,current,cells,walls,passes,passages}=g;
    return {phase,stage,count,solo,seq,current,cells,walls,passes,passages,me,
      offer:g.deck.slice(0,3),remaining:g.deck.length};
  }

  // Each free hex accumulates the directions leading back into the existing floor.
  function frontier(v) {
    const taken = new Set(v.cells.map(t=>[t.x,t.y].join())), free = new Map();
    for (const t of v.cells) directions.forEach(([dx,dy],d) => {
      if (!accepts(t,d)) return;
      const x=t.x+dx, y=t.y+dy, key=[x,y].join();
      if (taken.has(key)) return;
      if (!free.has(key)) free.set(key,{x,y,edges:[]});
      free.get(key).edges.push((d+3)%6);
    });
    return Array.from(free.values());
  }
  function sites(v, turn) {
    if (v.stage!=='tiles') return [];
    if (turn===undefined) return v.remaining ? frontier(v) : [];
    if (v.passages>=3 || ![0,1,2].includes(turn)) return [];
    return frontier(v).filter(t=>t.edges.filter(d=>openings(turn).includes(d)).length>=2);
  }
  function wallSites(v) {
    if (v.stage!=='walls') return [];
    const graph=graphFor(v.cells,v.walls), choices=[];
    const enough=i=>v.cells[i].turn===undefined || graph[i].filter(n=>!n.wall).length>2;
    graph.forEach((links,a)=>links.forEach(({to:b,wall})=>{
      if (wall || a>=b || !enough(a) || !enough(b)) return;
      if (walk(graph,a,Infinity,[],false,[a,b])[b]!==undefined) choices.push({a,b});
    }));
    return choices;
  }
  function apply(g, seat, action) {
    if (g.phase!=='build' || g.stage==='ready' || g.current!==seat || !action) return false;
    if (g.stage==='tiles') {
      const {type,x,y,turn,card} = action;
      const passage=type==='passage';
      if (passage ? ![0,1,2].includes(turn) :
          type!=='room' || !Number.isInteger(card) || card<0 || card>=Math.min(g.deck.length,3)) return false;
      if (!sites(view(g,seat),passage?turn:undefined).some(t=>t.x===x && t.y===y)) return false;
      if (passage) {
        g.cells.push({x,y,turn,name:'通道'});
        g.passages++;
      } else g.cells.push({x,y,name:g.deck.splice(card,1)[0]});
      if (g.cells.length===TOTAL) g.stage='walls';
    } else if (action.type==='skip') {
      g.passes++;
    } else if (action.type==='wall') {
      const {a,b}=action;
      if (!wallSites(g).some(pair=>pair.a===a && pair.b===b)) return false;
      g.walls.push([a,b]);
      g.passes=0;
    } else return false;
    g.seq++;
    if (g.stage==='walls' && (g.walls.length>=MAX_WALLS ||
        g.passes>=(g.solo?1:g.count) || !wallSites(g).length)) g.stage='ready';
    g.current = g.solo || g.stage==='ready' ? 0 : (seat+1)%g.count;
    return true;
  }

  function pick(g,rng=Math.random) {
    const select = list => list[Math.floor(rng()*list.length)];
    const v=view(g,g.current);
    if (g.stage==='walls') {
      const safe=wallSites(v);
      return safe.length ? {type:'wall',...select(safe)} : {type:'skip'};
    }
    const candidates=frontier(v);
    if (!g.deck.length || (g.passages<3 && g.cells.length>=7+g.passages*12)) {
      const options=candidates.flatMap(t=>[0,1,2].flatMap(turn=>
        t.edges.filter(d=>openings(turn).includes(d)).length>=2 ?
          [{type:'passage',turn,x:t.x,y:t.y}] : []));
      if (options.length) return select(options);
    }
    // Prefer clusters with multiple paths but also grow new wings of the house.
    const ranked=candidates.map(t=>({t,score:Math.min(3,t.edges.length)*.34+rng()*1.6
      -Math.hypot(t.x/2,t.y*.866)*.11})).sort((a,b)=>b.score-a.score);
    const {x,y}=ranked[0].t;
    return {type:'room',x,y,card:0};
  }
  function complete(g,rng=Math.random) {
    while (g.stage!=='ready') {
      if (!apply(g,g.current,pick(g,rng))) throw Error('没有合法的布置位置');
    }
  }

  // Store geometry separately from the room faces. Never send the latter to a
  // player after turnover until they are revealed. Keep the original gate ID.
  function finish(g) {
    if (g.stage!=='ready' || g.cells.length!==TOTAL) throw Error('地图尚未完成');
    const ids=g.cells.map((_,i)=>i===0 ? ENTRY : i<=ENTRY ? i-1 : i);
    const cells=[],rooms=[];
    g.cells.forEach(({x,y,turn,name},i)=>{
      cells[ids[i]]=turn===undefined?{x,y}:{x,y,turn};
      rooms[ids[i]]=name;
    });
    const walls=g.walls.map(([a,b])=>[ids[a],ids[b]]);
    return {plan:{cells,walls},rooms};
  }
  function validCells(cells) {
    return Array.isArray(cells) && cells.length>0 && cells.length<=TOTAL &&
      cells.every(c=>c && Number.isInteger(c.x) && Number.isInteger(c.y) && Math.abs(c.x)<90 &&
        Math.abs(c.y)<45 && (c.turn===undefined || [0,1,2].includes(c.turn))) &&
      new Set(cells.map(c=>[c.x,c.y].join())).size===cells.length;
  }
  function validLayout(layout) {
    return !!layout && validCells(layout.cells) && Array.isArray(layout.walls) &&
      layout.walls.length<=MAX_WALLS && layout.walls.every(pair=>Array.isArray(pair) &&
        pair.length===2 && pair.every(i=>Number.isInteger(i) && !!layout.cells[i]));
  }
  return {create,view,apply,pick,complete,finish,geometry,sites,wallSites,openings,bounds,
    validLayout,shuffle,names,ENTRY,MAX_WALLS,TOTAL};
})();
if (typeof module!=='undefined') module.exports=Blueprint;
