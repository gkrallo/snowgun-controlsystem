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
  for (const p of ['pist/nu', 'pist/yta', 'pist/strack', 'pist/pass', 'pist/passdata', 'pist/maskiner', 'pist/konton']) {
    await nekas(las(p, null), 'läsa /' + p + ' utan inloggning');
    await nekas(las(p, UTANFOR), 'läsa /' + p + ' som utomstående');
    await nekas(las(p, OKANT), 'läsa /' + p + ' med ett okänt lösenordskonto');
  }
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
