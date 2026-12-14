// Prov av prognosloggen: node --test prognoslogg.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('./prognoslogg.js');

const TIM = 3600e3;
const NU = Date.UTC(2026, 11, 14, 19, 20);          // 20:20 svensk tid
const H0 = Date.UTC(2026, 11, 14, 19);               // timmen som pågår
const iso = t => new Date(t).toISOString().replace('.000Z', 'Z');

// Svar i samma form som yr, SMHI och Open-Meteo gav 14 december.
function yr(n = 60, x = {}) {
  const ts = [];
  for (let i = 0; i < n; i++) ts.push({ time: iso(H0 + i * TIM), data: { instant: { details: { air_temperature: -2.44 - i / 100, relative_humidity: 90.5, air_pressure_at_sea_level: 1017.94, wind_speed: 2.1 } } } });
  for (let i = 0; i < 8; i++) ts.push({ time: iso(H0 + (n - 1 + 6 * (i + 1)) * TIM), data: { instant: { details: { air_temperature: -5, relative_humidity: 80, air_pressure_at_sea_level: 1010 } } } });
  return Object.assign({ geometry: { coordinates: [13.0882, 58.5042, 70] }, properties: { meta: { updated_at: '2026-12-14T19:28:34Z' }, timeseries: ts } }, x);
}
function smhi(n = 60) {
  const ts = [];
  for (let i = 1; i <= n; i++) ts.push({ time: iso(H0 + i * TIM), data: { air_temperature: -2.4, relative_humidity: 90, air_pressure_at_mean_sea_level: 1018.0, symbol_code: 6 } });
  return { createdTime: '2026-12-14T19:20:25Z', referenceTime: '2026-12-14T19:00:00Z', timeSeries: ts };
}
function om(n = 52) {
  const time = [], t = [], rh = [], p = [];
  for (let i = -2; i < n - 2; i++) { time.push((H0 + i * TIM) / 1000); t.push(-2.3); rh.push(91); p.push(1006.6); }
  return { hourly: { time, temperature_2m: t, relative_humidity_2m: rh, surface_pressure: p } };
}
const META = { last_run_initialisation_time: Date.UTC(2026, 11, 14, 15) / 1000, last_run_availability_time: Date.UTC(2026, 11, 14, 15, 31) / 1000 };

test('yr: 48 timmar från timmen som pågår, med när prognosen gjordes', () => {
  const r = L.tolkaYr(yr(), NU);
  assert.equal(r.fran, H0);
  assert.equal(r.gjord, Date.parse('2026-12-14T19:28:34Z'));
  assert.equal(r.h, NU);
  assert.equal(r.t.length, 48); assert.equal(r.rh.length, 48); assert.equal(r.p.length, 48);
  // Avrundat: tiondels grader, hela procent och hela hPa. Bara de tre fälten sparas.
  assert.equal(r.t[0], -2.4); assert.equal(r.t[47], -2.9); assert.equal(r.rh[0], 91); assert.equal(r.p[0], 1018);
  assert.deepEqual(Object.keys(r).sort(), ['fran', 'gjord', 'h', 'p', 'rh', 't']);
});

test('SMHI börjar nästa timme; gjord är körningens tid', () => {
  const r = L.tolkaSmhi(smhi(), NU);
  assert.equal(r.fran, H0 + TIM);
  assert.equal(r.gjord, Date.UTC(2026, 11, 14, 19));
  assert.equal(r.t.length, 48);
  assert.equal(r.p[0], 1018);
});

test('Open-Meteo: timmarna före nu hoppas över, och åldern kommer ur meta', () => {
  const r = L.tolkaOpenMeteo(om(), META, NU);
  assert.equal(r.fran, H0);
  assert.equal(r.gjord, Date.UTC(2026, 11, 14, 15));
  assert.equal(r.t.length, 48);
  assert.equal(r.p[0], 1007);
  // Utan meta sparas prognosen ändå, men utan tid.
  const u = L.tolkaOpenMeteo(om(), null, NU);
  assert.equal(u.gjord, undefined); assert.equal(u.t.length, 48);
});

test('en lucka eller ett orimligt värde avslutar listan', () => {
  const j = yr();
  j.properties.timeseries.splice(10, 1);                        // timme 10 saknas
  assert.equal(L.tolkaYr(j, NU).t.length, 10);
  const k = yr();
  k.properties.timeseries[5].data.instant.details.relative_humidity = 120;
  assert.equal(L.tolkaYr(k, NU).t.length, 5);
  const m = yr();
  m.properties.timeseries[3].data.instant.details.air_temperature = null;
  assert.equal(L.tolkaYr(m, NU).t.length, 3);
  // Efter de täta timmarna kommer yr var sjätte timme: listan slutar där.
  assert.equal(L.tolkaYr(yr(30), NU).t.length, 30);
});

test('ett gammalt eller konstigt svar sparas inte', () => {
  // Allt ligger före timmen som pågår (ett gammalt svar ur ett mellanlager).
  assert.throws(() => L.tolkaYr(yr(), NU + 200 * TIM), /inga timvärden/);
  // Första timmen ligger mer än tre timmar fram.
  assert.throws(() => L.tolkaSmhi(smhi(), NU - 5 * TIM), /för långt fram/);
  assert.throws(() => L.tolkaYr({}, NU), /oväntat svar från yr/);
  assert.throws(() => L.tolkaSmhi({ timeSeries: 'x' }, NU), /oväntat svar från SMHI/);
  assert.throws(() => L.tolkaOpenMeteo({ hourly: {} }, META, NU), /oväntat svar från Open-Meteo/);
  // En tid som inte är hel timme räknas inte.
  const j = yr(); j.properties.timeseries[0].time = '2026-12-14T19:30:00Z';
  assert.equal(L.tolkaYr(j, NU).fran, H0 + TIM);
  // En prognos som säger sig vara gjord i framtiden får ingen tid.
  assert.equal(L.tolkaYr(yr(60, {}), Date.parse('2026-12-14T17:00:00Z')).gjord, undefined);
});

function io(svar) {
  const anrop = [], skrivet = [];
  return {
    anrop, skrivet,
    hamta: async (url, rubriker) => {
      anrop.push({ url, rubriker });
      const s = svar(url);
      if (s instanceof Error) throw s;
      return JSON.parse(JSON.stringify(s));
    },
    skriv: async upd => { skrivet.push(upd); }
  };
}
const allt = url => url === L.YR_URL ? yr() : url === L.SMHI_URL ? smhi() : url === L.OM_URL ? om() : url === L.OM_META_URL ? META : new Error('okänd adress');

test('en körning sparar alla tre i en skrivning, under timmens nyckel i UTC', async () => {
  const x = io(allt);
  const r = await L.korningLogg(x, NU);
  assert.deepEqual(r, { sparade: ['openmeteo', 'smhi', 'yr'], fel: {} });
  assert.equal(x.skrivet.length, 1);
  const u = x.skrivet[0];
  assert.deepEqual(Object.keys(u).sort(), ['prognosLogg/openmeteo/2026121419', 'prognosLogg/senast', 'prognosLogg/smhi/2026121419', 'prognosLogg/yr/2026121419']);
  assert.deepEqual(u['prognosLogg/senast'], { ts: NU });
  assert.equal(u['prognosLogg/openmeteo/2026121419'].gjord, Date.UTC(2026, 11, 14, 15));
  // En rad är under en kB: runt 10 MB för tre källor en hel säsong.
  for (const k of ['yr', 'smhi', 'openmeteo']) assert.ok(JSON.stringify(u['prognosLogg/' + k + '/2026121419']).length < 1000, k);
  assert.equal(L.nyckel(Date.UTC(2027, 0, 2, 3, 59)), '2027010203');
});

test('avsändaren går bara till yr, och bara till de fyra adresserna', async () => {
  const x = io(allt);
  await L.korningLogg(x, NU);
  assert.deepEqual(x.anrop.map(a => a.url).sort(), [L.OM_META_URL, L.OM_URL, L.SMHI_URL, L.YR_URL].sort());
  for (const a of x.anrop) {
    if (a.url === L.YR_URL) assert.equal(a.rubriker['User-Agent'], 'Snokoll https://snow.pettersson.app');
    else assert.equal(a.rubriker['User-Agent'], undefined, a.url);
  }
  // Adresserna har bara spårets punkt, samma som Snöprognos.
  for (const u of [L.YR_URL, L.SMHI_URL, L.OM_URL]) { assert.match(u, /58\.5042/); assert.match(u, /13\.0882/); }
  assert.match(L.OM_URL, /models=best_match/);
});

test('går en källa inte sparas de andra, och felet står i senast', async () => {
  const x = io(url => url === L.SMHI_URL ? new Error('svar 503 från https://opendata-download-metfcst.smhi.se/x') : allt(url));
  const r = await L.korningLogg(x, NU);
  assert.deepEqual(r.sparade, ['openmeteo', 'yr']);
  const u = x.skrivet[0];
  assert.equal(u['prognosLogg/smhi/2026121419'], undefined);
  assert.deepEqual(u['prognosLogg/senast'], { ts: NU, fel: { smhi: 'svar 503 från ' } });
  // Går Open-Meteos meta inte sparas prognosen utan tid.
  const y = io(url => url === L.OM_META_URL ? new Error('nej') : allt(url));
  const r2 = await L.korningLogg(y, NU);
  assert.deepEqual(r2.fel, {});
  assert.equal(y.skrivet[0]['prognosLogg/openmeteo/2026121419'].gjord, undefined);
  // Går ingenting skrivs bara senast.
  const z = io(() => new Error('inget nät'));
  const r3 = await L.korningLogg(z, NU);
  assert.deepEqual(r3.sparade, []);
  assert.deepEqual(Object.keys(z.skrivet[0]), ['prognosLogg/senast']);
});
