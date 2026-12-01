/* Prov av spårkartan (forslag/sparkarta.html, förslag 5): räkningen i sidans
   första skript, och att höjderna i sidan är de barmarken ger.
   Kör från repots rot: node --test test/sparkarta.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { sparData, sidansData } from './sparkarta-data.mjs';

const rot = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('forslag/sparkarta.html', rot), 'utf8');
const kod = /<script id="rakna">([\s\S]*?)<\/script>/.exec(html)[1];
// Sidans räkning i en egen värld. varde() ger vanliga listor och objekt tillbaka.
function sida() {
  const ctx = { Intl, Math, console }; vm.createContext(ctx); vm.runInContext(kod, ctx);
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
  assert.deepEqual(sidansData(html), sparData(), 'kör: node test/sparkarta-data.mjs --skriv');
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
  assert.deepEqual(lage(0), { maskin: 'kor', oppet: true, akare: false });
  assert.equal(lage(59000).maskin, 'kor');
  assert.equal(lage(61000).maskin, 'nyss');
  assert.equal(lage(61000).akare, false, 'åkaren visas inte när maskinen nyss var ute');
  assert.equal(lage(29 * 60000).maskin, 'nyss');
  assert.equal(lage(31 * 60000).maskin, 'ingen');
  assert.equal(lage(31 * 60000).akare, true);
  // En klocka som går före: några sekunder tolereras, mer än så litar vi inte på.
  assert.equal(lage(-3000).maskin, 'kor');
  assert.equal(lage(-60000).maskin, 'ingen');
  // Inget läge, eller ett trasigt, är ingen maskin.
  assert.equal(s.varde(`lage(${nu},null)`).maskin, 'ingen');
  assert.equal(s.varde(`lage(${nu},{t:${nu}})`).maskin, 'ingen');
  assert.equal(s.varde(`lage(${nu},{s:900,t:"nyss"})`).maskin, 'ingen');
  // Åkaren är en illustration och visas bara inom öppettiden.
  assert.deepEqual(s.varde(`lage(${vinter(23, 0)},null)`), { maskin: 'ingen', oppet: false, akare: false });
  assert.deepEqual(s.varde(`lage(${vinter(12, 0)},null)`), { maskin: 'ingen', oppet: true, akare: true });
});

test('texten om läget säger vad som är känt, inte mer', () => {
  const s = sida(), nu = vinter(19, 0);
  const text = (alder, varv = 'false', pos = 'varv(false).s0+800') => s.varde(`(()=>{const m={s:${pos},t:${nu - alder},uppdrag:'spara'};return lageText(lage(${nu},m),m,varv(${varv}));})()`);
  const kor = text(0);
  assert.equal(kor.klass, 'kor'); assert.match(kor.rubrik, /ute och drar spår/); assert.match(kor.text, /0,80 km från starten/);
  const nyss = text(4 * 60000);
  assert.equal(nyss.klass, 'nyss'); assert.match(nyss.rubrik, /sågs senast 18\.56/); assert.doesNotMatch(nyss.rubrik + nyss.text, /just nu|är ute/);
  // Med genvägen vald och maskinen i den överhoppade slingan: säg var den är, inte ett avstånd som inte finns.
  const slinga = text(0, 'true', '(varv(true).gv.sA+varv(true).gv.sB)/2');
  assert.match(slinga.text, /norra slingan/); assert.doesNotMatch(slinga.text, /null|NaN/);
  const oppet = s.varde(`lageText(lage(${vinter(12, 0)},null),null,varv(false))`), natt = s.varde(`lageText(lage(${vinter(23, 0)},null),null,varv(false))`);
  assert.equal(oppet.klass, 'oppet'); assert.match(oppet.rubrik, /06–22/); assert.match(oppet.text, /illustration/);
  assert.equal(natt.klass, 'stangt'); assert.match(natt.text, /06–22/);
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
  assert.deepEqual([...u.searchParams.keys()].sort(), ['current', 'latitude', 'longitude', 'models', 'timeformat', 'wind_speed_unit']);
  // Samma punkt som Körfönster i appen: spårets mittpunkt.
  const app = fs.readFileSync(new URL('app/index.html', rot), 'utf8'), m = /centre:\[([\d.]+),([\d.]+)\]/.exec(app);
  assert.equal(u.searchParams.get('latitude'), (+m[1]).toFixed(4)); assert.equal(u.searchParams.get('longitude'), (+m[2]).toFixed(4));
  assert.equal(u.searchParams.get('timeformat'), 'unixtime'); assert.equal(u.searchParams.get('wind_speed_unit'), 'ms');
  assert.deepEqual([...html.matchAll(/fetch\(([^,)]+)/g)].map(x => x[1]), ['VADER_URL'], 'det enda sidan hämtar själv');
  assert.doesNotMatch(html, /XMLHttpRequest|sendBeacon|document\.cookie/);
});

test('sidan är ett förslag: påhittat är märkt, inget skrivs och inget ligger under app/', () => {
  assert.match(html, /Förslag 5 · delvis påhittad data/); assert.match(html, /Pistmaskinen, spårningen, pistningen och snötemperaturen här är påhittade/);
  // Varje påhittad ruta bär märket, och vädret, som är riktigt, bär det inte.
  assert.match(html, /\['Senast spårat',senastRuta\(U\.sparat,nu\),true\],\['Senast pistat',senastRuta\(U\.pistat,nu\),true\],\['Väder nu',vaderRuta\(vader,nu\),false\],\['Snötemperatur',snotempRuta\(U\.sno,nu\),true\]/);
  assert.ok(!fs.existsSync(new URL('app/sparkarta.html', rot)), 'förslag läggs aldrig under app/');
  assert.doesNotMatch(html, /firebase|gstatic\.com\/firebasejs|firebasedatabase/i, 'sidan rör inte Firebase');
  assert.doesNotMatch(html, /\b(alert|confirm|prompt)\(/, 'inga inbyggda frågerutor');
  // Det enda som sparas är placeringsläget, i den egna webbläsaren.
  assert.deepEqual([...html.matchAll(/localStorage\.setItem\((\w+)/g)].map(m => m[1]), ['LAGER']);
  // Alla lägen är utpekade eller bekräftade av Kristian (Råda Vy sist, 1 december),
  // så inget är märkt som gissat. En plats som läggs till på en gissning ska märkas.
  const s = sida(), P = s.varde('PLATSER');
  assert.deepEqual(P.filter(p => p.osaker).map(p => p.id), [], 'inget läge är en gissning längre');
  assert.match(html, /p\.osaker\?' Ungefärligt läge\.'/, 'märkningen finns kvar för nya platser');
  assert.doesNotMatch(html, /ska bekräftas/, 'sidan säger inte längre att något väntar på besked');
  assert.equal(s.kor('!!GENVAG.osaker'), false, 'genvägen bekräftades av Kristian 1 december');
  // Startsidan för förslagen länkar hit.
  assert.match(fs.readFileSync(new URL('forslag/forslag.html', rot), 'utf8'), /href="\.\/sparkarta\.html"/);
});
