/* Ritar bilden som visas när den publika sidan länkas (publik/delning.png,
   1200 × 630): spårets slinga och höjdprofilen under, ur samma data som
   sidan (publik/rakna.js). Ingen text i bilden: rubriken kommer ur sidans
   og:title. Slingan ligger på sidan, med norr åt höger, för att fylla
   bildens bredd.

   Kör från repots rot när spåret eller profilen ändrats:
     node test/delningsbild.mjs
   Inga paket behövs: bilden ritas punkt för punkt och packas med zlib. */
import fs from 'node:fs';
import vm from 'node:vm';
import zlib from 'node:zlib';

const rot = new URL('../', import.meta.url);
const ctx = { Intl, Math, console }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(new URL('publik/oppet.js', rot), 'utf8'), ctx);   // rakna.js behöver räkningen för öppettider
vm.runInContext(fs.readFileSync(new URL('publik/rakna.js', rot), 'utf8'), ctx);
const V = JSON.parse(vm.runInContext('JSON.stringify(varv(false))', ctx));

const W = 1200, H = 630, K = 2, w = W * K, h = H * K;   // ritas i dubbel storlek och krymps, så att kanterna blir mjuka
const bild = new Float32Array(w * h * 3);
const farg = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const BAKGRUND = [farg('#0b1320'), farg('#16294a')], SPAR = farg('#86b6ef'), KANT = farg('#0b1320'), VIT = farg('#ffffff');
for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
  const f = y / h, i = (y * w + x) * 3;
  for (let c = 0; c < 3; c++) bild[i + c] = BAKGRUND[0][c] + (BAKGRUND[1][c] - BAKGRUND[0][c]) * f;
}
function punkt(x, y, c, a = 1) {
  if (x < 0 || y < 0 || x >= w || y >= h) return;
  const i = (y * w + x) * 3; for (let k = 0; k < 3; k++) bild[i + k] += (c[k] - bild[i + k]) * a;
}
function skiva(cx, cy, r, c, a = 1) {
  for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++)
    if ((x + .5 - cx) ** 2 + (y + .5 - cy) ** 2 <= r * r) punkt(x, y, c, a);
}
function linje(P, bredd, c) {
  for (let i = 1; i < P.length; i++) {
    const [ax, ay] = P[i - 1], [bx, by] = P[i], n = Math.ceil(Math.hypot(bx - ax, by - ay));
    for (let s = 0; s <= n; s++) skiva(ax + (bx - ax) * s / (n || 1), ay + (by - ay) * s / (n || 1), bredd / 2, c);
  }
}

// Slingan: norr åt höger, öster nedåt (kartan vriden ett kvarts varv medurs).
const ruta = { x0: 90 * K, x1: 1110 * K, y0: 60 * K, y1: 380 * K };
const N = V.P.map(p => p.y), O = V.P.map(p => p.x), n0 = Math.min(...N), n1 = Math.max(...N), o0 = Math.min(...O), o1 = Math.max(...O);
const skala = Math.min((ruta.x1 - ruta.x0) / (n1 - n0), (ruta.y1 - ruta.y0) / (o1 - o0));
const mx = (ruta.x0 + ruta.x1) / 2 - (n0 + n1) / 2 * skala, my = (ruta.y0 + ruta.y1) / 2 - (o0 + o1) / 2 * skala;
const slinga = V.P.map(p => [mx + p.y * skala, my + p.x * skala]);
linje(slinga, 15 * K, KANT); linje(slinga, 8 * K, SPAR);
skiva(slinga[0][0], slinga[0][1], 13 * K, KANT); skiva(slinga[0][0], slinga[0][1], 10 * K, VIT); skiva(slinga[0][0], slinga[0][1], 5 * K, SPAR);

// Höjdprofilen för varvet, från starten.
const pr = { x0: 90 * K, x1: 1110 * K, y0: 450 * K, y1: 570 * K };
const J = V.P.map(p => p.j), j0 = Math.min(...J), j1 = Math.max(...J);
const profil = V.P.map(p => [pr.x0 + (pr.x1 - pr.x0) * p.d / V.langd, pr.y1 - (pr.y1 - pr.y0) * (p.j - j0) / (j1 - j0)]);
for (let i = 1; i < profil.length; i++) {
  const [ax, ay] = profil[i - 1], [bx, by] = profil[i];
  for (let x = Math.round(ax); x < Math.round(bx); x++) {
    const yy = ay + (by - ay) * (x - ax) / ((bx - ax) || 1);
    for (let y = Math.round(yy); y < pr.y1 + 16 * K; y++) punkt(x, y, SPAR, .22);
  }
}
linje(profil, 4 * K, SPAR);

// Krymp till rätt storlek och packa som PNG.
const rader = Buffer.alloc((W * 3 + 1) * H);
for (let y = 0; y < H; y++) {
  rader[y * (W * 3 + 1)] = 0;
  for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) {
    let s = 0; for (let dy = 0; dy < K; dy++) for (let dx = 0; dx < K; dx++) s += bild[((y * K + dy) * w + x * K + dx) * 3 + c];
    rader[y * (W * 3 + 1) + 1 + x * 3 + c] = Math.round(s / (K * K));
  }
}
const del = (typ, data) => {
  const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(typ, 4, 'latin1'); data.copy(b, 8);
  b.writeUInt32BE(zlib.crc32(b.subarray(4, 8 + data.length)), 8 + data.length); return b;
};
const huvud = Buffer.alloc(13); huvud.writeUInt32BE(W, 0); huvud.writeUInt32BE(H, 4); huvud[8] = 8; huvud[9] = 2;
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), del('IHDR', huvud), del('IDAT', zlib.deflateSync(rader, { level: 9 })), del('IEND', Buffer.alloc(0))]);
fs.writeFileSync(new URL('publik/delning.png', rot), png);
console.log('Skrev publik/delning.png,', W + ' × ' + H + ',', Math.round(png.length / 1024), 'kB');
