// Метрики одного соединения PeerJS. Не смешиваем каналы противника и зрителей.
'use strict';
class LinkQuality {
  // При повторном входе хозяин может ещё восстанавливать свой адрес.
  // После ответа WebRTC даём обычное время на согласование маршрута.
  static unanswered(channel, elapsed) {
    return elapsed >= 2500 && !channel.open && channel.peerConnection?.remoteDescription === null;
  }
  // При пробуждении таймер может опередить очередь пакетов. Открытому каналу
  // даём один интервал на ответ, повторный сон без ответа его не продлевает.
  static idleMs(channel, last, now, woke) {
    if (!channel?.open) return now - last;
    if (woke && (channel.wakeProbe === undefined || last >= channel.wakeProbe)) channel.wakeProbe = now;
    return now - Math.max(last, channel.wakeProbe ?? last);
  }
  // Доля потерянных кадров в процентах, джиттер и пинг в мс.
  static severity(loss, jitter) {
    if (loss >= 8 || jitter >= 55) return 2;
    if (loss >= 3 || jitter >= 22) return 1;
    return 0;
  }
  constructor() {
    this.pending = new Set();
    this.samples = [];
    this.received = new Set();
    this.sent = this.high = this.base = this.delivered = 0;
    this.rtt = this.jitter = this.remoteLoss = null;
    this.lastReply = this.lastFrame = this.lastDrop = this.lastSend = -Infinity;
    this.mode = this.remoteMode = this.good = this.drops = this.phase = 0;
  }
  // Нумерация только для успешно отправленных ненадёжных пакетов этого
  // канала. seq матча может перескакивать из-за троттлинга или ретрансляции.
  observe(n, now, frame) {
    if (!Number.isSafeInteger(n) || n <= 0) return;
    if (n > this.high) {
      if (now - this.lastFrame > 4000) {
        this.base = this.high;
        this.received.clear();
      }
      this.high = n;
      this.lastFrame = now;
      this.base = Math.max(this.base, n - 96);
      for (const i of this.received) if (i <= this.base) this.received.delete(i);
    }
    if (frame && n > this.base) {
      this.received.add(n);
      this.delivered = Math.max(this.delivered, n);
    }
  }
  loss(now) {
    // Оставляем время на доставку вне очереди. Нумерацию последнего
    // пакета дублируем в надёжном ping на случай потери всей серии.
    const end = this.high - 6, count = end - this.base;
    if (count < 12 || now - this.lastFrame > 4000) return null;
    let missing = count;
    for (const i of this.received) if (i <= end) missing--;
    return Math.round(100 * missing / count);
  }
  // На узле с лимитом оставляем больше сообщений для ввода и кадров.
  probe(interval = 0, now = performance.now()) {
    if (now - (this.lastProbe ?? -Infinity) < interval) return null;
    this.lastProbe = now;
    return this.ping(now);
  }
  ping(now = performance.now()) {
    if (this.pending.size >= 8) this.pending.delete(this.pending.values().next().value);
    this.pending.add(now);
    const active = now - this.lastSend < 2000;
    return { t:'ping', at:now, sent:this.sent, mode:active ? this.mode : 0, fallback:active && this.fallback };
  }
  pong(m, now = performance.now()) {
    this.observe(m.sent, now, false);
    this.remoteFallback = m.fallback === true;
    this.remoteMode = [1,2].includes(m.mode) ? m.mode : 0;
    // Номер из ping попадает в high, даже если реальные кадры не доходят.
    const stalled = this.high - this.delivered >= 12 && this.delivered === this.checked;
    this.checked = this.delivered;
    return { t:'pong', at:m.at, loss:this.loss(now), stalled };
  }
  sample(m, now = performance.now()) {
    if (!this.pending.delete(m.at) || now < m.at || now - m.at > 5000) return false;
    const rtt = Math.round(now - m.at);
    const previous = this.rtt;
    const fresh = now - this.lastReply > 3500;
    const delta = fresh ? 0 : Math.abs(rtt - this.rtt);
    if (fresh) this.samples = [];
    this.samples = this.samples.filter(s => now - s.at <= 10000);
    this.samples.push({ at:now, rtt });
    this.jitter = fresh ? null : .75 * (this.jitter ?? 0) + .25 * delta;
    this.rtt = rtt;
    this.lastReply = now;
    this.fallback = m.stalled === true;
    this.remoteLoss = Number.isInteger(m.loss) && m.loss >= 0 && m.loss <= 100 ? m.loss : null;
    // Длинный, но стабильный маршрут сам по себе не повод урезать частоту.
    // Потери без роста очереди часто не зависят от частоты отправки.
    // Сначала уменьшаем размер снимков. Частоту снижаем при переполнении
    // или одновременном росте RTT и устойчивых потерях.
    const floor = Math.min(...this.samples.map(s => s.rtt));
    // WebSocket доставляет очередь без потерь, но пинг растёт с каждым замером.
    const growing = this.relay && !fresh && rtt - floor >= 110 && rtt - previous >= 35;
    const pressure = growing || (this.remoteLoss >= 18 && rtt - floor >= 65);
    this.pressure = pressure ? (this.pressure || 0) + 1 : 0;
    const reduceRate = this.drops >= 3 || this.pressure >= 2;
    const reduceSize = this.drops || rtt >= 150 || LinkQuality.severity(this.remoteLoss, this.jitter);
    const level = reduceRate ? 2 : reduceSize ? 1 : 0;
    if (level >= this.mode) {
      this.mode = level;
      this.good = 0;
    } else if (++this.good >= 4) {
      this.mode--;
      this.good = 0;
    }
    this.drops = 0;
    return true;
  }
  congested(now = performance.now()) {
    if (now - this.lastDrop > 1000) this.drops = 0;
    this.lastDrop = now;
    this.good = 0;
    if (++this.drops >= 3) this.mode = 2;
  }
  prepare(frame, now = performance.now()) {
    if (this.bout !== frame.id || now - this.lastSend > 250) this.sounds = null;
    this.bout = frame.id;
    this.lastSend = now;
    if (!this.mode && !this.sounds) return frame;
    // Пропуски распределены по нечётному циклу, чтобы не вырезать все
    // чётные кадры для зрителей. Звуки передаём со следующим снимком.
    if (this.mode === 2) this.phase = (this.phase + 1) % 5;
    if (this.mode === 2 && this.phase % 2) {
      this.sounds = (this.sounds || []).concat(frame.sounds || []).slice(-12);
      return null;
    }
    const sounds = this.sounds ? this.sounds.concat(frame.sounds || []).slice(-12) : frame.sounds;
    this.sounds = null;
    if (!this.mode) return { ...frame, sounds };
    return { ...frame, sounds, parts:this.mode === 2 ? [] : frame.parts?.slice(-3), pops:frame.pops?.slice(-2) };
  }
  stats(now = performance.now()) {
    const stale = now - this.lastReply > 3500;
    const loss = stale ? null : this.loss(now) ?? this.remoteLoss;
    const rtt = stale ? null : this.rtt;
    const jitter = stale || this.jitter == null ? null : Math.round(this.jitter);
    const busy = now - this.lastDrop < 1500;
    const mode = Math.max(now - this.lastSend < 2000 ? this.mode : 0, stale ? 0 : this.remoteMode);
    const peak = stale ? null : Math.max(...this.samples.filter(s => now - s.at <= 10000).map(s => s.rtt));
    const severity = LinkQuality.severity(loss, jitter);
    const grade = stale ? (this.rtt == null ? 'wait' : 'down') :
      busy || severity === 2 || rtt >= 180 ? 'bad' :
      severity || rtt >= 90 ? 'fair' : 'good';
    const fallback = !stale && !!(this.remoteFallback || (this.fallback && now - this.lastSend < 2000));
    return { grade, rtt, peak, jitter, loss, mode, busy, fallback, relay:this.relay };
  }
}

function openLink(c, receive) {
  c.quality = new LinkQuality();
  Object.defineProperty(c.quality,'relay',{get:() => !!c.relay});
  c.sendFrame = frameChannel(c, receive);
}

// true — отправлено, null — пропуск, при ошибке отправки вызывающий код выбирает запасной маршрут.
// Синхронизация, пауза, ввод и результат никогда сюда не попадают.
function sendSnapshot(c, frame) {
  const data = c.quality.prepare(frame);
  if (!data) return null;
  const sent = c.sendFrame?.(data);
  if (sent) return true;
  if (sent === null || c.dataChannel?.bufferedAmount >= 4096) {
    c.quality.congested();
    return null;
  }
  return c.send(data) === null ? null : true;
}
