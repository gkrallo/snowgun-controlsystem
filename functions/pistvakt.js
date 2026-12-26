/* Notisen när spårningen börjar (omgång 3 av förarvyns flöde, beslutat av
   Kristian 26 december 2026).

   Alla i Snökoll, också volontärerna, får en notis när pistmaskinen börjar
   spåra. Trycket öppnar en vy där man följer maskinen (vyn folj i appen).
   Valet heter "Pistmaskinen" i Min profil och är på tills någon stänger av
   det (farPist i atkomst.js).

   När den går:
   - Föraren har valt Spåra, maskinen har ett färskt läge vid spåret, och det
     syns i två körningar i rad. En notis går inte att ta tillbaka, och ett
     felval rättas oftast inom minuten. Läget krävs för att ett prov hemma
     inte ska gå ut till alla: appen skickar inget läge längre än 60 m från
     spåret.
   - Högst en per spårning. Samma spårning pågår tills maskinen inte spårat på
     två timmar, vad föraren än byter till däremellan.
   - Aldrig 22:30–06:00 svensk tid. Börjar spårningen då räknas den som sagd,
     så att ingen notis kommer i efterhand på morgonen.
   - Aldrig för en spårning som känns igen i efterhand (frågan om sista
     varvet): då finns inget att följa.

   Notisen nämner aldrig vem som kör: det står inte heller i det vakten läser.

   Filen rör inte Firebase. Allt in och ut går genom io, så att den går att
   prova på datorn (node --test pistvakt.test.js):

     io.las()               -> { nu: /pist/nu, lage: /pistlage }
     io.skriv(upd)          -> sparar flera sökvägar i en skrivning
     io.mottagare()         -> telefonerna som ska ha notisen; kastar fel om
                               det inte går att avgöra vilka de är
     io.skicka(till, ko)    -> { framme }

   Minnet i /pistlage går inte att läsa utifrån. */

'use strict';

const Oppettid = require('./oppet.js');

const MIN = 60e3, TIM = 60 * MIN;
const FARSK_MS = 2 * MIN;          // äldre läge än så är inget att följa
const SEDD_MS = 3 * MIN;           // de två körningarna ska ligga så nära varandra
const NY_MS = 2 * TIM;             // så lång paus, och det är en ny spårning
const KO_TID = 10 * MIN;           // så länge provas en notis som inte gått fram
const TTL_S = 20 * 60;             // en telefon utan nät längre än så får ingen gammal notis
const TYST_FRAN = 22 * 60 + 30, TYST_TILL = 6 * 60;   // svensk tid
const MASKIN = /^[a-z0-9-]{1,20}$/;

const tal = x => typeof x === 'number' && Number.isFinite(x);
const svMin = nu => Oppettid.sv(nu).min;
const tystNu = nu => { const m = svMin(nu); return m >= TYST_FRAN || m < TYST_TILL; };

const spararNu = (n, nu) => !!n && n.uppdrag === 'spara' && tal(n.ts) && Math.abs(nu - n.ts) <= FARSK_MS && tal(n.lat) && tal(n.lon);

function sparNotis(nu) {
  // Når notisen telefonen sent får det inte bli efter 22:30.
  const kvarS = Math.max(0, (TYST_FRAN - svMin(nu)) * 60);
  return { tag: 'pist-spar', titel: 'Nu spåras Sparbanksspåret', text: 'Spårningen har börjat. Tryck och följ pistmaskinen på kartan.',
    tyst: false, vy: 'folj', ttl: Math.min(TTL_S, kvarS) };
}

/* En maskin. n = det som står under /pist/nu, m = minnet:
   forst = när spårningen syntes första gången, senast = när den syntes
   senast, sagt = när den blev sagd (eller började under de tysta timmarna),
   ko = notisen tills den gått fram, sedan = när den skapades. */
function bedomMaskin(n, m, nu) {
  m = m && tal(m.senast) && nu - m.senast <= NY_MS ? Object.assign({}, m) : null;
  if (!spararNu(n, nu)) {
    // En notis som inte gått fram slängs: "nu spåras" stämmer inte längre.
    if (m) delete m.ko;
    return { minne: m, notis: null };
  }
  m = m || {};
  m.senast = nu;
  if (m.ko && (tystNu(nu) || !tal(m.ko.sedan) || nu - m.ko.sedan > KO_TID)) delete m.ko;
  if (!tal(m.sagt)) {
    if (tystNu(nu)) m.sagt = nu;
    else if (tal(m.forst) && nu - m.forst <= SEDD_MS) { m.sagt = nu; m.ko = { sedan: nu }; }
    else m.forst = nu;
  }
  return { minne: m, notis: m.ko ? sparNotis(nu) : null };
}

/* En körning. Minnet och kön sparas i samma skrivning, före första försöket
   att skicka, och kön töms först när notisen gått fram (som i vakt.js). Står
   maskinen still och minnet är tomt skrivs ingenting. */
async function korningPist(io, nu) {
  const inne = await io.las(), lage = inne.lage || {}, upd = {}, ko = [], vem = [];
  for (const id of new Set([...Object.keys(inne.nu || {}), ...Object.keys(lage)])) {
    if (!MASKIN.test(id)) continue;
    const r = bedomMaskin((inne.nu || {})[id], lage[id], nu);
    if (JSON.stringify(r.minne) !== JSON.stringify(lage[id] || null)) upd['pistlage/' + id] = r.minne;
    if (r.notis) { ko.push(r.notis); vem.push(id); }
  }
  if (Object.keys(upd).length) await io.skriv(upd);
  let framme = true, till = [];
  if (ko.length) {
    // Kastar mottagare() eller skicka() fel avbryts körningen här, och kön
    // ligger kvar till nästa minut.
    till = await io.mottagare();
    // Två maskiner som börjar samtidigt ger ändå en notis.
    framme = !!(await io.skicka(till, ko.slice(0, 1))).framme;
    if (framme) await io.skriv(Object.fromEntries(vem.map(id => ['pistlage/' + id + '/ko', null])));
  }
  return { ko, till, framme };
}

module.exports = { korningPist, bedomMaskin, sparNotis, tystNu, FARSK_MS, NY_MS, KO_TID, TTL_S };
