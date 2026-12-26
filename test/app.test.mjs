/* Prov av appen (app/index.html) utan webbläsare. Körs från repots rot:

     node --test test/app.test.mjs

   Se test/app-ram.mjs för hur appen laddas. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { laddaApp, appKod, appHtml, onclick, korOnclick, avkoda } from './app-ram.mjs';

const NU = Date.now();
// Styrsystemets klocka: lokal tid utan zon, som bryggan skickar den.
const lok = ms => { const d = new Date(ms), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };
// Ett nuläge som bryggan skriver det, med en kanon som kör vid brunn 7.
export function live(nu = NU, extra = {}) {
  return Object.assign({
    meta: { ts: nu - 20000, gssTid: lok(nu - 20000), sqlOk: true },
    enheter: {
      'SGC400-3': { typ: 'SUFAG PEAK', senastHord: lok(nu - 30000), t: -5.1, rh: 80, tw: -6.2, flode: 8.3, flodeTeori: 9, tryck: 21, tryckBor: 22, brunn: 7, k415: 6, bitar: '453:0,1,11' }
    },
    pump: { dep11: { tryckUt: 1.2 }, dep12: { tryckIn: 1.1, tryckUt: 24.5, k125: 20, vattenTemp: 1.4 } },
    vader: { t: -4, rh: 85, tw: -5 },
    larm: []
  }, extra);
}

/* ---------- S2: data i onclick ---------- */

const ELAKA = ["x');alert(1);('", "a'b", 'a"b', 'a\\', "\\');alert(1);//", '</script><script>alert(1)</script>', "o'brien@example,com", '&#39;);alert(1);(&#39;', 'rad\u2028bryt'];

test('S2: jsArg ger alltid tillbaka exakt samma värde och kör ingenting', () => {
  const app = laddaApp();
  for (const s of ELAKA) {
    const html = `<a onclick="f(${app.kor('jsArg')(s)})">`;
    const [kod] = onclick(html);
    assert.ok(kod, 'attributet gick sönder för ' + s);
    const r = korOnclick(kod, ['f']);
    assert.deepEqual(r.intrang, [], 'kod kördes för ' + s);
    assert.deepEqual(r.anrop, [['f', s]], 'fel värde kom fram för ' + s);
  }
});

test('S2: det gamla sättet, esc() inom citattecken, går att bryta sig ur', () => {
  // Visar att provet ovan faktiskt hittar felet: så här såg raden ut förut.
  const app = laddaApp();
  const [kod] = onclick(`<tr onclick="mtRedigera('${app.kor('esc')(ELAKA[0])}')">`);
  const r = korOnclick(kod, ['mtRedigera']);
  assert.deepEqual(r.intrang, [['alert', 1]]);
});

test('S2: ingen onclick i appen sätter in data med esc() inom citattecken', () => {
  const kvar = appKod.split('\n').map((rad, i) => [i + 1, rad]).filter(([, rad]) => /on\w+="[^"]*'\$\{esc\(/.test(rad));
  assert.deepEqual(kvar.map(([n]) => n), [], 'använd jsArg på de här raderna i skriptet');
});

test('S2: dammloggen visar inte rader med otillåten nyckel, och de räknas inte', () => {
  const app = laddaApp();
  app.ctx.dammMe = () => ({ uid: 'uid-admin', namn: 'Admin' });
  app.kor('setAdmin(true,"admin@example,com")');
  const rad = (m3, ts) => ({ ts, m3, typ: 'avl', uid: 'uid-annan', namn: 'Annan' });
  app.kor('applyDamm')({
    avlas: { '-Obra_1': rad(100, NU - 7200e3), [ELAKA[0]]: rad(999999, NU - 3600e3), '-Obra_2': rad(110, NU - 1800e3) },
    kalib: { [ELAKA[0]]: { ts: NU - 3600e3, cm: 5, punkt: 'SN', uid: 'uid-annan', namn: 'Annan' } }
  });
  assert.deepEqual(app.varde('avlasList().map(a=>a.id)'), ['-Obra_1', '-Obra_2']);
  assert.equal(app.kor('kalibList().length'), 0);
  for (const flik of ['avl', 'pass', 'mb']) {
    app.kor(`loggFlik=${JSON.stringify(flik)}`);
    const html = app.visa('dam');
    assert.doesNotMatch(html, /alert/, 'fliken ' + flik);
    for (const kod of onclick(html)) assert.deepEqual(korOnclick(kod, ['mtRedigera', 'mbRedigera', 'go', 'render', 'damCalib', 'mtSpara', 'mtTaBort', 'mtAvbryt', 'loggExcel', 'kalibTaBort', 'mbAvbryt', 'fragaSvar']).intrang.filter(x => x[0] !== 'fel'), []);
  }
  app.kor("loggFlik='avl'");
  const koder = onclick(app.visa('dam')).filter(k => k.startsWith('mtRedigera'));
  assert.deepEqual(koder.map(k => korOnclick(k, ['mtRedigera']).anrop[0]), [['mtRedigera', '-Obra_2'], ['mtRedigera', '-Obra_1']]);
  assert.deepEqual(app.fel, []);
});

test('S2: ett id-fält inne i raden kan inte ta nyckelns plats', () => {
  const app = laddaApp();
  app.kor('applyDamm')({ avlas: { '-Obra_1': { ts: NU - 1000, m3: 5, typ: 'avl', uid: 'u', namn: 'n', id: ELAKA[0] } } });
  assert.deepEqual(app.varde('avlasList().map(a=>a.id)'), ['-Obra_1']);
});

test('S2: medlemslistan tål en adress med apostrof', () => {
  const app = laddaApp();
  app.kor('setAdmin(true,"admin@example,com")');
  app.kor('applyMembers')({ 'admin@example,com': { role: 'admin', name: 'Admin' }, "o'brien@example,com": { role: 'viewer', name: "O'Brien" } });
  const koder = onclick(app.visa('members')).filter(k => k.startsWith('memAsk'));
  assert.equal(koder.length, 2);
  for (const k of koder) {
    const r = korOnclick(k, ['memAsk']);
    assert.deepEqual(r.intrang, []);
    assert.equal(r.anrop[0][2], "o'brien@example,com");
  }
  assert.deepEqual(app.fel, []);
});

test('S2: enhetskort, larm och historik går att trycka på och kör inget annat', () => {
  const app = laddaApp();
  app.kor('applyLive')(live(NU, { larm: [{ id: "SGC400_1_3');alert(1);('", maskin: 'SGC400', namn: '3', text: 'Fault', sedan: '2026-11-28 10:00' }] }));
  for (const vy of ['overview', 'cannons', 'water', 'alarms']) {
    const html = app.visa(vy);
    for (const kod of onclick(html)) {
      const r = korOnclick(kod, ['openUnit', 'openHist', 'ackOne', 'ackAll', 'go', 'setHistRange', 'notisKlick']);
      assert.deepEqual(r.intrang, [], vy + ': ' + kod);
    }
  }
  const ack = onclick(app.visa('alarms')).filter(k => k.startsWith('ackOne'));
  assert.deepEqual(korOnclick(ack[0], ['ackOne']).anrop, [['ackOne', "SGC400_1_3');alert(1);('"]]);
  assert.deepEqual(app.fel, []);
});

/* ---------- K3: gamla värden får aldrig se live ut ---------- */

// En app med ställbar klocka. fram(min) flyttar klockan framåt.
function medKlocka(start = Date.UTC(2026, 10, 28, 11, 0, 0), val = {}) {
  let t = start;
  const app = laddaApp(Object.assign({ nu: () => t }, val));
  return Object.assign(app, { nu: () => t, fram: min => { t += min * 60000; } });
}
// Svensk tid utan zon, som styrsystemet stämplar.
const sv = ms => new Date(ms).toLocaleString('sv-SE', { timeZone: 'Europe/Stockholm' }).replace(' ', 'T');
function liveVid(nu, meta = {}, enhet = {}) {
  const l = live(nu);
  l.meta = Object.assign({ ts: nu - 20000, gssTid: sv(nu - 25000), sqlOk: true }, meta);
  Object.assign(l.enheter['SGC400-3'], { senastHord: sv(nu - 30000) }, enhet);
  return l;
}
const korChip = /class="chip s-run"[^>]*><span class="d"><\/span>Kör</;
const gammaltKort = /class="card unit old"/;
const utanNat = fel => fel.filter(f => !/inget nät i provet/.test(f));

test('K3: färska värden visas som live', () => {
  const app = medKlocka();
  app.kor('applyLive')(liveVid(app.nu()));
  const html = app.visa('overview');
  assert.equal(app.kor('dataLage()'), 'ok');
  assert.match(html, /class="live" id="liveChip"/);
  assert.match(html, korChip);
  assert.doesNotMatch(html, gammaltKort);
  assert.match(html, /1 kör just nu/);
  assert.deepEqual(utanNat(app.fel), []);
});

test('K3: bryggan tystnar — vyn ritas om av timern och "Kör" försvinner', () => {
  const app = medKlocka();
  app.kor('applyLive')(liveVid(app.nu()));
  app.visa('overview');
  app.fram(5);
  // Ingen ny data har kommit. Utan timern står den gamla vyn kvar.
  assert.match(app.main(), korChip, 'vyn är inte omritad än');
  assert.ok(app.intervall.some(i => i.ms === 30000), 'appen har en timer på 30 s');
  const html = app.tick();
  assert.equal(app.kor('dataLage()'), 'brygga');
  assert.doesNotMatch(html, korChip);
  assert.match(html, gammaltKort);
  assert.match(html, /class="live stale" id="liveChip"[^>]*>⚠ Gammal data/);
  assert.match(html, /för 5 min sedan/);
  assert.doesNotMatch(html, /kör just nu/);
  assert.deepEqual(utanNat(app.fel), []);
});

test('K3: åldern på ett gammalt kort räknas upp av timern', () => {
  const app = medKlocka();
  app.kor('applyLive')(liveVid(app.nu()));
  app.visa('overview');
  app.fram(10); assert.match(app.tick(), /för 10 min sedan/);
  app.fram(25); assert.match(app.tick(), /för 35 min sedan/);
});

test('K3: styrsystemet står (bryggan går) — korten blir gamla och larmlistan säger det', () => {
  for (const medAlder of [true, false]) {
    const app = medKlocka(), nu = app.nu();
    // Bryggan hördes nyss, men styrsystemets senaste värde är 400 s gammalt
    // enligt bryggan (version 13), eller 20 minuter enligt klockorna (version 12).
    const l = medAlder ? liveVid(nu, { gssAlder: 400 })
      : liveVid(nu, { gssTid: sv(nu - 20 * 60000) }, { senastHord: sv(nu - 20 * 60000 - 5000) });
    app.kor('applyLive')(l);
    const html = app.visa('overview');
    assert.equal(app.kor('dataLage()'), 'gss', 'gssAlder ' + medAlder);
    assert.doesNotMatch(html, korChip);
    assert.match(html, gammaltKort);
    assert.match(html, /⚠ Styrsystemet står/);
    assert.doesNotMatch(html, /class="live" id="liveChip"/);
    assert.match(app.visa('alarms'), /Styrsystemet skriver inga nya värden/);
    assert.deepEqual(utanNat(app.fel), []);
  }
});

test('K3: gränsen för styrsystemets ålder', () => {
  const lage = meta => { const app = medKlocka(); app.kor('applyLive')(liveVid(app.nu(), typeof meta === 'function' ? meta(app.nu()) : meta)); return app.kor('dataLage()'); };
  // Med bryggans egen ålder (version 13): fem minuter.
  assert.equal(lage({ gssAlder: 20 }), 'ok');
  assert.equal(lage({ gssAlder: 290 }), 'ok');
  assert.equal(lage({ gssAlder: 310 }), 'gss');
  // Bryggans ålder går före klockorna: en styrdator vars klocka går en timme fel ger inget falskt besked.
  assert.equal(lage(nu => ({ gssAlder: 20, gssTid: sv(nu - 3600e3) })), 'ok');
  // Utan den (version 12): klockorna jämförs, och gränsen är tio minuter.
  assert.equal(lage(nu => ({ gssTid: sv(nu - 7 * 60000) })), 'ok');
  assert.equal(lage(nu => ({ gssTid: sv(nu - 11 * 60000) })), 'gss');
  // Ingen tid alls från styrsystemet: går inte att avgöra, och räknas inte som gammalt.
  assert.equal(lage({ gssTid: '' }), 'ok');
});

test('K3: styrsystemets tid jämförs som svensk tid, sommar och vinter', () => {
  const app = laddaApp();
  const naiv = app.kor('sthlmNaiv'), las = app.kor('naivMs');
  assert.equal(naiv(Date.UTC(2026, 10, 28, 11, 0, 0)), las('2026-11-28T12:00:00'));   // vintertid, +1
  assert.equal(naiv(Date.UTC(2026, 6, 1, 10, 0, 0)), las('2026-07-01T12:00:00'));     // sommartid, +2
  assert.equal(las('2026-11-28 12:00'), las('2026-11-28T12:00:00'));
  assert.equal(las('skräp'), null);
});

test('K3: bryggan når inte databasen — korten blir gamla, med tiden för de sista värdena', () => {
  const app = medKlocka(), nu = app.nu();
  app.kor('applyLive')(liveVid(nu, { sqlOk: false, gssTid: sv(nu - 40 * 60000), gssAlder: 20 }));
  const html = app.visa('overview');
  assert.equal(app.kor('dataLage()'), 'sql');
  assert.doesNotMatch(html, korChip);
  assert.match(html, gammaltKort);
  assert.match(html, /⚠ Databasen svarar inte/);
  // gssAlder står kvar från senaste lyckade läsningen och får inte användas.
  assert.ok(Math.abs(app.kor('dataTid()') - (nu - 40 * 60000)) < 2000);
  assert.match(html, /för 40 min sedan/);
});

test('K3: dammens uttag är okänt när värdena är gamla, inte "det senaste"', () => {
  const app = medKlocka(), nu = app.nu();
  app.kor('applyLive')(liveVid(nu));
  app.kor('applyVattenTimme')({ '2026112810': 12.5 });
  app.kor('applyDamm')({ kalib: { '-Okal1': { ts: nu - 5 * 3600e3, cm: 100, punkt: 'SN', uid: 'u', namn: 'Prov' } } });
  assert.equal(app.kor('damUttakM3h()'), +(20 * 3.552451 / 1.9634950).toFixed(1), 'färskt: rättat FT01');
  assert.match(app.visa('dam'), /Drifttid vid nuvarande uttag<\/h3><div class="val">≈ /);
  app.fram(6);
  const dam = app.tick();
  assert.equal(app.kor('damUttakM3h()'), null);
  assert.match(dam, /Drifttid vid nuvarande uttag<\/h3><div class="val">–</);
  assert.match(dam, /Uttaget just nu är inte känt/);
  assert.doesNotMatch(dam, /Sjunker ≈/);
  assert.match(app.visa('overview'), /Bryggan är tyst sedan [^<]*Uttaget efter det är inte med/);
  assert.match(app.visa('advisor'), /Inget förslag räknas på gamla värden/);
  assert.deepEqual(utanNat(app.fel), []);
});

const VYER = ['start', 'overview', 'water', 'dam', 'advisor', 'cannons', 'lances', 'alarms', 'forecast', 'map', 'snodjup', 'sno3d', 'rtk', 'efter', 'pistinst', 'panel', 'bemanning', 'profil'];
test('K3: alla vyer går att rita i alla lägen utan fel', () => {
  for (const meta of [{}, { sqlOk: false }, { gssAlder: 900 }, null]) {
    const app = medKlocka(), nu = app.nu();
    if (meta) app.kor('applyLive')(liveVid(nu, meta));
    app.kor('applyDamm')({ kalib: { '-Okal1': { ts: nu - 3600e3, cm: 100, punkt: 'SN', uid: 'u', namn: 'Prov' } } });
    for (const vy of VYER) assert.doesNotMatch(app.visa(vy), /Kunde inte visa vyn|undefined|NaN/, vy + ' ' + JSON.stringify(meta));
    app.kor("openUnit('K5')");
    assert.doesNotMatch(app.main(), /Kunde inte visa vyn|undefined|NaN/, 'enhetsvyn ' + JSON.stringify(meta));
    app.fram(20); app.tick();
    assert.deepEqual(utanNat(app.fel), [], JSON.stringify(meta));
  }
});

/* ---------- K4–K12 ---------- */

const vanta = () => new Promise(r => setImmediate(r));
const FT = 3.552451 / 1.9634950;

test('K4: översikten visar FT01 rättad, som alla andra ställen', () => {
  const app = medKlocka();
  app.kor('applyLive')(liveVid(app.nu()));          // FT01 visar 20 i styrsystemet
  const html = app.visa('overview');
  assert.match(html, /FT01 36,2 m³\/h/);
  assert.doesNotMatch(html, /FT01 20,0/);
  assert.equal(+(20 * FT).toFixed(1), 36.2);
});

test('K5: en kvittering glöms när larmet gått över, och larmet visas okvitterat när det kommer tillbaka', () => {
  const larm = id => ({ id, maskin: 'SGC300', namn: '0 1', text: 'fault : hose frozen', sedan: '20/11/2026 03:10:00' });
  const app = medKlocka(undefined, { lagrat: { snokollAck: JSON.stringify(['A1', 'B2']) } });
  const med = l => { const x = liveVid(app.nu()); x.larm = l; return x; };
  app.kor('applyLive')(med([larm('A1')]));
  assert.match(app.visa('alarms'), /Kvitterad/);
  assert.deepEqual(JSON.parse(app.lager.get('snokollAck')), ['A1'], 'B2 står inte längre och glöms');
  // Larmet går över ...
  app.fram(1); app.kor('applyLive')(med([]));
  assert.deepEqual(JSON.parse(app.lager.get('snokollAck')), []);
  // ... och kommer tillbaka två veckor senare.
  app.fram(14 * 24 * 60); app.kor('applyLive')(med([larm('A1')]));
  const html = app.visa('alarms');
  assert.doesNotMatch(html, /Kvitterad/);
  assert.match(html, /ackOne\(/);
  assert.equal(app.kor('activeAlarms().length'), 1);
});

test('K5: kvitteringarna rörs inte när bryggan inte når databasen', () => {
  const app = medKlocka(undefined, { lagrat: { snokollAck: JSON.stringify(['A1']) } });
  const l = liveVid(app.nu(), { sqlOk: false }); l.larm = [];
  app.kor('applyLive')(l);
  assert.deepEqual(JSON.parse(app.lager.get('snokollAck')), ['A1']);
});

/* ---------- larmlistan städad 13 december 2026 ---------- */

// De två raderna som står i styrsystemets lista över aktiva fel, som bryggan
// skriver dem (lästa ur /live/larm 13 december 2026).
const GAMMALT_TRYCKFEL = { id: 'SGC850_def_voie_pres_eau_1', maskin: 'Networked Snowgun', namn: '1 901', sedan: '27/10/2024 09:49:09', text: 'Fault water pressure channel' };
const GAMMALT_ADRESS2 = { id: 'SGC300_def26_2', maskin: 'SGC300', namn: '0 2', sedan: '27/10/2024 09:49:09', text: 'general fault' };
const larmSiffror = html => [...html.matchAll(/<h3>(Kritiska|Varningar|Info)<\/h3><div class="val[^"]*">(\d+)</g)].map(m => +m[2]);

test('larm: att bryggan går med det skrivande kontot är inget larm, och står bara för administratörer', () => {
  // Kvitteringen av den gamla raden ligger kvar i telefonen sedan förut.
  const app = medKlocka(undefined, { lagrat: { snokollAck: JSON.stringify(['avsteg']) } });
  app.kor('applyLive')(liveVid(app.nu(), { skrivkonto: true, version: '13' }));
  // En vanlig medlem: ingen rad, inget räknat, inget märke.
  let html = app.visa('alarms');
  assert.equal(app.kor('alarms.length'), 0);
  assert.equal(app.kor('activeAlarms().length'), 0);
  assert.match(html, /Inga aktiva larm/);
  assert.deepEqual(larmSiffror(html), [0, 0, 0]);
  assert.doesNotMatch(html, /skrivande konto|Kvitterad|ackOne\(/);
  assert.match(app.visa('overview'), /<b>Inga aktiva larm<\/b>/);
  assert.doesNotMatch(app.visa('map'), /class="tb-larm"|class="st-larm"/);
  assert.deepEqual(JSON.parse(app.lager.get('snokollAck')), [], 'den gamla kvitteringen städas bort');
  // En volontär ser den inte heller.
  app.kor("rollSatt('volontar','')");
  assert.doesNotMatch(app.visa('alarms'), /skrivande konto/);
  // Administratören ser en lugn rad under listan. Den är inget larm.
  app.kor('setAdmin(true,"admin@example,com")');
  html = app.visa('alarms');
  assert.match(html, /<div class="note" id="bryggkonto"[^>]*><b>Bryggan går med styrsystemets skrivande konto\.<\/b> Tillfälligt avsteg tills läs-only-kontot finns\. Bryggan läser bara\./);
  assert.match(html, /Inga aktiva larm/);
  assert.deepEqual(larmSiffror(html), [0, 0, 0]);
  assert.doesNotMatch(html, /class="alarm-item[^"]*">\s*<div class="alarm-ico[^>]*>[^]*?skrivande konto/, 'inte som en rad i larmlistan');
  assert.equal(app.kor('activeAlarms().length'), 0);
  // När läs-only-kontot finns skickar bryggan inte markeringen, och raden försvinner.
  app.fram(1); app.kor('applyLive')(liveVid(app.nu(), { version: '14' }));
  assert.doesNotMatch(app.visa('alarms'), /skrivande konto/);
  assert.deepEqual(app.fel, []);
});

test('larm: den gamla förekomsten av tryckfelet (27/10/2024) är dold för alla och räknas inte', () => {
  const app = medKlocka(undefined, { lagrat: { snokollAck: JSON.stringify(['SGC850_def_voie_pres_eau_1']) } });
  const med = l => { const x = liveVid(app.nu(), { skrivkonto: true }); x.larm = l; return x; };
  app.kor('applyLive')(med([GAMMALT_ADRESS2, GAMMALT_TRYCKFEL]));
  for (const admin of [false, true]) {
    if (admin) app.kor('setAdmin(true,"admin@example,com")');
    const html = app.visa('alarms');
    assert.equal(app.kor('alarms.length'), 0, 'admin=' + admin);
    assert.equal(app.kor('activeAlarms().length'), 0);
    assert.match(html, /Inga aktiva larm/);
    assert.deepEqual(larmSiffror(html), [0, 0, 0]);
    assert.doesNotMatch(html, /Fault water pressure|general fault|27\/10\/2024|Kvitterad/);
    assert.match(app.visa('overview'), /<b>Inga aktiva larm<\/b>/);
    assert.doesNotMatch(app.visa('map'), /class="tb-larm"|class="st-larm"/);
  }
  assert.deepEqual(JSON.parse(app.lager.get('snokollAck')), [], 'den gamla kvitteringen glöms');
  // Samma sak när bryggan startats om och skickar allt på nytt, också som
  // objekt i stället för lista och med blanksteg runt tiden.
  app.fram(1);
  app.kor('applyLive')(med({ 0: GAMMALT_ADRESS2, 1: Object.assign({}, GAMMALT_TRYCKFEL, { sedan: ' 27/10/2024 09:49:09 ' }) }));
  assert.equal(app.kor('alarms.length'), 0);
  // Listan står på ett ställe i appen, med en enda rad.
  assert.deepEqual(app.varde('DOLDA_LARM'), [{ id: 'SGC850_def_voie_pres_eau_1', sedan: '27/10/2024 09:49:09' }]);
  assert.deepEqual(app.fel, []);
});

test('larm: appen och larmfunktionen döljer samma förekomster, med samma fråga', () => {
  // Annars går en notis om en rad som inte syns i appen, eller tvärtom.
  const larmJs = fs.readFileSync(new URL('../functions/larm.js', import.meta.url), 'utf8');
  const { DOLDA_LARM } = createRequire(import.meta.url)('../functions/larm.js');
  assert.deepEqual(laddaApp().varde('DOLDA_LARM'), DOLDA_LARM);
  const utanBlank = s => s.replace(/\s+/g, '');
  const fraga = kod => (/const larmDolt\s*=\s*([^\n]*)/.exec(kod) || [])[1];
  assert.ok(fraga(appKod) && fraga(larmJs), 'larmDolt finns på båda ställena');
  assert.equal(utanBlank(fraga(appKod)), utanBlank(fraga(larmJs)));
  // Och båda använder den där larmen läses.
  assert.match(appKod, /const styrLarm=x=>asList\(x\)\.filter\(a=>[^\n]*&&!larmDolt\(a\)\);/);
  assert.match(larmJs, /\.filter\(a => a && a\.id && !BORTTAGET_LARM\.test\(String\(a\.id\)\) && !larmDolt\(a\)\);/);
});

test('larm: samma tryckfel med en annan starttid syns som vanligt, och likaså ett annat fel från samma stund', () => {
  const app = medKlocka(undefined, { lagrat: { snokollAck: JSON.stringify(['SGC850_def_voie_pres_eau_1']) } });
  const med = l => { const x = liveVid(app.nu()); x.larm = l; return x; };
  // Först den dolda förekomsten: kvitteringen från förr glöms.
  app.kor('applyLive')(med([GAMMALT_TRYCKFEL]));
  assert.equal(app.kor('alarms.length'), 0);
  // Felet löser ut igen: ny starttid, samma id.
  app.fram(1);
  app.kor('applyLive')(med([Object.assign({}, GAMMALT_TRYCKFEL, { sedan: '14/12/2026 03:10:00' })]));
  let html = app.visa('alarms');
  assert.match(html, /Networked Snowgun 1 901 — Fault water pressure channel/);
  assert.match(html, /Aktivt sedan 14\/12\/2026 03:10:00/);
  assert.doesNotMatch(html, /Kvitterad/, 'en gammal kvittering får inte gömma det nya felet');
  assert.match(html, /ackOne\(/);
  assert.deepEqual(larmSiffror(html), [0, 1, 0]);
  assert.equal(app.kor('activeAlarms().length'), 1);
  assert.match(app.visa('overview'), /1 aktiva larm/);
  // Ett annat fel från samma sekund som den dolda raden döljs inte: det är
  // förekomsten som är dold, inte tidpunkten och inte feltypen.
  app.fram(1);
  app.kor('applyLive')(med([GAMMALT_TRYCKFEL,
    Object.assign({}, GAMMALT_TRYCKFEL, { id: 'SGC850_def_voie_pres_eau_2', namn: '2 902' }),
    Object.assign({}, GAMMALT_TRYCKFEL, { id: 'SGC850_def_general_1', text: 'general fault' })]));
  html = app.visa('alarms');
  assert.equal(app.kor('alarms.length'), 2);
  assert.match(html, /Networked Snowgun 2 902 — Fault water pressure channel/);
  assert.match(html, /Networked Snowgun 1 901 — general fault/);
  assert.doesNotMatch(html, /1 901 — Fault water pressure channel/);
  // Utan starttid i datan döljs ingenting.
  app.fram(1);
  app.kor('applyLive')(med([{ id: 'SGC850_def_voie_pres_eau_1', maskin: 'Networked Snowgun', namn: '1 901', text: 'Fault water pressure channel' }]));
  assert.equal(app.kor('alarms.length'), 1);
  assert.match(app.visa('alarms'), /Aktivt sedan okänt/);
  assert.deepEqual(app.fel, []);
});

test('K6: ?demo säger EXEMPELDATA, aldrig Live, och tar inte in riktig data', () => {
  const app = laddaApp({ search: '?demo' });
  for (const vy of VYER) {
    const html = app.visa(vy);
    assert.match(html, /EXEMPELDATA/, vy);
    assert.doesNotMatch(html, /Live ·/, vy);
  }
  assert.match(app.tick(), /EXEMPELDATA/);
  app.kor('applyDamm')({ avlas: { '-Oriktig': { ts: NU, m3: 73478, typ: 'avl', uid: 'u', namn: 'Riktig' } } });
  app.kor('applyVattenTimme')({ '2026112810': 12.5 });
  app.kor('applyMembers')({ 'riktig@example,com': { role: 'admin', name: 'Riktig' } });
  app.kor('setAdmin(true,"riktig@example,com")');
  assert.equal(app.kor('avlasList().length'), 0);
  assert.equal(app.kor('Object.keys(vattenTimme).length'), 0);
  assert.equal(app.kor('members'), null);
  assert.equal(app.kor('isAdmin'), false);
  assert.doesNotMatch(app.visa('members'), /Släpp in någon/);
  assert.deepEqual(utanNat(app.fel), []);
});

test('K7: utan sparad mätning visas ingen procent för dammen utanför Damm-koll', () => {
  const app = medKlocka(), nu = app.nu();
  app.kor('applyLive')(liveVid(nu));
  app.kor('applyVattenTimme')({ '2026112810': 12.5 });
  const utan = app.visa('overview');
  assert.match(utan, /Vattenmagasin<\/h3><div class="val">–<small> %/);
  assert.match(utan, /Ingen mätning med måttband är sparad än/);
  assert.match(app.visa('water'), /– % · beräknat/);
  app.kor('applyDamm')({ kalib: { '-Okal1': { ts: nu - 3600e3, cm: 100, punkt: 'SN', uid: 'u', namn: 'Prov' } } });
  assert.match(app.visa('overview'), /Vattenmagasin<\/h3><div class="val">\d+<small> %/);
  assert.match(app.visa('water'), /\d+ % · beräknat/);
});

test('K7: påfyllningens takt står likadant överallt', () => {
  const app = medKlocka();
  app.kor('applyLive')(liveVid(app.nu()));
  const html = app.visa('dam');
  assert.match(html, /213 m³\/dygn/);
  assert.doesNotMatch(html, /214/);
  assert.equal(app.kor('dam.fillRate'), app.kor('FYLL_M3D'));
});

test('K9: pumpvarningen räknas på rättat FT01 när pumparna går, inte på kanonernas summa', () => {
  const vatten = (k125, flode) => {
    const app = medKlocka(), l = liveVid(app.nu());
    l.pump.dep12.k125 = k125;
    l.enheter['SGC400-3'].flode = flode;
    l.enheter['SGC400-4'] = Object.assign({}, l.enheter['SGC400-3'], { brunn: 9 });
    app.kor('applyLive')(l);
    return app.visa('water');
  };
  // Kanonerna räknar 70 ihop, FT01 visar 32 = 57,9 rättat: under målet, ingen varning.
  const lugnt = vatten(32, 35);
  assert.match(lugnt, /<b>70,0<\/b>/);
  assert.doesNotMatch(lugnt, /pumparnas mål|Nära målet|nära målet/);
  // FT01 38,5 = 69,7 rättat: över målet 69.
  assert.match(vatten(38.5, 35), /Uttaget 69,7 m³\/h \(FT01\) är över pumparnas mål 69 m³\/h\./);
  // FT01 39 = 70,6: över taket också.
  assert.match(vatten(39, 35), /är över pumparnas mål 69 m³\/h och över taket 70\./);
  // Pumparna står enligt FT01, men kanonerna räknar 80: då gäller kanonerna × 83 %, 66,4.
  assert.match(vatten(0.1, 40), /Uttaget 66,4 m³\/h \(kanonerna × 83 %\) är nära målet 69 m³\/h\./);
});

test('K10: appen använder inte webbläsarens egna frågerutor', () => {
  // "confirm()" i en kommentar räknas inte: bara anrop med något i parentesen.
  const kvar = appKod.split('\n').map((rad, i) => [i + 1, rad]).filter(([, rad]) => /(^|[^.\w])(confirm|alert|prompt)\((?!\))/.test(rad));
  assert.deepEqual(kvar, []);
});

// En inloggad app där skrivningarna till /damm bara antecknas.
function medDamm(rader) {
  const app = medKlocka(), skrivet = [];
  app.ctx.dammMe = () => ({ uid: 'jag', namn: 'Jag' });
  app.ctx.dammWrite = (lista, id, data) => { skrivet.push([lista, id, data]); return Promise.resolve(); };
  app.kor('applyLive')(liveVid(app.nu()));
  app.kor('applyDamm')(rader(app.nu()));
  app.visa('dam');
  return Object.assign(app, { skrivet });
}

test('K10: ta bort en avläsning kräver två tryck', async () => {
  const app = medDamm(nu => ({ avlas: { '-Oa1': { ts: nu - 3600e3, m3: 100, typ: 'avl', uid: 'jag', namn: 'Jag' } } }));
  app.kor("mtRedigera('-Oa1')");
  assert.match(app.main(), />Ta bort<\/button>/);
  await app.kor('mtTaBort()');
  assert.deepEqual(app.skrivet, [], 'första trycket tar inte bort');
  assert.match(app.main(), /Ta bort avläsningen [^<]*100 m³\? Tryck en gång till/);
  assert.match(app.main(), /Tryck igen för att ta bort/);
  await app.kor('mtTaBort()');
  assert.deepEqual(app.skrivet, [['avlas', '-Oa1', null]]);
  assert.match(app.main(), /Borttagen\./);
  assert.deepEqual(utanNat(app.fel), []);
});

test('K10: ta bort en mätning med måttband kräver två tryck', async () => {
  const app = medDamm(nu => ({ kalib: { '-Ok1': { ts: nu - 3600e3, cm: 120, punkt: 'SN', uid: 'jag', namn: 'Jag' } } }));
  app.kor("mbRedigera('-Ok1')");
  await app.kor('kalibTaBort()');
  assert.deepEqual(app.skrivet, []);
  assert.match(app.main(), /Ta bort mätningen [^<]*120 cm\? Tryck en gång till/);
  await app.kor('kalibTaBort()');
  assert.deepEqual(app.skrivet, [['kalib', '-Ok1', null]]);
});

test('K10: en orimlig takt frågar först, och sparar på andra trycket med samma siffror', async () => {
  const app = medDamm(nu => ({ avlas: { '-Oa1': { ts: nu - 3600e3, m3: 100, typ: 'start', uid: 'jag', namn: 'Jag' } } }));
  app.kor("mtForm.m3='200'");                      // 100 m³ på en timme
  await app.kor("mtSpara('avl')");
  assert.deepEqual(app.skrivet, []);
  assert.match(app.main(), /Det blir 100,0 m³\/h [^<]*tryck en gång till på samma knapp/);
  // Ändras siffran frågas det igen.
  app.kor("mtForm.m3='190'");
  await app.kor("mtSpara('avl')");
  assert.deepEqual(app.skrivet, []);
  await app.kor("mtSpara('avl')");
  assert.equal(app.skrivet.length, 1);
  assert.equal(app.skrivet[0][2].m3, 190);
  // En rimlig takt sparas direkt.
  app.skrivet.length = 0;
  app.kor("mtForm.m3='109'");
  await app.kor("mtSpara('avl')");
  assert.equal(app.skrivet.length, 1);
});

test('K12: en vald vecka fylls på med det som kommit sedan den hämtades', async () => {
  const app = medKlocka(), hamtat = [];
  app.ctx.loadHist = h => { hamtat.push(h); return Promise.resolve({}); };
  app.kor('applyLive')(liveVid(app.nu()));
  app.visa('overview');
  app.kor('setHistRange(168)'); await vanta();
  assert.deepEqual(hamtat, [168]);
  app.fram(60); app.tick(); await vanta();
  assert.deepEqual(hamtat, [168], 'inget hämtas om i onödan');
  app.fram(6 * 60); app.tick(); await vanta();
  assert.deepEqual(hamtat, [168, 8], 'bara timmarna sedan hämtningen, inte hela veckan');
  app.fram(5); app.tick(); await vanta();
  assert.deepEqual(hamtat, [168, 8]);
  // Med 24 h vald hämtas aldrig något extra.
  app.kor('setHistRange(24)'); app.fram(48 * 60); app.tick(); await vanta();
  assert.deepEqual(hamtat, [168, 8]);
});

/* ---------- S7 och städlistan ---------- */

test('S7: ett namn som börjar med = blir text i Excel-filen, inte en formel', () => {
  const app = medKlocka(), nu = app.nu(), filer = [];
  app.ctx.Blob = class { constructor(delar) { filer.push(delar.join('')); } };
  app.ctx.URL = { createObjectURL: () => 'blob:prov', revokeObjectURL() { } };
  app.kor('applyLive')(liveVid(nu));
  app.kor('applyDamm')({
    avlas: { '-Oa1': { ts: nu - 7200e3, m3: 100, typ: 'start', uid: 'u', namn: '=HYPERLINK("http://exempel.se";"klicka")' },
             '-Oa2': { ts: nu - 3600e3, m3: 109, typ: 'stopp', uid: 'u', namn: 'Anna Andersson' } },
    kalib: { '-Ok1': { ts: nu - 3600e3, cm: 100, punkt: 'SN', uid: 'u', namn: '+46701234567' } }
  });
  app.kor("loggFlik='avl'"); app.kor('loggExcel()');
  app.kor("loggFlik='mb'"); app.kor('loggExcel()');
  assert.equal(filer.length, 2);
  const celler = filer.join('\r\n').split('\r\n').flatMap(rad => rad.split(';'));
  assert.ok(!celler.some(c => /^"?[=+@]/.test(c)), 'ingen cell börjar med = + eller @');
  assert.match(filer[0], /"'=HYPERLINK\(""http:\/\/exempel\.se"";""klicka""\)"/);
  assert.match(filer[0], /Anna Andersson/);
  assert.match(filer[1], /'\+46701234567/);
  // Tal ska fortfarande vara tal: inget citattecken framför en mätarställning.
  assert.match(filer[0], /;109,000;/);
});

test('städning: inga texter i appen pekar på gamla bryggversioner', () => {
  const app = medKlocka(), nu = app.nu();
  // Det äldsta bryggan kunde skicka: en enhet utan flöde, brunn, lampor och vatten.
  const l = liveVid(nu);
  l.enheter = { 'SGC400-3': { typ: 'S ACCESS 300', senastHord: sv(nu - 30000), t: -5, rh: 80, tw: -6 } };
  app.kor('applyLive')(l);
  const allt = VYER.map(v => app.visa(v)).join('\n') + (app.kor("openUnit('K5')"), app.main());
  assert.doesNotMatch(allt, /version \d+|bryggans version|bryggan \d+/i);
  assert.match(allt, /saknas i datan från bryggan/);
  assert.deepEqual(utanNat(app.fel), []);
});

test('städning: de råa bitarna visas bara för administratörer', () => {
  const app = medKlocka();
  app.kor('applyLive')(liveVid(app.nu()));
  app.visa('overview'); app.kor("openUnit('K5')");
  assert.doesNotMatch(app.main(), /Tända bitar just nu/);
  assert.match(app.main(), /Ringar och lampor/);
  app.kor('setAdmin(true,"admin@example,com")'); app.kor("openUnit('K5')");
  assert.match(app.main(), /Tända bitar just nu[^<]*<\/p>\s*<div[^>]*>453:0,1,11</);
});

test('städning: vattenrådets kolumn Nu visar enhetens flöde', () => {
  const app = medKlocka();
  app.kor('applyLive')(liveVid(app.nu()));
  const html = app.visa('advisor');
  assert.match(html, /class="adv-cur">8,3<small> m³\/h/);
  assert.doesNotMatch(html, /är tom/);
});

test('städning: kartans knapp går till Körfönster, och larmlistan står före inställningarna', () => {
  const app = medKlocka();
  app.kor('applyLive')(liveVid(app.nu(), {}, {}));
  assert.match(app.visa('map'), /onclick="go\('forecast'\)">Körfönster</);
  app.ctx.notisNyckel = 'x';
  const larm = app.visa('alarms');
  assert.ok(larm.indexOf('Inga aktiva larm') > 0 && larm.indexOf('Inga aktiva larm') < larm.indexOf('Larm till den här telefonen'));
});

test('filen har inga riktiga mätvärden i kommentarerna som granskningen pekade ut', () => {
  for (const bit of ['190 ± 15', '133 m³ räknat', '679 mot 683', '462–464', '0,44–0,48', '119–123', '5,1 m³/h', '35.21', '0,3–1,7'])
    assert.ok(!appHtml.includes(bit), 'står kvar: ' + bit);
  assert.doesNotMatch(appKod, /\bdamTape\b|\bUCOL_REAL\b/);
});

/* ---------- Kristians beslut 28 november ---------- */

test('K8: Vattenråd är märkt som skiss överallt där den nås', () => {
  const app = medKlocka();
  app.kor('applyLive')(liveVid(app.nu()));
  const rad = app.visa('advisor');
  assert.match(rad, /Vattenrådgivare — skiss/);
  assert.match(rad, /SKISS — ställ inte in anläggningen efter de här siffrorna än/);
  assert.match(app.visa('water'), /Vattenråd \(skiss\)<\/button>/);
  assert.match(app.visa('water'), /Öppna vattenrådgivaren \(skiss\)/);
  assert.match(app.kor("document.getElementById('nav').innerHTML"), /Vattenråd \(skiss\)/);
});

test('K7: läckage och reservtakt är fasta värden, inte fält i telefonen', () => {
  const app = medKlocka();
  app.kor('applyLive')(liveVid(app.nu()));
  const dam = app.visa('dam');
  assert.doesNotMatch(dam, /id="dam_rate"|id="dam_leak"|damNum/);
  assert.match(dam, /Räknat med 2 m³\/dygn i läckage och avdunstning, och med 213 m³\/dygn i påfyllning/);
  assert.match(dam, /Värdena är lika för alla/);
  assert.equal(app.kor('dam.leak'), 2);
  assert.equal(app.kor('dam.floorH'), 0.5);
  assert.equal(app.kor('typeof damNum'), 'undefined');
});

test('pushlarmet "Styrsystemet står" ersätter appens egen rad', () => {
  const app = medKlocka(), nu = app.nu();
  app.kor('applyLive')(liveVid(nu, { gssAlder: 900 }));
  assert.match(app.visa('alarms'), /Styrsystemet skriver inga nya värden/);
  app.kor('applyLarmlage')({ gss: { typ: 'gss', titel: 'Styrsystemet står', text: 'Bryggan går, men styrsystemet har inte skrivit nya värden sedan 11:45.', sedan: nu - 60000 } });
  const larm = app.visa('alarms');
  assert.match(larm, /Styrsystemet står/);
  assert.doesNotMatch(larm, /Styrsystemet skriver inga nya värden/);
  assert.match(larm, /Jag tar det/);
  // Nästa hjärtslag lägger inte tillbaka appens egen rad.
  app.kor('applyLive')(liveVid(nu, { gssAlder: 960 }));
  assert.doesNotMatch(app.visa('alarms'), /Styrsystemet skriver inga nya värden/);
  assert.match(app.visa('alarms'), /styrsystemet som slutar skriva nya värden/);
});

/* ---------- Läget nu: kanonerna först, prognosen för mobilisering ---------- */

// Tre enheter: två kanoner och en lans. Varje rad: [våttemp, läge (6 kör, 2 stoppad), startgräns].
function medEnheter(rader, { station = -5, prognos = null, meta = {} } = {}) {
  const app = medKlocka(), nu = app.nu(), l = liveVid(nu, meta);
  const nycklar = ['SGC400-3', 'SGC400-4', 'SGC400-5'];
  l.enheter = {};
  rader.forEach(([tw, k415, startTemp], i) => {
    l.enheter[nycklar[i]] = { typ: i === 2 ? 'TAURUS_2.0' : 'S ACCESS 300', senastHord: sv(nu - 30000), t: tw + 1, rh: 80, tw, flode: k415 === 6 ? 8 : 0, brunn: 5 + i, k415, startTemp, stoppTemp: startTemp + 0.5 };
  });
  l.vader = station === null ? null : { t: station + 1, rh: 85, tw: station };
  if (prognos !== null) {
    const pts = []; for (let i = -2; i < 30; i++) pts.push({ x: nu + i * 3600e3, temp: prognos + 1, rh: 80, pressure: 1000, wind: 2, gust: 3, dir: 200, wb: prognos });
    app.kor('fc').pts = pts; app.kor(`fc.at=${nu}`);
  }
  app.kor('applyLive')(l);
  return app;
}
const M = '−';   // minustecknet som appen skriver

test('läget nu: medianen av de kanoner som går, med lägsta och högsta', () => {
  const app = medEnheter([[-6.2, 6, -2.5], [-6.6, 6, -2.5], [-5.0, 2, -3]]);
  assert.equal(app.kor('twNu().kalla'), 'kanoner');
  assert.equal(+app.kor('twNu().tw').toFixed(2), -6.4);
  const html = app.visa('overview');
  assert.match(html, /Läget nu<\/h3>/);
  assert.match(html, /Kallt nog vid alla 3</);
  assert.match(html, new RegExp(`${M}6,4 °C</b> våttemperatur vid kanonerna: medianen av 2 enheter som går, från ${M}6,6 till ${M}6,2\\.`));
  assert.match(html, new RegExp(`Våttemperatur</h3><div class="val">${M}6,4<small> °C</small></div><div class="foot up">vid kanonerna · median av 2 som går · ${M}6,6 till ${M}6,2<`));
  assert.doesNotMatch(html, /Går det att köra\?|väderstationens våttemperatur i det här ögonblicket/);
  assert.deepEqual(utanNat(app.fel), []);
});

test('läget nu: varje enhet bedöms mot sin egen startgräns i styrsystemet', () => {
  // Lansen ska ned till −3 och mäter −2,8: över sin gräns, fast kanonernas −2,5 vore nog.
  const app = medEnheter([[-6.2, 6, -2.5], [-6.6, 6, -2.5], [-2.8, 2, -3]]);
  const html = app.visa('overview');
  assert.match(html, /2 av 3 under sin startgräns</);
  assert.match(html, new RegExp(`Över sin gräns: Lans 7 \\(${M}2,8 mot ${M}3,0\\)\\.`));
  assert.match(html, /<div class="foot warn">vid kanonerna/);
  // Kartan färgar efter samma gräns.
  const lans = app.kor("cannons.find(c=>c.typ==='lans')");
  assert.match(app.kor('unitLabel')(lans, { live: true, q: 0 }, 'e', true), /color:#fbbf24/);
  assert.match(app.kor('unitLabel')(Object.assign({}, lans, { tw: -3.2 }), { live: true, q: 0 }, 'e', true), /color:#7dd3fc/);
});

test('läget nu: går ingen kanon används de som hörs, och det står så', () => {
  const app = medEnheter([[-1.0, 2, -2.5], [-1.4, 2, -2.5], [-1.2, 2, -3]]);
  const html = app.visa('overview');
  assert.match(html, /För varmt vid kanonerna</);
  assert.match(html, new RegExp(`${M}1,2 °C</b> våttemperatur vid kanonerna: medianen av 3 enheter som hörs \\(ingen går\\)`));
});

test('läget nu: en givare som visar fel drar inte beskedet', () => {
  const app = medEnheter([[-6.2, 6, -2.5], [-6.6, 6, -2.5], [15, 6, -3]]);
  assert.equal(app.kor('twNu().tw'), -6.2);            // medelvärdet vore +0,7
  assert.match(app.visa('overview'), /2 av 3 under sin startgräns/);
});

test('läget nu: väderstationen gäller bara när ingen kanon hörs, och sägs visa för varmt', () => {
  const tyst = (station) => {
    const app = medEnheter([], { station });
    return [app.kor('twNu().kalla'), app.visa('overview')];
  };
  let [kalla, html] = tyst(-5);
  assert.equal(kalla, 'station');
  assert.match(html, /Kallt nog enligt väderstationen</);
  assert.match(html, /Ingen kanon hörs just nu\. Väderstationen visar ofta för varmt\./);
  assert.match(html, /vid väderstationen · visar ofta för varmt · luft/);
  [kalla, html] = tyst(-1);
  assert.match(html, /För varmt enligt väderstationen</);
  assert.match(html, /så det kan vara kallare än så\./);
  // Hörs en kanon går den före väderstationen, också om stationen säger något annat.
  const app = medEnheter([[-6.2, 6, -2.5]], { station: 1 });
  assert.match(app.visa('overview'), /Kallt nog vid kanonen</);
  assert.doesNotMatch(app.main(), /enligt väderstationen/);
});

test('läget nu: prognosen ger bara besked om nu när inget annat finns', () => {
  // Kanonerna mäter: inget besked om nu ur prognosen, men hur den ligger till.
  let app = medEnheter([[-6.2, 6, -2.5], [-6.6, 6, -2.5]], { prognos: -2.7 });
  let html = app.visa('overview');
  assert.match(html, /Framåt — prognos/);
  assert.doesNotMatch(html, /enligt prognosen/);
  assert.match(html, new RegExp(`Prognosen säger ${M}2,7 °C nu, kanonerna mäter ${M}6,4: prognosen ligger <b[^>]*>3,7 grader för varmt</b> just nu\\.`));
  assert.match(html, /Prognosen är till för att mobilisera\. När ni kör gäller det kanonerna mäter\./);
  // Prognosen stämmer.
  app = medEnheter([[-6.2, 6, -2.5]], { prognos: -6.0 });
  assert.match(app.visa('overview'), /det stämmer just nu\./);
  // Varken kanoner eller väderstation: då prognosen, och det står varför.
  app = medEnheter([], { station: null, prognos: -4.0 });
  html = app.visa('overview');
  assert.equal(app.kor('twNu().kalla'), 'prognos');
  assert.match(html, /Varken kanonerna eller väderstationen ger något värde just nu\. Prognosen säger/);
  assert.equal((html.match(/enligt prognosen/g) || []).length, 2);   // rutan överst och kortet, inte en tredje gång
  // Gamla mätvärden räknas inte som verklighet.
  app = medEnheter([[-6.2, 6, -2.5]], { prognos: -4.0 });
  app.visa('overview'); app.fram(6); html = app.tick();
  assert.equal(app.kor('twNu().kalla'), 'prognos');
  assert.match(html, /Bryggan är tyst sedan [^<]*\. Prognosen säger/);
  assert.doesNotMatch(html, /Kallt nog vid/);
  // Ingenting alls.
  app = medEnheter([], { station: null });
  assert.match(app.visa('overview'), /Inget värde just nu/);
  assert.deepEqual(utanNat(app.fel), []);
});

test('läget nu: ?demo är oförändrat', () => {
  const app = laddaApp({ search: '?demo' });
  assert.doesNotMatch(app.visa('overview'), /Läget nu|undefined|NaN/);
});

/* ---------- Mätprov: pucken mot barmarken ---------- */

// NMEA-rader som pucken skickar dem, med kontrollsumma räknad här och inte av appen.
const nmea = s => { let x = 0; for (const c of s) x ^= c.charCodeAt(0); return '$' + s + '*' + x.toString(16).toUpperCase().padStart(2, '0'); };
const grad = (v, n) => { const g = Math.floor(v); return String(g).padStart(n, '0') + ((v - g) * 60).toFixed(7).padStart(10, '0'); };
const B4 = { lat: 58.5020553, lon: 13.0881364 };   // brunn 4 som den står i appen
const gga = ({ kl = '120000.00', lat = B4.lat, lon = B4.lon, q = 4, alt = 95.412, sep = 35.2, ald = '1.0' } = {}) =>
  nmea(`GNGGA,${kl},${grad(lat, 2)},N,${grad(lon, 3)},E,${q},24,0.6,${alt.toFixed(3)},M,${sep === null ? '' : sep.toFixed(3)},M,${ald},0000`);
const gst = (kl = '120000.00', sdu = 0.012) => nmea(`GNGST,${kl},0.9,,,,0.008,0.008,${sdu}`);
const mata = (app, rader) => app.kor('puckMata')(rader.join('\r\n') + '\r\n');
const BARFIL = (cells, x = {}) => Object.assign({ format: 'snoprognos-barmark-2', cell: 1, origin: [58.503781, 13.087922], files: [{}, {}], cells }, x);

// En inloggad app med en ansluten puck (utan Bluetooth), där skrivningarna bara antecknas.
function medPuck(val) {
  const app = medKlocka(undefined, val), skrivet = [];
  app.ctx.dammMe = () => ({ uid: 'jag', namn: 'Jag' });
  app.ctx.kontrollWrite = (id, data) => { skrivet.push([id, data]); return Promise.resolve(); };
  app.kor('puck.dev={gatt:{}};puck.vill=true');
  const M = app.varde('BAR_M');
  return Object.assign(app, { skrivet, M,
    // en punkt så här många meter norr och öster om brunn 4
    vid: (n, o) => ({ lat: B4.lat + n / M.lat, lon: B4.lon + o / M.lon }),
    ruta: (lat, lon) => app.varde(`barXY(${lat},${lon})`).map(Math.floor) });
}
// Mäter en punkt: en rad i sekunden i trettio sekunder, som pucken skulle skicka.
function matPunkt(app, { lat = B4.lat, lon = B4.lon, alt = 95.412, n = 30, q = 4, sdu = 0.012, ror = 0 } = {}) {
  mata(app, [gga({ kl: '115959.00', lat, lon, alt, q: 4 }), gst('115959.00', 0.012)]);
  app.kor('matStarta()');
  for (let i = 0; i < n; i++) {
    app.fram(1 / 60);
    const kl = '1200' + String(i).padStart(2, '0') + '.00';
    mata(app, [gga({ kl, lat: lat + (i === 5 ? ror / app.M.lat : 0), lon, alt, q }), gst(kl, sdu)]);
  }
  app.fram(1 / 60); app.kor('rtkTick()');
}

test('mätprov: bara hela rader med rätt kontrollsumma räknas, och höjden är över ellipsoiden', () => {
  const app = medPuck();
  // Läroboksraden: 48°07,038' N, 11°31,000' E, 545,4 m över havet, geoiden 46,9 m.
  app.kor('puckMata')('$GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,*47\r\n');
  let g = app.varde('puck.gga');
  assert.ok(Math.abs(g.lat - 48.1173) < 1e-6 && Math.abs(g.lon - 11.5166667) < 1e-6);
  assert.ok(Math.abs(g.h - 592.3) < 1e-9, 'höjden ska vara havshöjd plus geoidhöjd');
  assert.equal(app.kor('puckLage()'), 'grov');
  // Fel kontrollsumma, och en rad som kommer i två bitar med binärt skräp före.
  const rad = gga({ alt: 95.5 });
  app.kor('puckMata')(rad.replace('95.500', '99.500') + '\r\n');
  assert.equal(app.varde('puck.gga').q, 1, 'en rad med fel kontrollsumma ska inte räknas');
  app.kor('puckMata')('µb\u0002\u0015$GNG' + rad.slice(0, 30));
  assert.equal(app.varde('puck.gga').q, 1, 'en halv rad ska vänta på resten');
  app.kor('puckMata')(rad.slice(30) + '\r\n' + gst('120000.00', 0.011) + '\r\n');
  g = app.varde('puck.gga');
  assert.equal(g.q, 4);
  assert.ok(Math.abs(g.h - 130.7) < 1e-9);
  assert.equal(g.sdu, 0.011, 'höjdosäkerheten kommer ur GST-raden med samma klockslag');
  assert.equal(g.kalder, 1);
  assert.equal(app.kor('puckLage()'), 'fix');
  // Utan geoidhöjd går höjden inte att räkna om, och då är det ingen position.
  mata(app, [gga({ kl: '120001.00', sep: null })]);
  assert.equal(app.kor('puckLage()'), 'utan');
});

test('mätprov: en puck som tystnat visas som gammal, inte som fix', () => {
  const app = medPuck();
  mata(app, [gga(), gst()]);
  assert.match(app.visa('rtk'), /RTK-fix/);
  assert.doesNotMatch(app.main(), /rtk-gammal|Värdena ovan är gamla/);
  app.fram(6 / 60);
  assert.equal(app.kor('puckLage()'), 'tyst');
  const html = app.visa('rtk');
  assert.match(html, /Tyst i 6 s/);
  assert.match(html, /class="readout rtk-gammal"/);
  assert.match(html, /Värdena ovan är gamla/);
  assert.doesNotMatch(html, />RTK-fix</, 'lampan får inte stå kvar på fix');
  assert.match(html, /onclick="matStarta\(\)" disabled/, 'det går inte att mäta på gamla värden');
});

test('mätprov: lamporna följer puckens läge, och det går bara att mäta med fix', () => {
  const app = medPuck();
  for (const [q, lage, text] of [[1, 'grov', 'Ingen korrektion'], [5, 'float', 'RTK float'], [0, 'utan', 'Ingen position'], [4, 'fix', 'RTK-fix']]) {
    mata(app, [gga({ q })]);
    assert.equal(app.kor('puckLage()'), lage);
    const html = app.visa('rtk');
    assert.match(html, new RegExp('>' + text + '<'));
    assert.equal(/onclick="matStarta\(\)" disabled/.test(html), q !== 4, 'knappen vid läget ' + lage);
  }
  mata(app, [gga({ q: 5 })]);
  app.kor('matStarta()');
  assert.equal(app.kor('mat.pa'), false);
  assert.match(app.visa('rtk'), /Mätningen kräver RTK-fix/);
  // Utan puck: knappen säger varför.
  app.kor('puckNer()');
  assert.match(app.visa('rtk'), /Pucken inte ansluten[\s\S]*Anslut pucken först/);
  assert.deepEqual(utanNat(app.fel), []);
});

test('mätprov: utan Bluetooth i webbläsaren säger appen det', async () => {
  const app = medKlocka();
  app.visa('rtk');
  await app.kor('puckAnslut()');
  assert.match(app.visa('rtk'), /kan inte Bluetooth[^<]*inte på iPhone/);
});

test('mätprov: bara värden med fix och höjdosäkerhet under 5 cm räknas', () => {
  let app = medPuck();
  matPunkt(app, { alt: 95.412 });
  let r = app.varde('mat.res');
  assert.equal(r.n, 30);
  assert.ok(Math.abs(r.h - 130.612) < 1e-9);
  assert.ok(r.sd < 1e-9 && r.ror < 1e-6);
  // Float hela vägen: ingenting att räkna på.
  app = medPuck();
  matPunkt(app, { q: 5 });
  assert.equal(app.kor('mat.res'), null);
  assert.match(app.visa('rtk'), /För få värden med RTK-fix: 0 av 30/);
  // Fix men för osäker höjd.
  app = medPuck();
  matPunkt(app, { sdu: 0.08 });
  assert.equal(app.kor('mat.res'), null);
  // Pucken tystnar mitt i mätningen.
  app = medPuck();
  mata(app, [gga(), gst()]);
  app.kor('matStarta()');
  app.fram(10 / 60); app.kor('rtkTick()');
  assert.equal(app.kor('mat.pa'), false);
  assert.match(app.visa('rtk'), /Pucken tystnade under mätningen/);
});

test('mätprov: barmarksfilen tas bara emot med rätt format och nollpunkt', () => {
  const app = medPuck();
  const [gx, gy] = app.ruta(B4.lat, B4.lon);
  assert.match(app.kor('barTaEmot')(BARFIL([[gx, gy, 130500, 3, 12]], { format: 'snoprognos-barmark-1' })), /format/);
  assert.match(app.kor('barTaEmot')(BARFIL([[gx, gy, 130500, 3, 12]], { origin: [58.5037755, 13.0879116] })), /nollpunkt/);
  assert.match(app.kor('barTaEmot')(BARFIL([])), /tom/);
  assert.equal(app.kor('bar.rutor'), null);
  assert.equal(app.kor('barTaEmot')(BARFIL([[gx, gy, 130500, 3, 12], [gx + 2, gy, 130900, 1, 0], 'skräp'])), '');
  assert.deepEqual(app.varde(`barVid(${B4.lat},${B4.lon})`), { avst: 0, h: 130.5, n: 3, sd: 0.012 });
  // En meter bort finns ingen mätt ruta: den närmaste inom två meter gäller, och avståndet står med.
  const p = app.vid(0, 1);
  const nara = app.varde(`barVid(${p.lat},${p.lon})`);
  assert.ok(nara.avst > 0 && nara.avst <= 2 && (nara.h === 130.5 || nara.h === 130.9));
  const bort = app.vid(40, 40);
  assert.equal(app.kor(`barVid(${bort.lat},${bort.lon})`), null);
});

test('mätprov: höjden räknas bara på mätt mark, och pucken säger om den ligger där', () => {
  const app = medPuck(), nu = app.nu();
  const [gx, gy] = app.ruta(B4.lat, B4.lon);
  // Mätt mark i brunnens ruta och fyra meter österut. Rutan däremellan är inte mätt.
  app.kor('barTaEmot')(BARFIL([[gx, gy, 130000, 3, 10], [gx + 4, gy, 130000, 3, 10]]));
  const pa = { lat: B4.lat, lon: B4.lon }, bredvid = app.vid(0, 1.5);
  const rad = (p, dh) => ({ ts: nu - 60000, lat: p.lat, lon: p.lon, h: 130 + dh, n: 30, sd: 0.004, uid: 'jag', namn: 'Jag' });
  app.kor('applyKontroll')({ '-Opa': rad(pa, 0.07), '-Obredvid': rad(bredvid, 0.30) });
  const S = app.varde('kontrollSumma()');
  assert.equal(S.nh, 1, 'punkten bredvid mätt mark räknas inte i höjd');
  assert.ok(Math.abs(S.dh - 0.07) < 1e-9);
  const html = app.visa('rtk');
  assert.match(html, /1 punkt på mätt mark:<\/b> pucken visar i median 7,0 cm över barmarken/);
  assert.match(html, /\+30,0 cm<br><span class="muted small">ruta [\d,]+ m bort, räknas inte/);
  // Medan pucken ligger där: lampraden säger om marken är mätt, och åt vilket håll den finns.
  mata(app, [gga(pa), gst()]);
  assert.match(app.visa('rtk'), /på mätt mark<\/b>/);
  mata(app, [gga(Object.assign({ kl: '120001.00' }, app.vid(0, 2.2))), gst('120001.00')]);
  assert.match(app.visa('rtk'), /närmaste mätta ruta [\d,]+ m åt öster/);
  mata(app, [gga(Object.assign({ kl: '120002.00' }, app.vid(30, 30))), gst('120002.00')]);
  assert.match(app.visa('rtk'), /ingen mätt mark inom två meter/);
  // Och en mätning bredvid mätt mark säger varför höjden inte räknas.
  matPunkt(app, Object.assign({ alt: 95.1 }, bredvid));
  assert.match(app.visa('rtk'), /i närmaste mätta ruta, [\d,]+ m bort\. Så långt ifrån räknas höjden inte in/);
});

test('mätprov: punkten jämförs med barmarken och med brunnens inmätta läge', () => {
  const app = medPuck();
  const p = app.vid(0.4, 0.6), [gx, gy] = app.ruta(p.lat, p.lon);
  app.kor('barTaEmot')(BARFIL([[gx, gy, 130540, 3, 12]]));
  app.kor("rtkForm.brunn='4'");
  matPunkt(app, { lat: p.lat, lon: p.lon, alt: 95.412 });   // 130,612 m: 7,2 cm över barmarken
  const html = app.visa('rtk');
  assert.match(html, /Pucken visar <b[^>]*>7,2 cm över barmarken<\/b>/);
  assert.match(html, /40,0 cm norr och 60,0 cm öster om<\/b> brunn 4/);
  assert.doesNotMatch(html, /osäkert inmätt\)\.|undefined|NaN/);
  // Samma punkt mot en brunn hundratals meter bort: appen frågar om rätt brunn är vald.
  app.kor("rtkForm.brunn='9'");
  assert.match(app.visa('rtk'), /är rätt brunn vald\?/);
});

test('mätprov: spara skriver det uppmätta, inte skillnaden, och en puck som rört sig sparas inte', async () => {
  let app = medPuck();
  const p = app.vid(0.4, 0.6);
  app.kor("rtkForm.brunn='4';rtkForm.text='  på gruset  '");
  matPunkt(app, { lat: p.lat, lon: p.lon });
  await app.kor('rtkSpara()');
  assert.equal(app.skrivet.length, 1);
  const [id, d] = app.skrivet[0];
  assert.equal(id, null);
  assert.deepEqual(Object.keys(d).sort(), ['brunn', 'h', 'lat', 'lon', 'n', 'namn', 'sd', 'sdu', 'text', 'ts', 'uid']);
  assert.deepEqual([d.brunn, d.h, d.n, d.sd, d.sdu, d.text, d.uid, d.namn], [4, 130.612, 30, 0, 0.012, 'på gruset', 'jag', 'Jag']);
  assert.ok(Math.abs(d.lat - p.lat) < 1e-8 && Math.abs(d.lon - p.lon) < 1e-8 && d.ts === app.nu());
  assert.match(app.visa('rtk'), /Sparat bland kontrollpunkterna/);
  assert.equal(app.kor('mat.res'), null);
  // Pucken flyttas 30 cm mitt i mätningen.
  app = medPuck();
  matPunkt(app, { ror: 0.3 });
  assert.match(app.visa('rtk'), /Pucken rörde sig [\d,]+ cm under mätningen/);
  assert.match(app.main(), /onclick="rtkSpara\(\)" disabled/);
  await app.kor('rtkSpara()');
  assert.deepEqual(app.skrivet, []);
  assert.deepEqual(utanNat(app.fel), []);
});

test('mätprov: sammanfattningen tar medianen, utan osäkra brunnar i sidled och utan punkter långt från sin brunn', () => {
  const app = medPuck(), nu = app.nu();
  const b = no => app.varde(`WELLS.find(w=>w.no===${no})`);
  const punkt = (no, dn, de, dh, x = {}) => { const w = b(no); return Object.assign({ ts: nu - no * 60000, lat: w.lat + dn / app.M.lat, lon: w.lon + de / app.M.lon, h: 130 + dh, n: 30, sd: 0.004, brunn: no, uid: 'jag', namn: 'Jag' }, x); };
  // Barmarken ligger på 130,000 m i varje ruta där en punkt hamnar.
  const P = { '-Oa': punkt(1, 0.40, 0.60, 0.06), '-Ob': punkt(2, 0.42, 0.62, 0.08), '-Oc': punkt(4, 0.44, 0.58, 0.07),
    '-Od': punkt(3, 0.90, 0.10, 0.09),                     // brunn 3 är osäkert inmätt: räknas i höjd, inte i sidled
    '-Oe': punkt(9, 30, 0, 0.50) };                        // 30 m från brunnen: fel brunn vald, räknas inte alls
  app.kor('barTaEmot')(BARFIL(Object.values(P).map(p => [...app.ruta(p.lat, p.lon), 130000, 3, 10])));
  app.kor('applyKontroll')(Object.assign({}, P, { "x');alert(1);('": punkt(1, 0, 0, 9) }));
  assert.equal(app.kor('kontrollList().length'), 5, 'en rad med otillåten nyckel visas inte');
  const S = app.varde('kontrollSumma()');
  assert.deepEqual([S.n, S.nh, S.ns], [5, 4, 3]);
  assert.ok(Math.abs(S.dh - 0.075) < 1e-6, 'medianen av 6, 7, 8 och 9 cm');
  assert.ok(Math.abs(S.dn - 0.42) < 1e-4 && Math.abs(S.de - 0.60) < 1e-4);
  const html = app.visa('rtk');
  assert.match(html, /4 punkter på mätt mark:<\/b> pucken visar i median 7,5 cm över barmarken \(från \+6,0 cm till \+9,0 cm\)/);
  assert.match(html, /3 vid säkert inmätta brunnar:<\/b> i median 42,0 cm norr och 60,0 cm öster om inmätningen/);
  assert.match(html, /osäkert inmätt brunn/);
  assert.match(html, /långt från brunnen, räknas inte/);
  assert.match(html, /Ingen rättning läggs på av sig själv/);
  assert.doesNotMatch(html, /alert|undefined|NaN/);
  // Med färre än tre punkter säger appen att det är för lite.
  app.kor('applyKontroll')({ '-Oa': P['-Oa'] });
  assert.match(app.visa('rtk'), /1 punkt på mätt mark[\s\S]*Mät minst tre punkter på mätt mark innan skillnaden används/);
});

test('mätprov: anteckningen skrivs ut som text, och knapparna kör bara sitt', () => {
  const app = medPuck(), nu = app.nu();
  const rad = x => Object.assign({ ts: nu - 60000, lat: B4.lat, lon: B4.lon, h: 130.6, n: 30, sd: 0.004, uid: 'jag', namn: 'Jag' }, x);
  app.kor('applyKontroll')({ '-Oa': rad({ text: '<img src=x onerror=alert(1)>', namn: '<b>Elak</b>' }), '-Ob': rad({ brunn: "4');alert(1);('", ts: 'i går' }) });
  const html = app.visa('rtk');
  assert.doesNotMatch(html, /<img|<b>Elak/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.equal(app.kor('kontrollList().length'), 1, 'en rad utan tid räknas inte');
  for (const kod of onclick(html)) assert.deepEqual(korOnclick(kod, ['go', 'puckAnslut', 'matStarta', 'matAvbryt', 'rtkSpara', 'kontrollTaBort', 'barOm', 'rtkRita']).intrang.filter(x => x[0] !== 'fel'), [], kod);
  assert.deepEqual(onclick(html).filter(k => k.startsWith('kontrollTaBort')).map(k => korOnclick(k, ['kontrollTaBort']).anrop[0]), [['kontrollTaBort', '-Oa']]);
});

test('mätprov: ta bort en kontrollpunkt kräver två tryck, och bara sina egna', async () => {
  const app = medPuck(), nu = app.nu();
  const rad = uid => ({ ts: nu - 60000, lat: B4.lat, lon: B4.lon, h: 130.6, n: 30, sd: 0.004, uid, namn: uid });
  app.kor('applyKontroll')({ '-Omin': rad('jag'), '-Oannan': rad('annan') });
  assert.deepEqual(onclick(app.visa('rtk')).filter(k => k.startsWith('kontrollTaBort')).length, 1, 'ingen knapp på någon annans punkt');
  await app.kor("kontrollTaBort('-Oannan')");
  await app.kor("kontrollTaBort('-Oannan')");
  assert.deepEqual(app.skrivet, [], 'någon annans punkt går inte att ta bort');
  await app.kor("kontrollTaBort('-Omin')");
  assert.deepEqual(app.skrivet, [], 'första trycket tar inte bort');
  assert.match(app.main(), /Ta bort punkten [^<]*\? Tryck en gång till/);
  assert.match(app.main(), />Tryck igen</);
  await app.kor("kontrollTaBort('-Omin')");
  assert.deepEqual(app.skrivet, [['-Omin', null]]);
  // En administratör får ta bort allas.
  app.kor('setAdmin(true,"admin@example,com")');
  assert.equal(onclick(app.visa('rtk')).filter(k => k.startsWith('kontrollTaBort')).length, 2);
});

test('mätprov: utloggning kopplar från pucken och tömmer punkterna', () => {
  const app = medPuck();
  mata(app, [gga(), gst()]);
  app.kor('applyKontroll')({ '-Oa': { ts: app.nu(), lat: B4.lat, lon: B4.lon, h: 130.6, n: 30, sd: 0.004, uid: 'jag', namn: 'Jag' } });
  app.kor("rtkForm.text='kvar?'");
  app.visa('rtk');
  app.kor('clearApp()');
  assert.equal(app.kor('puckLage()'), 'ingen');
  assert.equal(app.kor('puck.gga'), null);
  assert.equal(app.kor('kontrollList().length'), 0);
  assert.equal(app.kor('rtkForm.text'), '');
});

test('mätprov: ?demo har en låtsaspuck och en påhittad barmark, och skriver ingenting', async () => {
  const app = medKlocka(undefined, { search: '?demo' }), skrivet = [];
  app.ctx.kontrollWrite = (...a) => { skrivet.push(a); return Promise.resolve(); };
  app.kor('applyKontroll')({ '-Oriktig': { ts: app.nu(), lat: B4.lat, lon: B4.lon, h: 130.6, n: 30, sd: 0.004, uid: 'x', namn: 'Riktig' } });
  assert.equal(app.kor('kontrollList().length'), 0, 'riktiga punkter tas inte in i ?demo');
  assert.match(app.visa('rtk'), /EXEMPELDATA[\s\S]*Barmarken här är påhittad[\s\S]*Starta låtsaspucken/);
  await app.kor('puckAnslut()');
  const rad = sek => app.kor('puckMata')(app.kor('puckDemoRad')(sek));
  rad(1); assert.equal(app.kor('puckLage()'), 'grov');
  rad(4); assert.equal(app.kor('puckLage()'), 'float');
  rad(8); assert.equal(app.kor('puckLage()'), 'fix');
  assert.match(app.visa('rtk'), />Låtsaspuck</);
  app.kor('matStarta()');
  for (let i = 0; i < 30; i++) { app.fram(1 / 60); rad(10 + i); }
  app.fram(1 / 60); app.kor('rtkTick()');
  const k = app.varde('kontrollRakna(Object.assign({brunn:4},mat.res))');
  assert.ok(Math.abs(k.dh - 0.08) < 0.02 && Math.abs(k.dn - 0.42) < 0.02 && Math.abs(k.de - 0.61) < 0.02, JSON.stringify(k));
  await app.kor('rtkSpara()');
  assert.deepEqual(skrivet, []);
  assert.equal(app.kor('kontrollList().length'), 1);
  assert.match(app.visa('rtk'), /1 punkt på mätt mark/);
  assert.deepEqual(utanNat(app.fel), []);
});

test('mätprov: nås från menyn och från Inställningar, och inget om onocoy-uppgifter står i appen', () => {
  const app = medKlocka();
  app.kor('applyLive')(liveVid(app.nu()));
  // Knapparna längst ner på Översikt togs bort 12 december: Mätprov står under Pistmaskin, Medlemmar under Admin.
  app.kor('setAdmin(true,"admin@example,com")');
  assert.doesNotMatch(app.visa('overview'), /go\('rtk'\)|go\('members'\)|go\('pist'\)|go\('panel'\)/);
  assert.match(app.visa('pistinst'), /id="pistmatprov"[\s\S]*?onclick="go\('rtk'\)">Öppna Mätprov<\/button>/);
  app.visa('members'); assert.equal(app.kor('current'), 'members');
  assert.match(app.kor("document.getElementById('botnav').innerHTML"), /<a class="active" onclick="go\('members'\)">/);
  app.visa('overview');
  assert.match(app.kor("document.getElementById('nav').innerHTML"), /go\('rtk'\)/);
  assert.doesNotMatch(app.kor("document.getElementById('botnav').innerHTML"), /go\('rtk'\)/, 'telefonens rad rymmer sex knappar');
  // Korrektionerna hämtar pucken själv. Appen ska inte känna till adress, mountpoint eller lösenord.
  assert.doesNotMatch(appHtml, /clients\.onocoy|servers\.onocoy|mountpoint\s*[:=]|ntrip\w*\s*[:=]/i);
});

/* ---------- Förarvyn: mät medan du kör ---------- */

const PASS_ID = '20261128T110000';   // medKlocka börjar 28 november 2026 11:00 UTC
const KLAR = () => Promise.resolve();
// En inloggad telefon som får mäta åt pb100, med pucken ansluten. Antennen tre meter upp,
// och pucken visar 5 cm för högt, 40 cm för långt norrut och 60 cm för långt österut.
function medPist(val, { konto = 'pb100', maskin = { namn: 'PistenBully 100', antenn: 3, dh: 0.05, dn: 0.4, de: 0.6, aktiv: true } } = {}) {
  const app = medPuck(val), skickat = [], lagen = [], pubSkrivet = [], pubSant = [];
  let svar = KLAR, pubSvar = KLAR;
  // Den publika delen: det som skrivs en post i taget (maskinens ställe, snötemperaturen) och sträckornas tider.
  app.ctx.pubSkriv = (p, d) => { pubSkrivet.push([p, d && JSON.parse(JSON.stringify(d))]); return pubSvar(); };
  app.ctx.pubSkicka = p => { pubSant.push(JSON.parse(JSON.stringify(p))); return pubSvar(); };
  app.ctx.pistSkicka = p => { skickat.push(JSON.parse(JSON.stringify(p))); return svar(); };
  app.ctx.pistNu = (m, d) => { lagen.push([m, d && JSON.parse(JSON.stringify(d))]); return Promise.resolve(); };
  if (maskin) app.kor('applyPistMaskiner')({ pb100: maskin });
  app.kor('applyPistKonto')(konto);
  app.kor('applyPistNat')(true);
  let nr = 0;
  return Object.assign(app, { skickat, lagen, svaraMed: f => { svar = f; }, pubSkrivet, pubSant, svaraPubMed: f => { pubSvar = f; },
    ko: () => JSON.parse(app.lager.get('snokollPistKo') || '{"b":[]}').b,
    // Ett mätvärde från pucken: så här långt norr och öster om brunn 4, med snöytan på den här höjden.
    prov({ n = 0.4, o = 0.6, yta = 130.9, q = 4, sdu = 0.012 } = {}) {
      const kl = '12' + String(Math.floor(nr / 60)).padStart(2, '0') + String(nr % 60).padStart(2, '0') + '.00'; nr++;
      mata(app, [gga(Object.assign({ kl, q, alt: yta + 3 + 0.05 - 35.2 }, app.vid(n, o))), gst(kl, sdu)]);
    },
    sekunder(s) { for (let i = 0; i < s; i++) { app.fram(1 / 60); app.tick(); } } });
}
const b4ruta = app => app.ruta(B4.lat, B4.lon).join(',');
/* Det föraren ser. Gamla vyn Pist togs bort 12 december, och proven som läste
   dess text läser nu förarpanelen: arket med lamporna (pucken, fixen, nätet,
   passet), lampan överst och mätaren. Mätningen är densamma. */
const lampor = app => app.kor('fpLamporHTML()');
const lampa = (app, namn) => { const m = new RegExp(`<div class="fp-lampa"><i class="([^"]*)"></i><span><b>${namn}</b>(?:<small>(.*?)</small>)?</span><span class="v">(.*?)</span></div>`).exec(lampor(app)); return m && { farg: m[1], text: m[2] || '', varde: m[3] }; };

test('pist: ett mätvärde blir snöytans höjd i barmarkens system, i rätt ruta', async () => {
  const app = medPist();
  await app.kor('pistStarta()');
  for (const yta of [130.90, 130.92, 130.91]) app.prov({ yta });
  app.prov({ yta: 135, q: 5 });            // float: räknas inte
  app.prov({ yta: 135, sdu: 0.30 });       // fix, men höjden för osäker
  const p = app.varde('pistBunt()'), k = b4ruta(app);
  // Rättningen har flyttat mätvärdet 40 cm söderut och 60 cm västerut: det hamnar i brunnens ruta.
  assert.deepEqual(Object.keys(p).filter(x => x.startsWith('yta/')), ['yta/' + k]);
  assert.equal(p['yta/' + k].h, 130910, 'medelvärdet i millimeter, minus antennhöjden och rättningen');
  assert.equal(p['yta/' + k].t, Math.round(app.nu() / 1000), 'tiden i sekunder');
  assert.equal(p[`pass/pb100/${PASS_ID}/rutor`], 1);
  const bit = Object.keys(p).find(x => x.startsWith('passdata/'));
  assert.match(bit, new RegExp(`^passdata/pb100/${PASS_ID}/[0-9]{1,5}$`));
  assert.equal(p[bit], `${k},130910,${Math.round(app.nu() / 1000)};`);
  // Samma form som reglerna kräver.
  for (const x of Object.keys(p).filter(x => x.startsWith('yta/'))) assert.match(x, /^yta\/-?[0-9]{1,5},-?[0-9]{1,5}$/);
  assert.equal(app.kor('pistBunt()'), null, 'inget nytt att skicka');
});

test('pist: kommer maskinen tillbaka till en ruta gäller den senaste ytan, inte ett medelvärde', async () => {
  const app = medPist();
  await app.kor('pistStarta()');
  app.prov({ yta: 130.90 });
  app.fram(1);                              // en minut senare, efter fräsen
  app.prov({ yta: 130.70 }); app.prov({ yta: 130.72 });
  assert.equal(app.varde('pistBunt()')['yta/' + b4ruta(app)].h, 130710);
});

test('pist: utan pass, eller utan fix, mäts ingenting', async () => {
  const app = medPist();
  app.prov();                               // inget pass startat
  assert.equal(app.kor('pist.andrade.size'), 0);
  await app.kor('pistStarta()');
  for (let i = 0; i < 5; i++) app.prov({ q: 5 });
  assert.equal(app.kor('pistBunt()'), null);
  app.visa('panel');
  assert.equal(app.kor('fpStatus().t'), 'RTK float');
  assert.equal(app.kor('fpMatare().ord'), 'Inget djup mäts');
  assert.deepEqual(lampa(app, 'RTK float'), { farg: 'gul', text: 'Korrektioner kommer, men inte fix än. Inget djup mäts.', varde: '' });
  assert.equal(lampa(app, 'Pista').varde, '0 rutor');
});

test('pist: starten skickar passet med antennhöjden och rättningen som gällde', async () => {
  const app = medPist();
  app.kor("pistUppdrag('spara')");
  await app.kor('pistStarta()');
  assert.deepEqual(app.skickat, [{ [`pass/pb100/${PASS_ID}`]: { start: app.nu(), uppdrag: 'spara', antenn: 3, dh: 0.05, dn: 0.4, de: 0.6 } }]);
  await vanta();
  assert.deepEqual(app.ko(), [], 'kön är tom när databasen tagit emot');
  assert.match(app.visa('panel'), /<button class="pa" aria-pressed="true" onclick="fpUpp\('spara'\)">/);
  assert.equal(lampa(app, 'Spåra').text, 'Sedan 12:00.');
  app.kor("pistUppdrag('pista')");
  assert.deepEqual([app.kor('pist.pass.uppdrag'), app.kor('pist.uppdrag')], ['spara', 'spara'], 'uppdraget går inte att byta mitt i passet');
});

test('pist: sändningarna går i tur och ordning och tas ur kön först när de kommit fram', async () => {
  const app = medPist();
  await app.kor('pistStarta()'); await vanta();
  app.svaraMed(() => new Promise(() => { }));           // nätet är borta: inget svar kommer
  app.prov(); app.sekunder(15);
  assert.equal(app.skickat.length, 2);
  assert.equal(app.ko().length, 1, 'sändningen ligger kvar i telefonen tills den kommit fram');
  app.prov({ n: 5 }); app.sekunder(15);
  app.prov({ n: 10 }); app.sekunder(15);
  assert.equal(app.skickat.length, 2, 'nästa skickas inte förrän den första är framme');
  assert.equal(app.ko().length, 3);
  assert.equal(lampa(app, 'Nät').varde, '3 väntar');
  // Sidan laddas om: kön och passet finns kvar i telefonen och skickas i samma ordning.
  const kvar = app.ko(), sistN = app.kor('pist.pass.sistN');
  const ny = medPist({ lagrat: Object.fromEntries(app.lager) });
  assert.deepEqual(ny.skickat[0], kvar[0].p, 'den äldsta sändningen först');
  await vanta(); await vanta(); await vanta();
  assert.deepEqual(ny.skickat, kvar.map(x => x.p));
  assert.deepEqual(ny.ko(), []);
  assert.equal(ny.kor('pist.pass.id'), PASS_ID, 'passet fortsätter');
  assert.match(ny.visa('panel'), /<b>Fortsätt<\/b><small>pausat<\/small><\/button>/);
  // Efter omladdningen får nästa bit i loggen ett nytt nummer, inte ett som redan är använt.
  await ny.kor('pistStarta()');
  ny.prov({ n: 20 });
  const bit = Object.keys(ny.varde('pistBunt()')).find(x => x.startsWith('passdata/'));
  assert.ok(+bit.split('/').pop() > sistN, bit + ' ska ha högre nummer än ' + sistN);
});

test('pist: loggens bitar numreras efter tiden, så att de inte krockar om telefonen glömt var den var', async () => {
  const app = medPist();
  await app.kor('pistStarta()'); await vanta();
  app.prov(); app.sekunder(15); await vanta();
  app.prov({ n: 5 }); app.sekunder(15); await vanta();
  const anvanda = app.skickat.flatMap(p => Object.keys(p)).filter(k => k.startsWith('passdata/')).map(k => +k.split('/').pop());
  assert.deepEqual(anvanda, [15, 30]);
  // Telefonen sparade passet men inte den sista biten (sidan stängdes mitt i).
  const lagrat = Object.fromEntries(app.lager), pass = JSON.parse(lagrat.snokollPistPass);
  pass.sistN = -1; lagrat.snokollPistPass = JSON.stringify(pass);
  const ny = medPist({ lagrat });
  ny.fram(2);                               // två minuter har gått sedan passet började
  await ny.kor('pistStarta()');
  ny.prov({ n: 20 });
  const bit = Object.keys(ny.varde('pistBunt()')).find(x => x.startsWith('passdata/'));
  assert.equal(+bit.split('/').pop(), 120, 'sekunder sedan passets start');
});

test('pist: säger databasen nej ligger mätningen kvar, och appen säger det', async () => {
  const app = medPist();
  app.svaraMed(() => Promise.reject({ code: 'PERMISSION_DENIED' }));
  await app.kor('pistStarta()'); await vanta();
  assert.equal(app.ko().length, 1);
  assert.deepEqual(lampa(app, 'Databasen säger nej'), { farg: 'rod', text: 'Databasen tog inte emot mätningen. Den ligger kvar i telefonen. Säg till en administratör.', varde: '1 väntar' });
  app.prov(); app.sekunder(30);
  assert.equal(app.skickat.length, 1, 'inga nya försök förrän något ändrats');
  assert.equal(app.ko().length, 2, 'men mätningarna fortsätter läggas i kön');
  // Administratören rättar till det: maskinens inställning kommer på nytt, och sändningen går.
  app.svaraMed(KLAR);
  app.kor('applyPistMaskiner')({ pb100: { namn: 'PistenBully 100', antenn: 3, aktiv: true } });
  app.sekunder(5); await vanta(); await vanta();
  assert.deepEqual(app.ko(), []);
  // Ett vanligt nätfel provas igen av sig självt.
  app.svaraMed(() => Promise.reject(new Error('nätet')));
  app.prov({ n: 3 }); app.sekunder(15); await vanta();
  assert.deepEqual([lampa(app, 'Nät').farg, lampa(app, 'Nät').text], ['gul', 'Sändningen gick inte fram. Försöker igen.']);
  app.svaraMed(KLAR); app.sekunder(5); await vanta();
  assert.deepEqual(app.ko(), []);
});

test('pist: läget skickas var femte sekund med databasens klocka, och aldrig ett gammalt läge', async () => {
  const app = medPist();
  const [gx, gy] = app.ruta(B4.lat, B4.lon);
  app.kor('barTaEmot')(BARFIL([[gx, gy, 130500, 3, 10]]));
  await app.kor('pistStarta()');
  app.prov({ yta: 130.82 });
  app.sekunder(4);
  assert.deepEqual(app.lagen, [], 'inte oftare än var femte sekund');
  app.prov({ yta: 130.82 }); app.sekunder(1);
  const [maskin, d] = app.lagen[0];
  assert.equal(maskin, 'pb100');
  assert.deepEqual(d.ts, { '.sv': 'timestamp' }, 'tiden sätts av databasen, inte av telefonen');
  assert.deepEqual([d.q, d.sdu, d.djup, d.uppdrag, d.pass], [4, 12, 320, 'pista', PASS_ID]);
  assert.ok(Math.abs(d.lat - B4.lat) < 2e-7 && Math.abs(d.lon - B4.lon) < 2e-7, 'läget är rättat till barmarkens system');
  assert.deepEqual(Object.keys(d).filter(k => !['ts', 'lat', 'lon', 'q', 'sdu', 'djup', 'uppdrag', 'pass'].includes(k)), [], 'bara fält som reglerna känner');
  // Pucken tystnar: maskinen syns som igång, men utan läge.
  app.sekunder(10);
  const sist = app.lagen[app.lagen.length - 1][1];
  assert.deepEqual([sist.q, 'lat' in sist, 'lon' in sist, 'djup' in sist], [0, false, false, false]);
  // Utan nät skickas inget läge alls, och inget sparas för att skickas senare.
  const n = app.lagen.length;
  app.kor('applyPistNat')(false); app.prov(); app.sekunder(10);
  assert.equal(app.lagen.length, n);
  assert.deepEqual([lampa(app, 'Inget nät').farg, lampa(app, 'Inget nät').text], ['rod', 'Mätningarna väntar i telefonen.']);
});

/* ---------- barmarken mellan de körda linjerna ---------- */

// Två körda linjer i nord–sydlig riktning, sju meter isär, med olika höjd.
const tvaLinjer = (x0 = 0, bredd = 7, h1 = 130000, h2 = 130700) => {
  const c = [];
  for (let y = 0; y < 12; y++) { c.push([x0, y, h1, 3, 10]); c.push([x0 + bredd, y, h2, 3, 10]); }
  return c;
};
const framVid = (app, gx, gy) => app.varde(`bar.fram.get(${JSON.stringify(gx + ',' + gy)})||null`);

test('barmarken: mellan två körda linjer räknas marken rakt fram, tvärs över gatan', () => {
  const app = medPuck();
  assert.equal(app.kor('barTaEmot')(BARFIL(tvaLinjer())), '');
  // Mitt i gatan, på rad 5: från 130,000 vid x=0 till 130,700 vid x=7.
  for (const [gx, h] of [[1, 130.1], [3, 130.3], [6, 130.6]]) {
    const f = framVid(app, gx, 5);
    assert.ok(f && Math.abs(f.h - h) < 0.03, `ruta ${gx},5: ${f && f.h} ska vara nära ${h}`);
    assert.ok(f.spann <= 10);
  }
  assert.equal(framVid(app, 0, 5), null, 'en mätt ruta är inte framräknad');
  assert.equal(framVid(app, 9, 5), null, 'utanför linjerna räknas inget fram');
  // Längs en linje räknas inget fram: en lucka i samma körning är inte ett tvärsnitt av gatan.
  const lucka = tvaLinjer().filter(([gx, gy]) => !(gx === 0 && gy >= 4 && gy <= 7));
  app.kor('barTaEmot')(BARFIL(lucka.filter(([gx]) => gx === 0)));
  assert.equal(framVid(app, 0, 5), null);
});

test('barmarken: för långt mellan linjerna, eller skog emellan, räknas inte fram', () => {
  const app = medPuck();
  app.kor('barTaEmot')(BARFIL(tvaLinjer(0, 13)));           // tretton meter: där behövs en utfyllnad
  assert.equal(app.kor('bar.fram.size'), 0);
  app.kor('barTaEmot')(BARFIL(tvaLinjer(0, 7)));
  assert.ok(app.kor('bar.fram.size') > 50);
  // Barmarkens gräns är tio meter. Snöytan mellan dragen har en egen, kortare, och den får inte smitta hit.
  app.kor('barTaEmot')(BARFIL(tvaLinjer(0, 10)));
  assert.ok(app.kor('bar.fram.size') > 50, 'tio meter räknas fram');
  app.kor('barTaEmot')(BARFIL(tvaLinjer(0, 11)));
  assert.equal(app.kor('bar.fram.size'), 0, 'elva meter räknas inte fram');
  // Ett område som inte är spårgata mitt emellan linjerna (en trädö): ingenting räknas fram över det.
  const M = app.M, O = [58.503781, 13.087922], p = (x, y) => [O[0] + y / M.lat, O[1] + x / M.lon];
  app.kor('barTaEmot')(BARFIL(tvaLinjer(0, 7), { areas: [{ pts: [p(2.2, -3), p(4.8, -3), p(4.8, 15), p(2.2, 15)] }] }));
  assert.equal(app.kor('bar.fram.size'), 0);
});

test('barmarken: förarvyn räknar djup på framräknad mark, Mätprov gör det inte', async () => {
  const app = medPist(undefined, { maskin: { namn: 'PistenBully 100', antenn: 3, aktiv: true } });
  const [gx, gy] = app.ruta(B4.lat, B4.lon);
  // Två linjer, tre meter väster och fyra meter öster om brunn 4, båda på 130,000 m.
  const c = [];
  for (let y = -6; y <= 6; y++) { c.push([gx - 3, gy + y, 130000, 3, 10]); c.push([gx + 4, gy + y, 130000, 3, 10]); }
  app.kor('barTaEmot')(BARFIL(c));
  const b = app.varde(`barVid(${B4.lat},${B4.lon},true)`);
  assert.deepEqual([b.avst, b.fram, Math.round(b.h * 1000)], [0, true, 130000]);
  assert.equal(app.kor(`barVid(${B4.lat},${B4.lon})`), null, 'utan medFram finns ingen mätt mark inom två meter');
  // Förarvyn: 32 cm snö mitt i gatan, och den säger att barmarken är framräknad.
  await app.kor('pistStarta()');
  app.prov({ n: 0, o: 0, yta: 130.27 });    // maskinen här har ingen rättning, så provets 5 cm blir kvar: 130,32 m
  assert.ok(Math.abs(app.kor('pistDjup()') - 0.32) < 0.001, String(app.kor('pistDjup()')));
  app.visa('panel');
  assert.equal(Math.round(app.kor('fpMatare().v')), 32);
  assert.equal(lampa(app, 'RTK-fix').text, 'Snödjupet mäts. Barmarken är framräknad här.');
  // Också sträckans sammanfattning räknar med den framräknade marken.
  const strack = Object.entries(app.varde('pistBunt()')).filter(([k]) => k.startsWith('strack/'));
  assert.deepEqual(strack.map(([, v]) => [v.d, v.n]), [[320, 1]]);
  // Mätprov: samma punkt räknas inte i höjd.
  app.kor('applyKontroll')({ '-Oa': { ts: app.nu() - 60000, lat: B4.lat, lon: B4.lon, h: 130.07, n: 30, sd: 0.004, uid: 'jag', namn: 'Jag' } });
  assert.equal(app.varde('kontrollSumma()').nh, 0, 'en kontrollpunkt på framräknad mark räknas inte i höjd');
});

test('barmarken: filen i appen går att läsa in, och det mesta av gatan blir känt', () => {
  const app = medPuck();
  const fil = JSON.parse(fs.readFileSync(new URL('../app/barmark.json', import.meta.url), 'utf8'));
  assert.equal(app.kor('barTaEmot')(fil), '');
  const matta = app.kor('bar.rutor.size'), fram = app.kor('bar.fram.size');
  assert.equal(matta, fil.cells.length);
  assert.ok(fram > matta * 0.5, `${fram} framräknade rutor mot ${matta} mätta`);
  // Ingen framräknad ruta ligger orimligt: alla inom spannet av de mätta höjderna.
  const h = fil.cells.map(c => c[2] / 1000), lo = Math.min(...h), hi = Math.max(...h);
  assert.ok(app.varde('[...bar.fram.values()]').every(f => f.h >= lo && f.h <= hi && f.spann <= 10));
  assert.match(appKod, /const BAR_URL='\.\/barmark\.json'/, 'barmarken hämtas från appens egen adress');
});

/* ---------- snödjupet per sträcka, och kartan ---------- */

test('spåret: delas i sträckor om tio meter längs varvet', () => {
  const app = medPuck();
  const antal = app.kor('sparAntalSeg()'), spar = app.varde('TRACK.pts');
  assert.ok(antal > 225 && antal < 240, antal + ' sträckor på ett varv om drygt 2,3 km');
  assert.equal(app.kor(`sparSeg(${spar[0][0]},${spar[0][1]})`), 0);
  const meter = (a, b) => Math.hypot((a[0] - b[0]) * app.M.lat, (a[1] - b[1]) * app.M.lon);
  for (const seg of [0, 57, antal - 2]) {
    const pts = app.varde(`sparBit(${seg})`);
    let langd = 0; for (let i = 1; i < pts.length; i++) langd += meter(pts[i], pts[i - 1]);
    assert.ok(Math.abs(langd - 10) < 0.01, `sträcka ${seg} är ${langd} m`);
    // Mitt på sträckan hör till sträckan.
    const mitt = pts[Math.floor(pts.length / 2)];
    assert.ok(Math.abs(app.kor(`sparSeg(${mitt[0]},${mitt[1]})`) - seg) <= 1);
  }
});

test('pist: sträckans sammanfattning följer med rutorna, i samma form som reglerna kräver', async () => {
  const app = medPist();
  const [gx, gy] = app.ruta(B4.lat, B4.lon);
  // Barmarken är mätt på 130,000 m i en rad rutor norrut från brunn 4.
  app.kor('barTaEmot')(BARFIL(Array.from({ length: 8 }, (_, i) => [gx, gy + i, 130000, 3, 10])));
  await app.kor('pistStarta()');
  const djup = [0.30, 0.34, 0.20, 0.46];
  djup.forEach((d, i) => app.prov({ n: 0.4 + i, yta: 130 + d }));     // en ruta norrut per mätvärde
  let p = app.varde('pistBunt()');
  const S = Object.entries(p).filter(([k]) => k.startsWith('strack/'));
  assert.ok(S.length >= 1 && S.length <= 2, 'fyra meter ryms i en eller två sträckor');
  for (const [k, v] of S) {
    assert.match(k, /^strack\/[0-9]{1,4}$/);
    assert.deepEqual(Object.keys(v).sort(), ['d', 'min', 'n', 't']);
    assert.ok(Number.isInteger(v.d) && Number.isInteger(v.min) && v.min <= v.d && v.t === Math.round(app.nu() / 1000));
  }
  assert.equal(S.reduce((a, [, v]) => a + v.n, 0), 4, 'varje ruta räknas en gång');
  assert.equal(Math.min(...S.map(([, v]) => v.min)), 200, 'det tunnaste stället, i millimeter');
  if (S.length === 1) assert.equal(S[0][1].d, 320, 'medianen av 20, 30, 34 och 46 cm');
  // Maskinen kör över den tunna rutan igen efter att ha lagt på snö: rutan byts, den räknas inte två gånger.
  app.fram(1);
  app.prov({ n: 2.4, yta: 130.40 });
  p = app.varde('pistBunt()');
  const S2 = Object.entries(p).filter(([k]) => k.startsWith('strack/'));
  assert.equal(S2.length, 1);
  assert.ok(S2[0][1].min >= 300, 'det tunnaste är inte längre 20 cm: ' + S2[0][1].min);
  // Utan känd barmark blir det ingen sammanfattning, men rutan sparas.
  app.prov({ n: 30.4, yta: 130.4 });
  p = app.varde('pistBunt()');
  assert.deepEqual(Object.keys(p).filter(k => k.startsWith('strack/')), []);
  assert.equal(Object.keys(p).filter(k => k.startsWith('yta/')).length, 1);
});

test('snödjupets färger: fem steg efter förarnas mål, hela centimeter som visas, och nyans inom steget', () => {
  const app = laddaApp();
  const steg = d => app.kor('djupSteg')(d).klass, F = d => app.kor('djupFarg')(d);
  const rgb = h => [1, 3, 5].map(j => parseInt(h.slice(j, j + 2), 16));
  // Under 20 alldeles för lite (mörkrött), 20–40 för lite, 40–70 okej, 70–100 perfekt, över en meter blått.
  // Steget följer talet som visas.
  assert.deepEqual([0, 0.19, 0.194, 0.195, 0.20, 0.39, 0.394, 0.395, 0.40, 0.694, 0.695, 0.70, 0.99, 1.00, 1.004, 1.006, 2].map(steg),
    ['kris', 'kris', 'kris', 'lite', 'lite', 'lite', 'lite', 'okej', 'okej', 'okej', 'bra', 'bra', 'bra', 'bra', 'bra', 'mycket', 'mycket']);
  assert.equal(steg(-0.1), 'kris');
  assert.deepEqual(['kris', 'lite', 'okej', 'bra', 'mycket'].map(k => app.varde('DJUP_STEG').find(s => s.klass === k).ord), ['Alldeles för lite', 'För lite', 'Okej', 'Perfekt', 'Över en meter']);
  // Under 40 är båda de röda stegen, under 20 bara det mörka, avgjort som stegen.
  assert.deepEqual([0.05, 0.194, 0.195, 0.394, 0.395].map(d => [app.kor('djupKris')(d), app.kor('djupForLite')(d)]),
    [[true, true], [true, true], [false, true], [false, true], [false, false]]);
  // Stegens ändar, och utanför dem stannar färgen.
  assert.deepEqual([0, -0.2, 0.20, 0.40, 0.70, 1.00, 1.50, 3].map(F), ['#5c0a0a', '#5c0a0a', '#dc2626', '#f59e0b', '#86efac', '#16a34a', '#2563eb', '#2563eb']);
  // Under 20 cm är mörkrött: mörkare än allt i 20–40, och rött.
  const ljus = h => rgb(h).reduce((a, b) => a + b, 0);
  for (const d of [0, 0.1, 0.19]) { const [r, g, b] = rgb(F(d)); assert.ok(r > g + 50 && r > b + 50 && ljus(F(d)) < ljus(F(0.2)) - 60, 'mörkrött ' + d); }
  assert.equal(F(null), '#22314a');
  assert.equal(F(NaN), '#22314a');
  // Nyans: 22 och 34 cm är båda röda men inte samma röda, och 3 och 17 cm inte samma mörkröda.
  const [r22, r34] = [rgb(F(0.22)), rgb(F(0.34))];
  assert.notDeepEqual(r22, r34);
  assert.notDeepEqual(rgb(F(0.03)), rgb(F(0.17)));
  for (const [r, g, b] of [r22, r34]) assert.ok(r > g + 60 && r > b + 60, 'rött');
  for (const d of [0.45, 0.65]) { const [r, g, b] = rgb(F(d)); assert.ok(r > 200 && g > 150 && b < 120, 'gult ' + d); }
  for (const d of [0.75, 0.95]) { const [r, g, b] = rgb(F(d)); assert.ok(g > r + 40 && g > b + 40, 'grönt ' + d); }
  for (const d of [1.1, 1.4]) { const [r, g, b] = rgb(F(d)); assert.ok(b > r + 60 && b > g + 30, 'blått ' + d); }
  // Gränserna syns: precis under och precis över skiljer sig mer än nyansen inom ett steg.
  const avst = (a, b) => Math.hypot(...rgb(F(a)).map((v, j) => v - rgb(F(b))[j]));
  for (const g of [0.20, 0.40, 0.70, 1.01]) assert.ok(avst(g - 0.011, g) > 60, 'gränsen vid ' + g);
});

test('kartan: snödjupet per sträcka får färg efter djupet, och gammalt ritas streckat', () => {
  const app = medPist(), sek = Math.round(app.nu() / 1000);
  assert.equal(app.kor('snoLegendHTML()'), '', 'utan mätningar syns ingen förklaring');
  app.kor('applyPistStrack')({
    10: { d: 150, min: 90, n: 12, t: sek - 60 }, 11: { d: 550, min: 300, n: 14, t: sek - 60 }, 12: { d: 850, min: 520, n: 9, t: sek - 2 * 86400 },
    15: { d: 1200, min: 1000, n: 9, t: sek - 60 },
    x: { d: 1, t: sek }, 9999: { d: 1, t: sek }, 13: { d: 'djupt', t: sek }, 14: null
  });
  const S = app.varde('snoSegment()');
  const F = d => app.kor('djupFarg')(d);
  assert.deepEqual(S.map(s => [s.seg, s.farg, s.gammal]), [[10, F(0.15), false], [11, F(0.55), false], [12, F(0.85), true], [15, F(1.2), false]]);
  assert.deepEqual(S.map(s => app.kor('djupSteg')(s.d).klass), ['kris', 'okej', 'bra', 'mycket']);
  assert.ok(S.every(s => s.pts.length >= 2));
  const sam = app.varde('snoSammanfattning()');
  assert.deepEqual([sam.n, sam.d, sam.tunnast, sam.gamla], [4, 0.7, 0.09, 1]);
  const html = app.visa('map');
  assert.match(html, /id="snoLegend">[\s\S]*linear-gradient\(90deg,#5c0a0a,#991b1b\)[\s\S]*Under 20 cm · alldeles för lite[\s\S]*linear-gradient\(90deg,#dc2626,#f87171\)[\s\S]*20–40 cm · för lite[\s\S]*40–70 cm · okej[\s\S]*70–100 cm · perfekt[\s\S]*Över 1 m[\s\S]*4 av \d+ sträckor, median 70 cm, tunnast 9 cm [\s\S]*Streckat är äldre än ett dygn\./);
  assert.doesNotMatch(html, /undefined|NaN/);
  // I ?demo tas inget in.
  const demo = laddaApp({ search: '?demo' });
  demo.kor('applyPistStrack')({ 10: { d: 150, t: sek } });
  assert.equal(demo.kor('snoSegment().length'), 0);
});

test('kartan: maskinen ritas bara när den har ett läge, och ett gammalt läge tonas ner', () => {
  const app = medPist();
  app.kor('applyPistNu')({ pb100: { ts: app.nu() - 3000, q: 4, lat: B4.lat, lon: B4.lon, djup: 324, uppdrag: 'spara' }, "x');alert(1);('": { ts: app.nu(), q: 4, lat: 1, lon: 1 } });
  let M = app.varde('snoMaskiner()');
  assert.deepEqual(M.map(m => [m.id, m.namn, m.gammal, m.djup, m.uppdrag]), [['pb100', 'PistenBully 100', false, 0.324, 'Spåra']]);
  assert.deepEqual(M[0].lage, [B4.lat, B4.lon]);
  assert.match(app.visa('map'), /id="snoLegend">[\s\S]*Pistmaskin/);
  app.fram(1);
  assert.equal(app.varde('snoMaskiner()')[0].gammal, true, 'efter en minut utan nytt läge');
  // Långt från spåret skickas inget läge: maskinen finns, men ritas inte.
  app.kor('applyPistNu')({ pb100: { ts: app.nu(), q: 1 } });
  M = app.varde('snoMaskiner()');
  assert.deepEqual([M.length, M[0].lage], [1, null]);
});

test('pist: långt från spåret sparas inga rutor, och var telefonen är skickas inte', async () => {
  const app = medPist();
  await app.kor('pistStarta()');
  // 800 meter österut, med fix: någon har glömt att stoppa passet och åkt hem.
  app.prov({ o: 800 }); app.prov({ o: 800 });
  assert.equal(app.kor('pistBunt()'), null, 'inga rutor utanför anläggningen');
  app.sekunder(4); app.prov({ o: 800 }); app.sekunder(1);
  let d = app.lagen[app.lagen.length - 1][1];
  assert.deepEqual([d.q, 'lat' in d, 'lon' in d, 'djup' in d], [4, false, false, false], 'maskinen syns som igång, men inte var');
  app.visa('panel');
  assert.equal(app.kor('fpStatus().t'), 'Inte vid spåret');
  assert.equal(app.kor('fpMatare().ord'), 'Inte vid spåret');
  assert.match(lampa(app, 'Inte vid spåret').text, /^\d+ m från spårlinjen\. Inget mäts och inget skickas\.$/);
  // Samma sak utan korrektioner, som när förarvyn provas hemma.
  app.sekunder(4); app.prov({ o: 800, q: 1 }); app.sekunder(1);
  d = app.lagen[app.lagen.length - 1][1];
  assert.deepEqual([d.q, 'lat' in d, 'lon' in d], [1, false, false]);
  // Tillbaka vid spåret skickas läget igen, och rutorna mäts.
  app.sekunder(4); app.prov(); app.sekunder(1);
  d = app.lagen[app.lagen.length - 1][1];
  assert.ok(Math.abs(d.lat - B4.lat) < 2e-7 && Math.abs(d.lon - B4.lon) < 2e-7);
  assert.equal(app.kor('pistRutorAntal()'), 1, 'bara rutan vid spåret är mätt');
  // Gränsen: femtio meter från spårlinjen räknas som på anläggningen, hundra gör det inte.
  assert.ok(app.kor(`sparAvst(${B4.lat},${B4.lon})`) < 15, 'brunn 4 ligger vid spåret');
  const langt = app.vid(0, 800);
  assert.ok(app.kor(`sparAvst(${langt.lat},${langt.lon})`) > 500);
});

test('pist: djupet visas bara med fix på mätt mark, och färgen följer gränserna', async () => {
  const app = medPist();
  const [gx, gy] = app.ruta(B4.lat, B4.lon);
  app.kor('barTaEmot')(BARFIL([[gx, gy, 130000, 3, 10]]));
  await app.kor('pistStarta()');
  app.visa('panel');
  const matare = () => { const M = app.kor('fpMatare()'); return [M.v == null ? null : Math.round(M.v), M.klass || null, M.ord]; };
  for (const [yta, klass, ord, cm] of [[130.15, 'kris', 'Alldeles för lite', 15], [130.30, 'lite', 'För lite', 30], [130.55, 'okej', 'Okej', 55], [130.85, 'bra', 'Perfekt', 85], [131.20, 'mycket', 'Över en meter', 120]]) {
    app.prov({ yta });
    assert.deepEqual(matare(), [cm, klass, ord]);
  }
  app.prov({ yta: 130.35, n: 30 });         // trettio meter bort: barmarken är inte känd där
  assert.deepEqual(matare(), [null, null, 'Barmarken okänd här']);
  app.prov({ yta: 130.35, o: 2.1 });        // en och en halv meter från den mätta rutan: grannens höjd duger inte
  assert.equal(app.kor('pistDjup()'), null);
  assert.deepEqual(matare(), [null, null, 'Barmarken okänd här']);
  app.prov({ yta: 130.35, q: 5 });
  assert.deepEqual(matare(), [null, null, 'Inget djup mäts']);
  app.fram(10 / 60);
  assert.equal(app.kor('fpMatare().v'), null);
  assert.equal(app.kor('fpStatus().t'), 'Pucken svarar inte');
  assert.deepEqual(utanNat(app.fel), []);
});

test('pist: stoppa avslutar passet, tar bort läget och frågar hur det blev', async () => {
  const app = medPist();
  await app.kor('pistStarta()'); await vanta();
  app.prov(); app.prov({ n: 5 });
  app.fram(2);
  app.kor('pistStoppa()'); await vanta();
  const sist = app.skickat[app.skickat.length - 1];
  assert.equal(sist[`pass/pb100/${PASS_ID}/slut`], app.nu());
  assert.equal(sist[`pass/pb100/${PASS_ID}/rutor`], 2);
  assert.equal(Object.keys(sist).filter(k => k.startsWith('yta/')).length, 2, 'det sista som mättes följer med');
  assert.deepEqual(app.lagen[app.lagen.length - 1], ['pb100', null], 'läget tas bort');
  assert.equal(app.kor('!!puck.dev'), true, 'pucken behålls (26 december)');
  assert.equal(app.lager.has('snokollPistPass'), false);
  // Frågan ställs i förarpanelen (fpBetyg), och uppdragen går att välja igen.
  assert.deepEqual(app.varde('pist.svarFor'), { id: PASS_ID, rutor: 2 });
  const html = app.visa('panel');
  assert.match(html, /<div class="fp-upp vantar" id="fp_upp"/);
  assert.match(html, /Välj uppdrag för att starta/);
  app.kor("pistSvar('isigt')"); await vanta();
  assert.deepEqual(app.skickat[app.skickat.length - 1], { [`pass/pb100/${PASS_ID}/svar`]: 'isigt' });
  assert.equal(app.kor('pist.svarFor'), null);
  app.kor("pistSvar('toppen')");
  assert.equal(app.kor('pist.svarFor'), null);
});

test('pist: den som inte är tillagd kan inte starta, och ser sitt id', async () => {
  let app = medPist(undefined, { konto: null });
  // Skälet, med kontots id, står under Inställningar (förut i gamla Pist). Panelen säger det kort, och knapparna är låsta.
  assert.match(app.visa('pistinst'), /id="pisthinder"[\s\S]*inte upplagd för att mäta[\s\S]*Ditt id: <code[^>]*>jag<\/code>/);
  assert.match(app.visa('efter'), /inte upplagd för att mäta[\s\S]*Ditt id: <code[^>]*>jag<\/code>/);
  const panel = app.visa('panel');
  assert.match(panel, /Den här telefonen är inte upplagd för att mäta\./);
  assert.equal(panel.split('onclick="fpUpp(').length - 1, 4);
  assert.equal(panel.split(/onclick="fpUpp\('\w+'\)" disabled>/).length - 1, 4, 'alla fyra uppdragen är låsta');
  await app.kor("fpUpp('pista')");
  await app.kor('pistStarta()');
  assert.deepEqual(app.skickat, []);
  assert.equal(app.kor('pist.pass'), null);
  // Läsningen nekas (reglerna inte utlagda, eller inte medlem).
  app.kor('applyPistKonto')(null, true);
  assert.match(app.visa('pistinst'), /id="pisthinder"[\s\S]*Databasen svarar nej/);
  // Tillagd, men maskinen är inte upplagd, eller är avstängd.
  app = medPist(undefined, { maskin: null });
  assert.match(app.visa('pistinst'), /Maskinen <b>pb100<\/b> är inte upplagd än/);
  app = medPist(undefined, { maskin: { namn: 'PistenBully 100', antenn: 3, aktiv: false } });
  assert.match(app.visa('pistinst'), /Maskinen är avstängd av en administratör/);
  assert.match(app.visa('panel'), /Maskinen är avstängd av en administratör/);
  // Den som får mäta har inget sådant kort.
  assert.doesNotMatch(medPist().visa('pistinst'), /id="pisthinder"|id="pistko"/);
  await app.kor('pistStarta()');
  assert.deepEqual(app.skickat, []);
  // Ett konto som pekar på något som inte är ett maskin-id räknas inte.
  app = medPist(undefined, { konto: "x');alert(1);('" });
  assert.equal(app.kor('pist.konto'), 'nej');
});

test('pist: osända mätningar från ett annat konto rörs inte och skickas inte', async () => {
  const andras = JSON.stringify({ uid: 'någon-annan', b: [{ p: { 'yta/1,1': { h: 130000, t: 1795900000 } } }] });
  const app = medPist({ lagrat: { snokollPistKo: andras } });
  assert.deepEqual(app.skickat, []);
  // Panelen säger varför den inte går att starta, och var det går att göra något åt.
  const panel = app.visa('panel');
  assert.match(panel, /Osända mätningar från ett annat konto ligger i telefonen\. Se Inställningar\./);
  assert.equal(panel.split(/onclick="fpUpp\('\w+'\)" disabled>/).length - 1, 4);
  await app.kor("fpUpp('pista')");
  await app.kor('pistStarta()');
  assert.equal(app.kor('pist.pass'), null, 'inget pass startas ovanpå någon annans kö');
  assert.equal(app.lager.get('snokollPistKo'), andras);
  // Kortet står under Pistmaskin → Inställningar (förut överst i gamla Pist), med två tryck.
  let html = app.visa('pistinst');
  assert.match(html, /id="pistko"[\s\S]*<b>1 osända sändningar<\/b> ligger i telefonen\.[\s\S]*<button class="linkbtn" onclick="pistKoSlang\(\)">Släng dem<\/button>/);
  app.kor('pistKoSlang()');
  assert.equal(app.lager.get('snokollPistKo'), andras, 'första trycket slänger inte');
  assert.match(app.main(), /onclick="pistKoSlang\(\)">Tryck igen för att ta bort<\/button>[\s\S]*<p class="mt-msg fel">Slänga de osända mätningarna från det andra kontot\? Tryck en gång till\.<\/p>/);
  app.kor('pistKoSlang()');
  assert.equal(app.lager.has('snokollPistKo'), false);
  html = app.main();
  assert.match(html, /id="pistko"[\s\S]*<p class="mt-msg">Slängda\.<\/p>/);
  assert.doesNotMatch(html, /pistKoSlang\(\)/, 'knappen är borta när det inte finns något att slänga');
  assert.doesNotMatch(app.visa('panel'), /Osända mätningar/);
  await app.kor('pistStarta()');
  assert.equal(app.kor('pist.pass.id'), PASS_ID);
});

test('pist: utloggning nollställer vyn men låter kön ligga kvar i telefonen', async () => {
  const app = medPist();
  app.svaraMed(() => new Promise(() => { }));
  await app.kor('pistStarta()');
  app.prov(); app.sekunder(15);
  const ko = app.lager.get('snokollPistKo');
  app.kor('clearApp()');
  assert.equal(app.kor('pist.konto'), 'vantar');
  assert.equal(app.kor('pist.pass'), null);
  assert.equal(app.kor('pistKo.length'), 0);
  assert.equal(app.lager.get('snokollPistKo'), ko);
});

test('pist: administratören lägger upp maskinen och vilka som får mäta', async () => {
  const app = medPist(undefined, { konto: null, maskin: null }), gjort = [];
  app.ctx.pistAdmin = (adress, data) => { gjort.push([adress, JSON.parse(JSON.stringify(data))]); return Promise.resolve(); };
  // Kortet står under Admin sedan 9 december. Utan administratör finns varken kortet eller länken dit.
  for (const vy of ['panel', 'efter', 'pistinst', 'maskin']) assert.doesNotMatch(app.visa(vy), /Maskinen och vilka som får mäta/, 'bara administratörer ser inställningarna: ' + vy);
  assert.equal(app.kor('current'), 'start', 'Admins vy visas inte för andra');
  app.kor('setAdmin(true,"admin@example,com")');
  app.kor('applyPistKonton')({ annan123: 'pb100', "x');alert(1);('": 'pb100' });
  assert.match(app.visa('pistinst'), /id="pistmaskinlank"[\s\S]*?onclick="go\('maskin'\)"/, 'Inställningar under Pistmaskin leder dit');
  let html = app.visa('maskin');
  assert.match(html, /<div class="crumb">Admin<\/div><h2>Pistmaskinen<\/h2>[\s\S]*id="pistadmin"/);
  assert.match(html, /Maskinen och vilka som får mäta/);
  assert.doesNotMatch(html, /alert/);
  for (const kod of onclick(html)) assert.deepEqual(korOnclick(kod, ['go', 'pistStarta', 'pistStoppa', 'pistUppdrag', 'pistMaskinSpara', 'pistKontoLagg', 'pistKontoBort', 'pistUid', 'pistSvar', 'pistKoSlang']).intrang.filter(x => x[0] !== 'fel'), [], kod);
  // Maskinen: komma som decimaltecken, och minus i rättningen.
  app.kor("Object.assign(pistFormLas(),{namn:' PistenBully 100 ',antenn:'3,02',dh:'-0,04',dn:'0',de:'0,6'})");
  await app.kor('pistMaskinSpara()');
  // Placeringen är den gamla (92 cm åt höger) tills någon ställt in den nya, och 4,1 m till fräsens bakkant är förvalt.
  assert.deepEqual(gjort, [['maskiner/pb100', { namn: 'PistenBully 100', antenn: 3.02, dh: -0.04, dn: 0, de: 0.6, sida: 0.92, fras: 4.1, aktiv: true }]]);
  // Den nya platsen: 76 cm åt vänster. Vänster väljs med knappen och sparas som minus.
  app.kor("pistFormLas(); pistFormSida(false)");
  assert.match(app.visa('maskin'), /<button class="on" aria-pressed="true" onclick="pistFormSida\(false\)">Vänster<\/button>/);
  app.kor("Object.assign(pistFormLas(),{antenn:'2,54',sida:'0,76',fras:'4,05'})");
  await app.kor('pistMaskinSpara()');
  assert.deepEqual([gjort[1][1].antenn, gjort[1][1].sida, gjort[1][1].fras], [2.54, -0.76, 4.05]);
  gjort.length = 1;
  for (const [falt, varde] of [['antenn', 'tre'], ['antenn', '50'], ['dh', '9'], ['namn', ''], ['id', 'PB 100'], ['sida', '-0,76'], ['sida', '4'], ['fras', '9'], ['fras', '']]) {
    app.kor(`Object.assign(pistFormLas(),{id:'pb100',namn:'PistenBully 100',antenn:'3',dh:'0',dn:'0',de:'0',sida:'0,76',fras:'4,1'})`);
    app.kor(`pist.form[${JSON.stringify(falt)}]=${JSON.stringify(varde)}`);
    await app.kor('pistMaskinSpara()');
    assert.equal(gjort.length, 1, falt + '=' + varde + ' ska inte sparas');
  }
  // Vem som får mäta: maskinen måste finnas först.
  app.kor('pist.form=null');
  await app.kor("pistKontoLagg('jag')");
  assert.equal(gjort.length, 1, 'inget konto läggs till för en maskin som inte finns');
  app.kor('applyPistMaskiner')({ pb100: { namn: 'PistenBully 100', antenn: 3.02, aktiv: true } });
  await app.kor("pistKontoLagg('jag')");
  await app.kor("pistKontoLagg('id med mellanslag')");
  await app.kor("pistKontoLagg('../members/x')");
  assert.deepEqual(gjort.slice(1), [['konton/jag', 'pb100']]);
  await app.kor("pistKontoBort('annan123')");
  assert.equal(gjort.length, 2, 'första trycket tar inte bort');
  await app.kor("pistKontoBort('annan123')");
  assert.deepEqual(gjort[2], ['konton/annan123', null]);
  assert.deepEqual(utanNat(app.fel), []);
});

test('pist: ?demo kör låtsaspucken längs spåret och skickar ingenting', async () => {
  const app = medKlocka(undefined, { search: '?demo' }), anrop = [];
  app.ctx.pistSkicka = (...a) => { anrop.push(a); return Promise.resolve(); };
  app.ctx.pistNu = (...a) => { anrop.push(a); return Promise.resolve(); };
  app.kor('applyPistKonto')(null); app.kor('applyPistMaskiner')({ pb100: { namn: 'Riktig', antenn: 3, aktiv: true } });
  assert.equal(app.kor('pist.maskin'), 'demo', 'låtsasmaskinen, inte den riktiga');
  assert.doesNotMatch(app.visa('pistinst') + app.visa('efter') + app.visa('panel'), /Riktig|Maskinen och vilka som får mäta/);
  await app.kor('pistStarta()');
  const djup = [];
  for (let s = 0; s < 60; s++) {
    app.fram(1 / 60);
    for (let i = 0; i < 4; i++) app.kor('puckMata')(app.kor('puckDemoRad')(10 + s + i / 4));
    djup.push(app.kor('pistDjup()'));
    app.tick();
  }
  assert.ok(app.kor('pistRutorAntal()') > 60, 'maskinen rör sig: ' + app.kor('pistRutorAntal()') + ' rutor på en minut');
  assert.ok(djup.every(d => d > 0.05 && d < 0.65), 'djupet håller sig mellan 5 och 65 cm');
  assert.ok(Math.max(...djup) - Math.min(...djup) > 0.1, 'och varierar längs spåret');
  assert.deepEqual(lampa(app, 'Exempel'), { farg: 'gul', text: 'Ingenting skickas i ?demo.', varde: '' });
  app.kor('pistStoppa()');
  assert.deepEqual(anrop, []);
  assert.equal(app.lager.has('snokollPistKo'), false);
  assert.equal(app.lager.has('snokollPistPass'), false);
  assert.deepEqual(utanNat(app.fel), []);
});

test('pist: gamla vyn Pist är borta, och allt som pekade dit leder till förarpanelen', () => {
  const app = medKlocka();
  app.kor('applyLive')(liveVid(app.nu()));
  // Översikt börjar med korten: den stora knappen "Pist — mät medan du kör" togs bort 12 december.
  const html = app.visa('overview');
  assert.doesNotMatch(html, /pist-genvag|fp-genvag|go\('pist'\)|go\('panel'\)|Pist — mät/);
  assert.match(html, /<div class="view">(<div class="banner[\s\S]*?<\/div>)?\s*<div class="grid g-kpi">/);
  assert.doesNotMatch(medKlocka(undefined, { search: '?demo' }).visa('overview'), /pist-genvag|go\('pist'\)/, 'också i ?demo');
  // Ingen meny har den kvar, och vyn finns inte.
  assert.equal(app.kor("Object.hasOwn(VY,'pist')"), false);
  assert.equal(app.kor('typeof vPist'), 'undefined');
  for (const vy of ['overview', 'panel', 'efter', 'pistinst']) {
    app.visa(vy);
    assert.doesNotMatch(app.main() + app.kor("document.getElementById('nav').innerHTML") + app.kor("document.getElementById('botnav').innerHTML"), /go\('pist'\)|Gamla Pist|\(prov\)/, vy);
  }
  app.kor('fpMeny()');
  assert.doesNotMatch(app.kor('fp.arkHtml'), /go\('pist'\)|Gamla Pist/);
  // En sparad länk, eller en post i historiken, som pekar på den gamla vyn öppnar förarpanelen.
  app.visa('overview'); app.kor("go('pist')");
  assert.equal(app.kor('current'), 'panel');
  assert.match(app.kor("document.getElementById('botnav').innerHTML"), /<a class="active" onclick="go\('panel'\)">/);
  // Den som inte får se Pistmaskin kommer inte in den vägen heller.
  const vol = medKlocka(undefined, { search: '?demo=volontar' });
  vol.visa('overview'); vol.kor("go('pist')");
  assert.equal(vol.kor('current'), 'start');
  assert.deepEqual(utanNat(app.fel), []);
});

test('pist: telefonen kan öppna appen i förarpanelen, och inställningen gäller bara den telefonen', async () => {
  // Utan inställning öppnas startmenyn (förut kartan; 9 december).
  const app = medPist();
  assert.equal(app.kor('current'), 'start');
  // Valet står under Pistmaskin → Inställningar och i Min profil.
  let html = app.visa('pistinst');
  const VAL = /Den här telefonen<\/h3>[\s\S]*?<div class="seg"[^>]*><button class="on" onclick="startSatt\('start'\)">Startmenyn<\/button><button class="" onclick="startSatt\('map'\)">Kartan<\/button><button class="" onclick="startSatt\('panel'\)">Förarpanelen<\/button><\/div>/;
  assert.match(html, VAL);
  assert.match(html, /Välj Förarpanelen på telefonen i pistmaskinen\./);
  assert.match(app.visa('profil'), VAL);
  app.visa('pistinst');
  // Välj Förarpanelen: sparas i telefonen, och knappen lyser.
  app.kor("startSatt('panel')");
  assert.equal(app.lager.get('snokollStart'), 'panel');
  assert.match(app.main(), /<button class="" onclick="startSatt\('start'\)">Startmenyn<\/button>[\s\S]*?<button class="on" onclick="startSatt\('panel'\)">Förarpanelen<\/button>/);
  // Gamla Pist går inte att välja längre.
  app.kor("startSatt('pist')");
  assert.equal(app.lager.has('snokollStart'), false);
  // En telefon som valde gamla Pist (borta sedan 12 december) öppnar i förarpanelen, och letar efter pucken direkt.
  const nasta = medPist({ lagrat: { snokollStart: 'pist', snokollPuck: 'p1' } });
  assert.equal(nasta.kor('current'), 'panel');
  nasta.kor('puckNer()');
  const bt = bluetooth(nasta, { kanda: true });
  nasta.kor('showApp()'); await vanta(); await vanta();
  assert.match(nasta.main(), /<div class="fp[ "]/);
  assert.equal(nasta.kor('puck.dev'), bt.dev);
  // I Inställningar lyser Förarpanelen för den telefonen, så att det syns vad som gäller.
  assert.match(nasta.visa('pistinst'), /<button class="on" onclick="startSatt\('panel'\)">Förarpanelen<\/button>/);
  // Kartan är ett eget val nu, och sparas.
  nasta.kor("startSatt('map')");
  assert.equal(nasta.lager.get('snokollStart'), 'map');
  assert.equal(medKlocka(undefined, { lagrat: { snokollStart: 'map' } }).kor('current'), 'map');
  // Tillbaka till startmenyn: inställningen tas bort.
  nasta.kor("startSatt('start')");
  assert.equal(nasta.lager.has('snokollStart'), false);
  // Ett okänt värde ger startmenyn, aldrig en vy som inte finns.
  assert.equal(medKlocka(undefined, { lagrat: { snokollStart: 'members' } }).kor('current'), 'start');
  nasta.kor("startSatt('members')");
  assert.equal(nasta.lager.has('snokollStart'), false);
  // Inställningen syns också för en telefon som inte får mäta (den gäller bara startvyn).
  const inte = medPist(undefined, { maskin: null });
  assert.match(inte.visa('pistinst'), /id="piststart"/);
  assert.deepEqual(utanNat(app.fel), []);
  assert.deepEqual(utanNat(nasta.fel), []);
});

/* ---------- efterberäknat pass (.pos från RTKLIB) ---------- */
const p2 = (n, l = 2) => String(n).padStart(l, '0');
const posTid = ms => { const d = new Date(ms); return `${d.getUTCFullYear()}/${p2(d.getUTCMonth() + 1)}/${p2(d.getUTCDate())} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}.${p2(d.getUTCMilliseconds(), 3)}`; };
// En .pos-fil som RTKLIB skriver den. Tiderna i `rader` är UTC; filen står i GPS-tid om inget annat sägs.
const posFil = (rader, { utc = false } = {}) => [
  '% program   : RTKLIB ver.EX 2.5.1',
  '% obs start : 2026/11/27 12:04:57.5 GPST (week2446 475497.5s)',
  '% (lat/lon/height=WGS84/ellipsoidal,Q=1:fix,2:float,3:sbas,4:dgps,5:single,6:ppp,ns=# of satellites)',
  `%  ${utc ? 'UTC ' : 'GPST'}                  latitude(deg) longitude(deg)  height(m)   Q  ns   sdn(m)   sde(m)   sdu(m)  sdne(m)  sdeu(m)  sdun(m) age(s)  ratio`,
  ...rader.map(r => `${posTid(r.t + (utc ? 0 : 18000))}   ${r.lat.toFixed(9)}   ${r.lon.toFixed(9)}   ${r.h.toFixed(4)}   ${r.q ?? 1}  25   0.0050   0.0040   ${(r.sdu ?? 0.012).toFixed(4)}   0.0031  -0.0084  -0.0194  -2.50  168.7`)
].join('\r\n') + '\r\n';
const klocka = ms => { const d = new Date(ms); return p2(d.getHours()) + ':' + p2(d.getMinutes()); };
const KVALL = new Date(2026, 10, 27, 18, 0, 0).getTime();   // kvällen före provets klocka, lokal tid
// Barmarken på 130,000 m i en rad rutor norrut från brunn 4, och en fil läst in med antennen 2,70 m upp.
function medEfter(rader, { antenn = '2,70', val, pos } = {}) {
  const app = medPist(val);
  const [gx, gy] = app.ruta(B4.lat, B4.lon);
  app.kor('barTaEmot')(BARFIL(Array.from({ length: 12 }, (_, i) => [gx, gy + i, 130000, 3, 10])));
  const las = (r, o) => { app.kor('efterTaEmot')(posFil(r.map(x => Object.assign({}, app.vid(x.n ?? 0, x.o ?? 0), x)), o)); if (antenn != null) app.kor(`efter.antenn=${JSON.stringify(antenn)}`); };
  if (rader) las(rader, pos);
  return Object.assign(app, { las,
    rakna: () => app.varde('(()=>{const R=efterRakna();return R&&{antal:R.antal,sakra:R.sakra,nara:R.nara,rutor:[...R.rutor.keys()],besok:R.besok.length,hoppa:[...R.hoppa],t0:R.t0,t1:R.t1}})()'),
    async spara() { app.kor('efterSpara()'); app.kor('efterSpara()'); for (let i = 0; i < 40; i++) await vanta(); return app.skickat; } });
}
const utan = (p, bort) => Object.keys(p).filter(k => !k.startsWith(bort));

test('efterberäknat: en .pos-fil blir snöytan i barmarkens system, med mätningens tid och utan maskinens rättning', async () => {
  const rader = [
    { t: KVALL, n: 0.5, h: 133.00 }, { t: KVALL + 250, n: 0.5, h: 133.02 }, { t: KVALL + 500, n: 0.5, h: 133.01 },   // 130,31 m snöyta
    { t: KVALL + 750, n: 0.5, h: 140, q: 2 },             // float: räknas inte
    { t: KVALL + 1000, n: 0.5, h: 140, sdu: 0.30 },       // fix, men höjden för osäker
    { t: KVALL + 1250, n: 5000, h: 133 }                  // fix, men fem kilometer från spåret
  ];
  const app = medEfter(rader);
  const k = app.ruta(app.vid(0.5, 0).lat, B4.lon).join(',');
  assert.deepEqual(app.rakna(), { antal: 6, sakra: 4, nara: 3, rutor: [k], besok: 1, hoppa: [], t0: KVALL, t1: KVALL + 500 });
  const S = await app.spara();
  assert.equal(S.length, 2, 'rutorna med loggen, och sist sträckan med passet');
  const T = Math.round((KVALL + 500) / 1000);
  // 133,01 i medel minus antennen 2,70. Maskinens dh, dn och de (5, 40 och 60 cm) läggs inte på.
  assert.deepEqual(S[0]['yta/' + k], { h: 130310, t: T });
  const bit = Object.keys(S[0]).find(x => x.startsWith('passdata/'));
  assert.match(bit, /^passdata\/pb100\/20261127T170000-e[a-z0-9]{1,12}\/0$/);
  assert.equal(S[0][bit], `${k},130310,${T};`);
  assert.deepEqual(utan(S[0], 'yta/').length, 1, 'inget annat än rutan och loggen');
  const pass = Object.keys(S[1]).find(x => x.startsWith('pass/'));
  assert.equal(pass, bit.replace('passdata/', 'pass/').replace(/\/0$/, ''));
  assert.ok(pass.split('/')[2].length <= 40);
  // Filen är från före flytten av pucken 23 december: passet får den gamla placeringen.
  assert.deepEqual(S[1][pass], { start: KVALL, slut: KVALL + 500, uppdrag: 'pista', antenn: 2.7, rutor: 1, sida: 0.92 });
  const str = Object.entries(S[1]).filter(([x]) => x.startsWith('strack/'));
  assert.equal(str.length, 1);
  // Sträckans tid är mätningens, inte inläsningens: dagen efter får den inte se nymätt ut.
  assert.deepEqual(str[0][1], { d: 310, min: 310, n: 1, t: T });
  assert.ok(T < app.nu() / 1000 - 3600);
  assert.deepEqual(app.ko(), [], 'kön är tom när databasen tagit emot allt');
  // Meddelandet följer kön: förut stod "Passet ligger i kön" kvar också när allt kommit fram (16 december).
  assert.match(app.visa('efter'), /Passet är skickat och sparat\./);
  assert.doesNotMatch(app.visa('efter'), /kvar\./);
  assert.deepEqual(utanNat(app.fel), []);
});

test('efterberäknat: en fil i UTC ger samma tider som en i GPS-tid', () => {
  const rader = [{ t: KVALL, n: 0.5, h: 133 }];
  const a = medEfter(rader), b = medEfter(rader, { pos: { utc: true } });
  assert.equal(a.rakna().t0, KVALL);
  assert.equal(b.rakna().t0, KVALL);
});

test('efterberäknat: stunden med pucken på marken syns i sammanfattningen och går att klippa bort', () => {
  // Fyra minuter på marken intill bandet (snöytan, utan antennhöjd), sedan körning från 18:06.
  const mark = Array.from({ length: 8 }, (_, i) => ({ t: KVALL + i * 30000, n: 0.5, h: 130.30 }));
  const kor = Array.from({ length: 6 }, (_, i) => ({ t: KVALL + 6 * 60000 + i * 1000, n: 1.5 + i, h: 133.00 + i * 0.01 }));
  const app = medEfter([...mark, ...kor]);
  assert.deepEqual([app.kor('efter.fran'), app.kor('efter.till')], [klocka(KVALL), klocka(KVALL + 7 * 60000)], 'förvalet är hela filen');
  assert.equal(app.rakna().rutor.length, 7);
  let html = app.visa('efter');
  assert.match(html, /mer än 30 cm under marken/);
  assert.match(html, /Lägsta rutan: [−-]240 cm/);
  app.kor(`efter.fran=${JSON.stringify(klocka(KVALL + 5 * 60000))}`);
  assert.equal(app.rakna().rutor.length, 6);
  html = app.visa('efter');
  assert.doesNotMatch(html, /under marken/);
  assert.match(html, /<b>6 rutor<\/b>[\s\S]*median <b>33 cm<\/b>[\s\S]*Lägsta rutan: 30 cm/);
  assert.match(html, /2 sträckor under 40 cm\. Lägsta/, 'ingen under 20 cm');
  // Tjugo centimeter högre antenn: samma sträckor är nu under 20 cm, och det sägs för sig.
  app.kor("efter.antenn='2,90'");
  assert.match(app.visa('efter'), /median <b>13 cm<\/b>[\s\S]*2 sträckor under 40 cm, varav 2 under 20 cm\. Lägsta/);
  app.kor("efter.antenn='2,70'");
  // Fel antennhöjd syns också: en halv meter för mycket lägger snöytan under marken.
  app.kor("efter.antenn='3,20'");
  assert.match(app.visa('efter'), /Snöytan hamnar under marken\. Kontrollera antennhöjden/);
});

test('efterberäknat: ett pass över midnatt tolkar klockslagen på rätt dygn', () => {
  const start = new Date(2026, 10, 27, 23, 50, 0).getTime();
  const rader = Array.from({ length: 31 }, (_, i) => ({ t: start + i * 60000, n: 0.5 + (i % 10), h: 133 }));
  const app = medEfter(rader);
  assert.equal(app.rakna().antal, 31, 'hela filen som förval, fast den slutar på ett lägre klockslag än den börjar');
  app.kor("efter.fran='00:05';efter.till='00:15'");
  const R = app.rakna();
  assert.equal(R.antal, 11);
  assert.equal(R.t0, start + 15 * 60000);
  // Ett klockslag före filens början betyder "från början", inte dygnet efter.
  app.kor("efter.fran='23:00';efter.till='23:59'");
  assert.equal(app.rakna().antal, 10);
});

test('efterberäknat: kommer maskinen tillbaka gäller den senaste ytan, och loggen har båda besöken', async () => {
  const app = medEfter([
    { t: KVALL, n: 0.5, h: 133.00 }, { t: KVALL + 250, n: 0.5, h: 133.00 },
    { t: KVALL + 60000, n: 0.5, h: 132.80 }, { t: KVALL + 60250, n: 0.5, h: 132.82 }     // en minut senare, efter fräsen
  ]);
  const k = app.ruta(app.vid(0.5, 0).lat, B4.lon).join(',');
  assert.equal(app.rakna().besok, 2);
  const S = await app.spara(), T = Math.round(KVALL / 1000);
  assert.deepEqual(S[0]['yta/' + k], { h: 130110, t: T + 60 });
  const bit = Object.keys(S[0]).find(x => x.startsWith('passdata/'));
  assert.equal(S[0][bit], `${k},130300,${T};${k},130110,${T + 60};`);
  assert.equal(Object.values(S[1]).find(v => v.start).rutor, 1, 'en ruta, fast två besök');
});

test('efterberäknat: en sträcka som redan har en nyare mätning skrivs inte över', async () => {
  const rader = [{ t: KVALL, n: 0.5, h: 133.00 }];
  const app = medEfter(rader);
  const seg = app.varde(`sparSeg(${app.vid(0.5, 0).lat},${B4.lon})`), T = Math.round(KVALL / 1000);
  // Någon har mätt sträckan en timme efter filens pass.
  app.kor('applyPistStrack')({ [seg]: { d: 400, min: 380, n: 5, t: T + 3600 } });
  assert.deepEqual(app.rakna().hoppa, [seg]);
  assert.match(app.visa('efter'), /1 sträcka har redan en nyare mätning sparad och skrivs inte över/);
  let S = await app.spara();
  assert.deepEqual(S.flatMap(p => Object.keys(p)).filter(x => /^(yta|strack)\//.test(x)), [], 'varken rutan eller sträckan skrivs');
  assert.equal(S.flatMap(p => Object.keys(p)).filter(x => x.startsWith('passdata/')).length, 1, 'men passets logg är hel');
  // Är den sparade mätningen äldre, eller samma pass inläst en gång till, skrivs den över.
  for (const t of [T - 3600, T]) {
    app.skickat.length = 0;
    app.kor('applyPistStrack')({ [seg]: { d: 400, min: 380, n: 5, t } });
    app.las(rader);
    S = await app.spara();
    assert.equal(S.flatMap(p => Object.keys(p)).filter(x => /^(yta|strack)\//.test(x)).length, 2, 'sparat ' + (t - T) + ' s från passet');
  }
});

test('efterberäknat: ett långt pass delas i sändningar som går i ordning, med loggen numrerad stigande', async () => {
  const app = medEfter(null);
  // Tjugo minuter längs spåret i två meter per sekund, fyra lägen i sekunden.
  const rader = [];
  for (let i = 0; i < 20 * 60 * 4; i++) { const m = app.varde(`demoLangsSparet(${i / 4})`); rader.push({ t: KVALL + i * 250, lat: m.lat, lon: m.lon, h: 133 }); }
  app.las(rader);
  const R = app.rakna();
  assert.ok(R.rutor.length > 1500, R.rutor.length + ' rutor');
  const S = await app.spara();
  assert.ok(S.length >= 5, S.length + ' sändningar');
  const nr = [];
  for (const [i, p] of S.entries()) {
    const yta = Object.keys(p).filter(x => x.startsWith('yta/')), bitar = Object.keys(p).filter(x => x.startsWith('passdata/'));
    assert.ok(yta.length <= 400, 'högst 400 rutor per sändning');
    for (const x of yta) assert.match(x, /^yta\/-?[0-9]{1,5},-?[0-9]{1,5}$/);
    if (i < S.length - 1) { assert.equal(bitar.length, 1); assert.ok(p[bitar[0]].length <= 20000); nr.push(+bitar[0].split('/').pop()); }
    else assert.ok(Object.keys(p).some(x => x.startsWith('pass/')) && !bitar.length && !yta.length, 'passet och sträckorna går sist');
  }
  assert.deepEqual(nr, [...nr].sort((a, b) => a - b));
  assert.equal(new Set(nr).size, nr.length, 'inga två bitar har samma nummer');
  assert.ok(nr.every(n => n >= 0 && n <= 99999));
  // Varje ruta skrivs en gång, och passet säger samma antal.
  const alla = S.flatMap(p => Object.keys(p).filter(x => x.startsWith('yta/')));
  assert.equal(alla.length, R.rutor.length);
  assert.equal(new Set(alla).size, R.rutor.length);
  assert.equal(Object.values(S[S.length - 1]).find(v => v.start).rutor, R.rutor.length);
  const str = Object.entries(S[S.length - 1]).filter(([x]) => x.startsWith('strack/'));
  for (const [x, v] of str) { assert.match(x, /^strack\/[0-9]{1,4}$/); assert.deepEqual(Object.keys(v).sort(), ['d', 'min', 'n', 't']); assert.ok(Number.isInteger(v.d) && Number.isInteger(v.min) && Number.isInteger(v.t) && v.n >= 1); }
  assert.deepEqual(app.ko(), []);
});

test('efterberäknat: kön tål att nätet är borta, och en ny inläsning väntar tills den gamla är skickad', async () => {
  const app = medEfter([{ t: KVALL, n: 0.5, h: 133 }]);
  app.svaraMed(() => new Promise(() => { }));           // inget svar kommer
  app.kor('efterSpara()'); app.kor('efterSpara()'); await vanta();
  assert.equal(app.skickat.length, 1, 'den första väntar på svar');
  assert.equal(app.ko().length, 2, 'allt ligger kvar i telefonen');
  app.las([{ t: KVALL, n: 0.5, h: 133 }]);
  app.kor('efterSpara()'); app.kor('efterSpara()');
  assert.match(app.visa('efter'), /osända mätningar i kön/);
  assert.equal(app.ko().length, 2);
});

test('efterberäknat: sparas först efter två tryck, och inte med fel i fälten eller under ett pass', async () => {
  const app = medEfter([{ t: KVALL, n: 0.5, h: 133 }]);
  app.kor('efterSpara()');
  assert.match(app.visa('efter'), /Spara 1 rutor som pista[\s\S]*Tryck en gång till/);
  assert.match(app.main(), /Tryck igen för att spara/);
  await vanta();
  assert.deepEqual(app.skickat, [], 'ett tryck sparar ingenting');
  app.kor("tvaTryck('annat',()=>{})");                  // något annat trycktes emellan
  for (const [falt, v] of [['fran', 'sex'], ['till', '25:00'], ['antenn', ''], ['antenn', '12']]) {
    const forr = app.kor('efter.' + falt);
    app.kor(`efter.${falt}=${JSON.stringify(v)}`);
    app.kor('efterSpara()'); app.kor('efterSpara()');
    assert.match(app.visa('efter'), /Skriv tiderna som klockslag/, falt + '=' + v);
    app.kor(`efter.${falt}=${JSON.stringify(forr)}`);
  }
  // En tid utan lägen i.
  app.kor("efter.fran='03:00';efter.till='03:10'");
  app.kor('efterSpara()');
  assert.match(app.visa('efter'), /Det finns inget att spara i den valda tiden/);
  assert.match(app.main(), /Inget att spara: inga lägen i den valda tiden/);
  app.kor(`efter.fran=${JSON.stringify(klocka(KVALL))};efter.till=${JSON.stringify(klocka(KVALL + 60000))}`);
  await app.kor('pistStarta()'); await vanta();
  app.skickat.length = 0;
  app.kor('efterSpara()'); app.kor('efterSpara()'); await vanta();
  assert.match(app.visa('efter'), /Avsluta passet som pågår först/);
  assert.deepEqual(app.skickat, []);
});

test('efterberäknat: filer som inte går att använda sägs ifrån, och filnamnet kan inte bli kod', async () => {
  const app = medEfter(null);
  const fel = t => { app.kor('efterTaEmot')(t); return app.kor('efter.fel'); };
  assert.match(fel(''), /Hittade inga lägen/);
  assert.match(fel('2446 475497.500   58.5   13.08   126.76   1  25   0.01   0.01   0.02   0   0   0  -2.5  168.7\n'), /Hittade inga lägen/, 'vecka och sekunder i stället för datum');
  assert.match(fel(`%  GPST          latitude(d'")   longitude(d'")  height(m)   Q  ns   sdn(m)   sde(m)   sdu(m)\n2026/11/27 12:04:57.500   58 30 12.1   13 05 15.6   126.7628   1  25   0.0175   0.0085   0.0320\n`), /grader, minuter och sekunder/);
  assert.equal(app.kor('efter.rader'), null);
  // En fil utan höjdosäkerhet: raderna tas inte med.
  assert.match(fel('2026/11/27 12:04:57.500   58.503366312   13.087682990   126.7628   1  25\n'), /Hittade inga lägen/);
  await app.kor('efterFil')({ name: '<img src=x onerror=alert(1)>.pos', size: 10, text: () => Promise.resolve('skräp') });
  const html = app.visa('efter');
  assert.doesNotMatch(html, /<img src=x/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;\.pos/);
  await app.kor('efterFil')({ name: 'jatte.pos', size: 50e6, text: () => { throw new Error('ska inte läsas'); } });
  assert.match(app.kor('efter.fel'), /större än 40 MB/);
});

test('efterberäknat: bara den som får mäta ser inläsningen, och utloggning glömmer filen', () => {
  const utanKonto = medPist(undefined, { konto: null });
  assert.doesNotMatch(utanKonto.visa('efter'), /id="pistefter"/);
  const app = medEfter([{ t: KVALL, n: 0.5, h: 133 }]);
  assert.match(app.visa('efter'), /id="pistefter"[\s\S]*Välj \.pos-fil[\s\S]*id="efter_fran"/);
  app.kor('pistRensa()');
  assert.equal(app.kor('efter.rader'), null);
});

test('efterberäknat: ?demo räknar men skickar ingenting', async () => {
  const app = medKlocka(undefined, { search: '?demo' }), anrop = [];
  app.ctx.pistSkicka = (...a) => { anrop.push(a); return Promise.resolve(); };
  const m = app.varde('demoLangsSparet(30)');
  app.kor('efterTaEmot')(posFil([{ t: KVALL, lat: m.lat, lon: m.lon, h: 133 }]));
  assert.match(app.visa('efter'), /id="pistefter"[\s\S]*<b>1 rutor<\/b>/);
  app.kor('efterSpara()'); app.kor('efterSpara()'); await vanta();
  assert.match(app.visa('efter'), /I \?demo sparas ingenting/);
  assert.deepEqual(anrop, []);
  assert.equal(app.lager.has('snokollPistKo'), false);
});

/* ---------- den publika delen (/publikt) och snötemperaturen ---------- */

const SERVERTID = { '.sv': 'timestamp' };
// En maskin utan rättning, så att puckens läge är maskinens. lage(s) är ett mätvärde på spåret s meter in på varvet.
function medPub(val, x) {
  const app = medPist(val, Object.assign({ maskin: { namn: 'PistenBully 100', antenn: 3, aktiv: true } }, x));
  let nr = 0;
  const pa = s => app.varde(`demoLangsSparet(${s / 2})`);
  return Object.assign(app, { pa,
    segVid: s => { const p = pa(s); return app.kor(`sparSeg(${p.lat},${p.lon})`); },
    lage(s, { o = 0, q = 4 } = {}) {
      const p = pa(s), kl = '13' + p2(Math.floor(nr / 60)) + p2(nr % 60) + '.00'; nr++;
      mata(app, [gga({ kl, q, lat: p.lat, lon: p.lon + o / app.M.lon }), gst(kl, 0.012)]);
    },
    vantar: () => app.varde('[...pist.pubVantar]'),
    // Fem sekunder till, med ett färskt läge precis före sändningen.
    fem(s, val) { app.sekunder(4); app.lage(s, val); app.sekunder(1); } });
}
const NEJ = () => Promise.reject({ code: 'PERMISSION_DENIED' });

test('publikt: maskinens ställe skickas som sträckans nummer, aldrig som ett läge, och bara när det ändras', async () => {
  const app = medPub();
  app.kor("pistUppdrag('spara')");
  await app.kor('pistStarta()'); await vanta();
  app.fem(1005);
  assert.deepEqual(app.pubSkrivet, [['maskin/pb100', { t: SERVERTID, uppdrag: 'spara', seg: app.segVid(1005) }]], 'tiden sätts av databasen, och stället är en sträcka');
  // Står maskinen kvar på sträckan skrivs stället om var tjugonde sekund, inte var femte.
  for (let i = 0; i < 3; i++) app.fem(1005);
  assert.equal(app.pubSkrivet.length, 1);
  app.fem(1005);
  assert.equal(app.pubSkrivet.length, 2);
  // En ny sträcka skrivs direkt.
  app.fem(1045);
  assert.equal(app.pubSkrivet.length, 3);
  assert.equal(app.pubSkrivet[2][1].seg, app.segVid(1045));
  assert.notEqual(app.segVid(1045), app.segVid(1005));
  // Utan korrektioner duger läget för att säga vilken sträcka.
  app.fem(1085, { q: 1 });
  assert.equal(app.pubSkrivet[3][1].seg, app.segVid(1085));
  // Långt från spåret, eller med tyst puck, står det bara att maskinen är ute.
  app.fem(1085, { o: 800 });
  assert.deepEqual(app.pubSkrivet[4][1], { t: SERVERTID, uppdrag: 'spara' });
  app.fem(1085);
  assert.equal(app.pubSkrivet[5][1].seg, app.segVid(1085));
  app.sekunder(10);
  assert.deepEqual(app.pubSkrivet[6][1], { t: SERVERTID, uppdrag: 'spara' }, 'pucken har tystnat');
  // Aldrig latitud, longitud, namn eller något annat än reglerna känner.
  for (const [adress, d] of app.pubSkrivet) {
    assert.equal(adress, 'maskin/pb100');
    assert.deepEqual(Object.keys(d).filter(k => !['t', 'uppdrag', 'seg'].includes(k)), []);
  }
  // Utan nät skrivs inget ställe, och inget sparas för att skickas senare.
  const n = app.pubSkrivet.length;
  app.kor('applyPistNat')(false);
  for (let i = 0; i < 6; i++) app.fem(1205 + i * 40);
  assert.equal(app.pubSkrivet.length, n);
  app.kor('applyPistNat')(true);
  // När passet stoppas tas stället bort.
  app.kor('pistStoppa()'); await vanta();
  assert.deepEqual(app.pubSkrivet[app.pubSkrivet.length - 1], ['maskin/pb100', null]);
  // Inget av det publika går genom kön med mätningarna.
  for (const p of app.skickat) for (const k of Object.keys(p)) assert.match(k, /^(pass\/pb100\/|yta\/-?\d+,-?\d+$|strack\/\d+$|passdata\/pb100\/)/, k);
  assert.deepEqual(utanNat(app.fel), []);
});

test('publikt: bara Spåra och Pista märker sträckor, bara på spåret, och med mätningens tid', async () => {
  const app = medPub();
  app.lage(1005);
  assert.deepEqual(app.vantar(), [], 'inget pass, ingen märkning');
  app.kor("pistUppdrag('spara')");
  await app.kor('pistStarta()'); await vanta();
  const t1 = app.nu(), s1 = app.segVid(1005);
  app.lage(1005);
  assert.deepEqual(app.vantar(), [[`strack/${s1}/spara`, t1]]);
  // Trettio meter från spårlinjen är maskinen på anläggningen men inte på spåret.
  const sidan = app.pa(1005), avst = app.kor(`sparAvst(${sidan.lat},${sidan.lon + 30 / app.M.lon})`);
  assert.ok(avst > 10 && avst < 60, 'provets punkt ska ligga mellan 10 och 60 m från spåret: ' + avst);
  app.fram(1 / 60); app.lage(1005, { o: 30 });
  assert.deepEqual(app.vantar(), [[`strack/${s1}/spara`, t1]]);
  // Float och läge utan korrektioner räcker för att säga vilken sträcka. Utan position märks inget.
  app.fram(1 / 60); app.lage(1045, { q: 5 }); app.lage(1085, { q: 1 }); app.lage(1125, { q: 0 });
  assert.deepEqual(app.vantar().map(x => x[0]), [s1, app.segVid(1045), app.segVid(1085)].map(s => `strack/${s}/spara`));
  // Sändningen går för sig, var femte sekund, och töms när databasen tagit emot den.
  app.sekunder(5); await vanta();
  assert.equal(app.pubSant.length, 1);
  assert.deepEqual(app.pubSant[0][`strack/${s1}/spara`], t1, 'mätningens tid i millisekunder');
  for (const k of Object.keys(app.pubSant[0])) assert.match(k, /^strack\/[0-9]{1,4}\/(spara|pista)$/);
  assert.deepEqual(app.vantar(), []);
  // Har databasen redan en nyare tid för sträckan märks den inte.
  app.kor('applyPub')({ strack: { [s1]: { spara: app.nu() + 1000 } } });
  app.lage(1005);
  assert.deepEqual(app.vantar(), []);
  app.fram(1); app.lage(1005);
  assert.deepEqual(app.vantar(), [[`strack/${s1}/spara`, app.nu()]]);
  // Uppdraget avgör: Pista märker pistat, Schakta och Transport märker ingenting.
  for (const [uppdrag, nyckel] of [['pista', 'pista'], ['schakta', null], ['transport', null]]) {
    const a = medPub();
    a.kor(`pistUppdrag('${uppdrag}')`);
    await a.kor('pistStarta()'); await vanta();
    a.fem(1005); await vanta();
    assert.deepEqual(a.pubSant.flatMap(Object.keys), nyckel ? [`strack/${a.segVid(1005)}/${nyckel}`] : [], uppdrag);
    assert.equal(a.pubSkrivet[0][1].uppdrag, uppdrag, 'men att maskinen är ute syns');
  }
  assert.deepEqual(utanNat(app.fel), []);
});

test('publikt: utan nät väntar sträckornas tider i minnet, och ett nej stoppar aldrig mätningen', async () => {
  const app = medPub();
  app.kor("pistUppdrag('spara')");
  await app.kor('pistStarta()'); await vanta();
  // Nätet försvinner: tiderna väntar, och skickas med mätningens klockslag när det är tillbaka.
  app.kor('applyPistNat')(false);
  const t1 = app.nu();
  app.lage(1005); app.sekunder(10);
  assert.deepEqual(app.pubSant, []);
  assert.deepEqual(app.vantar(), [[`strack/${app.segVid(1005)}/spara`, t1]]);
  app.fram(5);
  app.kor('applyPistNat')(true); await vanta();
  assert.deepEqual(app.pubSant, [{ [`strack/${app.segVid(1005)}/spara`]: t1 }], 'fem minuter senare, men med tiden då maskinen var där');
  assert.deepEqual(app.vantar(), []);
  // Ett nätfel: tiderna ligger kvar och går med nästa gång.
  app.svaraPubMed(() => Promise.reject(new Error('nätet')));
  app.fem(1045); await vanta();
  assert.equal(app.vantar().length, 1);
  app.svaraPubMed(KLAR);
  app.fem(1045); await vanta();
  assert.deepEqual(app.vantar(), []);
  // Databasen säger nej till det publika (reglerna är inte utlagda): efter tre nej slutar appen försöka.
  app.svaraPubMed(NEJ);
  for (let i = 0; i < 4; i++) { app.fem(1105 + i * 40); await vanta(); }
  assert.equal(app.kor('pist.pubNekad'), true);
  const forsok = app.pubSant.length + app.pubSkrivet.length;
  for (let i = 0; i < 4; i++) { app.prov(); app.fem(1305 + i * 40); await vanta(); }
  assert.equal(app.pubSant.length + app.pubSkrivet.length, forsok, 'inga fler försök');
  // Mätningen har gått hela tiden: kön är tömd, och panelen säger inte att mätningen nekas.
  assert.deepEqual(app.ko(), []);
  assert.ok(app.skickat.length >= 2);
  app.visa('panel');
  assert.equal(lampa(app, 'Databasen säger nej'), null);
  // I stället en egen lampa, gul, och ett besked en gång: lampan överst är grön, eftersom mätningen går.
  assert.deepEqual(lampa(app, 'Spårkartan uppdateras inte'), { farg: 'gul', text: 'Databasen tar inte emot det publika just nu. Mätningen påverkas inte. Säg till en administratör.', varde: '' });
  app.tick();
  assert.equal(app.kor('fp.toast.t'), 'Spårkartan uppdateras inte · säg till en administratör');
  app.kor('fp.toast=null'); app.tick(); app.tick();
  assert.equal(app.kor('fp.toast'), null, 'sägs en gång, inte varje halv sekund');
  // Kortet i Efter passet säger det också, också när den publika delen går att läsa.
  assert.match(app.visa('efter'), /Databasen tar inte emot det publika just nu\. Mätningen påverkas inte\./);
  app.kor('applyPub')(null);
  assert.match(app.visa('efter'), /syns inte just nu[\s\S]*Databasen tar inte emot det publika just nu/);
  // När maskinens inställning kommer på nytt försöker appen igen.
  app.svaraPubMed(KLAR);
  app.kor('applyPistMaskiner')({ pb100: { namn: 'PistenBully 100', antenn: 3, aktiv: true } });
  app.fem(1505); await vanta();
  assert.ok(app.pubSant.length + app.pubSkrivet.length > forsok);
  assert.doesNotMatch(app.visa('efter'), /tar inte emot det publika/);
  app.visa('panel');
  assert.equal(lampa(app, 'Spårkartan uppdateras inte'), null);
  assert.deepEqual(utanNat(app.fel), []);
});

test('publikt: kortet "Det allmänheten ser" visar det som står där, och gammalt ser inte färskt ut', () => {
  const app = medPub(), nu = app.nu(), antal = app.kor('sparAntalSeg()');
  // Kortet står sist i Efter passet sedan gamla Pist togs bort (12 december).
  const kort = () => /id="pistpub"><h3>[\s\S]*?Det allmänheten ser[\s\S]*?<\/h3>\s*<div id="pist_pub">([\s\S]*)<\/div><\/div>\s*<\/div>\s*$/.exec(app.visa('efter'))[1];
  const rad = (namn, text) => new RegExp(`<b>${namn}</b> <span class="muted small">${text}</span>`);
  assert.match(kort(), /Hämtar …/);
  app.kor('applyPub')(null, true);
  assert.match(kort(), /Reglerna för den är inte utlagda än/);
  app.kor('applyPub')(null);
  assert.match(kort(), rad('Pistmaskinen', 'syns inte just nu'));
  assert.match(kort(), rad('Senast spårat', 'inget registrerat'));
  assert.match(kort(), rad('Senast pistat', 'inget registrerat'));
  assert.match(kort(), rad('Snötemperatur', 'ingen mätning senaste dygnet'));
  // Förklaringen ligger bakom frågetecknet, inte som ett textblock under kortet.
  assert.ok(onclick(app.main()).includes("hjalp('publikt')"));
  assert.match(app.kor("HJALP.publikt.p.join(' ')"), /läsa utan inloggning[\s\S]*Inga namn[\s\S]*Den som inte startar passet syns inte\./);
  assert.doesNotMatch(app.main(), /går att läsa utan inloggning/);
  // Hela varvet spårat för en timme sedan, femtio sträckor pistade i går, och tre mätningar av snön.
  const strack = {};
  for (let i = 0; i < antal; i++) strack[i] = Object.assign({ spara: nu - 3600e3 - i * 1000 }, i < 50 ? { pista: nu - 30 * 3600e3 + i * 1000 } : {});
  strack[antal + 5] = { spara: nu };                    // en sträcka som inte finns
  strack[3].pista = nu + 3600e3;                         // en tid i framtiden
  const seg = app.segVid(1005), mitt = app.varde(`sparBit(${seg})`), var_ = app.kor(`pistVar(${mitt[Math.floor(mitt.length / 2)][0]},${mitt[Math.floor(mitt.length / 2)][1]})`);
  const publikt = x => Object.assign({ strack, maskin: { pb100: { t: nu - 3000, uppdrag: 'spara', seg } },
    snotemp: { 9: { c: -4.5, t: nu - 3600e3 }, 4: { c: -6, t: nu - 60e3 }, 2: { c: -2, t: nu - 25 * 3600e3 }, 7: { c: 5, t: nu }, "x');alert(1);('": { c: -1, t: nu } } }, x);
  app.kor('applyPub')(publikt());
  const km = n => (n / 100).toLocaleString('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  assert.match(kort(), rad('Pistmaskinen', `spåra · ${var_} · för 3 s sedan`));
  assert.match(kort(), rad('Senast spårat', `${klocka(nu - 3600e3)} · hela varvet`));
  assert.match(kort(), rad('Senast pistat', `27/11 \\d\\d:\\d\\d · ${km(50)} av ${km(antal)} km`));
  assert.match(kort(), rad('Snötemperatur', `−6,0 °C vid brunn 4 · ${klocka(nu - 60e3)}`), 'den senast mätta, inte den kallaste, den för varma eller den från i förrgår');
  // Maskinens ställe åldras: efter en minut är det inte "nu", efter en halvtimme visas det inte.
  app.fram(2);
  assert.match(kort(), /class="pist-nu gammal"><b>Pistmaskinen<\/b>[^<]*<span class="muted small">spåra · [^<]* · för 2 min sedan · visas som "sågs senast"/);
  app.fram(30);
  assert.match(kort(), rad('Pistmaskinen', 'syns inte just nu'));
  // Utan sträcka, med ett uppdrag som inte finns, och under en nyckel som inte är en maskin.
  app.kor('applyPub')(publikt({ maskin: { pb100: { t: app.nu() - 1000, uppdrag: '<img src=x onerror=alert(1)>' }, "x');alert(1);('": { t: app.nu(), uppdrag: 'spara', seg } } }));
  assert.match(kort(), rad('Pistmaskinen', 'ute · inget ställe på spåret · för 1 s sedan'));
  assert.doesNotMatch(kort(), /alert|<img/);
  // Efter två dygn sägs det att det kan ha gjorts senare, och efter en vecka visas ingen tid.
  app.fram(3 * 24 * 60);
  assert.match(kort(), rad('Senast spårat', '28/11 \\d\\d:\\d\\d · hela varvet · kan ha gjorts senare utan att det skrivits in'));
  assert.match(kort(), rad('Snötemperatur', 'ingen mätning senaste dygnet'));
  app.fram(5 * 24 * 60);
  assert.match(kort(), rad('Senast spårat', 'inget registrerat senaste veckan'));
  // Utloggning glömmer det, och ?demo tar inte in riktiga uppgifter.
  app.kor('pistRensa()');
  assert.equal(app.kor('pub.laddad'), false);
  const demo = medKlocka(undefined, { search: '?demo' });
  demo.kor('applyPub')(publikt());
  assert.match(demo.visa('efter'), /Det allmänheten ser[\s\S]*I \?demo skickas ingenting/);
  assert.deepEqual([demo.kor('pub.laddad'), demo.kor('snotempLista().length')], [false, 0], '?demo rör aldrig riktig data');
  assert.deepEqual(utanNat(app.fel), []);
});

test('snötemperatur: föraren skriver in grader och brunn, och databasen sätter tiden', async () => {
  const app = medPub();
  const html = app.visa('efter');
  assert.match(html, /id="pistsnotemp"[\s\S]*id="st_c"[\s\S]*<option value="">Välj brunn<\/option>[\s\S]*>Brunn 19<\/option>/);
  assert.doesNotMatch(html, />Brunn 20</, 'reservbrunnen går inte att välja');
  // Det som inte går att spara, och varför.
  for (const [c, brunn, fel] of [['', '4', /Skriv temperaturen i grader/], ['fyra', '4', /Skriv temperaturen i grader/],
    ['4,5', '4', /Snö blir inte varmare än noll grader\. Skriv −4,5 om du menade minus\./], ['-55', '4', /Så kallt blir det inte här/],
    ['-4,5', '', /Välj brunnen där du mätte/], ['-4,5', '20', /Välj brunnen där du mätte/], ['-4,5', '4;x', /Välj brunnen där du mätte/]]) {
    app.kor(`pist.st.c=${JSON.stringify(c)};pist.st.brunn=${JSON.stringify(brunn)}`);
    await app.kor('snotempSpara()');
    assert.match(app.main(), fel, c + ' vid ' + brunn);
    assert.match(app.main(), /class="mt-msg fel"/);
  }
  assert.deepEqual(app.pubSkrivet, []);
  // En riktig mätning: en decimal, komma eller punkt, vanligt eller typografiskt minustecken.
  for (const [c, brunn, sparat] of [['-4,5', '9', -4.5], ['−3.26', '4', -3.3], ['0,5', '12', 0.5], ['-0,04', '1', 0]]) {
    app.kor(`pist.st.c=${JSON.stringify(c)};pist.st.brunn=${JSON.stringify(brunn)}`);
    await app.kor('snotempSpara()');
    assert.deepEqual(app.pubSkrivet.pop(), ['snotemp/' + brunn, { c: sparat, t: SERVERTID }], c);
    assert.match(app.main(), /Sparat\. Mätningen visas för allmänheten i ett dygn\./);
    assert.equal(app.kor('pist.st.c'), '', 'fältet töms');
  }
  // Säger databasen nej står siffran kvar, och appen säger det.
  app.svaraPubMed(NEJ);
  app.kor("pist.st.c='-7';pist.st.brunn='9'");
  await app.kor('snotempSpara()');
  assert.match(app.main(), /Kunde inte spara: databasen sa nej/);
  assert.equal(app.kor('pist.st.c'), '-7');
  app.svaraPubMed(KLAR); app.pubSkrivet.length = 0;
  // Har pucken ett läge är närmaste brunn förvald.
  app.kor("pist.st.brunn=''");
  mata(app, [gga({ kl: '140000.00' }), gst('140000.00')]);
  assert.match(app.visa('efter'), /<option value="4" selected>Brunn 4<\/option>/);
  await app.kor('snotempSpara()');
  assert.deepEqual(app.pubSkrivet, [['snotemp/4', { c: -7, t: SERVERTID }]]);
  assert.deepEqual(utanNat(app.fel), []);
});

test('snötemperatur: listan visar senaste dygnet, och en mätning tas bort med två tryck', async () => {
  const app = medPub(), nu = app.nu();
  app.kor('applyPub')({ snotemp: { 9: { c: -4.5, t: nu - 3600e3 }, 4: { c: -6, t: nu - 60e3 }, 2: { c: -2, t: nu - 25 * 3600e3 }, 7: { c: 5, t: nu },
    21: { c: -1, t: nu }, "x');alert(1);('": { c: -1, t: nu }, 5: { c: '-3', t: nu }, 6: { c: -3, t: nu + 3600e3 } } });
  const html = app.visa('efter'), lista = /id="pist_st">([\s\S]*?)<\/table>/.exec(html)[1];
  assert.deepEqual([...lista.matchAll(/<b>([^<]*)<\/b> vid brunn (\d+)([^<]*)/g)].map(m => [m[1], +m[2], m[3]]),
    [['−6,0 °C', 4, ' · visas för allmänheten'], ['−4,5 °C', 9, '']], 'den senaste först; inte gamla, orimliga eller felformade');
  // Knapparna bär bara brunnens nummer.
  assert.deepEqual(onclick(lista), ['snotempBort(4)', 'snotempBort(9)']);
  await app.kor('snotempBort(9)');
  assert.deepEqual(app.pubSkrivet, [], 'första trycket frågar');
  assert.match(app.main(), /Ta bort mätningen vid brunn 9\? Tryck en gång till\.[\s\S]*Tryck igen/);
  await app.kor('snotempBort(9)');
  assert.deepEqual(app.pubSkrivet, [['snotemp/9', null]]);
  assert.match(app.main(), /Borttagen\./);
  await app.kor("snotempBort(\"x');alert(1);('\")");
  await app.kor('snotempBort(99)');
  assert.equal(app.pubSkrivet.length, 1);
  assert.deepEqual(utanNat(app.fel), []);
});

test('snötemperatur: bara den som får mäta rapporterar, och ?demo sparar ingenting', async () => {
  const utan = medPist(undefined, { konto: null });
  assert.doesNotMatch(utan.visa('efter'), /id="pistsnotemp"/);
  utan.kor("pist.st.c='-4';pist.st.brunn='4'");
  await utan.kor('snotempSpara()');
  assert.equal(utan.kor('pist.st.msg'), 'Det här kontot får inte rapportera.');
  assert.deepEqual(utan.pubSkrivet, []);
  const avstangd = medPist(undefined, { maskin: { namn: 'PistenBully 100', antenn: 3, aktiv: false } });
  avstangd.kor("pist.st.c='-4';pist.st.brunn='4'");
  await avstangd.kor('snotempSpara()');
  assert.deepEqual(avstangd.pubSkrivet, []);
  const demo = medKlocka(undefined, { search: '?demo' }), anrop = [];
  demo.ctx.pubSkriv = (...a) => { anrop.push(a); return Promise.resolve(); };
  demo.ctx.pubSkicka = (...a) => { anrop.push(a); return Promise.resolve(); };
  assert.match(demo.visa('efter'), /id="pistsnotemp"/);
  demo.kor("pist.st.c='-4';pist.st.brunn='4'");
  await demo.kor('snotempSpara()');
  assert.match(demo.main(), /I \?demo sparas ingenting\./);
  await demo.kor('snotempBort(4)'); await demo.kor('snotempBort(4)');
  // Låtsaspucken kör ett pass: inget av det publika skrivs.
  demo.kor("pistUppdrag('spara')");
  await demo.kor('pistStarta()');
  for (let i = 0; i < 20; i++) { demo.fram(1 / 60); demo.kor('puckMata')(demo.kor('puckDemoRad')(10 + i)); demo.tick(); }
  demo.kor('pistStoppa()'); await vanta();
  assert.deepEqual(anrop, []);
  assert.equal(demo.kor('pist.pubVantar.size'), 0);
});

test('efterberäknat: sträckorna maskinen körde på spåret märks med mätningens tid, och skriver inte över nyare', async () => {
  const app = medEfter(null), pa = s => app.varde(`demoLangsSparet(${s / 2})`), O = app.varde('BAR_ORIGO');
  const segVid = s => { const p = pa(s), [gx, gy] = app.ruta(p.lat, p.lon); return app.kor(`sparSeg(${O.lat + (gy + .5) / app.M.lat},${O.lon + (gx + .5) / app.M.lon})`); };
  // Fyrtio sekunder längs spåret i 2,5 m/s kvällen före, och en avstickare trettio meter åt sidan.
  const rader = Array.from({ length: 40 }, (_, i) => Object.assign({ t: KVALL + i * 1000, h: 133 }, pa(1005 + i * 2.5)));
  const sidan = pa(1205); rader.push({ t: KVALL + 60000, h: 133, lat: sidan.lat, lon: sidan.lon + 30 / app.M.lon });
  const segs = [...new Set(rader.slice(0, 40).map((_, i) => segVid(1005 + i * 2.5)))];
  app.kor('applyPub')({ strack: { [segs[1]]: { spara: KVALL + 3600e3 }, [segs[2]]: { spara: KVALL - 3600e3 } } });
  app.las(rader); app.kor("efter.uppdrag='spara'");
  await app.spara();
  assert.equal(app.pubSant.length, 1);
  const p = app.pubSant[0];
  assert.deepEqual(Object.keys(p).sort(), segs.filter(s => s !== segs[1]).map(s => `strack/${s}/spara`).sort(), 'alla sträckor på spåret utom den som redan har en nyare tid; avstickaren märks inte');
  for (const t of Object.values(p)) assert.ok(t >= KVALL && t <= KVALL + 40000, 'mätningens tid, inte inläsningens: ' + new Date(t).toISOString());
  assert.ok(Object.values(p).some(t => t > KVALL), 'den senaste tiden i varje sträcka');
  // Ett pass som schaktar eller transporterar märker ingenting.
  app.pubSant.length = 0;
  app.las(rader); app.kor("efter.uppdrag='schakta'");
  await app.spara();
  assert.deepEqual(app.pubSant, []);
  assert.deepEqual(utanNat(app.fel), []);
});

test('publikt: bara maskinens ställe, sträckornas tider, snötemperaturen, anslagen och öppettiderna kan skrivas härifrån', () => {
  // Kopplingen till Firebase kontrollerar adresserna innan något skickas.
  // Allt som står som spårat kan tas bort på en gång, men aldrig skrivas den vägen.
  assert.match(appHtml, /if \(path === 'strack'\) return data === null \? fb\.dbm\.remove\(fb\.dbm\.ref\(fb\.db, 'publikt\/strack'\)\) : Promise\.reject\(new Error\('Ogiltig adress'\)\);/);
  assert.match(appHtml, /window\.pubSkriv = [\s\S]{0,500}\/\^\(maskin\\\/\[a-z0-9-\]\{1,20\}\|snotemp\\\/\(\[1-9\]\|1\[0-9\]\|20\)\|anslag\\\/\[A-Za-z0-9_-\]\{1,40\}\|oppet\\\/ord\|oppet\\\/stangning\\\/\[A-Za-z0-9_-\]\{1,40\}\)\$\/\.test\(path\)/);
  assert.match(appHtml, /window\.pubSkicka = [\s\S]{0,200}\/\^strack\\\/\[0-9\]\{1,4\}\\\/\(spara\|pista\)\$\/\.test\(k\)/);
  // Inloggningssidan lovar inte längre att inget visas publikt.
  assert.match(appHtml, /Driftdatan kräver inloggning och behörighet\./);
  assert.doesNotMatch(appHtml, /inget visas publikt/);
});

test('efterberäknat: ett orimligt stort snödjup varnar, men en vanlig snöhög gör det inte', () => {
  // Sex rutor norrut från brunn 4, barmarken på 130,000 m, pucken 2,70 m över en snöyta på 30–35 cm.
  const kor = (h, extra = []) => [...Array.from({ length: 6 }, (_, i) => ({ t: KVALL + i * 1000, n: 0.5 + i, h: h + i * 0.01 })), ...extra];
  const varning = app => [...app.visa('efter').matchAll(/<p class="mt-msg fel">([^<]*)<\/p>/g)].map(m => m[1]);
  const app = medEfter(kor(133.00));
  assert.deepEqual(varning(app), []);
  assert.match(app.main(), /Lägsta rutan: 30 cm, högsta: 35 cm\./, 'den högsta rutan står med, så att det syns om något sticker ut');
  // Antennhöjden inskriven som 0,27 i stället för 2,70: hela passet får 2,4 m för mycket snö.
  app.kor("efter.antenn='0,27'");
  assert.deepEqual(varning(app), ['Snödjupet blir över en och en halv meter i median. Kontrollera antennhöjden: den mäts från snöytan under maskinen upp till pucken.']);
  assert.match(app.main(), /median <b>27[56] cm<\/b>/);
  assert.match(app.main(), />Spara passet<\/button>/, 'varningen hindrar inte att passet sparas');
  // Strax under gränsen varnar inte: 1,45 m snö finns på en hög.
  app.kor("efter.antenn='1,55'");
  assert.deepEqual(varning(app), []);
  assert.match(app.main(), /median <b>14[78] cm<\/b>/);
  // Rätt antennhöjd, men en ruta där fixen var falsk eller pucken lyftes: 3,4 m över marken.
  const lyft = medEfter(kor(133.00, [{ t: KVALL + 7000, n: 7.5, h: 136.10 }]));
  assert.deepEqual(varning(lyft), ['Någon ruta ligger mer än tre meter över marken. På en snöhög kan det stämma. Annars har pucken lyfts eller fixen varit falsk: flytta tiderna så att den stunden inte kommer med.']);
  assert.match(lyft.main(), /högsta: 340 cm\./);
  // Den stunden går att klippa bort, och då är varningen borta.
  lyft.kor(`efter.till=${JSON.stringify(klocka(KVALL) + ':06')}`);
  assert.equal(lyft.rakna().rutor.length, 6);
  assert.deepEqual(varning(lyft), []);
  // En snöhög på två och en halv meter varnar inte.
  const hog = medEfter(kor(133.00, [{ t: KVALL + 7000, n: 7.5, h: 135.20 }]));
  assert.deepEqual(varning(hog), []);
  assert.match(hog.main(), /högsta: 250 cm\./);
});

/* ---------- anslagstavlan ---------- */

// En inloggad administratör, med den publika delen läst och tom.
function medAnslag(val) {
  const app = medPist(val);
  app.kor('setAdmin(true,"admin@example,com")');
  app.kor('applyPub')({});
  return Object.assign(app, { dt: ms => app.kor('toLocalDT')(ms), fyll: (text, fran, till) => app.kor(`anslagForm.text=${JSON.stringify(text)};anslagForm.fran=${JSON.stringify(fran)};anslagForm.till=${JSON.stringify(till)}`) });
}
const DYGN_MS = 864e5;

test('anslagstavlan: en administratör sätter upp ett meddelande med två tider, och databasen sätter klockan', async () => {
  const app = medAnslag(), nu = app.nu();
  const html = app.visa('anslag');
  assert.match(html, /id="pistanslag"[\s\S]*<textarea id="an_text" maxlength="240"[\s\S]*id="an_fran"[\s\S]*id="an_till"[\s\S]*>Sätt upp<\/button>/);
  assert.match(html, /det som skrivs här kan vem som helst läsa/);
  // Det som inte går att sätta upp, och varför.
  for (const [text, fran, till, fel] of [['', '', app.dt(nu + DYGN_MS), /Skriv meddelandet\./], ['   ', '', app.dt(nu + DYGN_MS), /Skriv meddelandet\./],
    ['x'.repeat(241), '', app.dt(nu + DYGN_MS), /Meddelandet är 241 tecken\. Högst 240 får plats\./], ['Hej', '', '', /Välj när meddelandet ska tas ned\./],
    ['Hej', '', 'i morgon', /Välj när meddelandet ska tas ned\./], ['Hej', '', app.dt(nu - 3600e3), /Tiden då meddelandet tas ned har redan varit\./],
    ['Hej', app.dt(nu + 2 * DYGN_MS), app.dt(nu + DYGN_MS), /Meddelandet måste tas ned efter att det börjat visas\./],
    ['Hej', 'snart', app.dt(nu + DYGN_MS), /Välj när meddelandet ska börja visas/], ['Hej', '', app.dt(nu + 400 * DYGN_MS), /Ett meddelande kan visas i högst ett år\./]]) {
    app.fyll(text, fran, till);
    await app.kor('anslagSpara()');
    assert.match(app.main(), fel, JSON.stringify([text.slice(0, 10), fran, till]));
    assert.match(app.main(), /class="mt-msg fel"/);
  }
  assert.deepEqual(app.pubSkrivet, []);
  // Ett meddelande som visas nu och tas ned om två dygn.
  app.fyll('  Premiär på torsdag.\nSpåret är öppet 06–22.  ', '', app.dt(nu + 2 * DYGN_MS));
  await app.kor('anslagSpara()');
  const [adress, data] = app.pubSkrivet.pop();
  assert.match(adress, /^anslag\/a[a-z0-9]{6,20}$/);
  assert.deepEqual(data, { text: 'Premiär på torsdag.\nSpåret är öppet 06–22.', fran: nu, till: nu + 2 * DYGN_MS, t: SERVERTID }, 'tiden det skrevs sätts av databasen, och inget namn följer med');
  assert.match(app.main(), /Sparat\. Meddelandet visas nu och tas ned /);
  assert.deepEqual(app.varde('[anslagForm.text,anslagForm.fran,anslagForm.till,anslagForm.id]'), ['', '', '', ''], 'fälten töms');
  // Ett som börjar visas senare.
  app.fyll('Kaffe och lussekatt i värmestugan 18–20.', app.dt(nu + DYGN_MS), app.dt(nu + 2 * DYGN_MS));
  await app.kor('anslagSpara()');
  assert.deepEqual([app.pubSkrivet[0][1].fran, app.pubSkrivet[0][1].till], [nu + DYGN_MS, nu + 2 * DYGN_MS]);
  assert.match(app.main(), /Sparat\. Meddelandet visas från /);
  assert.notEqual(app.pubSkrivet.pop()[0], adress, 'varje nytt meddelande får ett eget id');
  // Säger databasen nej står texten kvar.
  app.svaraPubMed(NEJ);
  app.fyll('Stängt i dag', '', app.dt(nu + DYGN_MS));
  await app.kor('anslagSpara()');
  assert.match(app.main(), /Kunde inte spara: databasen sa nej/);
  assert.equal(app.kor('anslagForm.text'), 'Stängt i dag');
  assert.deepEqual(utanNat(app.fel), []);
});

test('anslagstavlan: listan säger vad som gäller, och ett meddelande ändras eller tas bort med två tryck', async () => {
  const app = medAnslag(), nu = app.nu(), H = 3600e3;
  // Kortet "Det allmänheten ser" står i Efter passet och tavlan under Admin: titta där och gå tillbaka.
  const pubkort = () => { const kort = /<div id="pist_pub">([\s\S]*)<\/div><\/div>\s*<\/div>\s*$/.exec(app.visa('efter'))[1]; app.visa('anslag'); return kort; };
  assert.match(pubkort(), /<b>Anslag<\/b> <span class="muted small">inget visas just nu<\/span>/);
  assert.match(app.main(), /id="pist_anslag"><p class="muted small"[^>]*>Inga meddelanden\./);
  app.kor('applyPub')({ anslag: { a1: { text: 'Premiär på torsdag', fran: nu - H, till: nu + H, t: nu }, a2: { text: 'Kaffe i värmestugan', fran: nu + H, till: nu + 2 * H, t: nu },
    a3: { text: 'Gammalt', fran: nu - 3 * H, till: nu - 2 * H, t: nu }, a5: { text: '<img src=x onerror=alert(1)>', fran: nu - 1000, till: nu + H, t: nu },
    "x');alert(1);('": { text: 'Elak nyckel', fran: nu - H, till: nu + H, t: nu }, a6: { text: '   ', fran: nu - H, till: nu + H }, a7: { text: 'Bakvänt', fran: nu, till: nu - 1 }, a8: { text: 5, fran: nu - H, till: nu + H }, a9: null } });
  const html = app.visa('anslag'), lista = /id="pist_anslag">([\s\S]*?)<\/table>/.exec(html)[1];
  assert.deepEqual([...lista.matchAll(/<b>(Visas nu|Kommer|Har tagits ned)<\/b><br>([^<]*)/g)].map(m => [m[1], m[2]]),
    [['Visas nu', 'Premiär på torsdag'], ['Visas nu', '&lt;img src=x onerror=alert(1)&gt;'], ['Kommer', 'Kaffe i värmestugan'], ['Har tagits ned', 'Gammalt']], 'det som visas först; felformat och elaka nycklar är inte med');
  assert.doesNotMatch(html, /<img src=x/, 'text i ett meddelande blir aldrig kod');
  // Knapparna bär bara meddelandets id, och det går genom jsArg.
  const knappar = onclick(lista);
  // Dela finns för administratören, men inte för det som redan tagits ned.
  assert.deepEqual(knappar, ['a1', 'a5', 'a2', 'a3'].flatMap(id => [...(id === 'a3' ? [] : [`anslagDela("${id}")`]), `anslagAndra("${id}")`, `anslagBort("${id}")`]));
  for (const k of knappar) assert.deepEqual(korOnclick(k, ['anslagDela', 'anslagAndra', 'anslagBort']).intrang, []);
  // Kortet "Det allmänheten ser" visar bara det som gäller nu.
  const kort = pubkort();
  assert.match(kort, /<b>Anslag<\/b> <span class="muted small">Premiär på torsdag · tas ned /);
  assert.doesNotMatch(kort, /Kaffe i värmestugan|Gammalt|<img/);
  // Ändra: fälten fylls, och meddelandet behåller sitt id.
  app.kor('anslagAndra("a2")');
  assert.match(app.visa('anslag'), />Spara ändringen<\/button><button class="linkbtn" onclick="anslagAvbryt\(\)">Avbryt<\/button>/);
  assert.deepEqual(app.varde('[anslagForm.id,anslagForm.text,anslagForm.fran,anslagForm.till]'), ['a2', 'Kaffe i värmestugan', app.dt(nu + H), app.dt(nu + 2 * H)]);
  app.kor("anslagForm.text='Kaffe och lussekatt i värmestugan'");
  await app.kor('anslagSpara()');
  assert.deepEqual(app.pubSkrivet.pop(), ['anslag/a2', { text: 'Kaffe och lussekatt i värmestugan', fran: nu + H, till: nu + 2 * H, t: SERVERTID }]);
  app.kor('anslagAndra("a2")'); app.kor('anslagAvbryt()');
  assert.equal(app.kor('anslagForm.id'), '');
  // Ta bort: första trycket frågar, andra tar bort.
  await app.kor('anslagBort("a1")');
  assert.deepEqual(app.pubSkrivet, []);
  assert.match(app.main(), /Ta bort meddelandet\? Tryck en gång till\.[\s\S]*Tryck igen/);
  await app.kor('anslagBort("a1")');
  assert.deepEqual(app.pubSkrivet.pop(), ['anslag/a1', null]);
  await app.kor(`anslagBort("x');alert(1);('")`); await app.kor(`anslagBort("x');alert(1);('")`);
  assert.deepEqual(app.pubSkrivet, [], 'ett id som inte är ett id skickas aldrig');
  // Tiden går: det som skulle komma visas, och det som visades har tagits ned.
  app.fram(61);
  const senare = /id="pist_anslag">([\s\S]*?)<\/table>/.exec(app.visa('anslag'))[1];
  assert.deepEqual([...senare.matchAll(/<b>(Visas nu|Kommer|Har tagits ned)<\/b><br>([^<]*)/g)].map(m => [m[1], m[2]]).filter(x => /Premiär|Kaffe/.test(x[1])),
    [['Visas nu', 'Kaffe i värmestugan'], ['Har tagits ned', 'Premiär på torsdag']]);
  assert.deepEqual(utanNat(app.fel), []);
});

test('anslagstavlan: administratörer och den som får mäta ser rutan och kan skriva, andra inte, och ?demo sparar ingenting', async () => {
  // En förare som får mäta men inte är administratör (reglerna släpper in dem sedan 9 december).
  const forare = medPist();
  forare.kor('applyPub')({ anslag: { a1: { text: 'Premiär', fran: forare.nu() - 1000, till: forare.nu() + 3600e3, t: 1 } } });
  assert.doesNotMatch(forare.visa('anslag'), /id="pistanslag"/, 'Admins vy är inte förarens');
  assert.equal(forare.kor('current'), 'start');
  assert.match(forare.visa('efter'), /id="pistanslag"[\s\S]*<textarea id="an_text"/, 'föraren har tavlan under Efter passet');
  assert.match(forare.main(), /id="pistpub"[\s\S]*<b>Anslag<\/b> <span class="muted small">Premiär · tas ned /, 'och ser vad som står på tavlan');
  forare.kor(`anslagForm.text='Spårat till brunn 9';anslagForm.till=${JSON.stringify(forare.kor('toLocalDT')(forare.nu() + 864e5))}`);
  await forare.kor('anslagSpara()');
  assert.equal(forare.pubSkrivet.length, 1);
  assert.match(forare.pubSkrivet[0][0], /^anslag\/a[a-z0-9]{6,20}$/);
  assert.equal(forare.pubSkrivet[0][1].text, 'Spårat till brunn 9');
  // Föraren skriver på tavlan men delar inte till Facebook: bara administratörer talar för klubben där.
  assert.doesNotMatch(forare.visa('efter'), /anslagDela\(|Dela till Facebook/);
  forare.kor('anslagDela("a1")');
  assert.equal(forare.kor('dela'), null);
  // En medlem som inte får mäta: ingen ruta, och inget skrivs.
  const medlem = medPist(undefined, { konto: null });
  medlem.kor('applyPub')({ anslag: { a1: { text: 'Premiär', fran: medlem.nu() - 1000, till: medlem.nu() + 3600e3, t: 1 } } });
  for (const vy of ['panel', 'efter', 'pistinst', 'anslag']) assert.doesNotMatch(medlem.visa(vy), /id="pistanslag"/, vy);
  assert.match(medlem.visa('efter'), /id="pistpub"[\s\S]*<b>Anslag<\/b> <span class="muted small">Premiär · tas ned /, 'men vad som står på tavlan ser alla');
  medlem.kor(`anslagForm.text='Hej';anslagForm.till=${JSON.stringify(medlem.kor('toLocalDT')(medlem.nu() + 864e5))}`);
  await medlem.kor('anslagSpara()');
  assert.equal(medlem.kor('anslagForm.msg'), 'Bara administratörer och den som får mäta skriver på anslagstavlan.');
  await medlem.kor('anslagBort("a1")'); await medlem.kor('anslagBort("a1")');
  assert.deepEqual(medlem.pubSkrivet, []);
  // En avstängd maskin: kontot står kvar men får inte skriva (som i reglerna).
  const avstangd = medPist(undefined, { maskin: { namn: 'PistenBully 100', antenn: 3, dh: 0, dn: 0, de: 0, aktiv: false } });
  assert.doesNotMatch(avstangd.visa('efter'), /id="pistanslag"/);
  avstangd.kor(`anslagForm.text='Hej';anslagForm.till=${JSON.stringify(avstangd.kor('toLocalDT')(avstangd.nu() + 864e5))}`);
  await avstangd.kor('anslagSpara()');
  assert.deepEqual(avstangd.pubSkrivet, []);
  // Utloggning tömmer det halvskrivna.
  medlem.kor('pistRensa()');
  assert.equal(medlem.kor('anslagForm.text'), '');
  // ?demo: ingen blir administratör där, och inget sparas.
  const demo = medKlocka(undefined, { search: '?demo' }), anrop = [];
  demo.ctx.pubSkriv = (...a) => { anrop.push(a); return Promise.resolve(); };
  demo.kor('setAdmin(true,"admin@example,com")');
  for (const vy of ['efter', 'anslag']) assert.doesNotMatch(demo.visa(vy), /id="pistanslag"/, vy);
  demo.kor(`anslagForm.text='Hej';anslagForm.till=${JSON.stringify(demo.kor('toLocalDT')(demo.nu() + 864e5))}`);
  await demo.kor('anslagSpara()');
  assert.equal(demo.kor('anslagForm.msg'), 'I ?demo sparas ingenting.');
  assert.deepEqual(anrop, []);
});

/* ---------- dela till Facebook ---------- */

// Små JPEG-filer, segment för segment: början, ett segment, bilddatan, slut.
const seg = (m, data) => [0xFF, m, (data.length + 2) >> 8, (data.length + 2) & 255, ...data];
const ascii = s => [...s].map(c => c.charCodeAt(0));
const jpeg = (...segment) => new Uint8Array([0xFF, 0xD8, ...segment.flat(), 0xFF, 0xDA, 0, 2, 1, 2, 3, 0xFF, 0xD9]);
const JFIF = seg(0xE0, [...ascii('JFIF'), 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]);
const RENT = jpeg(JFIF, seg(0xDB, [0, 1, 2]), seg(0xE2, ascii('ICC_PROFILE')));
const MED_EXIF = jpeg(JFIF, seg(0xE1, [...ascii('Exif'), 0, 0, 0x4D, 0x4D, 0, 42]));

test('dela till Facebook: bara en bild utan Exif, XMP eller IPTC får delas', () => {
  const app = medAnslag(), md = u => app.varde(`jpegMetadata(new Uint8Array(${JSON.stringify([...u])}))`);
  assert.deepEqual(md(RENT), [], 'det en webbläsare skriver (JFIF, tabeller, färgprofil) är rent');
  assert.deepEqual(md(MED_EXIF), ['Exif']);
  assert.deepEqual(md(jpeg(seg(0xE1, ascii('http://ns.adobe.com/xap/1.0/')))), ['XMP'], 'XMP kan också bära platsen');
  assert.deepEqual(md(jpeg(JFIF, seg(0xED, ascii('Photoshop 3.0')))), ['IPTC']);
  // Fyllnadsbyte och markörer utan längd läses förbi.
  assert.deepEqual(md(new Uint8Array([0xFF, 0xD8, 0xFF, 0xFF, ...seg(0xE1, ascii('Exif')), 0xFF, 0xDA, 0, 2])), ['Exif']);
  // Det som inte går att läsa till slut räknas inte som rent.
  for (const u of [new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0, 0]), new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 0, 1, 0, 0]), new Uint8Array([0xFF, 0xD8, ...JFIF]), new Uint8Array([0xFF, 0xD8, 0x12, 0x34, 0, 0])])
    assert.ok(md(u).includes('okänt'), JSON.stringify([...u]));
});

test('dela till Facebook: texten med den märkta länken kopieras, och bilden delas genom telefonens delningsruta', async () => {
  const app = medAnslag(), nu = app.nu(), H = 3600e3, kopierat = [], delat = [];
  app.ctx.File = File;
  app.ctx.navigator.clipboard = { writeText: async t => { kopierat.push(t); } };
  app.ctx.navigator.canShare = d => !!d.files;
  app.ctx.navigator.share = async d => { delat.push(d); };
  app.kor('applyPub')({ anslag: { a1: { text: 'Nyspårat i morse, −6 och sol.', fran: nu - H, till: nu + H, t: nu } } });
  assert.doesNotMatch(app.visa('anslag'), /Dela till Facebook/, 'rutan syns först när man tryckt Dela');
  app.kor('anslagDela("a1")');
  const html = app.main(), text = 'Nyspårat i morse, −6 och sol.\n\nSpår och väder just nu: https://skidspar.pettersson.app/?fb';
  assert.match(html, /<b>Dela till Facebook<\/b> <button class="hj-knapp" onclick="hjalp\('fbdela'\)"/);
  assert.ok(html.includes(text), 'texten som kopieras står att läsa');
  assert.match(html, /<input type="file" id="dela_bild" accept="image\/\*" onchange="delaBild\(this\)">/);
  assert.match(html, />Kopiera texten och dela<\/button>/);
  assert.doesNotMatch(html, /\?demo: meddelandet är påhittat/);
  // Utan bild: bara texten.
  await app.kor('delaSkicka()');
  assert.deepEqual(kopierat, [text]);
  assert.deepEqual(JSON.parse(JSON.stringify(delat)), [{ text }], 'utan bild skickas bara texten');
  assert.match(app.kor('dela.msg'), /^Klart\./);
  // Med bild. Omritningen kräver en riktig webbläsare, så den byts ut här.
  app.kor('anslagDela("a1")');
  app.kor(`bildTillJpeg=async()=>({blob:new Blob([new Uint8Array(${JSON.stringify([...RENT])})],{type:'image/jpeg'}),b:2048,h:1536})`);
  await app.kor('delaBild({files:[{}]})');
  assert.equal(app.kor('dela.err'), false);
  assert.match(app.main(), /<img src="blob:[^"]+" alt="Bilden som delas"[\s\S]*2048 × 1536 punkter, 1 kB, utan platsen och andra uppgifter från kameran\. <a href="blob:[^"]+" download="sparet\.jpg">Spara bilden<\/a>/);
  await app.kor('delaSkicka()');
  assert.equal(delat.length, 2);
  assert.equal(delat[1].text, text);
  assert.equal(delat[1].files.length, 1);
  assert.equal(delat[1].files[0].name, 'sparet.jpg');
  assert.equal(delat[1].files[0].type, 'image/jpeg');
  assert.deepEqual(new Uint8Array(await delat[1].files[0].arrayBuffer()), RENT, 'det som delas är den omritade bilden');
  // En bild som fortfarande bär Exif delas aldrig.
  app.kor(`bildTillJpeg=async()=>({blob:new Blob([new Uint8Array(${JSON.stringify([...MED_EXIF])})],{type:'image/jpeg'}),b:800,h:600})`);
  await app.kor('delaBild({files:[{}]})');
  assert.equal(app.kor('dela.err'), true);
  assert.match(app.kor('dela.msg'), /^Bilden delas inte: den bär fortfarande uppgifter från kameran \(Exif\)/);
  assert.equal(app.kor('dela.blob'), null);
  assert.doesNotMatch(app.main(), /alt="Bilden som delas"/);
  // Stäng tömmer rutan.
  app.kor('delaStang()');
  assert.equal(app.kor('dela'), null);
  assert.doesNotMatch(app.main(), /Dela till Facebook/);
});

test('dela till Facebook: avbruten delning, nekad delning och en webbläsare utan delning', async () => {
  const app = medAnslag(), nu = app.nu(), kopierat = [], delat = [];
  app.ctx.File = File;
  app.ctx.navigator.clipboard = { writeText: async t => { kopierat.push(t); } };
  app.kor('applyPub')({ anslag: { a1: { text: 'Hej', fran: nu - 1000, till: nu + 3600e3, t: nu } } });
  app.visa('anslag'); app.kor('anslagDela("a1")');
  const fel = namn => async d => { delat.push(d); throw Object.assign(new Error(namn), { name: namn }); };
  // Avbrutet i delningsrutan: inget fel, texten ligger kvar kopierad.
  app.ctx.navigator.share = fel('AbortError');
  await app.kor('delaSkicka()');
  assert.equal(app.kor('dela.msg'), 'Delningen avbröts. Texten är kopierad.');
  assert.equal(app.kor('dela.err'), false);
  assert.match(app.main(), />Dela<\/button>/, 'nästa tryck delar direkt');
  // Nekat (telefonen kräver ett nytt tryck): nästa tryck kopierar inte igen.
  app.ctx.navigator.share = fel('NotAllowedError');
  await app.kor('delaSkicka()');
  assert.equal(kopierat.length, 1);
  assert.match(app.kor('dela.msg'), /tryck Dela en gång till/);
  app.ctx.navigator.share = async d => { delat.push(d); };
  await app.kor('delaSkicka()');
  assert.equal(delat.length, 3);
  // Urklippet går inte: ingen delning utan texten.
  app.ctx.navigator.clipboard = { writeText: async () => { throw new Error('nej'); } };
  await app.kor('delaSkicka()');
  assert.equal(delat.length, 3);
  assert.match(app.kor('dela.msg'), /^Texten gick inte att kopiera/);
  // En dator utan delning av bilder: texten kopieras och bilden går att spara.
  app.ctx.navigator.clipboard = { writeText: async t => { kopierat.push(t); } };
  app.ctx.navigator.canShare = () => false;
  app.kor(`bildTillJpeg=async()=>({blob:new Blob([new Uint8Array(${JSON.stringify([...RENT])})],{type:'image/jpeg'}),b:10,h:10})`);
  await app.kor('delaBild({files:[{}]})');
  await app.kor('delaSkicka()');
  assert.equal(delat.length, 3);
  assert.match(app.kor('dela.msg'), /^Texten är kopierad\. Den här webbläsaren kan inte dela bilder/);
  // Utan inloggad administratör händer ingenting.
  assert.equal(kopierat.length, 2);
  app.kor('setAdmin(false,"")');
  await app.kor('delaSkicka()');
  assert.equal(kopierat.length, 2);
  assert.equal(delat.length, 3);
});

/* ---------- en spårning inskriven för hand ---------- */

// Sträckornas nummer som sammanhängande bitar, "27-60, 116-149".
const bitar = s => { const ut = []; let f = s[0], p = s[0]; for (const i of s.slice(1)) { if (i !== p + 1) { ut.push(f + '-' + p); f = i; } p = i; } if (s.length) ut.push(f + '-' + p); return ut.join(', '); };

test('spårning för hand: från brunn till brunn blir gatan emellan, åt båda hållen', () => {
  const app = medPist(), antal = app.kor('sparAntalSeg()'), vand = app.kor('sparVand()');
  const seg = (a, b) => app.varde(`handSegment(${a},${b})`);
  // Brunnarna ligger i ordning längs gatan från vändslingan i söder, och nära spårlinjen.
  // u = meter från vändningen i söder, på vägen norrut.
  const W = app.varde('WELLS').filter(w => !w.spare), u = w => app.kor(`sparPaHall(${w.lat},${w.lon},1)`);
  for (let n = 1; n < 16; n++) assert.ok(u(W[n]) > u(W[n - 1]) + 30, `brunn ${n + 1} ligger längre norrut på gatan än brunn ${n}`);
  for (const w of W) assert.ok(app.kor(`sparAvst(${w.lat},${w.lon})`) < 15, 'brunn ' + w.no + ' ligger vid spåret');
  assert.ok(Math.min(u(W[0]), app.kor(`sparPaHall(${W[0].lat},${W[0].lon},-1)`)) < 40, 'brunn 1 ligger i vändslingan');
  // Brunn 4 till brunn 9: två bitar, en åt varje håll, lika långa, och samma oavsett vilken brunn som väljs först.
  const s49 = seg(4, 9), langd = u(W[8]) - u(W[3]);
  assert.deepEqual(s49, seg(9, 4));
  const b = bitar(s49).split(', ').map(x => x.split('-').map(Number));
  assert.equal(b.length, 2, bitar(s49));
  for (const [a, c] of b) assert.ok(Math.abs((c - a + 1) * 10 - langd) <= 20, `biten ${a}-${c} mot ${langd.toFixed(0)} m mellan brunnarna`);
  assert.ok(b[0][1] * 10 < vand && b[1][0] * 10 > vand, 'en bit på vägen söderut och en på vägen norrut');
  /* De två bitarna slutar mitt emot varandra på gatan, också längst i norr,
     där de två hållen inte är lika långa. Varje brunn läggs på vart håll för sig. */
  const borjan = i => app.varde(`sparBit(${i})`)[0], slut = i => app.varde(`sparBit(${i})`).pop(), avst = (p, q) => Math.hypot((p[0] - q[0]) * app.M.lat, (p[1] - q[1]) * app.M.lon);
  for (const [x, y] of [[4, 9], [2, 3], [9, 12]]) {
    const [p, q] = bitar(seg(x, y)).split(', ').map(z => z.split('-').map(Number));
    assert.ok(avst(borjan(p[0]), slut(q[1])) < 15 && avst(slut(p[1]), borjan(q[0])) < 15, `brunn ${x}–${y}: ändarna ligger ${avst(borjan(p[0]), slut(q[1])).toFixed(0)} och ${avst(slut(p[1]), borjan(q[0])).toFixed(0)} m isär`);
  }
  // Sträckorna ligger på var sin sida om vändningen: minus på vägen dit, plus på vägen därifrån.
  assert.ok(app.kor(`sparV(${b[0][0] * 10 + 5})`) < 0 && app.kor(`sparV(${b[1][0] * 10 + 5})`) > 0);
  assert.equal(app.kor(`sparV(${vand})`), 0);
  // Brunn 1 ligger i vändslingan: väljs den följer slingan med, och det blir en enda bit genom vändningen.
  const s16 = seg(1, 6);
  assert.equal(bitar(s16).split(', ').length, 1, bitar(s16));
  assert.ok(s16.includes(Math.floor(vand / 10)), 'vändningen är med');
  // Brunn 17–19 ligger i öglan i norr: väljs någon av dem följer hela öglan med, från brunn 16.
  const ogla = seg(16, 19);
  assert.equal(bitar(ogla).split(', ').length, 1, bitar(ogla));
  for (const n of [17, 18, 19]) assert.deepEqual(seg(n, n), ogla, 'brunn ' + n + ' ensam ger hela öglan');
  assert.deepEqual(seg(16, 17), ogla);
  // Brunn 13 till 16 går förbi spårlinjens början: tre bitar i numren, men sammanhängande på marken.
  assert.ok(seg(13, 16).includes(0) && seg(13, 16).includes(antal - 1));
  // Hela gatan är hela varvet. Samma brunn två gånger är bara stället vid brunnen, åt båda hållen.
  assert.equal(seg(1, 19).length, antal);
  assert.ok(seg(6, 6).length >= 2 && seg(6, 6).length <= 4, bitar(seg(6, 6)));
  // Det som inte är en brunn ger ingenting: reservbrunnen, noll, text.
  for (const [a, c] of [[20, 4], [0, 4], [4, 21], ['"x"', 4], [4.5, 9]]) assert.equal(app.kor(`handSegment(${a},${c})`), null, a + '→' + c);
});

// En telefon som får mäta, med den publika delen läst, och rutan ifylld.
function medHand(fran, till, nar = '', strack = {}) {
  const app = medPist();
  app.kor('applyPub')({ strack });
  app.kor(`pist.sh.fran=${JSON.stringify(String(fran))};pist.sh.till=${JSON.stringify(String(till))};pist.sh.nar=${JSON.stringify(nar)}`);
  return app;
}

test('spårning för hand: sparas efter två tryck, med den valda tiden, och bara som spårat', async () => {
  const app = medHand(4, 9), nu = app.nu(), s = app.varde('handSegment(4,9)');
  const html = app.visa('efter');
  assert.match(html, /id="pistsparhand"[\s\S]*>Hela varvet<\/button><button class="on"[^>]*>Brunn till brunn<\/button>[\s\S]*id="sh_fran"[\s\S]*id="sh_till"[\s\S]*id="sh_nar"/);
  assert.match(html, /id="sh_sum"[^>]*>Från brunn 4 till brunn 9, åt båda hållen: 0,7 km\.</);
  // Första trycket frågar, med hur långt och när.
  await app.kor('sparHandSpara()');
  assert.deepEqual(app.pubSant, []);
  assert.match(app.visa('efter'), /Markera 0,7 km som spårat 12:00\? Det visas för gästerna\. Tryck en gång till\./);
  assert.match(app.main(), />Tryck igen för att spara<\/button>/);
  await app.kor('sparHandSpara()');
  assert.equal(app.pubSant.length, 1);
  assert.deepEqual(Object.keys(app.pubSant[0]).sort(), s.map(i => `strack/${i}/spara`).sort(), 'just sträckorna mellan brunnarna, och bara som spårat');
  assert.ok(Object.values(app.pubSant[0]).every(t => t === nu), 'tomt tidsfält betyder nu');
  assert.match(app.main(), /Sparat: 0,7 km står som spårat 12:00\./);
  assert.deepEqual(app.varde('[pist.sh.fran,pist.sh.till,pist.sh.nar]'), ['', '', ''], 'fälten töms');
  // Inget av det går genom kön med mätningarna.
  assert.deepEqual(app.ko(), []);
  // En vald tid i morse.
  const morgon = medHand(4, 9, ''), t = morgon.nu() - 5 * 3600e3;
  morgon.kor(`pist.sh.nar=${JSON.stringify(morgon.kor('toLocalDT')(t))}`);
  await morgon.kor('sparHandSpara()'); await morgon.kor('sparHandSpara()');
  assert.ok(Object.values(morgon.pubSant[0]).every(x => x === t));
  // Ändras valet mellan trycken frågar rutan om igen.
  const andrad = medHand(4, 9);
  await andrad.kor('sparHandSpara()');
  andrad.kor("pist.sh.till='12'");
  await andrad.kor('sparHandSpara()');
  assert.deepEqual(andrad.pubSant, [], 'det andra trycket gällde ett annat val');
  assert.match(andrad.visa('efter'), /Markera 1,0 km som spårat/);
  assert.deepEqual(utanNat(app.fel), []);
});

test('spårning för hand: hela varvet, det senaste gäller, och det som inte går sägs ifrån', async () => {
  const nu0 = medPist().nu();
  // Hela varvet.
  const hela = medHand('', '');
  hela.kor('sparHandHela(true)');
  assert.match(hela.visa('efter'), /id="sh_sum"[^>]*>Hela varvet, 2,3 km\.</);
  assert.doesNotMatch(hela.main(), /id="sh_fran"/);
  await hela.kor('sparHandSpara()'); await hela.kor('sparHandSpara()');
  assert.equal(Object.keys(hela.pubSant[0]).length, hela.kor('sparAntalSeg()'));
  // En sträcka som redan har en nyare tid rörs inte, och det sägs.
  const s = medPist().varde('handSegment(4,9)');
  const nyare = medHand(4, 9, '', { [s[0]]: { spara: nu0 + 1000 }, [s[1]]: { spara: nu0 }, [s[2]]: { spara: nu0 - 1000, pista: nu0 + 5000 } });
  await nyare.kor('sparHandSpara()'); await nyare.kor('sparHandSpara()');
  assert.deepEqual(Object.keys(nyare.pubSant[0]).sort(), s.slice(2).map(i => `strack/${i}/spara`).sort(), 'två sträckor hade redan en lika ny eller nyare spårning; pistningen spelar ingen roll');
  assert.match(nyare.visa('efter'), /2 sträckor hade redan en nyare tid och rördes inte\./);
  const alla = medHand(4, 9, '', Object.fromEntries(s.map(i => [i, { spara: nu0 + 1000 }])));
  await alla.kor('sparHandSpara()'); await alla.kor('sparHandSpara()');
  assert.deepEqual(alla.pubSant, []);
  assert.match(alla.visa('efter'), /Hela den sträckan har redan en nyare spårning\./);
  // Det som inte går.
  const dt = (app, ms) => app.kor('toLocalDT')(ms);
  for (const [fran, till, nar, fel] of [['', '', '', /Välj från vilken brunn till vilken brunn/], [4, '', '', /Välj från vilken brunn/], [4, 20, '', /Välj från vilken brunn/],
    [4, 9, 'i morse', /Välj när det var klart/], [4, 9, m => dt(m, m.nu() + 3600e3), /Den tiden har inte varit än\./], [4, 9, m => dt(m, m.nu() - 8 * 864e5), /mer än en vecka sedan/]]) {
    const app = medHand(fran, till);
    app.kor(`pist.sh.nar=${JSON.stringify(typeof nar === 'function' ? nar(app) : nar)}`);
    await app.kor('sparHandSpara()'); await app.kor('sparHandSpara()');
    assert.match(app.visa('efter'), fel, JSON.stringify([fran, till]));
    assert.deepEqual(app.pubSant, []);
  }
  // Den publika delen är inte läst än: då vet rutan inte vad som redan står där.
  const olast = medPist();
  olast.kor("pist.sh.fran='4';pist.sh.till='9'");
  await olast.kor('sparHandSpara()'); await olast.kor('sparHandSpara()');
  assert.match(olast.visa('efter'), /Den publika delen är inte hämtad än/);
  assert.deepEqual(olast.pubSant, []);
  // Säger databasen nej står valet kvar.
  const nej = medHand(4, 9);
  nej.svaraPubMed(NEJ);
  await nej.kor('sparHandSpara()'); await nej.kor('sparHandSpara()');
  assert.match(nej.visa('efter'), /Kunde inte spara: databasen sa nej/);
  assert.deepEqual(nej.varde('[pist.sh.fran,pist.sh.till]'), ['4', '9']);
});

test('spårning för hand: samma som sist, och tiden står på nu men går att ändra', async () => {
  const nu0 = medPist().nu(), s49 = medPist().varde('handSegment(4,9)'), s1214 = medPist().varde('handSegment(12,14)');
  const igar = nu0 - 864e5, gammal = nu0 - 3 * 864e5;
  // Senaste omgången: brunn 4–9 i går, en sträcka en timme före (samma omgång), och brunn 12–14 för tre dygn sedan.
  const strack = Object.assign(Object.fromEntries(s1214.map(i => [i, { spara: gammal }])),
    Object.fromEntries(s49.map((i, n) => [i, { spara: n ? igar : igar - 3600e3 }])),
    { [s1214[0]]: { spara: gammal, pista: nu0 - 1000 } });
  const app = medHand('', '', '', strack);
  let html = app.visa('efter');
  // Tre val; tiden står på nu.
  assert.match(html, />Hela varvet<\/button><button class="on" onclick="sparHandHela\(false\)">Brunn till brunn<\/button><button class="" onclick="sparHandSist\(\)">Samma som sist<\/button>/);
  assert.ok(html.includes(`id="sh_nar" value="${app.kor('toLocalDT(Date.now())')}"`), 'tiden står på nu');
  app.kor('sparHandSist()');
  html = app.main();
  assert.match(html, /<button class="" onclick="sparHandHela\(true\)">Hela varvet<\/button><button class=""[^>]*>Brunn till brunn<\/button><button class="on"[^>]*>Samma som sist<\/button>/);
  assert.doesNotMatch(html, /id="sh_fran"/);
  const km = app.kor(`num(${JSON.stringify(s49)}.reduce((s,i)=>s+segLangd(i),0)/1000,1)`);
  assert.match(html, new RegExp(`id="sh_sum"[^>]*>Samma sträckor som spårades senast \\(${app.kor(`narKort(${igar})`).replace(/[/:]/g, '\\$&')}\\): ${km} km\\.<`));
  // I går kväll: bara den senaste omgångens sträckor, med den valda tiden. Pistningen räknas inte.
  const t = nu0 - 15 * 3600e3;
  app.kor(`pist.sh.nar=${JSON.stringify(app.kor('toLocalDT')(t))}`);
  await app.kor('sparHandSpara()'); await app.kor('sparHandSpara()');
  assert.equal(app.pubSant.length, 1);
  assert.deepEqual(Object.keys(app.pubSant[0]).sort(), s49.map(i => `strack/${i}/spara`).sort());
  assert.ok(Object.values(app.pubSant[0]).every(x => x === t));
  // Inget spårat än, eller den publika delen inte hämtad: inget att upprepa, och inget sparas.
  const tom = medHand('', '', '', { 3: { pista: nu0 } });
  tom.kor('sparHandSist()');
  assert.match(tom.visa('efter'), /id="sh_sum"[^>]*>Inget står som spårat än, så det finns inget att upprepa\.</);
  await tom.kor('sparHandSpara()'); await tom.kor('sparHandSpara()');
  assert.deepEqual(tom.pubSant, []);
  const olast = medPist();
  olast.kor('sparHandSist()');
  assert.match(olast.visa('efter'), /id="sh_sum"[^>]*>Den publika delen är inte hämtad än/);
  await olast.kor('sparHandSpara()'); await olast.kor('sparHandSpara()');
  assert.deepEqual(olast.pubSant, []);
  // Byte till ett annat val mellan trycken frågar om igen.
  const byt = medHand(4, 9, '', strack);
  await byt.kor('sparHandSpara()');
  byt.kor('sparHandSist()');
  await byt.kor('sparHandSpara()');
  assert.deepEqual(byt.pubSant, []);
  assert.deepEqual(utanNat(app.fel), []);
});

test('spårning för hand: bara den som får mäta skriver in, bara en administratör tar bort allt, och ?demo sparar ingenting', async () => {
  const utan = medPist(undefined, { konto: null });
  utan.kor('applyPub')({});
  assert.doesNotMatch(utan.visa('efter'), /id="pistsparhand"/);
  utan.kor("pist.sh.fran='4';pist.sh.till='9'");
  await utan.kor('sparHandSpara()'); await utan.kor('sparHandSpara()');
  assert.equal(utan.kor('pist.sh.msg'), 'Det här kontot får inte skriva in spårningar.');
  assert.deepEqual(utan.pubSant, []);
  // Att ta bort allt som står som spårat: bara för administratörer, med två tryck.
  const medlem = medHand(4, 9);
  assert.doesNotMatch(medlem.visa('efter'), /sparHandTom/);
  await medlem.kor('sparHandTom()'); await medlem.kor('sparHandTom()');
  assert.deepEqual(medlem.pubSkrivet, []);
  const admin = medHand(4, 9);
  admin.kor('setAdmin(true,"admin@example,com")');
  assert.match(admin.visa('efter'), /onclick="sparHandTom\(\)">Ta bort allt som står som spårat<\/button>/);
  await admin.kor('sparHandTom()');
  assert.deepEqual(admin.pubSkrivet, []);
  assert.match(admin.visa('efter'), /Ta bort allt som står som spårat och pistat för gästerna\? Tryck en gång till\./);
  assert.match(admin.main(), /onclick="sparHandTom\(\)">Tryck igen för att ta bort<\/button>/);
  await admin.kor('sparHandTom()');
  assert.deepEqual(admin.pubSkrivet, [['strack', null]]);
  // ?demo.
  const demo = medKlocka(undefined, { search: '?demo' }), anrop = [];
  demo.ctx.pubSkicka = (...a) => { anrop.push(a); return Promise.resolve(); };
  demo.ctx.pubSkriv = (...a) => { anrop.push(a); return Promise.resolve(); };
  assert.match(demo.visa('efter'), /id="pistsparhand"/);
  demo.kor("pist.sh.fran='4';pist.sh.till='9'");
  await demo.kor('sparHandSpara()'); await demo.kor('sparHandSpara()');
  assert.equal(demo.kor('pist.sh.msg'), 'I ?demo sparas ingenting.');
  await demo.kor('sparHandTom()'); await demo.kor('sparHandTom()');
  assert.deepEqual(anrop, []);
  // Utloggning tömmer valet.
  medlem.kor('pistRensa()');
  assert.deepEqual(medlem.varde('[pist.sh.fran,pist.sh.till]'), ['', '']);
});

/* ---------- förarvyn: ansluta pucken, och ett pass utan korrektioner ---------- */

/* En låtsaspuck för Web Bluetooth: requestDevice (väljaren) och getDevices
   (pucken telefonen redan känner). ch.fyr skickar text som pucken gör. */
function bluetooth(app, { kanda = null, svarar = true } = {}) {
  app.ctx.TextDecoder = TextDecoder;
  const valt = [], lyss = [];
  const ch = { addEventListener: (t, f) => lyss.push(f), startNotifications: () => Promise.resolve() };
  const pucken = (id = 'p1', name = 'Facet Rover-A772') => {
    const d = { id, name, kopplingar: 0, addEventListener() { } };
    d.gatt = { connected: false, disconnect() { d.gatt.connected = false; },
      connect() { d.gatt.connected = true; d.kopplingar++;
        return svarar ? Promise.resolve({ getPrimaryService: () => Promise.resolve({ getCharacteristic: () => Promise.resolve(ch) }) }) : new Promise(() => { }); } };
    return d;
  };
  const dev = pucken();
  const bt = { requestDevice: o => { valt.push(o); return Promise.resolve(dev); } };
  if (kanda) bt.getDevices = () => Promise.resolve(kanda === true ? [dev] : kanda);
  app.ctx.navigator.bluetooth = bt;
  return { dev, valt, lyss, pucken,
    fyr: text => { const v = new TextEncoder().encode(text); for (const f of lyss) f({ target: { value: v } }); } };
}

test('pist: uppdragsknappen ansluter pucken och startar passet', async () => {
  // Ingen puck ansluten: panelen säger att ett tryck på ett uppdrag också ansluter pucken.
  const app = medPist();
  app.kor('puckNer()');
  assert.match(app.visa('panel'), /Välj uppdrag för att starta<small>Ett tryck startar passet och ansluter pucken<\/small>/);
  assert.equal(app.kor('fpStatus().t'), 'Pucken inte ansluten');
  // Ett tryck på uppdraget: väljaren visas en gång, pucken ansluts och passet går.
  const bt = bluetooth(app);
  await app.kor("fpUpp('pista')"); await vanta();
  assert.equal(bt.valt.length, 1);
  assert.equal(app.kor('puck.dev'), bt.dev);
  assert.equal(app.kor('pist.gar'), true);
  assert.equal(app.lager.get('snokollPuck'), 'p1', 'pucken minns till nästa gång');
  // Raderna från pucken kommer fram, en gång var.
  bt.fyr(gga({ kl: '120000.00', q: 1 }) + '\r\n');
  assert.equal(app.kor('puckLage()'), 'grov');
  assert.equal(app.kor('fpStatus().t'), 'GPS utan RTK');
  assert.match(app.visa('panel'), /<button class="pa" aria-pressed="true" onclick="fpUpp\('pista'\)">/);
  // Utan Bluetooth säger panelen varför, och inget pass startar.
  const utan = medPist();
  utan.kor('puckNer()'); utan.visa('panel');
  await utan.kor("fpUpp('pista')");
  assert.match(utan.kor('fp.toast.t'), /Den här webbläsaren kan inte Bluetooth/);
  assert.equal(utan.kor('pist.gar'), false);
  // Ansluten före start: lamporna visar puckens läge, och rådet säger inte längre att pucken ansluts.
  const med = medPist();
  mata(med, [gga({ kl: '150000.00', q: 1 }), gst('150000.00')]);
  assert.match(med.visa('panel'), /Välj uppdrag för att starta<small>Ett tryck startar passet<\/small>/);
  assert.match(lampa(med, 'Pucken').text, /^Ansluten med Bluetooth/);
  assert.equal(lampa(med, 'GPS utan RTK').farg, 'gul');
  // Att ansluta pucken utan att starta ett pass, för att se lamporna först, görs i Mätprov.
  assert.doesNotMatch(med.main(), /puckAnslut\(\)/);
  assert.match(med.visa('rtk'), /onclick="puckAnslut\(\)">Koppla från<\/button>/);
  await med.kor('puckAnslut()');
  assert.equal(med.kor('puckLage()'), 'ingen');
  assert.match(med.visa('rtk'), /onclick="puckAnslut\(\)">Anslut pucken<\/button>/);
  assert.deepEqual(utanNat(app.fel), []);
});

test('pist: telefonen hittar pucken den känner när förarvyn öppnas, utan väljaren', async () => {
  const app = medPist(undefined);
  app.kor('puckNer()');
  app.lager.set('snokollPuck', 'p1');
  const bt = bluetooth(app, { kanda: true });
  app.visa('map'); app.kor("go('panel')"); await vanta(); await vanta();
  assert.equal(app.kor('puck.dev'), bt.dev, 'ansluten av sig själv');
  assert.equal(bt.valt.length, 0, 'ingen väljare');
  app.kor('render()');
  assert.match(app.main(), /Välj uppdrag för att starta<small>Ett tryck startar passet<\/small>/);
  assert.equal(lampa(app, 'Pucken svarar inte').text, 'Väntar på första värdet.', 'ansluten, men inget värde har kommit än');
  // Starta behöver då ingen väljare.
  await app.kor('pistStarta()'); await vanta();
  assert.equal(app.kor('pist.gar'), true);
  assert.equal(bt.valt.length, 0);
  // Stoppa behåller pucken (26 december), så nästa uppdrag behöver ingen ny anslutning.
  const k0 = bt.dev.kopplingar;
  app.kor('pistStoppa()');
  app.fram(1); app.kor('render()'); await vanta(); await vanta();
  app.kor("go('map')"); app.kor("go('panel')"); await vanta(); await vanta();
  assert.equal(app.kor('puck.dev'), bt.dev);
  assert.equal(bt.dev.kopplingar, k0);
  // Koppla från (knappen i Mätprov) gäller också: ingen tyst anslutning förrän vyn öppnas igen.
  await app.kor('puckAnslut()');
  app.fram(1); app.kor('render()'); await vanta(); await vanta();
  assert.equal(app.kor('puckLage()'), 'ingen');
  // Flera pucker och ingen ihågkommen: den gissar inte, utan väntar på Starta och väljaren.
  const tva = medPist();
  tva.kor('puckNer()');
  const bt2 = bluetooth(tva);
  tva.ctx.navigator.bluetooth.getDevices = () => Promise.resolve([bt2.pucken('a'), bt2.pucken('b')]);
  tva.visa('map'); tva.kor("go('panel')"); await vanta(); await vanta();
  assert.equal(tva.kor('puckLage()'), 'ingen');
  // En telefon som inte får mäta letar inte efter pucken.
  const inte = medPist(undefined, { maskin: null });
  inte.kor('puckNer()'); inte.lager.set('snokollPuck', 'p1');
  const bt3 = bluetooth(inte, { kanda: true });
  inte.visa('map'); inte.kor("go('panel')"); await vanta(); await vanta();
  assert.equal(bt3.dev.kopplingar, 0);
  // Utan getDevices (äldre Chrome) händer ingenting förrän Starta, och inget fel visas.
  const gammal = medPist();
  gammal.kor('puckNer()'); gammal.lager.set('snokollPuck', 'p1');
  bluetooth(gammal);
  gammal.visa('map'); gammal.kor("go('panel')"); await vanta();
  assert.equal(gammal.kor('puckLage()'), 'ingen');
  assert.deepEqual([gammal.kor('puck.fel'), gammal.kor('fp.toast'), gammal.kor('fpStatus().k')], ['', null, 'gra'], 'inget fel visas');
  assert.deepEqual(utanNat(app.fel), []);
});

test('pist: en tyst anslutning som inte blir klar hindrar inte Starta, och raderna räknas en gång', async () => {
  // Pucken svarar inte på den tysta anslutningen: förarvyn säger att den letar.
  const app = medPist();
  app.kor('puckNer()'); app.lager.set('snokollPuck', 'p1');
  const bt = bluetooth(app, { kanda: true, svarar: false });
  app.visa('map'); app.kor("go('panel')"); await vanta();
  assert.equal(app.kor('fpStatus().t'), 'Letar efter pucken');
  assert.equal(lampa(app, 'Pucken').text, 'Letar efter pucken …');
  assert.equal(app.kor('puckTystP') !== null, true);
  // Två anslutningar till samma puck: bara den senaste lyssnaren lägger in raderna.
  const tva = medPist();
  tva.kor('puckNer()');
  const b2 = bluetooth(tva);
  await tva.kor('puckKoppla')(b2.dev); await tva.kor('puckKoppla')(b2.dev);
  tva.kor('puckIgang')(b2.dev);
  assert.equal(b2.lyss.length, 2);
  tva.kor('puckMata=(f=>t=>{globalThis.matat=(globalThis.matat||0)+1;f(t);})(puckMata)');
  b2.fyr(gga({ kl: '120000.00', q: 1 }) + '\r\n');
  assert.equal(tva.kor('globalThis.matat'), 1);
  assert.deepEqual(utanNat(app.fel), []);
});

test('pist: telefonens batteri syns bland lamporna, och puckens sägs finnas på puckens skärm', async () => {
  const app = medPist();
  const lyss = {}, b = { level: 0.82, charging: true, addEventListener: (t, f) => { lyss[t] = f; } };
  app.ctx.navigator.getBattery = () => Promise.resolve(b);
  app.visa('panel'); await vanta(); await vanta();
  const tel = () => { const L = lampa(app, 'Telefonen'); return L && [L.farg, L.varde, L.text]; };
  assert.deepEqual(tel(), ['', '82 %', 'Laddar.']);
  // Telefonen i maskinen ska sitta på laddning: laddar den inte är lampan gul, och under 20 % röd.
  b.charging = false; lyss.chargingchange();
  assert.deepEqual(tel(), ['gul', '82 %', 'Laddar inte. Ca 3 h kvar.']);   // 82 % med antagna 25 % i timmen, nedåt till halvtimme
  b.level = 0.19; lyss.levelchange();
  assert.deepEqual(tel(), ['rod', '19 %', 'Laddar inte. Ladda nu.']);
  b.charging = true; lyss.chargingchange();
  assert.deepEqual(tel(), ['', '19 %', 'Laddar.']);
  // Puckens batteri går inte att läsa: föraren påminns om puckens skärm före start (förut i gamla Pist), men inte medan passet går.
  assert.match(app.visa('panel'), /<div class="fp-hint" id="fp_hint">Välj uppdrag för att starta<small>[^<]*<\/small><small class="batt">Titta först på puckens skärm att batteriet räcker<\/small><\/div>/);
  // Liggande telefon: rutan rymmer inte tre stycken, så förklaringen till knappen ger plats åt påminnelsen. Ett ensamt stycke står kvar.
  assert.match(appHtml, /@media \(orientation:landscape\) and \(max-height:600px\)\{\s*\.fp-hint small:first-of-type:not\(:last-of-type\)\{display:none\}\s*\}/);
  await app.kor("fpUpp('pista')"); await vanta();
  assert.match(app.visa('panel'), /<div class="fp-hint" id="fp_hint" hidden>/, 'rådet är gömt medan passet går');
  assert.deepEqual(tel(), ['', '19 %', 'Laddar.'], 'telefonens batteri syns också under passet');
  // Ett pausat pass har inget sådant råd: där gäller det att fortsätta.
  app.kor('pist.gar=false');
  assert.doesNotMatch(app.kor('fpHintHTML()'), /puckens skärm/);
  // Utan getBattery (iPhone) visas inget batteri alls, och inget fel.
  const utan = medPist();
  utan.visa('panel');
  assert.equal(lampa(utan, 'Telefonen'), null);
  assert.deepEqual(utanNat(app.fel), []);
});

test('pist: utan korrektioner mäts inget snödjup, men spårningen syns för gästerna', async () => {
  const app = medPub();
  app.kor("pistUppdrag('spara')");
  await app.kor('pistStarta()'); await vanta();
  // Fyrtio meter längs spåret med ett läge utan korrektioner (kvalitet 1), som det blir utan basstation.
  for (let i = 0; i < 5; i++) { app.lage(1005 + i * 10, { q: 1 }); app.sekunder(1); }
  await vanta();
  app.visa('panel');
  assert.equal(app.kor('fpStatus().t'), 'GPS utan RTK');
  assert.equal(lampa(app, 'GPS utan RTK').text, 'Inga korrektioner. Inget djup mäts.');
  // Raden om passet bland lamporna säger hur långt som står som spårat (förut under siffran i gamla Pist).
  assert.equal(lampa(app, 'Spåra').varde, '0 rutor');
  assert.match(lampa(app, 'Spåra').text, /^Sedan \d\d:\d\d\. Står som spårat för gästerna: 0,05 km\.$/);
  assert.equal(app.kor('pistBunt()'), null, 'inga rutor, alltså inget snödjup');
  // Sträckorna har ändå gått till den publika delen, och maskinens ställe likaså.
  assert.deepEqual([...new Set(app.pubSant.flatMap(Object.keys))].sort(), [0, 1, 2, 3, 4].map(i => `strack/${app.segVid(1005 + i * 10)}/spara`).sort());
  assert.ok(app.pubSkrivet.some(([p, d]) => p === 'maskin/pb100' && d && Number.isInteger(d.seg)));
  // Med uppdraget Pista sägs inget om gästerna: pistningen redovisas inte på sidan.
  const pista = medPub();
  await pista.kor('pistStarta()'); await vanta();
  pista.lage(1005, { q: 1 });
  pista.visa('panel');
  assert.equal(lampa(pista, 'Pista').text.replace(/\d\d:\d\d/, 'kl'), 'Sedan kl.');
  // Efter stopp börjar räkningen om.
  app.kor('pistStoppa()'); await vanta();
  assert.equal(app.kor('pist.pubSegs.size'), 0);
  assert.deepEqual(utanNat(app.fel), []);
});

test('pist: vyn får plats på bredden i en telefon, också med långa meddelanden', async () => {
  /* Kristian, 1 december: Pist-vyn fick inte plats på bredden i mobilen. Listornas
     första kolumn bröt inte rad, så ett långt meddelande på anslagstavlan tvingade
     ut hela vyn. Bredden går inte att mäta här, men det som orsakade felet går att vakta. */
  assert.match(appHtml, /\.mt-tab\.fri td:first-child\{white-space:normal;overflow-wrap:anywhere\}/);
  assert.match(appHtml, /\.pist-nu\{[^}]*overflow-wrap:anywhere[^}]*\}/);
  const app = medPist(), nu = app.nu();
  app.kor('setAdmin(true,"admin@example,com")');
  app.kor('applyPub')({ anslag: { a1: { text: 'x'.repeat(240), fran: nu - 1000, till: nu + 3600e3, t: nu } }, snotemp: { 9: { c: -4.5, t: nu - 3600e3 } } });
  app.kor('applyPistKonton')({ abcDEF123456789abcDEF123456789: 'pb100' });
  // Korten står i flera vyer sedan 9 december: alla Pistmaskins och Admins vyer läses ihop.
  const html = ['efter', 'pistinst', 'anslag', 'maskin', 'profil'].map(vy => app.visa(vy)).join('');
  // Varje lista i vyn där första kolumnen är löpande text får brytas.
  for (const id of ['pist_anslag', 'pist_st', 'pistadmin']) {
    const tabell = new RegExp('id="' + id + '"[\\s\\S]*?<table class="([^"]*)"').exec(html);
    assert.ok(tabell && /\bfri\b/.test(tabell[1]), id + ': ' + (tabell && tabell[1]));
  }
  // Valet i "Skriv in en spårning" får brytas på en smal skärm.
  assert.match(html, /id="pistsparhand"[\s\S]*?<div class="seg" style="margin-top:12px;flex-wrap:wrap">/);
});

test('pist: det körda i passet ligger bara i telefonen, och börjar om med ett nytt pass', async () => {
  // Linjen (pist.spar) ritas av förarpanelens karta; gamla Pist hade en egen skiss, borta sedan 12 december.
  const app = medPist();
  await app.kor('pistStarta()'); await vanta();
  // Tio lägen norrut från brunn 4, tre meter isär, utan korrektioner: en punkt var femte meter.
  for (let i = 0; i < 10; i++) app.prov({ n: 0.4 + 3 * i, o: 0.6, q: 1 });
  assert.deepEqual(app.varde('pist.spar.map(p=>p[2])'), [1, 0, 0, 0, 0], 'fem punkter, den första börjar linjen');
  // Ett glapp (hundra meter på en gång) bryter linjen i stället för att dra ett streck tvärs över.
  app.prov({ n: 100.4, o: 0.6, q: 1 });
  assert.deepEqual(app.varde('pist.spar.map(p=>p[2])'), [1, 0, 0, 0, 0, 1]);
  // Långt från spåret (tre hundra meter österut) läggs ingen punkt till.
  app.prov({ n: 100.4, o: 300.6, q: 1 });
  assert.equal(app.kor('pist.spar.length'), 6);
  // Det körda ligger bara i minnet: inte i det som sparas i telefonen, och inte i något som skickas.
  app.sekunder(20); await vanta();
  assert.doesNotMatch([...app.lager.values()].join(''), /"spar"/);
  assert.doesNotMatch(JSON.stringify([app.skickat, app.lagen, app.pubSkrivet, app.pubSant]), /spar"/);
  // Ett pausat pass som fortsätter (som efter att sidan laddats om) behåller linjen.
  const passet = app.kor('pist.pass.id');
  app.kor('pist.gar=false');
  await app.kor('pistStarta()'); await vanta();
  assert.deepEqual([app.kor('pist.pass.id'), app.kor('pist.gar'), app.kor('pist.spar.length')], [passet, true, 6], 'samma pass: linjen är kvar');
  // Efter Stoppa står linjen kvar att titta på. Ett nytt pass börjar om.
  app.kor('pistStoppa()');
  assert.deepEqual([app.kor('pist.pass'), app.kor('pist.spar.length')], [null, 6]);
  app.kor('puck.dev={gatt:{}};puck.vill=true');   // Stoppa kopplar från pucken
  app.fram(1);
  await app.kor('pistStarta()'); await vanta();
  assert.notEqual(app.kor('pist.pass.id'), passet);
  assert.equal(app.kor('pist.spar.length'), 0, 'nytt pass: linjen börjar om');
});

/* ---------- Pist: benen i gatan, och osäkra lägen (premiären 2 december) ---------- */

// Ett läge i barmarkens meter, som pucken skickar det (maskinens rättning, 0,4 norr och 0,6 öst, läggs på).
const pistXY = (app, x, y) => { const [bx, by] = app.kor('barXY')(B4.lat, B4.lon); return { n: y - by + 0.4, o: x - bx + 0.6 }; };
// Vid 175 m längs varvet ligger det andra benet (cirka 1 614 m) 8,3 meter bort.
function benen(app) {
  const S = app.varde('sparLinje().map(p=>[p.x,p.y,p.s])');
  const pa = s => { for (let i = 1; i < S.length; i++) if (S[i][2] >= s) { const a = S[i - 1], c = S[i], t = (s - a[2]) / (c[2] - a[2]); return [a[0] + t * (c[0] - a[0]), a[1] + t * (c[1] - a[1])]; } };
  const A = pa(175);
  // Det andra benet: närmaste punkt på linjen långt från 175 m.
  let B = null;
  for (let i = 1; i < S.length; i++) {
    const a = S[i - 1], c = S[i], dx = c[0] - a[0], dy = c[1] - a[1], t = Math.max(0, Math.min(1, ((A[0] - a[0]) * dx + (A[1] - a[1]) * dy) / (dx * dx + dy * dy)));
    const s = a[2] + t * (c[2] - a[2]), d = Math.hypot(A[0] - a[0] - t * dx, A[1] - a[1] - t * dy);
    if (Math.abs(s - 175) > 300 && (!B || d < B.d)) B = { d, s, x: a[0] + t * dx, y: a[1] + t * dy };
  }
  const mellan = f => [A[0] + f * (B.x - A[0]), A[1] + f * (B.y - A[1])];
  return { A, B, mellan };
}

test('pist: i gatan stannar läget på sitt ben, och byter först när maskinen verkligen är på det andra', async () => {
  const app = medPist(), { A, B, mellan } = benen(app);
  assert.ok(B.d > 7 && B.d < 9 && B.s > 1550 && B.s < 1700, JSON.stringify(B));
  app.kor("pistUppdrag('spara')");
  await app.kor('pistStarta()'); await vanta();
  app.prov(Object.assign({ q: 1 }, pistXY(app, ...A)));
  assert.ok(Math.abs(app.kor('pist.s') - 175) < 1);
  // Utan korrektioner hamnar läget 60 % över mot det andra benet: det benet är närmast, men bara med 1,7 m.
  for (let i = 0; i < 5; i++) { app.fram(1 / 60); app.prov(Object.assign({ q: 1 }, pistXY(app, ...mellan(0.6)))); }
  assert.ok(Math.abs(app.kor('pist.s') - 175) < 10, 'läget ska stanna på sitt ben, inte hoppa till ' + app.kor('pist.s'));
  assert.equal(app.varde('pubMaskinData()').seg, 17, 'gästerna ser samma sträcka');
  assert.equal(app.kor('sparNarmast')(...(() => { const p = pistXY(app, ...mellan(0.6)); const v = app.vid(p.n - 0.4, p.o - 0.6); return [v.lat, v.lon]; })()).s > 1500, true, 'utan förra stället är det andra benet närmast');
  // Maskinen kör över till det andra benet: där är det 8 m närmare, och läget byter.
  app.fram(1 / 60); app.prov(Object.assign({ q: 1 }, pistXY(app, B.x, B.y)));
  assert.ok(Math.abs(app.kor('pist.s') - B.s) < 1, 'på det andra benet ska läget byta: ' + app.kor('pist.s'));
  assert.equal(app.varde('pubMaskinData()').seg, Math.floor(B.s / 10));
  // Och stannar där när läget slår tillbaka mot mitten.
  app.fram(1 / 60); app.prov(Object.assign({ q: 1 }, pistXY(app, ...mellan(0.4))));
  assert.ok(Math.abs(app.kor('pist.s') - B.s) < 10, String(app.kor('pist.s')));
  // Det som markerats som spårat är bara det ena benet åt gången, aldrig båda för ett och samma läge.
  const segs = app.varde('[...pist.pubSegs]').sort((a, b) => a - b);
  assert.ok(segs.length <= 3, JSON.stringify(segs));
});

test('pist: ett gammalt ställe, eller ett från förra passet, följs inte', async () => {
  const app = medPist(), { A, mellan } = benen(app);
  await app.kor('pistStarta()'); await vanta();
  app.prov(Object.assign({ q: 1 }, pistXY(app, ...A)));
  assert.ok(app.kor('pist.ben'));
  // En halv minut utan läge: då vet vi inte längre vilket ben maskinen är på, och det närmaste gäller.
  app.fram(31 / 60);
  app.prov(Object.assign({ q: 1 }, pistXY(app, ...mellan(0.6))));
  assert.ok(app.kor('pist.s') > 1500, String(app.kor('pist.s')));
  // Ett nytt pass börjar utan ben.
  app.kor('pistStoppa()');
  app.kor('puck.dev={gatt:{}};puck.vill=true');   // Stoppa kopplar från pucken
  app.fram(1);
  await app.kor('pistStarta()'); await vanta();
  assert.equal(app.kor('pist.ben'), null);
});

test('pist: ett osäkert läge skickas inte och markerar inget, och föraren ser varför', async () => {
  const app = medPist();
  app.kor("pistUppdrag('spara')");
  await app.kor('pistStarta()'); await vanta();
  // Bra läge på spåret vid brunn 4.
  app.prov({ q: 1 });
  assert.equal(app.kor('puckLage()'), 'grov');
  assert.ok(app.kor('pist.s') != null);
  assert.ok(Number.isFinite(app.varde('pubMaskinData()').seg));
  const fore = app.varde('[...pist.pubSegs]').length;
  // Sedan ±6,4 m i sidled (GST fält 6 och 7), tjugo meter längre fram.
  const v = app.vid(20.4, 0.6);
  for (let i = 0; i < 3; i++) {
    const kl = '1210' + String(i).padStart(2, '0') + '.00'; app.fram(1 / 60);
    mata(app, [nmea(`GNGST,${kl},0.9,,,,5.0,4.0,9.0`), gga(Object.assign({ kl, q: 1 }, v))]);
  }
  assert.equal(app.kor('puckLage()'), 'osaker');
  assert.equal(app.kor('pist.s'), null, 'inget ställe på varvet');
  assert.equal(app.varde('pubMaskinData()').seg, undefined, 'gästerna får ingen sträcka');
  assert.equal(app.varde('[...pist.pubSegs]').length, fore, 'inget nytt markeras som spårat');
  // Panelen: lampan överst är röd, och arket säger varför och hur osäkert.
  app.visa('panel');
  assert.deepEqual(app.varde('fpStatus()'), { k: 'rod', t: 'Osäkert läge' });
  assert.deepEqual(lampa(app, 'Osäkert läge'), { farg: 'rod', text: 'Skickas inte och markerar inget som spårat förrän det blir bättre.', varde: '±6,4 m' });
  // Läget som sparas för medlemmarna (pistNuData) är tomt, som utan position.
  assert.equal(app.varde('pistNuData()').lat, undefined);
  // Mätprov säger samma sak.
  assert.match(app.kor('rtkStatusHTML()'), /Osäkert läge[\s\S]*Läget är osäkert, ±6,4 m i sidled\./);
  // Blir det bra igen räknas det som vanligt.
  for (let i = 0; i < 2; i++) { const kl = '1220' + String(i).padStart(2, '0') + '.00'; app.fram(1 / 60); mata(app, [nmea(`GNGST,${kl},0.9,,,,0.3,0.3,0.5`), gga(Object.assign({ kl, q: 1 }, v))]); }
  assert.equal(app.kor('puckLage()'), 'grov');
  assert.ok(app.kor('pist.s') != null);
  // Ingen position (q = 0) är fortfarande "ingen position", också med stor osäkerhet.
  mata(app, [nmea('GNGST,123000.00,0.9,,,,50,50,90'), gga({ kl: '123000.00', q: 0 })]);
  assert.equal(app.kor('puckLage()'), 'utan');
});

/* ---------- Snödjupet i 3D ---------- */

// En inloggad app med barmark i tre rutor vid brunn 4 (130,000 m), och en databas som räknar hur ofta snöytan hämtas.
function med3d(yta) {
  const app = medKlocka(), hamtat = [];
  const [gx, gy] = app.kor('barXY')(B4.lat, B4.lon).map(Math.floor);
  app.kor('barTaEmot')(BARFIL([[gx, gy, 130000, 3, 10], [gx + 1, gy, 130000, 3, 10], [gx + 2, gy, 130000, 3, 10]]));
  app.ctx.pistYtaHamta = () => { hamtat.push(app.nu()); return Promise.resolve(typeof yta === 'function' ? yta(gx, gy) : yta); };
  return Object.assign(app, { gx, gy, hamtat });
}

test('3d: djupet är snöytan minus barmarken, och bara rutor med känd mark och rätt nyckel räknas', () => {
  const app = med3d(), { gx, gy } = app, sek = Math.round(app.nu() / 1000);
  const yta = {
    [`${gx},${gy}`]: { h: 130150, t: sek - 60 },          // 15 cm
    [`${gx + 1},${gy}`]: { h: 130350, t: sek - 60 },      // 35 cm
    [`${gx + 2},${gy}`]: { h: 130620, t: sek - 3 * 86400 },  // 62 cm, tre dygn gammal
    [`${gx + 5},${gy}`]: { h: 130500, t: sek },           // ingen barmark där
    'x,1': { h: 1, t: sek }, [`${gx},${gy + 1}`]: { h: 'djupt', t: sek }, '1,2,3': { h: 1, t: sek }, [`${gx},${gy - 1}`]: null
  };
  const Y = JSON.stringify(yta);
  let r = app.varde('sno3dCeller(' + Y + ', 0)');
  assert.deepEqual(r.celler.map(c => [c.gx - gx, Math.round(c.d * 1000)]), [[0, 150], [1, 350], [2, 620]]);
  assert.deepEqual([r.utanMark, r.aldre], [1, 0]);
  // Senaste dygnet: den gamla rutan räknas bara.
  r = app.varde('sno3dCeller(' + Y + ', ' + (app.nu() - 864e5) + ')');
  assert.deepEqual([r.celler.length, r.aldre], [2, 1]);
  // Kvadraterna är en meter, i rätt ruta, med färgen som på kartan. Under barmarken blir höjden noll, inte negativ.
  const geo = app.varde(`sno3dGeo(${JSON.stringify([{ gx, gy, d: 0.15 }, { gx: gx + 1, gy, d: 0.35 }, { gx: gx + 2, gy, d: 0.62 }, { gx, gy: gy + 1, d: -0.04 }])})`);
  const F = d => app.kor('djupFarg')(d);
  assert.deepEqual(geo.features.map(f => [f.properties.d, f.properties.farg]), [[0.15, F(0.15)], [0.35, F(0.35)], [0.62, F(0.62)], [0, '#5c0a0a']]);
  assert.ok(geo.features.every(f => f.properties.gammal === false), 'utan tid är ingen ruta gammal');
  // En ruta mätt för mer än ett dygn sedan tonas ner mot grått: samma steg, men blekare.
  const nu = app.nu(), T = app.kor('djupTona');
  const g2 = app.varde(`sno3dGeo(${JSON.stringify([{ gx, gy, d: 0.15, t: nu - 864e5 + 60000 }, { gx, gy, d: 0.15, t: nu - 864e5 - 60000 }, { gx, gy, d: 0.85, t: nu - 3 * 864e5 }])})`);
  assert.deepEqual(g2.features.map(f => [f.properties.farg, f.properties.gammal]), [[F(0.15), false], [T(F(0.15)), true], [T(F(0.85)), true]]);
  const rgb = h => [1, 3, 5].map(j => parseInt(h.slice(j, j + 2), 16)), matt = h => { const v = rgb(h); return Math.max(...v) - Math.min(...v); };
  for (const d of [0.1, 0.3, 0.55, 0.85, 1.2]) assert.ok(matt(T(F(d))) < matt(F(d)) * 0.6, 'nedtonat ' + d);
  { const [r, g, b] = rgb(T(F(0.1))); assert.ok(r > g && r > b, 'nedtonat rött är fortfarande rödast'); }
  { const [r, g, b] = rgb(T(F(0.85))); assert.ok(g > r && g > b, 'nedtonat grönt är fortfarande grönast'); }
  const [ring] = geo.features[0].geometry.coordinates, [x0, y0] = app.kor('barXY')(ring[0][1], ring[0][0]), [x2, y2] = app.kor('barXY')(ring[2][1], ring[2][0]);
  assert.ok(Math.abs(x0 - gx) < 1e-6 && Math.abs(y0 - gy) < 1e-6 && Math.abs(x2 - gx - 1) < 1e-6 && Math.abs(y2 - gy - 1) < 1e-6, JSON.stringify([x0, y0, x2, y2]));
  // Hur stor del som är för lite och hur stor del som når målet: 70 cm räknas, 39 cm är för lite, 40 inte.
  const sam = app.varde('sno3dSammanfattning(' + JSON.stringify([0.194, 0.39, 0.40, 0.70, 0.85, 1.2, 0.195, 0.1].map((d, i) => ({ gx: i, gy: 0, d, t: i < 2 ? app.nu() - 2 * 864e5 : app.nu() }))) + ')');
  assert.deepEqual([sam.lite, sam.kris, sam.mal, sam.gamla], [4 / 8, 2 / 8, 3 / 8, 2]);
  assert.equal(ring.length, 5);
  assert.deepEqual(ring[0], ring[4]);
});

test('3d: snöytan hämtas en gång när vyn öppnas, aldrig med en lyssnare, och sammanfattas', async () => {
  const sek = Math.round(Date.UTC(2026, 10, 28, 11, 0, 0) / 1000);
  const app = med3d((gx, gy) => ({ [`${gx},${gy}`]: { h: 130150, t: sek - 7200 }, [`${gx + 1},${gy}`]: { h: 130350, t: sek - 3600 }, [`${gx + 2},${gy}`]: { h: 130620, t: sek - 3600 }, [`${gx + 9},${gy}`]: { h: 130620, t: sek } }));
  let html = app.visa('sno3d');
  assert.match(html, /Snödjupet i 3D[\s\S]*<div id="sno3d" class="sno3d"><\/div>/);
  assert.match(html, /Hämtar snöytan …/);
  assert.equal(app.hamtat.length, 1);
  await vanta();
  html = app.kor('sno3dInfoHTML()');
  assert.match(html, /<b>3 kvadratmeter<\/b> med snödjup, median <b>35 cm<\/b>\. 67 % är under 40 cm \(33 % under 20 cm\) och 0 % når målet, 70 cm eller mer\. Mätt 10:00 – 11:00\. Snöytan/);
  assert.doesNotMatch(html, /Nedtonat|nedtonade/, 'inget är äldre än ett dygn');
  assert.match(html, /1 ruta ligger där barmarken inte är känd och visas inte/);
  assert.match(html, /<b>överdrivet 10 gånger<\/b>/);
  // Ny data och tiden som går ritar inte om vyn: kartan skulle börja om. Och ingen ny hämtning.
  app.kor('document.getElementById("main").innerHTML+="<i id=kvar></i>"');
  app.kor('liveRefresh()'); app.tick();
  assert.match(app.main(), /<i id=kvar><\/i>/);
  app.kor('render()');
  assert.equal(app.hamtat.length, 1, 'en omritning hämtar inte igen');
  // Hämta igen gör det.
  app.kor('sno3dHamta(true)'); await vanta();
  assert.equal(app.hamtat.length, 2);
  // Överhöjningen och tiden byts utan att vyn byggs om.
  app.kor('sno3dOver(20)');
  assert.match(app.kor('sno3dKtrlHTML()'), /<button class="on" onclick="sno3dOver\(20\)">×20<\/button>/);
  assert.match(app.kor('sno3dInfoHTML()'), /överdrivet 20 gånger/);
  app.kor('sno3dOver(7)');
  assert.equal(app.kor('sno3d.over'), 20, 'bara de fyra stegen');
  app.kor('sno3dOver(1)');
  assert.match(app.kor('sno3dInfoHTML()'), /snödjupet i verklig skala/);
  app.fram(60 * 26);
  // Ett dygn senare är allt nedtonat, och förklaringen säger varför.
  html = app.kor('sno3dInfoHTML()');
  assert.match(html, /Nedtonat: mer än ett dygn gammalt[\s\S]*<b>3 rutor är mer än ett dygn gamla<\/b> och nedtonade: snön kan ha flyttats sedan dess\./);
  app.kor("sno3dTid('dygn')");
  assert.match(app.kor('sno3dInfoHTML()'), /Inget är mätt det senaste dygnet \(4 äldre rutor finns under Allt\)\./);
  // Knapparna anropar bara vyns egna funktioner.
  for (const k of onclick(app.kor('sno3dKtrlHTML()'))) assert.match(k, /^sno3d(Over\([0-9]+\)|Tid\('(allt|dygn)'\)|Ak\(\)|Snurra\(\)|Bild\(\)|Hamta\(true\)|Fyll\((true|false)\))$/, k);
  // Utloggning: snöytan ligger inte kvar i minnet, inte heller det som räknats ur den.
  assert.ok(app.kor('sno3d.minne'), 'räkningen sparas mellan kartan och texten');
  app.kor('clearApp()');
  assert.equal(app.kor('sno3d.yta'), null);
  assert.equal(app.kor('sno3d.minne'), null);
  assert.deepEqual(utanNat(app.fel), []);
});

test('3d: vyn säger vad som saknas, och nås från kartan och förarpanelen', async () => {
  // Inget mätt än.
  const tom = med3d(null);
  tom.visa('sno3d'); await vanta();
  assert.match(tom.kor('sno3dInfoHTML()'), /Ingen snöyta är mätt än\. När ett pass med pucken har räknats fram och lästs in under Efter passet syns det här\./);
  // Databasen svarar nej.
  const nej = medKlocka();
  nej.ctx.pistYtaHamta = () => Promise.reject(new Error('Permission denied'));
  nej.visa('sno3d'); await vanta();
  assert.match(nej.kor('sno3dInfoHTML()'), /Snöytan gick inte att hämta: Permission denied/);
  // Kartan och Snödjup har en knapp dit, och förarpanelen har den i sin meny. 3D har egen plats under Snöplanering (9 december) och lyser själv.
  const app = medPist();
  for (const vy of ['map', 'snodjup']) assert.ok(onclick(app.visa(vy)).includes("go('sno3d')"), vy);
  app.visa('panel'); app.kor('fpMeny()');
  assert.ok(onclick(app.kor('fp.arkHtml')).includes("go('sno3d')"), 'panelens meny');
  const html3d = app.visa('sno3d');
  assert.match(app.kor('document.getElementById("nav").innerHTML'), /<a class="active" onclick="go\('sno3d'\)">/);
  assert.match(app.kor('document.getElementById("botnav").innerHTML'), /<a class="" onclick="go\('snodjup'\)">[\s\S]*<a class="active" onclick="go\('sno3d'\)">/);
  assert.ok(onclick(html3d).includes("go('snodjup')"), 'knappen Kartan leder till kartan med djupet');
});

/* ---------- Snöytan mellan dragen ---------- */

// En inloggad app med plan barmark (130,000 m) i 30 × 20 rutor vid brunn 4.
function medGata(extra = () => ({})) {
  const app = medKlocka(), [gx, gy] = app.kor('barXY')(B4.lat, B4.lon).map(Math.floor), cells = [];
  for (let i = 0; i < 30; i++) for (let j = 0; j < 20; j++) cells.push([gx + i, gy + j, 130000, 3, 10]);
  assert.equal(app.kor('barTaEmot')(BARFIL(cells, extra(app, gx, gy))), '');
  return Object.assign(app, { gx, gy, sek: Math.round(app.nu() / 1000) });
}
// Ett drag: en mätt linje längs x, på raden j, med snöytan mm och tiden t (sekunder).
const drag = (app, j, mm, t, fran = 0, till = 20) => Object.fromEntries(Array.from({ length: till - fran }, (_, i) => [`${app.gx + fran + i},${app.gy + j}`, { h: mm, t }]));
// Rutorna som 'dx,dy' -> ruta, med djupet i hela millimeter.
const rutnat = (app, r) => new Map(r.celler.map(c => [`${c.gx - app.gx},${c.gy - app.gy}`, Object.assign(c, { mm: Math.round(c.d * 1000) })]));
const celler3d = (app, yta, fyll = true, sedan = 0) => app.varde(`sno3dCeller(${JSON.stringify(yta)}, ${sedan}, ${fyll})`);

test('3d: mellan två drag i samma pass räknas ytan rakt fram, och utan valet visas bara det mätta', () => {
  const app = medGata(), { sek } = app;
  // Två drag fem meter isär, fem minuter emellan: 20 cm snö i det ena och 50 i det andra.
  const yta = { ...drag(app, 2, 130200, sek - 600), ...drag(app, 7, 130500, sek - 300) };
  const r = celler3d(app, yta), M = rutnat(app, r);
  assert.equal(r.celler.length, 40 + 80);
  assert.equal(r.celler.filter(c => c.fram).length, 80);
  assert.equal(r.ersatta, 0);
  // Rakt fram mellan linjerna: 26, 32, 38 och 44 cm, i varje kolumn.
  for (const x of [0, 9, 19]) assert.deepEqual([3, 4, 5, 6].map(y => [M.get(`${x},${y}`).mm, M.get(`${x},${y}`).fram]), [[260, true], [320, true], [380, true], [440, true]], 'kolumn ' + x);
  // De mätta rutorna är kvar som mätta, och inget räknas fram utanför det yttersta draget.
  assert.deepEqual([M.get('5,2').mm, M.get('5,2').fram, M.get('5,7').mm, M.get('5,7').fram], [200, undefined, 500, undefined]);
  for (const k of ['5,1', '5,8', '20,4', '-1,4']) assert.equal(M.has(k), false, k);
  // Tiden på en framräknad ruta är passets början: aldrig färskare än mätningarna den bygger på.
  assert.ok(r.celler.filter(c => c.fram).every(c => c.t === (sek - 600) * 1000));
  // Utan valet: bara det pucken mätt.
  const bara = celler3d(app, yta, false);
  assert.deepEqual([bara.celler.length, bara.celler.filter(c => c.fram).length, bara.ersatta], [40, 0, 0]);
  // Sammanfattningen räknar de framräknade för sig.
  assert.equal(app.varde(`sno3dSammanfattning(sno3dCeller(${JSON.stringify(yta)},0,true).celler).fram`), 80);
});

test('3d: inget räknas fram över mer än åtta meter, eller mellan drag i olika pass', () => {
  const app = medGata(), { sek } = app, fram = yta => celler3d(app, yta).celler.filter(c => c.fram).length;
  // Åtta meter isär: sju rutor emellan i varje kolumn. Nio meter: ingen har fräst där emellan.
  assert.equal(fram({ ...drag(app, 2, 130200, sek - 600), ...drag(app, 10, 130500, sek - 300) }), 20 * 7);
  assert.equal(fram({ ...drag(app, 2, 130200, sek - 600), ...drag(app, 11, 130500, sek - 300) }), 0);
  assert.equal(app.kor('SNO_SPANN'), 8);
  // Samma pass är mätningar med högst tre timmar emellan.
  assert.equal(fram({ ...drag(app, 2, 130200, sek - 3 * 3600), ...drag(app, 7, 130500, sek) }), 80, 'tre timmar emellan: samma pass');
  assert.equal(fram({ ...drag(app, 2, 130200, sek - 3 * 3600 - 60), ...drag(app, 7, 130500, sek) }), 0, 'mer än tre timmar: två pass');
  // Ett långt pass hänger ihop så länge ingen paus är längre än tre timmar.
  assert.equal(fram({ ...drag(app, 2, 130200, sek - 5 * 3600), ...drag(app, 7, 130500, sek), [`${app.gx + 25},${app.gy + 15}`]: { h: 130300, t: sek - 2.5 * 3600 } }), 80);
  // Tre drag: båda mellanrummen fylls. Fler drag ger bara fler linjer.
  assert.equal(fram({ ...drag(app, 2, 130200, sek - 900), ...drag(app, 7, 130500, sek - 600), ...drag(app, 12, 130300, sek - 300) }), 160);
});

test('3d: en äldre mätning mellan två nya drag ersätts, men aldrig en från samma pass eller en nyare', () => {
  const app = medGata(), { gx, gy, sek } = app, gammal = sek - 3 * 86400;
  const yta = {
    ...drag(app, 2, 130200, sek - 600), ...drag(app, 7, 130500, sek - 300),   // kvällens två drag
    [`${gx + 5},${gy + 4}`]: { h: 131000, t: gammal },                       // en meter snö för tre dygn sedan, mellan dragen
    [`${gx + 12},${gy + 4}`]: { h: 130900, t: sek - 900 },                   // mätt tidigare i samma pass
    ...drag(app, 13, 130400, gammal - 600), ...drag(app, 18, 130400, gammal),   // två drag för tre dygn sedan
    [`${gx + 5},${gy + 16}`]: { h: 130100, t: sek - 100 }                    // mätt i kväll, mellan de gamla dragen (nio meter från kvällens drag)
  };
  const r = celler3d(app, yta), M = rutnat(app, r);
  // Den gamla mätningen mellan kvällens drag är ersatt med den framräknade ytan.
  assert.deepEqual([M.get('5,4').mm, M.get('5,4').fram, M.get('5,4').t], [320, true, (sek - 900) * 1000]);
  assert.equal(r.ersatta, 1);
  // Mätningen från samma pass står kvar som mätt.
  assert.deepEqual([M.get('12,4').mm, M.get('12,4').fram], [900, undefined]);
  // Kvällens mätning mellan de gamla dragen står kvar, och det framräknade runt den är lika gammalt som sitt pass.
  assert.deepEqual([M.get('5,16').mm, M.get('5,16').fram], [100, undefined]);
  assert.deepEqual([M.get('9,15').mm, M.get('9,15').fram, M.get('9,15').t], [400, true, (gammal - 600) * 1000]);
  // … och ritas nedtonat, som allt annat som är äldre än ett dygn.
  const geo = app.varde(`sno3dGeo(sno3dCeller(${JSON.stringify(yta)},0,true).celler.filter(c=>c.fram))`);
  assert.equal(geo.features.filter(f => f.properties.gammal).length, r.celler.filter(c => c.fram && c.t < (sek - 86400) * 1000).length);
  assert.ok(geo.features.some(f => f.properties.gammal) && geo.features.some(f => !f.properties.gammal));
  // Senaste dygnet: de gamla dragen är borta, och då räknas inget fram ur dem.
  const dygn = rutnat(app, celler3d(app, yta, true, app.nu() - 864e5));
  assert.equal(dygn.has('9,15'), false);
  assert.deepEqual([dygn.get('5,4').mm, dygn.get('5,16').mm], [320, 100]);
  // Utan valet ligger den gamla mätningen kvar.
  assert.equal(rutnat(app, celler3d(app, yta, false)).get('5,4').mm, 1000);
});

test('3d: inget räknas fram genom ett område som inte är spårgata, eller där barmarken saknas', () => {
  // En trädö mellan dragen, tre rutor bred.
  const app = medGata((a, gx, gy) => ({ areas: [{ pts: [[gx + 5, gy + 3], [gx + 8, gy + 3], [gx + 8, gy + 7], [gx + 5, gy + 7]].map(([x, y]) => a.kor('barLatLon')(x, y)) }] }));
  const { sek } = app, yta = { ...drag(app, 2, 130200, sek - 600), ...drag(app, 7, 130500, sek - 300) };
  const M = rutnat(app, celler3d(app, yta));
  for (const x of [5, 6, 7]) for (const y of [3, 4, 5, 6]) assert.equal(M.has(`${x},${y}`), false, `${x},${y}`);
  assert.equal(M.get('12,4').mm, 320);
  // Utanför den inmätta marken: dragen fortsätter, men utan barmark går djupet inte att räkna.
  const ute = { ...drag(app, 2, 130200, sek - 600, 25, 40), ...drag(app, 7, 130500, sek - 300, 25, 40) };
  const r = celler3d(app, ute);
  assert.equal(r.celler.filter(c => c.fram).length, 5 * 4);
  assert.equal(r.utanMark, 20);
});

test('3d: vyn säger hur mycket som är mätt och hur mycket som är framräknat, och valet går att stänga av', async () => {
  const app = medGata(), { gx, gy, sek } = app, hamtat = [];
  const yta = { ...drag(app, 2, 130200, sek - 600), ...drag(app, 7, 130500, sek - 300), [`${gx + 5},${gy + 4}`]: { h: 131000, t: sek - 3 * 86400 } };
  app.ctx.pistYtaHamta = () => { hamtat.push(1); return Promise.resolve(yta); };
  app.visa('sno3d'); await vanta();
  let html = app.kor('sno3dInfoHTML()');
  assert.match(html, /<b>120 kvadratmeter<\/b> med snödjup, median <b>35 cm<\/b>\. Mätta: <b>40<\/b>, framräknade mellan dragen: <b>80<\/b>\. 67 % är under 40 cm \(0 % under 20 cm\)/);
  assert.match(html, /<b>Mellan dragen är ytan framräknad\.<\/b>[^<]*högst 8 m isär[^<]*, och 1 äldre mätning där emellan är ersatt\. Utanför det yttersta draget visas bara det som är mätt\./);
  assert.doesNotMatch(html, /nedtonade/, 'den gamla mätningen är ersatt, inget gammalt visas');
  assert.match(app.kor('sno3dKtrlHTML()'), /<button class="on" onclick="sno3dFyll\(true\)">Med framräknat<\/button><button class="" onclick="sno3dFyll\(false\)">Bara mätt<\/button>/);
  // Bara mätt: den gamla mätningen visas igen, nedtonad, och inget är framräknat.
  app.kor('sno3dFyll(false)');
  html = app.kor('sno3dInfoHTML()');
  assert.match(html, /<b>41 kvadratmeter<\/b> med snödjup, median <b>50 cm<\/b>\. 49 % är under 40 cm/);
  assert.doesNotMatch(html, /framräknade mellan dragen|ytan framräknad/);
  assert.match(html, /<b>1 ruta är mer än ett dygn gamla<\/b> och nedtonade/);
  assert.match(html, /<b>Bara mätta rutor visas\.<\/b> Ytan mellan dragen är inte framräknad, och äldre mätningar ligger kvar där emellan\./);
  assert.match(app.kor('sno3dKtrlHTML()'), /<button class="" onclick="sno3dFyll\(true\)">Med framräknat<\/button><button class="on" onclick="sno3dFyll\(false\)">Bara mätt<\/button>/);
  // Bara sant slår på det igen, och valet hämtar aldrig om snöytan.
  app.kor("sno3dFyll('ja')");
  assert.equal(app.kor('sno3d.fyll'), false);
  app.kor('sno3dFyll(true)');
  assert.match(app.kor('sno3dInfoHTML()'), /<b>120 kvadratmeter<\/b>/);
  assert.equal(hamtat.length, 1);
  // Kartan och texten räknar inte var för sig: samma svar tills något ändras.
  assert.equal(app.kor('sno3dAktuella()===sno3dAktuella()'), true);
  // En ny hämtning räknas om: ett tredje drag har kommit till.
  Object.assign(yta, drag(app, 12, 130300, sek - 60));
  app.ctx.pistYtaHamta = () => { hamtat.push(1); return Promise.resolve({ ...yta }); };
  app.kor('sno3dHamta(true)'); await vanta();
  assert.match(app.kor('sno3dInfoHTML()'), /Mätta: <b>60<\/b>, framräknade mellan dragen: <b>160<\/b>\./);
  assert.equal(hamtat.length, 2);
  const forr = app.kor('sno3dAktuella()');
  app.kor("sno3dTid('dygn')");
  assert.notEqual(app.kor('sno3dAktuella()'), forr);
  assert.deepEqual(utanNat(app.fel), []);
});

test('3d: ?demo visar påhittad snö längs spåret och rör aldrig databasen', () => {
  const demo = laddaApp({ search: '?demo' });
  let hamtat = 0; demo.ctx.pistYtaHamta = () => { hamtat++; return Promise.resolve({}); };
  const html = demo.visa('sno3d');
  assert.equal(hamtat, 0);
  assert.match(html, /EXEMPELDATA/);
  assert.match(html, /<b>Påhittade värden\.<\/b> <b>[0-9\s]+ kvadratmeter<\/b> med snödjup/);
  assert.ok(demo.kor('sno3dAktuella().celler.length') > 5000);
  // Exemplet är två drag med omätt yta emellan, så att det framräknade syns också där.
  assert.match(html, /Mätta: <b>[0-9\s]+<\/b>, framräknade mellan dragen: <b>[0-9\s]+<\/b>\./);
  assert.ok(demo.kor('sno3dAktuella().celler.filter(c=>c.fram).length') > 3000);
  assert.ok(demo.kor('sno3dAktuella().celler.filter(c=>!c.fram).length') > 3000);
  assert.doesNotMatch(html, /undefined|NaN/);
});

/* ---------- förarpanelen (prov): ett nytt utseende ovanpå samma mätning ---------- */
const passId = ms => new Date(ms).toISOString().replace(/[-:]/g, '').slice(0, 15);
// Remsan med barmark i proven ligger i slingan, där spåret bara går åt ett håll (inte i gatan).
const FP_S0 = 2040, FP_SM = 2100;      // remsans början, och var maskinen står, i meter längs varvet
/* Telefonen som får mäta, med barmark (130,000 m) längs spårlinjen från FP_S0 och 180 m framåt, och en
   databas som räknar hur ofta snöytan hämtas. djup(m) ger snödjupet i meter, m meter från FP_SM. */
function medPanel(djup = () => null, val) {
  const app = medPist(val), hamtat = [], sek = Math.round(app.nu() / 1000), rutor = new Map();
  for (let i = 0; i <= 360; i++) {
    const s = FP_S0 + i / 2, [gx, gy] = app.kor(`fpPunkt(${s})`).map(Math.floor);
    if (!rutor.has(gx + ',' + gy)) rutor.set(gx + ',' + gy, { gx, gy, m: Math.round(s - FP_SM) });
  }
  app.kor('barTaEmot')(BARFIL([...rutor.values()].map(r => [r.gx, r.gy, 130000, 3, 10])));
  const yta = {};
  for (const [k, r] of rutor) { const d = djup(r.m); if (d != null) yta[k] = { h: 130000 + Math.round(d * 1000), t: sek - 60 }; }
  app.ctx.pistYtaHamta = () => { hamtat.push(app.nu()); return Promise.resolve({ ...yta }); };
  // Ett mätvärde från pucken m meter längs spåret från FP_SM, med snöytan d meter över marken.
  const pa = (m, d = 0.5, x = {}) => {
    const [lon, lat] = app.kor(`fpLL(...fpPunkt(${FP_SM + m}))`);
    app.prov(Object.assign({ n: (lat - B4.lat) * app.M.lat + 0.4, o: (lon - B4.lon) * app.M.lon + 0.6, yta: 130 + d }, x));
  };
  return Object.assign(app, { hamtat, pa, antalRutor: rutor.size });
}

test('panel: det som skickas är precis det Pist skickar', async () => {
  /* Samma pass två gånger: en gång med mätmotorns egna funktioner (de som gamla Pist-vyns knappar
     anropade; vyn togs bort 12 december) och en gång med panelens knappar. */
  const kor = async panel => {
    const app = medPist();
    app.visa(panel ? 'panel' : 'efter');
    if (panel) await app.kor("fpUpp('spara')"); else { app.kor("pistUppdrag('spara')"); await app.kor('pistStarta()'); }
    await vanta();
    app.prov(); app.prov({ n: 5 });
    app.sekunder(12); await vanta();
    app.prov({ n: 9 }); app.prov({ o: 400 });       // det sista långt från spåret
    app.sekunder(4); await vanta();
    if (panel) { await app.kor("fpUpp('spara')"); await app.kor("fpUpp('spara')"); } else app.kor('pistStoppa()');
    await vanta();
    app.kor(panel ? "fpSvar('isigt')" : "pistSvar('isigt')"); await vanta();
    assert.deepEqual(utanNat(app.fel), []);
    return { skickat: app.skickat, lagen: app.lagen, pubSkrivet: app.pubSkrivet, pubSant: app.pubSant, ko: app.ko(),
      passKvar: app.lager.has('snokollPistPass'), puck: app.kor('puckLage()') };
  };
  const P = await kor(false), F = await kor(true);
  assert.deepEqual(F, P);
  // Jämförelsen är inte tom: starten, rutorna, läget, det publika, slutet och svaret finns med.
  const nycklar = F.skickat.flatMap(p => Object.keys(p));
  assert.deepEqual(F.skickat[0], { [`pass/pb100/${PASS_ID}`]: { start: Date.UTC(2026, 10, 28, 11, 0, 0), uppdrag: 'spara', antenn: 3, dh: 0.05, dn: 0.4, de: 0.6 } });
  assert.ok(nycklar.some(k => k.startsWith('yta/')) && nycklar.some(k => k.startsWith('passdata/')));
  assert.ok(nycklar.includes(`pass/pb100/${PASS_ID}/slut`) && nycklar.includes(`pass/pb100/${PASS_ID}/svar`));
  assert.ok(F.lagen.some(([, d]) => d && d.lat != null), 'läget skickades medan pucken hade fix');
  assert.deepEqual(F.lagen[F.lagen.length - 1], ['pb100', null]);
  assert.ok(F.pubSkrivet.length > 0, 'det publika skrivs av samma funktioner');
  assert.notEqual(F.puck, 'ingen', 'pucken behålls efter Stoppa');
});

test('panel: uppdragsknappen startar passet, och stoppa kräver två tryck inom tre sekunder', async () => {
  const app = medPist();
  let html = app.visa('panel');
  assert.match(html, /<div class="fp-upp vantar" id="fp_upp"[^>]*>(<button class="" aria-pressed="false" onclick="fpUpp\('(schakta|pista|spara|transport)'\)">[\s\S]*?<\/button>){4}<\/div>/);
  assert.match(html, /Inte igång/);
  // Ett tryck: passet går, med det uppdraget.
  await app.kor("fpUpp('transport')"); await vanta();
  assert.equal(app.kor('pist.gar'), true);
  assert.deepEqual(app.skickat[0], { [`pass/pb100/${PASS_ID}`]: { start: app.nu(), uppdrag: 'transport', antenn: 3, dh: 0.05, dn: 0.4, de: 0.6 } });
  assert.match(app.visa('panel'), /<button class="pa" aria-pressed="true" onclick="fpUpp\('transport'\)">/);
  app.prov(); app.sekunder(6);
  // Ett tryck på samma knapp stoppar inte: knappen ber om ett till.
  const n = app.skickat.length;
  await app.kor("fpUpp('transport')");
  assert.equal(app.kor('pist.gar'), true);
  assert.match(app.visa('panel'), /<button class="pa arm" aria-pressed="true" onclick="fpUpp\('transport'\)">[\s\S]*?<b>Tryck igen<\/b><small>stoppar<\/small><\/button>/);
  // Efter tre sekunder gäller det första trycket inte längre.
  app.sekunder(4);
  assert.doesNotMatch(app.visa('panel'), /Tryck igen/);
  await app.kor("fpUpp('transport')");
  assert.equal(app.kor('pist.gar'), true, 'ett sent andra tryck är ett nytt första');
  assert.equal(app.skickat.filter(p => Object.keys(p).some(k => k.endsWith('/slut'))).length, 0);
  // Två tryck i rad stoppar, och frågan efter passet kommer.
  await app.kor("fpUpp('transport')"); await vanta();
  assert.equal(app.kor('pist.pass'), null);
  assert.ok(app.skickat.length > n);
  assert.equal(app.skickat[app.skickat.length - 1][`pass/pb100/${PASS_ID}/slut`], app.nu());
  assert.equal(app.kor('!!puck.dev'), true, 'pucken behålls när passet stoppas (26 december)');
  assert.match(app.visa('panel'), /Hur blev det\?[\s\S]*<button onclick="fpSvar\('isigt'\)">Isigt<\/button>/);
  // Ett uppdrag som inte finns gör ingenting.
  await app.kor("fpUpp('hoppa')");
  assert.equal(app.kor('pist.pass'), null);
  assert.deepEqual(utanNat(app.fel), []);
});

test('panel: byte av uppdrag avslutar passet och startar ett nytt, med pucken kvar', async () => {
  const app = medPist();
  app.visa('panel');
  await app.kor("fpUpp('pista')"); await vanta();
  app.prov(); app.prov({ n: 5 });
  app.sekunder(6); await vanta();
  // Första trycket på ett annat uppdrag byter ingenting.
  await app.kor("fpUpp('spara')");
  assert.equal(app.kor('pist.pass.id'), PASS_ID);
  assert.equal(app.kor('pist.pass.uppdrag'), 'pista');
  assert.match(app.visa('panel'), /<button class=" arm" aria-pressed="false" onclick="fpUpp\('spara'\)">[\s\S]*?<b>Tryck igen<\/b><small>byter<\/small><\/button>/);
  // Andra trycket: det gamla passet får sitt slut och sina rutor, och ett nytt börjar med nytt id.
  await app.kor("fpUpp('spara')"); await vanta();
  const ID2 = passId(app.nu());
  assert.notEqual(ID2, PASS_ID);
  assert.equal(app.kor('pist.pass.id'), ID2);
  assert.equal(app.kor('pist.pass.uppdrag'), 'spara');
  assert.equal(app.kor('pist.gar'), true);
  const slut = app.skickat.findIndex(p => `pass/pb100/${PASS_ID}/slut` in p), ny = app.skickat.findIndex(p => `pass/pb100/${ID2}` in p);
  assert.ok(slut > 0 && ny > slut, 'först slutet på det gamla, sedan starten på det nya');
  assert.equal(app.skickat[slut][`pass/pb100/${PASS_ID}/slut`], app.nu());
  assert.equal(app.skickat[slut][`pass/pb100/${PASS_ID}/rutor`], 2);
  assert.deepEqual(app.skickat[ny][`pass/pb100/${ID2}`], { start: app.nu(), uppdrag: 'spara', antenn: 3, dh: 0.05, dn: 0.4, de: 0.6 });
  // Pucken är kvar: ett byte ska inte kräva en ny anslutning mitt på spåret.
  assert.equal(app.kor('!!puck.dev'), true);
  assert.notEqual(app.kor('puckLage()'), 'ingen');
  // Frågan "Hur blev det?" gäller passet som slutade, och svaret går dit.
  assert.match(app.visa('panel'), /Hur blev det\?[\s\S]*2 rutor mätta/);
  app.kor("fpSvar('blott')"); await vanta();
  assert.deepEqual(app.skickat[app.skickat.length - 1], { [`pass/pb100/${PASS_ID}/svar`]: 'blott' });
  // Det nya passet mäter vidare och skickar under sitt eget id.
  app.prov({ n: 9 }); app.sekunder(16); await vanta();
  assert.ok(app.skickat.some(p => Object.keys(p).some(k => k.startsWith(`passdata/pb100/${ID2}/`))));
  // Ett byte i samma sekund som passet började skulle ge samma id: då händer inget.
  const app2 = medPist();
  app2.visa('panel');
  await app2.kor("fpUpp('pista')"); await vanta();
  await app2.kor("fpUpp('spara')"); await app2.kor("fpUpp('spara')"); await vanta();
  assert.equal(app2.kor('pist.pass.uppdrag'), 'pista');
  assert.equal(app2.skickat.length, 1);
  assert.deepEqual(utanNat(app.fel), []);
  assert.deepEqual(utanNat(app2.fel), []);
});

test('panel: ett pausat pass fortsätter med ett tryck', async () => {
  const app = medPist();
  app.visa('panel');
  await app.kor("fpUpp('pista')"); await vanta();
  app.prov(); app.sekunder(6); await vanta();
  // Sidan laddas om mitt i passet: det står kvar som pausat, och inget mäts.
  const ny = medPist({ lagrat: Object.fromEntries(app.lager) });
  ny.fram(2);
  const html = ny.visa('panel');
  assert.match(html, /<button class="pa" aria-pressed="true" onclick="fpUpp\('pista'\)">[\s\S]*?<b>Fortsätt<\/b><small>pausat<\/small><\/button>/);
  assert.match(html, /Pausat/);
  await ny.kor("fpUpp('pista')"); await vanta();
  assert.equal(ny.kor('pist.gar'), true);
  assert.equal(ny.kor('pist.pass.id'), PASS_ID, 'samma pass, inget nytt');
  assert.deepEqual(utanNat(ny.fel), []);
});

test('panel: ett pausat pass går att avsluta från menyn, utan pucken', async () => {
  /* Gamla Pist hade knappen Avsluta passet för ett pausat pass. Utan den i panelen måste föraren
     ansluta pucken igen för att bli av med passet, och med pucken urladdad gick det inte alls. */
  const app = medPist();
  app.visa('panel');
  const knapp = a => (a.kor('fpMeny()'), /<button onclick="fpStoppa\(\)">Avsluta passet <small>pausat<\/small><\/button>/.test(a.kor('fp.arkHtml')));
  assert.equal(knapp(app), false, 'inget pass, ingen knapp');
  await app.kor("fpUpp('pista')"); await vanta();
  app.prov(); app.sekunder(6); await vanta();
  assert.equal(knapp(app), false, 'medan passet går stoppas det med uppdragsknappen');
  // Sidan laddas om mitt i passet, och pucken är inte ansluten.
  const ny = medPist({ lagrat: Object.fromEntries(app.lager) });
  ny.kor('puckNer()'); ny.fram(2);
  ny.visa('panel');
  assert.equal(ny.kor('pist.pass.id'), PASS_ID);
  assert.equal(knapp(ny), true);
  ny.kor('fpStoppa()'); await vanta();
  assert.equal(ny.kor('pist.pass'), null);
  assert.equal(ny.kor('puckLage()'), 'ingen', 'pucken behövdes inte');
  const slut = ny.skickat.concat(ny.ko().map(x => x.p)).find(b => Object.keys(b).some(k => k === `pass/pb100/${PASS_ID}/slut`));
  assert.ok(slut, 'passets slut skickas eller ligger i kön');
  assert.match(ny.kor('fp.arkHtml'), /Hur blev det\?/);
  assert.equal(knapp(ny), false);
  assert.deepEqual(utanNat(ny.fel), []);
});

test('panel: telefonens GPS visar var du är när pucken tystnar, men skickas aldrig', async () => {
  const app = medPanel();
  const vakter = [], rensat = [];
  let ge = null;
  app.ctx.navigator.geolocation = { watchPosition(ok) { ge = ok; vakter.push(1); return 7; }, clearWatch(id) { rensat.push(id); } };
  app.visa('panel');
  // Utan pass frågas telefonen aldrig, hur tyst pucken än är.
  app.sekunder(30);
  assert.equal(vakter.length, 0);
  await app.kor("fpUpp('pista')"); await vanta();
  app.pa(0); app.sekunder(3); app.pa(1); app.sekunder(3); await vanta();
  assert.equal(app.kor('fpLage().k'), 'fix');
  assert.ok(app.lagen.some(([, d]) => d && d.lat != null), 'med fix skickas läget');
  // Pucken tystnar. Först efter tio sekunders tystnad frågas telefonen.
  app.sekunder(9);
  assert.equal(app.kor('puckLage()'), 'tyst');
  assert.equal(vakter.length, 0);
  app.sekunder(8);
  assert.equal(vakter.length, 1);
  assert.equal(app.kor('fpLage().k'), 'ingen', 'inget läge än: kartan står kvar');
  // Telefonen har ett läge, tolv meter längre fram.
  const [lon, lat] = app.kor(`fpLL(...fpPunkt(${FP_SM + 12}))`);
  const n0 = app.lagen.length, s0 = app.skickat.length, p0 = app.pubSkrivet.length, q0 = app.pubSant.length;
  for (let i = 0; i < 6; i++) { ge({ coords: { latitude: lat, longitude: lon, accuracy: 8 } }); app.sekunder(5); await vanta(); }
  const L = app.kor('fpLage()');
  assert.equal(L.k, 'tel');
  assert.ok(Math.abs(L.s - (FP_SM + 12)) < 2, 'läget är telefonens: ' + L.s);
  assert.equal(app.kor('fpMatare().ord'), 'Inget djup mäts');
  assert.equal(app.kor('fpMatare().v'), null);
  assert.equal(app.kor('fpStatus().t'), 'Pucken svarar inte');
  assert.match(app.visa('panel'), /Inget djup mäts/);
  // Under hela den tiden: inget läge i det som skickas, inga rutor, inget publikt ställe.
  const lagen = app.lagen.slice(n0);
  assert.ok(lagen.length >= 5, 'läget skickas vidare var femte sekund, utan plats');
  for (const [, d] of lagen) assert.deepEqual(Object.keys(d).sort(), ['pass', 'q', 'ts', 'uppdrag'], JSON.stringify(d));
  const allt = JSON.stringify([app.skickat.slice(s0), app.pubSkrivet.slice(p0), app.pubSant.slice(q0), app.ko(), [...app.lager.values()]]);
  assert.doesNotMatch(allt, /"yta\/|"lat"|"lon"/);
  assert.ok(!allt.includes(lat.toFixed(4)) && !allt.includes(lon.toFixed(4)), 'telefonens läge finns ingenstans');
  assert.equal(app.kor('puck.gga&&puck.gga.t>' + (app.nu() - 20000)), false, 'telefonens läge blir aldrig ett puckvärde');
  // Ett för osäkert läge från telefonen (över 30 m) visas inte.
  ge({ coords: { latitude: lat, longitude: lon, accuracy: 80 } }); app.tick();
  assert.equal(app.kor('fpLage().k'), 'ingen');
  // Pucken hörs igen: telefonens GPS stängs direkt.
  app.pa(14); app.tick();
  assert.deepEqual(rensat, [7]);
  assert.equal(app.kor('fp.tel'), null);
  assert.equal(app.kor('fpLage().k'), 'fix');
  // Lämnas vyn medan telefonen frågas stängs den också.
  app.sekunder(20);
  assert.equal(vakter.length, 2);
  app.visa('overview');
  assert.deepEqual(rensat, [7, 7]);
  assert.deepEqual(utanNat(app.fel), []);
});

test('panel: mätaren visar bara det pucken mäter just då', async () => {
  const app = medPanel(m => 0.9);         // kartan säger 90 cm överallt
  app.visa('panel'); await vanta();
  await app.kor("fpUpp('pista')"); await vanta();
  // RTK-fix på känd mark: djupet är puckens eget, inte kartans.
  app.pa(0, 0.55); app.tick();
  let M = app.kor('fpMatare()');
  assert.equal(Math.round(M.v), 55);
  assert.equal(M.ord, app.kor('djupSteg(0.55).ord'));
  assert.equal(app.kor('fpStatus().t'), 'RTK-fix');
  // Float: läget visas, men inget djup, och det står varför.
  app.pa(1, 0.55, { q: 5 }); app.tick();
  M = app.kor('fpMatare()');
  assert.deepEqual([M.v, M.ord], [null, 'Inget djup mäts']);
  assert.equal(app.kor('fpStatus().t'), 'RTK float');
  assert.equal(app.kor('fpLage().k'), 'float');
  assert.match(app.visa('panel'), /Inget djup mäts/);
  // Fix, men höjden för osäker.
  app.pa(2, 0.55, { sdu: 0.30 }); app.tick();
  assert.equal(app.kor('fpMatare().ord'), 'Höjden för osäker');
  // Fix på mark som inte är inmätt.
  app.prov({ n: 0.4, o: 0.6 }); app.tick();
  assert.equal(app.kor('fpMatare().ord'), 'Barmarken okänd här');
  // Långt från spåret: läget visas på den egna skärmen, och inget skickas.
  const n0 = app.lagen.length;
  app.prov({ o: 400 }); app.sekunder(6); app.prov({ o: 400 }); app.tick(); await vanta();
  assert.equal(app.kor('fpMatare().ord'), 'Inte vid spåret');
  assert.equal(app.kor('fpStatus().t'), 'Inte vid spåret');
  assert.ok(app.kor('fpLage().d') > 60);
  assert.equal(app.kor('fpProfil(240,96).fram.t'), 'Inte vid spåret · inget skickas');
  for (const [, d] of app.lagen.slice(n0)) assert.equal(d.lat, undefined);
  assert.deepEqual(utanNat(app.fel), []);
});

/* Kartans håll följer maskinens front (12 december). Vägen läggs ut i
   barmarkens meter längs en rak bit av gatan, ett läge i sekunden, och
   fpHall får dem som fpLage skulle ge dem. Ur passen 2, 6 och 9 december:
   en backning kommer tillbaka i sina egna spår, och en vändning på stället
   åt vänster flyttar pucken 3–4 m åt vänster när den sitter över höger band.
   Sedan 23 december sitter den till vänster om mitten, och då gäller det åt
   höger. */
const vinkel = (a, b) => Math.abs((((a - b) % 360) + 540) % 360 - 180);
// Hållen kartan stod åt, steg för steg (1 = som spåret, -1 = mot), utan stegen där den inte följde spåret.
const hall = V => V.kurs().filter(k => k != null).reduce((a, k) => (a.at(-1) === k ? a : [...a, k]), []);
function medVag(sida = -0.76) {
  const app = laddaApp({ search: '?demo' });
  app.kor(`pist.maskiner.demo.sida=${sida}`);
  app.kor(`fp=fpTom(); globalThis.__toast=[]; fpToast=function(t){__toast.push(t);}; globalThis.__K=null; globalThis.__t=0;
    globalThis.__steg=(x,y,k,acc)=>{const lat=BAR_ORIGO.lat+y/BAR_M.lat, lon=BAR_ORIGO.lon+x/BAR_M.lon; __t+=1000;
      const n=sparNarmast(lat,lon,__K), P={k:k||'fix',x,y,s:n.s,d:n.d,acc:acc==null?0.02:acc,t:__t}; __K={s:n.s}; fp.P=P; fpHall(P);
      return fp.riktKand&&n.d<=FP_NARA_SPAR_M?fpTangent(n.s,fp.rikt):null;};
    globalThis.__vid=(s,sid)=>{const [x,y]=fpPunkt(s), h=fpKurs(s,1,3,3)*Math.PI/180; return [x+sid*Math.cos(h),y-sid*Math.sin(h)];};`);
  // En bit av gatan, där spåret går åt båda hållen, med 150 m gata åt båda håll.
  const s0 = app.kor(`(()=>{for(let s=0;s<fpL();s+=5){let ok=true; for(let m=-150;m<=150;m+=10)if(!fpAndraBenet(s+m))ok=false; if(ok)return s;} return null;})()`);
  assert.ok(s0 != null, 'det finns en bit gata');
  // Maskinen går längs spårlinjen (s), sid meter åt höger om spårets riktning.
  let s = s0, sid = 0;
  const kurs = [], steg = (x, y, k, acc) => {
    const v = app.kor(`__steg(${x},${y},${JSON.stringify(k || 'fix')},${acc == null ? 'null' : acc})`), a = app.kor(`fpTangent(${s},1)`);
    kurs.push(v == null ? null : vinkel(v, a) < 45 ? 1 : vinkel(v, a) > 135 ? -1 : 0);
  };
  const vid = (s, sid) => app.kor(`__vid(${s},${sid})`);
  return {
    app, kurs: () => kurs, toast: () => app.kor('__toast.length'),
    // Kör m meter längs spåret, åt hållet r (1 = som spåret, -1 = mot), två meter i sekunden.
    kor(m, r, k, acc) { for (let i = 0; i < m / 2; i++) { s += 2 * r; steg(...vid(s, sid), k, acc); } },
    // Vänd på stället, åt vänster (sida -1) eller höger (1) om färdriktningen r: pucken går en halvcirkel med radien R.
    vand(r, sida, R) {
      const [x0, y0] = vid(s, sid), [x1, y1] = vid(s, sid + sida * r * 2 * R), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      const h = app.kor(`fpKurs(${s},${r},3,3)`) * Math.PI / 180, f = [Math.sin(h), Math.cos(h)], e = [(x0 - cx) / R, (y0 - cy) / R];
      // En halvcirkel från där maskinen är till R*2 åt sidan, som buktar ut framåt. Maskinen rycker fram och
      // tillbaka medan den vänder (i passen var riktningen osäker i 9–13 m och 13–70 s).
      for (const i of [1, 0.5, 2, 1.5, 3, 2.5, 4, 3.5, 5, 4.5, 6, 5.5, 7, 6.5, 8]) { const t = Math.PI * i / 8; steg(cx + R * (Math.cos(t) * e[0] + Math.sin(t) * f[0]), cy + R * (Math.cos(t) * e[1] + Math.sin(t) * f[1])); }
      sid += sida * r * 2 * R;
    },
    // Sväng av från spåret: grader åt höger (minus är vänster) om färdriktningen r, sedan m meter rakt fram.
    ut(r, grader, m) {
      const [x0, y0] = vid(s, sid), h = (app.kor(`fpKurs(${s},${r},3,3)`) + grader) * Math.PI / 180;
      for (let i = 1; i <= m / 2; i++) steg(x0 + 2 * i * Math.sin(h), y0 + 2 * i * Math.cos(h));
    },
    // Ett läge på ett annat ställe på spåret, utan att maskinen flyttar sig (ett läge som hoppar).
    hopp(s1, k, acc) { steg(...vid(s1, 0), k, acc); },
    s: () => s,
  };
}

test('panel: kartan följer fronten, så att schaktning fram och tillbaka inte vänder den', () => {
  const V = medVag();
  V.kor(60, 1);
  for (const m of [45, 50, 30, 75]) { V.kor(m, -1); V.kor(m, 1); }   // omtag, som vid brunn 4–5 och 9–10 9 december
  assert.ok(V.kurs().filter(k => k != null).length > 100);
  assert.deepEqual(hall(V), [1], 'kartan står åt samma håll hela tiden');
  assert.equal(V.toast(), 0);
});

test('panel: en vändning på stället runt bandet längst från pucken vänder kartan direkt, en backning efteråt gör det inte', () => {
  // Åt båda hållen längs gatan, så att det andra benet ligger till vänster en gång och till höger en gång.
  // Och med pucken på båda platserna: den svänger ut åt andra hållet än den sitter.
  for (const r of [1, -1]) for (const [plats, sida, R] of [[0.92, -1, 1.85], [-0.76, 1, 1.68]]) {
    const V = medVag(plats);
    V.kor(60, r); V.kor(40, -r); V.kor(40, r);
    assert.equal(V.toast(), 0);
    V.vand(r, sida, R);                    // pucken hamnar 3,7 m åt vänster, eller 3,4 m åt höger
    V.kor(20, -r);
    assert.equal(V.toast(), 1, 'kartan vände en gång, med en notis');
    V.kor(50, r); V.kor(50, -r);           // backar 50 m och kör fram igen
    assert.deepEqual(hall(V), [r, -r], 'kartan vände direkt och stod sedan kvar');
    assert.equal(V.toast(), 1);
  }
});

test('panel: en vändning som ser ut som en backning rättas efter 100 meter', () => {
  const V = medVag();
  V.kor(60, 1);
  V.kor(90, -1);                           // åt höger runt bandet pucken sitter över: pucken står nästan still
  assert.equal(V.toast(), 0, 'efter 90 m tror kartan fortfarande att maskinen backar');
  assert.deepEqual(hall(V), [1]);
  V.kor(30, -1);
  assert.equal(V.toast(), 1);
  assert.deepEqual(hall(V), [1, -1]);
});

test('panel: kartan vänder inte när maskinen svänger av från spåret, bara när den vänt', () => {
  for (const grader of [-110, 110]) {      // som in mot garaget vid brunn 7
    const V = medVag();
    V.kor(40, 1); V.ut(1, grader, 10);
    assert.deepEqual(hall(V), [1], 'kartan står kvar längs spåret');
    assert.equal(V.toast(), 0);
  }
});

test('panel: läget som byter ben i gatan vrider inte kartan', () => {
  const V = medVag();
  V.kor(30, 1);
  // Ett osäkert float-läge som hoppar mellan gatans två ben, som vid garaget 6 december.
  const andra = V.app.kor(`(()=>{const [x,y]=fpPunkt(${V.s()}), S=sparLinje(); let b=null;
    for(let i=1;i<S.length;i++){const a=S[i-1], c=S[i], dx=c.x-a.x, dy=c.y-a.y, t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy||1))), s=a.s+t*(c.s-a.s), d=Math.hypot(x-a.x-t*dx,y-a.y-t*dy);
      if(Math.abs(fpDs(s,${V.s()}))>40&&(!b||d<b.d))b={d,s};} return b;})()`);
  assert.ok(andra.d > 3 && andra.d < 12, 'det andra benet ligger några meter bort');
  const kompass = [];
  for (let i = 0; i < 12; i++) { if (i % 2) V.hopp(andra.s, 'float', 2); else V.hopp(V.s(), 'float', 2); kompass.push(V.app.kor('fp.hallKurs')); }
  assert.ok(V.app.kor(`Math.abs(fpDs(fp.P.s,${andra.s}))`) < 5, 'läget hamnade på det andra benet');
  assert.ok(kompass.every(k => vinkel(k, kompass[0]) < 30), 'kartan står kvar åt samma väderstreck');
  assert.equal(V.toast(), 0);
});

test('panel: kompassknappen vänder kartan och fronten, och det står sig', () => {
  const V = medVag();
  V.kor(30, 1);
  V.app.kor('fpRita=function(){}; fpVand()');
  V.kor(150, 1);
  assert.equal(V.toast(), 0);
  assert.equal(V.kurs().at(-1), -1, 'kartan står som föraren vände den');
});

test('panel: utan korrektioner vänder kartan först efter 120 meter åt andra hållet', () => {
  const V = medVag();
  V.kor(40, 1, 'grov'); V.kor(100, -1, 'grov');
  assert.equal(V.toast(), 0);
  assert.deepEqual(hall(V), [1]);
  V.kor(30, -1, 'grov');
  assert.equal(V.toast(), 1);
  assert.deepEqual(hall(V), [1, -1]);
});

test('panel: kartans håll räknas bara ur pucken, aldrig ur telefonen eller ett osäkert läge', () => {
  const V = medVag();
  V.kor(40, 1);
  V.kor(150, -1, 'tel', 8); V.kor(150, -1, 'osaker', 7);
  assert.equal(V.toast(), 0);
  assert.equal(V.app.kor('fp.rikt'), 1);
});

test('panel: kartans snödjup hämtas en gång när vyn öppnas, och passets egna mätningar ligger ovanpå', async () => {
  const app = medPanel(m => m >= -40 && m <= 60 ? 0.30 : null);
  assert.equal(app.hamtat.length, 0, 'inget hämtas förrän vyn öppnas');
  app.visa('panel'); await vanta();
  assert.equal(app.hamtat.length, 1);
  // Vyn ritas om, tiden går: ingen ny hämtning och ingen lyssnare.
  app.visa('panel'); app.sekunder(90); app.visa('panel'); await vanta();
  assert.equal(app.hamtat.length, 1);
  // Djupet längs spåret är ytan minus barmarken, bara där något är mätt.
  assert.ok(Math.abs(app.kor(`fpProv(${FP_SM + 10})`).d - 0.30) < 0.001);
  assert.equal(app.kor(`fpProv(${FP_SM + 10})`).gammal, false);
  assert.equal(app.kor(`fpProv(${FP_SM + 75})`), null);
  assert.ok(app.kor('fpCeller().C.size') > 80);
  // Passets egna mätningar går före det hämtade, och ligger kvar i minnet när mätningen glömt rutan.
  await app.kor("fpUpp('pista')"); await vanta();
  app.pa(10, 0.80); app.pa(10, 0.80); app.tick();
  assert.ok(Math.abs(app.kor(`fpProv(${FP_SM + 10})`).d - 0.80) < 0.001);
  app.sekunder(30); await vanta();
  assert.equal(app.kor('pist.rutor.size'), 0, 'mätningen har skickat och glömt rutan');
  assert.ok(Math.abs(app.kor(`fpProv(${FP_SM + 10})`).d - 0.80) < 0.001);
  assert.equal(app.kor('fp.egna.size'), 1);
  // Kopian sparas aldrig i telefonen.
  assert.doesNotMatch(JSON.stringify([...app.lager.entries()]), /egna|fp_/);
  // Vyn lämnas och öppnas igen: en ny hämtning.
  app.visa('overview'); app.visa('panel'); await vanta();
  assert.equal(app.hamtat.length, 2);
  assert.deepEqual(utanNat(app.fel), []);
});

test('panel: gamla rutor är nedtonade, också i profilen', async () => {
  const app = medPanel(m => 0.5);
  // Gör hälften av rutorna tre dygn gamla.
  const hamta = app.ctx.pistYtaHamta;
  app.ctx.pistYtaHamta = () => hamta().then(y => { for (const k of Object.keys(y)) y[k] = { h: y[k].h, t: y[k].t - 3 * 86400 }; return y; });
  app.visa('panel'); await vanta();
  const p = app.kor(`fpProv(${FP_SM + 20})`);
  assert.equal(p.gammal, true);
  assert.equal(app.kor(`fpFarg(fpProv(${FP_SM + 20}))`), app.kor('djupTona(djupFarg(0.5))'));
});

test('panel: tipset vid schaktning räknas på den hämtade ytan', async () => {
  // En svacka 10–20 m framför maskinen (20 cm), i övrigt det som står.
  const tips = async (djup) => { const app = medPanel(djup); app.visa('panel'); await vanta(); return JSON.parse(JSON.stringify(app.kor(`fpTips(${FP_SM},1)`))); };
  const svacka = m => m >= 10 && m <= 20;
  // Blått (110 cm) bakom maskinen: skjut det framåt.
  let t = await tips(m => svacka(m) ? 0.20 : m >= -30 && m <= -5 ? 1.10 : 0.50);
  assert.deepEqual([t.typ, t.gult, t.text], ['har', false, 'Fyll svackan härifrån']);
  assert.ok(Math.abs(t.t0 - 10) <= 1 && Math.abs(t.t1 - 20) <= 1, `svackan ${t.t0}–${t.t1}`);
  assert.ok(t.behov > 150 && t.behov < 260, 'cirka 11 m × 20 cm: ' + t.behov);
  // Blått på andra sidan svackan: bladet skjuter bara framåt, så det tas från andra hållet.
  t = await tips(m => svacka(m) ? 0.20 : m >= 30 && m <= 55 ? 1.10 : 0.40);
  assert.deepEqual([t.typ, t.gult, t.text], ['andra', false, 'Fyll den från andra hållet']);
  // Inget över målet, men gult bakom: det räcker, och tipset säger att det är gult.
  t = await tips(m => svacka(m) ? 0.20 : 0.55);
  assert.deepEqual([t.typ, t.gult, t.text], ['har', true, 'Ta från gult härifrån']);
  // Ingenting att ta inom räckhåll.
  t = await tips(m => svacka(m) ? 0.20 : 0.40);
  assert.deepEqual([t.typ, t.text], ['saknas', 'För lite snö inom 50 m']);
  // Ingen svacka: inget tips. En svacka på två meter är brus.
  assert.equal(await tips(m => 0.60), null);
  assert.equal(await tips(m => m >= 10 && m <= 11 ? 0.20 : 0.60), null);
  // I vyn syns tipset bara när uppdraget är Schakta, och profilen visar då 50 m bakåt och 50 framåt.
  const app = medPanel(m => svacka(m) ? 0.20 : m >= -30 && m <= -5 ? 1.10 : 0.50);
  app.visa('panel'); await vanta();
  await app.kor("fpUpp('schakta')"); await vanta();
  app.pa(-6); app.sekunder(1); app.pa(-3); app.sekunder(1); app.pa(0); app.tick();
  let pr = app.kor('fpProfil(240,96)');
  assert.equal(pr.fram.t, 'Fyll svackan härifrån');
  assert.match(pr.fram.k, /^tips/);
  assert.match(pr.svg, /50 m bakåt[\s\S]*50 m framåt/);
  assert.doesNotMatch(pr.svg, /NaN|undefined/);
  // Vid Pista säger raden bara att det är för lite längre fram, och profilen visar 100 m framåt.
  await app.kor("fpUpp('pista')"); await app.kor("fpUpp('pista')"); await vanta();
  pr = app.kor('fpProfil(240,96)');
  assert.equal(pr.tips, null);
  assert.match(pr.fram.t, /^För lite om 10 m · (2[0-9]|3[0-9]) cm$/);   // metern där svackan börjar är ett medel av två rutor
  assert.match(pr.svg, /100 m/);
  assert.deepEqual(utanNat(app.fel), []);
});

test('panel: markera är gömd, och förklaringarna ligger bakom frågetecknet', () => {
  const app = medPist();
  const html = app.visa('panel');
  assert.doesNotMatch(html, /[Mm]arkera/);
  assert.doesNotMatch(html, /undefined|NaN/);
  // Inga textblock i vyn: förklaringen öppnas med frågetecknet, i en gemensam ruta.
  assert.match(html, /<button class="fp-rund fp-glas" onclick="hjalp\('panel'\)" aria-label="Förklaring">\?<\/button>/);
  assert.doesNotMatch(html, /class="note"|class="hint"|<p>/);
  assert.equal(app.kor("hjalpKnapp('lampa')"), '<button class="hj-knapp" onclick="hjalp(\'lampa\')" aria-label="Förklaring">?</button>');
  for (const id of Object.keys(app.kor('HJALP'))) {
    const h = app.kor(`hjalpHTML('${id}')`);
    assert.match(h, /^<div class="sheet hj" role="dialog" aria-modal="true" aria-label="[^"<]+">\s*<div class="sheet-head"><h3>[^<]+<\/h3><button class="linkbtn" onclick="hjalpStang\(\)" aria-label="Stäng">Stäng<\/button><\/div>(<p>[\s\S]+?<\/p>)+<\/div>$/, id);
  }
  assert.equal(app.kor("hjalpHTML('finns-inte')"), '');
  assert.equal(app.kor("hjalpKnapp('finns-inte')"), '');
  // Lamparket och menyn har sitt frågetecken i huvudet.
  app.kor('fpLampor()');
  assert.match(app.visa('panel'), /Pucken, RTK och nätet[\s\S]*?hjalp\('lampa'\)/);
  // Inga inbyggda frågerutor.
  assert.doesNotMatch(appKod.slice(appKod.indexOf('function fpTom'), appKod.indexOf('function vPanel')), /\b(alert|confirm|prompt)\(/);
  assert.deepEqual(utanNat(app.fel), []);
});

test('panel: ligger under Pistmaskin, och går att välja som startvy', async () => {
  const app = medPist();
  app.kor('applyLive')(liveVid(app.nu()));
  // Genvägsknapparna på Översikt är borta: panelen står först i Pistmaskins rad. Sedan 12 december heter den inte "(prov)".
  assert.doesNotMatch(app.visa('overview'), /go\('panel'\)|fp-genvag/);
  assert.match(app.kor("document.getElementById('nav').innerHTML"), /go\('panel'\)[^>]*>(?:(?!<\/a>)[\s\S])*?<span>Förarpanel<\/span><\/a>/);
  assert.doesNotMatch(app.kor("document.getElementById('nav').innerHTML") + app.kor("document.getElementById('botnav').innerHTML"), /\(prov\)/);
  app.visa('efter');
  assert.match(app.kor("document.getElementById('botnav').innerHTML"), /^<a class="" onclick="go\('panel'\)">/);
  // Startvyn: sparas i telefonen, och nästa gång öppnas appen i panelen och letar efter pucken.
  app.visa('pistinst');
  app.kor("startSatt('panel')");
  assert.equal(app.lager.get('snokollStart'), 'panel');
  assert.match(app.main(), /<button class="on" onclick="startSatt\('panel'\)">Förarpanelen<\/button>/);
  const nasta = medPist({ lagrat: { snokollStart: 'panel', snokollPuck: 'p1' } });
  assert.equal(nasta.kor('current'), 'panel');
  nasta.kor('puckNer()');
  const bt = bluetooth(nasta, { kanda: true });
  nasta.kor('showApp()'); await vanta(); await vanta();
  assert.match(nasta.main(), /id="fp"/);
  assert.equal(nasta.kor('puck.dev'), bt.dev);
  // Temperaturen överst kommer ur /live, kanonernas givare först; gamla värden visas inte.
  nasta.kor('applyLive')(liveVid(nasta.nu()));
  const T = nasta.kor('fpTemp()');
  assert.equal(T.kalla, 'kanoner');
  assert.ok(Number.isFinite(T.t));
  assert.match(nasta.visa('panel'), /<button class="fp-vader" id="fp_vader"[^>]*><b>[−0-9,]+°<\/b><\/button>/);
  nasta.kor('applyLive')(liveVid(nasta.nu(), { gssAlder: 900 }));
  assert.equal(nasta.kor('fpTemp().t'), null);
  assert.match(nasta.visa('panel'), /<button class="fp-vader gammal" id="fp_vader"[^>]*><b>–°<\/b><\/button>/);
  // En telefon som inte får mäta ser kartan, men knapparna är avstängda och det står varför.
  const inte = medPist(undefined, { konto: null });
  const h = inte.visa('panel');
  assert.match(h, /<div class="fp-hint" id="fp_hint">Den här telefonen är inte upplagd för att mäta\.<button class="fp-anslut folj" onclick="go\('folj'\)">Följ maskinen<\/button><\/div>/);
  assert.equal(h.split('disabled>').length, 5);
  await inte.kor("fpUpp('pista')");
  assert.equal(inte.kor('pist.pass'), null);
  assert.deepEqual(utanNat(app.fel), []);
  assert.deepEqual(utanNat(nasta.fel), []);
});

test('panel: ?demo kör låtsaspucken, säger EXEMPELDATA och skickar ingenting', async () => {
  const app = medKlocka(undefined, { search: '?demo' }), anrop = [];
  for (const f of ['pistSkicka', 'pistNu', 'pubSkriv', 'pubSkicka', 'pistYtaHamta']) app.ctx[f] = (...a) => { anrop.push([f, a]); return Promise.resolve(); };
  app.kor('applyPistKonto')(null);
  let html = app.visa('panel');
  assert.match(html, /<div class="fp-demo">EXEMPELDATA · inget skickas<\/div>/);
  assert.doesNotMatch(html, /disabled>/);
  await app.kor("fpUpp('schakta')");
  assert.equal(app.kor('pist.gar'), true);
  const djup = [];
  for (let s = 0; s < 40; s++) {
    app.fram(1 / 60);
    for (let i = 0; i < 4; i++) app.kor('puckMata')(app.kor('puckDemoRad')(10 + s + i / 4));
    app.tick();
    djup.push(app.kor('fpMatare().v'));
  }
  assert.ok(djup.filter(Number.isFinite).length > 30, 'mätaren visar djupet: ' + djup.slice(-5));
  assert.ok(djup.filter(Number.isFinite).every(v => v > 5 && v < 65));
  const pr = app.kor('fpProfil(240,96)');
  assert.ok(pr.svg.length > 200);
  assert.doesNotMatch(pr.svg, /NaN|undefined/);
  html = app.visa('panel');
  assert.match(html, /EXEMPELDATA/);
  assert.doesNotMatch(html, /undefined|NaN/);
  // Arken går att öppna utan fel.
  for (const f of ['fpLampor()', 'fpVader()', 'fpSnotemp()', 'fpMeny()']) { app.kor(f); assert.doesNotMatch(app.visa('panel'), /undefined|NaN/, f); }
  assert.match(app.main(), /Prov: pucken tyst/);
  // Byte och stopp fungerar som på riktigt, men inget går ut.
  app.fram(1 / 60);
  await app.kor("fpUpp('pista')"); await app.kor("fpUpp('pista')");
  assert.equal(app.kor('pist.pass.uppdrag'), 'pista');
  await app.kor("fpUpp('pista')"); await app.kor("fpUpp('pista')");
  assert.equal(app.kor('pist.pass'), null);
  assert.deepEqual(anrop, []);
  assert.equal(app.lager.has('snokollPistKo'), false);
  assert.equal(app.lager.has('snokollPistPass'), false);
  assert.deepEqual(utanNat(app.fel), []);
});

test('puck: bryts Bluetooth under ett pass letar telefonen vidare, annars ger den upp efter fem försök', async () => {
  // Under ett pass: pucken får aldrig överges mitt på spåret.
  const app = medPist();
  await app.kor('pistStarta()'); await vanta();
  for (let i = 0; i < 9; i++) app.kor('puckTappad()');
  assert.equal(app.kor('!!puck.dev'), true);
  assert.equal(app.kor('puck.vill'), true);
  assert.equal(app.kor('puck.fel'), 'Bluetooth bröts. Letar efter pucken var 20:e sekund.');
  assert.equal(app.kor('puckLage()'), 'bruten');
  assert.equal(app.kor('pist.gar'), true);
  // Utan pass: som förut, fem försök och sedan får man ansluta själv.
  const utan = medPist();
  for (let i = 0; i < 5; i++) utan.kor('puckTappad()');
  assert.match(utan.kor('puck.fel'), /Försöker ansluta igen \(5 av 5\)/);
  utan.kor('puckTappad()');
  assert.equal(utan.kor('puck.dev'), null);
  assert.equal(utan.kor('puck.fel'), 'Bluetooth bröts och gick inte att få tillbaka. Anslut den igen.');
  assert.equal(utan.kor('puckLage()'), 'ingen');
});

test('panel: egna stilnamn, och sidans övriga stilar är orörda av panelen', () => {
  const css = appHtml.slice(appHtml.indexOf('<style>'), appHtml.indexOf('</style>'));
  const fran = css.indexOf('.hj-knapp');
  assert.ok(fran > 0);
  // Allt panelen lägger till börjar på .fp, .hj eller html.fp-las; inget allmänt namn får en ny regel där.
  const regler = css.slice(fran).replace(/\/\*[\s\S]*?\*\//g, '').replace(/@media[^{]*\{/g, '').replace(/@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*\s*\}/g, '');
  for (const m of regler.matchAll(/(^|\})\s*([^{}@]+)\{/g)) {
    for (const sel of m[2].split(',').map(s => s.trim()).filter(Boolean))
      assert.match(sel, /^(\.fp\b|\.fp-|\.hj\b|\.hj-|html\.fp-las)/, 'regeln "' + sel + '" kan ändra resten av appen');
  }
});

/* ---------- startmenyn och avdelningarna (9 december) ---------- */
// Raden längst ner och sidomenyn, som listor av vyer.
const radAv = app => [...app.kor("document.getElementById('botnav').innerHTML").matchAll(/<a class="(active)?" onclick="go\('(\w+)'\)">[\s\S]*?<span>([^<]*)<\/span>/g)].map(m => (m[1] ? '*' : '') + m[2] + ':' + m[3]);
const sidoAv = app => [...app.kor("document.getElementById('nav').innerHTML").matchAll(/<div class="nav-rub(?: tom)?">([^<]*)<\/div>|<a class="(active)?" onclick="go\('(\w+)'\)">[\s\S]*?<span>([^<]*)<\/span>/g)].map(m => m[3] ? (m[2] ? '*' : '') + m[3] + ':' + m[4] : '# ' + m[1]);
const rutorAv = html => [...html.matchAll(/class="st-(ruta|liten)" onclick="avdGa\('(\w+)'\)">[\s\S]*?<(?:b|span)>([^<]*)</g)].map(m => m[1] + ':' + m[2] + ':' + m[3]);
const medAdmin = val => { const app = medPist(val); app.kor('setAdmin(true,"admin@example,com")'); return app; };

test('meny: appen öppnas i startmenyn, med kartan, läget och en ruta per avdelning', () => {
  const app = medKlocka();
  app.kor('applyLive')(liveVid(app.nu()));
  const html = app.visa();
  assert.equal(app.kor('current'), 'start');
  assert.deepEqual(rutorAv(html), ['ruta:sno:Snösystem', 'ruta:pist:Pistmaskin', 'ruta:plan:Snöplanering', 'ruta:bem:Bemanning', 'liten:profil:Min profil'], 'Admin visas inte för den som inte är administratör');
  // Kartan ligger bakom, raden Läget nu överst, och stämpeln som säger om värdena är färska.
  assert.match(html, /<div class="st" id="st">\s*<div class="st-kartbox"><div id="opsmap"><\/div>/);
  assert.match(html, /id="liveChip"/);
  assert.match(html, /<button class="st-lage" onclick="go\('overview'\)">[\s\S]*?Läget nu/);
  // Startmenyn har ingen rad längst ner och ingen rubrikrad: rutorna är menyn.
  assert.equal(app.kor("document.getElementById('botnav').innerHTML"), '');
  assert.doesNotMatch(html, /class="topbar"|menyknapp/);
  // Kartan ritas inte om när ny data kommer (den skulle hoppa); raden Läget nu fräschas upp på plats.
  assert.equal(app.kor("KARTVY('start')&&LKARTA('start')"), true);
  assert.match(appKod, /function drawMapUnits\(\)\{[\s\S]{0,400}getElementById\('st_lage'\); if\(sl\)sl\.innerHTML=startLageHTML\(\);/);
  // Alla knappar på startmenyn kör bara det de ska.
  for (const kod of onclick(html)) assert.deepEqual(korOnclick(kod, ['go', 'avdGa']).intrang, [], kod);
  // ?demo: samma meny, märkt som exempel.
  const demo = medKlocka(undefined, { search: '?demo' }).visa();
  assert.match(demo, /EXEMPELDATA/);
  assert.equal(rutorAv(demo).length, 5);
  assert.doesNotMatch(demo, /undefined|NaN/);
  assert.deepEqual(utanNat(app.fel), []);
});

test('meny: raden Läget nu säger samma som Översikt, och larmen står under den', () => {
  const app = medKlocka(), nu = app.nu();
  app.kor('applyLive')(Object.assign(liveVid(nu), { larm: [{ id: 'SGC400_1_3', maskin: 'SGC400', namn: '3', text: '<img src=x onerror=alert(1)>', sedan: '2026-11-28 10:00' }] }));
  const chip = app.kor('lagetChip(twNu())');
  assert.match(chip, /Kallt nog vid kanonen/);
  const start = app.visa('start'), oversikt = app.visa('overview');
  assert.ok(start.includes(chip) && oversikt.includes(chip), 'samma besked på båda ställena');
  assert.match(start, /class="st-tw">.6,2 °C · 1 går</);   // minustecknet är det typografiska
  // Larmen: antalet och det allvarligaste, och texten ur styrsystemet blir aldrig kod.
  assert.match(start, /<button class="st-larm" onclick="go\('alarms'\)">[\s\S]*?<b>1 larm<\/b><span>[^<]*&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.doesNotMatch(start, /<img/);
  // Gammal data: inget besked om nu, och inget "går".
  app.fram(30); app.tick();
  const gammal = app.visa('start');
  assert.match(gammal, /Inget värde just nu/);
  assert.doesNotMatch(gammal, /Kallt nog| går</);
  // Utan larm finns ingen larmrad.
  const lugn = medKlocka();
  lugn.kor('applyLive')(liveVid(lugn.nu()));
  assert.doesNotMatch(lugn.visa('start'), /st-larm/);
});

test('meny: varje ruta leder till sin avdelning, och Meny leder hem', () => {
  const app = medAdmin();
  app.kor('applyLive')(liveVid(app.nu()));
  for (const [ruta, vy] of [['sno', 'map'], ['pist', 'panel'], ['plan', 'forecast'], ['bem', 'bemanning'], ['admin', 'ansok'], ['profil', 'profil']]) {
    app.visa('start');
    app.kor(`avdGa('${ruta}')`);
    assert.equal(app.kor('current'), vy, ruta);
    assert.deepEqual(utanNat(app.fel), [], ruta);
  }
  // En ruta som inte finns gör ingenting.
  app.visa('start'); app.kor("avdGa('finnsinte')"); app.kor("avdGa('__proto__')");
  assert.equal(app.kor('current'), 'start');
  // Meny-knappen står uppe till vänster i varje vy utom startmenyn och förarpanelen (som har Till Snökoll i sin meny).
  for (const vy of ['map', 'overview', 'water', 'dam', 'advisor', 'cannons', 'lances', 'alarms', 'efter', 'pistinst', 'rtk', 'forecast', 'snodjup', 'sno3d', 'bemanning', 'ansok', 'atkomst', 'members', 'anslag', 'maskin', 'profil']) {
    const html = app.visa(vy);
    assert.equal(app.kor('current'), vy);
    assert.match(html, /^<div class="topbar"><div class="tb-v"><button class="menyknapp" onclick="go\('start'\)" aria-label="Till startmenyn">/, vy);
  }
  app.kor("go('start')");
  assert.equal(app.kor('current'), 'start');
  assert.match(appKod, /k\("go\('start'\)",'Till Snökoll'\)/, 'panelens Till Snökoll går till startmenyn');
  app.visa('panel'); app.kor("go('start')");
  assert.match(app.main(), /id="st"/);
  assert.deepEqual(utanNat(app.fel), []);
});

test('meny: varje avdelning har sin egen rad längst ner', () => {
  const app = medAdmin();
  app.kor('applyLive')(liveVid(app.nu()));
  const SNO = ['map:Karta', 'overview:Översikt', 'water:Vatten', 'dam:Damm', 'cannons:Enheter', 'alarms:Larm'];
  const PIST = ['panel:Panel', 'folj:Följ', 'efter:Efter passet', 'pistinst:Inställningar'];
  const PLAN = ['forecast:Körfönster', 'snodjup:Snödjup', 'sno3d:3D'];
  const ADMIN = ['ansok:Ansökan', 'atkomst:Åtkomst', 'members:Medlemmar', 'anslag:Anslag', 'maskin:Maskinen', 'bas:Basen', 'besok:Besök'];
  const lyser = (rad, vy) => rad.map(r => r.startsWith(vy + ':') ? '*' + r : r);
  // Vyn man står i lyser. En vy utan egen knapp tänder den hon nås från.
  for (const [vy, rad, tand] of [['map', SNO], ['overview', SNO], ['water', SNO], ['dam', SNO], ['cannons', SNO], ['alarms', SNO], ['advisor', SNO, 'water'], ['lances', SNO, 'cannons'],
    ['folj', PIST], ['efter', PIST], ['pistinst', PIST], ['rtk', PIST, 'pistinst'], ['forecast', PLAN], ['snodjup', PLAN], ['sno3d', PLAN],
    ['ansok', ADMIN], ['atkomst', ADMIN], ['members', ADMIN], ['anslag', ADMIN], ['maskin', ADMIN]]) {
    app.visa(vy);
    assert.deepEqual(radAv(app), lyser(rad, tand || vy), vy);
  }
  // Förarpanelen täcker skärmen, men raden under är Pistmaskins.
  app.visa('panel');
  assert.deepEqual(radAv(app), lyser(PIST, 'panel'));
  // Enhetsvyn hör till vyn man kom ifrån.
  app.visa('cannons'); app.kor("openUnit('K5')");
  assert.equal(app.kor('current'), 'unit');
  assert.deepEqual(radAv(app), lyser(SNO, 'cannons'));
  // En avdelning med en enda vy har ingen rad; Meny leder tillbaka.
  for (const vy of ['bemanning', 'profil', 'start']) { app.visa(vy); assert.deepEqual(radAv(app), [], vy); }
  // Larmknappens siffra står kvar i Snösystems rad.
  const larm = medKlocka();
  larm.kor('applyLive')(Object.assign(liveVid(larm.nu()), { larm: [{ id: 'SGC400_1_3', maskin: 'SGC400', namn: '3', text: 'Fault', sedan: '2026-11-28 10:00' }] }));
  larm.visa('overview');
  assert.match(larm.kor("document.getElementById('botnav').innerHTML"), /go\('alarms'\)">[\s\S]*?<span>Larm<\/span><span class="badge">1<\/span>/);
  // Utanför Snösystem står larmen som en klocka överst, så att de nås från varje del.
  assert.doesNotMatch(larm.main(), /class="tb-larm"/);
  for (const vy of ['forecast', 'efter', 'pistinst', 'bemanning', 'profil'])
    assert.match(larm.visa(vy), /<span id="tbLarm"><button class="tb-larm" onclick="go\('alarms'\)" aria-label="1 aktiva larm">/, vy);
  assert.doesNotMatch(app.visa('forecast'), /class="tb-larm"/, 'ingen klocka utan larm');
});

test('meny: sidomenyn har avdelningarna som rubriker, och bred skärm har ingen startmeny', () => {
  const app = medKlocka();
  app.kor('applyLive')(liveVid(app.nu()));
  app.visa('dam');
  assert.deepEqual(sidoAv(app), ['# Snösystem', 'map:Karta', 'overview:Översikt', 'water:Vattenbalans', '*dam:Damm', 'advisor:Vattenråd (skiss)', 'cannons:Kanoner', 'lances:Lansar', 'alarms:Larm',
    '# Pistmaskin', 'panel:Förarpanel', 'folj:Följ pistmaskinen', 'efter:Efter passet', 'pistinst:Inställningar', 'rtk:Mätprov',
    '# Snöplanering', 'forecast:Körfönster', 'snodjup:Snödjup', 'sno3d:Snödjupet i 3D', '# ', 'bemanning:Bemanning', '# ', 'profil:Min profil']);
  // Administratören får Admin före Min profil.
  const adm = medAdmin();
  adm.visa('anslag');
  assert.deepEqual(sidoAv(adm).slice(-11), ['bemanning:Bemanning', '# Admin', 'ansok:Ansökningar', 'atkomst:Åtkomst', 'members:Medlemmar', '*anslag:Anslagstavlan', 'maskin:Pistmaskinen', 'bas:Basstationen', 'besok:Besök', '# ', 'profil:Min profil']);
  // På bred skärm står avdelningarna alltid i sidomenyn: den som skulle till startmenyn får kartan.
  const bred = medKlocka();
  bred.kor('window.innerWidth=1280');
  bred.visa();
  assert.equal(bred.kor('current'), 'map');
  bred.kor("go('efter')"); bred.kor("go('start')");
  assert.equal(bred.kor('current'), 'map');
  assert.match(bred.main(), /id="opsmap"/);
  assert.doesNotMatch(bred.main(), /id="st"/);
});

test('meny: startvyn väljs per telefon, gamla val gäller, och en larmnotis öppnar larmen', () => {
  const oppna = (lagrat, val = {}) => { const app = medKlocka(undefined, Object.assign({ lagrat }, val)); app.visa(); return app.kor('current'); };
  assert.equal(oppna({}), 'start', 'förvalet är startmenyn');
  // Val sparade före startmenyn fanns står kvar. Den som valde gamla Pist (borta sedan 12 december) öppnar i förarpanelen.
  assert.equal(oppna({ snokollStart: 'pist' }), 'panel');
  assert.equal(oppna({ snokollStart: 'panel' }), 'panel');
  // En volontär har inte Pistmaskin: ett sådant val, kvar i en lånad telefon, ger startmenyn.
  for (const v of ['pist', 'panel']) { const vol = medKlocka(undefined, { search: '?demo=volontar', lagrat: { snokollStart: v } }); vol.visa(); assert.equal(vol.kor('current'), 'start', v); }
  assert.equal(oppna({ snokollStart: 'map' }), 'map');
  for (const skrap of ['members', 'anslag', 'overview', '', 'constructor', '__proto__']) assert.equal(oppna({ snokollStart: skrap }), 'start', JSON.stringify(skrap));
  // En larmnotis öppnar appen på #larm, vad telefonen än är inställd på.
  assert.equal(oppna({}, { hash: '#larm' }), 'alarms');
  assert.equal(oppna({ snokollStart: 'panel' }, { hash: '#larm' }), 'alarms');
  // De tre valen, i den ordningen, och bara de sparas.
  const app = medKlocka();
  assert.deepEqual([...app.visa('profil').matchAll(/onclick="startSatt\('(\w+)'\)">([^<]*)</g)].map(m => m[1] + ':' + m[2]), ['start:Startmenyn', 'map:Kartan', 'panel:Förarpanelen']);
  for (const [val, sparat] of [['map', 'map'], ['panel', 'panel'], ['pist', undefined], ['map', 'map'], ['start', undefined], ['members', undefined]]) {
    app.kor(`startSatt('${val}')`);
    assert.equal(app.lager.get('snokollStart'), sparat, val);
  }
});

test('meny: vem som ser vad avgörs på ett ställe, och Admin är bara för administratörer', () => {
  const app = medPist();
  app.kor('applyLive')(liveVid(app.nu()));
  // Inte administratör: ingen ruta, inget i sidomenyn, och vyerna går inte att nå.
  assert.doesNotMatch(app.visa('start'), /avdGa\('admin'\)/);
  assert.ok(!sidoAv(app).some(r => /# Admin|^\*?(members|anslag|maskin):/.test(r)), sidoAv(app).join());
  for (const vy of ['members', 'anslag', 'maskin']) { app.kor(`go('${vy}')`); assert.equal(app.kor('current'), 'start', vy); }
  app.kor("avdGa('admin')");
  assert.equal(app.kor('current'), 'start');
  // Administratör: rutan står bredvid Min profil, och raden är Admins.
  app.kor('setAdmin(true,"admin@example,com")');
  assert.deepEqual(rutorAv(app.visa('start')).slice(-2), ['liten:admin:Admin', 'liten:profil:Min profil']);
  assert.match(app.visa('members'), /<div class="crumb">Admin<\/div><h2>Medlemmar<\/h2>/);
  assert.match(app.visa('anslag'), /<div class="crumb">Admin<\/div><h2>Anslagstavlan<\/h2>[\s\S]*id="pistanslag"/);
  // Tas rätten bort medan man står i Admin hamnar man på startmenyn.
  app.kor('setAdmin(false,"admin@example,com")');
  assert.equal(app.kor('current'), 'start');
  assert.doesNotMatch(app.main(), /id="pistanslag"|avdGa\('admin'\)/);
  // ?demo: ingen blir administratör där.
  const demo = medKlocka(undefined, { search: '?demo' });
  demo.kor('setAdmin(true,"admin@example,com")');
  assert.doesNotMatch(demo.visa('start'), /avdGa\('admin'\)/);
  demo.kor("go('members')");
  assert.equal(demo.kor('current'), 'start');
  // Ett ställe: bara farSe känner rollen. Menyn, rutorna och go() frågar den.
  const kropp = namn => { const i = appKod.search(new RegExp('^function ' + namn + '\\(', 'm')); assert.ok(i > 0, namn); return appKod.slice(i, i + appKod.slice(i).search(/\r?\n\}/)); };
  assert.match(kropp('farSe'), /if\(avd==='admin'\)return isAdmin;/);
  for (const f of ['buildNav', 'vStart', 'vyRatt', 'avdAv']) assert.doesNotMatch(kropp(f), /isAdmin/, f + ' ska fråga farSe');
  assert.match(kropp('buildNav'), /Object\.keys\(AVD\)\.filter\(farSe\)[\s\S]*\.rad\.filter\(farSe\)/);
  assert.match(kropp('vStart'), /\.filter\(farSe\)[\s\S]*\.filter\(farSe\)/);
  assert.match(kropp('vyRatt'), /!farSe\(v\)/);
  /* Nästa steg lägger rollen volontär i farSe: Snösystem och Snöplanering men inte Pistmaskin.
     Här provas att en enda ändring där räcker för rutan, raden, sidomenyn, genvägen och go(). */
  const vol = medPist();
  vol.kor('applyLive')(liveVid(vol.nu()));
  vol.kor("farSe=(f=>id=>(Object.hasOwn(AVD,id)?id:avdAv(id))==='pist'?false:f(id))(farSe)");
  assert.deepEqual(rutorAv(vol.visa('start')), ['ruta:sno:Snösystem', 'ruta:plan:Snöplanering', 'ruta:bem:Bemanning', 'liten:profil:Min profil']);
  assert.match(vol.main(), /class="st-rutor udda"/, 'tre rutor: den sista tar hela bredden');
  assert.ok(!sidoAv(vol).some(r => /Pistmaskin|panel|pist|efter|rtk/.test(r)), sidoAv(vol).join());
  for (const vy of ['pist', 'panel', 'efter', 'pistinst', 'rtk']) { vol.kor(`go('${vy}')`); assert.equal(vol.kor('current'), 'start', vy); }
  assert.doesNotMatch(vol.visa('overview'), /pist-genvag/);
  assert.equal(vol.kor('current'), 'overview');
  assert.equal(vol.visa('forecast').includes('Körfönster'), true);
});

test('meny: gamla vägar fungerar, och en okänd vy blir startmenyn', () => {
  const app = medPist();
  app.kor('applyLive')(liveVid(app.nu()));
  // Alla vy-id som fanns före startmenyn går att gå till, och ritas utan fel.
  for (const vy of ['map', 'overview', 'water', 'dam', 'advisor', 'cannons', 'lances', 'alarms', 'forecast', 'panel', 'rtk', 'sno3d']) {
    const html = app.visa(vy);
    assert.equal(app.kor('current'), vy);
    assert.doesNotMatch(html, /Kunde inte visa vyn/, vy);
  }
  // Gamla Pist (borta sedan 12 december) leder till förarpanelen, som ritas utan fel.
  app.visa('overview');
  assert.match(app.visa('pist'), /id="fp"/);
  assert.equal(app.kor('current'), 'panel');
  app.visa('overview'); app.kor("openUnit('K5')");
  assert.equal(app.kor('current'), 'unit');
  assert.match(app.main(), /onclick="tillbaka\(\)">← Tillbaka/);
  // Mätprov nås från Inställningar under Pistmaskin (knappen på Översikt togs bort 12 december).
  assert.ok(!onclick(app.visa('overview')).includes("go('rtk')"));
  assert.ok(onclick(app.visa('pistinst')).includes("go('rtk')"));
  assert.match(app.visa('rtk'), /Mätprov — pucken mot barmarken/);
  // Genvägarna till Körfönster står kvar: från Översikt och från kartan.
  assert.ok(onclick(app.visa('overview')).includes("go('forecast')"));
  assert.ok(onclick(app.visa('map')).includes("go('forecast')"));
  // Det som inte finns blir startmenyn, aldrig en tom sida.
  for (const vy of ['finnsinte', '', 'constructor', '__proto__', 'toString']) {
    app.kor(`go(${JSON.stringify(vy)})`);
    assert.equal(app.kor('current'), 'start', JSON.stringify(vy));
    assert.match(app.main(), /id="st"/);
  }
  // ?demo går igenom alla delar utan fel och utan att sakna värden.
  const demo = medKlocka(undefined, { search: '?demo' });
  for (const vy of ['start', 'map', 'overview', 'water', 'dam', 'advisor', 'cannons', 'lances', 'alarms', 'panel', 'efter', 'pistinst', 'rtk', 'forecast', 'snodjup', 'bemanning', 'profil']) {
    const html = demo.visa(vy);
    assert.equal(demo.kor('current'), vy);
    assert.doesNotMatch(html, /Kunde inte visa vyn|undefined|NaN/, vy);
    assert.match(html, /EXEMPELDATA/, vy + ' säger att det är exempel');
  }
  assert.deepEqual(utanNat(app.fel), []);
  assert.deepEqual(utanNat(demo.fel), []);
});

test('meny: korten från gamla Pist finns kvar, i den vy de hör hemma', async () => {
  const app = medAdmin();
  app.kor('applyPub')({ snotemp: { 9: { c: -4.5, t: app.nu() - 3600e3 } } });
  const kort = vy => [...app.visa(vy).matchAll(/<div class="card[^"]*"(?: style="[^"]*")? id="(\w+)"/g)].map(m => m[1]);
  /* Korten delades upp 9 december, och gamla Pist togs bort 12 december: mätningen görs i förarpanelen,
     "Det allmänheten ser" står i Efter passet, och "Var du är" och "Det medlemmarna ser" finns inte längre. */
  assert.deepEqual(kort('efter'), ['pistsparhand', 'pistsnotemp', 'pistefter', 'pistanslag', 'pistpub']);
  assert.deepEqual(kort('pistinst'), ['piststart', 'pistplatta', 'pistmatprov', 'pistmaskinlank']);   // plattan i maskinen sedan 16 december
  assert.deepEqual(kort('anslag'), ['opstatus', 'opstang', 'opord', 'pistanslag']);   // öppettiderna står överst sedan 13 december
  assert.deepEqual(kort('maskin'), ['pistplattaadm', 'pistadmin']);
  assert.deepEqual(kort('profil'), ['profildu', 'profiltel', 'profilnotis', 'profiluppg', 'piststart', 'profilom']);
  // Rubrikerna, så att ett kort inte står kvar tomt. Ett frågetecken efter rubriken räknas inte.
  const RUBRIK = { efter: ['Skriv in en spårning', 'Snötemperatur', 'Läs in ett efterberäknat pass', 'Anslagstavlan', 'Det allmänheten ser'],
    pistinst: ['Den här telefonen', 'Plattan i maskinen', 'Mätprov', 'Maskinen och vilka som får mäta'], anslag: ['Spåret just nu', 'Stängningar', 'Ordinarie öppettider', 'Anslagstavlan'], maskin: ['Plattan i maskinen', 'Maskinen och vilka som får mäta'] };
  for (const [vy, rubriker] of Object.entries(RUBRIK))
    assert.deepEqual([...app.visa(vy).matchAll(/<h3>(?:<svg[\s\S]*?<\/svg>)? ?([^<]*)(?:<button class="hj-knapp"[\s\S]*?<\/button>)?<\/h3>/g)].map(m => m[1].trim()), rubriker, vy);
  // Det som bara fräschas upp på plats har kvar sina fästen.
  for (const [vy, ids] of [['efter', ['pist_st', 'pist_anslag', 'pist_pub']], ['anslag', ['op_kort', 'pist_anslag']]])
    for (const id of ids) assert.ok(app.visa(vy).includes(`id="${id}"`), vy + ': ' + id);
  // "Hur blev det?" ställs i förarpanelen efter ett pass.
  app.visa('panel');
  await app.kor('pistStarta()'); await vanta();
  app.prov(); app.prov({ n: 5 });
  app.kor('fpStoppa()'); await vanta();
  assert.match(app.kor('fp.arkHtml'), /Hur blev det\?[\s\S]*2 rutor mätta[\s\S]*<button onclick="fpSvar\('isigt'\)">Isigt<\/button>/);
  // Den som inte får mäta ser varför i Efter passet, i stället för korten. Det allmänheten ser står kvar.
  const inte = medPist(undefined, { konto: null });
  const efter = inte.visa('efter');
  assert.match(efter, /Den här telefonen är inte upplagd för att mäta/);
  assert.doesNotMatch(efter, /id="pistsparhand"|id="pistsnotemp"|id="pistefter"|id="pistanslag"/);
  assert.match(efter, /id="pistpub"/);
  assert.match(inte.visa('pistinst'), /id="piststart"[\s\S]*id="pisthinder"/, 'startvyn går att ställa in ändå, och skälet står under');
  assert.doesNotMatch(inte.visa('pistinst'), /id="pistplatta"/, 'en enhet som inte får mäta kan inte bli maskinens platta');
  assert.deepEqual(utanNat(app.fel), []);
});

// Samma pass två gånger: en gång stående i förarpanelen, en gång medan man bläddrar runt i appen.
async function passMedVyer(vyer) {
  const app = medPist();
  app.kor('applyLive')(liveVid(app.nu()));
  const [gx, gy] = app.ruta(B4.lat, B4.lon);
  app.kor('barTaEmot')(BARFIL(Array.from({ length: 40 }, (_, i) => [gx, gy + i, 130500, 3, 10])));
  app.visa('panel');
  app.kor("pistUppdrag('spara')");
  await app.kor('pistStarta()'); await vanta();
  for (let i = 0; i < 36; i++) {
    if (vyer) app.kor(`go('${vyer[i % vyer.length]}')`);
    app.prov({ n: 0.4 + i, yta: 130.9 + (i % 5) / 100 });
    app.sekunder(1);
    await vanta();
  }
  if (vyer) app.kor("go('panel')");
  app.kor('pistStoppa()');
  for (let i = 0; i < 30; i++) await vanta();
  return { skickat: app.skickat, lagen: app.lagen, pubSant: app.pubSant, pubSkrivet: app.pubSkrivet, ko: app.ko(), fel: utanNat(app.fel) };
}
test('meny: det som skickas under ett pass är detsamma vilken vy man står i', async () => {
  const still = await passMedVyer(null);
  const runt = await passMedVyer(['start', 'efter', 'pistinst', 'overview', 'snodjup', 'profil', 'bemanning', 'alarms', 'forecast', 'panel']);
  // Passet har verkligen skickat något av varje slag, annars jämförs två tomma listor.
  assert.ok(still.skickat.length >= 3, 'buntar: ' + still.skickat.length);
  assert.ok(still.skickat.some(b => Object.keys(b).some(k => k.startsWith('yta/'))), 'rutor');
  assert.ok(still.skickat.some(b => Object.keys(b).some(k => k.startsWith('strack/'))), 'sträckor');
  assert.ok(still.lagen.length >= 5 && still.lagen[still.lagen.length - 1][1] === null, 'läget, och att det tas bort');
  assert.ok(still.pubSkrivet.some(([p]) => p === 'maskin/pb100'), 'maskinens ställe för gästerna');
  assert.ok(still.pubSant.length >= 1, 'sträckornas tider för gästerna');
  assert.deepEqual(still.fel, []);
  assert.deepEqual(runt, still);
});

test('meny: Snödjup är kartan med djupet, utan enheterna', () => {
  const app = medPist();
  app.kor('applyLive')(liveVid(app.nu()));
  const html = app.visa('snodjup');
  assert.match(html, /<div class="crumb">Snöplanering<\/div><h2>Snödjup<\/h2>/);
  assert.match(html, /id="opsmap"[\s\S]*id="snoLegend"/);
  assert.doesNotMatch(html, /id="mapBanner"|Väderstation|Dammens krön/, 'enheternas förklaring hör till Karta');
  assert.ok(onclick(html).includes("hjalp('snodjup')") && onclick(html).includes("go('sno3d')"));
  assert.match(html, /Inget snödjup är mätt än/);
  assert.equal(app.kor("LKARTA('snodjup')&&KARTVY('snodjup')"), true);
  // Enheterna och pumphuset ritas inte i den vyn (kartan går inte att rita i provet, så källan vaktas).
  assert.match(appKod, /const djup=current==='snodjup';\s*if\(!djup\)cannons\.forEach/);
  assert.match(appKod, /if\(!djup\)\{\s*const lat=KRON\.horn/);
  // Kartan under Snösystem är som förut, och säger inget om att snödjup saknas.
  const karta = app.visa('map');
  assert.match(karta, /id="mapBanner"[\s\S]*Dammens krön[\s\S]*id="snoLegend"><\/div>/);
  // Förklaringarna finns för de frågetecken som används.
  for (const id of ['snodjup', 'pistdel']) assert.ok(app.kor(`hjalpKnapp('${id}')`).includes(`hjalp('${id}')`), id);
  for (const vy of ['efter', 'pistinst']) assert.ok(onclick(app.visa(vy)).includes("hjalp('pistdel')"), vy);
  assert.doesNotMatch(app.kor("HJALP.pistdel.p.join(' ')+HJALP.panel.p.join(' ')"), /<b>Pist<\/b>|vyn Pist|på prov|ett prov/, 'hjälpen talar inte om den gamla vyn');
});

test('infosidorna: inloggningssidan länkar till inbjudan och Min profil till Om appen, och sidorna finns', () => {
  assert.match(appHtml, /<div id="grind">[\s\S]{0,200}<div class="tiny">[^\n]*Ny här\? <a href="https:\/\/snokoll\.pettersson\.app\/" rel="noopener">Vad är Snökoll\?<\/a>/);
  const om = /id="profilom">[\s\S]*<a class="linkbtn" href="https:\/\/snokoll\.pettersson\.app\/om" target="_blank" rel="noopener">Om appen<\/a>/;
  const app = medPist();
  assert.match(app.visa('profil'), om);
  assert.match(medKlocka(undefined, { search: '?demo=volontar' }).visa('profil'), om);
  // Det appen länkar till ska finnas i info/, och inte vara undantaget från utläggningen.
  const ignore = JSON.parse(fs.readFileSync(new URL('../firebase.info.json', import.meta.url), 'utf8')).hosting.ignore;
  const lankar = [...appHtml.matchAll(/https:\/\/snokoll\.pettersson\.app\/([\w/-]*)/g)].map(m => (m[1] || 'index') + '.html');
  assert.deepEqual([...new Set(lankar)].sort(), ['index.html', 'om.html']);
  for (const f of lankar) {
    assert.ok(fs.existsSync(new URL('../info/' + f, import.meta.url)), f);
    assert.ok(!ignore.includes(f), f);
  }
});

test('meny: Min profil visar vem som är inloggad, och Bemanning är en lugn sida', () => {
  const app = medPist();
  app.ctx.profilJag = () => ({ namn: '<img src=x onerror=alert(1)>', epost: 'prov@example.com', via: 'Google' });
  let html = app.visa('profil');
  assert.match(html, /id="profildu"[\s\S]*<span>Namn<\/span><b>&lt;img src=x onerror=alert\(1\)&gt;<\/b>[\s\S]*<span>E-post<\/span><b>prov@example\.com<\/b>[\s\S]*<span>Inloggad med<\/span><b>Google<\/b>[\s\S]*<span>Roll<\/span><b>Snögruppen </);
  assert.doesNotMatch(html, /<img/);
  assert.ok(onclick(html).includes('logout()'), 'Logga ut finns också i telefonen');
  app.kor('setAdmin(true,"admin@example,com")');
  assert.match(app.visa('profil'), /<span>Roll<\/span><b>Administratör </);
  // Startvyn ställs in här också, och valet ritas om på plats.
  app.kor("startSatt('map')");
  assert.match(app.main(), /<button class="on" onclick="startSatt\('map'\)">Kartan<\/button>/);
  // ?demo: ingen är inloggad, och ingen utloggning att trycka på.
  const demo = medKlocka(undefined, { search: '?demo' }).visa('profil');
  assert.match(demo, /I \?demo är ingen inloggad\./);
  assert.doesNotMatch(demo, /logout\(\)/);
  // Bemanning: säger att funktionen kommer, och har inget att trycka på utom vägen tillbaka.
  const bem = app.visa('bemanning');
  assert.match(bem, /<b>Bemanningen kommer<\/b>[\s\S]*Funktionen är inte byggd än\./);
  assert.deepEqual(onclick(bem), ["go('start')"]);
  assert.doesNotMatch(bem, /<input|<select|<textarea/);
});

test('meny: stilarna som håller sidan inom skärmen i en telefon', () => {
  const css = appHtml.slice(appHtml.indexOf('<style>'), appHtml.indexOf('</style>'));
  /* Översikt gick att dra i sidled i 320 punkter: kolumnen växte efter det bredaste kortet.
     Bredden går inte att mäta här, men reglerna som rättade det går att vakta. */
  assert.match(css, /@media\(max-width:860px\)\{[\s\S]{0,400}#app\{grid-template-columns:minmax\(0,1fr\)\}/);
  assert.match(css, /\.dam-grid\{grid-template-columns:minmax\(0,1fr\)\}/);
  assert.match(css, /#main \.adv-row\{grid-template-columns:minmax\(0,1fr\) /);
  assert.match(css, /\.tb-v\{[^}]*max-width:100%/);
  // Startmenyn fyller skärmen och rullar inte; raden längst ner göms när den är tom.
  assert.match(css, /\.st\{position:fixed;inset:0;/);
  assert.match(css, /#botnav:empty\{display:none\}/);
  // Meny-knappen syns bara där sidomenyn inte gör det.
  assert.match(css, /\.menyknapp\{display:none\}[\s\S]*@media\(max-width:860px\)\{\s*\.menyknapp\{display:inline-flex/);
});

test('meny: sidomenyn rullar fram vyn man går till, men hoppar inte när ny data kommer', () => {
  const app = medKlocka();
  app.kor('window.innerWidth=1280');
  app.visa('map');
  const nav = app.kor("document.getElementById('nav')");
  let lank = { top: 800, bottom: 834 };
  nav.scrollTop = 0;
  nav.getBoundingClientRect = () => ({ top: 80, bottom: 700 });
  nav.querySelector = () => ({ getBoundingClientRect: () => lank });
  // Min profil står sist och ligger nedanför kanten på en låg skärm.
  app.kor("go('profil')");
  assert.equal(nav.scrollTop, 142);
  // Menyn byggs om när ny data kommer: har man rullat själv ska den stå kvar.
  nav.scrollTop = 0;
  app.kor('buildNav()'); app.kor('applyLive')(liveVid(app.nu())); app.tick();
  assert.equal(nav.scrollTop, 0);
  // En vy ovanför kanten rullas ner, och en som redan syns rör ingenting.
  lank = { top: 20, bottom: 54 };
  app.kor("go('map')");
  assert.equal(nav.scrollTop, -68);
  lank = { top: 300, bottom: 334 };
  app.kor("go('dam')");
  assert.equal(nav.scrollTop, -68);
});

/* ============================================================
   ROLLERNA (9 december): inloggningsordningen, Sök behörighet, Admin,
   Min profil och volontärens läsläge. Kontraktet står i
   firebase/database.rules.json; regelproven skickar samma skrivningar mot
   de riktiga reglerna (test/regler.test.mjs, "appens egna skrivningar").
   ============================================================ */
const SV = { '.sv': 'timestamp' };
const kopia = x => JSON.parse(JSON.stringify(x));
const MEDL = { role: 'viewer', name: 'Prov Person', added: '2026-11-16' };
const ADMRAD = { role: 'admin', name: 'Prov Person', added: '2026-11-16' };
const radAtk = (roll, x) => Object.assign({ roll, namn: 'Prov Person', sedan: 1796700000000, via: 'google.com', av: 'uid-admin' }, x);
/* Någon har loggat in, och de tre ställena svarar i tur och ordning:
   mem = raden i /members, rad = /atkomst/{uid}, ans = /ansokan/{uid}.
   Utelämnad (undefined) = har inte svarat än; null = finns inte. */
function inloggad({ mem, rad, ans, via = 'google.com', uid = 'uid-prov', namn = 'Prov Person', epost = 'prov@example.com' } = {}, val) {
  const app = medKlocka(undefined, val), hordes = [], skrivet = [];
  app.ctx.atkomstInne = (pa, vem) => hordes.push(pa ? vem.roll : null);
  app.ctx.ansokanWrite = d => { skrivet.push(['ansokan', kopia(d)]); return Promise.resolve(); };
  app.ctx.kontaktWrite = d => { skrivet.push(['kontakt', kopia(d)]); return Promise.resolve(); };
  app.ctx.atkomstWrite = p => { skrivet.push(['atkomst', kopia(p)]); return Promise.resolve(); };
  app.ctx.profilJag = () => ({ namn, epost, via: 'Google' });
  app.kor('atkomstBorja')({ uid, namn, epost, via });
  app.kor('atkomstVia')(via);
  const sag = (kalla, v) => app.kor('atkomstIn')(kalla, v, 'prov@example,com');
  if (mem !== undefined) sag('mem', mem);
  if (rad !== undefined) sag('rad', rad);
  if (ans !== undefined) sag('ans', ans);
  return Object.assign(app, { hordes, skrivet, sag });
}
const somVolontar = val => inloggad({ mem: null, rad: radAtk('volontar') }, val);
const somMedlem = val => inloggad({ mem: MEDL }, val);
const somAdmin = val => inloggad({ mem: ADMRAD, uid: 'uid-admin' }, val);
// Notiser går att slå på i provet: webbläsaren kan, nyckeln finns och lovet är givet.
function medNotiser(app) {
  const gjort = [];
  Object.assign(app.ctx, { Notification: { permission: 'granted' }, PushManager: function () { }, notisNyckel: 'prov' });
  app.ctx.navigator.serviceWorker = { addEventListener() { } };
  app.ctx.notisGor = (vad, val) => { gjort.push(val === undefined ? [vad] : [vad, kopia(val)]); return Promise.resolve(); };
  return gjort;
}
// jsArg skriver ett uid som &quot;uid&quot; i sidan; här läses det som 'uid', så att mönstren går att läsa.
const ren = s => s.replace(/&quot;([^&"]*)&quot;/g, "'$1'").replace(/&#39;/g, "'");
const vaxlar = html => [...html.matchAll(/<div class="vx( av)?"><span>([^<]*)<\/span><button class="vx-k( pa)?" role="switch" aria-checked="(true|false)"[^>]*onclick="([^"]*)"( disabled)?>/g)]
  .map(m => ({ txt: m[2], pa: m[4] === 'true', kod: m[5].replace(/&#39;/g, "'"), last: !!m[6] }));

test('roller: medlemslistan gäller först, sedan åtkomstraden, sedan Sök behörighet', () => {
  // Dagens medlem: raden i /members räcker, utan att vänta på de andra svaren.
  let app = inloggad({ mem: MEDL });
  assert.equal(app.kor('atkomstLage()'), 'inne');
  assert.deepEqual([app.kor('roll'), app.kor('isAdmin'), app.kor('myKey'), app.synlig()], ['medlem', false, 'prov@example,com', true]);
  assert.deepEqual(app.hordes, ['medlem']);
  assert.equal(app.kor('current'), 'start', 'appen öppnas där den alltid gjort');
  // Administratören står i medlemslistan.
  app = inloggad({ mem: ADMRAD });
  assert.deepEqual([app.kor('roll'), app.kor('isAdmin')], ['admin', true]);
  // Medlemslistan går före en rad i /atkomst, vad den än säger.
  app = inloggad({ mem: MEDL, rad: radAtk('volontar') });
  assert.equal(app.kor('roll'), 'medlem');
  // Inte i medlemslistan: väntar på åtkomstraden, och visar inget under tiden.
  app = inloggad({ mem: null });
  assert.deepEqual([app.kor('atkomstLage()'), app.synlig(), app.kor('roll')], ['vanta', false, null]);
  assert.match(app.grind(), /Kontrollerar åtkomst/);
  app.sag('rad', radAtk('volontar'));
  assert.deepEqual([app.kor('atkomstLage()'), app.synlig(), app.kor('roll'), app.kor('isAdmin'), app.kor('myKey')], ['inne', true, 'volontar', false, '']);
  app = inloggad({ mem: null, rad: radAtk('medlem') });
  assert.deepEqual([app.kor('roll'), app.synlig()], ['medlem', true]);
  // En rad med en roll som inte finns släpper inte in någon, och ingen blir administratör den vägen.
  for (const roll of ['admin', 'Volontar', '', undefined, 7]) {
    app = inloggad({ mem: null, rad: radAtk(roll), ans: null });
    assert.deepEqual([app.kor('atkomstLage()'), app.synlig(), app.kor('isAdmin')], ['sok', false, false], String(roll));
  }
  // Varken medlem eller insläppt: Sök behörighet, eller väntesidan om ansökan redan finns.
  app = inloggad({ mem: null, rad: null });
  assert.equal(app.kor('atkomstLage()'), 'vanta');
  app.sag('ans', null);
  assert.deepEqual([app.kor('atkomstLage()'), app.kor('grind.lage'), app.synlig()], ['sok', 'sok', false]);
  assert.match(app.grind(), /Sök behörighet/);
  app = inloggad({ mem: null, rad: null, ans: { namn: 'Prov Person', vill: 'volontar', via: 'google.com', ts: 1 } });
  assert.deepEqual([app.kor('atkomstLage()'), app.kor('grind.lage'), app.synlig()], ['skickad', 'skickad', false]);
  assert.match(app.grind(), /Ansökan skickad/);
  assert.deepEqual(app.hordes, [], 'ingen data hämtas för den som inte är inne');
  // Svaren kan komma i vilken ordning som helst.
  app = inloggad({ ans: null, rad: radAtk('volontar') });
  assert.equal(app.kor('atkomstLage()'), 'vanta', 'medlemslistan har inte svarat');
  app.sag('mem', null);
  assert.equal(app.kor('roll'), 'volontar');
  // Utan inloggat konto tas inga svar emot.
  app = medKlocka();
  app.kor('atkomstIn')('mem', MEDL, 'x');
  assert.deepEqual([app.kor('atkomstLage()'), app.synlig()], ['vanta', false]);
  assert.deepEqual(utanNat(app.fel), []);
});

test('roller: godkänns ansökan öppnas appen av sig själv, och tas raden bort stängs den direkt', () => {
  const app = inloggad({ mem: null, rad: null, ans: { namn: 'Prov Person', vill: 'volontar', via: 'google.com', ts: 1 } });
  app.kor('applyLive')(liveVid(app.nu()));
  assert.equal(app.synlig(), false);
  // Administratören godkänner: raden kommer och ansökan försvinner, i en skrivning.
  app.sag('rad', radAtk('volontar')); app.sag('ans', null);
  assert.deepEqual([app.synlig(), app.kor('roll')], [true, 'volontar']);
  assert.match(app.main(), /id="st"/, 'startmenyn');
  // Rollen byts medan appen är öppen: rutan Pistmaskin byter innehåll utan omladdning.
  assert.match(app.main(), /avdGa\('pist'\)[\s\S]*Följ maskinen på kartan/);
  app.sag('rad', radAtk('medlem'));
  assert.equal(app.kor('roll'), 'medlem');
  assert.match(app.main(), /avdGa\('pist'\)[\s\S]*Mät snödjupet medan du kör/);
  assert.deepEqual(app.hordes, ['volontar', 'volontar', 'medlem']);
  // Raden tas bort: appen stängs, datan töms och sidan Sök behörighet visas.
  app.sag('rad', null);
  assert.deepEqual([app.synlig(), app.kor('roll'), app.kor('isAdmin'), app.kor('cannons.length'), app.kor('grind.lage')], [false, null, false, 0, 'sok']);
  assert.equal(app.hordes.at(-1), null);
  assert.equal(app.main(), '');
  // En medlem som tas bort ur medlemslistan hamnar på samma sida.
  const m = inloggad({ mem: MEDL, rad: null, ans: null });
  m.sag('mem', null);
  assert.deepEqual([m.synlig(), m.kor('roll'), m.kor('grind.lage')], [false, null, 'sok']);
  // En administratör som görs till vanlig medlem tappar Admin direkt.
  const a = somAdmin();
  a.visa('ansok');
  a.sag('mem', MEDL);
  assert.deepEqual([a.kor('isAdmin'), a.kor('roll'), a.kor('current'), a.kor('members'), a.kor('adm.ans')], [false, 'medlem', 'start', null, null]);
  // Utloggning: nästa som loggar in på telefonen ärver ingenting.
  a.kor('atkomstSlut()'); a.kor('clearApp()');
  assert.deepEqual([a.kor('atk.uid'), a.kor('roll'), a.synlig()], ['', null, false]);
  assert.deepEqual(utanNat(a.fel), []);
});

test('roller: varje roll ser sina rutor, och volontären bara följ-vyn i Pistmaskin och inget Admin', () => {
  const RUTOR = { sno: 'ruta:sno:Snösystem', pist: 'ruta:pist:Pistmaskin', plan: 'ruta:plan:Snöplanering', bem: 'ruta:bem:Bemanning', admin: 'liten:admin:Admin', profil: 'liten:profil:Min profil' };
  const ser = (app, ...k) => assert.deepEqual(rutorAv(app.visa('start')), k.map(x => RUTOR[x]));
  const vol = somVolontar(), med = somMedlem(), adm = somAdmin();
  for (const app of [vol, med, adm]) app.kor('applyLive')(liveVid(app.nu()));
  ser(vol, 'sno', 'pist', 'plan', 'bem', 'profil');
  ser(med, 'sno', 'pist', 'plan', 'bem', 'profil');
  ser(adm, 'sno', 'pist', 'plan', 'bem', 'admin', 'profil');
  // Sidomenyn (bred skärm) följer samma regel.
  const rubriker = app => sidoAv(app).filter(r => r.startsWith('# ') && r.length > 2);
  assert.deepEqual(rubriker(vol), ['# Snösystem', '# Snöplanering']);
  assert.deepEqual(rubriker(med), ['# Snösystem', '# Pistmaskin', '# Snöplanering']);
  assert.deepEqual(rubriker(adm), ['# Snösystem', '# Pistmaskin', '# Snöplanering', '# Admin']);
  assert.ok(sidoAv(vol).includes('folj:Följ pistmaskinen'), 'en rad utan rubrik i sidomenyn');
  assert.doesNotMatch(sidoAv(vol).join(' '), /panel:|pist:|efter:|pistinst:|rtk:|ansok:|atkomst:|members:|anslag:|maskin:/);
  // Volontären ser Snösystem med larmlistan och Snöplanering.
  for (const vy of ['map', 'overview', 'water', 'dam', 'advisor', 'cannons', 'lances', 'alarms', 'forecast', 'snodjup', 'sno3d', 'bemanning', 'profil']) {
    vol.visa(vy);
    assert.equal(vol.kor('current'), vy, vy);
  }
  // En väg in till Pistmaskin eller Admin leder till startmenyn: knapp, sparad startvy, adress.
  for (const vy of ['panel', 'pist', 'efter', 'pistinst', 'rtk', 'ansok', 'atkomst', 'members', 'anslag', 'maskin']) {
    vol.visa('overview'); vol.kor(`go('${vy}')`);
    assert.equal(vol.kor('current'), 'start', vy);
    // Rutan Pistmaskin leder till följ-vyn, aldrig till någon av de andra vyerna.
    vol.kor(`avdGa('${VY_AVD(vy)}')`);
    assert.equal(vol.kor('current'), VY_AVD(vy) === 'pist' ? 'folj' : 'start', vy + ' via rutan');
  }
  for (const v of ['pist', 'panel']) assert.equal(somVolontar({ lagrat: { snokollStart: v } }).kor('current'), 'start', v);
  assert.equal(somVolontar({ hash: '#admin' }).kor('current'), 'start');
  // Medlemmen når Pistmaskin men inte Admin. Gamla Pist (borta sedan 12 december) leder till förarpanelen.
  med.visa('pist'); assert.equal(med.kor('current'), 'panel');
  med.visa('efter'); assert.equal(med.kor('current'), 'efter');
  for (const vy of ['ansok', 'atkomst', 'members', 'anslag', 'maskin']) { med.kor(`go('${vy}')`); assert.equal(med.kor('current'), 'start', vy); }
  // Mätprov nås från Inställningar under Pistmaskin, inte från Översikt.
  assert.doesNotMatch(vol.visa('overview') + med.visa('overview'), /go\('rtk'\)/);
  assert.match(med.visa('pistinst'), /go\('rtk'\)/);
  // Rollen står i Min profil, med förklaringen bakom frågetecknet.
  assert.match(vol.visa('profil'), /<span>Roll<\/span><b>Volontär <button class="hj-knapp" onclick="hjalp\('roller'\)"/);
  assert.match(med.visa('profil'), /<span>Roll<\/span><b>Snögruppen </);
  assert.match(adm.visa('profil'), /<span>Roll<\/span><b>Administratör </);
  // Startvyn: volontären kan bara välja det hen når.
  assert.deepEqual([...vol.visa('profil').matchAll(/startSatt\('(\w+)'\)/g)].map(m => m[1]), ['start', 'map']);
  assert.deepEqual([...med.visa('profil').matchAll(/startSatt\('(\w+)'\)/g)].map(m => m[1]), ['start', 'map', 'panel']);
  for (const app of [vol, med, adm]) assert.deepEqual(utanNat(app.fel), []);
});
const VY_AVD = vy => ['ansok', 'atkomst', 'members', 'anslag', 'maskin'].includes(vy) ? 'admin' : 'pist';

test('roller: volontären ser driften men har inga skrivknappar', async () => {
  const fyll = app => {
    const nu = app.nu(), skrivet = [];
    app.ctx.dammMe = () => ({ uid: 'uid-prov', namn: 'Prov Person' });
    app.ctx.dammWrite = (...a) => { skrivet.push(['damm', ...a]); return Promise.resolve(); };
    app.ctx.kontrollWrite = (...a) => { skrivet.push(['kontroll', ...a]); return Promise.resolve(); };
    app.ctx.kvittera = id => { skrivet.push(['kvittera', id]); return Promise.resolve(); };
    app.ctx.pubSkriv = (...a) => { skrivet.push(['publikt', ...a]); return Promise.resolve(); };
    app.kor('applyLive')(liveVid(nu));
    // En egen rad i dammloggen, så att Ändra och Ta bort skulle ha visats.
    app.kor('applyDamm')({ kalib: { '-Oa': { cm: 120, ts: nu - 3600e3, uid: 'uid-prov', namn: 'Prov Person' } }, avlas: { '-Ob': { m3: 73478.4, ts: nu - 7200e3, typ: 'avl', uid: 'uid-prov', namn: 'Prov Person' } } });
    app.kor('applyLarmlage')({ k5: { typ: 'fel', titel: 'Kanon 5 står i fel', text: 'Vid brunn 5.', sedan: nu - 60000 } });
    return skrivet;
  };
  const vol = somVolontar(), med = somMedlem();
  const vSkrivet = fyll(vol), mSkrivet = fyll(med);
  assert.equal(vol.kor('farSkriva()'), false);
  assert.equal(med.kor('farSkriva()'), true);
  // Damm: nivån, loggen och räknaren finns, men inget att föra in, ändra eller ta bort.
  const SKRIV = /damCalib\(|mtSpara\(|dammTaBort\(|damEdit\(|mtEdit\(|calEdit\(|kalibTaBort\(|avlasTaBort\(/;
  const dammV = vol.visa('dam'), dammM = med.visa('dam');
  assert.match(dammM, SKRIV, 'medlemmen har knapparna (annars provar provet ingenting)');
  assert.doesNotMatch(dammV, SKRIV);
  assert.doesNotMatch(dammV, /<label>Mättes<\/label>|Mätarställning \(m³\)/);
  assert.match(dammM, /<label>Mättes<\/label>[\s\S]*Mätarställning \(m³\)/);
  assert.match(dammV, /Vattennivå|Dammen/);
  // Varje knapp volontären har i Damm är en som bara visar: ingen skriver.
  for (const kod of onclick(dammV)) assert.doesNotMatch(kod, /Spara|TaBort|Skriv|Calib|Write/i, kod);
  // Skrivvägarna säger nej också om någon når dem ändå.
  await assert.rejects(vol.kor("dammSkriv('kalib',null,{cm:1,ts:1})"), /ändrar ingenting/);
  await assert.rejects(vol.kor("kontrollSkriv(null,{h:1})"), /ändrar ingenting/);
  assert.equal(vol.kor("dammFarAndra({uid:'uid-prov'})"), false);
  assert.equal(med.kor("dammFarAndra({uid:'uid-prov'})"), true);
  // Larm: listan syns, men "Jag tar det" finns inte och gör inget.
  const larmV = ren(vol.visa('alarms')), larmM = ren(med.visa('alarms'));
  assert.match(larmV, /Kanon 5 står i fel/);
  assert.match(larmM, /ackOne\('push-k5'\)">Jag tar det</);
  assert.doesNotMatch(larmV, /Jag tar det<\/button>|ackOne\('push-k5'\)/);
  vol.kor("ackOne('push-k5')"); med.kor("ackOne('push-k5')");
  await Promise.resolve();
  // Anslagstavlan: inte ens ett konto som råkar stå bland dem som får mäta skriver som volontär.
  vol.kor('applyPistKonto')('pb100'); vol.kor('applyPistMaskiner')({ pb100: { namn: 'PistenBully 100', antenn: 3, dh: 0, dn: 0, de: 0, aktiv: true } });
  assert.equal(vol.kor('farAnsla()'), false);
  assert.deepEqual(vSkrivet, [], 'volontären har inte skrivit något');
  assert.deepEqual(mSkrivet, [['kvittera', 'k5']]);
  // Mätprov: vyn nås inte, och Spara är låst om den ändå ritas.
  assert.match(appKod, /onclick="rtkSpara\(\)"\$\{mat\.sparar\|\|r\.ror>MAT_ROR\|\|!farSkriva\(\)\?' disabled':''\}/);
  // Varje skrivning till damm och kontrollpunkter går genom de två vakterna.
  assert.equal((appKod.match(/window\.dammWrite\(/g) || []).length, 1);
  assert.equal((appKod.match(/window\.kontrollWrite\(/g) || []).length, 1);
  assert.match(appKod, /function dammSkriv\(l,id,data\)\{\s*if\(!farSkriva\(\)\)return Promise\.reject/);
  assert.match(appKod, /function kontrollSkriv\(id,data\)\{\s*if\(!farSkriva\(\)\)return Promise\.reject/);
  assert.deepEqual(utanNat(vol.fel), []);
});

test('roller: inloggningssidan har Google, och Facebook först när FACEBOOK_PA är sann', () => {
  assert.match(appKod, /\nconst FACEBOOK_PA=false;\r?\n/, 'avstängd tills Meta-appen finns');
  const av = medKlocka();
  av.kor("grindSatt('ut','')");
  assert.match(av.grind(), /<button class="btn btn-g" onclick="fbLogin\(\)">[\s\S]*Logga in med Google<\/button>/);
  assert.doesNotMatch(av.grind(), /Facebook|fbLoginFacebook/);
  assert.equal(av.kor('facebookPa()'), false);
  const pa = medKlocka(undefined, { byt: [['const FACEBOOK_PA=false;', 'const FACEBOOK_PA=true;']] });
  pa.kor("grindSatt('ut','')");
  assert.match(pa.grind(), /fbLogin\(\)[\s\S]*<button class="btn btn-fb" onclick="fbLoginFacebook\(\)">[\s\S]*Logga in med Facebook<\/button>/);
  assert.equal(pa.kor('facebookPa()'), true);
  // Ett meddelande från inloggningen visas, och felen i rött.
  av.kor("grindSatt('ut','Inget nät. Försök igen.',true)");
  assert.match(av.grind(), /<div class="login-msg err" role="status">Inget nät\. Försök igen\.<\/div>/);
  av.kor("grindSatt('vanta','')");
  assert.match(av.grind(), /Kontrollerar inloggningen/);
  // Kopplingen: bara namn och adress begärs, och utan FACEBOOK_PA gör funktionen ingenting.
  const fb = appHtml.slice(appHtml.indexOf('window.fbLoginFacebook = '), appHtml.indexOf('window.fbLogin = '));
  assert.match(fb, /if \(!fb \|\| !window\.facebookPa \|\| !window\.facebookPa\(\)\) return;/);
  assert.match(fb, /new fb\.authm\.FacebookAuthProvider\(\)/);
  assert.deepEqual([...fb.matchAll(/addScope\('([^']+)'\)/g)].map(m => m[1]), ['public_profile', 'email']);
  assert.equal((appHtml.match(/addScope\(/g) || []).length, 2);
  // Samma adress hos Google och Facebook slås aldrig ihop här: personen hänvisas till den inloggning som redan gäller.
  assert.match(appHtml, /auth\/account-exists-with-different-credential'\) return krockText\(krockVag\(e\)\);/);
  assert.doesNotMatch(appHtml, /linkWithCredential|linkWithPopup|fetchSignInMethodsForEmail/);
  // En diskret länk till integritetssidan, och den gamla knappen i sidan är borta.
  assert.match(appHtml, /<div id="grind">[\s\S]{0,200}<div class="tiny">[^\n]*<a href="integritet\.html">Om dina uppgifter<\/a>/);
  assert.doesNotMatch(appHtml, /id="btnLogin"|id="btnSwitch"|id="loginMsg"/);
});

test('facebook: knappen är avstängd, och ingen länk slår på den', () => {
  // Kristian valde 13 december e-post och lösenord i stället för Facebook. Provlänken ?prova=facebook är borta:
  // Facebook är inte påslaget i Firebase, så knappen skulle inte leda någonstans.
  for (const s of ['', '?prova=facebook', '?x=1&prova=facebook', '?demo', '?fb']) {
    const a = medKlocka(undefined, { search: s }); a.kor("grindSatt('ut','')");
    assert.doesNotMatch(a.grind(), /Facebook|fbLoginFacebook/, s);
    assert.equal(a.kor('facebookPa()'), false, s);
  }
  assert.doesNotMatch(appHtml, /FACEBOOK_PROV|prova=facebook/);
  // Knappen och funktionen frågar samma ställe, så att de inte kan gå isär.
  assert.match(appKod, /\(facebookPa\(\)\?`<button class="btn btn-fb"/);
  assert.doesNotMatch(appKod, /FACEBOOK_PA\?/);
});

/* Inloggningsskriptet är en modul som hämtar Firebase från nätet och körs
   inte i provens ram. Bitarna nedan klipps ur appens text och körs för sig,
   med det de behöver runt omkring. */
const inloggBit = (fran, till) => {
  const a = appHtml.indexOf(fran), b = appHtml.indexOf(till, a);
  assert.ok(a > 0 && b > a, 'biten finns: ' + fran);
  return appHtml.slice(a, b);
};

test('facebook: samma adress hos två inloggningar pekar på den som redan gäller, efter knappen man tryckte på', () => {
  const kod = inloggBit('function krockText(vag) {', '// Felen från inloggningen');
  const text = (vag, inapp, fbKnapp = false) => new Function('INAPP', 'fbVisas', kod + '\nreturn krockText;')(inapp, () => fbKnapp)(vag);
  // Tryckte på Facebook: kontot finns redan hos Google.
  assert.equal(text('facebook.com', false), 'Du har redan loggat in med Google med den adressen. Logga in med Google.');
  // Inifrån Messenger går rådet inte att följa där man står: säg var Google går.
  assert.equal(text('facebook.com', true), 'Du har redan loggat in med Google med den adressen. Logga in med Google. Google loggar inte in inifrån den här appen: öppna <b>snow.pettersson.app</b> i Safari eller Chrome.');
  // Tryckte på Google: adressen har redan ett konto som Google inte går i god för. Utan Facebook-knapp är det e-post och lösenord.
  for (const inapp of [false, true]) assert.equal(text('google.com', inapp), 'Den adressen har redan ett konto med e-post och lösenord. Logga in med e-post i stället.');
  assert.equal(text('google.com', false, true), 'Den adressen har redan ett konto med en annan inloggning. Logga in med e-post och lösenord, eller med Facebook.');
  // Går det inte att avgöra pekar beskedet inte ut någon av dem.
  for (const v of ['', 'password', undefined]) assert.doesNotMatch(text(v, false), /Google|Facebook/, String(v));

  // Vilken inloggning som försöktes: felets eget intyg först, annars knappen som trycktes.
  const vagKod = inloggBit('function krockVag(e) {', 'function krockText(vag) {');
  const vagar = (intyg, minne = {}) => new Function('fb', 'sessionStorage', vagKod + '\nreturn { krockVag, forsokVag, forsoktVag };')(
    { authm: { OAuthProvider: { credentialFromError: intyg } } },
    { getItem: k => k in minne ? minne[k] : null, setItem: (k, v) => { minne[k] = v; } });
  assert.equal(vagar(() => ({ providerId: 'facebook.com' })).krockVag({}), 'facebook.com');
  assert.equal(vagar(() => ({ providerId: 'google.com' })).krockVag({}), 'google.com');
  // Intyget går före knappen, om de skulle säga olika.
  let v = vagar(() => ({ providerId: 'google.com' })); v.forsokVag('facebook.com');
  assert.equal(v.krockVag({}), 'google.com');
  // Inget intyg, eller ett fel när det läses: knappen som trycktes.
  v = vagar(() => null); v.forsokVag('facebook.com');
  assert.equal(v.krockVag({}), 'facebook.com');
  v = vagar(() => { throw new Error('trasigt'); }); v.forsokVag('google.com');
  assert.equal(v.krockVag({}), 'google.com');
  // Efter en inloggning i samma flik är sidan omladdad: ordet finns kvar i flikens minne.
  const minne = {};
  vagar(() => null, minne).forsokVag('facebook.com');
  assert.deepEqual(minne, { snokollInloggVag: 'facebook.com' });
  assert.equal(vagar(() => null, minne).krockVag({}), 'facebook.com');
  // Ingenting känt, eller skräp i minnet: ingen väg, och då det neutrala beskedet.
  assert.equal(vagar(() => null).krockVag({}), '');
  assert.equal(vagar(() => null, { snokollInloggVag: '<b>x</b>' }).krockVag({}), '');
  // E-post och lösenord är också en väg som minns.
  v = vagar(() => null); v.forsokVag('password');
  assert.equal(v.krockVag({}), 'password');
  // Båda knapparna säger till vilken de är, innan inloggningen öppnas.
  assert.match(inloggBit('window.fbLoginFacebook = ', 'window.fbLogin = '), /forsokVag\('facebook\.com'\);/);
  assert.match(inloggBit('window.fbLogin = ', 'window.logout = '), /forsokVag\('google\.com'\);/);
  // Felet från en inloggning i samma flik går samma väg som det från ett fönster.
  assert.match(inloggBit('fb.authm.getRedirectResult(fb.auth)', 'const inappRad'), /: loginFel\(e\);/);
});

test('e-post: inifrån en annan app är rådet en upplysning, eftersom e-post och lösenord fungerar där', () => {
  const kod = inloggBit('const inappRad = ', '\n/* E-post och lösenord (13 december), för den som saknar');
  const lage = ({ inapp = false, knapp = false, bort = false, fel = '' }) =>
    new Function('fbVisas', 'INAPP', 'bortKlart', 'redirectErr', kod + '\nreturn { text: outHint(), rott: outFel() };')(() => knapp, inapp, bort, fel);
  // Vanlig webbläsare: inget råd alls.
  assert.deepEqual(lage({}), { text: '', rott: false });
  // Inifrån Messenger: Google går inte där, men e-post gör det. Inget fel.
  assert.deepEqual(lage({ inapp: true }), { rott: false,
    text: 'Du har öppnat sidan inifrån en annan app. Google loggar inte in här. Logga in med e-post, eller öppna <b>snow.pettersson.app</b> i Safari eller Chrome.' });
  assert.deepEqual(lage({ inapp: true, knapp: true }), { rott: false,
    text: 'Du har öppnat sidan inifrån en annan app. Google loggar inte in här. Logga in med e-post eller Facebook, eller öppna <b>snow.pettersson.app</b> i Safari eller Chrome.' });
  // Ett fel från inloggningen går före rådet och är rött.
  for (const inapp of [false, true]) assert.deepEqual(lage({ inapp, fel: 'Inget nät. Försök igen.' }), { text: 'Inget nät. Försök igen.', rott: true });
  // Beskedet efter att kontot tagits bort är aldrig rött.
  assert.deepEqual(lage({ inapp: true, bort: true, fel: 'x' }), { text: 'Dina uppgifter och ditt konto är borttagna.', rott: false });
  // Inloggningssidan ritas med just de två.
  assert.match(appHtml, /if \(!user\) \{ gate\('ut', outHint\(\), outFel\(\)\); bortKlart = false; return; \}/);
});

/* ---------- e-post och lösenord (13 december) ----------
   Fälten i formuläret finns inte i provens låtsassida (den har bara sidans
   fasta delar), så de läggs dit här. */
function medFalt(app, varden = {}) {
  const el = {}, forr = app.ctx.document.getElementById;
  for (const id of ['ep_namn', 'ep_epost', 'ep_losen', 'ep_msg', 'ep_knapp']) el[id] = { value: varden[id] || '', textContent: '', className: '', disabled: false, focus() { } };
  app.ctx.document.getElementById = id => (Object.hasOwn(el, id) ? el[id] : forr(id));
  return el;
}

test('e-post: inloggningssidan har knappen under Google, och formulären har rätt fält', () => {
  const app = medKlocka();
  app.kor("grindSatt('ut','')");
  assert.match(app.grind(), /fbLogin\(\)[\s\S]*<button class="btn btn-ghost" onclick="epVisa\('in'\)">Logga in med e-post<\/button>/);
  assert.doesNotMatch(app.grind(), /type="password"|ep_form/, 'formuläret är hopfällt från början');
  app.kor("epVisa('in')");
  let h = app.grind();
  assert.match(h, /fbLogin\(\)[\s\S]*<form class="sok" id="ep_form" onsubmit="return epSkicka\(event\)" novalidate>/, 'Google står kvar överst');
  assert.match(h, /<b>Logga in med e-post<\/b>[\s\S]*hjalp\('epost'\)/);
  assert.match(h, /<input id="ep_epost" type="email"[^>]*maxlength="120" autocomplete="username"/);
  assert.match(h, /<input id="ep_losen" type="password" maxlength="200" autocomplete="current-password">/);
  assert.doesNotMatch(h, /ep_namn/);
  assert.match(h, /<button class="btn btn-g" type="submit" id="ep_knapp">Logga in<\/button>/);
  assert.match(h, /epVisa\('ny'\)">Skapa konto<[\s\S]*epVisa\('glomt'\)">Glömt lösenordet<[\s\S]*epVisa\(''\)">Stäng</);
  app.kor("epVisa('ny')"); h = app.grind();
  assert.match(h, /<b>Skapa konto<\/b>[\s\S]*id="ep_namn"[\s\S]*id="ep_epost"[\s\S]*<span>\(minst 8 tecken\)<\/span>[\s\S]*<input id="ep_losen" type="password" maxlength="200" autocomplete="new-password">/);
  assert.match(h, /id="ep_knapp">Skapa konto<\/button>[\s\S]*epVisa\('in'\)">Jag har ett konto</);
  app.kor("epVisa('glomt')"); h = app.grind();
  assert.match(h, /<b>Nytt lösenord<\/b>[\s\S]*id="ep_epost"[\s\S]*id="ep_knapp">Skicka länken<\/button>/);
  assert.doesNotMatch(h, /ep_losen|ep_namn/);
  // Ett okänt läge fäller ihop formuläret, och Stäng gör detsamma.
  for (const l of ['skräp', '']) { app.kor("epVisa('in')"); app.kor('epVisa')(l); assert.doesNotMatch(app.grind(), /ep_form/, l); assert.equal(app.kor('ep.lage'), ''); }
  // Förklaringen ligger bakom frågetecknet, inte som text i sidan.
  const hj = app.varde('HJALP.epost');
  assert.equal(hj.t, 'Logga in med e-post');
  assert.match(hj.p.join(' '), /inte har ett Google-konto/);
  assert.match(hj.p.join(' '), /Lösenordet sparas hos Google[\s\S]*Ingen i snögruppen kan se det/);
  assert.match(hj.p.join(' '), /skräpposten/);
  // Lösenordsfältet får aldrig ett värde inskrivet i sidan, och lösenordet har ingen plats i det som sparas mellan ritningarna.
  assert.doesNotMatch(appKod, /id="ep_losen"[^>]*value=/);
  assert.deepEqual(Object.keys(app.varde('epTom()')).sort(), ['arbetar', 'epost', 'err', 'lage', 'msg', 'namn']);
  assert.deepEqual(utanNat(app.fel), []);
});

test('e-post: det som skickas till inloggningen, och lösenordet hamnar aldrig i sidan', async () => {
  const HEMLIGT = 'Rätt-häst-batteri-7';
  const sida = (lage, varden, svar = () => Promise.resolve({})) => {
    const app = medKlocka(), anrop = [];
    app.kor("grindSatt('ut','')"); app.kor('epVisa')(lage);
    const el = medFalt(app, varden);
    app.ctx.epostGor = (vad, d) => { anrop.push([vad, kopia(d)]); return svar(app); };
    return Object.assign(app, { anrop, el });
  };
  // Logga in: adressen putsas, lösenordet går orört.
  let app = sida('in', { ep_epost: '  Anna@Example.com ', ep_losen: ' ' + HEMLIGT + ' ' });
  await app.kor('epSkicka()');
  assert.deepEqual(app.anrop, [['in', { epost: 'Anna@Example.com', losen: ' ' + HEMLIGT + ' ' }]]);
  assert.deepEqual(app.varde('ep'), { lage: '', epost: '', namn: '', msg: '', err: false, arbetar: false }, 'efter inloggningen är formuläret tomt och hopfällt');
  // Inget skickas utan adress, med något som inte är en adress, eller utan lösenord.
  for (const [varden, sagt] of [[{ ep_losen: HEMLIGT }, /Skriv din e-postadress/], [{ ep_epost: 'anna', ep_losen: HEMLIGT }, /Skriv din e-postadress/],
    [{ ep_epost: 'anna@example', ep_losen: HEMLIGT }, /Skriv din e-postadress/], [{ ep_epost: 'anna @example.com', ep_losen: HEMLIGT }, /Skriv din e-postadress/],
    [{ ep_epost: 'a'.repeat(115) + '@example.com', ep_losen: HEMLIGT }, /Skriv din e-postadress/], [{ ep_epost: 'anna@example.com' }, /Skriv lösenordet/]]) {
    app = sida('in', varden);
    await app.kor('epSkicka()');
    assert.deepEqual(app.anrop, [], JSON.stringify(varden));
    assert.match(app.el.ep_msg.textContent, sagt);
    assert.equal(app.el.ep_msg.className, 'login-msg err');
    assert.equal(app.el.ep_knapp.disabled, false);
  }
  // Skapa konto: namn krävs, och lösenordet ska ha minst åtta tecken.
  app = sida('ny', { ep_epost: 'anna@example.com', ep_losen: HEMLIGT });
  await app.kor('epSkicka()');
  assert.deepEqual(app.anrop, []); assert.match(app.el.ep_msg.textContent, /Skriv ditt namn/);
  app = sida('ny', { ep_namn: 'Anna Andersson', ep_epost: 'anna@example.com', ep_losen: '1234567' });
  await app.kor('epSkicka()');
  assert.deepEqual(app.anrop, []); assert.match(app.el.ep_msg.textContent, /Lösenordet ska ha minst 8 tecken/);
  app = sida('ny', { ep_namn: '  ' + 'n'.repeat(120), ep_epost: 'anna@example.com', ep_losen: '12345678' });
  await app.kor('epSkicka()');
  assert.deepEqual(app.anrop, [['ny', { epost: 'anna@example.com', losen: '12345678', namn: 'n'.repeat(80) }]]);
  // Gick mejlet inte att skicka sägs det på sidan Bekräfta, som inloggningen då har bytt till.
  app = sida('ny', { ep_namn: 'Anna', ep_epost: 'anna@example.com', ep_losen: HEMLIGT }, a => { a.kor('atkomstBorja')({ uid: 'uid-ny', namn: '', epost: 'anna@example.com', via: 'password' }); a.kor("grindSatt('bekrafta','')"); return Promise.resolve({ mejl: false }); });
  await app.kor('epSkicka()');
  assert.match(app.grind(), /class="login-msg err" role="status">Kontot är skapat, men mejlet gick inte att skicka\. Tryck på Skicka mejlet igen\./);
  // Glömt lösenordet: bara adressen skickas, och beskedet är detsamma vare sig kontot finns eller inte.
  app = sida('glomt', { ep_epost: 'anna@example.com', ep_losen: HEMLIGT });
  await app.kor('epSkicka()');
  assert.deepEqual(app.anrop, [['glomt', { epost: 'anna@example.com' }]]);
  assert.equal(app.kor('ep.lage'), 'in');
  assert.match(app.grind(), /id="ep_epost"[^>]*value="anna@example\.com"[\s\S]*class="login-msg" role="status">Finns det ett konto med den adressen har vi skickat ett mejl/);
  // Felen. Fel adress och fel lösenord får samma besked, ord för ord.
  const fel = kod => () => Promise.reject(Object.assign(new Error('nej'), { code: kod }));
  const besked = [];
  for (const kod of ['auth/invalid-credential', 'auth/invalid-login-credentials', 'auth/wrong-password', 'auth/user-not-found']) {
    app = sida('in', { ep_epost: 'anna@example.com', ep_losen: HEMLIGT }, fel(kod));
    await app.kor('epSkicka()');
    besked.push(app.el.ep_msg.textContent);
    assert.equal(app.el.ep_msg.className, 'login-msg err');
    assert.equal(app.el.ep_knapp.disabled, false, 'knappen går att trycka på igen');
    assert.equal(app.kor('ep.lage'), 'in', 'formuläret står kvar');
    // Lösenordet står ingenstans: inte i det som sparas mellan ritningarna, och inte i sidan när den ritas om.
    app.kor('grindRita()');
    assert.ok(!JSON.stringify(app.varde('ep')).includes(HEMLIGT) && !app.grind().includes(HEMLIGT), kod);
    assert.match(app.grind(), /id="ep_epost"[^>]*value="anna@example\.com"/, 'adressen står kvar');
  }
  assert.equal(new Set(besked).size, 1);
  assert.match(besked[0], /^Adressen eller lösenordet stämmer inte\. Har du loggat in med Google förut ska du använda knappen Logga in med Google\.$/);
  for (const [kod, sagt] of [['auth/email-already-in-use', /Den adressen har redan ett konto\. Har du loggat in med Google förut[\s\S]*Glömt lösenordet/], ['auth/weak-password', /för enkelt/],
    ['auth/too-many-requests', /För många försök/], ['auth/network-request-failed', /Inget nät/], ['auth/operation-not-allowed', /inte påslagen/],
    ['auth/admin-restricted-operation', /inga nya konton/], ['auth/invalid-email', /ser inte ut som en e-postadress/], ['auth/nagot-nytt', /Det gick inte \(auth\/nagot-nytt\)/], [undefined, /^Det gick inte\. Försök igen om en stund\.$/]]) {
    app = sida('ny', { ep_namn: 'Anna', ep_epost: 'anna@example.com', ep_losen: HEMLIGT }, fel(kod));
    await app.kor('epSkicka()');
    assert.match(app.el.ep_msg.textContent, sagt, String(kod));
  }
  // Medan ett försök pågår skickas inget andra, och knappen är låst.
  // (Anropet görs innan funktionen väntar på något, så det syns direkt: provet väntar aldrig på ett försök som inte släppts.)
  const slapp = [];
  app = sida('in', { ep_epost: 'anna@example.com', ep_losen: HEMLIGT }, () => new Promise(r => { slapp.push(r); }));
  const forsta = app.kor('epSkicka()');
  assert.equal(app.el.ep_knapp.disabled, true); assert.equal(app.el.ep_msg.textContent, 'Loggar in …');
  const andra = app.kor('epSkicka()'); app.kor("epVisa('ny')");
  assert.equal(app.anrop.length, 1, 'ett tryck till skickar ingenting'); assert.equal(app.kor('ep.lage'), 'in', 'läget går inte att byta mitt i ett försök');
  slapp.forEach(r => r({})); await forsta; await andra;
  // Når sidan inte inloggningen (skriptet laddades inte) sägs det, utan fel i konsolen.
  app = sida('in', { ep_epost: 'anna@example.com', ep_losen: HEMLIGT }); delete app.ctx.epostGor;
  await app.kor('epSkicka()');
  assert.match(app.el.ep_msg.textContent, /Inloggningen är inte nådd/);
  assert.deepEqual(utanNat(app.fel), []);
});

test('e-post: sidan Bekräfta din e-postadress släpper inte vidare, och säger vad som hänt', async () => {
  const sida = (epost = 'ny@example.com') => {
    const app = medKlocka(), anrop = [];
    app.kor('atkomstBorja')({ uid: 'uid-ny', namn: 'Prov Person', epost, via: 'password' });
    app.kor("grindSatt('bekrafta','')");
    return Object.assign(app, { anrop, svara: f => { app.ctx.epostGor = vad => { anrop.push(vad); return f(app); }; } });
  };
  let app = sida();
  let h = app.grind();
  assert.match(h, /<b>Bekräfta din e-postadress<\/b>\s*<span>Vi har skickat ett mejl med en länk till <b>ny@example\.com<\/b><\/span>\s*<span>Tryck på länken i mejlet och kom sedan tillbaka hit\.<\/span>/);
  assert.match(h, /onclick="bekraftaKolla\(\)">Jag har tryckt på länken<[\s\S]*onclick="bekraftaSkicka\(\)">Skicka mejlet igen<[\s\S]*onclick="logout\(\)">Logga ut<[\s\S]*onclick="kontoBort\(\)">Ta bort mitt konto<[\s\S]*hjalp\('epost'\)/);
  // Ingen väg förbi: varken ansökan eller appen.
  assert.doesNotMatch(h, /sok_namn|ansokSkicka|Sök behörighet|fbLogin/);
  assert.equal(app.synlig(), false);
  assert.equal(app.kor('atkomstLage()'), 'vanta', 'inget av de tre ställena är frågat');
  // Adressen är kontots egen text: alltid genom esc().
  assert.match(sida('<b>x</b>@example.com').grind(), /länk till <b>&lt;b&gt;x&lt;\/b&gt;@example\.com<\/b>/);
  // Inte bekräftad än.
  app.svara(() => Promise.resolve({ klar: false }));
  await app.kor('bekraftaKolla()');
  assert.match(app.grind(), /class="login-msg err" role="status">Adressen är inte bekräftad än\. Tryck på länken i mejlet först\./);
  assert.doesNotMatch(app.grind(), / disabled/);
  // Skicka igen.
  app.svara(() => Promise.resolve({}));
  await app.kor('bekraftaSkicka()');
  assert.match(app.grind(), /class="login-msg" role="status">Mejlet är skickat igen\./);
  app.svara(() => Promise.reject(Object.assign(new Error('nej'), { code: 'auth/too-many-requests' })));
  await app.kor('bekraftaSkicka()');
  assert.match(app.grind(), /class="login-msg err" role="status">För många försök\./);
  assert.deepEqual(app.anrop, ['kolla', 'skicka', 'skicka']);
  // Medan frågan pågår är knapparna låsta, och ett tryck till gör ingenting.
  const slapp = [];
  app.svara(() => new Promise(r => { slapp.push(r); }));
  const forsta = app.kor('bekraftaKolla()');
  assert.equal((app.grind().match(/ disabled/g) || []).length, 2);
  const andra = app.kor('bekraftaSkicka()');
  assert.equal(app.anrop.length, 4, 'ett tryck till frågar ingenting');
  slapp.forEach(r => r({ klar: false })); await forsta; await andra;
  // Bekräftad: inloggningen byter sida själv, och då rörs ingenting här efteråt.
  app = sida();
  app.svara(a => { a.kor('atkomstBorja')({ uid: 'uid-ny', namn: 'Prov Person', epost: 'ny@example.com', via: 'password' }); return Promise.resolve({ klar: true }); });
  await app.kor('bekraftaKolla()');
  assert.equal(app.kor('grind.lage'), 'vanta'); assert.equal(app.kor('atk.msg'), ''); assert.equal(app.kor('atk.arbetar'), false);
  // Därifrån går det som för alla andra: ingen rad, ingen ansökan = Sök behörighet, och ansökan bär vägen "password".
  const skrivet = [];
  app.ctx.ansokanWrite = d => { skrivet.push(kopia(d)); return Promise.resolve(); };
  app.kor('atkomstVia')('password');
  for (const k of ['mem', 'rad', 'ans']) app.kor('atkomstIn')(k, null, 'ny@example,com');
  assert.equal(app.kor('grind.lage'), 'sok');
  await app.kor('ansokSkicka()');
  assert.deepEqual(skrivet, [{ namn: 'Prov Person', vill: 'volontar', via: 'password', ts: SV, epost: 'ny@example.com' }]);
  // Sidan hör till inloggningen i besöksräkningen, och knapparna fungerar bara på den.
  assert.match(appKod, /\['ut','bekrafta','sok','skickad'\]\.includes\(grind\.lage\)\?'login':''/);
  app = sida(); app.svara(() => Promise.resolve({})); app.kor("grindSatt('ut','')");
  await app.kor('bekraftaSkicka()');
  assert.deepEqual(app.anrop, []);
  assert.deepEqual(utanNat(app.fel), []);
});

test('e-post: administratören ser vägen, och att adressen är bekräftad', () => {
  const app = somAdmin();
  app.kor('applyLive')(liveVid(app.nu()));
  app.kor('applyAdm')('ans', { 'uid-l': { namn: 'Prov Lösen', vill: 'volontar', via: 'password', epost: 'prov.losen@example.com', ts: 1796700000000 },
    'uid-g': { namn: 'Prov Google', vill: 'volontar', via: 'google.com', epost: 'prov.google@example.com', ts: 1796700000001 } });
  app.kor('applyAdm')('atk', { 'uid-m': radAtk('medlem', { namn: 'Prov Medlem', via: 'password' }) });
  app.kor('applyAdm')('kon', {});
  const h = ren(app.visa('ansok'));
  assert.match(h, /Prov Lösen[\s\S]*?· E-post och lösenord ·[\s\S]*?Bekräftad adress: prov\.losen@example\.com/);
  assert.match(h, /Prov Google[\s\S]*?· Google ·[\s\S]*?Uppgiven adress: prov\.google@example\.com/);
  assert.match(ren(app.visa('atkomst')), /Prov Medlem[\s\S]*?E-post och lösenord · sedan/);
});

test('e-post: kopplingen till Firebase skapar kontot, skickar mejlet och förnyar intyget i rätt ordning', async () => {
  const kod = inloggBit('const obekraftad = ', '/* Länken i mejlet öppnas');
  const medKod = code => Object.assign(new Error(code), { code });
  function koppling({ user = null, fel = {} } = {}) {
    const gjort = [], window = {};
    const authm = {
      signInWithEmailAndPassword: async (a, e, l) => { gjort.push(['in', e, l]); if (fel.in) throw fel.in; },
      createUserWithEmailAndPassword: async (a, e, l) => { gjort.push(['ny', e, l]); if (fel.ny) throw fel.ny; return { user: { uid: 'uid-ny' } }; },
      updateProfile: async (u, d) => { gjort.push(['namn', u.uid, d]); if (fel.namn) throw fel.namn; },
      sendEmailVerification: async (u, s) => { gjort.push(['mejl', u.uid, s]); if (fel.mejl && (s || !fel.baraMedAdress)) throw fel.mejl; },
      sendPasswordResetEmail: async (a, e, s) => { gjort.push(['glomt', e, s]); if (fel.glomt && (s || !fel.baraMedAdress)) throw fel.glomt; }
    };
    const fb = { auth: { currentUser: user }, authm };
    const obekraftad = new Function('fb', 'window', 'location', 'forsokVag', 'borja', kod + '\nreturn obekraftad;')(
      fb, window, { origin: 'https://snow.pettersson.app' }, v => gjort.push(['vag', v]), u => gjort.push(['borja', u.uid]));
    return { gor: window.epostGor, gjort, fb, obekraftad };
  }
  const TILLBAKA = { url: 'https://snow.pettersson.app/' };
  // Vem som ska bekräfta: bara ett lösenordskonto vars adress inte är bekräftad.
  const { obekraftad } = koppling();
  const konto = (vagar, bekr) => ({ emailVerified: bekr, providerData: vagar.map(providerId => providerId && { providerId }) });
  assert.equal(obekraftad(konto(['password'], false)), true);
  assert.equal(obekraftad(konto(['password'], true)), false);
  assert.equal(obekraftad(konto(['google.com'], false)), false);
  assert.equal(obekraftad(konto(['facebook.com'], false)), false, 'Facebook lämnar aldrig en bekräftad adress, och ska inte fastna här');
  assert.equal(obekraftad(konto([null, 'password'], false)), true);
  assert.equal(obekraftad(konto(['google.com', 'password'], true)), false);
  assert.equal(obekraftad(null), false); assert.equal(obekraftad({}), false);
  // Logga in.
  let k = koppling();
  assert.deepEqual(await k.gor('in', { epost: 'a@example.com', losen: 'hemligt12' }), {});
  assert.deepEqual(k.gjort, [['vag', 'password'], ['in', 'a@example.com', 'hemligt12']]);
  k = koppling({ fel: { in: medKod('auth/invalid-credential') } });
  await assert.rejects(k.gor('in', { epost: 'a@example.com', losen: 'x' }), { code: 'auth/invalid-credential' });
  // Skapa konto: kontot, namnet, och mejlet med vägen tillbaka till sidan man står på.
  k = koppling();
  assert.deepEqual(await k.gor('ny', { epost: 'a@example.com', losen: 'hemligt12', namn: 'Anna Andersson' }), { mejl: true });
  assert.deepEqual(k.gjort, [['vag', 'password'], ['ny', 'a@example.com', 'hemligt12'], ['namn', 'uid-ny', { displayName: 'Anna Andersson' }], ['mejl', 'uid-ny', TILLBAKA]]);
  // Finns adressen redan skapas inget, och inget mejl går.
  k = koppling({ fel: { ny: medKod('auth/email-already-in-use') } });
  await assert.rejects(k.gor('ny', { epost: 'a@example.com', losen: 'hemligt12', namn: 'A' }), { code: 'auth/email-already-in-use' });
  assert.deepEqual(k.gjort.map(g => g[0]), ['vag', 'ny']);
  // Kontot finns: går namnet eller mejlet snett kastas inget, men det sägs att mejlet inte gick.
  k = koppling({ fel: { namn: medKod('auth/network-request-failed'), mejl: medKod('auth/too-many-requests') } });
  assert.deepEqual(await k.gor('ny', { epost: 'a@example.com', losen: 'hemligt12', namn: 'A' }), { mejl: false });
  // Godtas inte adressen tillbaka skickas mejlet utan den.
  k = koppling({ fel: { mejl: medKod('auth/unauthorized-continue-uri'), baraMedAdress: true } });
  assert.deepEqual(await k.gor('ny', { epost: 'a@example.com', losen: 'hemligt12', namn: 'A' }), { mejl: true });
  assert.deepEqual(k.gjort.filter(g => g[0] === 'mejl'), [['mejl', 'uid-ny', TILLBAKA], ['mejl', 'uid-ny', undefined]]);
  // Glömt lösenordet: ett okänt konto ger samma svar som ett känt. Andra fel kastas.
  k = koppling();
  assert.deepEqual(await k.gor('glomt', { epost: 'a@example.com' }), {});
  assert.deepEqual(k.gjort, [['glomt', 'a@example.com', TILLBAKA]]);
  assert.deepEqual(await koppling({ fel: { glomt: medKod('auth/user-not-found') } }).gor('glomt', { epost: 'a@example.com' }), {});
  await assert.rejects(koppling({ fel: { glomt: medKod('auth/too-many-requests') } }).gor('glomt', { epost: 'a@example.com' }), { code: 'auth/too-many-requests' });
  // Har jag tryckt på länken? Kontot läses om, och först när adressen är bekräftad förnyas intyget och åtkomsten frågas.
  const anv = bekraftasVidOmlasning => {
    const g = [], u = { uid: 'uid-ny', emailVerified: false, providerData: [{ providerId: 'password' }],
      reload: async () => { g.push('omlast'); u.emailVerified = bekraftasVidOmlasning; }, getIdToken: async tvinga => { g.push(['intyg', tvinga]); } };
    return { u, g };
  };
  let a = anv(false); k = koppling({ user: a.u });
  assert.deepEqual(await k.gor('kolla'), { klar: false });
  assert.deepEqual([a.g, k.gjort], [['omlast'], []], 'inte bekräftad: inget intyg, ingen fråga om åtkomst');
  a = anv(true); k = koppling({ user: a.u });
  { const g = a.g, gjort = k.gjort; a.u.getIdToken = async tvinga => { g.push(['intyg', tvinga]); gjort.push(['intyg']); }; }
  assert.deepEqual(await k.gor('kolla'), { klar: true });
  assert.deepEqual(a.g, ['omlast', ['intyg', true]], 'intyget tvingas fram på nytt: det gamla säger fortfarande nej');
  assert.deepEqual(k.gjort, [['intyg'], ['borja', 'uid-ny']], 'åtkomsten frågas först efter det nya intyget');
  // Skicka igen, och det som kräver att någon är inloggad.
  a = anv(false); k = koppling({ user: a.u });
  assert.deepEqual(await k.gor('skicka'), {});
  assert.deepEqual(k.gjort, [['mejl', 'uid-ny', TILLBAKA]]);
  for (const vad of ['skicka', 'kolla']) await assert.rejects(koppling().gor(vad));
  await assert.rejects(koppling({ user: anv(false).u }).gor('annat'), /Okänt/);

  // Den obekräftade stannar på sidan Bekräfta innan något av de tre ställena frågas.
  const b = inloggBit('function borja(user) {', 'if (fb) fb.authm.onAuthStateChanged');
  assert.match(b, /if \(obekraftad\(user\)\) \{ lage = 'bekrafta'; window\.grindSatt\('bekrafta', ''\); return; \}/);
  assert.ok(b.indexOf('if (obekraftad(user))') > b.indexOf('window.atkomstBorja(') && b.indexOf('if (obekraftad(user))') < b.indexOf('onValue'));
  // Mejlen skrivs på svenska, och ingen inloggning med bara en länk i mejlet används.
  assert.match(appHtml, /fb\.auth\.languageCode = 'sv';/);
  assert.doesNotMatch(appHtml, /sendSignInLinkToEmail|signInWithEmailLink|isSignInWithEmailLink/);

  // När man kommer tillbaka till sidan ser den efter själv, men bara på sidan Bekräfta och högst var tredje sekund.
  const sjalvKod = inloggBit('let bekrKollad = 0;', "document.addEventListener('visibilitychange', bekrSjalv);");
  let nu = 1e6, antal = 0, synlig = 'visible', obekr = true;
  const sjalv = new Function('fb', 'document', 'obekraftad', 'window', 'Date', sjalvKod + '\nreturn bekrSjalv;')(
    { auth: { currentUser: {} } }, { get visibilityState() { return synlig; } }, () => obekr, { epostGor: vad => { antal++; assert.equal(vad, 'kolla'); return Promise.resolve({}); } }, { now: () => nu });
  sjalv(); sjalv(); assert.equal(antal, 1, 'två gånger i rad frågar en gång');
  nu += 3001; sjalv(); assert.equal(antal, 2);
  nu += 3001; synlig = 'hidden'; sjalv(); assert.equal(antal, 2, 'inte när sidan är gömd');
  synlig = 'visible'; obekr = false; sjalv(); assert.equal(antal, 2, 'inte för den som redan är bekräftad eller inte inloggad');
  assert.match(appHtml, /document\.addEventListener\('visibilitychange', bekrSjalv\);\s*window\.addEventListener\('focus', bekrSjalv\);/);
});

test('roller: ansökan har precis kontraktets fält, och går att ta tillbaka', async () => {
  const sokande = x => inloggad(Object.assign({ mem: null, rad: null, ans: null, uid: 'uid-sokg' }, x));
  let app = sokande();
  let html = app.grind();
  assert.match(html, /Inloggad som <b>Prov Person<\/b>\. Du har inte behörighet än\./);
  assert.match(html, /<input id="sok_namn" type="text" maxlength="80" autocomplete="name" value="Prov Person"/);
  assert.match(html, /<button class="on" onclick="sokVill\('volontar'\)">Volontär<\/button><button class="" onclick="sokVill\('medlem'\)">Medlem i snögruppen<\/button>/);
  assert.match(html, /<input id="sok_text" type="text" maxlength="240"/);
  assert.match(html, /onclick="logout\(\)">Logga ut</);
  assert.match(html, /hjalp\('sok'\)/);
  // Det som skickas: namn, vill, via och serverns klocka, och adressen eftersom kontot har en.
  await app.kor('ansokSkicka()');
  assert.deepEqual(app.skrivet, [['ansokan', { namn: 'Prov Person', vill: 'volontar', via: 'google.com', ts: SV, epost: 'prov@example.com' }]]);
  assert.equal(app.kor('grind.lage'), 'skickad');
  assert.match(app.grind(), /Ansökan skickad[\s\S]*Du sökte som volontär\./);
  // Som medlem, med en rad text, via Facebook och utan adress (Facebook lämnar inte alltid någon).
  app = sokande({ via: 'facebook.com', epost: '' });
  app.kor("sokVill('medlem')");
  app.kor("atk.form.namn='  Prov  Person  '; atk.form.text='  Kör pistmaskin sedan 2019.  '");
  await app.kor('ansokSkicka()');
  assert.deepEqual(app.skrivet, [['ansokan', { namn: 'Prov  Person', vill: 'medlem', via: 'facebook.com', ts: SV, text: 'Kör pistmaskin sedan 2019.' }]]);
  assert.match(app.grind(), /Du sökte som medlem i snögruppen\./);
  // Längderna hålls inom reglernas: 80 och 240 tecken.
  app = sokande();
  app.kor("atk.form.namn='n'.repeat(200); atk.form.text='t'.repeat(999); atk.form.vill='admin'");
  await app.kor('ansokSkicka()');
  const d = app.skrivet[0][1];
  assert.deepEqual([d.namn.length, d.text.length, d.vill, Object.keys(d).sort()], [80, 240, 'volontar', ['epost', 'namn', 'text', 'ts', 'via', 'vill']]);
  // Utan namn skickas inget.
  app = sokande();
  app.kor("atk.form.namn='   '");
  await app.kor('ansokSkicka()');
  assert.deepEqual(app.skrivet, []);
  assert.match(app.grind(), /class="login-msg err" role="status">Skriv ditt namn/);
  // "via" ska vara vägen kontot loggat in med. Går den inte att se skickas inget (reglerna hade sagt nej).
  for (const via of ['', 'anonymous', 'apple.com']) {
    app = sokande({ via });
    await app.kor('ansokSkicka()');
    assert.deepEqual(app.skrivet, [], via);
    assert.match(app.grind(), /Det gick inte att se hur du är inloggad/);
  }
  // Säger databasen nej står formuläret kvar med det man skrivit.
  app = sokande();
  app.ctx.ansokanWrite = () => Promise.reject(Object.assign(new Error('nej'), { code: 'PERMISSION_DENIED' }));
  app.kor("atk.form.text='Hej'");
  await app.kor('ansokSkicka()');
  assert.equal(app.kor('grind.lage'), 'sok');
  assert.match(app.grind(), /Ansökan gick inte att skicka[\s\S]*PERMISSION_DENIED/);
  assert.match(app.grind(), /id="sok_text"[^>]*value="Hej"/);
  // Ta tillbaka: två tryck, och sedan är sidan Sök behörighet tillbaka.
  app = sokande({ ans: { namn: 'Prov Person', vill: 'volontar', via: 'google.com', ts: 1 } });
  assert.match(app.grind(), /onclick="ansokTillbaka\(\)">Ta tillbaka ansökan</);
  await app.kor('ansokTillbaka()');
  assert.deepEqual(app.skrivet, [], 'första trycket frågar bara');
  assert.match(app.grind(), /Tryck igen för att ta tillbaka/);
  await app.kor('ansokTillbaka()');
  assert.deepEqual(app.skrivet, [['ansokan', null]]);
  assert.equal(app.kor('grind.lage'), 'sok');
  assert.match(app.grind(), /Ansökan är tillbakatagen\./);
  // Väntesidan har utloggning och en väg att ta bort kontot (Min profil nås inte därifrån).
  app = sokande({ ans: { namn: 'Prov Person', vill: 'volontar', via: 'google.com', ts: 1 } });
  assert.match(app.grind(), /onclick="logout\(\)">Logga ut<[\s\S]*onclick="kontoBort\(\)">Ta bort mitt konto</);
  assert.deepEqual(utanNat(app.fel), []);
});

test('roller: text från den som söker kan inte bli kod, varken på väntesidan eller hos administratören', () => {
  const ELAK = '<img src=x onerror=alert(1)>"\'</b>';
  // Kontots eget namn och adress på sidan Sök behörighet.
  const sok = inloggad({ mem: null, rad: null, ans: null, namn: ELAK, epost: ELAK });
  sok.kor('atk.form.text=' + JSON.stringify(ELAK));
  sok.kor('grindRita()');
  for (const html of [sok.grind(), (sok.sag('ans', { namn: ELAK, vill: ELAK, via: ELAK, ts: 1 }), sok.grind())]) {
    assert.doesNotMatch(html, /<img|onerror=alert\(1\)>"'/);
    assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
    for (const kod of onclick(html)) assert.deepEqual(korOnclick(kod, ['logout', 'ansokSkicka', 'ansokTillbaka', 'sokVill', 'kontoBort', 'hjalp', 'demoSom']).intrang, [], kod);
  }
  // Hos administratören: namn, text och adress är den sökandes ord, och nyckeln kan vara vad som helst.
  const adm = somAdmin();
  adm.kor('applyAdm')('ans', {
    'uid-a': { namn: ELAK, vill: 'volontar', via: 'facebook.com', text: ELAK, epost: ELAK, ts: 1796700000000 },
    "x');alert(1);('": { namn: 'Nyckeln är elak', vill: 'medlem', via: 'google.com', ts: 1 },
    'uid-b': { namn: 'Prov Två', vill: ELAK, via: ELAK, ts: ELAK }
  });
  adm.kor('applyAdm')('atk', { 'uid-c': radAtk(ELAK, { namn: ELAK, via: ELAK, sedan: ELAK }), "y');alert(2);('": radAtk('volontar') });
  adm.kor('applyAdm')('kon', { 'uid-c': { tel: 'javascript:alert(1)', ts: 1 }, 'uid-d': { tel: '070-174 06 05"><img src=x>', ts: 1 }, 'uid-e': { tel: '+46 (70) 174-06-05', ts: 1 } });
  for (const vy of ['ansok', 'atkomst']) {
    const html = adm.visa(vy);
    assert.doesNotMatch(html, /<img|alert\(1\);|alert\(2\);|javascript:/, vy);
    assert.doesNotMatch(html, /Nyckeln är elak/, 'en nyckel som inte är ett uid visas inte');
    for (const kod of onclick(html)) assert.deepEqual(korOnclick(kod, ['go', 'hjalp', 'ansGodkann', 'ansAvsla', 'atkRoll', 'atkBort', 'konBort']).intrang, [], kod);
  }
  assert.match(adm.visa('ansok'), /Uppgiven adress: &lt;img src=x onerror=alert\(1\)&gt;/);
  // Numret blir bara en länk att ringa när det är ett nummer, och bara siffror hamnar i länken.
  assert.deepEqual([...adm.visa('atkomst').matchAll(/href="([^"]*)"/g)].map(m => m[1]), ['tel:+46701740605']);
  // uid:t går genom jsArg i varje onclick (inte esc inom citattecken).
  assert.equal((appKod.match(/, id=jsArg\(u\)[;,]/g) || []).length, 2, 'Ansökningar och Åtkomst');
  for (const f of ['ansGodkann', 'ansAvsla', 'atkRoll', 'atkBort', 'konBort']) assert.match(appKod, new RegExp("'" + f + "\\('\\+(id|jsArg\\(u\\))\\+"), f);
  assert.deepEqual(utanNat(adm.fel), []);
});

test('roller: Admin godkänner, avslår, byter roll och tar bort, med de skrivningar kontraktet anger', async () => {
  const app = somAdmin();
  app.kor('applyLive')(liveVid(app.nu()));
  const ANS = () => ({
    'uid-ett': { namn: 'Prov Ett', vill: 'volontar', via: 'facebook.com', text: 'Hjälper gärna till.', ts: 1796700000000 },
    'uid-tva': { namn: 'Prov Två', vill: 'medlem', via: 'google.com', epost: 'prov.tva@example.com', ts: 1796600000000 }
  });
  app.kor('applyAdm')('ans', ANS());
  app.kor('applyAdm')('atk', { 'uid-tre': radAtk('volontar', { namn: 'Prov Tre' }), 'uid-fyra': radAtk('medlem', { namn: 'Prov Fyra' }) });
  app.kor('applyAdm')('kon', { 'uid-fyra': { tel: '070-174 06 05', ts: 1796700000000 }, 'uid-admin': { tel: '070-174 06 06', ts: 1796700000000 } });
  // Admin öppnas i Ansökningar, som står först i raden, med antalet som väntar.
  app.visa('start'); app.kor("avdGa('admin')");
  assert.equal(app.kor('current'), 'ansok');
  assert.deepEqual(radAv(app), ['*ansok:Ansökan', 'atkomst:Åtkomst', 'members:Medlemmar', 'anslag:Anslag', 'maskin:Maskinen', 'bas:Basen', 'besok:Besök']);
  assert.match(app.kor("document.getElementById('botnav').innerHTML"), /go\('ansok'\)">[\s\S]*?<span>Ansökan<\/span><span class="badge">2<\/span>/);
  assert.match(app.visa('start'), /avdGa\('admin'\)">[\s\S]*?<span>Admin<\/span><span id="st_ansok" class="badge">2<\/span>/);
  let html = ren(app.visa('ansok'));
  // Äldst först, med vad personen vill, hur hen loggat in, texten och adressen som "uppgiven".
  assert.match(html, /Prov Två[\s\S]*Vill vara med som <b>medlem<\/b> · Google[\s\S]*Uppgiven adress: prov\.tva@example\.com[\s\S]*Prov Ett[\s\S]*Vill vara med som <b>volontär<\/b> · Facebook[\s\S]*<div class="adm-text">Hjälper gärna till\.<\/div>/);
  // Knappen för det personen sökt som är framhävd.
  assert.match(html, /<button class="linkbtn" [^>]*onclick="ansGodkann\('uid-tva','volontar'\)">Godkänn som volontär<\/button><button class="linkbtn fram" [^>]*onclick="ansGodkann\('uid-tva','medlem'\)">Godkänn som medlem<\/button>/);
  assert.match(html, /<button class="linkbtn fram" [^>]*onclick="ansGodkann\('uid-ett','volontar'\)">/);
  // Godkänn: raden i /atkomst och ansökan bort, i EN skrivning. "av" är administratörens eget uid.
  await app.kor("ansGodkann('uid-ett','volontar')");
  assert.deepEqual(app.skrivet, [['atkomst', { 'atkomst/uid-ett': { roll: 'volontar', namn: 'Prov Ett', sedan: SV, via: 'facebook.com', av: 'uid-admin' }, 'ansokan/uid-ett': null }]]);
  assert.match(ren(app.main()), /class="adm-sagt" role="status">Prov Ett är insläppt som volontär\. Det gäller direkt\./);
  // Administratören väljer rollen, inte den som söker.
  app.skrivet.length = 0;
  await app.kor("ansGodkann('uid-tva','volontar')");
  assert.deepEqual(app.skrivet[0][1]['atkomst/uid-tva'], { roll: 'volontar', namn: 'Prov Två', sedan: SV, via: 'google.com', av: 'uid-admin' });
  assert.deepEqual(Object.keys(app.skrivet[0][1]).sort(), ['ansokan/uid-tva', 'atkomst/uid-tva']);
  // Ingen kan göras till administratör härifrån, och en ansökan som inte finns godkänns inte.
  app.skrivet.length = 0;
  for (const kod of ["ansGodkann('uid-tva','admin')", "ansGodkann('uid-tva')", "ansGodkann('finns-inte','medlem')", "ansGodkann('__proto__','medlem')", "atkRoll('uid-tre','admin')"]) await app.kor(kod);
  assert.deepEqual(app.skrivet, []);
  // En ansökan utan namn eller med okänd inloggningsväg går inte att godkänna (reglerna hade sagt nej).
  app.kor('applyAdm')('ans', { 'uid-fem': { namn: '  ', vill: 'volontar', via: 'google.com', ts: 1 }, 'uid-sex': { namn: 'Prov Sex', vill: 'volontar', via: 'anonymous', ts: 1 } });
  await app.kor("ansGodkann('uid-fem','volontar')"); await app.kor("ansGodkann('uid-sex','volontar')");
  assert.deepEqual(app.skrivet, []);
  assert.match(ren(app.main()), /class="adm-sagt fel"[^>]*>Ansökan går inte att godkänna/);
  // Avslå: två tryck, och bara ansökan tas bort.
  app.kor('applyAdm')('ans', ANS());
  await app.kor("ansAvsla('uid-ett')");
  assert.deepEqual(app.skrivet, []);
  assert.match(ren(app.main()), /onclick="ansAvsla\('uid-ett'\)">Tryck igen för att avslå</);
  assert.match(ren(app.main()), /onclick="ansAvsla\('uid-tva'\)">Avslå</, 'bara den tryckta raden är laddad');
  await app.kor("ansAvsla('uid-ett')");
  assert.deepEqual(app.skrivet, [['atkomst', { 'ansokan/uid-ett': null }]]);
  // Åtkomst: listan med roll, väg och nummer.
  app.skrivet.length = 0;
  html = ren(app.visa('atkomst'));
  assert.match(html, /Prov Fyra <span class="chip s-run"><span class="d"><\/span>Medlem<\/span>[\s\S]*<a class="adm-tel" href="tel:0701740605">070-174 06 05<\/a>[\s\S]*Prov Tre <span class="chip s-standby"><span class="d"><\/span>Volontär<\/span>/);
  // Byt roll: två tryck, och bara rollen skrivs.
  await app.kor("atkRoll('uid-tre','medlem')");
  assert.deepEqual(app.skrivet, []);
  await app.kor("atkRoll('uid-tre','medlem')");
  assert.deepEqual(app.skrivet, [['atkomst', { 'atkomst/uid-tre/roll': 'medlem' }]]);
  // Ta bort: två tryck, och numret tas bort i samma skrivning.
  app.skrivet.length = 0;
  await app.kor("atkBort('uid-fyra')");
  assert.deepEqual(app.skrivet, []);
  assert.match(ren(app.main()), /onclick="atkBort\('uid-fyra'\)">Tryck igen för att ta bort</);
  await app.kor("atkBort('uid-fyra')");
  assert.deepEqual(app.skrivet, [['atkomst', { 'atkomst/uid-fyra': null, 'kontakt/uid-fyra': null }]]);
  // Nummer från konton utan rad i listan (medlemslistans folk) visas utan namn och går att ta bort.
  app.skrivet.length = 0;
  assert.match(html, /Nummer från andra konton[\s\S]*id="admkon"[\s\S]*070-174 06 06[\s\S]*Ditt eget nummer/);
  await app.kor("konBort('uid-admin')"); await app.kor("konBort('uid-admin')");
  assert.deepEqual(app.skrivet, [['atkomst', { 'kontakt/uid-admin': null }]]);
  // Säger databasen nej står det, och inget ser gjort ut.
  app.ctx.atkomstWrite = () => Promise.reject(Object.assign(new Error('nej'), { code: 'PERMISSION_DENIED' }));
  await app.kor("ansGodkann('uid-tva','medlem')");
  assert.match(ren(app.main()), /class="adm-sagt fel"[^>]*>Databasen sa nej[\s\S]*PERMISSION_DENIED/);
  // Beskedet följer inte med till nästa vy.
  app.kor("go('members')"); app.kor("go('atkomst')");
  assert.doesNotMatch(ren(app.main()), /adm-sagt/);
  // Listan som inte gått att läsa ser inte tom ut.
  app.kor('applyAdm')('ans', null, true);
  assert.match(app.visa('ansok'), /Listan går inte att läsa just nu\./);
  assert.doesNotMatch(ren(app.main()), /Inga ansökningar väntar/);
  app.kor('applyAdm')('ans', null);
  assert.match(app.visa('ansok'), /Inga ansökningar väntar\./);
  assert.deepEqual(utanNat(app.fel), []);
});

test('roller: bara administratören når ansökningarna, och #admin öppnar dem', async () => {
  // Medlemmen och volontären: listorna tas inte emot, och funktionerna gör ingenting.
  for (const app of [somMedlem(), somVolontar()]) {
    app.kor('applyAdm')('ans', { 'uid-ett': { namn: 'Prov Ett', vill: 'volontar', via: 'google.com', ts: 1 } });
    app.kor('applyAdm')('atk', { 'uid-tre': radAtk('volontar') });
    assert.deepEqual([app.kor('adm.ans'), app.kor('adm.atk'), app.kor('ansAntal()')], [null, null, 0]);
    app.kor("adm.ans={'uid-ett':{namn:'Prov Ett',vill:'volontar',via:'google.com',ts:1}}; adm.atk={'uid-tre':{roll:'volontar',namn:'Prov Tre'}}; adm.kon={'uid-tre':{tel:'070-174 06 05'}}");
    for (const kod of ["ansGodkann('uid-ett','volontar')", "ansAvsla('uid-ett')", "ansAvsla('uid-ett')", "atkRoll('uid-tre','medlem')", "atkRoll('uid-tre','medlem')", "atkBort('uid-tre')", "atkBort('uid-tre')", "konBort('uid-tre')", "konBort('uid-tre')"]) await app.kor(kod);
    assert.deepEqual(app.skrivet, []);
    assert.equal(app.kor('ansAntal()'), 0, 'siffran räknas bara för administratören');
    assert.doesNotMatch(app.visa('start'), /class="badge">1</);
  }
  // En notis om en ansökan öppnar appen på #admin: administratören hamnar i Ansökningar.
  const adm = somAdmin({ hash: '#admin' });
  assert.equal(adm.kor('current'), 'ansok');
  assert.match(adm.main(), /<h1>Ansökningar<\/h1>|Ansökningar/);
  // En påminnelse om en stängning utan öppningstid öppnar appen på #anslag: anslagstavlan, med stängningarna.
  assert.equal(somAdmin({ hash: '#anslag' }).kor('current'), 'anslag');
  assert.equal(inloggad({ mem: MEDL }, { hash: '#anslag' }).kor('current'), 'start');
  assert.equal(somVolontar({ hash: '#anslag' }).kor('current'), 'start');
  // Den som inte är administratör hamnar på startmenyn, och blir inte flyttad om rollen ändras senare.
  const med = inloggad({ mem: MEDL }, { hash: '#admin' });
  assert.equal(med.kor('current'), 'start');
  med.visa('dam'); med.sag('mem', ADMRAD);
  assert.equal(med.kor('current'), 'dam');
  // Kopplingen: adresserna som går att skriva den vägen är bara de tre grenarna, och "av" kan inte förfalskas härifrån.
  assert.match(appHtml, /const ok = new RegExp\('\^\(atkomst\/' \+ UID_RE \+ '\(\/roll\)\?\|ansokan\/' \+ UID_RE \+ '\|kontakt\/' \+ UID_RE \+ '\)\$'\);/);
  assert.match(appHtml, /if \(!k\.length \|\| !k\.every\(p => ok\.test\(p\)\)\) return Promise\.reject\(new Error\('Ogiltig adress'\)\);\s*return fb\.dbm\.update\(fb\.dbm\.ref\(fb\.db\), paths\);/);
  // Bara administratören lyssnar på listorna.
  assert.match(appHtml, /if \(adm && !stopAdm\.length\) stopAdm = \[\['ansokan', 'ans'\], \['atkomst', 'atk'\], \['kontakt', 'kon'\]\]/);
});

test('roller: mobilnumret är önskat men inget krav, det egna, och går att ta bort', async () => {
  const app = somVolontar();
  app.kor('applyKontakt')(null);
  let html = app.visa('profil');
  // Korten står mellan "Du" och "Den här telefonen".
  assert.deepEqual([...html.matchAll(/<div class="card[^"]*"(?: style="[^"]*")? id="(\w+)"/g)].map(m => m[1]), ['profildu', 'profiltel', 'profilnotis', 'profiluppg', 'piststart', 'profilom']);
  assert.match(html, /id="profiltel">[\s\S]*Mobilnummer <button class="hj-knapp" onclick="hjalp\('mobil'\)"[\s\S]*<label for="pf_tel">Fyll gärna i ditt nummer, så att vi kan nå dig om ett pass\. Bara du och administratörerna ser det\.<\/label>/);
  // Rutan bakom frågetecknet (Kristian, 14 december: numret behövs för bemanningen). Den säger varför,
  // att det inte är ett krav, och vilka som ser det: bara personen själv och administratörerna, som reglerna säger.
  const ruta = app.kor("hjalpHTML('mobil')");
  assert.match(ruta, /Vi vill gärna ha ditt nummer\. Det används för att kunna nå dig om ett pass: om någon saknas, om planerna ändras eller om något händer vid anläggningen\./);
  assert.match(ruta, /Det är inget krav, och du fyller bara i ditt eget\. Appen fungerar lika bra utan\./);
  assert.match(ruta, /Bara du och administratörerna ser det\./);
  assert.doesNotMatch(ruta + html, /frivillig/i);
  // Det som inte är ett nummer sparas inte.
  for (const fel of ['', 'ring mig', '12345', '070-174 06 05 hemma', '<img src=x>', '0'.repeat(21)]) {
    app.kor('telForm.tel=' + JSON.stringify(fel));
    await app.kor('telSpara()');
    assert.deepEqual(app.skrivet, [], fel);
    assert.match(app.main(), /class="mt-msg fel">Skriv numret med siffror/);
    assert.doesNotMatch(app.main(), /<img/);
  }
  // Ett nummer: hela posten med serverns klocka, som reglerna kräver.
  app.kor("telForm.tel='  +46 70 174 06 05 '");
  await app.kor('telSpara()');
  assert.deepEqual(app.skrivet, [['kontakt', { tel: '+46 70 174 06 05', ts: SV }]]);
  html = app.main();
  assert.match(html, /<span>Ditt nummer<\/span><b>\+46 70 174 06 05<\/b>/);
  assert.match(html, /<button class="linkbtn" style="flex:0 0 auto" onclick="telBort\(\)">Ta bort mitt nummer<\/button>/, 'knappen heter som integritetssidan säger');
  // Numret som kommer från databasen visas som text.
  app.kor('applyKontakt')({ tel: '<img src=x onerror=alert(1)>', ts: 1 });
  assert.doesNotMatch(app.visa('profil'), /<img/);
  // Ta bort mitt nummer.
  app.skrivet.length = 0;
  await app.kor('telBort()');
  assert.deepEqual(app.skrivet, [['kontakt', null]]);
  assert.match(app.main(), /Numret är borttaget\.[\s\S]*|id="pf_tel"/);
  assert.match(app.main(), /id="pf_tel"/);
  // Säger databasen nej står numret inte som sparat.
  app.ctx.kontaktWrite = () => Promise.reject(Object.assign(new Error('nej'), { code: 'PERMISSION_DENIED' }));
  app.kor("telForm.tel='070-174 06 05'");
  await app.kor('telSpara()');
  assert.match(app.main(), /Numret gick inte att spara/);
  assert.doesNotMatch(app.main(), /Ditt nummer/);
  // Numret står aldrig i en notis, under /publikt eller i filen: bara exempelnumret ur den serie som aldrig delas ut.
  const nummer = [...appHtml.matchAll(/(?:\+46|0)7[0-9](?:[ -]?[0-9]){7}/g)].map(m => m[0]);
  assert.ok(nummer.length > 0);
  for (const n of nummer) assert.match(n.replace(/[^0-9+]/g, '').replace(/^\+46/, '0'), /^07017406(0[5-9]|[1-9][0-9])$/, n);
  assert.deepEqual(utanNat(app.fel), []);
});

test('roller: notisvalen visar rollens förval, och larm:false skrivs aldrig som förval', async () => {
  // Telefonen har notiser på, och inget val är gjort: reglaget visar det molnfunktionen gör.
  const lage = app => { const gjort = medNotiser(app); app.kor('applyNotis')(true, { token: 't'.repeat(30), ts: 1 }); return gjort; };
  const vol = somVolontar(), med = somMedlem(), adm = somAdmin();
  const gV = lage(vol), gM = lage(med), gA = lage(adm);
  const larm = app => vaxlar(app.visa('profil')).find(v => v.txt === 'Systemlarm');
  assert.deepEqual([larm(med).pa, larm(adm).pa, larm(vol).pa], [true, true, false], 'på för medlem och administratör, av för volontär');
  assert.deepEqual([larm(med).last, larm(vol).last], [false, false], 'volontären ser reglaget och kan slå på det');
  assert.deepEqual(vaxlar(vol.main()).map(v => v.txt), ['Notiser på den här telefonen', 'Systemlarm', 'Pistmaskinen', 'Bemanning']);
  assert.match(vol.main(), /id="profilnotis">[\s\S]*Notiser <button class="hj-knapp" onclick="hjalp\('notisval'\)"/);
  // Att öppna profilen, eller få telefonens rad från databasen, skriver ingenting.
  assert.deepEqual([gV, gM, gA], [[], [], []]);
  // Ett gjort val gäller före rollens förval, åt båda hållen.
  med.kor('applyNotis')(true, { token: 't'.repeat(30), ts: 1, larm: false });
  vol.kor('applyNotis')(true, { token: 't'.repeat(30), ts: 1, larm: true });
  assert.deepEqual([larm(med).pa, larm(vol).pa], [false, true]);
  assert.deepEqual([med.kor('larmPa()'), vol.kor('larmPa()')], [false, true]);
  // Valet skrivs när personen själv trycker, och bara det valet.
  med.kor('applyNotis')(true, { token: 't'.repeat(30), ts: 1 });
  assert.equal(larm(med).kod, "notisVal('larm',false)");
  await med.kor(larm(med).kod);
  assert.deepEqual(gM, [['val', { larm: false }]]);
  vol.kor('applyNotis')(true, { token: 't'.repeat(30), ts: 1 });
  assert.equal(larm(vol).kod, "notisVal('larm',true)");
  await vol.kor(larm(vol).kod);
  assert.deepEqual(gV, [['val', { larm: true }]]);
  // Bemanning: av tills man själv väljer det.
  const bem = vaxlar(vol.visa('profil')).find(v => v.txt === 'Bemanning');
  assert.deepEqual([bem.pa, bem.kod], [false, "notisVal('bem',true)"]);
  gV.length = 0;
  await vol.kor(bem.kod);
  assert.deepEqual(gV, [['val', { bem: true }]]);
  await vol.kor("notisVal('token','x')"); await vol.kor("notisVal('prov',true)");
  assert.deepEqual(gV, [['val', { bem: true }]], 'bara de tre valen finns');
  // Pistmaskinen: på för alla roller tills man själv stänger av den, och förvalet skrivs aldrig.
  for (const [app, gjort] of [[med, gM], [vol, gV], [adm, gA]]) {
    app.kor('applyNotis')(true, { token: 't'.repeat(30), ts: 1 }); gjort.length = 0;
    const pist = () => vaxlar(app.visa('profil')).find(v => v.txt === 'Pistmaskinen');
    assert.deepEqual([pist().pa, pist().last, pist().kod], [true, false, "notisVal('pist',false)"]);
    assert.deepEqual(gjort, []);
    await app.kor(pist().kod);
    assert.deepEqual(gjort, [['val', { pist: false }]]);
    app.kor('applyNotis')(true, { token: 't'.repeat(30), ts: 1, pist: false });
    assert.deepEqual([pist().pa, pist().kod], [false, "notisVal('pist',true)"]);
    app.kor('applyNotis')(true, { token: 't'.repeat(30), ts: 1 }); gjort.length = 0;
  }
  // Slå på notiserna: en medlem får adressen sparad utan något val (förvalet gäller), också volontären.
  for (const [app, gjort] of [[med, gM], [vol, gV]]) {
    gjort.length = 0;
    app.kor('applyNotis')(false, null);
    const v = vaxlar(app.visa('profil'));
    assert.deepEqual(v.map(x => [x.pa, x.last]), [[false, false], [false, true], [false, true], [false, true]], 'valen är låsta utan notiser');
    assert.equal(v[0].kod, "notisKlick('pa')");
    await app.kor(v[0].kod);
    assert.deepEqual(gjort, [['pa']]);
  }
  // Larmkortet: "Slå på larmen" är ett uttryckligt val för volontären, men inte för medlemmen.
  const knapp = app => (/onclick="([^"]*)">Slå på larmen</.exec(app.visa('alarms')) || [])[1].replace(/&#39;/g, "'");
  med.kor('applyNotis')(false, null); vol.kor('applyNotis')(false, null);
  assert.equal(knapp(med), "notisKlick('pa')");
  assert.equal(knapp(vol), "notisKlick('pa',{larm:true})");
  // Notiser på men systemlarmen av: kortet säger Avstängda, och knappen slår på just larmen.
  vol.kor('applyNotis')(true, { token: 't'.repeat(30), ts: 1 });
  assert.match(vol.visa('alarms'), /Avstängda<\/span>/);
  assert.equal(knapp(vol), "notisVal('larm',true)");
  med.kor('applyNotis')(true, { token: 't'.repeat(30), ts: 1 });
  assert.match(med.visa('alarms'), /Påslagna<\/span>/);
  // Ingenstans i filen skrivs larm:false av sig självt.
  assert.doesNotMatch(appHtml, /larm:\s*false|larm=false|\{larm:!1/);
  // Kopplingen: adressen sparas med update, så att valen står kvar när den förnyas.
  const spara = appHtml.slice(appHtml.indexOf('async function notisSpara(val)'), appHtml.indexOf('window.notisGor = '));
  assert.match(spara, /await fb\.dbm\.update\(notisRef\(\), Object\.assign\(\{ token, ts: Date\.now\(\), namn: [^}]*\}, notisValAv\(val\)\)\);/);
  assert.doesNotMatch(spara, /fb\.dbm\.set\(/);
  assert.match(appHtml, /for \(const k of \['larm', 'bem', 'pist'\]\) if \(v && typeof v\[k\] === 'boolean'\) ut\[k\] = v\[k\];/);
  assert.match(appHtml, /if \(token !== v\.token \|\| Date\.now\(\) - \(v\.ts \|\| 0\) > 7 \* 864e5\) return notisSpara\(\);/, 'förnyelsen skickar inga val');
  for (const app of [vol, med, adm]) assert.deepEqual(utanNat(app.fel), []);
});

test('roller: "Ta bort mina uppgifter och mitt konto" gör det integritetssidan lovar', async () => {
  const med = (app, svar = () => Promise.resolve('klart')) => { const anrop = []; app.ctx.kontoTaBort = (...a) => { anrop.push(a); return svar(); }; return anrop; };
  const vol = somVolontar(), a1 = med(vol);
  let html = vol.visa('profil');
  assert.match(html, /id="profiluppg">[\s\S]*<a class="linkbtn" href="integritet\.html" target="_blank" rel="noopener">Om dina uppgifter<\/a>\s*<button class="linkbtn" onclick="kontoBort\(\)">Ta bort mina uppgifter och mitt konto<\/button>/);
  // Två tryck: det första frågar, och säger att det inte går att ångra.
  await vol.kor('kontoBort()');
  assert.deepEqual(a1, []);
  assert.match(vol.main(), /onclick="kontoBort\(\)">Tryck igen: allt tas bort och går inte att ångra</);
  assert.doesNotMatch(vol.main(), /medlemslista/);
  await vol.kor('kontoBort()');
  assert.equal(a1.length, 1);
  // Den som står i medlemslistan får veta att raden där tar en administratör bort.
  const m = somMedlem(), a2 = med(m);
  m.visa('profil');
  await m.kor('kontoBort()');
  assert.match(m.main(), /Du står på snögruppens medlemslista\. Raden där tar en administratör bort/);
  await m.kor('kontoBort()');
  assert.deepEqual(a2, [[true]]);
  // Inloggningen är för gammal: ingenting tas bort, och det sägs.
  const g = somVolontar(), a3 = med(g, () => Promise.resolve('gammal'));
  g.visa('profil');
  await g.kor('kontoBort()'); await g.kor('kontoBort()');
  assert.equal(a3.length, 1);
  assert.match(g.main(), /class="mt-msg fel">För att ta bort kontot behöver du ha loggat in alldeles nyss[\s\S]*Ingenting är borttaget än\./);
  // Går det snett står det, med adressen att skriva till.
  const f = somVolontar();
  med(f, () => Promise.reject(Object.assign(new Error('nej'), { code: 'auth/network-request-failed' })));
  f.visa('profil');
  await f.kor('kontoBort()'); await f.kor('kontoBort()');
  assert.match(f.main(), /Allt gick inte att ta bort\. Försök igen, eller skriv till info@pettersson\.app\. \(auth\/network-request-failed\)/);
  // Från väntesidan (den som aldrig släppts in når inte Min profil).
  const s = inloggad({ mem: null, rad: null, ans: { namn: 'Prov Person', vill: 'volontar', via: 'google.com', ts: 1 } }), a4 = med(s);
  await s.kor('kontoBort()');
  assert.deepEqual(a4, []);
  assert.match(s.grind(), /class="sok-lank arm" onclick="kontoBort\(\)">Tryck igen: kontot tas bort och går inte att ångra</);
  await s.kor('kontoBort()');
  assert.deepEqual(a4, [[false]]);
  // Kopplingen: först kollas att inloggningen är färsk, sedan de fyra grenarna i en skrivning, sist kontot.
  const kod = appHtml.slice(appHtml.indexOf('window.kontoTaBort = '), appHtml.indexOf('function stopListening()'));
  assert.match(kod, /if \(!\(Date\.now\(\) - Date\.parse\(intyg\.authTime\) < NYSS_MS\)\) return 'gammal';/);
  assert.match(kod, /for \(const gren of \['notis', 'kontakt', 'ansokan', 'atkomst'\]\) bort\[gren \+ '\/' \+ u\.uid\] = null;\s*await fb\.dbm\.update\(fb\.dbm\.ref\(fb\.db\), bort\);/);
  const ordning = ["return 'gammal'", 'await fb.dbm.update(', 'await u.delete()'].map(t => kod.indexOf(t));
  assert.ok(ordning.every(i => i > 0) && ordning[0] < ordning[1] && ordning[1] < ordning[2], 'kollen före skrivningen, kontot sist');
  assert.doesNotMatch(kod, /members/, 'medlemslistan rörs aldrig härifrån');
  // Integritetssidan säger samma sak, med samma namn på knapparna.
  const integritet = fs.readFileSync(new URL('../app/integritet.html', import.meta.url), 'utf8');
  for (const knapp of ['Ta bort mitt nummer', 'Ta bort mina uppgifter och mitt konto']) {
    assert.ok(integritet.includes(knapp), knapp + ' saknas i integritetssidan');
    assert.ok(appKod.includes('>' + knapp + '<') || appKod.includes("'" + knapp + "'"), knapp + ' saknas i appen');
  }
  assert.match(integritet, /loggat in alldeles nyss|logga in igen/i, 'sidan säger att borttagningen kan kräva en ny inloggning');
  for (const app of [vol, m, g, f, s]) assert.deepEqual(utanNat(app.fel), []);
});

test('roller: ?demo visar appen som volontär, väntesidan och Admin utan att röra något riktigt', async () => {
  const demo = (vem, x) => { const app = medKlocka(undefined, Object.assign({ search: vem ? '?demo=' + vem : '?demo' }, x)), anrop = [];
    for (const f of ['ansokanWrite', 'kontaktWrite', 'atkomstWrite', 'kontoTaBort', 'notisGor', 'dammWrite', 'kontrollWrite', 'kvittera', 'memberWrite']) app.ctx[f] = (...a) => { anrop.push([f, ...a]); return Promise.resolve(); };
    return Object.assign(app, { anrop }); };
  // Utan val: som förut, en medlem utan Admin.
  let app = demo();
  assert.deepEqual([app.kor('roll'), app.kor('isAdmin'), rutorAv(app.visa('start')).length], ['medlem', false, 5]);
  // Som volontär.
  app = demo('volontar');
  assert.deepEqual([app.kor('roll'), app.kor('farSkriva()')], ['volontar', false]);
  assert.deepEqual(rutorAv(app.visa('start')).map(r => r.split(':')[1]), ['sno', 'pist', 'plan', 'bem', 'profil']);
  assert.match(app.main(), /EXEMPELDATA/);
  assert.doesNotMatch(app.visa('dam'), /damCalib\(|mtSpara\(/);
  assert.match(app.visa('profil'), /<span>Roll i exemplet<\/span><b>Volontär /);
  // Raden under namnet i sidomenyn säger exemplets roll, också när kontot självt är administratör.
  const rader = [];
  app.ctx.atkomstInne = (pa, vem) => rader.push(pa && vem.rollNamn);
  app.kor('atkomstBorja')({ uid: 'uid-prov', namn: 'Prov Person', epost: 'prov@example.com', via: 'google.com' });
  app.kor('atkomstIn')('mem', ADMRAD, 'prov@example,com');
  assert.deepEqual([rader.at(-1), app.kor('roll'), app.kor('isAdmin')], ['Volontär · exempel', 'volontar', false]);
  const riktig = inloggad({ mem: ADMRAD }), riktiga = [];
  riktig.ctx.atkomstInne = (pa, vem) => riktiga.push(pa && vem.rollNamn);
  riktig.sag('mem', ADMRAD);
  assert.equal(riktiga.at(-1), 'Administratör');
  // Rollen byts i Min profil, bara i exemplet.
  assert.match(app.main(), /id="demosom"[\s\S]*<button class="" onclick="demoSom\('medlem'\)">Medlem<\/button><button class="on" onclick="demoSom\('volontar'\)">Volontär<\/button><button class="" onclick="demoSom\('admin'\)">Administratör<\/button>[\s\S]*onclick="demoSom\('sok'\)">Visa sidan Sök behörighet</);
  app.kor("demoSom('admin')");
  assert.deepEqual([app.kor('roll'), app.kor('isAdmin')], ['admin', true]);
  app.kor("demoSom('finnsinte')"); app.kor("demoSom('__proto__')");
  assert.equal(app.kor('roll'), 'admin');
  // Som administratör: påhittade ansökningar och åtkomster, med namn som inte kan tas för riktiga.
  app = demo('admin');
  let html = app.visa('ansok') + app.visa('atkomst') + app.visa('members');
  const namn = [...html.matchAll(/<div class="a-title">([^<]+)/g)].map(m => m[1].trim()).filter(Boolean);
  assert.ok(namn.length >= 4, 'listorna är fyllda');
  for (const n of namn) assert.match(n, /^(Exempel (Ett|Två|Tre|Fyra|Fem|Sex)|070-174 06 0[5-9])$/, n);
  html = html.replace(/placeholder="[^"]*"/g, '').replace(/<div class="note"[^>]*>[^\n]*<\/div>/g, '');   // formulärens och förklaringens exempeltext är ingen uppgift
  for (const adress of [...html.matchAll(/[A-Za-z0-9._,-]+@[A-Za-z0-9.,-]+/g)].map(m => m[0])) assert.match(adress, /@example[.,]com$/, adress);
  // Knapparna fungerar i exemplet, men ingenting skickas.
  app.visa('ansok');
  await app.kor("ansGodkann('exempel-uid-1','volontar')");
  assert.deepEqual([app.kor("!!adm.ans['exempel-uid-1']"), app.kor("adm.atk['exempel-uid-1'].roll")], [false, 'volontar']);
  assert.match(app.main(), /Bara i exemplet: ingenting sparas i \?demo\./);
  await app.kor("atkBort('exempel-uid-4')"); await app.kor("atkBort('exempel-uid-4')");
  assert.deepEqual([app.kor("!!adm.atk['exempel-uid-4']"), app.kor("!!adm.kon['exempel-uid-4']")], [false, false]);
  app.visa('profil');
  app.kor("telForm.tel='070-174 06 05'"); await app.kor('telSpara()'); await app.kor('telBort()');
  await app.kor("notisKlick('pa')"); await app.kor("notisVal('larm',false)");
  await app.kor('kontoBort()'); await app.kor('kontoBort()');
  assert.match(app.main(), /I \?demo tas ingenting bort\./);
  assert.deepEqual(app.anrop, [], 'ingenting har lämnat telefonen');
  // Förvalen per roll går att se i exemplet.
  const v = demo('volontar'); v.visa('profil'); await v.kor("notisKlick('pa')");
  const md = demo(); md.visa('profil'); await md.kor("notisKlick('pa')");
  const larm = a => vaxlar(a.main()).find(x => x.txt === 'Systemlarm').pa;
  assert.deepEqual([larm(v), larm(md)], [false, true]);
  // Väntesidan: ?demo=sok öppnar sidan Sök behörighet, märkt som exempel.
  app = demo('sok');
  app.kor('showApp()');
  assert.deepEqual([app.synlig(), app.kor('grind.lage')], [false, 'sok']);
  assert.match(app.grind(), /EXEMPELDATA · inget skickas[\s\S]*Inloggad som <b>Exempel Sökande<\/b>[\s\S]*Sök behörighet[\s\S]*onclick="demoSom\('medlem'\)">Tillbaka till exemplet</);
  assert.doesNotMatch(app.grind(), /logout\(\)|kontoBort\(\)/);
  await app.kor('ansokSkicka()');
  assert.equal(app.kor('grind.lage'), 'skickad');
  assert.match(app.grind(), /EXEMPELDATA[\s\S]*Ansökan skickad/);
  await app.kor('ansokTillbaka()'); await app.kor('ansokTillbaka()');
  assert.equal(app.kor('grind.lage'), 'sok');
  app.kor("demoSom('medlem')");
  assert.deepEqual([app.synlig(), app.kor('roll')], [true, 'medlem']);
  app.kor('showApp()');
  assert.equal(app.synlig(), true, 'väntesidan visas en gång, inte varje gång appen ritas');
  assert.deepEqual(app.anrop, []);
  // Den riktiga inloggningens roll används aldrig i exemplet.
  app = demo('volontar');
  app.kor('atkomstBorja')({ uid: 'uid-admin', namn: 'Prov Person', epost: 'prov@example.com', via: 'google.com' });
  app.kor('atkomstIn')('mem', ADMRAD, 'prov@example,com');
  app.kor('setAdmin(true,"x")'); app.kor("setRoll('admin','x')");
  app.kor('applyAdm')('ans', { 'uid-ett': { namn: 'Prov Ett', vill: 'volontar', via: 'google.com', ts: 1 } });
  app.kor('applyKontakt')({ tel: '070-174 06 06', ts: 1 });
  assert.deepEqual([app.kor('roll'), app.kor('isAdmin'), app.kor('adm.ans'), app.kor('kontaktMin')], ['volontar', false, null, undefined]);
  assert.deepEqual(utanNat(app.fel), []);
});

test('roller: hjälpen finns bakom frågetecken, och nya texter är inga textblock', () => {
  const app = somAdmin();
  for (const id of ['roller', 'sok', 'mobil', 'notisval', 'admnummer']) {
    const h = app.varde(`HJALP[${JSON.stringify(id)}]`);
    assert.ok(h && h.t && h.p.length >= 2, id);
    assert.ok(appKod.includes("hjalpKnapp('" + id + "')"), id + ' har ingen knapp');
  }
  // Vad volontären ser och inte gör står i hjälpen om roller.
  assert.match(app.varde('HJALP.roller').p.join(' '), /Volontär:<\/b> ser Snösystem med larmlistan och Snöplanering, och kan följa pistmaskinen, men ändrar ingenting/);
  assert.match(app.varde('HJALP.notisval').p.join(' '), /För medlemmar är systemlarmen påslagna från början, för volontärer avstängda/);
  // De nya vyerna har inga längre stycken i själva vyn.
  app.kor('applyAdm')('ans', {}); app.kor('applyAdm')('atk', {}); app.kor('applyAdm')('kon', {});
  for (const vy of ['ansok', 'atkomst', 'profil']) {
    const stycken = [...app.visa(vy).matchAll(/<p(?: [^>]*)?>([\s\S]*?)<\/p>/g)].map(m => m[1].replace(/<[^>]+>/g, ''));
    for (const s of stycken) assert.ok(s.length <= 160, vy + ': ' + s);
  }
});

/* ---------- bakåt: Androids knapp, svepet på iPhone och den synliga knappen ---------- */

// En app med riktig data, öppnad som inloggningen gör, och med ett första tryck gjort.
function medBakat(val, rort = true) {
  const app = medKlocka(undefined, val);
  app.kor('applyLive')(liveVid(app.nu()));
  app.visa();
  if (rort) app.kor('bakRort()');
  return app;
}
const lage = app => [app.kor('current'), app.hist.plats(), app.kor('bak.sk'), app.kor('bak.ark')];
/* När ett ark stängs väntar appen ett ögonblick (setTimeout) innan arkets post
   tas bort. Provramen kör aldrig sådant av sig själv: här fångas det, och
   stund() kör det som väntar på att få se efter arken. */
function medStund(app) {
  const sen = [];
  app.ctx.setTimeout = f => { sen.push(f); return sen.length; };
  return () => { for (const f of sen.splice(0)) if (f.name === 'arkSynk') f(); };
}

test('bakåt: vyer inom en avdelning byter ut posten, så bakåt leder till startmenyn', () => {
  const app = medBakat();
  assert.deepEqual(app.hist.vyer(), ['start']);
  app.kor("avdGa('sno')");
  assert.deepEqual(app.hist.vyer(), ['start', 'map']);
  // Raden längst ner: tre flikar till, fortfarande en enda post ovanpå startmenyn.
  for (const vy of ['overview', 'water', 'dam']) app.kor(`go('${vy}')`);
  assert.deepEqual(app.hist.vyer(), ['start', 'dam']);
  assert.doesNotMatch(app.main(), /bakknapp/, 'ingen pil när bakåt bara leder till startmenyn');
  app.hist.bakat();
  assert.deepEqual(lage(app), ['start', 0, 0, false]);
  assert.match(app.main(), /st-ruta/);
  assert.deepEqual(utanNat(app.fel), []);
});

test('bakåt: en vy i en annan avdelning läggs ovanpå, och bakåt leder dit man kom ifrån', () => {
  const app = medBakat();
  app.kor("go('overview')"); app.kor("go('forecast')");
  assert.deepEqual(app.hist.vyer(), ['start', 'overview', 'forecast']);
  // iPhone har ingen bakåtknapp: pilen står bredvid Meny.
  assert.match(app.main(), /class="menyknapp bakknapp" onclick="tillbaka\(\)" aria-label="Tillbaka">[\s\S]*?<span>Bakåt<\/span><\/button><button class="menyknapp" onclick="go\('start'\)"/);
  app.kor('tillbaka()');
  assert.deepEqual(lage(app), ['overview', 1, 1, false]);
  assert.doesNotMatch(app.main(), /bakknapp/);
  app.hist.bakat();
  assert.deepEqual(lage(app), ['start', 0, 0, false]);
  // Framåt fungerar också (en dator har en sådan knapp).
  app.hist.framat(); app.hist.framat();
  assert.deepEqual(lage(app), ['forecast', 2, 2, false]);
  assert.deepEqual(utanNat(app.fel), []);
});

test('bakåt: Meny hoppar ner till startmenyn i stället för att lägga en till överst', () => {
  const app = medBakat();
  app.kor("go('overview')"); app.kor("go('forecast')"); app.kor("go('alarms')");
  assert.deepEqual(app.hist.vyer(), ['start', 'overview', 'forecast', 'alarms']);
  app.kor("go('start')");
  assert.deepEqual(lage(app), ['start', 0, 0, false]);
  assert.equal(app.hist.vyer()[0], 'start');
  // Nästa vy läggs direkt ovanpå startmenyn: det gamla ovanför är borta.
  app.kor("go('dam')");
  assert.deepEqual(app.hist.vyer(), ['start', 'dam']);
  // Står man redan på startmenyn händer ingenting i historiken.
  app.hist.bakat(); app.kor("go('start')");
  assert.deepEqual(lage(app), ['start', 0, 0, false]);
});

test('bakåt: enheten har en egen post, och knappen Tillbaka går i historiken', () => {
  const app = medBakat();
  app.kor("go('overview')"); app.kor("openUnit('K5')");
  assert.deepEqual(app.hist.vyer(), ['start', 'overview', 'unit']);
  assert.deepEqual(app.hist.poster()[2], { snokoll: 1, sk: 2, vy: 'unit', enhet: 'K5', fran: 'overview' });
  assert.match(app.main(), /onclick="tillbaka\(\)">← Tillbaka/);
  assert.doesNotMatch(app.main(), /bakknapp/, 'enhetsvyn har sin egen knapp');
  app.kor('tillbaka()');
  assert.deepEqual(lage(app), ['overview', 1, 1, false]);
  // Framåt igen: enheten och vyn man kom ifrån står i posten.
  app.kor('unitId=null'); app.hist.framat();
  assert.deepEqual([app.kor('current'), app.kor('unitId'), app.kor('backTo')], ['unit', 'K5', 'overview']);
  // Från enheten till en flik i samma avdelning: enhetens post tas bort, den blir inte en flik till.
  app.kor("go('dam')");
  assert.deepEqual(lage(app), ['dam', 1, 1, false]);
  assert.deepEqual(app.hist.vyer().slice(0, 2), ['start', 'dam']);
  app.hist.bakat();
  assert.equal(app.kor('current'), 'start');
  assert.deepEqual(utanNat(app.fel), []);
});

test('bakåt: ett öppet ark stängs av bakåt, och vyn ritas inte om', () => {
  const app = medBakat();
  app.kor("go('overview')");
  app.kor("openHist('tw','Våttemperatur','°C')");
  assert.deepEqual(app.hist.vyer(), ['start', 'overview', 'overview*']);
  assert.deepEqual(lage(app), ['overview', 2, 2, true]);
  // Det man skrivit i vyn ska stå kvar: vyn får inte byggas om av att arket stängs.
  app.ctx.document.getElementById('main').innerHTML = 'ORÖRD';
  app.hist.bakat();
  assert.equal(app.kor('sheet'), null);
  assert.deepEqual(lage(app), ['overview', 1, 1, false]);
  assert.equal(app.main(), 'ORÖRD');
  // Stängs arket med sin egen knapp tas posten bort (det sker ett ögonblick senare).
  const stund = medStund(app);
  app.kor("openHist('tw','Våttemperatur','°C')");
  assert.equal(app.kor('bak.ark'), true);
  app.kor('closeHist()');
  assert.deepEqual(lage(app), ['overview', 2, 2, true], 'inte förrän ögonblicket gått');
  stund();
  assert.deepEqual(lage(app), ['overview', 1, 1, false]);
  // Framåt till arkets post (på en dator): arket finns inte kvar, så appen går tillbaka igen.
  app.hist.framat();
  assert.equal(app.hist.plats(), 2);
  stund();
  assert.deepEqual(lage(app), ['overview', 1, 1, false]);
  // Förklaringarna: ett ark som byts mot ett annat behåller posten, och stängt tas den bort.
  let oppet = false;
  app.ctx.document.getElementById = (f => id => id === 'hjalpSheet' ? (oppet ? { remove() { oppet = false; } } : null) : f(id))(app.ctx.document.getElementById);
  app.ctx.document.body.appendChild = () => { oppet = true; };
  app.kor("hjalp('roller')"); app.kor("hjalp('mobil')");
  stund();
  assert.deepEqual(lage(app), ['overview', 2, 2, true]);
  app.kor('hjalpStang()'); stund();
  assert.deepEqual(lage(app), ['overview', 1, 1, false]);
  assert.deepEqual(utanNat(app.fel), []);
});

test('bakåt: förarpanelen har en knapp ut, och dess ark stängs av bakåt', () => {
  const app = medPist();
  app.kor('applyLive')(liveVid(app.nu()));
  app.visa(); app.kor('bakRort()');
  app.kor("avdGa('pist')");
  assert.deepEqual(app.hist.vyer(), ['start', 'panel']);
  assert.match(app.main(), /<\/header>\s*<button class="fp-rund fp-glas fp-ut" onclick="tillbaka\(\)" aria-label="Tillbaka, ut ur förarpanelen">/);
  // Menyn är ett ark: bakåt stänger det och lämnar inte panelen.
  app.kor('fpMeny()');
  assert.deepEqual(lage(app), ['panel', 2, 2, true]);
  app.kor('fpLampor()');
  assert.deepEqual(app.hist.vyer(), ['start', 'panel', 'panel*'], 'ett ark till lägger ingen ny post');
  app.hist.bakat();
  assert.deepEqual([app.kor('fp.ark'), ...lage(app)], ['', 'panel', 1, 1, false]);
  // Stängs arket med sitt kryss tas posten bort.
  const stund = medStund(app);
  app.kor('fpVader()'); app.kor('fpArkStang()'); stund();
  assert.deepEqual(lage(app), ['panel', 1, 1, false]);
  // En vy som öppnas från menyn tar arkets post: bakåt leder tillbaka till panelen.
  app.kor('fpMeny()'); app.kor("go('sno3d')");
  assert.deepEqual(app.hist.vyer(), ['start', 'panel', 'sno3d']);
  assert.deepEqual(lage(app), ['sno3d', 2, 2, false]);
  app.hist.bakat();
  assert.equal(app.kor('current'), 'panel');
  // Knappen ut ur panelen leder till startmenyn.
  app.kor('tillbaka()');
  assert.deepEqual(lage(app), ['start', 0, 0, false]);
  assert.deepEqual(utanNat(app.fel), []);
});

test('bakåt: före första trycket läggs ingen post, och startmenyn läggs under en vy appen öppnats i', () => {
  // Chrome hoppar över poster som lagts dit innan någon rört sidan.
  const app = medBakat({}, false);
  app.kor("go('overview')"); app.kor("go('forecast')"); app.kor("openHist('tw','Våttemperatur','°C')");
  assert.deepEqual(app.hist.vyer(), ['forecast']);
  // Telefonen i pistmaskinen öppnar i förarpanelen: efter första trycket leder bakåt till startmenyn.
  const maskin = medBakat({ lagrat: { snokollStart: 'panel' } }, false);
  assert.deepEqual(maskin.hist.vyer(), ['panel']);
  maskin.kor('bakRort()'); maskin.kor('bakRort()');
  assert.deepEqual(maskin.hist.vyer(), ['start', 'panel']);
  maskin.hist.bakat();
  assert.deepEqual(lage(maskin), ['start', 0, 0, false]);
  // Samma sak när en larmnotis öppnat appen.
  const larm = medBakat({ hash: '#larm' }, false);
  assert.deepEqual(larm.hist.vyer(), ['alarms']);
  larm.kor('bakRort()');
  assert.deepEqual(larm.hist.vyer(), ['start', 'alarms']);
  // Öppnad på startmenyn: ingenting läggs till.
  const hemma = medBakat();
  assert.deepEqual(hemma.hist.vyer(), ['start']);
  // Lyssnarna finns: första trycket, och förflyttningarna i historiken.
  assert.match(appKod, /document\.addEventListener\('click',bakRort,true\);/);
  assert.match(appKod, /window\.addEventListener\('popstate',bakPop\);/);
});

test('bakåt: på bred skärm är kartan botten, och notisen om en ansökan får startmenyn under sig', () => {
  const bred = medBakat({ bredd: 1280 });
  assert.deepEqual(bred.hist.vyer(), ['start']);
  assert.equal(bred.kor('current'), 'map');
  bred.kor("go('overview')"); bred.kor("go('forecast')");
  assert.deepEqual(bred.hist.vyer(), ['overview', 'forecast']);
  bred.kor("go('map')");
  assert.deepEqual(lage(bred), ['map', 0, 0, false]);
  assert.deepEqual(bred.hist.vyer()[0], 'map');
  // En larmnotis på bred skärm: larmen hör till samma avdelning som kartan, så ingenting läggs under.
  const bredLarm = medBakat({ bredd: 1280, hash: '#larm' });
  assert.deepEqual(bredLarm.hist.vyer(), ['alarms']);
  // #admin: administratören hamnar i ansökningarna, och efter första trycket ligger startmenyn under.
  const adm = somAdmin({ hash: '#admin' });
  assert.equal(adm.kor('current'), 'ansok');
  assert.deepEqual(adm.hist.vyer(), ['ansok']);
  adm.kor('bakRort()');
  assert.deepEqual(adm.hist.vyer(), ['start', 'ansok']);
  adm.hist.bakat();
  assert.equal(adm.kor('current'), 'start');
});

test('bakåt: en post man inte längre får se blir startmenyn, och popstate lägger aldrig till en post', () => {
  const app = somAdmin();
  app.kor('bakRort()');
  app.kor("go('members')"); app.kor("go('forecast')");
  assert.deepEqual(app.hist.vyer(), ['start', 'members', 'forecast']);
  app.kor("rollSatt('volontar','')");
  app.hist.bakat();
  assert.equal(app.kor('current'), 'start');
  assert.deepEqual(app.hist.vyer(), ['start', 'start', 'forecast'], 'posten skrivs om, ingen läggs till');
  // Chrome hoppar över en post som läggs dit i svaret på ett bakåttryck.
  for (const f of ['bakPop', 'bakKlar', 'arkStangAlla', 'tillbaka']) {
    const kod = app.kor(f + '.toString()');
    assert.doesNotMatch(kod, /bakSkriv\(true|pushState/, f);
  }
  assert.equal((appKod.match(/bakSkriv\(true,/g) || []).length, 3, 'en ny post läggs bara av ett vybyte, första trycket och ett ark');
  assert.equal((appKod.match(/pushState/g) || []).length, 2, 'bara i HIST och bakSkriv');
  // En post utan appens märke (ett ankare i adressen) räknas som en ny överst.
  const d = app.kor('bak.sk');
  app.ctx.history.pushState(null); app.kor('bakPop')({ state: null });
  assert.equal(app.kor('bak.sk'), d + 1);
  assert.equal(app.hist.poster()[app.hist.plats()].snokoll, 1);
});

test('bakåt: ett hopp som inte är framme än får nästa vybyte att vänta', () => {
  const app = medBakat();
  app.kor("go('overview')"); app.kor("go('forecast')");
  app.hist.sen(true);   // som i en riktig webbläsare: förflyttningen kommer fram senare
  app.kor("go('start')");
  assert.equal(app.kor('current'), 'start', 'vyn byts genast');
  assert.deepEqual([app.kor('bak.vantar'), app.kor('bak.sk'), app.hist.plats()], [true, 0, 2]);
  // Ett tryck till medan hoppet är på väg: det får vänta, annars hamnar posten fel.
  app.kor("go('dam')"); app.kor('tillbaka()');
  assert.equal(app.kor('current'), 'start');
  assert.equal(app.hist.vantar(), 1, 'inget nytt i historiken medan hoppet är på väg');
  app.hist.fram();
  assert.deepEqual(lage(app), ['dam', 1, 1, false]);
  assert.deepEqual(app.hist.vyer(), ['start', 'dam']);
  // Kommer hoppet aldrig fram släpper vakten taget, och djupet läses ur posten man står på.
  app.kor("go('forecast')"); app.kor("go('start')");
  assert.equal(app.kor('bak.vantar'), true);
  app.kor('bakKlar()');
  assert.deepEqual([app.kor('bak.vantar'), app.kor('bak.sk'), app.kor('current')], [false, 2, 'start']);
  assert.deepEqual(utanNat(app.fel), []);
});

test('bakåt: efter en omladdning har posten kvar sitt djup, och ett arks post tas bort', () => {
  const app = medBakat({ historik: { snokoll: 1, sk: 2, vy: 'forecast' } }, false);
  assert.deepEqual([app.kor('bak.sk'), app.kor('bak.ark')], [2, false]);
  assert.deepEqual(app.hist.poster()[0], { snokoll: 1, sk: 2, vy: 'start' });
  app.kor('bakRort()');
  assert.deepEqual(app.hist.vyer(), ['start'], 'startmenyn läggs bara under när inget ligger där');
  // Telefonen i maskinen, omladdad med poster under sig: ingen startmeny till läggs dit.
  const maskin = medBakat({ lagrat: { snokollStart: 'panel' }, historik: { snokoll: 1, sk: 2, vy: 'panel' } }, false);
  maskin.kor('bakRort()');
  assert.deepEqual([maskin.hist.vyer(), maskin.kor('bak.sk')], [['panel'], 2]);
  // Laddades sidan om med ett ark öppet finns inget ark kvar: posten ska bort.
  const ark = medBakat({ historik: { snokoll: 1, sk: 3, vy: 'overview', ark: 1 } }, false);
  assert.deepEqual([ark.kor('bak.sk'), ark.kor('bak.ark')], [3, true]);
  ark.kor('arkSynk()');
  assert.deepEqual([ark.kor('bak.vantar'), ark.kor('bak.sk')], [true, 2]);
  // Skräp i posten räknas som ingen post alls.
  for (const s of [{ snokoll: 1, sk: -1, vy: 'map' }, { snokoll: 1, sk: 'x', vy: 'map' }, { sk: 4, vy: 'map' }, 'text']) {
    assert.equal(medBakat({ historik: s }, false).kor('bak.sk'), 0, JSON.stringify(s));
  }
});

/* ---------- förarpanelens zoomknappar: en brunn och tre brunnar ---------- */
const zoomKnappar = html => [...html.matchAll(/<button class="(\w*)" onclick="fpNiva\('(\w+)'\)" aria-label="([^"]*)"/g)].map(m => [m[1], m[2], m[3]]);

test('panel: "1" visar en brunn fram och "3" tre, räknat ur brunnarnas avstånd', async () => {
  const app = medPanel();
  app.visa('panel'); await vanta();
  // Steget mellan två brunnar är medianen av stegen längs varvet, inte ett fast tal.
  const L = app.kor('fpL()'), s = [...app.kor('WELLS.filter(w=>!w.spare).map(w=>sparNarmast(w.lat,w.lon).s)')].sort((a, b) => a - b);
  assert.ok(s.length >= 15, 'brunnarna finns: ' + s.length);
  const steg = s.map((v, i) => i + 1 < s.length ? s[i + 1] - v : L - v + s[0]).sort((a, b) => a - b), median = steg[steg.length >> 1];
  assert.ok(median > 55 && median < 95, 'en brunn är runt 70 meter: ' + median);
  assert.equal(app.kor('fpBrunnSteg()'), median);
  assert.equal(app.kor("fpFram('en')"), median);
  assert.equal(app.kor("fpFram('tre')"), 3 * median);
  assert.deepEqual(JSON.parse(JSON.stringify(app.kor('[FP_NIVA.en.brunnar,FP_NIVA.tre.brunnar,FP_NIVA.hela.brunnar]'))), [1, 3, null]);
  // Zoomen ställs efter skärmen. En låtsaskarta där punkten strax under tiden ligger 300 m bort vid zoom 17:
  const mLat = app.kor('BAR_M.lat'), fp = app.kor('fp'), hopp = [];
  const karta = { c: [0, 0], z: 17,
    getContainer: () => ({ clientWidth: 375, clientHeight: 600 }), getCenter() { return this.c; }, getZoom() { return this.z; },
    getBearing: () => 0, getPitch: () => 0, getPadding: () => ({}), setPadding() {},
    jumpTo(o) { hopp.push(o); if (o.center) this.c = o.center; if (o.zoom != null) this.z = o.zoom; },
    unproject() { return { lng: this.c[0], lat: this.c[1] + 300 / mLat }; } };
  fp.map = karta; fp.klar = true;
  app.kor('fpKalibrera()');
  const zoom = JSON.parse(JSON.stringify(fp.zoom));
  fp.map = null; fp.klar = false;
  // Med den zoomen når kartan en brunn respektive tre brunnar fram, och kameran ställs tillbaka.
  const nar = z => 300 * 2 ** (17 - z);
  assert.ok(Math.abs(nar(zoom.en) - median) < 0.01, '"1" når ' + nar(zoom.en) + ' m');
  assert.ok(Math.abs(nar(zoom.tre) - 3 * median) < 0.01, '"3" når ' + nar(zoom.tre) + ' m');
  assert.ok(Math.abs(zoom.en - zoom.tre - Math.log2(3)) < 1e-9, 'tre gånger så långt är log2(3) zoomsteg');
  assert.equal(hopp.length, 3);
  assert.equal(hopp[2].zoom, 17);
  assert.deepEqual(utanNat(app.fel), []);
});

test('panel: utan läge lyser "Hela", och det valda zoomläget är inringat tills maskinen har ett läge', async () => {
  const app = medPanel();
  let html = app.visa('panel'); await vanta();
  const fp = app.kor('fp');
  // Förvalet är en brunn, men utan läge visar kartan hela spåret: det är "Hela" som lyser.
  assert.equal(fp.niva, 'en');
  assert.equal(app.kor('fpNivaVisad()'), 'hela');
  assert.match(html, /id="fp" data-niva="hela"/);
  assert.deepEqual(zoomKnappar(html), [['pa', 'hela', 'Hela spåret'], ['', 'tre', 'Tre brunnar'], ['vald', 'en', 'En brunn, vald']]);
  // Ett tryck på "3" sparar valet och säger varför kartan inte zoomar.
  fp.toast = null;
  app.kor("fpNiva('tre')");
  assert.equal(fp.niva, 'tre');
  assert.equal(fp.toast && fp.toast.t, 'Kartan zoomar in när maskinen har ett läge');
  assert.deepEqual(zoomKnappar(app.kor('fpZoomHTML()')).map(k => k[0]), ['pa', 'vald', '']);
  // "Hela" behöver ingen förklaring, och inte heller när panelen själv ställer zoomen.
  fp.toast = null;
  app.kor("fpNiva('hela')");
  assert.equal(fp.toast, null);
  assert.deepEqual(zoomKnappar(app.kor('fpZoomHTML()')).map(k => k[0]), ['pa', '', '']);
  app.kor("fpNiva('en',true)");
  assert.equal(fp.toast, null);
  assert.equal(fp.niva, 'en');
  // Maskinen får ett läge: nu lyser det valda läget, och inget är inringat.
  await app.kor("fpUpp('pista')"); await vanta();
  app.pa(0); app.tick();
  assert.equal(app.kor('fpNivaVisad()'), 'en');
  html = app.visa('panel');
  assert.match(html, /id="fp" data-niva="en"/);
  assert.deepEqual(zoomKnappar(html), [['', 'hela', 'Hela spåret'], ['', 'tre', 'Tre brunnar'], ['pa', 'en', 'En brunn']]);
  fp.toast = null;
  app.kor("fpNiva('tre')");
  assert.equal(fp.toast, null, 'med ett läge zoomar kartan, utan förklaring');
  html = app.visa('panel');
  assert.match(html, /id="fp" data-niva="tre"/);
  assert.deepEqual(zoomKnappar(html).map(k => k[0]), ['', 'pa', '']);
  assert.deepEqual(utanNat(app.fel), []);
});

/* ---------- besöksräkningen ---------- */

// Appen på sin riktiga adress, med ett nät som antecknar vad som skickas.
function medBesok(app, { vard = 'snow.pettersson.app', svar = () => Promise.resolve({ ok: true }) } = {}) {
  const skickat = [];
  Object.assign(app.ctx.location, { protocol: 'https:', hostname: vard });
  app.ctx.fetch = (adress, val) => { skickat.push([adress, val]); return svar(); };
  return Object.assign(app, { skickat, kroppar: () => skickat.map(s => JSON.parse(s[1].body)) });
}
const besokRequire = createRequire(import.meta.url);

test('besök: appen anmäler ett besök när den öppnas, högst en gång per halvtimme, och sparar inget i telefonen', async () => {
  const app = medBesok(somMedlem());
  app.kor('applyLive')(liveVid(app.nu()));
  const fore = JSON.stringify([...app.lager]);
  app.visa('start');
  assert.equal(app.skickat.length, 1);
  const [adress, val] = app.skickat[0];
  // Samma adress som sidan, så att ingen annan webbplats får veta något.
  assert.equal(adress, '/api/hej');
  assert.deepEqual(kopia({ method: val.method, credentials: val.credentials, keepalive: val.keepalive, cache: val.cache, headers: val.headers }),
    { method: 'POST', credentials: 'omit', keepalive: true, cache: 'no-store', headers: { 'Content-Type': 'text/plain' } });
  // Bara ytan, delen, källan och om sidan redan var öppen. Inget om kontot.
  assert.deepEqual(app.kroppar(), [{ y: 'app', d: 'start', r: '', a: 0 }]);
  assert.doesNotMatch(val.body, /uid|prov@|Prov Person/);
  // Vybyten och nya anrop inom halvtimmen ger ingen ny anmälan.
  app.kor("go('dam')"); app.kor('besokAnmal()'); app.fram(29); app.kor('besokAnmal()');
  assert.equal(app.skickat.length, 1);
  // Efter en halvtimme anmäls nästa, med avdelningen man står i och märkt som "var redan öppen".
  app.fram(2); app.kor('besokAnmal()');
  assert.deepEqual(app.kroppar()[1], { y: 'app', d: 'sno', r: '', a: 1 });
  // Ingenting har sparats i telefonen för räkningens skull.
  assert.equal(JSON.stringify([...app.lager]), fore);
  await vanta();
  assert.deepEqual(utanNat(app.fel), []);
  // Sidan anmäler också när den kommer fram på skärmen igen.
  assert.match(appKod, /document\.addEventListener\('visibilitychange',besokAnmal\);/);
});

test('besök: delen är avdelningen, eller inloggningssidan för den som inte är inne', () => {
  // Varje avdelning anmäls med sitt namn, och mottagaren känner alla.
  const { YTOR } = besokRequire('../functions/besok.js');
  const adm = somAdmin();
  assert.deepEqual([...YTOR.app].sort(), ['login', 'start', ...Object.keys(adm.varde('AVD'))].sort(), 'functions/besok.js och AVD i appen ska ha samma delar');
  adm.kor('applyLive')(liveVid(adm.nu()));
  adm.visa('start');
  const delar = {};
  for (const [avd, a] of Object.entries(adm.varde('AVD'))) { adm.kor(`go(${JSON.stringify((a.sido || a.rad)[0])})`); delar[avd] = adm.kor('besokDel()'); }
  assert.deepEqual(delar, Object.fromEntries(Object.keys(adm.varde('AVD')).map(k => [k, k])));
  // Utloggad: inloggningssidan. Medan inloggningen kontrolleras anmäls inget.
  const ny = medBesok(medKlocka());
  assert.equal(ny.kor('besokDel()'), '');
  ny.kor('besokAnmal()');
  assert.equal(ny.skickat.length, 0, 'ingen anmälan medan inloggningen kontrolleras');
  ny.kor("grindSatt('ut','Logga in')");
  assert.deepEqual(ny.kroppar(), [{ y: 'app', d: 'login', r: '', a: 0 }]);
  // Den som sedan kommer in räknas inte en gång till.
  ny.kor('showApp()');
  assert.equal(ny.skickat.length, 1);
});

test('besök: källan är bara webbplatsens namn, aldrig hela adressen, och bara när sidan öppnas', () => {
  const app = medBesok(somMedlem());
  app.ctx.document.referrer = 'https://www.facebook.com/groups/1234567/posts/987?fbclid=HEMLIGT#x';
  app.visa('start');
  assert.deepEqual(app.kroppar(), [{ y: 'app', d: 'start', r: 'www.facebook.com', a: 0 }]);
  assert.doesNotMatch(app.skickat[0][1].body, /groups|fbclid|HEMLIGT|https/);
  app.fram(31); app.kor('besokAnmal()');
  assert.equal(app.kroppar()[1].r, '', 'källan skickas inte en gång till');
  // En källa som inte är en adress ger ingen källa, och inget fel.
  const skev = medBesok(somMedlem());
  skev.ctx.document.referrer = 'inte en adress';
  skev.visa('start');
  assert.deepEqual(skev.kroppar(), [{ y: 'app', d: 'start', r: '', a: 0 }]);
});

test('besök: ingen anmälan i ?demo, på datorn, på en förhandskanal, gömd eller när en robot styr', () => {
  const prov = (namn, gor, val) => {
    const app = medBesok(medKlocka(undefined, val));
    gor(app);
    app.kor('showApp()'); app.kor("grindSatt('ut','Logga in')"); app.kor('besokAnmal()');
    assert.equal(app.skickat.length, 0, namn);
  };
  prov('?demo', () => { }, { search: '?demo' });
  prov('?demo=admin', () => { }, { search: '?demo=admin' });
  prov('localhost', app => { app.ctx.location.hostname = 'localhost'; });
  prov('http', app => { app.ctx.location.protocol = 'http:'; });
  prov('en nätadress med siffror', app => { app.ctx.location.hostname = '192.168.1.20'; });
  prov('förhandskanalen', app => { app.ctx.location.hostname = 'snoprognos--forslag-1a2b3c4d.web.app'; });
  prov('förhandskanalen på firebaseapp', app => { app.ctx.location.hostname = 'snoprognos--prov-1a2b.firebaseapp.com'; });
  prov('en robot', app => { app.ctx.navigator.webdriver = true; });
  prov('sidan syns inte', app => { app.ctx.document.hidden = true; });
  // Motprov: utan något av hindren går anmälan iväg, också på den andra adressen.
  const ja = medBesok(medKlocka(), { vard: 'snoprognos.firebaseapp.com' });
  ja.kor('showApp()');
  assert.equal(ja.skickat.length, 1);
  // I ?demo anmäls inget heller när vyerna öppnas.
  const demo = medBesok(medKlocka(undefined, { search: '?demo=admin' }));
  demo.visa('besok'); demo.kor("go('start')");
  assert.equal(demo.skickat.length, 0);
});

test('besök: går anmälan inte fram märks ingenting i appen', async () => {
  for (const svar of [() => Promise.reject(new Error('nätet nere')), () => { throw new Error('fetch finns inte'); }, () => Promise.resolve({ ok: false, status: 500 })]) {
    const app = medBesok(somMedlem(), { svar });
    app.kor('applyLive')(liveVid(app.nu()));
    const html = app.visa('start');
    await vanta();
    assert.equal(app.skickat.length, 1);
    assert.match(html, /Snösystem/);
    assert.deepEqual(app.fel, [], 'inget fel skrivs ut');
    // Inget nytt försök förrän nästa halvtimme: ett fel får inte bli en ström av anrop.
    app.kor('besokAnmal()'); app.kor("go('dam')");
    assert.equal(app.skickat.length, 1);
  }
  // Saknas fetch helt i webbläsaren händer ingenting.
  const utan = medBesok(somMedlem());
  delete utan.ctx.fetch;
  assert.match(utan.visa('start'), /Snösystem/);
  assert.deepEqual(utan.fel, []);
  // Anmälan rör varken telefonens lagring eller kakor.
  const kod = /const BESOK_PAUS=[\s\S]*?document\.addEventListener\('visibilitychange',besokAnmal\);/.exec(appKod)[0];
  assert.doesNotMatch(kod, /localStorage|sessionStorage|indexedDB|cookie|sendBeacon|uid|email|epost/i);
});

/// Dagssummor som funktionen skriver dem, för två dagar. Dagen i dag är lördag 28 november 2026 i provets klocka.
const BESOKSDATA = () => ({
  dag: {
    '2026-11-27': { n: 40, u: 25, tim: { h07: 10, h18: 30 }, in: { 'skidspar,pettersson,app': 30, 'snow,pettersson,app': 10 }, del: { karta: 30, sno: 6, login: 4 },
      ref: { direkt: 20, 'facebook,com': 12, 'com,facebook,katana': 3, ater: 5 }, adr: { fastly: 40 },
      yta: {
        karta: { n: 30, u: 20, tim: { h07: 5, h18: 25 }, in: { 'skidspar,pettersson,app': 30 }, ref: { direkt: 10, 'facebook,com': 12, 'com,facebook,katana': 3, ater: 5 } },
        app: { n: 10, u: 6, tim: { h07: 5, h18: 5 }, in: { 'snow,pettersson,app': 10 }, ref: { direkt: 10 } }
      } },
    '2026-11-28': { n: 12, u: 9, tim: { h09: 12 }, in: { 'skidspar,pettersson,app': 12 }, del: { karta: 12 }, ref: { direkt: 8, 'google,com': 4 },
      yta: { karta: { n: 12, u: 9, tim: { h09: 12 }, in: { 'skidspar,pettersson,app': 12 }, ref: { direkt: 8, 'google,com': 4 } } } },
    // För gammalt: ligger utanför de trettio dagarna och räknas inte.
    '2026-10-01': { n: 999, u: 999, yta: { karta: { n: 999, u: 999 }, app: { n: 999, u: 999 } } }
  },
  konton: { '2026-11-27': { ts: 1, alla: 9, d1: 1, d7: 2, d30: 3 }, '2026-11-28': { ts: 2, alla: 14, d1: 5, d7: 9, d30: 12 } }
});
function medBesokData(app, data = BESOKSDATA()) {
  let anrop = 0;
  app.ctx.besokHamta = () => { anrop++; return typeof data === 'function' ? data() : Promise.resolve(JSON.parse(JSON.stringify(data))); };
  return Object.assign(app, { anrop: () => anrop });
}
const besText = html => html.replace(/<wbr>/g, '').replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
/* Vyn öppnas, och hämtningen som render() startar strax efteråt körs här:
   provets låtsaswebbläsare kör inga setTimeout. */
const besOppna = async app => { const html = app.visa('besok'); await app.kor('besokLadda()'); await vanta(); return html; };

test('besök: vyn finns bara för administratörer, under Admin', async () => {
  for (const [namn, app] of [['medlem', somMedlem()], ['volontär', somVolontar()]]) {
    medBesokData(app);
    app.kor('applyLive')(liveVid(app.nu()));
    assert.equal(app.kor("farSe('besok')"), false, namn);
    const html = app.visa('besok');
    assert.doesNotMatch(html, /id="besok"/, namn + ' ser inte vyn');
    assert.notEqual(app.kor('current'), 'besok');
    // Också om någon anropar vyn direkt, eller hämtningen: inget hämtas och inget visas.
    assert.doesNotMatch(app.kor('vBesok()'), /id="besok"|Olika besökare|Hämtar besöken|<h2>Besök<\/h2>/);
    app.kor('bes.dag={}');
    assert.doesNotMatch(app.kor('vBesok()'), /id="besok"|Olika besökare|<h2>Besök<\/h2>/);
    app.kor('bes=besTom()');
    await app.kor('besokLadda(true)');
    assert.equal(app.anrop(), 0, namn + ' hämtar aldrig besöken');
  }
  const adm = medBesokData(somAdmin());
  adm.kor('applyLive')(liveVid(adm.nu()));
  assert.equal(adm.kor("farSe('besok')"), true);
  assert.equal(adm.kor("avdAv('besok')"), 'admin');
  assert.match(await besOppna(adm), /Hämtar besöken/);
  // Hämtningen startas av render(), när vyn är den som visas.
  assert.match(appKod, /drawTimer=setTimeout\(\(\)=>\{[^\n]*if\(current==='besok'\)besokLadda\(\);\},0\);/);
  assert.equal(adm.kor('current'), 'besok');
  assert.match(adm.main(), /id="besok"/);
});

// Raderna i en lista i vyn, som "namn|antal|andel", och timmarna som har besök.
const besRader = (html, id) => [...new RegExp(`id="${id}">([\\s\\S]*?)</div>\\s*(?:<div class="card"|</div>\\s*<div class="bs-fot|</div>\\s*</div>)`).exec(html.replace(/<wbr>/g, ''))[1].matchAll(/<div class="t"><span>([^<]*)<\/span><b>([^<]*)<small>([^<]*)<\/small>/g)].map(m => m.slice(1, 4).join('|'));
const besTimmar = html => [...html.matchAll(/title="(\d\d)–\d\d: (\d+) besök"/g)].map(m => [m[1], +m[2]]);
const besStaplar = html => [...html.matchAll(/<button class="bs-dag([^"]*)" onclick="([^"]*)" aria-label="([^"]*)"/g)];

test('besök: vyn har två delar, Spårkartan och Appen, hämtade en gång och aldrig med en lyssnare', async () => {
  const app = medBesokData(somAdmin());
  app.kor('applyLive')(liveVid(app.nu()));
  await besOppna(app);
  assert.equal(app.anrop(), 1);
  let html = app.main(), text = besText(html);
  assert.doesNotMatch(html, /EXEMPELDATA/);
  // Två knappar överst, och spårkartan visas först.
  assert.match(html, /<div class="seg bs-flik"><button class="on" onclick="besokFlik\('karta'\)">Spårkartan<\/button><button class="" onclick="besokFlik\('app'\)">Appen<\/button><\/div>/);

  /* ---- Spårkartan: bara spårkartans besök. Oktober ligger utanför. ---- */
  assert.match(text, /Spårkartan Appen Besök 42 senaste 30 dagarna/);
  // Olika besökare är ett snitt per dag över hela dagar: dagen i dag är inte slut och räknas inte in.
  assert.match(text, /Olika besökare 20 per dag som mest 20, fre 27 nov Från Facebook/);
  // Andelen från Facebook räknas bland dem som öppnade sidan: de fem som tog fram en öppen sida är inte med.
  assert.match(text, /Från Facebook 41 % 15 av 37 som öppnade sidan/);
  // Trettio staplar, en per dag, den sista är i dag.
  let staplar = besStaplar(html);
  assert.equal(staplar.length, 30);
  assert.equal(staplar[29][1], ' idag');
  assert.equal(staplar[29][3], 'lör 28 nov: 12 besök, 9 olika besökare');
  assert.equal(staplar[28][3], 'fre 27 nov: 30 besök, 20 olika besökare');
  assert.equal(staplar[0][3], 'fre 30 okt: 0 besök, 0 olika besökare');
  // Tid på dygnet: 24 staplar, summerade över dagarna.
  assert.equal(besTimmar(html).length, 24);
  assert.deepEqual(besTimmar(html).filter(t => t[1]), [['07', 5], ['09', 12], ['18', 25]]);
  // Så kom de hit: fyra grupper, alltid alla fyra. Facebooks app på Android räknas till Facebook.
  assert.deepEqual(besRader(html, 'beskom'), ['Direkt|18|49 %', 'Facebook|15|41 %', 'Sökmotor|4|11 %', 'Andra webbplatser|0|0 %']);
  assert.match(text, /Dessutom 5 besök där sidan redan var öppen och togs fram igen\./);
  // Webbplatserna var för sig, med punkterna tillbaka i namnen och störst först. Direkt är ingen webbplats.
  assert.deepEqual(besRader(html, 'besref'), ['facebook.com|12|63 %', 'google.com|4|21 %', 'Facebooks app (Android)|3|16 %']);
  assert.deepEqual(besRader(html, 'besin'), ['skidspar.pettersson.app|42|100 %']);
  // En lång adress får brytas efter punkterna, inte mitt i ett ord.
  assert.match(html, /<span>skidspar\.<wbr>pettersson\.<wbr>app<\/span>/);
  // Inget av appens siffror står här, och ingen anmärkning om gamla dagar när det inte finns några.
  assert.doesNotMatch(text, /Aktiva konton|Delar per vecka|Senaste dygnet|snow\.pettersson|inloggningssidan|räknades .* ihop/);
  // Var nätadressen lästes ifrån (adr) är till för felsökning och visas inte.
  assert.doesNotMatch(html, /fastly/);
  // Ett tryck på en stapel visar dagens siffror, ett till tar bort dem. Dagen går genom jsArg.
  assert.match(text, /Tryck på en stapel för dagens siffror\./);
  app.kor(avkoda(staplar[28][2]));
  assert.match(besText(app.main()), /fre 27 nov: 30 besök · 20 olika besökare/);
  assert.match(app.main(), /class="bs-dag vald"/);
  app.kor(avkoda(staplar[28][2]));
  assert.doesNotMatch(app.main(), /class="bs-dag vald"/);
  app.kor("besokValj('2026-11-28\\');alert(1);(\\'')");
  assert.equal(app.kor('bes.vald'), '', 'en dag som inte är ett datum väljs aldrig');

  /* ---- Appen: bara appens besök, och kontona. Den valda dagen följer inte med. ---- */
  app.kor(avkoda(staplar[28][2]));
  app.kor("besokFlik('app')");
  assert.equal(app.kor('bes.vald'), '');
  html = app.main(); text = besText(html);
  assert.match(html, /<button class="" onclick="besokFlik\('karta'\)">Spårkartan<\/button><button class="on" onclick="besokFlik\('app'\)">Appen<\/button>/);
  assert.match(text, /Spårkartan Appen Aktiva konton 9 av 14 senaste 7 dygnen Besök 10 senaste 30 dagarna Olika besökare 6 per dag som mest 6, fre 27 nov/);
  // Aktiva konton natt för natt: raden gäller dygnet före, och en natt utan rad är ingen stapel, inte noll.
  assert.deepEqual([...html.matchAll(/<span style="height:(\d+)%" title="([^"]*) konton"><\/span>/g)].map(m => m[1] + ' ' + m[2]), ['7 tors 26 nov: 1 av 9', '36 fre 27 nov: 5 av 14']);
  assert.equal(html.split('<span title="ingen räkning"></span>').length - 1, 28);
  assert.match(text, /Senaste dygnet 5 Senaste 7 dygnen 9 Senaste 30 dygnen 12 Konton med åtkomst 14 Räknat natten mot lör 28 nov\./);
  staplar = besStaplar(html);
  assert.equal(staplar.length, 30);
  assert.equal(staplar[28][3], 'fre 27 nov: 10 besök, 6 olika besökare');
  assert.equal(staplar[29][3], 'lör 28 nov: 0 besök, 0 olika besökare');
  // Delarna per vecka, de fyra senaste, och inloggningssidan för sig: den är inte användning.
  assert.match(text, /Delar per vecka v 45 v 46 v 47 v 48 Snösystem – – – 6 Vecka 48 pågår\. Av besöken var 4 på inloggningssidan\. De räknas inte som användning\./);
  assert.match(html, /<th class="nu">v 48<\/th>/);
  assert.deepEqual(besTimmar(html).filter(t => t[1]), [['07', 5], ['18', 5]]);
  assert.deepEqual(besRader(html, 'besin'), ['snow.pettersson.app|10|100 %']);
  // Inget av spårkartans siffror står här.
  assert.doesNotMatch(text, /Från Facebook|Så kom de hit|Webbplatser|skidspar\.pettersson|google|räknades .* ihop/);
  assert.doesNotMatch(html, /fastly/);
  // En del som inte finns väljs aldrig, och valet sparas inte i telefonen.
  app.kor("besokFlik('admin')"); app.kor("besokFlik('<b>')");
  assert.equal(app.kor('bes.flik'), 'app');
  assert.doesNotMatch(/function besokFlik\(f\)\{[^}]*\}/.exec(appKod)[0], /localStorage|spara/i);
  assert.equal(app.kor('besTom().flik'), 'karta');
  app.kor("besokFlik('karta')");
  assert.match(besText(app.main()), /Från Facebook 41 %/);

  // Vyn ritas om och öppnas igen utan en ny hämtning; Uppdatera hämtar.
  app.tick(); await app.kor('besokLadda()'); app.kor("go('start')"); await besOppna(app);
  assert.equal(app.anrop(), 1);
  app.fram(6); app.tick(); await app.kor('besokLadda()'); await vanta();
  assert.equal(app.anrop(), 2, 'efter fem minuter hämtas det igen när vyn står öppen');
  assert.match(app.main(), /<button class="linkbtn" onclick="besokLadda\(true\)">Uppdatera<\/button>/); app.kor('besokLadda(true)');
  await vanta();
  assert.equal(app.anrop(), 3);
  // Förklaringen ligger bakom frågetecknet, inte som text i vyn.
  assert.match(html, /onclick="hjalp\('besok'\)"/);
  assert.doesNotMatch(text + besText(app.main()), /avtryck/i);
  assert.match(app.kor("hjalpHTML('besok')"), /Så räknas besöken[\s\S]*Olika besökare<\/b> är en uppskattning[\s\S]*avtryck[\s\S]*Så kom de hit<\/b>[\s\S]*togs fram igen<\/b>[\s\S]*Aktiva konton<\/b>[\s\S]*aldrig vilka[\s\S]*Delar per vecka<\/b>/);
  // Den andra delen av appen (Firebase) läser bara de två grenarna, en gång, och högst 31 dagar av varje.
  const modul = /window\.besokHamta = async \(\) => \{[\s\S]*?\n\};/.exec(appHtml)[0];
  assert.match(modul, /const sista = \(gren, n\) => fb\.dbm\.get\(fb\.dbm\.query\(fb\.dbm\.ref\(fb\.db, gren\), fb\.dbm\.orderByKey\(\), fb\.dbm\.limitToLast\(n\)\)\)/);
  assert.match(modul, /Promise\.all\(\[sista\('besok\/dag', 31\), sista\('besok\/konton', 31\)\]\)/);
  assert.doesNotMatch(modul, /onValue|besokRa|ref\(fb\.db, '/);
  assert.doesNotMatch(appHtml, /besokRa/, 'appen känner inte grenen med nyckeln och avtrycken');
  assert.deepEqual(utanNat(app.fel), []);
});

test('besök: dagar från före uppdelningen hör till sin sida när det går, och annars står det i vyn', async () => {
  const data = BESOKSDATA();
  Object.assign(data.dag, {
    // Båda sidorna hade besök, och tid, ingång och källa är inte delade: det går inte att dela i efterhand.
    '2026-11-20': { n: 10, u: 8, yta: { karta: { n: 6, u: 5 }, app: { n: 4, u: 3 } }, tim: { h12: 10 }, in: { 'skidspar,pettersson,app': 6, 'snow,pettersson,app': 4 }, del: { karta: 6, start: 4 }, ref: { direkt: 7, 'facebook,com': 3 } },
    // Bara spårkartan, och bara appen: dagens summor är den sidans.
    '2026-11-21': { n: 5, u: 5, yta: { karta: { n: 5, u: 5 } }, tim: { h10: 5 }, in: { 'skidspar,pettersson,app': 5 }, del: { karta: 5 }, ref: { 'facebook,com': 5 } },
    '2026-11-22': { n: 3, u: 2, yta: { app: { n: 3, u: 2 } }, tim: { h21: 3 }, in: { 'snow,pettersson,app': 3 }, del: { pist: 3 }, ref: { direkt: 3 } }
  });
  const app = medBesokData(somAdmin(), data);
  app.kor('applyLive')(liveVid(app.nu()));
  await besOppna(app);
  const S = app.varde("besokSummera(bes.dag,'2026-11-28')"), tim = A => A.tim.map((v, h) => [h, v]).filter(x => x[1]);
  const K = S.yta.karta, P = S.yta.app;
  // Spårkartan: sina egna dagar, och den blandade dagen med appens fyra besök i tid, ingång och källa.
  assert.equal(K.n, 53);
  assert.deepEqual(tim(K), [[7, 5], [9, 12], [10, 5], [12, 10], [18, 25]]);
  assert.deepEqual(K.in, { 'skidspar,pettersson,app': 53, 'snow,pettersson,app': 4 });
  assert.deepEqual(K.grupp, { fb: 23, sok: 4, direkt: 25, ovr: 0 });
  assert.deepEqual([K.komSum, K.ater, K.blandat, K.saknas, K.odelad], [52, 5, 1, 0, '2026-11-20']);
  assert.equal(K.uSnitt, 30 / 8, 'snittet räknas från första dagen med besök till och med i går');
  // Appen: den blandade dagen räknas som besök men är inte med i tid och ingång.
  assert.equal(P.n, 17);
  assert.deepEqual(tim(P), [[7, 5], [18, 5], [21, 3]]);
  assert.deepEqual(P.in, { 'snow,pettersson,app': 13 });
  assert.deepEqual([P.blandat, P.saknas, P.odelad, P.login], [0, 1, '2026-11-20', 4]);
  // Delarna per vecka finns för alla dagar: de har alltid räknats per del.
  assert.deepEqual(S.veckor.map(v => [v.nr, v.man, v.nu, v.del]), [
    [45, '2026-11-02', false, {}], [46, '2026-11-09', false, {}],
    [47, '2026-11-16', false, { karta: 11, start: 4, pist: 3 }], [48, '2026-11-23', true, { karta: 42, sno: 6, login: 4 }]]);
  assert.deepEqual(S.appDelar, ['sno', 'start', 'pist']);
  // Vyn säger till, på båda delarna, vilken dag det gäller till och med.
  let text = besText(app.main());
  assert.match(text, /Från Facebook 44 % 23 av 52 som öppnade sidan/);
  assert.match(text, /Till och med fre 20 nov räknades källa, tid och ingång ihop för spårkartan och appen\. För de dagarna är appens besök med i rutorna här\./);
  app.kor("besokFlik('app')");
  text = besText(app.main());
  assert.match(text, /Delar per vecka v 45 v 46 v 47 v 48 Snösystem – – – 6 Startmenyn – – 4 – Pistmaskin – – 3 – Vecka 48 pågår\./);
  assert.match(text, /Till och med fre 20 nov räknades tid och ingång ihop för spårkartan och appen\. De dagarna är inte med i rutorna När på dygnet och Ingång\./);
  // Dagen då uppdelningen lades ut är delad bara för en del av besöken: den räknas som en gammal dag.
  const halv = kopia(app.kor('besokSummera')({ '2026-11-28': { n: 40,
    yta: { karta: { n: 30, u: 20, tim: { h18: 10 }, in: { 'skidspar,pettersson,app': 10 }, ref: { direkt: 10 } }, app: { n: 10, u: 6, tim: { h18: 10 }, in: { 'snow,pettersson,app': 10 }, ref: { direkt: 10 } } },
    tim: { h07: 20, h18: 20 }, in: { 'skidspar,pettersson,app': 30, 'snow,pettersson,app': 10 }, ref: { direkt: 35, 'facebook,com': 5 } } }, '2026-11-28'));
  assert.deepEqual([halv.yta.karta.blandat, tim(halv.yta.karta), halv.yta.karta.grupp.fb], [1, [[7, 20], [18, 20]], 5]);
  assert.deepEqual([halv.yta.app.saknas, tim(halv.yta.app)], [0, [[18, 10]]]);
  assert.deepEqual(utanNat(app.fel), []);
});

test('besök: källan delas i Facebook, sökmotor, direkt och andra, och veckorna räknas rätt', () => {
  const app = somAdmin(), grupp = app.kor('besGrupp');
  const G = { fb: [], sok: [], direkt: [], ovr: [] };
  for (const k of ['direkt', 'fb', 'facebook,com', 'lm,facebook,com', 'com,facebook,katana', 'com,facebook,orca', 'fb,me', 'fb,com', 'messenger,com',
    'google,com', 'google,se', 'com,google,android,googlequicksearchbox', 'bing,com', 'duckduckgo,com', 'se,search,yahoo,com',
    // E-post hos en sökmotor är ingen sökning, och ett namn som bara liknar Facebook är inte Facebook.
    'mail,google,com', 'com,google,android,gm', 'mail,yahoo,com', 'notfacebook,com', 'facebook-fans,example', 'instagram,com', 'lidkoping,se', 'annan', 'ater']) G[grupp(k)].push(k);
  assert.deepEqual(G, {
    fb: ['fb', 'facebook,com', 'lm,facebook,com', 'com,facebook,katana', 'com,facebook,orca', 'fb,me', 'fb,com', 'messenger,com'],
    sok: ['google,com', 'google,se', 'com,google,android,googlequicksearchbox', 'bing,com', 'duckduckgo,com', 'se,search,yahoo,com'],
    direkt: ['direkt'],
    ovr: ['mail,google,com', 'com,google,android,gm', 'mail,yahoo,com', 'notfacebook,com', 'facebook-fans,example', 'instagram,com', 'lidkoping,se', 'annan', 'ater']
  });
  // Veckan börjar på måndagen, och numret är det som står i almanackan, också över nyår (2026 har 53 veckor).
  const man = app.kor('besMandag'), vecka = app.kor('besVecka');
  assert.deepEqual(['2026-11-23', '2026-11-28', '2026-11-29', '2026-11-30', '2027-01-03'].map(man), ['2026-11-23', '2026-11-23', '2026-11-23', '2026-11-30', '2026-12-28']);
  assert.deepEqual(['2026-11-23', '2026-12-07', '2026-12-28', '2027-01-04', '2024-12-30', '2025-12-29'].map(vecka), [48, 50, 53, 1, 1, 1]);
  // Aktiva konton per natt: trettio platser, den sista är natten mot i dag, och en natt utan rad är tom.
  const serie = kopia(app.kor('besKontoSerie')({ '2026-11-28': { alla: 14, d1: 5 }, '2026-11-26': { alla: 3, d1: 9 }, '2026-10-01': { alla: 9, d1: 9 }, '2026-11-27': 'skräp' }, '2026-11-28'));
  assert.equal(serie.length, 30);
  assert.deepEqual(serie.slice(26), [null, { dag: '2026-11-26', alla: 3, d1: 3, d7: 0, d30: 0, dygn: '2026-11-25' }, null, { dag: '2026-11-28', alla: 14, d1: 5, d7: 0, d30: 0, dygn: '2026-11-27' }]);
  assert.ok(serie.slice(0, 26).every(x => x === null));
});

test('besök: länken klubben delar (?fb) räknas som Facebook och står för sig, bara på spårkartan', async () => {
  // 28 november: fem besök genom den märkta länken, ett från Facebook utan märkning.
  const data = BESOKSDATA(), d = data.dag['2026-11-28'];
  d.ref = { direkt: 4, fb: 5, 'facebook,com': 1, 'google,com': 2 }; d.yta.karta.ref = Object.assign({}, d.ref);
  const app = medBesokData(somAdmin(), data);
  await besOppna(app);
  let html = app.main(), text = besText(html);
  // Facebook: 12 + 3 + 1 utan märkning och 5 med, av de 37 som öppnade sidan.
  assert.match(text, /Från Facebook 57 % 21 av 37 som öppnade sidan/);
  assert.match(text, /Så kom de hit Facebook 21 57 % Direkt 14 38 % Sökmotor 2 5 % Andra webbplatser 0 0 % Av besöken från Facebook kom 5 via länken klubben delar \(den slutar på \?fb\)\. Dessutom 5 besök/);
  // I listan har länken sitt eget namn, inte nyckeln ur databasen.
  assert.deepEqual(besRader(html, 'besref'), ['facebook.com|13|57 %', 'Klubbens länk på Facebook|5|22 %', 'Facebooks app (Android)|3|13 %', 'google.com|2|9 %']);
  assert.doesNotMatch(html, /<span>fb<\/span>/);
  const S = app.varde("besokSummera(bes.dag,'2026-11-28')");
  assert.deepEqual([S.yta.karta.lank, S.yta.karta.grupp.fb, S.yta.karta.komSum], [5, 21, 37]);
  // Appen har ingen märkt länk och ingen rad om den.
  app.kor("besokFlik('app')");
  assert.doesNotMatch(app.main(), /id="beslank"|Klubbens länk/);
  // Utan märkta besök står ingen rad: före utläggningen räknades länken inte, och noll vore fel besked.
  const utan = medBesokData(somAdmin());
  await besOppna(utan);
  assert.doesNotMatch(utan.main(), /id="beslank"|Klubbens länk/);
  assert.equal(utan.varde("besokSummera(bes.dag,'2026-11-28')").yta.karta.lank, 0);
  // Skräp i stället för ett tal räknas som noll.
  const skrap = BESOKSDATA(); skrap.dag['2026-11-28'].yta.karta.ref.fb = '<b>många</b>';
  const s = medBesokData(somAdmin(), skrap);
  await besOppna(s);
  assert.doesNotMatch(s.main(), /id="beslank"|många/);
  // Ordet är samma i länken som delas, i vyn och i funktionen som räknar.
  assert.equal(app.varde('BES_LANK'), 'fb');
  assert.equal(app.varde('DELA_LANK'), 'https://skidspar.pettersson.app/?' + app.varde('BES_LANK'));
  const fn = fs.readFileSync(new URL('../functions/besok.js', import.meta.url), 'utf8');
  assert.match(fn, /const MARKEN = \{ karta: \['fb'\] \};/);
  assert.match(fn, /if \(a\.k === 'fb'\) return 'fb';/);
  // Hjälpen säger vad märkningen är.
  assert.match(app.varde('HJALP.besok.p.join(" ")'), /slutar på \?fb, och ett besök genom den räknas som Facebook/);
});

test('besök: text ur databasen ritas aldrig som kod, och skräp räknas som noll', async () => {
  const elak = BESOKSDATA(), d = elak.dag['2026-11-27'];
  Object.assign(d.yta.karta, {
    in: { 'skidspar,pettersson,app': 3, '<img src=x onerror=alert(1)>': 50, "x');alert(1);('": 50, 'A,B': 50, annan: 2, ['a'.repeat(91)]: 50 },
    ref: { direkt: 1, ater: 2, '<script>alert(1)</script>': 9, 'javascript:alert(1)': 9, 'facebook,com': '7', 'lvsk,se': -5, 'google,com': 'många', 'x,se': { n: 1 } },
    tim: { h07: 'tio', h18: -3, h25: 100, '<i>': 5, h09: 1e15 },
    n: '30', u: 9999
  });
  Object.assign(d.yta.app, { in: { '<img src=x onerror=alert(2)>': 5, 'snow,pettersson,app': 10 }, ref: 'skräp' });
  Object.assign(d, { del: { karta: 2, '<b>fet</b>': 4, okand: 1, sno: 3, start: '<i>' }, fullt: 1 });
  elak.dag['<script>'] = { n: 5 };
  elak.dag['2026-11-26'] = 'skräp';
  elak.dag['2026-11-25'] = { n: -4, u: 'x', yta: 'nej', tim: [1, 2, 3], in: 'a', del: 7, ref: null };
  elak.dag['2026-11-24'] = { n: 3, yta: { karta: 'nej', app: ['x'] }, del: 'x' };
  elak.konton['<b>'] = { alla: 99, d7: 99 };
  elak.konton['2026-11-28'] = { alla: 5, d1: 80, d7: 'x', d30: -1 };
  elak.konton['2026-11-27'] = '<img src=x onerror=alert(3)>';
  const app = medBesokData(somAdmin(), elak);
  app.kor('applyLive')(liveVid(app.nu()));
  await besOppna(app);
  let html = app.main(), text = besText(html);
  const rent = /<img|<script|onerror|alert\(|javascript:|<b>fet|&lt;|aaaaaaaaaa|NaN|undefined|Infinity/;
  assert.doesNotMatch(html, rent);
  // Bara nycklar som ser ut som de ska kommer med, "annan" heter Övriga och står sist.
  assert.match(text, /Ingång skidspar\.pettersson\.app 15 88 % Övriga 2 12 %/);
  assert.match(text, /Så kom de hit Direkt 9 45 % Facebook 7 35 % Sökmotor 4 20 % Andra webbplatser 0 0 % Dessutom 2 besök/);
  assert.match(text, /Webbplatser facebook\.com 7 64 % google\.com 4 36 %/);
  // Olika besökare kan aldrig bli fler än besöken.
  assert.match(html, /aria-label="fre 27 nov: 30 besök, 30 olika besökare"/);
  assert.match(text, /Någon dag nåddes taket/);
  const S = app.varde("besokSummera(bes.dag,'2026-11-28')");
  assert.equal(S.yta.karta.n, 42);
  assert.equal(S.yta.karta.tim.reduce((a, b) => a + b, 0), 12 + 1e9, 'ett orimligt tal kapas');
  // Appen: en del som inte finns i appen visas aldrig, och aktiva konton blir aldrig fler än kontona.
  app.kor("besokFlik('app')");
  html = app.main(); text = besText(html);
  assert.doesNotMatch(html, rent);
  assert.doesNotMatch(html, /okand/);
  assert.match(text, /Aktiva konton 0 av 5 senaste 7 dygnen/);
  assert.match(text, /Senaste dygnet 5 Senaste 7 dygnen 0 Senaste 30 dygnen 0 Konton med åtkomst 5/);
  assert.match(html, /title="fre 27 nov: 5 av 5 konton"/);
  assert.match(text, /Delar per vecka v 45 v 46 v 47 v 48 Snösystem – – – 3 /);
  assert.match(text, /Ingång snow\.pettersson\.app 10 100 %/);
  assert.match(text, /Någon dag nåddes taket/);
  assert.deepEqual(utanNat(app.fel), []);
});

test('besök: tomt, fel och utloggning visas som de är', async () => {
  // Ingenting räknat än: nollor och en rad som säger det, inga påhittade siffror.
  const tom = medBesokData(somAdmin(), { dag: null, konton: null });
  tom.kor('applyLive')(liveVid(tom.nu()));
  await besOppna(tom);
  let t = besText(tom.main());
  assert.match(t, /Besök 0 senaste 30 dagarna Olika besökare 0 per dag inga besök än Från Facebook – inga besök än/);
  assert.match(t, /Inga besök räknade än\./);
  assert.match(t, /Så kom de hit Inga besök än\. Webbplatser Inga besök från andra webbplatser än\./);
  assert.doesNotMatch(tom.main(), /EXEMPELDATA|NaN|undefined|Infinity|Dessutom/);
  tom.kor("besokFlik('app')");
  t = besText(tom.main());
  assert.match(t, /Aktiva konton – räknas i natt Besök 0 senaste 30 dagarna Olika besökare 0 per dag inga besök än/);
  assert.match(t, /Aktiva konton per dygn Räknas en gång per natt\./);
  assert.match(t, /Delar per vecka Inga besök inne i appen än\./);
  assert.doesNotMatch(tom.main(), /EXEMPELDATA|NaN|undefined|Infinity|pågår|inloggningssidan|ingen räkning/);
  // Besök utan en enda räknad besökare (taket nått hela dagen) är inte "inga besök".
  const utan = kopia(tom.kor('besokSummera')({ '2026-11-27': { n: 8, yta: { karta: { n: 8 } }, fullt: 8 } }, '2026-11-28'));
  assert.equal(tom.kor('besToppText')(utan.yta.karta), 'inga besökare räknade');
  assert.equal(tom.kor('besToppText')(utan.yta.app), 'inga besök än');
  // Databasen säger nej: felet står i vyn, och det går att försöka igen.
  let nej = true;
  const fel = medBesokData(somAdmin(), () => nej ? Promise.reject(Object.assign(new Error('x'), { code: 'PERMISSION_DENIED' })) : Promise.resolve(BESOKSDATA()));
  fel.kor('applyLive')(liveVid(fel.nu()));
  await besOppna(fel);
  assert.match(besText(fel.main()), /Kunde inte hämta besöken Besöken gick inte att hämta just nu\. \(PERMISSION_DENIED\) Försök igen/);
  assert.doesNotMatch(fel.main(), /id="besok"|bs-flik/);
  // Ingen ny hämtning av sig själv direkt efter felet.
  fel.tick(); await fel.kor('besokLadda()'); await vanta();
  assert.equal(fel.anrop(), 1);
  nej = false;
  assert.match(fel.main(), /<button class="linkbtn" onclick="besokLadda\(true\)">Försök igen<\/button>/); fel.kor('besokLadda(true)');
  await vanta();
  assert.match(besText(fel.main()), /Besök 42 senaste 30 dagarna/);
  // Ett fel senare lämnar de hämtade siffrorna kvar, med felet ovanför, på båda delarna.
  nej = true;
  fel.kor('besokLadda(true)');
  await vanta();
  assert.match(fel.main(), /class="adm-sagt fel" role="status">Besöken gick inte att hämta just nu/);
  assert.match(besText(fel.main()), /Besök 42 senaste 30 dagarna/);
  fel.kor("besokFlik('app')");
  assert.match(fel.main(), /class="adm-sagt fel" role="status">Besöken gick inte att hämta just nu/);
  assert.match(besText(fel.main()), /Besök 10 senaste 30 dagarna/);
  // Vid utloggning töms siffrorna ur minnet, och vyn börjar på spårkartan igen.
  fel.kor('clearApp()');
  assert.deepEqual(fel.varde('bes'), fel.varde('besTom()'));
  assert.equal(fel.kor('bes.flik'), 'karta');
  assert.deepEqual(utanNat(fel.fel), []);
});

test('besök: i ?demo är siffrorna påhittade och märkta, och ingenting hämtas', async () => {
  const app = medBesokData(medBesok(medKlocka(undefined, { search: '?demo=admin' })));
  let html = app.visa('besok');
  await vanta();
  for (const flik of ['karta', 'app']) {
    app.kor(`besokFlik('${flik}')`);
    html = app.main();
    assert.match(html, /<div class="sok-ex"[^>]*>EXEMPELDATA · påhittade besök<\/div>/, flik);
    assert.doesNotMatch(html, /Uppdatera|Hämtat|räknades .* ihop|NaN|undefined/, flik);
  }
  assert.match(besText(html), /Aktiva konton 9 av 14 senaste 7 dygnen/);
  assert.equal(html.split('<span title="ingen räkning"></span>').length - 1, 0, 'exemplet har en stapel för varje natt');
  assert.equal(app.anrop(), 0);
  assert.equal(app.skickat.length, 0);
  // Exemplet går samma väg som riktig data: trettio dagar, rimliga tal, delat per sida som funktionen skriver det.
  const S = app.varde('besokSummera(bes.dag,besIdag())'), sum = o => Object.values(o).reduce((a, b) => a + b, 0);
  for (const y of ['karta', 'app']) {
    assert.equal(S.yta[y].dagar.length, 30);
    assert.ok(S.yta[y].dagar.every(d => d.n > 0 && d.u > 0 && d.u <= d.n), y);
    assert.deepEqual([S.yta[y].blandat, S.yta[y].saknas], [0, 0]);
  }
  for (const d of Object.values(app.varde('bes.dag'))) {
    assert.equal(d.yta.karta.n + d.yta.app.n, d.n);
    for (const g of ['tim', 'in', 'ref']) {
      for (const y of ['karta', 'app']) assert.equal(sum(d.yta[y][g]), d.yta[y].n, g + ' summerar till sidans besök');
      assert.equal(sum(d[g]), d.n, g + ' summerar till dagens besök');
    }
    assert.equal(sum(d.del), d.n);
    assert.equal(d.del.karta, d.yta.karta.n, 'spårkartan är en del, resten är appens');
  }
  // Inga riktiga adresser utöver sidornas egna och kända källor, och inga namn.
  assert.deepEqual(Object.keys(S.yta.karta.in), ['skidspar,pettersson,app']);
  assert.deepEqual(Object.keys(S.yta.app.in), ['snow,pettersson,app']);
  assert.deepEqual(Object.keys(S.yta.karta.kom).sort(), ['direkt', 'facebook,com', 'fb', 'google,com', 'klubben,example']);
  assert.ok(S.yta.karta.grupp.fb > S.yta.karta.lank && S.yta.karta.lank > 0 && S.yta.karta.ater > 0 && S.yta.app.login > 0 && S.appDelar.length >= 4);
  // Exemplet som medlem har ingen Besök-vy.
  const medl = laddaApp({ search: '?demo' });
  assert.doesNotMatch(medl.visa('besok'), /id="besok"/);
  assert.deepEqual(utanNat(app.fel), []);
});

/* ---------- Basstationen (10 december) ---------- */

// En uppställning av basen. medKlocka börjar 28 november 2026 11:00 UTC.
const BAS_U = (x = {}) => Object.assign({ lat: 58.50209911, lon: 13.08803087, h: 160.231, ram: 'ITRF2020', epok: 2026.91, kalla: 'ppk-lidk', fran: Date.UTC(2026, 10, 28, 10), status: 'aktiv', uid: 'uid-admin', namn: 'Admin' }, x);
function medBas(val) {
  const app = medPist(val), basSkrivet = [];
  app.ctx.basAdmin = p => { basSkrivet.push(JSON.parse(JSON.stringify(p))); return Promise.resolve(); };
  app.kor('applyBas')('uppst', { u1: BAS_U(), u0: BAS_U({ lat: 58.5021, status: 'avslutad', fran: Date.UTC(2026, 10, 27), till: Date.UTC(2026, 10, 28, 10), kalla: 'survey-in' }) });
  app.kor('applyBas')('aktiv', 'u1');
  return Object.assign(app, { basSkrivet });
}

test('basen: kontrollpunkter och startade pass får uppställningen som gäller, och ingen när ingen gäller', async () => {
  let app = medBas();
  matPunkt(app);
  await app.kor('rtkSpara()');
  assert.equal(app.skrivet[0][1].bas, 'bas1/u1');
  await app.kor('pistStarta()');
  const passet = () => { const [[k, v]] = Object.entries(app.skickat[0]); assert.match(k, /^pass\/pb100\/[0-9T]{15}$/); return v; };
  assert.equal(app.skickat.length, 1);
  assert.deepEqual(Object.keys(passet()).sort(), ['antenn', 'bas', 'de', 'dh', 'dn', 'start', 'uppdrag']);
  assert.equal(passet().bas, 'bas1/u1');
  // Pekar bas/aktiv på en avslutad, en som saknas eller ett elakt id, följer ingen bas med.
  for (const [aktiv, uppst] of [['u0', undefined], ['u9', undefined], ["x');alert(1);('", { "x');alert(1);('": BAS_U() }], [null, undefined]]) {
    app = medBas();
    if (uppst) app.kor('applyBas')('uppst', uppst);
    app.kor('applyBas')('aktiv', aktiv);
    matPunkt(app);
    await app.kor('rtkSpara()');
    assert.equal('bas' in app.skrivet[0][1], false, 'kontrollpunkt med aktiv=' + aktiv);
    await app.kor('pistStarta()');
    assert.equal('bas' in Object.values(app.skickat[0])[0], false, 'pass med aktiv=' + aktiv);
  }
  // Efterberäknade pass räknas mot Swepos och får ingen.
  assert.doesNotMatch(app.kor('efterBuntar.toString()'), /basAktiv/);
});

test('basen: vyn finns bara för administratörer, och gammalt läge ser gammalt ut', () => {
  const app = medBas();
  app.kor('applyBas')('status', { ts: app.nu() - 30e3, lage: 'last', uppst: 'u1', dist: 0.004, sand: true, fw: '1.0.0' });
  app.visa('bas');
  assert.equal(app.kor('current'), 'start', 'en medlem når inte basvyn');
  app.kor('setAdmin(true,"admin@example,com")');
  let html = app.visa('bas');
  assert.match(html, /<div class="crumb">Admin<\/div><h2>Basstationen<\/h2>/);
  assert.doesNotMatch(html, /EXEMPELDATA|undefined|NaN/);
  assert.match(html, /id="basstatus">[\s\S]*?Låst läge[\s\S]*?Sänder<[\s\S]*?0,4 cm/);
  assert.doesNotMatch(html, /class="card dam-ctrl old" id="basstatus"/);
  assert.match(html, /id="basgaller">[\s\S]*?58,50209911[\s\S]*?ITRF2020 · 2026,91[\s\S]*?Efterberäknad mot Swepos/);
  assert.match(html, /id="bashist">[\s\S]*?<b>gäller<\/b>[\s\S]*?Basens egen inmätning/);
  // Sex minuter utan att basen hörts: streckat, Tyst, och inget "Sänder".
  app.fram(6);
  html = app.visa('bas');
  assert.match(html, /class="card dam-ctrl old" id="basstatus"/);
  assert.match(html, /Tyst[\s\S]*?Hur det är nu är okänt/);
  assert.doesNotMatch(html.slice(html.indexOf('id="basstatus"'), html.indexOf('id="basgaller"')), />Sänder</);
  // Basen läser fortfarande en annan uppställning.
  app.kor('applyBas')('status', { ts: app.nu(), lage: 'last', uppst: 'u0', sand: true });
  assert.match(app.visa('bas'), /Basen använde en annan uppställning \(u0\)/);
  // Utloggningen tömmer allt.
  app.kor('clearApp()');
  assert.equal(app.kor('basAktiv()'), null);
  assert.equal(app.kor('basSt.uppst'), undefined);
});

test('basen: knapparna kör bara basens egna funktioner, också med elaka id', () => {
  const app = medBas();
  app.kor('setAdmin(true,"admin@example,com")');
  const ELAKT = "x');alert(1);('";
  app.kor('applyBas')('forslag', { f1: { ts: app.nu() - 60e3, lat: 58.5021, lon: 13.0880, h: 160.2, n: 3600 }, [ELAKT]: { ts: app.nu(), lat: 58.5, lon: 13.08, h: 160, n: 1 } });
  app.kor('applyBas')('konton', { 'uid-bas1': 'bas1', [ELAKT]: 'bas1' });
  const html = app.visa('bas');
  assert.doesNotMatch(html, /alert/);
  const tillat = ['basNy', 'basAvsluta', 'basInmatning', 'basForslagAnvand', 'basForslagBort', 'basKontoLagg', 'basKontoBort', 'basRam', 'basFormLas', 'hjalp', 'go', 'tillbaka', 'menyHem', 'bakat'];
  for (const kod of onclick(html)) assert.deepEqual(korOnclick(kod, tillat).intrang.filter(x => x[0] !== 'fel'), [], kod);
  assert.deepEqual(onclick(html).flatMap(k => korOnclick(k, tillat).anrop).filter(a => a[0] === 'basForslagAnvand'), [['basForslagAnvand', 'f1']], 'det elaka förslaget visas inte');
});

test('basen: en ny uppställning kräver två tryck, avslutar den gamla och gäller i samma skrivning', async () => {
  const app = medBas();
  app.kor('setAdmin(true,"admin@example,com")');
  app.visa('bas');
  app.kor("Object.assign(basFormLas(),{lat:'58,50209950',lon:'13,08803100',h:'160,241',epok:'2026,91',kalla:'onocoy',text:'  ny bas  '})");
  await app.kor('basNy()');
  assert.deepEqual(app.basSkrivet, [], 'första trycket sparar inget');
  assert.match(app.main(), /Den som gäller nu avslutas\. Tryck en gång till/);
  await app.kor('basNy()');
  const id = 'u' + PASS_ID;
  assert.deepEqual(app.basSkrivet, [{
    [`uppst/bas1/${id}`]: { lat: 58.5020995, lon: 13.088031, h: 160.241, ram: 'ITRF2020', epok: 2026.91, kalla: 'onocoy', fran: app.nu(), status: 'aktiv', uid: 'jag', namn: 'Jag', text: 'ny bas' },
    'aktiv/bas1': id, 'uppst/bas1/u1/status': 'avslutad', 'uppst/bas1/u1/till': { '.sv': 'timestamp' } }]);
  assert.equal(app.kor("basSt.form.lat"), "", "formuläret är tömt");
  // Fel i formuläret sparas inte.
  for (const [falt, v] of [['lat', '59,9'], ['lat', 'norr'], ['h', '0'], ['epok', '26'], ['ram', 'WGS84'], ['kalla', 'gissning']]) {
    app.kor(`Object.assign(basFormLas(),{lat:'58,5021',lon:'13,0880',h:'160,2',ram:'ITRF2020',epok:'2026,91',kalla:'hand'})`);
    app.kor(`basSt.form[${JSON.stringify(falt)}]=${JSON.stringify(v)}`);
    await app.kor('basNy()'); await app.kor('basNy()');
    assert.equal(app.basSkrivet.length, 1, falt + '=' + v + ' ska inte sparas');
  }
  // Ramen fyller i sin epok.
  app.kor("basRam('ETRF2000')"); assert.equal(app.kor('basSt.form.epok'), '2010');
  app.kor("basRam('SWEREF99')"); assert.equal(app.kor('basSt.form.epok'), '1999,5');
});

test('basen: avsluta, inmatningen, förslagen och kontot skriver det reglerna väntar sig', async () => {
  const app = medBas();
  app.kor('setAdmin(true,"admin@example,com")');
  app.visa('bas');
  app.kor('applyBas')('forslag', { f1: { ts: app.nu() - 60e3, lat: 58.50209902, lon: 13.08803101, h: 160.228, n: 3600 } });
  app.kor('applyBas')('inmatning', null);
  for (const fn of ['basAvsluta()', 'basInmatning()', "basForslagBort('f1')", "basKontoBort('uid-bas1')"]) { await app.kor(fn); await app.kor(fn); }
  app.kor("basSt.uidIn=' uid-bas2 '"); await app.kor('basKontoLagg()');
  assert.deepEqual(app.basSkrivet, [
    { 'uppst/bas1/u1/status': 'avslutad', 'uppst/bas1/u1/till': { '.sv': 'timestamp' }, 'aktiv/bas1': null },
    { 'inmatning/bas1': true }, { 'forslag/bas1/f1': null }, { 'konton/uid-bas1': null }, { 'konton/uid-bas2': 'bas1' }]);
  // Använd fyller formuläret, utan att spara.
  app.kor("basForslagAnvand('f1')");
  assert.deepEqual(app.varde('[basSt.form.lat,basSt.form.lon,basSt.form.h,basSt.form.kalla]'), ['58,50209902', '13,08803101', '160,228', 'survey-in']);
  assert.equal(app.basSkrivet.length, 5);
  // En medlem som inte är administratör skriver ingenting.
  app.kor('setAdmin(false,"admin@example,com")');
  for (const fn of ['basAvsluta()', 'basInmatning()']) { await app.kor(fn); await app.kor(fn); }
  assert.equal(app.basSkrivet.length, 5);
});

test('basen: kalibreringen räknas bara på punkter mätta mot uppställningen och sparas en gång', async () => {
  const app = medBas();
  const punkt = (id, x) => [id, Object.assign({ ts: app.nu() - 60e3, n: 30, sd: 0.004, uid: 'jag', namn: 'Jag' }, x)];
  const p4 = app.vid(0.4, 0.6), q4 = app.vid(0.5, 0.5);
  // Barmarken ligger på 130,000 m där punkterna hamnar.
  app.kor('barTaEmot')(BARFIL([p4, q4].map(p => [...app.ruta(p.lat, p.lon), 130000, 3, 10])));
  app.kor('applyKontroll')(Object.fromEntries([
    punkt('-Oa', { lat: p4.lat, lon: p4.lon, h: 130.612, brunn: 4, bas: 'bas1/u1' }),
    punkt('-Ob', { lat: q4.lat, lon: q4.lon, h: 130.6, brunn: 4, bas: 'bas1/u1' }),
    punkt('-Oc', { lat: p4.lat, lon: p4.lon, h: 131.9, brunn: 4, bas: 'bas1/u0' }),
    punkt('-Od', { lat: p4.lat, lon: p4.lon, h: 131.9, brunn: 4 })]));
  assert.doesNotMatch(app.visa('rtk'), /Basens kalibrering/, 'bara administratörer ser kortet');
  app.kor('setAdmin(true,"admin@example,com")');
  const K = app.varde('(()=>{const K=basKalibRakna();return {n:K.n,punkter:K.punkter,rest:K.rest,S:K.S}})()');
  const S = app.varde("kontrollSumma(kontrollList().filter(p=>p.bas==='bas1/u1'))");
  assert.deepEqual(K.S, S, 'samma räkning som kontrollSumma');
  assert.equal(K.punkter, '-Oa,-Ob');
  assert.equal(K.n, 2);
  // Medianen är 45 cm norr, 55 cm öster och 60,6 cm upp; varje punkt avviker lika mycket åt var sitt håll.
  assert.equal(K.rest, '-Oa:-0.05,0.05,0.006;-Ob:0.05,-0.05,-0.006');
  assert.match(app.visa('rtk'), /id="rtkbaskalib"[\s\S]*Punkter mätta mot uppställningen[\s\S]*<b>2<\/b>/);
  await app.kor('basKalibSpara()');
  assert.deepEqual([S.nh, S.ns], [2, 2], 'båda punkterna räknas i höjd och i sidled');
  {
    assert.equal(app.basSkrivet.length, 1);
    const [[adress, d]] = Object.entries(app.basSkrivet[0]);
    assert.equal(adress, `kalib/bas1/u1/k${PASS_ID}`);
    assert.deepEqual(Object.keys(d).sort(), ['de', 'dh', 'dn', 'n', 'namn', 'punkter', 'rest', 'ts', 'uid']);
    assert.deepEqual([d.ts, d.n, d.punkter, d.uid], [{ '.sv': 'timestamp' }, 2, '-Oa,-Ob', 'jag']);
    assert.ok(Math.abs(d.dn - S.dn) < 1e-4 && Math.abs(d.de - S.de) < 1e-4 && Math.abs(d.dh - S.dh) < 1e-4);
  }
  // Utan punkter i sidled sparas inget.
  app.kor('applyKontroll')(Object.fromEntries([punkt('-Oe', { lat: p4.lat, lon: p4.lon, h: 130.612, bas: 'bas1/u1' })]));
  await app.kor('basKalibSpara()');
  assert.equal(app.basSkrivet.length, 1);
  assert.match(app.visa('rtk'), /Det behövs minst en punkt på mätt mark/);
});

test('basen: ?demo visar en påhittad bas och skriver ingenting', async () => {
  const app = medKlocka(undefined, { search: '?demo=admin' }), skrivet = [];
  app.ctx.basAdmin = p => { skrivet.push(p); return Promise.resolve(); };
  let html = app.visa('bas');
  assert.match(html, /EXEMPELDATA · en påhittad bas/);
  assert.match(html, /Efterberäknad mot LIDK/);
  app.kor('applyBas')('uppst', { riktig: BAS_U() });
  assert.equal(app.kor("basSt.uppst.riktig"), undefined, 'riktiga uppställningar tas inte in i ?demo');
  await app.kor('basInmatning()'); await app.kor('basInmatning()');
  assert.equal(app.kor('basSt.inmatning'), true);
  assert.deepEqual(skrivet, []);
  assert.deepEqual(utanNat(app.fel), []);
});

/* ---------- Fasen: startar, stannar, väntar (12 december) ----------
   Starten tog åtta minuter 12 december, och kanonen såg stoppad ut hela
   tiden. Fasen läses ur styrsystemets händelser, som bryggan skickar de tio
   senaste av. Kanonen i live() är SGC400-3, alltså adress 5, vid brunn 7. */
const GSS = NU - 20000;   // styrsystemets klocka i live()
const hand = (min, text, namn = '2 5 7', maskin = 'Autonomous Snowgun') => ({ tid: lok(GSS - min * 60000), maskin, namn, text });
function fasApp(k415, handelser, enhet = {}, val) {
  const app = laddaApp(val);
  const l = live(NU, { handelser });
  Object.assign(l.enheter['SGC400-3'], { k415, flode: k415 === 6 ? 8.3 : 0 }, enhet);
  app.kor('applyLive')(l);
  return app;
}
const lagePa = app => app.varde("(()=>{const m=mapUnitState(cannons[0]);return {kor:m.kor,fel:m.fel,fas:m.fas&&m.fas.k,txt:m.txt,col:m.col}})()");

test('fasen: en kanon som startar visas som Startar, inte som stoppad', () => {
  // Som i loggboken 12 december: stopping phase, waiting, starting phase.
  const app = fasApp(11, [hand(8, 'starting phase'), hand(9, 'waiting'), hand(12, 'stopping phase')]);
  const m = lagePa(app);
  assert.equal(m.fas, 'start');
  assert.equal(m.kor, false, 'en kanon som startar räknas inte som körande');
  assert.match(m.txt, /^Startar sedan \d\d:\d\d \(8 min\)$/);
  assert.equal(m.col, '#34d399');
  const kort = app.visa('cannons');
  assert.match(kort, /class="chip s-run fas"[^>]*><span class="d"><\/span>Startar</);
  assert.doesNotMatch(kort, korChip);
  assert.match(app.visa('overview'), /0 kör just nu · 1 startar/);
  app.kor("openUnit('K5')");
  assert.match(app.main(), /id="enhetfas"[^>]*>Startar sedan \d\d:\d\d \(8 min\)</);
  assert.deepEqual(app.fel, []);
});

test('fasen: den nyaste händelsen för enheten gäller, i vilken ordning de än kommer', () => {
  // Starten är klar: "normal running" är nyare än "starting phase".
  for (const H of [[hand(1, 'normal running'), hand(9, 'starting phase')], [hand(9, 'starting phase'), hand(1, 'normal running')]]) {
    const m = lagePa(fasApp(6, H));
    assert.deepEqual([m.fas, m.kor, m.txt], [null, true, 'Kör']);
  }
  // Ett läge som appen inte känner, utan fas: som förut.
  assert.deepEqual(lagePa(fasApp(11, [hand(1, 'not equipped', '2 5')])).txt, 'Hörs, kör inte');
});

test('fasen: stoppfasen visas också när lägestalet ännu säger kör', () => {
  const app = fasApp(6, [hand(2, 'stopping phase'), hand(60, 'normal running')]);
  const m = lagePa(app);
  assert.deepEqual([m.fas, m.kor, m.col], ['stopp', false, '#60a5fa']);
  assert.match(m.txt, /^Stannar sedan \d\d:\d\d \(2 min\)$/);
  assert.match(app.visa('cannons'), /class="chip s-standby fas"[^>]*><span class="d"><\/span>Stannar</);
});

test('fasen: Väntar gäller tills något annat händer, men aldrig över Kör', () => {
  const m = lagePa(fasApp(11, [hand(180, 'waiting')]));
  assert.equal(m.fas, 'vantar');
  assert.match(m.txt, /^Väntar sedan \d\d:\d\d$/, 'ingen minuträkning på en väntan');
  assert.equal(lagePa(fasApp(6, [hand(180, 'waiting')])).txt, 'Kör');
});

test('fasen: en start eller ett stopp som stått i en halvtimme visas inte längre', () => {
  assert.equal(lagePa(fasApp(11, [hand(29, 'starting phase')])).fas, 'start');
  assert.deepEqual(lagePa(fasApp(11, [hand(30, 'starting phase')])), { kor: false, fel: false, fas: null, txt: 'Hörs, kör inte', col: '#60a5fa' });
  assert.equal(lagePa(fasApp(11, [hand(31, 'stopping phase')])).fas, null);
});

test('fasen: fel och stoppad går alltid före loggen', () => {
  assert.deepEqual(lagePa(fasApp(1, [hand(1, 'starting phase')])), { kor: false, fel: true, fas: null, txt: 'Fel', col: '#f87171' });
  const stoppad = fasApp(2, [hand(1, 'starting phase')]);
  assert.equal(lagePa(stoppad).fas, null);
  assert.match(stoppad.visa('cannons'), /<span class="d"><\/span>Stoppad</);
});

test('fasen: bara enhetens egna rader räknas', () => {
  // En annan kanon, väderstationen, ett namn utan adress och en annan sorts maskin.
  const H = [hand(1, 'starting phase', '2 4 13'), hand(1, 'starting phase', '13', 'weather station'), hand(1, 'starting phase', ''),
    hand(1, 'starting phase', '2 5 7', 'Water departure'), hand(1, 'Appeared  S ACCESS 300 ( adr = 5)   to 7', '')];
  assert.equal(lagePa(fasApp(11, H)).fas, null);
  // Text som inte är en fas, också en som heter som något i JavaScript.
  for (const t of ['__proto__', 'constructor', 'toString', '<img src=x onerror=alert(1)>', ''])
    assert.equal(lagePa(fasApp(11, [hand(1, t)])).fas, null, t);
  // Stora bokstäver och blanksteg runt om: databasen fyller ut med blanksteg.
  assert.equal(lagePa(fasApp(11, [hand(1, '  Starting Phase  ', ' 2 5 7 ')])).fas, 'start');
});

test('fasen: en tyst enhet och gammal data visar ingen fas', () => {
  const tyst = fasApp(11, [hand(1, 'starting phase')], { senastHord: lok(NU - 3600e3) });
  assert.deepEqual([lagePa(tyst).fas, lagePa(tyst).txt], [null, 'Tyst']);
  // Bryggan tystnar: fasen får inte stå kvar som om den gällde nu.
  let t = NU;
  const app = fasApp(11, [hand(1, 'starting phase')], {}, { nu: () => t });
  assert.equal(lagePa(app).fas, 'start');
  t += 30 * 60000;
  assert.equal(app.kor('dataOld()'), true);
  assert.equal(lagePa(app).fas, null);
  assert.doesNotMatch(app.visa('cannons'), /Startar/);
});

test('fasen: en kanon som startar igen är inte röd för att larmet om stoppet står kvar', () => {
  const larm = { 'enhet-SGC400-3': { typ: 'enhet', titel: 'Kanon 5 har stannat', text: 'Brunn 7.', sedan: NU - 600e3 } };
  const startar = fasApp(11, [hand(3, 'starting phase')]);
  startar.kor('applyLarmlage')(larm);
  assert.deepEqual([lagePa(startar).fel, lagePa(startar).fas], [false, 'start']);
  // Väntar den bara, eller står utan fas, är larmet det som gäller.
  for (const H of [[hand(3, 'waiting')], []]) {
    const app = fasApp(11, H); app.kor('applyLarmlage')(larm);
    assert.deepEqual([lagePa(app).fel, lagePa(app).fas, lagePa(app).txt], [true, null, 'Larm']);
  }
});

test('fasen: administratören ser lägestalet, så att koderna går att lära sig', () => {
  const app = fasApp(4, [hand(3, 'starting phase')]);
  app.kor("openUnit('K5')");
  assert.doesNotMatch(app.main(), /lägestal/);
  app.kor('setAdmin(true,"admin@example,com")'); app.kor("openUnit('K5')");
  assert.match(app.main(), /n° 3 på SGC400 · lägestal 4</);
});

test('kartan: förklaringen ligger bakom frågetecknet, och teckenförklaringen har fasen', () => {
  const app = laddaApp();
  app.kor('applyLive')(live());
  const html = app.visa('map');
  assert.match(html, /onclick="hjalp\('karta'\)"/);
  assert.doesNotMatch(html, /class="note"/, 'ingen löpande förklaring under kartan');
  assert.match(html, /<i class="fas"[^>]*><\/i><span class="muted small">Startar eller stannar</);
  assert.match(app.kor('HJALP.karta.p.join(" ")'), /startar eller stannar<\/b> pulserar/);
  assert.match(app.kor('HJALP.fas.p.join(" ")'), /starting phase, stopping phase och waiting/);
});

/* ---------- öppettider och stängningar (förslag 9, Admin → Anslagstavlan) ---------- */

// Ett klockslag i svensk vintertid, december 2026 om inget annat sägs.
const svKl = (dag, tim, min = 0, man = 11) => Date.UTC(2026, man, dag, tim - 1, min);
/* En inloggad administratör lördag 12 december 14:00, med en låtsasdatabas:
   det appen skriver kommer tillbaka, som från lyssnaren på den publika delen. */
function medOppet({ admin = true, oppet = {}, last = true, val = {} } = {}) {
  let t = svKl(12, 14), svar = () => Promise.resolve();
  const kopia = x => JSON.parse(JSON.stringify(x));
  const app = laddaApp(Object.assign({ nu: () => t }, val)), skrivet = [], db = kopia(oppet);
  app.ctx.pubSkriv = (p, d) => {
    skrivet.push([p, d && kopia(d)]);
    return svar().then(() => {
      const [, gren, id] = p.split('/'), v = d && Object.assign(kopia(d), { t });
      if (gren === 'ord') { if (v) db.ord = v; else delete db.ord; }
      else { db.stangning = db.stangning || {}; if (v) db.stangning[id] = v; else delete db.stangning[id]; }
      app.kor('applyPub')({ oppet: kopia(db) });
    });
  };
  if (admin) app.kor('setAdmin(true,"admin@example,com")');
  if (last) app.kor('applyPub')({ oppet: kopia(db) });
  return Object.assign(app, { skrivet, db, nu: () => t, stall: x => { t = x; }, svaraMed: f => { svar = f; },
    kort: () => app.kor('opKortHTML()'), blad: () => app.kor('opBladHTML()'), sist: () => skrivet.at(-1), besked: () => app.kor('op.msg'),
    // Statusraden i en bit HTML: klass, rubrik, text och den egna raden.
    st: html => { const m = /<div class="op-st (\w+)"><i><\/i><div><b>([^<]*)<\/b>(?:<span>([^<]*)<\/span>)?(?:<span class="egen">([^<]*)<\/span>)?/.exec(html); return m && [m[1], m[2], m[3] || '', m[4] || '']; },
    dygn: x => app.kor('Oppettid.sv')(x).dygn });
}
const OP_FALT = ['orsak', 'omf', 'fran', 'till', 'rad', 'notis', 't'];

test('öppettider: administratören ser läget, stänger spåret nu, ångrar och öppnar igen med två tryck', async () => {
  const app = medOppet(), T = app.nu();
  const html = app.visa('anslag');
  assert.deepEqual([...html.matchAll(/<div class="card[^"]*"(?: style="[^"]*")? id="(\w+)"/g)].map(m => m[1]), ['opstatus', 'opstang', 'opord', 'pistanslag']);
  assert.match(html, /<div id="op_kort"><div class="card" id="opstatus">/);
  assert.deepEqual(app.st(html), ['oppet', 'Öppet till 22', '', '']);
  assert.match(html, /Inga stängningar är inlagda\. Spåret följer de ordinarie tiderna\./);
  assert.match(html, /<b[^>]*>Alla dagar 06–22<\/b>/);
  assert.deepEqual(onclick(app.kort()), ["hjalp('opstatus')", "opOppna('ny')", "hjalp('opstang')", "hjalp('opord')", 'opOrdBlad()']);
  for (const id of ['opstatus', 'opstang', 'opord', 'ophela', 'oppist', 'opsasong', 'opoppnar', 'oprad', 'opnotis']) assert.ok(app.kor(`hjalpKnapp('${id}')`).includes(`hjalp('${id}')`), id);

  // Rutan: sex anledningar, och ingenting sparas utan en.
  app.kor("opOppna('ny')");
  assert.equal(app.kor('op.blad'), 'stang');
  let blad = app.blad();
  assert.match(blad, /<h3>Stäng spåret<\/h3>/);
  assert.deepEqual(onclick(blad).filter(k => k.startsWith("opSatt('orsak'")), ['sno', 'brist', 'even', 'pist', 'annat', 'sasong'].map(o => `opSatt('orsak','${o}')`));
  assert.deepEqual([...blad.matchAll(/class="op-chip(?: on)?" onclick[^>]*>([^<]*)</g)].map(m => m[1]), ['Snöproduktion', 'Snöbrist', 'Evenemang', 'Pistning', 'Annat', 'Säsongen är slut']);
  assert.match(blad, /Välj en anledning, så skriver appen texten\./);
  await app.kor('opSpara()');
  assert.equal(app.kor('op.f.fel'), 'Välj en anledning.');
  assert.match(app.blad(), /<p class="mt-msg fel" role="alert">Välj en anledning\.<\/p>/);
  assert.deepEqual(app.skrivet, []);

  // Snöproduktion från nu. Förvalet för öppningen är nästa ordinarie öppning, och förhandsvisningen är appens egen text.
  app.kor("opSatt('orsak','sno')");
  blad = app.blad();
  assert.match(blad, /<q>Stängt för snöproduktion\. Öppnar söndag 06:00\.<\/q><small>På Spårkartan, direkt<\/small>/);
  assert.deepEqual(app.st(blad), ['stangt', 'Stängt – öppnar i morgon 06', 'Snöproduktion pågår.', '']);
  assert.match(blad, />Stäng spåret nu<\/button>/);
  assert.doesNotMatch(blad, /Ta bort stängningen/);
  // Öppnar tisdag 06 i stället.
  app.kor(`opSatt('tilldag','${app.dygn(T) + 3}')`);
  assert.match(app.blad(), /<q>Stängt för snöproduktion\. Öppnar tisdag 06:00\.<\/q>/);
  assert.match(app.blad(), /<option value="\d+" selected>tis 15\/12<\/option>/);
  await app.kor('opSpara()');
  assert.equal(app.skrivet.length, 1, app.kor('op.f&&op.f.fel'));
  const [adress, data] = app.sist(), id = adress.split('/')[2];
  assert.match(adress, /^oppet\/stangning\/s[a-z0-9]{6,20}$/);
  assert.deepEqual(data, { orsak: 'sno', omf: 'hela', fran: T, till: svKl(15, 6), t: SERVERTID });
  assert.equal(app.kor('op.blad'), '', 'rutan stängs');
  let kort = app.kort();
  assert.match(kort, /<p class="mt-msg " role="status">Spåret är stängt\. Gästerna ser det direkt\. En notis går ut till gästerna\. <button class="linkbtn"[^>]*onclick="opAngra\(\)">Ångra<\/button><\/p>/);
  assert.deepEqual(app.st(kort), ['stangt', 'Stängt – öppnar tisdag 06', 'Snöproduktion pågår.', '']);
  assert.match(kort, new RegExp(`onclick="opOppnaNu\\(\\)">Öppna nu</button><button class="linkbtn fram" onclick="opOppna\\('forlang',&quot;${id}&quot;\\)">Förläng</button>`));
  assert.match(kort, /<b>Snöproduktion<\/b><span class="op-marke pagar">Pågår<\/span><\/div>\s*<div class="op-tid">Hela spåret · lör 12\/12 14:00 – tis 15\/12 06:00<\/div>/);
  assert.match(kort, />Lägg in en stängning till<\/button>/);

  // Ångra den närmaste minuten: stängningen tas bort igen.
  await app.kor('opAngra()');
  assert.deepEqual(app.sist(), [adress, null]);
  assert.deepEqual(app.st(app.kort()), ['oppet', 'Öppet till 22', '', '']);
  assert.match(app.kort(), /role="status">Ångrat\.<\/p>/);
  await app.kor('opAngra()');
  assert.equal(app.skrivet.length, 2, 'det finns inget mer att ångra');

  // En ny, och efter en minut går den inte längre att ångra.
  app.kor("opOppna('ny')"); app.kor("opSatt('orsak','sno')"); await app.kor('opSpara()');
  const [adr2] = app.sist();
  app.stall(T + 61e3);
  assert.doesNotMatch(app.kort(), /opAngra/);
  await app.kor('opAngra()');
  assert.equal(app.skrivet.length, 3);
  // Öppna nu kräver två tryck. Stängningen får sin sluttid satt till nu och ligger kvar som historik.
  app.stall(T + 3600e3);
  await app.kor('opOppnaNu()');
  assert.equal(app.skrivet.length, 3, 'första trycket frågar bara');
  assert.match(app.kort(), /onclick="opOppnaNu\(\)">Tryck igen<\/button>/);
  await app.kor('opOppnaNu()');
  assert.deepEqual(app.sist(), [adr2, { orsak: 'sno', omf: 'hela', fran: T, till: T + 3600e3, t: SERVERTID }]);
  assert.match(app.kort(), /role="status">Spåret är öppet igen\. Gästerna ser det direkt\. En notis går ut till gästerna\. <button/);
  assert.deepEqual(app.st(app.kort()), ['oppet', 'Öppet till 22', '', '']);
  assert.match(app.kort(), /onclick="opTidigare\(\)">Visa tidigare \(1\)<\/button>/);
  assert.doesNotMatch(app.kort(), /op-post/);
  app.kor('opTidigare()');
  assert.match(app.kort(), /<div class="op-post forbi"><div class="op-topp"><b>Snöproduktion<\/b><\/div>/);
  // Aldrig vem som stängde, och inget annat än det reglerna känner.
  for (const [, d] of app.skrivet) if (d) assert.deepEqual(Object.keys(d).filter(k => !OP_FALT.includes(k)), []);
  assert.deepEqual(utanNat(app.fel), []);
});

test('öppettider: en stängning senare på delar av spåret, med egen rad, ändras och tas bort före start', async () => {
  const app = medOppet(), T = app.nu(), g = app.dygn(T);
  app.visa('anslag');
  // Ett evenemang på delar av spåret lördag om en vecka, 10–14.
  app.kor("opOppna('ny')"); app.kor("opSatt('orsak','even')"); app.kor("opSatt('omf','delar')"); app.kor("opSatt('start','tid')");
  assert.equal(app.kor('op.f.fran'), svKl(12, 14, 30), 'förvalet är nästa halvtimme');
  app.kor(`opSatt('frandag','${g + 7}')`); app.kor("opSatt('frantid','600')");
  assert.equal(app.kor('op.f.till'), svKl(20, 6), 'öppningen följer med tills man själv har valt en');
  app.kor(`opSatt('tilldag','${g + 7}')`); app.kor("opSatt('tilltid','840')");
  app.kor(`opSatt('frantid','630')`); app.kor("opSatt('frantid','600')");
  assert.equal(app.kor('op.f.till'), svKl(19, 14), 'en öppning man själv har valt står kvar');
  app.kor("opRad('  Följ <b>skyltarna</b> vid starten.  ')");
  let blad = app.blad();
  assert.match(blad, /<q>Delar av spåret stängda för ett evenemang från lördag 19\/12 10:00\. Hela spåret öppet igen lördag 19\/12 14:00\. Följ &lt;b&gt;skyltarna&lt;\/b&gt; vid starten\.<\/q>/);
  assert.match(blad, /<small>På Spårkartan fram till lördag 19\/12 10:00<\/small>[\s\S]*<small>Medan delar är stängda<\/small><div class="op-st delvis"><i><\/i><div><b>Delvis öppet till 22<\/b>/);
  assert.match(blad, /<div class="op-etik">Hela spåret öppet igen <button class="hj-knapp"/);
  assert.match(blad, />Lägg in stängningen<\/button>/);
  await app.kor('opSpara()');
  const [adr, d] = app.sist(), id = adr.split('/')[2];
  const even = { orsak: 'even', omf: 'delar', fran: svKl(19, 10), till: svKl(19, 14), rad: 'Följ <b>skyltarna</b> vid starten.', t: SERVERTID };
  assert.deepEqual(d, even);
  assert.equal(app.besked(), 'Stängningen är inlagd. Gästerna ser det direkt. Notisen till gästerna går när stängningen börjar.');
  // Raden förvarnar (det är mindre än sju dygn dit), och texten ur databasen visas som text.
  let kort = app.kort();
  assert.equal(app.st(kort)[1], 'Öppet till 22');
  assert.match(kort, /<span class="egen">Följ &lt;b&gt;skyltarna&lt;\/b&gt; vid starten\.<\/span>/);
  assert.match(kort, /<span class="op-marke kommer">Kommer<\/span><\/div>\s*<div class="op-tid">Delar av spåret · lör 19\/12 10:00–14:00<\/div><div class="op-txt">Följ &lt;b&gt;/);
  assert.deepEqual(onclick(kort).filter(k => /^op(Oppna|Dela|OppnaNu)\(/.test(k)), ["opOppna('ny')", `opOppna('andra',"${id}")`, `opDela("${id}")`]);

  // Ändra: fälten är ifyllda. Pistning gäller alltid hela spåret, vad som än stod valt.
  app.kor(`opOppna('andra',${JSON.stringify(id)})`);
  blad = app.blad();
  assert.match(blad, /<h3>Ändra stängningen<\/h3>/);
  assert.match(blad, /class="op-chip on" onclick="opSatt\('orsak','even'\)"/);
  assert.match(blad, /value="Följ &lt;b&gt;skyltarna&lt;\/b&gt; vid starten\."/);
  assert.match(blad, />Spara<\/button><button class="linkbtn"[^>]*onclick="opTaBort\(\)">Ta bort stängningen<\/button>/);
  app.kor("opSatt('orsak','pist')");
  assert.match(app.blad(), /<div class="op-etik">Gäller<\/div><div class="op-fast"><span>Hela spåret<\/span><button class="hj-knapp" onclick="hjalp\('oppist'\)"/);
  assert.doesNotMatch(app.blad(), /opSatt\('omf'/);
  await app.kor('opSpara()');
  const pist = Object.assign({}, even, { orsak: 'pist', omf: 'hela' });
  assert.deepEqual(app.sist(), [adr, pist]);
  assert.equal(app.besked(), 'Sparat. Gästerna ser ändringen direkt. Notisen till gästerna går när stängningen börjar.');
  // Ta bort går med två tryck.
  app.kor(`opOppna('andra',${JSON.stringify(id)})`);
  await app.kor('opTaBort()');
  assert.equal(app.skrivet.length, 2);
  assert.match(app.blad(), />Tryck igen för att ta bort<\/button>/);
  await app.kor('opTaBort()');
  assert.deepEqual(app.sist(), [adr, null]);
  assert.equal(app.besked(), 'Stängningen är borttagen.');
  assert.equal(app.kor('op.blad'), '');
  // Ångra lägger tillbaka den som den var.
  await app.kor('opAngra()');
  assert.deepEqual(app.sist(), [adr, pist]);
  // När den har börjat går den inte längre att ta bort: då är det Öppna nu som gäller.
  app.kor(`opOppna('andra',${JSON.stringify(id)})`);
  app.stall(svKl(19, 11));
  await app.kor('opTaBort()'); await app.kor('opTaBort()');
  assert.equal(app.kor('op.f.fel'), 'Stängningen har börjat och går inte att ta bort. Öppna spåret i stället.');
  assert.equal(app.skrivet.length, 4);
  app.kor('opStang()');
  app.kor(`opOppna('andra',${JSON.stringify(id)})`);
  assert.match(app.blad(), /<div class="op-fast"><span>Stängde lördag 10:00<\/span><\/div>/);
  assert.doesNotMatch(app.blad(), /opTaBort|opSatt\('start'/);
  app.kor("opSatt('frantid','720')"); app.kor("opSatt('start','nu')");
  assert.equal(app.kor('op.f.fran'), svKl(19, 10), 'en stängning som har börjat kan inte flyttas');
  // Dela: appens text och den egna raden, med länken till Spårkartan.
  app.kor('opStang()'); app.kor(`opDela(${JSON.stringify(id)})`);
  assert.equal(app.kor('dela.text'), 'Stängt för pistning. Öppnar lördag 14:00. Följ <b>skyltarna</b> vid starten.\n\nSpår och väder just nu: https://skidspar.pettersson.app/?fb');
  assert.match(app.visa('anslag'), /id="dela_ruta"/);
  assert.deepEqual(utanNat(app.fel), []);
});

test('öppettider: utan öppningstid, sätt en tid, förläng, och säsongens slut', async () => {
  const app = medOppet(), T = app.nu(), g = app.dygn(T);
  app.visa('anslag');
  // Snöbrist: förvalet är Vet inte än, och ingen öppningstid sparas.
  app.kor("opOppna('ny')"); app.kor("opSatt('orsak','brist')");
  assert.equal(app.kor('op.f.slut'), 'vetinte');
  assert.match(app.blad(), /<q>Stängt på grund av snöbrist\. Vi säger till här när spåret öppnar igen\.<\/q>/);
  assert.doesNotMatch(app.blad(), /opSatt\('tilltid'/);
  await app.kor('opSpara()');
  const [adr, d] = app.sist(), id = adr.split('/')[2];
  assert.deepEqual(d, { orsak: 'brist', omf: 'hela', fran: T, t: SERVERTID });
  let kort = app.kort();
  assert.deepEqual(app.st(kort), ['stangt', 'Stängt tills vidare', 'Det är för lite snö i spåret. Vi säger till här när spåret öppnar igen.', '']);
  assert.match(kort, />Öppna nu<\/button><button class="linkbtn fram"[^>]*>Sätt öppningstid<\/button>/);
  assert.match(kort, /<div class="op-tid">Hela spåret · lör 12\/12 14:00 – tills vidare<\/div>/);
  // En stängning till får inte ligga över den.
  app.kor("opOppna('ny')"); app.kor("opSatt('orsak','even')"); app.kor("opSatt('start','tid')"); app.kor(`opSatt('frandag','${g + 2}')`);
  await app.kor('opSpara()');
  assert.equal(app.kor('op.f.fel'), 'Det finns redan en stängning under den tiden. Ändra den i stället.');
  assert.equal(app.skrivet.length, 1);
  app.kor('opStang()');
  // Sätt öppningstid: rutan öppnas med Dag och tid valt, och knappar för ett och två dygn till.
  app.kor(`opOppna('forlang',${JSON.stringify(id)})`);
  let blad = app.blad();
  assert.match(blad, /<h3>Sätt öppningstid<\/h3>/);
  assert.match(blad, /Snöbrist · stängt sedan lördag 14:00/);
  assert.doesNotMatch(blad, /op-chip on|opSatt\('orsak'|opSatt\('start'/);
  assert.equal(app.kor('op.f.slut'), 'tid');
  assert.equal(app.kor('op.f.till'), svKl(13, 6));
  app.kor("opSatt('plus',2)"); app.kor("opSatt('plus',7)"); app.kor("opSatt('orsak','sno')");
  assert.deepEqual(app.varde('[op.f.till,op.f.orsak]'), [svKl(15, 6), 'brist']);
  // Mitt i natten: rutan säger att spåret öppnar vid nästa ordinarie öppning.
  app.kor("opSatt('tilltid','180')");
  assert.match(app.blad(), /Det är natt då\. Spåret öppnar vid nästa ordinarie öppning, 06\./);
  assert.match(app.blad(), /<q>Stängt på grund av snöbrist\. Öppnar tisdag 06:00\.<\/q>/);
  await app.kor('opSpara()');
  assert.deepEqual(app.sist(), [adr, { orsak: 'brist', omf: 'hela', fran: T, till: svKl(15, 3), t: SERVERTID }]);
  assert.match(app.kort(), />Öppna nu<\/button><button class="linkbtn fram"[^>]*>Förläng<\/button>/);
  app.kor(`opOppna('forlang',${JSON.stringify(id)})`);
  assert.match(app.blad(), /<h3>Förläng stängningen<\/h3>/);
  app.kor('opStang()');
  // På kvällen avslutas stängningen, och spåret öppnar som vanligt på morgonen.
  app.stall(svKl(12, 23));
  assert.match(app.kort(), />Avsluta stängningen<\/button>/);
  await app.kor('opOppnaNu()'); await app.kor('opOppnaNu()');
  assert.equal(app.sist()[1].till, svKl(12, 23));
  assert.equal(app.besked(), 'Stängningen är avslutad. Spåret öppnar i morgon 06 som vanligt. En notis går ut till gästerna.');
  assert.deepEqual(app.st(app.kort()).slice(0, 2), ['natt', 'Stängt för natten – öppnar 06']);

  // Säsongen är slut: hela spåret, ingen öppningstid att välja.
  app.stall(svKl(13, 12));
  app.kor("opOppna('ny')"); app.kor("opSatt('omf','delar')"); app.kor("opSatt('orsak','sasong')");
  blad = app.blad();
  assert.match(blad, /<div class="op-etik">Öppnar igen<\/div><div class="op-fast"><span>När någon öppnar spåret igen<\/span><button class="hj-knapp" onclick="hjalp\('opsasong'\)"/);
  assert.doesNotMatch(blad, /opSatt\('slut'|opSatt\('omf'|opSatt\('tilltid'/);
  assert.match(blad, /<q>Säsongen är slut\.<\/q>/);
  assert.match(blad, />Avsluta säsongen nu<\/button>/);
  await app.kor('opSpara()');
  assert.deepEqual(app.sist()[1], { orsak: 'sasong', omf: 'hela', fran: svKl(13, 12), t: SERVERTID });
  assert.equal(app.besked(), 'Säsongen är avslutad. Gästerna ser det direkt. En notis går ut till gästerna.');
  kort = app.kort();
  assert.deepEqual(app.st(kort), ['sasong', 'Stängt för säsongen', 'Vi säger till här när spåret öppnar igen.', '']);
  assert.match(kort, /onclick="opOppnaNu\(\)">Öppna spåret igen<\/button><\/div>/);
  assert.doesNotMatch(kort, /Förläng|Sätt öppningstid/);
  assert.deepEqual(utanNat(app.fel), []);
});

test('öppettider: rutan vägrar tider som har varit, och säger varför', async () => {
  const app = medOppet(), T = app.nu(), g = app.dygn(T);
  app.visa('anslag');
  app.kor("opOppna('ny')"); app.kor("opSatt('orsak','sno')");
  // Öppningen före stängningen.
  app.kor(`opSatt('tilldag','${g}')`); app.kor("opSatt('tilltid','600')");
  assert.match(app.blad(), /Välj en tid för öppningen som ligger efter stängningen\./);
  await app.kor('opSpara()');
  assert.equal(app.kor('op.f.fel'), 'Spåret måste öppna efter att det har stängt.');
  // En starttid som redan har varit.
  app.kor("opSatt('start','tid')"); app.kor("opSatt('frantid','600')"); app.kor(`opSatt('tilldag','${g + 1}')`);
  await app.kor('opSpara()');
  assert.equal(app.kor('op.f.fel'), 'Tiden då stängningen börjar har redan varit. Välj Nu.');
  // Mer än ett år fram tar reglerna inte emot.
  app.kor("opSatt('start','nu')"); app.kor(`opSatt('tilldag','${g + 400}')`);
  await app.kor('opSpara()');
  assert.equal(app.kor('op.f.fel'), 'En stängning kan läggas in högst ett år fram.');
  // Påhittade fält och värden tas inte emot.
  const fore = app.varde('op.f');
  for (const [k, v] of [['orsak', 'fest'], ['orsak', 'constructor'], ['omf', 'halva'], ['start', 'i går'], ['slut', 'aldrig'], ['tilldag', 'x'], ['tilltid', ''], ['plus', 99], ['uid', 'jag'], ['fel', 'x']])
    app.kor('opSatt')(k, v);
  assert.deepEqual(app.varde('op.f'), fore);
  assert.deepEqual(app.skrivet, []);
  // Säger databasen nej står rutan kvar med felet, och ingenting ser sparat ut.
  app.kor(`opSatt('tilldag','${g + 1}')`);
  app.svaraMed(() => Promise.reject(Object.assign(new Error('nej'), { code: 'PERMISSION_DENIED' })));
  await app.kor('opSpara()');
  assert.equal(app.kor('op.blad'), 'stang');
  assert.match(app.kor('op.f.fel'), /^Kunde inte spara: databasen sa nej/);
  assert.deepEqual(app.st(app.kort()), ['oppet', 'Öppet till 22', '', '']);
  assert.deepEqual(utanNat(app.fel), []);
});

test('öppettider: de ordinarie tiderna ställs in av en administratör, och går att ångra', async () => {
  const app = medOppet(); app.visa('anslag');
  app.kor('opOrdBlad()');
  const blad = app.blad();
  assert.match(blad, /<h3>Ordinarie öppettider<\/h3>/);
  assert.match(blad, /<select id="op_ofran"[^>]*>[\s\S]*?<option value="360" selected>06:00<\/option>/);
  assert.match(blad, /<select id="op_otill"[^>]*>[\s\S]*?<option value="1320" selected>22:00<\/option>[\s\S]*<option value="1440">24:00<\/option><\/select>/);
  app.kor("opOrdSatt('fran','1380')");
  await app.kor('opOrdSpara()');
  assert.equal(app.kor('op.ord.fel'), 'Spåret måste stänga efter att det har öppnat.');
  assert.deepEqual(app.skrivet, []);
  app.kor("opOrdSatt('fran','420')"); app.kor("opOrdSatt('till','1290')");
  app.kor("opOrdSatt('till','halv tio')"); app.kor("opOrdSatt('t','5')"); app.kor("opOrdSatt('fran','')");
  await app.kor('opOrdSpara()');
  assert.deepEqual(app.sist(), ['oppet/ord', { fran: 420, till: 1290, t: SERVERTID }]);
  assert.match(app.kort(), /<b[^>]*>Alla dagar 07–21:30<\/b>/);
  assert.equal(app.besked(), 'Ordinarie öppettider är nu 07–21:30, alla dagar.');
  assert.deepEqual(app.st(app.kort()), ['oppet', 'Öppet till 21:30', '', '']);
  // Ångra: inget var inställt förut, så inställningen tas bort och 06–22 gäller igen.
  await app.kor('opAngra()');
  assert.deepEqual(app.sist(), ['oppet/ord', null]);
  assert.match(app.kort(), /Alla dagar 06–22/);
  // Var något inställt skrivs det tillbaka.
  const forr = medOppet({ oppet: { ord: { fran: 300, till: 1380, t: 1 } } }); forr.visa('anslag');
  forr.kor('opOrdBlad()'); forr.kor("opOrdSatt('till','1440')");
  await forr.kor('opOrdSpara()');
  assert.equal(forr.besked(), 'Ordinarie öppettider är nu 05–24, alla dagar.');
  await forr.kor('opAngra()');
  assert.deepEqual(forr.sist(), ['oppet/ord', { fran: 300, till: 1380, t: SERVERTID }]);
  assert.deepEqual(utanNat(app.fel.concat(forr.fel)), []);
});

test('öppettider: bara administratörer stänger spåret, och ?demo ändrar bara det som står på skärmen', async () => {
  const stangd = { stangning: { s1: { orsak: 'sno', omf: 'hela', fran: Date.UTC(2026, 10, 28, 9), till: Date.UTC(2026, 11, 1, 5), t: 1 } } };
  // En förare som får mäta men inte är administratör skriver på anslagstavlan, men stänger inte spåret.
  const forare = medPist();
  forare.kor('applyPub')({ oppet: stangd });
  for (const vy of ['efter', 'anslag', 'pistinst', 'panel']) assert.doesNotMatch(forare.visa(vy), /op_kort|opOppna|opOrdBlad|Stäng spåret|Spåret just nu/, vy);
  assert.match(forare.visa('efter'), /id="pistanslag"/, 'tavlan har föraren kvar');
  assert.equal(forare.kor('opKortHTML()'), '');
  forare.kor("opOppna('ny')"); forare.kor("opOppna('andra','s1')"); forare.kor('opOrdBlad()');
  assert.equal(forare.kor('op.blad'), '');
  await forare.kor('opOppnaNu()'); await forare.kor('opOppnaNu()');
  forare.kor("op.blad='stang';op.f={lage:'ny',id:'',orsak:'sno',omf:'hela',startad:false,start:'nu',fran:0,slut:'vetinte',till:null,rad:'',notis:true,rortSlut:false,fel:''}");
  await forare.kor('opSpara()');
  assert.equal(forare.kor('op.f.fel'), 'Bara administratörer stänger spåret.');
  forare.kor("op.blad='ord';op.f=null;op.ord={fran:420,till:1290,fel:''}");
  await forare.kor('opOrdSpara()');
  assert.equal(forare.kor('op.ord.fel'), 'Bara administratörer ändrar de ordinarie öppettiderna.');
  forare.kor("op.angra={adress:'stangning/s1',data:null,till:Infinity}"); await forare.kor('opAngra()');
  forare.kor("opDela('s1')");
  assert.equal(forare.kor('dela'), null);
  assert.deepEqual(forare.pubSkrivet, []);
  // Administratören har korten under Admin, men inte i Efter passet.
  const adm = medAdmin();
  adm.kor('applyPub')({ oppet: stangd });
  assert.match(adm.visa('anslag'), /id="op_kort"/);
  assert.match(adm.visa('efter'), /id="pistanslag"/);
  assert.doesNotMatch(adm.visa('efter'), /op_kort|opOppna|Spåret just nu/);
  // En volontär ändrar ingenting.
  const vol = laddaApp({ search: '?demo=volontar' });
  assert.equal(vol.kor('opKortHTML()'), '');
  assert.doesNotMatch(vol.visa('anslag'), /op_kort/);

  // ?demo som administratör: ett påhittat exempel, och ändringarna stannar på skärmen.
  const demo = laddaApp({ search: '?demo=admin', nu: () => svKl(12, 14) }), skickat = [];
  demo.ctx.pubSkriv = (...a) => { skickat.push(a); return Promise.resolve(); };
  assert.match(demo.visa('anslag'), /id="op_kort"/);
  assert.match(demo.kor('opKortHTML()'), /<b>Stänger 20 i kväll – snöproduktion<\/b><span>Öppnar igen måndag 06:00\.<\/span>/);
  assert.match(demo.kor('opKortHTML()'), />Ändra stängningen<\/button>/);
  demo.kor('opOrdBlad()'); demo.kor("opOrdSatt('fran','420')");
  await demo.kor('opOrdSpara()');
  assert.equal(demo.kor('op.msg'), 'Ordinarie öppettider är nu 07–22, alla dagar. I ?demo sparas ingenting: ändringen syns bara här.');
  assert.match(demo.kor('opKortHTML()'), /Alla dagar 07–22/);
  demo.kor("opOppna('andra','exempel1')"); demo.kor("opSatt('orsak','pist')");
  await demo.kor('opSpara()');
  assert.equal(demo.kor('op.msg'), 'Sparat. I ?demo sparas ingenting: ändringen syns bara här.');
  assert.match(demo.kor('opKortHTML()'), /<b>Stänger 20 i kväll – pistning<\/b>/);
  await demo.kor('opAngra()');
  assert.match(demo.kor('opKortHTML()'), /<b>Stänger 20 i kväll – snöproduktion<\/b>/);
  assert.deepEqual(skickat, [], 'ingenting skickas från ?demo');
  // Exemplet står kvar när appen tömmer det den läst, som den gör när ingen är inloggad (sågs i webbläsaren 13 december).
  demo.kor('pistRensa()');
  assert.match(demo.kor('opKortHTML()'), /<b>Stänger 20 i kväll – snöproduktion<\/b>/);
  // ?demo som vanlig medlem ser inte Admin.
  assert.equal(laddaApp({ search: '?demo' }).kor('opKortHTML()'), '');
  assert.deepEqual(utanNat(forare.fel.concat(adm.fel, vol.fel, demo.fel)), []);
});

test('öppettider: läget är okänt tills den publika delen är läst, aldrig "Öppet"', () => {
  const app = medOppet({ last: false });
  assert.match(app.visa('anslag'), /id="opstatus">[\s\S]*Läser …/);
  assert.doesNotMatch(app.kort(), /Öppet|op-st|opOppna|opOrdBlad|Alla dagar/);
  app.kor("opOppna('ny')"); app.kor('opOrdBlad()');
  assert.equal(app.kor('op.blad'), '');
  app.kor('applyPub')(null, true);
  assert.match(app.kort(), /Den publika delen går inte att läsa just nu\. Läget är okänt/);
  assert.doesNotMatch(app.kort(), /Öppet|op-st|opOppna|Alla dagar/);
  // När den är läst visas läget, och utloggning stänger rutan och tömmer det halvskrivna.
  app.kor('applyPub')({});
  assert.deepEqual(app.st(app.kort()), ['oppet', 'Öppet till 22', '', '']);
  app.kor("opOppna('ny')"); app.kor("opSatt('orsak','sno')");
  app.kor('pistRensa()');
  assert.deepEqual(app.varde('[op.blad,op.f,op.msg]'), ['', null, '']);
  assert.deepEqual(utanNat(app.fel), []);
});

test('öppettider: nycklar och texter ur databasen kör ingenting', () => {
  const elak = `x');alert(1);('`, bild = `<img src=x onerror=alert(1)> "'`;
  const app = medOppet({ oppet: { stangning: {
    [elak]: { orsak: 'sno', omf: 'hela', fran: svKl(12, 10), t: 1 },
    'bra-1': { orsak: 'even', omf: 'delar', fran: svKl(12, 16), till: svKl(12, 18), rad: bild, t: 1 },
    bra_2: { orsak: 'fest', omf: 'hela', fran: svKl(12, 10), t: 1 } } } });
  const kort = app.visa('anslag');
  // Den elaka nyckeln och den okända anledningen räknas inte, så spåret är öppet.
  assert.deepEqual(app.st(kort).slice(0, 2), ['oppet', 'Öppet till 22']);
  assert.deepEqual(app.varde('opL().stang.map(s=>s.id)'), ['bra-1']);
  assert.doesNotMatch(kort, /<img/);
  assert.match(kort, /&lt;img src=x onerror=alert\(1\)&gt; &quot;&#39;/);
  const NAMN = ['hjalp', 'opOppna', 'opDela', 'opOppnaNu', 'opOrdBlad', 'opTidigare', 'opAngra', 'anslagSpara', 'anslagAndra', 'anslagBort', 'anslagDela', 'bakRort', 'go', 'tillbaka', 'navToggle', 'delaSkicka', 'delaStang'];
  const kor = html => onclick(html).map(k => korOnclick(k, NAMN));
  const anrop = kor(app.kort());
  assert.deepEqual(anrop.flatMap(r => r.intrang), []);
  assert.ok(anrop.some(r => r.anrop[0] && r.anrop[0][0] === 'opOppna' && r.anrop[0][2] === 'bra-1'));
  app.kor('opOppna')('andra', elak); app.kor('opOppna')('forlang', 'bra_2'); app.kor('opOppna')('rensa', 'bra-1'); app.kor('opOppna')('andra');
  assert.equal(app.kor('op.blad'), '');
  // Rutan: den egna raden står som text i fältet och i förhandsvisningen, och knapparna bär bara fasta ord.
  app.kor('opOppna')('andra', 'bra-1');
  const blad = app.blad();
  assert.doesNotMatch(blad, /<img/);
  assert.deepEqual(onclick(blad).map(k => korOnclick(k, ['opStang', 'opSatt', 'opRad', 'opSpara', 'opTaBort', 'hjalp'])).flatMap(r => r.intrang), []);
  // Adresserna som går att skriva till härifrån: bara de ordinarie tiderna och en stängning med en godkänd nyckel.
  assert.match(appHtml, /window\.pubSkriv = [\s\S]{0,600}\|oppet\\\/ord\|oppet\\\/stangning\\\/\[A-Za-z0-9_-\]\{1,40\}\)\$\/\.test\(path\)/);
  assert.deepEqual(utanNat(app.fel), []);
});

test('öppettider: rutan har en egen post i historiken, så att bakåt stänger den', () => {
  const app = medOppet(); app.visa('anslag'); app.kor('bakRort()');
  const stund = medStund(app), fore = lage(app);
  app.kor("opOppna('ny')");
  assert.deepEqual(lage(app), ['anslag', fore[1] + 1, fore[2] + 1, true]);
  app.kor("opSatt('orsak','sno')"); app.kor("opSatt('start','tid')");
  assert.equal(app.hist.plats(), fore[1] + 1, 'rutan ritas om utan en ny post');
  app.hist.bakat();
  assert.equal(app.kor('op.blad'), '', 'bakåt stänger rutan');
  assert.deepEqual(lage(app), fore);
  // Stängs den med knappen tas posten bort, och de ordinarie tiderna har samma ruta.
  app.kor('opOrdBlad()');
  assert.deepEqual(lage(app), ['anslag', fore[1] + 1, fore[2] + 1, true]);
  app.kor('opStang()'); stund();
  assert.deepEqual(lage(app), fore);
  assert.match(appKod, /const arkOppet=\(\)=>!!\(sheet\|\|fp\.ark\|\|op\.blad\|\|/);
  assert.match(appKod, /function arkStangAlla\(\)\{[^}]*opStang\(\);\}/);
  assert.deepEqual(utanNat(app.fel), []);
});

test('öppettider: valet om notis, och kvittensen lovar bara de notiser vakten skickar', async () => {
  // Utan notiserna (OP_NOTIS_PA av) syns varken valet eller något om dem.
  const app = medOppet({ val: { byt: [['const OP_NOTIS_PA=true;', 'const OP_NOTIS_PA=false;']] } }); app.visa('anslag');
  app.kor("opOppna('ny')"); app.kor("opSatt('orsak','sno')");
  assert.doesNotMatch(app.blad(), /notis/i);
  await app.kor('opSpara()');
  assert.doesNotMatch(app.kort(), /notis/i);
  assert.equal('notis' in app.sist()[1], false);
  // Med notiserna på, som appen är: en ruta att bocka ur. Bara det avbockade sparas, så att förvalet är att notisen går.
  assert.match(appKod, /\nconst OP_NOTIS_PA=true;/);
  const med = medOppet(); med.visa('anslag');
  med.kor("opOppna('ny')"); med.kor("opSatt('orsak','sno')");
  assert.match(med.blad(), /<input type="checkbox" checked onchange="opSatt\('notis',this\.checked\)"><span>Skicka notis till gästerna<\/span><\/label><button class="hj-knapp" onclick="hjalp\('opnotis'\)"/);
  await med.kor('opSpara()');
  assert.equal('notis' in med.sist()[1], false);
  assert.equal(med.besked(), 'Spåret är stängt. Gästerna ser det direkt. En notis går ut till gästerna.');
  await med.kor('opAngra()');
  // En stängning senare: notisen går när den börjar, inte när den läggs in (Kristian, 13 december).
  med.kor("opOppna('ny')"); med.kor("opSatt('orsak','even')"); med.kor("opSatt('start','tid')");
  await med.kor('opSpara()');
  assert.equal(med.besked(), 'Stängningen är inlagd. Gästerna ser det direkt. Notisen till gästerna går när stängningen börjar.');
  await med.kor('opAngra()');
  med.kor("opOppna('ny')"); med.kor("opSatt('orsak','sno')"); med.kor("opSatt('notis',false)");
  assert.doesNotMatch(med.blad(), /type="checkbox" checked/);
  await med.kor('opSpara()');
  assert.equal(med.sist()[1].notis, false);
  assert.equal(med.besked(), 'Spåret är stängt. Gästerna ser det direkt.');
  // Avbockat står kvar när stängningen ändras.
  med.kor(`opOppna('forlang',${JSON.stringify(med.sist()[0].split('/')[2])})`); med.kor("opSatt('plus',1)");
  await med.kor('opSpara()');
  assert.equal(med.sist()[1].notis, false);
  assert.equal(med.besked(), 'Sparat. Gästerna ser ändringen direkt.');
  // Och ingen notis utlovas när en sådan stängning öppnas i förtid.
  const tyst = medOppet(); tyst.visa('anslag');
  tyst.kor("opOppna('ny')"); tyst.kor("opSatt('orsak','sno')"); tyst.kor("opSatt('notis',false)"); await tyst.kor('opSpara()');
  tyst.stall(svKl(12, 15));
  await tyst.kor('opOppnaNu()'); await tyst.kor('opOppnaNu()');
  assert.equal(tyst.besked(), 'Spåret är öppet igen. Gästerna ser det direkt.');

  // En stängning som pågår: en ny notis går bara om öppningstiden ändras.
  const pag = medOppet(); pag.visa('anslag');
  pag.kor("opOppna('ny')"); pag.kor("opSatt('orsak','sno')"); await pag.kor('opSpara()');
  const pid = JSON.stringify(pag.sist()[0].split('/')[2]);
  pag.kor(`opOppna('andra',${pid})`); pag.kor("opSatt('rad','Parkeringen är öppen.')"); await pag.kor('opSpara()');
  assert.equal(pag.besked(), 'Sparat. Gästerna ser ändringen direkt.');
  pag.kor(`opOppna('forlang',${pid})`); pag.kor("opSatt('plus',1)"); await pag.kor('opSpara()');
  assert.equal(pag.besked(), 'Sparat. Gästerna ser ändringen direkt. En notis går ut till gästerna.');

  // Pistning på kvällen, efter stängning: den märks inte för gästerna, och ingen notis utlovas.
  const pist = medOppet(); pist.visa('anslag'); pist.stall(svKl(12, 22, 10));
  pist.kor("opOppna('ny')"); pist.kor("opSatt('orsak','pist')");
  await pist.kor('opSpara()');
  assert.deepEqual([pist.sist()[1].orsak, pist.sist()[1].till], ['pist', svKl(13, 6)], 'förvalet: till nästa ordinarie öppning');
  assert.equal(pist.besked(), 'Spåret är stängt. Gästerna ser det direkt.');
  // Samma fråga som i funktionen som skickar notisen (functions/gast.js): de två får aldrig svara olika.
  const G = besokRequire('../functions/gast.js'), Oo = besokRequire('../functions/oppet.js');
  for (const ord of [null, { fran: 360, till: 1380, t: 1 }, { fran: 0, till: 1440, t: 1 }])
    for (const [fran, till] of [[svKl(12, 22), svKl(13, 0)], [svKl(12, 22), svKl(13, 6)], [svKl(12, 22), svKl(13, 6, 1)], [svKl(12, 21, 59), svKl(12, 23)], [svKl(12, 3), svKl(12, 5)], [svKl(12, 23), null], [svKl(12, 10), svKl(12, 11)]]) {
      const o = { ord, stangning: { s1: Object.assign({ orsak: 'pist', omf: 'hela', fran, t: 1 }, till == null ? {} : { till }) } };
      const L = Oo.ur(o);
      assert.equal(pist.kor(`(()=>{const L=Oppettid.ur(${JSON.stringify(o)}); return opMarks(L,L.stang[0]);})()`), G.marks(L, L.stang[0]), JSON.stringify(o));
    }
  assert.deepEqual(utanNat(pag.fel.concat(pist.fel)), []);
  assert.deepEqual(utanNat(app.fel.concat(med.fel)), []);
});

/* ---------- Klockan (16 december) ----------
   15 december gick plattan i maskinen troligen 8½ minut före: spårningen fick
   tider 8½ minut efter puckens logg. Databasen säger hur enhetens klocka
   skiljer sig från serverns, och pucken har GPS:ens klockslag i varje rad. */
const klKl = ms => { const d = new Date(ms), p = n => String(n).padStart(2, '0'); return p(d.getUTCHours()) + p(d.getUTCMinutes()) + p(d.getUTCSeconds()) + '.00'; };
// Ett mätvärde vid brunn 4, med enhetens klocka `fore` ms före GPS-tiden (negativt: efter).
function klProv(app, fore = 0, { yta = 130.9 } = {}) {
  app.fram(1 / 60);
  const kl = klKl(app.nu() - fore);
  mata(app, [gga(Object.assign({ kl, q: 4, alt: yta + 3 + 0.05 - 35.2 }, app.vid(0.4, 0.6))), gst(kl, 0.012)]);
}

test('klockan: GPS-tiden läses ur raden, också över midnatt', () => {
  const app = medPuck();
  const t = (kl, nu) => app.kor('ggaTid')(kl, nu);
  assert.equal(t('120000.00', Date.UTC(2026, 11, 16, 12, 0, 3)), Date.UTC(2026, 11, 16, 12, 0, 0));
  assert.equal(t('235959.50', Date.UTC(2026, 11, 16, 0, 0, 1)), Date.UTC(2026, 11, 15, 23, 59, 59, 500), 'enheten har passerat midnatt, pucken inte');
  assert.equal(t('000001.00', Date.UTC(2026, 11, 15, 23, 59, 58)), Date.UTC(2026, 11, 16, 0, 0, 1), 'pucken har passerat midnatt, enheten inte');
  assert.equal(t('', Date.UTC(2026, 11, 16)), null);
  assert.equal(t('12:00', Date.UTC(2026, 11, 16)), null);
});

test('klockan: rätt tid mäter som förut, och utan databasens svar avgörs inget', async () => {
  const app = medPist();
  klProv(app, -3600000);   // pucken en timme fel, men databasen har inte svarat (offline): inget hinder
  assert.equal(app.kor('klockLage()'), null);
  app.kor('applyKlock')(-400);   // servern 0,4 s efter enheten
  for (let i = 0; i < 3; i++) klProv(app, 300);
  assert.equal(app.kor('klockLage()'), null);
  assert.equal(app.kor('fpHinder()'), '');
  await app.kor('pistStarta()');
  assert.ok(app.kor('pist.gar'));
  for (let i = 0; i < 3; i++) klProv(app, 300);
  assert.ok(app.kor('pist.passRutor.size') > 0, 'rutor mäts');
  assert.ok(app.kor('pist.pubVantar.size') > 0, 'sträckan markeras som spårad');
});

test('klockan: går enheten 8½ minut före mäts, markeras och startas inget, och föraren får veta det', async () => {
  const app = medPist();
  app.kor('applyKlock')(-505000);   // servern ligger 505 s efter enheten
  klProv(app, 505000);              // och pucken håller med servern
  assert.deepEqual(app.varde('klockLage()'), { typ: 'klocka', ms: 505000 });
  const h = app.kor('fpHinder()');
  assert.equal(h, 'Klockan går 8 min 25 s före');
  assert.match(app.kor('fpHintHTML()'), /^Klockan går 8 min 25 s före<small>Ställ in tiden automatiskt/);
  assert.equal(app.kor('fpHinder(true)'), '', 'pucken får ansluta: dess tid visar när klockan ställts rätt');
  assert.deepEqual(app.varde('fpStatus()'), { k: 'rod', t: 'Klockan går fel' });
  assert.equal(lampa(app, 'Klockan går fel').farg, 'rod');
  assert.match(app.visa('rtk'), /Klockan i den här enheten går 8 min 25 s före/);
  assert.match(app.kor('fpUppHTML()'), /disabled/, 'uppdragen går inte att trycka på');
  await app.kor('pistStarta()');
  assert.equal(app.kor('pist.gar'), false, 'passet startar inte');
  assert.match(app.kor('pist.msg'), /8 min 25 s före/);
  // Ett pass som redan går (klockan rättades av servern mitt i): inget mäts eller markeras.
  app.kor('applyKlock')(0); for (let i = 0; i < 3; i++) klProv(app, 0);
  await app.kor('pistStarta()'); assert.ok(app.kor('pist.gar'));
  const forr = app.kor('pist.passRutor.size'), pub = app.kor('pist.pubVantar.size');
  app.kor('applyKlock')(-505000);
  for (let i = 0; i < 3; i++) klProv(app, 505000, { yta: 131.5 });
  assert.equal(app.kor('pist.passRutor.size'), forr);
  assert.equal(app.kor('pist.pubVantar.size'), pub);
  assert.ok(app.varde('[...pist.rutor.values()].every(a=>Math.abs(a.sum/a.n-130.9)<0.01)'), 'rutorna har bara mätningarna från när klockan gick rätt');
  // Snötemperaturen sparas inte heller: den bär enhetens tid.
  app.kor("pist.st.c='-4'; pist.st.brunn='4'");
  await app.kor('snotempSpara()');
  assert.ok(!app.pubSkrivet.some(([p]) => p.startsWith('snotemp/')));
});

test('klockan: databasen ensam räcker för att stoppa, och 2 minuter efter sägs som efter', () => {
  const app = medPist();
  app.kor('applyKlock')(120000);    // servern ligger två minuter före enheten
  assert.deepEqual(app.varde('klockLage()'), { typ: 'klocka', ms: -120000 });
  assert.equal(app.kor('fpHinder()'), 'Klockan går 2 min efter');
  app.kor('applyKlock')(-59000);    // under en minut: reglernas marginal räcker
  assert.equal(app.kor('klockLage()'), null);
});

test('klockan: ligger pucken efter är läget gammalt, inte färskt', () => {
  const app = medPist();
  app.kor('applyKlock')(0);
  klProv(app, 30000);               // raden kommer 30 s efter GPS-tiden: pucken läses sent
  assert.equal(app.varde('klockLage()').typ, 'puck');
  assert.equal(app.kor('puckLage()'), 'tyst');
  assert.equal(app.kor('fpHinder()'), 'Pucken ligger 30 s efter');
  assert.match(app.kor('fpHintHTML()'), /<small>Läget är gammalt\./);
  assert.match(lampa(app, 'Pucken ligger efter').text, /Pucken ligger 30 s efter, så läget är gammalt/);
  assert.deepEqual(app.varde('fpStatus()'), { k: 'rod', t: 'Pucken ligger efter' });
  for (let i = 0; i < 3; i++) klProv(app, 0);   // pucken i fas igen
  assert.equal(app.kor('klockLage()'), null);
  assert.equal(app.kor('puckLage()'), 'fix');
});

test('klockan: ställs klockan rätt medan appen är öppen gäller puckens tid', () => {
  const app = medPist();
  app.kor('applyKlock')(-505000);
  klProv(app, 505000);
  assert.equal(app.varde('klockLage()').typ, 'klocka');
  // Klockan ställs rätt: databasens svar är kvar från anslutningen, men pucken och enheten är överens.
  for (let i = 0; i < 5; i++) klProv(app, 0);
  assert.equal(app.kor('klockLage()'), null);
  // Pucken och databasen säger olika: det går inte att veta vilken, men inget mäts.
  for (let i = 0; i < 5; i++) klProv(app, 200000);
  assert.equal(app.varde('klockLage()').typ, 'okand');
  assert.match(app.kor('fpHinder()'), /skiljer 3 min 20 s/);
});

test('klockan: ?demo bryr sig inte om klockan', () => {
  const app = laddaApp({ search: '?demo' });
  app.kor('applyKlock')(-505000);
  assert.equal(app.kor('klockLage()'), null);
  assert.equal(app.kor('fpHinder()'), '');
});

/* ---------- Plattan i maskinen (16 december) ----------
   Den markerade enheten skriver var den är till pist/enheter/{maskin}: direkt,
   sedan högst var femte minut, och bara med nät. Platsen från pucken när den
   har ett läge, annars från enheten, och då bara med lov som redan getts. */

// En telefon som får mäta åt pb100, där det som skickas om plattan antecknas.
function medPlatta(val, { markerad = true, nav = {} } = {}) {
  const app = medPist(val), skickat = [];
  app.ctx.pistEnhet = (m, d) => { skickat.push([m, d && JSON.parse(JSON.stringify(d))]); return Promise.resolve(); };
  Object.assign(app.ctx.navigator, nav);
  if (markerad) app.lager.set('snokollPlatta', '1');
  return Object.assign(app, { skickat });
}
// Webbläsarens plats: lovet som det står, och vad getCurrentPosition svarar. Anropen räknas.
function plats(lov, svar) {
  const fragor = [];
  return { fragor, nav: {
    permissions: { query: q => Promise.resolve({ state: lov, q }) },
    geolocation: { getCurrentPosition: (ok, fel, o) => { fragor.push(o); const s = svar(); if (s.fel) fel(s.fel); else ok(s); } } } };
}

test('plattan: skickar bara från en markerad enhet med nät, direkt och sedan var femte minut', async () => {
  // Inte markerad: en medlems egen telefon som får mäta skickar aldrig var den är.
  const egen = medPlatta(undefined, { markerad: false });
  egen.kor('applyPistNat')(true); egen.fram(6); egen.tick(); await vanta();
  assert.deepEqual(egen.skickat, []);

  const app = medPlatta(undefined, { nav: { getBattery: () => Promise.resolve({ level: 0.84, charging: false, addEventListener() { } }) } });
  app.kor('applyPistNat')(true); await vanta(); await vanta();
  assert.equal(app.skickat.length, 1, 'direkt när nätet och kontot är kända');
  let [m, d] = app.skickat[0];
  // Ingen puck och ingen plats i webbläsaren: att plattan hörs, varför platsen saknas, och batteriet. Inget namn eller id.
  assert.deepEqual([m, d], ['pb100', { ts: { '.sv': 'timestamp' }, utan: 'ingen', batt: 84, laddar: false }]);
  // Inom fem minuter skickas inget mer, inte heller när nätet kommer och går.
  app.fram(4); app.tick(); app.kor('applyPistNat')(true); await vanta();
  assert.equal(app.skickat.length, 1);
  // Pucken har fix: platsen tas därifrån, med osäkerheten i sidled och mätningens tid.
  app.fram(1.1); app.prov(); app.tick(); await vanta(); await vanta();
  assert.equal(app.skickat.length, 2);
  d = app.skickat[1][1];
  assert.equal(d.kalla, 'puck');
  assert.ok(Math.abs(d.lat - (58.5020553 + 0.4 / app.M.lat)) < 1e-6 && Math.abs(d.lon - (13.0881364 + 0.6 / app.M.lon)) < 1e-6, JSON.stringify(d));
  assert.equal(d.acc, 0.01);   // GST: 0,008 m norr och öster
  assert.equal(d.pt, app.nu());
  assert.equal(d.utan, undefined);
  // Utan nät försöker den inte: Firebase skulle skicka det senare, och då ser det färskt ut.
  app.kor('applyPistNat')(false); app.fram(6); app.tick(); await vanta();
  assert.equal(app.skickat.length, 2);
  app.kor('applyPistNat')(true); await vanta(); await vanta();
  assert.equal(app.skickat.length, 3, 'direkt när nätet är tillbaka');
  // Ett konto som inte får mäta skickar inte, och inte heller ?demo.
  app.kor('applyPistKonto')(null); app.fram(6); app.tick(); await vanta();
  assert.equal(app.skickat.length, 3);
  // Integritetssidan säger det som görs: plattan skickar, en egen telefon aldrig.
  const integritet = fs.readFileSync(new URL('../app/integritet.html', import.meta.url), 'utf8');
  assert.match(integritet, /Plattan som sitter fast i pistmaskinen skickar var den är[^<]*aldrig från en egen telefon\./);
  assert.doesNotMatch(integritet, /telefonens egen plats skickas aldrig/);
  const demo = laddaApp({ search: '?demo', lagrat: { snokollPlatta: '1' } }); let n = 0;
  demo.ctx.pistEnhet = () => { n++; return Promise.resolve(); };
  demo.kor('enhSatt(true)'); demo.tick(); await vanta();
  assert.equal(n, 0);
  assert.deepEqual(utanNat(app.fel), []);
});

test('plattan: platsen från Windows bara med lov som redan getts, och aldrig en fråga utan tryck', async () => {
  let svar = () => ({ coords: { latitude: 58.53, longitude: 13.09, accuracy: 1543.7 }, timestamp: Date.UTC(2026, 10, 28, 10, 58, 0) });
  const P = plats('prompt', () => svar());
  const app = medPlatta(undefined, { nav: P.nav });
  app.kor('applyKlock')(-5000);   // servern går fem sekunder efter enheten
  app.kor('applyPistNat')(true); await vanta(); await vanta();
  // Inte tillfrågad: webbläsaren frågas inte, för då skulle föraren få en ruta.
  assert.equal(P.fragor.length, 0);
  assert.equal(app.skickat[0][1].utan, 'fragas');
  assert.match(app.visa('pistinst'), /Plattan har inte fått lov att läsa platsen än\.[\s\S]*onclick="enhFraga\(\)">Ge lov att läsa platsen</);
  // Knappen frågar (då får webbläsaren visa sin ruta) och skickar direkt.
  P.nav.permissions.query = () => Promise.resolve({ state: 'granted' });
  app.kor('enhFraga()'); await vanta(); await vanta(); await vanta();
  assert.ok(P.fragor.length >= 1);
  const d = app.skickat.at(-1)[1];
  assert.deepEqual([d.kalla, d.lat, d.lon, d.acc, d.pt], ['enhet', 58.53, 13.09, 1544, Date.UTC(2026, 10, 28, 10, 58, 0) - 5000]);
  assert.match(app.visa('pistinst'), /Platsen från plattan själv, ±1,5 km: 2,5 km från spåret\./);
  // En gammal plats skickas inte, och ett nej sägs som ett nej.
  svar = () => ({ coords: { latitude: 58.51, longitude: 13.09, accuracy: 30 }, timestamp: app.nu() - 11 * 60e3 });
  app.fram(5.1); app.tick(); await vanta(); await vanta(); await vanta();
  assert.equal(app.skickat.at(-1)[1].utan, 'av');
  assert.equal(app.skickat.at(-1)[1].lat, undefined);
  svar = () => ({ fel: { code: 1 } });
  app.fram(5.1); app.tick(); await vanta(); await vanta(); await vanta();
  assert.equal(app.skickat.at(-1)[1].utan, 'nekad');
  P.nav.permissions.query = () => Promise.resolve({ state: 'denied' });
  const fore = P.fragor.length;
  app.fram(5.1); app.tick(); await vanta(); await vanta(); await vanta();
  assert.equal(app.skickat.at(-1)[1].utan, 'nekad');
  assert.equal(P.fragor.length, fore, 'nekat: webbläsaren frågas inte');
  // Sluta skicka kräver två tryck.
  app.visa('pistinst');
  app.kor('enhSatt(false)');
  assert.equal(app.lager.get('snokollPlatta'), '1');
  app.kor('enhSatt(false)');
  assert.equal(app.lager.has('snokollPlatta'), false);
  assert.match(app.visa('pistinst'), /onclick="enhSatt\(true\)">Det här är maskinens platta</);
  assert.deepEqual(utanNat(app.fel), []);
});

test('plattan: administratören ser när den sågs senast och var, och prickens knapp', async () => {
  const app = medAdmin();
  const nu = app.nu();
  assert.match(app.visa('maskin'), /Ingen platta har hörts av än/);
  app.kor('applyPistEnheter')({
    pb100: { ts: nu - 4 * 60e3, lat: 58.53, lon: 13.0881, acc: 1200, kalla: 'enhet', pt: nu - 5 * 60e3, batt: 84, laddar: false },
    "x');alert(1);//": { ts: nu, utan: 'av' } });
  let html = app.visa('maskin');
  assert.match(html, /<b>Plattan i PistenBully 100<\/b> sågs senast kl 11:56 <span class="muted">\(för 4 min sedan\)<\/span>/);
  assert.match(html, /Platsen från plattan själv, ±1,2 km: 2,5 km från spåret\. Batteri 84 %, <b[^>]*>laddar inte<\/b>\./);
  assert.doesNotMatch(html, /alert|hörs inte nu/, 'en okänd nyckel visas inte');
  const kn = onclick(html).filter(k => /^enh/.test(k));
  assert.deepEqual(kn.map(k => korOnclick(k, ['enhVisa', 'enhBort']).anrop), [[['enhVisa', 'pb100']], [['enhBort', 'pb100']]]);
  // Ryms avståndet inom osäkerheten sägs inget närmare än att den är vid anläggningen.
  app.kor('applyPistEnheter')({ pb100: { ts: nu - 60e3, lat: 58.5061, lon: 13.0853, acc: 1200, kalla: 'enhet', pt: nu - 60e3 } });
  assert.match(app.visa('maskin'), /Platsen från plattan själv, ±1,2 km: vid anläggningen, så långt det går att säga\./);
  app.kor('applyPistEnheter')({ pb100: { ts: nu - 60e3, lat: 58.5020553, lon: 13.0881364, acc: 0.02, kalla: 'puck', pt: nu - 60e3 } });
  assert.match(app.visa('maskin'), /Platsen från pucken, ±0,02 m: vid brunn 4\./);
  app.kor('applyPistEnheter')({ pb100: { ts: nu - 4 * 60e3, lat: 58.53, lon: 13.0881, acc: 1200, kalla: 'enhet', pt: nu - 5 * 60e3, batt: 84, laddar: false } });
  // Kartans förklaring har plattan, bara för administratörer.
  assert.match(app.kor('snoLegendHTML()'), /Plattan i maskinen/);
  // Efter en kvart utan rapport hörs den inte längre. Utan plats står varför, och knappen Visa på kartan finns inte.
  app.fram(12);
  app.kor('applyPistEnheter')({ pb100: { ts: nu - 4 * 60e3, utan: 'nekad', batt: 50, laddar: true } });
  html = app.visa('maskin');
  assert.match(html, /sågs senast kl 11:56 <span class="muted">\(för 16 min sedan\)<\/span> · <b[^>]*>hörs inte nu<\/b>/);
  assert.match(html, /Plattan får inte läsa platsen\. Batteri 50 %, laddar\./);
  assert.doesNotMatch(html, /enhVisa/);
  // Ta bort kräver två tryck.
  const bort = []; app.ctx.pistEnhet = (m, d) => { bort.push([m, d]); return Promise.resolve(); };
  await app.kor("enhBort('pb100')"); assert.deepEqual(bort, []);
  await app.kor("enhBort('pb100')"); assert.deepEqual(bort, [['pb100', null]]);
  // En medlem ser ingen platta, och ingen förklaring på kartan.
  const medlem = medPist();
  medlem.kor('applyPistEnheter')({ pb100: { ts: nu, lat: 58.5, lon: 13.08, acc: 30, kalla: 'enhet', pt: nu } });
  assert.doesNotMatch(medlem.kor('snoLegendHTML()'), /Plattan/);
  // ?demo=admin visar ett exempel.
  const demo = laddaApp({ search: '?demo=admin' });
  assert.match(demo.visa('maskin'), /Plattan i Låtsasmaskin<\/b> sågs senast/);
  assert.deepEqual(utanNat(app.fel), []);
  assert.deepEqual(demo.fel, []);
});

/* ---------- Batteriet i förarpanelen (16 december) ----------
   Plattan laddas bara inomhus och ska klara flera pass. Förbrukningen räknas
   ur nivån över tid, tiden kvar och varningen följer den, och skärmen släpps
   efter passet så att Windows kan låta plattan somna. */

// Ett batteri som provet styr: nivå, laddning och händelserna appen lyssnar på.
function medBatteri(app, niva = 0.9, laddar = false) {
  const lyss = {}, b = { level: niva, charging: laddar, addEventListener: (t, f) => { lyss[t] = f; } };
  app.ctx.navigator.getBattery = () => Promise.resolve(b);
  return { b, satt(n, l = b.charging) { const ladd = l !== b.charging; b.level = n; b.charging = l; (ladd ? lyss.chargingchange : lyss.levelchange)(); } };
}
// Skärmlåset: hur många gånger det begärts, och om något hålls nu.
function medLas(app) {
  const L = { begart: 0, sista: null, halls: () => !!(L.sista && !L.sista.released) };
  app.ctx.navigator.wakeLock = { request: () => { L.begart++; L.sista = { released: false, release() { this.released = true; } }; return Promise.resolve(L.sista); } };
  return L;
}

test('batteriet: förbrukningen räknas ur nivån medan enheten är vaken, och sparas', async () => {
  const app = medPist(), B = medBatteri(app, 0.9);
  app.visa('panel'); await vanta(); await vanta();
  // Ingen egen mätning än: 25 % i timmen antas. 90 % räcker 3,6 h, nedåt till halvtimme.
  assert.equal(app.kor('battForbr()'), 25);
  assert.match(app.kor('fpHintHTML()'), /<small class="batt-rad">Telefonen 90 % · ca 3,5 h kvar<\/small>/);
  // En halv procent i minuten är 30 % i timmen. En mätning räknas efter tjugo minuter.
  const minut = (n, fall) => { for (let i = 0; i < n; i++) { app.fram(0.5); app.tick(); app.fram(0.5); B.satt(B.b.level - fall); app.tick(); } };
  minut(19, 0.005);
  assert.equal(app.lager.get('snokollBatteri'), undefined, 'inte efter nitton minuter');
  minut(2, 0.005);
  assert.deepEqual(JSON.parse(app.lager.get('snokollBatteri')), { r: 30, n: 1, p: [] });
  // Viloläge: timrarna står still en halvtimme, och nivån sjunker bara en procent. Det räknas inte.
  app.fram(30); B.satt(B.b.level - 0.01); app.tick();
  minut(10, 0.005);
  assert.equal(JSON.parse(app.lager.get('snokollBatteri')).n, 1, 'sömnen börjar om mätningen');
  // Laddning börjar också om. Sedan 60 % i timmen i tjugo minuter: medlet blir (2 × 30 + 60) / 3 = 40.
  B.satt(B.b.level + 0.05, true); app.tick(); B.satt(0.8, false); app.tick();
  minut(21, 0.01);
  assert.deepEqual(JSON.parse(app.lager.get('snokollBatteri')), { r: 40, n: 2, p: [] });
  // Tiden kvar följer den egna förbrukningen: 59 % / 40 = 1,5 h, under två timmar.
  assert.ok(Math.abs(app.kor('battKvarH()') - 1.475) < 0.01, String(app.kor('battKvarH()')));
  assert.match(app.kor('fpHintHTML()'), /^<b class="varn">Batteriet räcker ca 1 h<\/b><small>Ta in telefonen och ladda den inomhus före nästa pass\.<\/small>$/);
  // Ett trasigt värde i minnet ger det antagna.
  app.lager.set('snokollBatteri', '{"r":"mycket"}');
  assert.equal(app.kor('battForbr()'), 25);
  assert.deepEqual(utanNat(app.fel), []);
});

test('batteriet: efter passet släpps skärmen, och räcker det inte står det att plattan ska in', async () => {
  const app = medPist(), B = medBatteri(app, 0.45), L = medLas(app);
  app.lager.set('snokollPlatta', '1');
  app.visa('panel'); await vanta(); await vanta();
  // Pucken ansluten, inget pass, på batteri: skärmen hålls inte tänd.
  await app.kor('puckVaken()');
  assert.equal(L.begart, 0);
  // Passet startar: skärmen hålls tänd. Under passet sägs inget om batteriet i rutan.
  await app.kor("fpUpp('pista')"); await vanta();
  assert.ok(L.halls(), 'låset under passet');
  assert.equal(app.kor('battVarnar()'), false);
  for (let i = 0; i < 40; i++) { app.fram(1); app.prov(); app.tick(); }
  // Stopp: låset släpps, frågan efter passet säger det om batteriet, och rutan före start likaså. Inget stoppas.
  await app.kor("fpUpp('pista')"); await app.kor("fpUpp('pista')"); await vanta();
  assert.equal(app.kor('pist.pass'), null);
  assert.equal(L.halls(), false, 'låset släpps efter passet');
  assert.match(app.kor('fp.arkHtml'), /Hur blev det\?[\s\S]*<p class="fp-battvarn">Batteriet räcker ca 1,5 h\. Ta in plattan och ladda den inomhus före nästa pass\.<\/p>/);
  assert.match(app.kor('fpHintHTML()'), /<b class="varn">Batteriet räcker ca 1,5 h<\/b>/);
  assert.doesNotMatch(app.kor('fpUppHTML()'), /disabled/, 'uppdragen går att trycka på ändå');
  // Passets längd sparas, och menyn har den stora rutan.
  assert.deepEqual(JSON.parse(app.lager.get('snokollBatteri')).p, [40]);
  app.kor('fpMeny()');
  const meny = app.kor('fp.arkHtml');
  assert.match(meny, /<div class="fp-battbox varn"><b>45 %<\/b><span>ca 1,5 h kvar · räcker till ungefär 2 pass<\/span><span>Laddar inte · tiden bygger på ett antaget värde<\/span>/);
  assert.match(meny, /<span class="varn">Ta in plattan och ladda den inomhus före nästa pass\.<\/span><span>Plattan somnar om ca 10 min om ingen rör skärmen\.<\/span>/);
  // Laddar: inget om att somna, ingen varning, och med pucken ansluten hålls skärmen tänd.
  B.satt(0.45, true); await vanta();
  assert.equal(app.kor('battVarnar()'), false);
  assert.match(app.kor('battBoxHTML()'), /<div class="fp-battbox"><b>45 %<\/b><span>Laddar<\/span>/);
  app.kor('puck.dev={gatt:{}}'); await app.kor('puckVaken()');
  assert.ok(L.halls(), 'laddar: tänd');
  B.satt(0.45, false); await vanta();
  assert.equal(L.halls(), false, 'urkopplad: släpps');
  // En telefon som inte är plattan: "telefonen", och inget om att somna om tio minuter.
  app.lager.delete('snokollPlatta');
  assert.doesNotMatch(app.kor('battBoxHTML()'), /somnar/);
  assert.match(app.kor('fpHintHTML()'), /Ta in telefonen/);
  // Utan batteri (iPhone): skärmen hålls tänd medan pucken är ansluten, som förut, och ingen ruta.
  const iph = medPist(), L2 = medLas(iph);
  iph.visa('panel'); await iph.kor('puckVaken()');
  assert.ok(L2.halls());
  assert.equal(iph.kor('battBoxHTML()'), '');
  assert.deepEqual(utanNat(app.fel), []);
});

test('batteriet: efter viloläge letar panelen efter pucken igen', async () => {
  const app = medPist();
  let fragor = 0;
  app.ctx.navigator.bluetooth = { getDevices: () => { fragor++; return Promise.resolve([]); } };
  app.visa('panel'); await vanta();
  app.kor('puckNer(); puckAuto=false');   // som efter ett stopp
  app.tick(); await vanta();
  const fore = fragor;
  app.fram(0.5); app.tick(); await vanta();
  assert.equal(fragor, fore, 'utan sömn: inget nytt försök');
  app.fram(25); app.tick(); await vanta();   // timrarna har stått still i 25 minuter
  assert.equal(fragor, fore + 1, 'efter sömnen: getDevices igen');
  assert.equal(app.kor('puckAuto'), true);
  assert.deepEqual(utanNat(app.fel), []);
});

/* ---------- plattan i maskinen: pucken utan väljaren och helskärm (17 december) ---------- */

// Timrar som provet själv låter gå ut (ramen kör annars aldrig setTimeout).
function medTimrar(app) {
  const timrar = [];
  app.ctx.setTimeout = (f, ms) => { timrar.push({ f, ms }); return timrar.length; };
  return { ga: ms => { for (const t of timrar.splice(0)) if (t.ms === ms) t.f(); else timrar.push(t); } };
}
// En puck som svarar, för att byta ut en som inte gjorde det.
const svarande = d => () => { d.gatt.connected = true; d.kopplingar++;
  return Promise.resolve({ getPrimaryService: () => Promise.resolve({ getCharacteristic: () => Promise.resolve({ addEventListener() { }, startNotifications: () => Promise.resolve() }) }) }); };

test('pucken: en puck som enheten känner ger aldrig väljaren i panelen, och letas efter tills den hörs', async () => {
  const app = medPist();
  app.kor('puckNer()'); app.lager.set('snokollPuck', 'p1');
  const T = medTimrar(app);
  const bt = bluetooth(app, { kanda: true, svarar: false });
  let avbrutna = 0; const d0 = bt.dev.gatt.disconnect; bt.dev.gatt.disconnect = () => { avbrutna++; d0(); };
  app.visa('map'); app.kor("go('panel')"); await vanta(); await vanta();
  assert.equal(bt.dev.kopplingar, 1, 'ett tyst försök när panelen öppnas');
  // Föraren trycker på ett uppdrag medan försöket hänger: trycket väntar på det, och ingen väljare kommer.
  const tryck = app.kor("fpUpp('pista')");
  T.ga(8000); await vanta(); await vanta(); await vanta();
  assert.equal(bt.valt.length, 0, 'ingen väljare');   // före await: med väljaren skulle anslutningen hänga
  await tryck; await vanta();
  assert.equal(avbrutna, 1, 'anslutningen som hängde avbryts');
  assert.equal(app.kor('pist.gar'), false);
  assert.equal(app.kor('fp.toast.t'), 'Pucken hittas inte – är den påslagen? Starta den så ansluter telefonen av sig själv.');
  // Lamporna säger vilket steg som stannade, så att det går att se på plattan.
  assert.match(lampa(app, 'Pucken').text, /^Inte ansluten\. Den ansluts när du väljer uppdrag\.<br>Senaste försöket kl \d\d:\d\d: Webbläsaren kan inte lyssna efter pucken \(watchAdvertisements saknas\)\. Pucken svarade inte på åtta sekunder\. Välj puck i menyn ansluter den direkt\.$/);
  // Rådet byts först efter en stund, så att det inte blinkar till medan pucken startar.
  assert.doesNotMatch(app.kor('fpHintHTML()'), /hittas inte/);
  app.fram(0.5); app.tick(); await vanta(); T.ga(8000); await vanta(); await vanta();
  assert.equal(app.kor('fpHintHTML()'), '<b class="varn">Pucken hittas inte</b><small>Är den påslagen? Starta den så ansluter telefonen av sig själv.</small>');
  assert.equal(app.kor('fpHinder()'), '', 'uppdragen går fortfarande att trycka på');
  // Räcker inte batteriet går det före: båda får inte plats, och då ska enheten in och laddas.
  app.kor('batt={niva:0.3,laddar:false}');
  assert.match(app.kor('fpHintHTML()'), /^<b class="varn">Batteriet räcker/);
  app.kor('batt=null');
  // Den markerade plattan säger plattan.
  app.kor('enh.demoPa=true; real=false');
  assert.match(app.kor('puckBortaText()'), /ansluter plattan av sig själv/);
  app.kor('real=true');
  // Panelen letar vidare var 20:e sekund, utan tryck.
  const fore = bt.dev.kopplingar;
  app.fram(0.1); app.tick(); await vanta(); await vanta();
  assert.equal(bt.dev.kopplingar, fore, 'inte förrän 20 sekunder gått');
  bt.dev.gatt.connect = svarande(bt.dev);   // föraren slår på pucken
  app.fram(0.4); app.tick(); await vanta(); await vanta(); await vanta();
  assert.equal(app.kor('puck.dev'), bt.dev, 'ansluten av sig själv');
  assert.equal(bt.valt.length, 0);
  assert.equal(app.kor('puckSenast'), null, 'ansluten: inget fel kvar');
  assert.doesNotMatch(app.kor('fpHintHTML()'), /hittas inte/);
  // Nästa tryck startar passet direkt.
  await app.kor("fpUpp('pista')"); await vanta();
  assert.equal(app.kor('pist.gar'), true);
  assert.equal(bt.valt.length, 0);
  // Under passet syns inte texten om att pucken saknas: där gäller lampan och puckTappad.
  assert.match(app.visa('panel'), /<div class="fp-hint" id="fp_hint" hidden>/);
  assert.deepEqual(utanNat(app.fel), []);
});

test('pucken: väljaren första gången och med Välj puck, och watchAdvertisements där den finns', async () => {
  // Ingen puck har fått tillstånd än: trycket visar väljaren som förut.
  const ny = medPist();
  ny.kor('puckNer()');
  const b1 = bluetooth(ny, { kanda: [] });
  ny.visa('panel'); await vanta();
  await ny.kor("fpUpp('pista')"); await vanta();
  assert.equal(b1.valt.length, 1);
  assert.equal(ny.kor('pist.gar'), true);
  // Välj puck i menyn: väljaren direkt, utan att fråga getDevices först (trycket ska gälla för väljaren).
  const app = medPist();
  app.kor('puckNer()'); app.lager.set('snokollPuck', 'p1');
  const bt = bluetooth(app, { kanda: true });
  let fragor = 0; const g0 = app.ctx.navigator.bluetooth.getDevices;
  app.ctx.navigator.bluetooth.getDevices = () => { fragor++; return g0(); };
  app.visa('panel'); await vanta(); await vanta();
  assert.equal(app.kor('puck.dev'), bt.dev);
  app.kor('fpMeny()');
  assert.match(app.kor('fp.arkHtml'), /<button data-valjare onclick="fpValjPuck\(\)">Välj puck<\/button>/);
  const f0 = fragor;
  await app.kor('fpValjPuck()'); await vanta();
  assert.equal(bt.valt.length, 1, 'väljaren');
  assert.equal(fragor, f0, 'ingen getDevices före väljaren');
  assert.equal(app.kor('puck.dev'), bt.dev);
  // Medan passet går finns ingen Välj puck: det skulle koppla från pucken mitt i.
  await app.kor("fpUpp('pista')"); await vanta();
  app.kor('fpMeny()');
  assert.doesNotMatch(app.kor('fp.arkHtml'), /Välj puck/);
  // Med watchAdvertisements: anslutningen väntar på att pucken hörs.
  const ann = medPist();
  ann.kor('puckNer()'); ann.lager.set('snokollPuck', 'p1');
  const T = medTimrar(ann);
  const b3 = bluetooth(ann, { kanda: true });
  const lyss = {}; let tittar = 0;
  b3.dev.addEventListener = (t, f) => { lyss[t] = f; };
  b3.dev.watchAdvertisements = () => { tittar++; return Promise.resolve(); };
  ann.visa('panel'); await vanta(); await vanta();
  assert.equal(tittar, 1);
  assert.equal(b3.dev.kopplingar, 0, 'ingen anslutning innan pucken hörts');
  lyss.advertisementreceived(); await vanta(); await vanta(); await vanta();
  assert.equal(ann.kor('puck.dev'), b3.dev);
  // Hörs den inte på fem sekunder görs anslutningen ändå (annonserna kan saknas fast pucken är på).
  const tyst = medPist();
  tyst.kor('puckNer()'); tyst.lager.set('snokollPuck', 'p1');
  const T2 = medTimrar(tyst);
  const b4 = bluetooth(tyst, { kanda: true });
  b4.dev.watchAdvertisements = () => Promise.resolve();
  tyst.visa('panel'); await vanta(); await vanta();
  assert.equal(b4.dev.kopplingar, 0);
  T2.ga(5000); await vanta(); await vanta(); await vanta();
  assert.equal(tyst.kor('puck.dev'), b4.dev);
  // Utan flaggan kastar watchAdvertisements: då ansluts den direkt.
  const utan = medPist();
  utan.kor('puckNer()'); utan.lager.set('snokollPuck', 'p1');
  const b5 = bluetooth(utan, { kanda: true });
  b5.dev.watchAdvertisements = () => Promise.reject(new Error('inte påslaget'));
  utan.visa('panel'); await vanta(); await vanta(); await vanta();
  assert.equal(utan.kor('puck.dev'), b5.dev);
  void T;
  assert.deepEqual(utanNat([...app.fel, ...ann.fel, ...tyst.fel, ...utan.fel, ...ny.fel]), []);
});

test('helskärm: plattan går i helskärm vid första trycket i panelen, aldrig en vanlig telefon', async () => {
  const app = medPist();
  const doc = app.ctx.document; let begar = 0;
  const de = { requestFullscreen() { begar++; doc.fullscreenElement = de; return Promise.resolve(); } };
  doc.documentElement = de; doc.fullscreenElement = null;
  doc.exitFullscreen = () => { doc.fullscreenElement = null; return Promise.resolve(); };
  app.visa('panel');
  // En telefon som inte valt förarpanelen och inte är maskinens platta.
  app.kor('helTa({})'); await vanta();
  assert.equal(begar, 0);
  // Startvyn Förarpanelen: första trycket tar helskärm, och inte igen medan den står.
  app.lager.set('snokollStart', 'panel');
  app.kor('helTa({})'); await vanta();
  assert.equal(begar, 1);
  app.kor('helTa({})'); await vanta();
  assert.equal(begar, 1);
  // Esc eller svep: nästa tryck tar tillbaka den.
  doc.fullscreenElement = null;
  app.kor('helTa({})'); await vanta();
  assert.equal(begar, 2);
  // Menyn visar läget, och knappen tar den ur. Då kommer den inte tillbaka vid nästa tryck.
  app.kor('fpMeny()');
  assert.match(app.kor('fp.arkHtml'), /<button class="pa" onclick="fpHelskarm\(\)">Helskärm <small>på<\/small><\/button>/);
  app.kor('fpHelskarm()');
  assert.equal(doc.fullscreenElement, null);
  app.kor('helTa({})'); await vanta();
  assert.equal(begar, 2);
  app.kor('fpHelskarm()');
  assert.equal(begar, 3, 'knappen tar den tillbaka');
  // Välj puck tar inte helskärm: Bluetooth-väljaren behöver trycket.
  doc.fullscreenElement = null;
  app.kor('helTa')({ target: { closest: s => s === '[data-valjare]' ? {} : null } }); await vanta();
  assert.equal(begar, 3);
  // Ett uppdrag som kan visa väljaren (ingen puck med tillstånd än) tar inte heller helskärm, men väl när pucken är känd.
  const upp = { target: { closest: s => s === '#fp_upp' ? {} : null } };
  app.kor('puckNer(); puckKand=null');
  app.kor('helTa')(upp); await vanta();
  assert.equal(begar, 3);
  app.kor('puckKand=true');
  app.kor('helTa')(upp); await vanta();
  assert.equal(begar, 4);
  doc.fullscreenElement = null;
  // Bara i panelen.
  app.visa('map');
  app.kor('helTa({})'); await vanta();
  assert.equal(begar, 4);
  // Maskinens platta, utan startvyn.
  app.lager.delete('snokollStart'); app.lager.set('snokollPlatta', '1');
  app.visa('panel');
  app.kor('helTa({})'); await vanta();
  assert.equal(begar, 5);
  // Plattan står på högkant i hytten: panelen blir större där, inte på en telefon (smalare än 700 punkter).
  assert.match(appHtml, /@media \(orientation:portrait\) and \(min-width:700px\) and \(min-height:1000px\)\{[^}]*\.fp-panel\{[^}]*\}[\s\S]*?\.fp-upp button\{height:88px/);
  // Utan Fullscreen API (iPhone) händer ingenting, och inget fel.
  const ios = medPist();
  ios.lager.set('snokollStart', 'panel');
  ios.ctx.document.documentElement = {};
  ios.visa('panel'); ios.kor('helTa({})');
  assert.deepEqual(utanNat([...app.fel, ...ios.fel]), []);
});

test('pucken: lamporna säger varför den tysta anslutningen misslyckades', async () => {
  // Felet från connect (som Chromium ger när en ihågkommen puck inte har hörts sedan omstarten).
  const app = medPist();
  app.kor('puckNer()'); app.lager.set('snokollPuck', 'p1');
  const bt = bluetooth(app, { kanda: true });
  bt.dev.gatt.connect = () => Promise.reject(Object.assign(new Error('Bluetooth Device is no longer in range.'), { name: 'NetworkError' }));
  const lyss = {};
  bt.dev.addEventListener = (t, f) => { lyss[t] = f; };
  bt.dev.watchAdvertisements = () => Promise.reject(new Error('inte påslaget'));
  app.visa('panel'); await vanta(); await vanta(); await vanta();
  assert.equal(app.kor('puckSenast.text'), 'Webbläsaren fick inte lyssna efter pucken. Anslutningen misslyckades (NetworkError: Bluetooth Device is no longer in range.).');
  // Ingen puck ihågkommen.
  const tom = medPist();
  tom.kor('puckNer()');
  bluetooth(tom, { kanda: [] });
  tom.visa('panel'); await vanta(); await vanta();
  assert.equal(tom.kor('puckSenast.text'), 'Webbläsaren minns ingen puck.');
  // Texten från webbläsaren går genom esc innan den blir HTML.
  app.kor("puckSenast={t:Date.now(),text:'<img src=x>'}");
  assert.doesNotMatch(lampor(app), /<img src=x>/);
  // I ?demo visas inget sådant.
  const demo = medKlocka(undefined, { search: '?demo' });
  assert.doesNotMatch(String(demo.kor("puckSenast={t:Date.now(),text:'x'}; fpLamporHTML()")), /Senaste försöket/);
  assert.deepEqual(utanNat([...app.fel, ...tom.fel]), []);
});

test('mätprov: höjden mot brunnslocket från brunnsrundan 15 november', () => {
  const app = medKlocka();
  const W = no => app.varde(`WELLS.find(w=>w.no===${no})`);
  const k = (no, dh, flytt = 0) => { const w = W(no); return app.varde(`kontrollRakna({brunn:${no},lat:${w.lat + flytt / 111320},lon:${w.lon},h:LOCK_H[${no}]+${dh}})`); };
  // Pucken 3,2 cm över lockets höjd vid brunn 14.
  assert.ok(Math.abs(k(14, 0.032).dlock - 0.032) < 1e-9);
  assert.ok(Math.abs(k(14, -0.05).dlock + 0.05) < 1e-9);
  // Brunnar utan säker lockhöjd ger ingen jämförelse, och inte heller fem meter bort (fel brunn).
  assert.equal(k(5, 0).dlock, null);
  assert.equal(k(13, 0).dlock, null);
  assert.equal(k(14, 0, 6).dlock, null);
  // En meter i sidled (fel ram hos onocoy) ändrar inte höjden mot locket.
  assert.ok(Math.abs(k(14, 0.01, 1).dlock - 0.01) < 1e-9);
  // Talen är brunnsrundans.
  assert.deepEqual(app.varde('LOCK_H'), { 2: 130.489, 4: 127.644, 9: 126.693, 14: 123.167, 16: 119.128, 18: 111.419, 19: 115.289 });
  // Texten efter en mätning, och valet av brunn.
  app.kor('rtkForm.brunn="14"');
  const w = W(14);
  app.kor(`mat.res={lat:${w.lat},lon:${w.lon},h:LOCK_H[14]+0.032,n:30,sd:0.004,ror:0,bort:0}`);
  assert.match(app.kor('rtkMatHTML()'), /Mot brunnslocket: pucken visar <b style="color:var\(--text\)">3,2 cm över lockets höjd<\/b> från brunnsrundan 15 november/);
  assert.match(app.visa('rtk'), /<option value="14" selected>Brunn 14, hörnet mot spåret \(lockets höjd känd\)<\/option>/);
  assert.match(app.main(), /<option value="5">Brunn 5, hörnet mot spåret \(osäkert inmätt\)<\/option>/);
  // En sparad punkt vid brunnen visar skillnaden i listan.
  app.kor('applyKontroll')({ '-Oa': { ts: app.nu(), brunn: 14, lat: w.lat, lon: w.lon, h: 123.167 - 0.021, n: 30, sd: 0.004, uid: 'x', namn: 'Prov' } });
  assert.match(app.kor('kontrollHTML()'), /mot locket −2,1 cm/);
  assert.deepEqual(utanNat(app.fel), []);
});

/* ---------- stoppa och starta igen utan väljaren (21 december) ---------- */

test('pucken: Stoppa behåller pucken, och en vilande puck ansluts igen utan väljaren fast getDevices är tom', async () => {
  const app = medPist();
  app.kor('puckNer()');
  const bt = bluetooth(app, { kanda: [] });   // som Edge på plattan: getDevices finns men minns ingenting
  let fragor = 0; const g0 = bt.dev && app.ctx.navigator.bluetooth.getDevices;
  app.ctx.navigator.bluetooth.getDevices = () => { fragor++; return g0(); };
  let franslagen = 0; const d0 = bt.dev.gatt.disconnect; bt.dev.gatt.disconnect = () => { franslagen++; d0(); };
  app.visa('panel'); await vanta(); await vanta();
  await app.kor("fpUpp('pista')"); await vanta();
  assert.equal(bt.valt.length, 1, 'väljaren första gången');
  assert.equal(app.kor('pist.gar'), true);
  // Stoppa (två tryck): pucken är kvar.
  app.fram(1);
  await app.kor("fpUpp('pista')"); await app.kor("fpUpp('pista')"); await vanta();
  assert.equal(app.kor('pist.pass'), null);
  assert.equal(app.kor('puck.dev'), bt.dev);
  assert.equal(franslagen, 0);
  // Pucken vilar: då kopplas den från, och panelen ansluter den inte själv.
  app.kor("puckVila('prov')");
  assert.equal(app.kor('puck.dev'), null);
  assert.equal(franslagen, 1);
  assert.match(app.kor('fpHintHTML()'), /^Pucken vilar</);
  const k0 = bt.dev.kopplingar;
  app.fram(0.5); app.tick(); await vanta(); await vanta();
  assert.equal(bt.dev.kopplingar, k0);
  // Ett nytt uppdrag: samma puck, ingen väljare och ingen fråga till getDevices.
  const f0 = fragor;
  await app.kor("fpUpp('spara')"); await vanta();
  assert.equal(bt.valt.length, 1, 'ingen ny väljare');
  assert.equal(fragor, f0);
  assert.equal(app.kor('puck.dev'), bt.dev);
  assert.equal(app.kor('pist.gar'), true);
  assert.equal(app.kor('pist.pass.uppdrag'), 'spara');
  // Raderna kommer fram en gång, trots två anslutningar till samma puck.
  app.kor('puckMata=(f=>t=>{globalThis.matat=(globalThis.matat||0)+1;f(t);})(puckMata)');
  bt.fyr(gga({ kl: '120000.00', q: 1 }) + '\r\n');
  assert.equal(app.kor('globalThis.matat'), 1);
  // Också där getDevices inte finns alls (äldre Chrome).
  delete app.ctx.navigator.bluetooth.getDevices;
  app.fram(1); app.kor('pistStoppa()'); app.kor("puckVila('prov')");
  await app.kor("fpUpp('pista')"); await vanta();
  assert.equal(app.kor('pist.gar'), true);
  assert.equal(bt.valt.length, 1);
  assert.deepEqual(utanNat(app.fel), []);
});

test('pucken: byte av uppdrag rör inte anslutningen, heller inte när getDevices är tom', async () => {
  const app = medPist();
  app.kor('puckNer()');
  const bt = bluetooth(app, { kanda: [] });
  let franslagen = 0; const d0 = bt.dev.gatt.disconnect; bt.dev.gatt.disconnect = () => { franslagen++; d0(); };
  app.visa('panel'); await vanta(); await vanta();
  await app.kor("fpUpp('pista')"); await vanta();
  const k0 = bt.dev.kopplingar, avb0 = app.kor('JSON.stringify(puckAvb)');
  app.fram(1);
  await app.kor("fpUpp('spara')"); await app.kor("fpUpp('spara')"); await vanta();
  assert.equal(app.kor('pist.pass.uppdrag'), 'spara');
  assert.equal(app.kor('puck.dev'), bt.dev);
  assert.deepEqual([bt.valt.length, bt.dev.kopplingar, franslagen], [1, k0, 0]);
  assert.equal(app.kor('JSON.stringify(puckAvb)'), avb0, 'ett byte är inget avbrott');
  // Byts uppdraget medan Bluetooth är brutet behålls pucken också, och letandet fortsätter.
  app.kor('puckTappad()'); app.fram(1);
  await app.kor("fpUpp('pista')"); await app.kor("fpUpp('pista')"); await vanta();
  assert.equal(app.kor('pist.pass.uppdrag'), 'pista');
  assert.equal(app.kor('puck.dev'), bt.dev);
  assert.equal(app.kor('puckLage()'), 'bruten');
  assert.equal(bt.valt.length, 1);
  assert.deepEqual(utanNat(app.fel), []);
});

test('pucken: svarar den inte efter en frånkoppling står det varför, väljaren kommer inte, och panelen letar vidare', async () => {
  const app = medPist();
  app.kor('puckNer()');
  const T = medTimrar(app);
  const bt = bluetooth(app, { kanda: [] });
  app.visa('panel'); await vanta(); await vanta();
  await app.kor("fpUpp('pista')"); await vanta();
  app.fram(1); app.kor('pistStoppa()'); app.kor("puckNer('Passet stoppades')");
  const bra = bt.dev.gatt.connect; bt.dev.gatt.connect = () => new Promise(() => { });
  const tryck = app.kor("fpUpp('pista')"); await vanta();
  T.ga(8000); await vanta(); await vanta();
  assert.notEqual(app.kor('puckTystP'), null, 'den nyss anslutna pucken får längre tid än åtta sekunder');
  T.ga(15000); await vanta(); await vanta(); await vanta();
  assert.equal(bt.valt.length, 1, 'ingen väljare');
  await tryck;
  assert.equal(app.kor('pist.gar'), false);
  assert.match(app.kor('fp.toast.t'), /^Pucken hittas inte/);
  assert.equal(app.kor('puckSenast.text'), 'Pucken svarade inte på 15 sekunder.');
  // Pucken svarar igen: panelen ansluter själv, och raden säger vad som hände.
  bt.dev.gatt.connect = bra;
  app.fram(0.5); app.tick(); await vanta(); await vanta(); await vanta();
  assert.equal(app.kor('puck.dev'), bt.dev);
  assert.match(lampor(app), /Senaste avbrottet [^:]+:\d\d: Passet stoppades\. 1 försök misslyckades, senast: Pucken svarade inte på 15 sekunder\. Ansluten igen [^:]+:\d\d utan väljaren\./);
  assert.deepEqual(utanNat(app.fel), []);
});

test('pucken: senaste avbrottet sparas i enheten med tid och orsak', async () => {
  const sparat = a => JSON.parse(a.lager.get('snokollPuckAvbrott') || 'null');
  const app = medPist();
  await app.kor('pistStarta()'); await vanta();
  const t0 = app.nu();
  app.kor('puckTappad()'); app.fram(1); app.kor('puckTappad()');
  assert.equal(sparat(app).vad, 'Bluetooth bröts under passet');
  assert.equal(sparat(app).t, t0, 'tiden är när det bröts, inte det senaste försöket');
  // Stoppa behåller pucken: raden säger fortfarande när och varför det bröts.
  app.kor('pistStoppa()');
  assert.equal(sparat(app).vad, 'Bluetooth bröts under passet');
  app.kor("puckNer('Passet stoppades')");
  assert.equal(sparat(app).vad, 'Passet stoppades, medan Bluetooth redan var brutet');
  // Raden finns kvar när sidan laddats om.
  const ny = medPist({ lagrat: Object.fromEntries(app.lager) });
  assert.match(lampor(ny), /Senaste avbrottet [^<]*Passet stoppades, medan Bluetooth redan var brutet\./);
  // Omladdningen själv räknas, men bara med en puck ansluten.
  assert.match(appHtml, /window\.addEventListener\('pagehide',\(\)=>\{spelBunt\(\); if\(puck\.dev\)puckAvbrott\('Sidan stängdes eller laddades om'\);\}\);/);
  // Koppla från och Välj puck skiljs åt från ett riktigt avbrott.
  await ny.kor('puckAnslut()');
  assert.equal(sparat(ny).vad, 'Koppla från trycktes');
  const bt = bluetooth(ny, { kanda: [] });
  await ny.kor("puckAnslut('valj')"); await vanta();
  assert.equal(sparat(ny).hur, 'med väljaren');
  assert.equal(bt.valt.length, 1);
  await ny.kor("puckAnslut('valj')"); await vanta();
  assert.equal(sparat(ny).vad, 'Välj puck trycktes');
  // Trasigt innehåll i enheten stoppar inget, och texten går genom esc.
  assert.equal(medPist({ lagrat: { snokollPuckAvbrott: '{trasigt' } }).kor('puckAvb'), null);
  assert.equal(medPist({ lagrat: { snokollPuckAvbrott: '{"t":"x"}' } }).kor('puckAvb'), null);
  ny.kor("puckAvb={t:Date.now(),vad:'<img src=x>'}");
  assert.doesNotMatch(lampor(ny), /<img src=x>/);
  // ?demo skriver ingenting.
  const demo = medKlocka(undefined, { search: '?demo' });
  await demo.kor('puckAnslut()'); await demo.kor('puckAnslut()');
  assert.equal(demo.lager.get('snokollPuckAvbrott'), undefined);
  assert.deepEqual(utanNat([...app.fel, ...ny.fel]), []);
});

// 23 december: bollen med siffran på ikonen stod kvar när Snökoll öppnades
// från ikonen. Appen stänger sina notiser när den visas, men först efter
// inloggningen: på inloggningssidan har ingen sett larmen.
test('notiser: Snökoll stänger notiserna som syns när appen visas, inte på inloggningssidan', async () => {
  const a = laddaApp();
  const stangda = [], nollad = [];
  const oppna = ['kanon-5', 'ansokan'].map(tag => ({ tag, close() { stangda.push(tag); } }));
  a.ctx.navigator.serviceWorker = { getRegistration: async () => ({ getNotifications: async () => oppna.filter(n => !stangda.includes(n.tag)) }) };
  a.ctx.navigator.clearAppBadge = async () => { nollad.push(1); };
  const vanta = async () => { for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r)); };
  await a.kor('notiserStang()');
  assert.deepEqual([stangda, nollad.length], [[], 0], 'inloggningssidan stänger inget');
  a.visa();
  await vanta();
  assert.deepEqual([stangda, nollad.length], [['kanon-5', 'ansokan'], 1]);
  // Dold app stänger inget.
  oppna.push({ tag: 'ny', close() { stangda.push('ny'); } });
  a.ctx.document.hidden = true;
  await a.kor('notiserStang()');
  assert.equal(stangda.length, 2);
  a.ctx.document.hidden = false;
  await a.kor('notiserStang()');
  assert.deepEqual(stangda, ['kanon-5', 'ansokan', 'ny']);
  // Utan service worker (vanlig webbläsare utan stöd) blir det inget fel.
  delete a.ctx.navigator.serviceWorker; delete a.ctx.navigator.clearAppBadge;
  await a.kor('notiserStang()');
  assert.deepEqual(a.fel, []);
  // Lyssnarna finns för när appen kommer fram på skärmen igen.
  assert.match(appKod, /document\.addEventListener\('visibilitychange',notiserStang\);\s*window\.addEventListener\('pageshow',notiserStang\);/);
  assert.match(appKod, /besokAnmal\(\);notiserStang\(\)\}/);
});

/* ---------- omgång 1, 26 december: puckens nya plats, fräsens bredd och körningar utan uppdrag ---------- */
const NY_MASKIN = { namn: 'PistenBully 100', antenn: 3, dh: 0.05, dn: 0.4, de: 0.6, sida: -0.76, fras: 4.1, aktiv: true };
const medNyPuck = (djup, val) => { const app = medPanel(djup, val); app.kor('applyPistMaskiner')({ pb100: NY_MASKIN }); return app; };
// Kör från a till b meter längs spåret, en meter i sekunden. snabbt: utan vyns timrar.
const korMeter = (app, a, b, x) => { const r = Math.sign(b - a); for (let m = a; r * (b - m) >= 0; m += r) { app.fram(1 / 60); app.pa(m, 0.5, x); } };
const vidSpar = (app, m, hoger) => app.varde(`(()=>{const [x,y]=fpPunkt(${FP_SM + m}), v=fpKurs(${FP_SM + m},1,3,3)*Math.PI/180; return [x+${hoger}*Math.cos(v),y-${hoger}*Math.sin(v)];})()`);

test('fräsen: ligger till höger om och bakom pucken, efter vart fronten pekar', () => {
  const app = medNyPuck(), nara = (a, b) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-9, a + ' mot ' + b);
  nara(app.varde('frasLage(0,0,0)'), [0.76, -4.1]);        // norrut: höger är öster, bakåt är söder
  nara(app.varde('frasLage(0,0,90)'), [-4.1, -0.76]);      // österut: höger är söder, bakåt är väster
  // En maskin utan inställd plats har pucken kvar över höger band.
  app.kor('applyPistMaskiner')({ pb100: { namn: 'PistenBully 100', antenn: 2.59, aktiv: true } });
  nara(app.varde('frasLage(0,0,0)'), [-0.92, -4.1]);
});

test('fräsen: Pista ritar fräsens väg bakom maskinen, en backning ritas inte som fräst, och inget av det sparas', async () => {
  const app = medNyPuck();
  await app.kor("pistUppdrag('pista'); pistStarta()"); await vanta();
  korMeter(app, 0, 60);
  let L = app.varde('frasLinjer()');
  assert.equal(L.length, 1);
  assert.deepEqual(app.varde('pist.spar'), [], 'ingen smal linje under pucken');
  // Slutet av remsan: 4,1 m bakom pucken och 0,76 m till höger om den.
  let slut = L[0].at(-1), vantad = vidSpar(app, 60 - 1 - 4.1, 0.76);
  assert.ok(Math.hypot(slut[0] - vantad[0], slut[1] - vantad[1]) < 1.2, slut + ' mot ' + vantad);
  // Backar 20 m: fronten står kvar och ingen ny remsa blir till, bara en tunn linje.
  const n = L[0].length;
  korMeter(app, 59, 40);
  L = app.varde('frasLinjer()');
  assert.equal(L.length, 1); assert.ok(L[0].length <= n + 1);
  assert.equal(app.varde('backLinjer()').length, 1);
  // Framåt igen över samma mark: det frästa ritas en gång, inte två lager på varandra.
  korMeter(app, 41, 80);
  L = app.varde('frasLinjer()');
  const langd = L.reduce((s, l) => s + l.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - l[i][0], p[1] - l[i][1]), 0), 0);
  assert.ok(langd > 65 && langd < 95, 'runt 80 m, inte 100: ' + langd);
  assert.doesNotMatch(JSON.stringify([...app.lager.values()]) + JSON.stringify(app.skickat), /remsor/);
  // Ett nytt uppdrag börjar om, och Schakta ritas som en tunn linje.
  app.fram(1); app.kor("pistStoppa(true)"); app.kor("pistUppdrag('schakta')"); await app.kor('pistStarta()');
  korMeter(app, 80, 110);
  assert.deepEqual(app.varde('frasLinjer()'), []);
  assert.ok(app.kor('pist.spar.length') >= 5);
  assert.deepEqual(utanNat(app.fel), []);
});

test('fräsen: backar maskinen ut ur garaget först rättas remsan när fronten blivit säker', async () => {
  const app = medNyPuck();
  await app.kor("pistUppdrag('spara'); pistStarta()"); await vanta();
  korMeter(app, 30, 0);                      // backar 30 m: appen tror att det är framåt
  korMeter(app, 1, 45);
  assert.equal(app.kor('pist.fr.back'), true, 'än så länge är fronten åt fel håll');
  korMeter(app, 46, 75);
  assert.equal(app.kor('pist.fr.back'), false);
  const L = app.varde('frasLinjer()'), alla = L.flat(), bort = m => { const p = vidSpar(app, m, 0.76); return Math.min(...alla.map(q => Math.hypot(q[0] - p[0], q[1] - p[1]))); };
  assert.ok(bort(20) < 2 && bort(50) < 2, 'det som kördes framåt är med, också det som ritades som backning');
  assert.equal(app.varde('pist.remsor[0].back'), true, 'backningen ut är inte fräst');
  assert.deepEqual(utanNat(app.fel), []);
});

test('fräsen: maskinen på kartan ritas i meter med pucken mitt i bilden', () => {
  const app = medNyPuck(), svg = app.kor('fpMaskinSVG()');
  const [x, y, w, h] = /viewBox="([^"]+)"/.exec(svg)[1].split(' ').map(Number);
  assert.ok(Math.abs(x + w / 2) < 1e-9 && Math.abs(y + h / 2) < 1e-9, 'mitten av bilden är pucken');
  assert.match(svg, /<circle cx="0" cy="0" r="\.27"/);
  // Fräsen är 3,13 m bred, centrerad 0,76 m till höger om pucken, och slutar 4,1 m bakom den.
  const matta = [...svg.matchAll(/<rect x="([^"]+)" y="([^"]+)" width="3\.13" height="([^"]+)"/g)].map(m => m.slice(1).map(Number));
  assert.equal(matta.length, 2);
  for (const [mx] of matta) assert.ok(Math.abs(mx + 3.13 / 2 - 0.76) < 0.011);
  assert.ok(Math.abs(matta[1][1] + matta[1][2] - 4.1) < 0.011);
  assert.ok(x <= matta[0][0] && x + w >= matta[0][0] + 3.13 && y + h >= 4.1, 'inget hamnar utanför bilden');
  assert.doesNotMatch(appHtml, /\.fp-mk-maskin svg\{width:/, 'storleken får inte vara fast i stilbladet');
});

test('pist: passet bär puckens placering, och en gammal fil får den gamla', async () => {
  const app = medNyPuck();
  await app.kor('pistStarta()'); await vanta();
  const post = app.skickat[0][`pass/pb100/${PASS_ID}`];
  assert.deepEqual([post.antenn, post.sida, post.fras], [3, -0.76, 4.1]);
  const fil = (t, sek) => { app.kor('efter=efterTom()'); app.kor('efterTaEmot')(posFil([{ ...app.vid(0, 0), t, h: 133 }, { ...app.vid(0, 0), t: t + sek * 1000, h: 133 }])); return app.varde('[efter.gammal,efter.antenn]'); };
  assert.deepEqual(fil(Date.UTC(2026, 11, 20, 20), 60), [true, '2,59'], 'före flytten');
  assert.deepEqual(fil(Date.UTC(2026, 11, 27, 20), 60), [false, '3'], 'efter flytten gäller maskinens inställning');
});

const SPEL = app => JSON.parse(app.lager.get('snokollSpel') || '[]');
const spelNycklar = app => [...app.lager.keys()].filter(k => k.startsWith('snokollSpel'));
// Kör med vyns timrar, så att det skrivs till minnet var femtonde sekund.
const korTick = (app, a, b, x) => { const r = Math.sign(b - a); for (let m = a; r * (b - m) >= 0; m += r) { app.fram(1 / 60); app.pa(m, 0.5, x); app.tick(); } };

test('utan uppdrag: körningen sparas bara i enheten, och blir ett pass först när någon svarat', async () => {
  const app = medNyPuck();
  app.visa('panel');
  const t0 = app.nu();
  korTick(app, 0, 100);
  // Panelen säger att den kör utan uppdrag, och mätaren visar djupet ändå.
  assert.match(app.kor('fpSpelRad().t'), /^[89]0 m utan uppdrag$/);
  assert.equal(Math.round(app.kor('fpMatare().v')), 50);
  korTick(app, 101, 170);
  // Inget har skickats: inte mätningen, inte läget, inte det publika.
  assert.deepEqual([app.skickat, app.lagen, app.pubSkrivet, app.pubSant], [[], [], [], []]);
  assert.equal(SPEL(app).length, 1);
  // Ett uppdrag väljs: passet startar som vanligt, och frågan om det som redan körts kommer.
  await app.kor("fpUpp('pista')"); await vanta();
  assert.equal(app.kor('pist.gar'), true);
  assert.deepEqual([app.kor('fp.ark'), app.kor('spel.pa')], ['fraga', null]);
  assert.match(app.kor('fp.arkHtml'), /Var det också Pista\?[\s\S]*<button class="ja"[^>]*>Ja, Pista<\/button>/);
  assert.equal(app.skickat.length, 1, 'bara passets start');
  const id = app.kor('spelMina()[0].id');
  app.kor(`fpFragaSvar('${id}','pista')`); await vanta(); await vanta(); await vanta(); await vanta();
  const p = Object.assign({}, ...app.skickat.slice(1)), pass = Object.keys(p).find(k => k.startsWith('pass/'));
  assert.match(pass, /^pass\/pb100\/\d{8}T\d{6}-i[a-z0-9]+$/);
  assert.deepEqual([p[pass].uppdrag, p[pass].antenn, p[pass].dh, p[pass].sida, p[pass].fras], ['pista', 3, 0.05, -0.76, 4.1]);
  assert.ok(p[pass].start >= t0 && p[pass].start < t0 + 5000 && p[pass].slut > t0 + 165000 && p[pass].slut <= t0 + 172000, 'körningens tider');
  const yta = Object.entries(p).filter(([k]) => k.startsWith('yta/'));
  assert.ok(yta.length > 120); assert.equal(p[pass].rutor, yta.length);
  for (const [, v] of yta) assert.ok(Math.abs(v.h - 130500) <= 2 && v.t * 1000 >= t0 - 1000 && v.t * 1000 <= t0 + 172000);
  assert.ok(Object.keys(p).filter(k => k.startsWith('strack/')).length >= 10, 'djupet där barmarken är känd');
  const pub = app.pubSant.flatMap(x => Object.entries(x));
  assert.ok(pub.length >= 15 && pub.every(([k, t]) => /^strack\/\d+\/pista$/.test(k) && t >= t0 && t <= t0 + 172000));
  assert.deepEqual([SPEL(app), spelNycklar(app).length], [[], 0], 'tömt i enheten');
  assert.deepEqual(utanNat(app.fel), []);
});

test('utan uppdrag: en provkörning slängs med två tryck och kommer aldrig in i något', async () => {
  const app = medNyPuck();
  app.visa('panel'); korTick(app, 0, 170);
  app.kor('fpSpel()'); assert.match(app.kor('fp.arkHtml'), /Du kör utan uppdrag/);
  app.kor('fpSpelSlut()');
  assert.match(app.kor('fp.arkHtml'), /Vad var det\?/);
  const id = app.kor('spelMina()[0].id');
  app.kor(`fpFragaSlang('${id}')`);
  assert.equal(app.kor('spelMina().length'), 1, 'ett tryck slänger inget');
  app.kor(`fpFragaSlang('${id}')`);
  assert.equal(app.kor('spelMina().length'), 0);
  assert.equal(app.kor('fpSpelRad()'), null);
  assert.deepEqual(spelNycklar(app), []);
  assert.deepEqual([app.skickat, app.lagen, app.pubSkrivet, app.pubSant], [[], [], [], []]);
});

test('utan uppdrag: en stillastående maskin, en kort bit och Mätprov ger ingen körning', () => {
  // I garaget en timme: pucken har fix, men läget flyttar sig bara några centimeter.
  const app = medNyPuck();
  app.visa('panel');
  for (let i = 0; i < 3600; i++) { app.fram(1 / 60); app.pa(10 + 0.03 * Math.sin(i), 0.5); if (i % 5 === 0) app.tick(); }
  assert.equal(app.kor('spelGar()'), false);
  assert.deepEqual(spelNycklar(app), [], 'inget alls i minnet');
  // 60 m och stopp i åtta minuter: för kort, ingen fråga.
  korTick(app, 10, 70); assert.equal(SPEL(app).length, 1);
  const innan = app.kor('spelBunt(),spel.pa.tecken');
  for (let i = 0; i < 300; i++) { app.fram(1 / 60); app.pa(70 + (i % 2) * 0.03); app.tick(); }
  assert.ok(app.kor('spelBunt(),spel.pa.tecken') <= innan + 60, 'stillastående fyller inte på');
  for (let i = 0; i < 100; i++) { app.fram(5 / 60); app.pa(70); app.tick(); }
  assert.equal(app.kor('spelMina().length'), 0); assert.deepEqual(spelNycklar(app), []);
  // Utan att förarpanelen öppnats, och i Mätprov, sparas inget.
  for (const vy of ['efter', 'rtk']) {
    const a = medNyPuck(); a.visa(vy); korTick(a, 0, 170);
    assert.equal(a.kor('spel.pa'), null, vy); assert.deepEqual(spelNycklar(a), []);
  }
  // Fem meter framåt i garaget: inget skrivs.
  const g = medNyPuck(); g.visa('panel'); korTick(g, 0, 5); g.kor('spelBunt()'); assert.deepEqual(spelNycklar(g), []);
  // Mätprov öppnas mitt i en körning: där bärs pucken, så inget läggs till.
  const r = medNyPuck(); r.visa('panel'); korTick(r, 0, 60); const m0 = r.kor('spel.pa.m');
  r.kor("go('rtk')"); korTick(r, 60, 110); assert.equal(r.kor('spel.pa.m'), m0);
  // Långt från spåret, och med en klocka som går fel, sparas inget.
  const b = medNyPuck(); b.visa('panel'); korTick(b, 0, 170, { o: 400 }); assert.equal(b.kor('spel.pa'), null);
  const c = medNyPuck(); c.kor('applyKlock')(9 * 60000); c.visa('panel'); korTick(c, 0, 170); assert.equal(c.kor('spelGar()'), false);
});

test('utan uppdrag: åtta minuter stilla avslutar körningen, och frågan ligger kvar i Efter passet', async () => {
  const app = medNyPuck();
  app.visa('panel'); korTick(app, 0, 170);
  for (let i = 0; i < 100; i++) { app.fram(5 / 60); app.pa(170); app.tick(); }
  assert.equal(app.kor('spel.pa'), null);
  assert.match(app.kor('fpSpelRad().t'), /^1[67]0 m · vad var det\?$/);
  const html = app.visa('efter');
  assert.match(html, /id="spelkort"[\s\S]*Körningar utan uppdrag[\s\S]*Provkörning, släng den/);
  for (const kod of onclick(html).filter(k => /spel/.test(k))) assert.deepEqual(korOnclick(kod, ['spelSvara', 'spelSlangKort', 'hjalp']).intrang, [], kod);
  // Spåra: då markeras sträckorna för gästerna, med tiden de kördes.
  app.kor(`spelSvara('${app.kor('spelMina()[0].id')}','spara')`); await vanta(); await vanta(); await vanta();
  assert.ok(app.pubSant.flatMap(x => Object.keys(x)).filter(k => k.endsWith('/spara')).length >= 15);
  assert.match(app.visa('efter'), /1[67]0 m sparat som Spåra\./);
  assert.deepEqual(utanNat(app.fel), []);
});

test('utan uppdrag: körningen klarar en omladdning, och hör till kontot som körde', async () => {
  const app = medNyPuck();
  app.visa('panel'); korTick(app, 0, 100);
  const rutor = app.kor("spelText(spel.pa).split(';').length");
  // Sidan laddas om en minut senare: samma körning fortsätter.
  const ny = medNyPuck(undefined, { lagrat: Object.fromEntries(app.lager) });
  ny.fram(3); ny.kor('applyPistKonto')('pb100');
  const kvar = ny.varde('[spel.pa&&spel.pa.m>80,spel.lista.length]'); assert.deepEqual(kvar, [true, 0]);
  ny.visa('panel'); korTick(ny, 100, 180);
  ny.kor('fpSpelSlut()');
  assert.equal(ny.kor('spelMina().length'), 1);
  assert.ok(ny.kor("spelText(spelMina()[0]).split(';').length") > rutor + 60, 'det som mättes före omladdningen är med');
  // Ett annat konto ser den inte och tar inte bort den.
  const annan = medNyPuck(undefined, { lagrat: Object.fromEntries(ny.lager) });
  annan.ctx.dammMe = () => ({ uid: 'annan', namn: 'Annan' }); annan.kor('pist.aterta=false'); annan.kor('applyPistKonto')('pb100');
  assert.deepEqual(annan.varde('[spelMina().length,spel.lista.length]'), [0, 1]);
  // Efter två veckor är den borta, med allt den sparat.
  const sen = medNyPuck(undefined, { lagrat: Object.fromEntries(ny.lager) });
  sen.fram(15 * 1440); sen.kor('pist.aterta=false'); sen.kor('applyPistKonto')('pb100');
  assert.equal(sen.kor('spel.lista.length'), 0); assert.deepEqual(spelNycklar(sen), []);
});

test('utan uppdrag: det som mätts senare skrivs inte över', async () => {
  const app = medNyPuck();
  app.visa('panel'); korTick(app, 0, 170);
  await app.kor("fpUpp('spara')"); await vanta();
  korTick(app, 60, 90);                       // passet mäter om en bit av samma väg,
  korTick(app, 130, 150);                     // och en bit där barmarken är okänd
  const R = app.varde("(()=>{const s=spelMina()[0], r=spelRakna(s,'pista'), b=efterBuntar(r,'i'); return b.flatMap(p=>Object.keys(p));})()");
  const om = app.varde('[...pist.passRutor]');
  assert.ok(om.length > 20);
  for (const k of om) assert.ok(!R.includes('yta/' + k), 'rutan ' + k + ' är nyare i passet');
  assert.ok(R.filter(k => k.startsWith('yta/')).length > 80, 'resten kommer med');
});

test('pucken vilar: på batteri kopplas den från efter åtta minuter stilla utan pass, och ett tryck ansluter den igen', async () => {
  const kor = async (laddar, efter) => {
    const app = medPist(); app.kor('puckNer()');
    const bt = bluetooth(app, { kanda: [] }); medBatteri(app, 0.9, laddar);
    app.visa('panel'); await vanta(); await vanta();
    await app.kor("fpUpp('pista')"); await vanta(); app.fram(1);
    await app.kor("fpUpp('pista')"); await app.kor("fpUpp('pista')"); await vanta();
    assert.equal(app.kor('puck.dev'), bt.dev, 'kvar efter Stoppa');
    for (let i = 0; i < efter; i++) { app.fram(1); app.tick(); }
    return { app, bt };
  };
  const { app, bt } = await kor(false, 7);
  assert.equal(app.kor('puck.dev'), bt.dev);
  app.fram(1.1); app.tick();
  assert.equal(app.kor('puck.dev'), null, 'före de tio minuterna då Windows somnar');
  assert.match(app.kor('fpHintHTML()'), /Pucken vilar<small>Tryck på skärmen så ansluter den igen<\/small>/);
  assert.match(lampor(app), /Maskinen stod still i åtta minuter utan pass/);
  app.kor('vilaRor()'); await vanta(); await vanta();
  assert.equal(app.kor('puck.dev'), bt.dev); assert.equal(bt.valt.length, 1, 'ingen ny väljare');
  // Laddar enheten somnar den inte: pucken är kvar, så att en maskin som börjar rulla spelas in.
  const L = await kor(true, 30); assert.equal(L.app.kor('puck.dev'), L.bt.dev);
  // Släcks skärmen utan pass kopplas den från direkt, och under ett pass aldrig.
  const M = await kor(false, 1);
  M.app.ctx.document.hidden = true; M.app.handelse ? M.app.handelse('visibilitychange') : M.app.kor("if(vilaFar()&&!spelRullar())puckVila('Skärmen släcktes utan att ett pass gick')");
  assert.equal(M.app.kor('puck.dev'), null);
  M.app.ctx.document.hidden = false;
  await M.app.kor("fpUpp('pista')"); await vanta(); assert.equal(M.app.kor('vilaFar()'), false);
  assert.deepEqual(utanNat(app.fel), []);
});

test('pucken: minns webbläsaren ingen puck står en stor knapp där, annars ansluter panelen själv', async () => {
  const app = medPist(); app.kor('puckNer()');
  const bt = bluetooth(app, { kanda: [] });
  app.visa('panel'); await vanta(); await vanta(); await vanta();
  assert.match(app.kor('fpHintHTML()'), /^<button class="fp-anslut" data-valjare onclick="fpValjPuck\(\)">Anslut pucken<\/button>/);
  app.kor('fpValjPuck()'); await vanta(); await vanta();
  assert.equal(app.kor('puck.dev'), bt.dev); assert.equal(bt.valt.length, 1);
  assert.match(app.kor('fpHintHTML()'), /^Välj uppdrag för att starta/);
  assert.equal(app.kor('pist.gar'), false, 'knappen ansluter bara');
  // En puck som webbläsaren minns ansluts utan knapp och utan väljare.
  const b = medPist(); b.kor('puckNer()'); b.lager.set('snokollPuck', 'p1'); const bt2 = bluetooth(b, { kanda: true });
  b.visa('panel'); await vanta(); await vanta();
  assert.equal(b.kor('puck.dev'), bt2.dev); assert.equal(bt2.valt.length, 0);
});

/* ---------- sista varvet före parkeringen (26 december) ---------- */

const VARV_L = 2332.88;
/* Kör längs spårlinjen från s0 till s1 (meter längs varvet, kan passera
   nollan), fem meter var tredje sekund, som maskinen gör på kvällen. */
function medSista(val) {
  const app = medNyPuck(undefined, val);
  const punkt = (x, y) => app.prov({ n: (y - app.B4XY[1]) + 0.4, o: (x - app.B4XY[0]) + 0.6, yta: 130.5 });
  app.B4XY = app.varde(`barXY(${B4.lat},${B4.lon})`);
  app.kor('applyPub')({});
  const kor = (s0, s1) => { const r = Math.sign(s1 - s0); for (let s = s0; r * (s1 - s) >= 0; s += 5 * r) { app.fram(3 / 60); punkt(...app.varde(`fpPunkt(${((s % VARV_L) + VARV_L) % VARV_L})`)); app.tick(); } };
  const sta = (plats, sek) => { const [x, y] = app.varde(`barXY(SISTA_PLATS[${plats}].lat,SISTA_PLATS[${plats}].lon)`); for (let i = 0; i < sek; i += 3) { app.fram(3 / 60); punkt(x, y); } };
  return Object.assign(app, { kor5: kor, sta, slapp: async () => { for (let i = 0; i < 12; i++) await vanta(); },
    fraga: () => app.varde('(q=>q&&{id:q.id,m:Math.round(q.m),segs:q.segs.length,t0:q.t0,t1:q.t1})(sistaFraga())'),
    spara: () => app.pubSant.flatMap(x => Object.entries(x)).filter(([k]) => k.endsWith('/spara')),
    iDb: () => app.skickat.filter(p => p['fraga/pb100']).map(p => p['fraga/pb100']) });
}
const starta = async (app, u) => { app.visa('panel'); await app.kor(`fpUpp('${u}')`); await vanta(); };

test('sista varvet: räknas bakåt till där maskinen kör om samma väg, åt vilket håll den än kör', () => {
  const app = medPuck(), antal = app.kor('sparAntalSeg()');
  // En logg i en sträcka var sjunde sekund: [från, till] i sträckor, ett tal = paus i sekunder.
  const logg = (delar, u = 'pista') => { const L = []; let t = 1800000000; for (const d of delar) { if (typeof d === 'number') { t += d; continue; } const r = Math.sign(d[1] - d[0]); for (let s = d[0]; r * (d[1] - s) >= 0; s += r) { t += 7; L.push([t, ((s % antal) + antal) % antal, d[2] || u]); } } return L; };
  const varv = L => { app.ctx.__L = L; return app.varde('(V=>V&&{n:V.segs.length,t0:V.t0,t1:V.t1})(sistaVarvet(__L))'); };
  // Två hela varv åt samma håll: bara det sista, medsols och motsols.
  for (const r of [1, -1]) {
    const L = logg([[42, 42 + r * 2 * antal]]), V = varv(L);
    assert.ok(Math.abs(V.n - antal) <= 1, `${r}: ${V.n} sträckor`);
    assert.ok(Math.abs((V.t1 - V.t0) / 7 - antal) <= 10, 'bara det sista varvets tid');
  }
  // Pistning åt ett håll, spårning åt det andra, med vändningen vid garaget: som 20 december.
  let L = logg([[42 - antal, 42], [41, 42 - antal]]), V = varv(L);
  assert.ok(V.n >= antal - 1 && Math.abs((V.t1 - V.t0) / 7 - antal) <= 10, JSON.stringify(V));
  // Halva varvet spåras efter ett helt pistat, med en paus vid garaget: bara halvan räknas.
  V = varv(logg([[42, 42 + antal], 240, [42, 42 + 95]]));
  assert.ok(V.n >= 94 && V.n <= 97, V.n + ' sträckor');
  // Ut och tillbaka på samma sida av gatan, utan att ha varit vid garaget däremellan, är ett varv.
  V = varv(logg([[46, 80], [79, 46]]));
  assert.ok(V.n === 35 && (V.t1 - V.t0) / 7 >= 60, JSON.stringify(V));
  // En paus någon annanstans på spåret delar inte varvet.
  V = varv(logg([[42, 80], 600, [81, 120]])); assert.ok(V.n >= 78, V.n + ' sträckor');
  // Har föraren valt Spåra under varvet finns inget att fråga om. Förra varvets Spåra räknas inte dit.
  assert.equal(varv(logg([[42, 100], [101, 41 + antal, 'spara']])), null);
  assert.ok(varv(logg([[42, 41 + antal, 'spara'], [42 + antal, 41 + 2 * antal]])).n > antal - 12);
  assert.equal(varv([]), null);
});

test('sista varvet: parkerad vid garaget kommer frågan, och bara ett ja ändrar det gästerna ser', async () => {
  const app = medSista(); await starta(app, 'pista');
  app.kor5(440, 440 + VARV_L - 30);
  assert.equal(app.fraga(), null, 'ingen fråga medan den kör');
  app.sta(0, 24); assert.equal(app.fraga(), null, 'en vändning i infarten räcker inte');
  app.sta(0, 15); await app.slapp();
  const q = app.fraga();
  assert.ok(q && q.m > 2100 && q.m <= 2340, JSON.stringify(q));
  assert.equal(app.kor('fp.ark'), 'sista');
  assert.match(app.kor('fp.arkHtml'), /Var det sista en spårning på 2,[23] km\?[\s\S]*Ja, spårat[\s\S]*Nej[\s\S]*Svara senare/);
  assert.match(app.kor('fpSpelRad().t'), /^2,[23] km · spårning\?$/);
  assert.deepEqual(app.spara(), [], 'inget står som spårat utan ett svar');
  // Frågan ligger i databasen, så att någon annan kan svara.
  assert.equal(app.iDb().length, 1);
  assert.deepEqual([app.iDb()[0].id, app.iDb()[0].svar], [q.id, undefined]);
  // Den flyttas till skogen mitt emot: samma varv, samma fråga.
  app.sta(1, 60); assert.equal(app.fraga().id, q.id); assert.equal(app.iDb().length, 1);
  // Svara senare: arket stängs men frågan finns kvar på kartan och i Efter passet.
  app.kor('fpArkStang()'); assert.equal(app.fraga().id, q.id);
  const html = app.visa('efter');
  assert.match(html, /id="sistakort"[\s\S]*Var det sista en spårning på 2,[23] km\?/);
  for (const kod of onclick(html).filter(k => /sista/.test(k))) assert.deepEqual(korOnclick(kod, ['sistaSvaraKort', 'hjalp']).intrang, [], kod);
  app.kor(`sistaSvaraKort('${q.id}','ja')`); await app.slapp();
  const S = app.spara();
  assert.equal(S.length, q.segs);
  assert.ok(S.every(([, t]) => t >= q.t0 * 1000 && t <= q.t1 * 1000), 'tiderna då det kördes, inte då någon svarade');
  assert.equal(app.iDb().at(-1).svar, 'ja');
  assert.equal(app.fraga(), null);
  assert.match(app.main(), /står som spårat för gästerna/);
  assert.deepEqual(utanNat(app.fel), []);
});

test('sista varvet: ett nej ändrar ingenting, och samma varv ger ingen ny fråga', async () => {
  const app = medSista(); await starta(app, 'pista');
  app.kor5(1400, 1400 + 900); app.kor5(2300, 1390); app.sta(1, 45); await app.slapp();
  const q = app.fraga(); assert.ok(q, 'skogsplatsen räknas också');
  app.kor(`fpSistaSvar('${q.id}','nej')`); await app.slapp();
  assert.deepEqual(app.spara(), []);
  assert.equal(app.iDb().at(-1).svar, 'nej');
  app.sta(0, 60); app.sta(1, 60); await app.slapp();
  assert.equal(app.fraga(), null);
  // Efter en omladdning är svaret kvar.
  const ny = medSista({ lagrat: Object.fromEntries(app.lager) }); ny.fram(400); ny.kor('pist.aterta=false'); ny.kor('applyPistKonto')('pb100');
  assert.equal(ny.fraga(), null); assert.equal(ny.kor('sista.svar'), 'nej');
});

test('sista varvet: stängs plattan av före frågan kommer den nästa gång appen startar, och ligger kvar tills någon svarat', async () => {
  const app = medSista(); await starta(app, 'transport');
  app.kor5(500, 420 + VARV_L); app.tick(); app.tick(); app.tick(); app.tick(); app.tick();
  assert.equal(app.fraga(), null);
  const ny = medSista({ lagrat: Object.fromEntries(app.lager) });
  ny.fram(app.nu() / 60000 - ny.nu() / 60000 + 600); ny.kor('pist.aterta=false'); ny.kor('applyPistKonto')('pb100'); await ny.slapp();
  const q = ny.fraga(); assert.ok(q && q.m > 2000, JSON.stringify(q));
  // En omladdning till: samma fråga. Efter en vecka är den borta.
  const sen = medSista({ lagrat: Object.fromEntries(ny.lager) });
  sen.fram(ny.nu() / 60000 - sen.nu() / 60000 + 1440); sen.kor('pist.aterta=false'); sen.kor('applyPistKonto')('pb100');
  assert.equal(sen.fraga().id, q.id);
  sen.fram(7 * 1440); assert.equal(sen.fraga(), null);
  // Slutade loggen mitt ute på spåret är varvet inte kört klart: ingen fråga.
  const ute = medSista(); await starta(ute, 'pista'); ute.kor5(500, 1000); for (let i = 0; i < 5; i++) ute.tick();
  const ut2 = medSista({ lagrat: Object.fromEntries(ute.lager) }); ut2.fram(ute.nu() / 60000 - ut2.nu() / 60000 + 600); ut2.kor('pist.aterta=false'); ut2.kor('applyPistKonto')('pb100');
  assert.equal(ut2.fraga(), null);
});

test('sista varvet: tystnar pucken vid garaget kommer frågan ändå', async () => {
  const app = medSista(); await starta(app, 'pista');
  app.kor5(500, 420 + VARV_L); assert.equal(app.fraga(), null);
  for (let i = 0; i < 14; i++) { app.fram(5 / 60); for (let j = 0; j < 5; j++) app.tick(); }
  assert.ok(app.fraga());
});

test('sista varvet: Stoppa vid garaget frågar först om varvet och sedan hur det blev', async () => {
  const app = medSista(); await starta(app, 'pista');
  app.kor5(500, 420 + VARV_L);
  await app.kor("fpUpp('pista')"); await app.kor("fpUpp('pista')"); await app.slapp();
  assert.equal(app.kor('pist.pass'), null); assert.equal(app.kor('fp.ark'), 'sista');
  app.kor(`fpSistaSvar('${app.fraga().id}','ja')`); await app.slapp();
  assert.equal(app.kor('fp.ark'), 'betyg');
  assert.ok(app.spara().length > 200);
  // Svara senare: frågan ligger kvar, och betyget på passet kommer ändå.
  const c = medSista(); await starta(c, 'pista'); c.kor5(500, 420 + VARV_L);
  await c.kor("fpUpp('pista')"); await c.kor("fpUpp('pista')"); c.kor('fpSistaSenare()');
  assert.deepEqual([c.kor('fp.ark'), !!c.fraga(), c.spara()], ['betyg', true, []]);
  // Kör maskinen iväg igen stängs arket, men frågan finns kvar.
  c.kor('fpArkStang();fpSista()'); c.kor5(420, 600); assert.deepEqual([c.kor('fp.ark'), !!c.fraga()], ['', true]);
  // Mitt ute på spåret kommer bara "Hur blev det?".
  const b = medSista(); await starta(b, 'pista'); b.kor5(500, 1000);
  await b.kor("fpUpp('pista')"); await b.kor("fpUpp('pista')");
  assert.deepEqual([b.kor('fp.ark'), b.fraga()], ['betyg', null]);
});

test('sista varvet: har föraren valt Spåra, eller är varvet redan inskrivet, frågas inget', async () => {
  const app = medSista(); await starta(app, 'spara');
  app.kor5(500, 420 + VARV_L); app.sta(0, 60); await app.slapp();
  assert.equal(app.fraga(), null); assert.deepEqual(app.iDb(), []);
  // Skrivet för hand medan frågan stod kvar.
  const b = medSista(); await starta(b, 'pista'); b.kor5(500, 420 + VARV_L); b.sta(0, 45); assert.ok(b.fraga());
  b.kor('applyPub')({ strack: Object.fromEntries(Array.from({ length: 234 }, (_, i) => [i, { spara: b.nu() }])) });
  assert.equal(b.fraga(), null);
});

test('sista varvet: en annan telefon kan svara, och svaret når plattan', async () => {
  const platta = medSista(); await starta(platta, 'pista'); platta.kor5(500, 420 + VARV_L); platta.sta(0, 45); await platta.slapp();
  const post = platta.iDb()[0], tel = medSista();
  tel.fram(platta.nu() / 60000 - tel.nu() / 60000 + 30); tel.kor('applyPub')({});
  tel.kor('applyPistFraga')({ pb100: post });
  assert.match(tel.visa('efter'), /Var det sista en spårning på 2,3 km\?/);
  tel.kor(`sistaSvaraKort('${post.id}','ja')`); await tel.slapp();
  assert.equal(tel.spara().length, post.segs.split(';').length);
  assert.ok(tel.spara().every(([, t]) => t >= post.t0 && t <= post.t1));
  const svar = tel.iDb().at(-1); assert.deepEqual([svar.id, svar.svar, svar.t1], [post.id, 'ja', post.t1]);
  platta.kor('applyPistFraga')({ pb100: svar }); assert.equal(platta.fraga(), null);
  // Skräp i databasen visas aldrig.
  for (const fel of [{ ...post, id: "v'+alert(1)+'" }, { ...post, segs: 'x' }, { ...post, segs: '999,1800000000' }, 'hej', { ...post, svar: 'nej' }]) {
    const t = medSista(); t.fram(platta.nu() / 60000 - t.nu() / 60000 + 30); t.kor('applyPistFraga')({ pb100: fel }); assert.equal(t.fraga(), null, JSON.stringify(fel).slice(0, 60));
  }
  // Ett konto som inte får mäta ser ingen fråga.
  const annan = medSista(); annan.fram(platta.nu() / 60000 - annan.nu() / 60000 + 30); annan.kor('applyPistFraga')({ pb100: post }); assert.ok(annan.fraga());
  annan.kor('applyPistKonto')(null); assert.equal(annan.fraga(), null);
});

test('sista varvet: utan nät, eller med ett nej från databasen, stoppas inte mätningarna och svaret kommer fram senare', async () => {
  const app = medSista(); await starta(app, 'pista'); app.kor5(500, 420 + VARV_L);
  app.svaraMed(() => Promise.reject(Object.assign(new Error('nej'), { code: 'PERMISSION_DENIED' })));
  app.kor('pistKo.length=0'); app.sta(0, 45); await app.slapp();
  assert.ok(app.fraga()); assert.equal(app.kor('pist.nekad'), false, 'kön med mätningar är inte stoppad av frågan');
  assert.ok(!app.ko().some(b => Object.keys(b.p).some(k => k.startsWith('fraga'))), 'frågan ligger inte i kön');
  // Ja utan nät: det ligger kvar i enheten, också efter en omladdning, tills gästernas del visar det.
  app.kor('applyPistNat')(false); app.kor(`fpSistaSvar('${app.fraga().id}','ja')`); await app.slapp();
  assert.deepEqual(app.spara(), []);
  const ny = medSista({ lagrat: Object.fromEntries(app.lager) }); ny.fram(app.nu() / 60000 - ny.nu() / 60000 + 60); ny.kor('pist.aterta=false'); ny.kor('applyPistKonto')('pb100');
  ny.kor('applyPub')({}); for (let i = 0; i < 5; i++) ny.tick(); await ny.slapp();
  const S = ny.spara(); assert.ok(S.length > 200);
  const strack = {}; for (const [k, t] of S) strack[k.split('/')[1]] = { spara: t };
  const n = S.length; ny.kor('applyPub')({ strack }); for (let i = 0; i < 10; i++) ny.tick(); await ny.slapp();
  assert.equal(ny.kor('sista.klar'), true); assert.equal(ny.spara().length, n, 'skickas inte om när det kommit fram');
});

test('sista varvet: kört utan uppdrag stannar frågan i enheten, och ett ja delar körningen', async () => {
  const app = medSista(); app.visa('panel');
  app.kor5(420, 420 + 450); app.kor5(860, 440);     // först en sväng söderut och tillbaka
  app.fram(3); app.kor5(440, 420 + VARV_L);          // paus, och sedan varvet
  app.sta(0, 45); app.tick(); await app.slapp();
  const q = app.fraga(); assert.ok(q && q.m > 2200, JSON.stringify(q));
  assert.deepEqual([app.skickat, app.pubSant], [[], []], 'inget om körningen lämnar enheten');
  const m = app.kor('spel.pa.m');
  app.kor(`fpSistaSvar('${q.id}','ja')`); await app.slapp(); await app.slapp();
  assert.ok(app.spara().length >= q.segs - 1);
  const p = Object.assign({}, ...app.skickat), pass = Object.entries(p).filter(([k]) => k.startsWith('pass/'));
  assert.equal(pass.length, 1); assert.equal(pass[0][1].uppdrag, 'spara');
  assert.ok(pass[0][1].start >= q.t0 * 1000 - 1000);
  assert.ok(Object.values(p).every(v => !v || !v.segs), 'frågan skickas inte till databasen');
  // Det som kördes före väntar på sin egen fråga.
  assert.equal(app.kor('fp.ark'), 'fraga'); assert.equal(app.kor('spelMina().length'), 1);
  const kvar = app.varde('[spelMina()[0].m,spelMina()[0].t1]'); assert.ok(kvar[0] > 400 && kvar[0] < m - 2000, kvar + ' av ' + m); assert.ok(kvar[1] <= q.t0 * 1000);
  const tider = app.kor('spelText(spelMina()[0])').split(';').filter(Boolean).map(r => +r.split(',')[3]);
  assert.ok(tider.length > 50 && tider.every(t => t < q.t0), tider.length + ' rutor, ' + Math.max(...tider) + ' mot ' + q.t0);
  assert.deepEqual(utanNat(app.fel), []);
});

test('sista varvet: ett nej om en körning utan uppdrag sparar ingenting, och körningen frågas om för sig', async () => {
  const app = medSista(); app.visa('panel'); app.kor5(440, 420 + VARV_L); app.sta(0, 45); await app.slapp();
  app.kor(`fpSistaSvar('${app.fraga().id}','nej')`); await app.slapp();
  assert.deepEqual([app.skickat, app.pubSant], [[], []]);
  app.kor('fpSpelSlut()'); assert.equal(app.kor('spelMina().length'), 1); assert.ok(app.kor('spelMina()[0].m') > 2000);
});

test('sista varvet: i ?demo ligger frågan kvar fast låtsaspucken rullar, och inget sparas eller skickas', async () => {
  const app = medSista(); app.kor('real=false'); await starta(app, 'pista');
  app.kor5(1000, 1080); app.kor("pist.pass&&fpStoppa()"); assert.equal(app.kor('fp.ark'), 'sista');
  const skickat = app.skickat.length; app.kor5(1080, 1150);
  assert.equal(app.kor('fp.ark'), 'sista');
  app.kor(`fpSistaSvar('${app.kor('sistaFraga().id')}','ja')`); await app.slapp();
  assert.deepEqual([app.spara(), app.iDb(), app.skickat.length, app.lager.has('snokollVarv'), app.lager.has('snokollSista')], [[], [], skickat, false, false]);
});

test('sista varvet: loggen och frågan hör till kontot, och loggen lämnar aldrig enheten', async () => {
  const app = medSista(); await starta(app, 'pista'); app.kor5(500, 420 + VARV_L); app.sta(0, 45); await app.slapp();
  assert.ok(app.lager.has('snokollVarv') && app.lager.has('snokollSista'));
  const annan = medSista({ lagrat: Object.fromEntries(app.lager) }); annan.fram(app.nu() / 60000 - annan.nu() / 60000 + 30);
  annan.ctx.dammMe = () => ({ uid: 'annan', namn: 'Annan' }); annan.kor('pist.aterta=false'); annan.kor('applyPistKonto')('pb100');
  assert.equal(annan.fraga(), null);
  assert.doesNotMatch(appHtml.match(/function varvSpara[\s\S]*?\n}/)[0], /pistSkicka|pubSkicka|pistKo/, 'loggen lämnar aldrig enheten');
});

/* ---------- följ pistmaskinen: den avskalade panelen för den som tittar ---------- */
// En telefon som bara tittar: ingen puck, inget konto som får mäta. m = meter längs spåret från FP_SM.
function medFoljare(djup = () => 0.5, { som = null } = {}) {
  const app = medPanel(djup); if (som) app.kor(`roll='${som}'`);
  app.kor('applyPistKonto')(null);
  const nya = [], fraga = []; app.ctx.pistYtaNya = t => { fraga.push(t); return Promise.resolve(Object.fromEntries(nya)); };
  let puckAnrop = 0; app.ctx.navigator.bluetooth = { getDevices: () => { puckAnrop++; return Promise.resolve([]); }, requestDevice: () => { puckAnrop++; return Promise.reject(new Error('nej')); } };
  const post = (m, x = {}) => { const [lon, lat] = app.kor(`fpLL(...fpPunkt(${FP_SM + m}))`);
    return Object.assign({ ts: app.nu(), q: 4, lat: +lat.toFixed(7), lon: +lon.toFixed(7), sdu: 12, djup: 620, uppdrag: 'spara', pass: 'p1' }, x); };
  const lage = n => app.kor('applyPistNu')(n ? { pb100: n } : null);
  const sek = s => { app.fram(s / 60); app.kor('fpTick()'); };
  const html = () => { app.kor('render()'); return app.main(); };
  const text = () => { const h = html(); return { status: /id="fp_status"[^>]*><i><\/i><span>([^<]*)</.exec(h)[1], hint: (/id="fp_hint">([\s\S]*?)<\/div>/.exec(h) || [, ''])[1], djup: app.varde('fpMatare()') }; };
  return Object.assign(app, { nya, fraga, post, lage, sek, html, text, puckAnrop: () => puckAnrop });
}
const sparLage = app => JSON.parse(JSON.stringify([app.skickat, app.lagen, app.pubSkrivet, app.pubSant, app.ko ? app.ko() : []]));

test('följ: alla roller ser läget, djupet och uppdraget, men ingen kan ändra något eller nå pucken', async () => {
  for (const som of ['volontar', 'medlem', 'admin']) {
    const app = medFoljare(() => 0.5, { som }); app.lage(app.post(0));
    const h = app.visa('folj'); await vanta(); app.sek(1);
    assert.equal(app.kor('current'), 'folj', som);
    const t = app.text();
    assert.deepEqual([t.status, t.hint, Math.round(t.djup.v)], ['Spårar nu', '', 62]);
    // Knapparna: hjälpen, de tre zoomlägena, tillbaka och 3D. Ingenting annat.
    assert.deepEqual([...new Set(onclick(h))].sort(), ["fpNiva('en')", "fpNiva('hela')", "fpNiva('tre')", "go('sno3d')", "go('start')", "hjalp('folj')"]);
    for (let i = 0; i < 30; i++) app.sek(5);
    assert.equal(app.puckAnrop(), 0, 'pucken rörs aldrig');
    assert.deepEqual(sparLage(app), [[], [], [], [], []], 'ingenting skrivs');
    assert.deepEqual(utanNat(app.fel), []);
  }
});

test('följ: gammalt läge visas aldrig som färskt, och när passet är slut står det', async () => {
  const app = medFoljare(); app.kor('pist.nuKant=false'); app.visa('folj'); await vanta();
  assert.equal(app.text().status, 'Hämtar läget …');
  app.lage(app.post(0)); app.sek(0); app.sek(19);
  assert.ok(app.text().djup.v > 0);
  assert.equal(app.text().status, 'Spårar nu');
  app.sek(2);
  let t = app.text();
  assert.match(t.status, /^Hördes senast \d\d:\d\d$/); assert.equal(app.kor('foljDjup()'), null); assert.deepEqual([t.djup.v, t.djup.ord], [null, 'Inget nytt värde'], 'inget djup när läget är gammalt');
  assert.equal(app.kor('fpLage().k'), 'ingen'); assert.ok(app.kor('fpLage().x') != null, 'maskinen står kvar, grå');
  // Den hörs igen.
  app.lage(app.post(10)); app.sek(0); assert.equal(app.text().status, 'Spårar nu');
  // Byte av uppdrag: läget är borta några sekunder, och passet är inte slut.
  app.lage(null); app.sek(0); app.sek(4); assert.equal(app.text().status, 'Spårar nu');
  app.lage(app.post(14, { uppdrag: 'pista', pass: 'p2' })); app.sek(0); assert.equal(app.text().status, 'Pistar nu');
  // Föraren stoppar.
  app.lage(null); app.sek(0); app.sek(16); t = app.text();
  assert.equal(t.status, 'Passet är slut'); assert.match(t.hint, /^Passet är slut<small>/); assert.equal(t.djup.v, null);
  // Den som öppnar notisen efteråt ser samma sak direkt.
  const sen = medFoljare(); sen.lage(null); sen.visa('folj'); assert.equal(sen.text().status, 'Passet är slut');
});

test('följ: åldern räknas mot databasens klocka, och utan nät skylls det inte på maskinen', async () => {
  // Telefonens klocka går fem minuter före: läget är ändå färskt.
  const app = medFoljare(); app.kor('applyKlock')(-300000); app.lage(app.post(0, { ts: app.nu() - 300000 })); app.visa('folj'); await vanta(); app.sek(1);
  assert.equal(app.text().status, 'Spårar nu');
  app.kor('applyPistNat')(false); app.sek(30);
  assert.equal(app.text().status, 'Telefonen saknar nät');
});

test('följ: utan läge vid spåret, och utan RTK-fix, visas inget djup', async () => {
  const app = medFoljare(); app.lage({ ts: app.nu(), q: 0, uppdrag: 'spara', pass: 'p1' }); app.visa('folj'); await vanta(); app.sek(1);
  let t = app.text(); assert.equal(t.status, 'Spårar · inget läge'); assert.match(t.hint, /^Inget läge just nu/); assert.equal(t.djup.v, null);
  app.lage(app.post(0, { q: 5, djup: undefined })); app.sek(1); t = app.text();
  assert.equal(t.status, 'Spårar nu'); assert.deepEqual([t.djup.v, t.djup.ord], [null, 'Inget djup mäts']);
});

test('följ: hela snöytan hämtas en gång, och sedan bara det nya, en gång i minuten medan maskinen hörs', async () => {
  const app = medFoljare(m => m < 60 ? 0.3 : null); app.lage(app.post(0)); app.visa('folj'); await vanta(); await vanta();
  const [gx, gy] = app.kor(`fpPunkt(${FP_SM + 80})`).map(Math.floor), sek = Math.round(app.nu() / 1000);
  assert.equal(app.kor(`fpProv(${FP_SM + 80})`), null);
  app.nya.push([gx + ',' + gy, { h: 130810, t: sek + 20 }], ['skräp', { h: 130810, t: sek + 20 }]);
  for (let i = 0; i < 25; i++) { app.sek(5); app.lage(app.post(i)); await vanta(); }
  assert.equal(app.hamtat.length, 1, 'hela rutnätet hämtas en gång');
  assert.equal(app.fraga.length, 2, 'två frågor på två minuter'); assert.equal(app.kor("fp.egna.has('skräp')||fp.egnaM.has('skräp')"), false);
  assert.equal(app.fraga[0], sek - 60 - 120, 'från den nyaste mätningen, med två minuters överlapp');
  assert.ok(Math.abs(app.kor(`fpProv(${FP_SM + 80}).d`) - 0.81) < 1e-6);
  // Tystnar maskinen frågas inget mer.
  for (let i = 0; i < 60; i++) { app.sek(5); await vanta(); }
  assert.equal(app.fraga.length, 2);
});

test('följ: kartans håll följer maskinen, också med ett läge var femte sekund och en maskin man inte är upplagd för', async () => {
  const app = medFoljare(); app.kor('applyPistMaskiner')({ pb100: { namn: 'PistenBully 100', antenn: 3, aktiv: true, sida: -0.76, fras: 4.1 } });
  assert.deepEqual(app.varde('[pist.maskin,pistConf()]'), [null, null]);
  app.lage(app.post(0)); app.visa('folj'); await vanta();
  for (let m = 0; m <= 90; m += 15) { app.lage(app.post(m)); app.sek(5); }
  assert.deepEqual(app.varde('[fpSida(),fpFras(),fp.rikt,fp.riktKand]'), [-0.76, 4.1, 1, true]);
  const bak = medFoljare(); bak.lage(bak.post(90)); bak.visa('folj'); await vanta();
  for (let m = 90; m >= 0; m -= 15) { bak.lage(bak.post(m)); bak.sek(5); }
  assert.equal(bak.kor('fp.rikt'), -1);
  // Skickas frontens håll med gäller det, också när maskinen vänder på stället eller backar.
  const k = app.kor(`fpTangent(${FP_SM + 100},1)`);
  for (let m = 95; m <= 110; m += 5) { app.lage(app.post(m, { kurs: Math.round(k) % 360 })); app.sek(5); }
  for (let m = 105; m >= 95; m -= 5) { app.lage(app.post(m, { kurs: Math.round(k) % 360 })); app.sek(5); }
  assert.equal(app.kor('fp.rikt'), 1, 'en backning vänder inte kartan');
  app.lage(app.post(95, { kurs: Math.round(k + 180) % 360 })); app.sek(5); assert.equal(app.kor('fp.rikt'), -1, 'en vändning på stället gör det');
  // Spåret efter maskinen finns bara i minnet.
  assert.ok(app.kor('fp.folj.spar.length') >= 6); assert.equal([...app.lager.keys()].filter(k => /folj/i.test(k)).length, 0);
});

test('följ: förarens enhet skickar frontens håll med läget, så fort det är känt', async () => {
  const app = medPanel(); app.visa('panel'); await vanta(); await app.kor("fpUpp('spara')"); await vanta();
  app.pa(0); app.sekunder(1); assert.ok(!app.lagen.some(([, d]) => d && 'kurs' in d), 'inget påhittat håll innan maskinen kört');
  for (let m = 1; m <= 40; m++) { app.pa(m); app.sekunder(1); }
  const [, d] = app.lagen.at(-1), k = app.kor(`fpTangent(${FP_SM + 38},1)`);
  assert.ok(Number.isInteger(d.kurs) && d.kurs >= 0 && d.kurs < 360, String(d.kurs));
  assert.ok(Math.abs(((d.kurs - k + 540) % 360) - 180) < 15, d.kurs + ' mot ' + k);
});

test('följ: förarens panel är orörd när någon följer på samma enhet', async () => {
  const app = medPanel(); app.visa('panel'); await vanta(); await app.kor("fpUpp('spara')"); await vanta();
  app.pa(0); app.sekunder(6);
  const fore = app.varde('[fp.rikt,fp.niva,fp.sistKand&&fp.sistKand.s]'), n = app.skickat.length;
  app.kor("fpNiva('tre')"); app.kor("go('folj')"); assert.ok(app.kor('!!fp.folj'));
  app.pa(6); app.sekunder(12); await vanta();
  assert.ok(app.kor('pist.gar'), 'passet går vidare'); assert.ok(app.skickat.length > n, 'och mätningarna skickas');
  app.kor("go('panel')"); assert.deepEqual([app.kor('fp.folj'), app.kor('fp.niva')], [null, 'tre']);
  assert.ok(Math.abs(app.kor('fp.sistKand.s') - fore[2]) < 1);
  assert.deepEqual(utanNat(app.fel), []);
});

test('följ: notisen öppnar vyn direkt, bakåt leder till startmenyn, och kartan har en väg dit', async () => {
  const app = laddaApp({ hash: '#folj' }); assert.equal(app.kor('current'), 'folj');
  app.kor("roll='volontar'"); app.kor('showApp()'); app.kor('bakRort()');
  assert.deepEqual(app.hist.vyer(), ['start', 'folj']);
  app.hist.bakat(); assert.equal(app.kor('current'), 'start'); assert.equal(app.kor('fp.folj'), null);
  assert.match(appHtml, /Följ maskinen<\/a>/);
});

/* Vägarna till följ-vyn när notisen är bortklickad (Kristian, 26 december). */
const radOm = app => app.rutan.innerHTML;
// Startmenyn med rutan st_maskin på plats, som när vStart har ritat den.
function medRad(val) {
  const app = medFoljare(undefined, val), hamta = app.ctx.document.getElementById;
  app.rutan = { innerHTML: '' }; app.ctx.document.getElementById = id => id === 'st_maskin' ? app.rutan : hamta(id);
  app.oppna = () => { const h = app.visa('start'); app.rutan.innerHTML = /<div id="st_maskin">([\s\S]*?)<\/div>/.exec(h)[1]; return h; };
  app.oppna(); return app;
}
const gronRad = t => new RegExp('^<button class="st-larm maskin" onclick="go\\(\'folj\'\\)">[\\s\\S]*<b>' + t + '</b><span>Följ</span>');

test('följ: raden på startmenyn finns bara medan maskinen kör, följer uppdraget och säger inte vem', async () => {
  for (const som of ['volontar', 'medlem', 'admin']) {
    const app = medRad({ som });
    assert.equal(radOm(app), '', 'ingen kör');
    for (const [u, t] of [['spara', 'Pistmaskinen spårar nu'], ['pista', 'Pistmaskinen pistar nu'], ['schakta', 'Pistmaskinen schaktar nu'], ['transport', 'Pistmaskinen kör nu'], [undefined, 'Pistmaskinen kör nu']]) {
      app.lage(app.post(0, { uppdrag: u })); assert.match(radOm(app), gronRad(t), som);
    }
    // Bara maskinens läge och uppdrag finns i datan: inget namn, inget konto.
    app.kor('applyPistMaskiner')({ pb100: { namn: 'Kalles maskin', antenn: 2.54, aktiv: true } }); app.lage(app.post(5));
    assert.doesNotMatch(radOm(app), /Kalle|pb100|p1/);
    // Utan läge (inte vid spåret) kör maskinen ändå.
    app.lage({ ts: app.nu(), q: 0, uppdrag: 'spara', pass: 'p1' }); assert.match(radOm(app), gronRad('Pistmaskinen spårar nu'));
    // Passet slut: borta direkt. Trycket öppnar följ-vyn.
    app.lage(null); assert.equal(radOm(app), '');
    app.kor("go('folj')"); assert.equal(app.kor('current'), 'folj');
    assert.deepEqual(app.fraga, [], 'raden hämtar inget');
    assert.deepEqual(utanNat(app.fel), []);
  }
});

test('följ: raden åldras bort av sig själv, också när telefonens klocka går fel, och ritas inte om i onödan', () => {
  const app = medRad(); app.lage(app.post(0));
  app.fram(19 / 60); app.kor('maskinVisa()'); assert.notEqual(radOm(app), '');
  app.fram(2 / 60); app.kor('maskinVisa()'); assert.equal(radOm(app), '', 'tjugo sekunder utan nytt läge');
  assert.match(appHtml, /setInterval\(\(\)=>\{maskinVisa\(\);[^\n]*\},5000\);/, 'och någon frågar utan att nytt läge kommer');
  // Kommer vyn tillbaka med ett gammalt läge i minnet står det ingen rad.
  assert.doesNotMatch(app.oppna(), /Pistmaskinen \w+ nu/);
  // Telefonen går fem minuter fel: databasens klocka gäller.
  app.kor('applyKlock')(-300000); app.lage(app.post(0, { ts: app.nu() - 300000 })); assert.notEqual(radOm(app), '');
  app.lage(app.post(0, { ts: app.nu() - 330000 })); assert.equal(radOm(app), '');
  // Nya lägen med samma uppdrag rör inte knappen: ett tryck ska inte gå förlorat.
  app.kor('applyKlock')(0); app.lage(app.post(0));
  app.kor("document.getElementById('st_maskin').innerHTML='ORÖRD'"); app.lage(app.post(5)); app.kor('drawMapUnits()');
  assert.equal(radOm(app), 'ORÖRD');
  app.lage(app.post(10, { uppdrag: 'pista' })); assert.match(radOm(app), gronRad('Pistmaskinen pistar nu'));
  // Raden finns i det som ritas när vyn öppnas, sist: raderna ovanför ligger still.
  assert.match(app.visa('start'), /<div id="st_lage">[\s\S]*<\/div><div id="st_maskin"><button class="st-larm maskin"/);
});

test('följ: på bred skärm säger sidomenyn att maskinen kör, för alla roller', () => {
  for (const som of ['volontar', 'medlem', 'admin']) {
    const app = medFoljare(undefined, { som }); app.kor('window.innerWidth=1280'); app.visa('overview');
    const rad = () => (/<a class="([^"]*)" onclick="go\('folj'\)">[\s\S]*?<span>([^<]*)<\/span><\/a>/.exec(app.kor("document.getElementById('nav').innerHTML")) || []).slice(1).join('|');
    assert.equal(rad(), '|Följ pistmaskinen', som);
    app.lage(app.post(0)); assert.equal(rad(), 'gar|Maskinen spårar');
    app.lage(app.post(0, { uppdrag: 'pista' })); assert.equal(rad(), 'gar|Maskinen pistar');
    app.fram(21 / 60); app.kor('maskinVisa()'); assert.equal(rad(), '|Följ pistmaskinen', 'gammalt läge');
    app.lage(app.post(0)); app.lage(null); assert.equal(rad(), '|Följ pistmaskinen', 'passet slut');
  }
});

test('följ: volontären når bara följ-vyn i Pistmaskin, vilken väg hen än tar', () => {
  const app = medFoljare(undefined, { som: 'volontar' }); app.kor('bakRort()'); app.visa('start');
  assert.match(app.main(), /avdGa\('pist'\)">[\s\S]*?<b>Pistmaskin<\/b><small>Följ maskinen på kartan<\/small>/);
  assert.doesNotMatch(app.main(), /Mät snödjupet/);
  app.kor("avdGa('pist')"); assert.equal(app.kor('current'), 'folj');
  assert.deepEqual(radAv(app), [], 'ingen rad längst ner med de andra vyerna');
  app.hist.bakat(); assert.equal(app.kor('current'), 'start');
  for (const vy of ['panel', 'pist', 'efter', 'pistinst', 'rtk']) {
    // Knapp eller länk, historiken (också efter en omladdning) och startvyvalet.
    app.kor(`go('${vy}')`); assert.equal(app.kor('current'), 'start', vy);
    app.kor(`current='${vy}';render()`); assert.equal(app.kor('current'), 'start', vy);
    const start = medKlocka(undefined, { search: '?demo=volontar', lagrat: { snokollStart: vy } }); start.visa(); assert.equal(start.kor('current'), 'start', vy);
    const lank = medKlocka(undefined, { search: '?demo=volontar', hash: '#' + vy }); lank.visa(); assert.equal(lank.kor('current'), 'start', vy);
  }
  assert.equal(app.puckAnrop(), 0);
  // Startvyvalet erbjuder dem inte, och texten nämner inte Förarpanelen.
  assert.doesNotMatch(app.visa('profil'), /startSatt\('panel'\)|Välj Förarpanelen/);
  // Medlemmen: rutan går till förarpanelen som förut, och Följ ligger bredvid.
  const med = medFoljare(undefined, { som: 'medlem' }); med.visa('start');
  assert.match(med.main(), /<b>Pistmaskin<\/b><small>Mät snödjupet medan du kör<\/small>/);
  med.kor("avdGa('pist')"); assert.equal(med.kor('current'), 'panel');
  assert.deepEqual(radAv(med), ['*panel:Panel', 'folj:Följ', 'efter:Efter passet', 'pistinst:Inställningar']);
});

test('följ: förarpanelen visar vägen för den som inte får mäta, och menyn för den som får', async () => {
  const app = medFoljare(undefined, { som: 'medlem' }); app.kor('applyPistKonto')(null); app.visa('panel');
  assert.match(app.kor('fpHintHTML()'), /inte upplagd för att mäta\.<button class="fp-anslut folj" onclick="go\('folj'\)">Följ maskinen<\/button>$/);
  const forare = medPanel(); forare.visa('panel'); await vanta();
  assert.doesNotMatch(forare.kor('fpHintHTML()'), /go\('folj'\)/);
  forare.kor('fpMeny()'); assert.match(forare.kor('fp.arkHtml'), /go\('folj'\)">Följ maskinen</);
  // Under det egna passet är panelen redan det man följer.
  await forare.kor("fpUpp('spara')"); await vanta(); forare.kor('fpMeny()');
  assert.ok(forare.kor('pist.gar')); assert.doesNotMatch(forare.kor('fp.arkHtml'), /go\('folj'\)/);
});

test('följ: ?demo visar raden på startmenyn, med samma påhittade maskin', () => {
  for (const som of ['', '=volontar', '=admin']) {
    const app = medKlocka(undefined, { search: '?demo' + som }); assert.match(app.visa('start'), /Pistmaskinen spårar nu/); assert.match(app.main(), /EXEMPELDATA/);
  }
});

test('följ: ?demo visar en påhittad maskin och hämtar inget', async () => {
  const app = medKlocka(undefined, { search: '?demo', hash: '#folj' }), anrop = [];
  for (const f of ['pistYtaHamta', 'pistYtaNya', 'pistNu', 'pistSkicka', 'pubSkriv']) app.ctx[f] = () => { anrop.push(f); return Promise.resolve({}); };
  app.kor('showApp()'); for (let i = 0; i < 20; i++) { app.fram(5 / 60); app.kor('fpTick()'); }
  app.kor('render()'); assert.match(app.main(), /EXEMPELDATA · påhittad maskin/); assert.match(app.main(), /Spårar nu/);
  assert.ok(app.varde('fpMatare()').v > 0); assert.deepEqual(anrop, []); assert.doesNotMatch(app.main(), /undefined|NaN/);
});
