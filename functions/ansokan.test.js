// Prov av notisen om en ansökan: node --test ansokan.test.js
// Databasen och utskicket är atrapper. Det som provas är att varje ansökan
// ger en notis och inte fler, att ingen kan plinga i onödan, och att
// användarens text aldrig blir något annat än text.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { bedomAnsokan, korningAnsokan, ansokanNotis, ren, KO_TID, TAK_DYGN, NAMN_MAX, TEXT_MAX } = require('./ansokan.js');

const MIN = 60000, TIM = 60 * MIN, STEG = 5 * MIN;
const T0 = Date.UTC(2026, 11, 9, 6, 0, 0);
const ans = (x = {}) => Object.assign({ namn: 'Anna Andersson', text: 'Hjälper till i kiosken.', vill: 'volontar', via: 'google.com', ts: T0 }, x);

// Tomma listor och objekt sparas inte i Realtime Database.
function somDatabasen(v) {
  if (v === null || v === undefined) return null;
  if (typeof v !== 'object') return v;
  if (Array.isArray(v)) { const a = v.map(somDatabasen).filter(x => x !== null); return a.length ? a : null; }
  const o = {};
  for (const [k, x] of Object.entries(v)) { const y = somDatabasen(x); if (y !== null) o[k] = y; }
  return Object.keys(o).length ? o : null;
}

/* En låtsasdatabas. fel(steg) säger vad som går snett den körningen:
   'google' (telefonerna får ett tillfälligt fel), 'kastar' (anropet kastar
   fel), 'adminer' (det går inte att avgöra vilka administratörerna är). */
function varld(fel = () => null, adminer = [{ uid: 'u-admin', enhet: 'tel', token: 'x' }]) {
  const db = { ansokan: {}, ansokanlage: null }, framme = [], skrivningar = [];
  let steg = 0, nu = T0;
  const io = {
    las: async () => JSON.parse(JSON.stringify({ ansokan: db.ansokan, lage: db.ansokanlage })),
    skriv: async upd => {
      skrivningar.push({ steg, upd: JSON.parse(JSON.stringify(upd)) });
      db.ansokanlage = db.ansokanlage || {};
      for (const [p, v] of Object.entries(upd)) { assert.match(p, /^ansokanlage\/[a-z]+$/, 'vakten skriver bara sitt eget läge'); db.ansokanlage[p.split('/')[1]] = JSON.parse(JSON.stringify(v)); }
      db.ansokanlage = somDatabasen(db.ansokanlage);
    },
    adminer: async () => { if (fel(steg) === 'adminer') throw new Error('medlemslistan svarar inte'); return adminer; },
    skicka: async (till, notiser) => {
      if (fel(steg) === 'kastar') throw new Error('Google svarar inte');
      if (fel(steg) === 'google') return { framme: false };
      if (till.length) framme.push(...notiser.map(s => ({ steg, titel: s.titel, text: s.text, tag: s.tag, vy: s.vy, till: till.length })));
      return { framme: true };
    }
  };
  return {
    db, framme, skrivningar,
    get nu() { return nu; },
    // Kör var femte minut. Före varje körning får provet ändra databasen.
    async ga(antal, fore = () => {}) {
      for (let i = 0; i < antal; i++, steg++) {
        nu = T0 + steg * STEG; fore(steg, db, nu);
        try { await korningAnsokan(io, nu); } catch (e) { /* körningen avbröts, som i molnet */ }
      }
    }
  };
}

test('en ansökan ger en notis till administratörerna, en gång, som öppnar ansökningarna', async () => {
  const v = varld();
  await v.ga(30, (s, db) => { if (s === 2) db.ansokan['u-anna'] = ans(); });
  assert.deepStrictEqual(v.framme, [{ steg: 2, titel: 'Anna Andersson söker behörighet', text: 'Vill vara med som volontär. ”Hjälper till i kiosken.”', tag: 'ansokan', vy: 'admin', till: 1 }]);
  assert.strictEqual(v.db.ansokanlage.ko, undefined, 'kön är tom efteråt');
  assert.ok(v.db.ansokanlage.sedd['u-anna']);
});

test('ingenting skrivs när ingenting har hänt', async () => {
  const v = varld();
  await v.ga(10);
  assert.deepStrictEqual(v.skrivningar, [], 'tom databas: ingen skrivning alls');
  await v.ga(40, (s, db) => { if (s === 12) db.ansokan['u-anna'] = ans(); });
  assert.deepStrictEqual(v.skrivningar.map(x => x.steg), [12, 12], 'bara när ansökan kom: läget med kön, och kön tömd');
});

test('en ändrad ansökan plingar inte en gång till', async () => {
  const v = varld();
  await v.ga(40, (s, db, nu) => {
    if (s === 1) db.ansokan['u-anna'] = ans();
    if (s === 5) db.ansokan['u-anna'] = ans({ text: 'Rättad text.', ts: nu });
    if (s === 20) db.ansokan['u-anna'] = ans({ vill: 'medlem', ts: nu });
  });
  assert.strictEqual(v.framme.length, 1);
});

test('samma konto ger högst en notis per dygn, också om ansökan tas bort och skrivs på nytt', async () => {
  const v = varld();
  const perDygn = 24 * TIM / STEG;
  await v.ga(perDygn + 30, (s, db, nu) => {
    if (s === 1) db.ansokan['u-anna'] = ans();
    // Avslagen, och söker igen var tionde minut hela dygnet.
    if (s > 1 && s % 2 === 0) delete db.ansokan['u-anna'];
    if (s > 1 && s % 2 === 1) db.ansokan['u-anna'] = ans({ ts: nu });
  });
  assert.deepStrictEqual(v.framme.map(x => x.steg), [1, perDygn + 1], 'en notis första dygnet, och nästa först när dygnet gått');
});

test('den som fått avslag och söker igen dagen efter ger en ny notis', async () => {
  const v = varld();
  const perDygn = 24 * TIM / STEG;
  await v.ga(perDygn + 20, (s, db, nu) => {
    if (s === 1) db.ansokan['u-anna'] = ans();
    if (s === 3) delete db.ansokan['u-anna'];
    if (s === perDygn + 10) db.ansokan['u-anna'] = ans({ ts: nu });
  });
  assert.deepStrictEqual(v.framme.map(x => x.steg), [1, perDygn + 10]);
  // Och läget växer inte: den borttagna ansökan glömdes efter ett dygn.
  assert.strictEqual(v.db.ansokanlage.borta, undefined);
});

test('flera ansökningar samtidigt blir en notis', async () => {
  const v = varld();
  await v.ga(5, (s, db) => { if (s === 1) { db.ansokan['u-anna'] = ans(); db.ansokan['u-bo'] = ans({ namn: 'Bo Ek' }); db.ansokan['u-cia'] = ans({ namn: 'Cia Dal' }); } });
  assert.deepStrictEqual(v.framme.map(x => [x.titel, x.text]), [['3 söker behörighet', 'Anna Andersson, Bo Ek, Cia Dal']]);
});

test('högst ' + TAK_DYGN + ' notiser om ansökningar per dygn, hur många konton som än söker', async () => {
  const v = varld();
  const perDygn = 24 * TIM / STEG;
  await v.ga(perDygn + 5, (s, db) => { if (s < 40) db.ansokan['u-' + s] = ans({ namn: 'Konto ' + s }); if (s === perDygn + 2) db.ansokan['u-sen'] = ans({ namn: 'Sen Sökande' }); });
  assert.strictEqual(v.framme.filter(x => x.steg < 40).length, TAK_DYGN);
  // Ansökningarna över taket står kvar i appen och är antecknade som sedda: de plingar inte i efterhand.
  assert.strictEqual(Object.keys(v.db.ansokanlage.sedd).length, 41);
  assert.deepStrictEqual(v.framme.slice(TAK_DYGN).map(x => x.titel), ['Sen Sökande söker behörighet'], 'nästa dygn plingar det igen');
});

test('namnet och texten är användarens: bara text, kapad, utan styrtecken', () => {
  const elak = String.fromCharCode(0x202e) + '<img src=x onerror=alert(1)>' + String.fromCharCode(0, 10, 13, 9, 0x200b, 0x2028) + 'Kristian   Pettersson';
  const n = ansokanNotis(bedomAnsokan({ u: ans({ namn: elak, text: '<script>alert(1)</script>\n\n' + 'x'.repeat(500) }) }, null, T0).nya);
  for (const s of [n.titel, n.text]) for (const c of s) { const k = c.codePointAt(0); assert.ok(k >= 32 && !(k >= 0x7f && k <= 0x9f) && !(k >= 0x200b && k <= 0x200f) && !(k >= 0x2028 && k <= 0x202e), 'styrtecken U+' + k.toString(16)); }
  // Vinklarna står kvar som de tecken de är: notisen är text, och appen visar aldrig ansökan som HTML.
  assert.ok(n.titel.startsWith('<img src=x onerror=alert(1)> Kristian'));
  assert.ok(Array.from(n.titel).length <= NAMN_MAX + ' söker behörighet'.length, n.titel);
  assert.ok(Array.from(n.text).length <= TEXT_MAX + 40, String(n.text.length));
  assert.strictEqual(ren('  a \n b\t c  ', 20), 'a b c');
  assert.strictEqual(ren('x'.repeat(50), 10), 'x'.repeat(9) + '…');
  assert.strictEqual(ren(42, 10), '');
  assert.strictEqual(ren(null, 10), '');
  // Utan text, och den som söker som medlem.
  assert.deepStrictEqual(ansokanNotis([{ namn: 'Bo Ek', text: '', vill: 'medlem' }]).text, 'Vill vara med i snögruppen.');
});

test('en ansökan utan namn, eller som inte är en ansökan, ger ingenting', () => {
  const r = bedomAnsokan({ a: ans({ namn: '' }), b: ans({ namn: '   ' + String.fromCharCode(0x200b) }), c: 'text', d: null, e: { text: 'utan namn' }, f: ans({ namn: 7 }) }, null, T0);
  assert.deepStrictEqual(r.nya, []);
  assert.strictEqual(r.notis, null);
  assert.deepStrictEqual(r.lage.sedd, {});
});

for (const [vad, namn] of [['google', 'Google svarar med fel'], ['kastar', 'anropet till Google kastar fel'], ['adminer', 'det går inte att avgöra vilka administratörerna är']]) {
  test(namn + ' just när notisen ska ut: den går ut nästa gång i stället', async () => {
    const v = varld(s => s === 2 ? vad : null);
    await v.ga(10, (s, db) => { if (s === 2) db.ansokan['u-anna'] = ans(); });
    assert.deepStrictEqual(v.framme.map(x => [x.steg, x.titel]), [[3, 'Anna Andersson söker behörighet']]);
    assert.strictEqual(v.db.ansokanlage.ko, undefined);
    // Läget och kön sparades i en skrivning, före första försöket.
    const s2 = v.skrivningar.filter(x => x.steg === 2);
    assert.strictEqual(s2.length, 1);
    assert.strictEqual(s2[0].upd['ansokanlage/ko'].length, 1);
    assert.ok(s2[0].upd['ansokanlage/sedd']['u-anna']);
  });
}

test('en notis som inte gått fram på sex timmar släpps: ansökan står ändå kvar i appen', async () => {
  const v = varld(s => s < KO_TID / STEG + 20 ? 'google' : null);
  await v.ga(KO_TID / STEG + 30, (s, db) => { if (s === 1) db.ansokan['u-anna'] = ans(); });
  assert.deepStrictEqual(v.framme, []);
  assert.strictEqual(v.db.ansokanlage.ko, undefined);
});

test('ingen administratör har notiser på: kön töms och fastnar inte', async () => {
  const v = varld(() => null, []);
  await v.ga(5, (s, db) => { if (s === 1) db.ansokan['u-anna'] = ans(); });
  assert.deepStrictEqual(v.framme, []);
  assert.strictEqual(v.db.ansokanlage.ko, undefined);
  assert.ok(v.db.ansokanlage.sedd['u-anna'], 'ansökan är antecknad som sedd');
});

test('läget innehåller inga namn och ingen text, bara id och tider', async () => {
  const v = varld(s => s === 1 ? 'google' : null);
  await v.ga(3, (s, db) => { if (s === 1) db.ansokan['u-anna'] = ans(); });
  const resten = Object.fromEntries(Object.entries(v.skrivningar[0].upd).filter(([p]) => p !== 'ansokanlage/ko'));
  assert.doesNotMatch(JSON.stringify(resten), /Anna|kiosken/);
  // Kön bär notisens text tills den gått fram, och töms sedan.
  assert.match(JSON.stringify(v.skrivningar[0].upd['ansokanlage/ko']), /Anna Andersson söker behörighet/);
  assert.doesNotMatch(JSON.stringify(v.db.ansokanlage), /Anna|kiosken/);
});
