'use strict';
const canShare = () => Touch.on && !!navigator.share;
// Меню «Поделиться» на телефоне, иначе буфер (copy). manual: пусть человек скопирует сам.
async function sendLink(url, text, copy = url) {
  if (canShare()) {
    try { await navigator.share({ title: 'Алкаш-фу', text, url }); return 'sent'; }
    catch (e) { if (['AbortError', 'InvalidStateError'].includes(e.name)) return 'cancel'; }
  }
  try { await navigator.clipboard.writeText(copy); return 'copied'; } catch { return 'manual'; }
}
