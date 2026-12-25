// Начальная регистрация PeerJS до события open. Обрывы уже открытой
// комнаты обрабатываются отдельно, чтобы не потерять место в матче.
'use strict';
class PeerStart {
  attempts = 0;
  begin() {
    this.attempts++;
    this.since = Date.now();
  }
  retry(room, now, reopen) {
    const peer = room.peer;
    if (!peer || this.attempts >= 3) return;
    const delay = peer.destroyed || peer.disconnected ? this.attempts * 1000 : 6000;
    if (now - this.since < delay) return;
    // destroy может синхронно вызвать disconnected у старого экземпляра.
    room.peer = null;
    peer.destroy();
    room.hooks.progress?.('Сервис комнат пока не ответил. Попытка ' + (this.attempts + 1) + ' из 3…');
    reopen.call(room);
  }
  static create(address, options) {
    if (address) return new Peer(address, options);
    // PeerJS без своего ID сначала делает дополнительный GET /id.
    // Адрес игрока одноразовый, независим от кода и токена возврата.
    if (globalThis.peerjs?.Peer === Peer) return new Peer('player-' + PeerRoom.random(20), options);
    return new Peer(options);
  }
  // После обмена описаниями браузеры проверяют маршруты ICE. Не обрываем
  // медленную проверку преждевременно. Общий срок регистрации и входа не меняем.
  static openingLimit(room, channel, normal) {
    const pc = channel?.peerConnection;
    if (channel?.open || !pc?.remoteDescription) return normal;
    room.answered = true;
    return ['failed','closed','disconnected'].includes(pc.iceConnectionState) ? normal : 14000;
  }
  static noRoute = 'Ответ получен, но канал WebRTC не открылся. Оставьте обе вкладки открытыми и попробуйте войти через другую сеть.';
  static failure = 'Сервис комнат не ответил за 20 секунд. Возможно, сеть не пускает к серверам игры. Попробуй другую сеть или повтори позже.';
}
