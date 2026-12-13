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

/* ---------- stängningar av spåret (docs/forslag-oppettider.md) ---------- */
// Svensk tid i december (vintertid, UTC+1). Den 13 december 2026 är en söndag.
const sv = (dag, tim, min = 0) => Date.UTC(2026, 11, dag, tim - 1, min);
const sno = (fran, till, x = {}) => Object.assign({ orsak: 'sno', omf: 'hela', fran, t: fran - TIM }, till == null ? {} : { till }, x);
const O = require('./oppet.js');
const notiser = (oppet, lage, nu) => { const r = G.bedomGast({ oppet }, lage, nu); return { r, n: r.stang.map(h => G.stangNotis(h, r.L, nu)) }; };

test('stängning: notisen går när stängningen börjar, aldrig när den läggs in, och bara en gång', () => {
  const oppet = { stangning: { s1: sno(sv(13, 20), sv(15, 6)) } };
  // Inlagd på eftermiddagen: ingenting, och ingenting i minnet.
  let x = notiser(oppet, {}, sv(13, 14));
  assert.deepEqual(x.n, []); assert.deepEqual(x.r.lage.stang, {});
  assert.deepEqual(notiser(oppet, {}, sv(13, 19, 58)).n, []);
  // Klockan 20: notisen, med samma mening som står på Spårkartan.
  x = notiser(oppet, {}, sv(13, 20, 3));
  assert.deepEqual(x.n, [{ tag: 'oppet', titel: 'Sparbanksspåret är stängt', text: 'Stängt för snöproduktion. Öppnar tisdag 06:00.' }]);
  assert.deepEqual(x.r.lage.stang, { s1: { till: sv(15, 6), sagt: true } });
  // Nästa körning, och resten av stängningen: ingenting mer.
  assert.deepEqual(notiser(oppet, x.r.lage, sv(13, 20, 8)).n, []);
  assert.deepEqual(notiser(oppet, x.r.lage, sv(14, 12)).n, []);
  // Stängningen slutar när den skulle: ingen notis, den tiden stod redan i den första. Minnet töms.
  const slut = notiser(oppet, x.r.lage, sv(15, 6, 2));
  assert.deepEqual(slut.n, []); assert.deepEqual(slut.r.lage.stang, {});
});

test('stängning: en som tas bort eller flyttas innan den börjat ger ingen notis vid den gamla tiden', () => {
  // Borttagen.
  assert.deepEqual(notiser({ stangning: {} }, {}, sv(13, 20, 3)).n, []);
  assert.deepEqual(notiser(null, {}, sv(13, 20, 3)).n, []);
  // Flyttad till i morgon: ingenting i kväll, notisen i morgon.
  const flyttad = { stangning: { s1: sno(sv(14, 20), sv(15, 6)) } };
  assert.deepEqual(notiser(flyttad, {}, sv(13, 20, 3)).n, []);
  assert.equal(notiser(flyttad, {}, sv(14, 20, 3)).n.length, 1);
});

test('stängning: en som redan pågått länge när vakten ser den första gången ger ingen notis, men minns', () => {
  const oppet = { stangning: { s1: sno(sv(13, 8), null) } };
  const x = notiser(oppet, {}, sv(13, 10, 1));
  assert.deepEqual(x.n, []);
  assert.deepEqual(x.r.lage.stang, { s1: { till: 0, sagt: true } });
  assert.equal(G.STANG_FARSKT_MS, 2 * TIM);
  assert.equal(notiser(oppet, {}, sv(13, 9, 59)).n.length, 1);
});

test('stängning: notisen går igen när öppningstiden ändras medan det är stängt', () => {
  const minne = { stang: { s1: { till: sv(15, 6), sagt: true } } };
  // Förlängd ett dygn.
  let x = notiser({ stangning: { s1: sno(sv(13, 20), sv(16, 6)) } }, minne, sv(14, 12));
  assert.deepEqual(x.n, [{ tag: 'oppet', titel: 'Stängningen i Sparbanksspåret är förlängd', text: 'Stängt för snöproduktion. Öppnar onsdag 06:00.' }]);
  assert.deepEqual(x.r.lage.stang, { s1: { till: sv(16, 6), sagt: true } });
  assert.deepEqual(notiser({ stangning: { s1: sno(sv(13, 20), sv(16, 6)) } }, x.r.lage, sv(14, 12, 5)).n, [], 'en gång');
  // Tills vidare.
  x = notiser({ stangning: { s1: sno(sv(13, 20), null) } }, minne, sv(14, 12));
  assert.deepEqual(x.n, [{ tag: 'oppet', titel: 'Stängningen i Sparbanksspåret är förlängd', text: 'Stängt för snöproduktion. Vi säger till här när spåret öppnar igen.' }]);
  // Öppnar tidigare.
  x = notiser({ stangning: { s1: sno(sv(13, 20), sv(14, 16)) } }, minne, sv(14, 12));
  assert.deepEqual(x.n, [{ tag: 'oppet', titel: 'Sparbanksspåret öppnar tidigare', text: 'Stängt för snöproduktion. Öppnar måndag 16:00.' }]);
  // Från tills vidare till en tid: spåret öppnar "tidigare" än ingen tid alls.
  x = notiser({ stangning: { s1: sno(sv(13, 20), sv(16, 6)) } }, { stang: { s1: { till: 0, sagt: true } } }, sv(14, 12));
  assert.equal(x.n[0].titel, 'Sparbanksspåret öppnar tidigare');
  // En ändring som inte rör öppningstiden (den egna raden): ingen notis.
  assert.deepEqual(notiser({ stangning: { s1: sno(sv(13, 20), sv(15, 6), { rad: 'Ny rad.' }) } }, minne, sv(14, 12)).n, []);
});

test('stängning: notis när spåret öppnas i förtid, men inte när en annan stängning tar vid', () => {
  const minne = { stang: { s1: { till: sv(15, 6), sagt: true } } };
  // Öppna nu, mitt på dagen.
  let x = notiser({ stangning: { s1: sno(sv(13, 20), sv(14, 12)) } }, minne, sv(14, 12, 3));
  assert.deepEqual(x.n, [{ tag: 'oppet', titel: 'Sparbanksspåret är öppet igen', text: 'Öppet till 22.' }]);
  assert.deepEqual(x.r.lage.stang, {});
  // Öppna nu, sent på kvällen: spåret öppnar som vanligt i morgon.
  x = notiser({ stangning: { s1: sno(sv(13, 20), sv(14, 23)) } }, minne, sv(14, 23, 3));
  assert.deepEqual(x.n, [{ tag: 'oppet', titel: 'Stängningen i Sparbanksspåret är över', text: 'Stängt för natten – öppnar 06.' }]);
  // Stängningen är borta ur databasen: också det är en öppning.
  assert.equal(notiser({ stangning: {} }, minne, sv(14, 12)).n[0].titel, 'Sparbanksspåret är öppet igen');
  // En annan stängning av hela spåret tar vid: spåret är inte öppet, och ingen säger det.
  x = notiser({ stangning: { s1: sno(sv(13, 20), sv(14, 12)), s2: { orsak: 'brist', omf: 'hela', fran: sv(14, 12), t: 1 } } }, minne, sv(14, 12, 3));
  assert.deepEqual(x.n.map(n => n.titel), ['Sparbanksspåret är stängt']);
  assert.equal(x.n[0].text, 'Stängt på grund av snöbrist. Vi säger till här när spåret öppnar igen.');
  // Efter öppningen står nästa stängning som förvarning i notisen.
  x = notiser({ stangning: { s1: sno(sv(13, 20), sv(14, 12)), s2: sno(sv(16, 20), sv(17, 6)) } }, minne, sv(14, 12, 3));
  assert.deepEqual(x.n, [{ tag: 'oppet', titel: 'Sparbanksspåret är öppet igen', text: 'Öppet till 22. Stängt för snöproduktion från onsdag 20:00. Öppnar torsdag 06:00.' }]);
});

test('stängning: avstängd notis ger ingenting, varken när den börjar, ändras eller öppnas', () => {
  const tyst = (till, x = {}) => ({ stangning: { s1: sno(sv(13, 20), till, Object.assign({ notis: false }, x)) } });
  let x = notiser(tyst(sv(15, 6)), {}, sv(13, 20, 3));
  assert.deepEqual(x.n, []); assert.deepEqual(x.r.lage.stang, { s1: { till: sv(15, 6), sagt: false } });
  assert.deepEqual(notiser(tyst(sv(16, 6)), x.r.lage, sv(14, 12)).n, []);
  assert.deepEqual(notiser(tyst(sv(14, 12)), x.r.lage, sv(14, 12, 3)).n, []);
  // Slås notisen på i efterhand och tiden ändras går den första notisen då.
  assert.equal(notiser({ stangning: { s1: sno(sv(13, 20), sv(16, 6)) } }, x.r.lage, sv(14, 12)).n[0].titel, 'Sparbanksspåret är stängt');
  // Var den påslagen när den började men avstängd när spåret öppnas: ingen notis.
  assert.deepEqual(notiser(tyst(sv(14, 12)), { stang: { s1: { till: sv(15, 6), sagt: true } } }, sv(14, 12, 3)).n, []);
});

test('stängning: en som bara ligger utanför de ordinarie öppettiderna ger ingen notis', () => {
  // Pistning efter stängning, 22–24: ändrar ingenting för den som ska åka.
  const pist = (till) => ({ stangning: { p1: { orsak: 'pist', omf: 'hela', fran: sv(13, 22), till, t: 1 } } });
  let x = notiser(pist(sv(14, 0)), {}, sv(13, 22, 3));
  assert.deepEqual(x.n, []); assert.deepEqual(x.r.lage.stang, { p1: { till: sv(14, 0), sagt: false } });
  // Fram till öppningen 06 märks den inte heller.
  assert.equal(G.marks(O.ur(pist(sv(14, 6))), O.ur(pist(sv(14, 6))).stang[0]), false);
  // Förlängs den över morgonen märks den, och då går notisen.
  x = notiser(pist(sv(14, 8)), x.r.lage, sv(13, 23));
  assert.deepEqual(x.n, [{ tag: 'oppet', titel: 'Sparbanksspåret är stängt', text: 'Stängt för pistning. Öppnar måndag 08:00.' }]);
  // Med andra ordinarie tider (till 23) märks samma pistning.
  const sen = Object.assign({ ord: { fran: 360, till: 1380, t: 1 } }, pist(sv(14, 0)));
  assert.equal(notiser(sen, {}, sv(13, 22, 3)).n.length, 1);
  // Börjar den under öppettid och slutar på natten märks den.
  assert.equal(notiser({ stangning: { p1: { orsak: 'pist', omf: 'hela', fran: sv(13, 21), till: sv(13, 23), t: 1 } } }, {}, sv(13, 21, 2)).n.length, 1);
});

test('stängning: delar av spåret, säsongens slut och den egna raden', () => {
  // Delar av spåret.
  const del = till => ({ stangning: { e1: { orsak: 'even', omf: 'delar', fran: sv(19, 10), till, rad: 'Följ skyltarna vid starten.', t: 1 } } });
  let x = notiser(del(sv(19, 14)), {}, sv(19, 10, 2));
  assert.deepEqual(x.n, [{ tag: 'oppet', titel: 'Delar av Sparbanksspåret är stängda', text: 'Delar av spåret stängda för ett evenemang. Hela spåret öppet igen lördag 14:00. Följ skyltarna vid starten.' }]);
  assert.equal(notiser(del(sv(19, 12)), x.r.lage, sv(19, 11)).n[0].titel, 'Hela Sparbanksspåret öppnar tidigare');
  assert.deepEqual(notiser(del(sv(19, 11)), x.r.lage, sv(19, 11, 2)).n, [{ tag: 'oppet', titel: 'Hela Sparbanksspåret är öppet igen', text: 'Öppet till 22.' }]);
  // Säsongens slut.
  const sas = { stangning: { z1: { orsak: 'sasong', omf: 'hela', fran: sv(20, 16), rad: 'Tack för i vinter!', t: 1 } } };
  x = notiser(sas, {}, sv(20, 16, 4));
  assert.deepEqual(x.n, [{ tag: 'oppet', titel: 'Säsongen är slut i Sparbanksspåret', text: 'Spåret är stängt för säsongen. Tack för i vinter!' }]);
  // En stängning som börjar medan säsongen är slut märks inte: raden säger redan "Stängt för säsongen".
  const under = { stangning: Object.assign({ s2: sno(sv(22, 10), sv(23, 10)) }, sas.stangning) };
  assert.deepEqual(notiser(under, x.r.lage, sv(22, 10, 2)).n, []);
  // Någon öppnar spåret igen nästa säsong.
  const oppnad = { stangning: { z1: Object.assign({}, sas.stangning.z1, { till: sv(28, 10) }) } };
  assert.deepEqual(notiser(oppnad, x.r.lage, sv(28, 10, 3)).n, [{ tag: 'oppet', titel: 'Sparbanksspåret är öppet igen', text: 'Öppet till 22.' }]);
  // Den egna raden: styrtecken tas bort, och hela texten kapas vid 180 tecken.
  const styr = { stangning: { s1: sno(sv(13, 20), sv(15, 6), { rad: 'Rad\u0007 ett\nrad två.' }) } };
  assert.equal(notiser(styr, {}, sv(13, 20, 1)).n[0].text, 'Stängt för snöproduktion. Öppnar tisdag 06:00. Rad ett rad två.');
  const lang = { stangning: { e1: { orsak: 'even', omf: 'delar', fran: sv(19, 10), till: sv(19, 14), rad: 'x'.repeat(120), t: 1 } } };
  const t = notiser(lang, {}, sv(19, 10, 1)).n[0].text;
  assert.match(t, /^Delar av spåret stängda för ett evenemang\. Hela spåret öppet igen lördag 14:00\. x+…$/);
  assert.equal(Array.from(t).length, 180);
});

test('nyspårat: notisen bjuder inte in till en morgon då spåret är stängt', () => {
  const svar = { hourly: { time: ['2026-12-14T06:00'], temperature_2m: [-3.4], wind_speed_10m: [2.6], weather_code: [71] } };
  const o = { t: sv(13, 19), n: 50, hela: false }, nu = sv(13, 19, 40);
  // Öppet i morgon bitti: vädret, som förut. Också utan öppettider alls (en äldre anropare).
  assert.equal(G.sparNotis(o, svar, nu, O.ur(null)).text, '0,5 km är spårat. I morgon kl 06: −3 °C, svag vind 3 m/s, snöfall.');
  assert.equal(G.sparNotis(o, svar, nu).text, '0,5 km är spårat. I morgon kl 06: −3 °C, svag vind 3 m/s, snöfall.');
  // Stängt i morgon bitti: stängningen i stället för vädret.
  let L = O.ur({ stangning: { s1: sno(sv(13, 20), sv(15, 6)) } });
  assert.equal(G.sparNotis(o, svar, nu, L).text, '0,5 km är spårat. Stängt för snöproduktion från söndag 20:00. Öppnar tisdag 06:00.');
  // Stängt redan nu.
  assert.equal(G.sparNotis(o, svar, sv(14, 3), L).text, '0,5 km är spårat. Stängt för snöproduktion. Öppnar tisdag 06:00.');
  // Stängningen är över före morgonen: vädret.
  L = O.ur({ stangning: { s1: sno(sv(13, 20), sv(14, 5)) } });
  assert.match(G.sparNotis(o, svar, nu, L).text, /I morgon kl 06/);
  // Bara delar stängda: spåret är öppet, och vädret står kvar.
  L = O.ur({ stangning: { s1: sno(sv(13, 20), sv(15, 6), { omf: 'delar' }) } });
  assert.match(G.sparNotis(o, svar, nu, L).text, /I morgon kl 06/);
  // Säsongen är slut.
  L = O.ur({ stangning: { z1: { orsak: 'sasong', omf: 'hela', fran: sv(12, 16), t: 1 } } });
  assert.equal(G.sparNotis(o, svar, nu, L).text, '0,5 km är spårat. Spåret är stängt för säsongen.');
  // Morgonen vädret gäller: i dag före kl 06, annars i morgon. Också på sommaren.
  assert.equal(G.morgonTid(sv(14, 3)), sv(14, 6)); assert.equal(G.morgonTid(sv(14, 6)), sv(15, 6));
  assert.equal(G.morgonTid(Date.UTC(2027, 6, 1, 12)), Date.UTC(2027, 6, 2, 4));
});

test('körningen: stängningen går hela vägen, minnet sparas med kön, och flera öppningar blir en notis', async () => {
  const skickat = [];
  let lage = {}, oppet = { stangning: { s1: sno(sv(13, 20), sv(15, 6)) } };
  const io = {
    las: async () => ({ pub: { oppet, strack: strack(sv(13, 19), 50) }, lage: JSON.parse(JSON.stringify(lage)), prenum: { u1: {} } }),
    skriv: async u => { for (const [k, v] of Object.entries(u)) { if (v === null) delete lage[k.split('/')[1]]; else lage[k.split('/')[1]] = v; } },
    vader: async () => ({ hourly: { time: ['2026-12-14T06:00'], temperature_2m: [-3], wind_speed_10m: [2], weather_code: [0] } }),
    skicka: async (p, ko) => { skickat.push(ko.map(s => [s.tag, s.titel, s.text])); return { framme: true }; }
  };
  // 19:40: nyspårat, med stängningen i stället för vädret. Stängningen har inte börjat.
  await G.korningGast(io, sv(13, 19, 40));
  assert.deepEqual(skickat, [[['sparat', 'Nyspårat i Sparbanksspåret', '0,5 km är spårat. Stängt för snöproduktion från söndag 20:00. Öppnar tisdag 06:00.']]]);
  assert.equal(lage.stang, undefined);
  // 20:00: stängningen börjar.
  await G.korningGast(io, sv(13, 20));
  assert.deepEqual(skickat[1], [['oppet', 'Sparbanksspåret är stängt', 'Stängt för snöproduktion. Öppnar tisdag 06:00.']]);
  assert.deepEqual(lage.stang, { s1: { till: sv(15, 6), sagt: true } });
  await G.korningGast(io, sv(13, 20, 5));
  assert.equal(skickat.length, 2);
  // Två stängningar som öppnas i samma körning (hela spåret och en del): en notis.
  lage.stang.e1 = { till: sv(15, 6), sagt: true };
  oppet = { stangning: { s1: sno(sv(13, 20), sv(14, 12)), e1: { orsak: 'even', omf: 'delar', fran: sv(14, 9), till: sv(14, 12), t: 1 } } };
  await G.korningGast(io, sv(14, 12, 2));
  assert.deepEqual(skickat[2], [['oppet', 'Sparbanksspåret är öppet igen', 'Öppet till 22.']]);
  assert.equal(lage.stang, undefined, 'minnet töms');
});
