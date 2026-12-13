/* Notiser till gästerna på den publika sidan (skidspar.pettersson.app).

   Tre sorters notis. De två första beslutade av Kristian 5 december, den
   tredje 13 december (docs/forslag-oppettider.md):
   - "Nyspårat": när en omgång spårning är klar. Klar betyder att ingen ny
     sträcka spårats på en halvtimme och att ingen maskin kör med uppdraget
     Spåra just nu. Notisen säger hur mycket som är spårat och vädret nästa
     morgon kl 06 (prognos från Open-Meteo, samma punkt som sidan).
     Pistningen ger ingen notis: den redovisas inte för gästerna.
   - Anslagstavlan: när ett meddelande börjar visas ("Visas från"), en gång.
     En ändrad text ger ingen ny notis.
   - Stängningar av spåret (/publikt/oppet): när en stängning BÖRJAR, aldrig
     när den läggs in; igen om öppningstiden ändras medan den pågår; och när
     spåret öppnas i förtid. En stängning som slutar när den skulle ger
     ingen notis: den tiden stod redan i den första. En stängning som bara
     ligger utanför de ordinarie öppettiderna (pistning på kvällen) ger
     ingen notis, och inte heller en där administratören stängt av valet.
     Vad som gäller en viss tid räknas av oppet.js, samma räkning som i
     Snökoll och på Spårkartan.

   Filen rör inte Firebase. Allt in och ut går genom io, så att den går att
   prova på datorn (node --test gast.test.js):

     io.las()               -> { pub: /publikt, lage: /gastlage, prenum: /publikNotis }
     io.skriv(upd)          -> sparar flera sökvägar i en skrivning
     io.vader()             -> Open-Meteos svar (timvärden), eller kastar fel
     io.skicka(prenum, ko)  -> { framme }; framme = någon fick dem, eller det
                               fanns ingen att skicka till

   Läget i /gastlage går inte att läsa utifrån (ingen regel öppnar det). */

'use strict';

const Oppettid = require('./oppet.js');
const { ren } = require('./ansokan.js');

const MIN = 60000, TIM = 60 * MIN;
const KLAR_MS = 30 * MIN;          // så länge utan ny spårad sträcka innan omgången räknas som klar
// En omgång som blev klar längre bort än så ger ingen notis: en spårning som
// skrivs in i efterhand (i går kväll, inskriven i morse) är inga nyheter.
const GAMMAL_MS = 3 * TIM;
const OMGANG_MS = 6 * TIM;         // samma som PUB_OMGANG_MS i appen och sidan
const MASKIN_MS = 30 * MIN;        // en maskin som hörts så nyss med uppdraget Spåra kör fortfarande
const ANSLAG_FARSKT_MS = 2 * TIM;  // ett meddelande som visats längre än så när vakten ser det första gången ger ingen notis
const STANG_FARSKT_MS = 2 * TIM;   // detsamma för en stängning som redan pågått så länge när vakten ser den första gången
const KO_TID = TIM, KO_MAX = 10;
const ANTAL_SEG = 234;             // spårets sträckor om tio meter, som sparAntalSeg() i appen (ett prov vakar)
const SEG_M = 10;
// Spårets mittpunkt, samma som vädret på sidan (publik/rakna.js, ett prov vakar).
const VADER_URL = 'https://api.open-meteo.com/v1/forecast?latitude=58.5045&longitude=13.0881'
  + '&hourly=temperature_2m,wind_speed_10m,weather_code&wind_speed_unit=ms&timezone=Europe%2FStockholm&forecast_days=3&models=best_match';
// Bara adresser hos de kända notistjänsterna får anropas (samma lista som reglerna).
const ADRESS = /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)\/[A-Za-z0-9_:%.\/?=+~-]+$/;
const adressOk = e => typeof e === 'string' && e.length <= 800 && ADRESS.test(e);

const tal = x => typeof x === 'number' && Number.isFinite(x);
const lista = x => Array.isArray(x) ? x.filter(Boolean) : Object.values(x || {});
const km = m => (Math.round(m / 100) / 10).toLocaleString('sv-SE', { minimumFractionDigits: 1 });

// Den senaste omgången spårning: sträckorna inom sex timmar före den senaste.
function senasteOmgang(strack, nu) {
  const T = [];
  for (const [k, v] of Object.entries(strack || {})) {
    const x = v && v.spara;
    if (/^[0-9]{1,4}$/.test(k) && +k < ANTAL_SEG && tal(x) && x <= nu + MIN) T.push(x);
  }
  if (!T.length) return null;
  const t = Math.max(...T), n = T.filter(x => x > t - OMGANG_MS).length;
  return { t, n, hela: n >= ANTAL_SEG * 0.95 };
}

/* Märks stängningen s för gästerna? Bara om den täcker någon tid då spåret
   annars är öppet. Pistning efter stängning, 22–24, ändrar ingenting för
   den som ska åka, och ska inte plinga varje kväll. */
function marks(L, s) {
  if (s.till == null) return true;
  const forst = Oppettid.ordOppet(L, s.fran) ? s.fran : Oppettid.nastaOrdOppning(L, s.fran);
  return forst < s.till;
}

/* Stängningarna. Minnet (lage.stang) har en rad för varje stängning som
   pågår: { till, sagt }. till är sluttiden som den stod senast (0 = inte
   bestämd), sagt = gästerna har fått veta om den (eller kunde ha fått det,
   om vakten kom igång först efteråt).

   En stängning som inte har börjat finns inte i minnet. Tas den bort eller
   flyttas före starten händer därför ingenting vid den gamla tiden. */
function bedomStang(L, minne, nu) {
  const O = Oppettid, ut = [], nytt = {};
  minne = minne && typeof minne === 'object' ? minne : {};
  const sasong = O.sasongAv(L, nu);
  for (const s of L.stang) {
    if (!O.galler(s, nu)) continue;
    const m = minne[s.id], till = s.till == null ? 0 : s.till;
    // Säsongen är slut går före allt annat: en stängning som börjar under den märks inte.
    const vill = s.notis && marks(L, s) && (!sasong || sasong.id === s.id);
    if (!m) {
      const farsk = nu - s.fran < STANG_FARSKT_MS;
      if (vill && farsk) ut.push({ sort: 'borjar', s });
      nytt[s.id] = { till, sagt: !!vill };
    } else if ((tal(m.till) ? m.till : 0) !== till) {
      const forr = tal(m.till) ? m.till : 0;
      if (vill) ut.push({ sort: m.sagt ? (till === 0 || (forr !== 0 && till > forr) ? 'langre' : 'kortare') : 'borjar', s });
      nytt[s.id] = { till, sagt: !!(m.sagt || vill) };
    } else nytt[s.id] = { till, sagt: !!m.sagt };
  }
  // Det som stod i minnet och inte pågår längre: slutade det när det skulle
  // glöms det tyst. Annars öppnades spåret i förtid (eller stängningen togs bort).
  for (const [id, m] of Object.entries(minne)) {
    if (nytt[id] || !m) continue;
    const s = L.stang.find(x => x.id === id), forr = tal(m.till) ? m.till : 0;
    if (s && s.till != null && s.till === forr && s.till <= nu) continue;
    if (!m.sagt || (s && !s.notis)) continue;
    // Tar en annan stängning av hela spåret vid är spåret inte öppet, och den säger sitt själv.
    if (O.stangdAv(L, nu)) continue;
    ut.push({ sort: 'oppnat', del: s ? !O.hel(s) : false });
  }
  return { ut, minne: nytt };
}

function bedomGast(pub, lage, nu) {
  pub = pub || {}; lage = lage || {};
  const ut = { spara: null, anslag: [], stang: [], L: Oppettid.ur(pub.oppet), lage: { sparaT: tal(lage.sparaT) ? lage.sparaT : null, anslag: {}, stang: {} } };

  // Nyspårat.
  const o = senasteOmgang(pub.strack, nu);
  const kor = Object.values(pub.maskin || {}).some(m => m && m.uppdrag === 'spara' && tal(m.t) && nu - m.t < MASKIN_MS);
  if (o && !kor && nu - o.t >= KLAR_MS && nu - o.t <= GAMMAL_MS && o.t > (ut.lage.sparaT || 0)) {
    ut.spara = o; ut.lage.sparaT = o.t;
  }

  // Anslagstavlan. Varje meddelande som visas just nu antecknas, och får en
  // notis bara om det börjat visas nyss. Borttagna meddelanden glöms.
  const sett = lage.anslag || {};
  for (const [id, a] of Object.entries(pub.anslag || {})) {
    if (!a || typeof a.text !== 'string' || !a.text.trim() || !tal(a.fran) || !tal(a.till)) continue;
    if (sett[id]) { ut.lage.anslag[id] = true; continue; }
    if (a.fran > nu || a.till <= nu) continue;
    ut.lage.anslag[id] = true;
    if (nu - a.fran < ANSLAG_FARSKT_MS) ut.anslag.push({ id, text: a.text.trim() });
  }

  // Stängningarna av spåret.
  const st = bedomStang(ut.L, lage.stang, nu);
  ut.stang = st.ut; ut.lage.stang = st.minne;
  return ut;
}

/* Vädret nästa morgon kl 06, i svensk tid. Före kl 06 är det i dag. */
const svDatum = ms => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms);
const svTimme = ms => +new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', hour: '2-digit', hourCycle: 'h23' }).format(ms);
function vaderOrd(kod) {
  if (!tal(kod)) return '';
  if (kod === 0) return 'klart';
  if (kod <= 2) return 'växlande molnighet';
  if (kod === 3) return 'mulet';
  if (kod <= 48) return 'dimma';
  if (kod <= 57) return 'duggregn';
  if (kod <= 67) return 'regn';
  if (kod <= 77) return 'snöfall';
  if (kod <= 82) return 'regnskurar';
  if (kod <= 86) return 'snöbyar';
  return 'åska';
}
function vindOrd(v) { return v < 2 ? 'nästan vindstilla' : v < 5 ? 'svag vind' : v < 9 ? 'måttlig vind' : 'hård vind'; }
function morgonVader(svar, nu) {
  const idag = svTimme(nu) < 6, dag = svDatum(idag ? nu : nu + 24 * TIM);
  const h = svar && svar.hourly, i = h && Array.isArray(h.time) ? h.time.indexOf(dag + 'T06:00') : -1;
  if (i < 0) return null;
  const t = h.temperature_2m && h.temperature_2m[i], v = h.wind_speed_10m && h.wind_speed_10m[i], w = h.weather_code && h.weather_code[i];
  if (!tal(t)) return null;
  const delar = [Math.round(t).toLocaleString('sv-SE').replace('-', '−') + ' °C'];
  if (tal(v)) delar.push(vindOrd(v) + ' ' + Math.round(v) + ' m/s');
  if (vaderOrd(w)) delar.push(vaderOrd(w));
  return (idag ? 'I dag' : 'I morgon') + ' kl 06: ' + delar.join(', ') + '.';
}
// Klockan 06 den morgon vädret i notisen gäller: i dag före kl 06, annars i morgon.
function morgonTid(nu) { const p = Oppettid.sv(nu); return Oppettid.svTid(p.min < 360 ? p.dygn : p.dygn + 1, 360); }
/* L är öppettiderna och stängningarna (Oppettid.ur). Är hela spåret stängt
   nu, eller den morgon vädret gäller, säger notisen det i stället för
   vädret: den ska inte bjuda in till en morgon då spåret är stängt. */
function sparNotis(o, vaderSvar, nu, L) {
  const mangd = o.hela ? 'Hela varvet är spårat, ' + km(ANTAL_SEG * SEG_M) + ' km.' : km(o.n * SEG_M) + ' km är spårat.';
  const stangd = L ? Oppettid.stangdAv(L, nu) || Oppettid.stangdAv(L, morgonTid(nu)) : null;
  if (stangd) return { tag: 'sparat', titel: 'Nyspårat i Sparbanksspåret', text: mangd + ' ' + (Oppettid.arSasong(stangd) ? 'Spåret är stängt för säsongen.' : Oppettid.mening(L, stangd, nu)) };
  const v = morgonVader(vaderSvar, nu);
  return { tag: 'sparat', titel: 'Nyspårat i Sparbanksspåret', text: mangd + (v ? ' ' + v : '') };
}

/* Notisen om en stängning. Texten är appens egen mening, samma som
   administratören såg och som står på Spårkartan, och den egna raden efter.
   En tagg för alla: den senaste ersätter den förra i telefonen. */
const STANG_TEXT_MAX = 180;
function stangNotis(h, L, nu) {
  const O = Oppettid, kapa = t => { const T = Array.from(t); return T.length > STANG_TEXT_MAX ? T.slice(0, STANG_TEXT_MAX - 1).join('') + '…' : t; };
  if (h.sort === 'oppnat') {
    const st = O.status(L, nu), text = kapa([st.rubrik + '.', st.text].filter(Boolean).join(' '));
    if (!st.oppet) return { tag: 'oppet', titel: 'Stängningen i Sparbanksspåret är över', text };
    return { tag: 'oppet', titel: (h.del && !O.delvisAv(L, nu) ? 'Hela Sparbanksspåret' : 'Sparbanksspåret') + ' är öppet igen', text };
  }
  const s = h.s, del = !O.hel(s), rad = ren(s.rad, O.RAD_MAX);
  const text = kapa([O.arSasong(s) ? 'Spåret är stängt för säsongen.' : O.mening(L, s, nu), rad].filter(Boolean).join(' '));
  const titel = O.arSasong(s) ? 'Säsongen är slut i Sparbanksspåret'
    : h.sort === 'langre' ? 'Stängningen i Sparbanksspåret är förlängd'
    : h.sort === 'kortare' ? (del ? 'Hela Sparbanksspåret öppnar tidigare' : 'Sparbanksspåret öppnar tidigare')
    : del ? 'Delar av Sparbanksspåret är stängda' : 'Sparbanksspåret är stängt';
  return { tag: 'oppet', titel, text };
}
const ANSLAG_TEXT_MAX = 180;
const anslagNotis = a => ({ tag: 'anslag-' + a.id, titel: 'Från snögruppen', text: a.text.length > ANSLAG_TEXT_MAX ? a.text.slice(0, ANSLAG_TEXT_MAX - 1) + '…' : a.text });

/* En körning. Läget och kön sparas i samma skrivning, och kön töms först när
   notiserna gått fram (samma ordning som larmvakten, vakt.js). */
async function korningGast(io, nu) {
  const inne = await io.las();
  const lage = inne.lage || {};
  const r = bedomGast(inne.pub, lage, nu);
  const nya = [];
  if (r.spara) {
    let v = null;
    try { v = await io.vader(); } catch (e) { v = null; }   // utan väder går notisen ändå
    nya.push(sparNotis(r.spara, v, nu, r.L));
  }
  for (const a of r.anslag) nya.push(anslagNotis(a));
  // Flera öppningar i samma körning blir en notis.
  let oppnat = false;
  for (const h of r.stang) { if (h.sort === 'oppnat') { if (oppnat) continue; oppnat = true; } nya.push(stangNotis(h, r.L, nu)); }
  const kvar = lista(lage.ko).filter(s => s && s.titel && tal(s.sedan) && nu - s.sedan < KO_TID);
  const ko = kvar.concat(nya.map(s => Object.assign({}, s, { sedan: nu }))).slice(-KO_MAX);
  await io.skriv({
    'gastlage/sparaT': r.lage.sparaT,
    'gastlage/anslag': Object.keys(r.lage.anslag).length ? r.lage.anslag : null,
    'gastlage/stang': Object.keys(r.lage.stang).length ? r.lage.stang : null,
    'gastlage/ko': ko.length ? ko : null
  });
  let framme = true;
  if (ko.length) {
    framme = !!(await io.skicka(inne.prenum, ko)).framme;
    if (framme) await io.skriv({ 'gastlage/ko': null });
  }
  return { r, ko, framme, omforsok: kvar.length };
}

module.exports = { bedomGast, bedomStang, korningGast, morgonVader, morgonTid, sparNotis, anslagNotis, stangNotis, marks, adressOk, senasteOmgang, ADRESS,
  VADER_URL, ANTAL_SEG, KLAR_MS, GAMMAL_MS, MASKIN_MS, ANSLAG_FARSKT_MS, STANG_FARSKT_MS, KO_TID };
