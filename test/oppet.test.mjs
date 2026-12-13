// Prov av räkningen för öppettider och stängningar (functions/oppet.js).
//   node --test test/oppet.test.mjs
// Räkningen är beslutad i förslag 9 (docs/forslag-oppettider.md). Proven här
// håller den riktiga räkningen lika med skissen som Kristian godkände, och
// kontrollerar det skissen inte behövde: svensk tid oavsett var datorn står,
// bytet mellan sommartid och vintertid, och trasiga värden ur databasen.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const rot = new URL('../', import.meta.url);
const las = p => fs.readFileSync(new URL(p, rot), 'utf8');
const O = createRequire(import.meta.url)('../functions/oppet.js');

// Svensk vintertid är UTC+1 och sommartid UTC+2. Tiderna skrivs som de står på väggen i Sverige.
const vinter = (dag, tim, min = 0, man = 11, ar = 2026) => Date.UTC(ar, man, dag, tim - 1, min);
const sommar = (ar, man, dag, tim, min = 0) => Date.UTC(ar, man - 1, dag, tim - 2, min);
const d = vinter;
const rad = (L, t) => { const s = O.status(L, t); return [s.klass, s.rubrik, s.text]; };
const lika = (a, b) => assert.deepEqual(Array.from(a), b);

// Skissens exempel, som det skulle ligga i databasen.
const exempel = () => ({
  ord: { fran: 360, till: 1320, t: 1 },
  stangning: {
    s1: { orsak: 'even', omf: 'hela', fran: d(6, 9), till: d(6, 13), t: 1 },
    s2: { orsak: 'sno', omf: 'hela', fran: d(12, 20), till: d(15, 6), t: 1 },
    s3: { orsak: 'even', omf: 'delar', fran: d(19, 10), till: d(19, 14), rad: 'Följ skyltarna vid starten.', t: 1 },
  },
});

test('öppettider: raden i skissens lägen, ord för ord', () => {
  const o = exempel(); let L = O.ur(o);
  lika(rad(L, d(12, 14)), ['snart', 'Stänger 20 i kväll – snöproduktion', 'Öppnar igen tisdag 06:00.']);
  lika(rad(L, d(12, 19, 15)), ['snart', 'Stänger 20 i kväll – snöproduktion', '45 minuter kvar. Öppnar igen tisdag 06:00.']);
  lika(rad(L, d(12, 21)), ['stangt', 'Stängt – öppnar tisdag 06', 'Snöproduktion pågår.']);
  lika(rad(L, d(14, 12)), ['stangt', 'Stängt – öppnar i morgon 06', 'Snöproduktion pågår.']);
  lika(rad(L, d(15, 5)), ['stangt', 'Stängt – öppnar 06', 'Snöproduktion pågår.']);
  const forvarning = 'Delar av spåret stängda för ett evenemang från lördag 10:00. Hela spåret öppet igen lördag 14:00.';
  lika(rad(L, d(15, 6, 30)), ['oppet', 'Öppet till 22', forvarning]);
  lika(rad(L, d(15, 23)), ['natt', 'Stängt för natten – öppnar 06', forvarning]);
  // Delar stängda: spåret står som öppet, och den egna raden följer med.
  lika(rad(L, d(19, 11)), ['delvis', 'Delvis öppet till 22', 'Delar av spåret stängda för ett evenemang. Hela spåret öppet igen lördag 14:00.']);
  assert.equal(O.status(L, d(19, 11)).rad, 'Följ skyltarna vid starten.');
  assert.equal(O.status(L, d(19, 11)).oppet, true);
  lika(rad(L, d(19, 14)), ['oppet', 'Öppet till 22', '']);
  // Förvarningen kommer högst sju dygn i förväg (Kristian: raden förvarnar fortfarande).
  lika(rad(L, d(5, 21)), ['oppet', 'Öppet till 22', 'Stängt för ett evenemang från söndag 09:00. Öppnar söndag 13:00.']);
  lika(rad(L, d(11, 12)), ['oppet', 'Öppet till 22', 'Stängt för snöproduktion från lördag 20:00. Öppnar tisdag 06:00.']);
  o.stangning.s9 = { orsak: 'even', omf: 'hela', fran: d(30, 9), till: d(30, 13), t: 1 }; L = O.ur(o);
  lika(rad(L, d(21, 12)), ['oppet', 'Öppet till 22', '']);
  lika(rad(L, d(23, 9)), ['oppet', 'Öppet till 22', 'Stängt för ett evenemang från onsdag 30/12 09:00. Öppnar onsdag 30/12 13:00.']);
  // Säsongen är slut: en egen anledning utan öppningstid, som går före andra stängningar.
  o.stangning.s4 = { orsak: 'brist', omf: 'hela', fran: d(20, 8), t: 1 };
  o.stangning.s5 = { orsak: 'sasong', omf: 'hela', fran: d(24, 20), t: 1 }; L = O.ur(o);
  lika(rad(L, d(20, 6, 30)), ['snart', 'Stänger 08 i dag – snöbrist', 'Det är inte bestämt när spåret öppnar igen.']);
  lika(rad(L, d(22, 12)), ['stangt', 'Stängt tills vidare', 'Det är för lite snö i spåret. Vi säger till här när spåret öppnar igen.']);
  lika(rad(L, d(25, 12)), ['sasong', 'Stängt för säsongen', 'Vi säger till här när spåret öppnar igen.']);
  assert.equal(O.mening(L, L.stang.find(s => s.orsak === 'sasong'), d(23, 12)), 'Säsongen slutar torsdag 20:00.');
  assert.equal(O.mening(L, L.stang.find(s => s.orsak === 'sasong'), d(25, 12)), 'Säsongen är slut.');
  assert.equal(O.aktiv(L, d(25, 12)).orsak, 'sasong');
  // Ändrade ordinarie tider slår igenom.
  const o2 = exempel(); o2.ord = { fran: 420, till: 1290, t: 1 }; const L2 = O.ur(o2);
  lika(rad(L2, d(16, 12)), ['oppet', 'Öppet till 21:30', 'Delar av spåret stängda för ett evenemang från lördag 10:00. Hela spåret öppet igen lördag 14:00.']);
  assert.equal(O.ordText(L2), '07–21:30');
  lika(rad(L2, d(16, 6, 30)), ['natt', 'Stängt för natten – öppnar 07', 'Delar av spåret stängda för ett evenemang från lördag 10:00. Hela spåret öppet igen lördag 14:00.']);
});

// Skissen räknar med datorns egen klocka, den riktiga räkningen i svensk tid.
// Står datorn i Sverige ska de ge samma rad varje stund. Provet går igenom
// tre veckor i steg om tjugo minuter, med skissens exempel och med fler
// stängningar och andra ordinarie tider.
test('öppettider: den riktiga räkningen ger samma rad som skissen Kristian godkände', t => {
  if (new Date(2026, 11, 12, 14).getTime() !== d(12, 14) || new Date(2026, 5, 1, 12).getTime() !== sommar(2026, 6, 1, 12))
    return t.skip('datorn står inte i svensk tid, och skissen räknar med datorns klocka');
  const skript = las('forslag/oppettider.html').match(/<script>([\s\S]*?)<\/script>/)[1];
  const kod = skript.slice(0, skript.indexOf('/* ---------- Läge i skissen'));
  assert.ok(kod.length > 2000 && kod.length < skript.length, 'provet hittar inte räkningen i skissen');
  const ny = () => vm.runInNewContext(kod + '\n;({ rad: t => { nu = t; const st = status(t); return [st.klass, st.rubrik, st.text, st.rad]; }, stang: x => { STANG.push(x); },' +
    ' ord: (a, b) => { ORD = { fran: a, till: b }; }, alla: () => STANG, oppet: t => ordOppet(t) && !stangdAv(t), text: (i, t) => { nu = t; return mening(STANG[i], t); }, spann: i => spann(STANG[i]) })', {});
  const tillDb = (S, ord) => ({ ord: Object.assign({ t: 1 }, ord), stangning: Object.fromEntries(Array.from(S).map((s, i) => ['s' + String(i).padStart(2, '0'),
    Object.assign({ orsak: s.orsak, omf: s.omf || 'hela', fran: s.fran, t: 1 }, s.till == null ? {} : { till: s.till }, s.rad ? { rad: s.rad } : {})])) });
  const jamfor = (s, ord, vad) => {
    const L = O.ur(tillDb(s.alla(), ord)); let n = 0;
    for (let x = d(4, 0); x < d(29, 0); x += 20 * 60e3) {
      const st = O.status(L, x);
      assert.deepEqual([st.klass, st.rubrik, st.text, st.rad], Array.from(s.rad(x)), vad + ', ' + new Date(x).toString());
      assert.equal(O.oppetVid(L, x), s.oppet(x), vad + ', öppet eller inte, ' + new Date(x).toString());
      n++;
    }
    for (let i = 0; i < L.stang.length; i++) {
      assert.equal(O.spann(L.stang[i]), s.spann(i), vad + ', tiden för stängning ' + i);
      for (const x of [L.stang[i].fran - 3 * 86400e3, L.stang[i].fran + 60e3]) assert.equal(O.mening(L, L.stang[i], x), s.text(i, x), vad + ', appens text för stängning ' + i);
    }
    return n;
  };
  const a = ny();
  assert.equal(jamfor(a, { fran: 360, till: 1320 }, 'skissens exempel'), 25 * 72);
  // Fler stängningar, inlagda i tidsordning som appen sparar dem: delar över natten, en som slutar mitt i natten,
  // en utan öppningstid, och säsongens slut. Och andra ordinarie tider.
  const b = ny(), dd = (dag, tim) => new Date(2026, 11, dag, tim).getTime();
  b.stang({ id: 89, orsak: 'sno', omf: 'delar', fran: dd(15, 12), till: dd(16, 12), rad: '', notis: true });
  b.stang({ id: 90, orsak: 'even', omf: 'hela', fran: dd(17, 9), till: dd(18, 3), rad: 'Parkeringen är öppen.', notis: true });
  b.stang({ id: 92, orsak: 'pist', omf: 'hela', fran: dd(18, 21), till: dd(18, 23), rad: '', notis: true });
  b.stang({ id: 91, orsak: 'brist', omf: 'hela', fran: dd(21, 8), till: null, rad: '', notis: true });
  b.stang({ id: 87, orsak: 'sasong', omf: 'hela', fran: dd(24, 20), till: null, rad: 'Tack för i år!', notis: true });
  // Skissens lista står i den ordning stängningarna lades in; den riktiga sorteras efter starttid. Samma ordning här.
  const S = Array.from(b.alla()).sort((x, y) => x.fran - y.fran), c = ny();
  c.alla().length = 0; for (const s of S) c.stang(s);
  jamfor(c, { fran: 360, till: 1320 }, 'fler stängningar');
  c.ord(7 * 60, 21 * 60 + 30);
  jamfor(c, { fran: 420, till: 1290 }, 'andra ordinarie tider');
});

test('öppettider: allt räknas i svensk tid, också över bytet mellan sommartid och vintertid', () => {
  const L = O.ur(null);
  // Klockan i Sverige, vinter och sommar.
  assert.deepEqual([O.sv(vinter(12, 14)).min, O.sv(vinter(12, 14)).vd, O.sv(vinter(12, 14)).dag, O.sv(vinter(12, 14)).man], [840, 6, 12, 12]);
  assert.deepEqual([O.sv(sommar(2027, 6, 21, 23, 59)).min, O.sv(sommar(2027, 6, 21, 23, 59)).vd], [1439, 1]);
  assert.equal(O.sv(Date.UTC(2026, 11, 31, 23, 30)).dag, 1, 'halv tolv UTC på nyårsafton är redan nyårsdagen i Sverige');
  // Öppningen klockan 06 är 05 UTC på vintern och 04 UTC på sommaren, också dygnet då klockan ställs om.
  const dygn = (ar, man, dag) => Date.UTC(ar, man - 1, dag) / 86400e3;
  assert.equal(O.svTid(dygn(2027, 3, 27), 360), Date.UTC(2027, 2, 27, 5));
  assert.equal(O.svTid(dygn(2027, 3, 28), 360), Date.UTC(2027, 2, 28, 4), 'söndagen då sommartiden börjar');
  assert.equal(O.svTid(dygn(2027, 3, 28), 0), Date.UTC(2027, 2, 27, 23), 'midnatt före omställningen är fortfarande vintertid');
  assert.equal(O.svTid(dygn(2027, 10, 30), 1320), Date.UTC(2027, 9, 30, 20));
  assert.equal(O.svTid(dygn(2027, 10, 31), 360), Date.UTC(2027, 9, 31, 5), 'söndagen då vintertiden börjar');
  assert.equal(O.svTid(dygn(2027, 10, 31), 1320), Date.UTC(2027, 9, 31, 21));
  // Natten då klockan ställs fram: stängt för natten, och öppnar 06 sommartid.
  const natt = Date.UTC(2027, 2, 28, 0, 30);   // 01:30 svensk tid
  lika(rad(L, natt), ['natt', 'Stängt för natten – öppnar 06', '']);
  assert.equal(O.nastaOppning(L, natt), Date.UTC(2027, 2, 28, 4));
  assert.equal(O.nastaStangning(L, Date.UTC(2027, 2, 28, 10)).t, Date.UTC(2027, 2, 28, 20), 'stänger 22 sommartid');
  // En stängning över omställningen: texten säger rätt dag och klockslag.
  const o = { stangning: { a: { orsak: 'sno', omf: 'hela', fran: sommar(2027, 10, 30, 20), till: Date.UTC(2027, 10, 1, 5), t: 1 } } }, L2 = O.ur(o);
  assert.equal(O.mening(L2, L2.stang[0], sommar(2027, 10, 29, 12)), 'Stängt för snöproduktion från lördag 20:00. Öppnar måndag 06:00.');
  lika(rad(L2, Date.UTC(2027, 9, 31, 11)), ['stangt', 'Stängt – öppnar i morgon 06', 'Snöproduktion pågår.']);
  // Räkningen får aldrig fråga datorn vad klockan är där den står: en gäst utomlands ska se samma rad.
  const kod = las('functions/oppet.js');
  assert.doesNotMatch(kod.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, ''), /\.get(Hours|Minutes|Date|Day|Month|FullYear|TimezoneOffset)\(|\.set(Hours|Date|Minutes)\(|new Date\(\d|toLocale/);
  assert.match(kod, /timeZone: 'Europe\/Stockholm'/);
});

test('öppettider: utan inställning gäller 06–22, och trasiga värden blir aldrig en stängning', () => {
  for (const o of [null, undefined, {}, { ord: null }, { ord: { fran: 1320, till: 360 } }, { ord: { fran: '06', till: 1320 } }, { ord: { fran: 360.5, till: 1320 } }, { ord: { fran: 0, till: 1441 } }, { stangning: 'stängt' }]) {
    const L = O.ur(o);
    assert.deepEqual(L.ord, { fran: 360, till: 1320 }); assert.equal(L.satt, false); assert.deepEqual(L.stang, []);
    lika(rad(L, d(12, 14)), ['oppet', 'Öppet till 22', '']);
  }
  assert.equal(O.ur({ ord: { fran: 0, till: 1440, t: 1 } }).satt, true);
  // Stänger spåret vid midnatt står det 24, inte 00, och är det öppet dygnet runt står ingen tid.
  lika(rad(O.ur({ ord: { fran: 360, till: 1440, t: 1 } }), d(12, 23)), ['oppet', 'Öppet till 24', '']);
  lika(rad(O.ur({ ord: { fran: 360, till: 1440, t: 1 } }), d(12, 3)), ['natt', 'Stängt för natten – öppnar 06', '']);
  lika(rad(O.ur({ ord: { fran: 0, till: 1440, t: 1 } }), d(12, 3)), ['oppet', 'Öppet dygnet runt', '']);
  assert.equal(O.nastaOppning(O.ur({ ord: { fran: 0, till: 1440, t: 1 } }), d(12, 3)), d(12, 3));
  const L = O.ur({ stangning: {
    ok: { orsak: 'sno', omf: 'hela', fran: d(12, 20), till: d(15, 6), rad: '  Vi ses på tisdag.  ', notis: false, t: 1 },
    okand: { orsak: 'fest', omf: 'hela', fran: d(12, 20), t: 1 }, proto: { orsak: 'constructor', omf: 'hela', fran: d(12, 20), t: 1 },
    utanStart: { orsak: 'sno', omf: 'hela', t: 1 }, textStart: { orsak: 'sno', omf: 'hela', fran: 'lördag', t: 1 },
    bakvand: { orsak: 'sno', omf: 'hela', fran: d(13, 20), till: d(13, 8), t: 1 }, textSlut: { orsak: 'sno', omf: 'hela', fran: d(13, 20), till: 'tisdag', t: 1 },
    text: 'stängt', tom: null,
    pistDelar: { orsak: 'pist', omf: 'delar', fran: d(20, 21), till: d(20, 23), t: 1 }, lang: { orsak: 'annat', omf: 'delar', fran: d(21, 10), till: d(21, 12), rad: 'x'.repeat(300), t: 1 },
  } });
  assert.deepEqual(L.stang.map(s => s.id), ['ok', 'pistDelar', 'lang']);
  assert.deepEqual([L.stang[0].rad, L.stang[0].notis, L.stang[0].till], ['Vi ses på tisdag.', false, d(15, 6)]);
  assert.equal(L.stang[1].omf, 'hela', 'pistning gäller alltid hela spåret');
  assert.equal(L.stang[2].rad.length, O.RAD_MAX);
  assert.equal(L.stang[2].notis, true);
  // Ingenting om vem som stängde följer med, vad som än står i databasen.
  const med = O.ur({ stangning: { a: { orsak: 'sno', omf: 'hela', fran: d(12, 20), uid: 'uid-admin', namn: 'Kalle', t: 1 } } }).stang[0];
  assert.deepEqual(Object.keys(med).sort(), ['fran', 'id', 'notis', 'omf', 'orsak', 'rad', 'till']);
});

test('öppettider: krockar, och anledningarna som i reglerna', () => {
  const L = O.ur(exempel()), nu = d(12, 14);
  const k = (x = {}) => Object.assign({ id: 'ny', orsak: 'sno', omf: 'hela', fran: d(16, 8), till: d(16, 12) }, x);
  assert.equal(O.krock(L, k(), nu), false);
  assert.equal(O.krock(L, k({ fran: d(14, 8), till: d(14, 12) }), nu), true, 'mitt i snöproduktionen');
  assert.equal(O.krock(L, k({ fran: d(16, 8), till: null }), nu), true, 'utan öppningstid, över lördagens evenemang');
  assert.equal(O.krock(L, k({ fran: d(6, 10), till: d(6, 12) }), nu), false, 'en stängning som redan är över räknas inte');
  assert.equal(O.krock(L, k({ id: 's2', fran: d(12, 20), till: d(16, 6) }), nu), false, 'att förlänga sin egen stängning är ingen krock');
  assert.equal(O.krock(L, k({ orsak: 'sasong', fran: d(14, 8), till: null }), nu), false, 'säsongens slut går före det som är inlagt');
  // Anledningarna är desamma som reglerna släpper igenom, och pistning och säsongens slut gäller bara hela spåret.
  const regler = JSON.parse(las('firebase/database.rules.json')).rules.publikt.oppet.stangning.$id;
  assert.deepEqual(regler.orsak['.validate'].match(/\^\(([a-z|]+)\)\$/)[1].split('|').sort(), Object.keys(O.ORSAKER).sort());
  assert.deepEqual(regler['.validate'].match(/matches\(\/\^\(([a-z|]+)\)\$\/\)\)$/)[1].split('|').sort(), Object.keys(O.ORSAKER).filter(x => O.ORSAKER[x].baraHela).sort());
  assert.equal(+regler.rad['.validate'].match(/length <= (\d+)/)[1], O.RAD_MAX);
});

/* Räkningen står på flera ställen, eftersom appen är en fil utan bygge och
   funktionerna inte kan läsa ur den. Kopiorna ska vara lika, tecken för
   tecken: annars säger Snökoll en sak och Spårkartan en annan. Ändra i
   functions/oppet.js och kopiera därifrån. */
test('öppettider: räkningen i appen är samma som i functions/oppet.js, tecken för tecken', () => {
  const lf = s => s.replace(/\r\n/g, '\n');
  const kalla = lf(las('functions/oppet.js')), a = kalla.indexOf('const Oppettid = (() => {'), b = kalla.indexOf('\n})();', a);
  assert.ok(a > 0 && b > a, 'provet hittar inte räkningen i functions/oppet.js');
  const rakning = kalla.slice(a, b + '\n})();'.length);
  assert.ok(rakning.length > 8000 && /function status\(L, t\)/.test(rakning));
  const MONSTER = /\/\* RAKNINGEN-BORJAR \*\/\n([\s\S]*?)\n\/\* RAKNINGEN-SLUTAR \*\//;
  const KOPIOR = { 'app/index.html': MONSTER, 'publik/oppet.js': MONSTER };   // Snökoll och Spårkartan
  for (const [fil, monster] of Object.entries(KOPIOR)) {
    const m = monster.exec(lf(las(fil)));
    assert.ok(m, fil + ': hittar inte kopian av räkningen');
    assert.equal(m[1], rakning, fil + ': kopian av räkningen skiljer sig från functions/oppet.js');
    assert.equal(lf(las(fil)).split('const Oppettid = (() => {').length, 2, fil + ': räkningen står mer än en gång');
  }
  // Kopian i appen räknar likadant också när den körs där: samma rad som originalet, i skissens lägen.
  const app = {}; vm.createContext(app);
  vm.runInContext(KOPIOR['app/index.html'].exec(lf(las('app/index.html')))[1] + '\nthis.O = Oppettid;', app);
  const L = O.ur(exempel()), L2 = app.O.ur(exempel());
  for (let t = d(4, 0); t < d(22, 0); t += 3600e3) assert.deepEqual(JSON.parse(JSON.stringify(app.O.status(L2, t))), O.status(L, t));
});
