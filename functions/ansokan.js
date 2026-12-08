/* Notis till administratörerna när någon söker behörighet
   (docs/roller-och-atkomst.md).

   Appen sparar ansökan under /ansokan/{uid}. Vakten ser efter var femte
   minut, och varje ny ansökan ger EN notis: "Anna Andersson söker
   behörighet". Ett tryck öppnar appen på ansökningarna (#admin).

   Tre spärrar, eftersom vem som helst med ett Google- eller Facebook-konto
   kan skicka en ansökan:
   - en ansökan ger en notis, också om den ändras, och samma konto ger högst
     en notis per dygn, också om ansökan tas bort och skrivs på nytt
   - högst TAK_DYGN notiser per dygn sammanlagt; ansökningarna därutöver står
     kvar i appen men plingar inte
   - namnet och texten är användarens. De är data: kapas, rensas från
     styrtecken och skickas som ren text. Notisen visas aldrig som HTML.

   Filen rör inte Firebase. Allt in och ut går genom io, så att den går att
   prova på datorn (node --test ansokan.test.js):

     io.las()               -> { ansokan: /ansokan, lage: /ansokanlage }
     io.skriv(upd)          -> sparar flera sökvägar i en skrivning
     io.adminer()           -> administratörernas telefoner; kastar fel om det
                               inte går att avgöra vilka de är
     io.skicka(till, ko)    -> { framme }; framme = någon fick dem, eller det
                               fanns ingen att skicka till

   Läget i /ansokanlage går inte att läsa utifrån. */

'use strict';

const MIN = 60000, TIM = 60 * MIN, DYGN = 24 * TIM;
const KO_TID = 6 * TIM;      // så länge provas en notis som inte gått fram
const KO_MAX = 10;
const TAK_DYGN = 12;         // högst så många notiser om ansökningar per dygn
const GLOM_MS = DYGN;        // en borttagen ansökan glöms först efter ett dygn
const NAMN_MAX = 40, TEXT_MAX = 120, NOTIS_MAX = 180;

const tal = x => typeof x === 'number' && Number.isFinite(x);
const lista = x => Array.isArray(x) ? x.filter(y => y !== null && y !== undefined) : Object.values(x || {});

/* Text från en användare, gjord ofarlig att visa i en notis: bara text,
   inga styrtecken, radbrytningar eller tecken som vänder skrivriktningen
   (de kan få ett namn att se ut som något annat), och kapad. */
// Byggs ur teckenkoder, så att källkoden inte själv innehåller osynliga tecken.
const STYRTECKEN = new RegExp('[' + [[0x00, 0x1f], [0x7f, 0x9f], [0x200b, 0x200f], [0x2028, 0x202e], [0x2060, 0x2069], [0xfeff, 0xfeff]]
  .map(([a, b]) => String.fromCharCode(a) + '-' + String.fromCharCode(b)).join('') + ']', 'g');
function ren(s, max) {
  if (typeof s !== 'string') return '';
  const t = s.replace(STYRTECKEN, ' ').replace(/\s+/g, ' ').trim();
  const tecken = Array.from(t);   // kapa inte mitt i en emoji
  return tecken.length > max ? tecken.slice(0, max - 1).join('').trim() + '…' : t;
}

function ansokanNotis(nya) {
  if (nya.length === 1) {
    const a = nya[0];
    const vill = a.vill === 'medlem' ? 'Vill vara med i snögruppen.' : 'Vill vara med som volontär.';
    return { tag: 'ansokan', titel: a.namn + ' söker behörighet', text: vill + (a.text ? ' ”' + a.text + '”' : ''), tyst: false, vy: 'admin' };
  }
  return { tag: 'ansokan', titel: nya.length + ' söker behörighet', text: ren(nya.map(a => a.namn).join(', '), NOTIS_MAX), tyst: false, vy: 'admin' };
}

/* sedd  = ansökningar som ligger kvar och som vi redan sagt till om (uid -> när)
   borta = ansökningar som tagits bort (godkända, avslagna eller ångrade) för
           mindre än ett dygn sedan (uid -> när vi sa till om dem). Söker
           samma konto igen inom dygnet väntar notisen tills dygnet gått. */
function bedomAnsokan(ansokan, lage, nu) {
  lage = lage || {};
  const fSedd = lage.sedd || {}, fBorta = lage.borta || {}, sedd = {}, borta = {}, nya = [];
  const nyss = t => tal(t) && nu - t < GLOM_MS;
  for (const [uid, a] of Object.entries(ansokan || {})) {
    const namn = a && ren(a.namn, NAMN_MAX);
    if (!namn) continue;   // reglerna släpper inte igenom en ansökan utan namn
    if (tal(fSedd[uid])) { sedd[uid] = fSedd[uid]; continue; }   // samma ansökan, också om den ändrats
    if (nyss(fBorta[uid])) { borta[uid] = fBorta[uid]; continue; }   // sökte nyss: vänta
    sedd[uid] = nu;
    nya.push({ uid, namn, text: ren(a.text, TEXT_MAX), vill: a.vill === 'medlem' ? 'medlem' : 'volontar' });
  }
  for (const [uid, t] of [...Object.entries(fSedd), ...Object.entries(fBorta)])
    if (!(uid in sedd) && !(uid in borta) && nyss(t)) borta[uid] = t;
  const skickat = lista(lage.skickat).filter(t => tal(t) && nu - t < DYGN && t <= nu);
  let notis = null;
  if (nya.length && skickat.length < TAK_DYGN) { notis = ansokanNotis(nya); skickat.push(nu); }
  return { nya, notis, lage: { sedd, borta, skickat } };
}

// Samma innehåll, oavsett i vilken ordning nycklarna står.
const ordnad = x => Array.isArray(x) ? x.map(ordnad) : x && typeof x === 'object' ? Object.keys(x).sort().reduce((o, k) => (o[k] = ordnad(x[k]), o), {}) : x;
const lika = (a, b) => JSON.stringify(ordnad(a)) === JSON.stringify(ordnad(b));

/* En körning. Läget och kön sparas i samma skrivning, före första försöket
   att skicka, och kön töms först när notisen gått fram (samma ordning som
   larmvakten, vakt.js). Har ingenting ändrats skrivs ingenting. */
async function korningAnsokan(io, nu) {
  const inne = await io.las();
  const lage = inne.lage || {};
  const r = bedomAnsokan(inne.ansokan, lage, nu);
  const forr = lista(lage.ko);
  const kvar = forr.filter(s => s && s.titel && tal(s.sedan) && nu - s.sedan < KO_TID);
  const ko = kvar.concat(r.notis ? [Object.assign({}, r.notis, { sedan: nu })] : []).slice(-KO_MAX);
  const nytt = { sedd: r.lage.sedd, borta: r.lage.borta, skickat: r.lage.skickat, ko };
  if (!lika(nytt, { sedd: lage.sedd || {}, borta: lage.borta || {}, skickat: lista(lage.skickat), ko: forr }))
    await io.skriv({
      'ansokanlage/sedd': Object.keys(nytt.sedd).length ? nytt.sedd : null,
      'ansokanlage/borta': Object.keys(nytt.borta).length ? nytt.borta : null,
      'ansokanlage/skickat': nytt.skickat.length ? nytt.skickat : null,
      'ansokanlage/ko': ko.length ? ko : null
    });
  let framme = true, till = [];
  if (ko.length) {
    // Kastar adminer() eller skicka() fel avbryts körningen här, och kön
    // ligger kvar till nästa gång.
    till = await io.adminer();
    framme = !!(await io.skicka(till, ko)).framme;
    if (framme) await io.skriv({ 'ansokanlage/ko': null });
  }
  return { r, ko, till, framme, omforsok: kvar.length };
}

module.exports = { bedomAnsokan, korningAnsokan, ansokanNotis, ren, KO_TID, TAK_DYGN, GLOM_MS, NAMN_MAX, TEXT_MAX };
