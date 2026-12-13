/* Prov av skidvädret på den publika spårkartan (publik/vader.js och
   publik/prognos.js): tiderna, dygnsgränsen, sommartiden, klartextmeningen,
   bästa stunden, solen och månen, och att sidan fortfarande bara läser.
   Kör från repots rot: node --test test/vader.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const rot = new URL('../', import.meta.url);
// Radsluten jämnas ut: git gör om filerna till CRLF i arbetskopian.
const las = n => fs.readFileSync(new URL(n, rot), 'utf8').replace(/\r\n/g, '\n');
const html = las('publik/index.html'), okod = las('publik/oppet.js'), kod = las('publik/rakna.js'), vkod = las('publik/vader.js'), pkod = las('publik/prognos.js'), sidkod = las('publik/sida.js');
// Ett riktigt svar från Open-Meteo, hämtat 9 december 2026 kl. 15.30 svensk tid med sidans adress.
const riktigt = JSON.parse(las('test/vader-svar.json'));
// Räkningen i en egen värld, som i sparkarta.test.mjs. byt = ändra koden före laddningen, för att prova baklänges.
function sida(byt) {
  const ctx = { Intl, Math, console }; vm.createContext(ctx); vm.runInContext(okod, ctx); vm.runInContext(kod, ctx); vm.runInContext(byt ? byt(vkod) : vkod, ctx);
  const kor = s => vm.runInContext(s, ctx);
  return { kor, varde: s => JSON.parse(kor(`JSON.stringify(${s})`)), satt: (n, v) => { ctx[n] = v; } };
}
const H = 3600000;
// Svensk vintertid (UTC+1) och sommartid (UTC+2) som millisekunder.
const cet = (y, m, d, h, min = 0) => Date.UTC(y, m - 1, d, h - 1, min), cest = (y, m, d, h, min = 0) => Date.UTC(y, m - 1, d, h - 2, min);
const svTim = ms => +new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', hour: '2-digit', hourCycle: 'h23' }).format(new Date(ms));
/* Ett påhittat svar i Open-Meteos form: 50 timmar från t0. vid(tl, i, t) ger
   det som avviker från ett lugnt, mulet väder på −4°. Nederbörd, snö, byar,
   risk och sol gäller timmen som BÖRJAR vid klockslaget, och läggs därför i
   nästa rad, som hos Open-Meteo. Dagen är 9–15, om inget annat sägs. */
function svar(t0, vid = () => ({}), n = 50) {
  const h = { time: [], temperature_2m: [], apparent_temperature: [], precipitation: [], snowfall: [], precipitation_probability: [], weather_code: [], cloud_cover: [], visibility: [],
    wind_speed_10m: [], wind_gusts_10m: [], wind_direction_10m: [], is_day: [], sunshine_duration: [] };
  const en = t => { const tl = svTim(t); return { luft: -4, vind: 2, byar: 3, rikt: 270, kod: 3, moln: 100, sikt: 30000, ned: 0, sno: 0, risk: 0, sol: 0, dag: tl >= 9 && tl < 15, ...vid(tl, Math.round((t - t0) / H), t) }; };
  for (let i = 0; i < n; i++) {
    const t = t0 + i * H, v = en(t), f = en(t - H);
    h.time.push(t / 1000); h.temperature_2m.push(v.luft); h.apparent_temperature.push(v.kanns ?? v.luft - 2); h.weather_code.push(v.kod); h.cloud_cover.push(v.moln); h.visibility.push(v.sikt);
    h.wind_speed_10m.push(v.vind); h.wind_direction_10m.push(v.rikt); h.is_day.push(v.dag ? 1 : 0);
    h.precipitation.push(f.ned); h.snowfall.push(f.sno); h.precipitation_probability.push(f.risk); h.wind_gusts_10m.push(f.byar); h.sunshine_duration.push(f.sol);
  }
  return { current: { time: t0 / 1000, temperature_2m: h.temperature_2m[0] }, hourly: h, daily: { sunrise: [], sunset: [] } };
}
// Det sidan säger om ett svar när klockan är nu.
function sager(s, sv, nu) {
  s.satt('SV', sv); s.satt('NU', nu);
  return s.varde('(()=>{const P=prognosUrSvar(SV),T=prognosTimmar(P,NU); if(!T)return null; const S=skidvader(T,NU); return {n:T.length, rubrik:S&&S.rubrik, sedan:S&&S.sedan, bast:S&&S.bastText, t0:S&&S.bast?S.bast.t0:null};})()');
}
const timmar = (s, sv, nu) => { s.satt('SV', sv); s.satt('NU', nu); return s.varde('prognosTimmar(prognosUrSvar(SV),NU)'); };

/* ---------- tiderna ---------- */

test('tiderna: sekunder sedan 1970 läses som de är, och svensk tid räknas ur dem', () => {
  const s = sida(), nu = riktigt.current.time * 1000 + 5 * 60000;
  // Svaret hämtades 15.30 svensk tid den 9 december: första timmen är 15, inte 14 (UTC) eller något telefonen tror.
  const T = timmar(s, riktigt, nu);
  assert.equal(T.length, 48);
  assert.equal(new Date(T[0].t).toISOString(), '2026-12-09T14:00:00.000Z');
  assert.deepEqual(T.slice(0, 10).map(h => h.tl), [15, 16, 17, 18, 19, 20, 21, 22, 23, 0]);
  assert.deepEqual(T.slice(0, 10).map(h => h.op), [true, true, true, true, true, true, true, false, false, false], 'öppet 06–22 svensk tid');
  for (let i = 1; i < T.length; i++) assert.equal(T[i].t - T[i - 1].t, H, 'en timme i taget');
  // Solen ur svaret är också riktiga tidpunkter: upp 08.44 och ned 15.15 den 9 december i Lidköping.
  s.satt('SV', riktigt);
  assert.deepEqual(s.varde('prognosUrSvar(SV).sol.map(d=>[klockslag(d.upp),klockslag(d.ned)])'), [['08.44', '15.15'], ['08.45', '15.15'], ['08.46', '15.14']]);
  // Samma svar ger samma svenska timmar vilken tidszon datorn än står i: räkningen frågar aldrig efter datorns tid.
  assert.doesNotMatch(vkod + pkod, /\.getHours\(|\.getDate\(|\.getDay\(|toLocale|getTimezoneOffset|new Date\(\s*['"`]/, 'ingen lokal tid ur datorn');
  for (const m of (vkod + pkod).matchAll(/DateTimeFormat\('sv-SE',\{([^}]*)\}/g)) assert.match(m[1], /timeZone:'Europe\/Stockholm'/, 'svensk tid sägs ut: ' + m[1]);
});

test('tiderna: kommer de som text utan tidszon visas ingen prognos, hellre än en som är fel', () => {
  const s = sida();
  // Så ser svaret ut utan timeformat=unixtime. JavaScript läser "2026-12-09T14:00" som telefonens tid: en till två timmar fel.
  const text = { ...riktigt, hourly: { ...riktigt.hourly, time: riktigt.hourly.time.map(t => new Date(t * 1000).toISOString().slice(0, 16)) } };
  s.satt('SV', text); assert.equal(s.varde('prognosUrSvar(SV)'), null);
  for (const trasig of [null, {}, { hourly: {} }, { hourly: { time: 'nu' } }, { hourly: { time: [1796824800], temperature_2m: [null] } }]) { s.satt('SV', trasig); assert.equal(s.varde('prognosUrSvar(SV)'), null); }
  // Adressen ber om sekunder, 50 timmar (48 hela också strax före nästa hämtning), solens tider och svensk dygnsgräns.
  const u = new URL(s.kor('VADER_URL'));
  assert.equal(u.searchParams.get('timeformat'), 'unixtime');
  assert.equal(+u.searchParams.get('forecast_hours'), s.kor('PROGNOS_TIM') + 2);
  assert.equal(u.searchParams.get('daily'), 'sunrise,sunset'); assert.equal(u.searchParams.get('timezone'), 'Europe/Stockholm');
  assert.equal(u.searchParams.get('models'), 'best_match');
  // Det riktiga svaret har just de timvärden adressen ber om, och inga saknas.
  assert.deepEqual(Object.keys(riktigt.hourly).filter(k => k !== 'time').sort(), u.searchParams.get('hourly').split(',').sort());
  for (const [k, a] of Object.entries(riktigt.hourly)) assert.equal(a.filter(x => x == null).length, 0, k + ' har värden i alla timmar');
  assert.deepEqual(s.varde('SPAR_PUNKT'), { lat: +u.searchParams.get('latitude'), lon: +u.searchParams.get('longitude') });
});

test('tiderna: nederbörd, byar och sol gäller timmen före klockslaget, och hamnar på rätt timme', () => {
  const s = sida(), t0 = cet(2026, 12, 3, 12);
  // Det regnar 14–15 och blåser byar 16–17.
  const sv = svar(t0, tl => ({ ned: tl === 14 ? 1.5 : 0, luft: 2, byar: tl === 16 ? 12 : 3, sol: tl === 13 ? 1800 : 0 }));
  // Hos Open-Meteo står regnet på raden 15.00, som "timmen före".
  assert.equal(sv.hourly.precipitation[3], 1.5); assert.equal(sv.hourly.precipitation[2], 0);
  const T = timmar(s, sv, t0 + 10 * 60000);
  assert.deepEqual(T.slice(0, 6).map(h => [h.tl, h.ned, h.byar, h.sol]), [[12, 0, 3, 0], [13, 0, 3, 1800], [14, 1.5, 3, 0], [15, 0, 3, 0], [16, 0, 12, 0], [17, 0, 3, 0]]);
  assert.equal(sager(s, sv, t0 + 10 * 60000).rubrik, 'Regn i eftermiddag: +2° och svag vind med byar på 12 m/s, kl. 14–15.'.replace(' och svag vind med byar på 12 m/s, kl. 14–15', ', svag vind med byar på 12 m/s och kl. 14–15'));
  // Baklänges: utan förskjutningen börjar regnet en timme för sent.
  const fel = sida(k => k.replace("const n=h.time[i+1]-t===3600?i+1:-1", "const n=i"));
  assert.deepEqual(timmar(fel, sv, t0 + 10 * 60000).slice(2, 4).map(h => h.ned), [0, 1.5]);
});

test('tiderna: timmarna börjar med den som pågår, och en gammal eller för kort prognos visas inte', () => {
  const s = sida(), t0 = cet(2026, 12, 3, 15), sv = svar(t0);
  assert.equal(timmar(s, sv, t0 + 15 * 60000).length, 48);
  assert.equal(timmar(s, sv, t0 + 59 * 60000)[0].tl, 15, 'timmen som pågår är med');
  // En timme senare, före nästa hämtning: fortfarande 48 hela timmar, tack vare de två extra.
  const T = timmar(s, sv, t0 + 75 * 60000); assert.equal(T[0].tl, 16); assert.equal(T.length, 48);
  assert.equal(timmar(s, sv, t0 + 3 * H + 60000).length, 47);
  // Börjar prognosen i framtiden går telefonens klocka fel: då visas den inte. Inte heller när för lite är kvar.
  assert.equal(timmar(s, sv, t0 - 45 * 60000), null);
  assert.equal(timmar(s, sv, t0 + 39 * H), null);
  // En lucka i timmarna: det som kommer efter luckan visas inte, så att remsan aldrig hoppar över en timme.
  const lucka = svar(t0); lucka.hourly.temperature_2m[20] = null;
  assert.equal(timmar(s, lucka, t0 + 60000).length, 20);
});

/* ---------- dygnsgränsen och sommartiden ---------- */

test('dygnsgränsen: dagen byts vid svensk midnatt, inte vid UTC', () => {
  const s = sida(), t0 = cet(2026, 12, 3, 21), nu = t0 + 20 * 60000, T = timmar(s, svar(t0), nu);
  // 23.00 svensk tid är 22.00 UTC samma dag, 00.00 svensk tid är 23.00 UTC: dagen byts mellan dem.
  assert.deepEqual(T.slice(0, 5).map(h => [h.tl, h.dg - T[0].dg]), [[21, 0], [22, 0], [23, 0], [0, 1], [1, 1]]);
  s.satt('T', T); s.satt('NU', nu);
  assert.deepEqual(s.varde('[0,2,3,9,27,35].map(i=>timText(T[i],NU).rubrik)'), ['Nu', 'I dag kl. 23', 'I morgon kl. 00', 'I morgon kl. 06', 'Lördag kl. 00', 'Lördag kl. 08']);
  // Strax efter midnatt är "i dag" den nya dagen.
  const T2 = timmar(s, svar(cet(2026, 12, 4, 0)), cet(2026, 12, 4, 0, 30)); s.satt('T', T2); s.satt('NU', cet(2026, 12, 4, 0, 30));
  assert.deepEqual(s.varde('[1,23,24].map(i=>timText(T[i],NU).rubrik)'), ['I dag kl. 01', 'I dag kl. 23', 'I morgon kl. 00']);
  // Meningarna säger rätt dag: sent på kvällen gäller den första morgondagens förmiddag, efter midnatt dagens.
  assert.equal(sager(s, svar(cet(2026, 12, 3, 23)), cet(2026, 12, 3, 23, 10)).rubrik, 'Fint skidväder i morgon förmiddag: −4°, svag vind och mulet.');
  assert.equal(sager(s, svar(cet(2026, 12, 3, 23)), cet(2026, 12, 3, 23, 10)).sedan, 'I morgon eftermiddag och kväll: fint skidväder, −4°, svag vind och mulet.');
  assert.equal(sager(s, svar(cet(2026, 12, 4, 2)), cet(2026, 12, 4, 2, 10)).rubrik, 'Fint skidväder i förmiddag: −4°, svag vind och mulet.');
  assert.equal(sager(s, svar(cet(2026, 12, 4, 2)), cet(2026, 12, 4, 2, 10)).sedan, 'I eftermiddag och kväll: fint skidväder, −4°, svag vind och mulet.');
});

test('sommartid: öppettiden och timmarna följer svensk tid, också natten då klockan ställs om', () => {
  const s = sida();
  // En sommardag (UTC+2): 06.00 svensk tid är 04.00 UTC.
  const So = timmar(s, svar(cest(2026, 7, 3, 4)), cest(2026, 7, 3, 4, 10));
  assert.deepEqual(So.slice(0, 4).map(h => [h.tl, h.op, new Date(h.t).getUTCHours()]), [[4, false, 2], [5, false, 3], [6, true, 4], [7, true, 5]]);
  assert.deepEqual(So.filter(h => h.dg === So[0].dg && h.op).map(h => h.tl), [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]);
  // Natten till 29 mars 2026 går klockan från 02 till 03: timmen 02 finns inte, och dagen har 23 timmar.
  const V = timmar(s, svar(cet(2026, 3, 28, 22)), cet(2026, 3, 28, 22, 10));
  assert.deepEqual(V.slice(0, 10).map(h => h.tl), [22, 23, 0, 1, 3, 4, 5, 6, 7, 8]);
  assert.equal(V.filter(h => h.dg === V[2].dg).length, 23);
  assert.equal(V.find(h => h.tl === 6 && h.dg === V[2].dg).t, Date.UTC(2026, 2, 29, 4), 'öppnar 06.00 sommartid, som är 04.00 UTC');
  assert.deepEqual(V.filter(h => h.dg === V[2].dg && h.op).map(h => h.tl), [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]);
  // Natten till 25 oktober 2026 går den från 03 till 02: timmen 02 kommer två gånger, och dagen har 25 timmar.
  const Ho = timmar(s, svar(cest(2026, 10, 24, 23)), cest(2026, 10, 24, 23, 10));
  assert.deepEqual(Ho.slice(0, 9).map(h => h.tl), [23, 0, 1, 2, 2, 3, 4, 5, 6]);
  assert.equal(Ho.filter(h => h.dg === Ho[1].dg).length, 25);
  assert.equal(Ho.find(h => h.tl === 6 && h.dg === Ho[1].dg).t, Date.UTC(2026, 9, 25, 5), 'öppnar 06.00 vintertid, som är 05.00 UTC');
  // Meningen om förmiddagen gäller sex timmar båda nätterna, och bästa stunden går aldrig över ett dygnsbyte eller in i stängd tid.
  for (const [T, namn] of [[V, 'vår'], [Ho, 'höst'], [So, 'sommar']]) {
    s.satt('T', T);
    const P = s.varde('perioder(T).map(p=>[p.del,p.tim.length])');
    assert.deepEqual(P.slice(0, 3), [[0, 6], [1, 5], [2, 5]], namn + ': förmiddag 06–12, eftermiddag 12–17, kväll 17–22');
  }
  // Baklänges: räknas timmen i UTC blir öppettiden fel på sommaren.
  const fel = sida(k => k.replace("op:oppet(h.t,O)&&oppet(h.t+TIMME-60000,O)", "op:new Date(h.t).getUTCHours()>=6&&new Date(h.t).getUTCHours()<22"));
  assert.notDeepEqual(timmar(fel, svar(cest(2026, 7, 3, 4)), cest(2026, 7, 3, 4, 10)).slice(0, 4).map(h => h.op), [false, false, true, true]);
});

/* ---------- klartextmeningen ---------- */

test('klartextmeningen: säger delen av dagen som pågår eller kommer närmast, och sedan det som följer', () => {
  const s = sida(), dag = h => cet(2026, 12, 3, h);     // torsdag 3 december
  const m = (t0, min, vid) => sager(s, svar(t0, vid), t0 + min * 60000);
  // Kväll: resten av kvällen, och sedan hela morgondagen.
  assert.deepEqual(m(dag(18), 20), { n: 48, rubrik: 'Fint skidväder i kväll: −4°, svag vind och mulet.', sedan: 'I morgon: fint skidväder, −4°, svag vind och mulet.', bast: null, t0: null });
  // Förmiddag: sedan resten av samma dag.
  assert.equal(m(dag(8), 5).rubrik, 'Fint skidväder i förmiddag: −4°, svag vind och mulet.');
  assert.equal(m(dag(8), 5).sedan, 'I eftermiddag och kväll: fint skidväder, −4°, svag vind och mulet.');
  assert.equal(m(dag(13), 5).rubrik, 'Fint skidväder i eftermiddag: −4°, svag vind och mulet.');
  assert.equal(m(dag(13), 5).sedan, 'I kväll: fint skidväder, −4°, svag vind och mulet.');
  // Är bara den pågående timmen kvar av dagdelen gäller meningen nästa del.
  assert.equal(m(dag(16), 20).rubrik, 'Fint skidväder i kväll: −4°, svag vind och mulet.');
  assert.equal(m(dag(11), 40).rubrik, 'Fint skidväder i eftermiddag: −4°, svag vind och mulet.');
  assert.equal(m(dag(21), 10).rubrik, 'Fint skidväder i morgon förmiddag: −4°, svag vind och mulet.');
  // Före öppning: förmiddagen samma dag.
  assert.equal(m(dag(5), 30).rubrik, 'Fint skidväder i förmiddag: −4°, svag vind och mulet.');
  // Stängda timmar räknas aldrig in: en storm mitt i natten ändrar ingen mening.
  const storm = tl => (tl >= 22 || tl < 6 ? { vind: 20, byar: 30, ned: 5, luft: 5 } : {});
  assert.equal(m(dag(18), 20, storm).rubrik, 'Fint skidväder i kväll: −4°, svag vind och mulet.');
  assert.equal(m(dag(18), 20, storm).sedan, 'I morgon: fint skidväder, −4°, svag vind och mulet.');
});

test('klartextmeningen: omdömet säger det som betyder mest för skidåkaren, och siffrorna stämmer med timmarna', () => {
  const s = sida(), t0 = cet(2026, 12, 3, 17), kvall = vid => sager(s, svar(t0, vid), t0 + 10 * 60000).rubrik;
  // Temperaturen: ett värde, eller lägsta till högsta, med plustecknet utskrivet och aldrig "−0".
  assert.equal(kvall(tl => ({ luft: tl <= 18 ? -3.2 : -6.4 })), 'Fint skidväder i kväll: −6 till −3°, svag vind och mulet.');
  assert.equal(kvall(tl => ({ luft: tl <= 18 ? 1.8 : -1.2 })), 'Milt i kväll: −1 till +2°, svag vind och mulet.');
  assert.equal(kvall(() => ({ luft: -0.3 })), 'Runt nollan i kväll: svag vind och mulet.');
  assert.equal(kvall(tl => ({ luft: tl <= 18 ? 0.4 : -1.4 })), 'Runt nollan i kväll: −1 till 0°, svag vind och mulet.');
  assert.equal(kvall(() => ({ luft: 2.2 })), 'Milt i kväll: +2°, svag vind och mulet.');
  assert.equal(kvall(() => ({ luft: 4.1 })), 'Töväder i kväll: +4°, svag vind och mulet.');
  assert.equal(kvall(() => ({ luft: -15, kanns: -17 })), 'Kallt i kväll: −15°, svag vind och mulet.');
  assert.equal(kvall(() => ({ luft: -15, kanns: -21, vind: 3 })), 'Bitande kallt i kväll: −15°, känns som −21°, svag vind och mulet.');
  // Vinden: SMHI:s ord för den starkaste medelvinden, och byarna när de sticker ut.
  assert.equal(kvall(() => ({ vind: 0.2, byar: 1 })), 'Fint skidväder i kväll: −4°, vindstilla och mulet.');
  assert.equal(kvall(tl => ({ vind: tl === 19 ? 4.5 : 2 })), 'Fint skidväder i kväll: −4°, måttlig vind och mulet.');
  assert.equal(kvall(() => ({ vind: 7, byar: 9 })), 'Lite blåsigt i kväll: −4°, måttlig vind och mulet.');
  assert.equal(kvall(() => ({ vind: 11, byar: 17, kanns: -12 })), 'Blåsigt i kväll: −4°, känns som −12°, frisk vind med byar på 17 m/s och mulet.');
  assert.equal(kvall(() => ({ vind: 15, byar: 22, kanns: -14 })), 'Blåsigt i kväll: −4°, känns som −14°, hård vind med byar på 22 m/s och mulet.');
  // Regn sägs först av allt, med när det slutar eller börjar.
  assert.equal(kvall(tl => ({ luft: 2, ned: tl < 19 ? 1.5 : 0 })), 'Regn i kväll: +2°, svag vind och uppehåll från kl. 19.');
  assert.equal(kvall(tl => ({ luft: 2, ned: tl >= 20 ? 1.5 : 0 })), 'Regn i kväll: +2°, svag vind och från kl. 20.');
  assert.equal(kvall(() => ({ luft: 2, ned: 0.6 })), 'Regn i kväll: +2° och svag vind.');
  assert.equal(kvall(() => ({ luft: 0.8, ned: 1, sno: 0.35 })), 'Snöblandat regn i kväll: +1° och svag vind.');
  assert.equal(kvall(tl => ({ luft: 1, ned: tl === 18 ? 0.2 : 0 })), 'Milt i kväll: +1°, svag vind och lite regn kl. 18–19.');
  // Snö: centimeter nysnö, 0,7 cm per millimeter som Open-Meteo räknar.
  assert.equal(kvall(tl => ({ ned: tl >= 19 ? 1 : 0, sno: tl >= 19 ? 0.7 : 0 })), 'Snöfall i kväll: −4°, svag vind och omkring 2 cm nysnö från kl. 19.');
  assert.equal(kvall(() => ({ ned: 1.5, sno: 1.05 })), 'Snöfall i kväll: −4°, svag vind och omkring 5 cm nysnö.');
  assert.equal(kvall(() => ({ ned: 0.2, sno: 0.14 })), 'Snöfall i kväll: −4°, svag vind och någon centimeter nysnö.');
  assert.equal(kvall(tl => ({ ned: tl === 20 ? 0.2 : 0, sno: tl === 20 ? 0.14 : 0 })), 'Fint skidväder i kväll: −4°, svag vind och lätt snöfall kl. 20–21.');
  // Under 0,1 mm är uppehåll.
  assert.equal(kvall(() => ({ ned: 0.05 })), 'Fint skidväder i kväll: −4°, svag vind och mulet.');
  // Himlen: klart, växlande, mulet. Dimma läses ur sikten: MET Nordic ger aldrig väderkoden för dimma.
  assert.equal(kvall(() => ({ kod: 0, dag: false })), 'Fint skidväder i kväll: −4°, svag vind och klart.');
  assert.equal(kvall(tl => ({ kod: tl % 2 ? 0 : 3 })), 'Fint skidväder i kväll: −4°, svag vind och växlande molnighet.');
  assert.equal(kvall(() => ({ kod: 3, sikt: 300 })), 'Dimmigt i kväll: −4° och svag vind.');
  assert.equal(kvall(tl => ({ kod: 3, sikt: tl === 21 ? 600 : 30000 })), 'Fint skidväder i kväll: −4°, svag vind och dimma tidvis.');
  assert.equal(kvall(() => ({ kod: 96 })), 'Åska i kväll: −4°, svag vind och mulet.');
  // Sol sägs bara när det är dag och solen skiner minst halva tiden.
  const fm = cet(2026, 12, 3, 10);
  assert.equal(sager(s, svar(fm, () => ({ kod: 0, sol: 3000 })), fm + 60000).rubrik, 'Fint skidväder i förmiddag: −4°, svag vind och sol.');
  assert.equal(sager(s, svar(fm, () => ({ kod: 0, sol: 600 })), fm + 60000).rubrik, 'Fint skidväder i förmiddag: −4°, svag vind och klart.');
});

test('klartextmeningen på den riktiga prognosen och på exemplen', () => {
  const s = sida();
  // 9 december 2026 kl. 15.35: noll grader och mulet. Det heter inte fint skidväder.
  assert.deepEqual(sager(s, riktigt, riktigt.current.time * 1000 + 5 * 60000), { n: 48, rubrik: 'Runt nollan i eftermiddag: svag vind och mulet.',
    sedan: 'I kväll: runt nollan, svag vind och mulet.', bast: 'Bäst skidväder i morgon kl. 9–12: −1 till 0°, sol.', t0: Date.UTC(2026, 11, 10, 8) });
  const ex = id => { s.satt('ID', id); const E = s.varde('EXEMPEL.find(e=>e.id===ID)'); return { ...sager(s, s.varde('exempelSvar(ID)'), E.nu), nu: E.nu }; };
  assert.equal(ex('kvall').rubrik, 'Fint skidväder i kväll: −8 till −5°, känns som −12°, svag vind och klart med månsken.');
  assert.equal(ex('natt').rubrik, 'Fint skidväder i förmiddag: −8 till −5°, svag vind och klart.');
  assert.equal(ex('sno').sedan, 'I eftermiddag och kväll: snöfall, −3 till −2°, måttlig vind och omkring 7 cm nysnö från kl. 13.');
  assert.equal(ex('to').rubrik, 'Regn i eftermiddag: +3°, känns som −2° och frisk vind med byar på 15 m/s.');
  // Exemplen går samma väg som det riktiga svaret: samma fält, 48 timmar, och rutan "Väder nu" får sitt.
  for (const id of s.varde('EXEMPEL.map(e=>e.id)')) {
    s.satt('ID', id); const sv = s.varde('exempelSvar(ID)');
    assert.deepEqual(Object.keys(sv.hourly).sort(), Object.keys(riktigt.hourly).sort(), id);
    assert.equal(ex(id).n, 48, id);
    assert.equal(s.varde('vaderRuta(vaderUrSvar(exempelSvar(ID)),EXEMPEL.find(e=>e.id===ID).nu).gammal'), false, id);
    assert.equal(sv.daily.sunrise.length, 3);
  }
  assert.equal(s.varde('exempelSvar("finns inte")'), null);
});

test('en timme i ord: det som visas under remsan och i tabellen', () => {
  const s = sida(), t0 = cet(2026, 12, 3, 12), nu = t0 + 10 * 60000;
  const sv = svar(t0, tl => ({ 12: { luft: -3.4, kanns: -8.2, vind: 4.4, byar: 9.6, rikt: 315, ned: 0.4, sno: 0.28, sikt: 6200 }, 13: { luft: 2.4, kanns: 1.5, ned: 2.6, vind: 3, byar: 4, rikt: 200 },
    14: { luft: 0.4, ned: 1, sno: 0.35, vind: 0.2, byar: 1 }, 15: { kod: 3, sikt: 400, risk: 40 }, 16: { kod: 0, dag: true, sol: 2400 }, 17: { kod: 2, dag: false, risk: 25 }, 18: { ned: 1.6, sno: 1.12, vind: 6, byar: 8, rikt: 10 }, 23: { luft: -0.2, kanns: -0.4 } }[tl] || {}));
  s.satt('T', timmar(s, sv, nu)); s.satt('NU', nu);
  const t = i => s.varde(`timText(T[${i}],NU)`);
  assert.deepEqual(t(0), { rubrik: 'Nu', text: '−3°, känns som −8°. Lätt snöfall, 0,4 mm. Vind 4 m/s från nordväst, byar 10. Sikt 6 km.' });
  assert.deepEqual(t(1), { rubrik: 'I dag kl. 13', text: '+2°. Kraftigt regn, 2,6 mm. Vind 3 m/s från syd.' });
  assert.equal(t(2).text, '0°, känns som −2°. Snöblandat regn, 1,0 mm. Vind 0 m/s från väst.');
  assert.equal(t(3).text, '−4°, känns som −6°. Dimma. Risk för nederbörd 40 %. Vind 2 m/s från väst. Sikt 400 m.');
  assert.equal(t(4).text, '−4°, känns som −6°. Klart, sol 40 min. Vind 2 m/s från väst.');
  assert.equal(t(5).text, '−4°, känns som −6°. Halvklart. Risk för nederbörd 25 %. Vind 2 m/s från väst.');
  assert.equal(t(6).text, '−4°, känns som −6°. Snöfall, 1,6 mm (ungefär 1 cm snö). Vind 6 m/s från nord.');
  assert.deepEqual(t(11), { rubrik: 'I dag kl. 23', text: '0°. Mulet. Vind 2 m/s från väst. Spåret är stängt.' });
  // Sorten räknas ur hur mycket som är snö, och symbolen följer den.
  assert.deepEqual(s.varde('T.slice(0,7).map(h=>{const y=symbol(h); return [y.typ,y.styrka,y.natt];})'),
    [['sno', 1, false], ['regn', 3, false], ['blandat', 2, false], ['dimma', 0, true], ['klart', 0, false], ['halvklart', 0, true], ['sno', 2, true]]);
  assert.deepEqual(s.varde('[0,22,45,90,180,225,270,315,359,-10,null].map(riktOrd)'), ['nord', 'nord', 'nordost', 'ost', 'syd', 'sydväst', 'väst', 'nordväst', 'nord', 'nord', '']);
  assert.deepEqual(s.varde('[0.2,2,3.5,7.9,8,13.9,14,25].map(vindOrd)'), ['vindstilla', 'svag vind', 'måttlig vind', 'måttlig vind', 'frisk vind', 'frisk vind', 'hård vind', 'hård vind']);
  assert.deepEqual(s.varde('[-12.4,-0.4,0.4,0.6,3].map(grad)'), ['−12°', '0°', '0°', '+1°', '+3°']);
});

/* ---------- bästa stunden ---------- */

test('bästa stunden: tre öppna timmar i följd, och ingen när vädret är jämnt eller dåligt', () => {
  const s = sida(), t0 = cet(2026, 12, 2, 23), nu = t0 + 30 * 60000;      // onsdag kväll: 48 timmar når fredag kväll
  // Jämnt väder: ingen stund pekas ut.
  assert.equal(sager(s, svar(t0), nu).bast, null);
  // Milt och blåsigt, utom fredag 11–14 då det är kallt, lugnt och soligt.
  const fre = (tl, i) => (i >= 36 && i < 39 ? { luft: -5, vind: 1, kod: 0, sol: 3600, dag: true } : { luft: 1.5, vind: 7, byar: 11 });
  const B = sager(s, svar(t0, fre), nu);
  assert.equal(B.bast, 'Bäst skidväder på fredag kl. 11–14: −5°, sol.');
  assert.equal(B.t0, cet(2026, 12, 4, 11));
  // I morgon och i dag sägs som det är, och pågår den bästa stunden heter det "nu".
  const tors = (tl, i) => (i >= 12 && i < 15 ? { luft: -5, vind: 1, kod: 0, sol: 3600, dag: true } : { luft: 1.5, vind: 7, byar: 11 });
  assert.equal(sager(s, svar(t0, tors), nu).bast, 'Bäst skidväder i morgon kl. 11–14: −5°, sol.');
  assert.equal(sager(s, svar(t0 + 2 * H, (tl, i) => tors(tl, i + 2)), nu + 2 * H).bast, 'Bäst skidväder i dag kl. 11–14: −5°, sol.');
  const nuB = sager(s, svar(t0 + 12 * H, (tl, i) => tors(tl, i + 12)), t0 + 12 * H + 20 * 60000);
  assert.equal(nuB.bast, 'Bäst skidväder nu och till kl. 14: −5°, sol.');
  // Det bästa vädret mitt i natten räknas inte: spåret är stängt. Och en stund går aldrig över midnatt eller stängning.
  const natt = tl => (tl >= 22 || tl < 6 ? { luft: -5, vind: 0.5, kod: 0 } : { luft: 1.5, vind: 7, byar: 11 });
  assert.equal(sager(s, svar(t0, natt), nu).bast, null);
  const sent = tl => (tl >= 20 || tl < 3 ? { luft: -5, vind: 0.5 } : { luft: 1.5, vind: 7, byar: 11 });
  assert.equal(sager(s, svar(t0, sent), nu).bast, 'Bäst skidväder i morgon kl. 19–22: −5 till +2°, mulet.');
  // Är allt dåligt sägs ingen stund, hur mycket bättre en av dem än är.
  const regn = (tl, i) => (i >= 12 && i < 15 ? { luft: 3, ned: 0.5 } : { luft: 4, ned: 3, vind: 9 });
  assert.equal(sager(s, svar(t0, regn), nu).bast, null);
  // Poängen: regn drar mest, och minusgrader med svag vind är bäst.
  s.satt('T', timmar(s, svar(t0, (tl, i) => [{}, { ned: 1, luft: 2 }, { ned: 1, sno: 0.7 }, { vind: 9 }, { luft: -20, kanns: -28 }, { luft: 3 }, { sikt: 300 }][i] || {}), nu));
  const p = s.varde('T.slice(0,7).map(poang)');
  assert.ok(p[0] === 100 && p[1] < p[2] && p[2] < p[0] && p[3] < p[0] && p[4] < p[0] && p[5] < p[0] && p[6] < p[0] && p[1] === Math.min(...p), 'poäng ' + p.map(x => Math.round(x)));
});

/* ---------- solen och månen ---------- */

test('solen och månen: räknade här, och stämmer med Open-Meteos sol och med 2026 års förmörkelser', () => {
  const s = sida();
  // Vid soluppgång och solnedgång står solens mitt 0,83 grader under horisonten. Vår räkning ger det vid Open-Meteos tider.
  for (const t of [...riktigt.daily.sunrise, ...riktigt.daily.sunset]) { const h = s.kor(`solHojd(${t * 1000})`); assert.ok(Math.abs(h + 0.83) < 0.25, 'solhöjd ' + h); }
  assert.ok(s.kor(`solHojd(${cet(2026, 12, 9, 12)})`) > 7 && s.kor(`solHojd(${cet(2026, 12, 9, 12)})`) < 9, 'solen står lågt mitt på dagen i december');
  assert.ok(s.kor(`solHojd(${cest(2026, 6, 21, 13)})`) > 53, 'och högt vid midsommar');
  // Exemplens soltider räknas med samma formel och hamnar inom ett par minuter från Open-Meteos.
  const m0 = cet(2026, 12, 9, 0), S = s.varde(`solTider(${m0})`);
  assert.ok(Math.abs(S.upp - riktigt.daily.sunrise[0] * 1000) < 3 * 60000 && Math.abs(S.ned - riktigt.daily.sunset[0] * 1000) < 3 * 60000, JSON.stringify(S));
  // Solförmörkelsen 12 augusti 2026 är en nymåne, månförmörkelsen 3 mars en fullmåne.
  assert.ok(s.kor(`mane(${Date.UTC(2026, 7, 12, 17, 46)}).andel`) < 0.002);
  assert.ok(s.kor(`mane(${Date.UTC(2026, 2, 3, 11, 33)}).andel`) > 0.998);
  // Nymåne 9 december och fullmåne 24 december 2026; däremellan växer den.
  assert.ok(s.kor(`mane(${cet(2026, 12, 9, 2)}).andel`) < 0.01);
  const jul = s.varde(`mane(${cet(2026, 12, 24, 0)})`);
  assert.ok(jul.andel > 0.99 && jul.hojd > 45, 'fullmånen står högt vid midnatt i december: ' + JSON.stringify(jul));
  assert.ok(s.kor(`mane(${cet(2026, 12, 24, 12)}).hojd`) < 0, 'och är nere mitt på dagen');
  const halv = s.varde(`mane(${cet(2026, 12, 17, 18)})`); assert.ok(halv.andel > 0.4 && halv.andel < 0.65 && halv.vaxer === true, JSON.stringify(halv));
  assert.equal(s.kor(`mane(${cet(2026, 12, 30, 18)}).vaxer`), false, 'efter fullmånen avtar den');
  assert.deepEqual(s.varde('[0,.02,.2,.5,.8,.98,1].map(manFas)'), ['nymåne', 'nymåne', 'månskära', 'halvmåne', 'nästan full', 'fullmåne', 'fullmåne']);
  // Månsken kräver mörker, klar himmel och en måne som är minst halv och en bit upp.
  const kvall = cet(2026, 12, 23, 17), klart = () => ({ kod: 0, dag: false });
  assert.equal(sager(s, svar(kvall, klart), kvall + 60000).rubrik, 'Fint skidväder i kväll: −4°, svag vind och klart med månsken.');
  assert.equal(sager(s, svar(kvall, () => ({ kod: 3, dag: false })), kvall + 60000).rubrik, 'Fint skidväder i kväll: −4°, svag vind och mulet.');
  const ny = cet(2026, 12, 9, 17);
  assert.equal(sager(s, svar(ny, klart), ny + 60000).rubrik, 'Fint skidväder i kväll: −4°, svag vind och klart.');
  // Symbolen en klar natt: månen med sin fas när den är uppe, annars stjärnor.
  s.satt('T', timmar(s, svar(kvall, klart), kvall + 60000)); const y = s.varde('symbol(T[2])');
  assert.ok(y.typ === 'klart' && y.natt && y.mane.andel > 0.98 && y.mane.vaxer, JSON.stringify(y));
  s.satt('T', timmar(s, svar(ny, klart), ny + 60000)); assert.equal(s.varde('symbol(T[2])').mane, null);
  // Raden om solen och månen.
  s.satt('SOL', [0, 1, 2].map(i => ({ upp: riktigt.daily.sunrise[i] * 1000, ned: riktigt.daily.sunset[i] * 1000 })));
  assert.equal(s.kor(`ljusText(${cet(2026, 12, 9, 15, 35)},SOL)`), 'Solen går upp kl. 08.45 i morgon och ned 15.15. Nymåne, ingen måne på himlen.');
  assert.equal(s.kor(`ljusText(${cet(2026, 12, 9, 7, 0)},SOL)`), 'Solen går upp kl. 08.44 och ned 15.15. Nymåne, ingen måne på himlen.');
  assert.match(s.kor(`ljusText(${cet(2026, 12, 9, 12, 0)},SOL)`), /^Solen går ned kl\. 15\.15\. /);
  assert.match(s.kor(`ljusText(${cet(2026, 12, 23, 17, 20)},[])`), /^Månen \(fullmåne\) är uppe till kl\. \d\d\.\d\d i morgon\.$/);
  assert.match(s.kor(`ljusText(${cet(2026, 12, 17, 10, 20)},[])`), /^Månen \(halvmåne\) går upp kl\. 1[12]\.\d\d\.$/);
});

/* ---------- sidan ---------- */

test('prognosen på sidan: fälls ut av rutan Väder nu, går att stänga på fyra sätt, och sidan läser fortfarande bara', () => {
  // Skripten: räkningen och ritningen ligger i egna filer, före sida.js som anropar dem.
  assert.deepEqual([...html.matchAll(/<script\b[^>]*src="([^"]+)"/g)].map(m => m[1]).slice(1), ['./oppet.js', './rakna.js', './vader.js', './prognos.js', './sida.js', './notis.js']);
  assert.match(html, /<section class="rutor" id="rutor"[^>]*><\/section>\n\s*<!--[^>]*-->\n\s*<section class="prognos" id="prognos" aria-label="Skidväder de närmaste 48 timmarna" hidden><\/section>/, 'panelen ligger under rutorna och är dold tills någon trycker');
  // Samma hämtning som rutan: ingen ny väg, ingen mellanlagring i telefonen, och inget annat anropas.
  assert.doesNotMatch(vkod + pkod, /fetch\(|XMLHttpRequest|sendBeacon|EventSource|document\.cookie|localStorage|sessionStorage|indexedDB|\b(alert|confirm|prompt)\(/);
  assert.match(sidkod, /if\(r\.ok\)\{const j=await r\.json\(\), v=vaderUrSvar\(j\); if\(v\)\{vader=v; prognosData=prognosUrSvar\(j\);\}\}/);
  assert.deepEqual((vkod + pkod + sidkod + kod).match(/https:\/\/api\.open-meteo\.com[^'"\s]*/g), ['https://api.open-meteo.com/v1/forecast?latitude=58.5045&longitude=13.0881']);
  // Rutan blir en knapp bara när det finns en prognos att visa, och säger om den är utfälld.
  assert.match(sidkod, /const VK=vaderKalla\(\), vr=vaderRuta\(VK\.v,VK\.nu\), VT=vr\.gammal\?null:prognosTimmar\(VK\.P,VK\.nu,undefined,oppetL\(\)\);/);
  assert.match(sidkod, /const knapp=r===vr&&!!VT, d=document\.createElement\(knapp\?'button':'div'\)/);
  assert.match(pkod, /d\.setAttribute\('aria-expanded',pOppen\); d\.setAttribute\('aria-controls','prognos'\);/);
  // Vägen tillbaka: samma ruta, Stäng (överst och sist), Esc och bakåtknappen.
  assert.match(pkod, /d\.addEventListener\('click',\(\)=>prognosVisa\(!pOppen\)\);/);
  assert.equal((pkod.match(/addEventListener\('click',\(\)=>prognosVisa\(false\)\)/g) || []).length, 2, 'Stäng överst och sist i panelen');
  assert.match(pkod, /if\(e\.key==='Escape'&&pOppen\)prognosVisa\(false\);/);
  assert.match(pkod, /window\.addEventListener\('popstate',e=>prognosVisa\(!!\(e\.state&&e\.state\.prognos\),'bak'\)\);/);
  // En post i historiken läggs bara när någon tryckt, aldrig i svaret på bakåt, och den tas bort när panelen stängs på annat sätt.
  assert.equal((pkod.match(/history\.pushState\(/g) || []).length, 1);
  assert.match(pkod, /if\(fran!=='bak'\)\{try\{history\.pushState\(\{prognos:1\},''\);\}catch\(e\)\{\}\}/);
  assert.match(pkod, /if\(fran!=='bak'&&history\.state&&history\.state\.prognos\)\{try\{history\.back\(\);\}catch\(e\)\{\}\}/);
  // Källan står intill prognosen, med länk (Open-Meteos villkor), och i sidfoten som förut.
  assert.match(pkod, /a\.href='https:\/\/open-meteo\.com\/'; a\.rel='noopener'; a\.textContent='Väderdata från Open-Meteo';/);
  assert.match(sidkod, /Vädret är en prognos från <a href="https:\/\/open-meteo\.com" rel="noopener">Open-Meteo<\/a>/);
  // Meningarna sätts som text. Det som skrivs som HTML i prognos.js byggs bara av siffror och fasta ord ur koden.
  assert.match(pkod, /const p=\(klass,text\)=>\{const e=document\.createElement\('p'\); e\.className=klass; e\.textContent=text;/);
  for (const m of pkod.matchAll(/\.(innerHTML|insertAdjacentHTML)\b[^;]*;/g)) assert.doesNotMatch(m[0], /rubrik|sedan|bastText|\.text\b|namn|ljusText/, 'ingen mening som HTML: ' + m[0].slice(0, 60));
  // Rörelserna är korta och stängs av för den som bett om det. Inget rör sig för den som inte trycker.
  const stilla = /@media \(prefers-reduced-motion:reduce\)\{ \.prognos,\.prognos\.over,\.ruta \.mer svg\{transition:none\} \}/;
  assert.match(html, stilla);
  assert.doesNotMatch(html.slice(html.indexOf('skidvädret: rutan som knapp'), html.indexOf('kortet med karta och profil')), /animation:|@keyframes/, 'inga animationer som går av sig själva');
  assert.match(pkod, /behavior:STILLA\?'auto':'smooth'/);
  // Stängda timmar och nederbördens sort sägs med text och form, inte bara med färg.
  assert.match(pkod, /class="pg-stangt"[^>]*>\$\{T\.slice\(k,Math\.min\(b,k\+3\)\+1\)\.some\(h=>h\.stangd\)\?'Stängt':'Stängt '\+natt\}<\/text>/);
  assert.match(pkod, /fylld för regn, tom för snö, randig för snöblandat/);
  // "Över kartan" är bara ett förslag att titta på: det går bara att välja i ?demo, där också exemplen finns.
  assert.match(pkod, /let prognosData=null, pOppen=false, pVald=null, pNyckel='', pTim=null, pPlats='rad';/);
  assert.equal((pkod.match(/pPlats=(?!=)/g) || []).length, 2, 'platsen sätts bara i förvalet och av knappen i ?demo');
  assert.match(pkod, /function vaderKalla\(\)\{\n  if\(DEMO&&vEx\)\{/);
  assert.match(sidkod, /if\(DEMO\)\{\$\('exempel'\)\.hidden=false; \$\('prov'\)\.hidden=false; ritaChips\(\); ritaChips2\(\); ritaChips3\(\);\}/);
  assert.match(sidkod, /\['Väder nu',vr,VK\.ex\]/, 'ett exempel märks "påhittat" i rutan');
  assert.match(pkod, /if\(VK\.ex\)\{const m=document\.createElement\('i'\); m\.className='pah'; m\.textContent='påhittat';/);
});

/* ---------- skidvädret följer öppettiderna och stängningarna (13 december) ---------- */
test('stängningar: timmarna i en stängning av hela spåret är stängda, och bästa stunden hamnar aldrig där', () => {
  const s = sida();
  s.satt('SV', riktigt); const nu = riktigt.current.time * 1000; s.satt('NU', nu);
  const med = o => { s.satt('OO', o); return s.varde('prognosTimmar(prognosUrSvar(SV),NU,undefined,oppetUr(OO))'); };
  const utan = med(null), vanligt = timmar(s, riktigt, nu);
  assert.deepEqual(utan, vanligt, 'utan stängningar är allt som förut');
  assert.ok(utan.every(h => h.stangd === false) && utan.some(h => h.op) && utan.some(h => !h.op));
  // En stängning från i morgon 10:00 till i morgon 16:00 svensk tid.
  const dag0 = utan.find(h => h.tl === 0).t, fran = dag0 + 10 * H, till = dag0 + 16 * H;
  const T = med({ stangning: { a: { orsak: 'sno', omf: 'hela', fran, till, t: 1 } } });
  for (const [i, h] of T.entries()) {
    const inne = h.t >= fran && h.t < till;
    assert.equal(h.stangd, inne, 'timme ' + h.tl); assert.equal(h.op, inne ? false : utan[i].op, 'timme ' + h.tl);
  }
  // Bästa stunden och meningarna räknas bara på öppna timmar.
  s.satt('T', T);
  const B = s.varde('bastaStund(T)'), P = s.varde('perioder(T).flatMap(p=>p.tim.map(h=>h.t))');
  if (B) assert.ok(B.tim.every(h => h.op && !(h.t >= fran && h.t < till)));
  assert.ok(P.every(t => !(t >= fran && t < till)), 'ingen mening om en stängd timme');
  assert.match(s.varde(`timText(T.find(h=>h.t===${fran}),NU)`).text, /Spåret är stängt\.$/);
  // Hela dagen stängd: ingen bästa stund den dagen, och sidan säger ingenting om den.
  const hel = med({ stangning: { a: { orsak: 'brist', omf: 'hela', fran: nu - H, t: 1 } } });
  assert.ok(hel.every(h => !h.op && h.stangd)); s.satt('T', hel);
  assert.equal(s.varde('skidvader(T,NU)'), null);
  // Är bara delar av spåret stängda är timmarna öppna som vanligt.
  assert.deepEqual(med({ stangning: { a: { orsak: 'even', omf: 'delar', fran, till, t: 1 } } }), utan);
  // En stängning som börjar eller slutar mitt i en timme: timmen räknas som stängd.
  const halv = med({ stangning: { a: { orsak: 'sno', omf: 'hela', fran: dag0 + 10.5 * H, till: dag0 + 12.5 * H, t: 1 } } });
  assert.deepEqual(halv.filter(h => h.t >= dag0 + 9 * H && h.t <= dag0 + 13 * H).map(h => [h.tl, h.op, h.stangd]), [[9, true, false], [10, false, true], [11, false, true], [12, false, true], [13, true, false]]);
});

test('stängningar: andra ordinarie tider flyttar de öppna timmarna, och en timme är öppen bara om spåret är öppet hela timmen', () => {
  const s = sida();
  s.satt('SV', riktigt); const nu = riktigt.current.time * 1000; s.satt('NU', nu);
  s.satt('OO', { ord: { fran: 450, till: 1290 } });     // 07:30–21:30
  const T = s.varde('prognosTimmar(prognosUrSvar(SV),NU,undefined,oppetUr(OO))'), dag = T.find(h => h.tl === 0).dg;
  assert.deepEqual(T.filter(h => h.dg === dag && h.op).map(h => h.tl), [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
  assert.ok(T.every(h => !h.stangd), 'en vanlig natt är ingen stängning');
  // Dagens delar följer de öppna timmarna, inte ett fast tal.
  s.satt('T', T);
  assert.deepEqual(s.varde(`perioder(T).filter(p=>p.dg===${dag}).map(p=>[p.del,p.tim[0].tl,p.tim.at(-1).tl])`), [[0, 8, 11], [1, 12, 16], [2, 17, 20]]);
  s.satt('OO', { ord: { fran: 0, till: 1440 } });        // dygnet runt
  assert.ok(s.varde('prognosTimmar(prognosUrSvar(SV),NU,undefined,oppetUr(OO))').every(h => h.op));
  // Baklänges: räknas bara timmens början blir halvtimmen före stängning en öppen timme.
  const fel = sida(k => k.replace('op:oppet(h.t,O)&&oppet(h.t+TIMME-60000,O)', 'op:oppet(h.t,O)'));
  fel.satt('SV', riktigt); fel.satt('NU', nu); fel.satt('OO', { ord: { fran: 450, till: 1290 } });
  assert.ok(fel.varde('prognosTimmar(prognosUrSvar(SV),NU,undefined,oppetUr(OO))').some(h => h.tl === 21 && h.op));
});

test('stängningar: remsan säger "Stängt" i en stängning och klockslagen en vanlig natt, och sidan ger prognosen det den läst', () => {
  const ctx = { Intl, Math, console }; vm.createContext(ctx);
  for (const k of [okod, kod, vkod, pkod]) vm.runInContext(k, ctx);
  ctx.SV = riktigt; const nu = riktigt.current.time * 1000; ctx.NU = nu;
  const svg = (o, natt) => { ctx.OO = o; return vm.runInContext(`(()=>{const P=prognosUrSvar(SV), T=prognosTimmar(P,NU,undefined,oppetUr(OO)); return remsa(T,NU,P.sol,null${natt ? ',' + JSON.stringify(natt) : ''}).svg;})()`, ctx); };
  const texter = x => [...x.matchAll(/class="pg-stangt"[^>]*>([^<]*)</g)].map(m => m[1]);
  const vanlig = texter(svg(null));
  assert.ok(vanlig.length >= 2 && vanlig.every(t => t === 'Stängt 22–06'), JSON.stringify(vanlig));
  assert.ok(texter(svg({ ord: { fran: 450, till: 1290 } }, '21:30–07:30')).every(t => t === 'Stängt 21:30–07:30'));
  const stangd = texter(svg({ stangning: { a: { orsak: 'sno', omf: 'hela', fran: nu - H, t: 1 } } }));
  assert.ok(stangd.length >= 6 && stangd.every(t => t === 'Stängt'), JSON.stringify(stangd));
  // Sidan: prognosen får öppettiderna ur samma läsning som raden överst, och ritas om när de ändras.
  assert.match(sidkod, /VT=vr\.gammal\?null:prognosTimmar\(VK\.P,VK\.nu,undefined,oppetL\(\)\);/);
  assert.match(pkod, /const O=oppetL\(\), VK=vaderKalla\(\), T=!vaderRuta\(VK\.v,VK\.nu\)\.gammal\?prognosTimmar\(VK\.P,VK\.nu,undefined,O\):null;/);
  assert.match(pkod, /T\.map\(h=>h\.op\?1:h\.stangd\?2:0\)\.join\(''\),Oppettid\.ordText\(O\)\]\.join\('\|'\)/);
  assert.match(pkod, /remsa\(T,VK\.nu,VK\.P\.sol,S&&S\.bast,Oppettid\.mm\(O\.ord\.till\)\+'–'\+Oppettid\.mm\(O\.ord\.fran\)\)/);
  assert.match(sidkod, /ritaChips\(\); ritaLage\(true\); ritaRutor\(\);/, 'exempellägets knappar ritar om skidvädret');
});
