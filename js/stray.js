// Бой закончился сам, а палец ещё бьёт: такие касания не выбирают кнопку экрана итога.
'use strict';
const Stray = {
  calmAt: 0, limit: 0, spent: false,
  hold(now = Date.now()) { this.calmAt = now + 700; this.limit = now + 3000; },
  press(now = Date.now(), fighting = false) {
    const early = now < this.calmAt;
    this.spent = fighting || early;
    if (early) this.calmAt = Math.min(this.limit, Math.max(this.calmAt, now + 500));
  },
  blocks(now = Date.now()) {
    const spent = this.spent;
    this.spent = false;
    return spent || now < this.calmAt;
  }
};
