// Prov av påminnelsen om en stängning utan öppningstid: node --test paminn.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('./paminn.js');

const TIM = 3600e3, DYGN = 24 * TIM;
// Svensk tid i december (vintertid, UTC+1).
const sv = (dag, tim, min = 0) => Date.UTC(2026, 11, dag, tim - 1, min);
const brist = (fran, x = {}) => Object.assign({ orsak: 'brist', omf: 'hela', fran, t: fran }, x);

test('påminnelsen kommer efter tre dygn, och sedan var tredje', () => {
  const oppet = { stangning: { s1: brist(sv(10, 10)) } };
  // Två dygn och 23 timmar: ingenting.
  let r = P.bedomPaminn(oppet, {}, sv(13, 9));
  assert.equal(r.notis, null); assert.deepEqual(r.lage.pamind, {});
  // Tre dygn: en notis till administratörerna, som öppnar anslagstavlan.
  r = P.bedomPaminn(oppet, {}, sv(13, 10));
  assert.deepEqual(r.notis, { tag: 'oppet-paminn', titel: 'Spåret står som stängt tills vidare',
    text: 'Snöbrist sedan tors 10/12 10:00. Sätt en öppningstid, öppna spåret eller säg att säsongen är slut.', tyst: false, vy: 'anslag' });
  assert.deepEqual(r.lage.pamind, { s1: sv(13, 10) });
  // Nästa körning, och dagarna efter: ingenting förrän tre dygn till har gått.
  assert.equal(P.bedomPaminn(oppet, r.lage, sv(13, 10, 30)).notis, null);
  assert.equal(P.bedomPaminn(oppet, r.lage, sv(16, 9, 30)).notis, null);
  const r2 = P.bedomPaminn(oppet, r.lage, sv(16, 10));
  assert.ok(r2.notis); assert.deepEqual(r2.lage.pamind, { s1: sv(16, 10) });
  // Och igen efter tre till.
  assert.ok(P.bedomPaminn(oppet, r2.lage, sv(19, 10)).notis);
  assert.equal(P.PAMINN_MS, 3 * DYGN);
});

test('påminnelsen kommer bara på dagen', () => {
  // Stängt sedan klockan två på natten: påminnelsen väntar till åtta.
  const oppet = { stangning: { s1: brist(sv(10, 2)) } };
  assert.equal(P.bedomPaminn(oppet, {}, sv(13, 2)).notis, null);
  assert.equal(P.bedomPaminn(oppet, {}, sv(13, 7, 59)).notis, null);
  assert.ok(P.bedomPaminn(oppet, {}, sv(13, 8)).notis);
  // Stängt sedan sent på kvällen: nästa morgon.
  const kvall = { stangning: { s1: brist(sv(10, 21)) } };
  assert.equal(P.bedomPaminn(kvall, {}, sv(13, 21)).notis, null);
  assert.equal(P.bedomPaminn(kvall, {}, sv(13, 20)).notis, null, 'tre dygn har inte gått');
  assert.ok(P.bedomPaminn(kvall, {}, sv(14, 8)).notis);
  assert.equal(P.bedomPaminn(oppet, {}, sv(13, 19, 59)).notis !== null, true);
  // Sommartid räknas rätt: klockan åtta i Sverige i juli är 06 UTC.
  const juli = { stangning: { s1: brist(Date.UTC(2027, 6, 1, 0)) } };
  assert.equal(P.bedomPaminn(juli, {}, Date.UTC(2027, 6, 4, 5, 59)).notis, null);
  assert.ok(P.bedomPaminn(juli, {}, Date.UTC(2027, 6, 4, 6, 0)).notis);
});

test('påminnelsen upphör när någon sätter en tid, öppnar spåret eller säger att säsongen är slut', () => {
  const T = sv(13, 10), forr = { pamind: { s1: sv(10, 10) } };
  // En öppningstid: ingen påminnelse, och minnet töms.
  let r = P.bedomPaminn({ stangning: { s1: brist(sv(7, 10), { till: sv(20, 6) }) } }, forr, T);
  assert.equal(r.notis, null); assert.deepEqual(r.lage.pamind, {});
  // Spåret öppnat (stängningen har en sluttid som har passerat).
  r = P.bedomPaminn({ stangning: { s1: brist(sv(7, 10), { till: sv(12, 12) }) } }, forr, T);
  assert.equal(r.notis, null); assert.deepEqual(r.lage.pamind, {});
  // Säsongen är slut: den påminner aldrig själv, hur länge den än ligger ...
  r = P.bedomPaminn({ stangning: { s9: { orsak: 'sasong', omf: 'hela', fran: sv(1, 10), t: sv(1, 10) } } }, {}, T + 90 * DYGN);
  assert.equal(r.notis, null);
  // ... och medan den gäller påminns inte om något annat heller.
  r = P.bedomPaminn({ stangning: { s1: brist(sv(7, 10)), s9: { orsak: 'sasong', omf: 'hela', fran: sv(12, 10), t: sv(12, 10) } } }, forr, T);
  assert.equal(r.notis, null); assert.deepEqual(r.lage.pamind, {});
  // Utan säsongens slut hade samma stängning påmint.
  assert.ok(P.bedomPaminn({ stangning: { s1: brist(sv(7, 10)) } }, forr, T).notis);
  // En stängning som inte har börjat, och en som är borttagen: ingenting.
  assert.equal(P.bedomPaminn({ stangning: { s1: brist(sv(14, 10)) } }, {}, T).notis, null);
  assert.deepEqual(P.bedomPaminn(null, forr, T), { nya: [], notis: null, lage: { pamind: {} } });
});

test('tre dygn räknas från det senaste av början, senaste ändringen och förra påminnelsen', () => {
  const T = sv(13, 10);
  // Ändrad i går: den som nyss rörde stängningen behöver ingen påminnelse i dag.
  assert.equal(P.bedomPaminn({ stangning: { s1: brist(sv(7, 10), { t: sv(12, 15) }) } }, {}, T).notis, null);
  assert.ok(P.bedomPaminn({ stangning: { s1: brist(sv(7, 10), { t: sv(12, 15) }) } }, {}, sv(15, 15)).notis);
  // En ändringstid i framtiden (fel klocka) får inte tysta påminnelsen för alltid.
  assert.ok(P.bedomPaminn({ stangning: { s1: brist(sv(7, 10), { t: T + 400 * DYGN }) } }, {}, T).notis);
  assert.ok(P.bedomPaminn({ stangning: { s1: brist(sv(7, 10)) } }, { pamind: { s1: T + 400 * DYGN } }, T).notis);
});

test('texten: delar av spåret, flera stängningar, och aldrig den egna raden', () => {
  const T = sv(13, 10);
  let r = P.bedomPaminn({ stangning: { s1: { orsak: 'even', omf: 'delar', fran: sv(9, 12), t: sv(9, 12), rad: 'Ring Exempel Exempelsson.' } } }, {}, T);
  assert.equal(r.notis.titel, 'Delar av spåret står som stängda tills vidare');
  assert.equal(r.notis.text, 'Delar av spåret: evenemang sedan ons 9/12 12:00. Sätt en öppningstid, öppna spåret eller säg att säsongen är slut.');
  assert.doesNotMatch(JSON.stringify(r.notis), /Exempelsson/);
  r = P.bedomPaminn({ stangning: { s1: brist(sv(8, 9)), s2: { orsak: 'even', omf: 'delar', fran: sv(9, 12), t: sv(9, 12) } } }, {}, T);
  assert.equal(r.notis.titel, 'Spåret står som stängt tills vidare');
  assert.equal(r.notis.text, 'Snöbrist sedan tis 8/12 09:00; Delar av spåret: evenemang sedan ons 9/12 12:00. Sätt en öppningstid, öppna spåret eller säg att säsongen är slut.');
  assert.deepEqual(r.lage.pamind, { s1: T, s2: T });
});

test('körningen: läget och kön sparas före utskicket, kön töms när notisen gått fram, och oförändrat skrivs inte', async () => {
  const skrivet = [], skickat = [];
  let framme = false, lage = {}, oppet = { stangning: { s1: brist(sv(10, 10)) } }, adminFel = false;
  const io = {
    las: async () => ({ oppet, lage: JSON.parse(JSON.stringify(lage)) }),
    skriv: async u => { skrivet.push(u); for (const [k, v] of Object.entries(u)) { if (v === null) delete lage[k.split('/')[1]]; else lage[k.split('/')[1]] = v; } },
    adminer: async () => { if (adminFel) throw new Error('går inte att avgöra'); return [{ uid: 'a1', roll: 'admin' }]; },
    skicka: async (till, ko) => { skickat.push([till.length, ko.map(s => s.tag)]); return { framme }; }
  };
  // Inget att påminna om: ingenting skrivs, och ingen frågar efter administratörerna.
  let k = await P.korningPaminn(io, sv(12, 10));
  assert.deepEqual([skrivet.length, skickat.length, k.framme], [0, 0, true]);
  // Tre dygn: läget och kön i samma skrivning, sedan utskicket.
  k = await P.korningPaminn(io, sv(13, 10));
  assert.deepEqual(Object.keys(skrivet[0]).sort(), ['oppetlage/ko', 'oppetlage/pamind']);
  assert.deepEqual(skickat, [[1, ['oppet-paminn']]]);
  assert.equal(k.framme, false); assert.equal(lage.ko.length, 1, 'ligger kvar i kön');
  // Nästa körning: samma notis provas igen, och ingen ny läggs till.
  framme = true;
  k = await P.korningPaminn(io, sv(13, 10, 30));
  assert.deepEqual(skickat[1], [1, ['oppet-paminn']]);
  assert.equal(lage.ko, undefined, 'kön töms när den gått fram');
  assert.deepEqual(lage.pamind, { s1: sv(13, 10) });
  // Därefter: ingenting skrivs och ingenting skickas.
  const n = skrivet.length;
  await P.korningPaminn(io, sv(13, 11));
  assert.deepEqual([skrivet.length, skickat.length], [n, 2]);
  // Går det inte att avgöra vilka administratörerna är avbryts körningen, och kön ligger kvar.
  adminFel = true;
  await assert.rejects(P.korningPaminn(io, sv(16, 10)), /går inte att avgöra/);
  assert.equal(lage.ko.length, 1);
  // En notis som legat i kön mer än sex timmar släpps.
  adminFel = false;
  await P.korningPaminn(io, sv(16, 10) + P.KO_TID + 1);
  assert.equal(lage.ko, undefined);
  // Stängningen får en tid: minnet töms.
  oppet = { stangning: { s1: brist(sv(10, 10), { till: sv(20, 6) }) } };
  await P.korningPaminn(io, sv(17, 10));
  assert.deepEqual(lage, {});
});
