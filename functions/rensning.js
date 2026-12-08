/* Rensningen: uppgifter om den som inte använt appen på tolv månader tas
   bort (docs/roller-och-atkomst.md). Körs en gång i månaden.

   "Använt appen" är det senaste av när kontot förnyade sin inloggning och när
   det loggade in, enligt Firebase Auth. Inte "loggade in": en installerad app
   är inloggad i månader, och förnyar inloggningen varje gång den öppnas.

   Vad som tas bort när ett konto inte använts på tolv månader:
   - alla: mobilnumret under /kontakt
   - volontärer: dessutom åtkomsten (/atkomst), telefonernas notisadresser
     (/notis) och en ansökan som ligger kvar (/ansokan)
   - den som aldrig fick åtkomst: en ansökan som ligger kvar, och det som
     råkar finnas under /kontakt och /notis
   - medlemmar och administratörer: bara numret. Åtkomsten och medlemslistan
     rörs aldrig av rensningen.

   Samma sak gäller ett konto som inte finns kvar hos Firebase Auth: det kan
   aldrig logga in igen.

   Försiktigheten:
   - går det inte att avgöra när ett konto användes rörs det inte
   - kastar hämtningen av konton fel tas ingenting bort den gången
   - saknas misstänkt många konton (fel projekt, fel behörighet) avbryts
     rensningen utan att ta bort något
   - inloggningskontot hos Firebase tas inte bort här

   Filen rör inte Firebase. Allt in och ut går genom io
   (node --test rensning.test.js):

     io.las()          -> { kontakt, atkomst, notis, ansokan, members }
     io.konton(uids)   -> { uid: konto eller null }, som atkomst.hamtaKonton
     io.skriv(upd)     -> sparar flera sökvägar i en skrivning

   Det som sparas i /rensningslage och skrivs i loggen är bara antal, aldrig
   namn, adresser eller nummer. */

'use strict';
const { roll } = require('./atkomst.js');

const DYGN = 24 * 3600e3;
const AR_MS = 366 * DYGN;     // tolv månader, med skottdagen på den säkra sidan
// Så många konton får saknas hos Firebase Auth innan vi tror att felet är
// vårt och inte deras: fler än tre, och mer än hälften av dem vi frågade om.
const BORTA_MINST = 3;

const tal = x => typeof x === 'number' && Number.isFinite(x);

// När kontot senast använde appen (ms), eller null om det inte går att säga.
function anvand(konto) {
  if (!konto) return null;
  const t = [konto.fornyad, konto.inloggad].filter(tal);
  if (t.length) return Math.max(...t);
  return tal(konto.skapad) ? konto.skapad : null;
}

function bedomRensning(inne, konton, nu) {
  inne = inne || {};
  const kontakt = inne.kontakt || {}, atkomst = inne.atkomst || {}, notis = inne.notis || {}, ansokan = inne.ansokan || {};
  const uids = [...new Set([...Object.keys(kontakt), ...Object.keys(atkomst), ...Object.keys(notis), ...Object.keys(ansokan)])];
  const antal = { konton: uids.length, gamla: 0, borta: 0, okanda: 0, nummer: 0, atkomst: 0, notis: 0, ansokan: 0 };
  const upd = {};
  for (const uid of uids) {
    const k = (konton || {})[uid];
    if (k === undefined) { antal.okanda++; continue; }      // aldrig tillfrågat: rör inte
    let r;
    if (k === null) {
      // Kontot finns inte längre. Raden i /atkomst säger vad det var.
      antal.borta++;
      r = atkomst[uid] && atkomst[uid].roll === 'medlem' ? 'medlem' : null;
    } else {
      const t = anvand(k);
      if (t === null) { antal.okanda++; continue; }
      if (nu - t <= AR_MS) continue;
      antal.gamla++;
      r = roll(uid, k, inne.members, atkomst);
    }
    if (kontakt[uid]) { upd['kontakt/' + uid] = null; antal.nummer++; }
    if (r === 'admin' || r === 'medlem') continue;           // åtkomsten rörs inte
    if (atkomst[uid]) { upd['atkomst/' + uid] = null; antal.atkomst++; }
    if (notis[uid]) { upd['notis/' + uid] = null; antal.notis++; }
    if (ansokan[uid]) { upd['ansokan/' + uid] = null; antal.ansokan++; }
  }
  const avbruten = antal.borta > BORTA_MINST && antal.borta > uids.length / 2;
  return { upd: avbruten ? {} : upd, antal, avbruten };
}

async function korningRensning(io, nu) {
  const inne = await io.las();
  const uids = [...new Set(['kontakt', 'atkomst', 'notis', 'ansokan'].flatMap(g => Object.keys((inne && inne[g]) || {})))];
  // Kastar konton() fel avbryts körningen här, och ingenting tas bort.
  const konton = await io.konton(uids);
  const r = bedomRensning(inne, konton, nu);
  await io.skriv(Object.assign({}, r.upd, { 'rensningslage/ts': nu, 'rensningslage/avbruten': r.avbruten ? true : null, 'rensningslage/antal': r.antal }));
  return r;
}

module.exports = { bedomRensning, korningRensning, anvand, AR_MS, BORTA_MINST };
