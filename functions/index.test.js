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
let trad = {}, konton = {}, skickat = [], logg = [], nu = T0;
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
  if (v === null || v === undefined) delete o[d[d.length - 1]]; else o[d[d.length - 1]] = JSON.parse(JSON.stringify(v));
}
const db = { ref: p => ({
  get: async () => ({ val: () => las(p) }),
  update: async upd => { for (const [k, v] of Object.entries(upd)) satt((p ? p + '/' : '') + k, v); },
  set: async v => satt(p, v),
  remove: async () => satt(p, null)
}) };
const adminAtrapp = {
  initializeApp() {},
  database: () => db,
  auth: () => ({ getUser: async uid => { if (konton[uid]) return konton[uid]; const e = new Error('kontot finns inte'); e.code = 'auth/user-not-found'; throw e; } }),
  messaging: () => ({ sendEach: async msgs => { skickat.push(...msgs); return { successCount: msgs.length, failureCount: 0, responses: msgs.map(() => ({ success: true })) }; } })
};
const riktig = Module._load;
Module._load = function (namn, ...resten) {
  if (namn === 'firebase-admin') return adminAtrapp;
  if (namn === 'firebase-functions/v2/scheduler') return { onSchedule: (opt, f) => Object.assign(f, { opt }) };
  if (namn === 'firebase-functions/logger') return { info: (...a) => logg.push(a), warn: (...a) => logg.push(a), error: (...a) => logg.push(a) };
  if (namn === 'firebase-functions/params') return { defineSecret: () => ({ value: () => 'hemlig' }) };
  if (namn === 'web-push') return {};
  return riktig.call(this, namn, ...resten);
};
const idx = require('./index.js');
Module._load = riktig;

const riktigNu = Date.now, riktigLogg = console.log;
test.beforeEach(() => { trad = {}; konton = {}; skickat = []; logg = []; nu = T0; Date.now = () => nu; console.log = (...a) => logg.push(a); });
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
  for (const f of [idx.vakt, idx.ansokanvakt, idx.rensning, idx.gastvakt]) {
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
