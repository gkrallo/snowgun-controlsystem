/* Pushlarm för Snökoll (docs/forslag-pushlarm.md).

   En funktion, "vakt", körs i Googles moln varje minut. Den läser /live,
   bedömer läget (larm.js), sparar det i /larmlage och skickar notiser till
   telefonerna under /notis med Firebase Cloud Messaging. Ordningen, och kön
   som gör att en notis som inte gått fram provas igen, står i vakt.js. Här
   finns bara det som talar med Firebase.

   Varför en funktion på klocka och inte en som körs när bryggan skriver:
   larmet "Bryggan är tyst" måste komma just när bryggan INTE skriver, och då
   händer ingenting som kan starta en funktion. En minut är tillräckligt fort
   för allt annat också, och det blir bara en sak att förstå.

   Funktionen styr ingenting i anläggningen och har ingen väg dit. Den läser
   det bryggan redan skickat. */

'use strict';
const { onSchedule } = require('firebase-functions/v2/scheduler');
const logger = require('firebase-functions/logger');
const admin = require('firebase-admin');
const { korning } = require('./vakt.js');
const { telefoner, hamtaKonton } = require('./atkomst.js');
const { korningAnsokan } = require('./ansokan.js');
const { korningRensning } = require('./rensning.js');
const { korningPaminn } = require('./paminn.js');
const { korningPist } = require('./pistvakt.js');

admin.initializeApp({ databaseURL: 'https://snoprognos-default-rtdb.europe-west1.firebasedatabase.app' });

// Appens adress. Notisen öppnar larmsidan, ansökningarna (vy 'admin'),
// anslagstavlan med stängningarna (vy 'anslag') eller vyn där man följer
// pistmaskinen (vy 'folj').
const APP = 'https://snow.pettersson.app/#larm';
const APP_ADMIN = 'https://snow.pettersson.app/#admin';
const APP_ANSLAG = 'https://snow.pettersson.app/#anslag';
const APP_FOLJ = 'https://snow.pettersson.app/#folj';

// Alla telefoner som hör till någon med åtkomst: den som slagit på notiser i
// appen OCH fortfarande står under /members med bekräftad adress, eller har
// en rad under /atkomst. Tas någon bort slutar notiserna direkt, utan att
// någon behöver städa i /notis. Vem som är vad, och vilka telefoner som ska
// ha systemlarmen (larm), avgörs i atkomst.js. Kontot som inte finns längre
// får ingenting; alla andra fel kastas vidare, så att körningen avbryts och
// notisen ligger kvar i kön.
async function telefonerNu(db, notis) {
  const [membersS, atkomstS] = await Promise.all([db.ref('members').get(), db.ref('atkomst').get()]);
  const konton = await hamtaKonton(Object.keys(notis || {}), uid => admin.auth().getUser(uid));
  return telefoner(notis, konton, membersS.val(), atkomstS.val());
}

// Bara data, ingen färdig notis: service workern (app/sw.js) visar den
// själv. Då kan den byta ut en notis med samma tagg och öppna rätt sida, och
// det behövs inget Firebase-bibliotek i service workern. vy säger vilken vy
// trycket ska öppna ('larm', 'admin', 'anslag' eller 'folj'); service workern
// väljer själv adressen efter den. ttl är hur många sekunder notisen får vänta
// på en telefon utan nät, annars en timme.
function meddelande(token, s) {
  const vy = s.vy === 'admin' || s.vy === 'anslag' || s.vy === 'folj' ? s.vy : 'larm';
  const url = vy === 'admin' ? APP_ADMIN : vy === 'anslag' ? APP_ANSLAG : vy === 'folj' ? APP_FOLJ : APP;
  return {
    token,
    data: { titel: s.titel, text: s.text || '', tag: s.tag, tyst: s.tyst ? '1' : '0', vy, url },
    webpush: {
      // Hög prioritet väcker en telefon som sparar ström. En tyst notis om
      // att något gått över behöver inte det.
      headers: { Urgency: s.tyst ? 'normal' : 'high', TTL: String(Number.isFinite(s.ttl) ? Math.round(s.ttl) : 3600) },
      fcmOptions: { link: url }
    }
  };
}

// Svarar { framme, svar }. framme = minst en telefon fick notiserna, eller
// det fanns ingen att skicka till. Är framme falskt provar vakt.js igen nästa
// minut. Fick några men inte alla dem skickas de inte om: de som fick dem
// skulle då få samma larm en gång till.
// iLogg säger vad som skrivs i loggen om varje notis: rubriken för larmen,
// men bara taggen för ansökningarna, där rubriken är ett namn.
async function skicka(db, till, notiser, iLogg = s => s.titel) {
  const svar = [];
  let ok = 0, tillfalliga = 0;
  if (!till.length || !notiser.length) return { framme: true, svar };
  const msgs = [], vem = [];
  for (const s of notiser) for (const t of till) { msgs.push(meddelande(t.token, s)); vem.push(t); }
  // Högst 500 per anrop.
  for (let i = 0; i < msgs.length; i += 500) {
    const r = await admin.messaging().sendEach(msgs.slice(i, i + 500));
    // Loggas varje gång: utan det går det inte att se om en notis som inte
    // kom fram stannade hos oss, hos FCM eller i telefonen (26 november).
    console.log('FCM svarade: ' + r.successCount + ' ok, ' + r.failureCount + ' fel, ' + notiser.map(iLogg).join(' / '));
    const bort = {};
    r.responses.forEach((x, j) => {
      if (x.success) { ok++; return; }
      const code = x.error && x.error.code;
      const t = vem[i + j];
      // Appen avinstallerad eller notiser avslagna i telefonen: adressen
      // gäller inte längre och tas bort.
      if (code === 'messaging/registration-token-not-registered' || code === 'messaging/invalid-registration-token')
        bort['notis/' + t.uid + '/' + t.enhet] = null;
      else { tillfalliga++; logger.warn('Notisen gick inte fram', { code, uid: t.uid }); }
    });
    svar.push(...r.responses.map(x => x.success ? 'ok' : String(x.error && (x.error.code + ' ' + x.error.message)).slice(0, 300)));
    if (Object.keys(bort).length) await db.ref().update(bort);
  }
  return { framme: ok > 0 || tillfalliga === 0, svar };
}

exports.vakt = onSchedule({
  schedule: 'every 1 minutes',
  timeZone: 'Europe/Stockholm',
  region: 'europe-west1',
  // En körning åt gången, och ingen omkörning av en som misslyckats: nästa
  // minut kommer ändå, och en omkörning kan skicka samma notis två gånger.
  maxInstances: 1,
  retryCount: 0,
  memory: '256MiB',
  timeoutSeconds: 50
}, async () => {
  const db = admin.database();
  const nu = Date.now();
  const k = await korning({
    las: async () => {
      const [liveS, lageS, notisS] = await Promise.all([db.ref('live').get(), db.ref('larmlage').get(), db.ref('notis').get()]);
      return { live: liveS.val(), lage: lageS.val(), notis: notisS.val() };
    },
    skriv: upd => db.ref().update(upd),
    // Alla telefoner med åtkomst hämtas, också de som valt bort larmen:
    // provnotisen nedan ska gå till dem med. Larmen går bara till dem som
    // ska ha dem (medlemmar tills de stänger av, volontärer om de slagit på).
    mottagare: notis => telefonerNu(db, notis),
    skicka: (alla, notiser) => skicka(db, alla.filter(t => t.larm), notiser)
  }, nu);
  const till = k.till.filter(t => t.larm);
  if (!k.framme) logger.warn('Notiserna gick inte fram och provas igen nästa minut', { notiser: k.ko.map(s => s.titel) });

  // Provnotis: appens knapp sätter prov på sin egen telefon. Den går bara dit.
  const prov = k.till.filter(t => Number.isFinite(t.prov));
  for (const t of prov) {
    const { svar } = await skicka(db, [t], [{ tag: 'prov', titel: 'Provnotis från Snökoll', text: (t.larm ? 'Larmen' : 'Notiserna') + ' kommer fram till den här telefonen.', tyst: false }]);
    await db.ref('notis/' + t.uid + '/' + t.enhet + '/prov').remove();
    // Senaste provets svar från FCM, så att man kan se om en provnotis som
    // inte kom fram stannade hos FCM eller i telefonen. Ingen adress sparas.
    await db.ref('larmlage/prov').set({ ts: nu, telefon: t.enhet, svar: svar.join(' | ') || 'inget skickat' });
  }
  if (k.ko.length && k.framme) logger.info('Skickade', { notiser: k.ko.map(s => s.titel), telefoner: till.length, omforsok: k.omforsok });
});

/* ---------- notis till administratörerna när någon söker behörighet ----------
   En egen funktion, skild från larmvakten: går något fel här ska larmen
   inte påverkas. Logiken, och spärrarna mot att någon plingar i onödan, står
   i ansokan.js. Går på klocka som de andra vakterna, och inte på en
   händelse i databasen: då behövs inga nya tjänster eller roller i
   projektet, och en notis som inte gått fram provas igen av sig själv. */
exports.ansokanvakt = onSchedule({
  schedule: 'every 5 minutes',
  timeZone: 'Europe/Stockholm',
  region: 'europe-west1',
  maxInstances: 1,
  retryCount: 0,
  memory: '256MiB',
  timeoutSeconds: 120
}, async () => {
  const db = admin.database();
  const k = await korningAnsokan({
    las: async () => {
      const [ansokanS, lageS] = await Promise.all([db.ref('ansokan').get(), db.ref('ansokanlage').get()]);
      return { ansokan: ansokanS.val(), lage: lageS.val() };
    },
    skriv: upd => db.ref().update(upd),
    // Administratörernas telefoner, oavsett valet för systemlarm: en ansökan
    // är inget larm. Notiserna läses först när det finns något att skicka.
    adminer: async () => (await telefonerNu(db, (await db.ref('notis').get()).val())).filter(t => t.roll === 'admin'),
    skicka: (till, notiser) => skicka(db, till, notiser, s => s.tag)
  }, Date.now());
  // Bara antal i loggen, aldrig namn.
  if (!k.framme) logger.warn('Notisen om en ansökan gick inte fram och provas igen om fem minuter');
  else if (k.ko.length) logger.info('Notis om ansökan skickad', { nya: k.r.nya.length, telefoner: k.till.length, omforsok: k.omforsok });
});

/* ---------- påminnelse om en stängning utan öppningstid ----------
   Står spåret som "Stängt tills vidare" i tre dygn får administratörerna
   en notis, och sedan var tredje dygn (paminn.js). En egen funktion, som
   ansökningarnas: går något fel här ska larmen inte påverkas. Den läser
   bara stängningarna under /publikt/oppet och sitt eget minne, och ändrar
   aldrig en stängning. */
exports.oppetvakt = onSchedule({
  schedule: 'every 30 minutes',
  timeZone: 'Europe/Stockholm',
  region: 'europe-west1',
  maxInstances: 1,
  retryCount: 0,
  memory: '256MiB',
  timeoutSeconds: 120
}, async () => {
  const db = admin.database();
  const k = await korningPaminn({
    las: async () => {
      const [oppetS, lageS] = await Promise.all([db.ref('publikt/oppet').get(), db.ref('oppetlage').get()]);
      return { oppet: oppetS.val(), lage: lageS.val() };
    },
    skriv: upd => db.ref().update(upd),
    // Administratörernas telefoner, oavsett valet för systemlarm, som för ansökningarna.
    adminer: async () => (await telefonerNu(db, (await db.ref('notis').get()).val())).filter(t => t.roll === 'admin'),
    skicka: (till, notiser) => skicka(db, till, notiser, s => s.tag)
  }, Date.now());
  if (!k.framme) logger.warn('Påminnelsen om stängningen gick inte fram och provas igen om en halvtimme');
  else if (k.ko.length) logger.info('Påminnelse om stängning skickad', { stangningar: k.r.nya.length, telefoner: k.till.length, omforsok: k.omforsok });
});

/* ---------- notis till alla när spårningen börjar ----------
   Alla med åtkomst, också volontärerna, får en notis när föraren har valt
   Spåra, och trycket öppnar vyn där man följer maskinen. När den går, och
   när den inte går (en per spårning, tyst 22:30–06:00), står i pistvakt.js.
   En egen funktion: går något fel här ska larmen inte påverkas. Den läser
   läget och uppdraget (/pist/nu) och sitt eget minne, och skriver bara i
   minnet. Notiserna och medlemmarna läses först när det finns något att
   skicka. */
exports.pistvakt = onSchedule({
  schedule: 'every 1 minutes',
  timeZone: 'Europe/Stockholm',
  region: 'europe-west1',
  maxInstances: 1,
  retryCount: 0,
  memory: '256MiB',
  timeoutSeconds: 50
}, async () => {
  const db = admin.database();
  const k = await korningPist({
    las: async () => {
      const [nuS, lageS] = await Promise.all([db.ref('pist/nu').get(), db.ref('pistlage').get()]);
      return { nu: nuS.val(), lage: lageS.val() };
    },
    skriv: upd => db.ref().update(upd),
    mottagare: async () => (await telefonerNu(db, (await db.ref('notis').get()).val())).filter(t => t.pist),
    skicka: (till, notiser) => skicka(db, till, notiser, s => s.tag)
  }, Date.now());
  if (!k.framme) logger.warn('Notisen om spårningen gick inte fram och provas igen nästa minut');
  else if (k.ko.length) logger.info('Notis om spårningen skickad', { telefoner: k.till.length });
});

/* ---------- rensningen: tolv månader utan användning ----------
   Klockan 04 den första i varje månad. Vad som tas bort, och när rensningen
   avstår, står i rensning.js. Loggen och /rensningslage får bara antal. */
exports.rensning = onSchedule({
  schedule: '0 4 1 * *',
  timeZone: 'Europe/Stockholm',
  region: 'europe-west1',
  maxInstances: 1,
  retryCount: 0,
  memory: '256MiB',
  timeoutSeconds: 300
}, async () => {
  const db = admin.database();
  const r = await korningRensning({
    las: async () => {
      const [kontakt, atkomst, notis, ansokan, members] = await Promise.all(['kontakt', 'atkomst', 'notis', 'ansokan', 'members'].map(g => db.ref(g).get()));
      return { kontakt: kontakt.val(), atkomst: atkomst.val(), notis: notis.val(), ansokan: ansokan.val(), members: members.val() };
    },
    konton: uids => hamtaKonton(uids, uid => admin.auth().getUser(uid)),
    skriv: upd => db.ref().update(upd)
  }, Date.now());
  if (r.avbruten) logger.error('Rensningen avbröts utan att ta bort något: misstänkt många konton saknas hos inloggningen', r.antal);
  else logger.info('Rensning efter tolv månader utan användning', r.antal);
});

/* ---------- notiser till gästerna på den publika sidan ----------
   En egen funktion, skild från larmvakten: går något fel här ska larmen
   till snögruppen inte påverkas. Logiken står i gast.js. Gästernas
   telefoner nås med vanlig webbnotis (Web Push) och inte FCM, så att den
   publika sidan inte behöver något Firebase-bibliotek. Samma vakt säger
   till när spåret stängs (/publikt/oppet, räknat av oppet.js). Nyckelparets
   hemliga del är en hemlighet i Firebase (GAST_VAPID_PRIVAT) och står
   aldrig i repot. */
const { defineSecret } = require('firebase-functions/params');
const webpush = require('web-push');
const gast = require('./gast.js');
const GAST_VAPID_PRIVAT = defineSecret('GAST_VAPID_PRIVAT');
const GAST_VAPID_PUBLIK = 'BOJOx34dc_EdTgnJx9lYE2uYmiUMMQqmsFtRRfq-9TmlsqmObNg9mkAKC68tO57w32HA6E4-j7LPPiv6CiHLrrU';
const GAST_SIDA = 'https://skidspar.pettersson.app';

// Skickar till alla gäster som slagit på notiser. En adress som inte längre
// gäller (404/410: notiserna avslagna eller sidan borttagen) tas bort.
async function skickaGast(db, prenum, notiser) {
  const till = Object.entries(prenum || {}).filter(([, p]) => p && gast.adressOk(p.e) && typeof p.k === 'string' && typeof p.a === 'string');
  if (!till.length || !notiser.length) return { framme: true };
  const opt = { TTL: 12 * 3600, urgency: 'normal', vapidDetails: { subject: GAST_SIDA, publicKey: GAST_VAPID_PUBLIK, privateKey: GAST_VAPID_PRIVAT.value() } };
  let ok = 0, tillfalliga = 0;
  const bort = {};
  for (const s of notiser) {
    const data = JSON.stringify({ titel: s.titel, text: s.text, tag: s.tag });
    for (let i = 0; i < till.length; i += 50) {
      await Promise.all(till.slice(i, i + 50).map(async ([uid, p]) => {
        try { await webpush.sendNotification({ endpoint: p.e, keys: { p256dh: p.k, auth: p.a } }, data, opt); ok++; }
        catch (e) {
          if (e && (e.statusCode === 404 || e.statusCode === 410)) bort['publikNotis/' + uid] = null;
          else { tillfalliga++; logger.warn('Gästnotisen gick inte fram', { status: e && e.statusCode, tjanst: String(p.e).split('/')[2] }); }
        }
      }));
    }
  }
  if (Object.keys(bort).length) await db.ref().update(bort);
  console.log('Gästnotiser: ' + ok + ' ok, ' + tillfalliga + ' fel, ' + Object.keys(bort).length + ' borttagna, ' + notiser.map(s => s.titel).join(' / '));
  return { framme: ok > 0 || tillfalliga === 0 };
}

exports.gastvakt = onSchedule({
  schedule: 'every 5 minutes',
  timeZone: 'Europe/Stockholm',
  region: 'europe-west1',
  maxInstances: 1,
  retryCount: 0,
  memory: '256MiB',
  timeoutSeconds: 120,
  secrets: [GAST_VAPID_PRIVAT]
}, async () => {
  const db = admin.database();
  const k = await gast.korningGast({
    las: async () => {
      const [pubS, lageS, prenumS] = await Promise.all([db.ref('publikt').get(), db.ref('gastlage').get(), db.ref('publikNotis').get()]);
      return { pub: pubS.val(), lage: lageS.val(), prenum: prenumS.val() };
    },
    skriv: upd => db.ref().update(upd),
    vader: async () => {
      const r = await fetch(gast.VADER_URL, { signal: AbortSignal.timeout(10000) });
      if (!r.ok) throw new Error('Open-Meteo svarade ' + r.status);
      return r.json();
    },
    skicka: (prenum, notiser) => skickaGast(db, prenum, notiser)
  }, Date.now());
  if (!k.framme) logger.warn('Gästnotiserna gick inte fram och provas igen om fem minuter', { notiser: k.ko.map(s => s.titel) });
});

/* ---------- prognosloggen: yr, SMHI och Open-Meteo en gång i timmen ----------
   Sparar de tre prognoserna för spåret under /prognosLogg, så att
   våttemperaturen kan jämföras mot kanonerna efter några veckor (beslutat av
   Kristian 14 december 2026). Vad som sparas står i prognoslogg.js. En egen
   funktion, skild från larmen: går en vädertjänst inte påverkas inget annat.
   Tjugo över varje hel timme. yr:s anrop bär avsändaren som yr kräver; de
   andra går utan. */
const prognoslogg = require('./prognoslogg.js');
exports.prognoslogg = onSchedule({
  schedule: '20 * * * *',
  timeZone: 'Europe/Stockholm',
  region: 'europe-west1',
  maxInstances: 1,
  retryCount: 0,
  memory: '256MiB',
  timeoutSeconds: 120
}, async () => {
  const r = await prognoslogg.korningLogg({
    hamta: async (url, rubriker) => {
      const svar = await fetch(url, { headers: rubriker, signal: AbortSignal.timeout(20000) });
      if (!svar.ok) throw new Error('svar ' + svar.status);
      return svar.json();
    },
    skriv: upd => admin.database().ref().update(upd)
  }, Date.now());
  if (Object.keys(r.fel).length) logger.warn('Prognosloggen: några källor gick inte', r.fel);
});

/* ---------- besöksräkningen ----------
   Projektets enda funktion som går att nå från nätet. Sidorna anmäler ett
   besök till sin egen adress (/api/hej), och Hosting leder anropet hit
   (firebase.json och firebase.publik.json). Vad som räknas, vad som sparas
   och allt som skyddar mot missbruk står i besok.js; här finns bara
   kopplingen. Funktionen läser ingenting ur driften och svarar aldrig med
   någon data: alla anmälningar får samma tomma svar.
   Besökarens nätadress används bara för att räkna fram ett avtryck. Den
   sparas aldrig, och den får aldrig skrivas i loggen: logga aldrig
   rubrikerna, kroppen eller ett fel i sin helhet härifrån. */
const { onRequest } = require('firebase-functions/v2/https');
const besok = require('./besok.js');
const besokMinne = new Map();      // dygnets nyckel, så att den inte läses för varje besök
const besokSagt = new Set();       // varningar som redan skrivits i loggen i dag
function besokIo(db) {
  return {
    minne: besokMinne,
    las: async vag => (await db.ref(vag).get()).val(),
    transaktion: async (vag, f) => (await db.ref(vag).transaction(f, undefined, false)).snapshot.val(),
    oka: upd => db.ref().update(Object.fromEntries(Object.entries(upd).map(([vag, n]) => [vag, admin.database.ServerValue.increment(n)]))),
    skriv: upd => db.ref().update(upd),
    konton: uids => hamtaKonton(uids, uid => admin.auth().getUser(uid)),
    // Medlemslistan har adresser, inte id: kontot slås upp på adressen.
    kontonEpost: adresser => hamtaKonton(adresser, a => admin.auth().getUserByEmail(a))
  };
}
// Saknas det Hosting ska skicka med (värdnamnet, nätadressen) räknas inget.
// Det sägs en gång per dygn, utan några uppgifter om anropet.
const BESOK_VARNA = { ingang: 'Anmälan om besök utan värdnamn från Hosting: räknas inte', adress: 'Anmälan om besök utan nätadress i rubrikerna: räknas inte' };

exports.besok = onRequest({
  region: 'europe-west1',
  // Öppen för alla: det är sidornas besökare som anropar den, utan inloggning.
  invoker: 'public',
  cors: false,
  maxInstances: 3,
  concurrency: 40,
  memory: '256MiB',
  timeoutSeconds: 15
}, async (req, res) => {
  let svar;
  try {
    svar = await besok.taEmot(besokIo(admin.database()), { metod: req.method, rubriker: req.headers, kropp: req.rawBody, ip: req.ip }, Date.now());
  } catch (e) {
    // Bara felets kod: meddelandet kan innehålla en sökväg med ett avtryck.
    logger.error('Besöksräkningen gick inte', { kod: String(e && e.code || 'okänt').slice(0, 60) });
    svar = { status: 204, rubriker: {}, orsak: 'fel' };
  }
  const varna = BESOK_VARNA[svar.orsak], dag = besok.svTid(Date.now()).dag;
  if (varna && !besokSagt.has(dag + svar.orsak)) {
    for (const k of [...besokSagt]) if (!k.startsWith(dag)) besokSagt.delete(k);
    besokSagt.add(dag + svar.orsak); logger.warn(varna);
  }
  res.set(Object.assign({ 'Cache-Control': 'no-store' }, svar.rubriker)).status(svar.status).end();
});

/* Natten: gårdagens avtryck och nyckel tas bort, och antalet aktiva konton
   sparas (bara antal). Kvart över tre, när dygnet säkert är slut också
   natten då klockan ställs om. */
exports.besoksnatt = onSchedule({
  schedule: '15 3 * * *',
  timeZone: 'Europe/Stockholm',
  region: 'europe-west1',
  maxInstances: 1,
  retryCount: 0,
  memory: '256MiB',
  timeoutSeconds: 120
}, async () => {
  const r = await besok.korningNatt(besokIo(admin.database()), Date.now());
  logger.info('Besöksräkningen: natten', { rensadeDygn: r.rensade, konton: r.konton });
});
