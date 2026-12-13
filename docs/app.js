'use strict';
(() => {
  const G = Chamber, { icon, portrait, colors } = Art;
  const $ = s => document.querySelector(s);
  const home = $('#home'), table = $('#table'), dialog = $('#dialog');
  const saveKey = 'chamber.v1.local';
  const load = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  function save(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch { if (key === saveKey && value) toast('本浏览器无法保存进度，请保持页面打开。'); }
  }
  let game, mode, seat, bots = [], v, timer, net, lobby, count = 4, choice = 'detective';
  let focusCard = -1, zoom = false, audio, sound = !!load('chamber.sound'), timeout;
  const isLocal = () => mode === 'solo' || mode === 'pass';
  let setupMode='round', historyOfMoves=[];
  const building = () => game?.phase==='build';
  const cmd = (type, value, label, style = 'gold bevel') =>
    `<button class="${style}" data-action="${type}" data-value="${value}">${label}</button>`;
  const btn = (op, text, glyph = '', style = 'small') =>
    `<button data-do="${op}" class="${style}">${glyph ? icon(glyph) : ''}${text}</button>`;
  const ibtn = (op, glyph, text) =>
    `<button class="icon" data-do="${op}" aria-label="${text}" title="${text}">${icon(glyph)}</button>`;
  function toast(message) {
    clearTimeout(timeout);
    if (dialog.open) {
      let note = $('#modal-note');
      if (!note) {
        note = document.createElement('p');
        note.id = 'modal-note';
        note.setAttribute('role','status');
        dialog.querySelector('.sheet').append(note);
      }
      note.textContent = message;
      timeout = setTimeout(() => note.remove(), 3200);
      return;
    }
    $('#toast').textContent = message;
    $('#toast').classList.add('on');
    timeout = setTimeout(() => $('#toast').classList.remove('on'), 3200);
  }
  // A short filtered noise burst for a die or a button. No recordings or music.
  function clickFx(dice) {
    if (!sound || !window.AudioContext) return;
    try {
      audio ||= new AudioContext();
      if (audio.state === 'suspended') audio.resume();
      const length = Math.floor(audio.sampleRate * .04);
      const buffer = audio.createBuffer(1, length, audio.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = (Math.random() - .5) * .28 * Math.exp(-6 * i / length);
      for (const delay of dice ? [0, .048, .12, .215] : [0]) {
        const source = audio.createBufferSource(), filter = audio.createBiquadFilter();
        source.buffer = buffer;
        filter.frequency.value = dice ? 1300 + Math.random() * 1600 : 840;
        source.connect(filter).connect(audio.destination);
        source.start(audio.currentTime + delay);
      }
    } catch { sound = false; }
  }
  function tools() {
    document.querySelectorAll('[data-do="sound"]').forEach(b => {
      b.innerHTML = icon(sound ? 'sound' : 'mute');
      b.title = b.ariaLabel = sound ? '关闭音效' : '开启音效';
      b.setAttribute('aria-pressed', String(sound));
    });
    const screen = $('[data-do="screen"]');
    screen.hidden = !document.fullscreenEnabled;
    screen.innerHTML = icon(document.fullscreenElement ? 'shrink' : 'screen');
    screen.title = screen.ariaLabel = document.fullscreenElement ? '退出全屏' : '全屏';
  }
  document.addEventListener('fullscreenchange', tools);
  document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); });
  tools();

  function modal(title, content, dismiss = 'close', style = '') {
    dialog.dataset.dismiss = dismiss;
    dialog.className = style;
    dialog.innerHTML = `<div class="sheet">${dismiss ? ibtn(dismiss, 'close', '关闭') : ''}
      <h2 id="modal-title">${title}</h2>${content}</div>`;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }
  function close() { dialog.close(); dialog.innerHTML = ''; }
  dialog.addEventListener('cancel', e => { e.preventDefault(); if (dialog.dataset.dismiss) handle(dialog.dataset.dismiss); });
  dialog.addEventListener('click', e => {
    if (e.target === dialog && dialog.dataset.dismiss) handle(dialog.dataset.dismiss);
  });
  const identity = {
    detective: ['侦探', 'search', '前期探索庄园。全场放下两份不在场证明后，查验物证，抢在真凶逃离前破案。'],
    killer: ['真凶', 'killer', '独处时布置两份不在场证明和一份物证，再回到正门逃脱。最后指认错误也能获胜。'],
    witness: ['目击者', 'witness', '布置证明和物证来洗清嫌疑，拦住可疑宾客。侦探破案时，所有目击者一同获胜。'],
    random: ['随机', 'random', '和其他人一起随机抽取身份。只有侦探的身份公开。']
  };
  const rulePages = [
    ['布置庄园', `<h3>从正门开始</h3><p>房间牌始终背面朝上。轮到你时，点击已有地块旁的「＋」放置一间未知房间。棋盘随摆放方向延伸。通道可以旋转，每次须接通至少两个已有地块，后续也只能沿开口拼接。</p>
      <h3>设置砖墙</h3><p>放齐 40 间房与 3 条通道后，点击相邻地块之间的金色标记筑墙。会隔断地图或堵住通道的边不会亮起。最多放 11 面墙，所有人连续跳过也能提前结束。</p>
      <h3>确认地图并发牌</h3><p>确认后才随机分配房间名称，并发放身份、技能和不在场证明。开局只翻开玩家所在的房间，其余房间须靠移动或「洞察」翻开。布置不计入 20 轮。</p>`],
    ['身份与胜负', `<p>每局 3 至 4 人，含一名侦探、一名真凶和一至两名目击者。侦探公开身份，其他人均为嫌疑人，只能通过行动表明立场。</p>
      ${['detective','killer','witness'].map(k => `<h3>${icon(identity[k][1])}${identity[k][0]}</h3><p>${identity[k][2]}</p>`).join('')}
      <h3>天亮前的指认</h3><p>每轮从薇拉开始，侦探最后行动。第 20 轮侦探行动结束，若尚未分出胜负，必须指认一人。猜对则侦探和目击者胜，否则真凶胜。</p>`],
    ['如何行动', `<h3>一 · 掷骰移动</h3><p>掷四面骰，点击亮起的六边形移动 1 至骰面点数步。到达时翻开房间。不能穿过其他玩家，进入其所在房间就会停下。砖墙不能穿过，通道须沿标出的线路行走。</p>
      <h3>二 · 布置或查验</h3><p>嫌疑人须独处，每回合至多尝试一次。前往手牌指定的房间放下不在场证明。点击手牌可高亮该区域。物证可放在任意普通房间。正门和通道不能放牌。</p>
      <p>侦探在全场累计两份证明后，可在物证所在房间选择一份查验。成功查到真凶的物证则立即获胜。查验结果仅侦探可见，已排除的物证仍留在地图上。</p>
      <h3>三 · 判定并结束</h3><p>十面骰大于六面骰才成功。证明失败会换牌，物证失败后自己须换房间尝试。查验失败可以下次再来。无论是否行动，都要点击「结束回合」。</p>`],
    ['地图与技能', `<p>金色房间可以移动，角落数字表示最少步数。地图上的头像代表玩家，标记颜色对应其主人。点击不可达的房间可查看详情。</p>
      <h3>${icon('file')}不在场证明　${icon('evidence')}物证</h3><p>钥匙孔代表未知房间。浅绿色边框表示你的目标范围，红叉表示你曾在此布置物证失败。出口是金色拱门标记的正门。</p>
      <h3>${icon('card')}一次性技能</h3><p>侦探有 3 张技能，其他人各 1 张。每回合限一张。移动类在掷骰后使用，「再试」在布置或查验前使用。</p>
      ${Object.values(G.skills).map(([n,d]) => `<p><strong>${n}</strong>　${d}。</p>`).join('')}`]
  ];
  function rules(index = 0) {
    modal('游戏规则', `<div class="picks">${rulePages.map(([name],i) => btn('rules'+i, name, '', i===index?'selected':'')).join('')}</div>
      <div class="reading">${rulePages[index][1]}</div>`, 'close', 'wide');
  }
  const sizes = () => `<div class="pickrow"><label>本局人数</label><div class="picks">
    ${[3,4].map(n=>btn('size'+n, n+' 人', '', count===n?'selected':'')).join('')}</div></div>`;
  const layoutOptions = () => {
    const options = mode==='solo' ? [['round','轮流布置'],['own','独自布置'],['auto','随机生成']] :
      [['round','轮流布置'],['auto','随机生成']];
    return `<div class="map-choice"><div class="picks">${options.map(([k,name])=>
      btn('layout-'+k,name,'',k===setupMode?'selected':'')).join('')}</div>
      <p class="micro">${setupMode==='auto'?'随机拼出全新地图，直接开始对局。':setupMode==='own'?'由你摆放所有地块，可随时自动补全。':'从正门开始，每人轮流放一块，再布置砖墙。'}</p></div>`;
  };
  function setup() {
    const solo = mode === 'solo';
    modal(solo ? '单人游戏' : '同屏轮玩', sizes() + layoutOptions() + (solo ?
      `<div class="role-options">${Object.entries(identity).map(([k,[title,glyph]]) =>
        btn('role-'+k,title,glyph,k===choice?'selected':'')).join('')}</div>
        <p class="hint">${identity[choice][2]}</p><p class="subtle">其他 ${count-1} 位玩家由电脑扮演。</p>` :
      `<div class="faces">${G.names.slice(0,count).map((n,i)=>portrait(i)).join('')}</div>
        <p class="hint">${count} 位玩家共用这台设备，先约定座位顺序。换人时会遮住手牌，交给下一位玩家后再查看身份。</p>`)
      + (load(saveKey) ? '<p class="warning">开始新局会覆盖本机上次的进度。</p>' : '')
      +btn('begin',setupMode==='auto'?'进入庄园':'开始布置','next','gold bevel full'));
  }
  function menu() {
    clearTimeout(timer);
    net?.close();
    net = game = mode = v = lobby = null;
    historyOfMoves=[];
    setupMode='round';
    table.classList.remove('planning');
    zoom = false;
    focusCard = -1;
    close();
    table.hidden = true;
    table.innerHTML = '';
    home.hidden = false;
    document.body.classList.remove('playing');
    const saved = load(saveKey);
    $('#resume').hidden = !saved;
    if (saved) $('#resume').innerHTML = `${icon('clock')}继续${saved.mode==='solo'?'单人':'同屏'}${saved.game.phase==='build'?'布置 · 已放 '+(saved.game.cells.length-1)+' 块':'对局 · 第 '+Number(saved.game.round)+' 轮'}`;
    if (location.hash.startsWith('#join=')) {
      try { history.replaceState(null,'',location.pathname+location.search); } catch { /* file URLs */ }
    }
  }

  function online(code = '') {
    mode = 'online';
    modal('好友联机', `<p class="subtle">邀请朋友加入，空位可以由电脑补齐。</p>${sizes()}${layoutOptions()}
      ${btn('host','创建房间','group','gold bevel full')}
      <div class="split">或使用房间码</div>
      <form id="join"><input id="invite" aria-label="房间码" autocomplete="off" maxlength="8" spellcheck="false" placeholder="8 位房间码" value="${Rooms.valid(code) ? code : ''}"><button class="dark bevel">加入</button></form>
      <p class="fine">创建或加入时使用 PeerJS 公共服务建立 WebRTC 连接。房主设备持有完整对局，连接双方可能获知对方的网络地址。请只与信任的朋友分享房间码。</p>`);
  }
  function connect(id) {
    mode = id ? 'guest' : 'host';
    modal('正在连接', '<p class="subtle">正在建立房间连接…</p>', 'menu');
    net = Rooms.connect(id, count, {
      lobby(info) {
        lobby = info;
        const hosting = mode === 'host', code = net.id;
        modal(hosting ? '邀请好友' : '已加入房间', `<div class="invite">${code}</div>
          <div class="center">${btn('copy','复制房间码','copy')}${location.protocol.startsWith('http') ? btn('link','复制链接','copy') : ''}</div>
          <p class="hint">${info.manual?'轮流布置':'随机地图'} · 已加入 ${info.online} / ${info.size} 人　·　${info.size-info.online} 个空位</p>
          <p class="subtle">${hosting ? '至少一位好友加入后可开始，空位由电脑补齐。' : '等待房主开始对局。'}</p>
          <p class="fine">请保持房主页面开启。客人离线后将由电脑接手，无法重新加入本局。</p>
          ${hosting ? `<button class="gold bevel full" data-do="launch" ${info.online<2?'disabled':''}>${info.manual?'开始布置':'开始游戏'}</button>` : ''}`, 'menu');
      },
      action: (id, action, seq) => {
        if (game && !bots.includes(id) && game.seq === seq) apply(id, action);
      },
      left(id) {
        bots.push(id);
        toast((building()?`${id+1} 号玩家`:G.names[id])+' 已离线，由电脑接手。');
        if (!game.result) sync();
      },
      view(snapshot) {
        if (v && snapshot.seq < v.seq) return;
        if (!v) close();
        seat = snapshot.me;
        show(snapshot);
      },
      notice: toast,
      error(message) {
        if (v?.result) return;
        menu();
        modal('联机中断', `<p class="hint">${message}</p>${btn('online','返回联机','back','gold bevel full')}`);
      }
    },setupMode!=='auto');
  }
  document.addEventListener('submit', e => {
    if (e.target.id !== 'join') return;
    e.preventDefault();
    const id = $('#invite').value.trim().toUpperCase();
    if (!Rooms.valid(id)) return toast('请输入有效的 8 位房间码。');
    connect(id);
  });

  function start() {
    const seats = Array.from({length:count},(_,i)=>i);
    if (mode==='host' && !net.start(seats)) return;
    game=Blueprint.create(count,mode==='solo' && setupMode==='own');
    historyOfMoves=[];
    seat=0;
    bots=mode==='host' ? seats.slice(lobby.online) : mode==='solo' && !game.solo ? seats.slice(1) : [];
    close();
    if (setupMode==='auto') {
      Blueprint.complete(game);
      deal();
    } else sync();
  }
  function deal() {
    const seq=game.seq+1;
    game = G.create(count,Math.random,Blueprint.finish(game));
    game.seq=seq;
    historyOfMoves=[];
    zoom=false;
    if (mode==='host') {
      const order=G.shuffle(game.players.map(p=>p.id));
      net.reseat(order);
      seat=order[0];
      bots=bots.map(b=>order[b]);
    } else if (mode==='solo') {
      seat=G.shuffle(game.players).find(p=>choice==='random' || choice===p.role).id;
      bots=game.players.filter(p=>p.id!==seat).map(p=>p.id);
    } else game.seating=G.shuffle(game.players.map(p=>p.id+1));
    sync(mode==='pass');
  }
  function project(id) {
    const snapshot=building()?Blueprint.view(game,id):G.view(game,id);
    return { ...snapshot, bots:bots.slice() };
  }
  function sync(handoff = false) {
    clearTimeout(timer);
    if (mode==='pass') seat=game.current;
    if (isLocal()) save(saveKey,game.result?null:{game,mode,seat,bots,choice});
    if (net?.host) net.publish(project);
    if (building()) {
      show(project(seat));
      if (bots.includes(game.current)) timer=setTimeout(()=>{
        apply(game.current,Blueprint.pick(game));
      },300);
      return;
    }
    if (handoff && !game.result) {
      home.hidden = table.hidden = true;
      table.innerHTML = '';
      v = null;
      const num = game.seating?.[seat] ?? (seat === 0 ? count : seat);
      modal(`请交给 ${num} 号玩家`, `<div class="faces">${portrait(seat)}</div>
        <p class="subtle">第 ${game.round} 轮 · ${G.names[seat]}</p>
        <p class="hint">请其他玩家暂时移开视线。</p>
        ${btn('reveal','查看我的身份','lock','gold bevel full')}${btn('menu','保存并退出','','quiet')}`,'');
      return;
    }
    show(project(seat));
    if (!game.result && bots.includes(game.current)) {
      timer = setTimeout(() => {
        Investigator.takeTurn(game);
        sync();
      }, 540);
    }
  }
  function apply(id, action) {
    if (!game) return;
    if (building()) {
      const before = isLocal() && !bots.includes(id) ? structuredClone(game) : null;
      if (!Blueprint.apply(game,id,action)) return;
      if (before) historyOfMoves.push(before);
      sync();
      return;
    }
    const prev = game.current;
    if (!G.apply(game,id,action)) return;
    sync(mode === 'pass' && prev !== game.current);
  }
  function dispatch(action) {
    if (!v || v.current !== seat || v.result) return;
    if (mode === 'guest') net.send(action,v.seq);
    else apply(seat,action);
  }

  function show(snapshot) {
    if (snapshot.phase==='build' && v?.seq!==snapshot.seq) Builder.reset(snapshot);
    if (v?.phase==='build' && snapshot.phase!=='build') {
      zoom=false;
      close();
    }
    if (snapshot.current !== v?.current || snapshot.phase === 'done') focusCard = -1;
    v = snapshot;
    home.hidden = true;
    table.hidden = false;
    document.body.classList.add('playing');
    render();
    if (v.result) outcome();
  }
  function outcome() {
    const win = (v.players[seat].role === 'killer') === (v.result.win === 'killer');
    modal(v.result.win === 'killer' ? '真凶脱身' : '案件告破',
      `<p class="subtle">第 ${v.round} 轮${mode==='pass' ? '' : win?'　·　你赢了':'　·　你输了'}</p>
        <p class="hint">${v.result.reason}</p><div class="cast">
        ${v.players.map(p=>`<div>${portrait(p.id)}<b>${p.name}</b><span>${G.roles[p.role]}</span></div>`).join('')}</div>
        ${btn('menu','返回主菜单','back','gold bevel full')}${btn('close','查看终局地图','','quiet')}`);
  }
  function journal() {
    modal('案件记录', `<div class="reading">
      ${v.notes.length ? `<h3>${icon('lock')}私人笔记</h3>${entries(v.notes)}` : ''}
      <h3>${icon('file')}公开记录</h3>${entries(v.log)}</div>`, 'close', 'wide');
  }
  function entries(rows) {
    return rows.map(row=>`<div class="entry"><span>${String(row.round).padStart(2,'0')}</span><p>${row.who>=0 ? `<b style="color:${colors[row.who]}">${G.names[row.who]}</b> ` : ''}${row.text}</p></div>`).join('');
  }

  function cell(id) {
    if (!v || dialog.open) return;
    if (v.me===v.current && v.phase==='move' && id in G.reachable(v)) {
      focusCard = -1;
      dispatch({ type: 'move', to: id });
      return;
    }
    const t = G.board(v).tiles[id];
    const info = v.players.flatMap(p=>[
      p.pos===id ? p.name+' 在这里' : '',
      p.evidence===id ? p.name+' 的物证' : '',
      p.alibis.includes(id) ? p.name+' 的不在场证明' : ''
    ]).filter(Boolean);
    toast([v.rooms[id]||'未知房间',t.zone,...info].join(' · '));
  }

  function handle(op) {
    if (op.startsWith('rules')) return rules(Number(op.slice(5)) || 0);
    if (op.startsWith('layout-')) {
      setupMode=op.slice(7);
      if (mode==='online') online($('#invite').value.toUpperCase()); else setup();
      return;
    }
    if (op.startsWith('size')) {
      const oldCode = $('#invite')?.value.toUpperCase();
      count = Number(op.slice(4));
      if (mode === 'online') online(oldCode); else setup();
      return;
    }
    if (op.startsWith('role-')) { choice = op.slice(5); setup(); return; }
    if (op.startsWith('hint-')) {
      const n = Number(op.slice(5));
      focusCard = focusCard===n ? -1 : n;
      render();
      if (focusCard>=0) toast('浅绿色边框标出了目标可能所在的位置。');
      return;
    }
    switch (op) {
      case 'sound': sound=!sound; save('chamber.sound',sound); tools(); if (sound) clickFx(); break;
      case 'screen':
        (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())
          .catch(()=>toast('当前浏览器暂不支持全屏。'));
        break;
      case 'solo': case 'pass': mode=op; setupMode='round'; setup(); break;
      case 'undo':
        if (building() && isLocal() && historyOfMoves.length) {
          game=historyOfMoves.pop();
          sync();
        }
        break;
      case 'fill':
        if (building() && mode!=='guest' && game.stage!=='ready') {
          modal('自动补全地图', `<p class="hint">已放的地块和砖墙都会保留，剩余部分由电脑完成。可以在发牌前查看全图。</p>
            ${btn('complete','确认补全','check','gold bevel full')}${btn('close','继续手动布置','','quiet')}`);
        }
        break;
      case 'complete':
        close();
        if (building() && mode!=='guest' && game.stage!=='ready') {
          if (isLocal()) historyOfMoves.push(structuredClone(game));
          Blueprint.complete(game);
          sync();
        }
        break;
      case 'deal':
        if (building() && mode!=='guest' && game.stage==='ready') deal();
        break;
      case 'begin': case 'launch': start(); break;
      case 'online': setupMode='round'; online(); break;
      case 'host': connect(''); break;
      case 'copy': case 'link': {
        const value = op==='copy' ? net.id : location.href.split('#')[0]+'#join='+net.id;
        if (!navigator.clipboard) return toast('请手动复制房间码。');
        navigator.clipboard.writeText(value).then(()=>toast('已复制。'),()=>toast('请手动复制房间码。'));
        break;
      }
      case 'resume': {
        const data = load(saveKey);
        if (!data) return menu();
        ({ game, seat, mode, bots } = data);
        if (building()) game=Blueprint.restore(game);
        count = game.count ?? game.players.length;
        choice = data.choice || 'detective';
        sync(mode==='pass');
        break;
      }
      case 'reveal': close(); sync(); break;
      case 'zoom': zoom=!zoom; render(); break;
      case 'outcome': outcome(); break;
      case 'journal': journal(); break;
      case 'exit':
        if (v.result) return menu();
        modal('离开对局', `<p class="hint">${isLocal() ? '进度已自动保存在此浏览器，可以随时继续。' : mode==='host' ? '房主离开会结束所有人的对局。' : '离开后电脑将接手你的角色，本局无法重连。'}</p>
          ${btn('menu',isLocal()?'保存并退出':'离开房间','exit','gold bevel full')}${btn('close','继续游戏','','quiet')}`);
        break;
      case 'menu': menu(); break;
      case 'close': close(); break;
    }
  }

  document.addEventListener('click', e => {
    const target = e.target.closest('[data-do],[data-action],[data-cell],[data-build]');
    if (!target) return;
    const { do: op, action, value, cell: tile } = target.dataset;
    clickFx(action==='roll' || action==='plant' || action==='inspect' || action==='alibi');
    if (target.hasAttribute('data-build') && v?.phase==='build') {
      Builder.input(target.dataset,v,dispatch,render);
    }
    else if (op) handle(op);
    else if (tile!==undefined) cell(Number(tile));
    else if (action === 'accuse') {
      modal('确认指认', `<p class="hint">确定指认 ${G.names[Number(value)]} 为真凶？这是最后一次机会。</p>
        ${cmd('confirm',value,'确认指认','gold bevel full')}${btn('close','重新考虑','','quiet')}`);
    } else {
      if (action==='confirm') close();
      dispatch({type: action==='confirm'?'accuse':action, target:Number(value), skill:value});
    }
  });
  document.addEventListener('keydown', e => {
    if (e.target.tagName==='g' && e.target.dataset.build && ['Enter',' '].includes(e.key)) {
      e.preventDefault();
      e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}));
      return;
    }
    if (e.target.dataset?.cell && ['Enter',' '].includes(e.key)) {
      e.preventDefault();
      cell(Number(e.target.dataset.cell));
    }
  });
  const invite = location.hash.startsWith('#join=') ? location.hash.slice(6).toUpperCase() : '';
  menu();
  if (Rooms.valid(invite)) online(invite);

  // Board panels
  function render() {
    table.classList.toggle('planning',v.phase==='build');
    if (v.phase==='build') {
      Builder.render(table,v,{mode,zoom,canUndo:historyOfMoves.length>0,btn,ibtn});
      tools();
      return;
    }
    const me = v.players[v.me], active = v.players[v.current], myTurn = v.me===v.current;
    const actions = G.legal(v), total = G.progress(v);
    const count = v.rooms.filter((r,i)=>r && G.board(v).tiles[i].kind==='room').length;
    const roster = v.players.map(p=>`<div class="player ${p.id===v.current && !v.result?'active':''}" style="--person:${colors[p.id]}">
      ${portrait(p.id)}<div><b>${p.name}${v.bots.includes(p.id)?'<em>电脑</em>':p.id===v.me?'<em>你</em>':''}</b>
      <small>${G.roles[p.role]}${p.id===0?'':` · ${p.alibis.length}/2 ${p.evidence===null?'':'◆'}`}</small></div></div>`).join('');
    const skills = me.skills.map(s => {
      const [title, desc] = G.skills[s], can = actions.some(a=>a.skill===s);
      return `<button class="skill" data-action="skill" data-value="${s}" title="${desc}" ${can?'':'disabled'}>${icon('card')}${title}</button>`;
    }).join('');
    const alibis = me.cards.map((c,i)=>`<button class="lead ${focusCard===i?'selected':''}" data-do="hint-${i}">
        ${icon('pin')}${c.name}<span>${c.zone}</span></button>`).join('');
    const previous = $('.mapbox');
    const pos = previous ? [previous.scrollLeft, previous.scrollTop] : [0,0];
    table.innerHTML = `<header>
      <div class="brand"><img src="assets/seal.svg" alt="">密室追踪</div>
      <div class="round">第 <b>${String(v.round).padStart(2,'0')}</b> / 20 轮</div>
      <nav>${ibtn('sound','mute','音效')}${ibtn('rules','book','规则')}${ibtn('journal','file','案件记录')}${ibtn('exit','exit','退出')}</nav>
    </header>
    <div class="playfield">
      <aside class="left rail">
        <h3>庄园内的玩家</h3>
        <div class="roster">${roster}</div>
        <div class="history"><h3>行动记录</h3>${entries(v.log.slice(0,12))}</div>
        ${btn('journal','全部记录','file','quiet')}
      </aside>
      <section class="maparea">
        <div class="maphead"><span>${icon('pin')}探索 ${count} / 40</span><span>${total<2 ? `证明 ${total} / 2 · 探索中` : '已开启查验'}</span>${ibtn('zoom',zoom?'shrink':'zoom',zoom?'缩小地图':'放大地图')}</div>
        <div class="mapbox ${zoom?'zoom':''}">${Art.board(v,focusCard)}</div>
        <div class="legend"><span>${icon('file')}证明</span><span>${icon('evidence')}物证</span><span><i></i>砖墙</span><span>◇ 未探索</span></div>
      </section>
      <aside class="right rail">
        <div class="myrole">${portrait(me.id)}<div><small>${me.name} · 你的身份</small><h2>${G.roles[me.role]}</h2></div></div>
        <div class="turn" aria-live="polite">
          ${controls(me,active,actions,myTurn,total)}
        </div>
        ${skills ? `<div class="hand"><h3>技能牌</h3><div class="cards">${skills}</div>
          <p class="micro">${me.skills.map(s=>G.skills[s].join(' · ')).join('。')}</p></div>`:''}
        ${me.id ? `<div class="clues"><h3>不在场证明 ${me.alibis.length}/2</h3>${alibis}
          <p class="micro">物证${me.evidence===null?'尚未布置':'已放在'+v.rooms[me.evidence]}${G.ready(me) && me.role==='killer'?' · 快回正门！':''}</p></div>` :
          `<div class="clues"><h3>${icon('lock')}私人笔记</h3><p class="micro">${v.notes[0]?.text || '查验结果仅你可见。'}</p></div>`}
      </aside>
    </div>`;
    if (zoom) $('.mapbox').scrollTo(...pos);
    tools();
  }

  function controls(me, active, actions, myTurn, total) {
    if (v.result) return btn('outcome','查看结局','file','gold bevel full');
    if (!myTurn) return `<h3>${active.name} 正在行动</h3><p>${v.log[0].who>=0 ? G.names[v.log[0].who]+' · ' : ''}${v.log[0].text}</p>`;
    if (v.phase==='accuse') return `<h3>最后的指认</h3><p>选择你认为的真凶。</p>${actions.map(a=>cmd('accuse',a.target,v.players[a.target].name,'dark bevel full')).join('')}`;
    const goal = me.id===0 ? total<2?'先翻开未知房间。全场有两份证明后可查验物证。':'前往有信封标记的房间，查验嫌疑人的物证。'
      : G.ready(me) ? (me.role==='killer'?'立刻回到正门逃脱！':'拦住可疑宾客，协助侦探破案。')
      : '去手牌指定的房间布置证明。独处时还可选择放下物证。';
    if (v.phase==='roll') return `<h3>轮到你了</h3><p>${goal}</p>${cmd('roll','',icon('dice')+'掷行动骰','gold bevel full')}`;
    if (v.phase==='move') return `<h3 class="rolled">${icon('dice')}可移动 ${v.steps===1?'1':'1 至 '+v.steps} 步</h3><p>点击金色地块前往。途中遇到其他玩家须停下。</p>`;
    const act = actions.filter(a => a.type!=='end' && a.type!=='skill');
    const what = a => a.type==='inspect' ? '查验'+G.names[a.target]+'的物证' : a.type==='plant' ? '布置物证' : '布置不在场证明';
    let message = me.id===0 ? goal : G.board(v).tiles[me.pos].kind!=='room'?'这里不能放牌，请前往普通房间。'
      : v.players.some(p=>p.id!==me.id && p.pos===me.pos)?'房间里还有别人，不能布置证据。'
      : me.failed.includes(me.pos)?'曾在此布置物证失败，请换个房间。':goal;
    if (act.length) message = '十面骰大于六面骰即成功。每回合最多尝试一次。';
    if (v.phase==='done') message = me.id===0 ? v.notes[0]?.text : v.log[0].text;
    return `<h3>${icon('pin')}${v.rooms[me.pos]}</h3><p>${message}</p>
      ${act.map((a,i)=>cmd(a.type,a.target??'',what(a),(i?'dark':'gold')+' bevel full')).join('')}
      ${cmd('end','', '结束回合'+icon('arrow'),act.length?'quiet':'gold bevel full')}`;
  }
})();
