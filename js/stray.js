// Бой закончился сам, а игрок ещё бьёт: такие нажатия не выбирают кнопку экрана итога.
'use strict';
const Stray = {
  calmAt: 0, early: false, fighting: false,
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
  }
};
