/* Räknar det som står mellan DATA-START och DATA-END i forslag/sparkarta.html:
   spårlinjen (appens TRACK) och markens höjd var tionde meter längs den, ur
   app/barmark.json med appens egen räkning (mätt mark, och marken som räknats
   fram mellan de körda linjerna).

   Höjderna i barmarken är ellipsoidhöjder. På en karta för allmänheten står
   meter över havet, så geoidens höjd dras ifrån: 33,28 m vid spåret enligt
   EGM2008 (GeographicLib GeoidEval, 1 december 2026). Sveriges egen modell
   (SWEN17, RH 2000) skiljer några decimeter från den, så höjderna på sidan
   är "cirka". Backarnas höjdskillnad påverkas inte av det.

   Kör från repots rot:
     node test/sparkarta-data.mjs           säger om sidan stämmer med barmarken
     node test/sparkarta-data.mjs --skriv   skriver in nya värden i sidan
   Provet i test/sparkarta.test.mjs fälls om sidan och barmarken går isär. */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { laddaApp } from './app-ram.mjs';

export const GEOID = 33.28, STEG = 10;
const rot = new URL('../', import.meta.url);
export const SIDA = new URL('forslag/sparkarta.html', rot);
const BLOCK = /(\/\* DATA-START[^\n]*\*\/\r?\n)([\s\S]*?)(\r?\n\/\* DATA-END \*\/)/;

export function sparData() {
  const app = laddaApp();
  const fel = app.kor('barTaEmot')(JSON.parse(fs.readFileSync(new URL('app/barmark.json', rot), 'utf8')));
  if (fel) throw new Error('Barmarken gick inte att läsa: ' + fel);
  const S = app.varde('sparLinje()'), L = S[S.length - 1].s, hojd = app.kor('barHojdRuta');
  const vid = s => { let i = 1; while (i < S.length - 1 && S[i].s < s) i++; const a = S[i - 1], c = S[i], f = Math.max(0, Math.min(1, (s - a.s) / ((c.s - a.s) || 1))); return [a.x + f * (c.x - a.x), a.y + f * (c.y - a.y)]; };
  // Medianen av de kända rutorna inom r meter. Radien växer tills något finns.
  const mark = (x, y) => {
    for (let r = 1; r <= 6; r++) {
      const v = [];
      for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
        if (Math.hypot(dx, dy) > r) continue;
        const h = hojd(Math.floor(x) + dx, Math.floor(y) + dy); if (h != null) v.push(h);
      }
      if (v.length) { v.sort((a, b) => a - b); return v[Math.floor(v.length / 2)]; }
    }
    return null;
  };
  const h = [];
  for (let s = 0; s <= L + 1e-6; s += STEG) {
    const m = mark(...vid(Math.min(s, L)));
    if (m == null) throw new Error('Ingen barmark inom 6 m vid ' + s + ' m längs spåret');
    h.push(+(m - GEOID).toFixed(1));
  }
  return { geoid: GEOID, steg: STEG, linje: app.varde('TRACK.pts'), hojd: h };
}
export const dataRad = d => 'const SPARDATA=' + JSON.stringify(d) + ';';
export function sidansData(html = fs.readFileSync(SIDA, 'utf8')) {
  const m = BLOCK.exec(html);
  if (!m) throw new Error('Hittar inte DATA-START och DATA-END i forslag/sparkarta.html');
  return JSON.parse(m[2].trim().replace(/^const SPARDATA=/, '').replace(/;$/, ''));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  const ny = dataRad(sparData()), html = fs.readFileSync(SIDA, 'utf8'), m = BLOCK.exec(html);
  if (!m) throw new Error('Hittar inte DATA-START och DATA-END i forslag/sparkarta.html');
  if (m[2].trim() === ny) console.log('Sidan stämmer med barmarken.');
  else if (process.argv.includes('--skriv')) {
    // Radsluten i filen rörs inte: bara raden mellan märkena byts.
    fs.writeFileSync(SIDA, html.replace(BLOCK, (_, a, __, c) => a + ny + c));
    console.log('Skrev nya värden i forslag/sparkarta.html.');
  } else { console.log('Sidan stämmer INTE med barmarken. Kör med --skriv.'); process.exitCode = 1; }
}
