/* Ritar ikonerna för den publika sidan (publik/skidakare-*.png): en tecknad
   längdåkare över ett spår, i samma blå som bilden för länken. Det är de
   ikonerna som syns när sidan läggs på hemskärmen.

   Kör från repots rot:
     node test/ikoner.mjs
   Inga paket behövs: figuren ritas med tjocka streck och packas med zlib.

   BYTER DU UTSEENDE: byt också filnamnen (här och i publik/manifest.json och
   publik/index.html). Under samma namn ligger den gamla bilden kvar i
   telefonerna.

   Notisikonen (skidakare-notis-96.png, 23 december) är en egen sort: Android
   ritar den lilla ikonen i statusraden och på notisen bara ur det som inte
   är genomskinligt, i en enda färg. De vanliga ikonerna har blå botten och
   blev därför en vit fyrkant. Notisikonen är åkaren i vitt på genomskinlig
   botten, utan spårlinjen och med tjockare skidor och stavar, så att den
   går att känna igen i 24 punkter. */
import fs from 'node:fs';
import zlib from 'node:zlib';

const rot = new URL('../', import.meta.url);
const farg = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const BAKGRUND = [farg('#10203c'), farg('#1d3a6b')], VIT = farg('#ffffff'), SPAR = farg('#86b6ef');

/* Åkaren i ett rutnät på 512, på väg åt höger i diagonalgång: [från, till, tjocklek].
   Kroppen och benen är tjockast, skidorna och stavarna smalast. */
const HUVUD = [322, 128, 40];
const KROPP = [
  [[296, 186], [232, 300], 40],                       // bålen, framåtlutad
  [[232, 300], [300, 352], 34], [[300, 352], [288, 424], 30],   // främre benet
  [[232, 300], [176, 362], 34], [[176, 362], [112, 404], 30],   // bakre benet, sträckt bakåt
  [[292, 196], [352, 232], 26], [[352, 232], [398, 204], 24],   // främre armen
  [[292, 196], [236, 236], 26], [[236, 236], [186, 262], 24],   // bakre armen
];
const SKIDOR = [[[226, 440], [424, 440], 16], [[44, 436], [196, 410], 16]];
const STAVAR = [[[398, 204], [352, 440], 10], [[186, 262], [84, 318], 10]];
const SPARLINJE = [[[30, 468], [482, 468], 8]];

/* storlek: bildens sida i punkter. skala: hur stor figuren är (1 = hela rutnätet).
   En ikon som telefonen får beskära (maskable) håller figuren inom mitten. */
function rita(storlek, skala) {
  const K = storlek >= 512 ? 2 : 4, n = storlek * K, bild = new Float32Array(n * n * 3);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 3; c++)
    bild[(y * n + x) * 3 + c] = BAKGRUND[0][c] + (BAKGRUND[1][c] - BAKGRUND[0][c]) * (y / n);
  return packa(storlek, K, n, bild, 3, skala);
}

// Notisikonen: bara genomskinlighet (vitt där figuren är). Se överst.
function ritaNotis(storlek, skala) {
  const K = 4, n = storlek * K, bild = new Float32Array(n * n * 3);
  return packa(storlek, K, n, bild, 4, skala, true);
}

function packa(storlek, K, n, bild, kanaler, skala, notis = false) {
  // Rutnätet på 512 läggs mitt i bilden, förminskat med skalan runt figurens mitt.
  const f = n / 512 * skala, mx = n / 2 - 240 * f, my = n / 2 - 280 * f;
  const skiva = (cx, cy, r, c) => {
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(n - 1, cy + r); y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(n - 1, cx + r); x++)
      if ((x + .5 - cx) ** 2 + (y + .5 - cy) ** 2 <= r * r) { const i = (y * n + x) * 3; bild[i] = c[0]; bild[i + 1] = c[1]; bild[i + 2] = c[2]; }
  };
  const streck = ([a, b, t], c) => {
    const ax = mx + a[0] * f, ay = my + a[1] * f, bx = mx + b[0] * f, by = my + b[1] * f, steg = Math.ceil(Math.hypot(bx - ax, by - ay)) || 1;
    for (let s = 0; s <= steg; s++) skiva(ax + (bx - ax) * s / steg, ay + (by - ay) * s / steg, t * f / 2, c);
  };
  // I notisikonen är "vitt" = figuren; resten är genomskinligt.
  const tjock = ([a, b, t], min) => [a, b, Math.max(t, min)];
  if (notis) {
    for (const s of STAVAR) streck(tjock(s, 22), VIT);
    for (const s of SKIDOR) streck(tjock(s, 26), VIT);
  } else {
    for (const s of SPARLINJE) streck(s, SPAR);
    for (const s of STAVAR) streck(s, SPAR);
    for (const s of SKIDOR) streck(s, SPAR);
  }
  for (const s of KROPP) streck(s, VIT);
  skiva(mx + HUVUD[0] * f, my + HUVUD[1] * f, HUVUD[2] * f, VIT);
  // Krymp till rätt storlek och packa som PNG.
  const rader = Buffer.alloc((storlek * kanaler + 1) * storlek);
  for (let y = 0; y < storlek; y++) for (let x = 0; x < storlek; x++) {
    const ut = y * (storlek * kanaler + 1) + 1 + x * kanaler;
    for (let c = 0; c < 3; c++) {
      let s = 0; for (let dy = 0; dy < K; dy++) for (let dx = 0; dx < K; dx++) s += bild[((y * K + dy) * n + x * K + dx) * 3 + c];
      if (notis) { rader[ut + c] = 255; if (c === 0) rader[ut + 3] = Math.round(s / (K * K)); }
      else rader[ut + c] = Math.round(s / (K * K));
    }
  }
  const del = (typ, data) => {
    const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(typ, 4, 'latin1'); data.copy(b, 8);
    b.writeUInt32BE(zlib.crc32(b.subarray(4, 8 + data.length)), 8 + data.length); return b;
  };
  const huvud = Buffer.alloc(13); huvud.writeUInt32BE(storlek, 0); huvud.writeUInt32BE(storlek, 4); huvud[8] = 8; huvud[9] = kanaler === 4 ? 6 : 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), del('IHDR', huvud), del('IDAT', zlib.deflateSync(rader, { level: 9 })), del('IEND', Buffer.alloc(0))]);
}

export const IKONER = [['skidakare-192.png', 192, .86], ['skidakare-512.png', 512, .86], ['skidakare-maskable-512.png', 512, .66], ['skidakare-apple.png', 180, .8]];
export const NOTISIKON = ['skidakare-notis-96.png', 96, 1.15];
for (const [namn, storlek, skala, ritare] of [...IKONER, [...NOTISIKON, ritaNotis]]) {
  const png = (ritare || rita)(storlek, skala);
  fs.writeFileSync(new URL('publik/' + namn, rot), png);
  console.log('Skrev publik/' + namn + ',', storlek + ' × ' + storlek + ',', Math.round(png.length / 1024) || 1, 'kB');
}
