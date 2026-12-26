/* Prov av service workern (app/sw.js) och av inställningarna runt appen
   (firebase.json, bibliotekens kontrollsummor). Körs från repots rot:

     node --test test/sw.test.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const rot = new URL('../', import.meta.url);
const las = namn => fs.readFileSync(new URL(namn, rot), 'utf8');
const BAS = 'https://snow.pettersson.app';

// Service workern med låtsad webbläsare: sparat = det som ligger i cachen.
function laddaSw() {
  const lyssnare = {}, sparat = new Map(), oppnat = [];
  const cache = { put: (k, v) => { sparat.set(typeof k === 'string' ? k : k.url, v); return Promise.resolve(); }, add: () => Promise.resolve() };
  const ctx = {
    URL, Promise, console,
    location: { origin: BAS },
    caches: { open: () => Promise.resolve(cache), match: k => Promise.resolve(sparat.get(typeof k === 'string' ? k : k.url)), keys: () => Promise.resolve([]), delete: () => Promise.resolve() },
    fetch: req => Promise.resolve({ ok: true, url: req.url, clone() { return this; } }),
    self: {
      addEventListener: (n, f) => { lyssnare[n] = f; },
      skipWaiting() { }, registration: { showNotification: () => Promise.resolve() },
      clients: { claim() { }, matchAll: () => Promise.resolve(ctx.fonster), openWindow: u => { oppnat.push(u); return Promise.resolve(); } }
    },
    fonster: []
  };
  vm.createContext(ctx);
  vm.runInContext(las('app/sw.js'), ctx);
  return { ctx, lyssnare, sparat, oppnat };
}
// En sidladdning (navigering) till en adress. Svarar om service workern tog hand om den.
async function navigera(sw, path) {
  let svar = null;
  sw.lyssnare.fetch({ request: { method: 'GET', mode: 'navigate', url: BAS + path }, respondWith: p => { svar = p; } });
  if (svar) await svar;
  await new Promise(r => setImmediate(r));
  return !!svar;
}

test('sw: bara Snökoll själv sparas som startsida', async () => {
  const sw = laddaSw();
  assert.equal(await navigera(sw, '/'), true);
  assert.deepEqual([...sw.sparat.keys()], ['./index.html']);
  await navigera(sw, '/index.html');
  await navigera(sw, '/#larm');
  assert.deepEqual([...sw.sparat.keys()], ['./index.html']);
  assert.equal(sw.sparat.get('./index.html').url, BAS + '/#larm');
});

test('sw: en fil som öppnas direkt i webbläsaren blir inte appens startsida', async () => {
  const sw = laddaSw();
  await navigera(sw, '/');
  const start = sw.sparat.get('./index.html');
  for (const p of ['/manifest.json', '/kanon-192.png', '/sw.js', '/nagot/annat']) {
    assert.equal(await navigera(sw, p), false, p + ' ska gå rakt mot nätet');
  }
  assert.equal(sw.sparat.get('./index.html'), start, 'startsidan är orörd');
  assert.deepEqual([...sw.sparat.keys()], ['./index.html']);
});

test('sw: andra sidor sparas under sitt eget namn', async () => {
  const sw = laddaSw();
  await navigera(sw, '/'); await navigera(sw, '/forslag.html');
  assert.deepEqual([...sw.sparat.keys()].sort(), ['./forslag.html', './index.html']);
});

// Integritetssidan (app/integritet.html) ligger på samma adress som appen.
// Öppnas den från inloggningssidan eller från Meta får den aldrig bli det
// appen startar på utan nät, och den räknas inte som Snökoll när en
// larmnotis letar efter ett öppet fönster.
test('sw: integritetssidan sparas under sitt eget namn, aldrig som appens startsida', async () => {
  const sw = laddaSw();
  await navigera(sw, '/');
  const start = sw.sparat.get('./index.html');
  assert.equal(await navigera(sw, '/integritet.html'), true);
  await navigera(sw, '/integritet.html#radera');
  assert.deepEqual([...sw.sparat.keys()].sort(), ['./index.html', './integritet.html']);
  assert.equal(sw.sparat.get('./index.html'), start, 'startsidan är orörd');
  assert.equal(sw.sparat.get('./integritet.html').url, BAS + '/integritet.html#radera');
  // Villkoren likaså: under sitt eget namn, och startsidan orörd.
  assert.equal(await navigera(sw, '/villkor.html'), true);
  assert.deepEqual([...sw.sparat.keys()].sort(), ['./index.html', './integritet.html', './villkor.html']);
  assert.equal(sw.sparat.get('./index.html'), start, 'startsidan är orörd');
  for (const k of ['./integritet.html', './villkor.html']) sw.sparat.delete(k);
  await navigera(sw, '/integritet.html#radera');
  // Den hör inte till det som hämtas när appen installeras: texten ska alltid komma färsk från nätet när det finns.
  assert.doesNotMatch(las('app/sw.js'), /integritet|villkor/);
  // Bara integritetssidan öppen: en larmnotis öppnar appen, den tar inte det fönstret.
  const fokus = [];
  sw.ctx.fonster = [{ url: BAS + '/integritet.html', focus() { fokus.push(1); return Promise.resolve(); }, postMessage() { } }];
  let klart; sw.lyssnare.notificationclick({ notification: { close() { }, data: { url: './#larm' } }, waitUntil: p => { klart = p; } });
  await klart;
  assert.deepEqual([fokus, sw.oppnat], [[], ['./#larm']]);
});

test('sw: ett tryck på en larmnotis går till Snökoll, inte till en annan sida på samma adress', async () => {
  const klick = async fonster => {
    const sw = laddaSw(), fokus = [], bud = [];
    sw.ctx.fonster = fonster.map(url => ({ url, focus() { fokus.push(url); return Promise.resolve(); }, postMessage: m => bud.push([url, m]) }));
    let klart; sw.lyssnare.notificationclick({ notification: { close() { }, data: { url: './#larm' } }, waitUntil: p => { klart = p; } });
    await klart;
    return { fokus, bud, oppnat: sw.oppnat };
  };
  // Bara en förslagssida är öppen: appen öppnas på larmsidan.
  let r = await klick([BAS + '/pist.html']);
  assert.deepEqual(r.fokus, []);
  assert.deepEqual(r.oppnat, ['./#larm']);
  // Förslagssidan och appen är öppna: appen får fokus och går till larmen.
  r = await klick([BAS + '/forslag.html', BAS + '/']);
  assert.deepEqual(r.fokus, [BAS + '/']);
  assert.deepEqual(JSON.parse(JSON.stringify(r.bud)), [[BAS + '/', { vy: 'alarms' }]]);
  assert.deepEqual(r.oppnat, []);
  // En sida på en annan adress räknas inte.
  r = await klick(['https://exempel.se/']);
  assert.deepEqual(r.oppnat, ['./#larm']);
});


// Notisen om en ansökan (functions/ansokan.js) bär vy = "admin". Den ska leda
// till Admin → Ansökningar; alla andra notiser leder till larmen som förut.
test('sw: en notis om en ansökan leder till Admin, alla andra till larmen', async () => {
  const visa = async data => {
    const sw = laddaSw(), visat = [];
    sw.ctx.self.registration.showNotification = (titel, o) => { visat.push(o); return Promise.resolve(); };
    let klart; sw.lyssnare.push({ data: { json: () => ({ data }) }, waitUntil: p => { klart = p; } });
    await klart;
    return JSON.parse(JSON.stringify(visat[0].data));
  };
  assert.deepEqual(await visa({ titel: 'Exempel Ett söker behörighet', tag: 'ansokan', vy: 'admin' }), { vy: 'admin', url: './#admin' });
  assert.deepEqual(await visa({ titel: 'Kanon 5 står i fel', tag: 'k5', vy: 'larm' }), { vy: 'larm', url: './#larm' });
  // En påminnelse om en stängning utan öppningstid (functions/paminn.js) leder till anslagstavlan.
  assert.deepEqual(await visa({ titel: 'Spåret står som stängt tills vidare', tag: 'oppet-paminn', vy: 'anslag' }), { vy: 'anslag', url: './#anslag' });
  // Att spårningen börjat (functions/pistvakt.js) leder till vyn där man följer maskinen.
  assert.deepEqual(await visa({ titel: 'Nu spåras Sparbanksspåret', tag: 'pist-spar', vy: 'folj' }), { vy: 'folj', url: './#folj' });
  // Utan vy (en äldre funktion), eller med något annat: larmen. Adressen molnet skickar används aldrig.
  assert.deepEqual(await visa({ titel: 'Kanon 5 står i fel', url: 'https://exempel.se/' }), { vy: 'larm', url: './#larm' });
  assert.deepEqual(await visa({ titel: 'x', vy: 'https://exempel.se/', url: 'https://exempel.se/' }), { vy: 'larm', url: './#larm' });

  const klick = async (data, fonster) => {
    const sw = laddaSw(), bud = [];
    sw.ctx.fonster = fonster.map(url => ({ url, focus: () => Promise.resolve(), postMessage: m => bud.push(m) }));
    let klart; sw.lyssnare.notificationclick({ notification: { close() { }, data }, waitUntil: p => { klart = p; } });
    await klart;
    return { bud: JSON.parse(JSON.stringify(bud)), oppnat: sw.oppnat };
  };
  // Appen stängd: den öppnas på #admin. Appen öppen: den får veta vilken vy.
  assert.deepEqual(await klick({ vy: 'admin', url: './#admin' }, []), { bud: [], oppnat: ['./#admin'] });
  assert.deepEqual(await klick({ vy: 'admin', url: './#admin' }, [BAS + '/']), { bud: [{ vy: 'admin' }], oppnat: [] });
  assert.deepEqual(await klick({ vy: 'larm', url: './#larm' }, [BAS + '/']), { bud: [{ vy: 'alarms' }], oppnat: [] });
  assert.deepEqual(await klick({ vy: 'anslag', url: './#anslag' }, []), { bud: [], oppnat: ['./#anslag'] });
  assert.deepEqual(await klick({ vy: 'anslag', url: './#anslag' }, [BAS + '/']), { bud: [{ vy: 'anslag' }], oppnat: [] });
  assert.deepEqual(await klick({ vy: 'folj', url: './#folj' }, []), { bud: [], oppnat: ['./#folj'] });
  assert.deepEqual(await klick({ vy: 'folj', url: './#folj' }, [BAS + '/']), { bud: [{ vy: 'folj' }], oppnat: [] });
  assert.deepEqual(await klick({ vy: 'pist', url: './#pist' }, []), { bud: [], oppnat: ['./#larm'] }, 'bara de fyra kända vyerna');
  // Adressen väljs ur vy, aldrig ur det notisen bär med sig.
  assert.deepEqual(await klick({ vy: 'admin', url: 'https://exempel.se/' }, []), { bud: [], oppnat: ['./#admin'] });
  assert.deepEqual(await klick({ url: 'https://exempel.se/' }, []), { bud: [], oppnat: ['./#larm'] });
  assert.deepEqual(await klick(undefined, []), { bud: [], oppnat: ['./#larm'] });
  // En ny utgåva av service workern: versionen är höjd, så att telefonerna byter.
  assert.match(las('app/sw.js'), /const VERSION = "snokoll-v10";/);
  // Appen tar emot budet: Admin för en administratör (go gör om det till startmenyn för andra).
  assert.match(las('app/index.html'), /if\(vy==='alarms'\)go\('alarms'\); else if\(vy==='admin'\)go\('ansok'\); else if\(vy==='anslag'\)go\('anslag'\); else if\(vy==='folj'\)go\('folj'\);/);
});
test('sw: barmarken hämtas från nätet först, och den sparade kopian används bara utan nät', async () => {
  const sw = laddaSw();
  const hamta = async () => {
    let svar = null;
    sw.lyssnare.fetch({ request: { method: 'GET', mode: 'cors', url: BAS + '/barmark.json' }, respondWith: p => { svar = p; } });
    const r = await svar; await new Promise(r => setImmediate(r)); return r;
  };
  const utgava = n => req => Promise.resolve({ ok: true, url: req.url, utgava: n, clone() { return this; } });
  sw.ctx.fetch = utgava(1);
  assert.equal((await hamta()).utgava, 1);
  sw.ctx.fetch = utgava(2);
  assert.equal((await hamta()).utgava, 2, 'en ny utgåva kommer fram direkt, inte den sparade');
  sw.ctx.fetch = () => Promise.reject(new Error('inget nät'));
  assert.equal((await hamta()).utgava, 2, 'utan nät används den senast sparade, så att djupet går att räkna vid spåret');
  // Den följer med när appen installeras, och servern låter inte webbläsaren spara en gammal.
  assert.match(las('app/sw.js'), /"\.\/barmark\.json"/);
  const H = JSON.parse(las('firebase.json')).hosting.headers;
  assert.ok(H.some(h => /barmark\.json/.test(h.source) && h.headers.some(x => x.key === 'Cache-Control' && x.value === 'no-cache')));
});

test('S4: sidorna får säkerhetshuvuden, och startsidan sparas inte i webbläsaren', () => {
  const H = JSON.parse(las('firebase.json')).hosting.headers;
  const for_ = source => Object.fromEntries(H.filter(h => h.source === source).flatMap(h => h.headers.map(x => [x.key, x.value])));
  assert.equal(for_('**')['X-Content-Type-Options'], 'nosniff');
  assert.equal(for_('**')['Referrer-Policy'], 'strict-origin-when-cross-origin');
  for (const s of ['/', '**/*.html']) {
    // SAMEORIGIN, inte DENY: inloggningen använder en ram på samma adress.
    assert.equal(for_(s)['X-Frame-Options'], 'SAMEORIGIN', s);
    // Annars startar den installerade appen på gammal kod (CLAUDE.md, 26 november).
    assert.equal(for_(s)['Cache-Control'], 'no-cache', s);
  }
  // Firebases egna sidor för inloggningen (/__/auth/…) får inte träffas av ramspärren.
  assert.ok(!H.some(h => h.source === '**' && h.headers.some(x => x.key === 'X-Frame-Options')));
});

test('S4: bibliotek från CDN har kontrollsumma', () => {
  const html = las('app/index.html');
  const taggar = [...html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="https:\/\/cdnjs\.cloudflare\.com[^"]*"[^>]*>/g)].map(m => m[0]);
  assert.equal(taggar.length, 3);
  for (const t of taggar) {
    assert.match(t, /integrity="sha512-[A-Za-z0-9+/]{86}=="/, t);
    assert.match(t, /crossorigin="anonymous"/, t);
    assert.match(t, /\/\d+\.\d+\.\d+\//, 'versionen är låst: ' + t);
  }
});

test('S4: kartbiblioteket för 3D-vyn hämtas med kontrollsumma, samma filer som den publika sidan har hos sig', async () => {
  const html = las('app/index.html');
  const m = /const SNO3D_LIB=(\{[\s\S]*?\}\});/.exec(html);
  assert.ok(m, 'SNO3D_LIB finns');
  const L = vm.runInNewContext('(' + m[1] + ')');
  const { createHash } = await import('node:crypto');
  const sum = f => 'sha512-' + createHash('sha512').update(fs.readFileSync(new URL(f, rot))).digest('base64');
  for (const [typ, fil] of [['js', 'publik/maplibre-gl-4.7.1.min.js'], ['css', 'publik/maplibre-gl-4.7.1.min.css']]) {
    assert.match(L[typ].src, /^https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/maplibre-gl\/4\.7\.1\/maplibre-gl\.min\.(js|css)$/);
    assert.equal(L[typ].integrity, sum(fil), typ);
  }
  // Det laddas bara när vyn öppnas, med kontrollsumman och utan att skicka varifrån.
  assert.match(html, /e\.crossOrigin='anonymous';e\.referrerPolicy='no-referrer';return Object\.assign\(e,a\);/);
  assert.match(html, /tagg\('script',\{src:SNO3D_LIB\.js\.src,integrity:SNO3D_LIB\.js\.integrity\}\)/);
  assert.match(html, /tagg\('link',\{rel:'stylesheet',href:SNO3D_LIB\.css\.src,integrity:SNO3D_LIB\.css\.integrity\}\)/);
  assert.doesNotMatch(html, /<script[^>]*maplibre/);
});

test('reglerna är giltig JSON och stängda i roten', () => {
  const r = JSON.parse(las('firebase/database.rules.json')).rules;
  assert.equal(r['.read'], false);
  assert.equal(r['.write'], false);
});

/* ---------- S3: förslagen ligger inte på den skarpa adressen ---------- */

test('S3: under app/ ligger bara Snökoll', () => {
  const filer = fs.readdirSync(new URL('app/', rot)).sort();
  // barmark.json är inmätt mark och får ligga öppet (Kristian, 29 november). Inga mätvärden från driften.
  // integritet.html är texten om personuppgifter, öppen med flit (Meta kräver det för Facebook-inloggningen).
  // villkor.html är användarvillkoren, öppna av samma skäl (13 december).
  assert.deepEqual(filer, ['barmark.json', 'index.html', 'integritet.html', 'kanon-192.png', 'kanon-512.png', 'kanon-apple.png', 'kanon-maskable-512.png', 'manifest.json', 'sw.js', 'villkor.html']);
  assert.equal(JSON.parse(las('firebase.json')).hosting.public, 'app');
  assert.equal(JSON.parse(las('firebase.forslag.json')).hosting.public, 'forslag');
});

/* ---------- integritetssidan ---------- */

test('integritetssidan och villkoren är öppna, fristående och utan skript', () => {
 for (const fil of ['app/integritet.html', 'app/villkor.html']) {
  const html = las(fil);
  // Inget som körs: inga skript, inga händelser i taggarna, inga ramar, inga formulär.
  assert.doesNotMatch(html, /<script|<iframe|<form|<object|<embed|javascript:/i);
  assert.doesNotMatch(html, /<[^>]+\son[a-z]+\s*=/i, 'ingen kod i taggarna');
  // Inget hämtas från andra adresser när sidan öppnas: ingen annan får veta att någon läser den.
  for (const m of html.matchAll(/<(?:link|img|source|video|audio)\b[^>]*\b(?:href|src)="([^"]+)"/gi)) assert.match(m[1], /^\.\//, 'hämtas från en annan adress: ' + m[1]);
  assert.doesNotMatch(html, /@import|url\(/i, 'formatmallen hämtar inget');
  // Den är inte appen: inget manifest, ingen service worker, så den går inte att installera i appens ställe.
  assert.doesNotMatch(html, /rel="manifest"|serviceWorker/);
  // Det sidan länkar till hos sig själv finns.
  for (const l of html.matchAll(/(?:href|src)="\.\/([\w.-]+)"/g)) assert.ok(fs.existsSync(new URL('app/' + l[1], rot)), 'sidan länkar till ' + l[1]);
  // Servern ger den samma huvuden som appens sida: aldrig en gammal text ur webbläsarens minne.
  const H = JSON.parse(las('firebase.json')).hosting;
  assert.ok(H.headers.some(h => h.source === '**/*.html' && h.headers.some(x => x.key === 'Cache-Control' && x.value === 'no-cache')));
  // Det enda som leds någon annanstans är besöksräkningens adress, som inte är en sida.
  assert.deepEqual(H.rewrites, [{ source: '/api/hej', function: { functionId: 'besok', region: 'europe-west1' } }], 'inget i firebase.json leder integritetssidan någon annanstans');
  assert.ok(!(H.redirects || []).length);
 }
});

// Meta vill ha en adress till användarvillkor för Facebook-inloggningen (13 december).
test('villkoren säger det som gäller, och adressen som står hos Meta finns', () => {
  const html = las('app/villkor.html');
  assert.match(html, /<html lang="sv">/);
  assert.match(html, /<h1>Villkor för Snökoll<\/h1>/);
  assert.match(html, /<h2>Användarvillkor<\/h2>/);
  assert.match(las('docs/meta-app-facebook.md'), /https:\/\/snow\.pettersson\.app\/villkor\.html/);
  // Det som är bestämt: appen styr ingenting, en administratör släpper in, och gammal data kan förekomma.
  assert.match(html, /Appen kan inte starta, stoppa eller ställa in något i anläggningen\./);
  assert.match(html, /En administratör i snögruppen avgör vem som släpps in/);
  assert.match(html, /kan vara gamla eller fel/);
  // Inloggningen (Kristian, 13 december): Google, eller e-post och lösenord. Facebook är inte påslaget och ska inte utlovas.
  assert.match(html, /Du loggar in med ditt Google-konto, eller med e-post och lösenord, och söker behörighet\./);
  assert.match(html, /välj ett lösenord som du inte använder någon annanstans/);
  assert.doesNotMatch(html.replace(/<!--[\s\S]*?-->/g, ''), /Facebook/);
  // Personuppgifterna står på integritetssidan, och borttagningen på ankaret som står hos Meta.
  assert.match(html, /href="\.\/integritet\.html#radera"/);
  assert.match(html, /href="\.\/integritet\.html"/);
  // De två sidorna leder till varandra, och inloggningssidan till båda.
  assert.match(las('app/integritet.html'), /<a href="\.\/villkor\.html">Villkor<\/a>/);
  assert.match(las('app/index.html'), /<a href="integritet\.html">Om dina uppgifter<\/a> · <a href="villkor\.html">Villkor<\/a>/);
  // Ansvarig och kontakt, och inga andra adresser eller namn: sidan går att läsa utan inloggning.
  assert.match(html, /Lidköpings Vintersportklubb, snögruppen/);
  assert.deepEqual([...new Set(html.match(/[\w.+-]+@[\w-]+\.[\w.]+/g))], ['info@pettersson.app']);
  assert.doesNotMatch(html, /kalibrer/i);
  // Texten lovar inget om hur ändringar meddelas eller om svarstider: bara det som görs.
  assert.doesNotMatch(html, /meddela|inom \d+ dagar/i);
});

test('integritetssidan har de två delarna, och adresserna som står hos Meta', () => {
  const html = las('app/integritet.html');
  assert.match(html, /<html lang="sv">/);
  assert.match(html, /<h1>Så hanterar Snökoll dina uppgifter<\/h1>/);
  // https://snow.pettersson.app/integritet.html#radera står hos Meta: ankaret får inte byta namn.
  assert.equal([...html.matchAll(/\sid="radera"/g)].length, 1);
  assert.match(html, /<section class="kort" id="radera">\s*<h2>Ta bort dina uppgifter<\/h2>/);
  assert.match(html, /href="#radera"/);
  assert.match(las('docs/meta-app-facebook.md'), /https:\/\/snow\.pettersson\.app\/integritet\.html#radera/);
  // Ansvarig, kontakt och vart man klagar.
  assert.match(html, /Lidköpings Vintersportklubb, snögruppen/);
  assert.match(html, /href="mailto:info@pettersson\.app"/);
  assert.match(html, /Integritetsskyddsmyndigheten/);
  // Det som är bestämt (Kristian, 8 december): numret är frivilligt och bara det egna, och tolv månader.
  // Sedan 14 december vill snögruppen gärna ha det (bemanningen), men det är fortfarande inget krav,
  // och det syns fortfarande bara för personen själv och administratörerna.
  for (const ord of [/Mobilnummer, om du vill/, /Snögruppen vill gärna ha det, för att kunna nå dig om ett pass, men det är inget krav\./, /bara ditt eget nummer/, /Appen fungerar lika bra utan\./, /tolv månader/, /Belgien/]) assert.match(html, ord);
  assert.match(html, /<li>Mobilnumret ser bara du och administratörerna\.<\/li>/);
  assert.match(html, /<dt>Mobilnumret<\/dt>\s*<dd>Du själv och administratörerna\. Det visas aldrig för andra och står aldrig i en notis\.<\/dd>/);
  assert.match(html, /För att kunna nå dig om ett pass, under snötillverkning eller ett arrangemang: om någon saknas, om planerna ändras eller om något händer\./);
  // E-post och lösenord (Kristian, 13 december): texten säger vad som sparas, var lösenordet ligger och vilka mejl som skickas.
  assert.match(html, /Skapar du ett konto med e-post och lösenord är det namnet och adressen du själv skriver\./);
  assert.match(html, /Ditt lösenord får Snökoll aldrig: det ligger hos Google, som sköter inloggningen, och ingen i snögruppen kan se det\./);
  assert.match(html, /om din e-postadress är bekräftad/);
  assert.match(html, /ett mejl för att bekräfta adressen, och ett när du ber om nytt lösenord\. Inga andra mejl skickas\./);
  assert.match(html, /aldrig bekräftat adressen finns <b>Ta bort mitt konto<\/b> på sidan som ber dig bekräfta den/);
  // Facebook-inloggningen är inte påslagen: texten får inte säga att man loggar in med Facebook.
  assert.doesNotMatch(html.replace(/<!--[\s\S]*?-->/g, ''), /logga[rt]? (du )?in med Facebook|Google eller Facebook|Meta/);
  // Inga andra adresser än klubbens kontaktadress: sidan går att läsa utan inloggning.
  assert.deepEqual([...new Set(html.match(/[\w.+-]+@[\w-]+\.[\w.]+/g))], ['info@pettersson.app']);
  // Säg "mätning", inte "kalibrering", i det som syns (CLAUDE.md).
  assert.doesNotMatch(html, /kalibrer/i);
});

// Förhandslänken utan /forslag.html gav "Page Not Found" (8 december):
// forslag/ har ingen index.html. Roten ska leda till startsidan, och
// tillfälligt (302), så att webbläsarna inte minns den för alltid.
test('förhandslänkens rot leder till startsidan för förslagen', () => {
  const h = JSON.parse(las('firebase.forslag.json')).hosting;
  const r = (h.redirects || []).find(x => x.source === '/');
  assert.ok(r, 'ingen omdirigering från /');
  assert.equal(r.destination, '/forslag.html');
  assert.equal(r.type, 302);
  assert.ok(fs.existsSync(new URL('forslag/forslag.html', rot)));
});

test('S3: förslagen går inte att förväxla med Snökoll', () => {
  for (const m of ['forslag/pist-manifest.json', 'forslag/pist-mobil-manifest.json']) {
    const j = JSON.parse(las(m));
    assert.doesNotMatch(j.name + j.short_name, /Snökoll/, m);
    assert.match(j.name, /prototyp, påhittad data/, m);
    for (const i of j.icons) assert.ok(fs.existsSync(new URL('forslag/' + i.src.replace('./', ''), rot)), i.src);
  }
  for (const sida of ['pist.html', 'pist-mobil.html', 'planering.html', 'forslag.html', 'bemanning.html', 'oppettider.html']) {
    const html = las('forslag/' + sida);
    assert.doesNotMatch(html, /serviceWorker\.register/, sida);
    for (const l of html.matchAll(/href="\.\/([\w-]+\.(?:html|json|png))"/g)) assert.ok(fs.existsSync(new URL('forslag/' + l[1], rot)), sida + ' länkar till ' + l[1]);
  }
});

test('S3: märket "påhittad data" göms inte på smala skärmar', () => {
  const html = las('forslag/pist.html');
  assert.match(html, /id="provband">Prototyp · påhittad data</);
  assert.doesNotMatch(html, /#provband\{display:none\}/);
});

test('S3: förslagens sw.js tar bara bort den gamla service workern', () => {
  const kod = las('forslag/sw.js');
  assert.match(kod, /registration\.unregister\(\)/);
  assert.doesNotMatch(kod, /addEventListener\("(fetch|push)"/);
});

/* ---------- förslag 8, bemanningen (13 december) ---------- */

// Skissen är en bild av en funktion, inte funktionen: den får inte spara,
// skicka eller hämta något, och den ligger öppet på förhandslänken.
test('förslag 8: bemanningen är en skiss som varken sparar, skickar eller hämtar något', () => {
  const html = las('forslag/bemanning.html');
  assert.match(las('forslag/forslag.html'), /href="\.\/bemanning\.html"/, 'startsidan länkar inte till förslaget');
  assert.match(html, /id="provband">Prototyp · påhittad data</);
  assert.doesNotMatch(html, /#provband\{[^}]*display:none/);
  assert.match(html, /<meta name="robots" content="noindex">/);
  // Inga beroenden: ingenting hämtas utifrån, varken skript, stilar eller typsnitt.
  assert.doesNotMatch(html, /https?:\/\//);
  assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+stylesheet|@import/);
  const skript = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  assert.doesNotMatch(skript, /fetch\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|indexedDB|firebase|serviceWorker|document\.cookie/i);
  // Båda delarna finns, och beskrivningen går att öppna från sidan och med #om.
  assert.match(html, /data-roll="medlem"[^>]*>Så ser en medlem det</);
  assert.match(html, /data-roll="admin"[^>]*>Så ser admin det</);
  assert.match(html, /data-a="om"[^>]*>.*Om förslaget</);
  assert.match(skript, /location\.hash === '#om'/);
});

// Den första skissen hade schemat ur Facebook-gruppen, med riktiga personer
// som "Förnamn X". Sidan ligger öppet, så alla namn ska vara påhittade: för-
// och efternamn, med ett efternamn ur listan här. Ett nytt namn som inte står
// i listan fäller provet, och det är meningen: lägg aldrig in ett riktigt.
test('förslag 8: alla namn i skissen är påhittade', () => {
  const skript = las('forslag/bemanning.html').match(/<script>([\s\S]*?)<\/script>/)[1];
  const PAHITTADE = ['Frost', 'Snöberg', 'Kallvik', 'Rimfors', 'Isdal', 'Skare', 'Drivberg', 'Nysnö', 'Flinga', 'Istapp', 'Vinterlund', 'Kramsnö', 'Puder', 'Tjäle', 'Skarsnö', 'Rimfrost', 'Snödal'];
  const namn = new Set();
  for (const m of skript.matchAll(/pass\(d\([^)]*\), \d+, \[([^\]]*)\]/g)) for (const n of m[1].matchAll(/'([^']*)'/g)) namn.add(n[1]);
  for (const m of skript.matchAll(/\b(?:n|vem): '([^']*)'/g)) namn.add(m[1]);
  for (const m of skript.matchAll(/const (?:JAG|ADMIN) = '([^']*)'/g)) namn.add(m[1]);
  assert.ok(namn.size >= 15, 'hittade bara ' + namn.size + ' namn: provet läser inte schemat längre');
  for (const n of namn) {
    const [fornamn, efternamn, ...mer] = n.split(' ');
    assert.ok(fornamn && !mer.length && PAHITTADE.includes(efternamn), '"' + n + '" är inte ett av de påhittade namnen');
  }
  // Facebook-listans form, förnamn och en ensam bokstav, får inte finnas kvar någonstans i skriptet.
  assert.doesNotMatch(skript, /'[A-ZÅÄÖ][a-zåäöé]+(?: [A-ZÅÄÖ]){1,2}'/);
});

// Beskrivningen står på två ställen: i docs/ och bakom "Om förslaget" i
// skissen. Rubrikerna ska vara desamma, i samma ordning. Sista avsnittet i
// dokumentet är för den som ändrar skissen och står bara där.
test('förslag 8: beskrivningen i skissen har samma avsnitt som docs/forslag-bemanning.md', () => {
  const html = las('forslag/bemanning.html'), md = las('docs/forslag-bemanning.md');
  const iSkissen = [...html.matchAll(/<summary>([^<]+)<\/summary>/g)].map(m => m[1]);
  const iDok = [...md.matchAll(/^## (.+?)\r?$/gm)].map(m => m[1]);
  assert.equal(iDok.pop(), 'För den som ändrar skissen');
  assert.deepEqual(iSkissen, iDok);
  assert.ok(iSkissen.includes('Begränsningar i skissen') && iSkissen.includes('Inte bestämt än'));
  // Beslutet om loggen står på båda ställena, och inga sökvägar utanför repot.
  for (const [var_, text] of [['skissen', html], ['dokumentet', md]]) {
    assert.match(text.replace(/\s+/g, ' '), /Loggen är en per arbetsperiod(<\/b>|\*\*), inte en per pass \(Kristian, 12 december 2026\)/, var_);
    assert.doesNotMatch(text, /snowgun-forecast|matdata|[A-Z]:\\/, var_);
  }
});

/* ---------- förslag 9, öppettider och stängningar (13 december) ---------- */

// Som förslag 8: en bild av en funktion, inte funktionen. Den får inte spara,
// skicka eller hämta något, och den ligger öppet på förhandslänken.
test('förslag 9: öppettiderna är en skiss som varken sparar, skickar eller hämtar något', () => {
  const html = las('forslag/oppettider.html');
  assert.match(las('forslag/forslag.html'), /href="\.\/oppettider\.html"/, 'startsidan länkar inte till förslaget');
  assert.match(html, /id="provband">Prototyp · påhittad data</);
  assert.doesNotMatch(html, /#provband\{[^}]*display:none/);
  assert.match(html, /<meta name="robots" content="noindex">/);
  assert.doesNotMatch(html, /https?:\/\//);
  assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+stylesheet|@import/);
  const skript = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  assert.doesNotMatch(skript, /fetch\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|indexedDB|firebase|serviceWorker|document\.cookie/i);
  // Inga inbyggda frågerutor: Öppna nu och Ta bort går med två tryck.
  assert.doesNotMatch(skript, /\b(alert|confirm|prompt)\(/);
  assert.match(skript, /function tvaTryck\(/);
  // Båda delarna finns, och beskrivningen går att öppna från sidan och med #om.
  assert.match(html, /data-roll="admin"[^>]*>Så ser admin det</);
  assert.match(html, /data-roll="gast"[^>]*>Så ser en gäst det</);
  assert.match(html, /data-a="om"[^>]*>.*Om förslaget</);
  assert.match(skript, /location\.hash === '#om'/);
  // Exemplet: stängt lördag 20:00 till tisdag 06:00 för snöproduktion, och 06–22 som ordinarie tider.
  assert.match(skript, /orsak: 'sno',\s+fran: d\(12, 20\), till: d\(15, 6\)/);
  assert.match(skript, /let ORD = \{ fran: 6 \* 60, till: 22 \* 60 \}/);
  // Hela spåret eller delar av det (Kristian, 13 december): exemplet har ett evenemang där delar är stängda,
  // rutan har valet, och pistning och säsongens slut gäller alltid hela spåret.
  assert.match(skript, /orsak: 'even', fran: d\(19, 10\), till: d\(19, 14\), omf: 'delar'/);
  assert.match(skript, /data-a="omf" data-v="hela"[^>]*>Hela spåret<\/button><button data-a="omf" data-v="delar"[^>]*>Delar av spåret</);
  assert.equal(skript.match(/baraHela: true/g).length, 2);
  assert.match(skript, /sasong: +\{[^}]*baraHela: true/);
  // En notis när spåret stängs, inte när stängningen läggs in (Kristian, 13 december).
  assert.match(skript, /k\.fran > nu \? ' Notisen till gästerna går när stängningen börjar \(exempel\)\.'/);
  assert.doesNotMatch(skript, /och en till när stängningen börjar/);
  assert.match(skript, /pist: +\{[^}]*baraHela: true/);
  assert.match(skript, /ORSAKER\[f\.orsak\]\.baraHela \? 'hela' : f\.omf/);
  for (const o of ['Snöproduktion', 'Snöbrist', 'Evenemang', 'Pistning', 'Annat', 'Säsongen är slut']) assert.match(skript, new RegExp("namn: '" + o + "'"), o);
});

// Räkningen i skissen, körd utan webbläsare: gästens rad i de lägen
// beskrivningen lovar. Skriptet ritar sidan sist; här stoppas det före.
test('förslag 9: raden på Spårkartan i exemplets lägen', () => {
  const skript = las('forslag/oppettider.html').match(/<script>([\s\S]*?)<\/script>/)[1];
  const kod = skript.slice(0, skript.indexOf('/* ---------- Läge i skissen'));
  assert.ok(kod.length > 2000 && kod.length < skript.length, 'provet hittar inte räkningen i skissen');
  // Skissens klocka ställs till tiden som provas, som när man trycker på knapparna överst.
  const s = vm.runInNewContext(kod + '\n;({ rad: (dag, tim, min) => { nu = d(dag, tim, min); const st = status(nu); return [st.klass, st.rubrik, st.text]; },' +
    ' egen: (dag, tim) => { nu = d(dag, tim); return status(nu).rad; }, men: (x, dag, tim) => { nu = d(dag, tim); return mening(x, nu); },' +
    ' stang: x => { STANG.push(x); }, ord: (a, b) => { ORD = { fran: a, till: b }; }, text: (i, dag, tim) => { nu = d(dag, tim); return mening(STANG[i], nu); }, d })', {});
  const lika = (a, b) => assert.deepEqual(Array.from(a), b);
  lika(s.rad(12, 14), ['snart', 'Stänger 20 i kväll – snöproduktion', 'Öppnar igen tisdag 06:00.']);
  lika(s.rad(12, 19, 15), ['snart', 'Stänger 20 i kväll – snöproduktion', '45 minuter kvar. Öppnar igen tisdag 06:00.']);
  lika(s.rad(12, 21), ['stangt', 'Stängt – öppnar tisdag 06', 'Snöproduktion pågår.']);
  lika(s.rad(13, 12), ['stangt', 'Stängt – öppnar tisdag 06', 'Snöproduktion pågår.']);
  lika(s.rad(14, 12), ['stangt', 'Stängt – öppnar i morgon 06', 'Snöproduktion pågår.']);
  lika(s.rad(15, 5), ['stangt', 'Stängt – öppnar 06', 'Snöproduktion pågår.']);
  // Öppet igen, med förvarningen om lördagens evenemang, där delar av spåret är stängda.
  const forvarning = 'Delar av spåret stängda för ett evenemang från lördag 10:00. Hela spåret öppet igen lördag 14:00.';
  lika(s.rad(15, 6, 30), ['oppet', 'Öppet till 22', forvarning]);
  lika(s.rad(15, 23), ['natt', 'Stängt för natten – öppnar 06', forvarning]);
  // Delar av spåret stängda: spåret står som öppet, aldrig som stängt eller "stänger snart",
  // och raden säger inte vilka delar. Den egna raden följer med.
  lika(s.rad(19, 9), ['oppet', 'Öppet till 22', forvarning]);
  lika(s.rad(19, 11), ['delvis', 'Delvis öppet till 22', 'Delar av spåret stängda för ett evenemang. Hela spåret öppet igen lördag 14:00.']);
  assert.equal(s.egen(19, 11), 'Följ skyltarna vid starten.');
  lika(s.rad(19, 14), ['oppet', 'Öppet till 22', '']);
  // Också över natten, och för snöproduktion: natten är stängd som vanligt, med raden om delarna under.
  s.stang({ id: 89, orsak: 'sno', omf: 'delar', fran: s.d(15, 12), till: s.d(16, 12), rad: '', notis: true });
  const delar = 'Delar av spåret stängda för snöproduktion. Hela spåret öppet igen onsdag 12:00.';
  lika(s.rad(15, 13), ['delvis', 'Delvis öppet till 22', delar]);
  lika(s.rad(15, 23), ['natt', 'Stängt för natten – öppnar 06', delar]);
  lika(s.rad(16, 5), ['natt', 'Stängt för natten – öppnar 06', delar]);
  // Utan sluttid lovar texten ingen tid.
  assert.equal(s.men({ orsak: 'brist', omf: 'delar', fran: s.d(16, 13), till: null }, 16, 14), 'Delar av spåret stängda på grund av snöbrist. Vi säger till här när hela spåret är öppet igen.');
  // Förvarningen dagarna innan är appens egen text.
  lika(s.rad(11, 12), ['oppet', 'Öppet till 22', 'Stängt för snöproduktion från lördag 20:00. Öppnar tisdag 06:00.']);
  assert.equal(s.text(1, 12, 21), 'Stängt för snöproduktion. Öppnar tisdag 06:00.');
  // Säsongen är slut (förslaget, inritat 13 december): ingen öppningstid, och raden lovar ingen.
  s.stang({ id: 87, orsak: 'sasong', omf: 'hela', fran: s.d(24, 20), till: null, rad: '', notis: true });
  lika(s.rad(23, 12), ['oppet', 'Öppet till 22', 'Säsongen slutar torsdag 20:00.']);
  lika(s.rad(24, 19, 30), ['snart', 'Stänger 20 i kväll – säsongen är slut', '30 minuter kvar. Det är säsongens sista dag.']);
  lika(s.rad(24, 21), ['sasong', 'Stängt för säsongen', 'Vi säger till här när spåret öppnar igen.']);
  lika(s.rad(26, 3), ['sasong', 'Stängt för säsongen', 'Vi säger till här när spåret öppnar igen.']);
  assert.equal(s.men({ orsak: 'sasong', fran: s.d(24, 20), till: null }, 25, 12), 'Säsongen är slut.');
  // En stängning som slutar mitt i natten: spåret öppnar vid nästa ordinarie öppning.
  s.stang({ id: 90, orsak: 'even', fran: s.d(17, 9), till: s.d(18, 3), rad: '', notis: true });
  lika(s.rad(17, 12), ['stangt', 'Stängt – öppnar i morgon 06', 'Ett evenemang pågår.']);
  // Utan öppningstid står det tills vidare, och raden lovar ingen tid.
  s.stang({ id: 91, orsak: 'brist', fran: s.d(20, 8), till: null, rad: '', notis: true });
  lika(s.rad(22, 12), ['stangt', 'Stängt tills vidare', 'Det är för lite snö i spåret. Vi säger till här när spåret öppnar igen.']);
  // Säsongens slut går före en annan stängning som pågår.
  lika(s.rad(25, 12), ['sasong', 'Stängt för säsongen', 'Vi säger till här när spåret öppnar igen.']);
  lika(s.rad(20, 6, 30), ['snart', 'Stänger 08 i dag – snöbrist', 'Det är inte bestämt när spåret öppnar igen.']);
  // Ändrade ordinarie tider slår igenom i raden.
  s.ord(7 * 60, 21 * 60 + 30);
  lika(s.rad(16, 12), ['oppet', 'Öppet till 21:30', 'Stängt för ett evenemang från torsdag 09:00. Öppnar fredag 07:00.']);
});

// Beskrivningen står på två ställen: i docs/ och bakom "Om förslaget" i
// skissen. Rubrikerna ska vara desamma, i samma ordning. Sista avsnittet i
// dokumentet är för den som ändrar skissen och står bara där.
test('förslag 9: beskrivningen i skissen har samma avsnitt som docs/forslag-oppettider.md', () => {
  const html = las('forslag/oppettider.html'), md = las('docs/forslag-oppettider.md');
  const iSkissen = [...html.matchAll(/<summary>([^<]+)<\/summary>/g)].map(m => m[1]);
  const iDok = [...md.matchAll(/^## (.+?)\r?$/gm)].map(m => m[1]);
  assert.equal(iDok.pop(), 'För den som ändrar skissen');
  assert.deepEqual(iSkissen, iDok);
  for (const r of ['Så fungerar det i dag', 'Begränsningar i skissen', 'Inte bestämt än', 'Om förslaget antas']) assert.ok(iSkissen.includes(r), r);
  // Kristians svar 13 december står som beslut på båda ställena, och inte längre som frågor.
  for (const [var_, text] of [['skissen', html], ['dokumentet', md]]) {
    const t = text.replace(/\s+/g, ' ');
    assert.match(t, /(<b>|\*\*)En stängning gäller hela spåret eller delar av det(<\/b>|\*\*)/, var_);
    assert.match(t, /(<b>|\*\*)Evenemang har båda fallen(<\/b>|\*\*)/, var_);
    assert.match(t, /(<b>|\*\*)Pistning gäller hela spåret(<\/b>|\*\*)/, var_);
    assert.doesNotMatch(t, /Hela spåret eller en del\?|öppet med en varning\?|en upplysning om att pistmaskinen är i spåret\?/, var_);
    // Orden "Delvis öppet till 22" är också beslutade (Kristian, 13 december).
    assert.match(t, /(<b>|\*\*)Är delar stängda står det "Delvis öppet till 22"(<\/b>|\*\*)/, var_);
    assert.doesNotMatch(t, /Hur ska delvis stängt se ut\?/, var_);
    // Likaså att valet finns för alla anledningar utom pistning.
    assert.match(t, /(<b>|\*\*)Valet "Delar av spåret" finns för alla anledningar utom pistning(<\/b>|\*\*)/, var_);
    assert.doesNotMatch(t, /Ska valet "delar av spåret" finnas för alla anledningar\?/, var_);
    // Och att bara administratörer får stänga spåret.
    assert.match(t, /(<b>|\*\*)Bara administratörer får stänga spåret(<\/b>|\*\*)/, var_);
    assert.doesNotMatch(t, /Vem får stänga spåret\?/, var_);
    // En notis när spåret stängs, inte när stängningen läggs in; i förväg ett vanligt meddelande.
    assert.match(t, /(<b>|\*\*)En notis när spåret stängs(<\/b>|\*\*)/, var_);
    assert.match(t, /(<b>|\*\*)I förväg upplyser man med ett vanligt meddelande på anslagstavlan(<\/b>|\*\*)/, var_);
    assert.doesNotMatch(t, /När går notisen\?|(<b>|\*\*)Notisen går både när stängningen läggs in|vid två tillfällen/, var_);
    // Och att stängningen står först när inget är spårat, och att påminnelsen upphör när säsongen är slut.
    assert.match(t, /(<b>|\*\*)Stängningen står först när inget är spårat(<\/b>|\*\*)/, var_);
    assert.match(t, /(<b>|\*\*)En stängning utan öppningstid påminner administratörerna efter några dygn(<\/b>|\*\*), men påminnelserna ska upphöra när säsongen är slut/, var_);
    assert.doesNotMatch(t, /Vad står överst när inget är spårat\?|Ska en stängning utan öppningstid påminna/, var_);
    // Administratören säger när säsongen är slut, och påminnelsen kommer efter tre dygn.
    assert.match(t, /(<b>|\*\*)Administratören säger när säsongen är slut(<\/b>|\*\*)/, var_);
    assert.match(t, /(<b>|\*\*)Påminnelsen kommer efter tre dygn(<\/b>|\*\*)/, var_);
    assert.doesNotMatch(t, /Hur vet appen att säsongen är slut\?|Efter hur många dygn kommer påminnelsen/, var_);
    // Det svaren lämnar öppet, och förslagets egna läsningar, står som frågor.
    // "Säsongen är slut" som egen anledning är beslutat (Kristian, 13 december) och står
    // inte kvar som fråga; anledningen står bland de andra.
    assert.match(t, /(<b>|\*\*)"Säsongen är slut" är en egen anledning i rutan Stäng spåret(<\/b>|\*\*)\s+\(Kristian, 13 december 2026/, var_);
    assert.doesNotMatch(t, /Hur säger administratören att säsongen är slut\?|det är inte beslutat/, var_);
    assert.match(t, /Pistning, Annat eller Säsongen är slut\)/, var_);
    assert.match(t, /(<b>|\*\*)Säsongen är slut(<\/b>|\*\*) är en egen anledning/, var_);
    // Påminnelsen var tredje dygn, och de ordinarie tiderna bara för administratörer.
    assert.match(t, /(<b>|\*\*)Påminnelsen kommer igen var tredje dygn(<\/b>|\*\*)/, var_);
    assert.match(t, /(<b>|\*\*)Också de ordinarie öppettiderna ändras bara av administratörer(<\/b>|\*\*)/, var_);
    assert.doesNotMatch(t, /Kommer påminnelsen igen\?|Gäller "bara administratörer" också de ordinarie öppettiderna\?|En notis eller två när spåret stängs nu\?/, var_);
    // Att ingen notis går när stängningen läggs in i förväg är bekräftat och står inte kvar som fråga.
    assert.match(t, /(<b>|\*\*)Ingen notis går när en stängning läggs in i förväg(<\/b>|\*\*)\s+\(Kristian,/, var_);
    assert.doesNotMatch(t, /Går det ingen notis alls när en stängning läggs in i förväg\?|förslaget läser det nya svaret/, var_);
    // Raden förvarnar fortfarande, och notisen går vid förlängning och öppning: beslutat, inga frågor kvar.
    assert.match(t, /(<b>|\*\*)Raden på Spårkartan förvarnar fortfarande(<\/b>|\*\*)\s+\(Kristian,/, var_);
    assert.match(t, /(<b>|\*\*)En notis går också när en pågående stängning förlängs och när spåret öppnas igen(<\/b>|\*\*)\s+\(Kristian,/, var_);
    assert.doesNotMatch(t, /Förvarnar raden på Spårkartan fortfarande\?|Går det en notis när en pågående stängning förlängs/, var_);
    // Under Inte bestämt än står att inget är obesvarat, i stället för en lista med frågor.
    assert.match(t, /Ingenting just nu\. Alla frågor som skissen har ställt är besvarade och står\s+under Beslutat\./, var_);
    assert.match(t, /(<b>|\*\*)Förslaget görs först som en klickbar skiss(<\/b>|\*\*)/, var_);
    assert.doesNotMatch(text, /snowgun-forecast|matdata|[A-Z]:\\/, var_);
  }
});

/* ---------- den publika sidan har en egen webbplats ---------- */

test('den publika sidan ligger i en egen mapp och läggs ut på en egen webbplats, skild från Snökoll', () => {
  assert.deepEqual(fs.readdirSync(new URL('publik/', rot)).sort(), ['delning.png', 'index.html', 'manifest.json', 'maplibre-LICENSE.txt', 'maplibre-gl-4.7.1.min.css', 'maplibre-gl-4.7.1.min.js', 'notis.js', 'oppet.js', 'prognos.js', 'rakna.js', 'robots.txt', 'sida.js', 'skidakare-192.png', 'skidakare-512.png', 'skidakare-apple.png', 'skidakare-maskable-512.png', 'skidakare-notis-96.png', 'sw.js', 'vader.js']);
  const h = JSON.parse(las('firebase.publik.json')).hosting;
  assert.equal(h.public, 'publik');
  // Utan "site" hamnar utläggningen på projektets förvalda webbplats, och skriver över Snökoll.
  assert.equal(h.site, 'skidspar-lidkoping', 'webbplatsens id måste stå i firebase.publik.json, och får aldrig vara Snökolls');
  const H = Object.fromEntries(h.headers.filter(x => x.source === '**').flatMap(x => x.headers.map(y => [y.key, y.value])));
  assert.equal(H['Cache-Control'], 'no-cache');
  assert.equal(H['X-Content-Type-Options'], 'nosniff');
  assert.equal(H['Referrer-Policy'], 'strict-origin-when-cross-origin');
  // Spärrlistan (CSP) står i serverns svar, och är samma som i sidan. Bara i svaret går det att säga vem som får
  // bädda in sidan: inte på andras sidor förrän det är bestämt vilka.
  const metaCsp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(las('publik/index.html'))[1];
  assert.equal(H['Content-Security-Policy'], metaCsp + "; frame-ancestors 'self'");
  assert.match(metaCsp, /(^|; )script-src 'self'(;|$)/, 'bara egna skript');
  // Snökolls egen inställning pekar inte hit, och den publika sidans filer ligger inte under app/.
  const snokoll = JSON.parse(las('firebase.json')).hosting;
  assert.deepEqual([snokoll.public, snokoll.site], ['app', undefined]);
  // Bilden som visas när sidan länkas finns, är en PNG och har måtten som står i sidan.
  const png = fs.readFileSync(new URL('publik/delning.png', rot)), sidan = las('publik/index.html');
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
  assert.ok(png.length < 300000, 'bilden är ' + png.length + ' byte');
  assert.match(sidan, /<meta property="og:image:width" content="1200">\s*<meta property="og:image:height" content="630">/);
  // Adressen står hel i sidan: Facebook godtar inte en bild med en ofullständig adress.
  assert.match(sidan, /<meta property="og:url" content="https:\/\/skidspar\.pettersson\.app\/">/);
  assert.match(sidan, /<meta property="og:image" content="https:\/\/skidspar\.pettersson\.app\/delning\.png">/);
  assert.match(sidan, /<link rel="canonical" href="https:\/\/skidspar\.pettersson\.app\/">/);
  // Sidan går att lägga på hemskärmen: ett manifest med ikoner som finns och har de mått som står där.
  const man = JSON.parse(las('publik/manifest.json'));
  assert.deepEqual([man.start_url, man.scope, man.display, man.lang], ['./', './', 'standalone', 'sv']);
  assert.ok(man.short_name.length <= 12, 'namnet under ikonen får plats: ' + man.short_name);
  assert.deepEqual(man.icons.map(i => i.purpose).sort(), ['any', 'any', 'maskable']);
  const matt = f => { const b = fs.readFileSync(new URL('publik/' + f.replace('./', ''), rot)); assert.deepEqual([...b.subarray(0, 4)], [137, 80, 78, 71], f + ' är en PNG'); return b.readUInt32BE(16) + 'x' + b.readUInt32BE(20); };
  for (const i of man.icons) assert.equal(matt(i.src), i.sizes, i.src);
  assert.equal(matt('skidakare-apple.png'), '180x180');
  assert.match(sidan, /<link rel="manifest" href="\.\/manifest\.json">/);
  assert.match(sidan, /<link rel="apple-touch-icon" href="\.\/skidakare-apple\.png">/);
  // Service workern finns bara för notiserna (Kristian, 5 december), och bara notis.js registrerar den.
  // Den sparar ingenting och tar inte hand om sidans hämtningar: en sparad sida kunde visa gamla uppgifter som färska.
  assert.doesNotMatch(sidan + las('publik/sida.js') + las('publik/rakna.js'), /serviceWorker/);
  assert.ok(las('publik/notis.js').includes("navigator.serviceWorker.register('./sw.js')"));
  assert.doesNotMatch(las('publik/sw.js'), /addEventListener\(\s*['"]fetch|\bcaches\b|importScripts/);
  // Det sidan länkar till hos sig själv finns.
  for (const l of las('publik/index.html').matchAll(/(?:href|src)="\.\/([\w.-]+)"/g)) assert.ok(fs.existsSync(new URL('publik/' + l[1], rot)), 'sidan länkar till ' + l[1]);
});

test('den publika sidan får hittas av sökmotorer, men inte exempelläget', () => {
  const sidan = las('publik/index.html'), h = JSON.parse(las('firebase.publik.json')).hosting;
  // Kristian, 2 december: sidan ska gå att söka fram. Inget noindex, varken i sidan eller i serverns svar.
  assert.doesNotMatch(sidan, /name=["']?robots/i, 'sidan stänger inte ute sökmotorer');
  assert.doesNotMatch(JSON.stringify(h.headers), /x-robots-tag/i, 'serverns svar stänger inte ute sökmotorer');
  // Rubriken och beskrivningen är det sökträffen visar: de säger vad och var, och får plats.
  const titel = /<title>([^<]*)<\/title>/.exec(sidan)[1], besk = /<meta name="description" content="([^"]*)">/.exec(sidan)[1];
  for (const ord of [/Sparbanksspåret/, /Lidköping/]) { assert.match(titel, ord); assert.match(besk, ord); }
  assert.match(besk, /skidspår/i);
  assert.ok(titel.length <= 60, 'rubriken är ' + titel.length + ' tecken');
  assert.ok(besk.length <= 160, 'beskrivningen är ' + besk.length + ' tecken');
  // Exempelläget visar påhittade uppgifter och ska inte gå att söka fram. Inget annat stängs ute.
  const rader = las('publik/robots.txt').split(/\r?\n/).map(r => r.trim()).filter(r => r && !r.startsWith('#'));
  assert.deepEqual(rader, ['User-agent: *', 'Disallow: /*?demo']);
  assert.match(las('publik/sida.js'), /const DEMO=new URLSearchParams\(location\.search\)\.has\('demo'\)/, 'exempelläget slås på med ?demo, som robots.txt stänger ute');
});

/* ---------- besöksräkningen ---------- */

test('besök: båda webbplatserna leder /api/hej till funktionen i Europa, och inget annat', () => {
  const VAG = [{ source: '/api/hej', function: { functionId: 'besok', region: 'europe-west1' } }];
  for (const fil of ['firebase.json', 'firebase.publik.json']) {
    const H = JSON.parse(las(fil)).hosting;
    assert.deepEqual(H.rewrites, VAG, fil);
    assert.ok(!(H.redirects || []).length, fil);
  }
  // Varje sida ligger kvar på sin egen webbplats.
  assert.equal(JSON.parse(las('firebase.json')).hosting.public, 'app');
  assert.equal(JSON.parse(las('firebase.json')).hosting.site, undefined);
  assert.deepEqual([JSON.parse(las('firebase.publik.json')).hosting.public, JSON.parse(las('firebase.publik.json')).hosting.site], ['publik', 'skidspar-lidkoping']);
  // Förslagen på förhandslänken räknas inte: de har ingen väg till funktionen.
  assert.equal(JSON.parse(las('firebase.forslag.json')).hosting.rewrites, undefined);
  // Funktionen finns under det namnet, i samma region, öppen mot nätet, och natten har sin egen.
  const kod = las('functions/index.js');
  assert.match(kod, /exports\.besok = onRequest\(\{\s*region: 'europe-west1',\s*(?:\/\/[^\n]*\s*)?invoker: 'public',/);
  assert.match(kod, /exports\.besoksnatt = onSchedule\(\{\s*schedule: '15 3 \* \* \*',\s*timeZone: 'Europe\/Stockholm',\s*region: 'europe-west1',/);
  // Adressen är densamma i sidorna som i inställningarna.
  for (const fil of ['app/index.html', 'publik/sida.js']) assert.deepEqual(las(fil).match(/fetch\('\/api\/[a-z]+'/g), ["fetch('/api/hej'"], fil);
  // Namnet ska inte se ut som mätning eller statistik: sådant spärras av annonsblockerare.
  assert.doesNotMatch(VAG[0].source, /stat|analy|track|count|besok|visit|pixel|beacon|collect|metric|log/i);
});

test('besök: service workern lägger sig inte i anmälan och sparar den aldrig', async () => {
  const sw = laddaSw();
  let svar = null;
  sw.lyssnare.fetch({ request: { method: 'POST', mode: 'cors', url: BAS + '/api/hej' }, respondWith: p => { svar = p; } });
  await new Promise(r => setImmediate(r));
  assert.equal(svar, null, 'anmälan går rakt mot nätet');
  assert.deepEqual([...sw.sparat.keys()], []);
  assert.doesNotMatch(las('app/sw.js'), /api\/hej/);
  // Den publika sidans service worker tar bara emot notiser: ingen fetch-hanterare alls.
  assert.doesNotMatch(las('publik/sw.js'), /addEventListener\(\s*['"]fetch|api\/hej/);
});

test('besök: reglerna låter bara administratörer läsa summorna, och nyckeln och avtrycken ingen alls', () => {
  const R = JSON.parse(las('firebase/database.rules.json')).rules;
  // Samma villkor som medlemslistans: bara administratörer, inloggade med Google.
  assert.equal(R.besok['.read'], R.members['.read']);
  assert.match(R.besok['.read'], /role'\)\.val\(\) === 'admin'/);
  assert.deepEqual(Object.keys(R.besok).sort(), ['.read', '.write']);
  assert.equal(R.besok['.write'], false);
  assert.deepEqual(R.besokRa, { '.read': false, '.write': false });
  // Ingenting om besök under den publika delen.
  assert.doesNotMatch(JSON.stringify(R.publikt), /besok/i);
});

test('besök: integritetssidan säger det som görs, med meningen Kristian godkänt', () => {
  const html = las('app/integritet.html');
  assert.ok(html.includes('<p>Vi räknar besök på sidan. För att kunna säga hur många olika besökare en dag haft räknas ett avtryck fram av din nätadress och webbläsare. Avtrycket går inte att räkna tillbaka till dig, och det tas bort natten efter. Inget sparas i din telefon för räkningens skull, och inga uppgifter lämnas till någon annan.</p>'));
  assert.doesNotMatch(html, /ingen besöksstatistik/, 'den gamla meningen är borta');
  assert.match(html, /Snökoll har ingen reklam, och inga kakor för reklam eller för att räkna besök\./);
  // Det texten lovar gäller i koden: avtrycken tas bort natten efter, nätadressen sparas inte, summorna ser bara administratörerna.
  assert.match(html, /Din nätadress sparas aldrig/);
  assert.match(html, /Summorna ser bara administratörerna\./);
  const fn = las('functions/besok.js');
  assert.match(fn, /besokRa\/avtryck\//);
  assert.match(las('functions/index.js'), /besoksnatt/);
  // Den märkta länken (?fb): texten säger att den räknas och att märkningen tas bort, och koden gör det.
  assert.ok(html.includes('aldrig hela adressen). Länken som klubben delar på Facebook är märkt, och kommer du genom den räknas besöket som ett besök från Facebook. Märkningen tas bort ur adressen när sidan öppnats. Din nätadress sparas aldrig'));
  assert.match(fn, /if \(a\.k === 'fb'\) return 'fb';/);
  const sida = las('publik/sida.js');
  assert.match(sida, /besokMark='fb';[\s\S]{0,200}history\.replaceState\(/);
  assert.match(sida, /if\(besokForsta&&besokMark\)o\.k=besokMark;/);
  // Inget annat ur adressen följer med: det som skickas är de fem fälten, och k är bara ordet.
  assert.match(sida, /o=\{y:'karta',d:'karta',r,a\};/);
  assert.match(html, /Senast ändrad 26 december 2026/);   // 16 december: plattan i maskinen
});
