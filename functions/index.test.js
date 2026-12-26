// Prov av kopplingen i index.js: node --test index.test.js
// Firebase är en atrapp (databas, inloggning och utskick i minnet), så provet
// behöver inga npm-paket och rör ingenting på riktigt. Det som provas är att
// rätt telefoner får rätt notis hela vägen från databasen till utskicket.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Module = require('module');

const MIN = 60000, DYGN = 24 * 3600e3;
const T0 = Date.UTC(2026, 11, 9, 5, 0, 0);
const utc = ms => new Date(ms).toUTCString();

/* ---------- atrapperna ---------- */
let trad = {}, konton = {}, skickat = [], gastSkickat = [], logg = [], nu = T0;
const delar = p => String(p || '').split('/').filter(Boolean);
// Tomma listor och objekt finns inte i Realtime Database.
function somDatabasen(v) {
  if (v === null || v === undefined) return null;
  if (typeof v !== 'object') return v;
  if (Array.isArray(v)) { const l = v.map(somDatabasen).filter(x => x !== null); return l.length ? l : null; }
  const o = {};
  for (const [k, x] of Object.entries(v)) { const y = somDatabasen(x); if (y !== null) o[k] = y; }
  return Object.keys(o).length ? o : null;
}
const las = p => { let o = trad; for (const k of delar(p)) { if (!o || typeof o !== 'object' || !(k in o)) return null; o = o[k]; } return somDatabasen(o); };
function satt(p, v) {
  const d = delar(p); let o = trad;
  for (const k of d.slice(0, -1)) o = o[k] = (o[k] && typeof o[k] === 'object') ? o[k] : {};
  // Databasens egen uppräkning (ServerValue.increment).
  if (v && typeof v === 'object' && v['.sv'] && typeof v['.sv'].increment === 'number') v = (Number(o[d[d.length - 1]]) || 0) + v['.sv'].increment;
  if (v === null || v === undefined) delete o[d[d.length - 1]]; else o[d[d.length - 1]] = JSON.parse(JSON.stringify(v));
}
const db = { ref: p => ({
  get: async () => ({ val: () => las(p) }),
  update: async upd => { for (const [k, v] of Object.entries(upd)) satt((p ? p + '/' : '') + k, v); },
  set: async v => satt(p, v),
  remove: async () => satt(p, null),
  // Som den riktiga: första försöket görs mot ett tomt värde, och görs om mot det som står där.
  transaction: async f => { f(null); const ny = f(las(p)); if (ny !== undefined) satt(p, ny); return { committed: ny !== undefined, snapshot: { val: () => las(p) } }; }
}) };
const adminAtrapp = {
  initializeApp() {},
  database: Object.assign(() => db, { ServerValue: { increment: n => ({ '.sv': { increment: n } }) } }),
  auth: () => ({
    getUser: async uid => { if (konton[uid]) return konton[uid]; const e = new Error('kontot finns inte'); e.code = 'auth/user-not-found'; throw e; },
    getUserByEmail: async a => { const k = Object.values(konton).find(k => k.email && k.email.toLowerCase() === a); if (k) return k; const e = new Error('kontot finns inte'); e.code = 'auth/user-not-found'; throw e; }
  }),
  messaging: () => ({ sendEach: async msgs => { skickat.push(...msgs); return { successCount: msgs.length, failureCount: 0, responses: msgs.map(() => ({ success: true })) }; } })
};
const riktig = Module._load;
Module._load = function (namn, ...resten) {
  if (namn === 'firebase-admin') return adminAtrapp;
  if (namn === 'firebase-functions/v2/scheduler') return { onSchedule: (opt, f) => Object.assign(f, { opt }) };
  if (namn === 'firebase-functions/v2/https') return { onRequest: (opt, f) => Object.assign(f, { opt }) };
  if (namn === 'firebase-functions/logger') return { info: (...a) => logg.push(a), warn: (...a) => logg.push(a), error: (...a) => logg.push(a) };
  if (namn === 'firebase-functions/params') return { defineSecret: () => ({ value: () => 'hemlig' }) };
  // Gästernas notiser går med vanlig webbnotis, inte FCM.
  if (namn === 'web-push') return { sendNotification: async (till, data) => { gastSkickat.push({ till: till.endpoint, data: JSON.parse(data) }); } };
  return riktig.call(this, namn, ...resten);
};
const idx = require('./index.js');
Module._load = riktig;

const riktigNu = Date.now, riktigLogg = console.log;
test.beforeEach(() => { trad = {}; konton = {}; skickat = []; gastSkickat = []; logg = []; nu = T0; Date.now = () => nu; console.log = (...a) => logg.push(a); });
test.afterEach(() => { Date.now = riktigNu; console.log = riktigLogg; });

const konto = (email, vagar, x = {}) => Object.assign({ email, emailVerified: !!email && vagar.includes('google.com'), providerData: vagar.map(providerId => ({ providerId })),
  metadata: { creationTime: utc(T0 - 30 * DYGN), lastSignInTime: utc(T0 - 20 * DYGN), lastRefreshTime: utc(T0 - DYGN) } }, x);
const tel = (namn, x = {}) => Object.assign({ token: 'token-' + namn + '-' + 'x'.repeat(20), ts: 1 }, x);
const lok = ms => new Date(ms + 3600e3).toISOString().slice(0, 19);
const live = (t, k415) => ({ meta: { ts: t - 20000, gssTid: lok(t), sqlOk: true }, enheter: { 'SGC400-3': { k415, brunn: 7, senastHord: lok(t - 10000), flode: k415 === 6 ? 8 : 0 } }, larm: [] });
const till = () => skickat.map(m => m.token.split('-')[1]).sort();

function snogruppen() {
  trad.members = { 'kristian@example,com': { role: 'admin', name: 'Kristian' }, 'anna,andersson@example,com': { role: 'viewer', name: 'Anna' }, 'fredrik@example,com': { role: 'admin', name: 'Fredrik' } };
  trad.atkomst = { 'u-vera': { roll: 'volontar' }, 'u-viktor': { roll: 'volontar' }, 'u-maja': { roll: 'medlem' } };
  konton = {
    'u-kristian': konto('kristian@example.com', ['google.com']), 'u-anna': konto('Anna.Andersson@example.com', ['google.com']), 'u-fredrik': konto('fredrik@example.com', ['google.com']),
    'u-vera': konto('vera@example.com', ['google.com']), 'u-viktor': konto(null, ['facebook.com']), 'u-maja': konto('maja@example.com', ['facebook.com']),
    'u-utanfor': konto('utanfor@example.com', ['google.com'])
  };
  trad.notis = {
    'u-kristian': { mobil: tel('kristian'), platta: tel('kristianplatta', { larm: false }) },
    'u-anna': { mobil: tel('anna') },
    'u-fredrik': { mobil: tel('fredrik', { larm: false }) },
    'u-vera': { mobil: tel('vera', { bem: true }) },
    'u-viktor': { mobil: tel('viktor', { larm: true }) },
    'u-maja': { mobil: tel('maja') },
    'u-utanfor': { mobil: tel('utanfor', { larm: true }) },
    'u-borta': { mobil: tel('borta', { larm: true }) }
  };
}
// Kanonen kör tre minuter och står sedan i fel: larmet kommer minut 6.
async function larmet() {
  for (let m = 0; m < 9; m++) { nu = T0 + m * MIN; trad.live = live(nu, m < 3 ? 6 : 1); await idx.vakt(); }
}

test('funktionerna går på klocka, en körning åt gången och utan omkörning', () => {
  assert.strictEqual(idx.vakt.opt.schedule, 'every 1 minutes');
  assert.strictEqual(idx.ansokanvakt.opt.schedule, 'every 5 minutes');
  assert.strictEqual(idx.rensning.opt.schedule, '0 4 1 * *');
  assert.strictEqual(idx.besoksnatt.opt.schedule, '15 3 * * *');
  assert.strictEqual(idx.gastvakt.opt.schedule, 'every 5 minutes');
  assert.strictEqual(idx.oppetvakt.opt.schedule, 'every 30 minutes');
  assert.strictEqual(idx.pistvakt.opt.schedule, 'every 1 minutes');
  for (const f of [idx.vakt, idx.ansokanvakt, idx.rensning, idx.gastvakt, idx.besoksnatt, idx.oppetvakt, idx.pistvakt]) {
    assert.strictEqual(f.opt.region, 'europe-west1');
    assert.strictEqual(f.opt.timeZone, 'Europe/Stockholm');
    assert.strictEqual(f.opt.maxInstances, 1);
    assert.strictEqual(f.opt.retryCount, 0);
  }
});

test('larmet går till medlemmar och administratörer som inte stängt av, och till volontärer som slagit på', async () => {
  snogruppen();
  await larmet();
  assert.deepStrictEqual(till(), ['anna', 'kristian', 'maja', 'viktor']);
  assert.ok(skickat.every(m => m.data.titel === 'Kanon 5 står i fel' && m.data.vy === 'larm' && m.data.url === 'https://snow.pettersson.app/#larm'));
  assert.strictEqual(las('larmlage/ko'), null, 'kön är tom när larmet gått fram');
  assert.ok(las('larmlage/aktiva/enhet-SGC400-3'));
});

test('utan /atkomst alls går larmet precis som före rollerna', async () => {
  snogruppen();
  delete trad.atkomst;
  for (const uid of Object.keys(trad.notis)) for (const e of Object.values(trad.notis[uid])) { delete e.larm; delete e.bem; }
  await larmet();
  assert.deepStrictEqual(till(), ['anna', 'fredrik', 'kristian', 'kristianplatta']);
});

test('provnotisen går till den egna telefonen, också för en volontär utan larm', async () => {
  snogruppen();
  trad.live = live(nu, 6);
  trad.notis['u-vera'].mobil.prov = nu;
  trad.notis['u-utanfor'].mobil.prov = nu;
  await idx.vakt();
  assert.deepStrictEqual(till(), ['vera']);
  assert.strictEqual(skickat[0].data.text, 'Notiserna kommer fram till den här telefonen.');
  assert.strictEqual(las('notis/u-vera/mobil/prov'), null, 'markeringen är borttagen');
  assert.strictEqual(las('larmlage/prov/svar'), 'ok');
  // En medlem får samma text som förut.
  skickat = []; nu += MIN; trad.live = live(nu, 6); trad.notis['u-anna'].mobil.prov = nu;
  await idx.vakt();
  assert.strictEqual(skickat[0].data.text, 'Larmen kommer fram till den här telefonen.');
});

test('en ansökan ger en notis till administratörernas telefoner, och bara dem', async () => {
  snogruppen();
  trad.ansokan = { 'u-ny': { namn: 'Nora Nyberg', text: 'Hjälper till i kiosken.', vill: 'volontar', via: 'facebook.com', ts: nu } };
  await idx.ansokanvakt();
  // Också telefonerna där systemlarmen är avstängda: en ansökan är inget larm.
  assert.deepStrictEqual(till(), ['fredrik', 'kristian', 'kristianplatta']);
  for (const m of skickat) {
    assert.strictEqual(m.data.titel, 'Nora Nyberg söker behörighet');
    assert.strictEqual(m.data.vy, 'admin');
    assert.strictEqual(m.data.url, 'https://snow.pettersson.app/#admin');
    assert.strictEqual(m.data.tag, 'ansokan');
    assert.deepStrictEqual(Object.keys(m).sort(), ['data', 'token', 'webpush'], 'bara data: service workern visar notisen som text');
  }
  // Loggen får antal och taggar, aldrig namnet eller texten.
  assert.doesNotMatch(JSON.stringify(logg), /Nora|Nyberg|kiosken/);
  assert.match(JSON.stringify(logg), /FCM svarade: 3 ok, 0 fel, ansokan/);
  // Nästa körning: ingen ny notis, och ansökan ligger kvar orörd.
  skickat = []; nu += 5 * MIN;
  await idx.ansokanvakt();
  assert.deepStrictEqual(skickat, []);
  assert.strictEqual(las('ansokan/u-ny/namn'), 'Nora Nyberg');
  assert.strictEqual(las('ansokanlage/ko'), null);
  // Larmvakten och ansökningarna stör inte varandra.
  assert.strictEqual(las('larmlage'), null);
});

test('en stängning som börjar ger en notis till gästerna med Spårkartans text, och ingenting till snögruppen', async () => {
  snogruppen();
  const fran = Date.UTC(2026, 11, 13, 19, 0), till = Date.UTC(2026, 11, 15, 5, 0);   // söndag 20:00 till tisdag 06:00, svensk tid
  const oppet = { stangning: { s1: { orsak: 'sno', omf: 'hela', fran, till, rad: 'Parkeringen är öppen som vanligt.', t: 1 } } };
  trad.publikt = { oppet: JSON.parse(JSON.stringify(oppet)) };
  trad.publikNotis = { g1: { e: 'https://fcm.googleapis.com/fcm/send/abc', k: 'k', a: 'a' }, g2: { e: 'https://exempel.se/x', k: 'k', a: 'a' } };
  // Inlagd i förväg: ingen notis.
  nu = fran - 3600e3;
  await idx.gastvakt();
  assert.deepStrictEqual(gastSkickat, []);
  // När den börjar: en notis, bara till adressen hos en känd notistjänst.
  nu = fran + 2 * MIN;
  await idx.gastvakt();
  assert.deepStrictEqual(gastSkickat, [{ till: 'https://fcm.googleapis.com/fcm/send/abc',
    data: { titel: 'Sparbanksspåret är stängt', text: 'Stängt för snöproduktion. Öppnar tisdag 06:00. Parkeringen är öppen som vanligt.', tag: 'oppet' } }]);
  assert.deepStrictEqual(skickat, [], 'ingenting går till Snökolls telefoner');
  assert.deepStrictEqual(las('gastlage/stang'), { s1: { till, sagt: true } });
  assert.strictEqual(las('gastlage/ko'), null);
  // Nästa körning: ingenting mer. Vakten ändrar aldrig stängningen.
  nu += 5 * MIN;
  await idx.gastvakt();
  assert.strictEqual(gastSkickat.length, 1);
  assert.deepStrictEqual(las('publikt/oppet'), oppet);
  // Öppnas spåret i förtid går en notis till.
  nu = fran + 16 * 3600e3;
  trad.publikt.oppet.stangning.s1.till = nu - MIN;
  await idx.gastvakt();
  assert.deepStrictEqual(gastSkickat[1].data, { titel: 'Sparbanksspåret är öppet igen', text: 'Öppet till 22.', tag: 'oppet' });
  assert.strictEqual(las('gastlage/stang'), null);
});

test('en stängning utan öppningstid påminner administratörerna efter tre dygn, och notisen öppnar anslagstavlan', async () => {
  snogruppen();
  nu = Date.UTC(2026, 11, 13, 9, 0);   // 10:00 svensk tid
  const oppet = { stangning: { s1: { orsak: 'brist', omf: 'hela', fran: nu - 3 * DYGN + 30 * MIN, rad: 'Exempelrad som inte ska med.', t: 1 } } };
  trad.publikt = { oppet: JSON.parse(JSON.stringify(oppet)) };
  trad.publikNotis = { g1: { e: 'https://fcm.googleapis.com/fcm/send/abc', k: 'k', a: 'a' } };
  // En halvtimme för tidigt: ingenting, och ingenting skrivs.
  await idx.oppetvakt();
  assert.deepStrictEqual(skickat, []); assert.strictEqual(las('oppetlage'), null);
  // Tre dygn: administratörernas telefoner, också de där systemlarmen är avstängda. Aldrig gästerna.
  nu += 30 * MIN;
  await idx.oppetvakt();
  assert.deepStrictEqual(till(), ['fredrik', 'kristian', 'kristianplatta']);
  for (const m of skickat) {
    assert.strictEqual(m.data.titel, 'Spåret står som stängt tills vidare');
    assert.strictEqual(m.data.text, 'Snöbrist sedan tors 10/12 10:30. Sätt en öppningstid, öppna spåret eller säg att säsongen är slut.');
    assert.strictEqual(m.data.vy, 'anslag');
    assert.strictEqual(m.data.url, 'https://snow.pettersson.app/#anslag');
    assert.strictEqual(m.data.tag, 'oppet-paminn');
  }
  assert.deepStrictEqual(gastSkickat, []);
  assert.deepStrictEqual(las('oppetlage'), { pamind: { s1: nu } });
  // Påminnelsen ändrar ingenting i stängningen, och rör inte de andra vakternas minne.
  assert.deepStrictEqual(las('publikt/oppet'), oppet);
  assert.strictEqual(las('gastlage'), null); assert.strictEqual(las('ansokanlage'), null); assert.strictEqual(las('larmlage'), null);
  // En halvtimme senare: ingenting.
  skickat = []; nu += 30 * MIN;
  await idx.oppetvakt();
  assert.deepStrictEqual(skickat, []);
});

test('spårningen börjar: en notis till alla roller utom dem som stängt av den, och den öppnar följ-vyn', async () => {
  snogruppen();
  trad.notis['u-anna'].mobil.pist = false;
  trad.notis['u-vera'].extra = tel('veraextra', { pist: false });
  nu = Date.UTC(2026, 11, 27, 17, 0);          // 18:00 svensk tid
  for (let m = 0; m < 30; m++) {
    nu += MIN;
    trad.pist = { nu: { pb100: { ts: nu - 2000, q: 4, lat: 58.5, lon: 13.1, uppdrag: m === 12 ? 'pista' : 'spara', pass: 'p' + (m > 12) } } };
    await idx.pistvakt();
  }
  assert.deepStrictEqual(till(), ['fredrik', 'kristian', 'kristianplatta', 'maja', 'vera', 'viktor']);
  assert.ok(skickat.every(m => m.data.titel === 'Nu spåras Sparbanksspåret' && m.data.vy === 'folj' && m.data.url === 'https://snow.pettersson.app/#folj' && m.webpush.headers.TTL === '1200'));
  assert.ok(!/Kristian|Anna|Fredrik/.test(JSON.stringify(skickat.map(m => m.data))), 'inget namn i notisen');
  assert.strictEqual(las('pistlage/pb100/ko'), null, 'kön är tom');
  assert.strictEqual(gastSkickat.length, 0, 'gästernas notiser är en annan sak');
});

test('rensningen tar bort det gamla och rör inte medlemslistan', async () => {
  snogruppen();
  nu = T0 + 400 * DYGN;
  const nyss = { metadata: { creationTime: utc(T0), lastSignInTime: utc(T0), lastRefreshTime: utc(nu - DYGN) } };
  for (const uid of ['u-kristian', 'u-viktor']) Object.assign(konton[uid], nyss);
  trad.kontakt = Object.fromEntries(['u-kristian', 'u-anna', 'u-vera', 'u-viktor', 'u-maja'].map(u => [u, { tel: '0701234567', ts: 1 }]));
  trad.ansokan = { 'u-vera': { namn: 'Vera', vill: 'medlem' } };
  const medlemmarna = JSON.stringify(trad.members);
  await idx.rensning();
  // Vera (volontär, inte inne på över ett år) försvinner helt. Anna och Maja (medlemmar) tappar bara numret.
  assert.deepStrictEqual(Object.keys(las('kontakt')).sort(), ['u-kristian', 'u-viktor']);
  assert.deepStrictEqual(Object.keys(las('atkomst')).sort(), ['u-maja', 'u-viktor']);
  assert.strictEqual(las('notis/u-vera'), null);
  assert.strictEqual(las('ansokan'), null);
  assert.ok(las('notis/u-anna') && las('notis/u-maja'), 'medlemmarnas notiser står kvar');
  assert.strictEqual(JSON.stringify(trad.members), medlemmarna);
  assert.strictEqual(las('rensningslage/ts'), nu);
  assert.strictEqual(las('rensningslage/antal/nummer'), 3);
  assert.doesNotMatch(JSON.stringify([logg, las('rensningslage')]), /u-vera|Vera|070/);
  assert.deepStrictEqual(skickat, [], 'rensningen skickar inga notiser');
});

/* ---------- besöksräkningen ---------- */
const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const BESOKARE = '203.0.113.77';
// Ett anrop som Hosting lämnar det till funktionen, och svaret den ger.
async function anmal(x = {}) {
  const vard = x.vard || 'skidspar.pettersson.app';
  const req = {
    method: x.metod || 'POST', ip: 'reqIp' in x ? x.reqIp : '169.254.1.1',
    headers: Object.assign({ host: 'besok-abc123-ew.a.run.app', 'x-forwarded-host': vard, origin: 'https://' + vard, 'user-agent': UA, 'content-type': 'text/plain',
      'fastly-client-ip': x.ip || BESOKARE, 'x-forwarded-for': (x.ip || BESOKARE) + ', 151.101.1.1' }, x.rubriker),
    rawBody: Buffer.from(x.kropp !== undefined ? x.kropp : JSON.stringify(Object.assign({ y: 'karta', d: 'karta', r: '', a: 0 }, x.falt)))
  };
  const svar = { rubriker: {}, status: 0, kropp: undefined, slut: false };
  const res = { set(h) { Object.assign(svar.rubriker, h); return res; }, status(n) { svar.status = n; return res; }, end(k) { svar.kropp = k; svar.slut = true; return res; }, send(k) { return res.end(k); } };
  await idx.besok(req, res);
  return svar;
}

test('besök: funktionen är öppen mot nätet, ligger i Europa och är strypt', () => {
  const o = idx.besok.opt;
  assert.strictEqual(o.region, 'europe-west1');
  assert.strictEqual(o.invoker, 'public');
  assert.strictEqual(o.cors, false, 'inga andra webbplatser släpps in av sig själva');
  assert.ok(o.maxInstances >= 1 && o.maxInstances <= 5, 'ett tak för hur mycket den kan kosta');
  assert.ok(o.timeoutSeconds <= 30);
});

test('besök: en anmälan genom Hosting räknas, svaret är tomt, och nätadressen hamnar varken i databasen eller i loggen', async () => {
  const s1 = await anmal({ falt: { r: 'www.facebook.com' } });
  assert.deepStrictEqual([s1.status, s1.kropp, s1.slut], [204, undefined, true]);
  assert.strictEqual(s1.rubriker['Cache-Control'], 'no-store');
  assert.strictEqual(s1.rubriker['Access-Control-Allow-Origin'], undefined);
  nu += 5 * MIN;
  await anmal();                                                                   // samma besökare inom halvtimmen
  await anmal({ ip: '198.51.100.9', vard: 'snow.pettersson.app', falt: { y: 'app', d: 'sno' } });
  nu += 30 * MIN;
  await anmal();
  // 9 december 2026 kl 06 svensk tid.
  const dag = las('besok/dag/2026-12-09');
  assert.deepStrictEqual(dag, {
    n: 3, u: 2, tim: { h06: 3 }, del: { karta: 2, sno: 1 },
    yta: {
      karta: { n: 2, u: 1, tim: { h06: 2 }, in: { 'skidspar,pettersson,app': 2 }, ref: { 'facebook,com': 1, direkt: 1 } },
      app: { n: 1, u: 1, tim: { h06: 1 }, in: { 'snow,pettersson,app': 1 }, ref: { direkt: 1 } }
    },
    in: { 'skidspar,pettersson,app': 2, 'snow,pettersson,app': 1 }, ref: { 'facebook,com': 1, direkt: 2 }, adr: { fastly: 3 }
  });
  assert.deepStrictEqual(Object.keys(las('besokRa')).sort(), ['avtryck', 'nyckel']);
  assert.strictEqual(Object.keys(las('besokRa/avtryck/2026-12-09')).length, 2);
  for (const hemligt of [BESOKARE, '198.51.100.9', '151.101.1.1', '169.254.1.1', 'Pixel', 'run.app'])
    assert.ok(!JSON.stringify([trad, logg]).includes(hemligt), hemligt + ' får inte sparas eller loggas');
  // Ingenting annat i databasen rörs, och inga notiser går ut.
  assert.deepStrictEqual(Object.keys(trad).sort(), ['besok', 'besokRa']);
  assert.deepStrictEqual(skickat, []);
});

test('besök: fel metod, skräp och anrop förbi Hosting räknas inte, och ett fel i databasen stör inte sidan', async () => {
  assert.strictEqual((await anmal({ metod: 'GET' })).status, 405);
  assert.strictEqual((await anmal({ metod: 'OPTIONS', rubriker: { origin: 'https://annan.example.com' } })).status, 403);
  for (const x of [{ kropp: 'skräp' }, { kropp: JSON.stringify({ y: 'karta', d: 'karta', extra: BESOKARE }) }, { rubriker: { 'x-forwarded-host': undefined } },
    { rubriker: { origin: 'https://annan.example.com' } }, { rubriker: { 'user-agent': 'curl/8.4.0' } }, { rubriker: { 'fastly-client-ip': undefined, 'x-forwarded-for': undefined }, }]) {
    const s = await anmal(x);
    assert.strictEqual(s.status, 204, JSON.stringify(x));
  }
  // Sista fallet har ingen rubrik med adressen: då används anropets egen (req.ip), som också räknas.
  assert.deepStrictEqual(las('besok/dag/2026-12-09/adr'), { ip: 1 });
  assert.strictEqual(las('besok/dag/2026-12-09/n'), 1);
  // Det som saknades från Hosting sägs en gång i loggen, utan uppgifter om anropet.
  await anmal({ rubriker: { 'x-forwarded-host': undefined } });
  const varningar = logg.filter(a => /utan värdnamn från Hosting/.test(String(a[0])));
  assert.strictEqual(varningar.length, 1);
  assert.strictEqual(varningar[0].length, 1, 'bara texten');
  // Två sorters varningar i omlott skrivs ändå bara en gång var per dygn.
  const utanAdress = { rubriker: { 'fastly-client-ip': undefined, 'x-forwarded-for': undefined }, reqIp: undefined };
  for (const x of [utanAdress, { rubriker: { 'x-forwarded-host': undefined } }, utanAdress, { rubriker: { 'x-forwarded-host': undefined } }]) assert.strictEqual((await anmal(x)).status, 204);
  assert.deepStrictEqual(logg.filter(a => /utan värdnamn från Hosting|utan nätadress i rubrikerna/.test(String(a[0]))).map(a => a.length), [1, 1]);
  assert.strictEqual(las('besok/dag/2026-12-09/n'), 1, 'utan nätadress räknas inget');
  // Databasen svarar inte: sidan får sitt tomma svar ändå, och loggen får bara en kod.
  const riktig = db.ref;
  db.ref = () => { const e = new Error('nere: /besokRa/avtryck/2026-12-09/hemligtavtryck ' + BESOKARE); e.code = 'UNAVAILABLE'; throw e; };
  try {
    const s = await anmal({ ip: '192.0.2.44' });
    assert.deepStrictEqual([s.status, s.slut], [204, true]);
  } finally { db.ref = riktig; }
  assert.match(JSON.stringify(logg), /Besöksräkningen gick inte.*UNAVAILABLE/);
  assert.doesNotMatch(JSON.stringify(logg), /hemligtavtryck|203\.0\.113|192\.0\.2/);
});

test('besök: natten tar bort gårdagens avtryck och sparar bara antalet aktiva konton', async () => {
  snogruppen();
  await anmal();
  const igar = las('besok/dag/2026-12-09');
  // Natten efter, 03:15 svensk tid.
  nu = Date.UTC(2026, 11, 10, 2, 15, 0);
  await anmal({ ip: '198.51.100.9' });
  await idx.besoksnatt();
  assert.deepStrictEqual(Object.keys(las('besokRa/nyckel')), ['2026-12-10']);
  assert.deepStrictEqual(Object.keys(las('besokRa/avtryck')), ['2026-12-10']);
  assert.deepStrictEqual(las('besok/dag/2026-12-09'), igar, 'dagssummorna står kvar');
  // Alla sju kontona i snögruppen() förnyade inloggningen ett dygn före T0: tre i medlemslistan och tre under /atkomst har åtkomst.
  assert.deepStrictEqual(las('besok/konton/2026-12-10'), { ts: nu, alla: 6, d1: 0, d7: 6, d30: 6 });
  assert.doesNotMatch(JSON.stringify([las('besok'), logg]), /u-vera|kristian|anna|maja|example/, 'aldrig vilka');
  // Medlemslistan, åtkomsten och notiserna är orörda.
  assert.strictEqual(Object.keys(las('members')).length, 3);
  assert.strictEqual(Object.keys(las('atkomst')).length, 3);
  assert.deepStrictEqual(skickat, []);
});

test('prognosloggen: hämtar de tre källorna och sparar dem under /prognosLogg, utan att röra något annat', async () => {
  snogruppen();
  const fore = JSON.stringify(trad);
  nu = Date.UTC(2026, 11, 14, 19, 20);
  const h0 = Date.UTC(2026, 11, 14, 19), iso = t => new Date(t).toISOString();
  const steg = n => Array.from({ length: n }, (_, i) => h0 + i * 3600e3);
  const svar = {
    yr: { properties: { meta: { updated_at: iso(h0) }, timeseries: steg(50).map(t => ({ time: iso(t), data: { instant: { details: { air_temperature: -3, relative_humidity: 90, air_pressure_at_sea_level: 1018 } } } })) } },
    om: { hourly: { time: steg(50).map(t => t / 1000), temperature_2m: steg(50).map(() => -3), relative_humidity_2m: steg(50).map(() => 90), surface_pressure: steg(50).map(() => 1007) } },
    meta: { last_run_initialisation_time: (h0 - 4 * 3600e3) / 1000 }
  };
  const anrop = [], riktigFetch = global.fetch;
  global.fetch = async (url, opt) => {
    anrop.push({ url, ua: opt && opt.headers && opt.headers['User-Agent'] });
    const j = url.includes('api.met.no') ? svar.yr : url.includes('smhi.se') ? null : url.includes('meta.json') ? svar.meta : svar.om;
    return j ? { ok: true, status: 200, json: async () => j } : { ok: false, status: 503, json: async () => ({}) };
  };
  try { await idx.prognoslogg(); } finally { global.fetch = riktigFetch; }
  assert.strictEqual(idx.prognoslogg.opt.schedule, '20 * * * *');
  assert.strictEqual(anrop.length, 4);
  assert.deepStrictEqual(anrop.filter(a => a.ua).map(a => a.url.split('/')[2]), ['api.met.no']);
  // SMHI svarade 503: yr och Open-Meteo sparas ändå, och felet står i senast och i loggen.
  assert.deepStrictEqual(Object.keys(las('prognosLogg')).sort(), ['openmeteo', 'senast', 'yr']);
  assert.strictEqual(las('prognosLogg/yr/2026121419').t.length, 48);
  assert.strictEqual(las('prognosLogg/openmeteo/2026121419').gjord, h0 - 4 * 3600e3);
  assert.deepStrictEqual(las('prognosLogg/senast'), { ts: nu, fel: { smhi: 'svar 503' } });
  assert.match(JSON.stringify(logg), /Prognosloggen: några källor gick inte/);
  // Allt annat i databasen är orört, och inga notiser gick.
  const efter = JSON.parse(JSON.stringify(trad)); delete efter.prognosLogg;
  assert.strictEqual(JSON.stringify(efter), fore);
  assert.deepStrictEqual(skickat, []);
});
