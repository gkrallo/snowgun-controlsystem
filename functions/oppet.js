/* Öppettider och stängningar: räkningen.

   Ordinarie öppettider + stängningar = det som står överst på Spårkartan.
   Räkningen behövs på tre ställen, som måste räkna lika: i Snökoll (där
   administratören stänger spåret), på Spårkartan (där gästen läser raden) och
   i funktionen som skickar notiser. Den står därför i en fil utan något annat
   i sig, och ett prov (test/oppet.test.mjs) håller ihop kopiorna.

   Allt räknas i svensk tid, också när telefonen eller servern står i en annan
   tidszon, och över bytet mellan sommartid och vintertid. Därför används
   aldrig datorns egen klocka för dag och klockslag (getHours och liknande).

   Beslutat av Kristian 13 december 2026, se docs/forslag-oppettider.md:
   en stängning gäller hela spåret eller delar av det; är delar stängda står
   spåret som öppet ("Delvis öppet till 22"); pistning och säsongens slut
   gäller alltid hela spåret; "Säsongen är slut" är en egen anledning utan
   öppningstid; raden förvarnar upp till sju dygn i förväg.

   Data, som den ligger under /publikt/oppet (alla kan läsa, bara
   administratörer skriver; aldrig vem som stängde):
     ord                { fran, till, t }   minuter från midnatt, svensk tid
     stangning/{id}     { orsak, omf, fran, till?, rad?, notis?, t }
   fran och till på en stängning är ögonblick (ms). Saknas till betyder det
   "vet inte än". notis står bara där när den är avstängd (false). */
const Oppettid = (() => {
  const MIN = 60e3, TIM = 3600e3, DYGN = 24 * TIM;
  const RESERV = { fran: 360, till: 1320 };   // 06–22 tills något är inställt
  const RAD_MAX = 120;
  const FORVARNA_MS = 7 * DYGN;               // raden förvarnar upp till sju dygn i förväg
  const DAGAR = ['söndag', 'måndag', 'tisdag', 'onsdag', 'torsdag', 'fredag', 'lördag'];
  const KORT = ['sön', 'mån', 'tis', 'ons', 'tors', 'fre', 'lör'];
  const ORSAKER = {
    sno:    { namn: 'Snöproduktion',    for: 'för snöproduktion',    pagar: 'Snöproduktion pågår.' },
    brist:  { namn: 'Snöbrist',         for: 'på grund av snöbrist', pagar: 'Det är för lite snö i spåret.' },
    even:   { namn: 'Evenemang',        for: 'för ett evenemang',    pagar: 'Ett evenemang pågår.' },
    pist:   { namn: 'Pistning',         for: 'för pistning',         pagar: 'Pistmaskinen arbetar i spåret.', baraHela: true },
    annat:  { namn: 'Annat',            for: '',                     pagar: '' },
    sasong: { namn: 'Säsongen är slut', for: '',                     pagar: '', baraHela: true },
  };

  /* ---------- Svensk tid ---------- */
  const fmt = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  // Dag och klockslag i Sverige vid ögonblicket t. dygn är dagens nummer (hela dygn sedan 1970), vd veckodagen (0 = söndag).
  function sv(t) {
    const p = {};
    for (const x of fmt.formatToParts(new Date(t))) p[x.type] = +x.value;
    const dygn = Date.UTC(p.year, p.month - 1, p.day) / DYGN;
    return { dygn, min: p.hour * 60 + p.minute, sek: p.second, dag: p.day, man: p.month, vd: new Date(dygn * DYGN).getUTCDay() };
  }
  // Ögonblicket då klockan i Sverige är minuter efter midnatt, dagen med numret dygn.
  function svTid(dygn, minuter) {
    const vagg = dygn * DYGN + minuter * MIN;
    const skift = u => { const p = sv(u); return p.dygn * DYGN + p.min * MIN + p.sek * 1000 - Math.floor(u / 1000) * 1000; };
    return vagg - skift(vagg - skift(vagg));
  }
  function minPaDygnet(t) { return sv(t).min; }
  function dagarEmellan(t, ref) { return sv(t).dygn - sv(ref).dygn; }

  /* ---------- Databasens värde blir ett läge att räkna på ---------- */
  // o = det som står under /publikt/oppet, eller null. Det som inte går att
  // tolka hoppas över: reglerna släpper inte in det, men en rad som ändå är
  // trasig får inte bli till en stängning "tills vidare".
  function ur(o) {
    const heltal = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
    const r = o && o.ord, satt = !!(r && heltal(r.fran, 0, 1439) && heltal(r.till, 1, 1440) && r.till > r.fran);
    const ord = satt ? { fran: r.fran, till: r.till } : { fran: RESERV.fran, till: RESERV.till };
    const stang = [];
    for (const [id, s] of Object.entries((o && o.stangning) || {})) {
      if (!s || typeof s !== 'object' || !Object.prototype.hasOwnProperty.call(ORSAKER, s.orsak) || !Number.isFinite(s.fran)) continue;
      if (s.till != null && !(Number.isFinite(s.till) && s.till > s.fran)) continue;
      stang.push({ id, orsak: s.orsak, omf: s.omf === 'delar' && !ORSAKER[s.orsak].baraHela ? 'delar' : 'hela', fran: s.fran, till: s.till == null ? null : s.till,
        rad: typeof s.rad === 'string' ? s.rad.trim().slice(0, RAD_MAX) : '', notis: s.notis !== false });
    }
    stang.sort((a, b) => a.fran - b.fran || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    return { ord, satt, stang };
  }

  /* ---------- Räkningen: ordinarie tider + stängningar = läget ---------- */
  function ordOppet(L, t) { const m = minPaDygnet(t); return m >= L.ord.fran && m < L.ord.till; }
  // Hela spåret eller delar av det. Bara en stängning av hela spåret gör att
  // spåret står som stängt; är delar stängda är spåret öppet, med en rad om det.
  function hel(s) { return s.omf !== 'delar'; }
  function galler(s, t) { return s.fran <= t && (s.till == null || t < s.till); }
  function stangdAv(L, t) { return L.stang.find(s => hel(s) && galler(s, t)) || null; }
  function delvisAv(L, t) { return L.stang.find(s => !hel(s) && galler(s, t)) || null; }
  // Säsongen är slut: en stängning utan öppningstid, som går före alla andra.
  function arSasong(s) { return s.orsak === 'sasong'; }
  function sasongAv(L, t) { return L.stang.find(s => arSasong(s) && galler(s, t)) || null; }
  // Stängningen som gäller vid t, för knapparna hos administratören.
  function aktiv(L, t) { return sasongAv(L, t) || stangdAv(L, t) || delvisAv(L, t); }
  // Är spåret öppet för åkning vid t? Delar som är stängda räknas som öppet.
  function oppetVid(L, t) { return ordOppet(L, t) && !stangdAv(L, t); }
  // Första ordinarie öppningen efter t, när t ligger utanför de ordinarie tiderna
  // (eller, inom dem, nästa dags öppning).
  function nastaOrdOppning(L, t) { const p = sv(t); return svTid(p.min < L.ord.fran ? p.dygn : p.dygn + 1, L.ord.fran); }
  // När spåret öppnar härnäst, sett från t: efter stängningen som gäller, och
  // inte förrän de ordinarie tiderna börjar. null = det är inte bestämt.
  function nastaOppning(L, t) {
    let c = t;
    for (let i = 0; i < 80; i++) {
      const s = stangdAv(L, c);
      if (s) { if (s.till == null) return null; c = s.till; continue; }
      if (!ordOppet(L, c)) { c = nastaOrdOppning(L, c); continue; }
      return c;
    }
    return null;
  }
  // När spåret stänger härnäst, givet att det är öppet vid t: dagens ordinarie
  // stängning, eller en stängning av hela spåret som börjar före den.
  function nastaStangning(L, t) {
    const ord = svTid(sv(t).dygn, L.ord.till);
    const s = L.stang.filter(x => hel(x) && x.fran > t && x.fran < ord)[0];
    return s ? { t: s.fran, s } : { t: ord, s: null };
  }
  // Nästa stängning som inte har börjat; med baraHela bara de som gäller hela spåret.
  function kommande(L, t, baraHela) { return L.stang.filter(x => x.fran > t && (!baraHela || hel(x)))[0] || null; }
  // Ligger stängningen k över en annan som pågår eller kommer? Säsongens slut
  // går före det som redan är inlagt, och krockar därför inte med det.
  function krock(L, k, nu) {
    const slut = x => x.till == null ? Infinity : x.till;
    return k.orsak !== 'sasong' && L.stang.some(s => s.id !== k.id && slut(s) > nu && s.fran < slut(k) && k.fran < slut(s));
  }

  /* ---------- Tider som text ---------- */
  function tva(n) { return String(n).padStart(2, '0'); }
  function mm(m) { return tva(Math.floor(m / 60)) + (m % 60 ? ':' + tva(m % 60) : ''); }      // 06, 22, 06:30
  function kl(t) { const m = minPaDygnet(t); return tva(Math.floor(m / 60)) + ':' + tva(m % 60); }  // 20:00
  function klKort(t) { return mm(minPaDygnet(t)); }                                              // 20
  function ordText(L) { return mm(L.ord.fran) + '–' + mm(L.ord.till); }
  function datum(t) { const p = sv(t); return p.dag + '/' + p.man; }
  // "lördag 20:00", med datum när dagen ligger mer än sex dygn från ref.
  function narAbs(t, ref) { return DAGAR[sv(t).vd] + (Math.abs(dagarEmellan(t, ref)) > 6 ? ' ' + datum(t) : '') + ' ' + kl(t); }
  function datKort(t) { return KORT[sv(t).vd] + ' ' + datum(t) + ' ' + kl(t); }
  function idagOrd(t) { return minPaDygnet(t) >= 17 * 60 ? 'i kväll' : 'i dag'; }
  // "06", "i morgon 06", "tisdag 06", sett från ref.
  function oppnarOrd(t, ref) {
    const dd = dagarEmellan(t, ref);
    if (dd === 0) return klKort(t);
    if (dd === 1) return 'i morgon ' + klKort(t);
    return DAGAR[sv(t).vd] + (dd > 6 ? ' ' + datum(t) : '') + ' ' + klKort(t);
  }
  function spann(s) {
    if (s.till == null) return datKort(s.fran) + ' – tills vidare';
    return sv(s.fran).dygn === sv(s.till).dygn ? datKort(s.fran) + '–' + kl(s.till) : datKort(s.fran) + ' – ' + datKort(s.till);
  }

  /* Texten appen skriver själv om stängningen s, sedd vid tiden t. Den går ut
     i notisen, delas till Facebook och står som förvarning på Spårkartan
     dagarna innan. Öppningen är den riktiga: slutar stängningen på natten
     öppnar spåret vid nästa ordinarie öppning. */
  function mening(L, s, t) {
    if (arSasong(s)) return t < s.fran ? 'Säsongen slutar ' + narAbs(s.fran, t) + '.' : 'Säsongen är slut.';
    const o = ORSAKER[s.orsak], f = o.for ? ' ' + o.for : '', del = !hel(s);
    const opp = s.till == null ? null : nastaOppning(L, s.till);
    const slut = opp == null ? (del ? 'Vi säger till här när hela spåret är öppet igen.' : 'Vi säger till här när spåret öppnar igen.')
      : (del ? 'Hela spåret öppet igen ' : 'Öppnar ') + narAbs(opp, t) + '.';
    return (del ? 'Delar av spåret stängda' : 'Stängt') + f + (t < s.fran ? ' från ' + narAbs(s.fran, t) : '') + '. ' + slut;
  }

  /* Läget vid tiden t: det som står överst på Spårkartan. klass är ett av
     oppet, delvis, snart, stangt, natt och sasong; oppet säger om spåret går
     att åka i (också när delar är stängda). */
  function status(L, t) {
    // Säsongen är slut: raden lovar ingen tid, vad som än är inlagt i övrigt.
    const sas = sasongAv(L, t);
    if (sas) return { klass: 'sasong', oppet: false, rubrik: 'Stängt för säsongen', text: 'Vi säger till här när spåret öppnar igen.', rad: sas.rad };
    const s = stangdAv(L, t);
    if (s) {
      const opp = nastaOppning(L, t), o = ORSAKER[s.orsak];
      return { klass: 'stangt', oppet: false, rubrik: opp == null ? 'Stängt tills vidare' : 'Stängt – öppnar ' + oppnarOrd(opp, t),
        text: [o.pagar, opp == null ? 'Vi säger till här när spåret öppnar igen.' : ''].filter(Boolean).join(' '), rad: s.rad };
    }
    const dl = delvisAv(L, t), k = kommande(L, t), forvarna = k && k.fran - t <= FORVARNA_MS;
    // Under raden: delar som är stängda nu, annars förvarningen om nästa stängning.
    const u = dl || (forvarna ? k : null), under = u ? mening(L, u, t) : '', urad = u ? u.rad : '';
    if (!ordOppet(L, t)) {
      const opp = nastaOppning(L, t);
      // Natt som vanligt, om inte en stängning av hela spåret tar vid innan det hinner öppna.
      if (opp === nastaOrdOppning(L, t)) return { klass: 'natt', oppet: false, rubrik: 'Stängt för natten – öppnar ' + klKort(opp), text: under, rad: urad };
      const kh = kommande(L, t, true);
      return { klass: 'stangt', oppet: false, rubrik: opp == null ? (arSasong(kh) ? 'Stängt för säsongen' : 'Stängt tills vidare') : 'Stängt – öppnar ' + oppnarOrd(opp, t), text: mening(L, kh, t), rad: kh.rad };
    }
    const n = nastaStangning(L, t);
    if (n.s) {   // en stängning börjar i dag, före den ordinarie stängningen
      const kvar = Math.round((n.t - t) / MIN), opp = nastaOppning(L, n.t), o = ORSAKER[n.s.orsak];
      return { klass: 'snart', oppet: true, rubrik: 'Stänger ' + klKort(n.t) + ' ' + idagOrd(n.t) + (n.s.orsak === 'annat' ? '' : ' – ' + o.namn.toLowerCase()),
        text: (kvar <= 60 ? kvar + (kvar === 1 ? ' minut kvar. ' : ' minuter kvar. ') : '') + (arSasong(n.s) ? 'Det är säsongens sista dag.' : opp == null ? 'Det är inte bestämt när spåret öppnar igen.' : 'Öppnar igen ' + narAbs(opp, t) + '.'), rad: n.s.rad };
    }
    // Den ordinarie stängningen: "till 22", "till 24" när spåret stänger vid midnatt, och ingen tid när det är öppet dygnet runt.
    const till = L.ord.fran === 0 && L.ord.till === 1440 ? '' : ' till ' + mm(L.ord.till);
    // Delar av spåret är stängda: spåret är öppet, och raden säger att det inte är hela.
    if (dl) return { klass: 'delvis', oppet: true, rubrik: 'Delvis öppet' + till, text: under, rad: urad };
    return { klass: 'oppet', oppet: true, rubrik: till ? 'Öppet' + till : 'Öppet dygnet runt', text: under, rad: urad };
  }

  return { MIN, TIM, DYGN, RESERV, RAD_MAX, FORVARNA_MS, DAGAR, KORT, ORSAKER, sv, svTid, minPaDygnet, dagarEmellan, ur, ordOppet, hel, galler, stangdAv, delvisAv, arSasong, sasongAv, aktiv,
    oppetVid, nastaOrdOppning, nastaOppning, nastaStangning, kommande, krock, mm, kl, klKort, ordText, datum, narAbs, datKort, idagOrd, oppnarOrd, spann, mening, status };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Oppettid;
