'use strict';
/* ==========================================================================
   SKIDVÄDRET: prognosen timme för timme, 48 timmar framåt. Bara räkning,
   ingen ritning (den ligger i prognos.js). Bygger på rakna.js.

   Prognosen är samma hämtning som rutan "Väder nu" (VADER_URL i rakna.js):
   Open-Meteo, spårets mittpunkt. För Norden är det MET Nordic (1 km) i
   två och ett halvt dygn, så 48 timmar ligger helt i den fina prognosen.
   MET Nordic har ingen sikt och ingen nederbördsrisk: de fylls på ur en
   grövre modell, och dimma (kod 45 och 48) ger den aldrig. Dimman läses
   därför ur sikten.

   TIDERNA är sekunder sedan 1970 (timeformat=unixtime). Utan det kommer de
   som text utan tidszon, webbläsaren läser dem som telefonens tid och hela
   prognosen hamnar en till två timmar fel. Det hände i Snöprognos. Kommer
   tiderna som text visas ingen prognos alls.
   ========================================================================== */
const PROGNOS_TIM=48;
const TIMME=3600000;
// Open-Meteo räknar 7 cm snö på 10 mm vatten.
const SNO_CM_PER_MM=0.7;
// Spårets mittpunkt, samma som i adressen till prognosen. Solen och månen räknas för den.
const SPAR_PUNKT=(()=>{const m=/latitude=([\d.]+)&longitude=([\d.]+)/.exec(VADER_URL); return {lat:+m[1], lon:+m[2]};})();

/* ---------- prognosen ur Open-Meteos svar ---------- */
/* Temperatur, vind, moln och sikt gäller klockslaget. Nederbörd, snöfall,
   byar, risk och solskenstid gäller timmen FÖRE klockslaget. Kolumnen "17"
   i remsan är timmen 17–18, så de värdena tas ur nästa rad. Annars börjar
   regnet en timme för sent i prognosen. */
function prognosUrSvar(j){
  const h=j&&j.hourly; if(!h||!Array.isArray(h.time))return null;
  const f=(a,i)=>Array.isArray(a)&&Number.isFinite(a[i])?a[i]:null, T=[];
  for(let i=0;i<h.time.length;i++){
    const t=h.time[i], luft=f(h.temperature_2m,i); if(!Number.isFinite(t)||luft==null)continue;
    const n=h.time[i+1]-t===3600?i+1:-1, dag=f(h.is_day,i);
    T.push({t:t*1000, luft, kanns:f(h.apparent_temperature,i), kod:f(h.weather_code,i), moln:f(h.cloud_cover,i), sikt:f(h.visibility,i),
      vind:f(h.wind_speed_10m,i), rikt:f(h.wind_direction_10m,i), dag:dag==null?null:dag===1,
      ned:f(h.precipitation,n), sno:f(h.snowfall,n), risk:f(h.precipitation_probability,n), byar:f(h.wind_gusts_10m,n), sol:f(h.sunshine_duration,n)});
  }
  if(!T.length)return null;
  const d=j.daily, S=[];
  if(d&&Array.isArray(d.sunrise)&&Array.isArray(d.sunset))for(let i=0;i<d.sunrise.length;i++)if(Number.isFinite(d.sunrise[i])&&Number.isFinite(d.sunset[i])&&d.sunset[i]>d.sunrise[i])S.push({upp:d.sunrise[i]*1000, ned:d.sunset[i]*1000});
  return {tim:T, sol:S};
}
/* Timmarna från den som pågår och 48 framåt, i en följd utan luckor. Varje
   timme får sin svenska timme (tl), sin dag (dg) och om spåret är öppet
   (op). null när prognosen är för kort eller börjar i framtiden (då går
   telefonens klocka fel, eller så är det inte en prognos för nu).
   O = öppettiderna och stängningarna (oppetUr i rakna.js). En timme räknas
   som öppen bara om spåret är öppet hela timmen, så att bästa stunden
   aldrig hamnar i en timme då spåret stänger. stangd = timmen ligger i en
   stängning av hela spåret, till skillnad från en vanlig natt. */
function prognosTimmar(P,nu,antal=PROGNOS_TIM,O=ORD_RESERV){
  if(!P||!Array.isArray(P.tim))return null;
  const T=[];
  for(const h of P.tim){
    if(h.t<=nu-TIMME)continue;
    if(T.length&&h.t-T[T.length-1].t!==TIMME)break;
    const tl=Math.floor(timmeSverige(h.t)+1e-9);
    T.push({...h, tl, dg:dagSverige(h.t), op:oppet(h.t,O)&&oppet(h.t+TIMME-60000,O), stangd:!!(Oppettid.stangdAv(O,h.t)||Oppettid.stangdAv(O,h.t+TIMME-60000))});
    if(T.length>=antal)break;
  }
  if(T.length<12||T[0].t>nu+30*60000)return null;
  return T;
}

/* ---------- vad en timme är för väder ---------- */
/* Sorten räknas ur hur mycket av nederbörden som är snö, inte ur
   väderkoden: koden skiljer inte snöblandat från regn. Under 0,1 mm räknas
   som uppehåll. */
function nederbord(h){
  const mm=h.ned; if(!(mm>=0.1))return null;
  const cm=h.sno>0?h.sno:0, andel=Math.min(1,cm/SNO_CM_PER_MM/mm);
  return {slag:andel>=.8?'sno':andel<=.2?'regn':'blandat', mm, cm};
}
const dimma=h=>h.kod===45||h.kod===48||(h.sikt!=null&&h.sikt<1000);
const aska=h=>h.kod!=null&&h.kod>=95;
function himmel(h){
  if(h.kod===0||h.kod===1)return 'klart';
  if(h.kod===2)return 'halvklart';
  if(h.kod!=null)return 'mulet';
  if(h.moln==null)return null;
  return h.moln<=25?'klart':h.moln<=75?'halvklart':'mulet';
}
// SMHI:s ord för medelvinden.
const vindOrd=v=>v<0.5?'vindstilla':v<3.5?'svag vind':v<8?'måttlig vind':v<14?'frisk vind':'hård vind';
const RIKTNING=['nord','nordost','ost','sydost','syd','sydväst','väst','nordväst'];
const riktOrd=g=>Number.isFinite(g)?RIKTNING[Math.round(((g%360)+360)%360/45)%8]:'';
// Plustecknet skrivs ut: runt noll är det tecknet skidåkaren tittar efter.
const grad=x=>(Math.round(x)>0?'+':'')+tal(x)+'°';
function tempText(a,b){
  a=Math.round(a); b=Math.round(b);
  return a===b?grad(a):(a>0?'+':'')+tal(a)+' till '+grad(b);
}

/* ---------- solen och månen ----------
   Open-Meteo har inte månen. Den räknas här med astronomins vanliga
   förenklade formler (medelbanor med de största störningarna): fasen
   stämmer på någon procent och höjden på någon grad, vilket räcker för att
   säga om månen är uppe och hur mycket av den som lyser. Solens höjd
   räknas på samma sätt, för exemplen och som kontroll mot Open-Meteos
   soluppgång. Inget bibliotek. */
const RAD=Math.PI/180, EKL=RAD*23.4397;
const dagarJ2000=ms=>ms/864e5-10957.5;
const rekt=(l,b)=>Math.atan2(Math.sin(l)*Math.cos(EKL)-Math.tan(b)*Math.sin(EKL),Math.cos(l));
const dekl=(l,b)=>Math.asin(Math.sin(b)*Math.cos(EKL)+Math.cos(b)*Math.sin(EKL)*Math.sin(l));
function solLage(d){
  const M=RAD*(357.5291+0.98560028*d), C=RAD*(1.9148*Math.sin(M)+0.02*Math.sin(2*M)+0.0003*Math.sin(3*M)), L=M+C+RAD*102.9372+Math.PI;
  return {ra:rekt(L,0), dec:dekl(L,0)};
}
function manLage(d){
  const L=RAD*(218.316+13.176396*d), M=RAD*(134.963+13.064993*d), F=RAD*(93.272+13.229350*d), l=L+RAD*6.289*Math.sin(M), b=RAD*5.128*Math.sin(F);
  return {ra:rekt(l,b), dec:dekl(l,b), avst:385001-20905*Math.cos(M)};
}
// Höjden över horisonten i grader, sedd från spåret.
function hojdOver(d,k,p){
  const H=RAD*(280.16+360.9856235*d)+RAD*p.lon-k.ra, f=RAD*p.lat;
  return Math.asin(Math.sin(f)*Math.sin(k.dec)+Math.cos(f)*Math.cos(k.dec)*Math.cos(H))/RAD;
}
const solHojd=(ms,p=SPAR_PUNKT)=>{const d=dagarJ2000(ms); return hojdOver(d,solLage(d),p);};
/* Månen: andel = hur mycket av skivan som lyser (0 nymåne, 1 fullmåne),
   vaxer = på väg mot fullmåne, hojd = grader över horisonten. Månen är så
   nära att den syns nästan en grad lägre från jordytan än från jordens
   mitt (parallaxen), och det är med. */
function mane(ms,p=SPAR_PUNKT){
  const d=dagarJ2000(ms), s=solLage(d), m=manLage(d), SOLAVST=149598000;
  const v=Math.acos(Math.sin(s.dec)*Math.sin(m.dec)+Math.cos(s.dec)*Math.cos(m.dec)*Math.cos(s.ra-m.ra));
  const inf=Math.atan2(SOLAVST*Math.sin(v),m.avst-SOLAVST*Math.cos(v));
  const sida=Math.atan2(Math.cos(s.dec)*Math.sin(s.ra-m.ra),Math.sin(s.dec)*Math.cos(m.dec)-Math.cos(s.dec)*Math.sin(m.dec)*Math.cos(s.ra-m.ra));
  const h=hojdOver(d,m,p);
  return {andel:(1+Math.cos(inf))/2, vaxer:sida<0, hojd:h-0.95*Math.cos(h*RAD)};
}
const manFas=a=>a<.03?'nymåne':a<.35?'månskära':a<.65?'halvmåne':a<.97?'nästan full':'fullmåne';
/* Månsken: mörkt, klart, månen minst halv och en bit upp på himlen. Mitt i
   timmen, eftersom timmen i remsan är hela timmen. */
const MANSKEN={andel:.5, hojd:8};
function mansken(h){
  if(h.dag!==false||himmel(h)!=='klart'||dimma(h)||nederbord(h))return false;
  const m=mane(h.t+TIMME/2); return m.andel>=MANSKEN.andel&&m.hojd>=MANSKEN.hojd;
}
/* Symbolen för en timme: typ, styrka 1–3 för nederbörd, om det är natt,
   och månen (när den syns) för en klar natt. */
function symbol(h){
  const natt=h.dag===false, N=nederbord(h), m=natt?mane(h.t+TIMME/2):null, man=m&&m.hojd>0&&m.andel>=.04?{andel:m.andel, vaxer:m.vaxer}:null;
  if(aska(h))return {typ:'aska', styrka:2, natt, mane:null};
  if(N)return {typ:N.slag, styrka:N.mm<0.5?1:N.mm<2?2:3, natt, mane:null};
  if(dimma(h))return {typ:'dimma', styrka:0, natt, mane:null};
  const s=himmel(h)||'mulet';
  return {typ:s, styrka:0, natt, mane:s==='mulet'?null:man};
}

/* ---------- klartexten ----------
   En mening om den del av dagen som pågår eller kommer närmast, och en
   kortare om det som följer. Dagen delas efter öppettiden: förmiddag till
   12, eftermiddag till 17, kväll till stängning. Stängda timmar nämns inte.

   OMDÖMET är väder, inte spårens skick: regn och töväder sägs först, sedan
   snöfall, blåst och sträng kyla. "Fint skidväder" är minusgrader ned till
   −12, svag eller måttlig vind och ingen nederbörd att tala om. Runt noll
   heter det "Runt nollan", inte fint. Gränserna
   är valda med omdöme, inte uppmätta. Ändras de: ändra här, på ett ställe. */
const DAGDEL=[[0,12,'förmiddag'],[12,17,'eftermiddag'],[17,24,'kväll']];   // bara öppna timmar räknas, så dygnets ändar spelar ingen roll
const dagdelAv=tl=>DAGDEL.findIndex(([a,b])=>tl>=a&&tl<b);
const GRANS={regn:.3, sno:1, byar:15, vind:10, lugnt:5.5, bister:-18, to:3, plus:.5, kallt:-12};
const veckodag=ms=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm',weekday:'long'}).format(new Date(ms));
function perioder(T){
  const ut=[];
  for(const h of T){
    if(!h.op)continue;
    const del=dagdelAv(h.tl), s=ut[ut.length-1];
    if(s&&s.dg===h.dg&&s.del===del)s.tim.push(h); else ut.push({dg:h.dg, del, tim:[h]});
  }
  return ut;
}
// "i kväll", "i eftermiddag och kväll", "i morgon förmiddag", "i morgon", "på fredag kväll".
function narDelar(delar,nu){
  const dn=delar[0].dg-dagSverige(nu), namn=delar.map(p=>DAGDEL[p.del][2]);
  const dag=dn===0?'i dag':dn===1?'i morgon':'på '+veckodag(delar[0].tim[0].t);
  if(delar.length===DAGDEL.length)return dag;
  const d=namn.length>1?namn.slice(0,-1).join(', ')+' och '+namn[namn.length-1]:namn[0];
  return dn===0?'i '+d:dag+' '+d;
}
function sammanfatta(tim){
  const varden=k=>tim.map(h=>h[k]).filter(Number.isFinite), min=a=>a.length?Math.min(...a):null, max=a=>a.length?Math.max(...a):null;
  const N=tim.map(nederbord), vat=[], sn=[]; let blott=0, snoCm=0, blandat=0;
  N.forEach((x,i)=>{ if(!x)return; if(x.slag==='sno'){sn.push(i); snoCm+=x.cm;} else {vat.push(i); blott+=x.mm; if(x.slag==='blandat')blandat++;} });
  const H=tim.map(himmel).filter(Boolean), snitt=H.length?H.reduce((s,x)=>s+(x==='klart'?0:x==='halvklart'?1:2),0)/H.length:2;
  return {n:tim.length, tmin:min(varden('luft')), tmax:max(varden('luft')), kmin:min(varden('kanns')), vmax:max(varden('vind'))||0, bmax:max(varden('byar'))||0,
    blott, snoCm, vat, sn, blandat:blandat>vat.length/2, aska:tim.some(aska), dimTim:tim.filter(dimma).length,
    himmel:snitt<.5?'klart':snitt<1.5?'växlande molnighet':'mulet',
    ljust:tim.filter(h=>h.dag).length>tim.length/2, sol:tim.reduce((s,h)=>s+(h.sol||0),0)/3600, mansken:tim.filter(mansken).length};
}
function omdome(s){
  if(s.aska)return 'Åska';
  if(s.blott>=GRANS.regn)return s.blandat?'Snöblandat regn':'Regn';
  if(s.snoCm>=GRANS.sno||s.sn.length>=s.n/2)return 'Snöfall';
  if(s.bmax>=GRANS.byar||s.vmax>=GRANS.vind)return 'Blåsigt';
  if(s.kmin!=null&&s.kmin<=GRANS.bister)return 'Bitande kallt';
  if(s.tmax>=GRANS.to)return 'Töväder';
  if(s.dimTim>=s.n/2)return 'Dimmigt';
  if(s.tmax>GRANS.plus)return 'Milt';
  // Noll grader är inte fint skidväder hur lugnt det än är: det sägs som det är.
  if(s.tmax>=-GRANS.plus)return 'Runt nollan';
  if(s.tmin<GRANS.kallt)return 'Kallt';
  if(s.vmax<GRANS.lugnt)return 'Fint skidväder';
  return 'Lite blåsigt';
}
const kl=tl=>String(((tl%24)+24)%24);
// När nederbörden faller inom perioden: "från kl. 17", "till kl. 15", "kl. 13–16", eller inget när den faller hela tiden.
function narFaller(idx,tim){
  const f=idx[0], l=idx[idx.length-1], n=tim.length;
  if(f===0&&l===n-1)return '';
  if(l===n-1)return 'från kl. '+kl(tim[f].tl);
  if(f===0)return 'till kl. '+kl(tim[l].tl+1);
  return 'kl. '+kl(tim[f].tl)+'–'+kl(tim[l].tl+1);
}
function vaderDelar(s,tim,omd,kort){
  // "Runt nollan: 0°" säger samma sak två gånger.
  const d=omd==='Runt nollan'&&Math.round(s.tmin)===0&&Math.round(s.tmax)===0?[]:[tempText(s.tmin,s.tmax)];
  if(!kort&&s.kmin!=null&&s.kmin<=s.tmin-4)d.push('känns som '+grad(s.kmin));
  d.push(vindOrd(s.vmax)+(s.bmax>=10&&s.bmax-s.vmax>=4?' med byar på '+Math.round(s.bmax)+' m/s':''));
  const allt=[...s.vat,...s.sn].sort((a,b)=>a-b);
  if(allt.length){
    const nar=narFaller(allt,tim), med=x=>x+(nar?' '+nar:'');
    if(omd==='Regn'||omd==='Snöblandat regn'){
      // Slutar regnet före periodens slut är det uppehållet som är nyheten.
      if(allt[0]===0&&allt[allt.length-1]<tim.length-1)d.push('uppehåll från kl. '+kl(tim[allt[allt.length-1]].tl+1)); else if(nar)d.push(nar);
    }
    else if(omd==='Snöfall')d.push(med(s.snoCm>=1.5?'omkring '+Math.round(s.snoCm)+' cm nysnö':'någon centimeter nysnö'));
    else d.push(med(s.vat.length?(s.blandat?'lite snöblandat regn':'lite regn'):'lätt snöfall'));
  }
  else if(omd!=='Dimmigt'){
    if(s.dimTim)d.push('dimma tidvis');
    else if(s.himmel==='klart')d.push(s.ljust&&s.sol>=s.n/2?'sol':s.mansken>=s.n/2?'klart med månsken':'klart');
    else d.push(s.himmel);
  }
  return d;
}
const lista=d=>d.length>2?d.slice(0,-1).join(', ')+' och '+d[d.length-1]:d.join(' och ');
function meningOm(tim,nar,kort){
  const s=sammanfatta(tim), o=omdome(s), d=vaderDelar(s,tim,o,kort);
  return kort?stor(nar)+': '+o.toLowerCase()+', '+lista(d)+'.':o+' '+nar+': '+lista(d)+'.';
}

/* Bästa stunden: tre öppna timmar i följd med bäst väder. Poängen är ett
   sätt att väga ihop det, inget mått: minusgrader ned till −10 och svag
   vind ger fullt, regn drar mest, dagsljus, sol och månsken ger lite extra.
   Är vädret jämnt hela tiden sägs ingen stund, och är det bästa ändå
   dåligt sägs ingen heller. */
function poang(h){
  let p=100; const N=nederbord(h);
  if(h.luft>-1)p-=(h.luft+1)*12; else if(h.luft<-10)p-=(-10-h.luft)*4;
  if(h.kanns!=null&&h.kanns<-15)p-=(-15-h.kanns)*3;
  if(h.vind>3)p-=(h.vind-3)*6;
  if(h.byar>10)p-=(h.byar-10)*3;
  if(N)p-=N.slag==='sno'?8+N.mm*10:40+N.mm*20;
  if(dimma(h))p-=10;
  if(h.dag)p+=6;
  if(h.sol>=1800)p+=6;
  if(mansken(h))p+=4;
  return Math.max(0,p);
}
const BAST={timmar:3, minst:60, skillnad:8};
function bastaStund(T){
  let b=null, samst=Infinity;
  for(let i=0;i+BAST.timmar<=T.length;i++){
    const F=T.slice(i,i+BAST.timmar);
    if(!F.every(h=>h.op&&h.dg===F[0].dg))continue;
    const p=F.reduce((s,h)=>s+poang(h),0)/F.length;
    samst=Math.min(samst,p);
    if(!b||p>b.p+1e-9)b={p, tim:F, t0:F[0].t, t1:F[F.length-1].t+TIMME};
  }
  return b&&b.p>=BAST.minst&&b.p-samst>=BAST.skillnad?b:null;
}
function bastText(b,nu){
  const s=sammanfatta(b.tim), dn=b.tim[0].dg-dagSverige(nu), a=b.tim[0].tl, till=kl(b.tim[b.tim.length-1].tl+1);
  const nar=b.t0<=nu?'nu och till kl. '+till:(dn===0?'i dag':dn===1?'i morgon':'på '+veckodag(b.t0))+' kl. '+kl(a)+'–'+till;
  const v=vaderDelar(s,b.tim,'',true), d=[v[0],v[v.length-1]];
  return 'Bäst skidväder '+nar+': '+d.join(', ')+'.';
}
/* Det sidan säger överst i prognosen. rubrik = meningen om nu eller närmast,
   sedan = det som följer (resten av dagen, annars nästa dag), bast = bästa
   stunden eller null. */
function skidvader(T,nu){
  const P=perioder(T); if(!P.length)return null;
  // En dagdel med bara den pågående timmen kvar hoppas över: den är snart slut.
  const i=P[0].tim.length===1&&P.length>1?1:0, forst=P[i];
  let rest=P.slice(i+1).filter(p=>p.dg===forst.dg);
  if(!rest.length&&P[i+1])rest=P.slice(i+1).filter(p=>p.dg===P[i+1].dg);
  const b=bastaStund(T);
  return {rubrik:meningOm(forst.tim,narDelar([forst],nu),false),
    sedan:rest.length?meningOm(rest.flatMap(p=>p.tim),narDelar(rest,nu),true):null,
    bast:b, bastText:b?bastText(b,nu):null};
}

/* ---------- en timme i ord, för raden under remsan och tabellen ---------- */
function timVader(h){
  const N=nederbord(h);
  if(aska(h))return 'Åska';
  if(N){
    const namn={sno:'snöfall', regn:'regn', blandat:'snöblandat regn'}[N.slag], styrka=N.mm<0.5?'Lätt ':N.mm>=2?'Kraftigt ':'';
    return (styrka?styrka+namn:stor(namn))+', '+tal(N.mm,1)+' mm'+(N.cm>=.5?' (ungefär '+tal(N.cm,N.cm<1?1:0)+' cm snö)':'');
  }
  if(dimma(h))return 'Dimma';
  const s=himmel(h); if(!s)return '';
  return stor(s)+(h.dag&&h.sol>=600?', sol '+Math.min(60,Math.round(h.sol/60))+' min':'')+(mansken(h)?', månsken':'');
}
const siktText=m=>m<1000?Math.max(50,Math.round(m/50)*50)+' m':tal(m/1000,m<5000?1:0)+' km';
function timText(h,nu){
  const dn=h.dg-dagSverige(nu), nuTim=h.t<=nu&&nu<h.t+TIMME;
  const rubrik=nuTim?'Nu':(dn===0?'I dag':dn===1?'I morgon':stor(veckodag(h.t)))+' kl. '+String(h.tl).padStart(2,'0');
  const d=[grad(h.luft)+(h.kanns!=null&&Math.abs(h.kanns-h.luft)>=2?', känns som '+grad(h.kanns):'')];
  const v=timVader(h); if(v)d.push(v);
  if(!nederbord(h)&&h.risk!=null&&h.risk>=20)d.push('Risk för nederbörd '+Math.round(h.risk)+' %');
  if(h.vind!=null)d.push('Vind '+Math.round(h.vind)+' m/s'+(riktOrd(h.rikt)?' från '+riktOrd(h.rikt):'')+(h.byar!=null&&h.byar-h.vind>=3?', byar '+Math.round(h.byar):''));
  if(h.sikt!=null&&h.sikt<10000)d.push('Sikt '+siktText(h.sikt));
  if(!h.op)d.push('Spåret är stängt');
  return {rubrik, text:d.join('. ')+'.'};
}

/* ---------- solen och månen i ord ---------- */
function ljusText(nu,sol){
  const d=[], S=(sol||[]).find(x=>x.ned>nu);
  if(S){
    const im=dagSverige(S.upp)>dagSverige(nu)?' i morgon':'';
    d.push(S.upp>nu?'Solen går upp kl. '+klockslag(S.upp)+im+' och ned '+klockslag(S.ned)+'.':'Solen går ned kl. '+klockslag(S.ned)+'.');
  }
  const m=mane(nu);
  if(m.andel<.03)d.push('Nymåne, ingen måne på himlen.');
  else{
    // Nästa gång månen går över horisonten, på fem minuter när.
    let t=null; for(let x=nu+5*60000;x<nu+26*TIMME;x+=5*60000)if((mane(x).hojd>0)!==(m.hojd>0)){t=x;break;}
    const im=t!=null&&dagSverige(t)>dagSverige(nu)?' i morgon':'';
    d.push('Månen ('+manFas(m.andel)+') '+(m.hojd>0?'är uppe'+(t?' till kl. '+klockslag(t)+im:''):t?'går upp kl. '+klockslag(t)+im:'är nere')+'.');
  }
  return d.join(' ');
}

/* ---------- exemplen i ?demo ----------
   Påhittat väder i samma form som Open-Meteos svar, så att det går samma
   väg som det riktiga. Varje exempel har sin egen klocka: sidan visar
   prognosen som om klockan vore den. Till för att kunna se natt, måne,
   snöfall och regn vilken dag som helst. */
const EXEMPEL=[
  {id:'kvall', namn:'Klar kväll med måne', nu:Date.UTC(2026,11,23,16,20), vader:'klart'},
  {id:'natt', namn:'Mitt i natten', nu:Date.UTC(2026,11,24,0,30), vader:'klart'},
  {id:'sno', namn:'Snöfall', nu:Date.UTC(2026,11,17,9,20), vader:'sno'},
  {id:'to', namn:'Regn, dimma och blåst', nu:Date.UTC(2026,11,12,13,10), vader:'to'}];
const EXVADER={
  klart(ms,tl){ return {luft:-7+2.5*Math.cos((tl-14)/24*2*Math.PI), vind:1.6+.7*Math.sin(ms/7e6), rikt:20, moln:8+6*Math.sin(ms/9e6), ned:0, sno:0, sikt:45000, risk:0}; },
  sno(ms,tl,h){
    const faller=h>=13&&h<22, mm=faller?.4+1.1*Math.sin(Math.PI*(h-13)/9):0, sen=Math.max(0,Math.min(1,(h-23)/9));
    return {luft:-2.2-.6*Math.sin(h/5)-5*sen, vind:5-2.2*sen, rikt:60, moln:h<22?100:100-80*sen, ned:mm, sno:mm*SNO_CM_PER_MM, sikt:faller?2500:30000, risk:faller?95:h<13?55:10};
  },
  to(ms,tl,h){
    const regn=h>=13&&h<20, bland=h>=20&&h<22, dim=h>=26&&h<33, dag2=Math.max(0,Math.min(1,(h-24)/14));
    return {luft:regn?3.4:bland?.7:dim?.2:1.2-2.4*dag2, vind:dim?.8:h<23?8.2+.6*Math.sin(h):3.2, byar:h<23?15.4:null, rikt:230, moln:100,
      ned:regn?1.2+1.1*Math.sin(Math.PI*(h-13)/7):bland?.8:0, sno:bland?.3:0, sikt:dim?400:regn?6000:22000, risk:regn||bland?90:dim?25:15};
  }};
// Kyleffekten (den vanliga formeln, vind i km/h). Bara för exemplen: det riktiga värdet kommer från Open-Meteo.
const kyla=(t,v)=>{const k=v*3.6; return k<4.8||t>10?t-.5:13.12+.6215*t-11.37*k**.16+.3965*t*k**.16;};
// Soluppgång och solnedgång för dygnet som börjar vid m0, på minuten när.
function solTider(m0){
  let upp=null, ned=null, f=solHojd(m0)>-.833;
  for(let t=m0+60000;t<=m0+24*TIMME;t+=60000){const u=solHojd(t)>-.833; if(u&&!f&&upp==null)upp=t; if(!u&&f&&upp!=null&&ned==null)ned=t; f=u;}
  return {upp, ned};
}
function exempelSvar(id){
  const E=EXEMPEL.find(e=>e.id===id); if(!E)return null;
  const V=EXVADER[E.vader], t0=Math.floor(E.nu/TIMME)*TIMME, m0=t0-Math.floor(timmeSverige(t0)+1e-9)*TIMME, r1=x=>Math.round(x*10)/10;
  // h i vädret är timmar sedan midnatt det dygn exemplet börjar.
  const vid=t=>{const tl=timmeSverige(t), v=V(t,tl,(t-m0)/TIMME); if(v.byar==null)v.byar=v.vind*1.7+.5; return v;};
  const kod=v=>v.ned>=.1?(v.sno/SNO_CM_PER_MM>=v.ned*.8?(v.ned<.5?71:v.ned<2?73:75):(v.ned<.5?61:v.ned<2?63:65)):v.moln<20?0:v.moln<50?1:v.moln<85?2:3;
  const h={time:[],temperature_2m:[],apparent_temperature:[],precipitation:[],snowfall:[],precipitation_probability:[],weather_code:[],cloud_cover:[],visibility:[],
    wind_speed_10m:[],wind_gusts_10m:[],wind_direction_10m:[],is_day:[],sunshine_duration:[]};
  for(let i=0;i<PROGNOS_TIM+2;i++){
    const t=t0+i*TIMME, v=vid(t), f=vid(t-TIMME), dag=solHojd(t)>-.833;
    h.time.push(t/1000); h.temperature_2m.push(r1(v.luft)); h.apparent_temperature.push(r1(kyla(v.luft,v.vind)));
    // Nederbörd, byar, risk och sol gäller timmen före klockslaget, som hos Open-Meteo.
    h.precipitation.push(r1(f.ned)); h.snowfall.push(r1(f.sno)); h.precipitation_probability.push(Math.round(f.risk)); h.wind_gusts_10m.push(r1(f.byar));
    h.sunshine_duration.push(solHojd(t-TIMME/2)>2?Math.round(3600*Math.max(0,1-f.moln/60)):0);
    h.weather_code.push(kod(v)); h.cloud_cover.push(Math.round(v.moln)); h.visibility.push(v.sikt);
    h.wind_speed_10m.push(r1(v.vind)); h.wind_direction_10m.push(v.rikt); h.is_day.push(dag?1:0);
  }
  const S=[0,1,2].map(n=>solTider(m0+n*24*TIMME)), v=vid(E.nu);
  return {current:{time:Math.floor(E.nu/900000)*900, interval:900, temperature_2m:r1(v.luft), apparent_temperature:r1(kyla(v.luft,v.vind)), wind_speed_10m:r1(v.vind), wind_gusts_10m:r1(v.byar), weather_code:kod(v)},
    hourly:h, daily:{sunrise:S.map(s=>s.upp/1000), sunset:S.map(s=>s.ned/1000)}};
}
