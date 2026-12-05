'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const G = require('./gast.js');

const NU = Date.UTC(2026, 11, 5, 19, 0, 0);   // 20:00 svensk tid
const MIN = 60000, TIM = 60 * MIN;
const strack = (t, n = 50, fran = 0, extra = {}) => Object.assign(Object.fromEntries(Array.from({ length: n }, (_, i) => [fran + i, { spara: t }])), extra);

test('nyspårat: notis när omgången är klar, en gång', () => {
  // Spårat för tio minuter sedan: inte klart än.
  assert.equal(G.bedomGast({ strack: strack(NU - 10 * MIN) }, {}, NU).spara, null);
  // En halvtimme utan ny sträcka: klart.
  const r = G.bedomGast({ strack: strack(NU - 31 * MIN) }, {}, NU);
  assert.deepEqual(r.spara, { t: NU - 31 * MIN, n: 50, hela: false });
  assert.equal(r.lage.sparaT, NU - 31 * MIN);
  // Nästa körning: redan skickad.
  assert.equal(G.bedomGast({ strack: strack(NU - 31 * MIN) }, r.lage, NU + 5 * MIN).spara, null);
  // En ny omgång senare: ny notis, och den tar med det som spårades inom sex timmar före.
  const s2 = strack(NU + 2 * TIM, 30, 100, strack(NU - 31 * MIN));
  assert.deepEqual(G.bedomGast({ strack: s2 }, r.lage, NU + 3 * TIM).spara, { t: NU + 2 * TIM, n: 80, hela: false });
  // Sträckor äldre än sex timmar före den senaste hör inte till omgången.
  assert.equal(G.bedomGast({ strack: strack(NU - TIM, 20, 0, strack(NU - 8 * TIM, 40, 50)) }, {}, NU).spara.n, 20);
  // Hela varvet: minst 95 % av sträckorna.
  assert.equal(G.bedomGast({ strack: strack(NU - TIM, 223) }, {}, NU).spara.hela, true);
  assert.equal(G.bedomGast({ strack: strack(NU - TIM, 222) }, {}, NU).spara.hela, false);
});

test('nyspårat: ingen notis medan maskinen spårar, för gamla omgångar, eller för pistning', () => {
  // Maskinen kör fortfarande med uppdraget Spåra.
  const kor = { pb100: { t: NU - MIN, uppdrag: 'spara', seg: 40 } };
  assert.equal(G.bedomGast({ strack: strack(NU - 40 * MIN), maskin: kor }, {}, NU).spara, null);
  // Pistar den, eller hördes den senast för länge sedan, räknas spårningen som klar.
  assert.ok(G.bedomGast({ strack: strack(NU - 40 * MIN), maskin: { pb100: { t: NU - MIN, uppdrag: 'pista' } } }, {}, NU).spara);
  assert.ok(G.bedomGast({ strack: strack(NU - 40 * MIN), maskin: { pb100: { t: NU - 31 * MIN, uppdrag: 'spara' } } }, {}, NU).spara);
  // Klar för mer än tre timmar sedan: inskriven i efterhand, inga nyheter.
  assert.equal(G.bedomGast({ strack: strack(NU - 3 * TIM - MIN) }, {}, NU).spara, null);
  assert.ok(G.bedomGast({ strack: strack(NU - 3 * TIM + MIN) }, {}, NU).spara);
  // Bara pistat: ingen notis.
  assert.equal(G.bedomGast({ strack: { 1: { pista: NU - TIM }, 2: { pista: NU - TIM } } }, {}, NU).spara, null);
  // En tid i framtiden, eller nycklar som inte är sträckor, räknas inte.
  assert.equal(G.bedomGast({ strack: { 1: { spara: NU + 10 * MIN }, x: { spara: NU - TIM }, 999: { spara: NU - TIM } } }, {}, NU).spara, null);
  // En äldre omgång än den senast skickade ger ingen notis (en tid kan bara gå framåt, men läget ska tåla det).
  assert.equal(G.bedomGast({ strack: strack(NU - TIM) }, { sparaT: NU - 30 * MIN }, NU).spara, null);
});

test('anslagstavlan: notis när ett meddelande börjar visas, en gång', () => {
  const a = (fran, till, text = 'Kaffe i stugan 18–20') => ({ text, fran, till, t: fran });
  // Börjar om en timme: ingen notis än, och det antecknas inte.
  let r = G.bedomGast({ anslag: { m1: a(NU + TIM, NU + 5 * TIM) } }, {}, NU);
  assert.deepEqual([r.anslag, r.lage.anslag], [[], {}]);
  // När tiden kommer: notis.
  r = G.bedomGast({ anslag: { m1: a(NU + TIM, NU + 5 * TIM) } }, r.lage, NU + TIM + MIN);
  assert.deepEqual(r.anslag, [{ id: 'm1', text: 'Kaffe i stugan 18–20' }]);
  // Ändrad text: ingen ny notis.
  r = G.bedomGast({ anslag: { m1: a(NU + TIM, NU + 5 * TIM, 'Kaffe i stugan 18–21') } }, r.lage, NU + 2 * TIM);
  assert.deepEqual([r.anslag, r.lage.anslag], [[], { m1: true }]);
  // Borttaget: glöms.
  assert.deepEqual(G.bedomGast({ anslag: {} }, r.lage, NU + 3 * TIM).lage.anslag, {});
  // Ett meddelande som visats i mer än två timmar när vakten ser det första gången (till exempel när den läggs ut): antecknas utan notis.
  r = G.bedomGast({ anslag: { gammal: a(NU - 3 * TIM, NU + TIM) } }, {}, NU);
  assert.deepEqual([r.anslag, r.lage.anslag], [[], { gammal: true }]);
  // Nedtaget eller trasigt: ingenting.
  assert.deepEqual(G.bedomGast({ anslag: { slut: a(NU - 2 * TIM, NU - MIN), tom: a(NU - MIN, NU + TIM, '  '), fel: { text: 'x' } } }, {}, NU).anslag, []);
  // En lång text kortas.
  const lang = 'å'.repeat(240), n = G.anslagNotis({ id: 'x', text: lang });
  assert.equal(n.text.length, 180); assert.ok(n.text.endsWith('…'));
  assert.deepEqual(G.anslagNotis({ id: 'm1', text: 'Hej' }), { tag: 'anslag-m1', titel: 'Från snögruppen', text: 'Hej' });
});

test('nyspårat: texten, med vädret nästa morgon kl 06', () => {
  const timmar = dag => ({ hourly: { time: [dag + 'T05:00', dag + 'T06:00', dag + 'T07:00'], temperature_2m: [-5.4, -6.4, -7], wind_speed_10m: [2, 3.4, 4], weather_code: [3, 73, 0] } });
  // 20:00 en kväll: vädret i morgon kl 06.
  assert.deepEqual(G.sparNotis({ n: 90, hela: false }, timmar('2026-12-06'), NU),
    { tag: 'sparat', titel: 'Nyspårat i Sparbanksspåret', text: '0,9 km är spårat. I morgon kl 06: −6 °C, svag vind 3 m/s, snöfall.' });
  // 03:00 på natten: i dag kl 06.
  assert.equal(G.morgonVader(timmar('2026-12-06'), Date.UTC(2026, 11, 6, 2, 0)), 'I dag kl 06: −6 °C, svag vind 3 m/s, snöfall.');
  // Hela varvet.
  assert.match(G.sparNotis({ n: 230, hela: true }, null, NU).text, /^Hela varvet är spårat, 2,3 km\.$/);
  // Utan väder, eller utan rätt timme, står bara mängden.
  assert.equal(G.sparNotis({ n: 90, hela: false }, timmar('2026-12-09'), NU).text, '0,9 km är spårat.');
  assert.equal(G.morgonVader({}, NU), null);
  // Plusgrader utan minustecken, och vädret i ord.
  assert.equal(G.morgonVader({ hourly: { time: ['2026-12-06T06:00'], temperature_2m: [1.2], wind_speed_10m: [9.5], weather_code: [61] } }, NU), 'I morgon kl 06: 1 °C, hård vind 10 m/s, regn.');
});

test('kön: en notis som inte gått fram provas igen, i högst en timme', async () => {
  const skrivet = [], skickat = [];
  let framme = false, lage = {};
  const io = {
    las: async () => ({ pub: { strack: strack(NU - 40 * MIN) }, lage, prenum: { u1: {} } }),
    skriv: async u => { skrivet.push(u); for (const [k, v] of Object.entries(u)) lage[k.split('/')[1]] = v; },
    vader: async () => { throw new Error('ingen prognos'); },
    skicka: async (p, ko) => { skickat.push(ko.map(s => s.titel)); return { framme }; }
  };
  let k = await G.korningGast(io, NU);
  assert.equal(k.framme, false);
  assert.deepEqual(skickat, [['Nyspårat i Sparbanksspåret']]);
  assert.equal(lage.ko.length, 1, 'ligger kvar i kön');
  assert.equal(lage.sparaT, NU - 40 * MIN, 'läget och kön sparas i samma skrivning');
  assert.equal(lage.ko[0].text, '0,5 km är spårat.', 'utan prognos går notisen ändå');
  // Nästa körning: provas igen, och ingen ny notis läggs till.
  framme = true;
  k = await G.korningGast(io, NU + 5 * MIN);
  assert.deepEqual(skickat[1], ['Nyspårat i Sparbanksspåret']);
  assert.equal(lage.ko, null, 'kön töms när den gått fram');
  // En notis som legat i kön mer än en timme släpps.
  lage.ko = [{ titel: 'Gammal', text: '', tag: 'x', sedan: NU - 61 * MIN }];
  await G.korningGast(io, NU + 10 * MIN);
  assert.equal(skickat.length, 2, 'inget skickat');
  assert.equal(lage.ko, null);
});

test('bara adresser hos de kända notistjänsterna anropas', () => {
  for (const e of ['https://fcm.googleapis.com/fcm/send/abc:APA91b', 'https://updates.push.services.mozilla.com/wpush/v2/gAAAA', 'https://web.push.apple.com/QGuQy', 'https://wns2-db5p.notify.windows.com/w/?token=BQ%2b'])
    assert.ok(G.adressOk(e), e);
  for (const e of ['https://example.com/x', 'http://fcm.googleapis.com/fcm/send/x', 'https://fcm.googleapis.com.example.com/x', 'https://fcm.googleapis.com/' + 'a'.repeat(800), 'https://fcm.googleapis.com/a b', null, 42])
    assert.ok(!G.adressOk(e), String(e));
  // Samma lista som reglerna.
  const regler = fs.readFileSync(path.join(__dirname, '..', 'firebase', 'database.rules.json'), 'utf8');
  // I JSON-filen står varje \ dubbelt.
  const iRegler = G.ADRESS.source.split('\\').join('\\\\');
  assert.ok(regler.includes(iRegler), 'reglerna har samma mönster för adressen: ' + iRegler);
});

test('spårets längd och vädrets punkt är desamma som på sidan', () => {
  const rakna = fs.readFileSync(path.join(__dirname, '..', 'publik', 'rakna.js'), 'utf8');
  const punkt = s => (/latitude=([0-9.]+)&longitude=([0-9.]+)/.exec(s) || []).slice(1).join(',');
  assert.equal(punkt(G.VADER_URL), punkt(rakna));
  assert.match(G.VADER_URL, /timezone=Europe%2FStockholm/);
});
