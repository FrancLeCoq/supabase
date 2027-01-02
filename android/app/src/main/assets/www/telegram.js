// Prend la place de telegram-web-app.js dans les jeux : meme interface, hors de Telegram (initData vide), sans reseau.
// Les vibrations passent par le telephone, les liens s'ouvrent dehors, « fermer » revient au poulailler.
(() => {
  const dire = (o) => window.Coque?.postMessage(JSON.stringify(o)), rien = () => {}, V = [7, 7]
  const ok = (v) => { const [a, b = 0] = String(v).split('.').map(Number); return V[0] > a || (V[0] === a && V[1] >= b) }
  const ecoutes = {}, lien = (u) => dire({ a: 'lien', url: String(u) })
  const bouton = () => { const b = { isVisible: false, show() { b.isVisible = true; return b }, hide() { b.isVisible = false; return b }, onClick(f) { b.f = f; return b }, offClick() { b.f = null; return b }, setText: () => b, enable: () => b, disable: () => b, setParams: () => b, showProgress: () => b, hideProgress: () => b }; return b }
  const vibrer = (ms) => dire({ a: 'vibre', ms })
  const W = {
    initData: '', initDataUnsafe: {}, version: V.join('.'), platform: 'unknown', colorScheme: 'light', themeParams: {}, isExpanded: true, isActive: true, isFullscreen: true,
    headerColor: '#2A0F33', backgroundColor: '#2A0F33', safeAreaInset: { top: 0, bottom: 0, left: 0, right: 0 }, contentSafeAreaInset: { top: 0, bottom: 0, left: 0, right: 0 },
    get viewportHeight() { return innerHeight }, get viewportStableHeight() { return innerHeight },
    isVersionAtLeast: ok, ready: rien, expand: rien, sendData: rien, requestFullscreen: rien, exitFullscreen: rien, lockOrientation: rien, unlockOrientation: rien,
    setHeaderColor: rien, setBackgroundColor: rien, setBottomBarColor: rien, enableClosingConfirmation: rien, disableClosingConfirmation: rien, enableVerticalSwipes: rien, disableVerticalSwipes: rien,
    onEvent(e, f) { (ecoutes[e] ||= []).push(f) }, offEvent(e, f) { ecoutes[e] = (ecoutes[e] || []).filter((x) => x !== f) },
    close: () => dire({ a: 'fermer' }), openLink: lien, openTelegramLink: lien, openInvoice: (u, f) => f?.('cancelled'),
    showAlert(t, f) { alert(t); f?.() }, showConfirm(t, f) { f?.(confirm(t)) }, showPopup(p, f) { alert(p?.message || ''); f?.('') },
    BackButton: bouton(), MainButton: bouton(), SecondaryButton: bouton(), SettingsButton: bouton(),
    HapticFeedback: { impactOccurred(s) { vibrer({ light: 10, soft: 10, medium: 20, rigid: 18, heavy: 35 }[s] || 15); return this }, notificationOccurred(t) { vibrer(t === 'error' ? 60 : 30); return this }, selectionChanged() { vibrer(6); return this } },
  }
  window.Telegram = { WebApp: W, WebView: { initParams: {}, onEvent: rien, offEvent: rien, postEvent: rien } }
  const ouvrir = window.open.bind(window)
  window.open = (u, ...a) => { const v = new URL(u || 'about:blank', location.href); if (v.protocol === 'about:' || v.origin === location.origin) return ouvrir(u, ...a); lien(v.href); return { closed: false, close: rien, focus: rien } }
  // Appli quittee ou telephone verrouille : tout se tait, et ne reprend que ce qui jouait.
  const sons = new Set(), moteurs = new Set(); let coupes = []
  const jouer = HTMLMediaElement.prototype.play
  HTMLMediaElement.prototype.play = function () { if (sons.size > 40) sons.forEach((x) => x.paused && sons.delete(x)); sons.add(this); return jouer.call(this) }
  for (const nom of ['AudioContext', 'webkitAudioContext']) if (window[nom]) window[nom] = class extends window[nom] { constructor(...a) { super(...a); moteurs.add(this) } }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      coupes = [...sons].filter((x) => !x.paused && !x.ended).map((x) => { x.pause(); return () => jouer.call(x).catch(rien) })
      for (const m of moteurs) if (m.state === 'running') { m.suspend(); coupes.push(() => m.resume()) }
    } else { for (const f of coupes) f(); coupes = [] }
  }, true)
  window.__retour = () => { const b = W.BackButton; if (b.isVisible && b.f) { b.f(); return true } return false }   // geste « retour » du telephone
})()
