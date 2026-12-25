// Запасной путь для игры по сети. PeerJS знакомит браузеры и соединяет их напрямую. Если его сервер
// недоступен или прямого пути между сетями нет, те же сообщения идут через открытый узел MQTT
// по обычному защищённому WebSocket. Содержимое шифруется ключом из кода комнаты.
'use strict';

const Relay = (() => {
  // gap — пауза между снимками боя: второй узел пропускает не больше десяти сообщений в секунду
  const NODES = [{ url:'wss://broker.hivemq.com:8884/mqtt', gap:0 }, { url:'wss://broker.emqx.io:8084/mqtt', gap:170, pingInterval:1800 }];
  const SPACE = 140; // пауза между командами на узле с пределом, мс
  const text = new TextEncoder(), untext = new TextDecoder();

  class Emitter {
    on(name, f) { ((this.hooks ||= {})[name] ||= []).push(f); return this; }
    emit(name, ...args) { for (const f of [...(this.hooks?.[name] || [])]) f(...args); }
  }

  const str = s => { const b = text.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
  function packet(head, ...parts) {
    const size = parts.reduce((n, p) => n + p.length, 0), start = [head];
    let n = size;
    do { const x = n % 128; n = Math.floor(n / 128); start.push(n ? x | 128 : x); } while (n);
    const out = new Uint8Array(start.length + size);
    out.set(start); let at = start.length;
    for (const p of parts) { out.set(p, at); at += p.length; }
    return out;
  }

  // Один узел: подписка на свой адрес, повторный вход при обрыве
  class Node {
    constructor(index, topic, receive, change) {
      Object.assign(this, { index, topic, receive, change, ...NODES[index], ready:false, closed:false, tries:0 });
      this.connect();
    }
    connect() {
      if (this.closed) return;
      this.rest = new Uint8Array(0);
      let ws;
      try { ws = this.ws = new WebSocket(this.url, 'mqtt'); } catch { return this.retry(); }
      ws.binaryType = 'arraybuffer';
      this.guard = setTimeout(() => this.drop(ws), 8000);
      ws.onopen = () => ws.send(packet(0x10, [...str('MQTT'), 4, 2, 0, 40], str('afu' + Math.random().toString(36).slice(2, 14))));
      ws.onmessage = ({ data }) => { if (ws === this.ws) this.read(new Uint8Array(data)); };
      ws.onclose = ws.onerror = () => this.drop(ws);
    }
    drop(ws) {
      if (ws !== this.ws) return;
      this.ws = null;
      clearTimeout(this.guard); clearInterval(this.beat);
      const was = this.ready; this.ready = false;
      try { ws.close(); } catch { /* уже закрыт */ }
      if (was && !this.closed) this.change();
      this.retry();
    }
    retry() { if (!this.closed) this.again = setTimeout(() => this.connect(), Math.min(8000, 500 * 2 ** this.tries++)); }
    read(chunk) {
      const all = new Uint8Array(this.rest.length + chunk.length);
      all.set(this.rest); all.set(chunk, this.rest.length);
      let i = 0;
      while (i + 1 < all.length) {
        let p = i + 1, size = 0, mul = 1, x;
        do { x = all[p++]; size += (x & 127) * mul; mul *= 128; } while (x & 128 && p < all.length);
        if (x & 128 || p + size > all.length) break;
        this.handle(all[i] >> 4, all.subarray(p, p + size));
        i = p + size;
      }
      this.rest = all.slice(i);
    }
    handle(type, body) {
      const ws = this.ws;
      if (!ws) return;
      if (type === 2) { if (body[1]) this.drop(ws); else ws.send(packet(0x82, [0, 1], str(this.topic), [0])); }
      else if (type === 9 && body[2] !== 128) {
        clearTimeout(this.guard); this.tries = 0; this.ready = this.alive = true;
        this.beat = setInterval(() => { if (!this.alive) return this.drop(ws); this.alive = false; ws.send(packet(0xc0)); }, 15000);
        this.change();
      }
      else if (type === 13) this.alive = true;
      else if (type === 3) this.receive(body.slice(2 + (body[0] << 8 | body[1])), this);
    }
    publish(topic, data) { if (this.ready) try { this.ws.send(packet(0x30, str(topic), data)); } catch { this.drop(this.ws); } }
    close() { this.closed = true; clearTimeout(this.again); const ws = this.ws; if (ws) this.drop(ws); }
  }

  // Ключ и адрес на узле получаем из адреса комнаты: сам код на узел не попадает
  async function secret(address) {
    const hash = s => crypto.subtle.digest('SHA-256', text.encode(s));
    const key = await crypto.subtle.importKey('raw', await hash('alkashfu-key|' + address), 'AES-GCM', false, ['encrypt', 'decrypt']);
    const name = [...new Uint8Array(await hash('alkashfu-topic|' + address))].slice(0, 16).map(x => x.toString(16).padStart(2, '0')).join('');
    return { key, base:'alkashfu/' + name + '/' };
  }

  // Общая часть хозяина и гостя: узлы, шифрование, порядок сообщений
  class Post extends Emitter {
    constructor(address, box) {
      super();
      this.nodes = []; this.sending = this.reading = Promise.resolve();
      this.started = secret(address).then(s => {
        if (this.closed) return;
        Object.assign(this, s);
        this.nodes = NODES.map((_, i) => new Node(i, this.base + box, (data, node) => this.open(data, node), () => this.emit('change')));
      }).catch(() => { this.broken = true; this.emit('change'); });
    }
    get ready() { return this.nodes.some(n => n.ready); }
    post(box, message, node) {
      const body = text.encode(JSON.stringify(message)), iv = crypto.getRandomValues(new Uint8Array(12));
      this.sending = this.sending.then(async () => {
        const sealed = new Uint8Array(await crypto.subtle.encrypt({ name:'AES-GCM', iv }, this.key, body)), data = new Uint8Array(12 + sealed.length);
        data.set(iv); data.set(sealed, 12);
        for (const n of node ? [node] : this.nodes) n.publish(this.base + box, data);
      }).catch(() => {});
    }
    open(data, node) {
      this.reading = this.reading.then(async () => {
        const plain = await crypto.subtle.decrypt({ name:'AES-GCM', iv:data.subarray(0, 12) }, this.key, data.subarray(12));
        const m = JSON.parse(untext.decode(plain));
        if (!this.closed && m && typeof m.c === 'string') this.emit('message', m, node);
      }).catch(() => {}); // чужое или испорченное
    }
    close() { this.closed = true; setTimeout(() => this.nodes.forEach(n => n.close()), 400); }
  }

  // Соединение с теми же событиями, что у PeerJS. Команды доходят все и по порядку, снимки боя — как получится.
  class Channel extends Emitter {
    constructor(post, id, box, peer, metadata) {
      super();
      Object.assign(this, { post, id, box, peer, metadata, serialization:'json', open:false, closed:false, node:null, next:1, got:0, unsent:[], early:new Map(), heard:-Infinity, lastFrame:-Infinity, sounds:[], motion:[], lastSent:-Infinity });
      this.frames = new RelayFrames();
      this.routes = new RelayRoutes();
      this.timer = setInterval(() => this.repeat(), 700);
    }
    get relay() { return !this.active; }
    get pingInterval() { return this.relay ? this.node?.pingInterval : undefined; }
    get dataChannel() { return this.relay ? this.node?.ws : this.fast.dataChannel; }
    // Каждое сообщение заодно подтверждает принятые: медленный узел ограничивает их число
    raw(m) {
      if (m.k !== 'x') { m = { ...m, g:this.got }; clearTimeout(this.ack); this.ack = 0; }
      if (this.active && this.sendDirect(m) && m.k !== 'x') return;
      this.post.post(this.box, { c:this.id, ...m }, this.node?.ready ? this.node : null);
    }
    confirmed(n) { if (Number.isSafeInteger(n)) this.unsent = this.unsent.filter(r => r.n > n); }
    start() { if (this.open || this.closed) return; this.open = true; this.emit('open'); }
    send(m) {
      if (!this.open) throw Error('closed');
      if (m.t === 'frame') {
        // У итога и снимка на паузе может не быть следующего кадра.
        // Подтверждаем их в общей очереди, даже если путь пропал без close.
        if (!m.still && m.game?.[2] !== 'over') return this.frame(m);
        this.frames.base = null;
        if (this.sounds.length) m = { ...m, sounds:this.sounds.concat(m.sounds || []).slice(-12) };
        this.sounds = [];
      }
      this.unsent.push({ n:this.next++, d:m, at:null });
      const pause = this.relay && this.batch && this.node?.gap ? SPACE - (Date.now() - this.lastSent) : 0;
      if (pause <= 0) this.flush();
      else this.later ||= setTimeout(() => this.flush(), pause);
    }
    // Все ждущие команды — одним сообщением: лишние сообщения узел с пределом отбрасывает.
    flush(again = []) {
      clearTimeout(this.later); this.later = 0;
      let rows = this.unsent.filter(r => r.at === null || again.includes(r));
      // Повторяем и неподтверждённые: потерю исправит уже следующее нажатие, а не таймер.
      if (rows.length && this.relay && this.batch) rows = this.unsent.slice(0, 16);
      if (!rows.length || this.closed) return;
      const now = this.lastSent = Date.now(), [first, ...more] = rows, row = ({ n, d }) => ({ k:'d', n, d, v:2, b:1 });
      for (const r of rows) r.at = now;
      // Старая версия берёт из пачки только первую команду, ей шлём по одной.
      if (this.batch) this.raw({ ...row(first), ...(more.length && { more:more.map(r => [r.n, r.d]) }) });
      else rows.forEach(r => this.raw(row(r)));
      // Потерянное отпускание кнопки некому исправить: переспрашиваем сами, не дожидаясь общего таймера.
      clearTimeout(this.again);
      if (this.relay && this.batch) this.again = setTimeout(() => this.flush(this.unsent.filter(r => r.at === now)), this.node?.gap ? 450 : 300);
    }
    frame(m) {
      const now = performance.now();
      if (this.bout !== m.id || now-this.lastFrame > 500) { this.sounds = []; this.motion = []; }
      this.bout = m.id;
      if (this.relay && now - this.lastFrame < (this.node?.gap ?? 60) - 8) {
        this.sounds = this.sounds.concat(m.sounds || []).slice(-12);
        // Узел берёт мало сообщений, поэтому движение между снимками уедет вместе со следующим.
        if (this.odd = !this.odd) this.motion = [...this.motion, FrameCodec.motion(m)].slice(-4);
        return null;
      }
      this.lastFrame = now;
      if (this.sounds.length) { m = { ...m, sounds:this.sounds.concat(m.sounds || []).slice(-12) }; this.sounds = []; }
      if (this.motion.length) { m = { ...m, motion:this.motion }; this.motion = []; }
      const d = FrameCodec.encode(m);
      // Разница бесполезна, если пропал полный снимок. Медленный узел считает сообщения, а не байты: шлём целиком.
      const frame = this.v2 && !(this.relay && this.node?.gap) ? this.frames.pack(d,now,this.active ? this.fast : this.node) : {d};
      this.raw({ k:'f', ...frame });
    }
    repeat() {
      const now = Date.now();
      if (this.open) {
        this.checkDirect(now);
        this.checkNodes(performance.now());
      }
      this.flush(this.unsent.slice(0, 12).filter(r => r.at !== null && now - r.at > 650));
    }
    checkNodes(now) {
      for (const n of this.post.nodes) {
        if (!n.ready) continue;
        if (!this.v2) {
          if (n.index < this.node?.index) this.post.post(this.box, { c:this.id,k:'p' }, n);
          continue;
        }
        const path = this.routes.paths.get(n);
        const interval = !path || path.count < 2 ? 700 : (n.gap || this.active) ? 2800 : 1400;
        if (path && now-path.sent < interval-50) continue;
        this.routes.probe(n,now);
        this.post.post(this.box,{c:this.id,k:'p',at:now},n);
      }
      this.node = this.routes.best(this.post.nodes,this.node,now);
    }
    // Прямой путь остаётся частью той же сессии. Номера команд и очередь
    // подтверждений общие, повторного входа в комнату нет.
    attach(c) {
      if (!this.open || this.fast || !this.v2 || c.serialization !== 'json') return c.close();
      this.fast = c;
      this.lastEcho = Date.now();
      this.probe = null;
      this.slow = this.success = 0;
      const failed = () => { if (this.fast === c) this.dropDirect(); };
      c.on('close',failed);
      c.on('error',failed);
      c.on('data',m => {
        if (this.fast !== c || !c.open || !m) return;
        if (m.k === 'test') return this.sendDirect({k:'echo',at:m.at});
        if (m.k !== 'echo') return this.take(m,null);
        if (m.at !== this.probe || !Number.isFinite(this.probe)) return;
        const ms = performance.now()-this.probe;
        this.probe = null;
        this.lastEcho = Date.now();
        const limit = this.routes.paths.get(this.node)?.rtt ?? 250;
        if (ms > limit+30) {
          if (++this.slow >= 3) this.dropDirect();
          this.success = 0;
        } else {
          this.slow = 0;
          if (++this.success >= 3) this.active = true;
        }
      });
    }
    sendDirect(m) {
      try {
        if (this.fast?.open) { this.fast.send(m); return true; }
      } catch { /* повторим через узел */ }
      this.dropDirect();
      return false;
    }
    dropDirect() {
      const c = this.fast;
      if (this.active) for (const row of this.unsent) row.at = 0;
      this.fast = null; this.active = false;
      this.nextTry = Date.now()+30000;
      c?.close();
    }
    checkDirect(now) {
      if (this.fast) {
        if (now-this.lastEcho > (this.active ? 2100 : 8000)) return this.dropDirect();
        if (this.fast.open) {
          if (this.probe != null) this.success = 0;
          this.probe = performance.now();
          this.sendDirect({k:'test',at:this.probe});
        }
      } else if (this.v2 && this.tryDirect && now >= this.nextTry) {
        this.nextTry = now+30000;
        try {
          const c = this.tryDirect();
          if (c) this.attach(c);
        } catch { /* узел продолжает работать */ }
      }
    }
    take(m, node) {
      if (this.closed) return;
      const now = Date.now();
      if (m.v === 2) this.v2 = true;
      if (m.b) this.batch = true;
      if (node && this.v2 && m.k === 'p') return this.post.post(this.box,{c:this.id,k:'a',echo:m.at,n:this.got},node);
      if (node && m.echo != null) {
        this.routes.reply(node,m.echo,performance.now());
        return this.confirmed(m.n);
      }
      if (node && (!this.node?.ready || (!this.v2 && node.index < this.node.index) || now-this.heard > 2000)) this.node = node;
      if (node && node === this.node) this.heard = now;
      this.confirmed(m.g);
      if (m.k === 'x') return this.finish();
      if (m.k === 'a') return this.confirmed(m.n);
      if (m.k === 'p') return this.raw({ k:'a', n:this.got });
      if (m.k === 'f') {
        if (this.open) try {
          const d = m.f == null ? m.d : this.frames.unpack(m);
          if (d) this.emit('data', FrameCodec.decode(d));
        } catch { /* пропускаем снимок */ }
        return;
      }
      if (m.k !== 'd') return;
      const rows = [[m.n, m.d], ...(Array.isArray(m.more) ? m.more : [])].filter(r => Array.isArray(r) && Number.isSafeInteger(r[0]));
      if (!rows.length) return;
      this.start();
      for (const [n, d] of rows) if (n > this.got && n < this.got + 500) this.early.set(n, d);
      while (this.early.has(this.got + 1)) { const d = this.early.get(++this.got); this.early.delete(this.got); this.emit('data', d); if (this.closed) return; }
      this.ack ||= setTimeout(() => { this.ack = 0; if (!this.closed) this.raw({ k:'a', n:this.got }); }, 250);
    }
    finish() {
      if (this.closed) return;
      this.closed = true; this.open = false;
      clearInterval(this.timer); clearTimeout(this.ack); clearTimeout(this.later); clearTimeout(this.again); this.dropDirect();
      this.emit('end'); this.emit('close');
    }
    close() { if (!this.closed) { this.flush(); this.raw({ k:'x' }); this.finish(); } }
  }

  // Хозяин слушает общий ящик комнаты. busy(metadata) — с этим гостем уже есть живая прямая связь
  function listen(address, busy = () => false) {
    const post = new Post(address, 'host'), channels = new Map();
    post.on('message', (m, node) => {
      let c = channels.get(m.c);
      if (m.k === 'x' && !c) return void channels.set(m.c, { closed:true, take() {}, close() {} }); // стук может прийти позже отказа
      if (m.k !== 'open') return c?.take(m, node);
      if (c?.closed || (!c && busy(m.m)) || !/^[a-z0-9]{8,20}$/.test(m.c)) return;
      if (!c) {
        c = new Channel(post, m.c, m.c, m.c, m.m); channels.set(m.c, c); c.node = node;
        post.emit('connection', c);
      }
      c.take(m, node); post.post(m.c, { c:m.c, k:'ok', v:2, b:1 }, node); c.start();
    });
    post.upgrade = c => {
      const {channel,token} = c.metadata;
      const link = channels.get(channel);
      if (!link?.open || typeof token !== 'string' || token !== link.metadata?.token) return c.close();
      link.attach(c);
    };
    // Уход хозяина должен дойти до гостей раньше, чем закроются узлы
    const close = post.close;
    post.close = () => { for (const c of channels.values()) c.close(); close.call(post); };
    return post;
  }

  // Гость стучится, пока хозяин не ответит; молчание — событие close
  function dial(address, metadata, patience = 6000) {
    const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), x => (x % 36).toString(36)).join('');
    const post = new Post(address, id), c = new Channel(post, id, 'host', address, metadata);
    const knock = () => { if (!c.open && !c.closed && post.ready) post.post('host', { c:id, k:'open', v:2, b:1, m:metadata }); };
    const timer = setInterval(knock, 900), limit = setTimeout(() => { if (!c.open) c.close(); }, patience);
    post.on('change', () => { if (post.broken) c.finish(); else knock(); });
    post.on('message', (m, node) => { if (m.c !== id) return; if (m.k === 'ok') { c.take(m, node); c.start(); } else c.take(m, node); });
    c.on('open', () => { clearInterval(timer); clearTimeout(limit); });
    c.on('end', () => { clearInterval(timer); clearTimeout(limit); post.close(); });
    return c;
  }
  return { Emitter, Channel, listen, dial, NODES };
})();

// Peer с запасным путём: те же вызовы и события, что у библиотеки PeerJS
function withRelay(Direct, relay = Relay) {
  const SERVER = 2200, PATH = 3500, AGAIN = 1500; // столько ждём сервер PeerJS и прямой путь, прежде чем пробовать узел

  // Одно соединение гостя. Путь выбирает хозяин: побеждает тот, по которому пришло его первое сообщение.
  // Если каждый решает сам, стороны могут выбрать разные пути и закрыть друг другу оба.
  class Link extends relay.Emitter {
    constructor(peer, metadata) { super(); Object.assign(this, { peer, metadata, serialization:'json', real:null, tries:new Set(), closed:false }); }
    get open() { return !!this.real?.open; }
    get relay() { return !!this.real?.relay; }
    get pingInterval() { return this.real?.pingInterval; }
    get dataChannel() { return this.real?.dataChannel; }
    // Пока пробуем узел, молчание PeerJS не повод начинать заново.
    // Если ответ уже есть, PeerStart должен дать ICE время согласовать маршрут.
    get peerConnection() {
      if (this.real) return this.real.peerConnection;
      const pc = this.direct?.peerConnection;
      return this.relayed && !pc?.remoteDescription ? undefined : pc;
    }
    add(c) {
      this.tries.add(c);
      const choose = () => {
        if (this.closed || (this.real && this.real !== c)) return c.close();
        if (this.real) return;
        this.real = c; this.since = Date.now();
        for (const other of [...this.tries]) if (other !== c) other.close();
        this.emit('open');
      };
      // Без запасного пути выбирать не из чего
      c.on('open', () => { if (!this.fallback) choose(); else if (this.closed) c.close(); });
      c.on('data', m => { choose(); if (this.real === c && !this.closed) this.emit('data', m); });
      const gone = () => {
        if (!this.tries.delete(c) || this.closed) return;
        if (this.real === c) { this.closed = true; this.stop?.(); this.emit('close'); }
        else if (!this.real) this.missed(c);
      };
      c.on('close', gone); c.on('error', gone);
    }
    missed(c) { if (!c.relay && this.fallback) this.fallback(); if (!this.tries.size) this.fail(); }
    fail() { if (this.closed) return; this.closed = true; this.stop?.(); this.emit('close'); }
    send(m) { return this.real.send(m); }
    close() { if (this.closed) return; this.closed = true; this.stop?.(); for (const c of [...this.tries]) c.close(); }
  }

  return class extends relay.Emitter {
    constructor(id, options) {
      super();
      this.address = typeof id === 'string' ? id : null; this.options = this.address ? options : id;
      this.destroyed = this.up = this.was = false; this.links = new Set(); this.near = new Map();
      if (this.address) {
        this.post = relay.listen(this.address, m => this.alive(m?.token));
        this.post.on('change', () => this.update());
        this.post.on('connection', c => { if (!this.destroyed) this.emit('connection', c); });
      } else this.patience = setTimeout(() => { this.alone = true; this.update(); }, SERVER);
      this.join();
      this.timer = setInterval(() => this.heal(), 5000);
    }
    get id() { return this.address || this.direct?.id; }
    get open() { return this.up; }
    get disconnected() { return !this.destroyed && this.was && !this.up; }
    // Адрес гостя придумываем сами: иначе PeerJS сначала просит его отдельным запросом.
    join() {
      let d;
      try { d = this.address ? new Direct(this.address, this.options) : new Direct('player-' + PeerRoom.random(20), this.options); } catch { this.direct = null; this.alone = true; setTimeout(() => this.update()); return; }
      this.direct = d;
      const mine = f => (...a) => { if (this.direct === d && !this.destroyed) f(...a); };
      d.on('open', mine(() => { this.opened = true; this.update(); }));
      d.on('connection', mine(c => {
        if (c.metadata?.kind === 'upgrade') return this.post ? this.post.upgrade(c) : c.close();
        this.watch(c); this.emit('connection', c);
      }));
      d.on('disconnected', mine(() => this.update()));
      d.on('close', mine(() => this.update()));
      d.on('error', mine(e => {
        if (d.destroyed && !this.address) this.alone = true;
        this.update();
        if (e.type === 'peer-unavailable') {
          const waiting = [...this.links].filter(l => l.fallback && !l.real && !l.closed);
          if (!waiting.length) return this.emit('error', e);
          for (const l of waiting) { l.missing = e; l.fallback(); }
          return;
        }
        // Свой адрес после повторного входа может ещё числиться занятым: узел продолжает работать.
        if (e.type === 'unavailable-id' && (this.opened || this.healed)) return;
        this.emit('error', e);
      }));
    }
    // Прямые каналы гостей: пока такой канал отвечает, стук того же гостя через узел не нужен
    watch(c) {
      const token = c.metadata?.token, row = { c, heard:0 };
      if (typeof token !== 'string') return;
      const mark = () => { row.heard = Date.now(); };
      c.on('open', () => { mark(); this.near.set(token, row); });
      c.on('data', mark);
      c.on('close', () => { if (this.near.get(token) === row) this.near.delete(token); });
    }
    alive(token) { const row = this.near.get(token); return !!row?.c.open && Date.now() - row.heard < 3000; }
    update() {
      if (this.destroyed) return;
      const d = this.direct, up = !!(d?.open && !d.disconnected && !d.destroyed) || !!(this.address ? this.post.ready : this.alone);
      if (up === this.up) return;
      this.up = up;
      if (up) { this.was = true; this.emit('open'); } else this.emit('disconnected');
    }
    heal() {
      const d = this.direct;
      if (this.destroyed || !d) return;
      if (d.destroyed) { if (this.address || this.links.size) { this.healed = true; this.join(); } } else if (d.disconnected) try { d.reconnect(); } catch { /* повторим */ }
    }
    reconnect() { this.heal(); }
    connect(id, options) {
      const l = new Link(id, options.metadata), d = this.direct;
      this.links.add(l);
      let timer;
      // Канал пары в турнире и без узла идёт через организатора.
      if (id.startsWith('alkashfu')) l.fallback = () => {
        if (l.relayed || l.closed || l.real) return;
        l.relayed = true; clearTimeout(timer);
        const channel = relay.dial(id, options.metadata);
        l.add(channel);
        channel.nextTry = Date.now() + (this.shaky ? 30000 : 7000);
        channel.tryDirect = () => {
          const peer = this.direct;
          if (l.real !== channel || !peer?.open || peer.disconnected || peer.destroyed) return;
          const metadata = { kind:'upgrade',channel:channel.id,token:options.metadata.token };
          return peer.connect(id,{...options,metadata});
        };
      };
      l.stop = () => {
        clearTimeout(timer); this.links.delete(l);
        if (!l.fallback) return;
        // Прямой путь открылся и вскоре заглох: дальше держимся узла, а если не отвечает он — снова пробуем оба
        if (l.real) { this.met = true; if (!l.relay && Date.now() - l.since < 30000) this.shaky = true; }
        else this.shaky = false;
      };
      l.fail = () => { if (l.closed) return; l.closed = true; l.stop(); if (l.missing && !this.destroyed) this.emit('error', l.missing); l.emit('close'); };
      const c = d?.open && !d.disconnected && !d.destroyed && !(this.shaky && l.fallback) ? d.connect(id, options) : null;
      if (c) { l.direct = c; l.add(c); if (l.fallback) timer = setTimeout(l.fallback, this.met ? AGAIN : PATH); }
      else if (l.fallback) setTimeout(l.fallback);
      else return undefined;
      return l;
    }
    destroy() {
      if (this.destroyed) return;
      this.destroyed = true; this.up = false;
      clearInterval(this.timer); clearTimeout(this.patience);
      for (const l of [...this.links]) l.close();
      this.direct?.destroy(); this.post?.close();
    }
  };
}
if (typeof Peer === 'function' && typeof WebSocket === 'function' && globalThis.crypto?.subtle) globalThis.Peer = withRelay(Peer);
