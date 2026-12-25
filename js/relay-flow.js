'use strict';

// Отсчёт всегда от полного снимка. Потеря одной дельты не портит следующие.
// Упаковываем только массивы известной длины, объекты заменяем целиком.
class RelayFrames {
  static diff(base, row) {
    if (base === row) return undefined;
    if (!Array.isArray(base) || !Array.isArray(row)) return row;
    // Два массива означают маску изменений. -1 заменяет весь массив.
    if (base.length !== row.length || row.length > 30) return [-1,row];
    const p = [0];
    for (let i=0; i<row.length; i++) {
      const value = RelayFrames.diff(base[i],row[i]);
      if (value !== undefined) { p[0] |= 1 << i; p.push(value); }
    }
    return p[0] ? p : undefined;
  }
  static apply(base, row) {
    if (!Array.isArray(base) || !Array.isArray(row)) return row;
    const [mask,...values] = row;
    if (mask === -1 && Array.isArray(values[0])) return values[0];
    if (!Number.isInteger(mask) || mask < 0 || base.length > 30 || mask >>> base.length) throw Error('frame mask');
    let n = 0;
    const out = base.map((v,i) => mask & (1<<i) ? RelayFrames.apply(v,values[n++]) : v);
    if (n !== values.length) throw Error('frame length');
    return out;
  }
  pack(data, now, path) {
    // Копия также нормализует undefined в массивах и отвязывает изменяемые эффекты.
    const full = JSON.stringify(data), row = JSON.parse(full);
    const f = this.serial = (this.serial || 0) + 1, base = this.base;
    if (base && path === this.path && now-this.at < 500 && f-this.key < 15 &&
        row[3] === base[3] && row[6]?.[4] === base[6]?.[4] && row[6]?.[2] === base[6]?.[2]) {
      const d = RelayFrames.diff(base,row) || [0];
      if (JSON.stringify(d).length + 12 < full.length) return {f,b:this.key,d};
    }
    this.base = row; this.key = f; this.at = now; this.path = path;
    return {f,d:row};
  }
  unpack({f,b,d}) {
    if (!Number.isSafeInteger(f) || f <= (this.received || 0)) return null;
    if (b !== undefined && b !== this.source) return null;
    const row = b === undefined ? d : RelayFrames.apply(this.original,d);
    if (!Array.isArray(row)) return null;
    if (b === undefined) { this.original = row; this.source = f; }
    this.received = f;
    // Игра может менять принятый предмет или реплику бабушки.
    return JSON.parse(JSON.stringify(row));
  }
}

// Замеры отдельны для каждого соперника, даже если сокет организатора общий.
class RelayRoutes {
  constructor() { this.paths = new Map(); }
  probe(node, now) {
    let path = this.paths.get(node);
    if (!path) {
      path = {count:0, pending:new Set()};
      this.paths.set(node,path);
    }
    if (path.pending.size >= 4) path.pending.delete(path.pending.values().next().value);
    path.pending.add(now);
    path.sent = now;
  }
  reply(node, at, now) {
    const path = this.paths.get(node), ms = now-at;
    if (!path?.pending.delete(at) || ms < 0 || ms > 5000) return;
    if (now-path.last > 5000) path.count = 0;
    path.rtt = path.count ? .6*path.rtt + .4*ms : ms;
    path.count++;
    path.last = now;
  }
  best(nodes, current, now) {
    // Для редких снимков учитываем ожидание следующего кадра. Не прыгаем
    // между узлами при небольшой разнице или по одному удачному ответу.
    const score = node => {
      const path = this.paths.get(node);
      return node?.ready && path && now-path.last < 4000 ? path.rtt + node.gap : Infinity;
    };
    let best = current;
    for (const n of nodes) {
      if (this.paths.get(n)?.count >= 2 && score(n)+35 < score(best)) best = n;
    }
    return best;
  }
}
