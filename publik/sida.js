'use strict';
/* ==========================================================================
   SIDAN: det som ritar och lyssnar. Räkningen ligger i rakna.js.
   ========================================================================== */
const $=id=>document.getElementById(id);
// ?demo: påhittade värden, märkta EXEMPELDATA. Då läses inte databasen.
const DEMO=new URLSearchParams(location.search).has('demo');
const STILLA=matchMedia('(prefers-reduced-motion: reduce)').matches;
const morkt=()=>matchMedia('(prefers-color-scheme: dark)').matches;
const css=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const svg=(d,s=20)=>`<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IKON={
  flagga:svg('<path d="M6 21V4"/><path d="M6 4h12l-2.5 4L18 12H6"/>'),
  hus:svg('<path d="M4 11l8-7 8 7"/><path d="M6 10v9h12v-9"/><path d="M10 19v-5h4v5"/>'),
  p:'<span class="pbok">P</span>',
  dusch:svg('<path d="M4 11a8 8 0 0 1 16 0z"/><path d="M8 15v2M12 15v4M16 15v2"/>'),
  utsikt:svg('<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.5"/>'),
  maskin:svg('<rect x="3" y="14" width="18" height="5" rx="2.5"/><path d="M6 14V9h7l3 5"/><path d="M12 9V5"/>'),
  akare:svg('<circle cx="14.5" cy="5" r="1.8"/><path d="M5 20l14-3"/><path d="M13 9l-3.5 4 3.5 2.5V18"/><path d="M13 9l4 2.5"/>'),
};
const kartstil=()=>'https://tiles.openfreemap.org/styles/'+(morkt()?'dark':'liberty');

let V=null, VHELA=null, VGEN=null, valt='hela', prov='klocka', provT0=Date.now(), provMaskin=null;
let karta=null, markor={}, lopare=null, pekare=null, valdPlats=null;
// Kartans luft runt spåret, och om besökaren själv har flyttat kartan.
const KARTKANT={top:70,bottom:46,left:44,right:56};
let kartRord=false;
let PR=null, fast=null, akD=0, sistBild=0, sistLage='', sistOppetRuta='';
let vader=null, vaderForsok=0, uppg='farska', uppgT0=Date.now(), sistRutor='';
// Det som lästs ur den publika delen, och om läsningen går: 'vantar', 'ja' eller 'nej'.
let pub=null, kontakt='vantar', strom=null;
// Vad som är spårat just nu (ur sparatUr), eller null när det inte är känt.
let sparat=null, sistSparat='', sistAnslag='';

/* ---------- varvet, siffrorna och tabellen ---------- */
function byggOm(){
  VHELA=varv(false); VGEN=varv(true); V=valt==='genvag'?VGEN:VHELA;
  akD=Math.min(akD,V.langd); fast=null;
  ritaFakta(); ritaProfil(); ritaTabell(); kartData(); ritaLage(true);
}
function ritaFakta(){
  const hogst=Math.max(...V.P.map(p=>p.j)), st=stigning(V);
  const ruta=(a,b)=>`<div><small>${a}</small><b>${b}</b></div>`;
  const sp=!sparat?'–':sparat.hela?'Hela varvet':sparat.m>0?sv(sparat.m/1000)+' <i>av '+sv(SPAR_L/1000)+' km</i>':'Inget än';
  $('fakta').innerHTML=ruta('Spårat nu',sp)+ruta('Slinga',valt==='genvag'?'Med genvägen':'Hela varvet')+ruta('Längd',sv(V.langd/1000)+' km')+ruta('Stigning',Math.round(st)+' m')
    +ruta('Högsta punkt','<i>ca</i> '+Math.round(hogst)+' m <i>ö.h.</i>')+ruta('Öppet',sistOppetRuta=oppetRuta(lageNu(Date.now()),kand()));   // bara siffror och fasta ord ur räkningen
  const kort=VHELA.langd-VGEN.langd, mindre=stigning(VHELA)-stigning(VGEN), gen=valt==='genvag';
  // Profilen byts med varvet, så att sträckorna stämmer för den som genar. Knappen finns också här, intill profilen.
  const kn=document.createElement('button'); kn.type='button'; kn.textContent=gen?'Visa hela varvet':'Visa profilen med genvägen';
  kn.addEventListener('click',()=>valjVarv(gen?'hela':'genvag'));
  $('besk').replaceChildren((gen
    ?`Med genvägen i norra vändslingan slipper du backen ned och upp. Varvet blir ${Math.round(kort/10)*10} meter kortare, med ${Math.round(mindre)} meter mindre stigning.`
    :`Start och mål vid brunn 6. Den streckade linjen i profilen är genvägen i norra vändslingan: varvet blir ${Math.round(kort/10)*10} meter kortare, utan backen ned och upp.`)+' ',kn);
}
function ritaTabell(){
  const B=backar(V), t=document.createElement('table');
  t.innerHTML='<thead><tr><th>Backe</th><th>Från</th><th>Till</th><th>Höjdskillnad</th><th>Brantaste 50 m</th></tr></thead>';
  const tb=t.createTBody();
  for(const b of B){
    const r=tb.insertRow();
    for(const c of [b.upp?'Uppför':'Utför',km(b.d0),km(b.d1),sv(b.dh,0)+' m',sv(b.brant,0)+' %'])r.insertCell().textContent=c;
  }
  $('tabell').replaceChildren(t);
}

/* ---------- höjdprofilen ---------- */
function ritaProfil(){
  const el=$('profil'), W=Math.max(280,el.clientWidth||600), H=W<520?190:230, m={l:46,r:10,t:12,b:26};
  const P=V.P, L=V.langd, hs=P.map(p=>p.j), y0=Math.floor((Math.min(...hs)-1.5)/5)*5, y1=Math.ceil((Math.max(...hs)+1)/5)*5;
  const x=d=>m.l+(W-m.l-m.r)*d/L, y=h=>m.t+(H-m.t-m.b)*(1-(h-y0)/(y1-y0)), yb=y(y0);
  const linje=P.map((p,i)=>(i?'L':'M')+x(p.d).toFixed(1)+' '+y(p.j).toFixed(1)).join('');
  let s=`<svg viewBox="0 0 ${W} ${H}" height="${H}" aria-hidden="true">`;
  for(let h=y0;h<=y1;h+=5)s+=`<line x1="${m.l}" x2="${W-m.r}" y1="${y(h)}" y2="${y(h)}" stroke="var(--rutn)"/><text x="${m.l-8}" y="${y(h)+4}" text-anchor="end">${h} m</text>`;
  s+=`<path d="${linje}L${x(L)} ${yb}L${x(0)} ${yb}Z" fill="var(--spar)" opacity=".12"/>`;
  const B=backar(V);
  for(const b of B){
    const bit=P.filter(p=>p.d>=b.d0&&p.d<=b.d1), xa=x(b.d0), xb=x(b.d1);
    s+=`<path d="M${xa} ${yb}${bit.map(p=>'L'+x(p.d).toFixed(1)+' '+y(p.j).toFixed(1)).join('')}L${xb} ${yb}Z" fill="var(${b.upp?'--upp':'--ner'})" opacity=".5" stroke="var(--yta)" stroke-width="2"/>`;
  }
  s+=`<path d="${linje}" fill="none" stroke="var(--spar)" stroke-width="2" stroke-linejoin="round"/>`;
  // Procenten står i varje backe som är hög nog. Krockar två, står den brantaste kvar.
  const skyltar=[];
  for(const b of [...B].sort((p,q)=>Math.abs(q.brant)-Math.abs(p.brant))){
    const xm=(x(b.d0)+x(b.d1))/2, bredd=sv(b.brant,0).length*7+14;
    if(yb-y(vidD(V,(b.d0+b.d1)/2).h)<20||skyltar.some(o=>Math.abs(o.xm-xm)<(o.bredd+bredd)/2+2))continue;
    skyltar.push({xm,bredd}); s+=`<text class="proc" x="${xm.toFixed(1)}" y="${yb-6}" text-anchor="middle">${sv(b.brant,0)} %</text>`;
  }
  // Genvägen: på hela varvet en streckad linje över dalen (ett tryck visar varvet med genvägen), annars ett märke där den går.
  const gp=genvagIProfil(V,VGEN), gx0=x(gp.d0), gx1=x(gp.d1), gy0=y(gp.h0), gy1=y(gp.h1), gxm=Math.max(m.l+32,Math.min(W-m.r-32,(gx0+gx1)/2)), gym=Math.min(gy0,gy1);
  // Texten står ovanför profilen där den är som högst under ordet, så att linjen inte går genom den.
  const gtx=Math.min(gym,...P.filter(p=>Math.abs(x(p.d)-gxm)<36).map(p=>y(p.j)))-8;
  if(!V.genvag)s+=`<g id="pgen" style="cursor:pointer"><title>Visa profilen med genvägen</title><rect x="${Math.min(gx0,gxm-34)}" y="${gtx-18}" width="${Math.max(gx1,gxm+34)-Math.min(gx0,gxm-34)}" height="${Math.max(gy0,gy1)-gtx+26}" fill="transparent"/>`
    +`<line x1="${gx0.toFixed(1)}" y1="${gy0.toFixed(1)}" x2="${gx1.toFixed(1)}" y2="${gy1.toFixed(1)}" stroke="var(--spar)" stroke-width="2" stroke-dasharray="5 4"/><text class="gen" x="${gxm.toFixed(1)}" y="${gtx.toFixed(1)}" text-anchor="middle">Genvägen</text></g>`;
  else s+=`<line x1="${gxm.toFixed(1)}" x2="${gxm.toFixed(1)}" y1="${(gym-5).toFixed(1)}" y2="${Math.min(gym-18,gtx+5).toFixed(1)}" stroke="var(--dov2)"/><text class="gen" x="${gxm.toFixed(1)}" y="${Math.min(gym-23,gtx).toFixed(1)}" text-anchor="middle">Genvägen</text>`;
  s+=`<line x1="${m.l}" x2="${W-m.r}" y1="${yb}" y2="${yb}" stroke="var(--axel)"/>`;
  // Remsan under profilen visar var på varvet det är spårat.
  if(sparat)for(const [a,b] of sparatIProfil(V,sparat.S))s+=`<line class="sparat" x1="${x(a).toFixed(1)}" x2="${x(b).toFixed(1)}" y1="${yb+4}" y2="${yb+4}" stroke="var(--spar)" stroke-width="5"/>`;
  const steg=W<400&&L>2600?1000:500;
  for(let d=0;d<=L&&x(L)-x(d)>=62;d+=steg)s+=`<text x="${x(d)}" y="${H-6}" text-anchor="${d?'middle':'start'}">${d?sv(d/1000)+' km':'Start'}</text>`;
  s+=`<text x="${x(L)}" y="${H-6}" text-anchor="end">Mål</text>`;
  s+=`<g id="kors" visibility="hidden"><line id="korslinje" y1="${m.t}" y2="${yb}" stroke="var(--dov2)" stroke-dasharray="3 3"/><circle id="korsprick" r="5" fill="var(--yta)" stroke="var(--spar)" stroke-width="3"/></g>`;
  s+=`<g id="pdot" visibility="hidden"><circle r="7" fill="var(--yta)"/><circle id="pdotfyll" r="5"/></g>`;
  s+='</svg><div class="tips" id="tips" hidden></div>';
  el.innerHTML=s;
  if($('pgen'))$('pgen').addEventListener('click',e=>{e.stopPropagation();valjVarv('genvag');});
  PR={W,H,m,L,x,y,yb,B};
}
function korsVisa(d){
  if(!PR)return; d=Math.max(0,Math.min(V.langd,d));
  const p=vidD(V,d), px=PR.x(d), py=PR.y(p.h), b=PR.B.find(b=>d>=b.d0&&d<=b.d1);
  $('kors').setAttribute('visibility','visible');
  $('korslinje').setAttribute('x1',px); $('korslinje').setAttribute('x2',px);
  $('korsprick').setAttribute('cx',px); $('korsprick').setAttribute('cy',py);
  const t=$('tips'); t.hidden=false; t.replaceChildren();
  const rad=(stark,text)=>{const r=document.createElement('div'), s=document.createElement('b'); s.textContent=stark; r.append(s,' '+text); t.append(r);};
  rad(km(d),'från starten'); rad('ca '+Math.round(p.h)+' m','över havet');
  rad(sv(lutning50(V,d),0)+' %',b?(b.upp?'uppför':'utför')+', brantast '+sv(b.brant,0)+' %':'lutning');
  const tw=t.offsetWidth, th=t.offsetHeight;
  t.style.left=Math.max(0,Math.min(PR.W-tw,px-tw/2))+'px';
  t.style.top=Math.max(0,py-th-14)+'px';
  if(pekare){pekare.setLngLat([p.lon,p.lat]); pekare.getElement().hidden=false;}
  PR.d=d;
}
function korsDolj(){
  if(fast!=null){korsVisa(fast);return;}
  if($('kors'))$('kors').setAttribute('visibility','hidden');
  if($('tips'))$('tips').hidden=true;
  if(pekare)pekare.getElement().hidden=true;
  if(PR)PR.d=null;
}
function profilLyssna(){
  const el=$('profil');
  const dVid=e=>{const r=el.getBoundingClientRect(); return (e.clientX-r.left-PR.m.l)/(PR.W-PR.m.l-PR.m.r)*V.langd;};
  el.addEventListener('pointermove',e=>{if(PR)korsVisa(dVid(e));});
  el.addEventListener('pointerleave',korsDolj);
  el.addEventListener('click',e=>{if(!PR)return; const d=Math.max(0,Math.min(V.langd,dVid(e))); fast=fast!=null&&Math.abs(PR.x(fast)-PR.x(d))<12?null:d; korsDolj();});
  el.addEventListener('keydown',e=>{
    const steg={ArrowLeft:-10,ArrowRight:10,Home:-1e9,End:1e9}[e.key]; if(steg==null){if(e.key==='Escape'){fast=null;korsDolj();}return;}
    e.preventDefault(); fast=Math.max(0,Math.min(V.langd,(fast??PR.d??0)+steg*(e.shiftKey?5:1))); korsVisa(fast);
  });
  el.addEventListener('blur',()=>{fast=null;korsDolj();});
  new ResizeObserver(()=>{if(PR&&Math.abs(PR.W-el.clientWidth)>4){ritaProfil();korsDolj();}}).observe(el);
}

/* ---------- kartan ---------- */
const ll=p=>[p.lon,p.lat];
function granser(){
  const b=new maplibregl.LngLatBounds();
  for(const [la,lo] of SPARDATA.linje)b.extend([lo,la]);
  for(const p of PLATSER)b.extend(ll(p));
  return b;
}
function pilBild(farg){
  const n=28, c=document.createElement('canvas'); c.width=c.height=n; const g=c.getContext('2d');
  g.strokeStyle=farg; g.lineWidth=5; g.lineCap='round'; g.lineJoin='round';
  g.beginPath(); g.moveTo(9,6); g.lineTo(19,14); g.lineTo(9,22); g.stroke();
  return g.getImageData(0,0,n,n);
}
const linjeData=k=>({type:'Feature',properties:{},geometry:{type:'LineString',coordinates:k}});
/* Den mörka kartan är nästan svart. Vägarna och skogen ljusas upp så att
   det går att känna igen sig. */
function stilPutsa(){
  if(!morkt())return;
  for(const l of karta.getStyle().layers){
    try{
      if(l.type==='line'&&/^highway_/.test(l.id)&&!/casing/.test(l.id))karta.setPaintProperty(l.id,'line-color',/path/.test(l.id)?'#44536a':'#5f6f86');
      if(l.id==='landcover_wood'||l.id==='landuse_park'){karta.setPaintProperty(l.id,'fill-color','#14261f');karta.setPaintProperty(l.id,'fill-opacity',1);}
    }catch(e){}
  }
}
function lagerPa(){
  if(karta.getSource('aktiv'))return;
  stilPutsa();
  // Grått är anläggningen och den valda slingan. Blått är det som är spårat.
  const spar=css('--spar'), kant=css('--sparkant'), ej=css('--ej');
  for(const n of ['hela','genvag','aktiv','sparat'])karta.addSource(n,{type:'geojson',data:linjeData([])});
  const rund={'line-cap':'round','line-join':'round'};
  karta.addLayer({id:'hela-kant',type:'line',source:'hela',layout:rund,paint:{'line-color':kant,'line-width':7,'line-opacity':.85}});
  karta.addLayer({id:'hela',type:'line',source:'hela',layout:rund,paint:{'line-color':ej,'line-width':3,'line-opacity':.8}});
  karta.addLayer({id:'genvag-kant',type:'line',source:'genvag',layout:rund,paint:{'line-color':kant,'line-width':7,'line-opacity':.85}});
  karta.addLayer({id:'genvag',type:'line',source:'genvag',paint:{'line-color':ej,'line-width':3.5,'line-dasharray':[1.4,1.2]}});
  karta.addLayer({id:'aktiv-kant',type:'line',source:'aktiv',layout:rund,paint:{'line-color':kant,'line-width':9}});
  karta.addLayer({id:'aktiv',type:'line',source:'aktiv',layout:rund,paint:{'line-color':ej,'line-width':5}});
  karta.addLayer({id:'sparat-kant',type:'line',source:'sparat',layout:rund,paint:{'line-color':kant,'line-width':11}});
  karta.addLayer({id:'sparat',type:'line',source:'sparat',layout:rund,paint:{'line-color':spar,'line-width':7}});
  if(karta.hasImage('pil'))karta.removeImage('pil');
  karta.addImage('pil',pilBild(kant),{pixelRatio:2});
  karta.addLayer({id:'pilar',type:'symbol',source:'aktiv',layout:{'symbol-placement':'line','symbol-spacing':90,'icon-image':'pil','icon-size':.8,'icon-padding':6}});
  kartData();
}
function kartData(){
  if(!karta||!karta.getSource('aktiv'))return;
  karta.getSource('hela').setData(linjeData(SPARDATA.linje.map(([la,lo])=>[lo,la])));
  karta.getSource('aktiv').setData(linjeData(V.P.map(ll)));
  const g=genvagS(), a=tillLL(...vidS(g.a)), b=tillLL(...vidS(g.b));
  karta.getSource('genvag').setData(linjeData([[a[1],a[0]],[b[1],b[0]]]));
  const bitar=sparat?sparatBitar(sparat.S):[];
  karta.getSource('sparat').setData({type:'Feature',properties:{},geometry:{type:'MultiLineString',coordinates:bitar.map(([s0,s1])=>linjeMellan(s0,s1).map(([la,lo])=>[lo,la]))}});
}
function valjPlats(id,flytta){
  valdPlats=valdPlats===id?null:id;
  for(const p of PLATSER){const e=markor[p.id]&&markor[p.id].getElement(); if(e){e.classList.toggle('vald',p.id===valdPlats); e.style.zIndex=p.id===valdPlats?5:'';}}
  const p=plats(valdPlats);
  if(p&&karta&&flytta){kartRord=true; karta.easeTo({center:ll(p),duration:500}); $('kartram').scrollIntoView({block:'nearest',behavior:STILLA?'auto':'smooth'});}
}
function kartaStart(){
  if(!window.maplibregl){$('karta').innerHTML='<p class="kartfel">Kartan kunde inte laddas. Profilen och uppgifterna nedan gäller ändå.</p>';return;}
  karta=new maplibregl.Map({container:'karta',style:kartstil(),bounds:granser(),fitBoundsOptions:{padding:KARTKANT},
    attributionControl:false,cooperativeGestures:true,maxZoom:19,minZoom:10,
    locale:{'CooperativeGesturesHandler.WindowsHelpText':'Håll Ctrl och rulla för att zooma i kartan','CooperativeGesturesHandler.MacHelpText':'Håll ⌘ och rulla för att zooma i kartan',
      'CooperativeGesturesHandler.MobileHelpText':'Använd två fingrar för att flytta kartan','NavigationControl.ZoomIn':'Zooma in','NavigationControl.ZoomOut':'Zooma ut',
      'FullscreenControl.Enter':'Helskärm','FullscreenControl.Exit':'Lämna helskärm','AttributionControl.ToggleAttribution':'Visa källor'}});
  karta.addControl(new maplibregl.NavigationControl({showCompass:false}),'bottom-right');
  karta.addControl(new maplibregl.FullscreenControl({container:$('kartram')}),'bottom-right');
  karta.addControl(new maplibregl.ScaleControl({unit:'metric',maxWidth:90}),'bottom-left');
  karta.addControl(new maplibregl.AttributionControl({compact:true}),'bottom-left');
  karta.on('style.load',lagerPa);
  /* Kartan passas in efter spåret när den skapas. Ändrar rutan storlek
     efteråt (telefonen vrids, eller sidan öppnades i en flik som inte
     syntes) passas den in igen, tills besökaren själv har flyttat kartan. */
  for(const h of ['dragstart','zoomstart','rotatestart','pitchstart'])karta.on(h,e=>{if(e.originalEvent)kartRord=true;});
  karta.on('resize',()=>{if(!kartRord)karta.fitBounds(granser(),{padding:KARTKANT,duration:0});});
  // Källorna står hopfällda bakom i-knappen, så att de inte täcker kartan på en telefon.
  karta.once('load',()=>{const a=$('karta').querySelector('.maplibregl-ctrl-attrib'); if(a){a.removeAttribute('open'); a.classList.remove('maplibregl-compact-show');}});
  karta.on('click',e=>{
    if(valdPlats)valjPlats(valdPlats);
    // Ett tryck på spåret visar stället i profilen.
    const [x,y]=tillXY(e.lngLat.lat,e.lngLat.lng); let b=null;
    for(const p of V.P){const d=Math.hypot(p.x-x,p.y-y); if(!b||d<b.d)b={d,p};}
    const mPerPx=40075016*Math.cos(e.lngLat.lat*Math.PI/180)/(512*2**karta.getZoom());
    if(b&&b.d<=Math.max(12,22*mPerPx)){fast=b.p.d;korsVisa(fast);} else {fast=null;korsDolj();}
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{karta.setStyle(kartstil(),{diff:false});ritaProfil();});
  for(const p of PLATSER){
    const b=document.createElement('button'); b.type='button'; b.className='plats '+p.id+(p.osaker?' osaker':''); b.setAttribute('aria-label',p.namn);
    b.innerHTML=IKON[p.ikon]+'<span class="skylt"><b></b><span></span></span>';
    b.querySelector('.skylt b').textContent=p.namn; b.querySelector('.skylt span').textContent=p.text+(p.osaker?' Ungefärligt läge.':'');
    b.addEventListener('click',e=>{e.stopPropagation();valjPlats(p.id);});
    markor[p.id]=new maplibregl.Marker({element:b,anchor:'center'}).setLngLat(ll(p)).addTo(karta);
  }
  const mk=(klass)=>{const e=document.createElement('div'); e.className=klass; e.hidden=true; return new maplibregl.Marker({element:e,anchor:'center'}).setLngLat(ll(plats('start'))).addTo(karta);};
  pekare=mk('pekare'); lopare=mk('lopare');
}

/* ---------- läget, och det som rör sig ---------- */
// Maskinen ur den publika delen. I exempelläget en påhittad: 9 km/h längs spåret från starten.
function maskinNu(nu){
  if(!DEMO)return maskinUr(pub&&pub.maskin);
  if(prov==='kor')return {s:varvS(VHELA.s0+(nu-provT0)/1000*2.5), t:nu, uppdrag:'spara'};
  if(prov==='nyss')return provMaskin;
  return null;
}
/* Öppettiderna och stängningarna, som räkningen vill ha dem: ur den publika
   delen, eller påhittade i exempelläget. Har den publika delen aldrig gått
   att läsa blir det 06–22 utan stängningar, men då säger raden överst
   "Okänt" (kand), inte "Öppet". */
const oppetL=()=>oppetUr(DEMO?demoOppet():pub&&pub.oppet);
// Om den publika delen gått att läsa: true, false, eller 'vantar' innan första svaret har kommit.
const kand=()=>DEMO||(!!pub&&kontakt==='ja')?true:!pub&&kontakt==='vantar'?'vantar':false;
/* Exempellägets stängningar, i samma form som under /publikt/oppet. Tiderna
   räknas från dagens datum, och knapparna låtsas att klockan är tolv (elva
   på kvällen för Natt), så att raden blir densamma när som helst på dygnet. */
function demoOppet(){
  const d=Oppettid.sv(provT0).dygn, kl=(dag,tim)=>Oppettid.svTid(d+dag,tim*60);
  const S={snart:{orsak:'sno',omf:'hela',fran:kl(0,20),till:kl(2,6)},
    stangt:{orsak:'sno',omf:'hela',fran:kl(0,8),till:kl(2,6),rad:'Parkeringen är öppen som vanligt.'},
    tills:{orsak:'brist',omf:'hela',fran:kl(0,8)},
    delvis:{orsak:'even',omf:'delar',fran:kl(0,10),till:kl(0,14),rad:'Följ skyltarna vid starten.'},
    sasong:{orsak:'sasong',omf:'hela',fran:kl(0,8)}}[prov];
  return S?{stangning:{exempel:S}}:{};
}
// Klockan som raden om öppet och stängt räknas mot: den riktiga, utom för exempellägets knappar.
function oppetKlocka(nu){
  if(!DEMO||prov==='klocka'||prov==='kor'||prov==='nyss')return nu;
  return Oppettid.svTid(Oppettid.sv(provT0).dygn,(prov==='natt'?23:12)*60);
}
function lageNu(nu){ return lage(nu,maskinNu(nu),oppetL(),oppetKlocka(nu)); }
function ritaLage(tvinga){
  const nu=Date.now(), mk=maskinNu(nu), K=kand(), L=lageNu(nu), T=lageText(L,mk,V,K,sparat), nyckel=JSON.stringify(T);
  // Rutan Öppet bland siffrorna följer med när läget byts.
  if(V&&oppetRuta(L,K)!==sistOppetRuta)ritaFakta();
  if(!tvinga&&nyckel===sistLage)return; sistLage=nyckel;
  const el=$('lage'); el.className='lage '+T.klass; el.replaceChildren();
  // Allt sätts som text (textContent): den egna raden har en administratör skrivit, och den får aldrig bli kod.
  const prick=document.createElement('i'), b=document.createElement('b');
  const rad=(t,klass)=>{const s=document.createElement('span'); if(klass)s.className=klass; s.textContent=t; el.append(s);};
  prick.className='prick'; b.textContent=T.rubrik; el.append(prick,b);
  if(T.text)rad(T.text); for(const r of T.rader)rad(r.t,r.egen?'egen':''); if(T.ord)rad(T.ord,'ord');
}
function loparVisa(klass,ikon,p,d){
  if(lopare){const e=lopare.getElement(); if(e.dataset.k!==klass){e.dataset.k=klass; e.className='lopare '+klass; e.innerHTML=IKON[ikon];} e.hidden=false; lopare.setLngLat([p.lon,p.lat]);}
  const g=$('pdot'); if(!g)return;
  if(d==null){g.setAttribute('visibility','hidden');return;}
  g.setAttribute('visibility','visible'); g.setAttribute('transform',`translate(${PR.x(d).toFixed(1)} ${PR.y(vidD(V,d).h).toFixed(1)})`);
  $('pdotfyll').setAttribute('fill',klass.startsWith('maskin')?(klass.includes('tyst')?'var(--dov2)':'var(--maskin)'):'var(--spar)');
}
function loparDolj(){ if(lopare)lopare.getElement().hidden=true; const g=$('pdot'); if(g)g.setAttribute('visibility','hidden'); }
function bild(t){
  const dt=Math.min(.1,Math.max(0,(t-sistBild)/1000)); sistBild=t;
  const nu=Date.now(), L=lageNu(nu), mk=maskinNu(nu);
  // En maskin som är ute utan känt ställe ritas inte på kartan: rubriken säger att den är ute.
  if(L.maskin!=='ingen'&&Number.isFinite(mk.s)){const [x,y]=vidS(mk.s), [lat,lon]=tillLL(x,y); loparVisa('maskin'+(L.maskin==='nyss'?' tyst':''),'maskin',{lat,lon},dForS(V,mk.s));}
  else if(L.akare&&kand()===true&&sparat&&sparat.hela&&!STILLA){
    // Åkaren tar varvet på drygt en minut, saktare uppför och fortare utför.
    const p=vidD(V,akD); akD=(akD+V.langd/70*Math.max(.45,Math.min(1.9,1-p.lut*7))*dt)%V.langd; loparVisa('akare','akare',p,akD);
  }else loparDolj();
  requestAnimationFrame(bild);
}

/* ---------- uppgifterna över kartan ---------- */
/* Exempellägets påhittade uppgifter, i samma form som den publika delen av
   databasen, så att de går samma väg som de riktiga. */
function demoPub(){
  const t=uppgT0, H=3600000, strack={};
  const marka=(a,b,tid)=>{for(let i=a;i<=b;i++)strack[i]={spara:tid-(b-i)*4000};};
  if(uppg==='farska')marka(45,135,t-5.5*H);                   // södra delen, knappt en kilometer
  else if(uppg==='hela')marka(0,ANTAL_SEG-1,t-5.5*H);
  else if(uppg==='gamla')marka(0,ANTAL_SEG-1,t-3.2*DYGN);
  const gammalt=uppg==='gamla'||uppg==='inget';
  const anslag={a1:{text:'Premiär på torsdag. Spåret är öppet 06–22.',fran:t-H,till:t+2*DYGN},
    a2:{text:'På torsdag kväll 18–20 bjuder vi på kaffe och lussekatt i värmestugan.\nKom förbi och träffa våra funktionärer.',fran:t-H/2,till:t+2*DYGN}};
  return {strack, anslag, snotemp:gammalt?{9:{c:-3.5,t:t-30*H}}:{15:{c:-5.1,t:t-6*H},9:{c:-4.5,t:t-5.2*H}}};
}
// Det sidan vet om spårningen och snötemperaturen: ur den publika delen, eller påhittat i exempelläget. null när databasen inte gått att läsa än.
const kalla=()=>DEMO?demoPub():pub;
function uppgifter(nu){
  const K=kalla(); if(!K)return null;
  return {sparat:senastUr(K.strack,'spara',nu), sno:snotempUr(K.snotemp)};
}
/* Vad som är spårat ritas om när det ändras: på kartan, i siffrorna, i
   remsan under profilen och i rubriken. Det räknas om varje halvminut, så
   att en sträcka som blivit för gammal faller bort av sig själv. */
function sparatUppdatera(){
  const K=kalla();
  sparat=K?sparatUr(K.strack,Date.now()):null;
  const nyckel=sparat?sparat.S.map(x=>x?1:0).join(''):'okänt';
  if(nyckel===sistSparat)return; sistSparat=nyckel;
  if(!V)return;
  kartData(); ritaFakta(); ritaProfil(); korsDolj(); ritaLage(true);
}
async function vaderHamta(){
  vaderForsok=Date.now();
  // Går det inte att hämta står det gamla kvar tills det är för gammalt: då visar rutan "Okänt".
  // Samma svar ger rutan "Väder nu" och skidvädret timme för timme (prognos.js).
  try{const r=await fetch(VADER_URL,{cache:'no-store'}); if(r.ok){const j=await r.json(), v=vaderUrSvar(j); if(v){vader=v; prognosData=prognosUrSvar(j);}}}catch(e){}
  ritaRutor();
}
/* Anslagstavlan: meddelanden från snögruppen som gäller just nu. Texten
   sätts som text (textContent), så att inget i ett meddelande kan bli kod. */
function ritaAnslag(){
  const K=kalla(), A=K?anslagUr(K.anslag,Date.now()):[], nyckel=JSON.stringify(A);
  if(nyckel===sistAnslag)return; sistAnslag=nyckel;
  const el=$('anslag'); el.replaceChildren(); el.hidden=!A.length;
  if(!A.length)return;
  const r=document.createElement('h2'); r.textContent='Från snögruppen';
  if(DEMO){const m=document.createElement('i'); m.className='pah'; m.textContent='påhittat'; r.append(' ',m);}
  el.append(r);
  for(const a of A){const p=document.createElement('p'); p.textContent=a.text; el.append(p);}
}
function ritaRutor(){
  // Går databasen inte att läsa står det "Okänt": det är inte samma sak som att inget är registrerat.
  sparatUppdatera(); ritaAnslag();
  const nu=Date.now(), U=uppgifter(nu), ok=okandRuta(), kt=kontaktText();
  /* Vädret: det hämtade, eller ett exempel i ?demo (då märkt "påhittat"). Finns
     det en prognos timme för timme blir rutan en knapp som fäller ut den. */
  const VK=vaderKalla(), vr=vaderRuta(VK.v,VK.nu), VT=vr.gammal?null:prognosTimmar(VK.P,VK.nu,undefined,oppetL());
  const R=[['Senast spårat',U?senastRuta(U.sparat,nu):ok,DEMO],['Väder nu',vr,VK.ex],['Snötemperatur',U?snotempRuta(U.sno,nu):ok,DEMO]];
  const nyckel=JSON.stringify([R,kt,VT?[VT[0].t,symbol(VT[0])]:null]); if(nyckel===sistRutor){prognosRita();return;} sistRutor=nyckel;
  $('kontakt').textContent=kt; $('kontakt').hidden=!kt;
  const el=$('rutor'); el.replaceChildren();
  for(const [namn,r,pahittad] of R){
    const knapp=r===vr&&!!VT, d=document.createElement(knapp?'button':'div'), s=document.createElement('small'), b=document.createElement('b'), u=document.createElement('span');
    d.className='ruta'+(r.gammal?' gammal':''); s.textContent=namn; b.textContent=r.varde; u.textContent=r.under;
    if(pahittad){const m=document.createElement('i'); m.className='pah'; m.textContent='påhittat'; s.append(' ',m);}
    d.append(s,b,u); if(knapp)vaderKnapp(d,VT); el.append(d);
  }
  prognosRita();
}
function ritaChips2(){
  const el=$('chips2'); el.replaceChildren();
  for(const [id,namn] of [['farska','En del spårat'],['hela','Hela varvet spårat'],['gamla','Gamla uppgifter'],['inget','Inget spårat']]){
    const b=document.createElement('button'); b.type='button'; b.textContent=namn; b.setAttribute('aria-pressed',id===uppg);
    b.addEventListener('click',()=>{uppg=id; ritaChips2(); ritaRutor();});
    el.append(b);
  }
}

/* ---------- den publika delen av databasen ----------
   En enda öppen läsning (EventSource): först kommer allt, sedan bara det som
   ändras. Den stängs när sidan inte syns. Sidan skriver ingenting. */
function pubTaEmot(typ,e){
  let h; try{h=JSON.parse(e.data);}catch(x){return;}
  pub=pubHandelse(pub,typ,h); kontakt='ja';
  ritaRutor(); ritaLage(true);
}
function pubStang(){ if(strom){strom.close(); strom=null;} }
function pubTappad(){ kontakt='nej'; ritaRutor(); ritaLage(true); }
function pubLyssna(){
  if(DEMO||strom||document.hidden)return;
  if(!window.EventSource){pubTappad();return;}
  strom=new EventSource(PUB_URL);
  strom.addEventListener('put',e=>pubTaEmot('put',e));
  strom.addEventListener('patch',e=>pubTaEmot('patch',e));
  // Databasen har stängt läsningen: sluta lyssna.
  for(const n of ['cancel','auth_revoked'])strom.addEventListener(n,()=>{pubStang();pubTappad();});
  // Ett avbrott: webbläsaren försöker själv igen. Har den gett upp försöker sidan om en halv minut.
  strom.onerror=()=>{ if(strom&&strom.readyState===2){pubStang();setTimeout(pubLyssna,30000);} pubTappad(); };
}
function kontaktText(){
  if(DEMO||kontakt!=='nej')return '';
  return pub?'Ingen kontakt med databasen just nu. Det som står om pistmaskinen, spårningen och snötemperaturen kan vara gammalt.'
    :'Uppgifterna om pistmaskinen, spårningen och snötemperaturen gick inte att hämta. Sidan försöker igen.';
}

/* ---------- knapparna ---------- */
function ritaPlatser(){
  const ul=$('platser'); ul.replaceChildren();
  for(const p of PLATSER){
    const li=document.createElement('li'), b=document.createElement('button'); b.type='button';
    b.innerHTML=`<span class="ik ${p.id}">${IKON[p.ikon]}</span><span><b></b><span class="om"></span></span>`;
    b.querySelector('b').textContent=p.namn; b.querySelector('.om').textContent=p.text;
    b.addEventListener('click',()=>{if(valdPlats===p.id)valdPlats=null; valjPlats(p.id,true);});
    li.append(b); ul.append(li);
  }
  const li=document.createElement('li');
  li.innerHTML='<button type="button"><span class="linje"><svg width="30" height="8" viewBox="0 0 30 8" aria-hidden="true"><path d="M2 4h26" stroke="var(--spar)" stroke-width="3.5" stroke-dasharray="6 5"/></svg></span><span><b>Genvägen</b><span>I norra vändslingan, förbi backen.</span></span></button>';
  li.firstChild.addEventListener('click',()=>{valjVarv('genvag'); if(karta){kartRord=true; const g=genvagS(), a=tillLL(...vidS(g.a)); karta.easeTo({center:[a[1],a[0]],zoom:Math.max(karta.getZoom(),16),duration:600}); $('kartram').scrollIntoView({block:'nearest',behavior:STILLA?'auto':'smooth'});}});
  ul.append(li);
}
function valjVarv(v){
  valt=v; for(const b of document.querySelectorAll('.val button'))b.setAttribute('aria-pressed',b.dataset.varv===v);
  byggOm();
}
function ritaChips(){
  const C=[['klocka','Som klockan är nu'],['oppet','Öppet'],['kor','Pistmaskinen kör'],['nyss','Kontakten tappad'],['natt','Natt'],
    ['snart','Stänger i kväll'],['stangt','Stängt'],['tills','Stängt tills vidare'],['delvis','Delar stängda'],['sasong','Säsongen slut']], el=$('chips'); el.replaceChildren();
  for(const [id,namn] of C){
    const b=document.createElement('button'); b.type='button'; b.textContent=namn; b.setAttribute('aria-pressed',id===prov);
    b.addEventListener('click',()=>{
      prov=id; provT0=Date.now();
      // "Kontakten tappad": maskinen hördes senast för fyra minuter sedan, en bit in på varvet.
      provMaskin=id==='nyss'?{s:varvS(VHELA.s0+640), t:Date.now()-4*60000, uppdrag:'spara'}:null;
      ritaChips(); ritaLage(true); ritaRutor();   // skidvädret följer stängningarna
    });
    el.append(b);
  }
}
// Källorna, och vad som inte går att veta. I exempelläget sägs det först av allt.
$('fot').innerHTML=(DEMO?'<b>Exempeldata:</b> pistmaskinen, spårningen och snötemperaturen här är påhittade. ':'')
  +'Pistmaskinen, spårningen och snötemperaturen kommer från pistmaskinförarnas mätning. Kör någon utan den igång syns det inte här. '
  +'Höjdprofilen är vår egen inmätning av marken. Vädret är en prognos från <a href="https://open-meteo.com" rel="noopener">Open-Meteo</a>. '
  +'Åkaren är en illustration, ingen riktig åkare. Sidan har inga kakor. Besöken räknas, utan att något sparas i din telefon och utan att något lämnas till någon annan. Slår du på notiser sparas bara telefonens notisadress, under ett anonymt id utan namn, tills du stänger av dem. '
  +'Vill du ha sidan som en ikon på telefonen: välj Lägg till på hemskärmen (iPhone: under Dela) eller Installera app (Android: i webbläsarens meny). '
  +'Kartan hämtas från <a href="https://openfreemap.org" rel="noopener">OpenFreeMap</a> (© OpenMapTiles, data från OpenStreetMap). Sidan sköts av snögruppen.';

for(const b of document.querySelectorAll('.val button'))b.addEventListener('click',()=>valjVarv(b.dataset.varv));
if(DEMO){$('exempel').hidden=false; $('prov').hidden=false; ritaChips(); ritaChips2(); ritaChips3();}
prognosStart(); ritaPlatser(); ritaRutor(); kartaStart(); byggOm(); profilLyssna();
setInterval(ritaLage,1000);
// Rutorna ritas om varje halvminut, så att åldrar räknas upp och gamla värden faller bort. Vädret hämtas var 30:e minut.
setInterval(()=>{ritaRutor(); if(!document.hidden&&Date.now()-vaderForsok>30*60000)vaderHamta();},30000);
// När sidan inte syns stängs läsningen av databasen. När den syns igen kommer allt på nytt.
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){pubStang();return;}
  pubLyssna(); if(Date.now()-vaderForsok>30*60000)vaderHamta();
});
vaderHamta(); pubLyssna();
requestAnimationFrame(bild);

/* BESOK-START
   Besöksräkningen: sidan säger till när den öppnas eller kommer fram på
   skärmen, högst en gång per halvtimme. Ingenting sparas i telefonen för
   det: spärren ligger bara i minnet, och vad som räknas som ett besök avgör
   mottagaren. Det enda som skickas är att det är spårkartan och, när sidan
   öppnas, namnet på webbplatsen besöket kom ifrån (aldrig hela adressen).
   Går anmälan inte fram händer ingenting: den får aldrig störa sidan.
   Ingen anmälan i ?demo, på datorn (localhost), på en förhandskanal eller
   när en robot styr webbläsaren. Samma kod står i Snökoll (app/index.html).

   Märkningen ?fb: länken klubben delar på Facebook slutar på ?fb (Dela på
   anslagstavlan i Snökoll). Ordet läses en gång när sidan öppnas, följer med
   den första anmälan som k, och tas sedan bort ur adressen: annars följer
   det med när någon kopierar adressen eller lägger sidan på hemskärmen, och
   de besöken skulle räknas som Facebook. Inget annat i adressen läses eller
   skickas, och resten av den lämnas som den är. */
const BESOK_PAUS=30*60000;
let besokSist=0, besokForsta=true, besokMark='';
try{
  const fraga=String(location.search||'').replace(/^\?/,'').split('&'), arFb=p=>p==='fb'||p.startsWith('fb=');
  if(fraga.some(arFb)){
    besokMark='fb';
    const kvar=fraga.filter(p=>p&&!arFb(p)).join('&');
    history.replaceState(history.state,'',location.pathname+(kvar?'?'+kvar:'')+(location.hash||''));
  }
}catch(e){}
function besokAnmal(){
  try{
    const v=String(location.hostname||'');
    if(DEMO||document.hidden||navigator.webdriver||location.protocol!=='https:'||!v.includes('.')||/^[0-9.]+$/.test(v)
      ||(v.includes('--')&&/\.(web\.app|firebaseapp\.com)$/.test(v)))return;
    const nu=Date.now(); if(nu-besokSist<BESOK_PAUS)return; besokSist=nu;
    let r=''; if(besokForsta){try{r=document.referrer?new URL(document.referrer).hostname.slice(0,100):'';}catch(e){}}
    const a=besokForsta?0:1, o={y:'karta',d:'karta',r,a};
    // Märkningen följer bara med när sidan öppnas, och bara när den fanns i adressen.
    if(besokForsta&&besokMark)o.k=besokMark;
    besokForsta=false;
    fetch('/api/hej',{method:'POST',keepalive:true,credentials:'omit',cache:'no-store',headers:{'Content-Type':'text/plain'},
      body:JSON.stringify(o)}).catch(()=>{});
  }catch(e){}
}
document.addEventListener('visibilitychange',besokAnmal);
besokAnmal();
/* BESOK-SLUT */
