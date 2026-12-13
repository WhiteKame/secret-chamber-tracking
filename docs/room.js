'use strict';

// Only the host runs the game. Connections own seats; packets never choose a seat.
const Rooms = (() => {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const code = n => Array.from(crypto.getRandomValues(new Uint8Array(n)),
    num => alphabet[num % alphabet.length]).join('');
  const valid = id => typeof id === 'string' && /^[A-HJ-NP-Z2-9]{8}$/.test(id);
  const prefix = 'sct-v3-';
  const load = () => new Promise((resolve, reject) => {
    if (window.Peer) return resolve();
    const tag = document.createElement('script');
    tag.src = 'vendor/peerjs.min.js';
    tag.onload = resolve;
    tag.onerror = reject;
    document.head.append(tag);
  });
  const errors = {
    'peer-unavailable': '没有找到房间，请核对房间码或联系房主。',
    'unavailable-id': '房间码已被占用，请重试。',
    'browser-incompatible': '浏览器不支持 WebRTC，请尝试同屏轮玩。'
  };
  function validSnapshot(v) {
    if (!v || !Number.isInteger(v.seq) || !Number.isInteger(v.me) || !Number.isInteger(v.current) ||
        !Array.isArray(v.bots) || !v.bots.every(id=>Number.isInteger(id) && id>=0 && id<4)) return false;
    if (v.phase==='build') {
      return Blueprint.validLayout(v) && [3,4].includes(v.count) && v.me>=0 && v.me<v.count &&
        v.current>=0 && v.current<v.count && ['tiles','walls','ready'].includes(v.stage) &&
        !('offer' in v || 'deck' in v || 'rooms' in v) &&
        v.cells.every(c=>Object.keys(c).every(k=>['x','y','turn'].includes(k))) &&
        v.passages===v.cells.filter(c=>c.turn!==undefined).length &&
        v.remaining===Blueprint.names.length+1+v.passages-v.cells.length && Number.isInteger(v.passes);
    }
    if (!Blueprint.validLayout(v.plan) || v.plan.cells.length!==Blueprint.TOTAL) return false;
    if (!v || !Array.isArray(v.players) || ![3,4].includes(v.players.length) ||
        !Array.isArray(v.rooms) || v.rooms.length !== 44 || !v.players[v.me] ||
        !v.players[v.current] || !Array.isArray(v.log) || !Array.isArray(v.notes)) return false;
    return v.players.every((p, i) => p && p.id === i && p.name === Chamber.names[i] &&
      v.plan.cells[p.pos] && Array.isArray(p.cards) && Array.isArray(p.skills) &&
      Array.isArray(p.failed) && Array.isArray(p.alibis));
  }

  function connect(join, size, events, manual=true) {
    const host = !join, id = join || code(8);
    const clients = new Set();
    let peer, link, closed = false, started = false, connected = false;
    const timer = setTimeout(() => fail('连接超时。请检查网络，或改用单人游戏、同屏轮玩。'), 18000);
    function close() {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      window.removeEventListener('pagehide', close);
      if (link?.open) link.send({ type: 'leave' });
      clients.forEach(c => {
        clearInterval(c.watch);
        if (c.open) c.send({ type: 'shutdown' });
      });
      peer?.destroy();
      clients.clear();
    }
    function fail(message) {
      if (closed) return;
      close();
      events.error(message);
    }
    function lobby() {
      const info = { type: 'lobby', size, manual, online: clients.size + 1 };
      events.lobby(info);
      clients.forEach(c => c.send(info));
    }

    function receive(conn) {
      conn.on('open', () => {
        if (closed) return;
        if (started || clients.size >= size - 1) {
          conn.send({ type: 'denied', started });
          setTimeout(() => conn.close(), 800);
          return;
        }
        clients.add(conn);
        // Abrupt tab closures can leave RTC connections half-open for a long time.
        let unanswered = 0;
        conn.watch = setInterval(() => {
          if (closed || !conn.open || ++unanswered > 5) {
            leave();
            conn.close();
            return;
          }
          conn.send({ type: 'ping' });
        }, 4000);
        conn.on('data', () => { unanswered = 0; });
        lobby();
      });
      conn.on('data', packet => {
        if (packet?.type === 'leave') return leave();
        if (closed || !started || !clients.has(conn) || packet?.type !== 'action') return;
        events.action(conn.seat, packet.action, packet.seq);
      });
      function leave() {
        clearInterval(conn.watch);
        if (closed || !clients.delete(conn)) return;
        if (started) events.left(conn.seat);
        else lobby();
      }
      conn.on('close', leave);
      conn.on('error', leave);
    }
    function enter() {
      link = peer.connect(prefix + id, { reliable: true, serialization: 'json' });
      link.on('close', () => fail('房主已离开或连接中断。'));
      link.on('error', () => fail('无法连接到房主。'));
      link.on('data', packet => {
        if (closed || !packet) return;
        if (packet.type === 'ping') return link.send({ type: 'pong' });
        if (packet.type === 'shutdown') return fail('房主已结束房间。');
        clearTimeout(timer);
        connected = true;
        if (packet.type === 'denied') return fail(packet.started ? '这局已经开始。' : '房间已满。');
        if (packet.type === 'lobby' && !started && [3,4].includes(packet.size)
            && Number.isInteger(packet.online) && packet.online > 0 && packet.online <= packet.size) {
          events.lobby(packet);
        } else if (packet.type === 'view') {
          // Only fixed game labels and numeric values are used. Reject markup from other browsers.
          const json = JSON.stringify(packet.view);
          if (!json || json.length > 60000 || /[<&'`]|\\["\\]/.test(json) || !validSnapshot(packet.view)) {
            return fail('收到无效的游戏数据。');
          }
          started = true;
          events.view(packet.view);
        }
      });
    }

    window.addEventListener('pagehide', close);
    load().then(() => {
      if (closed) return;
      peer = new window.Peer(host ? prefix + id : prefix + 'guest-' + code(16), { secure: true });
      peer.on('open', () => {
        if (closed || connected || link) return;
        if (host) {
          connected = true;
          clearTimeout(timer);
          lobby();
        } else enter();
      });
      peer.on('connection', conn => host ? receive(conn) : conn.close());
      peer.on('error', err => {
        if (!connected) fail(errors[err.type] || '联机服务暂时不可用，请检查网络或稍后重试。');
        else if (err.type === 'disconnected' || err.type === 'network') {
          events.notice('联机服务暂时中断，已建立的连接仍可继续。');
        }
      });
    }).catch(() => fail('无法加载联机组件。'));
    return {
      id, host, close,
      start(order) {
        if (!host || started || !clients.size) return false;
        started = true;
        let i = 1;
        clients.forEach(conn => { conn.seat = order[i++]; });
        return true;
      },
      reseat(order) {
        // Rotate builder seat numbers into randomly assigned game roles only after setup.
        clients.forEach(conn => { conn.seat = order[conn.seat]; });
      },
      publish(project) {
        if (host && started) clients.forEach(c => {
          if (c.open) c.send({ type: 'view', view: project(c.seat) });
        });
      },
      send(action, seq) {
        if (link?.open) link.send({ type: 'action', action, seq });
      }
    };
  }
  return { connect, valid };
})();
