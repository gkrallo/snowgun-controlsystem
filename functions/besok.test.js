// Prov av besöksräkningen: node --test besok.test.js
// Inget Firebase: databasen är ett träd i minnet.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const b = require('./besok.js');

const MIN = 60e3, TIM = 3600e3, DYGN = 24 * TIM;
// Onsdag 9 december 2026 kl 12:00 svensk tid (vintertid, UTC+1).
const T0 = Date.UTC(2026, 11, 9, 11, 0, 0);
const DAG = '2026-12-09';
const IP = '203.0.113.77', IP2 = '198.51.100.9';
const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const UA2 = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

/* ---------- databasen i minnet ---------- */
function bas(trad = {}) {
  const delar = p => String(p || '').split('/').filter(Boolean);
  // Tomma objekt finns inte i Realtime Database.
  const tom = v => { if (v === null || v === undefined) return null; if (typeof v !== 'object') return v; const o = {}; for (const [k, x] of Object.entries(v)) { const y = tom(x); if (y !== null) o[k] = y; } return Object.keys(o).length ? o : null; };
  const las = p => { let o = trad; for (const k of delar(p)) { if (!o || typeof o !== 'object' || !(k in o)) return null; o = o[k]; } return tom(o); };
  const satt = (p, v) => {
    const d = delar(p); let o = trad;
    for (const k of d.slice(0, -1)) o = o[k] = (o[k] && typeof o[k] === 'object') ? o[k] : {};
    if (v === null || v === undefined) delete o[d[d.length - 1]]; else o[d[d.length - 1]] = JSON.parse(JSON.stringify(v));
  };
  const skrivet = [];   // allt som någonsin skrivits, för att leta efter det som inte får sparas
  const io = {
    minne: new Map(),
    las: async p => las(p),
    // Som den riktiga databasen: första försöket görs mot ett tomt värde, och görs om mot det som står där.
    transaktion: async (p, f) => { f(null); const ny = f(las(p)); if (ny !== undefined) { satt(p, ny); skrivet.push([p, ny]); } return las(p); },
    oka: async upd => { for (const [p, n] of Object.entries(upd)) { satt(p, (las(p) || 0) + n); skrivet.push([p, n]); } },
    skriv: async upd => { for (const [p, v] of Object.entries(upd)) { satt(p, v); skrivet.push([p, v]); } }
  };
  return { io, las, satt, skrivet, trad: () => trad };
}
const fraga = (x = {}) => {
  const vard = x.vard || 'skidspar.pettersson.app';
  return {
    metod: x.metod || 'POST', ip: x.reqIp,
    rubriker: Object.assign({ 'x-forwarded-host': vard, origin: 'https://' + vard, 'user-agent': 'ua' in x ? x.ua : UA, 'fastly-client-ip': x.ip || IP, 'x-forwarded-for': (x.ip || IP) + ', 151.101.1.1' }, x.rubriker),
    kropp: x.kropp !== undefined ? x.kropp : JSON.stringify(Object.assign({ y: 'karta', d: 'karta', r: '', a: 0 }, x.falt))
  };
};
const dag = (d, k = DAG) => d.las('besok/dag/' + k) || {};

/* ---------- ett besök ---------- */
test('ett besök räknas: besök, besökare, timme, ingång, del och varifrån', async () => {
  const d = bas();
  const r = await b.taEmot(d.io, fraga({ falt: { r: 'www.facebook.com' } }), T0);
  assert.strictEqual(r.status, 204);
  assert.strictEqual(r.raknat, true);
  assert.deepStrictEqual(dag(d), {
    n: 1, u: 1, tim: { h12: 1 }, del: { karta: 1 },
    yta: { karta: { n: 1, u: 1, tim: { h12: 1 }, in: { 'skidspar,pettersson,app': 1 }, ref: { 'facebook,com': 1 } } },
    in: { 'skidspar,pettersson,app': 1 }, ref: { 'facebook,com': 1 }, adr: { fastly: 1 }
  });
});

test('spårkartan och appen var för sig: timme, ingång och källa räknas också per yta', async () => {
  const d = bas();
  const app = { vard: 'snow.pettersson.app', falt: { y: 'app', d: 'sno' } };
  await b.taEmot(d.io, fraga({ falt: { r: 'm.facebook.com' } }), T0);                          // spårkartan från Facebook, kl 12
  await b.taEmot(d.io, fraga(Object.assign({ ip: IP2 }, app)), T0 + 2 * TIM);                  // appen direkt, kl 14
  await b.taEmot(d.io, fraga({ falt: { a: 1 } }), T0 + 3 * TIM);                               // spårkartan togs fram igen, kl 15
  await b.taEmot(d.io, fraga({ ip: IP2, ua: UA2, falt: { r: 'www.google.se' } }), T0 + 3 * TIM); // spårkartan från en sökning
  const s = dag(d);
  assert.deepStrictEqual(s.yta, {
    karta: { n: 3, u: 2, tim: { h12: 1, h15: 2 }, in: { 'skidspar,pettersson,app': 3 }, ref: { 'facebook,com': 1, ater: 1, 'google,se': 1 } },
    app: { n: 1, u: 1, tim: { h14: 1 }, in: { 'snow,pettersson,app': 1 }, ref: { direkt: 1 } }
  });
  // Summan av ytorna är precis det som står för hela dagen: inget räknas två gånger och inget tappas.
  for (const g of ['tim', 'in', 'ref']) {
    const sum = {};
    for (const y of Object.values(s.yta)) for (const [k, v] of Object.entries(y[g])) sum[k] = (sum[k] || 0) + v;
    assert.deepStrictEqual(sum, s[g], g);
  }
  assert.strictEqual(s.yta.karta.n + s.yta.app.n, s.n);
  // Ingenting annat än antal: nycklarna under en yta är samma sorter som för hela dagen.
  for (const y of Object.values(s.yta)) assert.deepStrictEqual(Object.keys(y).sort(), ['in', 'n', 'ref', 'tim', 'u']);
});

test('halvtimmen avgörs här: samma besökare räknas igen först efter 30 minuter', async () => {
  const d = bas();
  for (const [min, raknas] of [[0, true], [1, false], [29, false], [30, true], [45, false], [61, true]]) {
    const r = await b.taEmot(d.io, fraga(), T0 + min * MIN);
    assert.strictEqual(r.raknat, raknas, 'minut ' + min);
    assert.strictEqual(r.status, 204, 'svaret säger inget om räkningen');
  }
  assert.strictEqual(dag(d).n, 3);
  assert.strictEqual(dag(d).u, 1, 'en och samma besökare');
});

test('olika besökare: en annan nätadress eller en annan webbläsare är en annan besökare', async () => {
  const d = bas();
  await b.taEmot(d.io, fraga(), T0);
  await b.taEmot(d.io, fraga({ ip: IP2 }), T0 + MIN);
  await b.taEmot(d.io, fraga({ ua: UA2 }), T0 + 2 * MIN);
  await b.taEmot(d.io, fraga({ ua: UA2 }), T0 + 3 * MIN);   // samma som nyss
  assert.strictEqual(dag(d).n, 3);
  assert.strictEqual(dag(d).u, 3);
});

test('samma besökare på spårkartan och i appen: en besökare, men en per yta', async () => {
  const d = bas();
  await b.taEmot(d.io, fraga(), T0);
  const app = { vard: 'snow.pettersson.app', falt: { y: 'app', d: 'sno' } };
  assert.strictEqual((await b.taEmot(d.io, fraga(app), T0 + MIN)).raknat, true, 'halvtimmen gäller per yta');
  assert.strictEqual((await b.taEmot(d.io, fraga(app), T0 + 2 * MIN)).raknat, false);
  const s = dag(d);
  assert.strictEqual(s.n, 2);
  assert.strictEqual(s.u, 1);
  assert.deepStrictEqual([s.yta.karta.n, s.yta.karta.u, s.yta.app.n, s.yta.app.u], [1, 1, 1, 1]);
  assert.deepStrictEqual(s.in, { 'skidspar,pettersson,app': 1, 'snow,pettersson,app': 1 });
  assert.deepStrictEqual(s.del, { karta: 1, sno: 1 });
});

/* ---------- dygnet i svensk tid ---------- */
test('dygnet byts vid svensk midnatt, vinter och sommar', () => {
  assert.deepStrictEqual(b.svTid(Date.UTC(2026, 11, 9, 22, 59, 59)), { dag: '2026-12-09', tim: '23' });
  assert.deepStrictEqual(b.svTid(Date.UTC(2026, 11, 9, 23, 0, 0)), { dag: '2026-12-10', tim: '00' });
  // Sommartid (UTC+2): midnatt infaller kl 22 UTC.
  assert.deepStrictEqual(b.svTid(Date.UTC(2027, 5, 30, 21, 59, 59)), { dag: '2027-06-30', tim: '23' });
  assert.deepStrictEqual(b.svTid(Date.UTC(2027, 5, 30, 22, 0, 0)), { dag: '2027-07-01', tim: '00' });
  // Natten då klockan ställs fram (28 mars 2027): 01:59 följs av 03:00.
  assert.deepStrictEqual(b.svTid(Date.UTC(2027, 2, 28, 0, 59, 0)), { dag: '2027-03-28', tim: '01' });
  assert.deepStrictEqual(b.svTid(Date.UTC(2027, 2, 28, 1, 0, 0)), { dag: '2027-03-28', tim: '03' });
  // Natten då den ställs tillbaka (31 oktober 2027): timmen 02 kommer två gånger.
  assert.deepStrictEqual(b.svTid(Date.UTC(2027, 9, 31, 0, 30, 0)), { dag: '2027-10-31', tim: '02' });
  assert.deepStrictEqual(b.svTid(Date.UTC(2027, 9, 31, 1, 30, 0)), { dag: '2027-10-31', tim: '02' });
  assert.match(b.svTid(T0).dag, b.DAG_RE);
});

test('ett besök strax före och strax efter svensk midnatt hamnar på var sitt dygn, också på sommaren', async () => {
  const d = bas();
  const fore = Date.UTC(2027, 5, 30, 21, 50, 0), efter = Date.UTC(2027, 5, 30, 22, 5, 0);
  await b.taEmot(d.io, fraga(), fore);
  await b.taEmot(d.io, fraga(), efter);
  assert.deepStrictEqual(dag(d, '2027-06-30').tim, { h23: 1 });
  assert.deepStrictEqual(dag(d, '2027-07-01').tim, { h00: 1 });
  assert.strictEqual(dag(d, '2027-07-01').u, 1, 'nytt dygn, ny räkning av besökare');
});

/* ---------- avtrycket ---------- */
test('samma besökare får olika avtryck olika dygn, och avtrycket går inte att känna igen', async () => {
  const d = bas();
  await b.taEmot(d.io, fraga(), T0);
  await b.taEmot(d.io, fraga(), T0 + DYGN);
  const a1 = Object.keys(d.las('besokRa/avtryck/2026-12-09')), a2 = Object.keys(d.las('besokRa/avtryck/2026-12-10'));
  assert.strictEqual(a1.length, 1);
  assert.strictEqual(a2.length, 1);
  assert.notStrictEqual(a1[0], a2[0]);
  assert.match(a1[0], /^[A-Za-z0-9_-]{22}$/);
  assert.notStrictEqual(d.las('besokRa/nyckel/2026-12-09'), d.las('besokRa/nyckel/2026-12-10'), 'en ny slumpad nyckel per dygn');
  // Samma dygn och samma nyckel ger samma avtryck (annars gick besökarna inte att räkna).
  const k = d.las('besokRa/nyckel/2026-12-09');
  assert.strictEqual(b.avtryckAv(k, IP, UA), a1[0]);
  assert.notStrictEqual(b.avtryckAv(k, IP2, UA), a1[0]);
});

test('dygnets nyckel skapas en gång och delas av alla, också utan minne', async () => {
  const d = bas();
  await b.taEmot(d.io, fraga(), T0);
  const k = d.las('besokRa/nyckel/' + DAG);
  assert.match(k, /^[A-Za-z0-9+/]{43}=$/, '32 slumpade byte');
  d.io.minne = new Map();      // en annan körning av funktionen
  await b.taEmot(d.io, fraga({ ip: IP2 }), T0 + MIN);
  assert.strictEqual(d.las('besokRa/nyckel/' + DAG), k);
  d.io.minne = null;
  assert.strictEqual((await b.taEmot(d.io, fraga(), T0 + 2 * MIN)).raknat, false, 'samma besökare känns igen med samma nyckel');
});

test('nätadressen sparas aldrig: varken i databasen, i svaret eller i minnet', async () => {
  const d = bas();
  const svar = [];
  for (const f of [fraga(), fraga({ ua: UA2, falt: { r: 'google.com' } }), fraga({ ip: '2001:db8::1234', vard: 'snow.pettersson.app', falt: { y: 'app', d: 'login' } }),
    fraga({ rubriker: { 'fastly-client-ip': undefined } }), fraga({ ua: 'curl/8.0' }), fraga({ kropp: 'skräp' })])
    svar.push(await b.taEmot(d.io, f, T0));
  const allt = JSON.stringify([d.trad(), d.skrivet, svar, [...d.io.minne]]);
  for (const hemligt of [IP, '2001:db8', '151.101.1.1', 'Pixel 8', 'Android 14'])
    assert.ok(!allt.includes(hemligt), hemligt + ' får inte sparas');
  assert.strictEqual(dag(d).n, 3);
});

test('nätadressen tas ur Hostings rubrik, sedan ur x-forwarded-for, och vilken det var räknas', async () => {
  const d = bas();
  await b.taEmot(d.io, fraga(), T0);
  await b.taEmot(d.io, fraga({ ip: IP2, rubriker: { 'fastly-client-ip': undefined } }), T0);
  await b.taEmot(d.io, fraga({ reqIp: '192.0.2.5', rubriker: { 'fastly-client-ip': 'inte en adress', 'x-forwarded-for': undefined } }), T0);
  assert.deepStrictEqual(dag(d).adr, { fastly: 1, xff: 1, ip: 1 });
  assert.strictEqual(dag(d).u, 3);
  // Samma adress är samma besökare, vilken rubrik den än kom ur.
  assert.strictEqual((await b.taEmot(d.io, fraga({ rubriker: { 'fastly-client-ip': undefined } }), T0 + MIN)).orsak, 'nyss');
  // Utan någon adress räknas ingenting: då går besökaren inte att skilja från andra.
  const r = await b.taEmot(d.io, fraga({ rubriker: { 'fastly-client-ip': undefined, 'x-forwarded-for': 'okänd' } }), T0);
  assert.deepStrictEqual([r.raknat, r.orsak, r.status], [false, 'adress', 204]);
  assert.strictEqual(dag(d).n, 3);
});

/* ---------- ingången ---------- */
test('ingången är värdnamnet Hosting skickar med, aldrig något ur kroppen', async () => {
  const d = bas();
  for (const v of ['snow.lvsk.se', 'SNOW.LVSK.SE:443', 'snow.sparbanksparet.se'])
    await b.taEmot(d.io, fraga({ vard: v.toLowerCase().replace(':443', ''), rubriker: { 'x-forwarded-host': v }, ip: v.length + '.1.1.1', falt: { y: 'app', d: 'start' } }), T0);
  assert.deepStrictEqual(dag(d).in, { 'snow,lvsk,se': 2, 'snow,sparbanksparet,se': 1 });
  // Ett fält i kroppen som påstår en ingång gör att hela anmälan kastas.
  const r = await b.taEmot(d.io, fraga({ ip: IP2, kropp: JSON.stringify({ y: 'karta', d: 'karta', r: '', a: 0, in: 'pahittad.example.com' }) }), T0);
  assert.strictEqual(r.orsak, 'falt');
});

test('utan värdnamn från Hosting, med fel ursprung eller på en förhandskanal räknas ingenting', async () => {
  const d = bas();
  const prov = [
    ['ingang', { rubriker: { 'x-forwarded-host': undefined } }],
    ['ingang', { rubriker: { 'x-forwarded-host': 'localhost' } }],
    ['ingang', { rubriker: { 'x-forwarded-host': 'bra.example.com/../x' } }],
    ['ingang', { rubriker: { 'x-forwarded-host': '<script>.example.com' } }],
    ['ursprung', { rubriker: { origin: undefined } }],
    ['ursprung', { rubriker: { origin: 'https://annan.example.com' } }],
    ['ursprung', { rubriker: { origin: 'http://skidspar.pettersson.app' } }],
    ['ursprung', { rubriker: { origin: 'null' } }],
    ['forhand', { vard: 'snoprognos--forslag-abc123.web.app' }],
    ['forhand', { vard: 'snoprognos--pr12-xyz.firebaseapp.com' }]
  ];
  for (const [orsak, x] of prov) {
    const r = await b.taEmot(d.io, fraga(x), T0);
    assert.deepStrictEqual([r.orsak, r.raknat, r.status], [orsak, false, 204], JSON.stringify(x));
  }
  assert.strictEqual(d.las(''), null, 'ingenting skrevs');
  // Ett värdnamn med två bindestreck som inte är en förhandskanal (ett namn med å, ä, ö) räknas.
  assert.strictEqual((await b.taEmot(d.io, fraga({ vard: 'xn--sn-xka.lvsk.se' }), T0)).raknat, true);
});

test('värdnamn: bara det snäva mönstret släpps igenom, och punkterna byts', () => {
  for (const [inn, ut] of [['snow.pettersson.app', 'snow.pettersson.app'], [' Snow.Pettersson.App. ', 'snow.pettersson.app'], ['a.b:8080', ''], ['a.se:8080', 'a.se'],
    ['skidspar.pettersson.app, proxy.example', 'skidspar.pettersson.app'], [['a.example.com', 'b.example.com'], 'a.example.com'],
    ['localhost', ''], ['', ''], [null, ''], [42, ''], ['a..b.se', ''], ['-a.se', ''], ['a_b.se', ''], ['a.se/x', ''], ['a.se?x', ''], ['a$.se', ''], ['x'.repeat(70) + '.se', ''], ['a.' + 'b'.repeat(80) + '.se', '']])
    assert.strictEqual(b.vard(inn), ut, JSON.stringify(inn));
  assert.strictEqual(b.dbNyckel('snow.pettersson.app'), 'snow,pettersson,app');
  assert.doesNotMatch(b.dbNyckel(b.vard('a.b-c.example.com')), /[.$#\[\]\/]/);
});

/* ---------- varifrån ---------- */
test('varifrån: bara värdnamnet, den egna webbplatsen är direkt, och en sida som redan var öppen står för sig', async () => {
  const d = bas();
  const fall = [['', 0, 'direkt'], ['skidspar.pettersson.app', 0, 'direkt'], ['www.facebook.com', 0, 'facebook,com'], ['m.facebook.com', 0, 'facebook,com'], ['l.facebook.com', 0, 'facebook,com'],
    ['www.google.se', 0, 'google,se'], ['com.google.android.gm', 0, 'com,google,android,gm'], ['https://ond.example.com/hemlig?x=1', 0, 'annan'], ['a b', 0, 'annan'], ['www.lvsk.se', 1, 'ater']];
  const vantat = {};
  for (const [i, [r, a, nyckel]] of fall.entries()) {
    assert.strictEqual((await b.taEmot(d.io, fraga({ ip: '10.0.0.' + i, falt: { r, a } }), T0)).raknat, true, r);
    vantat[nyckel] = (vantat[nyckel] || 0) + 1;
  }
  assert.deepStrictEqual(dag(d).ref, vantat);
  assert.doesNotMatch(JSON.stringify(d.trad()), /hemlig|ond\.example|x=1/, 'en hel adress sparas aldrig');
});

test('märkt länk: ?fb räknas som klubbens länk på Facebook vad källan än är, bara på spårkartan och bara det ordet', async () => {
  const d = bas();
  // Märkningen går före källan, också när webbläsaren inte säger någon. En sida som redan var öppen är ändå bara det.
  const fall = [[{ k: 'fb' }, 'fb'], [{ k: 'fb', r: 'm.facebook.com' }, 'fb'], [{ k: 'fb', r: 'com.google.android.gm' }, 'fb'], [{ k: 'fb', r: 'skidspar.pettersson.app' }, 'fb'],
    [{ r: 'm.facebook.com' }, 'facebook,com'], [{}, 'direkt'], [{ k: 'fb', a: 1 }, 'ater']];
  for (const [i, [falt]] of fall.entries())
    assert.strictEqual((await b.taEmot(d.io, fraga({ ip: '10.4.0.' + i, falt }), T0)).raknat, true, JSON.stringify(falt));
  const vantat = { fb: 4, 'facebook,com': 1, direkt: 1, ater: 1 };
  assert.deepStrictEqual(dag(d).ref, vantat);
  assert.deepStrictEqual(dag(d).yta.karta.ref, vantat, 'också i spårkartans egen räkning');
  assert.strictEqual(dag(d).n, 7, 'märkningen är en källa, inget eget besök');
  // Bara ordet fb tas emot. Allt annat efter frågetecknet kastar hela anmälan, så att ingen kan skriva egna nycklar.
  const fore = JSON.stringify(d.trad());
  for (const k of ['FB', 'fb ', 'fbclid', 'facebook', '', 'direkt', 'ater', 'annan', 'x,y', 1, true, null, ['fb'], { fb: 1 }]) {
    const r = await b.taEmot(d.io, fraga({ ip: '10.4.1.1', falt: { k } }), T0);
    assert.deepStrictEqual([r.orsak, r.raknat], ['falt', false], JSON.stringify(k));
  }
  // Appen har ingen märkt länk.
  assert.strictEqual((await b.taEmot(d.io, fraga({ ip: '10.4.1.2', vard: 'snow.pettersson.app', falt: { y: 'app', d: 'start', k: 'fb' } }), T0)).orsak, 'falt');
  assert.strictEqual(JSON.stringify(d.trad()), fore, 'ingenting skrevs');
  assert.deepStrictEqual(b.MARKEN, { karta: ['fb'] });
  // Ordet räknas inte mot taket för källor, och blir aldrig "annan".
  const t = bas(), opt = { tak: { kallor: 1 } };
  await b.taEmot(t.io, fraga({ ip: '10.4.2.1', falt: { r: 'k1.example.com' } }), T0, opt);
  await b.taEmot(t.io, fraga({ ip: '10.4.2.2', falt: { k: 'fb' } }), T0, opt);
  await b.taEmot(t.io, fraga({ ip: '10.4.2.3', falt: { r: 'k2.example.com' } }), T0, opt);
  assert.deepStrictEqual(dag(t).ref, { 'k1,example,com': 1, fb: 1, annan: 1 });
});

/* ---------- missbruk ---------- */
test('bara POST, och en fråga i förväg nekas från andra webbplatser', async () => {
  const d = bas();
  for (const metod of ['GET', 'HEAD', 'PUT', 'DELETE', 'PATCH']) {
    const r = await b.taEmot(d.io, fraga({ metod }), T0);
    assert.strictEqual(r.status, 405, metod);
    assert.strictEqual(r.rubriker.Allow, 'POST');
  }
  const r = await b.taEmot(d.io, fraga({ metod: 'OPTIONS', rubriker: { origin: 'https://annan.example.com' } }), T0);
  assert.strictEqual(r.status, 403);
  assert.deepStrictEqual(r.rubriker, {}, 'ingen annan webbplats släpps in');
  assert.strictEqual(d.las(''), null);
});

test('kroppen: liten, och bara de fält och värden som finns', async () => {
  const d = bas();
  const fel = [undefined, '', 'inte json', '[]', '"text"', 'null', '42', '{}',
    { y: 'karta' }, { y: 'karta', d: 'sno' }, { y: 'app', d: 'karta' }, { y: 'annat', d: 'karta' }, { y: 'app', d: 'hemlig' }, { y: 'karta', d: 'karta', r: 5 },
    { y: 'karta', d: 'karta', a: 2 }, { y: 'karta', d: 'karta', a: true }, { y: 'karta', d: 'karta', uid: 'x' }, { y: ['karta'], d: 'karta' }, { y: '__proto__', d: 'karta' }, { y: 'constructor', d: 'length' },
    { y: 'karta', d: 'karta', r: 'x'.repeat(400) }, Buffer.alloc(301, 32)];
  for (const k of fel) {
    const r = await b.taEmot(d.io, fraga({ kropp: k === undefined || typeof k === 'string' || Buffer.isBuffer(k) ? (k === undefined ? null : k) : JSON.stringify(k) }), T0);
    assert.deepStrictEqual([r.orsak, r.raknat, r.status], ['falt', false, 204], JSON.stringify(k));
  }
  assert.strictEqual(d.las(''), null, 'ingenting skrevs');
  // En kropp som Buffer, som funktionen får den, går bra.
  assert.strictEqual((await b.taEmot(d.io, fraga({ kropp: Buffer.from(JSON.stringify({ y: 'app', d: 'pist' })), vard: 'snow.pettersson.app' }), T0)).raknat, true);
  assert.ok(b.KROPP_MAX <= 400);
});

test('välkända bottar och allt som inte är en vanlig webbläsare räknas inte', async () => {
  const d = bas();
  for (const ua of ['', undefined, 'curl/8.4.0', 'python-requests/2.31', 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', 'Mozilla/5.0 (compatible; bingbot/2.0)',
    'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)', 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/120.0 Safari/537.36',
    'Mozilla/5.0 (Linux; Android 11) Chrome/120 Mobile Safari/537.36 Chrome-Lighthouse', 'Mozilla/5.0 (compatible; AhrefsBot/7.0)', 'Mozilla/5.0 (compatible; UptimeRobot/2.0)', 'node', 'Opera/9.80']) {
    const r = await b.taEmot(d.io, fraga({ ua }), T0);
    assert.deepStrictEqual([r.orsak, r.raknat], ['bot', false], String(ua));
  }
  assert.strictEqual(d.las(''), null);
  // Riktiga webbläsare släpps igenom, också en telefon vars märke slutar på "bot".
  for (const [i, ua] of [UA, UA2, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
    'Mozilla/5.0 (Linux; Android 13; CUBOT NOTE 21) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/490.0]'].entries())
    assert.strictEqual((await b.taEmot(d.io, fraga({ ua, ip: '10.1.1.' + i }), T0)).raknat, true, ua);
});

test('taken: över dem blir en ny ingång och en ny källa "annan", en ny besökare bara ett besök, och till slut ingenting', async () => {
  const d = bas();
  const opt = { tak: { besok: 9, avtryck: 4, ingangar: 2, kallor: 2 } };
  const en = (i, x = {}) => b.taEmot(d.io, fraga(Object.assign({ ip: '10.2.0.' + i }, x)), T0 + i * 1000, opt);
  await en(1, { vard: 'a.example.com', falt: { r: 'k1.example.com' } });
  await en(2, { vard: 'b.example.com', falt: { r: 'k2.example.com' } });
  await en(3, { vard: 'c.example.com', falt: { r: 'k3.example.com' } });     // tredje ingången och källan
  await en(4, { vard: 'a.example.com', falt: { r: '' } });                    // kända och fasta går alltid
  assert.deepStrictEqual(dag(d).in, { 'a,example,com': 2, 'b,example,com': 1, annan: 1 });
  assert.deepStrictEqual(dag(d).ref, { 'k1,example,com': 1, 'k2,example,com': 1, annan: 1, direkt: 1 });
  // Taken gäller också det som räknas per yta: samma nycklar, inga fler.
  assert.deepStrictEqual(dag(d).yta.karta.in, dag(d).in);
  assert.deepStrictEqual(dag(d).yta.karta.ref, dag(d).ref);
  assert.strictEqual(dag(d).u, 4);
  // Taket för avtryck är nått: en ny besökare räknas som besök men sparas inte.
  const r5 = await en(5);
  assert.deepStrictEqual([r5.raknat, r5.utfall], [true, 'fullt']);
  assert.strictEqual(dag(d).u, 4);
  assert.strictEqual(dag(d).fullt, 1);
  assert.strictEqual(Object.keys(d.las('besokRa/avtryck/' + DAG)).length, 4);
  // En besökare som redan har ett avtryck känns fortfarande igen.
  assert.strictEqual((await b.taEmot(d.io, fraga({ ip: '10.2.0.1', vard: 'a.example.com' }), T0 + 5 * MIN, opt)).orsak, 'nyss');
  assert.strictEqual((await b.taEmot(d.io, fraga({ ip: '10.2.0.1', vard: 'a.example.com' }), T0 + 31 * MIN, opt)).utfall, 'igen');
  // Besökstaket: sedan räknas ingenting, och ingenting skrivs.
  for (let i = 6; i <= 8; i++) await en(i);
  assert.strictEqual(dag(d).n, 9);
  const fore = JSON.stringify(d.trad());
  const r = await en(9);
  assert.deepStrictEqual([r.raknat, r.orsak, r.status], [false, 'tak', 204]);
  assert.strictEqual(JSON.stringify(d.trad()), fore);
  assert.ok(b.TAK.ingangar <= 20 && b.TAK.kallor <= 50 && b.TAK.avtryck <= 20000 && b.TAK.besok <= 100000, 'taken är satta');
});

/* ---------- andra avsändare ---------- */
test('listan över andra webbplatser som får anmäla är tom, och går att öppna', async () => {
  assert.deepStrictEqual(b.URSPRUNG, {});
  const d = bas();
  const opt = { ursprung: { 'https://prognos.example.github.io': 'karta' } };
  const utifran = x => fraga(Object.assign({ rubriker: Object.assign({ 'x-forwarded-host': 'snow.pettersson.app', origin: 'https://prognos.example.github.io' }, x && x.rubriker) }, x && { falt: x.falt, metod: x.metod }));
  // Utan listan: nekas.
  assert.strictEqual((await b.taEmot(d.io, utifran(), T0)).orsak, 'ursprung');
  // Med listan: frågan i förväg får sitt svar, och besöket räknas med avsändarens värdnamn som ingång.
  const f = await b.taEmot(d.io, utifran({ metod: 'OPTIONS' }), T0, opt);
  assert.strictEqual(f.status, 204);
  assert.strictEqual(f.rubriker['Access-Control-Allow-Origin'], 'https://prognos.example.github.io');
  const r = await b.taEmot(d.io, utifran(), T0, opt);
  assert.strictEqual(r.raknat, true);
  assert.strictEqual(r.rubriker['Access-Control-Allow-Origin'], 'https://prognos.example.github.io');
  assert.deepStrictEqual(dag(d).in, { 'prognos,example,github,io': 1 });
  // Avsändaren får bara anmäla sin egen yta.
  assert.strictEqual((await b.taEmot(d.io, utifran({ falt: { y: 'app', d: 'sno' } }), T0 + TIM, opt)).orsak, 'falt');
  // En annan webbplats släpps inte in för att listan har en rad.
  assert.strictEqual((await b.taEmot(d.io, utifran({ rubriker: { origin: 'https://annan.example.com' } }), T0, opt)).orsak, 'ursprung');
});

/* ---------- natten ---------- */
const konto = (email, vagar, senast, x = {}) => Object.assign({ email, emailVerified: !!email, providers: vagar, skapad: T0 - 300 * DYGN, inloggad: T0 - 200 * DYGN, fornyad: senast }, x);
function snogruppen() {
  const members = { 'kristian@example,com': { role: 'admin' }, 'anna,andersson@example,com': { role: 'viewer' }, 'gammal@example,com': { role: 'viewer' }, 'aldrig@example,com': { role: 'viewer' } };
  const atkomst = { 'u-vera': { roll: 'volontar' }, 'u-viktor': { roll: 'volontar' }, 'u-maja': { roll: 'medlem' }, 'u-borta': { roll: 'volontar' }, 'u-anna': { roll: 'medlem' } };
  const perAdress = {
    'kristian@example.com': konto('kristian@example.com', ['google.com'], T0 - 2 * TIM),
    'anna.andersson@example.com': konto('Anna.Andersson@example.com', ['google.com'], T0 - 3 * DYGN),
    'gammal@example.com': konto('gammal@example.com', ['google.com'], T0 - 90 * DYGN),
    'aldrig@example.com': null
  };
  const perUid = {
    'u-vera': konto('vera@example.com', ['google.com'], T0 - 20 * TIM), 'u-viktor': konto(null, ['facebook.com'], T0 - 10 * DYGN),
    'u-maja': konto('maja@example.com', ['facebook.com'], T0 - 29 * DYGN), 'u-borta': null,
    // Anna står både i medlemslistan och i /atkomst: hon räknas en gång.
    'u-anna': konto('anna.andersson@example.com', ['google.com'], T0 - 3 * DYGN)
  };
  return { members, atkomst, perAdress, perUid };
}

test('aktiva konton: bara antal, var och en en gång, och bara konton med åtkomst', () => {
  const s = snogruppen();
  const kontonEpost = Object.fromEntries(Object.keys(s.members).map(k => [k, s.perAdress[k.split(',').join('.')]]));
  const r = b.aktivaKonton(s, s.perUid, kontonEpost, T0);
  // Kristian, Anna, Gammal + Vera, Viktor, Maja = 6. Aldrig och Borta har inget konto.
  assert.deepStrictEqual(r, { alla: 6, d1: 2, d7: 3, d30: 5 });
  // Ett konto utan rad (en gäst, bryggan, maskinens konto) räknas aldrig.
  const r2 = b.aktivaKonton(s, Object.assign({ 'u-gast': konto(null, [], T0), 'u-brygga': konto('brygga@example.com', ['password'], T0) }, s.perUid), kontonEpost, T0);
  assert.deepStrictEqual(r2, r);
  // En volontär som loggar in med lösenord har åtkomst först när adressen är bekräftad (13 december).
  const r3 = b.aktivaKonton(s, Object.assign({}, s.perUid, { 'u-vera': konto('vera@example.com', ['password'], T0, { emailVerified: false }) }), kontonEpost, T0);
  assert.strictEqual(r3.alla, 5);
  const r4 = b.aktivaKonton(s, Object.assign({}, s.perUid, { 'u-vera': konto('vera@example.com', ['password'], T0) }), kontonEpost, T0);
  assert.strictEqual(r4.alla, 6);
  assert.deepStrictEqual(b.aktivaKonton(null, null, null, T0), { alla: 0, d1: 0, d7: 0, d30: 0 });
});

test('natten: gårdagens nyckel och avtryck tas bort, dagens står kvar, och dagssummorna rörs inte', async () => {
  const s = snogruppen();
  const d = bas({ members: s.members, atkomst: s.atkomst });
  const fragade = {};
  Object.assign(d.io, { konton: async uids => { fragade.uids = uids; return s.perUid; }, kontonEpost: async adresser => { fragade.adresser = adresser; return s.perAdress; } });
  await b.taEmot(d.io, fraga(), T0 - 2 * DYGN);
  await b.taEmot(d.io, fraga(), T0 - DYGN);
  await b.taEmot(d.io, fraga({ ip: IP2 }), T0 - DYGN + TIM);
  // Natten efter, 03:15 svensk tid, och ett besök tidigare samma natt.
  const natt = Date.UTC(2026, 11, 9, 2, 15, 0);
  await b.taEmot(d.io, fraga(), natt - TIM);
  const summor = JSON.stringify(d.las('besok/dag'));
  const r = await b.korningNatt(d.io, natt);
  assert.deepStrictEqual(Object.keys(d.las('besokRa/nyckel')), [DAG]);
  assert.deepStrictEqual(Object.keys(d.las('besokRa/avtryck')), [DAG]);
  assert.strictEqual(JSON.stringify(d.las('besok/dag')), summor, 'dagssummorna sparas');
  assert.strictEqual(r.rensade, 2);
  assert.deepStrictEqual([...d.io.minne.keys()], [DAG]);
  // Kontona: bara antal, under nattens dygn.
  assert.deepStrictEqual(d.las('besok/konton/' + DAG), { ts: natt, alla: 6, d1: 2, d7: 3, d30: 5 });
  assert.deepStrictEqual(fragade.adresser.sort(), ['aldrig@example.com', 'anna.andersson@example.com', 'gammal@example.com', 'kristian@example.com']);
  assert.doesNotMatch(JSON.stringify([d.las('besok'), r]), /u-vera|vera@|kristian|anna|example/, 'aldrig vilka');
});

test('natten: avtryck utan nyckel i databasen tas också bort', async () => {
  const d = bas();
  Object.assign(d.io, { konton: async () => ({}), kontonEpost: async () => ({}) });
  d.satt('besokRa/avtryck/2026-12-08/' + 'a'.repeat(22), { karta: T0 - DYGN });
  d.satt('besokRa/avtryck/2026-11-20/' + 'b'.repeat(22), { app: T0 - 19 * DYGN });
  d.satt('besokRa/avtryck/' + DAG + '/' + 'c'.repeat(22), { karta: T0 });
  await b.korningNatt(d.io, T0);
  assert.deepStrictEqual(Object.keys(d.las('besokRa/avtryck')), [DAG]);
});

test('natten: går kontona inte att hämta tas avtrycken bort ändå', async () => {
  const d = bas();
  Object.assign(d.io, { konton: async () => { throw new Error('Google svarar inte'); }, kontonEpost: async () => ({}) });
  await b.taEmot(d.io, fraga(), T0 - DYGN);
  await assert.rejects(() => b.korningNatt(d.io, T0), /Google svarar inte/);
  assert.strictEqual(d.las('besokRa'), null);
  assert.strictEqual(d.las('besok/konton'), null, 'inga halva antal sparas');
});
