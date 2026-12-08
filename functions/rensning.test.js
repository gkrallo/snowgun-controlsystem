// Prov av rensningen efter tolv månader utan användning: node --test rensning.test.js
// Det som provas är framför allt vad som INTE tas bort.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { bedomRensning, korningRensning, anvand, AR_MS } = require('./rensning.js');

const DYGN = 24 * 3600e3;
const NU = Date.UTC(2028, 0, 1, 3, 0, 0);
const sedan = dygn => NU - dygn * DYGN;
const konto = (dygnSedan, x = {}) => Object.assign({ email: null, emailVerified: false, providers: ['google.com'], skapad: sedan(500), inloggad: sedan(dygnSedan), fornyad: null }, x);
const tel = { mobil: { token: 't'.repeat(30), ts: 1 } };
const members = { 'mats@example,com': { role: 'viewer', name: 'Mats' }, 'kristian@example,com': { role: 'admin', name: 'Kristian' } };

function grund() {
  return {
    members,
    atkomst: {
      'u-vol-aktiv': { roll: 'volontar' }, 'u-vol-gammal': { roll: 'volontar' }, 'u-med-gammal': { roll: 'medlem' },
      'u-vol-borta': { roll: 'volontar' }, 'u-med-borta': { roll: 'medlem' }, 'u-vol-okand': { roll: 'volontar' }
    },
    kontakt: Object.fromEntries(['u-vol-aktiv', 'u-vol-gammal', 'u-med-gammal', 'u-mats', 'u-kristian', 'u-vol-borta', 'u-med-borta', 'u-vol-okand', 'u-sok-gammal'].map(u => [u, { tel: '0701234567', ts: 1 }])),
    notis: { 'u-vol-aktiv': tel, 'u-vol-gammal': tel, 'u-med-gammal': tel, 'u-mats': tel, 'u-kristian': tel, 'u-vol-borta': tel, 'u-med-borta': tel },
    ansokan: { 'u-vol-gammal': { namn: 'Vera', vill: 'medlem' }, 'u-sok-gammal': { namn: 'Sune' }, 'u-sok-ny': { namn: 'Nora' }, 'u-mats': { namn: 'Mats' } }
  };
}
const konton = () => ({
  'u-vol-aktiv': konto(30), 'u-vol-gammal': konto(400), 'u-med-gammal': konto(400, { providers: ['facebook.com'] }),
  'u-mats': konto(400, { email: 'Mats@example.com', emailVerified: true }), 'u-kristian': konto(400, { email: 'kristian@example.com', emailVerified: true }),
  'u-vol-borta': null, 'u-med-borta': null, 'u-vol-okand': konto(0, { skapad: null, inloggad: null, fornyad: null }),
  'u-sok-gammal': konto(400), 'u-sok-ny': konto(3)
});

test('tolv månader utan användning: numret tas bort för alla, och volontären tappar också åtkomst, notiser och ansökan', () => {
  const r = bedomRensning(grund(), konton(), NU);
  assert.strictEqual(r.avbruten, false);
  assert.deepStrictEqual(Object.keys(r.upd).sort(), [
    'ansokan/u-sok-gammal', 'ansokan/u-vol-gammal',
    'atkomst/u-vol-borta', 'atkomst/u-vol-gammal',
    'kontakt/u-kristian', 'kontakt/u-mats', 'kontakt/u-med-borta', 'kontakt/u-med-gammal', 'kontakt/u-sok-gammal', 'kontakt/u-vol-borta', 'kontakt/u-vol-gammal',
    'notis/u-vol-borta', 'notis/u-vol-gammal'
  ]);
  assert.ok(Object.values(r.upd).every(v => v === null), 'rensningen tar bara bort, den skriver aldrig något nytt');
  assert.deepStrictEqual(r.antal, { konton: 10, gamla: 5, borta: 2, okanda: 1, nummer: 7, atkomst: 2, notis: 2, ansokan: 2 });
});

test('medlemmar och administratörer behåller åtkomst och notiser, hur länge sedan det än var', () => {
  const r = bedomRensning(grund(), konton(), NU);
  for (const p of Object.keys(r.upd)) {
    assert.doesNotMatch(p, /^members/, 'medlemslistan rörs aldrig');
    assert.match(p, /^(kontakt|atkomst|notis|ansokan)\/[A-Za-z0-9_-]+$/, 'bara de fyra grenarna, en hel rad i taget: ' + p);
  }
  for (const u of ['u-mats', 'u-kristian', 'u-med-gammal', 'u-med-borta']) {
    assert.ok(!('atkomst/' + u in r.upd), u + ' behåller sin åtkomst');
    assert.ok(!('notis/' + u in r.upd), u + ' behåller sina notiser');
  }
  assert.ok(!('ansokan/u-mats' in r.upd), 'en medlems ansökan rörs inte');
});

test('den som använt appen inom tolv månader rörs inte alls', () => {
  const r = bedomRensning(grund(), konton(), NU);
  for (const p of Object.keys(r.upd)) assert.doesNotMatch(p, /u-vol-aktiv|u-sok-ny/);
  // Gränsen: 365 dygn sedan är inte tolv månader än, 367 är det.
  const en = d => bedomRensning({ kontakt: { u: { tel: '1' } }, atkomst: { u: { roll: 'volontar' } } }, { u: konto(d) }, NU);
  assert.deepStrictEqual(en(365).upd, {});
  assert.deepStrictEqual(Object.keys(en(367).upd).sort(), ['atkomst/u', 'kontakt/u']);
  assert.strictEqual(AR_MS, 366 * DYGN);
});

test('"använt appen" är förnyad inloggning, inte bara inloggning: en installerad app är inloggad i månader', () => {
  // Loggade in för 400 dygn sedan, men öppnade appen i förra veckan.
  const k = konto(400, { fornyad: sedan(7) });
  assert.strictEqual(anvand(k), sedan(7));
  assert.deepStrictEqual(bedomRensning({ kontakt: { u: { tel: '1' } }, atkomst: { u: { roll: 'volontar' } } }, { u: k }, NU).upd, {});
  // Förnyelsen kan vara äldre än inloggningen: det senaste gäller.
  assert.strictEqual(anvand(konto(10, { fornyad: sedan(50) })), sedan(10));
  // Aldrig inloggat sedan kontot skapades: då gäller när det skapades.
  assert.strictEqual(anvand({ skapad: sedan(20), inloggad: null, fornyad: null }), sedan(20));
  assert.strictEqual(anvand({ skapad: null, inloggad: null, fornyad: null }), null);
  assert.strictEqual(anvand({ skapad: NaN, inloggad: 'i går', fornyad: undefined }), null);
  assert.strictEqual(anvand(null), null);
});

test('går det inte att avgöra när kontot användes rörs det inte', () => {
  const inne = { kontakt: { a: { tel: '1' }, b: { tel: '2' } }, atkomst: { a: { roll: 'volontar' }, b: { roll: 'volontar' } }, notis: { a: tel, b: tel } };
  // a: tiderna saknas. b: ingen frågade om kontot.
  const r = bedomRensning(inne, { a: konto(0, { skapad: null, inloggad: null, fornyad: null }) }, NU);
  assert.deepStrictEqual(r.upd, {});
  assert.strictEqual(r.antal.okanda, 2);
});

test('saknas misstänkt många konton avbryts rensningen utan att ta bort något', () => {
  const inne = { kontakt: {}, atkomst: {}, notis: {} }, k = {};
  for (let i = 0; i < 10; i++) { inne.kontakt['u' + i] = { tel: '1' }; inne.atkomst['u' + i] = { roll: 'volontar' }; k['u' + i] = i < 6 ? null : konto(400); }
  const r = bedomRensning(inne, k, NU);
  assert.strictEqual(r.avbruten, true);
  assert.deepStrictEqual(r.upd, {});
  // Några få som saknas är det vanliga: någon har tagit bort sitt konto.
  for (let i = 0; i < 4; i++) k['u' + i] = konto(10);
  const r2 = bedomRensning(inne, k, NU);
  assert.strictEqual(r2.avbruten, false);
  assert.strictEqual(r2.antal.borta, 2);
  assert.ok('kontakt/u4' in r2.upd && 'atkomst/u5' in r2.upd);
});

test('körningen: en skrivning med det som tas bort och antalen, och inget alls om kontona inte går att hämta', async () => {
  const skrivet = [];
  const io = { las: async () => grund(), konton: async uids => { assert.strictEqual(uids.length, 10); return konton(); }, skriv: async upd => { skrivet.push(upd); } };
  const r = await korningRensning(io, NU);
  assert.strictEqual(skrivet.length, 1);
  assert.strictEqual(skrivet[0]['kontakt/u-vol-gammal'], null);
  assert.strictEqual(skrivet[0]['rensningslage/ts'], NU);
  assert.deepStrictEqual(skrivet[0]['rensningslage/antal'], r.antal);
  // Läget är bara antal: inga id, namn, adresser eller nummer.
  assert.doesNotMatch(JSON.stringify([skrivet[0]['rensningslage/antal'], skrivet[0]['rensningslage/ts']]), /u-|Vera|Mats|070|example/);
  for (const p of Object.keys(skrivet[0])) assert.match(p, /^(kontakt|atkomst|notis|ansokan)\/[A-Za-z0-9_-]+$|^rensningslage\/(ts|antal|avbruten)$/);
  // Google svarar inte: ingenting tas bort den gången.
  const tyst = [];
  await assert.rejects(korningRensning({ las: async () => grund(), konton: async () => { throw new Error('Google svarar inte'); }, skriv: async u => { tyst.push(u); } }, NU), /svarar inte/);
  assert.deepStrictEqual(tyst, []);
  // Avbruten rensning: bara läget skrivs.
  const avb = [];
  const inne = { kontakt: {}, atkomst: {} }, k = {};
  for (let i = 0; i < 8; i++) { inne.kontakt['u' + i] = { tel: '1' }; k['u' + i] = null; }
  await korningRensning({ las: async () => inne, konton: async () => k, skriv: async u => { avb.push(u); } }, NU);
  assert.deepStrictEqual(Object.keys(avb[0]).sort(), ['rensningslage/antal', 'rensningslage/avbruten', 'rensningslage/ts']);
  assert.strictEqual(avb[0]['rensningslage/avbruten'], true);
});

test('tom databas: ingenting att göra, och inget fel', async () => {
  const skrivet = [];
  const r = await korningRensning({ las: async () => ({}), konton: async uids => { assert.deepStrictEqual(uids, []); return {}; }, skriv: async u => { skrivet.push(u); } }, NU);
  assert.deepStrictEqual(r.upd, {});
  assert.deepStrictEqual(Object.keys(skrivet[0]).sort(), ['rensningslage/antal', 'rensningslage/avbruten', 'rensningslage/ts']);
});
