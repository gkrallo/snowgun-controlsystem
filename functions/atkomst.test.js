// Prov av rollerna och av vilka telefoner som får larmen: node --test atkomst.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { roll, farLarm, farPist, telefoner, hamtaKonton, kontoUr } = require('./atkomst.js');

const members = {
  'anna,andersson@example,com': { role: 'viewer', name: 'Anna' },
  'kristian@example,com': { role: 'admin', name: 'Kristian' },
  'bo,ek,berg@example,com': { role: 'viewer', name: 'Bo' }
};
const atkomst = {
  'u-vol': { roll: 'volontar', namn: 'Vera', via: 'google.com' },
  'u-volfb': { roll: 'volontar', namn: 'Viktor', via: 'facebook.com' },
  'u-med': { roll: 'medlem', namn: 'Maja', via: 'google.com' },
  'u-medfb': { roll: 'medlem', namn: 'Malte', via: 'facebook.com' },
  'u-anonym': { roll: 'medlem', namn: 'Fel konto', via: 'google.com' },
  'u-konstig': { roll: 'admin', namn: 'Finns inte som roll här', via: 'google.com' },
  'u-anna': { roll: 'volontar', namn: 'Anna, från tiden som volontär', via: 'google.com' }
};
const google = (email, x) => Object.assign({ email, emailVerified: true, providers: ['google.com'] }, x);
const facebook = email => ({ email: email || null, emailVerified: false, providers: ['facebook.com'] });
const konton = {
  'u-anna': google('Anna.Andersson@example.com'),
  'u-kristian': google('kristian@example.com'),
  'u-bo': google('bo.ek.berg@example.com'),
  'u-obekraftad': google('anna.andersson@example.com', { emailVerified: false, providers: ['password'] }),
  'u-utanfor': google('utanfor@example.com'),
  'u-vol': google('vera@example.com'),
  'u-volfb': facebook(),
  'u-med': google('maja@example.com'),
  'u-medfb': facebook('malte@example.com'),
  'u-anonym': { email: null, emailVerified: false, providers: [] },
  'u-konstig': google('konstig@example.com'),
  'u-borta': null
};
const tel = x => Object.assign({ token: 't'.repeat(30), ts: 1 }, x);

// Så här valdes mottagarna före 8 december (functions/index.js då).
const somForut = (u, m) => !!(u && u.email && u.emailVerified && m[u.email.toLowerCase().split('.').join(',')]);

test('ingen som fick larm före rollerna tappar dem: samma urval som förut när inget val är gjort', () => {
  const notis = {};
  for (const uid of Object.keys(konton)) notis[uid] = { telefon1: tel() };
  // Utan /atkomst alls: exakt de som fick larmen förut får dem nu.
  const utan = telefoner(notis, konton, members, null).filter(t => t.larm).map(t => t.uid).sort();
  const forut = Object.keys(konton).filter(uid => somForut(konton[uid], members)).sort();
  assert.deepStrictEqual(utan, forut);
  assert.deepStrictEqual(forut, ['u-anna', 'u-bo', 'u-kristian']);
  // Med /atkomst: de finns alla kvar, och de nya medlemmarna har kommit till.
  const med = telefoner(notis, konton, members, atkomst).filter(t => t.larm).map(t => t.uid).sort();
  for (const uid of forut) assert.ok(med.includes(uid), uid + ' får fortfarande larmen');
  assert.deepStrictEqual(med, ['u-anna', 'u-bo', 'u-kristian', 'u-med', 'u-medfb']);
});

test('rollen: medlemslistan först, sedan /atkomst, annars ingen', () => {
  const r = uid => roll(uid, konton[uid], members, atkomst);
  assert.strictEqual(r('u-kristian'), 'admin');
  assert.strictEqual(r('u-anna'), 'medlem', 'adress med versaler och punkt');
  assert.strictEqual(r('u-bo'), 'medlem', 'adress med flera punkter');
  assert.strictEqual(r('u-med'), 'medlem');
  assert.strictEqual(r('u-medfb'), 'medlem', 'medlem med Facebook');
  assert.strictEqual(r('u-vol'), 'volontar');
  assert.strictEqual(r('u-volfb'), 'volontar', 'Facebook utan adress');
  assert.strictEqual(r('u-utanfor'), null);
  assert.strictEqual(r('u-obekraftad'), null, 'adressen står i listan men är inte bekräftad');
  assert.strictEqual(r('u-anonym'), null, 'rad i /atkomst men varken Google eller Facebook');
  assert.strictEqual(r('u-konstig'), null, 'rollen admin går inte att få via /atkomst');
  assert.strictEqual(r('u-borta'), null, 'kontot finns inte längre');
  assert.strictEqual(roll('u-x', undefined, members, atkomst), null);
  // Administratör bara med Google: samma adress med en annan inloggningsväg är medlem, inte administratör.
  assert.strictEqual(roll('u-fb', { email: 'kristian@example.com', emailVerified: true, providers: ['facebook.com'] }, members, atkomst), 'medlem');
  assert.strictEqual(roll('u-l', { email: 'kristian@example.com', emailVerified: true, providers: ['google.com', 'facebook.com'] }, members, atkomst), 'admin');
  // E-post och lösenord (13 december): bara med bekräftad adress, och bara genom /atkomst.
  const losen = (email, bekr) => ({ email, emailVerified: bekr, providers: ['password'] });
  const atk2 = Object.assign({}, atkomst, { 'u-voll': { roll: 'volontar', namn: 'Vide', via: 'password' }, 'u-medl': { roll: 'medlem', namn: 'Mio', via: 'password' } });
  assert.strictEqual(roll('u-voll', losen('vide@example.com', true), members, atk2), 'volontar');
  assert.strictEqual(roll('u-medl', losen('mio@example.com', true), members, atk2), 'medlem');
  assert.strictEqual(roll('u-voll', losen('vide@example.com', false), members, atk2), null, 'lösenord utan bekräftad adress: raden hjälper inte');
  assert.strictEqual(roll('u-medl', losen('mio@example.com', false), members, atk2), null, 'lösenord utan bekräftad adress: raden hjälper inte');
  assert.strictEqual(roll('u-medl', { email: 'mio@example.com', emailVerified: 'true', providers: ['password'] }, members, atk2), null, 'bekräftad ska vara sant, inte något som liknar det');
  assert.strictEqual(roll('u-ingen', losen('ingen@example.com', true), members, atk2), null, 'bekräftad adress utan rad');
  assert.strictEqual(roll('u-brygga', losen('brygga@example.com', false), members, Object.assign({ 'u-brygga': { roll: 'medlem' } }, atk2)), null, 'en fast enhets konto med en rad av misstag');
  // En medlem som också har en gammal volontärrad är medlem.
  assert.strictEqual(roll('u-anna', konton['u-anna'], members, atkomst), 'medlem');
  // Tas raden i medlemslistan bort gäller volontärraden.
  assert.strictEqual(roll('u-anna', konton['u-anna'], {}, atkomst), 'volontar');
});

test('systemlarmen: på för medlemmar tills de stänger av, av för volontärer tills de slår på', () => {
  for (const r of ['admin', 'medlem']) {
    assert.strictEqual(farLarm(r, tel()), true, r + ' utan val');
    assert.strictEqual(farLarm(r, tel({ larm: true })), true);
    assert.strictEqual(farLarm(r, tel({ larm: false })), false, r + ' som stängt av');
    assert.strictEqual(farLarm(r, tel({ larm: 'false' })), true, 'bara ett riktigt nej stänger av');
  }
  assert.strictEqual(farLarm('volontar', tel()), false, 'volontär utan val');
  assert.strictEqual(farLarm('volontar', tel({ larm: false })), false);
  assert.strictEqual(farLarm('volontar', tel({ larm: true })), true, 'volontär som slagit på');
  assert.strictEqual(farLarm('volontar', tel({ larm: 'true' })), false, 'bara ett riktigt ja slår på');
  assert.strictEqual(farLarm('volontar', tel({ bem: true })), false, 'bemanningsnotiser är inte larm');
  assert.strictEqual(farLarm(null, tel({ larm: true })), false, 'utan åtkomst hjälper inget val');
});

test('pistmaskinens notis: på för alla roller tills någon själv stänger av den', () => {
  for (const r of ['admin', 'medlem', 'volontar']) {
    assert.strictEqual(farPist(r, tel()), true, r + ' utan val');
    assert.strictEqual(farPist(r, tel({ larm: false, bem: false })), true, r + ': de andra valen räknas inte');
    assert.strictEqual(farPist(r, tel({ pist: false })), false, r + ' som stängt av');
    assert.strictEqual(farPist(r, tel({ pist: true })), true);
  }
  assert.strictEqual(farPist(null, tel({ pist: true })), false, 'utan åtkomst hjälper inget val');
});

test('telefonerna: valet är per telefon, och den utan åtkomst finns inte med', () => {
  const notis = {
    'u-kristian': { mobil: tel({ prov: 123 }), platta: tel({ larm: false }), trasig: { ts: 1 }, tom: null },
    'u-vol': { mobil: tel({ bem: true }), jobb: tel({ larm: true, bem: false }) },
    'u-utanfor': { mobil: tel({ larm: true }) },
    'u-borta': { mobil: tel({ larm: true }) },
    'u-okand': { mobil: tel({ larm: true }) }
  };
  const t = telefoner(notis, konton, members, atkomst);
  assert.deepStrictEqual(t.map(x => [x.uid, x.enhet, x.roll, x.larm]), [
    ['u-kristian', 'mobil', 'admin', true], ['u-kristian', 'platta', 'admin', false],
    ['u-vol', 'mobil', 'volontar', false], ['u-vol', 'jobb', 'volontar', true]
  ]);
  assert.ok(t.every(x => x.pist === true), 'pistmaskinen: på för alla roller när inget är valt');
  assert.strictEqual(t[0].prov, 123, 'provnotisens markering följer med');
  assert.ok(t.every(x => typeof x.token === 'string'));
  assert.deepStrictEqual(telefoner(null, konton, members, atkomst), []);
  assert.deepStrictEqual(telefoner(notis, {}, members, atkomst), [], 'utan konton får ingen något');
});

test('kontona: ett konto som inte finns ger null, alla andra fel avbryter', async () => {
  const finns = {
    a: { email: 'A@example.com', emailVerified: true, providerData: [{ providerId: 'google.com' }, null],
      metadata: { creationTime: 'Mon, 16 Nov 2026 18:00:00 GMT', lastSignInTime: 'Tue, 17 Nov 2026 06:00:00 GMT', lastRefreshTime: 'Tue, 08 Dec 2026 20:00:00 GMT' } },
    b: { providerData: [{ providerId: 'facebook.com' }], metadata: { creationTime: 'Tue, 01 Dec 2026 10:00:00 GMT', lastSignInTime: 'Tue, 01 Dec 2026 10:00:00 GMT', lastRefreshTime: null } }
  };
  const hamta = async uid => { if (finns[uid]) return finns[uid]; const e = new Error('finns inte'); e.code = 'auth/user-not-found'; throw e; };
  const k = await hamtaKonton(['a', 'b', 'c'], hamta);
  assert.deepStrictEqual(k.a, { email: 'A@example.com', emailVerified: true, providers: ['google.com'],
    skapad: Date.UTC(2026, 10, 16, 18), inloggad: Date.UTC(2026, 10, 17, 6), fornyad: Date.UTC(2026, 11, 8, 20) });
  assert.deepStrictEqual(k.b, { email: null, emailVerified: false, providers: ['facebook.com'], skapad: Date.UTC(2026, 11, 1, 10), inloggad: Date.UTC(2026, 11, 1, 10), fornyad: null });
  assert.strictEqual(k.c, null);
  // Google svarar inte: det får aldrig räknas som "kontot finns inte".
  const trasig = async () => { const e = new Error('svarar inte'); e.code = 'auth/internal-error'; throw e; };
  await assert.rejects(hamtaKonton(['a'], trasig), /svarar inte/);
  await assert.rejects(hamtaKonton(['a'], async () => { throw new Error('nätet'); }), /nätet/);
  assert.deepStrictEqual(kontoUr({}), { email: null, emailVerified: false, providers: [], skapad: null, inloggad: null, fornyad: null });
});
