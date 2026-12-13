/* Påminnelse till administratörerna om en stängning utan öppningstid
   (docs/forslag-oppettider.md, beslutat av Kristian 13 december 2026).

   Står spåret som "Stängt tills vidare" ska det inte bli stående av
   glömska. När en stängning utan öppningstid har legat tre dygn får
   administratörerna en notis, och sedan var tredje dygn, tills någon sätter
   en tid, öppnar spåret eller säger att säsongen är slut. "Säsongen är
   slut" påminner aldrig, och medan den gäller påminns inte om något annat.

   Påminnelsen öppnar ingenting och ändrar ingenting. Den går till
   administratörerna, aldrig till gästerna, och bara på dagen (08–20 svensk
   tid). Den nämner aldrig vem som stängde: det sparas inte.

   Tre dygn räknas från det senaste av: när stängningen började, när någon
   senast ändrade den, och förra påminnelsen.

   Filen rör inte Firebase. Allt in och ut går genom io, så att den går att
   prova på datorn (node --test paminn.test.js):

     io.las()               -> { oppet: /publikt/oppet, lage: /oppetlage }
     io.skriv(upd)          -> sparar flera sökvägar i en skrivning
     io.adminer()           -> administratörernas telefoner; kastar fel om det
                               inte går att avgöra vilka de är
     io.skicka(till, ko)    -> { framme }; framme = någon fick dem, eller det
                               fanns ingen att skicka till

   Läget i /oppetlage går inte att läsa utifrån (ingen regel öppnar det). */

'use strict';

const Oppettid = require('./oppet.js');

const TIM = 3600e3, DYGN = 24 * TIM;
const PAMINN_MS = 3 * DYGN;        // efter tre dygn, och sedan var tredje
const DAG_FRAN = 8 * 60, DAG_TILL = 20 * 60;   // påminn bara 08–20 svensk tid
const KO_TID = 6 * TIM;            // så länge provas en notis som inte gått fram
const KO_MAX = 5;

const tal = x => typeof x === 'number' && Number.isFinite(x);
const lista = x => Array.isArray(x) ? x.filter(y => y !== null && y !== undefined) : Object.values(x || {});

function paminnNotis(L, nya, nu) {
  const O = Oppettid;
  const en = s => (O.hel(s) ? '' : 'Delar av spåret: ') + O.ORSAKER[s.orsak].namn.toLowerCase() + ' sedan ' + O.datKort(s.fran);
  const vad = nya.map(en).join('; ');
  return {
    tag: 'oppet-paminn',
    titel: nya.some(O.hel) ? 'Spåret står som stängt tills vidare' : 'Delar av spåret står som stängda tills vidare',
    text: vad.charAt(0).toUpperCase() + vad.slice(1) + '. Sätt en öppningstid, öppna spåret eller säg att säsongen är slut.',
    tyst: false, vy: 'anslag'
  };
}

/* oppet = det som står under /publikt/oppet. lage.pamind = när vi senast
   påminde om varje stängning (id -> tid). */
function bedomPaminn(oppet, lage, nu) {
  const O = Oppettid, L = O.ur(oppet), forr = (lage && lage.pamind) || {}, pamind = {}, nya = [];
  const ra = (oppet && oppet.stangning) || {};
  // Säsongen är slut: ingenting att påminna om, och minnet töms.
  if (O.sasongAv(L, nu)) return { nya, notis: null, lage: { pamind } };
  const min = O.sv(nu).min, dag = min >= DAG_FRAN && min < DAG_TILL;
  for (const s of L.stang) {
    // Bara stängningar utan öppningstid. En som inte har börjat faller på
    // tiden nedan (tre dygn har inte gått sedan början), och säsongens slut
    // har redan avslutat funktionen ovan.
    if (s.till != null) continue;
    const andrad = ra[s.id] && tal(ra[s.id].t) && ra[s.id].t <= nu ? ra[s.id].t : 0;
    const senast = Math.max(s.fran, andrad, tal(forr[s.id]) && forr[s.id] <= nu ? forr[s.id] : 0);
    if (tal(forr[s.id])) pamind[s.id] = forr[s.id];
    if (dag && nu - senast >= PAMINN_MS) { nya.push(s); pamind[s.id] = nu; }
  }
  return { nya, notis: nya.length ? paminnNotis(L, nya, nu) : null, lage: { pamind } };
}

// Samma innehåll, oavsett i vilken ordning nycklarna står.
const ordnad = x => Array.isArray(x) ? x.map(ordnad) : x && typeof x === 'object' ? Object.keys(x).sort().reduce((o, k) => (o[k] = ordnad(x[k]), o), {}) : x;
const lika = (a, b) => JSON.stringify(ordnad(a)) === JSON.stringify(ordnad(b));

/* En körning. Läget och kön sparas i samma skrivning, före första försöket
   att skicka, och kön töms först när notisen gått fram (samma ordning som
   larmvakten, vakt.js). Har ingenting ändrats skrivs ingenting. */
async function korningPaminn(io, nu) {
  const inne = await io.las();
  const lage = inne.lage || {};
  const r = bedomPaminn(inne.oppet, lage, nu);
  const forr = lista(lage.ko);
  const kvar = forr.filter(s => s && s.titel && tal(s.sedan) && nu - s.sedan < KO_TID);
  const ko = kvar.concat(r.notis ? [Object.assign({}, r.notis, { sedan: nu })] : []).slice(-KO_MAX);
  if (!lika({ pamind: r.lage.pamind, ko }, { pamind: lage.pamind || {}, ko: forr }))
    await io.skriv({
      'oppetlage/pamind': Object.keys(r.lage.pamind).length ? r.lage.pamind : null,
      'oppetlage/ko': ko.length ? ko : null
    });
  let framme = true, till = [];
  if (ko.length) {
    // Kastar adminer() eller skicka() fel avbryts körningen här, och kön
    // ligger kvar till nästa gång.
    till = await io.adminer();
    framme = !!(await io.skicka(till, ko)).framme;
    if (framme) await io.skriv({ 'oppetlage/ko': null });
  }
  return { r, ko, till, framme, omforsok: kvar.length };
}

module.exports = { bedomPaminn, korningPaminn, paminnNotis, PAMINN_MS, KO_TID, DAG_FRAN, DAG_TILL };
