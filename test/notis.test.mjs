/* Prov av notiserna på den publika sidan: publik/notis.js (knappen "Få
   notiser") och publik/sw.js (service workern som bara tar emot notiser).
   Skripten körs i Node med en låtsaswebbläsare. Att reglerna godtar det
   notis.js sparar provas i test/regler.test.mjs, och molnfunktionens
   bedömning i functions/gast.test.js. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { laddaApp } from './app-ram.mjs';

const rot = new URL('../', import.meta.url);
const las = f => fs.readFileSync(new URL(f, rot), 'utf8');
const NOTIS = las('publik/notis.js'), SW = las('publik/sw.js');
const vanta = async (n = 20) => { for (let i = 0; i < n; i++) await new Promise(r => setImmediate(r)); };
const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/abc:APA91b';

// En låtsaswebbläsare. lov = vad telefonen svarar när sidan frågar om notiser.
function sida({ search = '', lov = 'granted', tillstand = 'default', lagrat = {}, stod = true, ua = 'Mozilla/5.0 (Linux; Android 14)', hemskarm = false, prenum = null, svara = null, notiser = [], bricka = false } = {}) {
  const lager = new Map(Object.entries(lagrat)), anrop = [], reg = [], h = { avslutad: 0, subOpt: null };
  const el = { hidden: true, delar: [], replaceChildren(...d) { this.delar = d; } };
  const element = tag => ({ tag, textContent: '', className: '', type: '', lyss: {}, addEventListener(t, f) { this.lyss[t] = f; } });
  let sub = prenum;
  const nySub = () => ({ endpoint: ENDPOINT, toJSON() { return { endpoint: this.endpoint, keys: { p256dh: 'B' + 'x'.repeat(86), auth: 'a'.repeat(22) } }; }, unsubscribe: async () => { h.avslutad++; sub = null; return true; } });
  const lyss = { doc: {}, win: {} }, stangda = [], nollad = [];
  const oppna = notiser.map(tag => ({ tag, close() { stangda.push(tag); } }));
  const registrering = { getNotifications: async () => oppna.filter(n => !stangda.includes(n.tag)), pushManager: { getSubscription: async () => sub, subscribe: async o => { h.subOpt = o; sub = nySub(); return sub; } } };
  const Notification = { permission: tillstand, requestPermission: async () => { Notification.permission = lov; return lov; } };
  const navigator = { userAgent: ua, platform: /iPhone/.test(ua) ? 'iPhone' : 'Linux', maxTouchPoints: 5, standalone: hemskarm };
  if (bricka) navigator.clearAppBadge = async () => { nollad.push(1); };
  if (stod) navigator.serviceWorker = { register: async u => { reg.push(u); return registrering; }, ready: Promise.resolve(registrering), getRegistration: async () => reg.length || sub || notiser.length ? registrering : undefined };
  const svar = (url, opt) => {
    if (svara) { const s = svara(url, opt); if (s) return s; }
    if (url.includes('accounts:signUp')) return { ok: true, status: 200, json: async () => ({ localId: 'uid-gast', idToken: 'tok1', refreshToken: 'rt1' }) };
    if (url.includes('securetoken')) return { ok: true, status: 200, json: async () => ({ user_id: 'uid-gast', id_token: 'tok2', refresh_token: 'rt2' }) };
    return { ok: true, status: 200, json: async () => null };
  };
  const ctx = {
    document: { hidden: false, getElementById: id => id === 'notis' ? el : null, createElement: element, addEventListener: (t, f) => { lyss.doc[t] = f; } },
    addEventListener: (t, f) => { lyss.win[t] = f; },
    location: { search }, URLSearchParams, navigator, Notification, atob, Uint8Array, JSON, encodeURIComponent,
    matchMedia: q => ({ matches: hemskarm && /standalone/.test(q) }),
    localStorage: { getItem: k => lager.has(k) ? lager.get(k) : null, setItem: (k, v) => lager.set(k, String(v)), removeItem: k => lager.delete(k) },
    fetch: async (url, opt = {}) => { anrop.push({ url, metod: opt.method || 'GET', body: opt.body }); return svar(url, opt); }
  };
  if (stod) ctx.PushManager = function () { };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(NOTIS, ctx, { filename: 'publik/notis.js' });
  const text = () => el.delar.map(d => d.textContent).join(' | ');
  const knapp = () => el.delar.find(d => d.tag === 'button');
  return { el, anrop, reg, h, lager, text, knapp, ctx, lyss, stangda, nollad, tryck: async () => { knapp().lyss.click(); await vanta(); } };
}

test('notiser: ett tryck slår på, med anonym inloggning och adressen sparad under det egna id:t', async () => {
  const s = sida();
  await vanta();
  assert.equal(s.el.hidden, false);
  assert.match(s.text(), /^Notiser \| Få en notis när spåret är nyspårat, med vädret till morgonen, när spåret stängs och när snögruppen skriver något här\. \| Få notiser$/);
  await s.tryck();
  assert.deepEqual(s.reg, ['./sw.js']);
  // Den publika nyckeln går till webbläsaren som 65 byte.
  assert.equal(s.h.subOpt.userVisibleOnly, true);
  const v = /const VAPID = '([^']+)'/.exec(NOTIS)[1];
  assert.deepEqual([...s.h.subOpt.applicationServerKey], [...Buffer.from(v, 'base64url')]);
  assert.equal(s.h.subOpt.applicationServerKey.length, 65);
  // En anonym inloggning, och adressen sparas under det id:t med databasens egen tid.
  assert.deepEqual(s.anrop.map(a => a.metod + ' ' + a.url.split('?')[0]), [
    'POST https://identitytoolkit.googleapis.com/v1/accounts:signUp',
    'PUT https://snoprognos-default-rtdb.europe-west1.firebasedatabase.app/publikNotis/uid-gast.json']);
  assert.match(s.anrop[1].url, /\?auth=tok1$/);
  assert.deepEqual(JSON.parse(s.anrop[1].body), { e: ENDPOINT, k: 'B' + 'x'.repeat(86), a: 'a'.repeat(22), ts: { '.sv': 'timestamp' } });
  assert.deepEqual(JSON.parse(s.lager.get('skidsparNotis')), { uid: 'uid-gast', rt: 'rt1', e: ENDPOINT });
  assert.match(s.text(), /Notiserna är på för den här telefonen[\s\S]*Stäng av notiserna \| Klart\./);
  // Stäng av: adressen tas bort med samma id, och webbläsarens prenumeration avslutas.
  await s.tryck();
  assert.equal(s.h.avslutad, 1);
  assert.deepEqual(s.anrop.slice(2).map(a => a.metod + ' ' + a.url.split('?')[0]), [
    'POST https://securetoken.googleapis.com/v1/token',
    'DELETE https://snoprognos-default-rtdb.europe-west1.firebasedatabase.app/publikNotis/uid-gast.json']);
  assert.match(s.anrop[2].body, /^grant_type=refresh_token&refresh_token=rt1$/);
  assert.match(s.anrop[3].url, /\?auth=tok2$/);
  assert.equal(s.lager.has('skidsparNotis'), false);
  assert.match(s.text(), /Få notiser \| Notiserna är avstängda på den här telefonen\./);
});

test('notiser: nej från telefonen, exempelläget och fel sparar ingenting', async () => {
  // Telefonen säger nej.
  const nej = sida({ lov: 'denied' });
  await vanta(); await nej.tryck();
  assert.deepEqual([nej.anrop, nej.reg], [[], []]);
  assert.match(nej.text(), /avstängda i telefonens inställningar/);
  assert.equal(nej.knapp(), undefined);
  // Redan nej när sidan öppnas.
  const redan = sida({ tillstand: 'denied' });
  await vanta();
  assert.match(redan.text(), /avstängda i telefonens inställningar/);
  // ?demo slår aldrig på något.
  const demo = sida({ search: '?demo' });
  await vanta(); await demo.tryck();
  assert.deepEqual([demo.anrop, demo.reg], [[], []]);
  assert.match(demo.text(), /I exempelläget slås inga notiser på\./);
  // Databasen säger nej: sägs, och inget sparas i telefonen.
  const fel = sida({ svara: (url, opt) => opt.method === 'PUT' ? { ok: false, status: 401, json: async () => ({}) } : null });
  await vanta(); await fel.tryck();
  assert.match(fel.text(), /Det gick inte att slå på notiserna\. Försök igen om en stund\./);
  assert.equal(fel.lager.has('skidsparNotis'), false);
  assert.ok(fel.knapp(), 'knappen finns kvar');
});

test('notiser: iPhone utan hemskärm och webbläsare utan notiser får besked, och en ny adress sparas när sidan öppnas', async () => {
  const iphone = sida({ stod: false, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)' });
  await vanta();
  assert.match(iphone.text(), /På iPhone går notiser bara när sidan ligger på hemskärmen: tryck på Dela, välj Lägg till på hemskärmen/);
  assert.equal(iphone.knapp(), undefined);
  const gammal = sida({ stod: false });
  await vanta();
  assert.match(gammal.text(), /Den här webbläsaren kan inte ta emot notiser från sidan\./);
  // Påslaget sedan förut: visas som på. Har webbläsaren bytt adress sparas den nya under samma id.
  const prenum = { endpoint: ENDPOINT + 'NY', toJSON() { return { endpoint: this.endpoint, keys: { p256dh: 'B' + 'y'.repeat(86), auth: 'b'.repeat(22) } }; }, unsubscribe: async () => true };
  const pa = sida({ tillstand: 'granted', prenum, lagrat: { skidsparNotis: JSON.stringify({ uid: 'uid-gast', rt: 'rt1', e: ENDPOINT }) } });
  await vanta();
  assert.match(pa.text(), /Notiserna är på för den här telefonen/);
  assert.deepEqual(pa.anrop.map(a => a.metod + ' ' + a.url.split('?')[0].split('/').pop()), ['POST token', 'PUT uid-gast.json']);
  assert.equal(JSON.parse(pa.anrop[1].body).e, ENDPOINT + 'NY');
  // Samma adress som förut: inget skickas.
  const samma = sida({ tillstand: 'granted', prenum: Object.assign({}, prenum, { endpoint: ENDPOINT }), lagrat: { skidsparNotis: JSON.stringify({ uid: 'uid-gast', rt: 'rt1', e: ENDPOINT }) } });
  await vanta();
  assert.deepEqual(samma.anrop, []);
});

test('notiser: skriptet når bara inloggningen och sin egen gren i databasen, och nycklarna stämmer med Snökoll och molnfunktionen', () => {
  const adresser = [...NOTIS.matchAll(/'(https:\/\/[^']+)'/g)].map(m => m[1].split('/').slice(0, 3).join('/'));
  assert.deepEqual([...new Set(adresser)].sort(), ['https://identitytoolkit.googleapis.com', 'https://securetoken.googleapis.com', 'https://snoprognos-default-rtdb.europe-west1.firebasedatabase.app']);
  assert.deepEqual([...NOTIS.matchAll(/DB \+ '([^']+)'/g)].map(m => m[1]), ['/publikNotis/']);
  assert.doesNotMatch(NOTIS, /innerHTML|eval\(|gstatic/);
  // Webbnyckeln är samma som Snökolls (begränsad till våra adresser i Google Cloud), och den publika notisnyckeln samma som molnfunktionens.
  assert.equal(/const NYCKEL = '([^']+)'/.exec(NOTIS)[1], /apiKey: '([^']+)'/.exec(las('app/index.html'))[1]);
  assert.equal(/const VAPID = '([^']+)'/.exec(NOTIS)[1], /const GAST_VAPID_PUBLIK = '([^']+)'/.exec(las('functions/index.js'))[1]);
  // Den hemliga delen står ingenstans i repot: molnfunktionen läser den som hemlighet.
  assert.match(las('functions/index.js'), /defineSecret\('GAST_VAPID_PRIVAT'\)/);
  // Sidfoten säger vad som sparas.
  assert.match(las('publik/sida.js'), /Slår du på notiser sparas bara telefonens notisadress, under ett anonymt id utan namn/);
});

test('molnfunktionen räknar med lika många sträckor som appen och sidan', () => {
  const G = createRequire(import.meta.url)('../functions/gast.js');
  assert.equal(G.ANTAL_SEG, laddaApp().kor('sparAntalSeg()'));
});

test('service workern visar notisen den får, och ett tryck öppnar sidan', async () => {
  const lyss = {}, visat = [], oppnat = [];
  const self = {
    addEventListener: (t, f) => { lyss[t] = f; }, skipWaiting() { }, location: { origin: 'https://skidspar.pettersson.app' },
    registration: { showNotification: (t, o) => { visat.push([t, JSON.parse(JSON.stringify(o))]); return Promise.resolve(); } },
    clients: { claim: () => Promise.resolve(), matchAll: async () => [], openWindow: async u => { oppnat.push(u); } }
  };
  const ctx = { self, URL, JSON };
  vm.createContext(ctx); vm.runInContext(SW, ctx);
  assert.deepEqual(Object.keys(lyss).sort(), ['activate', 'install', 'notificationclick', 'push'], 'ingen fetch: sidan hämtas alltid från nätet');
  const push = async d => { let p; lyss.push({ data: { json: () => { if (d instanceof Error) throw d; return d; } }, waitUntil: x => { p = x; } }); await p; };
  await push({ titel: 'Nyspårat i Sparbanksspåret', text: '0,9 km är spårat.', tag: 'sparat' });
  assert.deepEqual(visat[0], ['Nyspårat i Sparbanksspåret', { body: '0,9 km är spårat.', tag: 'sparat', icon: './skidakare-192.png', badge: './skidakare-notis-96.png' }]);
  // Konstigt innehåll: en notis ändå, med säkra värden.
  await push({ titel: 42, text: 'x'.repeat(500), tag: '<b>' });
  assert.deepEqual([visat[1][0], visat[1][1].body.length, visat[1][1].tag], ['Sparbanksspåret', 240, 'skidspar']);
  await push(new Error('inte json'));
  assert.equal(visat[2][0], 'Sparbanksspåret');
  let p, stangd = false;
  lyss.notificationclick({ notification: { close: () => { stangd = true; } }, waitUntil: x => { p = x; } });
  await p;
  assert.deepEqual([stangd, oppnat], [true, ['./']]);
});

// 23 december: bollen med siffran på ikonen stod kvar när gästen öppnade
// sidan från ikonen i stället för att trycka på notisen. På Android följer
// bollen notiserna i telefonens lista, så sidan stänger sina egna när den visas.
test('notiser: att öppna sidan stänger notiserna som syns och nollar brickan', async () => {
  let s = sida({ notiser: ['sparat', 'anslag-a1'], bricka: true });
  await vanta();
  assert.deepEqual(s.stangda, [], 'inget stängs innan sidan visas');
  s.lyss.win.pageshow({});
  await vanta();
  assert.deepEqual([s.stangda, s.nollad.length], [['sparat', 'anslag-a1'], 1]);
  // En notis som kommer medan sidan ligger i bakgrunden stängs inte förrän
  // sidan kommer fram igen.
  s = sida({ notiser: ['oppet'] });
  await vanta();
  s.ctx.document.hidden = true;
  s.lyss.doc.visibilitychange({});
  await vanta();
  assert.deepEqual(s.stangda, []);
  s.ctx.document.hidden = false;
  s.lyss.doc.visibilitychange({});
  await vanta();
  assert.deepEqual(s.stangda, ['oppet'], 'utan clearAppBadge stängs notiserna ändå');
  // Utan service worker, eller utan notiser påslagna, händer inget och inget fel.
  s = sida({ stod: false });
  s.lyss.win.pageshow({});
  await vanta();
  s = sida({ bricka: true });
  s.lyss.win.pageshow({});
  await vanta();
  assert.deepEqual([s.stangda, s.nollad.length], [[], 1]);
  // Bara den här adressens service worker frågas.
  assert.match(NOTIS, /getRegistration\('\.\/'\)\;\s*\n\s*if \(reg && reg\.getNotifications\)/);
});

// 23 december: Android ritar den lilla notisikonen bara ur det som inte är
// genomskinligt. Med sidans vanliga ikon (blå botten) blev den en vit fyrkant.
test('notiser: den lilla notisikonen är genomskinlig utom figuren', () => {
  const namn = SW.match(/badge: '\.\/([\w-]+\.png)'/)[1];
  const b = fs.readFileSync(new URL('publik/' + namn, rot));
  assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20), b[25]], [96, 96, 6], '96 × 96 med genomskinlighet (RGBA)');
  const d = []; for (let i = 8; i < b.length;) { const l = b.readUInt32BE(i); if (b.toString('latin1', i + 4, i + 8) === 'IDAT') d.push(b.subarray(i + 8, i + 8 + l)); i += 12 + l; }
  const r = zlib.inflateSync(Buffer.concat(d)), rad = 96 * 4 + 1;
  assert.ok([...Array(96)].every((_, y) => r[y * rad] === 0), 'raderna är ofiltrerade, som test/ikoner.mjs skriver dem');
  let synligt = 0;
  for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) if (r[y * rad + 1 + x * 4 + 3] > 128) synligt++;
  const hornen = [[0, 0], [95, 0], [0, 95], [95, 95]].map(([x, y]) => r[y * rad + 1 + x * 4 + 3]);
  assert.deepEqual(hornen, [0, 0, 0, 0], 'hörnen är genomskinliga');
  assert.ok(synligt > 96 * 96 * .1 && synligt < 96 * 96 * .5, 'figuren täcker en del av rutan, inte hela: ' + synligt);
  assert.match(las('test/ikoner.mjs'), new RegExp("NOTISIKON = \\['" + namn.replace('.', '\\.') + "'"));
});
