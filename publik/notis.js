/* Notiser på gästsidan: rutan "Notiser" med knappen "Få notiser".

   Det enda på sidan som skriver något (Kristian, 5 december). Slår gästen
   på notiser:
   1. telefonen frågar om lov, och service workern (sw.js) registreras;
   2. webbläsaren ger en notisadress hos sin notistjänst;
   3. sidan loggar in anonymt hos Firebase (inget namn, ingen e-post) och
      sparar adressen under /publikNotis/{id}. Reglerna låter varje telefon
      nå bara sin egen adress, och ingen kan läsa dem utom molnfunktionen.
   Stänger gästen av tas adressen bort. Inget annat sparas.

   Ingen Firebase-kod laddas: inloggningen och skrivningen går direkt mot
   Firebase REST-adresser. Nyckeln nedan är samma webbnyckel som Snökoll
   har i sin sida; den är inte hemlig, utan begränsas till våra adresser i
   Google Cloud. ?demo slår aldrig på något. */
(() => {
  'use strict';
  /* Notiserna som syns stängs när sidan visas (23 december). På Android
     följer bollen med siffran på ikonen de notiser som ligger kvar i
     telefonens lista, så den stod kvar när gästen öppnade sidan från ikonen
     i stället för att trycka på notisen. Nu räcker det att öppna sidan:
     varje notis från den här sidan stängs, och brickan nollas där
     webbläsaren har en (iPhone). getRegistration hör bara till den här
     adressen, så Snökolls notiser rörs aldrig, och utan service worker
     finns inget att stänga. */
  async function stangNotiser() {
    if (document.hidden || !('serviceWorker' in navigator)) return;
    try {
      const reg = await navigator.serviceWorker.getRegistration('./');
      if (reg && reg.getNotifications) for (const n of await reg.getNotifications()) n.close();
    } catch (e) { /* ingen notis att stänga */ }
    try { if (navigator.clearAppBadge) await navigator.clearAppBadge(); } catch (e) { /* ingen bricka */ }
  }
  // pageshow kommer när sidan öppnas och när den tas fram ur webbläsarens
  // minne, visibilitychange när appen kommer fram på skärmen igen.
  document.addEventListener('visibilitychange', stangNotiser);
  window.addEventListener('pageshow', stangNotiser);

  const el = document.getElementById('notis');
  if (!el) return;
  const NYCKEL = 'AIzaSyC0TZQEb2f3ihslleOBK9KfJFMCsI4DoQQ';
  const DB = 'https://snoprognos-default-rtdb.europe-west1.firebasedatabase.app';
  const VAPID = 'BOJOx34dc_EdTgnJx9lYE2uYmiUMMQqmsFtRRfq-9TmlsqmObNg9mkAKC68tO57w32HA6E4-j7LPPiv6CiHLrrU';
  const LAGER = 'skidsparNotis';
  const DEMO = new URLSearchParams(location.search).has('demo');
  const stod = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const hemskarm = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  let lage = 'av', medd = '';

  const lagrat = () => { try { const o = JSON.parse(localStorage.getItem(LAGER) || 'null'); return o && typeof o.uid === 'string' && typeof o.rt === 'string' ? o : null; } catch (e) { return null; } };
  const lagra = o => { try { if (o) localStorage.setItem(LAGER, JSON.stringify(o)); else localStorage.removeItem(LAGER); } catch (e) { } };
  const nyckelBytes = s => { const b = atob((s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)); };

  async function json(url, opt) {
    const r = await fetch(url, opt);
    if (!r.ok) throw new Error('svar ' + r.status);
    return r.status === 204 ? null : r.json();
  }
  // En anonym inloggning: samma id som förra gången om det går, annars ett nytt.
  async function inloggning() {
    const o = lagrat();
    if (o) {
      try {
        const r = await json('https://securetoken.googleapis.com/v1/token?key=' + NYCKEL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(o.rt) });
        if (r && r.user_id === o.uid && r.id_token) return { uid: o.uid, tok: r.id_token, rt: r.refresh_token || o.rt };
      } catch (e) { /* ett nytt id nedan */ }
    }
    const r = await json('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + NYCKEL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }) });
    if (!r || !r.localId || !r.idToken || !r.refreshToken) throw new Error('ingen inloggning');
    return { uid: r.localId, tok: r.idToken, rt: r.refreshToken };
  }
  const adress = (k) => DB + '/publikNotis/' + encodeURIComponent(k.uid) + '.json?auth=' + encodeURIComponent(k.tok);

  async function spara(sub) {
    const j = sub.toJSON(), k = await inloggning();
    await json(adress(k), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ e: j.endpoint, k: j.keys.p256dh, a: j.keys.auth, ts: { '.sv': 'timestamp' } }) });
    lagra({ uid: k.uid, rt: k.rt, e: j.endpoint });
  }

  async function slaPa() {
    if (DEMO) { medd = 'I exempelläget slås inga notiser på.'; rita(); return; }
    lage = 'arbetar'; medd = ''; rita();
    try {
      const lov = await Notification.requestPermission();
      if (lov !== 'granted') { lage = lov === 'denied' ? 'nekad' : 'av'; rita(); return; }
      const reg = await navigator.serviceWorker.register('./sw.js');
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: nyckelBytes(VAPID) });
      await spara(sub);
      lage = 'pa'; medd = 'Klart. Du får en notis när spåret är nyspårat, när det stängs och när snögruppen skriver något här.';
    } catch (e) {
      lage = 'av'; medd = 'Det gick inte att slå på notiserna. Försök igen om en stund.';
    }
    rita();
  }

  async function slaAv() {
    lage = 'arbetar'; medd = ''; rita();
    try {
      const reg = await navigator.serviceWorker.getRegistration('./');
      const sub = reg && await reg.pushManager.getSubscription();
      if (sub) await sub.unsubscribe();
      if (lagrat()) { const k = await inloggning(); await json(adress(k), { method: 'DELETE' }); }
      lagra(null);
      lage = 'av'; medd = 'Notiserna är avstängda på den här telefonen.';
    } catch (e) {
      lage = 'pa'; medd = 'Det gick inte att stänga av. Försök igen om en stund.';
    }
    rita();
  }

  // Hur det står till när sidan öppnas. Har webbläsaren bytt notisadress sparas den nya.
  async function start() {
    if (!stod || DEMO || Notification.permission === 'denied') { if (stod && Notification.permission === 'denied') lage = 'nekad'; rita(); return; }
    const o = lagrat();
    if (o && Notification.permission === 'granted') {
      try {
        const reg = await navigator.serviceWorker.getRegistration('./');
        const sub = reg && await reg.pushManager.getSubscription();
        if (sub) { lage = 'pa'; if (sub.endpoint !== o.e) spara(sub).catch(() => { }); }
      } catch (e) { /* visas som avstängt */ }
    }
    rita();
  }

  function knapp(text, gor) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = text;
    b.addEventListener('click', gor); return b;
  }
  function stycke(text, klass) { const p = document.createElement('p'); p.textContent = text; if (klass) p.className = klass; return p; }
  function rita() {
    const h = document.createElement('h2'); h.textContent = 'Notiser';
    const delar = [h];
    if (!stod && iphone && !hemskarm) delar.push(stycke('På iPhone går notiser bara när sidan ligger på hemskärmen: tryck på Dela, välj Lägg till på hemskärmen och öppna sidan därifrån.'));
    else if (!stod) delar.push(stycke('Den här webbläsaren kan inte ta emot notiser från sidan.'));
    else if (lage === 'nekad') delar.push(stycke('Notiser från sidan är avstängda i telefonens inställningar. Slå på dem där för den här sidan om du vill ha dem.'));
    else if (lage === 'pa') delar.push(stycke('Notiserna är på för den här telefonen: när spåret är nyspårat, med vädret till morgonen, när spåret stängs och när snögruppen skriver något här.'), knapp('Stäng av notiserna', slaAv));
    else if (lage === 'arbetar') delar.push(stycke('Ett ögonblick …'));
    else delar.push(stycke('Få en notis när spåret är nyspårat, med vädret till morgonen, när spåret stängs och när snögruppen skriver något här.'), knapp('Få notiser', slaPa));
    if (medd) delar.push(stycke(medd, 'medd'));
    el.replaceChildren(...delar);
    el.hidden = false;
  }

  start();
})();
