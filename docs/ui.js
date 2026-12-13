'use strict';
const Art = (() => {
  const paths = {
    person: 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0Z',
    group: 'M13 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0M2 20v-1a7.5 6 0 0 1 15 0v1ZM16 5a3 3 0 1 1 0 6m2 3q4 1 4 6h-2',
    switch: 'M3 8h17l-5-5m6 13H4l5 5',
    book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
    sound: 'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q7 7 0 14',
    mute: 'M2 9h4l6-5v16l-6-5H2zM16 9l6 6m0-6-6 6',
    screen: 'M3 9V3h6m6 0h6v6M9 21H3v-6m18 0v6h-6',
    shrink: 'M8 3v5H3m18 0h-5V3M3 16h5v5m8 0v-5h5',
    close: 'M5 5l14 14M5 19 19 5', exit: 'M10 4H4v16h6M9 12h12m-5-5 5 5-5 5',
    arrow: 'M4 12h16m-6-6 6 6-6 6', back: 'M20 12H4m6-6-6 6 6 6',
    next: 'M6 4l12 8-12 8z', check: 'M3 12l6 6L21 5',
    dice: 'M12 2 1.8 19l12.3 3 8-4.4zM12 2l2.1 20m0 0L2 19',
    file: 'M5 2h9l5 5v15H5zM14 2v6h5M9 12h6m-6 4h4',
    search: 'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0M15.5 15.5l6 6',
    killer: 'M2 12q10-14 20 0-10 14-20 0M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M4 22 20 2',
    witness: 'M12 2Q8 5 3.5 5V11Q4 19 12 22q8-3 8.5-11V5Q16 5 12 2M8.5 12l2.5 2.5 5-5',
    random: 'M2 6h3q3 0 7 6t7 6h3m-4-4 4 4-4 4M2 18h3q2 0 4-3m6-6q2-3 4-3h3m-4-4 4 4-4 4',
    evidence: 'M3 6h18v14H3zM3 7l9 7 9-7M3 19l6-7m6 0 6 7',
    pin: 'M19 10q0 5-7 12-7-7-7-12a7 7 0 0 1 14 0M14 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
    copy: 'M8 8h12v13H8zM16 5V2H4v14h1',
    zoom: 'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0M15.5 15.5l6 6M7 10.5h7M10.5 7v7',
    lock: 'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3',
    card: 'M6 3h12v18H6zM12 7l3 5-3 5-3-5z',
    clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 6v6l4 2'
  };
  function icon(key) {
    if (key === 'github') return '<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="M12 1a11 11 0 0 0-3.48 21.44c.55.1.75-.24.75-.53v-2.1c-3.06.66-3.71-1.3-3.71-1.3-.5-1.28-1.22-1.61-1.22-1.61-1-.68.08-.67.08-.67 1.1.08 1.69 1.14 1.69 1.14.98 1.68 2.57 1.2 3.2.91.1-.71.39-1.2.7-1.47-2.44-.28-5.01-1.22-5.01-5.44 0-1.2.43-2.19 1.14-2.96-.11-.28-.49-1.4.11-2.92 0 0 .93-.3 3.03 1.13a10.4 10.4 0 0 1 5.5 0c2.1-1.42 3.02-1.13 3.02-1.13.6 1.52.22 2.64.11 2.92.71.77 1.14 1.76 1.14 2.96 0 4.23-2.58 5.16-5.03 5.43.4.34.75 1.01.75 2.04v3.07c0 .3.2.64.76.53A11 11 0 0 0 12 1"/></svg>';
    return `<svg class="ico" viewBox="0 0 24 24" fill="none" aria-hidden="true" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key] || paths.card}"/></svg>`;
  }
  const colors = ['#ffd586', '#63ddc0', '#ff8980', '#b9b3ff'];
  const portrait = id => `<i class="portrait face${id}" style="--person:${colors[id]}"></i>`;
  const xy = t=>[50*t.x, Math.sqrt(3)*50*t.y];
  function frame(cells, min=0) {
    const {left,right,top,bottom} = Blueprint.bounds(cells);
    const [x,y]=xy({x:left,y:top}),[u,w]=xy({x:right,y:bottom});
    const width=Math.max(min,u-x+110), height=Math.max(min*.75,w-y+128);
    return [(x+u-width)/2,(y+w-height)/2,width,height];
  }
  const hex = 'M0-55 47.63-27.5V27.5L0 55-47.63 27.5V-27.5Z';
  function brick(a,b) {
    const [x,y]=xy(a),[u,w]=xy(b);
    const angle=Math.atan2(w-y,u-x)*180/Math.PI;
    return `<g transform="translate(${(x+u)/2} ${(y+w)/2}) rotate(${angle})" pointer-events="none"><rect x="-4" y="-26" width="8" height="52" rx="1" fill="#b26b48" stroke="#fbb882" stroke-width="1.4"/><path d="M-3-13H3M-3 0H3M-3 13H3" stroke="#623e32" stroke-width="2"/></g>`;
  }
  function board(v, focus = -1) {
    const G = Chamber;
    const { tiles, channels, walls }=G.board(v);
    const moving = v.phase === 'move' && v.current === v.me;
    const steps = moving ? G.reachable(v) : {};
    const me = v.players[v.me];
    const hint = me.cards[focus];
    const tokenPaint = colors.map((c,i) => `<pattern id="token${i}" width="1" height="1" viewBox="${i%2*100} ${Math.floor(i/2)*100} 100 100"><image href="assets/characters.png" width="200" height="200"/></pattern>`).join('');
    const defs = `<defs>${tokenPaint}
      <linearGradient id="back" x2=".35" y2="1"><stop stop-color="#1c393d"/><stop offset="1" stop-color="#0e2227"/></linearGradient>
      <linearGradient id="lit" x2=".1" y2="1"><stop stop-color="#f6dea8"/><stop offset="1" stop-color="#be9453"/></linearGradient>
      <linearGradient id="front" x2=".1" y2="1"><stop stop-color="#736448"/><stop offset="1" stop-color="#3e362c"/></linearGradient>
      <path id="tile" d="${hex}"/>
      <g id="lock" fill="none" stroke="currentColor">
        <path d="M-18 0 0-20 18 0 0 20Z M-12 0 0-14 12 0 0 14Z"/>
        <path d="M-1.5-1A3.5 3.5 0 1 1 1.5-1L3 6H-3Z" fill="currentColor"/>
      </g>
    </defs>`;
    const cells = tiles.map(t => {
      const id = t.id, [x,y] = xy(t), open = v.rooms[id], can = id in steps;
      const here = v.players.filter(p => p.pos === id);
      const markers = v.players.flatMap(p => [
        ...(p.evidence === id ? [{ p, icon: 'evidence' }] : []),
        ...(p.alibis.includes(id) ? [{ p, icon: 'file' }] : [])
      ]);
      const match = open && me.cards.some(c => c.name === open);
      const hot = hint && (open ? hint.name === open : t.zone === hint.zone);
      const passage = channels[id];
      const classes = ['cell', open ? 'open' : '', can ? 'available' : '', t.kind,
        match || hot ? 'target' : '', id === me.pos ? 'mine' : ''].join(' ');
      const hasToken = here.length > 0;
      let art = '';
      if (passage) art = passage.map(n => `<path d="M0 0H47" transform="rotate(${60*n})" stroke="currentColor" stroke-width="10" opacity=".65"/>`).join('') + '<circle r="6" fill="currentColor"/>';
      if (!open) art = '<use href="#lock" opacity=".72"/>';
      else if (t.kind === 'entry' && !hasToken) art = '<path d="M-17 3V-12Q0-38 17-12V3M-10 3V-10Q0-24 10-10V3M-20 4H20M0-17V4" stroke="currentColor" stroke-width="2" fill="none"/>';
      if (hasToken) art += here.map((p,i) => {
        const many = here.length > 1;
        const offset = many ? ((i % 2) - .5) * 34 : 0;
        const h = here.length > 2 ? -21 + Math.floor(i/2)*30 : -8;
        return `<g transform="translate(${offset},${h})">
          <circle r="${many ? 16 : 24}" stroke="${colors[p.id]}" stroke-width="3.6" fill="url(#token${p.id})"/>
          ${p.id===v.me ? '<path d="M-6 -2 0 5 6-2Z" fill="#fff8dc" stroke="#412c11" transform="translate(0 -31)"/>' : ''}</g>`;
      }).join('');
      if (open && !passage) art += `<text y="${here.length > 2 ? 40 : hasToken ? 35 : t.id===G.ENTRY ? 26 : 6}">${open}</text>`;
      if (markers.length) art += markers.map(({p,icon:key},n) => `<g transform="translate(${(n-(markers.length-1)/2)*22} ${hasToken ? -35 : -22})">
        <circle r="12" fill="#0b1b20" stroke="${colors[p.id]}"/>
        <path d="${paths[key]}" transform="translate(-9 -9) scale(.75)" fill="none" stroke="${colors[p.id]}" stroke-width="2.3"/></g>`).join('');
      if (can) art += `<text class="cost" x="31" y="-15">${steps[id]}</text>`;
      if (me.failed.includes(id)) art += '<text class="fail" x="-30" y="22">×</text>';
      const desc = [open || '未知房间', t.zone, ...here.map(p => p.name), ...markers.map(m => m.p.name+(m.icon==='file'?'的证明':'的物证')), can ? `可用 ${steps[id]} 步抵达` : ''].filter(Boolean).join(' · ');
      return `<g transform="translate(${x} ${y})" class="${classes}" data-cell="${id}" role="button" tabindex="${can ? 0 : -1}" aria-label="${desc}">
        <title>${desc}</title><use class="ground" href="#tile"/>
        <use class="inlay" href="#tile" transform="scale(.91)"/>${art}</g>`;
    }).join('');
    const barriers = walls.map(([a,b])=>brick(tiles[a],tiles[b])).join('');
    const box=frame(tiles);
    return `<svg xmlns="http://www.w3.org/2000/svg" aria-label="庄园地图" class="map" style="--board-width:${box[2]}px" viewBox="${box.join(' ')}">${defs}${cells}${barriers}</svg>`;
  }
  return { icon, colors, portrait, board, xy, hex, frame, brick };
})();
