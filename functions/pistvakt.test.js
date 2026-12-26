// Prov av notisen när spårningen börjar: node --test pistvakt.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('./pistvakt.js');

const MIN = 60e3, TIM = 60 * MIN;
// Svensk tid i december (vintertid, UTC+1).
const sv = (dag, tim, min = 0, sek = 0) => Date.UTC(2026, 11, dag, tim - 1, min, sek);
const lage = (nu, x = {}) => Object.assign({ ts: nu - 3000, q: 4, lat: 58.5, lon: 13.1, uppdrag: 'spara', pass: 'p1' }, x);

// En låtsasdatabas som körs minut för minut. gor(nu) ger det som står under /pist/nu.
function varld({ svar = () => true } = {}) {
  const v = { lage: {}, ut: [], skrivningar: 0, frågad: 0 };
  v.kor = async (nu, maskiner) => P.korningPist({
    las: async () => JSON.parse(JSON.stringify({ nu: maskiner, lage: v.lage })),
    skriv: async upd => { v.skrivningar++; for (const [k, x] of Object.entries(upd)) {
      const [, id, falt] = k.split('/');
      if (falt) { if (x === null) delete v.lage[id][falt]; } else if (x === null) delete v.lage[id]; else v.lage[id] = JSON.parse(JSON.stringify(x));
    } },
    mottagare: async () => { v.frågad++; return [{ token: 't' }]; },
    skicka: async (till, ko) => { const ok = svar(nu); if (ok) v.ut.push(...ko.map(s => Object.assign({ nu }, s))); return { framme: ok }; }
  }, nu);
  // Från t0 i n minuter med samma uppdrag (null = inget pass).
  v.minuter = async (t0, n, uppdrag, x) => { for (let i = 0; i < n; i++) { const nu = t0 + i * MIN; await v.kor(nu, uppdrag ? { pb100: lage(nu, Object.assign({ uppdrag }, x)) } : null); } return t0 + n * MIN; };
  return v;
}

test('en notis när spårningen har synts i två körningar, och den säger inte vem som kör', async () => {
  const v = varld();
  await v.minuter(sv(27, 20), 1, 'spara');
  assert.equal(v.ut.length, 0, 'ett enda tillfälle kan vara ett felval');
  await v.minuter(sv(27, 20, 1), 90, 'spara');
  assert.equal(v.ut.length, 1);
  assert.equal(v.ut[0].nu, sv(27, 20, 1));
  assert.deepEqual({ titel: v.ut[0].titel, vy: v.ut[0].vy, tag: v.ut[0].tag, tyst: v.ut[0].tyst }, { titel: 'Nu spåras Sparbanksspåret', vy: 'folj', tag: 'pist-spar', tyst: false });
  assert.equal(v.lage.pb100.ko, undefined, 'kön är tömd');
});

test('högst en per spårning, även när föraren byter uppdrag fram och tillbaka', async () => {
  const v = varld();
  let t = await v.minuter(sv(27, 17), 20, 'spara');
  t = await v.minuter(t, 40, 'pista'); t = await v.minuter(t, 10, 'spara');
  t = await v.minuter(t, 60, null); t = await v.minuter(t, 5, 'schakta'); await v.minuter(t, 20, 'spara', { pass: 'p9' });
  assert.equal(v.ut.length, 1);
});

test('en ny spårning efter mer än två timmar ger en ny notis, och minnet är tomt däremellan', async () => {
  const v = varld();
  let t = await v.minuter(sv(27, 14), 10, 'spara');
  t = await v.minuter(t, 122, null);
  assert.deepEqual(v.lage, {}, 'inget minne ligger kvar');
  const n = v.skrivningar;
  t = await v.minuter(t, 30, null);
  assert.equal(v.skrivningar, n, 'står maskinen still skrivs ingenting');
  await v.minuter(t, 5, 'spara');
  assert.equal(v.ut.length, 2);
});

test('bara Spåra, med ett färskt läge vid spåret', async () => {
  for (const [u, x] of [['pista', {}], ['schakta', {}], ['transport', {}], ['spara', { lat: undefined, lon: undefined }]]) {
    const v = varld(); await v.minuter(sv(27, 18), 10, u, x);
    assert.equal(v.ut.length, 0, u);
  }
  // Ett pass som blev stående när plattan dog: läget är gammalt.
  const v = varld(), gammalt = lage(sv(27, 15));
  for (let i = 0; i < 10; i++) await v.kor(sv(27, 18, i), { pb100: gammalt });
  assert.equal(v.ut.length, 0);
});

test('ett felval som ändras inom minuten ger ingen notis, inte heller nästa felval en stund senare', async () => {
  const v = varld();
  let t = await v.minuter(sv(27, 18), 1, 'spara'); t = await v.minuter(t, 10, 'pista');
  t = await v.minuter(t, 1, 'spara'); await v.minuter(t, 10, 'pista');
  assert.equal(v.ut.length, 0);
});

test('tysta timmar: ingen notis 22:30–06:00, och ingen i efterhand på morgonen', async () => {
  // Börjar 04:30 och håller på till 07:30.
  let v = varld(); await v.minuter(sv(27, 4, 30), 180, 'spara'); assert.equal(v.ut.length, 0);
  // Börjar 22:30 prick, och 22:29 (andra körningen hamnar i det tysta).
  v = varld(); await v.minuter(sv(27, 22, 30), 30, 'spara'); assert.equal(v.ut.length, 0);
  v = varld(); await v.minuter(sv(27, 22, 29), 30, 'spara'); assert.equal(v.ut.length, 0);
  // Strax före går den, och strax efter 06:00 likaså.
  v = varld(); await v.minuter(sv(27, 22, 28), 30, 'spara'); assert.deepEqual(v.ut.map(s => s.nu), [sv(27, 22, 29)]);
  v = varld(); await v.minuter(sv(28, 6, 0), 30, 'spara'); assert.deepEqual(v.ut.map(s => s.nu), [sv(28, 6, 1)]);
  // Samma gränser på sommartid (UTC+2).
  assert.equal(P.tystNu(Date.UTC(2027, 3, 1, 20, 29)), false); assert.equal(P.tystNu(Date.UTC(2027, 3, 1, 20, 30)), true);
  assert.equal(P.tystNu(Date.UTC(2027, 3, 1, 3, 59)), true); assert.equal(P.tystNu(Date.UTC(2027, 3, 1, 4, 0)), false);
});

test('en telefon utan nät får inte notisen efter 22:30: tiden den lever kortas', () => {
  assert.equal(P.sparNotis(sv(27, 20)).ttl, 20 * 60);
  assert.equal(P.sparNotis(sv(27, 22, 25)).ttl, 5 * 60);
});

test('går notisen inte fram provas den igen, i tio minuter, men aldrig in i de tysta timmarna eller när maskinen slutat', async () => {
  let v = varld({ svar: nu => nu >= sv(27, 20, 4) });
  await v.minuter(sv(27, 20), 20, 'spara'); assert.deepEqual(v.ut.map(s => s.nu), [sv(27, 20, 4)]);
  v = varld({ svar: nu => nu >= sv(27, 20, 30) });
  await v.minuter(sv(27, 20), 60, 'spara'); assert.equal(v.ut.length, 0);
  v = varld({ svar: nu => nu >= sv(27, 22, 30) });
  await v.minuter(sv(27, 22, 25), 20, 'spara'); assert.equal(v.ut.length, 0);
  v = varld({ svar: nu => nu >= sv(27, 20, 3) });
  let t = await v.minuter(sv(27, 20), 3, 'spara'); t = await v.minuter(t, 1, null); await v.minuter(t, 5, 'spara');
  assert.equal(v.ut.length, 0);
});

test('går det inte att avgöra vilka som ska ha notisen ligger den kvar i kön', async () => {
  const v = varld(); await v.minuter(sv(27, 20), 1, 'spara');
  let minne = null;
  await assert.rejects(P.korningPist({ las: async () => ({ nu: { pb100: lage(sv(27, 20, 1)) }, lage: v.lage }), skriv: async u => { minne = u['pistlage/pb100']; },
    mottagare: async () => { throw new Error('Auth svarar inte'); }, skicka: async () => ({ framme: true }) }, sv(27, 20, 1)));
  assert.ok(minne.ko && minne.sagt);
  v.lage = { pb100: minne };
  await v.minuter(sv(27, 20, 2), 1, 'spara');
  assert.equal(v.ut.length, 1);
});

test('mottagarna hämtas bara när det finns något att skicka, och två maskiner ger en notis', async () => {
  const v = varld(); await v.minuter(sv(27, 20), 30, 'pista'); assert.equal(v.frågad, 0);
  for (let i = 0; i < 5; i++) { const nu = sv(27, 21, i); await v.kor(nu, { pb100: lage(nu), pb200: lage(nu), 'Ogiltig/': lage(nu) }); }
  assert.equal(v.ut.length, 1); assert.equal(v.frågad, 1);
});
