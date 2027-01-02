// Случайные нажатия: бой закончился сам, а игрок ещё бьёт, или двойное нажатие попало в кнопку нового экрана.
'use strict';
const Stray = {
  last: null, calmAt: 0, early: false, fighting: false,
  hold(now = Date.now()) { this.calmAt = now + 700; },
  press(fighting, touch, now = Date.now()) {
    this.fighting = fighting;
    this.early = touch && now < this.calmAt;
    if (this.early) this.calmAt = Math.max(this.calmAt, now + 500);
  },
  // Нажали в бою, а отпустили уже на экране меню, или палец ещё не остановился.
  blocks(onScreen) {
    const stray = this.early || (this.fighting && onScreen);
    this.early = this.fighting = false;
    return stray;
  },
  // Второе быстрое нажатие в то же место, где уже другая кнопка. Клавиши и геймпад — без координат.
  twice(target, x = 0, y = 0, now = Date.now()) {
    const button = target?.closest?.('button'), was = this.last;
    if (!button) return false;
    const stray = !!was && now - was.at < 400 && Math.hypot(x - was.x, y - was.y) < 30 && button !== was.button;
    this.last = { button: stray ? was.button : button, x, y, at: now };
    return stray;
  }
};
