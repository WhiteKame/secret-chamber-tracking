'use strict';

// UI choices stay local until a tile or a wall is actually placed.
const Builder = (() => {
  const B=Blueprint, A=Art;
  let selected=0, rotation=0;
  function orient(v) {
    return [0,1,2].find(n=>B.sites(v,n).length);
  }
  function reset(v) {
    selected=v.remaining ? 0 : -1;
    rotation=orient(v) ?? 0;
  }
  function input(data,v,dispatch,render) {
    if (v.me!==v.current) return;
    const passage=selected===-1;
    switch (data.build) {
      case 'choose':
        selected=Number(data.i);
        if (selected===-1) rotation=orient(v) ?? 0;
        render();
        break;
      case 'rotate':
        selected=-1;
        rotation=(rotation+1)%3;
        render();
        break;
      case 'place': {
        const x=Number(data.x), y=Number(data.y);
        dispatch(passage ? {type:'passage',turn:rotation,x,y} : {type:'room',x,y});
        break;
      }
      case 'wall': dispatch({type:'wall',a:Number(data.a),b:Number(data.b)}); break;
      case 'skip': dispatch({type:'skip'}); break;
    }
  }

  const passageArt = turn => B.openings(turn).map(n=>
    `<path d="M0 0H48" transform="rotate(${n*60})" stroke="currentColor" stroke-width="10"/>`
  ).join('')+'<circle r="7" fill="currentColor"/>';
  const gate = '<path d="M-17 3V-12Q0-38 17-12V3M-10 3V-10Q0-24 10-10V3M-20 4H20M0-17V4" fill="none" stroke="currentColor" stroke-width="2.5"/>';
  const plus = '<path d="M-8 0H8M0-8V8" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>';
  const roomBack = `<g fill="none" stroke="currentColor" stroke-width="1.7">
    <path d="M-27 0 0-28 27 0 0 28Z M-21 0 0-22 21 0 0 22Z"/>
    <path d="M-19 0Q0-18 19 0Q0 18-19 0Z M-33 0H-23M23 0H33M0-35V-28M0 28V35"/>
    <path d="M-1.5 0A4 4 0 1 1 1.5 0L3.5 6H-3.5Z" fill="currentColor" stroke="none"/>
  </g>`;
  const labelFor = (cells,i) => !i?'正门':cells[i].turn!==undefined?'通道':'未知房间';
  const nameAt = () => selected<0?'通道':'未知房间';
  function blueprint(v,mine,spots) {
    const building=v.stage==='tiles', wallStage=v.stage==='walls';
    const box=A.frame(building?[...v.cells,...B.sites(v) ,...spots]:v.cells,495);
    const pattern=`<defs>
      <linearGradient id="blue-tile" x2=".2" y2="1"><stop stop-color="#315153"/><stop offset="1" stop-color="#132d32"/></linearGradient>
      <linearGradient id="gate-tile" x2=".2" y2="1"><stop stop-color="#fbe1a0"/><stop offset="1" stop-color="#c08b4c"/></linearGradient>
    </defs>`;
    const cells=v.cells.map((t,i)=>{
      const [x,y]=A.xy(t), latest=i===v.cells.length-1 && building;
      const art=!i?gate+'<text y="26">正门</text>':t.turn!==undefined ? passageArt(t.turn) :
        roomBack;
      return `<g class="placed ${!i?'origin':''} ${latest?'latest':''}" transform="translate(${x} ${y})">
        <title>${labelFor(v.cells,i)}</title><path class="face" d="${A.hex}"/><path class="trim" d="${A.hex}" transform="scale(.91)"/>${art}</g>`;
    }).join('');
    const holes=building && mine ? spots.map(({x,y},i)=> {
      const label=`放置${nameAt()} · 位置 ${i+1}`;
      return `<g class="site" role="button" aria-label="${label}" tabindex="0" data-build="place" data-x="${x}" data-y="${y}" transform="translate(${A.xy({x,y}).join(' ')})">
        <title>${label}</title><path d="${A.hex}" class="pad"/><g class="site-plus">${plus}</g>
        <g class="ghost">${selected<0 ? passageArt(rotation) : roomBack}</g></g>`;
    }).join('') : '';
    const walls=v.walls.map(([a,b])=>A.brick(v.cells[a],v.cells[b])).join('');
    const connectors=wallStage && mine ? B.wallSites(v).map(({a,b})=>{
      const [x,y]=A.xy(v.cells[a]), [u,w]=A.xy(v.cells[b]);
      const desc=`在${labelFor(v.cells,a)}（${a+1}）与${labelFor(v.cells,b)}（${b+1}）之间筑墙`;
      return `<g class="edge" tabindex="0" role="button" aria-label="${desc}" data-build="wall" data-a="${a}" data-b="${b}" transform="translate(${(x+u)/2} ${(y+w)/2})">
        <title>${desc}</title><circle r="24" fill="transparent"/><circle class="join" r="13"/>${plus}</g>`;
    }).join('') : '';
    return `<svg class="map draft" style="--board-width:${box[2]}px" viewBox="${box.join(' ')}" aria-label="庄园布置图">${pattern}${holes}${cells}${walls}${connectors}</svg>`;
  }
  function controls(v, mine, spots, mode, btn) {
    if (v.stage==='ready') {
      return `<h2>庄园已落成</h2><p>确认后才会随机分配房间名称。除玩家起始位置外，房间都将保持背面朝上。</p>
        ${mode==='guest'?'<p>等待房主确认地图并发牌。</p>':btn('deal','确认并开局','next','gold bevel full')}`;
    }
    const actor=v.solo?'独自布置':mode==='pass'?`轮到 ${v.current+1} 号玩家`:
      mine?'轮到你了':v.bots.includes(v.current)?`电脑 ${v.current+1} 正在布置`:`等待 ${v.current+1} 号玩家`;
    const title=`<h2>${actor}</h2>`;
    if (v.stage==='walls') {
      return `${title}<p>点击两块地板间的金色「＋」筑墙。所有人连续跳过即可结束。</p>
        <p class="micro">只显示能保持全图连通的位置。${v.passes?`已连续跳过 ${v.passes} 次。`:''}</p>
        ${mine?`<button class="dark bevel full" data-build="skip">${v.solo?'结束筑墙':'跳过本次筑墙'}</button>`:''}`;
    }
    const card=(name,i)=>`<button data-build="choose" data-i="${i}" class="pick-tile ${i===selected?'chosen':''}" aria-pressed="${i===selected}" ${mine?'':'disabled'}>
      <svg viewBox="-52 -58 104 116" aria-hidden="true"><path d="${A.hex}"/>
        ${i===-1?passageArt(rotation):roomBack}</svg>
      <span>${name}</span><small>余 ${i===-1?3-v.passages:v.remaining}</small></button>`;
    let help='点击「＋」放置一间背面朝上的房间，也可以选择通道。';
    if (v.solo) help='点击「＋」放置一间背面朝上的房间。可改放通道或撤销上一步。';
    if (selected<0) help=spots.length?'选择能连通至少两侧的位置。可旋转通道改变开口方向。':
      orient(v)===undefined?'还没有能接通两侧的位置，请先放置普通房间。':'此朝向暂无位置，试试旋转通道。';
    return `${title}<p>${mine ? help : '请等待当前玩家放置地板。'}</p>
      <div class="tiles-offer">${v.remaining?card('未知房间',0):''}${v.passages<3?card('通道',-1):''}</div>
      ${selected<0 && mine ? `<button class="small rotate" data-build="rotate">${A.icon('switch')}旋转通道 60°</button>`:''}`;
  }
  function render(table,v,{mode,zoom,canUndo,btn,ibtn}) {
    const mine=v.me===v.current, spots=B.sites(v,selected<0?rotation:undefined);
    const box=table.querySelector('.mapbox');
    const prev=box && box.classList.contains('zoom') ? [box.scrollLeft,box.scrollTop] : null;
    const chairs=Array.from({length:v.solo?1:v.count},(_,i)=>{
      const note=v.bots.includes(i)?'电脑':i===v.me && mode!=='pass'?'你':'玩家';
      return `<span class="${i===v.current?'current':''}"><b>${i+1}</b>${note}</span>`;
    }).join('');
    const progress=`<span>房间 <b>${40-v.remaining}</b>/40</span><span>通道 <b>${v.passages}</b>/3</span><span>砖墙 <b>${v.walls.length}</b>/${B.MAX_WALLS}</span>`;
    const title={tiles:'拼接地板',walls:'布置砖墙',ready:'确认地图'}[v.stage];
    const tools=`${mode!=='guest' && v.stage!=='ready'?btn('fill','自动补全','random','quiet'):''}
      ${canUndo?btn('undo','撤销上一步','back','quiet'):''}`;
    table.innerHTML=`<header>
      <div class="brand"><img src="assets/seal.svg" alt="">密室追踪</div>
      <div class="round">布置庄园</div>
      <nav>${ibtn('sound','mute','音效')}${ibtn('rules','book','布置规则')}${ibtn('exit','exit','退出')}</nav>
    </header>
    <div class="studio">
      <section class="draft-area">
        <div class="count-row">${progress}${ibtn('zoom',zoom?'shrink':'zoom',zoom?'缩小地图':'放大地图')}</div>
        <div class="mapbox ${zoom?'zoom':''}">${blueprint(v,mine,spots)}</div>
        <div class="draft-status">${v.stage==='tiles' && mine?`正在放置　<strong>${nameAt()}</strong>`:title}</div>
      </section>
      <aside class="rail blueprint-panel">
        <div class="steps">${['拼接地板','布置砖墙','确认地图'].map((s,i)=>`<span class="${s===title?'active':''}">0${i+1} ${s}</span>`).join('')}</div>
        ${v.solo || v.stage==='ready'?'':`<div class="chairs">${chairs}</div>`}
        <section aria-live="polite" class="builder-actions">${controls(v,mine,spots,mode,btn)}</section>
        ${tools.trim()?`<div class="build-links">${tools}</div>`:''}
      </aside>
    </div>`;
    if (zoom) {
      const el=table.querySelector('.mapbox');
      el.scrollTo(...(prev||[(el.scrollWidth-el.clientWidth)/2,(el.scrollHeight-el.clientHeight)/2]));
    }
  }
  return {render,input,reset};
})();
