/* Besöksräkningen (docs/besoksrakning.md): hur många som besöker spårkartan
   och appen, utan kakor, utan något sparat i telefonen och utan tredje part.

   Sidan anmäler ett besök med ett anrop till sin egen adress (/api/hej), som
   Hosting leder hit. Här avgörs allt: vad som är ett besök, vem som är en ny
   besökare, och vad som får sparas.

   Det som sparas:
   - /besok/dag/{dag}: dagens summor (svensk tid). Bara antal: besök, olika
     besökare, per timme, per ingång, per del och varifrån. Timme, ingång
     och källa räknas också per yta (yta/{yta}/tim, in och ref, från 11
     december), så att spårkartan och appen går att visa var för sig. Läses
     bara av administratörer. Sparas tills vidare.
   - /besok/konton/{dag}: hur många konton med åtkomst som använt appen
     senaste dygnet, 7 och 30 dygnen. Bara antal, aldrig vilka.
   - /besokRa/nyckel/{dag} och /besokRa/avtryck/{dag}/{avtryck}: dygnets
     slumpade nyckel och besökarnas avtryck. Ingen klient kan läsa eller
     skriva där, och allt utom dagens tas bort natten efter (korningNatt).
   Timmarna heter h00–h23: rena siffror som nycklar gör databasen om till
   en lista när den läses.

   Avtrycket är HMAC av nätadressen och webbläsarens namn med dygnets nyckel.
   Det går inte att räkna tillbaka, och samma besökare får ett annat avtryck
   nästa dygn. NÄTADRESSEN SPARAS ALDRIG OCH SKRIVS ALDRIG I LOGGEN: den finns
   bara i minnet medan avtrycket räknas fram.

   Filen rör inte Firebase. Allt in och ut går genom io
   (node --test besok.test.js):

     io.las(vag)             -> värdet på en sökväg
     io.transaktion(vag, f)  -> f(nuvarande) ger det nya värdet, eller
                                undefined för att låta bli. Svarar värdet som
                                står där efteråt.
     io.oka({vag: n})        -> räknar upp flera tal i en skrivning
     io.skriv({vag: värde})  -> sparar flera sökvägar i en skrivning
     io.minne                -> en Map som lever mellan anropen (dygnets nyckel)
   och för natten dessutom:
     io.konton(uids)         -> { uid: konto eller null }, som atkomst.hamtaKonton
     io.kontonEpost(adresser)-> { adress: konto eller null } */

'use strict';
const crypto = require('node:crypto');
const net = require('node:net');
const { roll, nyckel } = require('./atkomst.js');
const { anvand } = require('./rensning.js');

const MIN = 60e3, DYGN = 24 * 3600e3;
// Samma besökare räknas högst en gång per halvtimme och yta.
const PAUS_MS = 30 * MIN;
const KROPP_MAX = 300;
const STADA_DYGN = 40;
/* Taken per dygn. Över dem räknas inget nytt av den sorten: en ny ingång
   eller en ny källa blir "annan", en ny besökare räknas som besök men inte
   som besökare, och över besökstaket räknas ingenting. Det är skyddet mot
   att någon fyller databasen eller siffrorna med skräp. */
const TAK = { besok: 50000, avtryck: 10000, ingangar: 12, kallor: 30 };
// Ytorna, och delarna en anmälan får nämna. Allt annat kastas.
const YTOR = {
  karta: ['karta'],
  app: ['login', 'start', 'sno', 'pist', 'plan', 'bem', 'admin', 'profil']
};
/* Andra webbplatser som får anmäla besök hit (en sida som inte ligger på
   vår egen Hosting, som Snöprognos på GitHub Pages). Ursprunget, och ytan
   besöken räknas som. Ytan måste också finnas i YTOR. Tom tills vidare. */
const URSPRUNG = {};

const SV = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
// Dygnet och timmen i svensk tid, också över sommartidens byten.
function svTid(ms) {
  const d = {};
  for (const p of SV.formatToParts(new Date(ms))) d[p.type] = p.value;
  return { dag: d.year + '-' + d.month + '-' + d.day, tim: String(d.hour).padStart(2, '0').slice(-2) };
}
const DAG_RE = /^20[0-9]{2}-[01][0-9]-[0-3][0-9]$/;

/* Ett värdnamn, snävt: gemener, siffror och bindestreck, minst en punkt,
   högst 80 tecken. Allt annat blir tomt. En port i slutet tas bort. */
const VARD_RE = /^(?=.{4,80}$)[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?){1,6}$/;
function vard(s) {
  if (Array.isArray(s)) s = s[0];
  if (typeof s !== 'string') return '';
  s = s.split(',')[0].trim().toLowerCase().replace(/:\d{1,5}$/, '').replace(/\.$/, '');
  return VARD_RE.test(s) ? s : '';
}
// Nycklar i databasen tål inte punkt.
const dbNyckel = v => v.split('.').join(',');
// Firebases förhandskanaler (webbplats--kanal-xxxx.web.app) räknas inte.
const forhand = v => /--/.test(v) && /\.(web\.app|firebaseapp\.com)$/.test(v);

/* Besökarens nätadress ur det Hosting skickar med, och vilken rubrik den kom
   ur (räknas, så att det går att se efter utläggningen att rätt rubrik
   används). Adressen lämnar aldrig den här filen. */
const forsta = x => String(Array.isArray(x) ? x[0] : x == null ? '' : x).split(',')[0].trim();
function adress(h, ip) {
  for (const [kalla, v] of [['fastly', forsta(h['fastly-client-ip'])], ['xff', forsta(h['x-forwarded-for'])], ['ip', forsta(ip)]])
    if (v && net.isIP(v) !== 0) return { ip: v, kalla };
  return null;
}

// Välkända bottar, och allt som inte kallar sig en vanlig webbläsare.
const BOT_RE = /(?<!cu)bot|crawl|spider|slurp|facebookexternalhit|preview|headless|lighthouse|pagespeed|pingdom|uptime|monitor|curl|wget|python|java\/|go-http|okhttp|node|axios|scrapy|phantom|selenium|playwright|puppeteer|inspect/i;
const arBot = ua => typeof ua !== 'string' || !/^Mozilla\/5\.0 /.test(ua) || BOT_RE.test(ua);

function avtryckAv(nyckelB64, ip, ua) {
  return crypto.createHmac('sha256', Buffer.from(nyckelB64, 'base64')).update(ip + '\n' + String(ua).slice(0, 400)).digest('base64url').slice(0, 22);
}
const nyNyckel = () => crypto.randomBytes(32).toString('base64');
const NYCKEL_RE = /^[A-Za-z0-9+/]{43}=$/;

// Dygnets nyckel: skapas av den första anmälan, och är sedan samma för alla.
async function nyckelFor(io, dag) {
  const m = io.minne;
  if (m && m.has(dag)) return m.get(dag);
  const k = await io.transaktion('besokRa/nyckel/' + dag, nu => typeof nu === 'string' && NYCKEL_RE.test(nu) ? nu : nyNyckel());
  if (typeof k !== 'string' || !NYCKEL_RE.test(k)) throw new Error('dygnets nyckel gick inte att skapa');
  if (m) { for (const d of m.keys()) if (d !== dag) m.delete(d); m.set(dag, k); }
  return k;
}

/* Märkta länkar, per yta: det som får stå efter frågetecknet i en länk vi
   själva delar, och som räknas som källa. 'fb' är länken klubben delar på
   Facebook (Dela på anslagstavlan i Snökoll, skidspar.pettersson.app/?fb).
   Sidan skickar bara ordet, aldrig adressen. */
const MARKEN = { karta: ['fb'] };

/* Kroppen: { y: yta, d: del, r: varifrån (värdnamn eller tomt), a: 1 om
   sidan redan var öppen, k: märkningen i länken (bara när den finns) }.
   Svarar null för allt som inte är precis det. */
function tolka(kropp) {
  if (Buffer.isBuffer(kropp)) { if (kropp.length > KROPP_MAX) return null; kropp = kropp.toString('utf8'); }
  if (typeof kropp !== 'string' || !kropp || kropp.length > KROPP_MAX) return null;
  let o; try { o = JSON.parse(kropp); } catch (e) { return null; }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  if (!Object.keys(o).every(k => ['y', 'd', 'r', 'a', 'k'].includes(k))) return null;
  if (typeof o.y !== 'string' || !Object.hasOwn(YTOR, o.y) || typeof o.d !== 'string' || !YTOR[o.y].includes(o.d)) return null;
  if (o.r !== undefined && typeof o.r !== 'string') return null;
  if (o.a !== undefined && o.a !== 0 && o.a !== 1) return null;
  if (o.k !== undefined && (!Object.hasOwn(MARKEN, o.y) || !MARKEN[o.y].includes(o.k))) return null;
  return { y: o.y, d: o.d, r: o.r || '', ater: o.a === 1, k: o.k || '' };
}
/* Varifrån besöket kom, som nyckel: 'ater' (sidan var redan öppen), 'fb'
   (länken klubben delar på Facebook, vad webbläsaren än säger om källan),
   'direkt' (ingen källa, eller den egna webbplatsen), ett värdnamn, eller
   'annan'. Bara värdnamnet, aldrig hela adressen; www. och m. framför tas
   bort. Ett värdnamn har alltid ett kommatecken som nyckel, så de fasta
   orden kan aldrig förväxlas med ett. */
function kallaAv(a, ingang) {
  if (a.ater) return 'ater';
  if (a.k === 'fb') return 'fb';
  if (!a.r) return 'direkt';
  const v = vard(a.r);
  if (!v) return 'annan';
  if (v === ingang) return 'direkt';
  return dbNyckel(v.replace(/^(www|m|l|lm|mobile)\.(?=.+\.)/, ''));
}
// En ny nyckel över taket blir 'annan'. De fasta orden räknas inte mot taket.
const FASTA = ['annan', 'direkt', 'ater', 'fb'];
function underTak(k, finns, tak) {
  finns = finns && typeof finns === 'object' ? finns : {};
  if (FASTA.includes(k) || Object.hasOwn(finns, k)) return k;
  return Object.keys(finns).filter(x => !FASTA.includes(x)).length >= tak ? 'annan' : k;
}

const svar = (status, orsak, rubriker) => ({ status, orsak: orsak || '', raknat: false, rubriker: rubriker || {} });

/* En anmälan. fraga = { metod, rubriker, kropp, ip }, rubrikerna med gemener
   som Node ger dem. Svarar { status, rubriker, raknat, orsak }: alla POST
   får 204 vad som än hände, så att svaret inte säger något om räkningen. */
async function taEmot(io, fraga, nu, opt) {
  const ursprungOk = (opt && opt.ursprung) || URSPRUNG, tak = Object.assign({}, TAK, opt && opt.tak);
  const h = (fraga && fraga.rubriker) || {}, metod = String(fraga && fraga.metod || '').toUpperCase();
  const ursprung = forsta(h.origin);
  const annanYta = Object.hasOwn(ursprungOk, ursprung) ? ursprungOk[ursprung] : null;
  const cors = annanYta ? { 'Access-Control-Allow-Origin': ursprung, Vary: 'Origin' } : {};
  if (metod === 'OPTIONS') {
    return annanYta ? svar(204, 'fraga', Object.assign({ 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' }, cors)) : svar(403, 'ursprung');
  }
  if (metod !== 'POST') return svar(405, 'metod', { Allow: 'POST' });

  /* Ingången: värdnamnet besökaren öppnade sidan på, som Hosting skickar
     det. Aldrig ur kroppen. Ursprunget (som webbläsaren sätter) ska vara
     samma webbplats, eller stå i listan över andra som får anmäla. */
  let ingang = vard(h['x-forwarded-host']) || vard(h['x-fh-requested-host']);
  if (!ingang) return svar(204, 'ingang');
  const m = /^https:\/\/([^/]+)$/.exec(ursprung);
  const uVard = m ? vard(m[1]) : '';
  if (annanYta) ingang = uVard;
  if (!uVard || uVard !== ingang) return svar(204, 'ursprung', cors);
  if (forhand(ingang)) return svar(204, 'forhand', cors);

  // Hela namnet: det innehåller kommatecken, så det får inte kortas som en lista.
  const ua = Array.isArray(h['user-agent']) ? h['user-agent'][0] : h['user-agent'];
  if (arBot(ua)) return svar(204, 'bot', cors);
  const a = tolka(fraga.kropp);
  if (!a || (annanYta && a.y !== annanYta)) return svar(204, 'falt', cors);
  const adr = adress(h, fraga.ip);
  if (!adr) return svar(204, 'adress', cors);

  const { dag, tim } = svTid(nu);
  const avtryck = avtryckAv(await nyckelFor(io, dag), adr.ip, ua);
  const summa = (await io.las('besok/dag/' + dag)) || {};
  if ((summa.n || 0) >= tak.besok) return svar(204, 'tak', cors);

  /* Halvtimmen, och om besökaren är ny i dag. Är taket för avtryck nått
     sparas inga nya: besöket räknas, men inte som en ny besökare. */
  const vag = 'besokRa/avtryck/' + dag + '/' + avtryck;
  let utfall = '';
  if ((summa.u || 0) >= tak.avtryck && !(await io.las(vag))) utfall = 'fullt';
  else await io.transaktion(vag, sist => {
    const s = sist && typeof sist === 'object' ? sist : null;
    if (s && typeof s[a.y] === 'number' && nu - s[a.y] < PAUS_MS && nu >= s[a.y]) { utfall = 'nyss'; return undefined; }
    utfall = !s ? 'ny' : typeof s[a.y] === 'number' ? 'igen' : 'nyYta';
    return Object.assign({}, s, { [a.y]: nu });
  });
  if (utfall === 'nyss') return svar(204, 'nyss', cors);

  const bas = 'besok/dag/' + dag + '/', upp = {};
  const plus = k => { upp[bas + k] = 1; };
  plus('n'); plus('yta/' + a.y + '/n'); plus('tim/h' + tim); plus('del/' + a.d); plus('adr/' + adr.kalla);
  const ingK = underTak(dbNyckel(ingang), summa.in, tak.ingangar), kalK = underTak(kallaAv(a, ingang), summa.ref, tak.kallor);
  plus('in/' + ingK); plus('ref/' + kalK);
  /* Samma tre saker en gång till, för ytan: spårkartan och appen visas var
     för sig. Samma nycklar som ovan, så taken gäller här också. */
  const y = 'yta/' + a.y + '/';
  plus(y + 'tim/h' + tim); plus(y + 'in/' + ingK); plus(y + 'ref/' + kalK);
  if (utfall === 'ny') { plus('u'); plus('yta/' + a.y + '/u'); }
  if (utfall === 'nyYta') plus('yta/' + a.y + '/u');
  if (utfall === 'fullt') plus('fullt');
  await io.oka(upp);
  return Object.assign(svar(204, '', cors), { raknat: true, utfall });
}

/* ---------- aktiva konton ----------
   Hur många konton med åtkomst som använt appen senaste dygnet, 7 och 30
   dygnen, ur inloggningens egna tider (som rensningen). Bara antal. Den som
   står i medlemslistan räknas en gång, också om kontot har en rad i
   /atkomst. Gästernas anonyma konton, bryggans konto och maskinens konto
   med lösenord har ingen åtkomst på det sättet och räknas inte. */
function aktivaKonton(inne, kontonUid, kontonEpost, nu) {
  const members = (inne && inne.members) || {}, atkomst = (inne && inne.atkomst) || {};
  const tider = [], sedda = new Set();
  for (const key of Object.keys(members)) {
    const k = (kontonEpost || {})[key];
    if (!k || !roll('', k, members, {}) || nyckel(k.email) !== key || sedda.has(key)) continue;
    sedda.add(key); tider.push(anvand(k));
  }
  for (const uid of Object.keys(atkomst)) {
    const k = (kontonUid || {})[uid];
    if (!k || !roll(uid, k, members, atkomst)) continue;
    const mk = k.email && k.emailVerified ? nyckel(k.email) : '';
    if (mk && Object.hasOwn(members, mk)) { if (sedda.has(mk)) continue; sedda.add(mk); }
    tider.push(anvand(k));
  }
  const inom = d => tider.filter(t => t !== null && nu - t <= d * DYGN).length;
  return { alla: tider.length, d1: inom(1), d7: inom(7), d30: inom(30) };
}

/* Natten: allt under /besokRa utom dagens tas bort (nycklar och avtryck),
   och antalet aktiva konton sparas. Städningen görs först och för sig, så
   att avtrycken försvinner också om kontona inte går att hämta. */
async function korningNatt(io, nu) {
  const { dag } = svTid(nu);
  const nycklar = (await io.las('besokRa/nyckel')) || {};
  /* Dygnen som har en nyckel, och dessutom de senaste 40 dygnen vare sig de
     har en eller inte: skulle en nyckel saknas (någon har städat för hand)
     ska avtrycken bort ändå. */
  const dygn = new Set(Object.keys(nycklar));
  for (let i = 1; i <= STADA_DYGN; i++) dygn.add(svTid(nu - i * DYGN).dag);
  dygn.delete(dag);
  const bort = {};
  for (const d of dygn) { bort['besokRa/nyckel/' + d] = null; bort['besokRa/avtryck/' + d] = null; }
  await io.skriv(bort);
  if (io.minne) for (const d of [...io.minne.keys()]) if (d !== dag) io.minne.delete(d);

  const [members, atkomst] = await Promise.all([io.las('members'), io.las('atkomst')]);
  const inne = { members: members || {}, atkomst: atkomst || {} };
  // Medlemslistans nyckel är adressen med komma i stället för punkt.
  const adresser = Object.fromEntries(Object.keys(inne.members).map(k => [k, k.split(',').join('.')]));
  const [kontonUid, perAdress] = await Promise.all([io.konton(Object.keys(inne.atkomst)), io.kontonEpost(Object.values(adresser))]);
  const kontonEpost = Object.fromEntries(Object.entries(adresser).map(([k, a]) => [k, (perAdress || {})[a] || null]));
  const konton = aktivaKonton(inne, kontonUid, kontonEpost, nu);
  await io.skriv({ ['besok/konton/' + dag]: Object.assign({ ts: nu }, konton) });
  return { dag, rensade: Object.keys(nycklar).filter(d => d !== dag).length, konton };
}

module.exports = { taEmot, korningNatt, aktivaKonton, svTid, vard, dbNyckel, forhand, adress, arBot, avtryckAv, tolka, kallaAv, underTak, nyckelFor,
  PAUS_MS, KROPP_MAX, TAK, YTOR, MARKEN, URSPRUNG, DAG_RE };
