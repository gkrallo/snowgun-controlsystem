/* Prov av infosidorna i info/: inbjudan, pistförarguiden och Om-sidan.
   Kör: node --test test/info.test.mjs
   De är öppna för alla och Om-sidan skickas till leverantörer, så proven
   vakar mest över det som inte får stå där. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'info');
const SIDOR = fs.readdirSync(ROT, { recursive: true }).map(f => f.replaceAll('\\', '/')).filter(f => f.endsWith('.html'));
const INST = JSON.parse(fs.readFileSync(path.join(ROT, '..', 'firebase.info.json'), 'utf8')).hosting;
const las = f => fs.readFileSync(path.join(ROT, f), 'utf8');
// Det en besökare ser: utan kommentarer och taggar.
const text = h => h.replace(/<!--[\s\S]*?-->/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('info: de fyra filerna finns, utan skript och med det gemensamma utseendet', () => {
  assert.deepEqual([...SIDOR].sort(), ['en/about.html', 'index.html', 'om.html', 'pistforare.html']);
  for (const f of SIDOR) {
    const h = las(f);
    assert.doesNotMatch(h, /<script|javascript:|\son[a-z]+=/i, f);
    assert.match(h, /<link rel="stylesheet" href="\.\.?\/info\.css">/, f);
    assert.match(h, /<html lang="(sv|en)">/, f);
  }
});

test('info: bilder, sidor och ankare som länkas finns, och bilderna har en beskrivning', () => {
  for (const f of SIDOR) {
    const h = las(f);
    for (const [, u] of h.matchAll(/(?:src|href)="(\.\.?\/[^"#]*)/g)) {
      // Rena adresser, som Firebase tolkar dem (cleanUrls): "./om" är om.html och "./" är index.html.
      const mal = path.join(ROT, path.dirname(f), u);
      assert.doesNotMatch(u, /\.html$/, f + ' → ' + u);
      assert.ok(u.endsWith('/') ? fs.existsSync(path.join(mal, 'index.html')) : path.extname(u) ? fs.existsSync(mal) : fs.existsSync(mal + '.html'), f + ' → ' + u);
    }
    for (const [, id] of h.matchAll(/href="#([^"]+)"/g)) assert.ok(h.includes('id="' + id + '"'), f + ' → #' + id);
    for (const [img] of h.matchAll(/<img[^>]*>/g)) assert.match(img, /\salt="/, f + ' ' + img);
  }
});

test('info: Om-sidorna säger inget om hur driftdatan hämtas, och ingen sida nämner det i en kommentar', () => {
  const nej = /brygga|bridge|probe|\bsond|\bSQL\b|databas|database|styrsystem|control system|modbus|lösenord|password|GSSystem|Sufag|\bMND\b/i;
  for (const f of ['om.html', 'en/about.html']) assert.doesNotMatch(las(f), nej, f);
  assert.match(text(las('om.html')), /bara för läsning/);
  assert.match(text(las('en/about.html')), /read-only/);
});

test('info: inga nycklar, interna adresser eller telefonnummer, och inget namn på en person', () => {
  for (const f of [...SIDOR, 'info.css']) {
    const h = las(f);
    assert.doesNotMatch(h, /AIza[0-9A-Za-z_-]{10}|firebasedatabase|firebaseapp|remotedesktop|\b\d{1,3}(\.\d{1,3}){3}\b|\b07\d[ -]?\d{3}/i, f);
    assert.doesNotMatch(h, /Kristian|Mikael|Wiktorell/i, f);
  }
});

test('info: den svenska och den engelska Om-sidan har samma siffror', () => {
  const siffror = f => [...las(f).matchAll(/<span class="stor">([^<]*\d[^<]*)<\/span>/g)].map(m => m[1].replace(/[^\d]/g, ''));
  assert.ok(siffror('om.html').length >= 6);
  assert.deepEqual(siffror('om.html'), siffror('en/about.html'));
});

test('info: guiden är märkt som utkast så länge luckorna inte är ifyllda, och ingen annan sida länkar till den', () => {
  assert.match(text(las('pistforare.html')), /Utkast\./);
  assert.match(las('pistforare.html'), /<meta name="robots" content="noindex">/);
  for (const f of SIDOR.filter(f => f !== 'pistforare.html')) assert.doesNotMatch(las(f), /pistforare/, f);
});

test('info: guiden nämner knapparna och lamporna med de namn de har i förarpanelen', () => {
  const app = fs.readFileSync(path.join(ROT, '..', 'app', 'index.html'), 'utf8'), g = text(las('pistforare.html'));
  for (const t of ['Anslut pucken', 'Facet Rover', 'Välj puck', 'Koppla från pucken', 'Pucken vilar', 'utan uppdrag', 'vad var det?', 'Var det också ', 'Var det sista en spårning på ', 'Ja, spårat',
    'Skriv in en spårning', 'Efter passet', 'Snötemperatur', 'RTK-fix', 'RTK float', 'GPS utan RTK', 'Osäkert läge', 'Inte vid spåret', 'Inget nät', 'Pucken svarar inte', 'Klockan går fel', 'Pucken ligger efter', 'Pucken inte ansluten', 'Letar efter pucken', 'Ditt id']) {
    assert.ok(g.includes(t), 'guiden: ' + t);
    assert.ok(app.includes(t), 'appen: ' + t);
  }
});

test('info: sidorna har en egen webbplats, rena adresser, och guiden hålls utanför utläggningen', () => {
  // Utan "site" hamnar utläggningen på projektets förvalda webbplats, och skriver över Snökoll.
  assert.equal(INST.site, 'snokoll-lidkoping');
  assert.equal(INST.public, 'info');
  assert.equal(INST.cleanUrls, true);
  // Tas bort först när luckorna i guiden är ifyllda (docs/infosidor.md).
  assert.ok(INST.ignore.includes('pistforare.html'));
  const csp = INST.headers.flatMap(h => h.headers).find(h => h.key === 'Content-Security-Policy').value;
  assert.match(csp, /default-src 'none'/);
  assert.doesNotMatch(csp, /script-src|unsafe-inline/);
  // Spärrlistan tillåter inte stilar i själva sidan.
  for (const f of SIDOR) assert.doesNotMatch(las(f), /\sstyle="|<style/, f);
});
