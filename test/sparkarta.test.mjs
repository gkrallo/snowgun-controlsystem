/* Prov av den publika spårkartan (publik/): räkningen i rakna.js, att
   höjderna där är de barmarken ger, och att sidan bara läser.
   Kör från repots rot: node --test test/sparkarta.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { sparData, sidansData } from './sparkarta-data.mjs';

const rot = new URL('../', import.meta.url);
// Radsluten jämnas ut: git gör om filerna till CRLF i arbetskopian.
const las = n => fs.readFileSync(new URL(n, rot), 'utf8').replace(/\r\n/g, '\n');
// Sidan, räkningen och det som rör sidan. Skripten ligger i egna filer.
const html = las('publik/index.html'), kod = las('publik/rakna.js'), sidkod = las('publik/sida.js');
// Räkningen för öppettider och stängningar (oppet.js) laddas före rakna.js, som på sidan.
const okod = las('publik/oppet.js');
// Sidans räkning i en egen värld. varde() ger vanliga listor och objekt tillbaka.
function sida() {
  const ctx = { Intl, Math, console }; vm.createContext(ctx); vm.runInContext(okod, ctx); vm.runInContext(kod, ctx);
  const kor = s => vm.runInContext(s, ctx);
  return { kor, varde: s => JSON.parse(kor(`JSON.stringify(${s})`)) };
}
// Svensk tid en vinterdag (UTC+1) och en sommardag (UTC+2), som millisekunder.
const vinter = (h, m = 0) => Date.UTC(2026, 11, 3, h - 1, m), sommar = (h, m = 0) => Date.UTC(2026, 6, 3, h - 2, m);
// Ett påhittat varv: höjder i meter, en punkt var femte meter.
const konstVarv = hojd => `(()=>{const h=${JSON.stringify(hojd)};const P=h.map((v,i)=>({d:i*5,s:i*5,x:i*5,y:0,h:v,j:v}));return {P,langd:(h.length-1)*5,gv:null,s0:0};})()`;
function profil(bitar) {       // [[meter, lutning i procent], …] → höjder var femte meter från 100 m
  const h = [100];
  for (const [m, p] of bitar) for (let i = 0; i < m / 5; i++) h.push(h[h.length - 1] + 5 * p / 100);
  return h;
}

test('höjderna i sidan är de barmarken ger', () => {
  assert.deepEqual(sidansData(kod), sparData(), 'kör: node test/sparkarta-data.mjs --skriv');
});

test('hela varvet: börjar och slutar vid brunn 6 och är lika långt som spårlinjen', () => {
  const s = sida(), V = s.varde('varv(false)'), L = s.kor('SPAR_L');
  assert.ok(Math.abs(V.langd - L) < 1e-6 && L > 2250 && L < 2400, 'längd ' + V.langd);
  const a = V.P[0], b = V.P[V.P.length - 1];
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < .01, 'varvet sluts');
  assert.equal(a.d, 0); assert.ok(Math.abs(b.d - V.langd) < 1e-6);
  const [bx, by] = s.varde('tillXY(plats("start").lat,plats("start").lon)');
  assert.ok(Math.hypot(a.x - bx, a.y - by) < 15, 'starten ligger vid brunn 6');   // brunnen står vid sidan av gatan
  assert.ok(V.s0 < s.kor('SPAR_VAND'), 'starten ligger på benet som går söderut');
  for (let i = 1; i < V.P.length; i++) assert.ok(V.P[i].d > V.P[i - 1].d, 'd växer');
  // Varje punkt har en höjd som är rimlig för Rådåsen.
  for (const p of V.P) assert.ok(p.j > 60 && p.j < 120 && Number.isFinite(p.lat) && Number.isFinite(p.lon));
});

test('med genvägen: kortare, mindre stigning, och biten i slingan hoppas över', () => {
  const s = sida(), H = s.varde('varv(false)'), G = s.varde('varv(true)');
  assert.ok(H.langd - G.langd > 100 && H.langd - G.langd < 400, 'genvägen kortar ' + (H.langd - G.langd));
  assert.ok(s.kor('stigning(varv(false))') - s.kor('stigning(varv(true))') > 2, 'mindre stigning');
  assert.ok(G.gv.len > 10 && G.gv.len < 80, 'genvägen är ' + G.gv.len + ' m');
  for (let i = 1; i < G.P.length; i++) {
    assert.ok(G.P[i].d > G.P[i - 1].d, 'd växer');
    assert.ok(Math.hypot(G.P[i].x - G.P[i - 1].x, G.P[i].y - G.P[i - 1].y) < 8, 'inga hopp i linjen vid ' + G.P[i].d);
  }
  assert.ok(Math.abs(G.P[G.P.length - 1].d - G.langd) < 1e-6);
  // Ett ställe mitt i den överhoppade slingan finns inte på varvet med genvägen, men på hela varvet.
  const mitt = (G.gv.sA + G.gv.sB) / 2;
  assert.equal(s.kor(`dForS(varv(true),${mitt})`), null);
  assert.ok(s.kor(`dForS(varv(false),${mitt})`) > 0);
  // Före och efter genvägen hänger sträckan ihop.
  assert.ok(Math.abs(s.kor(`dForS(varv(true),${G.gv.sA})`) - G.gv.dA) < 1e-6);
  assert.ok(Math.abs(s.kor(`dForS(varv(true),${G.gv.sB})`) - (G.gv.dA + G.gv.len)) < 1e-6);
  assert.ok(Math.abs(s.kor(`dForS(varv(true),${G.s0}-1)`) - (G.langd - 1)) < 1e-6);
});

test('genvägen i profilen: en linje över dalen på hela varvet, och genvägen själv på det korta', () => {
  const s = sida(), H = s.varde('varv(false)'), G = s.varde('varv(true)');
  const pH = s.varde('genvagIProfil(varv(false),varv(true))'), pG = s.varde('genvagIProfil(varv(true),varv(true))');
  // Hela varvet: linjen börjar och slutar på profilen, och spänner över biten som genvägen hoppar över.
  assert.ok(Math.abs((pH.d1 - pH.d0) - G.gv.len - (H.langd - G.langd)) < 1e-6, 'linjen täcker det överhoppade');
  assert.ok(Math.abs(pH.h0 - s.kor(`vidD(varv(false),${pH.d0}).h`)) < 1e-9 && Math.abs(pH.h1 - s.kor(`vidD(varv(false),${pH.d1}).h`)) < 1e-9);
  // Varvets lägsta punkt, dalen, ligger under linjen.
  const lagst = H.P.reduce((a, p) => p.j < a.j ? p : a);
  assert.ok(lagst.d > pH.d0 && lagst.d < pH.d1, 'dalen ligger mellan ändarna');
  assert.ok(lagst.j < Math.min(pH.h0, pH.h1) - 4, 'linjen går över dalen, inte genom den');
  // Varvet med genvägen: märket står på genvägen, som är kort.
  assert.ok(Math.abs((pG.d1 - pG.d0) - G.gv.len) < 1e-6);
  for (const p of G.P.filter(p => p.d > pG.d0 && p.d < pG.d1)) assert.equal(p.g, true, 'punkten vid ' + p.d + ' hör till genvägen');
  assert.ok(G.P.filter(p => p.g).length >= 2);
});

test('backarna: lutning, höjdskillnad och brantaste 50 meter', () => {
  const s = sida();
  // 200 m plant, 150 m uppför 4 % med 50 m på 10 % i mitten, plant, 100 m utför 8 %, en knöl på en meter, 300 m svagt uppför (1 %).
  const h = profil([[200, 0], [50, 4], [50, 10], [50, 4], [200, 0], [100, -8], [100, 0], [20, 5], [20, -5], [100, 0], [300, 1]]);
  const B = s.varde(`backar(${konstVarv(h)})`);
  assert.equal(B.length, 2, JSON.stringify(B));
  const [upp, ner] = B;
  assert.ok(upp.upp && Math.abs(upp.d0 - 200) <= 25 && Math.abs(upp.d1 - 350) <= 25, JSON.stringify(upp));
  assert.ok(upp.dh > 7.5 && upp.dh <= 9.01, 'höjdskillnad ' + upp.dh);
  assert.equal(upp.brant, 10, 'den brantaste biten, inte medellutningen');
  assert.ok(!ner.upp && Math.abs(ner.d0 - 550) <= 25 && Math.abs(ner.d1 - 650) <= 25, JSON.stringify(ner));
  assert.equal(ner.brant, -8);
  // En backe under tre meter är ingen backe.
  assert.equal(s.varde(`backar(${konstVarv(profil([[100, 0], [40, 6], [100, 0]]))})`).length, 0);
  // Ett avbrott på 15 meter delar inte backen.
  assert.equal(s.varde(`backar(${konstVarv(profil([[100, 0], [60, 6], [15, 0], [60, 6], [100, 0]]))})`).length, 1);
});

test('stigningen räknar det som går uppför, inte småknölar', () => {
  const s = sida();
  const st = s.kor(`stigning(${konstVarv(profil([[100, 0], [100, 5], [100, -5], [10, 4], [10, -4], [200, 3], [100, 0]]))})`);
  assert.ok(Math.abs(st - 11) < .3, 'stigning ' + st);     // 5 + 6 meter; knölen på 0,4 m räknas inte
});

test('verkliga varvet: backen i norra slingan finns med, ned och upp', () => {
  const s = sida(), B = s.varde('backar(varv(false))'), G = s.varde('backar(varv(true))');
  const ner = B.filter(b => !b.upp && b.dh < -8), upp = B.filter(b => b.upp && b.dh > 8);
  assert.equal(ner.length, 1, JSON.stringify(B)); assert.equal(upp.length, 1, JSON.stringify(B));
  assert.ok(ner[0].d1 <= upp[0].d0, 'först ned, sedan upp');
  assert.ok(ner[0].brant <= -5 && upp[0].brant >= 5);
  // Med genvägen finns ingen så stor backe kvar.
  assert.ok(G.every(b => Math.abs(b.dh) < 8), JSON.stringify(G));
});

test('öppet 06–22 gäller svensk tid, sommar som vinter', () => {
  const s = sida();
  for (const t of [vinter, sommar]) {
    assert.equal(s.kor(`oppet(${t(5, 59)})`), false);
    assert.equal(s.kor(`oppet(${t(6, 0)})`), true);
    assert.equal(s.kor(`oppet(${t(21, 59)})`), true);
    assert.equal(s.kor(`oppet(${t(22, 0)})`), false);
    assert.equal(s.kor(`oppet(${t(3, 0)})`), false);
  }
  assert.equal(s.kor(`klockslag(${vinter(21, 14)})`), '21.14');
});

test('ett gammalt läge för pistmaskinen ser aldrig färskt ut', () => {
  const s = sida(), nu = vinter(19, 0);
  const lage = (alder, extra = '') => s.varde(`lage(${nu},{s:900,t:${nu - alder},uppdrag:'spara'${extra}})`);
  // st och ord (öppettiderna, sedan 13 december) provas för sig längst ner.
  const tre = L => ({ maskin: L.maskin, oppet: L.oppet, akare: L.akare });
  assert.deepEqual(tre(lage(0)), { maskin: 'kor', oppet: true, akare: false });
  assert.equal(lage(59000).maskin, 'kor');
  assert.equal(lage(61000).maskin, 'nyss');
  assert.equal(lage(61000).akare, false, 'åkaren visas inte när maskinen nyss var ute');
  assert.equal(lage(29 * 60000).maskin, 'nyss');
  assert.equal(lage(31 * 60000).maskin, 'ingen');
  assert.equal(lage(31 * 60000).akare, true);
  /* Tiden är databasens. Ligger den i framtiden går besökarens klocka efter:
     upp till fem minuter godtas, mer än så litar vi inte på. */
  assert.equal(lage(-3000).maskin, 'kor');
  assert.equal(lage(-4 * 60000).maskin, 'kor');
  assert.equal(lage(-6 * 60000).maskin, 'ingen');
  // Ingen maskin, eller en trasig tid, är ingen maskin. Utan ställe är den ändå ute.
  assert.equal(s.varde(`lage(${nu},null)`).maskin, 'ingen');
  assert.deepEqual(tre(s.varde(`lage(${nu},{t:${nu},s:null})`)), { maskin: 'kor', oppet: true, akare: false });
  assert.equal(s.varde(`lage(${nu},{s:900,t:"nyss"})`).maskin, 'ingen');
  // Åkaren är en illustration och visas bara inom öppettiden.
  assert.deepEqual(tre(s.varde(`lage(${vinter(23, 0)},null)`)), { maskin: 'ingen', oppet: false, akare: false });
  assert.deepEqual(tre(s.varde(`lage(${vinter(12, 0)},null)`)), { maskin: 'ingen', oppet: true, akare: true });
});

test('texten om läget säger vad som är känt, inte mer', () => {
  const s = sida(), nu = vinter(19, 0);
  const text = (alder, varv = 'false', pos = 'varv(false).s0+800') => s.varde(`(()=>{const m={s:${pos},t:${nu - alder},uppdrag:'spara'};return lageText(lage(${nu},m),m,varv(${varv}));})()`);
  const kor = text(0);
  assert.equal(kor.klass, 'kor'); assert.match(kor.rubrik, /ute och drar spår/); assert.equal(kor.text, 'Den syns på kartan och i höjdprofilen. Ge den plats när den kommer.');
  // Inget avstånd: "2,1 km från starten" lästes som avståndet från spåret.
  for (const pos of ['varv(false).s0+800', 'varv(false).s0+2100', 'varv(false).s0+50']) assert.doesNotMatch(text(0, 'false', pos).text, /km|från starten|[0-9]/);
  const nyss = text(4 * 60000);
  assert.equal(nyss.klass, 'nyss'); assert.match(nyss.rubrik, /sågs senast 18\.56/); assert.doesNotMatch(nyss.rubrik + nyss.text, /just nu|är ute/);
  // Med genvägen vald och maskinen i den överhoppade slingan: säg var den är, inte ett avstånd som inte finns.
  const slinga = text(0, 'true', '(varv(true).gv.sA+varv(true).gv.sB)/2');
  assert.match(slinga.text, /norra slingan/); assert.doesNotMatch(slinga.text, /null|NaN/);
  const oppet = s.varde(`lageText(lage(${vinter(12, 0)},null),null,varv(false))`), natt = s.varde(`lageText(lage(${vinter(23, 0)},null),null,varv(false))`);
  assert.equal(oppet.klass, 'oppet'); assert.equal(oppet.rubrik, 'Öppet till 22'); assert.equal(oppet.ord, 'Ordinarie öppettider 06–22, alla dagar.'); assert.match(oppet.text, /^Ingen pistmaskin syns ute\. .*illustration/);
  // Har databasen inte gått att läsa vet sidan inte om maskinen är ute, och säger det.
  const okant = s.varde(`lageText(lage(${vinter(12, 0)},null),null,varv(false),false)`);
  assert.match(okant.text, /^Om spåret är öppet och om pistmaskinen är ute går inte att se just nu\./); assert.doesNotMatch(okant.text, /Ingen pistmaskin/);
  // Ute, men utan känt ställe: inget avstånd hittas på.
  const utan = s.varde(`(()=>{const m={s:null,t:${nu},uppdrag:'pista'};return lageText(lage(${nu},m),m,varv(false));})()`);
  assert.match(utan.rubrik, /ute och pistar/); assert.match(utan.text, /^Var på spåret den är syns inte just nu\./); assert.doesNotMatch(utan.text, /km|null|NaN/);
  assert.equal(natt.klass, 'natt'); assert.equal(natt.rubrik, 'Stängt för natten – öppnar 06'); assert.match(natt.ord, /06–22/);
});

test('senast spårat och pistat: dagen sägs i svensk tid, och gammalt ser inte färskt ut', () => {
  const s = sida(), H = 3600000, nu = vinter(12, 20);
  const ruta = t => s.varde(`senastRuta(${t},${nu})`);
  assert.deepEqual(ruta(vinter(6, 40)), { varde: 'I dag 06.40', under: 'För 6 tim sedan.', gammal: false });
  assert.equal(ruta(nu - 25 * 60000).under, 'För 25 min sedan.');
  assert.equal(ruta(vinter(6, 40) - 24 * H).varde, 'I går 06.40');
  assert.equal(ruta(vinter(6, 40) - 48 * H).varde, 'I förrgår 06.40');
  // Strax före midnatt i går är "i går", fast det bara är en dryg timme sedan.
  assert.equal(s.varde(`senastRuta(${vinter(23, 30) - 24 * H},${vinter(0, 40)})`).varde, 'I går 23.30');
  // Efter två dygn: tiden står kvar, men rutan säger att den kan vara inaktuell.
  const gammal = ruta(nu - 3 * 24 * H);
  assert.equal(gammal.gammal, true); assert.match(gammal.under, /utan att det skrivits in/); assert.match(gammal.varde, /12\.20$/);
  assert.doesNotMatch(gammal.varde, /i dag|i går/i);
  // Efter en vecka, utan tid eller med en tid i framtiden: ingen tid alls.
  for (const t of [nu - 8 * 24 * H, 'null', 'undefined', nu + H, '"i morse"']) assert.deepEqual(ruta(t), { varde: 'Inget registrerat', under: 'Senaste veckan.', gammal: true }, String(t));
});

test('snötemperaturen: en visas, den senast mätta, och bara från senaste dygnet', () => {
  const s = sida(), H = 3600000, nu = vinter(12, 0);
  const ruta = lista => s.varde(`snotempRuta(${JSON.stringify(lista)},${nu})`);
  const tom = { varde: 'Ingen mätning', under: 'Senaste dygnet.', gammal: true };
  assert.deepEqual(ruta([{ c: -5.1, brunn: 15, t: nu - 6 * H }, { c: -4.5, brunn: 9, t: nu - 5 * H }, { c: -7, brunn: 3, t: nu - 20 * H }]),
    { varde: '−4,5 °C', under: 'Vid brunn 9, i dag 07.00.', gammal: false });
  assert.equal(ruta([{ c: -2, brunn: 4, t: nu - 23.9 * H }]).under, 'Vid brunn 4, i går 12.06.');
  assert.deepEqual(ruta([{ c: -2, brunn: 4, t: nu - 24.1 * H }]), tom, 'äldre än ett dygn visas inte');
  assert.deepEqual(ruta([]), tom); assert.deepEqual(s.varde(`snotempRuta(null,${nu})`), tom);
  // En mätning i framtiden, ett skrivfel eller något som inte är ett tal väljs aldrig.
  assert.deepEqual(ruta([{ c: -3, brunn: 2, t: nu + H }, { c: 4, brunn: 2, t: nu - H }, { c: -80, brunn: 2, t: nu - H }, { c: 'kallt', t: nu - H }, null]), tom);
  assert.equal(ruta([{ c: -3, brunn: 2, t: nu + H }, { c: -6.25, brunn: 11, t: nu - 2 * H }]).varde, '−6,3 °C');
  // Utan brunn går mätningen ändå att visa, och noll blir aldrig "−0".
  assert.deepEqual(ruta([{ c: -0.04, t: nu - H }]), { varde: '0,0 °C', under: 'Mätt i dag 11.00.', gammal: false });
});

test('vädret är prognosen, sägs vara det, och visas inte när det är gammalt', () => {
  const s = sida(), nu = vinter(14, 50), t = vinter(14, 45) / 1000;
  const svar = { current: { time: t, interval: 900, temperature_2m: -3.4, apparent_temperature: -8.2, wind_speed_10m: 4.4, wind_gusts_10m: 9.6, weather_code: 73 } };
  const v = s.varde(`vaderUrSvar(${JSON.stringify(svar)})`);
  assert.deepEqual(v, { t: t * 1000, luft: -3.4, kanns: -8.2, vind: 4.4, byar: 9.6, kod: 73 });
  const ruta = (v, n = nu) => s.varde(`vaderRuta(${JSON.stringify(v)},${n})`);
  assert.deepEqual(ruta(v), { varde: '−3 °C', under: 'Snöfall, vind 4 m/s (10 i byarna), känns som −8°. Prognos kl. 14.45.', gammal: false });
  // Svag vind utan byar, och en kännbar temperatur nära den riktiga: bara det som säger något.
  assert.equal(ruta({ ...v, luft: 0.4, kanns: -0.3, vind: 1.2, byar: 2, kod: 3 }).under, 'Mulet, vind 1 m/s. Prognos kl. 14.45.');
  assert.equal(ruta({ ...v, luft: -0.4 }).varde, '0 °C', 'aldrig −0');
  assert.equal(ruta({ t: t * 1000, luft: 2, kanns: null, vind: null, byar: null, kod: null }).under, 'Prognos kl. 14.45.');
  // Äldre än två timmar, ur framtiden, ohämtat eller utan temperatur: inget värde.
  const okant = { varde: 'Okänt', under: 'Prognosen gick inte att hämta.', gammal: true };
  assert.equal(ruta(v, t * 1000 + 119 * 60000).gammal, false);
  assert.deepEqual(ruta(v, t * 1000 + 121 * 60000), okant);
  assert.deepEqual(ruta(v, t * 1000 - 3600000), okant);
  assert.deepEqual(s.varde(`vaderRuta(null,${nu})`), okant);
  for (const trasig of [{}, { current: {} }, { current: { time: t } }, { current: { time: 'nu', temperature_2m: 1 } }, null]) assert.equal(s.varde(`vaderUrSvar(${JSON.stringify(trasig)})`), null);
  for (const [kod, ord] of [[0, 'klart'], [2, 'halvklart'], [45, 'dimma'], [61, 'regn'], [71, 'snöfall'], [85, 'snöbyar'], [95, 'åska'], [-1, ''], [150, '']]) assert.equal(s.kor(`vaderOrd(${kod})`), ord, 'kod ' + kod);
});

test('sidan hämtar bara prognosen, och skickar inget om besökaren', () => {
  const s = sida(), u = new URL(s.kor('VADER_URL'));
  assert.equal(u.origin + u.pathname, 'https://api.open-meteo.com/v1/forecast');
  assert.deepEqual([...u.searchParams.keys()].sort(), ['current', 'daily', 'forecast_days', 'forecast_hours', 'hourly', 'latitude', 'longitude', 'models', 'timeformat', 'timezone', 'wind_speed_unit']);
  // Tidszonen är anläggningens, inte besökarens: Open-Meteo kräver en för soltiderna. Inget i adressen kommer från besökaren.
  assert.equal(u.searchParams.get('timezone'), 'Europe/Stockholm');
  // Samma punkt som Körfönster i appen: spårets mittpunkt.
  const app = fs.readFileSync(new URL('app/index.html', rot), 'utf8'), m = /centre:\[([\d.]+),([\d.]+)\]/.exec(app);
  assert.equal(u.searchParams.get('latitude'), (+m[1]).toFixed(4)); assert.equal(u.searchParams.get('longitude'), (+m[2]).toFixed(4));
  assert.equal(u.searchParams.get('timeformat'), 'unixtime'); assert.equal(u.searchParams.get('wind_speed_unit'), 'ms');
  // Utöver prognosen anropas bara sidans egen adress för besöksräkningen (provas längre ner).
  assert.deepEqual([...sidkod.matchAll(/fetch\(([^,)]+)/g)].map(x => x[1]), ['VADER_URL', "'/api/hej'"], 'det enda sidan anropar med fetch');
  assert.doesNotMatch(html + kod + sidkod, /XMLHttpRequest|sendBeacon|document\.cookie|localStorage|sessionStorage|indexedDB/);
});

/* ---------- läsningen ur den publika delen av databasen ---------- */

test('strömmen från databasen: först allt, sedan bara det som ändras', () => {
  const s = sida();
  const lagg = (D, typ, h) => s.varde(`pubHandelse(${JSON.stringify(D)},${JSON.stringify(typ)},${JSON.stringify(h)})`);
  // En tom databas ger ett tomt objekt, inte null: då är "inget registrerat" känt, inte okänt.
  assert.deepEqual(lagg(null, 'put', { path: '/', data: null }), {});
  let D = lagg(null, 'put', { path: '/', data: { strack: { 5: { spara: 100 } }, snotemp: { 9: { c: -4.5, t: 50 } } } });
  D = lagg(D, 'patch', { path: '/', data: { 'strack/5/spara': 200, 'strack/6/spara': 210 } });
  assert.deepEqual(D.strack, { 5: { spara: 200 }, 6: { spara: 210 } });
  D = lagg(D, 'put', { path: '/maskin/pb100', data: { t: 300, uppdrag: 'spara', seg: 5 } });
  assert.deepEqual(D.maskin, { pb100: { t: 300, uppdrag: 'spara', seg: 5 } });
  D = lagg(D, 'patch', { path: '/maskin/pb100', data: { seg: 6, t: 305 } });
  assert.deepEqual(D.maskin.pb100, { t: 305, uppdrag: 'spara', seg: 6 });
  // Passet stoppas och en mätning tas bort: null tar bort, och resten står kvar.
  D = lagg(D, 'put', { path: '/maskin/pb100', data: null });
  assert.deepEqual(D.maskin, {});
  D = lagg(D, 'put', { path: '/snotemp/9', data: null });
  assert.deepEqual([D.snotemp, D.strack[6]], [{}, { spara: 210 }]);
  assert.deepEqual(lagg({}, 'put', { path: '/maskin/pb100', data: null }), {}, 'att ta bort något som inte finns skapar ingenting');
  // Skräp ändrar ingenting, och inget kan hamna på alla objekt.
  for (const [typ, h] of [['put', null], ['put', {}], ['put', { path: 5, data: 1 }], ['patch', { path: '/', data: 'x' }], ['keep-alive', { path: '/', data: { b: 1 } }],
    ['put', { path: '/__proto__/x', data: 1 }], ['patch', { path: '/', data: { 'constructor/prototype/x': 1 } }]])
    assert.deepEqual(lagg({ a: 1 }, typ, h), { a: 1 }, typ + ' ' + JSON.stringify(h));
  assert.equal(s.kor('({}).x'), undefined);
});

test('maskinen ur den publika delen: den som hördes senast, mitt på sin sträcka', () => {
  const s = sida(), antal = s.kor('ANTAL_SEG'), L = s.kor('SPAR_L');
  const ur = m => s.varde(`maskinUr(${JSON.stringify(m)})`);
  assert.deepEqual(ur({ pb100: { t: 1000, uppdrag: 'spara', seg: 100 } }), { s: 1005, t: 1000, uppdrag: 'spara' });
  assert.equal(ur({ pb100: { t: 1000, uppdrag: 'spara', seg: 100 }, pb2: { t: 2000, uppdrag: 'pista', seg: 3 } }).uppdrag, 'pista', 'av två maskiner: den färskaste');
  // Den sista sträckan är kortare än tio meter: mitten får inte hamna på starten.
  const sist = ur({ pb100: { t: 1, uppdrag: 'spara', seg: antal - 1 } }).s;
  assert.ok(sist > (antal - 1) * 10 && sist < L, 'sista sträckans mitt: ' + sist + ' av ' + L);
  // Utan sträcka, eller med en som inte finns: ute, men utan ställe.
  for (const seg of [undefined, antal, -1, 1.5, '100', null]) assert.deepEqual(ur({ pb100: { t: 1000, uppdrag: 'transport', seg } }), { s: null, t: 1000, uppdrag: 'transport' }, String(seg));
  // Ingen maskin, en trasig tid eller en nyckel som inte är en maskin.
  for (const m of [null, {}, 'x', { pb100: null }, { pb100: { uppdrag: 'spara', seg: 1 } }, { pb100: { t: 'nu', seg: 1 } }, { "x');alert(1);('": { t: 1000, seg: 1 } }, { 'PB 100': { t: 1000, seg: 1 } }])
    assert.equal(ur(m), null, JSON.stringify(m));
  assert.equal(ur({ pb100: { t: 1, uppdrag: { a: 1 }, seg: 1 } }).uppdrag, '', 'ett uppdrag som inte är text');
  // Ett ställe som blivit kvar i databasen åldras som allt annat: "sågs senast", sedan ingenting.
  const nu = vinter(19, 0), kvar = t => s.varde(`lage(${nu},maskinUr({pb100:{t:${t},uppdrag:'spara',seg:100}}))`).maskin;
  assert.deepEqual([kvar(nu - 20000), kvar(nu - 5 * 60000), kvar(nu - 3 * 3600000)], ['kor', 'nyss', 'ingen']);
});

test('senast spårat ur sträckornas tider: den senaste tiden, och hur mycket som gjordes i samma omgång', () => {
  const s = sida(), H = 3600000, nu = vinter(12, 20), antal = s.kor('ANTAL_SEG');
  const ur = (strack, u = 'spara') => s.varde(`senastUr(${JSON.stringify(strack)},'${u}',${nu})`);
  const ruta = x => s.varde(`senastRuta(${JSON.stringify(x)},${nu})`);
  const alla = t => Object.fromEntries(Array.from({ length: antal }, (_, i) => [i, { spara: t - i * 1000 }]));
  assert.deepEqual(ur(alla(nu - H)), { t: nu - H, n: antal });
  assert.deepEqual(ruta(ur(alla(nu - H))), { varde: 'I dag 11.20', under: 'Hela varvet. För 1 tim sedan.', gammal: false });
  // Hela varvet i går och sexhundra meter i dag: dagens tid gäller, men det sägs att det bara var en del.
  const lappat = alla(nu - 26 * H); for (let i = 40; i < 100; i++) lappat[i].spara = nu - 2 * H + i;
  assert.deepEqual(ur(lappat), { t: nu - 2 * H + 99, n: 60 });
  assert.deepEqual(ruta(ur(lappat)), { varde: 'I dag 10.20', under: '0,6 av 2,3 km. För 2 tim sedan.', gammal: false });
  // Pistat räknas för sig.
  assert.equal(ur(alla(nu - H), 'pista'), null);
  assert.deepEqual(ur({ 3: { pista: nu - 2 * H, spara: nu - H } }, 'pista'), { t: nu - 2 * H, n: 1 });
  // En tid i framtiden, en sträcka som inte finns eller något som inte är ett tal räknas inte.
  assert.equal(ur({ 3: { spara: nu + H }, [antal]: { spara: nu }, 99999: { spara: nu }, x: { spara: nu }, 4: { spara: 'nyss' }, 5: null }), null);
  assert.deepEqual(ur({ 3: { spara: nu + 60000 } }), { t: nu + 60000, n: 1 }, 'besökarens klocka får gå en minut efter');
  for (const tom of [null, {}, 'x']) assert.equal(ur(tom), null);
  // Inget i databasen är "Inget registrerat". Gammalt behåller delen och får varningen.
  assert.deepEqual(ruta(null), { varde: 'Inget registrerat', under: 'Senaste veckan.', gammal: true });
  assert.equal(ruta({ t: nu - 3 * 24 * H, n: antal }).under, 'Hela varvet. Kan ha gjorts senare utan att det skrivits in.');
  assert.deepEqual(ruta({ t: nu - 8 * 24 * H, n: antal }), { varde: 'Inget registrerat', under: 'Senaste veckan.', gammal: true });
  assert.equal(s.kor(`delText(${Math.ceil(antal * .95)})`), 'Hela varvet.');
  assert.match(s.kor(`delText(${Math.floor(antal * .9)})`), /^2,1 av 2,3 km\.$/);
});

test('snötemperaturen ur den publika delen, och "Okänt" när databasen inte gått att läsa', () => {
  const s = sida(), H = 3600000, nu = vinter(12, 0);
  const db = { 9: { c: -4.5, t: nu - 5 * H }, 15: { c: -5.1, t: nu - 6 * H }, 21: { c: -1, t: nu }, x: { c: -1, t: nu }, '04': { c: -1, t: nu }, 3: null, 4: -3 };
  assert.deepEqual(s.varde(`snotempUr(${JSON.stringify(db)})`), [{ c: -4.5, t: nu - 5 * H, brunn: 9 }, { c: -5.1, t: nu - 6 * H, brunn: 15 }]);
  assert.deepEqual(s.varde(`snotempRuta(snotempUr(${JSON.stringify(db)}),${nu})`), { varde: '−4,5 °C', under: 'Vid brunn 9, i dag 07.00.', gammal: false });
  for (const tom of [null, {}, 'x']) assert.deepEqual(s.varde(`snotempUr(${JSON.stringify(tom)})`), []);
  // Okänt är inte samma sak som att inget är registrerat.
  assert.deepEqual(s.varde('okandRuta()'), { varde: 'Okänt', under: 'Uppgiften gick inte att hämta.', gammal: true });
  assert.notDeepEqual(s.varde('okandRuta()'), s.varde(`senastRuta(null,${nu})`));
});

test('sidan och Snökoll delar spåret i samma sträckor, och läser samma databas', async () => {
  const { laddaApp } = await import('./app-ram.mjs');
  const app = laddaApp(), s = sida(), antal = s.kor('ANTAL_SEG');
  assert.equal(antal, app.kor('sparAntalSeg()')); assert.equal(s.kor('SEG_M'), app.kor('SEG_M'));
  assert.ok(Math.abs(s.kor('SPAR_L') - app.varde('sparLinje()').pop().s) < 0.01);
  // Mitten av en sträcka på sidan ligger i samma sträcka i Snökoll, på spårlinjen.
  for (const seg of [0, 47, 100, 150, 200, antal - 1]) {
    const m = s.varde(`maskinUr({pb100:{t:1,uppdrag:'spara',seg:${seg}}})`), [lat, lon] = s.varde(`tillLL(...vidS(${m.s}))`);
    assert.equal(app.kor(`sparSeg(${lat},${lon})`), seg, 'sträcka ' + seg);
    assert.ok(app.kor(`sparAvst(${lat},${lon})`) < 0.5, 'sträcka ' + seg + ' ligger på spårlinjen');
  }
  assert.equal(s.kor('PUB_URL'), /databaseURL: '([^']+)'/.exec(las('app/index.html'))[1] + '/publikt.json');
  // Varje uppdrag som förarvyn kan skriva har ett ord på sidan.
  assert.deepEqual(Object.keys(s.varde('UPPDRAG')).sort(), Object.keys(app.varde('PIST_UPPDRAG')).sort());
});

test('den publika sidan: läser bara, kör inget skript i själva sidan, och exempeldata är märkt', () => {
  // Egen mapp, skild från Snökoll och förslagen.
  assert.ok(!fs.existsSync(new URL('app/sparkarta.html', rot)) && !fs.existsSync(new URL('forslag/sparkarta.html', rot)));
  assert.doesNotMatch(las('forslag/forslag.html'), /sparkarta\.html/);
  // Skripten ligger i egna filer, och sidans regler (CSP) tillåter inget skript i själva sidan.
  assert.deepEqual([...html.matchAll(/<script\b([^>]*)>/g)].map(m => (/src="([^"]+)"/.exec(m[1]) || [])[1]),
    ['./maplibre-gl-4.7.1.min.js', './oppet.js', './rakna.js', './vader.js', './prognos.js', './sida.js', './notis.js']);
  assert.doesNotMatch(html, /\son[a-z]+="/, 'inga händelser i attribut');
  const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)[1], del = n => csp.split(';').map(x => x.trim()).find(x => x.startsWith(n + ' ')) || '';
  assert.equal(del('default-src'), "default-src 'self'");
  // Inget skript och ingen stil hämtas utifrån: med en hel CDN i listan kunde införd HTML ladda vilket bibliotek som helst därifrån.
  assert.equal(del('script-src'), "script-src 'self'");
  assert.equal(del('style-src'), "style-src 'self' 'unsafe-inline'");
  assert.doesNotMatch(html, /<script\b[^>]*\bsrc="(?:https?:)?\/\//, 'inget skript utifrån');
  assert.doesNotMatch(html, /<link\b[^>]*rel="stylesheet"[^>]*\bhref="(?:https?:)?\/\//, 'ingen stil utifrån');
  assert.doesNotMatch(csp, /cdnjs|unpkg|jsdelivr|'unsafe-eval'|script-src[^;]*'unsafe-inline'/);
  assert.equal(del('connect-src'), "connect-src 'self' https://tiles.openfreemap.org https://api.open-meteo.com https://*.firebasedatabase.app https://identitytoolkit.googleapis.com https://securetoken.googleapis.com");
  // Service workern (bara för notiserna) får komma från sidan själv; kartan använder blob.
  assert.equal(del('worker-src'), "worker-src 'self' blob:");
  for (const d of ["object-src 'none'", "base-uri 'none'", "form-action 'none'"]) assert.ok(csp.includes(d), d);
  // Kartbiblioteket ligger hos oss, byte för byte som cdnjs lämnar ut MapLibre 4.7.1: filerna har de kontrollsummor
  // som står i sidan, och de är de kända. Ändras filen, eller filen och sidan tillsammans, fälls provet.
  const sum = f => 'sha512-' + crypto.createHash('sha512').update(fs.readFileSync(new URL('publik/' + f, rot))).digest('base64');
  const lib = [...html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="\.\/(maplibre-gl-[^"]+)"[^>]*>/g)];
  assert.deepEqual(lib.map(m => m[1]), ['maplibre-gl-4.7.1.min.css', 'maplibre-gl-4.7.1.min.js']);
  for (const m of lib) assert.equal((/integrity="([^"]+)"/.exec(m[0]) || [])[1], sum(m[1]), m[1] + ' har kontrollsumman som står i sidan');
  assert.equal(sum('maplibre-gl-4.7.1.min.css'), 'sha512-qN/uDg9bS3IAldWq4lswyC+9ZSoShtfyNDp+FaJhdtXJqdgubHA+s4nB8BajW0m90Y0+RBGbqu2anzbxiQYdHA==');
  assert.equal(sum('maplibre-gl-4.7.1.min.js'), 'sha512-dXgoFR02YHJ9Fa29P3D/1umNaZ0EXS2N0w29Lm3b/1BK8UDLMdLWDFwuujIyJJdU27/PLuk3dmS1V9NO8ABX1A==');
  // Git gör annars om radsluten till CRLF i arbetskopian, och då laddas inte kartan efter nästa utläggning.
  assert.match(las('.gitattributes'), /^publik\/maplibre-gl-\*\.min\.\* -text$/m);
  assert.match(las('publik/maplibre-LICENSE.txt'), /MapLibre contributors[\s\S]*Redistribution and use/);
  // Databasen läses med en enda öppen läsning. Ingen inloggning, och ingenting skrivs.
  assert.deepEqual([...sidkod.matchAll(/new EventSource\(([^)]+)\)/g)].map(m => m[1]), ['PUB_URL']);
  // Det enda sidan skickar är besöksanmälan, som har sin egen del av filen och sina egna prov.
  const utanBesok = sidkod.replace(/\/\* BESOK-START[\s\S]*?BESOK-SLUT \*\//, '');
  assert.equal(sidkod.length - utanBesok.length > 500, true, 'besöksräkningen står mellan sina märken');
  assert.doesNotMatch(html + kod + utanBesok, /gstatic\.com\/firebasejs|initializeApp|apiKey|method\s*:|\.send\(/);
  assert.deepEqual(sidkod.match(/method\s*:\s*'\w+'/g), ["method:'POST'"]);
  assert.doesNotMatch(html + kod + sidkod, /\b(alert|confirm|prompt)\(/, 'inga inbyggda frågerutor');
  // Den enda adressen till databasen är den publika delen (och sidans regler, som släpper fram dit).
  assert.deepEqual([...(html + kod + sidkod).matchAll(/https:\/\/[^'"\s;]*firebasedatabase\.app[^'"\s;]*/g)].map(m => m[0]).sort(),
    ['https://*.firebasedatabase.app', 'https://snoprognos-default-rtdb.europe-west1.firebasedatabase.app/publikt.json']);
  // Exempeldata syns bara med ?demo, och då läses inte databasen.
  assert.match(html, /<span class="proto" id="exempel" hidden>Exempeldata<\/span>/);
  assert.match(html, /<section class="prov" id="prov" hidden>/);
  assert.match(html, /Pistmaskinen, spårningen och snötemperaturen här är påhittade/);
  assert.match(sidkod, /const DEMO=new URLSearchParams\(location\.search\)\.has\('demo'\);/);
  assert.match(sidkod, /function pubLyssna\(\)\{\n  if\(DEMO\|\|strom\|\|document\.hidden\)return;/);
  assert.match(sidkod, /function maskinNu\(nu\)\{\n  if\(!DEMO\)return maskinUr\(pub&&pub\.maskin\);/);
  assert.match(sidkod, /if\(DEMO\)\{\$\('exempel'\)\.hidden=false; \$\('prov'\)\.hidden=false;/);
  // Rutorna: märket "påhittat" bara i exempelläget, och "Okänt" när databasen inte gått att läsa.
  assert.match(sidkod, /const R=\[\['Senast spårat',U\?senastRuta\(U\.sparat,nu\):ok,DEMO\],\['Väder nu',vr,VK\.ex\],\['Snötemperatur',U\?snotempRuta\(U\.sno,nu\):ok,DEMO\]\];/);
  // Pistningen redovisas inte för gästerna (Kristian, 1 december): bara spårningen.
  assert.doesNotMatch(html + sidkod, /pistat|pistning|'pista'/i);
  // Riktiga och påhittade uppgifter går samma väg, och utan läst databas är de okända.
  assert.match(sidkod, /const kalla=\(\)=>DEMO\?demoPub\(\):pub;/);
  assert.match(sidkod, /function uppgifter\(nu\)\{\n  const K=kalla\(\); if\(!K\)return null;/);
  assert.match(sidkod, /sparat=K\?sparatUr\(K\.strack,Date\.now\(\)\):null;/);
  assert.match(sidkod, /K=kand\(\), L=lageNu\(nu\), T=lageText\(L,mk,V,K,sparat\)/);
  // Det spårade ritas för sig, över anläggningen, och åkaren visas bara när hela varvet är spårat.
  assert.match(sidkod, /for\(const n of \['hela','genvag','aktiv','sparat'\]\)karta\.addSource/);
  assert.match(sidkod, /\n  karta\.getSource\('sparat'\)\.setData\(\{type:'Feature',properties:\{\},geometry:\{type:'MultiLineString',coordinates:bitar\.map/);
  assert.match(sidkod, /else if\(L\.akare&&kand\(\)===true&&sparat&&sparat\.hela&&!STILLA\)\{/);
  assert.match(sidkod, /if\(sparat\)for\(const \[a,b\] of sparatIProfil\(V,sparat\.S\)\)/);
  assert.match(html, /<i class="ja"><\/i>Spårat<\/span><span><i class="nej"><\/i>Hela anläggningen, inte spårat nu/);
  // Kartan passas in efter spåret också när rutan ändrar storlek, men aldrig efter att besökaren själv flyttat den.
  assert.match(sidkod, /karta\.on\(h,e=>\{if\(e\.originalEvent\)kartRord=true;\}\);\n  karta\.on\('resize',\(\)=>\{if\(!kartRord\)karta\.fitBounds\(granser\(\),\{padding:KARTKANT,duration:0\}\);\}\);/);
  assert.equal((sidkod.match(/kartRord=true/g) || []).length, 3, 'egna drag, ett valt ställe och genvägen räknas som att besökaren flyttat kartan');
  // Tappas kontakten sägs det, i stället för att det gamla står kvar som om inget hänt.
  assert.match(sidkod, /function pubTappad\(\)\{ kontakt='nej'; ritaRutor\(\); ritaLage\(true\); \}/);
  assert.match(sidkod, /Det som står om pistmaskinen, spårningen och snötemperaturen kan vara gammalt\./);
  // Alla lägen är utpekade eller bekräftade av Kristian (Råda Vy sist, 1 december), så inget är märkt som gissat.
  const s = sida(), P = s.varde('PLATSER');
  assert.deepEqual(P.filter(p => p.osaker).map(p => p.id), [], 'inget läge är en gissning');
  assert.match(sidkod, /p\.osaker\?' Ungefärligt läge\.'/, 'märkningen finns kvar för nya platser');
  assert.equal(s.kor('!!GENVAG.osaker'), false);
});

/* ---------- vad som är spårat, mot hela anläggningen ---------- */

test('spårat: bara den senaste omgången räknas, i högst sju dygn, och sidan vet hur många meter det är', () => {
  const s = sida(), H = 3600000, D = 24 * H, nu = vinter(12, 0), antal = s.kor('ANTAL_SEG'), L = s.kor('SPAR_L');
  const ur = strack => s.varde(`(()=>{const r=sparatUr(${JSON.stringify(strack)},${nu});return {m:r.m,t:r.t,hela:r.hela,ja:r.S.map((x,i)=>x?i:-1).filter(i=>i>=0),antal:r.S.length};})()`);
  // Hundra sträckor spårade i morse: en kilometer av varvet.
  const del = Object.fromEntries(Array.from({ length: 100 }, (_, i) => [45 + i, { spara: nu - 5 * H + i * 1000 }]));
  const r = ur(del);
  assert.deepEqual([r.m, r.hela, r.antal, r.ja.length, r.ja[0], r.ja[99]], [1000, false, antal, 100, 45, 144]);
  assert.equal(r.t, nu - 5 * H + 99000, 'den senaste tiden');
  // Hela varvet: den sista sträckan är kortare, så meterna blir spårets längd och inte ett jämnt tiotal.
  const alla = Object.fromEntries(Array.from({ length: antal }, (_, i) => [i, { spara: nu - H }]));
  assert.ok(Math.abs(ur(alla).m - L) < 1e-6 && ur(alla).hela);
  // Sju dygn gäller en spårning. Sedan vet sidan inte längre, och sträckan faller bort.
  assert.equal(ur({ 5: { spara: nu - 7 * D + 60000 } }).m, 10);
  assert.equal(ur({ 5: { spara: nu - 7 * D - 60000 } }).m, 0);
  // Pistat är inte spårat. En tid i framtiden, en sträcka som inte finns eller skräp räknas inte.
  assert.deepEqual(ur({ 5: { pista: nu - H }, 6: { spara: nu + H }, [antal]: { spara: nu }, x: { spara: nu }, 7: { spara: 'nyss' }, 8: null }).ja, []);
  assert.deepEqual(ur({ 5: { spara: nu + 60000 } }).ja, [5], 'besökarens klocka får gå en minut efter');
  for (const tom of [null, {}, 'x']) assert.deepEqual([ur(tom).m, ur(tom).t, ur(tom).hela], [0, null, false]);
  /* Bara den senaste omgången (16 december, Kristian: varvet spåras alltid
     helt, så det som inte kördes i det senaste passet är inte spårat).
     11 december spårades hela varvet, 15 december bara brunn 4-7: förut
     stod hela varvet som spårat i sju dygn. */
  const gammal = Object.fromEntries(Array.from({ length: antal }, (_, i) => [i, { spara: nu - 4 * D }]));
  const ny = Object.assign({}, gammal, Object.fromEntries(Array.from({ length: 50 }, (_, i) => [45 + i, { spara: nu - 15 * H + i * 6000 }])));
  const r2 = ur(ny);
  assert.deepEqual([r2.m, r2.hela, r2.ja[0], r2.ja.length], [500, false, 45, 50], 'det äldre varvet är inte spårat längre');
  assert.equal(r2.t, nu - 15 * H + 49 * 6000);
  // En omgång är sex timmar före den senaste sträckan, som "Senast spårat": ett pass i två delar räknas helt.
  const tva = Object.assign({}, ny, { 5: { spara: nu - 15 * H - 5 * H } });
  assert.deepEqual(ur(tva).ja.length, 51);
  assert.deepEqual(ur(Object.assign({}, ny, { 5: { spara: nu - 15 * H - 7 * H } })).ja.length, 50);
  // Samma antal som "Senast spårat" säger (senastUr), så att raden överst och rutan inte går isär.
  for (const x of [ny, tva, del, alla]) assert.equal(ur(x).ja.length, s.varde(`senastUr(${JSON.stringify(x)},'spara',${nu})`).n);
  // Pistat räknas inte: en pistning efter spårningen gör inte det spårade ospårat.
  assert.equal(ur(Object.assign({}, ny, { 200: { spara: nu - 4 * D, pista: nu - H } })).ja.length, 50);
  // Nästan hela varvet räknas som hela, men inte två tredjedelar.
  const utan = n => Object.fromEntries(Array.from({ length: antal - n }, (_, i) => [i, { spara: nu - H }]));
  assert.deepEqual([ur(utan(5)).hela, ur(utan(80)).hela], [true, false]);
});

test('spårat: bitarna ritas längs spårlinjen, och remsan under profilen följer varvet', () => {
  const s = sida(), antal = s.kor('ANTAL_SEG'), L = s.kor('SPAR_L');
  const S = ja => `(()=>{const S=new Array(ANTAL_SEG).fill(false);for(const i of ${JSON.stringify(ja)})S[i]=true;return S;})()`;
  const span = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  // Två skilda bitar, och den sista sträckan slutar där spåret slutar.
  assert.deepEqual(s.varde(`sparatBitar(${S([...span(45, 60), ...span(100, 101), antal - 1])})`), [[450, 610], [1000, 1020], [(antal - 1) * 10, L]]);
  assert.deepEqual(s.varde(`sparatBitar(${S([])})`), []);
  assert.deepEqual(s.varde(`sparatBitar(${S(span(0, antal - 1))})`), [[0, L]]);
  // En bit som linje: börjar och slutar på spårlinjen, och är lika lång som sträckan.
  const linje = s.varde('linjeMellan(450,610)'), xy = linje.map(([la, lo]) => s.varde(`tillXY(${la},${lo})`));
  let langd = 0; for (let i = 1; i < xy.length; i++) langd += Math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]);
  assert.ok(Math.abs(langd - 160) < 0.5, 'biten är ' + langd + ' m');
  const [a, b] = [s.varde('vidS(450)'), s.varde('vidS(610)')];
  assert.ok(Math.hypot(xy[0][0] - a[0], xy[0][1] - a[1]) < 1e-6 && Math.hypot(xy[xy.length - 1][0] - b[0], xy[xy.length - 1][1] - b[1]) < 1e-6);
  assert.ok(s.varde(`linjeMellan(${(antal - 1) * 10},${L})`).length >= 2, 'den sista biten går att rita');
  // Remsan under profilen: samma meter som bitarna, räknat från starten.
  const s0 = s.kor('varv(false).s0'), seg0 = Math.floor(s0 / 10);
  const fram = s.varde(`sparatIProfil(varv(false),${S(span(seg0 + 10, seg0 + 29))})`);
  assert.equal(fram.length, 1);
  const [d0, d1] = fram[0], start = (seg0 + 10) * 10 - s0, slut = (seg0 + 30) * 10 - s0;
  assert.ok(Math.abs(d0 - start) <= 5 && Math.abs(d1 - slut) <= 5, `remsan ${d0}–${d1}, sträckorna ${start}–${slut}`);
  assert.deepEqual(s.varde(`sparatIProfil(varv(false),${S([])})`), []);
  const hela = s.varde(`sparatIProfil(varv(false),${S(span(0, antal - 1))})`);
  assert.ok(hela.length === 1 && hela[0][0] === 0 && Math.abs(hela[0][1] - L) < 1e-6, JSON.stringify(hela));
  // Med genvägen: genvägen själv hör inte till någon sträcka och blir en lucka, också när allt är spårat.
  const gen = s.varde(`(()=>{const V=varv(true);return {r:sparatIProfil(V,${S(span(0, antal - 1))}),dA:V.gv.dA,len:V.gv.len,L:V.langd};})()`);
  assert.equal(gen.r.length, 2);
  assert.ok(Math.abs(gen.r[0][1] - gen.dA) < 1e-6 && Math.abs(gen.r[1][0] - (gen.dA + gen.len)) < 1e-6 && Math.abs(gen.r[1][1] - gen.L) < 1e-6, JSON.stringify(gen));
});

test('läget säger hur mycket som är spårat, och att inget är öppet när inget är spårat', () => {
  const s = sida(), dag = vinter(12, 0), natt = vinter(23, 0), L = s.kor('SPAR_L');
  const text = (nu, sp, kand = true, m = 'null') => s.varde(`lageText(lage(${nu},${m}),${m},varv(false),${kand},${JSON.stringify(sp)})`);
  // Före premiären: ingenting spårat. Då är det inte öppet, vad klockan än är.
  for (const nu of [dag, natt]) {
    const t = text(nu, { m: 0, hela: false });
    assert.deepEqual([t.klass, t.rubrik], ['inget', 'Inget är spårat just nu']);
    assert.doesNotMatch(t.rubrik + t.text, /Öppet till|illustration|06–22/);
  }
  // En kilometer spårad: sidan säger hur mycket, och åkaren, som följer hela varvet, nämns inte.
  const del = text(dag, { m: 1000, hela: false });
  assert.equal(del.klass, 'oppet'); assert.equal(del.rubrik, 'Öppet till 22');
  assert.equal(del.text, '1,0 av 2,3 km är spårat. Ingen pistmaskin syns ute.');
  // Hela varvet spårat.
  assert.equal(text(dag, { m: L, hela: true }).text, 'Hela varvet är spårat. Ingen pistmaskin syns ute. Åkaren på kartan är en illustration som följer varvet.');
  assert.equal(text(natt, { m: 1000, hela: false }).text, '1,0 av 2,3 km är spårat.');   // tiderna står på raden Ordinarie öppettider
  // Har databasen inte gått att läsa påstår sidan ingenting om spårningen, varken att det finns spår eller att det saknas.
  for (const sp of [null, { m: 0, hela: false }]) {
    const okant = text(dag, sp, false);
    assert.equal(okant.text, 'Om spåret är öppet och om pistmaskinen är ute går inte att se just nu. Sidan försöker igen.'); assert.equal(okant.klass, 'okant');
  }
  // Maskinen är ute och drar de första spåren: det går före "inget är spårat".
  const forsta = text(dag, { m: 0, hela: false }, true, `{s:900,t:${dag},uppdrag:'spara'}`);
  assert.equal(forsta.klass, 'kor'); assert.match(forsta.rubrik, /ute och drar spår/);
});

/* ---------- anslagstavlan ---------- */

test('anslagstavlan: bara det som gäller just nu visas, och alltid som text', () => {
  const s = sida(), H = 3600000, nu = vinter(12, 0);
  const ur = a => s.varde(`anslagUr(${JSON.stringify(a)},${nu})`);
  const db = { a2: { text: 'Kaffe och lussekatt i värmestugan 18–20.', fran: nu - H, till: nu + 2 * H, t: 1 }, a1: { text: '  Premiär på torsdag.\nSpåret är öppet 06–22.  ', fran: nu - 2 * H, till: nu + H, t: 1 },
    a3: { text: 'Kommer i morgon', fran: nu + H, till: nu + 2 * H }, a4: { text: 'Redan nedtaget', fran: nu - 3 * H, till: nu - H }, a5: { text: '   ', fran: nu - H, till: nu + H },
    a6: { text: 5, fran: nu - H, till: nu + H }, a7: { text: 'Utan sluttid', fran: nu - H }, 'a b': { text: 'Fel nyckel', fran: nu - H, till: nu + H }, a8: null, a9: 'text' };
  assert.deepEqual(ur(db), [{ id: 'a1', text: 'Premiär på torsdag.\nSpåret är öppet 06–22.', fran: nu - 2 * H, till: nu + H }, { id: 'a2', text: 'Kaffe och lussekatt i värmestugan 18–20.', fran: nu - H, till: nu + 2 * H }], 'det som sattes upp först står överst');
  // På minuten: det visas från och med starttiden, och är borta på sluttiden.
  assert.equal(ur({ a: { text: 'x', fran: nu, till: nu + 1 } }).length, 1);
  assert.equal(ur({ a: { text: 'x', fran: nu - H, till: nu } }).length, 0);
  assert.equal(ur({ a: { text: 'x', fran: nu + 1, till: nu + H } }).length, 0);
  // Ett för långt meddelande kortas, och högst fem visas.
  assert.equal(ur({ a: { text: 'x'.repeat(300), fran: nu - H, till: nu + H } })[0].text.length, 240);
  assert.equal(ur(Object.fromEntries(Array.from({ length: 8 }, (_, i) => ['a' + i, { text: 'nr ' + i, fran: nu - H + i, till: nu + H }]))).length, 5);
  for (const tom of [null, {}, 'x', 5]) assert.deepEqual(ur(tom), []);
  // Kod i ett meddelande förblir text: räkningen rör den inte, och sidan sätter den som text.
  assert.equal(ur({ a: { text: '<img src=x onerror=alert(1)>', fran: nu - H, till: nu + H } })[0].text, '<img src=x onerror=alert(1)>');
  assert.match(sidkod, /for\(const a of A\)\{const p=document\.createElement\('p'\); p\.textContent=a\.text; el\.append\(p\);\}/);
  assert.doesNotMatch(sidkod, /innerHTML[^\n]*\ba\.text/);
  // Tavlan är gömd när den är tom, och läses samma väg som resten: okänt när databasen inte gått att läsa.
  assert.match(html, /<section class="lage" id="lage" aria-live="polite"><\/section>\s*<section class="anslag" id="anslag" aria-label="Meddelanden från snögruppen" hidden><\/section>/);   // läget står först sedan 13 december
  assert.match(sidkod, /const K=kalla\(\), A=K\?anslagUr\(K\.anslag,Date\.now\(\)\):\[\], nyckel=JSON\.stringify\(A\);/);
  assert.match(sidkod, /el\.replaceChildren\(\); el\.hidden=!A\.length;/);
  assert.match(sidkod, /sparatUppdatera\(\); ritaAnslag\(\);/, 'tavlan ritas om med rutorna, så att ett meddelande tas ned när tiden gått ut');
});

/* ---------- besöksräkningen ---------- */

// Anmälan i sida.js, körd för sig med en låtsaswebbläsare.
const BESOKSBIT = /\/\* BESOK-START[\s\S]*?BESOK-SLUT \*\//.exec(sidkod)[0];
function besokSida({ demo = false, vard = 'skidspar.pettersson.app', protokoll = 'https:', referrer = '', gomd = false, robot = false, sok = '', ankare = '', lage = null, historik = true, svar = () => Promise.resolve({ ok: true }) } = {}) {
  let t = Date.UTC(2026, 11, 9, 8, 0, 0);
  const skickat = [], lyssnare = {}, ror = [], adresser = [];
  const fälla = namn => new Proxy({}, { get: (_, k) => { ror.push(namn + '.' + String(k)); return () => null; }, set: (_, k) => { ror.push(namn + '.' + String(k)); return true; } });
  const ctx = {
    DEMO: demo, URL, JSON, String,
    Date: class extends Date { static now() { return t; } },
    location: { hostname: vard, protocol: protokoll, search: sok, pathname: '/', hash: ankare },
    // Historiken: bara replaceState finns. Ett pushState, eller ett byte av sida, fäller provet.
    history: historik ? { state: lage, replaceState: (s, _, adr) => { adresser.push([s, adr]); } } : undefined,
    navigator: { webdriver: robot },
    document: { hidden: gomd, referrer, addEventListener: (n, f) => { lyssnare[n] = f; }, get cookie() { ror.push('cookie'); return ''; }, set cookie(v) { ror.push('cookie'); } },
    localStorage: fälla('localStorage'), sessionStorage: fälla('sessionStorage'), indexedDB: fälla('indexedDB'),
    fetch: (adress, val) => { skickat.push([adress, val]); return svar(); }
  };
  vm.createContext(ctx);
  vm.runInContext(BESOKSBIT, ctx, { filename: 'publik/sida.js (besöksräkningen)' });
  return { ctx, skickat, lyssnare, ror, adresser, fram: min => { t += min * 60000; }, kroppar: () => skickat.map(s => JSON.parse(s[1].body)) };
}

test('besök: spårkartan anmäler ett besök när den öppnas, högst en gång per halvtimme, utan att spara något', () => {
  const s = besokSida({ referrer: 'https://m.facebook.com/story.php?id=123&ref=HEMLIGT' });
  assert.equal(s.skickat.length, 1);
  const [adress, val] = s.skickat[0];
  assert.equal(adress, '/api/hej');
  assert.deepEqual(JSON.parse(JSON.stringify({ method: val.method, credentials: val.credentials, keepalive: val.keepalive, cache: val.cache, headers: val.headers })),
    { method: 'POST', credentials: 'omit', keepalive: true, cache: 'no-store', headers: { 'Content-Type': 'text/plain' } });
  // Bara att det är spårkartan och webbplatsens namn, aldrig hela adressen.
  assert.deepEqual(s.kroppar(), [{ y: 'karta', d: 'karta', r: 'm.facebook.com', a: 0 }]);
  assert.doesNotMatch(val.body, /story|HEMLIGT|https/);
  // Sidan kommer fram på skärmen igen: inget inom halvtimmen, sedan en anmälan utan källa.
  s.lyssnare.visibilitychange(); s.fram(29); s.lyssnare.visibilitychange();
  assert.equal(s.skickat.length, 1);
  s.fram(2); s.ctx.document.hidden = true; s.lyssnare.visibilitychange();
  assert.equal(s.skickat.length, 1, 'när sidan göms anmäls inget');
  s.ctx.document.hidden = false; s.lyssnare.visibilitychange();
  assert.deepEqual(s.kroppar()[1], { y: 'karta', d: 'karta', r: '', a: 1 });
  // Varken telefonens lagring eller kakor har rörts.
  assert.deepEqual(s.ror, []);
  assert.doesNotMatch(BESOKSBIT.replace(/\/\*[\s\S]*?\*\//, ''), /localStorage|sessionStorage|indexedDB|cookie|sendBeacon/);
  // Öppnas sidan i bakgrunden anmäls besöket när den kommer fram, med källan kvar.
  const bak = besokSida({ gomd: true, referrer: 'https://www.lidkoping.se/idrott' });
  assert.equal(bak.skickat.length, 0);
  bak.ctx.document.hidden = false; bak.lyssnare.visibilitychange();
  assert.deepEqual(bak.kroppar(), [{ y: 'karta', d: 'karta', r: 'www.lidkoping.se', a: 0 }]);
});

test('besök: länken som slutar på ?fb märker det första besöket, och märkningen tas bort ur adressen', () => {
  // Klubbens länk på Facebook: ordet följer med den första anmälan, också när webbläsaren inte säger var besöket kom ifrån.
  const s = besokSida({ sok: '?fb' });
  assert.deepEqual(s.kroppar(), [{ y: 'karta', d: 'karta', r: '', a: 0, k: 'fb' }]);
  assert.deepEqual(s.adresser, [[null, '/']], 'adressen är sidans egen igen, utan ?fb');
  // Nästa gång sidan tas fram är det en sida som redan var öppen: ingen märkning.
  s.fram(31); s.lyssnare.visibilitychange();
  assert.deepEqual(s.kroppar()[1], { y: 'karta', d: 'karta', r: '', a: 1 });
  assert.deepEqual(s.ror, [], 'ingenting sparas i telefonen för märkningens skull');
  // Facebook lägger till sitt eget id efter länken. Det läses inte, skickas inte och lämnas som det står.
  const f = besokSida({ sok: '?fb&fbclid=HEMLIGT', referrer: 'https://l.facebook.com/l.php?u=x', ankare: '#profil', lage: { prognos: 1 } });
  assert.deepEqual(f.kroppar(), [{ y: 'karta', d: 'karta', r: 'l.facebook.com', a: 0, k: 'fb' }]);
  assert.doesNotMatch(f.skickat[0][1].body, /HEMLIGT|fbclid/);
  assert.deepEqual(f.adresser, [[{ prognos: 1 }, '/?fbclid=HEMLIGT#profil']], 'resten av adressen och historikens läge står kvar');
  // Var ordet än står, och också som fb=1. Annat som börjar likadant är ingen märkning.
  for (const sok of ['?fb=1', '?x=1&fb', '?demo&fb&y=2']) assert.equal(besokSida({ sok }).kroppar()[0].k, 'fb', sok);
  assert.deepEqual(besokSida({ sok: '?demo&fb&y=2' }).adresser, [[null, '/?demo&y=2']]);
  for (const sok of ['', '?', '?fbclid=abc', '?FB', '?fbx', '?x=fb', '?demo']) {
    const u = besokSida({ sok });
    assert.deepEqual(u.kroppar(), [{ y: 'karta', d: 'karta', r: '', a: 0 }], sok);
    assert.deepEqual(u.adresser, [], sok + ': adressen rörs inte utan märkning');
  }
  // Öppnas sidan i bakgrunden följer märkningen med när den kommer fram.
  const bak = besokSida({ sok: '?fb', gomd: true });
  assert.equal(bak.skickat.length, 0);
  bak.ctx.document.hidden = false; bak.lyssnare.visibilitychange();
  assert.deepEqual(bak.kroppar(), [{ y: 'karta', d: 'karta', r: '', a: 0, k: 'fb' }]);
  // I ?demo anmäls inget, märkt eller inte. Utan historik (en gammal webbläsare) anmäls besöket ändå.
  assert.equal(besokSida({ sok: '?demo&fb', demo: true }).skickat.length, 0);
  assert.deepEqual(besokSida({ sok: '?fb', historik: false }).kroppar(), [{ y: 'karta', d: 'karta', r: '', a: 0, k: 'fb' }]);
  // Ordet är samma som i länken Snökoll delar, och det enda sidan gör med historiken här är att byta ut adressen.
  assert.match(las('app/index.html'), /const DELA_LANK='https:\/\/skidspar\.pettersson\.app\/\?fb'/);
  assert.deepEqual(BESOKSBIT.match(/history\.\w+/g), ['history.replaceState', 'history.state']);
  assert.doesNotMatch(BESOKSBIT, /location\.(href|assign|replace|reload)|pushState/);
});

test('besök: spårkartan anmäler inget i ?demo, på datorn, på en förhandskanal eller när en robot styr', () => {
  const inget = (namn, val) => { const s = besokSida(val); s.lyssnare.visibilitychange(); assert.equal(s.skickat.length, 0, namn); };
  inget('?demo', { demo: true });
  inget('localhost', { vard: 'localhost' });
  inget('http', { protokoll: 'http:' });
  inget('en nätadress med siffror', { vard: '127.0.0.1' });
  inget('förhandskanalen', { vard: 'skidspar-lidkoping--prov-1a2b3c.web.app' });
  inget('en robot', { robot: true });
  // Motprov: båda de riktiga adresserna anmäler.
  for (const vard of ['skidspar.pettersson.app', 'skidspar-lidkoping.web.app']) assert.equal(besokSida({ vard }).skickat.length, 1, vard);
  // ?demo i sidan är samma DEMO som resten av sidan använder.
  assert.match(sidkod, /const DEMO=new URLSearchParams\(location\.search\)\.has\('demo'\)/);
});

test('besök: går anmälan inte fram märks ingenting på spårkartan', async () => {
  const ohanterat = [], fanga = e => ohanterat.push(e);
  process.on('unhandledRejection', fanga);
  for (const svar of [() => Promise.reject(new Error('nätet nere')), () => { throw new Error('fetch finns inte'); }, () => Promise.resolve({ ok: false, status: 500 })]) {
    const s = besokSida({ svar });
    assert.equal(s.skickat.length, 1);
    // Inget nytt försök förrän nästa halvtimme.
    s.lyssnare.visibilitychange();
    assert.equal(s.skickat.length, 1);
  }
  // En källa som inte är en adress ger ingen källa.
  assert.deepEqual(besokSida({ referrer: 'inte en adress' }).kroppar(), [{ y: 'karta', d: 'karta', r: '', a: 0 }]);
  await new Promise(r => setTimeout(r, 20));
  process.off('unhandledRejection', fanga);
  assert.deepEqual(ohanterat, [], 'inget löfte lämnas ohanterat');
  // Anmälan står sist i filen, efter att sidan ritats, och svaret väntas aldrig in.
  assert.ok(sidkod.trimEnd().endsWith('/* BESOK-SLUT */'));
  assert.doesNotMatch(BESOKSBIT, /await|\.then\(/);
});

test('besök: spårkartan och appen har samma spärrar, och sidfoten säger att besöken räknas', () => {
  const app = las('app/index.html');
  const sparr = k => /if\(DEMO\|\|document\.hidden[\s\S]*?return;/.exec(k)[0].replace(/\s+/g, ' ');
  assert.equal(sparr(BESOKSBIT), sparr(/const BESOK_PAUS=[\s\S]*?document\.addEventListener\('visibilitychange',besokAnmal\);/.exec(app)[0]));
  assert.match(sidkod, /Sidan har inga kakor\. Besöken räknas, utan att något sparas i din telefon och utan att något lämnas till någon annan\. /);
  // Sidans regler (CSP) släpper bara igenom anrop till sidan själv och de kända tjänsterna: adressen är sidans egen.
  assert.match(BESOKSBIT, /fetch\('\/api\/hej',/);
  assert.doesNotMatch(BESOKSBIT, /https?:\/\//);
});

/* ---------- öppettider och stängningar (13 december) ----------
   Raden överst kommer ur räkningen i oppet.js, samma som administratören ser
   i Snökoll. Här provas det rakna.js gör med den: ordningen mellan
   stängningen, maskinen och "Inget är spårat", vad som står när den publika
   delen inte gått att läsa, rutan Öppet och åkaren. */
const DYGN_MS = 86400000;
// En stängning i databasens form. Tiderna är svensk vintertid samma dag som vinter().
const stangning = (x = {}) => ({ orsak: 'sno', omf: 'hela', fran: vinter(8, 0), till: vinter(8, 0) + 3 * DYGN_MS - 2 * 3600000, t: 1, ...x });
const lagetMed = (s, oppet, nu, { m = 'null', kand = 'true', sp = '{"m":2300,"hela":true}' } = {}) =>
  s.varde(`(()=>{const O=oppetUr(${JSON.stringify(oppet)}), m=${m}, L=lage(${nu},m,O);return {L, T:lageText(L,m,varv(false),${kand},${sp}), ruta:oppetRuta(L,${kand})};})()`);

test('öppettider: en stängning av hela spåret står först, före maskinen och före "Inget är spårat"', () => {
  const s = sida(), nu = vinter(12, 0);
  const O = { stangning: { a: stangning({ rad: 'Parkeringen är öppen som vanligt.' }) } };
  const st = lagetMed(s, O, nu);
  assert.deepEqual([st.T.klass, st.T.rubrik, st.T.text], ['stangt', 'Stängt – öppnar söndag 06', 'Snöproduktion pågår.']);
  assert.deepEqual(st.T.rader, [{ t: 'Parkeringen är öppen som vanligt.', egen: true }], 'den egna raden, och inget om åkaren eller spårningen');
  assert.equal(st.T.ord, 'Ordinarie öppettider 06–22, alla dagar.');
  assert.deepEqual([st.L.oppet, st.L.akare, st.ruta], [false, false, 'Stängt'], 'åkaren visas inte och rutan Öppet säger Stängt');
  // Inget är spårat: stängningen står först, och det andra efter (Kristian, 13 december).
  const inget = lagetMed(s, O, nu, { sp: '{"m":0,"hela":false}' });
  assert.equal(inget.T.rubrik, 'Stängt – öppnar söndag 06');
  assert.deepEqual(inget.T.rader.map(r => r.t), ['Parkeringen är öppen som vanligt.', 'Inget är spårat just nu.']);
  // Maskinen är ute under stängningen: stängningen är rubriken, och maskinen nämns på en rad.
  const ute = lagetMed(s, O, nu, { m: `{s:900,t:${nu},uppdrag:'pista'}` });
  assert.deepEqual([ute.T.klass, ute.T.rubrik], ['stangt', 'Stängt – öppnar söndag 06']);
  assert.deepEqual(ute.T.rader.map(r => r.t), ['Parkeringen är öppen som vanligt.', 'Pistmaskinen är ute och pistar.']);
  assert.doesNotMatch(JSON.stringify(ute.T), /Ge den plats/, 'ingen åker när spåret är stängt');
  const nyss = lagetMed(s, O, nu, { m: `{s:900,t:${nu - 5 * 60000},uppdrag:'pista'}` });
  assert.match(nyss.T.rader.at(-1).t, /^Pistmaskinen sågs senast 11\.55\.$/);
  // Utan öppningstid, och säsongens slut: ingen tid lovas, och efter säsongen visas inte de ordinarie tiderna.
  const tills = lagetMed(s, { stangning: { a: stangning({ orsak: 'brist', till: null }) } }, nu);
  assert.deepEqual([tills.T.klass, tills.T.rubrik, tills.T.text], ['stangt', 'Stängt tills vidare', 'Det är för lite snö i spåret. Vi säger till här när spåret öppnar igen.']);
  const slut = lagetMed(s, { stangning: { a: stangning({ orsak: 'sasong', till: null }) } }, nu, { sp: '{"m":0,"hela":false}' });
  assert.deepEqual([slut.T.klass, slut.T.rubrik, slut.T.ord, slut.ruta], ['sasong', 'Stängt för säsongen', '', 'Stängt']);
  assert.deepEqual(slut.T.rader.map(r => r.t), ['Inget är spårat just nu.']);
  // På natten under en stängning är det stängningen som gäller, inte "Stängt för natten".
  assert.equal(lagetMed(s, O, vinter(23, 30)).T.rubrik, 'Stängt – öppnar söndag 06');
  // När stängningen har gått ut är allt som vanligt igen, av sig självt.
  const efter = lagetMed(s, O, nu + 3 * DYGN_MS);
  assert.deepEqual([efter.T.klass, efter.T.rubrik, efter.ruta, efter.L.akare], ['oppet', 'Öppet till 22', '06–22', true]);
});

test('öppettider: spåret stänger i dag eller delar är stängda, och då går maskinen fortfarande först', () => {
  const s = sida(), nu = vinter(12, 0);
  const kvall = { stangning: { a: stangning({ fran: vinter(20, 0) }) } };
  const snart = lagetMed(s, kvall, nu, { sp: '{"m":1000,"hela":false}' });
  assert.deepEqual([snart.T.klass, snart.T.rubrik, snart.T.text], ['snart', 'Stänger 20 i kväll – snöproduktion', 'Öppnar igen söndag 06:00.']);
  assert.deepEqual(snart.T.rader.map(r => r.t), ['1,0 av 2,3 km är spårat. Ingen pistmaskin syns ute.']);
  assert.deepEqual([snart.L.oppet, snart.ruta], [true, '06–22'], 'spåret är öppet tills stängningen börjar');
  // Sista timmen räknas minuterna ned.
  assert.match(lagetMed(s, kvall, vinter(19, 15)).T.text, /^45 minuter kvar\. Öppnar igen söndag 06:00\.$/);
  // Maskinen ute: den är rubriken (ge den plats), och stängningen står på raden under.
  const ute = lagetMed(s, kvall, nu, { m: `{s:900,t:${nu},uppdrag:'spara'}` });
  assert.deepEqual([ute.T.klass, ute.T.rubrik], ['kor', 'Pistmaskinen är ute och drar spår']);
  assert.deepEqual(ute.T.rader.map(r => r.t), ['Stänger 20 i kväll – snöproduktion. Öppnar igen söndag 06:00.']);
  // Inget spårat: som förut, med stängningen som kommer under.
  const inget = lagetMed(s, kvall, nu, { sp: '{"m":0,"hela":false}' });
  assert.deepEqual([inget.T.klass, inget.T.rubrik, inget.T.rader.map(r => r.t)], ['inget', 'Inget är spårat just nu', ['Stänger 20 i kväll – snöproduktion. Öppnar igen söndag 06:00.']]);
  // Delar av spåret stängda: spåret står som öppet, åkaren går, och raden säger att det inte är hela.
  const D = { stangning: { a: stangning({ orsak: 'even', omf: 'delar', fran: vinter(10, 0), till: vinter(14, 0), rad: 'Följ skyltarna vid starten.' }) } };
  const delar = lagetMed(s, D, nu);
  assert.deepEqual([delar.T.klass, delar.T.rubrik, delar.T.text], ['delvis', 'Delvis öppet till 22', 'Delar av spåret stängda för ett evenemang. Hela spåret öppet igen torsdag 14:00.']);
  assert.deepEqual(delar.T.rader, [{ t: 'Följ skyltarna vid starten.', egen: true }, { t: 'Hela varvet är spårat. Ingen pistmaskin syns ute. Åkaren på kartan är en illustration som följer varvet.' }]);
  assert.deepEqual([delar.L.oppet, delar.L.akare, delar.ruta], [true, true, '06–22']);
  const delarUte = lagetMed(s, D, nu, { m: `{s:900,t:${nu},uppdrag:'spara'}` });
  assert.deepEqual(delarUte.T.rader.map(r => r.t), ['Delvis öppet till 22. Delar av spåret stängda för ett evenemang. Hela spåret öppet igen torsdag 14:00.', 'Följ skyltarna vid starten.']);
  // En stängning längre fram förvarnas under raden, upp till sju dygn i förväg, men inte tidigare.
  const sen = d => ({ stangning: { a: stangning({ fran: vinter(20, 0) + d * DYGN_MS, till: vinter(6, 0) + (d + 2) * DYGN_MS }) } });
  const varsel = lagetMed(s, sen(3), nu);
  assert.deepEqual([varsel.T.klass, varsel.T.rubrik, varsel.T.text], ['oppet', 'Öppet till 22', 'Stängt för snöproduktion från söndag 20:00. Öppnar tisdag 06:00.']);
  assert.equal(lagetMed(s, sen(8), nu).T.text, 'Hela varvet är spårat. Ingen pistmaskin syns ute. Åkaren på kartan är en illustration som följer varvet.');
  // På natten: "Stängt för natten", med förvarningen under.
  const natt = lagetMed(s, sen(3), vinter(23, 0), { sp: '{"m":1000,"hela":false}' });
  assert.deepEqual([natt.T.klass, natt.T.rubrik, natt.T.text], ['natt', 'Stängt för natten – öppnar 06', 'Stängt för snöproduktion från söndag 20:00. Öppnar tisdag 06:00.']);
  assert.deepEqual(natt.T.rader.map(r => r.t), ['1,0 av 2,3 km är spårat.']);
});

test('öppettider: går den publika delen inte att läsa står det Okänt, aldrig Öppet', () => {
  const s = sida(), dag = vinter(12, 0);
  const O = { stangning: { a: stangning() } };
  for (const oppet of [null, O]) {
    const okant = lagetMed(s, oppet, dag, { kand: 'false' });
    assert.deepEqual([okant.T.klass, okant.T.rubrik, okant.T.ord, okant.ruta], ['okant', 'Okänt just nu', '', 'Okänt']);
    assert.equal(okant.T.text, 'Om spåret är öppet och om pistmaskinen är ute går inte att se just nu. Sidan försöker igen.');
    assert.doesNotMatch(JSON.stringify(okant.T), /Öppet till|Stängt|06–22|spårat|illustration/, 'inget påstås om det sidan inte vet');
    const vantar = lagetMed(s, oppet, dag, { kand: '"vantar"' });
    assert.deepEqual([vantar.T.klass, vantar.T.rubrik, vantar.T.text, vantar.T.rader, vantar.T.ord, vantar.ruta], ['okant', 'Hämtar läget …', '', [], '', '–']);
  }
  // Ett färskt läge för maskinen (högst en minut gammalt) gäller ändå, utan något om öppet och stängt.
  const ute = lagetMed(s, null, dag, { kand: 'false', m: `{s:900,t:${dag},uppdrag:'spara'}` });
  assert.deepEqual([ute.T.klass, ute.T.rader, ute.T.ord], ['kor', [], '']);
  // Sidan: vad som är känt avgörs på ett ställe, och åkaren visas inte när läget är okänt.
  assert.match(sidkod, /const kand=\(\)=>DEMO\|\|\(!!pub&&kontakt==='ja'\)\?true:!pub&&kontakt==='vantar'\?'vantar':false;/);
  assert.match(sidkod, /const oppetL=\(\)=>oppetUr\(DEMO\?demoOppet\(\):pub&&pub\.oppet\);/);
  assert.match(sidkod, /else if\(L\.akare&&kand\(\)===true&&sparat&&sparat\.hela&&!STILLA\)\{/);
  assert.match(html, /\.lage\.okant \.prick\{background:transparent;border:2px dashed var\(--dov2\)\}/, 'okänt ritas streckat, inte grönt');
});

test('öppettider: de ordinarie tiderna kommer ur databasen, med 06–22 som reserv, och trasiga värden blir aldrig en stängning', () => {
  const s = sida(), dag = vinter(12, 0);
  const egna = lagetMed(s, { ord: { fran: 450, till: 1290, t: 1 } }, dag);
  assert.deepEqual([egna.T.rubrik, egna.T.ord, egna.ruta], ['Öppet till 21:30', 'Ordinarie öppettider 07:30–21:30, alla dagar.', '07:30–21:30']);
  assert.equal(lagetMed(s, { ord: { fran: 450, till: 1290 } }, vinter(7, 0)).T.rubrik, 'Stängt för natten – öppnar 07:30');
  assert.equal(s.kor(`oppet(${vinter(7, 29)},oppetUr({ord:{fran:450,till:1290}}))`), false);
  assert.equal(s.kor(`oppet(${vinter(7, 30)},oppetUr({ord:{fran:450,till:1290}}))`), true);
  // Saknas grenen, eller är den trasig, gäller 06–22 och ingenting är stängt.
  for (const trasig of [null, undefined, 'x', 5, [], { ord: 'x', stangning: 'y' }, { ord: { fran: 1290, till: 450 } }, { ord: { fran: '06', till: '22' } },
    { stangning: { a: null, b: 'stängt', c: { orsak: 'sno' }, d: { orsak: 'hittepå', omf: 'hela', fran: 1 }, e: { orsak: 'sno', omf: 'hela', fran: dag - 1000, till: dag - 2000 }, f: { orsak: 'sno', omf: 'hela', fran: 'nu' } } }]) {
    const r = lagetMed(s, trasig, dag);
    assert.deepEqual([r.T.klass, r.T.rubrik, r.ruta, r.L.oppet], ['oppet', 'Öppet till 22', '06–22', true], JSON.stringify(trasig));
  }
  // Nycklar som försöker nå in i språkets egna objekt gör ingenting.
  s.kor(`oppetUr(JSON.parse('{"__proto__":{"stangd":1},"stangning":{"__proto__":{"orsak":"sno","omf":"hela","fran":1}}}'))`);
  assert.equal(s.kor('({}).stangd'), undefined);
  // Den egna raden kortas till 120 tecken och är text, vad som än står i den. Sidan sätter den som text.
  const elak = lagetMed(s, { stangning: { a: stangning({ rad: '<img src=x onerror=alert(1)>' + 'x'.repeat(300) }) } }, dag);
  assert.equal(elak.T.rader[0].t.length, 120); assert.ok(elak.T.rader[0].t.startsWith('<img src=x onerror=alert(1)>'));
  const rita = sidkod.slice(sidkod.indexOf('function ritaLage(tvinga){'), sidkod.indexOf('function loparVisa('));
  assert.match(rita, /const rad=\(t,klass\)=>\{const s=document\.createElement\('span'\); if\(klass\)s\.className=klass; s\.textContent=t; el\.append\(s\);\};/);
  assert.doesNotMatch(rita, /innerHTML|insertAdjacentHTML|outerHTML/, 'raden om läget sätts bara som text');
  // Rutan Öppet skrivs som HTML, men bara med det räkningen ger: siffror, kolon och streck, eller ett fast ord.
  for (const o of [null, { ord: { fran: 450, till: 1290 } }, { stangning: { a: stangning({ rad: '<b>x</b>' }) } }]) for (const k of ['true', 'false', '"vantar"'])
    assert.match(lagetMed(s, o, dag, { kand: k }).ruta, /^([0-9:]+–[0-9:]+|Stängt|Okänt|–)$/);
  assert.match(sidkod, /ruta\('Öppet',sistOppetRuta=oppetRuta\(lageNu\(Date\.now\(\)\),kand\(\)\)\)/);
  // Det fasta talet är borta ur sidan: öppettiden står på ett ställe, i räkningen.
  assert.doesNotMatch(kod + sidkod + las('publik/vader.js') + las('publik/prognos.js'), /\bOPPET\b/);
  assert.doesNotMatch(kod + sidkod, /Öppettid nu|'06–22'|"06–22"/);
});

test('öppettider: raden på sidan är ord för ord den som räkningen ger, och exempelläget har en knapp för varje läge', () => {
  const s = sida();
  // Stund för stund i tio dygn, med två stängningar: rubrik, text och egen rad är räkningens, när inget annat tar rubriken.
  const O = { ord: { fran: 360, till: 1320 }, stangning: {
    a: stangning({ fran: vinter(20, 0) + DYGN_MS, till: vinter(6, 0) + 3 * DYGN_MS, rad: 'Parkeringen är öppen.' }),
    b: stangning({ orsak: 'even', omf: 'delar', fran: vinter(10, 0) + 5 * DYGN_MS, till: vinter(14, 0) + 5 * DYGN_MS }) } };
  s.kor(`var OO=oppetUr(${JSON.stringify(O)})`);
  const klasser = new Set();
  for (let t = vinter(0, 0); t < vinter(0, 0) + 10 * DYGN_MS; t += 37 * 60000) {
    const r = s.varde(`(()=>{const L=lage(${t},null,OO), st=Oppettid.status(OO,${t});return {T:lageText(L,null,varv(false),true,null), st, op:oppet(${t},OO), L};})()`);
    klasser.add(r.st.klass);
    assert.deepEqual([r.T.klass, r.T.rubrik], [r.st.klass, r.st.rubrik], new Date(t).toISOString());
    if (r.st.text) assert.equal(r.T.text, r.st.text);
    if (r.st.rad) assert.ok(r.T.rader.some(x => x.egen && x.t === r.st.rad));
    assert.equal(r.L.oppet, r.op); assert.equal(r.st.oppet, r.op, 'öppet i raden och öppet för åkaren är samma sak');
  }
  assert.deepEqual([...klasser].sort(), ['delvis', 'natt', 'oppet', 'snart', 'stangt']);
  // Exempelläget: knapparna, och att de går samma väg som de riktiga uppgifterna.
  for (const [id, namn] of [['snart', 'Stänger i kväll'], ['stangt', 'Stängt'], ['tills', 'Stängt tills vidare'], ['delvis', 'Delar stängda'], ['sasong', 'Säsongen slut']]) assert.ok(sidkod.includes(`['${id}','${namn}']`), namn);
  assert.match(sidkod, /function lageNu\(nu\)\{ return lage\(nu,maskinNu\(nu\),oppetL\(\),oppetKlocka\(nu\)\); \}/);
  assert.match(sidkod, /if\(!DEMO\|\|prov==='klocka'\|\|prov==='kor'\|\|prov==='nyss'\)return nu;/, 'utanför exempelläget gäller alltid den riktiga klockan');
  // Exemplens stängningar ger de lägen knapparna heter, när klockan låtsas vara tolv.
  const demo = sidkod.slice(sidkod.indexOf('function demoOppet(){'), sidkod.indexOf('// Klockan som raden om öppet'));
  const d = vm.createContext({ Intl, Math }); vm.runInContext(okod, d);
  vm.runInContext('var prov="", provT0=' + vinter(15, 0) + ';' + demo, d);
  const visar = p => { d.prov = p; return JSON.parse(vm.runInContext(`prov=${JSON.stringify(p)}; JSON.stringify(Oppettid.status(Oppettid.ur(demoOppet()),Oppettid.svTid(Oppettid.sv(provT0).dygn,720)))`, d)); };
  assert.deepEqual(['oppet', 'snart', 'stangt', 'tills', 'delvis', 'sasong'].map(p => [visar(p).klass, visar(p).rubrik]),
    [['oppet', 'Öppet till 22'], ['snart', 'Stänger 20 i kväll – snöproduktion'], ['stangt', 'Stängt – öppnar lördag 06'], ['stangt', 'Stängt tills vidare'], ['delvis', 'Delvis öppet till 22'], ['sasong', 'Stängt för säsongen']]);
  // Läget står först på sidan, före meddelandena, och färgerna finns för varje läge.
  assert.ok(html.indexOf('<section class="lage" id="lage"') < html.indexOf('<section class="anslag" id="anslag"'));
  for (const k of ['oppet', 'snart', 'delvis', 'stangt', 'okant', 'kor', 'nyss']) assert.match(html, new RegExp('\\.lage\\.' + k + ' \\.prick\\{'), k);
  assert.match(html, /\.lage>b,\.lage>span\{grid-column:2;min-width:0;overflow-wrap:anywhere\}/, 'långa rader bryts i telefonbredd');
});
