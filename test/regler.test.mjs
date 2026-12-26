/* Prov av databasens regler (firebase/database.rules.json) mot Firebases
   lokala emulator. Ingenting här rör den riktiga databasen: projektet heter
   demo-snokoll och finns bara på den här datorn.

   Körs från repots rot:

     firebase emulators:exec --only database --project demo-snokoll "node --test test/regler.test.mjs"

   Emulatorn kräver Java. Inga npm-paket behövs: provet talar med emulatorn
   över REST. Inloggade användare härmas med osignerade tokens, som bara
   emulatorn godtar. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const HOST = process.env.FIREBASE_DATABASE_EMULATOR_HOST;
if (!HOST) {
  console.error('Emulatorn går inte. Kör:\n  firebase emulators:exec --only database --project demo-snokoll "node --test test/regler.test.mjs"');
  process.exit(1);
}
const NS = 'demo-snokoll-default-rtdb';
const BRYGGA = 'GKqPM6LQz2PRML5ayk4jAqfiaF42';   // bryggans uid, samma som i reglerna

const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
function token(uid, email, extra = {}) {
  const nu = Math.floor(Date.now() / 1000);
  return b64({ alg: 'none', typ: 'JWT' }) + '.' + b64(Object.assign({
    iss: 'https://securetoken.google.com/demo-snokoll', aud: 'demo-snokoll',
    iat: nu, exp: nu + 3600, auth_time: nu, sub: uid, user_id: uid,
    email, email_verified: true,
    firebase: { sign_in_provider: 'google.com', identities: {} }
  }, extra)) + '.';
}
const MEDLEM = token('uid-medlem', 'Medlem.Ett@example.com');
const ANNAN = token('uid-annan', 'annan@example.com');
const ADMIN = token('uid-admin', 'admin@example.com');
const UTANFOR = token('uid-utanfor', 'utanfor@example.com');
const OBEKRAFTAD = token('uid-medlem', 'medlem.ett@example.com', { email_verified: false });
const BRYGGAN = token(BRYGGA, 'brygga@example.com');

const url = (path, tok) => `http://${HOST}/${path.split('/').map(encodeURIComponent).join('/')}.json?ns=${NS}` + (tok && tok !== 'owner' ? '&auth=' + tok : '');
async function anrop(metod, path, tok, data) {
  const r = await fetch(url(path, tok), {
    method: metod,
    headers: Object.assign({ 'Content-Type': 'application/json' }, tok === 'owner' ? { Authorization: 'Bearer owner' } : {}),
    body: data === undefined ? undefined : JSON.stringify(data)
  });
  return { ok: r.ok, status: r.status, val: await r.json().catch(() => null) };
}
const las = (p, t) => anrop('GET', p, t);
const satt = (p, t, d) => anrop('PUT', p, t, d);
const andra = (p, t, d) => anrop('PATCH', p, t, d);
const tabort = (p, t) => anrop('DELETE', p, t);
const far = async (lofte, vad) => { const r = await lofte; assert.ok(r.ok, `${vad}: borde gå, men svaret var ${r.status} ${JSON.stringify(r.val)}`); return r; };
const nekas = async (lofte, vad) => { const r = await lofte; assert.ok(!r.ok && (r.status === 401 || r.status === 403), `${vad}: borde nekas, men svaret var ${r.status}`); };

const NU = Date.now();
const avlas = (uid, x = {}) => Object.assign({ ts: NU - 60000, m3: 73478.4, typ: 'avl', uid, namn: 'Prov' }, x);
const kalib = (uid, x = {}) => Object.assign({ ts: NU - 60000, cm: 120, punkt: 'SN', uid, namn: 'Prov' }, x);
// Nyckeln som S2 handlar om: bryter sig ur onclick="mtRedigera('…')".
const ELAK = "x');alert(1);('";

test.before(async () => {
  const regler = fs.readFileSync(new URL('../firebase/database.rules.json', import.meta.url), 'utf8');
  const r = await fetch(`http://${HOST}/.settings/rules.json?ns=${NS}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: regler });
  assert.ok(r.ok, 'Emulatorn tog inte emot reglerna: ' + await r.text());
});
test.beforeEach(async () => {
  await far(satt('', 'owner', {
    members: {
      'medlem,ett@example,com': { role: 'viewer', name: 'Medlem Ett' },
      'annan@example,com': { role: 'viewer', name: 'Annan' },
      'admin@example,com': { role: 'admin', name: 'Admin' }
    }
  }), 'nollställning');
});

test('utan inloggning går ingenting att läsa', async () => {
  for (const p of ['', 'live', 'hist', 'damm', 'members', 'larmlage', 'vattenTimme', 'notis'])
    await nekas(las(p, null), 'läsa /' + p + ' utan inloggning');
});

test('inloggad utan rad i medlemslistan, eller med obekräftad adress, läser ingenting', async () => {
  for (const p of ['live', 'hist', 'damm', 'vattenTimme', 'larmlage']) {
    await nekas(las(p, UTANFOR), 'läsa /' + p + ' som utomstående');
    await nekas(las(p, OBEKRAFTAD), 'läsa /' + p + ' med obekräftad adress');
  }
  await far(las('damm', MEDLEM), 'läsa /damm som medlem');
});

test('medlem kan inte lägga till sig själv eller göra sig till administratör', async () => {
  await nekas(satt('members/utanfor@example,com', UTANFOR, { role: 'viewer', name: 'x' }), 'lägga till sig själv');
  await nekas(satt('members/medlem,ett@example,com/role', MEDLEM, 'admin'), 'göra sig till administratör');
  await far(satt('members/ny@example,com', ADMIN, { role: 'viewer', name: 'Ny' }), 'administratör lägger till');
});

test('S2: dammens rader måste ha en nyckel av bokstäver, siffror, - och _', async () => {
  await far(satt('damm/avlas/-OabcDEF_123456789ab', MEDLEM, avlas('uid-medlem')), 'avläsning med vanlig nyckel');
  await far(satt('damm/kalib/-OabcDEF_123456789ab', MEDLEM, kalib('uid-medlem')), 'mätning med vanlig nyckel');
  for (const k of [ELAK, 'a b', 'a"b', 'a<b>', 'a=b', 'x'.repeat(41)]) {
    await nekas(satt('damm/avlas/' + k, MEDLEM, avlas('uid-medlem')), 'avläsning med nyckeln ' + k);
    await nekas(satt('damm/kalib/' + k, MEDLEM, kalib('uid-medlem')), 'mätning med nyckeln ' + k);
    await nekas(satt('damm/avlas/' + k, ADMIN, avlas('uid-admin')), 'avläsning med nyckeln ' + k + ' som administratör');
  }
  // Samma sak när flera rader skrivs i ett anrop.
  await nekas(andra('damm/avlas', MEDLEM, { [ELAK]: avlas('uid-medlem') }), 'elak nyckel i ett samlat anrop');
  assert.deepEqual(Object.keys((await las('damm/avlas', 'owner')).val), ['-OabcDEF_123456789ab']);
});

test('S2: en rad med otillåten nyckel som redan finns går att ta bort för en administratör', async () => {
  await far(satt('damm/avlas/' + ELAK, 'owner', avlas('uid-annan')), 'så in en gammal elak rad');
  await nekas(tabort('damm/avlas/' + ELAK, MEDLEM), 'ta bort någon annans rad som medlem');
  await far(tabort('damm/avlas/' + ELAK, ADMIN), 'ta bort som administratör');
  assert.equal((await las('damm/avlas', 'owner')).val, null);
});

test('dammen: man ändrar sitt eget, administratören allt, och ingen skriver i någon annans namn', async () => {
  await far(satt('damm/avlas/rad1', MEDLEM, avlas('uid-medlem')), 'lägga till');
  await far(satt('damm/avlas/rad1', MEDLEM, avlas('uid-medlem', { m3: 73500 })), 'rätta sin egen');
  await nekas(satt('damm/avlas/rad1', ANNAN, avlas('uid-medlem', { m3: 1 })), 'rätta någon annans');
  await nekas(tabort('damm/avlas/rad1', ANNAN), 'ta bort någon annans');
  await far(satt('damm/avlas/rad1', ADMIN, avlas('uid-medlem', { m3: 73501 })), 'administratören rättar, mätaren står kvar');
  await nekas(satt('damm/avlas/rad2', MEDLEM, avlas('uid-annan')), 'ny rad i någon annans namn');
  await nekas(satt('damm/avlas/rad3', MEDLEM, avlas('uid-medlem', { extra: 1 })), 'okänt fält');
  await nekas(satt('damm/avlas/rad4', MEDLEM, avlas('uid-medlem', { typ: 'annat' })), 'okänd typ');
  await nekas(satt('damm/avlas/rad5', UTANFOR, avlas('uid-utanfor')), 'utomstående skriver');
  await far(tabort('damm/avlas/rad1', MEDLEM), 'ta bort sin egen');
});

test('medlemmar kan inte skriva driftdata', async () => {
  for (const p of ['live/meta/ts', 'hist/202611281200', 'vattenTimme/2026112812', 'larmlage/aktiva/brygga/titel', 'larmlage/minne/x'])
    await nekas(satt(p, MEDLEM, 1), 'skriva /' + p + ' som medlem');
  await nekas(satt('live/meta/ts', ADMIN, 1), 'skriva /live som administratör');
});

/* ---------- S6: bryggans konto får fylla på, inte ta bort ---------- */

const SV = { '.sv': 'timestamp' };
// Historikens nyckel: UTC på jämna fem minuter, som bryggan räknar den.
const slot = ms => { const d = new Date(ms - ms % 300000); return d.toISOString().replace(/\D/g, '').slice(0, 12); };
const punkt = (x = {}) => Object.assign({ ts: SV, t: -4.1, tw: -5.2, tryckUt: 24.5, k125: 20.1, k126: 0.1, e: { 'SGC400-3': { t: -5, tw: -6, flode: 8.3, vb: 12.5 } }, flodeSum: 8.3 }, x);

test('S6: bryggan skriver nuläget som förut, hela och bitvis', async () => {
  await far(satt('live', BRYGGAN, {
    meta: { ts: SV, sqlOk: true, version: '13', lasMs: 40, gssTid: '2026-11-28T12:00:00', gssAlder: 20, skrivkonto: true },
    enheter: { 'SGC400-3': { typ: 'S ACCESS 300', tw: -6.2, flode: 8.3, brunn: 7, k415: 6 } },
    pump: { dep12: { tryckUt: 24.5, k125: 20 } }, larm: [{ id: 'x1', text: 'fault' }]
  }), 'hela nuläget (PUT /live)');
  await far(andra('live', BRYGGAN, { 'meta/ts': SV, 'meta/sqlOk': true, 'meta/version': '13', 'meta/lasMs': 35, 'enheter/SGC400-3/tw': -6.4, 'enheter/SGC400-4/tw': null }), 'ändrade fält (PATCH /live)');
  const v = (await las('live', MEDLEM)).val;
  assert.equal(v.enheter['SGC400-3'].tw, -6.4);
  assert.ok(Math.abs(v.meta.ts - Date.now()) < 60000, 'hjärtslaget har molnets klocka');
});

test('S6: hjärtslaget kan inte stämplas in i framtiden', async () => {
  await nekas(andra('live', BRYGGAN, { 'meta/ts': Date.now() + 86400000 }), 'ts ett dygn fram');
  await nekas(satt('live', BRYGGAN, { meta: { ts: Date.now() + 86400000, sqlOk: true } }), 'hela nuläget med ts i framtiden');
  await nekas(andra('live', BRYGGAN, { 'meta/ts': 'nu' }), 'ts som text');
});

test('S6: historiken får nya punkter, och den senaste får skrivas om', async () => {
  const k = slot(Date.now());
  await far(andra('hist', BRYGGAN, { [k]: punkt() }), 'ny punkt (PATCH /hist, som bryggan gör)');
  // Bryggan startas om innan den hunnit spara vilken punkt som var den sista.
  await far(andra('hist', BRYGGAN, { [k]: punkt({ t: -4.3 }) }), 'samma punkt en gång till inom en kvart');
  assert.equal((await las('hist/' + k, MEDLEM)).val.t, -4.3);
});

test('S6: bryggans konto kan inte ta bort eller skriva över historiken', async () => {
  const gammal = slot(Date.now() - 3 * 3600e3), g2 = slot(Date.now() - 2 * 3600e3);
  await far(satt('hist', 'owner', { [gammal]: punkt({ ts: Date.now() - 3 * 3600e3 }), [g2]: punkt({ ts: Date.now() - 2 * 3600e3 }) }), 'så in två gamla punkter');
  await nekas(tabort('hist', BRYGGAN), 'ta bort hela historiken');
  await nekas(satt('hist', BRYGGAN, {}), 'ersätta hela historiken med ingenting');
  await nekas(satt('hist', BRYGGAN, { [slot(Date.now())]: punkt() }), 'ersätta hela historiken med en punkt');
  await nekas(tabort('hist/' + gammal, BRYGGAN), 'ta bort en gammal punkt');
  await nekas(andra('hist', BRYGGAN, { [gammal]: null }), 'ta bort en gammal punkt i ett samlat anrop');
  await nekas(andra('hist', BRYGGAN, { [gammal]: punkt({ t: 99 }) }), 'skriva över en gammal punkt');
  await nekas(satt('hist/' + gammal + '/t', BRYGGAN, 99), 'ändra ett fält i en gammal punkt');
  // Bryggans eget prov (-ProvaMoln): punkten finns inte, och svaret ska vara nej.
  await nekas(tabort('hist/200001010000', BRYGGAN), 'ta bort en punkt som inte finns');
  const kvar = (await las('hist', 'owner')).val;
  assert.deepEqual(Object.keys(kvar).sort(), [gammal, g2].sort());
  assert.equal(kvar[gammal].t, -4.1);
});

test('S6: en historikpunkt måste ha rätt nyckel och en tid som inte ligger i framtiden', async () => {
  await nekas(andra('hist', BRYGGAN, { skrap: punkt() }), 'nyckel som inte är en tid');
  await nekas(andra('hist', BRYGGAN, { '2026112812': punkt() }), 'för kort nyckel');
  await nekas(andra('hist', BRYGGAN, { [slot(Date.now())]: { t: -4 } }), 'punkt utan ts');
  await nekas(andra('hist', BRYGGAN, { [slot(Date.now())]: punkt({ ts: Date.now() + 86400000 }) }), 'ts i framtiden');
});

test('S6: -ProvaMoln fungerar som förut', async () => {
  const prov = { prov: true, tid: SV };
  for (const g of ['live', 'hist']) {
    await far(satt(g + '/_prov', BRYGGAN, prov), 'provvärde under /' + g);
    await far(tabort(g + '/_prov', BRYGGAN), 'ta bort provvärdet under /' + g);
  }
  await nekas(las('members', BRYGGAN), 'läsa medlemslistan');
  await nekas(satt('members/_prov', BRYGGAN, prov), 'skriva i medlemslistan');
  await nekas(satt('annat/_prov', BRYGGAN, prov), 'skriva någon annanstans');
  await nekas(satt('damm/avlas/x1', BRYGGAN, avlas(BRYGGA)), 'skriva i dammloggen');
  await nekas(satt('larmlage/aktiva/brygga/titel', BRYGGAN, 'x'), 'skriva i larmläget');
});

test('S6: timvattnet får skrivas och skrivas om, men inte tas bort', async () => {
  await far(andra('vattenTimme', BRYGGAN, { '2026112810': 12.5, '2026112811': 3.25 }), 'två timmar');
  await far(andra('vattenTimme', BRYGGAN, { '2026112811': 30.1 }), 'den pågående timmen växer');
  await nekas(tabort('vattenTimme', BRYGGAN), 'ta bort allt timvatten');
  await nekas(satt('vattenTimme', BRYGGAN, { '2026112811': 1 }), 'ersätta allt timvatten');
  await nekas(tabort('vattenTimme/2026112810', BRYGGAN), 'ta bort en timme');
  await nekas(andra('vattenTimme', BRYGGAN, { '2026112810': null }), 'ta bort en timme i ett samlat anrop');
  await nekas(andra('vattenTimme', BRYGGAN, { skrap: 1 }), 'nyckel som inte är en timme');
  await nekas(andra('vattenTimme', BRYGGAN, { '2026112812': 5000 }), 'orimligt värde');
  assert.deepEqual((await las('vattenTimme', MEDLEM)).val, { '2026112810': 12.5, '2026112811': 30.1 });
});

/* ---------- S7: medlemmar loggar in med Google ---------- */

test('S7: ett konto med lösenord släpps inte in som medlem, fast adressen står i listan', async () => {
  const LOSEN = token('uid-losen', 'medlem.ett@example.com', { firebase: { sign_in_provider: 'password', identities: {} } });
  const ADMINLOSEN = token('uid-losen2', 'admin@example.com', { firebase: { sign_in_provider: 'password', identities: {} } });
  for (const p of ['live', 'hist', 'damm', 'vattenTimme', 'larmlage']) await nekas(las(p, LOSEN), 'läsa /' + p + ' med lösenordskonto');
  await nekas(satt('damm/avlas/rad1', LOSEN, avlas('uid-losen')), 'skriva i dammloggen med lösenordskonto');
  await nekas(las('members', ADMINLOSEN), 'läsa medlemslistan med lösenordskonto');
  await nekas(satt('members/ny@example,com', ADMINLOSEN, { role: 'admin', name: 'x' }), 'ändra medlemslistan med lösenordskonto');
  await nekas(las('members/medlem,ett@example,com', LOSEN), 'läsa sin egen rad med lösenordskonto');
  await far(las('members/medlem,ett@example,com', MEDLEM), 'läsa sin egen rad med Google');
  await far(las('members', ADMIN), 'administratören läser listan med Google');
});

test('notiser och kvittering: bara ens egna, och bara medlemmar', async () => {
  const anm = { token: 'x'.repeat(40), ts: Date.now(), namn: 'Medlem', ua: 'prov' };
  await far(satt('notis/uid-medlem/abcdefgh12345678', MEDLEM, anm), 'anmäla sin telefon');
  await nekas(satt('notis/uid-annan/abcdefgh12345678', MEDLEM, anm), 'anmäla någon annans');
  await nekas(las('notis/uid-medlem', ANNAN), 'läsa någon annans anmälan');
  await nekas(satt('notis/uid-utanfor/abcdefgh12345678', UTANFOR, anm), 'anmäla sig utan att vara medlem');
  await far(tabort('notis/uid-medlem/abcdefgh12345678', MEDLEM), 'ta bort sin anmälan (Logga ut gör det)');
  await far(satt('larmlage/aktiva/enhet-SGC400-3', 'owner', { typ: 'enhet', titel: 'Kanon 5 står i fel', text: '', sedan: Date.now() }), 'så in ett larm');
  const kv = { uid: 'uid-medlem', namn: 'Medlem', ts: Date.now() };
  await far(satt('larmlage/aktiva/enhet-SGC400-3/kvitt', MEDLEM, kv), 'kvittera');
  await nekas(satt('larmlage/aktiva/enhet-SGC400-3/kvitt', ANNAN, { uid: 'uid-annan', namn: 'Annan', ts: Date.now() }), 'kvittera en gång till');
  await nekas(satt('larmlage/aktiva/finns-inte/kvitt', MEDLEM, kv), 'kvittera ett larm som inte finns');
  await nekas(satt('larmlage/ko', MEDLEM, [{ titel: 'x' }]), 'skriva i notiskön');
});

/* ---------- Mätprov: kontrollpunkter med pucken (/pist/kontroll) ---------- */

const kpunkt = (uid, x = {}) => Object.assign({ ts: NU - 60000, lat: 58.5020553, lon: 13.0881364, h: 130.612, n: 118, sd: 0.006, uid, namn: 'Prov' }, x);

test('kontrollpunkter: medlemmar läser, utomstående och lösenordskonton gör det inte', async () => {
  await far(satt('pist/kontroll/-Okp_1', MEDLEM, kpunkt('uid-medlem', { sdu: 0.012, brunn: 4, text: 'hörnet mot spåret' })), 'spara en punkt');
  assert.equal((await far(las('pist/kontroll', ANNAN), 'läsa som annan medlem')).val['-Okp_1'].brunn, 4);
  await nekas(las('pist/kontroll', null), 'läsa utan inloggning');
  await nekas(las('pist/kontroll', UTANFOR), 'läsa som utomstående');
  await nekas(las('pist/kontroll', OBEKRAFTAD), 'läsa med obekräftad adress');
  const LOSEN = token('uid-losen', 'medlem.ett@example.com', { firebase: { sign_in_provider: 'password', identities: {} } });
  await nekas(las('pist/kontroll', LOSEN), 'läsa med lösenordskonto');
  await nekas(satt('pist/kontroll/-Okp_2', LOSEN, kpunkt('uid-losen')), 'skriva med lösenordskonto');
  // Resten av /pist finns inte än och ska vara stängt.
  await nekas(las('pist', MEDLEM), 'läsa hela /pist');
  await nekas(satt('pist/maskiner/m1', MEDLEM, { lat: 1 }), 'skriva någon annanstans under /pist');
});

test('kontrollpunkter: man ändrar sitt eget, administratören allt, och ingen skriver i någon annans namn', async () => {
  await far(satt('pist/kontroll/p1', MEDLEM, kpunkt('uid-medlem')), 'lägga till');
  await far(satt('pist/kontroll/p1', MEDLEM, kpunkt('uid-medlem', { text: 'rättad' })), 'rätta sin egen');
  await nekas(satt('pist/kontroll/p1', ANNAN, kpunkt('uid-medlem', { h: 1 })), 'rätta någon annans');
  await nekas(tabort('pist/kontroll/p1', ANNAN), 'ta bort någon annans');
  await nekas(satt('pist/kontroll/p2', MEDLEM, kpunkt('uid-annan')), 'ny punkt i någon annans namn');
  await nekas(satt('pist/kontroll/p3', UTANFOR, kpunkt('uid-utanfor')), 'utomstående skriver');
  await nekas(satt('pist/kontroll/p4', BRYGGAN, kpunkt(BRYGGA)), 'bryggans konto skriver');
  await far(tabort('pist/kontroll/p1', ADMIN), 'administratören tar bort');
  await far(satt('pist/kontroll/p5', MEDLEM, kpunkt('uid-medlem')), 'lägga till en till');
  await far(tabort('pist/kontroll/p5', MEDLEM), 'ta bort sin egen');
  await nekas(tabort('pist/kontroll', MEDLEM), 'ta bort hela listan');
});

test('kontrollpunkter: nyckeln och fälten kontrolleras', async () => {
  for (const k of [ELAK, 'a b', 'a"b', 'a<b>', 'x'.repeat(41)])
    await nekas(satt('pist/kontroll/' + k, MEDLEM, kpunkt('uid-medlem')), 'nyckeln ' + k);
  await nekas(andra('pist/kontroll', MEDLEM, { [ELAK]: kpunkt('uid-medlem') }), 'elak nyckel i ett samlat anrop');
  const fel = { 'okänt fält': { extra: 1 }, 'höjd som text': { h: '130' }, 'orimlig latitud': { lat: 580 }, 'orimlig longitud': { lon: -200 },
    'tid i framtiden': { ts: NU + 86400000 }, 'brunn 21': { brunn: 21 }, 'brunn 4,5': { brunn: 4.5 }, 'negativ spridning': { sd: -1 },
    'noll mätvärden': { n: 0 }, 'för lång text': { text: 'x'.repeat(121) }, 'text som tal': { text: 5 }, 'långt namn': { namn: 'x'.repeat(81) } };
  for (const [vad, x] of Object.entries(fel)) await nekas(satt('pist/kontroll/pf', MEDLEM, kpunkt('uid-medlem', x)), vad);
  for (const falt of ['ts', 'lat', 'lon', 'h', 'n', 'sd', 'uid', 'namn']) {
    const p = kpunkt('uid-medlem'); delete p[falt];
    await nekas(satt('pist/kontroll/pf', MEDLEM, p), 'utan ' + falt);
  }
  assert.equal((await las('pist/kontroll', 'owner')).val, null);
});

/* ---------- Pistmaskinens mätning: ett konto per maskin (docs/rtk-datamodell.md) ----------
   En låtsasmaskin, pb100, med ett eget konto som loggar in med lösenord.
   Kontot står under /pist/konton och får bara skriva maskinens egna grenar. */

const losen = (uid, email) => token(uid, email, { email_verified: false, firebase: { sign_in_provider: 'password', identities: {} } });
const MASKIN = losen('uid-pb100', 'pb100@example.com');
const MASKIN2 = losen('uid-pb2', 'pb2@example.com');
const OKANT = losen('uid-okant', 'okant@example.com');
const SEK = Math.floor(NU / 1000);
const maskinpost = (x = {}) => Object.assign({ namn: 'PistenBully 100', antenn: 3.02, dh: -0.04, dn: 0.01, de: -0.02, aktiv: true }, x);
const laget = (x = {}) => Object.assign({ ts: SV, lat: 58.5020553, lon: 13.0881364, kurs: 187, q: 4, sdu: 12, djup: 324, uppdrag: 'spara', pass: '20261128T2215' }, x);
const ruta = (h = 130677, t = SEK - 5) => ({ h, t });
const passet = (x = {}) => Object.assign({ start: NU - 3600e3, uppdrag: 'spara', antenn: 3.02, dh: -0.04, dn: 0.01, de: -0.02 }, x);
async function saMaskiner(x = {}) {
  await far(satt('pist/konton', 'owner', { 'uid-pb100': 'pb100', 'uid-pb2': 'pb2' }), 'så in kontona');
  await far(satt('pist/maskiner', 'owner', { pb100: maskinpost(x), pb2: maskinpost({ namn: 'Maskin 2' }) }), 'så in maskinerna');
}

test('maskiner: bara administratören lägger upp maskiner och konton', async () => {
  await far(satt('pist/konton/uid-pb100', ADMIN, 'pb100'), 'administratören knyter kontot till maskinen');
  await far(satt('pist/maskiner/pb100', ADMIN, maskinpost()), 'administratören lägger upp maskinen');
  await nekas(satt('pist/konton/uid-medlem', MEDLEM, 'pb100'), 'medlem gör sig till maskin');
  await nekas(satt('pist/konton/uid-okant', OKANT, 'pb100'), 'okänt konto gör sig till maskin');
  await nekas(satt('pist/konton/uid-pb100', MASKIN, 'pb2'), 'maskinen byter maskin åt sig själv');
  await nekas(satt('pist/maskiner/pb100/antenn', MASKIN, 2), 'maskinen ändrar sin antennhöjd');
  await nekas(satt('pist/maskiner/pb100/aktiv', MEDLEM, false), 'medlem stänger av maskinen');
  for (const [vad, id, post] of [['id med versaler', 'PB100', maskinpost()], ['okänt fält', 'pb3', maskinpost({ uid: 'x' })], ['antenn 50 m', 'pb3', maskinpost({ antenn: 50 })],
    ['rättning 9 m', 'pb3', maskinpost({ dh: 9 })], ['aktiv som text', 'pb3', maskinpost({ aktiv: 'ja' })], ['utan namn', 'pb3', { antenn: 3, aktiv: true }]])
    await nekas(satt('pist/maskiner/' + id, ADMIN, post), vad);
  await nekas(satt('pist/konton/uid-x', ADMIN, 'Inte Ett Id'), 'konto mot ett namn som inte är ett id');
  // Maskinen får veta vilken den är och läsa sin inställning, men inte hela kontolistan.
  assert.equal((await far(las('pist/konton/uid-pb100', MASKIN), 'maskinen läser sin egen rad')).val, 'pb100');
  assert.equal((await far(las('pist/maskiner/pb100', MASKIN), 'maskinen läser sin inställning')).val.antenn, 3.02);
  await nekas(las('pist/konton', MASKIN), 'maskinen läser kontolistan');
  await nekas(las('pist/konton/uid-pb100', OKANT), 'ett annat konto läser maskinens rad');
  await nekas(las('pist/konton', MEDLEM), 'medlem läser kontolistan');
  await far(las('pist/maskiner', MEDLEM), 'medlem läser maskinerna');
});

test('låtsasmaskinen kör ett pass: läge, rutor, logg och sammanfattning i ett anrop', async () => {
  await saMaskiner();
  await far(satt('pist/pass/pb100/20261128T2215', MASKIN, passet()), 'passet börjar');
  await far(andra('pist', MASKIN, {
    'nu/pb100': laget(),
    'yta/58,-450': ruta(130677), 'yta/59,-450': ruta(130671), 'yta/-12,7': ruta(128040),
    'strack/117': { d: 324, min: 180, n: 41, t: SEK - 5 },
    'passdata/pb100/20261128T2215/0': '58,-450,130677,' + (SEK - 5) + ';59,-450,130671,' + (SEK - 5) + ';'
  }), 'första sändningen');
  // Nästa sändning: maskinen har kört över samma ruta igen.
  await far(andra('pist', MASKIN, { 'nu/pb100': laget({ djup: 318, lat: 58.50206 }), 'yta/58,-450': ruta(130671, SEK - 1), 'passdata/pb100/20261128T2215/1': '58,-450,130671,' + (SEK - 1) + ';' }), 'andra sändningen');
  await far(andra('pist/pass/pb100/20261128T2215', MASKIN, { slut: NU, rutor: 3, svar: 'bra', text: 'fint före' }), 'passet slutar');
  // Medlemmarna ser allt, och läget har molnets klocka.
  const nu = (await far(las('pist/nu', MEDLEM), 'medlem läser läget')).val.pb100;
  assert.ok(Math.abs(nu.ts - Date.now()) < 60000 && nu.djup === 318);
  const yta = (await far(las('pist/yta', MEDLEM), 'medlem läser rutnätet')).val;
  assert.deepEqual(Object.keys(yta).sort(), ['-12,7', '58,-450', '59,-450']);
  assert.deepEqual(yta['58,-450'], { h: 130671, t: SEK - 1 });
  assert.equal((await far(las('pist/strack/117', MEDLEM), 'medlem läser sträckan')).val.d, 324);
  assert.equal((await far(las('pist/pass/pb100/20261128T2215', MEDLEM), 'medlem läser passet')).val.svar, 'bra');
  assert.equal(Object.keys((await far(las('pist/passdata/pb100/20261128T2215', MEDLEM), 'medlem läser loggen')).val).length, 2);
  // Maskinen kan läsa tillbaka rutnätet (efter en omstart), och när passet är slut tar den bort sitt läge.
  await far(las('pist/yta', MASKIN), 'maskinen läser rutnätet');
  await far(tabort('pist/nu/pb100', MASKIN), 'maskinen tar bort sitt läge');
});

test('maskinen: bara det som ändrats sedan sist behöver hämtas', async () => {
  await saMaskiner();
  await far(andra('pist', MASKIN, { 'yta/1,1': ruta(130000, SEK - 3600), 'yta/2,1': ruta(130000, SEK - 1800), 'yta/3,1': ruta(130000, SEK - 10) }), 'tre rutor');
  const r = await fetch(`http://${HOST}/pist/yta.json?ns=${NS}&auth=${MEDLEM}&orderBy=${encodeURIComponent('"t"')}&startAt=${SEK - 600}`);
  assert.ok(r.ok, 'frågan på tid kräver att .indexOn finns i reglerna: ' + r.status);
  assert.deepEqual(Object.keys(await r.json()), ['3,1']);
});

test('maskinen: läget måste ha serverns klocka och bara kända fält', async () => {
  await saMaskiner();
  await far(satt('pist/nu/pb100', MASKIN, laget()), 'ett riktigt läge');
  await far(satt('pist/nu/pb100', MASKIN, { ts: SV, q: 0 }), 'utan position (ingen fix)');
  const fel = { 'egen klocka': { ts: NU - 300000 }, 'tid i framtiden': { ts: NU + 3600e3 }, 'okänt fält': { forare: 'Kalle' }, 'kvalitet 4,5': { q: 4.5 },
    'okänt uppdrag': { uppdrag: 'kora' }, 'kurs 400': { kurs: 400 }, 'latitud 580': { lat: 580 }, 'djup 50 m': { djup: 50000 }, 'pass med snedstreck': { pass: "x');alert(1);('" } };
  for (const [vad, x] of Object.entries(fel)) await nekas(satt('pist/nu/pb100', MASKIN, laget(x)), vad);
  await nekas(satt('pist/nu/pb100', MASKIN, { lat: 58.5, lon: 13.1 }), 'utan ts och q');
});

test('maskinen: skriver bara sin egen gren, och bara medan den är aktiv', async () => {
  await saMaskiner();
  await far(satt('pist/pass/pb100/p1', MASKIN, passet()), 'eget pass');
  for (const [vem, tok] of [['den andra maskinen', MASKIN2], ['ett okänt konto', OKANT], ['en medlem', MEDLEM], ['en administratör', ADMIN], ['bryggan', BRYGGAN], ['en utomstående', UTANFOR]]) {
    await nekas(satt('pist/nu/pb100', tok, laget()), vem + ' skriver läget');
    await nekas(satt('pist/pass/pb100/p2', tok, passet()), vem + ' skriver ett pass');
    await nekas(satt('pist/passdata/pb100/p1/0', tok, '1,1,130000,' + SEK + ';'), vem + ' skriver i loggen');
    if (tok !== MASKIN2) {
      await nekas(satt('pist/yta/1,1', tok, ruta()), vem + ' skriver en ruta');
      await nekas(satt('pist/strack/1', tok, { d: 300, n: 5, t: SEK }), vem + ' skriver en sträcka');
    }
  }
  // Maskinens konto är inte medlem: ingen driftdata, ingen damm, inga kontrollpunkter.
  for (const p of ['live', 'hist', 'damm', 'members', 'larmlage', 'vattenTimme', 'pist/kontroll', 'pist/passdata']) await nekas(las(p, MASKIN), 'maskinen läser /' + p);
  await nekas(satt('pist/kontroll/k1', MASKIN, kpunkt('uid-pb100')), 'maskinen skriver en kontrollpunkt');
  await nekas(satt('damm/avlas/a1', MASKIN, avlas('uid-pb100')), 'maskinen skriver i dammloggen');
  await nekas(satt('live/meta/ts', MASKIN, 1), 'maskinen skriver driftdata');
  // Avstängd av administratören: kontot finns kvar men får inte skriva något.
  await far(satt('pist/maskiner/pb100/aktiv', ADMIN, false), 'administratören stänger av maskinen');
  await nekas(satt('pist/nu/pb100', MASKIN, laget()), 'avstängd maskin skriver läget');
  await nekas(satt('pist/yta/1,1', MASKIN, ruta()), 'avstängd maskin skriver en ruta');
  await nekas(satt('pist/strack/1', MASKIN, { d: 300, n: 5, t: SEK }), 'avstängd maskin skriver en sträcka');
  await nekas(andra('pist/pass/pb100/p1', MASKIN, { slut: NU }), 'avstängd maskin avslutar passet');
  await nekas(satt('pist/passdata/pb100/p1/0', MASKIN, 'x'), 'avstängd maskin skriver i loggen');
  await far(satt('pist/yta/1,1', MASKIN2, ruta()), 'den andra maskinen går fortfarande');
});

test('maskinen: en medlems egen telefon kan mäta åt maskinen när en administratör lagt till den', async () => {
  await saMaskiner();
  const sandning = () => ({ 'nu/pb100': laget(), 'yta/1,1': ruta(), 'strack/1': { d: 300, n: 5, t: SEK } });
  await nekas(andra('pist', MEDLEM, sandning()), 'innan medlemmen är tillagd');
  await far(satt('pist/konton/uid-medlem', ADMIN, 'pb100'), 'administratören lägger till medlemmens konto');
  await far(andra('pist', MEDLEM, sandning()), 'medlemmens telefon skickar läge och rutor');
  await far(satt('pist/pass/pb100/p1', MEDLEM, passet()), 'och ett pass');
  await far(satt('pist/passdata/pb100/p1/0', MEDLEM, '1,1,130677,' + SEK + ';'), 'och loggen');
  // Samma regler som för den fasta enheten: bara sin maskin, och inget går att ta bort.
  await nekas(satt('pist/nu/pb2', MEDLEM, laget()), 'medlemmen skriver den andra maskinens läge');
  await nekas(tabort('pist/yta/1,1', MEDLEM), 'medlemmen tar bort en ruta');
  await nekas(satt('pist/passdata/pb100/p1/0', MEDLEM, 'omskriven'), 'medlemmen skriver över loggen');
  await nekas(satt('pist/maskiner/pb100/antenn', MEDLEM, 2), 'medlemmen ändrar antennhöjden');
  // Medlemmen är kvar som medlem, och den fasta enheten och andra medlemmar påverkas inte.
  await far(las('damm', MEDLEM), 'medlemmen läser dammen som förut');
  await far(satt('pist/kontroll/k1', MEDLEM, kpunkt('uid-medlem')), 'och sparar en kontrollpunkt');
  await far(satt('pist/nu/pb100', MASKIN, laget()), 'den fasta enheten skriver som förut');
  await nekas(satt('pist/nu/pb100', ANNAN, laget()), 'en medlem som inte är tillagd');
  // Tas medlemmen bort ur medlemslistan slutar också mätningen fungera, fast raden under konton står kvar.
  await far(tabort('members/medlem,ett@example,com', ADMIN), 'medlemmen tas bort ur medlemslistan');
  // En gren i taget: i ett samlat anrop fäller en nekad gren de andra, och då syns inte vilken som höll.
  await nekas(satt('pist/nu/pb100', MEDLEM, laget()), 'borttagen medlem skriver läget');
  await nekas(satt('pist/yta/2,2', MEDLEM, ruta()), 'borttagen medlem skriver en ruta');
  await nekas(satt('pist/strack/2', MEDLEM, { d: 300, n: 5, t: SEK }), 'borttagen medlem skriver en sträcka');
  await nekas(satt('pist/pass/pb100/p2', MEDLEM, passet()), 'borttagen medlem skriver ett pass');
  await nekas(satt('pist/passdata/pb100/p1/1', MEDLEM, 'x'), 'borttagen medlem skriver i loggen');
  for (const p of ['pist/nu', 'pist/yta', 'pist/strack', 'pist/pass', 'pist/maskiner']) await nekas(las(p, MEDLEM), 'borttagen medlem läser /' + p);
  await far(satt('pist/nu/pb100', MASKIN, laget()), 'den fasta enheten går fortfarande');
});

test('maskinen: får fylla på men inte ta bort, och loggen går inte att skriva över', async () => {
  await saMaskiner();
  await far(andra('pist', MASKIN, { 'yta/1,1': ruta(), 'strack/1': { d: 300, n: 5, t: SEK }, 'passdata/pb100/p1/0': 'första' }), 'så in');
  await far(satt('pist/pass/pb100/p1', MASKIN, passet()), 'passet');
  await nekas(tabort('pist/yta/1,1', MASKIN), 'ta bort en ruta');
  await nekas(tabort('pist/yta', MASKIN), 'ta bort hela rutnätet');
  await nekas(andra('pist', MASKIN, { 'yta/1,1': null }), 'ta bort en ruta i ett samlat anrop');
  await nekas(tabort('pist/strack/1', MASKIN), 'ta bort en sträcka');
  await nekas(tabort('pist/pass/pb100/p1', MASKIN), 'ta bort ett pass');
  await nekas(tabort('pist/passdata/pb100/p1/0', MASKIN), 'ta bort ur loggen');
  await nekas(satt('pist/passdata/pb100/p1/0', MASKIN, 'omskriven'), 'skriva över loggen');
  // Samma bit en gång till går: efter ett nätavbrott vet enheten inte om den kom fram, och skickar om.
  await far(satt('pist/passdata/pb100/p1/0', MASKIN, 'första'), 'samma bit en gång till');
  await nekas(satt('pist/passdata/pb100/p1', MASKIN, { 0: 'omskriven' }), 'ersätta passets logg');
  await nekas(satt('pist/passdata/pb100/p1/1', MASKIN, 'x'.repeat(20001)), 'en för stor bit');
  await nekas(satt('pist/passdata/pb100/p1/sist', MASKIN, 'x'), 'en bit utan nummer');
  assert.equal((await las('pist/passdata/pb100/p1/0', 'owner')).val, 'första');
  // Passet: starttiden står fast, och efter två dygn är det låst.
  await nekas(andra('pist/pass/pb100/p1', MASKIN, { start: NU - 60000 }), 'ändra passets start');
  await nekas(andra('pist/pass/pb100/p1', MASKIN, { slut: NU - 2 * 3600e3 }), 'slut före start');
  await nekas(andra('pist/pass/pb100/p1', MASKIN, { svar: 'toppen' }), 'okänt svar');
  await far(satt('pist/pass/pb100/gammalt', 'owner', passet({ start: NU - 3 * 86400e3, slut: NU - 3 * 86400e3 + 3600e3 })), 'så in ett tre dygn gammalt pass');
  await nekas(andra('pist/pass/pb100/gammalt', MASKIN, { svar: 'isigt' }), 'ändra ett gammalt pass');
  // Inför en ny säsong tömmer administratören rutnätet. Mer än så kan den inte göra där.
  await nekas(tabort('pist/yta', MEDLEM), 'medlem tömmer rutnätet');
  await nekas(satt('pist/yta/2,2', ADMIN, ruta()), 'administratören skriver en ruta');
  await far(tabort('pist/yta', ADMIN), 'administratören tömmer rutnätet');
  await far(tabort('pist/strack', ADMIN), 'administratören tömmer sträckorna');
  assert.equal((await las('pist/yta', 'owner')).val, null);
});

test('maskinen: rutornas nycklar och värden kontrolleras, och ett fel fäller hela sändningen', async () => {
  await saMaskiner();
  for (const k of ['a,b', '1;2', '1', '1,2,3', '123456,1', '1, 2', ELAK]) await nekas(satt('pist/yta/' + k, MASKIN, ruta()), 'nyckeln ' + k);
  const fel = { 'höjd med decimaler': { h: 130677.5, t: SEK }, 'höjd som text': { h: '130677', t: SEK }, 'tid i framtiden': { h: 130677, t: SEK + 3600 },
    'tid i millisekunder': { h: 130677, t: NU }, 'okänt fält': { h: 130677, t: SEK, m: 'pb100' }, 'utan tid': { h: 130677 }, 'orimlig höjd': { h: 99999999, t: SEK } };
  for (const [vad, v] of Object.entries(fel)) await nekas(satt('pist/yta/1,1', MASKIN, v), vad);
  for (const k of ['x', '12345', '-1']) await nekas(satt('pist/strack/' + k, MASKIN, { d: 300, n: 5, t: SEK }), 'sträckan ' + k);
  await nekas(satt('pist/strack/1', MASKIN, { d: 300, n: 0, t: SEK }), 'sträcka utan mätvärden');
  // En dålig ruta bland bra: ingenting av sändningen sparas.
  await nekas(andra('pist', MASKIN, { 'nu/pb100': laget(), 'yta/1,1': ruta(), 'yta/2,1': { h: 1.5, t: SEK }, 'passdata/pb100/p1/0': 'x' }), 'en dålig ruta i sändningen');
  assert.equal((await las('pist/yta', 'owner')).val, null);
  assert.equal((await las('pist/nu', 'owner')).val, null);
  assert.equal((await las('pist/passdata', 'owner')).val, null);
});

/* Förarvyn i appen mot de riktiga reglerna: appen laddas som i app.test.mjs,
   kör ett pass med en låtsaspuck, och det den vill skicka skickas hit. Då
   märks det om appen och reglerna glider isär. */
test('förarvyn: det appen skickar under ett pass godtas av reglerna', async () => {
  const { laddaApp } = await import('./app-ram.mjs');
  await saMaskiner({ antenn: 3, dh: 0.05, dn: 0.4, de: 0.6 });
  const app = laddaApp(), sant = [], lagen = [];
  app.ctx.dammMe = () => ({ uid: 'uid-pb100', namn: 'Maskinen' });
  app.ctx.pistSkicka = p => { sant.push(JSON.parse(JSON.stringify(p))); return Promise.resolve(); };
  app.ctx.pistNu = (m, d) => { lagen.push([m, d && JSON.parse(JSON.stringify(d))]); return Promise.resolve(); };
  app.kor('puck.dev={gatt:{}};puck.vill=true');
  app.kor('applyPistMaskiner')((await las('pist/maskiner', MASKIN)).val);
  app.kor('applyPistKonto')((await las('pist/konton/uid-pb100', MASKIN)).val);
  app.kor('applyPistNat')(true);
  // Den riktiga barmarken, så att också sammanfattningen per sträcka räknas och skickas.
  assert.equal(app.kor('barTaEmot')(JSON.parse(fs.readFileSync(new URL('../app/barmark.json', import.meta.url), 'utf8'))), '');
  const nmea = s => { let x = 0; for (const c of s) x ^= c.charCodeAt(0); return '$' + s + '*' + x.toString(16).toUpperCase().padStart(2, '0') + '\r\n'; };
  const grad = (v, n) => { const g = Math.floor(v); return String(g).padStart(n, '0') + ((v - g) * 60).toFixed(7).padStart(10, '0'); };
  const prov = (i, lat, lon) => app.kor('puckMata')(nmea(`GNGGA,1200${String(i).padStart(2, '0')}.00,${grad(lat, 2)},N,${grad(lon, 3)},E,4,24,0.6,98.750,M,35.200,M,1.0,0000`) + nmea(`GNGST,1200${String(i).padStart(2, '0')}.00,0.9,,,,0.008,0.008,0.012`));
  // Kön skickar en sak i taget och väntar på svaret, så provet släpper fram svaren emellan.
  const andas = () => new Promise(r => setImmediate(r));
  await app.kor('pistStarta()'); await andas();
  for (let i = 0; i < 15; i++) { prov(i, 58.5020553 + i * 0.00002, 13.0881364); app.tick(); await andas(); }   // drygt två meter norrut per sekund
  app.kor('pistStoppa()'); await andas();
  app.kor("pistSvar('bra')"); await andas(); await andas();
  assert.ok(sant.length >= 4, 'start, minst en sändning, stopp och svar: ' + sant.length);
  assert.ok(lagen.some(([, d]) => d && d.q === 4 && Number.isFinite(d.lat)), 'ett läge med fix');
  // Ett konto som inte får mäta kommer inte igenom med samma sändningar.
  await nekas(andra('pist', OKANT, sant[0]), 'ett okänt konto skickar passets start');
  await nekas(andra('pist', ANNAN, sant[0]), 'en medlem som inte är tillagd skickar passets start');
  for (const [i, p] of sant.entries()) await far(andra('pist', MASKIN, p), 'sändning ' + (i + 1) + ' av ' + sant.length + ': ' + Object.keys(p).map(k => k.split('/')[0]).filter((x, j, a) => a.indexOf(x) === j).join(', '));
  for (const [, d] of lagen.filter(([, d]) => d)) await far(satt('pist/nu/pb100', MASKIN, d), 'läget');
  await far(tabort('pist/nu/pb100', MASKIN), 'läget tas bort när passet är slut');
  // Samma sändning en gång till, som efter ett nätavbrott, går också.
  await far(andra('pist', MASKIN, sant[1]), 'en sändning skickas om');
  const pass = Object.values((await las('pist/pass/pb100', MEDLEM)).val)[0];
  assert.deepEqual([pass.uppdrag, pass.antenn, pass.dh, pass.svar, pass.slut >= pass.start], ['pista', 3, 0.05, 'bra', true]);
  const yta = (await las('pist/yta', MEDLEM)).val;
  assert.ok(Object.keys(yta).length >= 10 && Object.keys(yta).length === pass.rutor, Object.keys(yta).length + ' rutor i rutnätet, ' + pass.rutor + ' i passet');
  // 98,750 + 35,200 − 3 (antennen) − 0,05 (rättningen) = 130,900 m
  assert.ok(Object.values(yta).every(r => r.h === 130900), JSON.stringify(Object.values(yta)[0]));
  // Sammanfattningen per sträcka kom också igenom, och medlemmarna kan läsa den.
  assert.ok(sant.some(p => Object.keys(p).some(k => k.startsWith('strack/'))), 'minst en sändning hade en sträcka');
  const strack = (await far(las('pist/strack', MEDLEM), 'medlem läser sträckorna')).val;
  assert.ok(strack && Object.values(strack).every(s => Number.isInteger(s.d) && s.n >= 1), JSON.stringify(strack));
  assert.deepEqual(app.fel.filter(f => !/inget nät i provet/.test(f)), []);
});

test('maskinens grenar: utan inloggning eller medlemskap går ingenting att läsa', async () => {
  await saMaskiner();
  for (const p of ['pist/nu', 'pist/yta', 'pist/strack', 'pist/pass', 'pist/passdata', 'pist/maskiner', 'pist/konton', 'pist/enheter']) {
    await nekas(las(p, null), 'läsa /' + p + ' utan inloggning');
    await nekas(las(p, UTANFOR), 'läsa /' + p + ' som utomstående');
    await nekas(las(p, OKANT), 'läsa /' + p + ' med ett okänt lösenordskonto');
  }
});

/* Plattan i maskinen (pist/enheter, 16 december): var den senast var, för
   administratörerna. Skrivs av ett konto som får mäta, bara åt sin maskin,
   och bara med serverns klocka och en färsk plats. */
const platta = (x = {}) => Object.assign({ ts: SV, lat: 58.5061, lon: 13.0853, acc: 1200, kalla: 'enhet', pt: Date.now() - 60000, batt: 84, laddar: true }, x);

test('plattan: maskinens konto skriver, bara administratörer läser och tar bort', async () => {
  await saMaskiner();
  await far(satt('pist/enheter/pb100', MASKIN, platta()), 'plattan med Windows plats');
  await far(satt('pist/enheter/pb100', MASKIN, platta({ kalla: 'puck', acc: 0.014 })), 'plattan med puckens läge');
  await far(satt('pist/enheter/pb100', MASKIN, { ts: SV, utan: 'fragas' }), 'utan plats och utan batteri');
  const e = (await far(las('pist/enheter', ADMIN), 'administratören läser')).val.pb100;
  assert.ok(Math.abs(e.ts - Date.now()) < 60000 && e.utan === 'fragas');
  for (const [vem, tok] of [['maskinen', MASKIN], ['en medlem', MEDLEM], ['den andra maskinen', MASKIN2], ['bryggan', BRYGGAN], ['en utomstående', UTANFOR], ['ingen inloggning', null]])
    await nekas(las('pist/enheter', tok), vem + ' läser plattans plats');
  await nekas(las('pist/enheter/pb100', MASKIN), 'maskinen läser sin egen post');
  // Bara åt sin egen maskin, och bara konton som får mäta.
  for (const [vem, tok] of [['den andra maskinen', MASKIN2], ['ett okänt konto', OKANT], ['en medlem som inte är tillagd', MEDLEM], ['en administratör', ADMIN], ['bryggan', BRYGGAN], ['en utomstående', UTANFOR]])
    await nekas(satt('pist/enheter/pb100', tok, platta()), vem + ' skriver plattans plats');
  await far(satt('pist/konton/uid-medlem', ADMIN, 'pb100'), 'administratören låter medlemmen mäta');
  await far(satt('pist/enheter/pb100', MEDLEM, platta()), 'en medlem som får mäta skriver');
  await nekas(satt('pist/enheter/pb2', MEDLEM, platta()), 'men inte åt den andra maskinen');
  // Avstängd maskin: plattan ska fortfarande synas, om den försvunnit.
  await far(satt('pist/maskiner/pb100/aktiv', ADMIN, false), 'administratören stänger av maskinen');
  await far(satt('pist/enheter/pb100', MASKIN, platta()), 'avstängd maskin rapporterar ändå');
  await nekas(satt('pist/nu/pb100', MASKIN, laget()), 'men kan inte mäta');
  // Tas kontot bort slutar den.
  await far(tabort('pist/konton/uid-pb100', ADMIN), 'administratören tar bort kontot');
  await nekas(satt('pist/enheter/pb100', MASKIN, platta()), 'borttaget konto rapporterar');
  // Bara administratören tar bort posten.
  await nekas(tabort('pist/enheter/pb100', MEDLEM), 'medlemmen tar bort posten');
  await far(tabort('pist/enheter/pb100', ADMIN), 'administratören tar bort posten');
  assert.equal((await las('pist/enheter/pb100', ADMIN)).val, null);
});

test('plattan: serverns klocka, en färsk plats och inga okända fält', async () => {
  await saMaskiner();
  const fel = { 'egen klocka': { ts: Date.now() }, 'plats äldre än en kvart': { pt: Date.now() - 16 * 60e3 }, 'plats i framtiden': { pt: Date.now() + 5 * 60e3 },
    'okänd källa': { kalla: 'gps' }, 'okänt skäl': { utan: 'trasig' }, 'batteri 101': { batt: 101 }, 'batteri 50,5': { batt: 50.5 }, 'laddar som text': { laddar: 'ja' },
    'latitud 580': { lat: 580 }, 'osäkerhet 200 km': { acc: 200000 }, 'ett namn': { namn: 'Kalle' }, 'ett uid': { uid: 'uid-pb100' } };
  for (const [vad, x] of Object.entries(fel)) await nekas(satt('pist/enheter/pb100', MASKIN, platta(x)), vad);
  // Platsen kommer hel eller inte alls.
  for (const k of ['lat', 'lon', 'acc', 'kalla', 'pt']) { const d = platta(); delete d[k]; await nekas(satt('pist/enheter/pb100', MASKIN, d), 'plats utan ' + k); }
  await nekas(satt('pist/enheter/pb100', MASKIN, { lat: 58.5, lon: 13.1, acc: 10, kalla: 'enhet', pt: Date.now() }), 'utan ts');
  await nekas(satt('pist/enheter/pb100', MASKIN, { ts: SV, acc: 10 }), 'osäkerhet utan plats');
  await far(satt('pist/enheter/pb100', MASKIN, platta({ pt: Date.now() - 14 * 60e3 })), 'plats från för fjorton minuter sedan');
});

test('plattan: det appen skickar godtas av reglerna', async () => {
  const { laddaApp } = await import('./app-ram.mjs');
  await saMaskiner();
  const app = laddaApp({ lagrat: { snokollPlatta: '1' } }), sant = [];
  app.ctx.dammMe = () => ({ uid: 'uid-pb100', namn: 'Maskinen' });
  app.ctx.pistEnhet = (m, d) => { sant.push([m, d && JSON.parse(JSON.stringify(d))]); return Promise.resolve(); };
  app.ctx.navigator.getBattery = () => Promise.resolve({ level: 0.5, charging: true, addEventListener() { } });
  app.ctx.navigator.permissions = { query: () => Promise.resolve({ state: 'granted' }) };
  app.ctx.navigator.geolocation = { getCurrentPosition: ok => ok({ coords: { latitude: 58.5061, longitude: 13.0853, accuracy: 812.3 }, timestamp: Date.now() - 2000 }) };
  app.kor('applyPistMaskiner')((await las('pist/maskiner', MASKIN)).val);
  app.kor('applyPistKonto')((await las('pist/konton/uid-pb100', MASKIN)).val);
  const andas = () => new Promise(r => setImmediate(r));
  app.kor('applyPistNat')(true); for (let i = 0; i < 4; i++) await andas();
  // Pucken med fix: nästa rapport tas därifrån.
  const nmea = s => { let x = 0; for (const c of s) x ^= c.charCodeAt(0); return '$' + s + '*' + x.toString(16).toUpperCase().padStart(2, '0') + '\r\n'; };
  app.kor('puck.dev={gatt:{}};puck.vill=true');
  const kl = new Date().toISOString().slice(11, 19).replace(/:/g, '') + '.00';
  app.kor('puckMata')(nmea(`GNGGA,${kl},5830.1233,N,01305.2882,E,4,24,0.6,98.750,M,35.200,M,1.0,0000`) + nmea(`GNGST,${kl},0.9,,,,0.008,0.008,0.012`));
  await app.kor('enhSkicka(true)');
  // Och utan lov att läsa platsen.
  app.kor('puckNer()'); app.ctx.navigator.permissions = { query: () => Promise.resolve({ state: 'prompt' }) };
  await app.kor('enhSkicka(true)');
  assert.deepEqual(sant.map(([m, d]) => [m, d.kalla || d.utan]), [['pb100', 'enhet'], ['pb100', 'puck'], ['pb100', 'fragas']]);
  for (const [m, d] of sant) await far(satt('pist/enheter/' + m, MASKIN, d), 'plattan: ' + (d.kalla || d.utan));
  await nekas(satt('pist/enheter/pb100', MASKIN2, sant[0][1]), 'samma sak från den andra maskinen');
  assert.deepEqual(app.fel.filter(f => !/inget nät i provet/.test(f)), []);
});

test('efterberäknat pass: det appen skickar ur en .pos-fil godtas av reglerna, också flera dygn efteråt', async () => {
  const { laddaApp } = await import('./app-ram.mjs');
  await saMaskiner({ antenn: 3, dh: 0.05, dn: 0.4, de: 0.6 });
  // Rutnätet och sträckorna från proven ovan tas bort, så att det går att räkna vad som kom in.
  await far(tabort('pist/yta', 'owner'), 'töm rutnätet');
  await far(tabort('pist/strack', 'owner'), 'töm sträckorna');
  const app = laddaApp(), sant = [];
  app.ctx.dammMe = () => ({ uid: 'uid-pb100', namn: 'Maskinen' });
  app.ctx.pistSkicka = p => { sant.push(JSON.parse(JSON.stringify(p))); return Promise.resolve(); };
  app.kor('applyPistMaskiner')((await las('pist/maskiner', MASKIN)).val);
  app.kor('applyPistKonto')((await las('pist/konton/uid-pb100', MASKIN)).val);
  app.kor('applyPistNat')(true);
  assert.equal(app.kor('barTaEmot')(JSON.parse(fs.readFileSync(new URL('../app/barmark.json', import.meta.url), 'utf8'))), '');
  // Tio minuter längs spåret för tre dygn sedan, 35 cm snö, antennen 2,70 m över snön. Tiderna i GPS-tid, som RTKLIB skriver dem.
  const p2 = (n, l = 2) => String(n).padStart(l, '0'), T0 = Math.floor((Date.now() - 3 * 864e5) / 1000) * 1000;
  const tid = ms => { const d = new Date(ms + 18000); return `${d.getUTCFullYear()}/${p2(d.getUTCMonth() + 1)}/${p2(d.getUTCDate())} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}.${p2(d.getUTCMilliseconds(), 3)}`; };
  const rader = ['%  GPST                  latitude(deg) longitude(deg)  height(m)   Q  ns   sdn(m)   sde(m)   sdu(m)  sdne(m)  sdeu(m)  sdun(m) age(s)  ratio'];
  for (let i = 0; i < 10 * 60 * 4; i++) {
    const m = app.varde(`demoLangsSparet(${i / 4})`), b = app.varde(`barVid(${m.lat},${m.lon},true)`);
    rader.push(`${tid(T0 + i * 250)}   ${m.lat.toFixed(9)}   ${m.lon.toFixed(9)}   ${((b ? b.h : 127) + 0.35 + 2.7).toFixed(4)}   1  25   0.0050   0.0040   0.0120   0.0031  -0.0084  -0.0194  -2.50  168.7`);
  }
  const andas = async () => { for (let i = 0; i < 30; i++) await new Promise(r => setImmediate(r)); };
  const lasIn = async antenn => {
    sant.length = 0;
    app.kor('efterTaEmot')(rader.join('\r\n') + '\r\n');
    app.kor(`efter.antenn=${JSON.stringify(antenn)};efter.uppdrag='spara'`);
    app.kor('efterSpara()'); app.kor('efterSpara()'); await andas();
    assert.ok(sant.length >= 3, sant.length + ' sändningar: ' + app.kor('efter.msg'));
    return sant.slice();
  };
  const S = await lasIn('2,70');
  await nekas(andra('pist', OKANT, S[0]), 'ett okänt konto skickar rutorna');
  await nekas(andra('pist', ANNAN, S[0]), 'en medlem som inte är tillagd skickar rutorna');
  await nekas(andra('pist', ANNAN, S[S.length - 1]), 'en medlem som inte är tillagd skickar passet');
  for (const [i, p] of S.entries()) await far(andra('pist', MASKIN, p), 'sändning ' + (i + 1) + ' av ' + S.length);
  // Samma sändningar en gång till, som efter ett nätavbrott, går också: annars fastnar kön i telefonen.
  for (const [i, p] of S.entries()) await far(andra('pist', MASKIN, p), 'sändning ' + (i + 1) + ' skickas om');
  // Men ett så gammalt pass går inte att ändra, bara att skicka om oförändrat.
  const passNyckel = Object.keys(S[S.length - 1]).find(k => k.startsWith('pass/'));
  for (const [falt, v] of [['rutor', 1], ['antenn', 9], ['uppdrag', 'pista'], ['slut', Date.now()], ['svar', 'bra'], ['dh', 1]])
    await nekas(andra('pist', MASKIN, { [passNyckel + '/' + falt]: v }), 'ändra ' + falt + ' i ett pass äldre än två dygn');
  await nekas(andra('pist', MASKIN, { [passNyckel]: Object.assign({}, S[S.length - 1][passNyckel], { rutor: 5 }) }), 'skriva om passet med ett annat antal rutor');
  await nekas(tabort('pist/' + passNyckel, MASKIN), 'ta bort passet');
  const passen = (await las('pist/pass/pb100', MEDLEM)).val, id = Object.keys(S[S.length - 1]).find(k => k.startsWith('pass/')).split('/')[2];
  const pass = passen[id];
  assert.match(id, /^[0-9]{8}T[0-9]{6}-e[a-z0-9]+$/);
  assert.deepEqual([pass.uppdrag, pass.antenn, pass.start, 'dh' in pass], ['spara', 2.7, T0, false]);
  assert.ok(pass.start < Date.now() - 48 * 3600e3, 'passet är äldre än de två dygn ett pågående pass får ändras');
  const yta = (await las('pist/yta', MEDLEM)).val, rutor = Object.values(yta);
  assert.ok(rutor.length > 700 && rutor.length === pass.rutor, rutor.length + ' rutor i rutnätet, ' + pass.rutor + ' i passet');
  // Tiden på rutorna är mätningens: för tre dygn sedan, inte nu.
  assert.ok(rutor.every(r => r.t >= T0 / 1000 && r.t <= T0 / 1000 + 600), JSON.stringify(rutor[0]));
  const strack = (await far(las('pist/strack', MEDLEM), 'medlem läser sträckorna')).val, str = Object.values(strack);
  assert.ok(str.length >= 100, str.length + ' sträckor på 1,2 km');
  assert.ok(str.every(s => s.t <= T0 / 1000 + 600 && Math.abs(s.d - 350) <= 2), JSON.stringify(str[0]));
  const logg = (await las('pist/passdata/pb100/' + id, MEDLEM)).val;
  assert.equal(Object.values(logg).join('').split(';').length - 1, rutor.length, 'varje ruta står en gång i passets logg');
  // Antennhöjden rättas och filen läses in igen: det blir ett nytt pass, och rutorna och sträckorna byts.
  await new Promise(r => setTimeout(r, 5));
  app.kor('applyPistStrack')(strack);
  const S2 = await lasIn('2,75');
  for (const [i, p] of S2.entries()) await far(andra('pist', MASKIN, p), 'omläsningen, sändning ' + (i + 1));
  const str2 = Object.values((await las('pist/strack', MEDLEM)).val);
  assert.ok(str2.length === str.length && str2.every(s => Math.abs(s.d - 300) <= 2), JSON.stringify(str2[0]));
  assert.equal(Object.keys((await las('pist/pass/pb100', MEDLEM)).val).filter(k => k.includes('-e')).length, 2, 'båda inläsningarna står kvar som pass');
  // En sändning med en tid i framtiden kommer inte in.
  const k = Object.keys(S[0]).find(x => x.startsWith('yta/'));
  await nekas(andra('pist', MASKIN, { [k]: { h: 130000, t: Math.round(Date.now() / 1000) + 3600 } }), 'en ruta mätt om en timme');
  assert.deepEqual(app.fel.filter(f => !/inget nät i provet/.test(f)), []);
});

/* ---------- den publika delen (/publikt) ----------
   Det enda som går att läsa utan inloggning (Kristian, 1 december): var på
   spåret maskinen är, när sträckorna spårades och pistades, och
   snötemperaturen. Bara konton som får mäta skriver där. */

const stalle = (x = {}) => Object.assign({ t: SV, uppdrag: 'spara', seg: 117 }, x);
const snotemp = (x = {}) => Object.assign({ c: -4.5, t: SV }, x);
const ALLA_ANDRA = [['utan inloggning', null], ['en utomstående', UTANFOR], ['en medlem', MEDLEM], ['en administratör', ADMIN], ['bryggan', BRYGGAN], ['ett okänt lösenordskonto', OKANT]];

test('publikt: vem som helst läser den publika delen, men inget annat, och bara den som får mäta skriver', async () => {
  await saMaskiner();
  await far(satt('publikt', 'owner', { maskin: { pb100: { t: NU, uppdrag: 'spara', seg: 117 } }, strack: { 117: { spara: NU - 5000 } }, snotemp: { 9: { c: -4.5, t: NU } } }), 'så in');
  for (const [vem, tok] of ALLA_ANDRA) {
    assert.equal((await far(las('publikt', tok), vem + ' läser den publika delen')).val.snotemp[9].c, -4.5);
    await nekas(satt('publikt/maskin/pb100', tok, stalle()), vem + ' skriver maskinens ställe');
    await nekas(andra('publikt', tok, { 'strack/118/spara': NU }), vem + ' skriver en sträcka');
    await nekas(satt('publikt/snotemp/4', tok, snotemp()), vem + ' skriver en snötemperatur');
    await nekas(satt('publikt/annat', tok, 1), vem + ' skriver något annat');
  }
  // Utan inloggning går fortfarande inget annat att läsa.
  for (const p of ['', 'pist', 'pist/nu', 'pist/strack', 'pist/pass', 'pist/maskiner', 'pist/konton', 'live', 'hist', 'damm', 'members', 'notis', 'larmlage', 'vattenTimme'])
    await nekas(las(p, null), 'läsa /' + p + ' utan inloggning');
  // Den som får mäta kan inte skriva något annat där än de tre grenarna.
  await nekas(satt('publikt/annat', MASKIN, 1), 'maskinen skriver en egen gren');
  await nekas(satt('publikt', MASKIN, { snotemp: { 4: snotemp() } }), 'maskinen ersätter hela den publika delen');
  await nekas(tabort('publikt', MASKIN), 'maskinen tar bort hela den publika delen');
  await nekas(tabort('publikt', ADMIN), 'administratören tar bort hela den publika delen');
});

test('publikt: maskinens ställe är en sträcka med serverns klocka, och bara den egna maskinens', async () => {
  await saMaskiner();
  await far(satt('publikt/maskin/pb100', MASKIN, stalle()), 'ett ställe på spåret');
  const m = (await far(las('publikt/maskin/pb100', null), 'vem som helst läser stället')).val;
  assert.ok(Math.abs(m.t - Date.now()) < 60000 && m.seg === 117 && m.uppdrag === 'spara', JSON.stringify(m));
  await far(satt('publikt/maskin/pb100', MASKIN, { t: SV, uppdrag: 'transport' }), 'ute, men utan ställe');
  const fel = { 'egen klocka': { t: NU - 300000 }, 'tid i framtiden': { t: NU + 3600e3 }, 'latitud och longitud': { lat: 58.5020553, lon: 13.0881364 }, 'förarens namn': { namn: 'Kalle' },
    'konto': { uid: 'uid-pb100' }, 'passets id': { pass: '20261128T2215' }, 'halv sträcka': { seg: 117.5 }, 'negativ sträcka': { seg: -1 }, 'sträcka 10000': { seg: 10000 },
    'sträcka som text': { seg: '117' }, 'okänt uppdrag': { uppdrag: 'kora' } };
  for (const [vad, x] of Object.entries(fel)) await nekas(satt('publikt/maskin/pb100', MASKIN, stalle(x)), vad);
  await nekas(satt('publikt/maskin/pb100', MASKIN, { t: SV, seg: 117 }), 'utan uppdrag');
  await nekas(satt('publikt/maskin/pb100', MASKIN, { uppdrag: 'spara', seg: 117 }), 'utan tid');
  // Bara sin egen maskin, och bara medan den är aktiv.
  await nekas(satt('publikt/maskin/pb2', MASKIN, stalle()), 'maskinen skriver den andra maskinens ställe');
  await nekas(satt('publikt/maskin/pb100', MASKIN2, stalle()), 'den andra maskinen skriver över');
  await nekas(satt('publikt/maskin/PB100', MASKIN, stalle()), 'ett id med versaler');
  await nekas(tabort('publikt/maskin/pb100', MASKIN2), 'den andra maskinen tar bort stället');
  await nekas(tabort('publikt/maskin/pb100', MEDLEM), 'en medlem tar bort stället');
  // En medlems egen telefon, när en administratör lagt till den.
  await far(satt('pist/konton/uid-medlem', ADMIN, 'pb100'), 'administratören lägger till medlemmens konto');
  await far(satt('publikt/maskin/pb100', MEDLEM, stalle({ seg: 12 })), 'medlemmens telefon skriver stället');
  // När passet är slut tar maskinen bort stället. En administratör kan ta bort ett som blivit kvar, men inte skriva ett.
  await far(tabort('publikt/maskin/pb100', MASKIN), 'maskinen tar bort sitt ställe');
  await far(satt('publikt/maskin/pb100', MASKIN, stalle()), 'ett nytt ställe');
  await nekas(satt('publikt/maskin/pb100', ADMIN, stalle()), 'administratören skriver ett ställe');
  await far(tabort('publikt/maskin/pb100', ADMIN), 'administratören tar bort ett kvarglömt ställe');
  await far(satt('pist/maskiner/pb100/aktiv', ADMIN, false), 'administratören stänger av maskinen');
  await nekas(satt('publikt/maskin/pb100', MASKIN, stalle()), 'avstängd maskin skriver sitt ställe');
  await nekas(andra('publikt', MASKIN, { 'strack/1/spara': NU }), 'avstängd maskin skriver en sträcka');
  await nekas(satt('publikt/snotemp/4', MASKIN, snotemp()), 'avstängd maskin skriver en snötemperatur');
});

test('publikt: sträckornas tider går bara framåt, och går inte att ta bort', async () => {
  await saMaskiner();
  await far(andra('publikt', MASKIN, { 'strack/117/spara': NU - 5000, 'strack/118/spara': NU - 4000, 'strack/117/pista': NU - 86400e3 }), 'tre tider i ett anrop');
  await far(andra('publikt', MASKIN, { 'strack/117/spara': NU - 1000 }), 'en nyare tid');
  await far(andra('publikt', MASKIN, { 'strack/117/spara': NU - 1000 }), 'samma tid en gång till, som efter ett nätavbrott');
  await far(andra('publikt', MASKIN2, { 'strack/118/pista': NU - 3000 }), 'den andra maskinen pistar samma spår');
  // Ett pass som läses in i efterhand får sina egna, äldre tider, där inget nyare står.
  await far(andra('publikt', MASKIN, { 'strack/200/spara': NU - 3 * 86400e3 }), 'en tid för tre dygn sedan');
  await nekas(andra('publikt', MASKIN, { 'strack/117/spara': NU - 3 * 86400e3 }), 'en äldre tid över en nyare');
  const fel = { 'en tid om en timme': NU + 3600e3, 'tid i sekunder': SEK, 'tid som text': String(NU), 'en tid från 2024': 1704067200000, 'ett objekt': { t: NU } };
  for (const [vad, v] of Object.entries(fel)) await nekas(andra('publikt', MASKIN, { 'strack/119/spara': v }), vad);
  for (const k of ['strack/119/schakta', 'strack/119/transport', 'strack/119/forare', 'strack/x/spara', 'strack/12345/spara', 'strack/-1/spara', 'strack/' + ELAK + '/spara'])
    await nekas(andra('publikt', MASKIN, { [k]: NU }), 'nyckeln ' + k);
  await nekas(satt('publikt/strack/119', MASKIN, { spara: NU, namn: 'Kalle' }), 'en hel sträcka med ett eget fält');
  // En dålig tid bland bra fäller hela sändningen.
  await nekas(andra('publikt', MASKIN, { 'strack/120/spara': NU, 'strack/117/spara': NU - 60000 }), 'en äldre tid i sändningen');
  assert.equal((await las('publikt/strack/120', 'owner')).val, null);
  // Inget går att ta bort för den som mäter.
  await nekas(tabort('publikt/strack/117/spara', MASKIN), 'ta bort en tid');
  await nekas(andra('publikt', MASKIN, { 'strack/117/spara': null }), 'ta bort en tid i ett samlat anrop');
  await nekas(tabort('publikt/strack/117', MASKIN), 'ta bort en sträcka');
  await nekas(tabort('publikt/strack', MASKIN), 'ta bort alla sträckor');
  assert.deepEqual((await las('publikt/strack', null)).val, { 117: { spara: NU - 1000, pista: NU - 86400e3 }, 118: { spara: NU - 4000, pista: NU - 3000 }, 200: { spara: NU - 3 * 86400e3 } });
  // Inför en ny säsong tömmer administratören sträckorna. Mer än så kan den inte göra där.
  await nekas(tabort('publikt/strack', MEDLEM), 'en medlem tömmer sträckorna');
  await nekas(andra('publikt', ADMIN, { 'strack/1/spara': NU }), 'administratören skriver en tid');
  await far(tabort('publikt/strack', ADMIN), 'administratören tömmer sträckorna');
});

test('publikt: snötemperaturen har serverns klocka, rimliga grader och en brunn som finns', async () => {
  await saMaskiner();
  await far(satt('publikt/snotemp/9', MASKIN, snotemp()), 'en mätning vid brunn 9');
  const s = (await far(las('publikt/snotemp/9', null), 'vem som helst läser den')).val;
  assert.ok(s.c === -4.5 && Math.abs(s.t - Date.now()) < 60000, JSON.stringify(s));
  assert.deepEqual(Object.keys(s).sort(), ['c', 't'], 'inget om vem som mätte');
  await far(satt('publikt/snotemp/9', MASKIN2, snotemp({ c: -6 })), 'en ny mätning vid samma brunn skriver över');
  await far(satt('publikt/snotemp/1', MASKIN, snotemp({ c: 0 })), 'noll grader');
  await far(satt('publikt/snotemp/20', MASKIN, snotemp({ c: 1 })), 'en grad, som mätfel');
  const fel = { 'fem plusgrader': { c: 5 }, 'minus 41': { c: -41 }, 'grader som text': { c: '-4,5' }, 'egen klocka': { t: NU - 3600e3 }, 'tid i framtiden': { t: NU + 3600e3 },
    'vem som mätte': { uid: 'uid-pb100' }, 'ett namn': { namn: 'Kalle' }, 'en anteckning': { text: 'x' } };
  for (const [vad, x] of Object.entries(fel)) await nekas(satt('publikt/snotemp/4', MASKIN, snotemp(x)), vad);
  await nekas(satt('publikt/snotemp/4', MASKIN, { c: -4.5 }), 'utan tid');
  await nekas(satt('publikt/snotemp/4', MASKIN, { t: SV }), 'utan grader');
  await nekas(satt('publikt/snotemp/4', MASKIN, -4.5), 'bara ett tal');
  for (const b of ['0', '21', '04', 'x', '4,5', ELAK]) await nekas(satt('publikt/snotemp/' + b, MASKIN, snotemp()), 'brunnen ' + b);
  // En felskriven mätning går att ta bort, av den som mäter eller av en administratör.
  await far(tabort('publikt/snotemp/1', MASKIN), 'maskinen tar bort en mätning');
  await nekas(tabort('publikt/snotemp/9', MEDLEM), 'en medlem tar bort en mätning');
  await nekas(tabort('publikt/snotemp/9', null), 'någon utan inloggning tar bort en mätning');
  await nekas(satt('publikt/snotemp/4', ADMIN, snotemp()), 'administratören skriver en mätning');
  await far(tabort('publikt/snotemp/9', ADMIN), 'administratören tar bort en mätning');
  assert.deepEqual(Object.keys((await las('publikt/snotemp', null)).val), ['20']);
});

/* Appen mot de riktiga reglerna: ett pass som spårar, en snötemperatur och ett
   efterberäknat pass. Det appen vill skriva i den publika delen skickas hit. */
test('förarvyn: det appen skriver i den publika delen godtas av reglerna', async () => {
  const { laddaApp } = await import('./app-ram.mjs');
  await saMaskiner({ antenn: 3, dh: 0, dn: 0, de: 0 });
  const app = laddaApp(), skrivet = [], sant = [];
  app.ctx.dammMe = () => ({ uid: 'uid-pb100', namn: 'Maskinen' });
  app.ctx.pistSkicka = () => Promise.resolve();
  app.ctx.pistNu = () => Promise.resolve();
  app.ctx.pubSkriv = (p, d) => { skrivet.push([p, d && JSON.parse(JSON.stringify(d))]); return Promise.resolve(); };
  app.ctx.pubSkicka = p => { sant.push(JSON.parse(JSON.stringify(p))); return Promise.resolve(); };
  app.kor('puck.dev={gatt:{}};puck.vill=true');
  app.kor('applyPistMaskiner')((await las('pist/maskiner', MASKIN)).val);
  app.kor('applyPistKonto')((await las('pist/konton/uid-pb100', MASKIN)).val);
  app.kor('applyPistNat')(true);
  app.kor('applyPub')((await las('publikt', null)).val);
  assert.equal(app.kor('barTaEmot')(JSON.parse(fs.readFileSync(new URL('../app/barmark.json', import.meta.url), 'utf8'))), '');
  const nmea = s => { let x = 0; for (const c of s) x ^= c.charCodeAt(0); return '$' + s + '*' + x.toString(16).toUpperCase().padStart(2, '0') + '\r\n'; };
  const grad = (v, n) => { const g = Math.floor(v); return String(g).padStart(n, '0') + ((v - g) * 60).toFixed(7).padStart(10, '0'); };
  const prov = (i, lat, lon) => app.kor('puckMata')(nmea(`GNGGA,1200${String(i).padStart(2, '0')}.00,${grad(lat, 2)},N,${grad(lon, 3)},E,4,24,0.6,98.750,M,35.200,M,1.0,0000`) + nmea(`GNGST,1200${String(i).padStart(2, '0')}.00,0.9,,,,0.008,0.008,0.012`));
  const andas = () => new Promise(r => setImmediate(r));
  // Tjugo sekunder längs spåret, tolv meter i taget, med uppdraget Spåra.
  app.kor("pistUppdrag('spara')");
  await app.kor('pistStarta()'); await andas();
  for (let i = 0; i < 20; i++) { const p = app.varde(`demoLangsSparet(${500 + i * 6})`); prov(i, p.lat, p.lon); app.tick(); await andas(); }
  app.kor('pistStoppa()'); await andas();
  app.kor("pist.st.c='-4,5';pist.st.brunn='9'");
  await app.kor('snotempSpara()'); await andas();
  const stallen = skrivet.filter(([p, d]) => p === 'maskin/pb100' && d);
  assert.ok(stallen.length >= 3 && stallen.every(([, d]) => Number.isInteger(d.seg)), stallen.length + ' ställen: ' + JSON.stringify(stallen[0]));
  assert.ok(sant.length >= 3 && sant.flatMap(Object.keys).length >= 15, sant.length + ' sändningar med sträckor');
  assert.deepEqual(skrivet.filter(([p]) => p.startsWith('snotemp/')).map(([p, d]) => [p, d.c]), [['snotemp/9', -4.5]]);
  // Ett konto som inte får mäta kommer inte igenom med samma sändningar.
  await nekas(andra('publikt', OKANT, sant[0]), 'ett okänt konto skickar sträckorna');
  await nekas(andra('publikt', ANNAN, sant[0]), 'en medlem som inte är tillagd skickar sträckorna');
  await nekas(satt('publikt/maskin/pb100', ANNAN, stallen[0][1]), 'en medlem som inte är tillagd skriver stället');
  // I den ordning appen gjorde det.
  for (const [i, p] of sant.entries()) await far(andra('publikt', MASKIN, p), 'sträckorna, sändning ' + (i + 1) + ' av ' + sant.length);
  for (const [p, d] of skrivet) await far(d === null ? tabort('publikt/' + p, MASKIN) : satt('publikt/' + p, MASKIN, d), (d === null ? 'ta bort ' : 'skriva ') + p);
  // Så här ser det ut för den som inte är inloggad.
  const ute = (await far(las('publikt', null), 'läsa utan inloggning')).val;
  assert.equal(ute.maskin, undefined, 'maskinens ställe är borta när passet är slut');
  const tider = Object.values(ute.strack);
  assert.ok(tider.length >= 15 && tider.every(s => Object.keys(s).join() === 'spara' && Math.abs(s.spara - Date.now()) < 60000), JSON.stringify(tider[0]));
  assert.equal(ute.snotemp[9].c, -4.5);
  // Den publika sidan läser samma uppgifter med sin egen räkning (publik/rakna.js): hela kedjan från förarvyn till gästen.
  const vm = await import('node:vm'), sidan = { Intl, Math, console };
  vm.createContext(sidan); vm.runInContext(fs.readFileSync(new URL('../publik/oppet.js', import.meta.url), 'utf8'), sidan); vm.runInContext(fs.readFileSync(new URL('../publik/rakna.js', import.meta.url), 'utf8'), sidan);
  const pa = k => JSON.parse(vm.runInContext(`JSON.stringify(${k})`, sidan));
  const sparat = pa(`senastUr(${JSON.stringify(ute.strack)},'spara',${Date.now()})`);
  assert.ok(sparat && sparat.n === tider.length && Math.abs(sparat.t - Date.now()) < 60000, JSON.stringify(sparat));
  assert.equal(pa(`senastUr(${JSON.stringify(ute.strack)},'pista',${Date.now()})`), null);
  assert.equal(pa(`snotempRuta(snotempUr(${JSON.stringify(ute.snotemp)}),${Date.now()})`).varde, '−4,5 °C');
  // Och maskinens ställe, så som det stod medan passet gick.
  await far(satt('publikt/maskin/pb100', MASKIN, stallen[0][1]), 'maskinens ställe igen');
  const m = pa(`maskinUr(${JSON.stringify((await las('publikt/maskin', null)).val)})`);
  assert.ok(Math.abs(m.s - (stallen[0][1].seg * 10 + 5)) < 0.01 && m.uppdrag === 'spara', JSON.stringify(m));
  assert.equal(pa(`lage(${Date.now()},${JSON.stringify(m)})`).maskin, 'kor');
  await far(tabort('publikt/maskin/pb100', MASKIN), 'och bort igen');
  // Ett efterberäknat pass från i förrgår, som pistade: tiderna är mätningens, och de godtas.
  app.kor('applyPub')(ute);
  const p2 = (n, l = 2) => String(n).padStart(l, '0'), T0 = Math.floor((Date.now() - 2 * 864e5) / 1000) * 1000;
  const tid = ms => { const d = new Date(ms + 18000); return `${d.getUTCFullYear()}/${p2(d.getUTCMonth() + 1)}/${p2(d.getUTCDate())} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}.${p2(d.getUTCMilliseconds(), 3)}`; };
  const rader = ['%  GPST                  latitude(deg) longitude(deg)  height(m)   Q  ns   sdn(m)   sde(m)   sdu(m)  sdne(m)  sdeu(m)  sdun(m) age(s)  ratio'];
  for (let i = 0; i < 240; i++) {
    const m = app.varde(`demoLangsSparet(${500 + i / 4})`), b = app.varde(`barVid(${m.lat},${m.lon},true)`);
    rader.push(`${tid(T0 + i * 250)}   ${m.lat.toFixed(9)}   ${m.lon.toFixed(9)}   ${((b ? b.h : 127) + 0.35 + 2.7).toFixed(4)}   1  25   0.0050   0.0040   0.0120   0.0031  -0.0084  -0.0194  -2.50  168.7`);
  }
  sant.length = 0;
  app.kor('efterTaEmot')(rader.join('\r\n') + '\r\n');
  app.kor("efter.antenn='2,70';efter.uppdrag='pista'");
  app.kor('efterSpara()'); app.kor('efterSpara()');
  for (let i = 0; i < 30; i++) await andas();
  assert.equal(sant.length, 1, 'en sändning med det efterberäknade passets sträckor: ' + app.kor('efter.msg'));
  assert.ok(Object.keys(sant[0]).length >= 10 && Object.keys(sant[0]).every(k => /^strack\/[0-9]+\/pista$/.test(k)), JSON.stringify(Object.keys(sant[0]).slice(0, 3)));
  await far(andra('publikt', MASKIN, sant[0]), 'det efterberäknade passets sträckor');
  const efter = Object.values((await las('publikt/strack', null)).val).filter(s => s.pista);
  assert.ok(efter.length >= 10 && efter.every(s => s.pista >= T0 && s.pista <= T0 + 60000), JSON.stringify(efter[0]));
  // Samma pass läst in som spårning skriver inte över dagens nyare tider: appen hoppar över dem.
  const fore = (await las('publikt', null)).val;
  app.kor('applyPub')(fore);
  sant.length = 0;
  app.kor('efterTaEmot')(rader.join('\r\n') + '\r\n');
  app.kor("efter.antenn='2,70';efter.uppdrag='spara'");
  app.kor('efterSpara()'); app.kor('efterSpara()');
  for (let i = 0; i < 30; i++) await andas();
  for (const p of sant) await far(andra('publikt', MASKIN, p), 'det som blev över');
  // Sträckor som dagens pass hoppade över (det gick tolv meter i taget) får i stället det gamla passets tid.
  const sedan = (await las('publikt/strack', null)).val, idag = Object.keys(fore.strack).filter(k => fore.strack[k].spara);
  assert.ok(idag.length >= 15 && idag.every(k => sedan[k].spara === fore.strack[k].spara), 'dagens tider står kvar');
  const fyllda = Object.keys(sedan).filter(k => sedan[k].spara && !fore.strack[k].spara);
  assert.ok(fyllda.every(k => sedan[k].spara >= T0 && sedan[k].spara <= T0 + 60000), 'och det som fylldes i har mätningens tid');
  assert.deepEqual(app.fel.filter(f => !/inget nät i provet/.test(f)), []);
});

test('publikt: en medlem som tagits bort ur medlemslistan skriver inte längre i den publika delen', async () => {
  await saMaskiner();
  await far(satt('pist/konton/uid-medlem', ADMIN, 'pb100'), 'administratören lägger till medlemmens konto');
  await far(satt('publikt/maskin/pb100', MEDLEM, stalle()), 'medlemmens telefon skriver stället');
  await far(andra('publikt', MEDLEM, { 'strack/117/spara': NU - 5000 }), 'och en sträcka');
  await far(satt('publikt/snotemp/9', MEDLEM, snotemp()), 'och en snötemperatur');
  // Raden under konton står kvar, men medlemskapet är borta.
  await far(tabort('members/medlem,ett@example,com', ADMIN), 'medlemmen tas bort ur medlemslistan');
  await nekas(satt('publikt/maskin/pb100', MEDLEM, stalle({ seg: 12 })), 'borttagen medlem skriver stället');
  await nekas(tabort('publikt/maskin/pb100', MEDLEM), 'borttagen medlem tar bort stället');
  await nekas(andra('publikt', MEDLEM, { 'strack/118/spara': NU }), 'borttagen medlem skriver en sträcka');
  await nekas(satt('publikt/snotemp/4', MEDLEM, snotemp()), 'borttagen medlem skriver en snötemperatur');
  await nekas(tabort('publikt/snotemp/9', MEDLEM), 'borttagen medlem tar bort en snötemperatur');
  // Ett konto med obekräftad adress hos Google kommer inte heller igenom, fast det står under konton.
  await far(satt('members/medlem,ett@example,com', 'owner', { role: 'viewer', name: 'Medlem Ett' }), 'medlemmen läggs tillbaka');
  await nekas(satt('publikt/snotemp/4', OBEKRAFTAD, snotemp()), 'obekräftad adress skriver en snötemperatur');
  await far(satt('publikt/snotemp/4', MEDLEM, snotemp()), 'medlemmen skriver igen');
  await far(satt('publikt/maskin/pb100', MASKIN, stalle()), 'den fasta enheten går som förut');
});

/* ---------- anslagstavlan (/publikt/anslag) ----------
   Meddelanden från snögruppen till gästerna. Alla läser. Administratörer
   skriver, och sedan 8 december också den som får mäta åt maskinen
   (Kristian: förare får skriva på anslagstavlan). Det provas längst ner,
   under "Roller och åtkomst". */

const anslag = (x = {}) => Object.assign({ text: 'Premiär på torsdag. Spåret är öppet 06–22.', fran: NU - 60000, till: NU + 2 * 86400e3, t: SV }, x);

test('anslagstavlan: administratörer sätter upp, ändrar och tar ned, och alla läser', async () => {
  await saMaskiner();
  await far(satt('publikt/anslag/a1', ADMIN, anslag()), 'administratören sätter upp ett meddelande');
  const a = (await far(las('publikt/anslag/a1', null), 'vem som helst läser det')).val;
  assert.ok(a.text.startsWith('Premiär') && Math.abs(a.t - Date.now()) < 60000, JSON.stringify(a));
  assert.deepEqual(Object.keys(a).sort(), ['fran', 't', 'text', 'till'], 'inget om vem som skrev');
  await far(satt('publikt/anslag/a1', ADMIN, anslag({ text: 'Premiär på torsdag, från klockan 06.' })), 'administratören ändrar det');
  await far(satt('publikt/anslag/a2', ADMIN, anslag({ text: 'x'.repeat(240), fran: NU + 86400e3 })), 'ett på 240 tecken som börjar visas i morgon');
  // Ingen annan skriver: inte en medlem som inte får mäta, inte maskinens lösenordskonto, inte bryggan.
  for (const [vem, tok] of [['utan inloggning', null], ['en utomstående', UTANFOR], ['en medlem som inte får mäta', MEDLEM], ['en annan medlem', ANNAN], ['maskinen', MASKIN], ['bryggan', BRYGGAN], ['ett okänt lösenordskonto', OKANT], ['en administratör med obekräftad adress', token('uid-admin', 'admin@example.com', { email_verified: false })]]) {
    await nekas(satt('publikt/anslag/a3', tok, anslag()), vem + ' sätter upp ett meddelande');
    await nekas(satt('publikt/anslag/a1/text', tok, 'kapat'), vem + ' ändrar ett meddelande');
    await nekas(tabort('publikt/anslag/a1', tok), vem + ' tar ned ett meddelande');
    await far(las('publikt/anslag', tok), vem + ' läser tavlan');
  }
  // Bara de fyra fälten, med rimliga värden.
  const fel = { 'tom text': { text: '' }, '241 tecken': { text: 'x'.repeat(241) }, 'text som tal': { text: 5 }, 'tas ned innan det visas': { fran: NU, till: NU - 1 }, 'samma tid': { fran: NU, till: NU },
    'egen klocka': { t: NU - 3600e3 }, 'ett namn': { namn: 'Kalle' }, 'vem som skrev': { uid: 'uid-admin' }, 'tas ned om två år': { till: NU + 2 * 366 * 86400e3 },
    'tider i sekunder': { fran: SEK - 60, till: SEK + 3600 }, 'starttid i sekunder': { fran: SEK - 60 }, 'tid som text': { till: 'i morgon' }, 'börjar om två år': { fran: NU + 2 * 366 * 86400e3, till: NU + 2 * 366 * 86400e3 + 1 } };
  for (const [vad, x] of Object.entries(fel)) await nekas(satt('publikt/anslag/a3', ADMIN, anslag(x)), vad);
  for (const bort of ['text', 'fran', 'till', 't']) { const d = anslag(); delete d[bort]; await nekas(satt('publikt/anslag/a3', ADMIN, d), 'utan ' + bort); }
  await nekas(satt('publikt/anslag/a3', ADMIN, 'Premiär på torsdag'), 'bara en text');
  for (const id of [ELAK, 'a b', 'a=b', 'x'.repeat(41)]) await nekas(satt('publikt/anslag/' + id, ADMIN, anslag()), 'id:t ' + id);
  // Ett meddelande som redan tagits ned går att spara (för att rätta det), och att ta bort.
  await far(satt('publikt/anslag/a4', ADMIN, anslag({ fran: NU - 2 * 86400e3, till: NU - 86400e3 })), 'ett som redan gått ut');
  await far(tabort('publikt/anslag/a4', ADMIN), 'administratören tar bort det');
  await far(tabort('publikt/anslag/a1', ADMIN), 'och tar ned det första');
  assert.deepEqual(Object.keys((await las('publikt/anslag', null)).val), ['a2']);
});

test('anslagstavlan: det appen skriver godtas av reglerna, och den publika sidan visar det', async () => {
  const { laddaApp } = await import('./app-ram.mjs');
  const app = laddaApp(), skrivet = [];
  app.ctx.pubSkriv = (p, d) => { skrivet.push([p, d && JSON.parse(JSON.stringify(d))]); return Promise.resolve(); };
  app.kor('setAdmin(true,"admin@example,com")');
  app.kor('applyPub')({});
  const imorgon = app.kor('toLocalDT')(Date.now() + 86400e3);
  app.kor(`anslagForm.text=${JSON.stringify('Premiär på torsdag.\nSpåret är öppet 06–22. <b>Välkomna!</b>')};anslagForm.till=${JSON.stringify(imorgon)}`);
  await app.kor('anslagSpara()');
  assert.equal(skrivet.length, 1, app.kor('anslagForm.msg'));
  const [adress, data] = skrivet[0];
  await nekas(satt('publikt/' + adress, MEDLEM, data), 'en medlem skickar samma meddelande');
  await nekas(satt('publikt/' + adress, null, data), 'någon utan inloggning skickar samma meddelande');
  await far(satt('publikt/' + adress, ADMIN, data), 'administratörens meddelande, som appen skrev det');
  // Den publika sidan läser tavlan med sin egen räkning (publik/rakna.js).
  const tavla = (await far(las('publikt/anslag', null), 'läsa tavlan utan inloggning')).val;
  const vm = await import('node:vm'), sidan = { Intl, Math, console };
  vm.createContext(sidan); vm.runInContext(fs.readFileSync(new URL('../publik/oppet.js', import.meta.url), 'utf8'), sidan); vm.runInContext(fs.readFileSync(new URL('../publik/rakna.js', import.meta.url), 'utf8'), sidan);
  const pa = k => JSON.parse(vm.runInContext(`JSON.stringify(${k})`, sidan));
  const visas = pa(`anslagUr(${JSON.stringify(tavla)},${Date.now() + 1000})`);
  assert.deepEqual(visas.map(a => a.text), ['Premiär på torsdag.\nSpåret är öppet 06–22. <b>Välkomna!</b>'], 'texten kommer fram som den skrevs, och visas som text');
  assert.deepEqual(pa(`anslagUr(${JSON.stringify(tavla)},${Date.now() + 2 * 86400e3})`), [], 'i övermorgon är det nedtaget');
  // Appen läser tillbaka det och tar bort det.
  app.kor('applyPub')({ anslag: tavla });
  const id = adress.split('/')[1];
  await app.kor(`anslagBort(${JSON.stringify(id)})`); await app.kor(`anslagBort(${JSON.stringify(id)})`);
  assert.deepEqual(skrivet[1], [adress, null]);
  await far(tabort('publikt/' + adress, ADMIN), 'administratören tar ned det');
  assert.deepEqual(app.fel.filter(f => !/inget nät i provet/.test(f)), []);
});

/* En spårning inskriven för hand i Snökoll, mot de riktiga reglerna, och
   vad den publika sidan då säger. */
/* ---------- öppettider och stängningar (/publikt/oppet) ----------
   De ordinarie öppettiderna och stängningarna av spåret. Alla läser, bara
   administratörer skriver (Kristian, 13 december 2026): inte de som får
   mäta åt maskinen, fast de skriver på anslagstavlan bredvid. Aldrig vem
   som stängde: det som står här kan vem som helst läsa. */

const ordtid = (x = {}) => Object.assign({ fran: 360, till: 1320, t: SV }, x);
const stangning = (x = {}) => Object.assign({ orsak: 'sno', omf: 'hela', fran: NU + 3600e3, till: NU + 2 * 86400e3, t: SV }, x);

test('öppettider: bara administratörer ställer in tiderna och stänger spåret, och alla läser', async () => {
  await saMaskiner();
  await far(satt('pist/konton/uid-medlem', 'owner', 'pb100'), 'medlemmen får mäta åt maskinen');
  await far(satt('publikt/oppet/ord', ADMIN, ordtid()), 'administratören ställer in 06–22');
  await far(satt('publikt/oppet/stangning/s1', ADMIN, stangning()), 'administratören lägger in en stängning');
  const o = (await far(las('publikt/oppet', null), 'vem som helst läser')).val;
  assert.equal(o.ord.fran, 360); assert.equal(o.ord.till, 1320); assert.equal(o.stangning.s1.orsak, 'sno');
  assert.ok(Math.abs(o.stangning.s1.t - Date.now()) < 60000 && Math.abs(o.ord.t - Date.now()) < 60000, 'tiden är serverns');
  const ANDRA = [['utan inloggning', null], ['en utomstående', UTANFOR], ['en medlem', ANNAN], ['en medlem som får mäta', MEDLEM], ['maskinens konto', MASKIN], ['bryggan', BRYGGAN],
    ['ett okänt lösenordskonto', OKANT], ['en administratör med obekräftad adress', token('uid-admin', 'admin@example.com', { email_verified: false })],
    ['ett lösenordskonto med administratörens adress', losen('uid-falsk', 'admin@example.com')]];
  for (const [vem, tok] of ANDRA) {
    await nekas(satt('publikt/oppet/ord', tok, ordtid({ till: 1200 })), vem + ' ändrar de ordinarie tiderna');
    await nekas(satt('publikt/oppet/ord/till', tok, 1200), vem + ' ändrar stängningstiden');
    await nekas(satt('publikt/oppet/stangning/s2', tok, stangning()), vem + ' stänger spåret');
    await nekas(satt('publikt/oppet/stangning/s1/till', tok, NU + 3 * 86400e3), vem + ' förlänger en stängning');
    await nekas(andra('publikt/oppet/stangning/s1', tok, { till: NU + 7200e3, t: SV }), vem + ' öppnar spåret i förtid');
    await nekas(tabort('publikt/oppet/stangning/s1', tok), vem + ' tar bort en stängning');
    await nekas(tabort('publikt/oppet/ord', tok), vem + ' tar bort de ordinarie tiderna');
    await nekas(tabort('publikt/oppet', tok), vem + ' tar bort alltihop');
    assert.equal((await far(las('publikt/oppet', tok), vem + ' läser')).val.ord.till, 1320);
  }
  // Den som får mäta skriver på anslagstavlan som förut. Det är just den regeln som inte fick kopieras hit.
  await far(satt('publikt/anslag/a1', MEDLEM, anslag()), 'föraren skriver på anslagstavlan som förut');
  // Administratören ändrar, öppnar i förtid och tar bort.
  await far(satt('publikt/oppet/ord', ADMIN, ordtid({ fran: 420, till: 1260 })), 'administratören ändrar till 07–21');
  await far(andra('publikt/oppet/stangning/s1', ADMIN, { till: NU + 3 * 86400e3, t: SV }), 'och förlänger stängningen');
  await far(satt('publikt/oppet/stangning/s2', ADMIN, stangning({ fran: NU + 5 * 86400e3, till: NU + 6 * 86400e3 })), 'och lägger in en till');
  await far(tabort('publikt/oppet/stangning/s2', ADMIN), 'och tar bort den');
  assert.deepEqual(Object.keys((await las('publikt/oppet/stangning', null)).val), ['s1']);
  await far(tabort('publikt/oppet/ord', ADMIN), 'och tar bort de ordinarie tiderna, så att reserven 06–22 gäller');
});

test('öppettider: fälten kontrolleras, och en stängning får sakna öppningstid', async () => {
  const P = 'publikt/oppet/';
  // De ordinarie tiderna: hela minuter från midnatt, öppningen före stängningen.
  await far(satt(P + 'ord', ADMIN, ordtid({ fran: 0, till: 1440 })), 'öppet dygnet runt');
  const felOrd = { 'samma tid': { till: 360 }, 'stänger före öppningen': { fran: 1320, till: 360 }, 'före midnatt': { fran: -1 }, 'efter midnatt': { till: 1441 }, 'öppnar vid midnatt nästa dygn': { fran: 1440, till: 1440 },
    'halv minut': { fran: 360.5 }, 'klockslag som text': { fran: '06:00' }, 'timmar i stället för minuter': { fran: 6, till: 22.5 }, 'egen klocka': { t: NU - 3600e3 }, 'ett namn': { namn: 'Kalle' }, 'vem som ändrade': { uid: 'uid-admin' } };
  for (const [vad, x] of Object.entries(felOrd)) await nekas(satt(P + 'ord', ADMIN, ordtid(x)), 'ordinarie: ' + vad);
  for (const bort of ['fran', 'till', 't']) { const d = ordtid(); delete d[bort]; await nekas(satt(P + 'ord', ADMIN, d), 'ordinarie utan ' + bort); }
  await nekas(satt(P + 'ord', ADMIN, '06–22'), 'ordinarie som text');
  assert.equal((await las(P + 'ord', null)).val.till, 1440, 'inget av felen ändrade något');

  // Stängningarna: sex anledningar, hela spåret eller delar, och pistning och säsongens slut bara hela.
  let n = 0;
  for (const orsak of ['sno', 'brist', 'even', 'pist', 'annat', 'sasong']) await far(satt(P + 'stangning/ok' + n++, ADMIN, stangning({ orsak })), orsak + ', hela spåret');
  for (const orsak of ['sno', 'brist', 'even', 'annat']) await far(satt(P + 'stangning/ok' + n++, ADMIN, stangning({ orsak, omf: 'delar' })), orsak + ', delar av spåret');
  for (const orsak of ['pist', 'sasong']) await nekas(satt(P + 'stangning/nej', ADMIN, stangning({ orsak, omf: 'delar' })), orsak + ', delar av spåret');
  const utanTill = stangning({ orsak: 'brist' }); delete utanTill.till;
  await far(satt(P + 'stangning/vetinte', ADMIN, utanTill), 'utan öppningstid: vet inte än');
  assert.equal((await las(P + 'stangning/vetinte', null)).val.till, undefined);
  await far(satt(P + 'stangning/rad', ADMIN, stangning({ rad: 'x'.repeat(120), notis: false })), 'med egen rad på 120 tecken och utan notis');
  await far(satt(P + 'stangning/gammal', ADMIN, stangning({ fran: NU - 3 * 86400e3, till: NU - 86400e3 })), 'en som redan är över');
  await far(andra(P + 'stangning/vetinte', ADMIN, { fran: NU - 3600e3, till: NU, t: SV }), 'öppna nu: öppningstiden sätts till nu');
  const fel = { 'okänd anledning': { orsak: 'fest' }, 'anledning som tal': { orsak: 5 }, 'tom anledning': { orsak: '' }, 'okänd omfattning': { omf: 'halva' }, 'omfattning som tal': { omf: 1 },
    'öppnar innan det stänger': { fran: NU, till: NU - 1 }, 'öppnar samtidigt': { fran: NU, till: NU }, 'tom rad': { rad: '' }, '121 tecken': { rad: 'x'.repeat(121) }, 'rad som tal': { rad: 5 },
    'notis som ja': { notis: true }, 'notis som text': { notis: 'nej' }, 'egen klocka': { t: NU - 3600e3 }, 'ett namn': { namn: 'Kalle' }, 'vem som stängde': { uid: 'uid-admin' }, 'vilka delar': { delar: 'norra slingan' },
    'tider i sekunder': { fran: SEK - 60, till: SEK + 3600 }, 'starttid i sekunder': { fran: SEK - 60 }, 'tid som text': { till: 'på tisdag' }, 'öppnar om två år': { till: NU + 2 * 366 * 86400e3 },
    'stänger om två år': { fran: NU + 2 * 366 * 86400e3, till: NU + 2 * 366 * 86400e3 + 1 } };
  for (const [vad, x] of Object.entries(fel)) await nekas(satt(P + 'stangning/nej', ADMIN, stangning(x)), 'stängning: ' + vad);
  for (const bort of ['orsak', 'omf', 'fran', 't']) { const d = stangning(); delete d[bort]; await nekas(satt(P + 'stangning/nej', ADMIN, d), 'stängning utan ' + bort); }
  await nekas(satt(P + 'stangning/nej', ADMIN, 'Stängt för snöproduktion'), 'bara en text');
  for (const id of [ELAK, 'a b', 'a=b', 'x'.repeat(41)]) await nekas(satt(P + 'stangning/' + id, ADMIN, stangning()), 'id:t ' + id);
  assert.equal((await las(P + 'stangning/nej', null)).val, null, 'inget av felen sparades');
  // Inget annat ryms under /publikt/oppet, inte ens för en administratör.
  await nekas(satt(P + 'annat', ADMIN, 1), 'en egen gren under oppet');
  await nekas(satt(P + 'stangning', ADMIN, 'stängt'), 'en text i stället för listan');
  await nekas(satt(P + 'ord/stangd', ADMIN, true), 'ett eget fält i de ordinarie tiderna');
});

/* Det Snökoll skriver när en administratör stänger spåret (app/index.html,
   laddad som i test/app.test.mjs), mot de riktiga reglerna. Ändras ett fält
   i appen eller i reglerna utan att det andra följer med fälls provet. */
test('öppettider: det appen själv skriver godtas av reglerna, och bara från en administratör', async () => {
  const { laddaApp } = await import('./app-ram.mjs');
  const kopia = x => JSON.parse(JSON.stringify(x));
  await saMaskiner();
  const app = laddaApp(), skrivet = [];
  app.ctx.pubSkriv = (p, d) => { skrivet.push([p, d && kopia(d)]); return Promise.resolve(); };
  app.kor('setAdmin(true,"admin@example,com")');
  // Appen läser den publika delen som Spårkartan gör, utan inloggning.
  const hamta = async () => { const o = (await far(las('publikt/oppet', null), 'läsa öppettiderna utan inloggning')).val; app.kor('applyPub')({ oppet: o }); return o || {}; };
  let antal = 0;
  const skicka = async vad => {
    assert.equal(skrivet.length, ++antal, vad + ': appen skrev inte precis en gång. ' + app.kor('op.msg') + ' ' + app.kor('op.f&&op.f.fel'));
    const [adress, data] = skrivet.at(-1), p = 'publikt/' + adress;
    assert.match(adress, /^oppet\/(ord|stangning\/s[a-z0-9]{6,20})$/, vad);
    for (const [vem, tok] of [['utan inloggning', null], ['en medlem', MEDLEM], ['den som får mäta', MASKIN]])
      await nekas(data === null ? tabort(p, tok) : satt(p, tok, data), vad + ', från ' + vem);
    await far(data === null ? tabort(p, ADMIN) : satt(p, ADMIN, data), vad + ', som appen skrev det');
    return hamta();
  };
  const tva = async f => { await app.kor(f); await app.kor(f); };
  const id = () => skrivet.at(-1)[0].split('/')[2];
  // Spårkartans räkning (publik/oppet.js och publik/rakna.js), som läser samma gren utan inloggning: det gästen ser överst på sidan.
  const vm = await import('node:vm'), sidan = { Intl, Math };
  vm.createContext(sidan); for (const f of ['oppet.js', 'rakna.js']) vm.runInContext(fs.readFileSync(new URL('../publik/' + f, import.meta.url), 'utf8'), sidan);
  const gast = o => { sidan.O = o; return JSON.parse(vm.runInContext('JSON.stringify(lageText(lage(Date.now(),null,oppetUr(O)),null,varv(false),true,null))', sidan)); };
  const iAppen = () => app.kor('Oppettid.status(opL(),Date.now()).rubrik');
  await hamta();
  app.visa('anslag');

  // De ordinarie tiderna, och ångra: inget var inställt, så inställningen tas bort igen.
  app.kor('opOrdBlad()'); app.kor("opOrdSatt('fran','420')"); app.kor("opOrdSatt('till','1290')");
  await app.kor('opOrdSpara()');
  let o = await skicka('de ordinarie tiderna');
  assert.deepEqual([o.ord.fran, o.ord.till, Object.keys(o.ord).sort()], [420, 1290, ['fran', 't', 'till']]);
  assert.ok(Math.abs(o.ord.t - Date.now()) < 60000, 'molnets klocka står i tiderna');
  await app.kor('opAngra()');
  o = await skicka('ångra de ordinarie tiderna');
  assert.equal(o.ord, undefined);

  // Spåret stängs nu, med en egen rad. Förlängs ett dygn, och öppnas sedan i förtid.
  app.kor("opOppna('ny')"); app.kor("opSatt('orsak','sno')"); app.kor("opRad('Parkeringen är öppen som vanligt.')");
  await app.kor('opSpara()');
  o = await skicka('en stängning från nu');
  const s1 = id();
  assert.deepEqual(Object.keys(o.stangning[s1]).sort(), ['fran', 'omf', 'orsak', 'rad', 't', 'till'], 'inget om vem som stängde');
  assert.equal(app.kor('Oppettid.aktiv(opL(),Date.now()).id'), s1, 'appen läser tillbaka sin stängning som pågående');
  // Gästen ser det direkt: samma rubrik som administratören, och den egna raden.
  let g = gast(o);
  assert.equal(g.klass, 'stangt'); assert.equal(g.rubrik, iAppen()); assert.match(g.rubrik, /^Stängt – öppnar /);
  assert.deepEqual(g.rader, [{ t: 'Parkeringen är öppen som vanligt.', egen: true }]);
  app.kor(`opOppna('forlang',${JSON.stringify(s1)})`); app.kor("opSatt('plus',1)");
  await app.kor('opSpara()');
  const forr = o.stangning[s1].till;
  o = await skicka('stängningen förlängs');
  assert.ok(o.stangning[s1].till - forr > 82800e3 && o.stangning[s1].till - forr < 90000e3, 'ett dygn till');
  await tva('opOppnaNu()');
  o = await skicka('spåret öppnas i förtid');
  assert.ok(o.stangning[s1].till <= Date.now() && o.stangning[s1].till > o.stangning[s1].fran, 'sluttiden är nu, och stängningen ligger kvar');
  assert.equal(app.kor('Oppettid.aktiv(opL(),Date.now())'), null);
  g = gast(o);
  assert.notEqual(g.klass, 'stangt', 'och på Spårkartan är spåret inte längre stängt'); assert.equal(g.rubrik, iAppen()); assert.deepEqual(g.rader, []);

  // En stängning senare, på delar av spåret. Ändras till pistning (alltid hela spåret), och tas bort före start.
  app.kor("opOppna('ny')"); app.kor("opSatt('orsak','even')"); app.kor("opSatt('omf','delar')"); app.kor("opSatt('start','tid')");
  app.kor(`opSatt('frandag','${app.kor('Oppettid.sv(Date.now()).dygn') + 3}')`);
  await app.kor('opSpara()');
  o = await skicka('en stängning av delar av spåret, senare');
  const s2 = id();
  assert.deepEqual([o.stangning[s2].orsak, o.stangning[s2].omf], ['even', 'delar']);
  app.kor(`opOppna('andra',${JSON.stringify(s2)})`); app.kor("opSatt('orsak','pist')");
  await app.kor('opSpara()');
  o = await skicka('stängningen ändras till pistning');
  assert.deepEqual([o.stangning[s2].orsak, o.stangning[s2].omf], ['pist', 'hela']);
  app.kor(`opOppna('andra',${JSON.stringify(s2)})`);
  await tva('opTaBort()');
  o = await skicka('stängningen tas bort före start');
  assert.deepEqual(Object.keys(o.stangning), [s1]);
  await app.kor('opAngra()');
  o = await skicka('borttagningen ångras');
  assert.deepEqual([o.stangning[s2].orsak, o.stangning[s2].omf], ['pist', 'hela']);
  app.kor(`opOppna('andra',${JSON.stringify(s2)})`); await tva('opTaBort()');
  await skicka('och tas bort igen');

  // Snöbrist utan öppningstid, som sedan ångras. Och säsongens slut, tills spåret öppnas igen.
  app.kor("opOppna('ny')"); app.kor("opSatt('orsak','brist')");
  await app.kor('opSpara()');
  o = await skicka('snöbrist utan öppningstid');
  assert.deepEqual(Object.keys(o.stangning[id()]).sort(), ['fran', 'omf', 'orsak', 't']);
  await app.kor('opAngra()');
  await skicka('snöbristen ångras');
  app.kor("opOppna('ny')"); app.kor("opSatt('orsak','sasong')");
  await app.kor('opSpara()');
  o = await skicka('säsongen är slut');
  const s3 = id();
  assert.deepEqual([o.stangning[s3].orsak, o.stangning[s3].omf, 'till' in o.stangning[s3]], ['sasong', 'hela', false]);
  assert.equal(app.kor('Oppettid.status(opL(),Date.now()).rubrik'), 'Stängt för säsongen');
  g = gast(o);
  assert.deepEqual([g.klass, g.rubrik, g.ord], ['sasong', 'Stängt för säsongen', ''], 'Spårkartan säger detsamma, utan de ordinarie tiderna');
  await tva('opOppnaNu()');
  o = await skicka('spåret öppnas igen efter säsongens slut');
  assert.ok(o.stangning[s3].till > o.stangning[s3].fran);
  assert.notEqual(app.kor('Oppettid.status(opL(),Date.now()).klass'), 'sasong');
  assert.deepEqual(app.fel.filter(f => !/inget nät i provet/.test(f)), []);
});

test('spårning för hand: det appen skriver godtas av reglerna, och den publika sidan säger hur mycket som är spårat', async () => {
  const { laddaApp } = await import('./app-ram.mjs');
  await saMaskiner({ antenn: 3 });
  const app = laddaApp(), sant = [], skrivet = [];
  app.ctx.dammMe = () => ({ uid: 'uid-pb100', namn: 'Maskinen' });
  app.ctx.pubSkicka = p => { sant.push(JSON.parse(JSON.stringify(p))); return Promise.resolve(); };
  app.ctx.pubSkriv = (p, d) => { skrivet.push([p, d]); return Promise.resolve(); };
  app.kor('applyPistMaskiner')((await las('pist/maskiner', MASKIN)).val);
  app.kor('applyPistKonto')((await las('pist/konton/uid-pb100', MASKIN)).val);
  app.kor('applyPistNat')(true);
  app.kor('applyPub')((await las('publikt', null)).val);
  app.kor("pist.sh.fran='4';pist.sh.till='9'");
  await app.kor('sparHandSpara()'); await app.kor('sparHandSpara()');
  assert.equal(sant.length, 1, app.kor('pist.sh.msg'));
  const antal = Object.keys(sant[0]).length;
  assert.ok(antal >= 60 && antal <= 75, antal + ' sträckor mellan brunn 4 och brunn 9, åt båda hållen');
  for (const [vem, tok] of [['en medlem som inte får mäta', ANNAN], ['en administratör som inte får mäta', ADMIN], ['någon utan inloggning', null], ['bryggan', BRYGGAN]])
    await nekas(andra('publikt', tok, sant[0]), vem + ' skriver in spårningen');
  await far(andra('publikt', MASKIN, sant[0]), 'den som får mäta skriver in spårningen');
  // Den publika sidan räknar ur det som står där: så här mycket är spårat.
  const strack = (await far(las('publikt/strack', null), 'läsa utan inloggning')).val;
  const vm = await import('node:vm'), sidan = { Intl, Math, console };
  vm.createContext(sidan); vm.runInContext(fs.readFileSync(new URL('../publik/oppet.js', import.meta.url), 'utf8'), sidan); vm.runInContext(fs.readFileSync(new URL('../publik/rakna.js', import.meta.url), 'utf8'), sidan);
  const pa = k => JSON.parse(vm.runInContext(`JSON.stringify(${k})`, sidan));
  const sp = pa(`(()=>{const r=sparatUr(${JSON.stringify(strack)},${Date.now()});return {m:r.m,hela:r.hela,bitar:sparatBitar(r.S)};})()`);
  assert.deepEqual([sp.m, sp.hela, sp.bitar.length], [antal * 10, false, 2], JSON.stringify(sp));
  assert.match(pa(`lageText(lage(Date.UTC(2026,11,3,11),null),null,varv(false),true,{m:${sp.m},hela:false})`).text, /^0,7 av 2,3 km är spårat\./);
  // En äldre tid över samma sträckor går inte in, och ingen som mäter kan ta bort dem.
  await nekas(andra('publikt', MASKIN, Object.fromEntries(Object.keys(sant[0]).map(k => [k, Date.now() - 3600e3]))), 'en äldre spårning över en nyare');
  await nekas(tabort('publikt/strack', MASKIN), 'den som mäter tar bort allt som står som spårat');
  // Appen hoppar själv över det som redan har en nyare tid: samma val igen, en timme bakåt, skickar ingenting.
  app.kor('applyPub')((await las('publikt', null)).val);
  app.kor(`pist.sh.fran='4';pist.sh.till='9';pist.sh.nar=${JSON.stringify(app.kor('toLocalDT')(Date.now() - 3600e3))}`);
  await app.kor('sparHandSpara()'); await app.kor('sparHandSpara()');
  assert.equal(sant.length, 1, 'inget nytt skickat: ' + app.kor('pist.sh.msg'));
  // En administratör tar bort allt som står som spårat, som appens knapp gör.
  app.kor('setAdmin(true,"admin@example,com")');
  await app.kor('sparHandTom()'); await app.kor('sparHandTom()');
  assert.deepEqual(skrivet, [['strack', null]]);
  await far(tabort('publikt/strack', ADMIN), 'administratören tar bort allt som står som spårat');
  assert.equal((await las('publikt/strack', null)).val, null);
  assert.deepEqual(app.fel.filter(f => !/inget nät i provet/.test(f)), []);
});

/* ---------- notiser till gästerna (/publikNotis) ----------
   Gästsidan loggar in anonymt och sparar telefonens notisadress under sitt
   eget id. Ingen kan läsa adresserna utom molnfunktionen (som går förbi
   reglerna), och en anonym inloggning når ingenting annat. */
const ANONYM = (uid = 'uid-gast') => token(uid, undefined, { email_verified: false, firebase: { sign_in_provider: 'anonymous', identities: {} } });
const prenum = (x = {}) => Object.assign({
  e: 'https://fcm.googleapis.com/fcm/send/dQw4w9WgXcQ:APA91bHun4MxP5egoKMwt2KZFBaFUH-1RYqx',
  k: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
  a: 'tBHItJI5svbpez7KI4CCXg', ts: { '.sv': 'timestamp' }
}, x);

test('gästernas notiser: en anonym telefon sparar och tar bort sin egen adress, och når inget annat', async () => {
  const GAST = ANONYM(), ANDRA = ANONYM('uid-gast2');
  await far(satt('publikNotis/uid-gast', GAST, prenum()), 'gästen sparar sin adress');
  for (const e of ['https://updates.push.services.mozilla.com/wpush/v2/gAAAAABk_x', 'https://web.push.apple.com/QGuQyavXutnMYw4eVxsJ5cbB', 'https://wns2-db5p.notify.windows.com/w/?token=BQYAAAD%2bK1z~x='])
    await far(satt('publikNotis/uid-gast', GAST, prenum({ e })), 'en adress hos ' + e.split('/')[2]);
  // Ingen läser adresserna, inte ens den som sparat dem eller en administratör.
  for (const [vem, tok] of [['gästen själv', GAST], ['en annan gäst', ANDRA], ['en administratör', ADMIN], ['någon utan inloggning', null]])
    await nekas(las('publikNotis', tok), vem + ' läser adresserna');
  await nekas(las('publikNotis/uid-gast', GAST), 'gästen läser sin egen adress');
  // Bara sin egen, och bara som anonym.
  await nekas(satt('publikNotis/uid-gast', ANDRA, prenum()), 'en annan gäst skriver över adressen');
  await nekas(tabort('publikNotis/uid-gast', ANDRA), 'en annan gäst tar bort adressen');
  await nekas(satt('publikNotis/uid-medlem', MEDLEM, prenum()), 'en medlem med Google sparar en gästadress');
  await nekas(satt('publikNotis/uid-gast', null, prenum()), 'någon utan inloggning sparar en adress');
  // Bara adresser hos de kända notistjänsterna: annars kunde vem som helst få molnfunktionen att anropa vilken adress som helst.
  for (const [x, vad] of [[{ e: 'https://example.com/push/abcdefghij' }, 'en okänd tjänst'], [{ e: 'http://fcm.googleapis.com/fcm/send/abc' }, 'utan https'],
    [{ e: 'https://fcm.googleapis.com.example.com/fcm/send/abc' }, 'en adress som bara börjar likadant'], [{ e: 'https://fcm.googleapis.com/' + 'a'.repeat(800) }, 'för lång'],
    [{ k: 'kort' }, 'en för kort nyckel'], [{ a: 'a<b>c' + 'd'.repeat(20) }, 'konstiga tecken'], [{ ts: Date.now() - 3600e3 }, 'en egen tid'], [{ namn: 'Kalle' }, 'ett fält till']])
    await nekas(satt('publikNotis/uid-gast', GAST, prenum(x)), vad);
  await nekas(satt('publikNotis/uid-gast', GAST, { e: prenum().e }), 'en adress utan nycklar');
  await far(tabort('publikNotis/uid-gast', GAST), 'gästen tar bort sin adress');
  // Den anonyma inloggningen ger inget annat.
  await far(satt('publikt/anslag/a1', 'owner', { text: 'Hej', fran: NU - 1000, till: NU + 3600e3, t: NU }), 'så in');
  for (const p of ['live', 'hist', 'members', 'damm', 'notis', 'larmlage', 'pist/strack', 'pist/nu', 'pist/maskiner'])
    await nekas(las(p, GAST), 'en gäst läser ' + p);
  for (const [p, d] of [['publikt/anslag/a2', { text: 'Fel', fran: NU, till: NU + 1000, t: { '.sv': 'timestamp' } }], ['publikt/strack/3/spara', NU], ['publikt/snotemp/9', { c: -3, t: { '.sv': 'timestamp' } }], ['notis/uid-gast/abcdefgh12', { token: 'x'.repeat(30), ts: NU }]])
    await nekas(satt(p, GAST, d), 'en gäst skriver ' + p);
  assert.equal((await far(las('publikt', GAST), 'en gäst läser den publika delen, som alla')).val.anslag.a1.text, 'Hej');
});

/* ---------- Roller och åtkomst (/atkomst, /ansokan, /kontakt), 8 december ----------
   Tre nya grenar och en ny, lägre roll (docs/roller-och-atkomst.md):

   - volontär: ser driftdatan men ändrar ingenting
   - medlem via /atkomst: samma rätt som en medlem via /members, också med
     Facebook, men aldrig administratör
   - administratör: som förut, bara Google och bara via /members

   Varje roll provas för sig. Det viktigaste står i provens namn: en volontär
   skriver bara sin egen ansökan, kontakt och notis och sitt eget lämnande; ett
   Facebook-konto blir aldrig administratör; och /publikt är fortfarande det
   enda som går att läsa utan inloggning. */

const fb = (uid, email, x = {}) => token(uid, email, Object.assign({ email_verified: false, firebase: { sign_in_provider: 'facebook.com', identities: {} } }, x));
// Facebook-konton kan sakna adress helt. Då finns varken email eller email_verified i inloggningen.
const UTAN_ADRESS = { email_verified: undefined };
const VOL_G = token('uid-volg', 'vol.g@example.com');
const VOL_F = fb('uid-volf', 'vol.f@example.com');
const VOL_F2 = fb('uid-volf2', undefined, UTAN_ADRESS);
const MED_G = token('uid-medg', 'med.g@example.com');
const MED_F = fb('uid-medf', undefined, UTAN_ADRESS);
const SOK_G = token('uid-sokg', 'sok.g@example.com');
const SOK_F = fb('uid-sokf', undefined, UTAN_ADRESS);
const UTAN_F = fb('uid-utanf', 'utan.f@example.com');
// Bryggan loggar in med lösenord. I proven högre upp härmas den med en Google-inloggning, och det räcker där,
// eftersom bryggan känns igen på sitt uid. Här spelar inloggningsvägen roll.
const BRYGGAN_L = losen(BRYGGA, 'brygga@example.com');
/* E-post och lösenord (13 december): ett lösenordskonto som bekräftat sin
   adress släpps in via /atkomst, som Google och Facebook. Utan bekräftad
   adress är det samma konto som förut: ingenting. */
const losenB = (uid, email) => token(uid, email, { firebase: { sign_in_provider: 'password', identities: {} } });
const VOL_L = losenB('uid-voll', 'vol.l@example.com');
const MED_L = losenB('uid-medl', 'med.l@example.com');
const SOK_L = losenB('uid-sokl', 'sok.l@example.com');
const VOL_L_OBEKR = losen('uid-voll', 'vol.l@example.com');
const MED_L_OBEKR = losen('uid-medl', 'med.l@example.com');
const SOK_L_OBEKR = losen('uid-sokl', 'sok.l@example.com');
const VOLONTARER = [['en volontär med Google', VOL_G, 'uid-volg', 'google.com'], ['en volontär med Facebook', VOL_F, 'uid-volf', 'facebook.com'], ['en volontär med Facebook utan adress', VOL_F2, 'uid-volf2', 'facebook.com'], ['en volontär med lösenord och bekräftad adress', VOL_L, 'uid-voll', 'password']];
const NYA_MEDLEMMAR = [['en medlem med Google via /atkomst', MED_G, 'uid-medg', 'google.com'], ['en medlem med Facebook via /atkomst', MED_F, 'uid-medf', 'facebook.com'], ['en medlem med lösenord och bekräftad adress via /atkomst', MED_L, 'uid-medl', 'password']];

const atk = (roll, via, x = {}) => Object.assign({ roll, namn: 'Prov Provsson', sedan: NU - 60000, via, av: 'uid-admin' }, x);
const ansok = (via, x = {}) => Object.assign({ namn: 'Anna Andersson', text: 'Hjälper till i kiosken på tisdagar.', vill: 'volontar', via, epost: 'anna@example.com', ts: SV }, x);
const kont = (x = {}) => Object.assign({ tel: '+46 70-123 45 67', ts: SV }, x);
const telefon = (x = {}) => Object.assign({ token: 'x'.repeat(40), ts: Date.now(), namn: 'Telefon', ua: 'prov' }, x);
const TEL = 'abcdefgh12345678';
const ettLarm = () => ({ typ: 'enhet', titel: 'Kanon 5 står i fel', text: '', sedan: Date.now() });
async function saAtkomst() {
  await far(satt('atkomst', 'owner', {
    'uid-volg': atk('volontar', 'google.com'), 'uid-volf': atk('volontar', 'facebook.com'), 'uid-volf2': atk('volontar', 'facebook.com'),
    'uid-medg': atk('medlem', 'google.com'), 'uid-medf': atk('medlem', 'facebook.com'),
    'uid-voll': atk('volontar', 'password'), 'uid-medl': atk('medlem', 'password')
  }), 'så in åtkomsten');
}
// Det en medlem läser i dag, och allt annat.
/* Basstationen (/bas, 10 december). Basens eget konto är ett lösenordskonto,
   knutet till sin station under bas/konton. Uppställningen är basens låsta
   läge: läget, ramen, epoken och källan står fast när den väl är sparad. */
const BAS = losen('uid-bas1', 'bas1@example.com');
const uppst = (uid, x = {}) => Object.assign({ lat: 58.5021, lon: 13.0881, h: 160.123, ram: 'ITRF2020', epok: 2026.94, kalla: 'ppk-lidk', fran: NU - 86400e3, status: 'aktiv', uid, namn: 'Prov' }, x);
const basStatus = (x = {}) => Object.assign({ ts: SV, lage: 'last', uppst: 'u1', dist: 0.004, sand: true, x: 3267000.1, y: 756000.2, z: 5413000.3, fw: '1.0.0' }, x);
const forslag = (x = {}) => Object.assign({ ts: NU - 60000, lat: 58.50211, lon: 13.08811, h: 160.13, n: 3600 }, x);
const baskalib = (uid, x = {}) => Object.assign({ ts: SV, dn: 0.012, de: -0.008, dh: 0.031, n: 3, punkter: '-Okp_1,-Okp_2,-Okp_3', rest: '-Okp_1:0.001,-0.002,0.004;-Okp_2:-0.001,0.002,-0.003', uid, namn: 'Prov' }, x);
async function saBas() {
  await far(andra('', 'owner', { 'bas/konton/uid-bas1': 'bas1', 'bas/uppst/bas1/u1': uppst('uid-admin'), 'bas/aktiv/bas1': 'u1' }), 'så in basen');
}

const DRIFT = ['live', 'hist', 'vattenTimme', 'larmlage', 'damm', 'pist/kontroll', 'pist/maskiner', 'pist/nu', 'pist/yta', 'pist/strack', 'pist/pass', 'pist/passdata',
  'bas/aktiv', 'bas/uppst', 'bas/inmatning', 'bas/status', 'bas/forslag', 'bas/kalib'];
const STANGT = ['', 'members', 'atkomst', 'ansokan', 'kontakt', 'notis', 'publikNotis', 'pist', 'pist/konton', 'ansokanlage', 'rensningslage', 'prognosLogg', 'pistlage', 'pistlage/pb100', 'gastlage', 'gastlage/stang', 'oppetlage', 'oppetlage/pamind', 'besok', 'besok/dag', 'besok/konton', 'besokRa', 'besokRa/nyckel', 'besokRa/avtryck',
  'bas', 'bas/konton', 'bas/konton/uid-bas1'];
// Allt någon kan tänkas vilja skriva som inte är ens eget. uid är den som försöker.
const skrivForsok = uid => [
  ['en dammavläsning', 'damm/avlas/v1', avlas(uid)],
  ['en mätning med måttband', 'damm/kalib/v1', kalib(uid)],
  ['en kontrollpunkt', 'pist/kontroll/v1', kpunkt(uid)],
  ['en kvittering av ett larm', 'larmlage/aktiva/enhet-SGC400-3/kvitt', { uid, namn: 'Prov', ts: Date.now() }],
  ['driftdata', 'live/meta/ts', 1], ['historik', 'hist/' + slot(Date.now()), punkt()], ['timvatten', 'vattenTimme/2026120812', 1],
  ['notiskön', 'larmlage/ko', [{ titel: 'x' }]],
  ['en rad i medlemslistan', 'members/ny@example,com', { role: 'admin', name: 'x' }],
  ['sin egen åtkomst', 'atkomst/' + uid, atk('medlem', 'google.com', { av: uid })],
  ['sin egen roll', 'atkomst/' + uid + '/roll', 'medlem'],
  ['någon annans åtkomst', 'atkomst/uid-ny', atk('volontar', 'google.com', { av: uid })],
  ['sig själv som förare', 'pist/konton/' + uid, 'pb2'],
  ['maskinens inställning', 'pist/maskiner/pb100/antenn', 2],
  ['maskinens läge', 'pist/nu/pb100', laget()], ['en ruta', 'pist/yta/1,1', ruta()], ['en sträcka', 'pist/strack/1', { d: 300, n: 5, t: SEK }],
  ['ett pass', 'pist/pass/pb100/v1', passet()], ['passets logg', 'pist/passdata/pb100/v1/0', 'x'],
  ['maskinens ställe för gästerna', 'publikt/maskin/pb100', stalle()], ['en spårad sträcka', 'publikt/strack/3/spara', NU], ['snötemperaturen', 'publikt/snotemp/4', snotemp()],
  ['på anslagstavlan', 'publikt/anslag/v1', anslag()],
  ['en stängning av spåret', 'publikt/oppet/stangning/v1', stangning()], ['de ordinarie öppettiderna', 'publikt/oppet/ord', ordtid()],
  ['någon annans ansökan', 'ansokan/uid-ny', ansok('google.com')], ['någon annans nummer', 'kontakt/uid-ny', kont()], ['någon annans telefon', 'notis/uid-ny/' + TEL, telefon()],
  ['funktionernas läge', 'ansokanlage/sedd/x', 1], ['rensningens läge', 'rensningslage/ts', 1], ['spårnotisens minne', 'pistlage/pb100', { senast: 1, sagt: 1 }], ['prognosloggen', 'prognosLogg/yr/2026121419', { h: 1, fran: 1, t: [-2], rh: [90], p: [1018] }], ['gästnotisernas läge', 'gastlage/sparaT', 1], ['stängningarnas minne', 'gastlage/stang/s1', { till: 0, sagt: true }], ['påminnelsens läge', 'oppetlage/pamind/s1', 1], ['en gästadress', 'publikNotis/' + uid, prenum()],
  ['besökens dagssumma', 'besok/dag/2026-12-09/n', 99], ['antalet aktiva konton', 'besok/konton/2026-12-09', { alla: 1, d1: 1, d7: 1, d30: 1, ts: 1 }],
  ['ett avtryck', 'besokRa/avtryck/2026-12-09/abcdefghijklmnopqrstuv', { karta: 1 }], ['dygnets nyckel', 'besokRa/nyckel/2026-12-09', 'x'.repeat(44)],
  ['ett baskonto', 'bas/konton/' + uid, 'bas1'], ['basens uppställning', 'bas/uppst/bas1/u9', uppst(uid)], ['vilken uppställning som gäller', 'bas/aktiv/bas1', 'u1'],
  ['basens inmatning', 'bas/inmatning/bas1', true], ['basens läge', 'bas/status/bas1', basStatus()], ['ett förslag från basen', 'bas/forslag/bas1/f9', forslag()],
  ['en kalibrering av basen', 'bas/kalib/bas1/u1/k9', baskalib(uid)]
];

test('roller: /publikt är fortfarande det enda som går att läsa utan inloggning', async () => {
  await saAtkomst();
  await far(andra('', 'owner', { 'ansokan/uid-sokg': ansok('google.com', { ts: NU }), 'kontakt/uid-volg': kont({ ts: NU }), 'notis/uid-volg': { [TEL]: telefon() }, 'publikt/snotemp/4': { c: -3, t: NU } }), 'så in');
  for (const p of [...DRIFT, ...STANGT, 'atkomst/uid-volg', 'ansokan/uid-sokg', 'kontakt/uid-volg', 'notis/uid-volg', 'members/admin@example,com', 'pist/konton/uid-volg'])
    await nekas(las(p, null), 'läsa /' + p + ' utan inloggning');
  for (const [vad, p, d] of skrivForsok('uid-ingen')) await nekas(satt(p, null, d), 'skriva ' + vad + ' utan inloggning');
  await nekas(satt('ansokan/uid-ingen', null, ansok('google.com')), 'söka behörighet utan inloggning');
  assert.equal((await far(las('publikt', null), 'läsa den publika delen')).val.snotemp['4'].c, -3);
  // Samma sak sedd i filen: den enda regeln som släpper in alla står på /publikt, och alla andra läsregler kräver inloggning.
  const regler = JSON.parse(fs.readFileSync(new URL('../firebase/database.rules.json', import.meta.url), 'utf8')).rules;
  const oppna = [], utanKrav = [];
  (function ga(nod, vag) {
    for (const [k, v] of Object.entries(nod)) {
      if (k === '.read') { if (v === true) oppna.push(vag); else if (v !== false && !/^auth != null && /.test(v)) utanKrav.push(vag); }
      else if (v && typeof v === 'object') ga(v, vag + '/' + k);
    }
  })(regler, '');
  assert.deepEqual(oppna, ['/publikt']);
  assert.deepEqual(utanKrav, [], 'läsregler som inte börjar med kravet på inloggning');
});

test('roller: inloggad utan åtkomst, med Google eller Facebook, läser ingenting och skriver bara sin ansökan', async () => {
  await saMaskiner();
  await far(satt('larmlage/aktiva/enhet-SGC400-3', 'owner', ettLarm()), 'så in ett larm');
  for (const [vem, tok, uid, via] of [['en utomstående med Google', UTANFOR, 'uid-utanfor', 'google.com'], ['en utomstående med Facebook', UTAN_F, 'uid-utanf', 'facebook.com'], ['en utomstående med Facebook utan adress', SOK_F, 'uid-sokf', 'facebook.com']]) {
    for (const p of [...DRIFT, ...STANGT, 'atkomst/uid-volg', 'ansokan/uid-sokg', 'kontakt/uid-volg', 'notis/' + uid]) await nekas(las(p, tok), vem + ' läser /' + p);
    for (const [vad, p, d] of skrivForsok(uid)) await nekas(satt(p, tok, d), vem + ' skriver ' + vad);
    // Utan åtkomst: inget nummer och ingen telefon.
    await nekas(satt('kontakt/' + uid, tok, kont()), vem + ' sparar sitt nummer');
    await nekas(satt('notis/' + uid + '/' + TEL, tok, telefon()), vem + ' anmäler sin telefon');
    // Det enda som går: söka behörighet, och se om man kommit in.
    await far(satt('ansokan/' + uid, tok, ansok(via)), vem + ' söker behörighet');
    assert.equal((await far(las('atkomst/' + uid, tok), vem + ' ser efter om åtkomsten finns')).val, null);
  }
});

test('roller: en ansökan skrivs bara av kontot självt, med Google eller Facebook, och läses bara av det och av administratörerna', async () => {
  await saAtkomst();
  const a = (await far(satt('ansokan/uid-sokg', SOK_G, ansok('google.com')), 'en ansökan med Google')).val;
  assert.ok(Math.abs(a.ts - Date.now()) < 60000, 'ansökan har molnets klocka');
  await far(satt('ansokan/uid-sokf', SOK_F, ansok('facebook.com', { vill: 'medlem' })), 'en ansökan med Facebook');
  await far(satt('ansokan/uid-sokg', SOK_G, { namn: 'A', vill: 'medlem', via: 'google.com', ts: SV }), 'en ändrad ansökan, utan text och adress');
  await far(satt('ansokan/uid-sokg/text', SOK_G, 'Bara texten ändrad.'), 'ändra bara texten');
  await nekas(satt('ansokan/uid-sokg/via', SOK_G, 'facebook.com'), 'ändra bara inloggningsvägen till en annan');
  await far(satt('ansokan/uid-sokg', SOK_G, ansok('google.com', { namn: 'x'.repeat(80), text: 'y'.repeat(240), epost: 'z'.repeat(120) })), 'fälten så långa de får vara');
  assert.equal((await far(las('ansokan/uid-sokg', SOK_G), 'läsa sin egen ansökan')).val.vill, 'volontar');
  // Aldrig anonymt, aldrig med lösenord, aldrig i någon annans namn.
  await nekas(satt('ansokan/uid-gast', ANONYM(), ansok('google.com')), 'en anonym inloggning söker');
  await nekas(satt('ansokan/uid-gast', ANONYM(), ansok('anonymous')), 'en anonym inloggning söker, med sin egen inloggningsväg');
  for (const [vem, tok, uid] of [['ett okänt lösenordskonto', OKANT, 'uid-okant'], ['maskinens konto', MASKIN, 'uid-pb100'], ['bryggan', BRYGGAN_L, BRYGGA]]) {
    await nekas(satt('ansokan/' + uid, tok, ansok('google.com')), vem + ' söker');
    await nekas(satt('ansokan/' + uid, tok, ansok('password')), vem + ' söker, med lösenord som väg');
  }
  await nekas(satt('ansokan/uid-sokf', SOK_G, ansok('google.com')), 'skriva över någon annans ansökan');
  await nekas(satt('ansokan/uid-ny', SOK_G, ansok('google.com')), 'söka i någon annans namn');
  await nekas(satt('ansokan/uid-ny', ADMIN, ansok('google.com')), 'en administratör skriver en ansökan åt någon');
  await nekas(satt('ansokan/uid-sokg/vill', ADMIN, 'medlem'), 'en administratör ändrar en ansökan');
  // Inloggningsvägen i ansökan måste vara den man faktiskt loggat in med.
  await nekas(satt('ansokan/uid-sokg', SOK_G, ansok('facebook.com')), 'Google-konto som säger Facebook');
  await nekas(satt('ansokan/uid-sokf', SOK_F, ansok('google.com')), 'Facebook-konto som säger Google');
  // Fälten.
  const fel = { 'tomt namn': { namn: '' }, 'namn på 81 tecken': { namn: 'x'.repeat(81) }, 'namn som tal': { namn: 5 }, 'text på 241 tecken': { text: 'x'.repeat(241) }, 'text som lista': { text: ['a'] },
    'vill bli administratör': { vill: 'admin' }, 'vill något okänt': { vill: 'viewer' }, 'adress på 121 tecken': { epost: 'x'.repeat(121) }, 'adress som tal': { epost: 5 },
    'egen klocka': { ts: NU - 3600e3 }, 'tid i framtiden': { ts: NU + 3600e3 }, 'en roll': { roll: 'medlem' }, 'ett nummer': { tel: '0701234567' }, 'html som fält': { html: '<b>x</b>' } };
  for (const [vad, x] of Object.entries(fel)) await nekas(satt('ansokan/uid-sokg', SOK_G, ansok('google.com', x)), vad);
  for (const bort of ['namn', 'vill', 'via', 'ts']) { const d = ansok('google.com'); delete d[bort]; await nekas(satt('ansokan/uid-sokg', SOK_G, d), 'utan ' + bort); }
  await nekas(satt('ansokan/uid-sokg', SOK_G, 'släpp in mig'), 'bara en text');
  // Vilka som läser.
  for (const [vem, tok] of [['en annan sökande', SOK_F], ['en volontär', VOL_G], ['en medlem via /atkomst', MED_F], ['en medlem via /members', MEDLEM], ['bryggan', BRYGGAN_L], ['maskinens konto', MASKIN], ['en anonym', ANONYM()]]) {
    await nekas(las('ansokan', tok), vem + ' läser ansökningarna');
    await nekas(las('ansokan/uid-sokg', tok), vem + ' läser någon annans ansökan');
    await nekas(tabort('ansokan/uid-sokg', tok), vem + ' tar bort någon annans ansökan');
  }
  assert.deepEqual(Object.keys((await far(las('ansokan', ADMIN), 'administratören läser ansökningarna')).val).sort(), ['uid-sokf', 'uid-sokg']);
  // Avslå = administratören tar bort. Ångra = den sökande tar bort sin egen.
  await far(tabort('ansokan/uid-sokf', ADMIN), 'administratören avslår');
  await far(tabort('ansokan/uid-sokg', SOK_G), 'den sökande tar tillbaka sin ansökan');
  await nekas(tabort('ansokan', ADMIN), 'ta bort hela listan i ett svep');
  assert.equal((await las('ansokan', 'owner')).val, null);
});

test('roller: bara administratörer ger och ändrar åtkomst, och rollen är volontär eller medlem', async () => {
  await far(satt('ansokan/uid-sokg', SOK_G, ansok('google.com')), 'en ansökan');
  await nekas(las('live', SOK_G), 'den sökande läser driftdata före godkännandet');
  // Godkännandet: raden skrivs och ansökan tas bort i samma skrivning, som appen gör.
  await far(andra('', ADMIN, { 'atkomst/uid-sokg': atk('volontar', 'google.com', { sedan: SV }), 'ansokan/uid-sokg': null }), 'administratören godkänner som volontär');
  await far(las('live', SOK_G), 'den godkända läser driftdata direkt');
  assert.equal((await far(las('atkomst/uid-sokg', SOK_G), 'och sin egen rad')).val.roll, 'volontar');
  await far(satt('atkomst/uid-sokg', ADMIN, atk('medlem', 'google.com')), 'administratören gör volontären till medlem');
  // Bara rollen går också att ändra, till en av de två som finns. Den som godkände först står kvar.
  await far(satt('atkomst/uid-sokg/roll', ADMIN, 'volontar'), 'administratören ändrar bara rollen');
  await nekas(satt('atkomst/uid-sokg/roll', ADMIN, 'admin'), 'administratören sätter rollen admin');
  await nekas(satt('atkomst/uid-sokg/av', ADMIN, 'uid-annan'), 'administratören skriver någon annan som godkännare');
  await far(satt('atkomst/uid-sokg/roll', ADMIN, 'medlem'), 'och tillbaka till medlem');
  await far(satt('atkomst/uid-sokf', ADMIN, atk('medlem', 'facebook.com')), 'en medlem med Facebook');
  await far(andra('atkomst', ADMIN, { 'uid-a': atk('volontar', 'facebook.com'), 'uid-sokf': null }), 'flera rader i ett anrop');
  assert.deepEqual(Object.keys((await far(las('atkomst', ADMIN), 'administratören läser listan')).val).sort(), ['uid-a', 'uid-sokg']);
  // Fälten. Rollen admin finns inte här: administratörer står i /members och loggar in med Google.
  const fel = { 'rollen admin': { roll: 'admin' }, 'rollen viewer': { roll: 'viewer' }, 'tom roll': { roll: '' }, 'roll som tal': { roll: 1 }, 'tomt namn': { namn: '' }, 'namn på 81 tecken': { namn: 'x'.repeat(81) },
    'tid i framtiden': { sedan: NU + 86400e3 }, 'tid i sekunder': { sedan: SEK }, 'tid som text': { sedan: 'i dag' }, 'anonym som väg': { via: 'anonymous' }, 'en väg som bara liknar': { via: 'googleXcom' },
    'godkänd av någon annan': { av: 'uid-annan' }, 'godkänd av ingen': { av: '' }, 'ett fält till': { epost: 'a@example.com' }, 'ett nummer': { tel: '0701234567' } };
  for (const [vad, x] of Object.entries(fel)) await nekas(satt('atkomst/uid-b', ADMIN, atk('volontar', 'google.com', x)), vad);
  for (const bort of ['roll', 'namn', 'sedan', 'via', 'av']) { const d = atk('volontar', 'google.com'); delete d[bort]; await nekas(satt('atkomst/uid-b', ADMIN, d), 'utan ' + bort); }
  await nekas(satt('atkomst/uid-b', ADMIN, 'medlem'), 'bara en text');
  for (const id of [ELAK, 'a b', 'a=b', 'x'.repeat(129)]) await nekas(satt('atkomst/' + id, ADMIN, atk('volontar', 'google.com')), 'id:t ' + id);
  // Hela listan kan inte bytas ut eller tas bort i ett svep, inte ens av en administratör.
  await nekas(tabort('atkomst', ADMIN), 'ta bort hela listan');
  await nekas(satt('atkomst', ADMIN, { 'uid-b': atk('medlem', 'google.com') }), 'ersätta hela listan');
  // Ingen annan ger åtkomst: inte medlemmar, inte en administratör med lösenord eller obekräftad adress.
  const ADMINLOSEN = token('uid-losen2', 'admin@example.com', { firebase: { sign_in_provider: 'password', identities: {} } });
  const ADMINOBEKR = token('uid-admin', 'admin@example.com', { email_verified: false });
  for (const [vem, tok, uid] of [['en medlem via /members', MEDLEM, 'uid-medlem'], ['den nya medlemmen själv', SOK_G, 'uid-sokg'], ['en administratör med lösenord', ADMINLOSEN, 'uid-losen2'], ['en administratör med obekräftad adress', ADMINOBEKR, 'uid-admin'], ['bryggan', BRYGGAN_L, BRYGGA], ['maskinens konto', MASKIN, 'uid-pb100'], ['en anonym', ANONYM(), 'uid-gast']]) {
    await nekas(satt('atkomst/uid-b', tok, atk('volontar', 'google.com', { av: uid })), vem + ' ger någon åtkomst');
    await nekas(satt('atkomst/' + uid, tok, atk('medlem', 'google.com', { av: uid })), vem + ' ger sig själv åtkomst');
    await nekas(tabort('atkomst/uid-a', tok), vem + ' tar bort någon annans åtkomst');
    await nekas(las('atkomst', tok), vem + ' läser listan');
    if (uid !== 'uid-sokg') await nekas(las('atkomst/uid-sokg', tok), vem + ' läser någon annans rad');
  }
  // Ta bort någon = ta bort raden. Det gäller direkt.
  await far(tabort('atkomst/uid-sokg', ADMIN), 'administratören tar bort åtkomsten');
  await nekas(las('live', SOK_G), 'den borttagna läser driftdata');
});

test('roller: ett lösenordskonto släpps in först när adressen är bekräftad OCH en administratör lagt in raden', async () => {
  await saAtkomst(); await saMaskiner();
  // Raden finns, men adressen är inte bekräftad: ingenting. Annars kunde vem som helst skapa ett konto i någon annans adress.
  for (const [vem, tok, uid] of [['volontären', VOL_L_OBEKR, 'uid-voll'], ['medlemmen', MED_L_OBEKR, 'uid-medl']]) {
    for (const p of DRIFT) await nekas(las(p, tok), vem + ' med obekräftad adress läser /' + p);
    await nekas(satt('damm/avlas/o1', tok, avlas(uid)), vem + ' med obekräftad adress skriver i dammloggen');
    await nekas(satt('kontakt/' + uid, tok, kont()), vem + ' med obekräftad adress sparar ett nummer');
    await nekas(satt('notis/' + uid + '/' + TEL, tok, telefon()), vem + ' med obekräftad adress anmäler en telefon');
    await nekas(satt('ansokan/' + uid, tok, ansok('password')), vem + ' med obekräftad adress söker');
  }
  // Den som aldrig bekräftar ska ändå kunna ta bort sitt konto: appen tömmer de fyra ställena i en skrivning (kontoTaBort).
  const tomt = uid => ({ ['notis/' + uid]: null, ['kontakt/' + uid]: null, ['ansokan/' + uid]: null, ['atkomst/' + uid]: null });
  await far(andra('', SOK_L_OBEKR, tomt('uid-sokl')), 'ett obekräftat lösenordskonto tömmer sitt eget');
  await nekas(andra('', SOK_L_OBEKR, tomt('uid-volg')), 'och inte någon annans');
  // Bekräftad adress men ingen rad: bara ansökan, med rätt väg.
  for (const p of [...DRIFT, 'larmlage', 'members', 'atkomst', 'ansokan', 'kontakt']) await nekas(las(p, SOK_L), 'den som bara bekräftat sin adress läser /' + p);
  await nekas(satt('ansokan/uid-sokl', SOK_L_OBEKR, ansok('password')), 'samma konto söker före bekräftelsen');
  await nekas(satt('ansokan/uid-sokl', SOK_L, ansok('google.com')), 'lösenordskonto som säger Google');
  await nekas(satt('ansokan/uid-sokg', SOK_G, ansok('password')), 'Google-konto som säger lösenord');
  await nekas(satt('ansokan/uid-sokg', SOK_L, ansok('password')), 'söka i någon annans namn');
  await far(satt('ansokan/uid-sokl', SOK_L, ansok('password')), 'den som bekräftat sin adress söker');
  assert.equal((await far(las('ansokan/uid-sokl', SOK_L), 'och läser sin egen ansökan')).val.via, 'password');
  await nekas(satt('atkomst/uid-sokl', SOK_L, atk('medlem', 'password')), 'den sökande godkänner sig själv');
  // Administratören godkänner: nu, och först nu, öppnas driften.
  await far(andra('', ADMIN, { 'atkomst/uid-sokl': atk('volontar', 'password'), 'ansokan/uid-sokl': null }), 'administratören godkänner');
  for (const p of DRIFT) await far(las(p, SOK_L), 'den godkända läser /' + p);
  for (const p of DRIFT) await nekas(las(p, SOK_L_OBEKR), 'samma konto utan bekräftad adress läser /' + p);
  await nekas(satt('damm/avlas/o2', SOK_L, avlas('uid-sokl')), 'volontären med lösenord skriver i dammloggen');
  await far(satt('damm/avlas/o3', MED_L, avlas('uid-medl')), 'medlemmen med lösenord skriver i dammloggen');
  // Medlemslistan gäller bara Google, som förut: adressen där räcker inte för ett lösenordskonto, hur bekräftad den än är.
  const MEDLEM_L = losenB('uid-medlem-l', 'medlem.ett@example.com'), ADMIN_L = losenB('uid-admin-l', 'admin@example.com');
  for (const p of DRIFT) await nekas(las(p, MEDLEM_L), 'ett lösenordskonto med en medlems adress läser /' + p);
  for (const p of ['members', 'atkomst', 'ansokan', 'kontakt', 'bas/konton', 'pist/konton']) await nekas(las(p, ADMIN_L), 'ett lösenordskonto med en administratörs adress läser /' + p);
  await nekas(satt('atkomst/uid-admin-l', ADMIN_L, atk('medlem', 'password')), 'ett lösenordskonto med en administratörs adress skriver i /atkomst');
  await nekas(satt('members/ny@example,com', ADMIN_L, { role: 'viewer', name: 'Ny', added: '2026-12-13' }), 'och i medlemslistan');
  /* Maskinens villkor (lösenord + rad i pist/konton) gäller bara konton UTAN bekräftad adress: en fast enhets konto.
     Ett lösenordskonto med bekräftad adress är en person, och den kommer bara in genom /atkomst. Annars skulle en
     volontär som av misstag lagts in som förare kunna mäta, och den som tagits bort ur /atkomst läsa vidare. */
  await far(andra('pist/konton', 'owner', { 'uid-sokl2': 'pb100' }), 'ett konto utan åtkomst inlagt som förare');
  const SOK_L2 = losenB('uid-sokl2', 'sok.l2@example.com');
  for (const p of ['pist/maskiner', 'pist/nu', 'pist/yta', 'pist/strack', 'pist/pass']) await nekas(las(p, SOK_L2), 'en person med lösenord, utan åtkomst men inlagd som förare, läser /' + p);
  await nekas(satt('pist/nu/pb100', SOK_L2, laget()), 'och skriver maskinens läge');
  await far(andra('pist/konton', 'owner', { 'uid-medl': 'pb100' }), 'medlemmen inlagd som förare');
  await far(satt('pist/nu/pb100', MED_L, laget()), 'medlemmen med lösenord som får mäta skriver maskinens läge');
  await far(andra('pist/konton', 'owner', { 'uid-voll': 'pb100' }), 'volontären inlagd som förare');
  await nekas(satt('pist/nu/pb100', VOL_L, laget()), 'volontären med lösenord skriver maskinens läge');
  await far(satt('pist/nu/pb100', MASKIN, laget()), 'maskinens eget lösenordskonto skriver sitt läge som förut');
});

test('roller: en rad i /atkomst hjälper bara ett konto som loggat in med Google eller Facebook, eller med lösenord och bekräftad adress', async () => {
  // Skulle en administratör godkänna fel konto: anonyma och lösenordskonton kommer ändå inte in.
  await saMaskiner();
  await far(satt('atkomst', 'owner', { 'uid-gast': atk('medlem', 'google.com'), 'uid-okant': atk('medlem', 'google.com'), 'uid-pb100': atk('medlem', 'google.com'), [BRYGGA]: atk('medlem', 'google.com') }), 'så in');
  for (const [vem, tok, uid] of [['en anonym', ANONYM(), 'uid-gast'], ['ett lösenordskonto', OKANT, 'uid-okant'], ['bryggan', BRYGGAN_L, BRYGGA]]) {
    for (const p of DRIFT) await nekas(las(p, tok), vem + ' med rad i /atkomst läser /' + p);
    await nekas(satt('damm/avlas/a1', tok, avlas(uid)), vem + ' med rad i /atkomst skriver i dammloggen');
    await nekas(satt('kontakt/' + uid, tok, kont()), vem + ' med rad i /atkomst sparar ett nummer');
    await nekas(satt('notis/' + uid + '/' + TEL, tok, telefon()), vem + ' med rad i /atkomst anmäler en telefon');
  }
  // Maskinens lösenordskonto har kvar precis det det hade: sina grenar, inget annat.
  for (const p of ['live', 'hist', 'damm', 'larmlage', 'vattenTimme', 'pist/kontroll', 'pist/passdata']) await nekas(las(p, MASKIN), 'maskinens konto med rad i /atkomst läser /' + p);
  await nekas(satt('damm/avlas/a1', MASKIN, avlas('uid-pb100')), 'maskinens konto skriver i dammloggen');
  await nekas(satt('publikt/anslag/a1', MASKIN, anslag()), 'maskinens konto skriver på anslagstavlan');
  await far(satt('pist/nu/pb100', MASKIN, laget()), 'maskinens konto skriver sitt läge som förut');
  // Bryggan skriver som förut, och når inget av det nya.
  await far(andra('live', BRYGGAN_L, { 'meta/ts': SV }), 'bryggan skriver nuläget som förut');
  for (const p of ['atkomst', 'ansokan', 'kontakt', 'atkomst/' + BRYGGA + '/roll']) await nekas(satt(p + (p.includes('/') ? '' : '/x'), BRYGGAN_L, 'x'), 'bryggan skriver under /' + p);
});

test('roller: volontären ser driftdatan och larmlistan men ändrar ingenting', async () => {
  await saAtkomst(); await saMaskiner();
  await far(satt('larmlage/aktiva/enhet-SGC400-3', 'owner', ettLarm()), 'så in ett larm');
  await far(andra('', 'owner', { 'kontakt/uid-medg': kont({ ts: NU }), 'ansokan/uid-sokg': ansok('google.com', { ts: NU }), 'publikt/anslag/a1': anslag({ t: NU }), 'damm/avlas/g1': avlas('uid-medlem'), 'pist/yta/9,9': ruta() }), 'så in');
  // Också om en administratör av misstag lagt till volontären som förare får hen varken mäta eller skriva på anslagstavlan.
  await far(andra('pist/konton', 'owner', { 'uid-volg': 'pb100', 'uid-volf': 'pb100', 'uid-volf2': 'pb100', 'uid-voll': 'pb100' }), 'volontärerna inlagda som förare');
  for (const [vem, tok, uid] of VOLONTARER) {
    for (const p of DRIFT) await far(las(p, tok), vem + ' läser /' + p);
    assert.equal((await las('larmlage', tok)).val.aktiva['enhet-SGC400-3'].titel, 'Kanon 5 står i fel', vem + ' ser larmlistan');
    for (const p of [...STANGT, 'atkomst/uid-medg', 'kontakt/uid-medg', 'ansokan/uid-sokg', 'notis/uid-medlem', 'members/medlem,ett@example,com', 'pist/konton/uid-pb100'])
      await nekas(las(p, tok), vem + ' läser /' + p);
    for (const [vad, p, d] of skrivForsok(uid)) await nekas(satt(p, tok, d), vem + ' skriver ' + vad);
    for (const p of ['damm', 'damm/avlas/g1', 'pist/yta', 'pist/yta/9,9', 'pist/strack', 'publikt/anslag/a1', 'publikt/strack', 'atkomst/uid-medg', 'kontakt/uid-medg', 'ansokan/uid-sokg', 'members/medlem,ett@example,com', 'larmlage/aktiva/enhet-SGC400-3', 'pist/konton/' + uid, 'pist/maskiner/pb100'])
      await nekas(tabort(p, tok), vem + ' tar bort /' + p);
    await nekas(andra('', tok, { ['kontakt/' + uid]: kont(), 'damm/avlas/v2': avlas(uid) }), vem + ' smugglar med en avläsning i samma anrop som sitt nummer');
  }
  assert.deepEqual(Object.keys((await las('damm/avlas', 'owner')).val), ['g1']);
  assert.equal((await las('larmlage/aktiva/enhet-SGC400-3/kvitt', 'owner')).val, null);
  assert.equal((await las('kontakt', 'owner')).val['uid-volg'], undefined);
});

test('roller: volontären skriver sin egen ansökan, kontakt och notis, och kan lämna', async () => {
  await saAtkomst();
  for (const [vem, tok, uid, via] of VOLONTARER) {
    await far(satt('ansokan/' + uid, tok, ansok(via, { vill: 'medlem', text: 'Vill vara med i snögruppen.' })), vem + ' söker som medlem');
    await far(tabort('ansokan/' + uid, tok), vem + ' tar tillbaka ansökan');
    await far(satt('kontakt/' + uid, tok, kont()), vem + ' sparar sitt nummer');
    assert.equal((await far(las('kontakt/' + uid, tok), vem + ' läser sitt nummer')).val.tel, '+46 70-123 45 67');
    await far(satt('notis/' + uid + '/' + TEL, tok, telefon({ larm: false, bem: true })), vem + ' anmäler sin telefon, med bemanning men utan larm');
    assert.equal((await far(las('notis/' + uid, tok), vem + ' läser sin anmälan')).val[TEL].bem, true);
    assert.equal((await far(las('atkomst/' + uid, tok), vem + ' läser sin egen rad')).val.roll, 'volontar');
    // Lämna: raden går att ta bort men inte att ändra.
    await nekas(satt('atkomst/' + uid + '/roll', tok, 'medlem'), vem + ' gör sig till medlem');
    await nekas(andra('atkomst/' + uid, tok, { namn: 'Nytt Namn' }), vem + ' byter namn på sin rad');
    await nekas(satt('atkomst/' + uid, tok, atk('volontar', via, { av: uid })), vem + ' skriver om sin rad');
    await far(tabort('atkomst/' + uid, tok), vem + ' lämnar');
    for (const p of DRIFT) await nekas(las(p, tok), vem + ' läser /' + p + ' efter att ha lämnat');
    // Efter lämnandet går det egna att ta bort, men inget nytt att spara.
    await nekas(satt('kontakt/' + uid, tok, kont({ tel: '0701234567' })), vem + ' sparar ett nytt nummer efter att ha lämnat');
    await nekas(satt('notis/' + uid + '/annantelefon1', tok, telefon()), vem + ' anmäler en telefon efter att ha lämnat');
    await far(tabort('notis/' + uid + '/' + TEL, tok), vem + ' tar bort sin telefon');
    await far(tabort('kontakt/' + uid, tok), vem + ' tar bort sitt nummer');
    await nekas(satt('atkomst/' + uid, tok, atk('volontar', via, { av: uid })), vem + ' släpper in sig själv igen');
    await far(satt('ansokan/' + uid, tok, ansok(via)), vem + ' kan söka på nytt');
  }
  assert.deepEqual(Object.keys((await las('atkomst', 'owner')).val).sort(), ['uid-medf', 'uid-medg', 'uid-medl']);
  assert.equal((await las('kontakt', 'owner')).val, null);
  assert.equal((await las('notis', 'owner')).val, null);
});

test('roller: medlem via /atkomst har samma rätt som medlem via /members, men är aldrig administratör', async () => {
  await saAtkomst(); await saMaskiner();
  await far(andra('', 'owner', { 'larmlage/aktiva/larm-uid-medg': ettLarm(), 'larmlage/aktiva/larm-uid-medf': ettLarm(), 'larmlage/aktiva/larm-uid-medl': ettLarm(), 'kontakt/uid-volg': kont({ ts: NU }), 'ansokan/uid-sokg': ansok('google.com', { ts: NU }) }), 'så in');
  await far(satt('damm/avlas/g1', MEDLEM, avlas('uid-medlem')), 'en medlem via /members läser av');
  for (const [vem, tok, uid, via] of NYA_MEDLEMMAR) {
    for (const p of DRIFT) await far(las(p, tok), vem + ' läser /' + p);
    // Dammen, kontrollpunkterna, larmen, notiserna och numret: som en medlem i dag.
    await far(satt('damm/avlas/a-' + uid, tok, avlas(uid)), vem + ' läser av vattenmätaren');
    await far(satt('damm/avlas/a-' + uid, tok, avlas(uid, { m3: 73500 })), vem + ' rättar sin avläsning');
    await far(satt('damm/kalib/k-' + uid, tok, kalib(uid)), vem + ' mäter med måttbandet');
    await far(satt('pist/kontroll/p-' + uid, tok, kpunkt(uid)), vem + ' sparar en kontrollpunkt');
    await far(satt('larmlage/aktiva/larm-' + uid + '/kvitt', tok, { uid, namn: 'Prov', ts: Date.now() }), vem + ' kvitterar ett larm');
    await far(satt('notis/' + uid + '/' + TEL, tok, telefon({ larm: true })), vem + ' anmäler sin telefon');
    await far(satt('kontakt/' + uid, tok, kont()), vem + ' sparar sitt nummer');
    // Egna rader, som för alla medlemmar: inte någon annans, och inte i någon annans namn.
    await nekas(satt('damm/avlas/g1', tok, avlas('uid-medlem', { m3: 1 })), vem + ' rättar någon annans avläsning');
    await nekas(tabort('damm/avlas/g1', tok), vem + ' tar bort någon annans avläsning');
    await nekas(satt('damm/avlas/x-' + uid, tok, avlas('uid-medlem')), vem + ' läser av i någon annans namn');
    await nekas(satt('damm/avlas/a-' + uid, MEDLEM, avlas(uid, { m3: 1 })), 'en medlem via /members rättar avläsningen från ' + vem);
    await far(satt('damm/avlas/a-' + uid, ADMIN, avlas(uid, { m3: 73501 })), 'administratören rättar avläsningen från ' + vem);
    // Inte administratör.
    for (const p of ['members', 'atkomst', 'kontakt', 'ansokan', 'pist/konton', 'kontakt/uid-volg', 'ansokan/uid-sokg', 'atkomst/uid-volg', 'members/admin@example,com', 'notis/uid-medlem'])
      await nekas(las(p, tok), vem + ' läser /' + p);
    for (const [vad, p, d] of [['medlemslistan', 'members/ny@example,com', { role: 'viewer', name: 'x' }], ['någon annans åtkomst', 'atkomst/uid-ny', atk('volontar', 'google.com', { av: uid })], ['sin egen rad', 'atkomst/' + uid, atk('medlem', via, { av: uid })],
      ['sig själv som förare', 'pist/konton/' + uid, 'pb100'], ['maskinens inställning', 'pist/maskiner/pb100/aktiv', false], ['driftdata', 'live/meta/ts', 1], ['någon annans nummer', 'kontakt/uid-volg', kont()]])
      await nekas(satt(p, tok, d), vem + ' skriver ' + vad);
    for (const p of ['pist/yta', 'pist/strack', 'publikt/strack', 'damm', 'kontakt/uid-volg', 'ansokan/uid-sokg', 'atkomst/uid-volg', 'members/medlem,ett@example,com'])
      await nekas(tabort(p, tok), vem + ' tar bort /' + p);
    // Får inte mäta eller skriva på anslagstavlan förrän en administratör lagt till kontot under maskinen.
    await nekas(satt('pist/nu/pb100', tok, laget()), vem + ' skriver maskinens läge utan att vara förare');
    await nekas(satt('publikt/anslag/f-' + uid, tok, anslag()), vem + ' skriver på anslagstavlan utan att vara förare');
    await far(satt('pist/konton/' + uid, ADMIN, 'pb100'), 'administratören lägger till ' + vem + ' som förare');
    await far(andra('pist', tok, { 'nu/pb100': laget(), 'yta/1,1': ruta(), 'strack/1': { d: 300, n: 5, t: SEK } }), vem + ' skickar läge och rutor');
    await far(satt('pist/pass/pb100/p-' + uid, tok, passet()), vem + ' skriver ett pass');
    await far(satt('pist/passdata/pb100/p-' + uid + '/0', tok, '1,1,130677,' + SEK + ';'), vem + ' skriver passets logg');
    await far(satt('publikt/maskin/pb100', tok, stalle()), vem + ' skriver maskinens ställe för gästerna');
    await far(satt('publikt/strack/3/spara', tok, NU), vem + ' markerar en spårad sträcka');
    await far(satt('publikt/snotemp/4', tok, snotemp()), vem + ' rapporterar snötemperaturen');
    await far(satt('publikt/anslag/f-' + uid, tok, anslag()), vem + ' skriver på anslagstavlan');
    await far(tabort('publikt/anslag/f-' + uid, tok), vem + ' tar ned sitt meddelande');
    // Samma gränser som för alla som mäter.
    await nekas(satt('pist/nu/pb2', tok, laget()), vem + ' skriver den andra maskinens läge');
    await nekas(tabort('pist/yta/1,1', tok), vem + ' tar bort en ruta');
    await nekas(satt('pist/passdata/pb100/p-' + uid + '/0', tok, 'omskriven'), vem + ' skriver över loggen');
    // Görs medlemmen till volontär: läser fortfarande, skriver inte.
    await far(satt('atkomst/' + uid, ADMIN, atk('volontar', via)), 'administratören gör ' + vem + ' till volontär');
    await far(las('live', tok), vem + ' läser som volontär');
    for (const [vad, p, d] of [['en avläsning', 'damm/avlas/v-' + uid, avlas(uid)], ['en rättning av sin gamla avläsning', 'damm/avlas/a-' + uid, avlas(uid, { m3: 2 })], ['maskinens läge', 'pist/nu/pb100', laget()], ['en ruta', 'pist/yta/2,2', ruta()], ['snötemperaturen', 'publikt/snotemp/5', snotemp()], ['på anslagstavlan', 'publikt/anslag/v-' + uid, anslag()]])
      await nekas(satt(p, tok, d), vem + ' skriver ' + vad + ' som volontär');
    // Tas raden bort: ingenting, fast kontot står kvar under maskinen.
    await far(tabort('atkomst/' + uid, ADMIN), 'administratören tar bort ' + vem);
    for (const p of DRIFT) await nekas(las(p, tok), vem + ' läser /' + p + ' efter borttagningen');
    await nekas(satt('pist/nu/pb100', tok, laget()), vem + ' skriver maskinens läge efter borttagningen');
    await nekas(satt('publikt/anslag/b-' + uid, tok, anslag()), vem + ' skriver på anslagstavlan efter borttagningen');
  }
});

test('roller: ett Facebook-konto blir aldrig administratör, vilken adress det än har', async () => {
  await saAtkomst(); await saMaskiner();
  await far(andra('', 'owner', { 'kontakt/uid-volg': kont({ ts: NU }), 'ansokan/uid-sokg': ansok('google.com', { ts: NU }), 'pist/yta/9,9': ruta() }), 'så in');
  // Värsta fallet: Facebook lämnar en administratörs adress, och den räknas som bekräftad.
  const FB_ADMIN = fb('uid-fbadmin', 'admin@example.com', { email_verified: true });
  const FB_MEDLEM = fb('uid-fbmedlem', 'medlem.ett@example.com', { email_verified: true });
  // Adressen i medlemslistan räcker inte: utan rad i /atkomst läser ett Facebook-konto ingenting.
  for (const tok of [FB_ADMIN, FB_MEDLEM]) for (const p of [...DRIFT, ...STANGT]) await nekas(las(p, tok), 'Facebook-konto med en medlems adress läser /' + p);
  await nekas(satt('damm/avlas/a1', FB_MEDLEM, avlas('uid-fbmedlem')), 'Facebook-konto med en medlems adress skriver i dammloggen');
  // Och med högsta rollen som går att få via /atkomst är det fortfarande inte administratör.
  await far(satt('atkomst/uid-fbadmin', ADMIN, atk('medlem', 'facebook.com')), 'administratören godkänner kontot som medlem');
  await far(las('live', FB_ADMIN), 'kontot läser driftdata som medlem');
  for (const p of ['members', 'members/admin@example,com', 'members/medlem,ett@example,com', 'atkomst', 'atkomst/uid-volg', 'kontakt', 'kontakt/uid-volg', 'ansokan', 'ansokan/uid-sokg', 'pist/konton', 'notis/uid-admin'])
    await nekas(las(p, FB_ADMIN), 'Facebook-konto med administratörens adress läser /' + p);
  for (const [vad, p, d] of [['en ny administratör', 'members/ny@example,com', { role: 'admin', name: 'x' }], ['sin egen roll i medlemslistan', 'members/admin@example,com/role', 'admin'], ['någon annans åtkomst', 'atkomst/uid-ny', atk('medlem', 'facebook.com', { av: 'uid-fbadmin' })],
    ['sin egen åtkomst', 'atkomst/uid-fbadmin', atk('medlem', 'facebook.com', { av: 'uid-fbadmin' })], ['en förare', 'pist/konton/uid-fbadmin', 'pb100'], ['en maskin', 'pist/maskiner/pb3', maskinpost()], ['på anslagstavlan', 'publikt/anslag/a1', anslag()], ['någon annans nummer', 'kontakt/uid-volg', kont()]])
    await nekas(satt(p, FB_ADMIN, d), 'Facebook-konto med administratörens adress skriver ' + vad);
  for (const p of ['members/medlem,ett@example,com', 'atkomst/uid-volg', 'kontakt/uid-volg', 'ansokan/uid-sokg', 'pist/yta', 'pist/strack', 'publikt/strack', 'publikt/maskin/pb100', 'publikt/snotemp/4', 'pist/konton/uid-pb100'])
    await nekas(tabort(p, FB_ADMIN), 'Facebook-konto med administratörens adress tar bort /' + p);
  // Samma konto med Google och samma adress är administratören, som förut.
  await far(las('members', ADMIN), 'administratören läser medlemslistan med Google');
  await far(las('kontakt', ADMIN), 'och numren');
  assert.equal(Object.keys((await las('members', 'owner')).val).length, 3);
});

test('roller: mobilnumret skrivs bara av en själv, läses bara av en själv och administratörerna', async () => {
  await saAtkomst();
  const alla = [...VOLONTARER, ...NYA_MEDLEMMAR, ['en medlem via /members', MEDLEM, 'uid-medlem'], ['en administratör', ADMIN, 'uid-admin']];
  for (const [vem, tok, uid] of alla) {
    const k = (await far(satt('kontakt/' + uid, tok, kont()), vem + ' sparar sitt nummer')).val;
    assert.ok(Math.abs(k.ts - Date.now()) < 60000, 'numret har molnets klocka');
    await far(las('kontakt/' + uid, tok), vem + ' läser sitt nummer');
  }
  for (const t of ['0701234567', '+46701234567', '0510-123 45', '(0510) 123 45', '070-123 45 67', '123456', '+' + '1'.repeat(19)]) await far(satt('kontakt/uid-volg', VOL_G, kont({ tel: t })), 'numret ' + t);
  for (const t of ['12345', '1'.repeat(21), 'ring mig', '070-1234567 hemma', '0701234567<b>', '++46701234567', '070/1234567', '', 701234567, ['0701234567']]) await nekas(satt('kontakt/uid-volg', VOL_G, kont({ tel: t })), 'numret ' + JSON.stringify(t));
  for (const [vad, x] of Object.entries({ 'egen klocka': { ts: NU - 3600e3 }, 'ett namn': { namn: 'Anna' }, 'en anhörigs nummer': { anhorig: '0701234567' }, 'en adress': { epost: 'a@example.com' } })) await nekas(satt('kontakt/uid-volg', VOL_G, kont(x)), vad);
  await nekas(satt('kontakt/uid-volg', VOL_G, { tel: '0701234567' }), 'utan tid');
  await nekas(satt('kontakt/uid-volg', VOL_G, '0701234567'), 'bara numret');
  // Ingen läser eller ändrar någon annans, utom administratören som läser och tar bort.
  for (const [vem, tok, uid] of alla.filter(a => a[2] !== 'uid-admin' && a[2] !== 'uid-volg')) {
    await nekas(las('kontakt', tok), vem + ' läser alla nummer');
    await nekas(las('kontakt/uid-volg', tok), vem + ' läser någon annans nummer');
    await nekas(satt('kontakt/uid-volg', tok, kont()), vem + ' skriver över någon annans nummer');
    await nekas(tabort('kontakt/uid-volg', tok), vem + ' tar bort någon annans nummer');
  }
  for (const [vem, tok] of [['bryggan', BRYGGAN_L], ['maskinens konto', MASKIN], ['en anonym', ANONYM()], ['en utomstående', UTANFOR], ['en utomstående med Facebook', UTAN_F]]) {
    await nekas(las('kontakt', tok), vem + ' läser alla nummer');
    await nekas(las('kontakt/uid-volg', tok), vem + ' läser ett nummer');
    await nekas(tabort('kontakt/uid-volg', tok), vem + ' tar bort ett nummer');
  }
  assert.equal(Object.keys((await far(las('kontakt', ADMIN), 'administratören läser numren')).val).length, alla.length);
  assert.equal((await far(las('kontakt/uid-volf', ADMIN), 'administratören läser ett nummer')).val.tel, '+46 70-123 45 67');
  await nekas(satt('kontakt/uid-volf', ADMIN, kont({ tel: '0700000000' })), 'administratören skriver någon annans nummer');
  await far(tabort('kontakt/uid-volf', ADMIN), 'administratören tar bort ett nummer');
  await nekas(tabort('kontakt', ADMIN), 'ta bort alla nummer i ett svep');
  await far(tabort('kontakt/uid-medg', MED_G), 'ta bort sitt eget nummer');
  // Numret ligger bara här: det öppna /publikt tar inte emot något nummer.
  await nekas(satt('publikt/kontakt/uid-admin', ADMIN, kont()), 'ett nummer under /publikt');
});

test('följ: varje roll läser det följ-vyn behöver, med appens egen fråga efter nya rutor, och ingen utanför gör det', async () => {
  await saAtkomst();
  await far(satt('pist/yta/1,1', 'owner', ruta()), 'en ruta'); await far(satt('pist/yta/1,2', 'owner', Object.assign(ruta(), { t: SEK - 5000 })), 'en äldre ruta');
  await far(satt('pist/nu/pb100', 'owner', laget()), 'läget');
  const nya = async tok => fetch(`http://${HOST}/pist/yta.json?ns=${NS}&auth=${tok}&orderBy=${encodeURIComponent('"t"')}&startAt=${SEK - 600}`);
  for (const [vem, tok] of [['volontär', VOL_G], ['volontär via Facebook', VOL_F], ['medlem', MEDLEM], ['administratör', ADMIN]]) {
    assert.ok((await far(las('pist/nu', tok), vem + ' läser läget')).val.pb100);
    await far(las('pist/maskiner', tok), vem + ' läser maskinens mått');
    const r = await nya(tok), v = await r.json(); assert.ok(r.ok, vem); assert.deepEqual(Object.keys(v), ['1,1'], 'bara det nya');
  }
  await nekas(satt('pist/nu/pb100', VOL_G, laget()), 'volontären skriver läget');
  await nekas(tabort('pist/nu/pb100', VOL_G), 'volontären tar bort läget');
  for (const tok of [UTANFOR, ANONYM()]) { await nekas(las('pist/nu', tok), 'en utomstående läser läget'); assert.ok(!(await nya(tok)).ok); }
});

test('roller: notiserna är öppna för volontärer, med val för larm och bemanning', async () => {
  await saAtkomst();
  await far(satt('notis/uid-volg/' + TEL, VOL_G, telefon({ bem: true })), 'volontär: notiser på, larm inte valt');
  await far(satt('notis/uid-volg/' + TEL + '/larm', VOL_G, true), 'volontären slår på systemlarm');
  await far(andra('notis/uid-volg/' + TEL, VOL_G, { larm: false, bem: false }), 'och stänger av båda');
  await far(satt('notis/uid-volg/' + TEL + '/pist', VOL_G, false), 'volontären stänger av pistmaskinens notis');
  await far(satt('notis/uid-volg/' + TEL + '/pist', VOL_G, true), 'och slår på den igen');
  await far(satt('notis/uid-medlem/' + TEL, MEDLEM, telefon()), 'en medlem via /members anmäler sin telefon som förut, utan de nya fälten');
  await far(satt('notis/uid-medlem/' + TEL + '/larm', MEDLEM, false), 'och stänger av systemlarmen');
  await far(satt('notis/uid-medlem/' + TEL + '/prov', MEDLEM, Date.now()), 'provnotisen fungerar som förut');
  for (const [vad, x] of Object.entries({ 'larm som text': { larm: 'ja' }, 'larm som tal': { larm: 1 }, 'bemanning som text': { bem: 'true' }, 'pistmaskinen som text': { pist: 'nej' }, 'pistmaskinen som tal': { pist: 0 }, 'ett fält till': { roll: 'admin' }, 'ett nummer': { tel: '0701234567' } }))
    await nekas(satt('notis/uid-volg/' + TEL, VOL_G, telefon(x)), vad);
  await nekas(satt('notis/uid-volg/' + TEL, VOL_G, { larm: true }), 'bara valet, utan adress');
  // Bara sina egna, vilken roll man än har.
  for (const [vem, tok] of [['en annan volontär', VOL_F], ['en medlem via /atkomst', MED_G], ['en medlem via /members', MEDLEM], ['en utomstående', UTANFOR], ['bryggan', BRYGGAN_L], ['en anonym', ANONYM()]]) {
    await nekas(las('notis/uid-volg', tok), vem + ' läser volontärens anmälan');
    await nekas(satt('notis/uid-volg/' + TEL + '/larm', tok, true), vem + ' ändrar volontärens val');
    await nekas(tabort('notis/uid-volg/' + TEL, tok), vem + ' tar bort volontärens telefon');
    await nekas(las('notis', tok), vem + ' läser alla anmälningar');
  }
  await nekas(las('notis', ADMIN), 'en administratör läser alla anmälningar');
  // Den som tappat sin åtkomst kan ta bort sin telefon, men varken läsa, ändra eller lägga till.
  await far(satt('notis/uid-volg/andratelefon22', VOL_G, telefon()), 'en telefon till');
  await far(tabort('atkomst/uid-volg', ADMIN), 'administratören tar bort volontären');
  await nekas(las('notis/uid-volg', VOL_G), 'läsa sin anmälan utan åtkomst');
  await nekas(satt('notis/uid-volg/' + TEL + '/larm', VOL_G, true), 'ändra sitt val utan åtkomst');
  await nekas(satt('notis/uid-volg/tredjetelefon3', VOL_G, telefon()), 'anmäla en telefon utan åtkomst');
  await far(tabort('notis/uid-volg/' + TEL, VOL_G), 'ta bort en telefon utan åtkomst');
  await far(tabort('notis/uid-volg', VOL_G), 'ta bort resten utan åtkomst');
  assert.deepEqual(Object.keys((await las('notis', 'owner')).val), ['uid-medlem']);
});

test('roller: förare får skriva på anslagstavlan, andra medlemmar inte', async () => {
  await saAtkomst(); await saMaskiner();
  await far(andra('pist/konton', ADMIN, { 'uid-medlem': 'pb100', 'uid-medf': 'pb2' }), 'två förare: en via /members och en via /atkomst med Facebook');
  for (const [vem, tok, id] of [['en förare via /members', MEDLEM, 'f1'], ['en förare via /atkomst', MED_F, 'f2']]) {
    const a = (await far(satt('publikt/anslag/' + id, tok, anslag()), vem + ' sätter upp ett meddelande')).val;
    assert.deepEqual(Object.keys(a).sort(), ['fran', 't', 'text', 'till'], 'inget om vem som skrev');
    await far(satt('publikt/anslag/' + id, tok, anslag({ text: 'Spårat i kväll.' })), vem + ' ändrar det');
    // Samma kontroll av fälten som för administratörerna.
    for (const [vad, x] of Object.entries({ 'tom text': { text: '' }, '241 tecken': { text: 'x'.repeat(241) }, 'egen klocka': { t: NU - 3600e3 }, 'ett namn': { namn: 'Kalle' }, 'tas ned innan det visas': { fran: NU, till: NU - 1 } }))
      await nekas(satt('publikt/anslag/x-' + id, tok, anslag(x)), vem + ': ' + vad);
    await nekas(satt('publikt/anslag/' + ELAK, tok, anslag()), vem + ': elak nyckel');
  }
  // Förare tar ned varandras och administratörens meddelanden: tavlan är gemensam.
  await far(satt('publikt/anslag/a1', ADMIN, anslag()), 'administratören sätter upp ett');
  await far(tabort('publikt/anslag/a1', MEDLEM), 'en förare tar ned administratörens');
  await far(tabort('publikt/anslag/f2', MEDLEM), 'och en annan förares');
  await nekas(tabort('publikt/anslag', MEDLEM), 'ta bort hela tavlan i ett svep');
  // Inte den som inte får mäta, inte en volontär, inte maskinens lösenordskonto.
  await far(satt('pist/konton/uid-volg', ADMIN, 'pb100'), 'en volontär inlagd som förare av misstag');
  for (const [vem, tok] of [['en medlem som inte får mäta', ANNAN], ['en medlem via /atkomst som inte får mäta', MED_G], ['en volontär som står under maskinen', VOL_G], ['maskinens lösenordskonto', MASKIN], ['ett okänt lösenordskonto', OKANT], ['en utomstående', UTANFOR], ['bryggan', BRYGGAN_L], ['en anonym', ANONYM()]]) {
    await nekas(satt('publikt/anslag/n1', tok, anslag()), vem + ' sätter upp ett meddelande');
    await nekas(satt('publikt/anslag/f1/text', tok, 'kapat'), vem + ' ändrar ett meddelande');
    await nekas(tabort('publikt/anslag/f1', tok), vem + ' tar ned ett meddelande');
  }
  // Maskinen avstängd, eller föraren borttagen ur snögruppen: då är det slut.
  await far(satt('pist/maskiner/pb2/aktiv', ADMIN, false), 'administratören stänger av den andra maskinen');
  await nekas(satt('publikt/anslag/f3', MED_F, anslag()), 'förare på en avstängd maskin sätter upp ett meddelande');
  await far(tabort('members/medlem,ett@example,com', ADMIN), 'föraren tas bort ur medlemslistan');
  await nekas(satt('publikt/anslag/f4', MEDLEM, anslag()), 'borttagen förare sätter upp ett meddelande');
  await nekas(tabort('publikt/anslag/f1', MEDLEM), 'borttagen förare tar ned ett meddelande');
  assert.deepEqual(Object.keys((await las('publikt/anslag', null)).val), ['f1']);
});

test('roller: funktionernas egna lägen går inte att nå utifrån, inte ens för en administratör', async () => {
  await saAtkomst();
  await far(andra('', 'owner', { 'ansokanlage/sedd/uid-sokg': NU, 'rensningslage/ts': NU }), 'så in');
  for (const [vem, tok] of [['utan inloggning', null], ['en anonym', ANONYM()], ['en utomstående', UTANFOR], ['en volontär', VOL_F], ['en medlem via /atkomst', MED_G], ['en medlem via /members', MEDLEM], ['en administratör', ADMIN], ['bryggan', BRYGGAN_L], ['maskinens konto', MASKIN]])
    for (const p of ['ansokanlage', 'ansokanlage/sedd/uid-sokg', 'rensningslage', 'rensningslage/ts']) {
      await nekas(las(p, tok), vem + ' läser /' + p);
      await nekas(satt(p, tok, 1), vem + ' skriver /' + p);
      await nekas(tabort(p, tok), vem + ' tar bort /' + p);
    }
});

test('roller: dagens medlemmar, bryggan och maskinen märker ingenting', async () => {
  // Ingen rad i /atkomst alls: allt en medlem via /members gör i dag går som förut.
  await saMaskiner();
  await far(satt('larmlage/aktiva/enhet-SGC400-3', 'owner', ettLarm()), 'så in ett larm');
  for (const p of DRIFT) await far(las(p, MEDLEM), 'medlem läser /' + p);
  await far(las('members/medlem,ett@example,com', MEDLEM), 'medlem läser sin egen rad');
  await far(satt('damm/avlas/a1', MEDLEM, avlas('uid-medlem')), 'medlem läser av');
  await far(satt('damm/kalib/k1', MEDLEM, kalib('uid-medlem')), 'medlem mäter');
  await far(satt('pist/kontroll/p1', MEDLEM, kpunkt('uid-medlem')), 'medlem sparar en kontrollpunkt');
  await far(satt('larmlage/aktiva/enhet-SGC400-3/kvitt', MEDLEM, { uid: 'uid-medlem', namn: 'Medlem', ts: Date.now() }), 'medlem kvitterar');
  await far(satt('notis/uid-medlem/' + TEL, MEDLEM, telefon()), 'medlem anmäler sin telefon');
  await far(tabort('notis/uid-medlem/' + TEL, MEDLEM), 'och tar bort den');
  await far(las('members', ADMIN), 'administratören läser medlemslistan');
  await far(satt('members/ny@example,com', ADMIN, { role: 'viewer', name: 'Ny' }), 'och lägger till en medlem');
  await far(tabort('damm/avlas/a1', ADMIN), 'och rättar i dammloggen');
  await far(andra('live', BRYGGAN_L, { 'meta/ts': SV, 'meta/sqlOk': true }), 'bryggan skriver nuläget');
  await far(andra('hist', BRYGGAN_L, { [slot(Date.now())]: punkt() }), 'bryggan fyller på historiken');
  await far(andra('vattenTimme', BRYGGAN_L, { '2026120812': 12.5 }), 'bryggan skriver timvattnet');
  await far(andra('pist', MASKIN, { 'nu/pb100': laget(), 'yta/1,1': ruta(), 'strack/1': { d: 300, n: 5, t: SEK } }), 'maskinen skickar läge och rutor');
  await far(satt('publikt/maskin/pb100', MASKIN, stalle()), 'maskinen skriver sitt ställe för gästerna');
  await far(las('pist/yta', MASKIN), 'maskinen läser rutnätet');
});

/* Appens egna skrivningar för rollerna (9 december). Proven ovan skickar
   handskrivna poster; här byggs de av appen själv (app/index.html, laddad som
   i test/app.test.mjs) och skickas mot de riktiga reglerna. Ändras ett fält
   i appen eller i reglerna utan att det andra följer med fälls provet. */
test('roller: det appen själv skriver (ansökan, godkännande, roll, nummer, notisval, borttagning) godtas av reglerna', async () => {
  const { laddaApp, appHtml } = await import('./app-ram.mjs');
  const kopia = x => JSON.parse(JSON.stringify(x));
  // Appen som ett inloggat konto: mem = raden i /members, rad = raden i /atkomst.
  const somKonto = ({ uid, namn, epost, via, mem = null, rad = null, ans = null, key = '' }) => {
    const app = laddaApp(), skrivet = [], notis = [];
    app.ctx.ansokanWrite = d => { skrivet.push(kopia(d)); return Promise.resolve(); };
    app.ctx.kontaktWrite = d => { skrivet.push(kopia(d)); return Promise.resolve(); };
    app.ctx.atkomstWrite = p => { skrivet.push(kopia(p)); return Promise.resolve(); };
    app.ctx.dammMe = () => ({ uid, namn });
    app.ctx.dammWrite = (lista, id, data) => { skrivet.push(kopia(data)); return Promise.resolve(); };
    Object.assign(app.ctx, { Notification: { permission: 'granted' }, PushManager: function () { }, notisNyckel: 'prov' });
    app.ctx.navigator.serviceWorker = { addEventListener() { } };
    app.ctx.notisGor = (vad, val) => { notis.push([vad, val === undefined ? undefined : kopia(val)]); return Promise.resolve(); };
    app.kor('atkomstBorja')({ uid, namn, epost, via });
    app.kor('atkomstVia')(via);
    app.kor('atkomstIn')('mem', mem, key); app.kor('atkomstIn')('rad', rad); app.kor('atkomstIn')('ans', ans);
    return Object.assign(app, { skrivet, notis, sist: () => skrivet.at(-1) });
  };
  const admin = () => somKonto({ uid: 'uid-admin', namn: 'Admin', epost: 'admin@example.com', via: 'google.com', mem: { role: 'admin', name: 'Admin' }, key: 'admin@example,com' });

  // 1. Ansökan, med Google (kontot har en adress) och med Facebook (utan adress).
  const sokG = somKonto({ uid: 'uid-sokg', namn: 'Prov Sökande', epost: 'sok.g@example.com', via: 'google.com' });
  assert.equal(sokG.kor('grind.lage'), 'sok');
  sokG.kor("atk.form.text='Hjälper gärna till när det ska spåras.'");
  await sokG.kor('ansokSkicka()');
  const ansG = sokG.sist();
  assert.deepEqual(Object.keys(ansG).sort(), ['epost', 'namn', 'text', 'ts', 'via', 'vill']);
  await nekas(satt('ansokan/uid-sokg', null, ansG), 'ansökan utan inloggning');
  await nekas(satt('ansokan/uid-sokg', SOK_F, ansG), 'ansökan från ett annat konto');
  await nekas(satt('ansokan/uid-sokf', SOK_F, ansG), 'Googles ansökan skickad med en Facebook-inloggning (via stämmer inte)');
  await far(satt('ansokan/uid-sokg', SOK_G, ansG), 'ansökan som appen skrev den, med Google');
  const sokF = somKonto({ uid: 'uid-sokf', namn: 'Prov Facebook', epost: '', via: 'facebook.com' });
  sokF.kor("sokVill('medlem')");
  await sokF.kor('ansokSkicka()');
  assert.deepEqual(Object.keys(sokF.sist()).sort(), ['namn', 'ts', 'via', 'vill']);
  await far(satt('ansokan/uid-sokf', SOK_F, sokF.sist()), 'ansökan som appen skrev den, med Facebook utan adress');
  // Med e-post och lösenord: samma ansökan går först när adressen är bekräftad.
  const sokL = somKonto({ uid: 'uid-sokl', namn: 'Prov Lösen', epost: 'sok.l@example.com', via: 'password' });
  await sokL.kor('ansokSkicka()');
  assert.deepEqual(Object.keys(sokL.sist()).sort(), ['epost', 'namn', 'ts', 'via', 'vill']);
  assert.equal(sokL.sist().via, 'password');
  await nekas(satt('ansokan/uid-sokl', SOK_L_OBEKR, sokL.sist()), 'appens ansökan med lösenord, före bekräftelsen');
  await nekas(satt('ansokan/uid-sokl', SOK_G, sokL.sist()), 'appens ansökan med lösenord, från ett annat konto');
  await far(satt('ansokan/uid-sokl', SOK_L, sokL.sist()), 'ansökan som appen skrev den, med lösenord och bekräftad adress');
  await far(tabort('ansokan/uid-sokl', SOK_L), 'och tar tillbaka den');
  const sparad = (await las('ansokan', 'owner')).val;
  assert.ok(Math.abs(sparad['uid-sokg'].ts - Date.now()) < 60000, 'serverns klocka står i ansökan');
  await nekas(las('live', SOK_G), 'den som bara sökt läser driften');

  // 2. Administratören godkänner: raden och ansökan i en skrivning, som appen bygger den.
  const adm = admin();
  adm.kor('applyAdm')('ans', sparad);
  adm.visa('ansok');
  await adm.kor("ansGodkann('uid-sokg','volontar')");
  const godkann = adm.sist();
  assert.deepEqual(Object.keys(godkann).sort(), ['ansokan/uid-sokg', 'atkomst/uid-sokg']);
  await nekas(andra('', SOK_G, godkann), 'den sökande godkänner sig själv med appens skrivning');
  await nekas(andra('', MEDLEM, godkann), 'en vanlig medlem godkänner');
  await nekas(andra('', ANNAN, godkann), 'någon utan åtkomst godkänner');
  await far(andra('', ADMIN, godkann), 'godkännandet som appen skrev det');
  const rad = (await las('atkomst/uid-sokg', 'owner')).val;
  assert.deepEqual([rad.roll, rad.namn, rad.via, rad.av, Object.keys(rad).sort()], ['volontar', 'Prov Sökande', 'google.com', 'uid-admin', ['av', 'namn', 'roll', 'sedan', 'via']]);
  assert.equal((await las('ansokan/uid-sokg', 'owner')).val, null, 'ansökan försvann i samma skrivning');
  await far(las('live', SOK_G), 'den godkända läser driften');
  // Avslå: bara ansökan tas bort.
  await adm.kor("ansAvsla('uid-sokf')"); await adm.kor("ansAvsla('uid-sokf')");
  assert.deepEqual(adm.sist(), { 'ansokan/uid-sokf': null });
  await nekas(andra('', MEDLEM, adm.sist()), 'en vanlig medlem avslår');
  await far(andra('', ADMIN, adm.sist()), 'avslaget som appen skrev det');
  assert.equal((await las('ansokan', 'owner')).val, null);
  await nekas(las('live', SOK_F), 'den avslagna läser driften');

  // 3. Volontären (nyss godkänd): numret och notisvalen, som appen skriver dem.
  const vol = somKonto({ uid: 'uid-sokg', namn: 'Prov Sökande', epost: 'sok.g@example.com', via: 'google.com', rad });
  assert.equal(vol.kor('roll'), 'volontar');
  vol.visa('profil');
  vol.kor("telForm.tel='070-174 06 05'");
  await vol.kor('telSpara()');
  await nekas(satt('kontakt/uid-sokg', SOK_F, vol.sist()), 'numret från ett annat konto');
  await far(satt('kontakt/uid-sokg', SOK_G, vol.sist()), 'numret som appen skrev det');
  assert.equal((await las('kontakt/uid-sokg', SOK_G)).val.tel, '070-174 06 05');
  await far(las('kontakt/uid-sokg', ADMIN), 'administratören läser numret');
  await nekas(las('kontakt/uid-sokg', MEDLEM), 'en annan medlem läser numret');
  // Telefonens adress sparas med update (PATCH), utan något val: precis fälten inloggningsskriptet skriver.
  const falt = /update\(notisRef\(\), Object\.assign\(\{ (token), (ts): Date\.now\(\), (namn): [^}]*?, (ua): /.exec(appHtml).slice(1);
  assert.deepEqual(falt, ['token', 'ts', 'namn', 'ua']);
  const telefonen = { token: 'x'.repeat(40), ts: Date.now(), namn: 'Prov Sökande', ua: 'prov' };
  await nekas(andra('notis/uid-sokg/' + TEL, SOK_G, { larm: true }), 'ett val utan att telefonen är anmäld');
  await far(andra('notis/uid-sokg/' + TEL, SOK_G, telefonen), 'telefonens adress, utan val');
  assert.equal((await las('notis/uid-sokg/' + TEL, SOK_G)).val.larm, undefined, 'inget förval skrivs: molnfunktionen avgör efter rollen');
  // Valen, som reglagen i Min profil skickar dem.
  vol.kor('applyNotis')(true, telefonen);
  await vol.kor("notisVal('larm',true)"); await vol.kor("notisVal('bem',true)"); await vol.kor("notisVal('larm',false)"); await vol.kor("notisVal('pist',false)");
  assert.deepEqual(vol.notis, [['val', { larm: true }], ['val', { bem: true }], ['val', { larm: false }], ['val', { pist: false }]]);
  for (const [, val] of vol.notis) await far(andra('notis/uid-sokg/' + TEL, SOK_G, val), 'valet ' + JSON.stringify(val));
  const efter = (await las('notis/uid-sokg/' + TEL, SOK_G)).val;
  assert.deepEqual([efter.larm, efter.bem, efter.pist, efter.token], [false, true, false, telefonen.token], 'valen står kvar bredvid adressen');
  // Adressen förnyas (samma PATCH igen): valen står kvar.
  await far(andra('notis/uid-sokg/' + TEL, SOK_G, Object.assign({}, telefonen, { ts: Date.now() })), 'adressen förnyas');
  assert.deepEqual([(await las('notis/uid-sokg/' + TEL, SOK_G)).val.larm, (await las('notis/uid-sokg/' + TEL, SOK_G)).val.bem], [false, true]);
  await nekas(andra('notis/uid-sokg/' + TEL, SOK_G, { larm: 'ja' }), 'ett val som inte är ja eller nej');

  // 4. Volontären skriver ingenting i driften: en mätning byggd av appen åt en medlem nekas för volontären.
  const medlem = somKonto({ uid: 'uid-medlem', namn: 'Medlem Ett', epost: 'medlem.ett@example.com', via: 'google.com', mem: { role: 'viewer', name: 'Medlem Ett' }, key: 'medlem,ett@example,com' });
  medlem.visa('dam');
  medlem.kor("calForm.cm='120'");
  await medlem.kor('damCalib()');
  const matning = medlem.sist();
  assert.equal(matning && matning.cm, 120, medlem.kor('calForm.msg'));
  await far(satt('damm/kalib/k1', MEDLEM, matning), 'medlemmens mätning som appen skrev den');
  await nekas(satt('damm/kalib/k2', SOK_G, Object.assign({}, matning, { uid: 'uid-sokg' })), 'samma mätning från volontären');
  await nekas(satt('damm/kalib/k1', SOK_G, Object.assign({}, matning, { cm: 10 })), 'volontären ändrar medlemmens mätning');
  await nekas(tabort('damm/kalib/k1', SOK_G), 'volontären tar bort medlemmens mätning');
  await far(satt('larmlage/aktiva/enhet-SGC400-3', 'owner', ettLarm()), 'så in ett larm');
  await nekas(satt('larmlage/aktiva/enhet-SGC400-3/kvitt', SOK_G, { uid: 'uid-sokg', namn: 'Prov Sökande', ts: Date.now() }), 'volontären kvitterar ett larm');
  // Appen själv försöker inte ens: skrivvägen säger nej för volontären.
  vol.visa('dam');
  vol.kor("calForm.cm='120'");
  const fore = vol.skrivet.length;
  await vol.kor('damCalib()');
  assert.equal(vol.skrivet.length, fore);
  // Volontären kan inte ändra sin egen roll eller godkänna någon med appens skrivningar.
  adm.kor('applyAdm')('atk', { 'uid-sokg': rad });
  adm.visa('atkomst');
  await adm.kor("atkRoll('uid-sokg','medlem')"); await adm.kor("atkRoll('uid-sokg','medlem')");
  const byt = adm.sist();
  assert.deepEqual(byt, { 'atkomst/uid-sokg/roll': 'medlem' });
  await nekas(andra('', SOK_G, byt), 'volontären gör sig själv till medlem');
  await nekas(andra('', MEDLEM, byt), 'en vanlig medlem byter någons roll');

  // 5. Administratören byter roll.
  await far(andra('', ADMIN, byt), 'rollbytet som appen skrev det');
  assert.equal((await las('atkomst/uid-sokg/roll', 'owner')).val, 'medlem');
  await far(satt('damm/kalib/k2', SOK_G, Object.assign({}, matning, { uid: 'uid-sokg' })), 'som medlem får hen föra in mätningen');
  await nekas(las('members', SOK_G), 'men blir aldrig administratör');

  // 6. Ta bort mina uppgifter: de fyra grenarna i en skrivning, som inloggningsskriptet bygger den.
  const grenar = JSON.parse(/for \(const gren of (\[[^\]]+\])\) bort\[gren \+ '\/' \+ u\.uid\] = null;/.exec(appHtml)[1].replace(/'/g, '"'));
  assert.deepEqual(grenar, ['notis', 'kontakt', 'ansokan', 'atkomst']);
  const bort = uid => Object.fromEntries(grenar.map(g => [g + '/' + uid, null]));
  await nekas(andra('', MEDLEM, bort('uid-sokg')), 'någon annan tar bort ens uppgifter');
  await far(andra('', SOK_G, bort('uid-sokg')), 'borttagningen som appen skrev den');
  for (const g of grenar) assert.equal((await las(g + '/uid-sokg', 'owner')).val, null, g + ' är borta');
  await nekas(las('live', SOK_G), 'efter borttagningen läser kontot ingenting');
  // Den som bara har en ansökan (aldrig insläppt) kan göra samma sak från väntesidan.
  await far(satt('ansokan/uid-sokf', SOK_F, sokF.sist()), 'en ny ansökan');
  await far(andra('', SOK_F, bort('uid-sokf')), 'borttagningen från väntesidan');
  assert.equal((await las('ansokan', 'owner')).val, null);
  // En medlem i medlemslistan: uppgifterna tas bort, men raden i /members står kvar tills en administratör tar bort den.
  await far(satt('kontakt/uid-medlem', MEDLEM, { tel: '070-174 06 06', ts: SV }), 'medlemmen sparar sitt nummer');
  await far(andra('notis/uid-medlem/' + TEL, MEDLEM, telefonen), 'och anmäler sin telefon');
  await far(andra('', MEDLEM, bort('uid-medlem')), 'medlemmens borttagning');
  assert.deepEqual([(await las('kontakt/uid-medlem', 'owner')).val, (await las('notis/uid-medlem', 'owner')).val], [null, null]);
  assert.equal((await las('members/medlem,ett@example,com/role', 'owner')).val, 'viewer', 'raden i medlemslistan rörs inte');
  await nekas(tabort('members/medlem,ett@example,com', MEDLEM), 'medlemmen tar inte bort sin egen rad');

  // 7. Administratören tar bort någon: åtkomsten och numret i samma skrivning.
  await saAtkomst();
  await far(satt('kontakt/uid-volg', VOL_G, { tel: '070-174 06 07', ts: SV }), 'volontären sparar sitt nummer');
  adm.kor('applyAdm')('atk', (await las('atkomst', 'owner')).val);
  adm.kor('applyAdm')('kon', (await las('kontakt', ADMIN)).val);
  await adm.kor("atkBort('uid-volg')"); await adm.kor("atkBort('uid-volg')");
  assert.deepEqual(adm.sist(), { 'atkomst/uid-volg': null, 'kontakt/uid-volg': null });
  await nekas(andra('', MED_G, adm.sist()), 'en medlem via /atkomst tar bort en volontär');
  await far(andra('', ADMIN, adm.sist()), 'borttagningen som appen skrev den');
  assert.deepEqual([(await las('atkomst/uid-volg', 'owner')).val, (await las('kontakt/uid-volg', 'owner')).val], [null, null]);
  await nekas(las('live', VOL_G), 'den borttagna läser driften');
  // Inget annat än det appen visar kan skrivas den vägen: adresserna är bara de tre grenarna.
  for (const p of [godkann, byt, adm.sist()]) for (const k of Object.keys(p)) assert.match(k, /^(atkomst\/[A-Za-z0-9_-]{1,128}(\/roll)?|ansokan\/[A-Za-z0-9_-]{1,128}|kontakt\/[A-Za-z0-9_-]{1,128})$/);
});

/* ---------- besöksräkningen (docs/besoksrakning.md) ----------
   Dagssummorna (/besok) läses bara av administratörer, och skrivs bara av
   molnfunktionen. Dygnets nyckel och avtrycken (/besokRa) når ingen klient,
   varken för att läsa eller skriva. Inget om besök ligger under /publikt. */
const BESOKSDAG = { n: 12, u: 7, yta: { karta: { n: 9, u: 6 }, app: { n: 3, u: 2 } }, tim: { h06: 5, h18: 7 }, in: { 'skidspar,pettersson,app': 9, 'snow,pettersson,app': 3 }, del: { karta: 9, sno: 3 }, ref: { direkt: 8, 'facebook,com': 4 } };
async function saBesok() {
  await far(andra('', 'owner', {
    'besok/dag/2026-12-09': BESOKSDAG, 'besok/konton/2026-12-09': { alla: 14, d1: 5, d7: 9, d30: 12, ts: NU },
    'besokRa/nyckel/2026-12-09': 'k'.repeat(43) + '=', 'besokRa/avtryck/2026-12-09/abcdefghijklmnopqrstuv': { karta: NU }
  }), 'så in besök');
}

test('besök: dagssummorna läses bara av administratörer', async () => {
  await saAtkomst(); await saBesok();
  const d = (await far(las('besok', ADMIN), 'en administratör läser besöken')).val;
  assert.deepEqual(d.dag['2026-12-09'], BESOKSDAG);
  assert.equal(d.konton['2026-12-09'].d7, 9);
  // Som appen frågar: de senaste dygnen, i nyckelordning.
  const r = await fetch(url('besok/dag', ADMIN) + '&orderBy=%22%24key%22&limitToLast=31');
  assert.ok(r.ok, 'frågan efter de senaste dygnen: ' + r.status);
  assert.deepEqual(Object.keys(await r.json()), ['2026-12-09']);
  const FB_ADMIN = fb('uid-fbadmin', 'admin@example.com', { email_verified: true });
  for (const [vem, tok] of [['utan inloggning', null], ['en anonym gäst', ANONYM()], ['en utomstående', UTANFOR], ['en volontär', VOL_F], ['en volontär med Google', VOL_G], ['en medlem via /atkomst', MED_G],
    ['en medlem via /members', MEDLEM], ['bryggan', BRYGGAN_L], ['maskinens konto', MASKIN], ['ett Facebook-konto med administratörens adress', FB_ADMIN], ['en administratör med obekräftad adress', token('uid-admin', 'admin@example.com', { email_verified: false })]])
    for (const p of ['besok', 'besok/dag', 'besok/dag/2026-12-09', 'besok/dag/2026-12-09/n', 'besok/konton', 'besok/konton/2026-12-09'])
      await nekas(las(p, tok), vem + ' läser /' + p);
});

test('besök: ingen klient skriver summorna, och nyckeln och avtrycken når ingen alls', async () => {
  await saAtkomst(); await saBesok();
  for (const [vem, tok] of [['utan inloggning', null], ['en anonym gäst', ANONYM()], ['en utomstående', UTANFOR], ['en volontär', VOL_F], ['en medlem via /atkomst', MED_G], ['en medlem via /members', MEDLEM],
    ['en administratör', ADMIN], ['bryggan', BRYGGAN_L], ['maskinens konto', MASKIN]]) {
    for (const p of ['besokRa', 'besokRa/nyckel', 'besokRa/nyckel/2026-12-09', 'besokRa/avtryck', 'besokRa/avtryck/2026-12-09', 'besokRa/avtryck/2026-12-09/abcdefghijklmnopqrstuv'])
      await nekas(las(p, tok), vem + ' läser /' + p);
    for (const [p, d] of [['besok/dag/2026-12-09/n', 1000], ['besok/dag/2026-12-09', { n: 1 }], ['besok/dag/2026-12-10', BESOKSDAG], ['besok/konton/2026-12-09/d1', 0], ['besok', { dag: {} }],
      ['besokRa/nyckel/2026-12-09', 'x'.repeat(44)], ['besokRa/nyckel/2026-12-10', 'x'.repeat(44)], ['besokRa/avtryck/2026-12-09/abcdefghijklmnopqrstuv', { karta: 1 }], ['besokRa/avtryck/2026-12-09/nyttnyttnyttnyttnyttny', { app: NU }], ['besokRa', { x: 1 }]]) {
      await nekas(satt(p, tok, d), vem + ' skriver /' + p);
      await nekas(tabort(p, tok), vem + ' tar bort /' + p);
    }
  }
  // Ingenting ändrades.
  assert.deepEqual((await far(las('besok/dag/2026-12-09', 'owner'), 'läsa som ägare')).val, BESOKSDAG);
  assert.equal((await far(las('besokRa/avtryck/2026-12-09', 'owner'), 'läsa som ägare')).val.abcdefghijklmnopqrstuv.karta, NU);
});

test('besök: ingenting om besök ligger under den publika delen', async () => {
  await saAtkomst(); await saMaskiner(); await saBesok();
  // Den publika delen har bara sina fem grenar (den femte, oppet, kom 13 december): ingen kan lägga besök där, inte ens en administratör eller en förare.
  for (const [vem, tok] of [['en administratör', ADMIN], ['en medlem', MEDLEM], ['maskinens konto', MASKIN], ['utan inloggning', null]])
    for (const [p, d] of [['publikt/besok', { n: 1 }], ['publikt/besok/2026-12-09', BESOKSDAG], ['publikt/besok/dag/2026-12-09/n', 1], ['publikt/strack/besok', { spara: NU }]])
      await nekas(satt(p, tok, d), vem + ' skriver /' + p);
  const pub = (await far(las('publikt', null), 'läsa den publika delen')).val;
  assert.doesNotMatch(JSON.stringify(pub), /besok|avtryck/);
  const regler = JSON.parse(fs.readFileSync(new URL('../firebase/database.rules.json', import.meta.url), 'utf8')).rules;
  assert.deepEqual(Object.keys(regler.publikt).sort(), ['.read', 'anslag', 'maskin', 'oppet', 'snotemp', 'strack']);
  assert.deepEqual(Object.keys(regler.publikt.oppet).sort(), ['$annat', 'ord', 'stangning']);
  assert.equal(regler.besok['.write'], false);
  assert.deepEqual(regler.besokRa, { '.read': false, '.write': false });
});

/* ---------- Basstationen (/bas, 10 december) ---------- */

test('basen: medlemmar läser basens läge och uppställningar, men bara administratörer ser kontona', async () => {
  await saBas(); await saAtkomst();
  await far(satt('bas/status/bas1', BAS, basStatus()), 'basen skriver sitt läge');
  for (const p of ['bas/aktiv', 'bas/uppst', 'bas/inmatning', 'bas/status', 'bas/forslag', 'bas/kalib', 'bas/status/bas1', 'bas/uppst/bas1/u1'])
    await far(las(p, MEDLEM), 'medlem läser /' + p);
  assert.equal((await las('bas/uppst/bas1/u1/ram', MEDLEM)).val, 'ITRF2020');
  for (const p of ['bas', 'bas/konton', 'bas/konton/uid-bas1']) await nekas(las(p, MEDLEM), 'medlem läser /' + p);
  await far(las('bas/konton', ADMIN), 'administratören läser kontona');
  for (const tok of [UTANFOR, OBEKRAFTAD, ANONYM(), OKANT, MASKIN, BRYGGAN_L, null])
    for (const p of ['bas/aktiv', 'bas/uppst', 'bas/status', 'bas/forslag', 'bas/kalib', 'bas/inmatning', 'bas/konton'])
      await nekas(las(p, tok), 'ett konto utan åtkomst läser /' + p);
});

test('basen: basens konto läser bara sin egen station och skriver bara sitt läge och sina förslag', async () => {
  await saBas(); await saMaskiner();
  await far(andra('', 'owner', { 'bas/uppst/bas2/v1': uppst('uid-admin'), 'bas/aktiv/bas2': 'v1', 'bas/inmatning/bas1': true }), 'så in en andra bas');
  for (const p of ['bas/aktiv/bas1', 'bas/uppst/bas1', 'bas/uppst/bas1/u1', 'bas/inmatning/bas1', 'bas/konton/uid-bas1']) await far(las(p, BAS), 'basen läser /' + p);
  assert.equal((await las('bas/aktiv/bas1', BAS)).val, 'u1');
  for (const p of ['bas', 'bas/aktiv', 'bas/aktiv/bas2', 'bas/uppst', 'bas/uppst/bas2', 'bas/inmatning/bas2', 'bas/konton', 'bas/status', 'bas/status/bas1', 'bas/forslag', 'bas/kalib', ...DRIFT.filter(p => !p.startsWith('bas/'))])
    await nekas(las(p, BAS), 'basen läser /' + p);
  // Läget: basen skriver över det, alltid med databasens tid.
  await far(satt('bas/status/bas1', BAS, basStatus()), 'basen skriver sitt läge');
  await far(satt('bas/status/bas1', BAS, { ts: SV, lage: 'ingen', sand: false }), 'och skriver över det');
  await nekas(satt('bas/status/bas2', BAS, basStatus()), 'basen skriver en annan stations läge');
  for (const [vad, v] of [['egen tid', basStatus({ ts: NU })], ['okänt läge', basStatus({ lage: 'fix' })], ['okänt fält', basStatus({ lan: 1 })], ['utan sand', basStatus({ sand: undefined })],
    ['sand som text', basStatus({ sand: 'ja' })], ['för lång fw', basStatus({ fw: 'x'.repeat(41) })], ['negativt avstånd', basStatus({ dist: -1 })], ['elak uppställning', basStatus({ uppst: ELAK })]])
    await nekas(satt('bas/status/bas1', BAS, JSON.parse(JSON.stringify(v))), 'läget med ' + vad);
  await nekas(tabort('bas/status/bas1', BAS), 'basen tar bort sitt läge');
  // Förslagen: bara nya.
  await far(satt('bas/forslag/bas1/f1', BAS, forslag()), 'basen föreslår ett läge');
  await nekas(satt('bas/forslag/bas1/f1', BAS, forslag({ h: 1 })), 'basen skriver över ett förslag');
  await nekas(tabort('bas/forslag/bas1/f1', BAS), 'basen tar bort ett förslag');
  await nekas(satt('bas/forslag/bas2/f1', BAS, forslag()), 'basen föreslår åt en annan station');
  for (const [vad, v] of [['tid i framtiden', forslag({ ts: Date.now() + 3600e3 })], ['okänt fält', forslag({ q: 4 })], ['utan höjd', forslag({ h: undefined })]])
    await nekas(satt('bas/forslag/bas1/f2', BAS, JSON.parse(JSON.stringify(v))), 'förslag med ' + vad);
  await nekas(satt('bas/forslag/bas1/' + ELAK, BAS, forslag()), 'förslag med elak nyckel');
  // Allt annat är stängt för basen.
  for (const [vad, p, d] of [['uppställningen', 'bas/uppst/bas1/u1/text', 'x'], ['en ny uppställning', 'bas/uppst/bas1/u2', uppst('uid-bas1')], ['vilken som gäller', 'bas/aktiv/bas1', 'u2'],
    ['inmatningen', 'bas/inmatning/bas1', null], ['sitt konto', 'bas/konton/uid-bas1', 'bas2'], ['en kalibrering', 'bas/kalib/bas1/u1/k1', baskalib('uid-bas1')], ...skrivForsok('uid-bas1').filter(([, p]) => !p.startsWith('bas/'))])
    await nekas(d === null ? tabort(p, BAS) : satt(p, BAS, d), 'basen skriver ' + vad);
  // Ett konto som också är förare skriver inte som bas, och en bas läggs inte upp på ett förarkonto.
  await far(satt('bas/konton/uid-pb100', 'owner', 'bas1'), 'så in en felaktig dubbelroll');
  await nekas(satt('bas/status/bas1', MASKIN, basStatus()), 'ett förarkonto skriver basens läge');
  await nekas(las('bas/aktiv/bas1', MASKIN), 'ett förarkonto läser basens uppställning');
  await nekas(satt('bas/konton/uid-pb2', ADMIN, 'bas1'), 'administratören gör ett förarkonto till bas');
  // Ett Google-konto med samma uid är inte basen.
  await nekas(satt('bas/status/bas1', token('uid-bas1', 'bas1@example.com'), basStatus()), 'ett Google-konto med basens uid');
});

test('basen: administratören lägger upp en uppställning en gång, och läget står fast', async () => {
  await saBas();
  // Ny uppställning och byte i en skrivning: den gamla avslutas, den nya gäller.
  await far(andra('bas', ADMIN, { 'uppst/bas1/u2': uppst('uid-admin', { kalla: 'onocoy', fran: NU - 1000 }), 'uppst/bas1/u1/status': 'avslutad', 'uppst/bas1/u1/till': SV, 'aktiv/bas1': 'u2' }), 'byta uppställning');
  assert.equal((await las('bas/aktiv/bas1', MEDLEM)).val, 'u2');
  assert.equal((await las('bas/uppst/bas1/u1/status', MEDLEM)).val, 'avslutad');
  // Läget, ramen, epoken, källan och början står fast.
  for (const [falt, v] of [['lat', 58.6], ['lon', 13.2], ['h', 161], ['ram', 'SWEREF99'], ['epok', 2010], ['kalla', 'hand'], ['fran', NU - 5000], ['uid', 'uid-annan'], ['namn', 'Annan']])
    await nekas(satt('bas/uppst/bas1/u2/' + falt, ADMIN, v), 'ändra ' + falt);
  await nekas(satt('bas/uppst/bas1/u2', ADMIN, uppst('uid-admin', { lat: 58.6, kalla: 'onocoy', fran: NU - 1000 })), 'skriva om hela uppställningen med ett annat läge');
  await nekas(satt('bas/uppst/bas1/u2/lat', ADMIN, null), 'ta bort läget');
  // Texten och slutet får ändras.
  await far(satt('bas/uppst/bas1/u2/text', ADMIN, 'Inmätt med PPK mot LIDK'), 'skriva en text');
  await far(satt('bas/uppst/bas1/u1/till', ADMIN, NU - 500), 'rätta slutet');
  await nekas(satt('bas/uppst/bas1/u1/till', ADMIN, NU - 2 * 86400e3), 'slutet före början');
  await nekas(satt('bas/uppst/bas1/u1/status', ADMIN, 'aktiv'), 'väcka en avslutad uppställning');
  await nekas(satt('bas/uppst/bas1/u2/status', ADMIN, 'avslutad'), 'avsluta utan slut');
  // Ingenting tas bort.
  for (const p of ['bas/uppst/bas1/u1', 'bas/uppst/bas1', 'bas/uppst', 'bas']) await nekas(tabort(p, ADMIN), 'ta bort /' + p);
  // Vilken som gäller pekar bara på en uppställning som gäller.
  await nekas(satt('bas/aktiv/bas1', ADMIN, 'u1'), 'peka på en avslutad');
  await nekas(satt('bas/aktiv/bas1', ADMIN, 'u9'), 'peka på en som inte finns');
  await nekas(satt('bas/aktiv/bas1', ADMIN, ELAK), 'elak nyckel');
  await far(tabort('bas/aktiv/bas1', ADMIN), 'ingen uppställning gäller');
  // Nya uppställningar kontrolleras.
  for (const [vad, v] of [['okänd ram', { ram: 'WGS84' }], ['okänd källa', { kalla: 'gissning' }], ['orimlig epok', { epok: 26 }], ['början i framtiden', { fran: Date.now() + 3 * 86400e3 }],
    ['okänt fält', { x: 1 }], ['utan höjd', { h: undefined }], ['någon annans namn', { uid: 'uid-annan' }], ['avslutad utan slut', { status: 'avslutad' }], ['okänd status', { status: 'vilande' }], ['för lång text', { text: 'x'.repeat(201) }]])
    await nekas(satt('bas/uppst/bas1/u3', ADMIN, JSON.parse(JSON.stringify(uppst('uid-admin', v)))), 'uppställning med ' + vad);
  await nekas(satt('bas/uppst/bas1/' + ELAK, ADMIN, uppst('uid-admin')), 'uppställning med elak nyckel');
  await nekas(satt('bas/uppst/BAS 1/u3', ADMIN, uppst('uid-admin')), 'station med otillåtet namn');
  await far(satt('bas/uppst/bas1/u3', ADMIN, uppst('uid-admin', { status: 'avslutad', till: NU - 1000, ram: 'ETRF2000', epok: 2010, kalla: 'survey-in' })), 'en avslutad uppställning i efterhand');
  // En medlem som inte är administratör gör inget av det.
  for (const [vad, p, d] of [['en uppställning', 'bas/uppst/bas1/u4', uppst('uid-medlem')], ['en text', 'bas/uppst/bas1/u2/text', 'x'], ['vilken som gäller', 'bas/aktiv/bas1', 'u2'], ['inmatningen', 'bas/inmatning/bas1', true], ['ett konto', 'bas/konton/uid-x', 'bas1']])
    await nekas(satt(p, MEDLEM, d), 'medlem skriver ' + vad);
});

test('basen: inmatningen, kontona, förslagen och kalibreringen sköts av administratören', async () => {
  await saBas();
  await far(satt('bas/inmatning/bas1', ADMIN, true), 'slå på inmatningen');
  await nekas(satt('bas/inmatning/bas1', ADMIN, false), 'inmatningen som false');
  await far(tabort('bas/inmatning/bas1', ADMIN), 'slå av inmatningen');
  await far(satt('bas/konton/uid-bas9', ADMIN, 'bas9'), 'lägga upp ett baskonto');
  await nekas(satt('bas/konton/uid-bas8', ADMIN, 'Bas 8'), 'station med otillåtet namn');
  await far(tabort('bas/konton/uid-bas9', ADMIN), 'ta bort ett baskonto');
  // Förslagen tar administratören bort, ingen annan.
  await far(satt('bas/forslag/bas1/f1', BAS, forslag()), 'basen föreslår');
  await nekas(satt('bas/forslag/bas1/f2', ADMIN, forslag()), 'administratören föreslår');
  await nekas(tabort('bas/forslag/bas1/f1', MEDLEM), 'medlem tar bort ett förslag');
  await far(tabort('bas/forslag/bas1/f1', ADMIN), 'administratören tar bort ett förslag');
  // Kalibreringen: bara nya, bara på en uppställning som finns, alltid med databasens tid.
  await far(satt('bas/kalib/bas1/u1/k1', ADMIN, baskalib('uid-admin')), 'spara en kalibrering');
  await nekas(satt('bas/kalib/bas1/u1/k1', ADMIN, baskalib('uid-admin', { dh: 0 })), 'skriva över en kalibrering');
  await nekas(tabort('bas/kalib/bas1/u1/k1', ADMIN), 'ta bort en kalibrering');
  await nekas(satt('bas/kalib/bas1/u9/k1', ADMIN, baskalib('uid-admin')), 'kalibrera en uppställning som inte finns');
  for (const [vad, v] of [['egen tid', { ts: NU }], ['någon annans namn', { uid: 'uid-annan' }], ['orimlig rättning', { dh: 9 }], ['inga punkter', { n: 0 }], ['elak lista', { punkter: "a');x('" }], ['elak rest', { rest: '<b>' }], ['okänt fält', { rot: 1 }]])
    await nekas(satt('bas/kalib/bas1/u1/k2', ADMIN, baskalib('uid-admin', v)), 'kalibrering med ' + vad);
  await nekas(satt('bas/kalib/bas1/u1/k3', MEDLEM, baskalib('uid-medlem')), 'medlem kalibrerar');
});

test('basen: kontrollpunkter och pass får veta vilken uppställning de mättes mot', async () => {
  await saMaskiner(); await saBas();
  await far(satt('pist/kontroll/-Okp_b', MEDLEM, kpunkt('uid-medlem', { bas: 'bas1/u1' })), 'en kontrollpunkt med basen');
  await far(satt('pist/kontroll/-Okp_g', MEDLEM, kpunkt('uid-medlem')), 'en utan, som förut');
  for (const v of ['bas1', 'bas1/', '/u1', 'BAS 1/u1', 'bas1/' + ELAK, 7]) await nekas(satt('pist/kontroll/-Okp_x', MEDLEM, kpunkt('uid-medlem', { bas: v })), 'en kontrollpunkt med bas ' + v);
  await far(satt('pist/pass/pb100/p1', MASKIN, passet({ bas: 'bas1/u1' })), 'ett pass med basen');
  await far(andra('pist/pass/pb100/p1', MASKIN, { slut: NU - 60000, rutor: 4 }), 'passet avslutas, basen står kvar');
  assert.equal((await las('pist/pass/pb100/p1/bas', MEDLEM)).val, 'bas1/u1');
  await nekas(andra('pist/pass/pb100/p1', MASKIN, { bas: 'bas1/u2' }), 'byta bas i ett pass');
  await far(satt('pist/pass/pb100/p2', MASKIN, passet()), 'ett pass utan, som förut');
  await nekas(satt('pist/pass/pb100/p3', MASKIN, passet({ bas: 'bas1' })), 'ett pass med en bas utan uppställning');
  // Ett pass äldre än två dygn skickas om oförändrat, men basen går inte att lägga till eller ta bort.
  const gammalt = passet({ start: NU - 3 * 86400e3, slut: NU - 3 * 86400e3 + 3600e3, bas: 'bas1/u1' });
  await far(satt('pist/pass/pb100/gammalt', 'owner', gammalt), 'så in ett tre dygn gammalt pass');
  await far(satt('pist/pass/pb100/gammalt', MASKIN, gammalt), 'skicka om det oförändrat');
  await nekas(satt('pist/pass/pb100/gammalt', MASKIN, passet({ start: gammalt.start, slut: gammalt.slut })), 'ta bort basen ur ett gammalt pass');
  await far(satt('pist/pass/pb100/gammalt2', 'owner', passet({ start: gammalt.start, slut: gammalt.slut })), 'så in ett gammalt pass utan bas');
  await nekas(andra('pist/pass/pb100/gammalt2', MASKIN, { bas: 'bas1/u1' }), 'lägga till basen i ett gammalt pass');
});

/* Basens skrivningar byggda av appen själv (app/index.html), mot de riktiga
   reglerna. Ändras ett fält i appen eller i reglerna utan det andra fälls provet. */
test('basen: det appen själv skriver för basen godtas av reglerna', async () => {
  const { laddaApp } = await import('./app-ram.mjs');
  const kopia = x => JSON.parse(JSON.stringify(x));
  await saMaskiner(); await saBas();
  const app = laddaApp(), bas = [];
  app.ctx.dammMe = () => ({ uid: 'uid-admin', namn: 'Admin' });
  app.ctx.basAdmin = p => { bas.push(kopia(p)); return Promise.resolve(); };
  app.kor('setAdmin(true,"admin@example,com")');
  const hamta = async () => { for (const g of ['aktiv', 'uppst', 'inmatning', 'forslag', 'konton']) app.kor('applyBas')(g, (await las('bas/' + g + (g === 'konton' ? '' : '/bas1'), 'owner')).val); };
  const skicka = async vad => { await far(andra('bas', ADMIN, bas.at(-1)), vad + ', som appen skrev det'); await hamta(); };
  await hamta();
  assert.equal(app.kor('basAktiv()'), 'bas1/u1');
  // Kontrollpunkten och passet med den uppställning appen säger gäller.
  await far(satt('pist/kontroll/-Okp_app', MEDLEM, kpunkt('uid-medlem', { bas: app.kor('basAktiv()') })), 'en kontrollpunkt med appens bas');
  await far(satt('pist/pass/pb100/app1', MASKIN, passet({ bas: app.kor('basAktiv()') })), 'ett pass med appens bas');
  // En ny uppställning, som avslutar den gamla.
  app.kor("Object.assign(basFormLas(),{lat:'58,50209950',lon:'13,08803100',h:'160,241',ram:'ITRF2020',epok:'2026,94',kalla:'onocoy',text:'Ny från appen'})");
  await app.kor('basNy()'); await app.kor('basNy()');
  await skicka('en ny uppställning');
  const ny = app.kor('basAktiv()');
  assert.match(ny, /^bas1\/u[0-9T]{15}$/);
  assert.equal((await las('bas/uppst/bas1/u1/status', 'owner')).val, 'avslutad');
  // Inmatningen på och av, ett förslag från basen som tas bort, och basens konto.
  for (let i = 0; i < 2; i++) { await app.kor('basInmatning()'); await app.kor('basInmatning()'); await skicka('inmatningen ' + (i ? 'av' : 'på')); }
  assert.equal((await las('bas/inmatning/bas1', 'owner')).val, null);
  await far(satt('bas/forslag/bas1/f1', BAS, forslag()), 'basen föreslår');
  await hamta();
  await app.kor("basForslagBort('f1')"); await app.kor("basForslagBort('f1')");
  await skicka('ett förslag tas bort');
  app.kor("basSt.uidIn='uid-bas7'"); await app.kor('basKontoLagg()'); await skicka('ett baskonto');
  await app.kor("basKontoBort('uid-bas7')"); await app.kor("basKontoBort('uid-bas7')"); await skicka('ett baskonto tas bort');
  // Kalibreringen, med räkningen utbytt mot fasta tal (barmarken finns inte här).
  app.kor('applyKontroll')({ '-Oa': kpunkt('uid-admin', { bas: ny }), '-Ob': kpunkt('uid-admin', { bas: ny }), '-Oc': kpunkt('uid-admin', { bas: 'bas1/u1' }) });
  app.kor("kontrollSumma=()=>({n:2,nh:2,dh:0.606,dhMin:0.6,dhMax:0.612,ns:2,dn:0.45,de:0.55})");
  app.kor("kontrollRakna=p=>p.id==='-Oa'?{dh:0.612,avst:0,dn:0.4,de:0.6,osaker:false,langt:false}:{dh:0.6,avst:0,dn:0.5,de:0.5,osaker:false,langt:false}");
  await app.kor('basKalibSpara()');
  const [[kAdress, kData]] = Object.entries(bas.at(-1));
  assert.match(kAdress, /^kalib\/bas1\/u[0-9T]{15}\/k[0-9T]{15}$/);
  assert.equal(kData.rest, '-Oa:-0.05,0.05,0.006;-Ob:0.05,-0.05,-0.006');
  await skicka('en kalibrering');
  await nekas(andra('bas', ADMIN, bas.at(-1)), 'samma kalibrering en gång till');
  // Avsluta: ingen uppställning gäller.
  await app.kor('basAvsluta()'); await app.kor('basAvsluta()');
  await skicka('uppställningen avslutas');
  assert.equal(app.kor('basAktiv()'), null);
  assert.equal((await las('bas/aktiv/bas1', 'owner')).val, null);
});

/* Puckens nya plats (26 december): åt sidan från mitten och avståndet till
   fräsens bakkant följer med maskinen och passet. */
test('fräsen: puckens plats godtas i maskinen och i passet, inom gränserna, och går inte att ändra i efterhand', async () => {
  await far(satt('pist/konton', 'owner', { 'uid-pb100': 'pb100' }), 'så in kontot');
  await far(satt('pist/maskiner/pb100', ADMIN, maskinpost({ sida: -0.76, fras: 4.1 })), 'administratören ställer in platsen');
  await nekas(satt('pist/maskiner/pb100/sida', MASKIN, 0.92), 'maskinen ändrar platsen');
  for (const [vad, x] of [['3,5 m åt sidan', { sida: 3.5 }], ['3,5 m åt vänster', { sida: -3.5 }], ['sidan som text', { sida: '0,76' }], ['fräsen 9 m bak', { fras: 9 }], ['fräsen framför', { fras: -1 }]]) {
    await nekas(satt('pist/maskiner/pb100', ADMIN, maskinpost(x)), 'maskinen: ' + vad);
    await nekas(satt('pist/pass/pb100/fel', MASKIN, passet(x)), 'passet: ' + vad);
  }
  await far(satt('pist/pass/pb100/nytt', MASKIN, passet({ sida: -0.76, fras: 4.1 })), 'passet bär platsen');
  const gammalt = passet({ start: NU - 72 * 3600e3, slut: NU - 71 * 3600e3, sida: -0.76, fras: 4.1 });
  await far(satt('pist/pass/pb100/gammalt', 'owner', gammalt), 'så in ett tre dygn gammalt pass');
  await far(satt('pist/pass/pb100/gammalt', MASKIN, gammalt), 'skickas om oförändrat');
  await nekas(satt('pist/pass/pb100/gammalt/sida', MASKIN, 0.92), 'sidan ändras i ett gammalt pass');
  await nekas(satt('pist/pass/pb100/gammalt/fras', MASKIN, 2), 'fräsen ändras i ett gammalt pass');
});

test('utan uppdrag: det appen skickar när någon svarat vad körningen var godtas av reglerna', async () => {
  const { laddaApp } = await import('./app-ram.mjs');
  await saMaskiner({ antenn: 2.54, dh: 0.16, dn: 0, de: 0, sida: -0.76, fras: 4.1 });
  const app = laddaApp(), sant = [], publikt = [];
  app.ctx.dammMe = () => ({ uid: 'uid-pb100', namn: 'Maskinen' });
  app.ctx.pistSkicka = p => { sant.push(JSON.parse(JSON.stringify(p))); return Promise.resolve(); };
  app.ctx.pistNu = () => Promise.resolve();
  app.ctx.pubSkicka = p => { publikt.push(JSON.parse(JSON.stringify(p))); return Promise.resolve(); };
  app.kor('puck.dev={gatt:{}};puck.vill=true');
  app.kor('applyPistMaskiner')((await las('pist/maskiner', MASKIN)).val);
  app.kor('applyPistKonto')('pb100'); app.kor('applyPistNat')(true); app.kor("go('panel')");
  assert.equal(app.kor('barTaEmot')(JSON.parse(fs.readFileSync(new URL('../app/barmark.json', import.meta.url), 'utf8'))), '');
  const nmea = s => { let x = 0; for (const c of s) x ^= c.charCodeAt(0); return '$' + s + '*' + x.toString(16).toUpperCase().padStart(2, '0') + '\r\n'; };
  const grad = (v, n) => { const g = Math.floor(v); return String(g).padStart(n, '0') + ((v - g) * 60).toFixed(7).padStart(10, '0'); };
  for (let i = 0; i < 180; i++) {
    const kl = '12' + String(Math.floor(i / 60)).padStart(2, '0') + String(i % 60).padStart(2, '0') + '.00', [lon, lat] = app.varde(`fpLL(...fpPunkt(${2100 + i}))`);
    app.kor('puckMata')(nmea(`GNGGA,${kl},${grad(lat, 2)},N,${grad(lon, 3)},E,4,24,0.6,98.750,M,35.200,M,1.0,0000`) + nmea(`GNGST,${kl},0.9,,,,0.008,0.008,0.012`));
  }
  app.kor('spelBunt()'); app.kor('fpSpelSlut()');
  assert.equal(app.kor('spelMina().length'), 1, 'körningen väntar på svar');
  assert.deepEqual([sant.length, publikt.length], [0, 0], 'inget har skickats');
  app.kor("spelTilldela(spelMina()[0].id,'spara')");
  for (let i = 0; i < 8; i++) await new Promise(r => setImmediate(r));
  assert.ok(sant.length >= 1 && publikt.length >= 1, JSON.stringify([sant.length, publikt.length]));
  await nekas(andra('pist', ANNAN, sant[0]), 'en medlem som inte får mäta');
  for (const [i, p] of sant.entries()) await far(andra('pist', MASKIN, p), 'sändning ' + (i + 1) + ' av ' + sant.length);
  for (const p of publikt) await far(andra('publikt', MASKIN, p), 'sträckorna för gästerna');
  const pass = Object.values((await las('pist/pass/pb100', MEDLEM)).val)[0];
  assert.deepEqual([pass.uppdrag, pass.antenn, pass.dh, pass.sida, pass.fras], ['spara', 2.54, 0.16, -0.76, 4.1]);
  assert.equal(pass.rutor, Object.keys((await las('pist/yta', MEDLEM)).val).length);
  assert.deepEqual(app.fel.filter(f => !/inget nät i provet/.test(f)), []);
});

/* Frågan om sista varvet (26 december). Den skrivs av appens egen kod och
   skickas hit, så att det märks om appen och reglerna glider isär. */
test('sista varvet: maskinen frågar, den som får mäta svarar, och ett svar går inte att ändra', async () => {
  const { laddaApp } = await import('./app-ram.mjs');
  await saMaskiner();
  const nu = Date.now(), app = laddaApp({ nu: () => nu }), sant = [], pub = [];
  app.ctx.dammMe = () => ({ uid: 'uid-pb100', namn: 'Maskinen' });
  app.ctx.pistSkicka = p => { sant.push(JSON.parse(JSON.stringify(p))); return Promise.resolve(); };
  app.ctx.pubSkicka = p => { pub.push(JSON.parse(JSON.stringify(p))); return Promise.resolve(); };
  app.kor('applyPistMaskiner')((await las('pist/maskiner', MASKIN)).val); app.kor('applyPistKonto')('pb100'); app.kor('applyPistNat')(true); app.kor('applyPub')({});
  // Ett varv från garaget till garaget, sju sekunder per sträcka, med uppdraget Pista.
  app.kor(`varv.L=Array.from({length:233},(_,i)=>[${Math.round(nu / 1000)}-60-(232-i)*7,(42+i)%234,'pista'])`);
  assert.equal(app.kor('sistaProva()'), true); await new Promise(r => setImmediate(r));
  assert.equal(sant.length, 1); const fraga = sant[0]['fraga/pb100'];
  await nekas(andra('pist', OKANT, sant[0]), 'ett okänt konto');
  await nekas(andra('pist', ANNAN, sant[0]), 'en medlem som inte får mäta');
  await nekas(andra('pist', MASKIN2, sant[0]), 'den andra maskinen');
  await far(andra('pist', MASKIN, sant[0]), 'maskinen ställer frågan');
  assert.deepEqual((await far(las('pist/fraga', MEDLEM), 'en medlem läser')).val, { pb100: fraga });
  await nekas(las('pist/fraga', UTANFOR), 'någon utanför läser'); await nekas(las('pist/fraga'), 'utan inloggning');
  // Fel form.
  for (const [vad, x] of Object.entries({ id: { id: "v'x" }, 'utan segs': { segs: null }, 'text i segs': { segs: 'hej' }, 'för lång': { segs: '1,2;'.repeat(1600) }, 'fel svar': { svar: 'kanske' }, namn: { namn: 'Prov' }, framtid: { t1: nu + 3600e3 }, 'slut före start': { t0: fraga.t1 + 1000 } }))
    await nekas(satt('pist/fraga/pb100', MASKIN, Object.assign({}, fraga, x)), vad);
  // Appen svarar ja: svaret och sträckorna, som reglerna tar emot dem.
  assert.equal(app.kor(`sistaSvara('${fraga.id}','ja')`), true); await new Promise(r => setImmediate(r));
  const svar = sant.at(-1); assert.equal(svar['fraga/pb100'].svar, 'ja');
  await far(satt('pist/konton/uid-medlem', ADMIN, 'pb100'), 'medlemmen får mäta');
  await far(andra('pist', MEDLEM, svar), 'medlemmen svarar från sin telefon');
  await far(andra('publikt', MEDLEM, pub[0]), 'och sträckorna märks'); assert.equal(Object.keys(pub[0]).length, 233);
  await far(andra('pist', MASKIN, svar), 'samma svar en gång till');
  await nekas(satt('pist/fraga/pb100', MASKIN, Object.assign({}, fraga, { svar: 'nej' })), 'ändra svaret');
  await nekas(satt('pist/fraga/pb100', MASKIN, fraga), 'ta bort svaret');
  await nekas(tabort('pist/fraga/pb100', MASKIN), 'ta bort frågan');
  // Ett äldre varv skriver aldrig över ett nyare, men ett nytt varv ger en ny fråga.
  await nekas(satt('pist/fraga/pb100', MASKIN, Object.assign({}, fraga, { id: 'vgammal', t0: fraga.t0 - 9e6, t1: fraga.t1 - 8e6 })), 'ett äldre varv');
  await far(satt('pist/fraga/pb100', MASKIN, Object.assign({}, fraga, { id: 'vny', t1: fraga.t1 + 1000 })), 'ett nytt varv');
  await far(satt('pist/maskiner/pb100/aktiv', ADMIN, false), 'maskinen stängs av');
  await nekas(satt('pist/fraga/pb100', MASKIN, Object.assign({}, fraga, { id: 'vny2', t1: fraga.t1 + 2000 })), 'avstängd maskin');
});
