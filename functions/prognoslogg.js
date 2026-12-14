/* Prognosloggen: sparar yr:s, SMHI:s och Open-Meteos prognos för spåret en
   gång i timmen (beslutat av Kristian 14 december 2026).

   Bakgrund: jämförelsen av våttemperaturen 14 december
   (snowgun-forecast/matdata/vattemp-jamforelse/rapport.md) kunde bara pröva
   Open-Meteo, eftersom ingen sparar yr:s och SMHI:s prognoser. Den här
   loggen gör att samma jämförelse kan göras mot dem efter några veckor med
   kanonerna igång. Open-Meteo sparas bredvid, med hur gammal dess körning
   var, eftersom det är vad Snöprognos visar och åldern inte går att se i
   efterhand.

   För varje källa och timme sparas de första 48 timmarna av prognosen:
   lufttemperatur, luftfuktighet och lufttryck (hela hPa, vid havsytan för
   yr och SMHI, vid marken för Open-Meteo), och när prognosen gjordes.
   Våttemperaturen räknas inte här: den räknas vid jämförelsen med samma
   formel som Snöprognos. Ingenting annat sparas, och loggen styr ingenting.

   Punkten är densamma som Snöprognos använder (spårets mitt). yr kräver att
   anropet säger vem som frågar; avsändaren går bara till yr.

   Filen rör inte Firebase och inte nätet. Allt in och ut går genom io, så
   att den går att prova på datorn (node --test prognoslogg.test.js):

     io.hamta(url, rubriker) -> svarets JSON; kastar fel om det inte gick
     io.skriv(upd)           -> sparar flera sökvägar i en skrivning

   Under /prognosLogg/{källa}/{timme} (UTC, ÅÅÅÅMMDDTT) ligger en rad:
     h     när den hämtades (ms)
     gjord när prognosen gjordes (ms): yr updated_at, SMHI referenceTime,
           Open-Meteo MET Nordics senaste körning; saknas om okänd
     fran  första timmen i listorna (ms, hel timme UTC)
     t, rh, p  listor, en per timme i följd från fran
   /prognosLogg/senast säger när loggen senast gick och vilka källor som
   inte gick. Ingen regel öppnar /prognosLogg: bara funktionen skriver, och
   den läses med Firebase-verktyget. Runt 10 MB per säsong. */

'use strict';

const TIM = 3600e3;
const TIMMAR = 48;
const LAT = '58.5042', LON = '13.0882';   // samma punkt som Snöprognos
const AVSANDARE = 'Snokoll https://snow.pettersson.app';

const YR_URL = 'https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=' + LAT + '&lon=' + LON;
const SMHI_URL = 'https://opendata-download-metfcst.smhi.se/api/category/snow1g/version/1/geotype/point/lon/' + LON + '/lat/' + LAT + '/data.json';
// Samma anrop som Snöprognos (best_match), men timvärden för 48 timmar.
const OM_URL = 'https://api.open-meteo.com/v1/forecast?latitude=' + LAT + '&longitude=' + LON +
  '&timeformat=unixtime&models=best_match&hourly=temperature_2m,relative_humidity_2m,surface_pressure&forecast_hours=' + (TIMMAR + 2) + '&past_hours=2';
const OM_META_URL = 'https://api.open-meteo.com/data/metno_nordic_pp/static/meta.json';

const tal = x => typeof x === 'number' && Number.isFinite(x);
const ms = s => { const v = typeof s === 'string' ? Date.parse(s) : NaN; return Number.isFinite(v) ? v : null; };
const helTimme = t => Math.floor(t / TIM) * TIM;

// Rimliga värden; allt annat räknas som saknat.
function rimlig(t, rh, p) {
  return tal(t) && t > -60 && t < 50 && tal(rh) && rh >= 0 && rh <= 100 && tal(p) && p > 850 && p < 1100;
}

/* Gör en rad av en lista med { tid (ms), t, rh, p }. Börjar vid den hela
   timme som pågår (eller nästa, om källan inte har den), tar timmarna i
   följd och slutar vid första lucka eller efter 48. Är första timmen mer än
   tre timmar från nu är svaret gammalt eller fel, och raden förkastas. */
function rad(steg, gjord, nu) {
  const per = new Map();
  for (const s of steg) if (tal(s.tid) && s.tid % TIM === 0 && rimlig(s.t, s.rh, s.p)) per.set(s.tid, s);
  const tider = [...per.keys()].filter(t => t >= helTimme(nu)).sort((a, b) => a - b);
  if (!tider.length) throw new Error('inga timvärden');
  const fran = tider[0];
  if (fran - nu > 3 * TIM) throw new Error('första timmen ligger för långt fram');
  const t = [], rh = [], p = [];
  for (let i = 0; i < TIMMAR; i++) {
    const s = per.get(fran + i * TIM);
    if (!s) break;
    t.push(Math.round(s.t * 10) / 10); rh.push(Math.round(s.rh)); p.push(Math.round(s.p));
  }
  const r = { h: nu, fran, t, rh, p };
  if (tal(gjord) && gjord <= nu + TIM) r.gjord = gjord;
  return r;
}

function tolkaYr(j, nu) {
  const ts = j && j.properties && Array.isArray(j.properties.timeseries) ? j.properties.timeseries : null;
  if (!ts) throw new Error('oväntat svar från yr');
  const steg = ts.map(x => {
    const d = x && x.data && x.data.instant && x.data.instant.details || {};
    return { tid: ms(x && x.time), t: d.air_temperature, rh: d.relative_humidity, p: d.air_pressure_at_sea_level };
  });
  return rad(steg, ms(j.properties.meta && j.properties.meta.updated_at), nu);
}

function tolkaSmhi(j, nu) {
  const ts = j && Array.isArray(j.timeSeries) ? j.timeSeries : null;
  if (!ts) throw new Error('oväntat svar från SMHI');
  const steg = ts.map(x => {
    const d = x && x.data || {};
    return { tid: ms(x && x.time), t: d.air_temperature, rh: d.relative_humidity, p: d.air_pressure_at_mean_sea_level };
  });
  return rad(steg, ms(j.referenceTime), nu);
}

// meta kan saknas (null): då sparas prognosen utan tiden den gjordes.
function tolkaOpenMeteo(j, meta, nu) {
  const h = j && j.hourly;
  if (!h || !Array.isArray(h.time)) throw new Error('oväntat svar från Open-Meteo');
  const steg = h.time.map((s, i) => ({ tid: tal(s) ? s * 1000 : null, t: (h.temperature_2m || [])[i], rh: (h.relative_humidity_2m || [])[i], p: (h.surface_pressure || [])[i] }));
  const ini = meta && tal(meta.last_run_initialisation_time) ? meta.last_run_initialisation_time * 1000 : null;
  return rad(steg, ini, nu);
}

const KALLOR = {
  yr: async (io, nu) => tolkaYr(await io.hamta(YR_URL, { 'User-Agent': AVSANDARE }), nu),
  smhi: async (io, nu) => tolkaSmhi(await io.hamta(SMHI_URL, {}), nu),
  openmeteo: async (io, nu) => {
    const j = await io.hamta(OM_URL, {});
    let meta = null;
    try { meta = await io.hamta(OM_META_URL, {}); } catch (e) { /* prognosen sparas ändå */ }
    return tolkaOpenMeteo(j, meta, nu);
  }
};

function nyckel(nu) {
  const d = new Date(nu), z = n => String(n).padStart(2, '0');
  return d.getUTCFullYear() + z(d.getUTCMonth() + 1) + z(d.getUTCDate()) + z(d.getUTCHours());
}

// Felets text, kort och utan adresser.
const felText = e => String(e && e.message || e || 'okänt').replace(/https?:\/\/\S+/g, '').slice(0, 120);

/* En körning. Varje källa hämtas för sig: går en inte, sparas de andra.
   Allt sparas i en skrivning. Svarar { sparade: [...], fel: { källa: text } }. */
async function korningLogg(io, nu) {
  const k = nyckel(nu), upd = {}, sparade = [], fel = {};
  await Promise.all(Object.entries(KALLOR).map(async ([namn, f]) => {
    try { upd['prognosLogg/' + namn + '/' + k] = await f(io, nu); sparade.push(namn); }
    catch (e) { fel[namn] = felText(e); }
  }));
  sparade.sort();
  upd['prognosLogg/senast'] = Object.keys(fel).length ? { ts: nu, fel } : { ts: nu };
  await io.skriv(upd);
  return { sparade, fel };
}

module.exports = { korningLogg, tolkaYr, tolkaSmhi, tolkaOpenMeteo, nyckel, AVSANDARE, YR_URL, SMHI_URL, OM_URL, OM_META_URL, TIMMAR };
