/* Vem som är vad, och vilka telefoner som får vilka notiser
   (docs/roller-och-atkomst.md).

   Tre roller, i den här ordningen:
   - administratör eller medlem via /members: adressen står i medlemslistan
     och är bekräftad. Precis som före 8 december, så att ingen som fick larm
     då tappar dem.
   - medlem eller volontär via /atkomst: kontots id står där, och kontot
     loggar in med Google eller Facebook, eller med e-post och lösenord och
     har bekräftat sin adress (13 december). Ett lösenordskonto utan bekräftad
     adress är en fast enhets konto (bryggan, maskinen, basen) eller någon som
     inte tryckt på länken i mejlet, och får ingenting här.
   - ingen roll: får ingenting.

   Systemlarmen är ett val per telefon (fältet larm under /notis): på för
   medlemmar och administratörer tills de stänger av det, av för volontärer
   tills de slår på det.

   Notisen när pistmaskinen börjar spåra (fältet pist) är på för alla roller,
   också volontärer, tills någon stänger av den på sin telefon (Kristian,
   26 december).

   Filen rör inte Firebase. Kontona hämtas genom en funktion som skickas in,
   så att allt går att prova på datorn (node --test atkomst.test.js). */

'use strict';

// Medlemslistans nyckel: adressen med gemener och komma i stället för punkt.
const nyckel = epost => String(epost).toLowerCase().split('.').join(',');
const VAGAR = ['google.com', 'facebook.com'];
// Som i reglerna: lösenord räknas bara med bekräftad adress.
const harVag = konto => Array.isArray(konto.providers) &&
  (konto.providers.some(p => VAGAR.includes(p)) || (konto.providers.includes('password') && konto.emailVerified === true));
const tid = s => { const t = s ? Date.parse(s) : NaN; return Number.isFinite(t) ? t : null; };

// Det vi behöver ur ett konto hos Firebase Auth (UserRecord), och inget mer.
function kontoUr(u) {
  const md = (u && u.metadata) || {};
  return {
    email: (u && u.email) || null,
    emailVerified: !!(u && u.emailVerified),
    providers: ((u && u.providerData) || []).map(p => p && p.providerId).filter(Boolean),
    skapad: tid(md.creationTime), inloggad: tid(md.lastSignInTime), fornyad: tid(md.lastRefreshTime)
  };
}

/* Hämtar kontona, ett i taget. Svarar { uid: konto } där konto är null när
   kontot inte finns längre. Alla andra fel (Google svarar inte just nu)
   kastas vidare, så att den som frågar avbryter: förut räknades varje fel
   som "inte medlem", och då kunde ett larm gå ut till ingen alls. */
async function hamtaKonton(uids, hamta) {
  const ut = {};
  for (const uid of uids) {
    try { ut[uid] = kontoUr(await hamta(uid)); }
    catch (e) {
      if (!e || e.code !== 'auth/user-not-found') throw e;
      ut[uid] = null;
    }
  }
  return ut;
}

// 'admin', 'medlem', 'volontar' eller null.
function roll(uid, konto, members, atkomst) {
  if (!konto) return null;
  const m = konto.email && konto.emailVerified ? (members || {})[nyckel(konto.email)] : null;
  // Administratör är bara den som loggar in med Google, som i reglerna. Utan
  // Google räknas raden som medlem: larmen går fram som förut, men notiserna
  // till administratörerna gör det inte.
  if (m) return m.role === 'admin' && Array.isArray(konto.providers) && konto.providers.includes('google.com') ? 'admin' : 'medlem';
  const a = (atkomst || {})[uid];
  if (a && harVag(konto)) {
    if (a.roll === 'medlem') return 'medlem';
    if (a.roll === 'volontar') return 'volontar';
  }
  return null;
}

// Ska den här telefonen ha systemlarmen?
function farLarm(r, n) {
  if (r === 'admin' || r === 'medlem') return !n || n.larm !== false;
  if (r === 'volontar') return !!n && n.larm === true;
  return false;
}

// Ska den här telefonen få veta när pistmaskinen börjar spåra? På för alla med åtkomst.
const farPist = (r, n) => !!r && (!n || n.pist !== false);

/* Alla telefoner som hör till någon med åtkomst, med rollen och om telefonen
   ska ha systemlarmen och notisen från pistmaskinen. Den som tagits bort ur snögruppen finns inte med, utan
   att någon behöver städa i /notis. */
function telefoner(notis, konton, members, atkomst) {
  const ut = [];
  for (const [uid, enheter] of Object.entries(notis || {})) {
    const r = roll(uid, (konton || {})[uid], members, atkomst);
    if (!r) continue;
    for (const [enhet, n] of Object.entries(enheter || {}))
      if (n && typeof n.token === 'string') ut.push({ uid, enhet, token: n.token, prov: n.prov, roll: r, larm: farLarm(r, n), pist: farPist(r, n) });
  }
  return ut;
}

module.exports = { roll, farLarm, farPist, telefoner, hamtaKonton, kontoUr, nyckel, VAGAR, harVag };
