// Prov av larmens bedömning: node --test functions/
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { bedom, GRANS, enhetNamn, DOLDA_LARM } = require('./larm.js');

const MIN = 60000;
const T0 = Date.UTC(2026, 10, 26, 22, 0, 0);
// Styrsystemets lokala klocka, utan zon. Bara skillnader räknas.
const lok = ms => new Date(ms + 3600e3).toISOString().slice(0, 19);

function live(nu, enheter, extra) {
  return Object.assign({
    meta: { ts: nu - 20000, gssTid: lok(nu), sqlOk: true },
    enheter, larm: []
  }, extra || {});
}
const kanon = (nu, k415, x) => Object.assign({ k415, brunn: 7, senastHord: lok(nu - 10000), flode: k415 === 6 ? 8 : 0 }, x || {});

// Det databasen ger tillbaka av det som sparats: tomma listor och tomma
// objekt sparas inte alls. Läget går genom den mellan varje körning, som i
// molnet. Utan det hittade proven inte K1 (granskningen 28 november).
function somDatabasen(v) {
  if (v === null || v === undefined) return null;
  if (typeof v !== 'object') return v;
  if (Array.isArray(v)) { const a = v.map(somDatabasen).filter(x => x !== null); return a.length ? a : null; }
  const o = {};
  for (const [k, x] of Object.entries(v)) { const y = somDatabasen(x); if (y !== null) o[k] = y; }
  return Object.keys(o).length ? o : null;
}

// Kör bedömningen minut för minut och samlar notiserna.
function korning(steg) {
  let aktiva = {}, minne = {}, alla = [];
  for (const [nu, l] of steg) {
    const r = bedom(l, aktiva, minne, nu);
    aktiva = somDatabasen(r.aktiva) || {}; minne = somDatabasen(r.minne);
    alla.push(...r.skicka.map(s => Object.assign({ nu }, s)));
  }
  return { aktiva, minne, alla };
}

test('namnen följer Modbus-adressen', () => {
  assert.strictEqual(enhetNamn('SGC400-3', {}), 'Kanon 5');
  assert.strictEqual(enhetNamn('SGC300-1', {}), 'Kanon 1');
  assert.strictEqual(enhetNamn('SGC300-1', { typ: 'TAURUS 2.0' }), 'Lans 1');
});

test('en kanon som stannar larmar efter tre minuter, en gång', () => {
  const steg = [];
  for (let i = 0; i < 10; i++) { const nu = T0 + i * MIN; steg.push([nu, live(nu, { 'SGC400-3': kanon(nu, 6) })]); }
  for (let i = 10; i < 20; i++) { const nu = T0 + i * MIN; steg.push([nu, live(nu, { 'SGC400-3': kanon(nu, 1) })]); }
  const r = korning(steg);
  assert.strictEqual(r.alla.length, 1);
  assert.strictEqual(r.alla[0].titel, 'Kanon 5 står i fel');
  assert.strictEqual(r.alla[0].nu, T0 + 13 * MIN);
  assert.strictEqual(r.alla[0].tyst, false);
  assert.match(r.alla[0].text, /Brunn 7/);
  assert.ok(r.aktiva['enhet-SGC400-3']);
});

test('en kort omstart larmar inte', () => {
  const steg = [];
  for (let i = 0; i < 20; i++) {
    const nu = T0 + i * MIN, lage = (i === 5 || i === 6) ? 2 : 6;
    steg.push([nu, live(nu, { 'SGC400-1': kanon(nu, lage) })]);
  }
  assert.strictEqual(korning(steg).alla.length, 0);
});

test('en kanon som stått länge larmar inte', () => {
  const steg = [];
  for (let i = 0; i < 20; i++) { const nu = T0 + i * MIN; steg.push([nu, live(nu, { 'SGC400-4': kanon(nu, 11) })]); }
  assert.strictEqual(korning(steg).alla.length, 0);
});

test('larmet går över tyst när kanonen kör igen', () => {
  const steg = [];
  for (let i = 0; i < 3; i++) { const nu = T0 + i * MIN; steg.push([nu, live(nu, { 'SGC400-3': kanon(nu, 6) })]); }
  for (let i = 3; i < 10; i++) { const nu = T0 + i * MIN; steg.push([nu, live(nu, { 'SGC400-3': kanon(nu, 2) })]); }
  for (let i = 10; i < 12; i++) { const nu = T0 + i * MIN; steg.push([nu, live(nu, { 'SGC400-3': kanon(nu, 6) })]); }
  const r = korning(steg);
  assert.deepStrictEqual(r.alla.map(s => [s.titel, s.tyst]), [['Kanon 5 har stoppats', false], ['Kanon 5 kör igen', true]]);
  assert.strictEqual(r.alla[0].tag, r.alla[1].tag);
  assert.deepStrictEqual(r.aktiva, {});
});

/* Startfasen (12 december). Kanon 4 stannade 12:01, väntade, startade 12:05
   och körde 12:13: åtta minuters start, och larmet väntade bara tre.
   Händelserna är styrsystemets egna, de tio nyaste, som bryggan skickar. */
const hand = (t, text, namn) => ({ tid: lok(t), maskin: 'Autonomous Snowgun', namn: namn || '2 4 13', text });
// Kanon 4 (SGC400-2) minut för minut: lage(i) ger lägestalet, hand(i) händelserna.
function forlopp(minuter, lage, handelser, enhet) {
  const steg = [];
  for (let i = 0; i < minuter; i++) {
    const nu = T0 + i * MIN;
    steg.push([nu, live(nu, { 'SGC400-2': kanon(nu, lage(i), enhet ? enhet(i, nu) : {}) }, { handelser: handelser(i) })]);
  }
  return korning(steg);
}

test('startfasen: en kanon som startar om sig själv väcker ingen', () => {
  // Slutar köra minut 5, startfasen börjar 5:48, kör igen minut 14.
  const r = forlopp(20, i => (i < 5 || i >= 14) ? 6 : 11,
    i => i < 5 ? [] : i < 6 ? [hand(T0 + 5 * MIN - 50000, 'waiting')] : [hand(T0 + 5 * MIN + 48000, 'starting phase'), hand(T0 + 5 * MIN - 50000, 'waiting')]
      .concat(i >= 14 ? [hand(T0 + 13 * MIN + 29000, 'normal running')] : []));
  assert.deepStrictEqual(r.alla, []);
  assert.deepStrictEqual(r.aktiva, {});
});

test('startfasen: en start som inte blir klar på tjugo minuter larmar', () => {
  const r = forlopp(40, i => i < 5 ? 6 : 11, i => i < 6 ? [] : [hand(T0 + 5 * MIN + 48000, 'starting phase')]);
  assert.strictEqual(r.alla.length, 1);
  assert.strictEqual(r.alla[0].titel, 'Kanon 4 har stannat');
  // Startfasen började 5:48: tjugo minuter senare är 25:48, alltså minut 26.
  assert.strictEqual(r.alla[0].nu, T0 + 26 * MIN);
});

test('startfasen: en kanon som försöker starta om och om igen larmar efter en halvtimme', () => {
  // Ett nytt startförsök var åttonde minut, aldrig i drift.
  const r = forlopp(50, i => i < 5 ? 6 : 11, i => i < 6 ? [] : [hand(T0 + (6 + 8 * Math.floor((i - 6) / 8)) * MIN - 12000, 'starting phase')]);
  assert.strictEqual(r.alla.length, 1);
  assert.strictEqual(r.alla[0].nu, T0 + 35 * MIN, 'en halvtimme efter att den slutade köra');
});

test('startfasen: stoppfas och väntan håller inte tillbaka larmet', () => {
  for (const text of ['stopping phase', 'waiting', 'not equipped', 'normal running']) {
    const r = forlopp(12, i => i < 5 ? 6 : 11, i => i < 5 ? [] : [hand(T0 + 5 * MIN - 10000, text)]);
    assert.deepStrictEqual(r.alla.map(s => [s.titel, s.nu]), [['Kanon 4 har stannat', T0 + 8 * MIN]], text);
  }
});

test('startfasen: loggboken 12 december, om lägestalet lämnar kör redan i stoppfasen', () => {
  // Stoppfasen var 3 min 40 s, längre än larmets tre minuter. Då går larmet
  // medan den stannar, före startfasen, och står kvar tills den kör.
  const r = forlopp(20, i => (i < 2 || i >= 14) ? 6 : 11,
    i => i < 2 ? [] : i < 5 ? [hand(T0 + 2 * MIN - 31000, 'stopping phase')] : i < 6 ? [hand(T0 + 5 * MIN + 9000, 'waiting')] : [hand(T0 + 5 * MIN + 49000, 'starting phase')]);
  assert.deepStrictEqual(r.alla.map(s => [s.titel, s.nu, s.tyst]), [['Kanon 4 har stannat', T0 + 5 * MIN, false], ['Kanon 4 kör igen', T0 + 14 * MIN, true]]);
});

test('startfasen: bara enhetens egen start räknas, och bara medan den hörs', () => {
  // En annan kanons start, och väderstationens rader, håller inget tillbaka.
  const annan = forlopp(12, i => i < 5 ? 6 : 11, i => i < 5 ? [] : [hand(T0 + 5 * MIN, 'starting phase', '2 5 10'), { tid: lok(T0 + 5 * MIN), maskin: 'weather station', namn: '13', text: 'starting phase' }]);
  assert.deepStrictEqual(annan.alla.map(s => [s.titel, s.nu]), [['Kanon 4 har stannat', T0 + 8 * MIN]]);
  // Tystnar den mitt i starten kommer "hörs inte" som förut.
  const tyst = lok(T0 + 5 * MIN);
  const borta = forlopp(16, i => i < 5 ? 6 : 11, i => i < 5 ? [] : [hand(T0 + 5 * MIN, 'starting phase')], (i, nu) => i < 5 ? {} : { senastHord: tyst });
  assert.strictEqual(borta.alla.length, 1);
  assert.strictEqual(borta.alla[0].titel, 'Kanon 4 hörs inte');
});

test('startfasen: händelserna tål att vara ett objekt, tomma eller trasiga', () => {
  const H = { a: hand(T0 + 5 * MIN + 48000, 'starting phase'), b: null, c: { tid: 'inte en tid', maskin: 'Autonomous Snowgun', namn: '2 4 13', text: 'normal running' }, d: { text: 'starting phase' } };
  const r = forlopp(12, i => i < 5 ? 6 : 11, i => i < 6 ? [] : H);
  assert.deepStrictEqual(r.alla, []);
  for (const trasig of [null, undefined, 'x', 7, [null], [{}]])
    assert.strictEqual(forlopp(12, i => i < 5 ? 6 : 11, () => trasig).alla.length, 1);
});

test('flera kanoner som stannar samtidigt blir en notis', () => {
  const steg = [];
  for (let i = 0; i < 10; i++) {
    const nu = T0 + i * MIN, l = i < 3 ? 6 : 2;
    steg.push([nu, live(nu, { 'SGC400-1': kanon(nu, l), 'SGC400-2': kanon(nu, l), 'SGC300-1': kanon(nu, undefined, { flode: i < 3 ? 6 : 0 }) })]);
  }
  const r = korning(steg);
  assert.strictEqual(r.alla.length, 1);
  assert.strictEqual(r.alla[0].titel, '3 larm');
  assert.strictEqual(Object.keys(r.aktiva).length, 3);
});

test('en kanon som tystnar larmar "hörs inte"', () => {
  const steg = [];
  for (let i = 0; i < 3; i++) { const nu = T0 + i * MIN; steg.push([nu, live(nu, { 'SGC400-2': kanon(nu, 6) })]); }
  const tyst = lok(T0 + 2 * MIN);
  for (let i = 3; i < 15; i++) { const nu = T0 + i * MIN; steg.push([nu, live(nu, { 'SGC400-2': kanon(nu, 6, { senastHord: tyst }) })]); }
  const r = korning(steg);
  assert.strictEqual(r.alla.length, 1);
  assert.strictEqual(r.alla[0].titel, 'Kanon 4 hörs inte');
});

test('bryggan tyst: larm, inga andra bedömningar, och tyst när den kommer tillbaka', () => {
  const steg = [];
  for (let i = 0; i < 3; i++) { const nu = T0 + i * MIN; steg.push([nu, live(nu, { 'SGC400-1': kanon(nu, 6) })]); }
  // Bryggan stannar: /live står kvar som den var.
  const kvar = live(T0 + 2 * MIN, { 'SGC400-1': kanon(T0 + 2 * MIN, 6) });
  for (let i = 3; i < 20; i++) steg.push([T0 + i * MIN, kvar]);
  for (let i = 20; i < 22; i++) { const nu = T0 + i * MIN; steg.push([nu, live(nu, { 'SGC400-1': kanon(nu, 6) })]); }
  const r = korning(steg);
  assert.deepStrictEqual(r.alla.map(s => [s.titel, s.tyst]), [['Bryggan är tyst', false], ['Bryggan hörs igen', true]]);
  assert.strictEqual(r.alla[0].nu, T0 + 12 * MIN);
});

test('styrsystemet utan databas: ett larm, och kanonerna bedöms inte', () => {
  const steg = [];
  for (let i = 0; i < 3; i++) { const nu = T0 + i * MIN; steg.push([nu, live(nu, { 'SGC400-1': kanon(nu, 6) })]); }
  for (let i = 3; i < 10; i++) {
    const nu = T0 + i * MIN, l = live(nu, { 'SGC400-1': kanon(nu, 2) });
    l.meta.sqlOk = false; steg.push([nu, l]);
  }
  const r = korning(steg);
  assert.deepStrictEqual(r.alla.map(s => s.titel), ['Bryggan når inte styrsystemet']);
});

test('kvittering: "tar det" en gång, ingen påminnelse', () => {
  let aktiva = {}, minne = {}, skickat = [];
  for (let i = 0; i < 120; i++) {
    const nu = T0 + i * MIN;
    const r = bedom(live(nu, { 'SGC400-3': kanon(nu, i < 3 ? 6 : 1) }), aktiva, minne, nu);
    aktiva = r.aktiva; minne = r.minne; skickat.push(...r.skicka);
    if (i === 20) aktiva['enhet-SGC400-3'].kvitt = { uid: 'x', namn: 'Kristian', ts: nu };
  }
  assert.deepStrictEqual(skickat.map(s => s.text.split('.')[0]), ['Brunn 7', 'Kristian tar det']);
  assert.strictEqual(skickat[1].tyst, true);
});

test('okvitterat larm påminner en gång efter en timme', () => {
  let aktiva = {}, minne = {}, skickat = [];
  for (let i = 0; i < 200; i++) {
    const nu = T0 + i * MIN;
    const r = bedom(live(nu, { 'SGC400-3': kanon(nu, i < 3 ? 6 : 1) }), aktiva, minne, nu);
    aktiva = r.aktiva; minne = r.minne; skickat.push(...r.skicka);
  }
  assert.deepStrictEqual(skickat.map(s => s.titel), ['Kanon 5 står i fel', 'Fortfarande: Kanon 5 står i fel']);
});

test('ett stopp som står kvar glöms efter tolv timmar och larmar inte igen', () => {
  let aktiva = {}, minne = {}, skickat = [];
  const steg = 14 * 60;
  for (let i = 0; i < steg; i += 1) {
    const nu = T0 + i * MIN;
    const r = bedom(live(nu, { 'SGC400-3': kanon(nu, i < 3 ? 6 : 2) }), aktiva, minne, nu);
    aktiva = r.aktiva; minne = r.minne; skickat.push(...r.skicka);
  }
  assert.deepStrictEqual(aktiva, {});
  assert.strictEqual(skickat.length, 2);
  assert.ok(GRANS.glom >= 12 * 60 * MIN);
});

test('nytt larm i styrsystemet blir en notis, gamla och borttagna inte', () => {
  const gammalt = { id: 'SGC850_def_voie_pres_eau_1', maskin: 'Networked Snowgun', namn: '1 901', text: 'Fault water pressure channel' };
  const bort = { id: 'SGC300_def26_2', maskin: 'SGC300', namn: '0 2', text: 'general fault' };
  const nytt = { id: 'SGC400_def_5', maskin: 'Autonomous Snowgun', namn: '2 5 10', text: 'Fan mismatch fault' };
  const steg = [];
  for (let i = 0; i < 5; i++) { const nu = T0 + i * MIN; steg.push([nu, live(nu, {}, { larm: i < 3 ? [bort, gammalt] : [bort, gammalt, nytt] })]); }
  const r = korning(steg);
  assert.strictEqual(r.alla.length, 1);
  assert.strictEqual(r.alla[0].text, 'Autonomous Snowgun 2 5 10: Fan mismatch fault');
});

test('verklig /live från 26 november ger inget larm första gången', () => {
  const nu = Date.UTC(2026, 10, 26, 14, 52, 1);
  const l = {
    meta: { gssTid: '2026-11-26T15:52:00', sqlOk: true, ts: nu - 1000 },
    enheter: {
      'SGC300-1': { brunn: 6, flode: 6.1, senastHord: '2026-11-26T15:51:43', typ: 'S ACCESS 300' },
      'SGC300-2': { brunn: 7, flode: 0, senastHord: '2022-10-19T11:40:32', typ: 'S ACCESS 300' },
      'SGC400-3': { brunn: 10, flode: 0, k415: 5, senastHord: '2026-11-26T15:51:56' },
      'SGC400-4': { brunn: 7, flode: 0, k415: 11, senastHord: '2026-10-30T15:06:19' }
    },
    larm: [{ id: 'SGC300_def26_2' }, { id: 'SGC850_def_voie_pres_eau_1' }]
  };
  const r = bedom(l, {}, {}, nu);
  assert.deepStrictEqual(r.skicka, []);
  assert.deepStrictEqual(r.aktiva, {});
  assert.strictEqual(r.minne.enheter['SGC300-1'].kor, nu);
  assert.strictEqual(r.minne.enheter['SGC400-3'].kor, undefined);
});

test('K1: första larmet efter en larmfri stund ger en notis', () => {
  const nytt = { id: 'SGC400_def_5', maskin: 'Autonomous Snowgun', namn: '2 5 10', text: 'Fan mismatch fault' };
  const steg = [];
  for (let i = 0; i < 6; i++) { const nu = T0 + i * MIN; steg.push([nu, live(nu, {}, { larm: i < 3 ? [] : [nytt] })]); }
  const r = korning(steg);
  assert.deepStrictEqual(r.alla.map(s => [s.titel, s.nu]), [['Larm i styrsystemet', T0 + 3 * MIN]]);
});

test('K1: ett larm som går över och kommer tillbaka hörs igen, också när listan blev tom emellan', () => {
  const a = { id: 'SGC400_def_5', maskin: 'Autonomous Snowgun', namn: '2 5 10', text: 'Fan mismatch fault' };
  const steg = [];
  for (let i = 0; i < 9; i++) { const nu = T0 + i * MIN; steg.push([nu, live(nu, {}, { larm: (i < 3 || i >= 6) ? [a] : [] })]); }
  const r = korning(steg);
  // Första minuten är första körningen: larmet stod redan där, ingen notis.
  assert.deepStrictEqual(r.alla.map(s => s.nu), [T0 + 6 * MIN]);
});

test('K1: allra första körningen ger ingen notis för larm som redan står', () => {
  const a = { id: 'SGC850_def_voie_pres_eau_1', maskin: 'Networked Snowgun', namn: '1 901', text: 'Fault water pressure channel' };
  assert.deepStrictEqual(bedom(live(T0, {}, { larm: [a] }), {}, null, T0).skicka, []);
  assert.deepStrictEqual(bedom(live(T0, {}, { larm: [] }), {}, null, T0).skicka, []);
});

/* ---------- den dolda förekomsten (13 december 2026) ---------- */

// Raden som bryggan skriver den (läst ur /live/larm 13 december 2026).
const DOLT = { id: 'SGC850_def_voie_pres_eau_1', maskin: 'Networked Snowgun', namn: '1 901', sedan: '27/10/2024 09:49:09', text: 'Fault water pressure channel' };
const ADRESS2 = { id: 'SGC300_def26_2', maskin: 'SGC300', namn: '0 2', sedan: '27/10/2024 09:49:09', text: 'general fault' };
const medLarm = lista => lista.map((larm, i) => [T0 + i * MIN, live(T0 + i * MIN, {}, { larm })]);

test('dolt larm: den gamla förekomsten ger ingen notis, inte heller när den försvinner och kommer tillbaka', () => {
  // Står kvar, försvinner ur styrsystemets lista (tom lista, och ingen lista
  // alls) och kommer tillbaka med samma starttid, också med blanksteg runt.
  const r = korning(medLarm([[ADRESS2, DOLT], [ADRESS2, DOLT], [], [ADRESS2, DOLT], [ADRESS2], [ADRESS2, DOLT],
    [ADRESS2, Object.assign({}, DOLT, { sedan: ' 27/10/2024 09:49:09 ' })]]));
  assert.deepStrictEqual(r.alla, []);
  assert.deepStrictEqual(r.aktiva, {});
  // Den räknas inte som känd.
  assert.strictEqual(r.minne.larmKanda, undefined);
  assert.strictEqual(r.minne.larmSedd, true);
});

test('dolt larm: vaktens minne från före ändringen, där raden står som känd, ger ingen notis', () => {
  const minne = { larmSedd: true, larmKanda: ['SGC300_def26_2', 'SGC850_def_voie_pres_eau_1'] };
  const r = bedom(live(T0, {}, { larm: [ADRESS2, DOLT] }), {}, minne, T0);
  assert.deepStrictEqual(r.skicka, []);
  assert.deepStrictEqual(r.minne.larmKanda, []);
});

test('dolt larm: samma fel med en ny starttid hörs, och likaså ett annat fel från samma stund', () => {
  const nyTid = Object.assign({}, DOLT, { sedan: '14/12/2026 03:10:00' });
  const annat = Object.assign({}, DOLT, { id: 'SGC850_def_voie_pres_eau_2', namn: '2 902' });
  const r = korning(medLarm([[DOLT], [DOLT], [nyTid], [nyTid], [nyTid, annat], [DOLT, annat], [DOLT, annat, Object.assign({}, DOLT, { sedan: undefined })]]));
  assert.deepStrictEqual(r.alla.map(s => [s.nu - T0, s.titel, s.text]), [
    // Felet löser ut igen: ny starttid, samma id.
    [2 * MIN, 'Larm i styrsystemet', 'Networked Snowgun 1 901: Fault water pressure channel'],
    // Ett annat fel med den dolda radens starttid: tidpunkten är inte dold.
    [4 * MIN, 'Larm i styrsystemet', 'Networked Snowgun 2 902: Fault water pressure channel'],
    // Utan starttid i datan döljs ingenting.
    [6 * MIN, 'Larm i styrsystemet', 'Networked Snowgun 1 901: Fault water pressure channel']
  ]);
  assert.deepStrictEqual(DOLDA_LARM, [{ id: 'SGC850_def_voie_pres_eau_1', sedan: '27/10/2024 09:49:09' }]);
});

test('K1: ett minne från före rättningen (bara larmKanda) räknas som läst', () => {
  const a = { id: 'A1', maskin: 'M', namn: 'n', text: 't' }, b = { id: 'B2', maskin: 'M', namn: 'n', text: 'ny' };
  const r = bedom(live(T0, {}, { larm: [a, b] }), {}, { larmKanda: ['A1'] }, T0);
  assert.deepStrictEqual(r.skicka.map(s => s.text), ['M n: ny']);
});

test('styrsystemet står: ett larm efter tio minuter, kanonerna bedöms inte, tyst när det skriver igen', () => {
  const steg = [];
  // Kanonen kör. Sedan slutar styrsystemet skriva: bryggan läser samma rad om
  // och om igen, och åldern växer med en minut i minuten.
  for (let i = 0; i < 30; i++) {
    const nu = T0 + i * MIN, star = i >= 3 && i < 25;
    const l = live(nu, { 'SGC400-3': kanon(star ? T0 + 3 * MIN : nu, 6) });
    l.meta.gssAlder = star ? 20 + (i - 3) * 60 : 20;
    l.meta.gssTid = lok(nu - l.meta.gssAlder * 1000);
    steg.push([nu, l]);
  }
  const r = korning(steg);
  assert.deepStrictEqual(r.alla.map(s => [s.titel, s.tyst, (s.nu - T0) / MIN]),
    [['Styrsystemet står', false, 13], ['Styrsystemet skriver igen', true, 25]]);
  assert.match(r.alla[0].text, /inte skrivit nya värden sedan \d\d:\d\d/);
  assert.deepStrictEqual(r.aktiva, {});
});

test('styrsystemet står: en kanon som "stannar" i de gamla värdena larmar inte', () => {
  const steg = [];
  for (let i = 0; i < 20; i++) {
    const nu = T0 + i * MIN;
    const l = live(nu, { 'SGC400-3': kanon(nu, i < 3 ? 6 : 1) });
    l.meta.gssAlder = i < 3 ? 20 : 900 + i * 60;
    steg.push([nu, l]);
  }
  assert.deepStrictEqual(korning(steg).alla.map(s => s.titel), ['Styrsystemet står']);
});

test('styrsystemet står: utan bryggans mått (version 12) larmas inte, hur gammal gssTid än är', () => {
  const steg = [];
  for (let i = 0; i < 20; i++) {
    const nu = T0 + i * MIN, l = live(nu, {});
    l.meta.gssTid = lok(nu - 3 * 3600e3);
    steg.push([nu, l]);
  }
  assert.strictEqual(korning(steg).alla.length, 0);
});

test('styrsystemet står: når bryggan inte databasen gäller det larmet, och det här rörs inte', () => {
  const nu = T0, l = live(nu, {});
  l.meta.sqlOk = false; l.meta.gssAlder = 5000;
  const r = bedom(l, { gss: { typ: 'gss', titel: 'Styrsystemet står', text: 'x', sedan: nu - 5 * MIN, skickad: nu - 5 * MIN } }, { larmSedd: true }, nu);
  assert.ok(r.aktiva.gss, 'larmet står kvar');
  assert.ok(!r.skicka.some(s => s.titel === 'Styrsystemet skriver igen'));
});
