'use strict';
/* ==========================================================================
   RÄKNINGEN bakom den publika spårkartan (publik/index.html). Inget här rör
   sidan, så att det går att prova i Node (test/sparkarta.test.mjs).
   ========================================================================== */
/* DATA-START: spårlinjen och markens höjd var tionde meter. Skrivs av test/sparkarta-data.mjs, ändra inte för hand. */
const SPARDATA={"geoid":33.28,"steg":10,"linje":[[58.506845,13.08698],[58.506848,13.08674],[58.506828,13.086504],[58.506787,13.086351],[58.506749,13.086277],[58.506694,13.086191],[58.50658,13.086087],[58.506493,13.086054],[58.506331,13.086041],[58.506153,13.086079],[58.505977,13.08615],[58.505896,13.086221],[58.50577,13.086415],[58.505593,13.086649],[58.505413,13.086933],[58.505274,13.087089],[58.505176,13.087173],[58.50509,13.087226],[58.504774,13.087351],[58.504565,13.087454],[58.504481,13.087511],[58.504299,13.087658],[58.503895,13.087944],[58.503809,13.087995],[58.503649,13.088037],[58.503559,13.088046],[58.503489,13.088022],[58.503412,13.087933],[58.503395,13.087926],[58.503368,13.087923],[58.503324,13.087943],[58.50328,13.087944],[58.503247,13.087918],[58.50318,13.087832],[58.503073,13.087744],[58.502829,13.087489],[58.502702,13.0874],[58.502649,13.087388],[58.502595,13.087393],[58.502543,13.087413],[58.50244,13.087477],[58.502279,13.087627],[58.502096,13.087874],[58.501946,13.088121],[58.501892,13.088182],[58.501842,13.08822],[58.501773,13.088254],[58.50171,13.088268],[58.501577,13.088234],[58.501384,13.088158],[58.501259,13.088123],[58.501197,13.088121],[58.501027,13.088153],[58.500879,13.088224],[58.500669,13.088374],[58.500421,13.088577],[58.500287,13.088715],[58.500229,13.08876],[58.500158,13.088779],[58.49996,13.088776],[58.499873,13.088811],[58.499841,13.088843],[58.499816,13.088892],[58.499806,13.088957],[58.499806,13.089042],[58.499838,13.089164],[58.499876,13.089236],[58.499961,13.089288],[58.500006,13.089288],[58.50005,13.089274],[58.500097,13.089225],[58.500209,13.088981],[58.500251,13.088915],[58.500303,13.08885],[58.50052,13.088644],[58.500669,13.088486],[58.500832,13.088385],[58.500973,13.088277],[58.501034,13.088243],[58.501212,13.088206],[58.501266,13.088204],[58.501472,13.088229],[58.501621,13.088288],[58.501737,13.088317],[58.501817,13.088314],[58.501924,13.088281],[58.501956,13.08825],[58.502013,13.088167],[58.50212,13.087959],[58.502177,13.087876],[58.502426,13.087604],[58.5025,13.087544],[58.502613,13.087485],[58.502702,13.087494],[58.502802,13.087569],[58.503182,13.087957],[58.503382,13.08811],[58.503531,13.08817],[58.503585,13.088182],[58.503742,13.088118],[58.503846,13.088063],[58.504075,13.08791],[58.504433,13.087633],[58.504859,13.087428],[58.505061,13.087349],[58.505207,13.087261],[58.505354,13.087134],[58.505486,13.086987],[58.505646,13.086767],[58.505829,13.086489],[58.505918,13.086374],[58.505997,13.086294],[58.506047,13.086255],[58.506151,13.086204],[58.506374,13.086142],[58.506472,13.086139],[58.50656,13.086171],[58.506649,13.086252],[58.506749,13.086424],[58.506775,13.086492],[58.506811,13.086686],[58.50682,13.08677],[58.506823,13.08701],[58.506802,13.087298],[58.506813,13.087486],[58.506834,13.08767],[58.50694,13.088198],[58.506966,13.088468],[58.50696,13.088776],[58.506908,13.08905],[58.506862,13.089217],[58.506817,13.089345],[58.50677,13.089448],[58.506673,13.089626],[58.506627,13.089731],[58.506596,13.08991],[58.506595,13.090098],[58.506616,13.090229],[58.50665,13.090387],[58.5067,13.090509],[58.506755,13.090621],[58.506834,13.090703],[58.506885,13.090736],[58.50692,13.090749],[58.506992,13.090745],[58.507097,13.090702],[58.507201,13.090601],[58.507478,13.090194],[58.507537,13.090087],[58.507564,13.090019],[58.507581,13.089922],[58.507587,13.089786],[58.50757,13.089635],[58.50756,13.089588],[58.507532,13.08952],[58.507482,13.089447],[58.507449,13.089422],[58.50737,13.089394],[58.507201,13.089355],[58.507152,13.089313],[58.507126,13.089267],[58.507099,13.089103],[58.507033,13.088785],[58.507008,13.088585],[58.506995,13.088312],[58.506982,13.088177],[58.50694,13.087914],[58.506879,13.087591],[58.506853,13.087409],[58.506837,13.087189],[58.506845,13.08698]],"hojd":[89.4,89.6,89.8,89.9,89.9,89.9,89.8,89.5,89.4,89.3,89.4,89.4,89.2,88.9,88.9,89,89,89.1,89.2,89.4,89.6,89.9,90.3,90.6,90.8,91.1,91.4,91.6,91.8,92.1,92.3,92.5,92.6,92.6,92.7,92.5,92.4,92.3,92.3,92.2,92.1,92.1,92.1,92.1,92.3,92.3,92.2,92.3,92.6,92.9,93.2,93.4,93.5,93.6,93.7,93.7,93.6,93.6,93.5,93.4,93.5,93.5,93.7,93.8,94.1,94.4,94.7,95,95.2,95.6,96,96.2,96.2,96.3,96.8,97.1,97.1,97.2,97.2,97.1,97.3,97.1,96.9,96.9,97,97.3,97.6,97.5,97,96.2,95.5,95.6,96,96.2,96.8,96.9,96.8,96.9,97,97,96.9,96.9,96.9,96.7,96.8,96.4,96.3,96.2,96.1,95.8,95.5,95.2,94.8,94.6,94.2,93.9,93.8,93.7,93.7,93.5,93.5,93.4,93.5,93.4,93.4,93.5,93.5,93.4,93.1,93,92.7,92.4,92.3,92.1,92,92,92,92.2,92,92.1,92.3,92.3,92.3,92.4,92.6,92.7,92.8,92.8,92.5,92.3,92,91.7,91.5,91.3,91.2,90.9,90.5,90.2,89.9,89.6,89.2,89.1,88.8,88.9,88.8,88.9,89,89.2,89.3,89.4,89.3,89.4,89.7,89.8,89.9,89.7,89.7,89.5,89.3,89.3,89.2,89.1,89,88.8,88.6,88.3,87.9,87.2,86.4,85.9,85.5,85.1,84.9,84.7,84.5,84.3,83.8,82.9,82,81,80.2,79.6,79.1,78.6,78.3,77.9,77.7,77.8,78,78.2,78.3,78.8,79.7,80.5,81.2,81.8,82.5,83,83.6,84,84.7,85.3,86,86.5,87.2,87.8,88.3,88.6,88.9,89.1,89,89.2,89.3,89.3]};
/* DATA-END */

/* Platserna. osaker:true betyder att läget är en gissning ur flygbilden
   eller OpenStreetMap (streckad kant, "Ungefärligt läge"); ingen plats är
   det nu. Värmestugan (pistmaskingaraget) och Rådåsgården ligger där
   Kristian pekade ut dem på kartan 1 december, och parkeringen och Råda Vy
   bekräftade han samma dag. */
const PLATSER=[
  {id:'start', namn:'Start och mål', text:'Vid brunn 6.', lat:58.5031421, lon:13.0880276, ikon:'flagga'},
  {id:'stuga', namn:'Värmestuga och toalett', text:'I samma byggnad som pistmaskingaraget.', lat:58.5034296, lon:13.0877233, ikon:'hus'},
  {id:'parkering', namn:'Parkering', text:'Stora ytan vid pistmaskingaraget.', lat:58.503277, lon:13.087357, ikon:'p'},
  {id:'radasgarden', namn:'Rådåsgården', text:'LVSK:s klubbstuga. Dusch, omklädningsrum och bastu.', lat:58.4978707, lon:13.0894464, ikon:'dusch'},
  {id:'radavy', namn:'Råda Vy', text:'Utkiksplats.', lat:58.499282, lon:13.090056, ikon:'utsikt'},
];
/* Genvägen i norra vändslingan: mellan spårets två ben, så att man slipper
   backen ned och upp. Ändarna läggs på närmaste ställe på spårlinjen. */
const GENVAG={fran:{lat:58.506819,lon:13.089330}, till:{lat:58.507150,lon:13.089300}};   // läget bekräftat av Kristian 1 december
/* Öppettiderna är inte ett fast tal längre (13 december): de ordinarie
   tiderna och stängningarna står under /publikt/oppet, där administratörerna
   skriver dem i Snökoll, och räknas i oppet.js (Oppettid). Saknas de där
   gäller 06–22. oppetUr gör om det som lästs till det räkningen vill ha;
   det som inte går att tolka hoppas över. */
const oppetUr=o=>Oppettid.ur(o&&typeof o==='object'?o:null);
const ORD_RESERV=oppetUr(null);           // 06–22 och inga stängningar
const MASKIN_FARSK_MS=60000;              // äldre läge än så visas inte som "kör nu"
const MASKIN_NYSS_MS=30*60000;            // och efter en halvtimme inte alls
/* Tiderna i databasen är dess egen klocka. En tid som ser ut att ligga i
   framtiden betyder att besökarens klocka går efter, inte att värdet är
   gammalt, så upp till fem minuter godtas. Går klockan före ser allt i
   stället lite äldre ut än det är, och det är det säkra hållet. */
const KLOCKFEL_MS=5*60000;
const UPPDRAG={schakta:'schaktar', pista:'pistar', spara:'drar spår', transport:'är på väg'};

const ORIGO={lat:58.503781, lon:13.087922};   // brunn 7, som barmarken
const M=(()=>{const p=ORIGO.lat*Math.PI/180;
  return {lat:111132.92-559.82*Math.cos(2*p)+1.175*Math.cos(4*p), lon:111412.84*Math.cos(p)-93.5*Math.cos(3*p)};})();
const tillXY=(lat,lon)=>[(lon-ORIGO.lon)*M.lon,(lat-ORIGO.lat)*M.lat];
const tillLL=(x,y)=>[ORIGO.lat+y/M.lat, ORIGO.lon+x/M.lon];

// Spårlinjen i meter, med sträckan längs den. Linjen är ett slutet varv.
const SPAR=(()=>{const P=SPARDATA.linje.map(([la,lo])=>tillXY(la,lo)); let s=0;
  return P.map((p,i)=>{if(i)s+=Math.hypot(p[0]-P[i-1][0],p[1]-P[i-1][1]);return {x:p[0],y:p[1],s};});})();
const SPAR_L=SPAR[SPAR.length-1].s;
const varvS=s=>((s%SPAR_L)+SPAR_L)%SPAR_L;
function vidS(s){
  s=varvS(s); let lo=0, hi=SPAR.length-1;
  while(hi-lo>1){const m=(lo+hi)>>1; if(SPAR[m].s<=s)lo=m; else hi=m;}
  const a=SPAR[lo], b=SPAR[hi], f=(s-a.s)/((b.s-a.s)||1);
  return [a.x+f*(b.x-a.x), a.y+f*(b.y-a.y)];
}
function hojdS(s){
  s=varvS(s); const H=SPARDATA.hojd, st=SPARDATA.steg, n=H.length, i=Math.floor(s/st);
  if(i>=n-1){const s0=(n-1)*st; return H[n-1]+(H[0]-H[n-1])*Math.min(1,(s-s0)/((SPAR_L-s0)||1));}
  return H[i]+(H[i+1]-H[i])*(s-i*st)/st;
}
// Närmaste ställe på spårlinjen mellan s0 och s1, meter för meter.
function narmastS(lat,lon,s0=0,s1=SPAR_L){
  const [x,y]=tillXY(lat,lon); let b={d:Infinity,s:s0};
  for(let s=s0;s<=s1;s+=1){const p=vidS(s), d=Math.hypot(p[0]-x,p[1]-y); if(d<b.d)b={d,s};}
  return b;
}
/* Spåret är en gata som körs åt båda hållen, med en vändning i söder och en
   slinga i norr. Starten ligger på det första benet, det som går söderut. */
const SPAR_VAND=(()=>{let b=0; for(let i=1;i<SPAR.length;i++)if(SPAR[i].y<SPAR[b].y)b=i; return SPAR[b].s;})();
const plats=id=>PLATSER.find(p=>p.id===id);
const startS=()=>{const p=plats('start'); return narmastS(p.lat,p.lon,0,SPAR_VAND).s;};
const genvagS=()=>{const a=narmastS(GENVAG.fran.lat,GENVAG.fran.lon).s, b=narmastS(GENVAG.till.lat,GENVAG.till.lon).s; return {a:Math.min(a,b), b:Math.max(a,b)};};

/* Ett varv från starten, som punkter var femte meter: d = meter från
   starten, h = markens höjd, j = höjden utjämnad över 30 meter (den som
   ritas och som backarna räknas ur). Med genvägen hoppas biten mellan
   genvägens ändar över. Genvägens höjd är rak mellan ändarna: den är inte
   inmätt för sig. */
function varv(medGenvag){
  const s0=startS(), ST=5, P=[];
  const pa=(s,d)=>{const [x,y]=vidS(s); P.push({d,s:varvS(s),x,y,h:hojdS(s),g:false});};
  let langd=SPAR_L, gv=null;
  if(!medGenvag){ for(let d=0;d<SPAR_L;d+=ST)pa(s0+d,d); pa(s0,SPAR_L); }
  else{
    const g=genvagS(); let dA=varvS(g.a-s0), dB=varvS(g.b-s0), sA=g.a, sB=g.b;
    if(dA>dB){[dA,dB]=[dB,dA];[sA,sB]=[sB,sA];}
    const A=vidS(sA), B=vidS(sB), len=Math.hypot(B[0]-A[0],B[1]-A[1]), hA=hojdS(sA), hB=hojdS(sB), rest=SPAR_L-dB;
    for(let d=0;d<dA;d+=ST)pa(s0+d,d);
    pa(sA,dA);
    for(let t=ST;t<len;t+=ST){const f=t/len; P.push({d:dA+t,s:null,x:A[0]+f*(B[0]-A[0]),y:A[1]+f*(B[1]-A[1]),h:hA+f*(hB-hA),g:true});}
    pa(sB,dA+len); P[P.length-1].g=true;
    for(let d=ST;d<rest;d+=ST)pa(sB+d,dA+len+d);
    pa(s0,dA+len+rest);
    langd=dA+len+rest; gv={sA,sB,dA,dB,len};
  }
  for(let i=0;i<P.length;i++){
    let sum=0,n=0; for(let k=Math.max(0,i-3);k<=Math.min(P.length-1,i+3);k++){sum+=P[k].h;n++;}
    P[i].j=sum/n; [P[i].lat,P[i].lon]=tillLL(P[i].x,P[i].y);
  }
  return {P,langd,gv,s0,genvag:!!medGenvag};
}
// Stället d meter från starten: läge, utjämnad höjd och lutning (höjd per meter).
function vidD(V,d){
  const P=V.P; d=Math.max(0,Math.min(V.langd,d)); let lo=0, hi=P.length-1;
  while(hi-lo>1){const m=(lo+hi)>>1; if(P[m].d<=d)lo=m; else hi=m;}
  const a=P[lo], b=P[hi], f=(d-a.d)/((b.d-a.d)||1), x=a.x+f*(b.x-a.x), y=a.y+f*(b.y-a.y), [lat,lon]=tillLL(x,y);
  return {d,x,y,lat,lon,h:a.j+f*(b.j-a.j),lut:(b.j-a.j)/((b.d-a.d)||1)};
}
// Lutningen över 50 meter runt stället, i procent.
const lutning50=(V,d)=>{const a=Math.max(0,d-25), b=Math.min(V.langd,d+25); return (vidD(V,b).h-vidD(V,a).h)/((b-a)||1)*100;};
// Var på varvet ett ställe på spårlinjen ligger. null om varvet hoppar över det.
function dForS(V,s){
  const d=varvS(s-V.s0); if(!V.gv)return d;
  if(d<=V.gv.dA)return d; if(d>=V.gv.dB)return V.gv.dA+V.gv.len+(d-V.gv.dB); return null;
}
/* Var genvägen syns i profilen, som sträcka (d0–d1) och höjd i ändarna.
   På hela varvet är det en rak linje över dalen, från stället där genvägen
   lämnar spåret till stället där den kommer tillbaka. På varvet med
   genvägen är det genvägen själv. VG = varvet med genvägen. */
function genvagIProfil(V,VG){
  const g=VG.gv, d1=V.gv?g.dA+g.len:g.dB;
  return {d0:g.dA, d1, h0:vidD(V,g.dA).h, h1:vidD(V,d1).h};
}
/* Vändpunkterna i profilen: toppar och bottnar som skiljer minst tr meter
   från nästa. Början och slutet är alltid med. */
function vandpunkter(P,tr){
  const ut=[0]; let lo=0, hi=0, rikt=0, ext=0;
  for(let i=1;i<P.length;i++){
    const h=P[i].j;
    if(!rikt){
      if(h<P[lo].j)lo=i; if(h>P[hi].j)hi=i;
      if(h-P[lo].j>=tr){rikt=1; if(lo)ut.push(lo); ext=i;}
      else if(P[hi].j-h>=tr){rikt=-1; if(hi)ut.push(hi); ext=i;}
    }else if(rikt>0){ if(h>P[ext].j)ext=i; else if(P[ext].j-h>=tr){ut.push(ext);rikt=-1;ext=i;} }
    else{ if(h<P[ext].j)ext=i; else if(h-P[ext].j>=tr){ut.push(ext);rikt=1;ext=i;} }
  }
  if(rikt&&ext!==P.length-1&&Math.abs(P[P.length-1].j-P[ext].j)>=tr)ut.push(ext);
  if(ut[ut.length-1]!==P.length-1)ut.push(P.length-1);
  return ut;
}
// Sammanlagd stigning: allt uppför mellan vändpunkter som skiljer minst en meter.
function stigning(V){
  const v=vandpunkter(V.P,1); let sum=0;
  for(let i=1;i<v.length;i++){const dh=V.P[v[i]].j-V.P[v[i-1]].j; if(dh>0)sum+=dh;}
  return sum;
}
/* Backarna: sammanhängande sträckor där det lutar minst 2 % åt samma håll
   (mätt över 40 meter), med minst tre meters höjdskillnad. Ett avbrott på
   högst 20 meter delar inte backen. brant = den brantaste biten om 50 meter,
   i procent, med minus utför. */
function backar(V,minH=3,minLut=.02){
  const P=V.P, ut=[];
  const tecken=P.map(p=>{const a=Math.max(0,p.d-20), b=Math.min(V.langd,p.d+20), l=(vidD(V,b).h-vidD(V,a).h)/((b-a)||1); return l>=minLut?1:l<=-minLut?-1:0;});
  let i=0;
  while(i<P.length){
    if(!tecken[i]){i++;continue;}
    const t=tecken[i]; let j=i, k=i+1;
    while(k<P.length&&tecken[k]!==-t&&P[k].d-P[j].d<=20){if(tecken[k]===t)j=k; k++;}
    const d0=P[i].d, d1=P[j].d, len=d1-d0, dh=P[j].j-P[i].j;
    if(len>0&&Math.abs(dh)>=minH){
      let brant=dh/len;
      if(len>=50){
        brant=0;
        for(let n=i;n<=j&&P[n].d+50<=d1+1e-6;n++){const l=(vidD(V,P[n].d+50).h-P[n].j)/50; if(Math.abs(l)>Math.abs(brant))brant=l;}
      }
      ut.push({d0,d1,dh,upp:dh>0,brant:Math.round(brant*100)});
    }
    i=j+1;
  }
  return ut;
}
const sv=(x,dec=1)=>x.toFixed(dec).replace('.',',').replace('-','−');
const km=d=>sv(d/1000,d<995?2:1)+' km';
// Klockan i Sverige, som timmar med decimaler, oavsett var telefonen tror att den är.
function timmeSverige(ms){
  const d={}; for(const p of new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(ms)))d[p.type]=p.value;
  return +d.hour+ +d.minute/60;
}
const klockslag=ms=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(ms)).replace(':','.');
// Är spåret öppet för åkning vid ms? O = öppettiderna och stängningarna ur oppetUr(). Är bara delar stängda är spåret öppet.
const oppet=(ms,O=ORD_RESERV)=>Oppettid.oppetVid(O,ms);
/* Läget just nu. maskin = {s, t, uppdrag} eller null: var på spårlinjen
   maskinen är (s saknas när den är ute utan känt ställe), och när det läget
   är från. Ett gammalt läge får aldrig se
   färskt ut: efter en minut heter det "sågs senast", efter en halvtimme
   visas det inte alls. Åkaren är en illustration och visas bara när spåret
   är öppet och ingen maskin är ute eller nyss var det.
   O = öppettiderna och stängningarna (oppetUr). st är det räkningen i
   oppet.js säger om läget vid tOppet (klass, rubrik, text och den egna
   raden), ord de ordinarie tiderna som text. tOppet är nu, utom i
   exempelläget, där knapparna låtsas att klockan är en annan. */
function lage(nu,maskin,O=ORD_RESERV,tOppet=nu){
  let m='ingen';
  if(maskin&&Number.isFinite(maskin.t)){
    const a=nu-maskin.t;
    if(a>=-KLOCKFEL_MS&&a<=MASKIN_FARSK_MS)m='kor'; else if(a>MASKIN_FARSK_MS&&a<=MASKIN_NYSS_MS)m='nyss';
  }
  const st=Oppettid.status(O,tOppet);
  return {maskin:m, oppet:st.oppet, akare:st.oppet&&m==='ingen', st, ord:Oppettid.ordText(O)};
}
/* Det som står överst på sidan. kand = om den publika delen gått att läsa:
   true, false, eller 'vantar' innan första svaret har kommit. Utan den vet
   sidan varken om spåret är stängt eller om maskinen är ute, och säger det:
   okänt får aldrig se ut som öppet. sp = {m, hela} ur sparatUr(): hur mycket
   som är spårat, eller null när det inte är känt.

   Svaret är rubriken, raden under (text), fler rader (rader; egen:true är
   den rad administratören själv skrev till stängningen) och de ordinarie
   tiderna (ord). Ordningen (Kristian, 13 december): en stängning av hela
   spåret står först, före maskinen och före "Inget är spårat just nu". Är
   spåret öppet går maskinen först, som förut, och det som räkningen säger
   om en stängning som kommer eller gäller delar av spåret står på raden
   under. Texterna om öppet och stängt skrivs aldrig här: de kommer ur
   Oppettid.status, samma som administratören ser i Snökoll. */
function lageText(L,maskin,V,kand=true,sp=null){
  // Inget avstånd i texten: "2,1 km från starten" lästes som 2,1 km från spåret (premiären 2 december),
  // och i gatan, där benen ligger några meter isär, kunde siffran hoppa en kilometer. Kartan visar var den är.
  const gor=L.maskin==='kor'?UPPDRAG[maskin.uppdrag]||'kör':'';
  const kor=()=>{const harStalle=Number.isFinite(maskin.s), d=harStalle?dForS(V,maskin.s):null;
    return {klass:'kor', rubrik:'Pistmaskinen är ute och '+gor, text:(!harStalle?'Var på spåret den är syns inte just nu.':d==null?'Den är i norra slingan just nu.':'Den syns på kartan och i höjdprofilen.')+' Ge den plats när den kommer.'};};
  const nyss=()=>({klass:'nyss', rubrik:'Pistmaskinen sågs senast '+klockslag(maskin.t), text:'Läget har inte uppdaterats sedan dess. Den kan fortfarande vara ute.'});
  const svar=(x,rader=[],ord='')=>({klass:x.klass, rubrik:x.rubrik, text:x.text, rader:rader.filter(r=>r.t), ord});
  if(kand!==true){
    // Ett färskt läge för maskinen gäller ändå: det är högst en minut gammalt.
    if(L.maskin==='kor')return svar(kor());
    if(L.maskin==='nyss')return svar(nyss());
    if(kand==='vantar')return svar({klass:'okant', rubrik:'Hämtar läget …', text:''});
    return svar({klass:'okant', rubrik:'Okänt just nu', text:'Om spåret är öppet och om pistmaskinen är ute går inte att se just nu. Sidan försöker igen.'});
  }
  const st=L.st, ord=st.klass==='sasong'?'':'Ordinarie öppettider '+L.ord+', alla dagar.', egen={t:st.rad, egen:true};
  const vet=!!sp, inget=vet&&!(sp.m>0);
  // Hela spåret är stängt (inte bara för natten): det står först, vad som än gäller i övrigt.
  if(st.klass==='stangt'||st.klass==='sasong'){
    const mk=L.maskin==='kor'?'Pistmaskinen är ute och '+gor+'.':L.maskin==='nyss'?'Pistmaskinen sågs senast '+klockslag(maskin.t)+'.':'';
    return svar(st,[egen,{t:[mk,inget?'Inget är spårat just nu.':''].filter(Boolean).join(' ')}],ord);
  }
  // Det räkningen säger om en stängning som kommer, eller som gäller delar av spåret, när rubriken är upptagen av annat.
  const varsel={t:st.klass==='snart'||st.klass==='delvis'?st.rubrik+'. '+st.text:st.text};
  if(L.maskin==='kor')return svar(kor(),[varsel,egen],ord);
  if(L.maskin==='nyss')return svar(nyss(),[varsel,egen],ord);
  // Är inget spårat finns inget att åka i, vad klockan än är.
  if(inget)return svar({klass:'inget', rubrik:'Inget är spårat just nu', text:'Kartan visar hela anläggningen. Här står det så snart det finns spår att åka i.'},[varsel,egen],ord);
  const del=vet?(sp.hela?'Hela varvet är spårat. ':tal(sp.m/1000,1)+' av '+tal(SPAR_L/1000,1)+' km är spårat. '):'';
  // Åkaren följer hela varvet, så den visas och nämns bara när hela varvet är spårat.
  const akare=(sp?sp.hela:true)?' Åkaren på kartan är en illustration som följer varvet.':'';
  const info=(del+(st.oppet?'Ingen pistmaskin syns ute.'+akare:'')).trim();
  // Har räkningen något att säga under rubriken står det närmast, med den egna raden, och resten efter.
  return st.text?svar(st,[egen,{t:info}],ord):svar({klass:st.klass, rubrik:st.rubrik, text:info},[egen],ord);
}
/* Rutan Öppet bland siffrorna: de ordinarie tiderna, "Stängt" medan hela
   spåret är stängt, och "Okänt" när den publika delen inte gått att läsa. */
function oppetRuta(L,kand=true){
  if(kand!==true)return kand==='vantar'?'–':'Okänt';
  return L.st.klass==='stangt'||L.st.klass==='sasong'?'Stängt':L.ord;
}

/* ---------- uppgifterna över kartan: spårat, väder, snötemperatur ---------- */
const DYGN=864e5;
const VADER_GAMMALT_MS=2*3600000;     // som prognosen i Snökoll: äldre än två timmar visas inte som "nu"
const SNOTEMP_MAX_MS=DYGN;            // snötemperaturen visas bara om den är mätt senaste dygnet
/* Vädret är prognosen för spårets mittpunkt, samma punkt som Körfönster i
   Snökoll. Sidan hämtar den själv. Adressen innehåller bara spårets läge.
   En hämtning ger både rutan "Väder nu" (current) och skidvädret timme för
   timme (hourly, vader.js): 50 timmar, så att 48 hela finns kvar tills
   nästa hämtning, och solens tider för tre dygn. timeformat=unixtime får
   aldrig tas bort: utan det hamnar hela prognosen en till två timmar fel. */
const VADER_URL='https://api.open-meteo.com/v1/forecast?latitude=58.5045&longitude=13.0881'
  +'&current=temperature_2m,apparent_temperature,wind_speed_10m,wind_gusts_10m,weather_code'
  +'&hourly=temperature_2m,apparent_temperature,precipitation,snowfall,precipitation_probability,weather_code,cloud_cover,visibility,wind_speed_10m,wind_gusts_10m,wind_direction_10m,is_day,sunshine_duration'
  +'&forecast_hours=50&daily=sunrise,sunset&forecast_days=3&timezone=Europe%2FStockholm'
  +'&wind_speed_unit=ms&timeformat=unixtime&models=best_match';
const stor=s=>s.charAt(0).toUpperCase()+s.slice(1);
// Ett tal med decimalkomma och riktigt minustecken. Aldrig "−0".
const tal=(x,dec=0)=>{const s=Math.abs(x).toFixed(dec); return (x<0&&+s!==0?'−':'')+s.replace('.',',');};
// Dagens nummer i svensk tid, för att kunna säga "i dag" och "i går".
function dagSverige(ms){
  const d={}; for(const p of new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(ms)))d[p.type]=+p.value;
  return Math.round(Date.UTC(d.year,d.month-1,d.day)/DYGN);
}
function narText(t,nu){
  const n=dagSverige(nu)-dagSverige(t);
  const dag=n===0?'i dag':n===1?'i går':n===2?'i förrgår':new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm',weekday:'long',day:'numeric',month:'short'}).format(new Date(t));
  return dag+' '+klockslag(t);
}
const alderText=ms=>{const m=Math.max(0,Math.round(ms/60000)); return m<60?'För '+m+' min sedan.':'För '+Math.round(m/60)+' tim sedan.';};
/* När det senast spårades eller pistades. s = {t, n} ur senastUr(): tiden
   och hur många sträckor som gjordes i samma omgång (eller bara en tid, eller
   null). Efter två dygn står det att det kan ha gjorts utan att det skrivits
   in, efter en vecka visas ingen tid. En tid i framtiden litar vi inte på. */
function senastRuta(s,nu){
  const t=s&&typeof s==='object'?s.t:s;
  if(!Number.isFinite(t)||t>nu+KLOCKFEL_MS||nu-t>7*DYGN)return {varde:'Inget registrerat', under:'Senaste veckan.', gammal:true};
  const gammal=nu-t>2*DYGN, del=s&&typeof s==='object'&&Number.isFinite(s.n)?delText(s.n)+' ':'';
  return {varde:stor(narText(t,nu)), under:del+(gammal?'Kan ha gjorts senare utan att det skrivits in.':alderText(nu-t)), gammal};
}
/* Snötemperaturen: förarna kan rapportera en mätning vid en eller flera
   brunnar. Sidan visar en, den senast mätta, och bara om den är från
   senaste dygnet. Snö är aldrig varmare än noll: en mätning över +1 är ett
   skrivfel och visas inte. */
function snotempRuta(lista,nu){
  let b=null;
  for(const m of lista||[]){
    if(!m||!Number.isFinite(m.c)||!Number.isFinite(m.t)||m.t>nu+KLOCKFEL_MS||nu-m.t>SNOTEMP_MAX_MS||m.c>1||m.c<-40)continue;
    if(!b||m.t>b.t)b=m;
  }
  if(!b)return {varde:'Ingen mätning', under:'Senaste dygnet.', gammal:true};
  return {varde:tal(b.c,1)+' °C', under:(Number.isInteger(b.brunn)?'Vid brunn '+b.brunn+', ':'Mätt ')+narText(b.t,nu)+'.', gammal:false};
}
// WMO:s väderkoder, som Open-Meteo ger dem.
const VADERKOD=[[0,'klart'],[1,'mest klart'],[2,'halvklart'],[3,'mulet'],[48,'dimma'],[57,'duggregn'],[67,'regn'],[77,'snöfall'],[82,'regnskurar'],[86,'snöbyar'],[99,'åska']];
const vaderOrd=k=>{if(!Number.isFinite(k)||k<0)return ''; for(const [max,ord] of VADERKOD)if(k<=max)return ord; return '';};
// Open-Meteos svar (current, tid i sekunder, vind i m/s) → det sidan visar. null om tid eller temperatur saknas.
function vaderUrSvar(j){
  const c=j&&j.current; if(!c||!Number.isFinite(c.time)||!Number.isFinite(c.temperature_2m))return null;
  const t=v=>Number.isFinite(v)?v:null;
  return {t:c.time*1000, luft:c.temperature_2m, kanns:t(c.apparent_temperature), vind:t(c.wind_speed_10m), byar:t(c.wind_gusts_10m), kod:t(c.weather_code)};
}
/* Vädret är en prognos, inte en mätning, och det står i rutan. Är den äldre
   än två timmar, eller gick den inte att hämta, visas inget värde. */
function vaderRuta(v,nu){
  if(!v||!Number.isFinite(v.t)||!Number.isFinite(v.luft)||nu-v.t>VADER_GAMMALT_MS||v.t>nu+30*60000)return {varde:'Okänt', under:'Prognosen gick inte att hämta.', gammal:true};
  const d=[];
  if(vaderOrd(v.kod))d.push(stor(vaderOrd(v.kod)));
  if(v.vind!=null)d.push('vind '+Math.round(v.vind)+' m/s'+(v.byar!=null&&v.byar-v.vind>=3?' ('+Math.round(v.byar)+' i byarna)':''));
  if(v.kanns!=null&&Math.abs(v.kanns-v.luft)>=2)d.push('känns som '+tal(v.kanns)+'°');
  return {varde:tal(v.luft)+' °C', under:(d.length?stor(d.join(', '))+'. ':'')+'Prognos kl. '+klockslag(v.t)+'.', gammal:false};
}

/* ---------- den publika delen av databasen ----------
   Sidan läser /publikt i Snökolls databas, det enda där som går att läsa
   utan inloggning. Där står vilken sträcka om tio meter pistmaskinen är på
   medan ett pass går, när varje sträcka senast spårades och pistades, och
   snötemperaturen per brunn. Förarvyn i Snökoll skriver det
   (docs/rtk-datamodell.md, "Den publika delen"). Sidan skriver ingenting. */
const PUB_URL='https://snoprognos-default-rtdb.europe-west1.firebasedatabase.app/publikt.json';
const SEG_M=10;                            // sträckornas längd, som i Snökoll
const ANTAL_SEG=Math.ceil(SPAR_L/SEG_M);
const OMGANG_MS=6*3600000;                 // sträckor gjorda inom sex timmar före den senaste hör till samma omgång
/* Databasen skickar först allt ("put" på "/") och sedan bara det som ändras:
   "put" byter det som står på en adress, "patch" byter flera saker under en
   adress, och null tar bort. Det läggs på det sidan redan har. */
function pubSatt(D,path,data){
  const delar=String(path).split('/').filter(Boolean);
  if(delar.some(k=>k==='__proto__'||k==='constructor'||k==='prototype'))return D;
  if(!delar.length)return data&&typeof data==='object'?data:{};
  D=D&&typeof D==='object'?D:{};
  let o=D;
  for(let i=0;i<delar.length-1;i++){
    const k=delar[i];
    if(!o[k]||typeof o[k]!=='object'){if(data===null)return D; o[k]={};}
    o=o[k];
  }
  const k=delar[delar.length-1];
  if(data===null||data===undefined)delete o[k]; else o[k]=data;
  return D;
}
function pubHandelse(D,typ,h){
  if(!h||typeof h.path!=='string')return D;
  if(typ==='put')return pubSatt(D,h.path,h.data);
  if(typ==='patch'&&h.data&&typeof h.data==='object'){for(const [k,v] of Object.entries(h.data))D=pubSatt(D,h.path+'/'+k,v);}
  return D;
}
/* Maskinen ur /publikt/maskin: den som hördes senast. s är mitten av
   sträckan den är på, eller null när den bara är ute (pucken tyst, eller
   långt från spårlinjen). Hur gammalt stället är avgör lage(). */
function maskinUr(maskiner){
  let b=null;
  for(const [id,m] of Object.entries(maskiner&&typeof maskiner==='object'?maskiner:{})){
    if(!/^[a-z0-9-]{1,20}$/.test(id)||!m||!Number.isFinite(m.t))continue;
    if(!b||m.t>b.t)b=m;
  }
  if(!b)return null;
  const harStalle=Number.isInteger(b.seg)&&b.seg>=0&&b.seg<ANTAL_SEG;
  // Den sista sträckan är kortare än tio meter: mitten räknas ur dess verkliga slut, så att den inte hamnar på starten.
  return {s:harStalle?(b.seg*SEG_M+Math.min(SPAR_L,(b.seg+1)*SEG_M))/2:null, t:b.t, uppdrag:typeof b.uppdrag==='string'?b.uppdrag:''};
}
/* När det senast spårades (u='spara') eller pistades (u='pista'), och hur
   många sträckor som gjordes i samma omgång. Ett pass som bara rättade till
   femtio meter ska inte se ut som att hela varvet är nyspårat. */
function senastUr(strack,u,nu){
  const T=[];
  for(const [k,v] of Object.entries(strack&&typeof strack==='object'?strack:{})){
    const x=v&&v[u];
    if(/^[0-9]{1,4}$/.test(k)&&+k<ANTAL_SEG&&Number.isFinite(x)&&x<=nu+KLOCKFEL_MS)T.push(x);
  }
  if(!T.length)return null;
  const t=Math.max(...T);
  return {t, n:T.filter(x=>x>t-OMGANG_MS).length};
}
const delText=n=>n>=ANTAL_SEG*.95?'Hela varvet.':tal(n*SEG_M/1000,1)+' av '+tal(SPAR_L/1000,1)+' km.';
// Snötemperaturerna ur /publikt/snotemp, som en lista. Vilken som visas avgör snotempRuta().
function snotempUr(snotemp){
  const ut=[];
  for(const [b,v] of Object.entries(snotemp&&typeof snotemp==='object'?snotemp:{}))
    if(/^([1-9]|1[0-9]|20)$/.test(b)&&v&&typeof v==='object')ut.push({c:v.c, t:v.t, brunn:+b});
  return ut;
}
/* Anslagen ur /publikt/anslag som gäller just nu: mellan tiden de börjar
   visas och tiden de tas ned. Texten visas som text, aldrig som kod. Högst
   fem åt gången, det äldsta först. */
const ANSLAG_MAX=240;
function anslagUr(anslag,nu){
  const ut=[];
  for(const [id,a] of Object.entries(anslag&&typeof anslag==='object'?anslag:{})){
    if(!/^[A-Za-z0-9_-]{1,40}$/.test(id)||!a||typeof a.text!=='string'||!Number.isFinite(a.fran)||!Number.isFinite(a.till))continue;
    const text=a.text.trim().slice(0,ANSLAG_MAX);
    if(!text||!(a.fran<=nu&&nu<a.till))continue;
    ut.push({id,text,fran:a.fran,till:a.till});
  }
  return ut.sort((x,y)=>x.fran-y.fran||(x.id<y.id?-1:1)).slice(0,5);
}
// Det som står i en ruta när databasen inte gått att nå: okänt är inte samma sak som inget.
const okandRuta=()=>({varde:'Okänt', under:'Uppgiften gick inte att hämta.', gammal:true});

/* ---------- vad som är spårat ----------
   Kartan visar hela anläggningen, men allt är inte spårat från första dagen
   (Kristian, 1 december: vid premiären kanske en kilometer, sedan mer för
   varje kallperiod). Det som är spårat ritas starkt, resten svagt, och
   sidan säger hur mycket det är. Bara den senaste omgången räknas: varvet
   spåras alltid helt, så det som inte kördes i det senaste passet är inte
   spårat längre (Kristian, 16 december; förut stod en sträcka som spårad i
   sju dygn, och det gamla blev kvar bredvid det nya). En omgång är det som
   gjordes inom sex timmar före den senaste sträckan, som "Senast spårat"
   (senastUr). Efter sju dygn vet sidan inte längre, och inget är spårat. */
const SPARAT_MAX_MS=7*DYGN;
const segLangd=i=>Math.min(SPAR_L,(i+1)*SEG_M)-i*SEG_M;
// S[i] = om sträcka i är spårad, m = meter spårat, t = senaste tiden, hela = om det är hela varvet.
function sparatUr(strack,nu){
  const S=new Array(ANTAL_SEG).fill(false), T=[]; let m=0, t=null;
  for(const [k,v] of Object.entries(strack&&typeof strack==='object'?strack:{})){
    const x=v&&v.spara;
    if(!/^[0-9]{1,4}$/.test(k)||+k>=ANTAL_SEG||!Number.isFinite(x)||x>nu+KLOCKFEL_MS||nu-x>SPARAT_MAX_MS)continue;
    T.push([+k,x]); if(t==null||x>t)t=x;
  }
  for(const [k,x] of T)if(x>t-OMGANG_MS){S[k]=true; m+=segLangd(k);}
  return {S, m, t, hela:m>=SPAR_L*.95};
}
// De sammanhängande spårade bitarna längs spårlinjen, som [från, till] i meter.
function sparatBitar(S){
  const ut=[]; let a=null;
  for(let i=0;i<=S.length;i++){
    if(i<S.length&&S[i]){if(a==null)a=i;}
    else if(a!=null){ut.push([a*SEG_M,Math.min(SPAR_L,i*SEG_M)]); a=null;}
  }
  return ut;
}
// Spårlinjen mellan två ställen (meter längs den), som latitud och longitud: ändarna och linjens brytpunkter emellan.
function linjeMellan(s0,s1){
  const ut=[tillLL(...vidS(s0))];
  for(const p of SPAR)if(p.s>s0&&p.s<s1)ut.push(tillLL(p.x,p.y));
  ut.push(tillLL(...vidS(Math.min(s1,SPAR_L-.001))));
  return ut;
}
/* Var på ett varv det är spårat, som [från, till] i meter från starten: för
   remsan under profilen. Genvägen själv hör inte till någon sträcka och
   räknas aldrig som spårad. */
function sparatIProfil(V,S){
  const ut=[];
  for(let i=1;i<V.P.length;i++){
    const p=V.P[i-1], q=V.P[i];
    if(p.s==null||q.s==null||q.g||!S[Math.min(ANTAL_SEG-1,Math.floor(p.s/SEG_M))])continue;
    if(ut.length&&Math.abs(ut[ut.length-1][1]-p.d)<1e-6)ut[ut.length-1][1]=q.d; else ut.push([p.d,q.d]);
  }
  return ut;
}
