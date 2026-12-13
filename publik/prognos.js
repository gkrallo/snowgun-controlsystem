'use strict';
/* ==========================================================================
   SKIDVÄDRET PÅ SIDAN: rutan "Väder nu" som knapp, och prognosen som fälls
   ut under rutorna. Räkningen ligger i vader.js. Filen laddas före sida.js
   och gör ingenting själv: sida.js anropar den.

   VÄGEN TILLBAKA ska vara självklar. Prognosen stängs med samma ruta, med
   Stäng, med Esc och med telefonens bakåtknapp (den har en egen post i
   historiken medan den är öppen). Sidan under ligger kvar orörd.

   Allt som skrivs ut som HTML här är siffror och fasta ord ur koden.
   Meningarna sätts som text (textContent).
   ========================================================================== */
// Det som hämtats (sätts av vaderHamta i sida.js), och om prognosen är utfälld.
let prognosData=null, pOppen=false, pVald=null, pNyckel='', pTim=null, pPlats='rad';
// ?demo: ett valt exempel i stället för den riktiga prognosen, med sin egen klocka.
let vEx=null, vExT0=0, vExData=null;
const MIN=60000;

/* Vädret sidan visar just nu: det hämtade, eller ett exempel i ?demo.
   nu = klockan prognosen ska läsas mot. */
function vaderKalla(){
  if(DEMO&&vEx){
    if(!vExData||vExData.id!==vEx){const E=EXEMPEL.find(e=>e.id===vEx), S=exempelSvar(vEx); vExData={id:vEx, nu0:E.nu, v:vaderUrSvar(S), P:prognosUrSvar(S)};}
    return {v:vExData.v, P:vExData.P, nu:vExData.nu0+(Date.now()-vExT0), ex:true};
  }
  return {v:vader, P:prognosData, nu:Date.now(), ex:false};
}

/* ---------- symbolerna ----------
   Ritade i en ruta om 32. De ligger på himlen i remsan, som är ljus på
   dagen och mörk på natten, så färgerna byts med klassen natt. */
const MOLN='M10 23a5 5 0 0 1-.6-9.96 7 7 0 0 1 13.5 1.2A4.5 4.5 0 0 1 22.5 23z';
function ikonSol(cx,cy,r){
  let s=''; for(let i=0;i<8;i++){const a=i*Math.PI/4, c=Math.cos(a), d=Math.sin(a); s+=`M${(cx+c*(r+2.2)).toFixed(1)} ${(cy+d*(r+2.2)).toFixed(1)}L${(cx+c*(r+4.6)).toFixed(1)} ${(cy+d*(r+4.6)).toFixed(1)}`;}
  return `<path class="vi-stral" d="${s}"/><circle class="vi-sol" cx="${cx}" cy="${cy}" r="${r}"/>`;
}
/* Månen med sin fas: den lysande delen är halva skivan plus eller minus en
   ellips. Växande måne lyser till höger (sett från Sverige), avtagande
   till vänster. */
function ikonMane(cx,cy,r,m){
  const rx=(r*Math.abs(1-2*m.andel)).toFixed(2), d=`M${cx} ${cy-r}A${r} ${r} 0 0 1 ${cx} ${cy+r}A${rx} ${r} 0 0 ${m.andel>.5?1:0} ${cx} ${cy-r}Z`;
  return `<circle class="vi-manm" cx="${cx}" cy="${cy}" r="${r}"/><path class="vi-mane" d="${d}"${m.vaxer?'':` transform="matrix(-1 0 0 1 ${2*cx} 0)"`}/>`;
}
const ikonStjarnor='<path class="vi-stj" d="M16 6.5l1.5 3.9 3.9 1.5-3.9 1.5-1.5 3.9-1.5-3.9-3.9-1.5 3.9-1.5z"/><circle class="vi-stj" cx="8" cy="21" r="1.2"/><circle class="vi-stj" cx="24.5" cy="22.5" r="1"/>';
function ikonFall(typ,styrka){
  const X={1:[16],2:[12.5,19.5],3:[10.5,16,21.5]}[styrka||1];
  const droppe=x=>`<path class="vi-regn" d="M${x+.8} 21.5l-1.7 5"/>`;
  const flinga=x=>`<path class="vi-sno" d="M${x-2.3} 24.5h4.6M${x-1.15} 22.5l2.3 4M${x+1.15} 22.5l-2.3 4"/>`;
  return X.map((x,i)=>typ==='regn'?droppe(x):typ==='sno'?flinga(x):(i%2?flinga(x):droppe(x))).join('')+(typ==='blandat'&&X.length===1?flinga(21):'');
}
function vaderIkon(s,x,y,stl){
  let g='';
  const ljus=()=>s.natt?(s.mane?ikonMane(16,16,7.5,s.mane):ikonStjarnor):ikonSol(16,16,5.6);
  if(s.typ==='klart')g=ljus();
  else if(s.typ==='halvklart')g=(s.natt?(s.mane?ikonMane(21,10.5,6,s.mane):'<circle class="vi-stj" cx="23" cy="8" r="1.2"/><circle class="vi-stj" cx="18" cy="5.5" r=".9"/>'):ikonSol(21.5,10.5,4.6))+`<path class="vi-moln" transform="translate(-1.5 5.5) scale(.86)" d="${MOLN}"/>`;
  else if(s.typ==='mulet')g=`<path class="vi-moln mork" d="${MOLN}"/>`;
  else if(s.typ==='dimma')g=`<path class="vi-moln mork" transform="translate(0 -5)" d="${MOLN}"/><path class="vi-dim" d="M7 22.5h18M10 27h12"/>`;
  else if(s.typ==='aska')g=`<path class="vi-moln mork" transform="translate(0 -4.5)" d="${MOLN}"/><path class="vi-blixt" d="M17.5 18.5l-4.5 6h3.4l-1.6 5 5.2-7h-3.4l2.2-4z"/>`;
  else g=`<path class="vi-moln mork" transform="translate(0 -4.5)" d="${MOLN}"/>`+ikonFall(s.typ,s.styrka);
  return `<g class="vi${s.natt?' natt':''}" transform="translate(${x} ${y}) scale(${(stl/32).toFixed(3)})">${g}</g>`;
}

/* ---------- rutan "Väder nu" som knapp ---------- */
function vaderKnapp(d,T){
  d.type='button'; d.classList.add('vader'); d.setAttribute('aria-expanded',pOppen); d.setAttribute('aria-controls','prognos');
  const s=symbol(T[0]), h=document.createElement('i'), m=document.createElement('i');
  h.className='vsky'+(s.natt?' natt':''); h.innerHTML=`<svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">${vaderIkon(s,0,0,32)}</svg>`;
  m.className='mer'; m.innerHTML='<span class="lang">Prognos </span>48 tim <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  d.append(h,m);
  d.addEventListener('click',()=>prognosVisa(!pOppen));
}

/* ---------- remsan: 48 timmar som en bild att dra i sidled ---------- */
const PG={cw:54, tid:15, h0:24, h1:66, sol:80, t0:92, t1:152};
// En mjuk kurva genom punkterna.
function mjuk(P){
  let d='M'+P[0][0].toFixed(1)+' '+P[0][1].toFixed(1);
  for(let i=0;i<P.length-1;i++){
    const a=P[Math.max(0,i-1)], b=P[i], c=P[i+1], e=P[Math.min(P.length-1,i+2)];
    d+=`C${(b[0]+(c[0]-a[0])/6).toFixed(1)} ${(b[1]+(c[1]-a[1])/6).toFixed(1)} ${(c[0]-(e[0]-b[0])/6).toFixed(1)} ${(c[1]-(e[1]-b[1])/6).toFixed(1)} ${c[0].toFixed(1)} ${c[1].toFixed(1)}`;
  }
  return d;
}
/* Himlens färg längs remsan: natt, gryning eller skymning, dag. Ur solens
   tider när de finns, annars ur timmarnas dag och natt. */
function himmelStopp(T,sol){
  const t0=T[0].t, t1=t0+T.length*TIMME, K=[];
  if(sol&&sol.length)for(const d of sol)K.push([d.upp-50*MIN,'n'],[d.upp-8*MIN,'g'],[d.upp+35*MIN,'d'],[d.ned-35*MIN,'d'],[d.ned+8*MIN,'g'],[d.ned+50*MIN,'n']);
  else for(let i=1;i<T.length;i++)if(T[i].dag!==T[i-1].dag)K.push([T[i].t-30*MIN,T[i-1].dag?'d':'n'],[T[i].t+30*MIN,T[i].dag?'d':'n']);
  K.sort((a,b)=>a[0]-b[0]);
  let start=T[0].dag===false?'n':'d'; for(const [t,c] of K)if(t<=t0)start=c;
  const S=[[0,start]]; for(const [t,c] of K)if(t>t0&&t<t1)S.push([(t-t0)/(t1-t0),c]);
  return S.map(([o,c])=>`<stop offset="${o.toFixed(4)}" style="stop-color:var(--h${c})"/>`).join('');
}
function remsa(T,nu,sol,bast,natt=Oppettid.mm(ORD_RESERV.ord.till)+'–'+Oppettid.mm(ORD_RESERV.ord.fran)){
  const n=T.length, cw=PG.cw, W=n*cw, xm=i=>i*cw+cw/2, f=v=>v.toFixed(1);
  const fall=T.some(h=>nederbord(h)||(h.risk!=null&&h.risk>=30)), n1=PG.t1+(fall?50:4), v0=n1+12, H=v0+56;
  const visaKanns=T.some(h=>h.kanns!=null&&Math.abs(h.kanns-h.luft)>=1.5);
  let s=`<svg class="pg-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs>`
    +`<linearGradient id="pghimmel" gradientUnits="userSpaceOnUse" x1="0" x2="${W}" y1="0" y2="0">${himmelStopp(T,sol)}</linearGradient>`
    +'<pattern id="pgrand" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="var(--yta)"/><rect width="2.4" height="5" fill="var(--ner)"/></pattern></defs>';
  // Bästa stunden: en ton bakom timmarna.
  const bi=bast?T.findIndex(h=>h.t===bast.t0):-1;
  if(bi>=0)s+=`<rect class="pg-bastyta" x="${bi*cw+1}" y="1" width="${bast.tim.length*cw-2}" height="${H-2}" rx="12"/>`;
  s+=`<rect x="0" y="${PG.h0}" width="${W}" height="${PG.h1-PG.h0}" rx="12" fill="url(#pghimmel)"/>`;
  T.forEach((h,i)=>{
    const sy=symbol(h);
    // Ett par stjärnor bredvid symbolen de klara nätterna.
    if(sy.natt&&(sy.typ==='klart'||sy.typ==='halvklart'))s+=`<circle class="vi-stj" cx="${i*cw+6}" cy="${PG.h0+9+(i*7)%9}" r=".9" opacity=".7"/><circle class="vi-stj" cx="${i*cw+48}" cy="${PG.h1-8-(i*5)%11}" r=".8" opacity=".6"/>`;
    s+=vaderIkon(sy,xm(i)-15,PG.h0+6,30);
  });
  // Solens upp- och nedgång, under himlen där den byter färg.
  for(const d of sol||[])for(const [t,ord] of [[d.upp,'sol upp'],[d.ned,'sol ned']]){
    const x=(t-T[0].t)/TIMME*cw; if(x<0||x>W)continue;
    s+=`<text class="pg-sol" x="${f(Math.max(38,Math.min(W-38,x)))}" y="${PG.sol}" text-anchor="middle">${ord} ${klockslag(t)}</text>`;
  }
  // Temperaturen som linje, och hur det känns som en streckad under.
  const V=T.flatMap(h=>[h.luft,visaKanns&&h.kanns!=null?h.kanns:h.luft]); let lo=Math.min(...V), hi=Math.max(...V);
  if(hi-lo<6){const m=(hi+lo)/2; lo=m-3; hi=m+3;}
  const ya=PG.t0+18, yb=PG.t1-4, y=v=>yb-(v-lo)/(hi-lo)*(yb-ya);
  if(lo<0&&hi>0){
    s+=`<line class="pg-noll" x1="0" x2="${W}" y1="${f(y(0))}" y2="${f(y(0))}"/>`;
  }
  if(visaKanns)s+=`<path class="pg-kanns" d="${mjuk(T.map((h,i)=>[xm(i),y(h.kanns!=null?h.kanns:h.luft)]))}"/>`;
  s+=`<path class="pg-luft" d="${mjuk(T.map((h,i)=>[xm(i),y(h.luft)]))}"/>`;
  T.forEach((h,i)=>{ s+=`<circle class="pg-prick" cx="${xm(i)}" cy="${f(y(h.luft))}" r="3.2"/><text class="pg-temp" x="${xm(i)}" y="${f(y(h.luft)-9)}" text-anchor="middle">${grad(h.luft)}</text>`; });
  // Nederbörden: staplar i mm per timme. Regn är fyllt, snö är en tom stapel, snöblandat är randigt.
  if(fall)T.forEach((h,i)=>{
    const N=nederbord(h);
    if(N){
      const hh=5+Math.min(1,N.mm/3)*22;
      s+=`<rect class="pg-${N.slag}" x="${xm(i)-11}" y="${f(n1-hh)}" width="22" height="${f(hh)}" rx="3"/><text class="pg-mm" x="${xm(i)}" y="${f(n1-hh-4)}" text-anchor="middle">${tal(N.mm,1)}</text>`;
    }else if(h.risk!=null&&h.risk>=30)s+=`<text class="pg-risk" x="${xm(i)}" y="${n1-3}" text-anchor="middle">${Math.round(h.risk)} %</text>`;
  });
  if(fall)s+=`<line class="pg-bas" x1="0" x2="${W}" y1="${n1}" y2="${n1}"/>`;
  // Vinden: pilen visar vart det blåser, siffran är m/s och byarna står inom parentes.
  T.forEach((h,i)=>{
    if(h.vind==null)return;
    if(h.rikt!=null&&h.vind>=0.5)s+=`<path class="pg-pil" transform="translate(${xm(i)} ${v0+8}) rotate(${Math.round(h.rikt)})" d="M0-7V7M-4 3l4 4 4-4"/>`;
    const by=h.byar!=null&&h.byar-h.vind>=3?`<tspan class="pg-by"> (${Math.round(h.byar)})</tspan>`:'';
    s+=`<text class="pg-vind" x="${xm(i)}" y="${v0+32}" text-anchor="middle">${Math.round(h.vind)}${by}</text>`;
  });
  // Stängda timmar tonas ned och får sin text, så att det inte bara är en färg som säger det.
  // En vanlig natt får sina klockslag (natt, till exempel 22–06). I en stängning av hela spåret står bara "Stängt":
  // när spåret öppnar står överst på sidan. natt är fasta ord och siffror ur räkningen, aldrig text från databasen.
  for(let a=0;a<n;a++){
    if(T[a].op)continue; let b=a; while(b+1<n&&!T[b+1].op)b++;
    s+=`<rect class="pg-stangd" x="${a*cw}" y="${PG.h1+2}" width="${(b-a+1)*cw}" height="${H-PG.h1-2}"/>`;
    for(let k=a;k<=b;k+=4)if(b-k>=1||k===a)s+=`<text class="pg-stangt" x="${k*cw+8}" y="${H-5}">${T.slice(k,Math.min(b,k+3)+1).some(h=>h.stangd)?'Stängt':'Stängt '+natt}</text>`;
    a=b;
  }
  for(let i=1;i<n;i++)if(T[i].dg!==T[i-1].dg)s+=`<line class="pg-dygn" x1="${i*cw}" x2="${i*cw}" y1="0" y2="${H}"/>`;
  T.forEach((h,i)=>{
    const nuTim=i===0&&h.t<=nu, ib=bi>=0&&i>=bi&&i<bi+bast.tim.length;
    s+=`<text class="pg-tid${nuTim?' nu':''}${ib?' bast':''}${h.op?'':' ej'}" x="${xm(i)}" y="${PG.tid}" text-anchor="middle">${nuTim?'nu':String(h.tl).padStart(2,'0')}</text>`;
  });
  s+=`<rect id="pgvald" class="pg-vald" y="1" width="${cw-2}" height="${H-2}" rx="11"/></svg>`;
  return {svg:s, W, H, fall, visaKanns};
}
// Dagarna över remsan. Namnet står kvar till vänster medan man drar, tills nästa dag tar över.
function dagRad(T,nu){
  const rad=document.createElement('div'); rad.className='pg-dagar'; const idag=dagSverige(nu);
  for(let a=0;a<T.length;){
    let b=a; while(b+1<T.length&&T[b+1].dg===T[a].dg)b++;
    const d=document.createElement('div'), sp=document.createElement('span'), bredd=(b-a+1)*PG.cw, dn=T[a].dg-idag;
    const datum=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm',weekday:'long',day:'numeric',month:'short'}).format(new Date(T[a].t)).replace('.','');
    const kort=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm',weekday:'short'}).format(new Date(T[a].t)).replace('.','');
    sp.textContent=bredd<96?(dn===0?'I dag':kort):bredd<210?(dn===0?'I dag':dn===1?'I morgon':stor(datum)):(dn===0?'I dag · ':dn===1?'I morgon · ':'')+(dn<2?datum:stor(datum));
    d.style.width=bredd+'px'; d.append(sp); rad.append(d); a=b+1;
  }
  return rad;
}

/* ---------- prognosen på sidan ---------- */
function prognosLage(){
  const el=$('prognos'), over=pPlats==='karta';
  el.classList.toggle('over',over);
  if(over){if(el.parentNode!==$('kartram'))$('kartram').append(el);}
  else if(el.previousElementSibling!==$('rutor'))$('rutor').after(el);
  // Pilen upp mot rutan "Väder nu", så att det syns vad som fälldes ut.
  const kn=document.querySelector('.ruta.vader');
  if(kn&&!over){const a=kn.getBoundingClientRect(), b=el.getBoundingClientRect(); el.style.setProperty('--pil',Math.round(a.left+a.width/2-b.left)+'px');}
}
function prognosValj(i,rulla){
  if(!pTim||!pTim.length)return; i=Math.max(0,Math.min(pTim.length-1,i)); pVald=pTim[i].t;
  const r=$('pgvald'), VK=vaderKalla(), t=timText(pTim[i],VK.nu), d=$('pgdetalj');
  if(r)r.setAttribute('x',i*PG.cw+1);
  if(d){const b=document.createElement('b'); b.textContent=t.rubrik; d.replaceChildren(b,' '+t.text);}
  const ru=$('pgrulle');
  if(rulla&&ru){const x=i*PG.cw; if(x<ru.scrollLeft+8)ru.scrollLeft=x-8; else if(x+PG.cw>ru.scrollLeft+ru.clientWidth-8)ru.scrollLeft=x+PG.cw-ru.clientWidth+8;}
}
function prognosTabell(ram){
  const VK=vaderKalla(), t=document.createElement('table'); t.innerHTML='<thead><tr><th>Tid</th><th>Prognos</th></tr></thead>'; const tb=t.createTBody();
  for(const h of pTim||[]){const r=tb.insertRow(), x=timText(h,VK.nu), th=document.createElement('th'); th.scope='row'; th.textContent=x.rubrik; r.append(th); r.insertCell().textContent=x.text;}
  ram.replaceChildren(t);
}
/* Ritas om när prognosen, timmen eller exemplet byts, inte varje halvminut:
   annars hoppar remsan tillbaka medan någon drar i den. */
function prognosRita(){
  const el=$('prognos'); if(!pOppen||!el)return;
  const O=oppetL(), VK=vaderKalla(), T=!vaderRuta(VK.v,VK.nu).gammal?prognosTimmar(VK.P,VK.nu,undefined,O):null;
  // Också vilka timmar som är stängda hör till nyckeln: en ny stängning ska synas utan att prognosen hämtas om.
  const nyckel=T?[T[0].t,T.length,VK.v.t,vEx,pPlats,T.map(h=>h.op?1:h.stangd?2:0).join(''),Oppettid.ordText(O)].join('|'):'ingen|'+pPlats;
  if(nyckel===pNyckel)return; pNyckel=nyckel;
  const forr=pTim&&$('pgrulle')?{t:pTim[0].t, x:$('pgrulle').scrollLeft}:null;
  pTim=T;
  const inne=document.createElement('div'); inne.className='pg-in';
  const topp=document.createElement('div'), h2=document.createElement('h2'), st=document.createElement('button');
  topp.className='pg-topp'; h2.textContent='Skidväder'; const tim=document.createElement('span'); tim.textContent=T?T.length+' timmar framåt':''; h2.append(' ',tim);
  if(VK.ex){const m=document.createElement('i'); m.className='pah'; m.textContent='påhittat'; h2.append(' ',m);}
  st.type='button'; st.className='pg-stang'; st.innerHTML='Stäng <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  st.setAttribute('aria-label','Stäng prognosen'); st.addEventListener('click',()=>prognosVisa(false));
  topp.append(h2,st); inne.append(topp);
  const p=(klass,text)=>{const e=document.createElement('p'); e.className=klass; e.textContent=text; inne.append(e); return e;};
  if(!T){p('pg-sedan','Prognosen gick inte att hämta just nu. Sidan försöker igen.'); el.replaceChildren(inne); return;}
  const S=skidvader(T,VK.nu);
  if(VK.ex)p('pg-ex','Exempel: som om klockan vore '+klockslag(VK.nu)+' '+new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm',weekday:'long',day:'numeric',month:'long'}).format(new Date(VK.nu))+'.');
  if(S){
    p('pg-rubrik',S.rubrik);
    if(S.sedan)p('pg-sedan',S.sedan);
    if(S.bastText){const b=p('pg-bast',S.bastText), m=document.createElement('i'); m.setAttribute('aria-hidden','true'); b.prepend(m);}
  }
  const R=remsa(T,VK.nu,VK.P.sol,S&&S.bast,Oppettid.mm(O.ord.till)+'–'+Oppettid.mm(O.ord.fran)), ru=document.createElement('div'), br=document.createElement('div');
  ru.className='pg-rulle'; ru.id='pgrulle'; ru.tabIndex=0; ru.setAttribute('role','group'); ru.setAttribute('aria-label','Prognosen timme för timme. Dra i sidled, eller byt timme med piltangenterna.');
  br.className='pg-bred'; br.style.width=R.W+'px'; br.append(dagRad(T,VK.nu)); br.insertAdjacentHTML('beforeend',R.svg); ru.append(br); inne.append(ru);
  const det=p('pg-detalj',''); det.id='pgdetalj'; det.setAttribute('aria-live','polite');
  p('pg-ljus',ljusText(VK.nu,VK.P.sol));
  // Förklaringen och tabellen ligger hopfällda, så att panelen inte blir längre än den behöver.
  const tab=document.createElement('details'), su=document.createElement('summary'), fk=document.createElement('p'), tr=document.createElement('div');
  tab.className='pg-tab'; su.textContent='Förklaring, och prognosen som tabell';
  fk.className='pg-not'; fk.textContent='Linjen är temperaturen'+(R.visaKanns?', den streckade hur det känns i vinden':'')+'. '+(R.fall?'Staplarna är nederbörd i millimeter per timme: fylld för regn, tom för snö, randig för snöblandat. ':'Ingen nederbörd väntas de här timmarna. ')
    +'Pilen visar vart vinden blåser, i meter per sekund med byarna inom parentes. Sikt och nederbördsrisk kommer ur en grövre prognos än resten, och bästa stunden är bara vädret: den säger inget om spårens skick.';
  tab.append(su,fk,tr); tab.addEventListener('toggle',()=>{if(tab.open)prognosTabell(tr);}); inne.append(tab);
  // Källan står intill prognosen, som Open-Meteos villkor kräver, och vägen tillbaka finns också sist.
  const fot=document.createElement('div'), k=document.createElement('p'), a=document.createElement('a'), st2=document.createElement('button');
  fot.className='pg-fot'; k.className='pg-not'; a.href='https://open-meteo.com/'; a.rel='noopener'; a.textContent='Väderdata från Open-Meteo';
  k.append(a,' (MET Nordic), hämtad kl. '+klockslag(VK.v.t)+'.');
  st2.type='button'; st2.className='pg-stang liten'; st2.textContent='Stäng prognosen'; st2.addEventListener('click',()=>prognosVisa(false));
  fot.append(k,st2); inne.append(fot);
  el.replaceChildren(inne);
  // Samma timme och samma ställe i remsan som före omritningen.
  if(forr)ru.scrollLeft=Math.max(0,forr.x-(T[0].t-forr.t)/TIMME*PG.cw);
  const slut=()=>ru.classList.toggle('slut',ru.scrollLeft+ru.clientWidth>=ru.scrollWidth-4);
  ru.addEventListener('scroll',slut,{passive:true}); slut();
  ru.addEventListener('click',e=>{const r=br.getBoundingClientRect(); prognosValj(Math.floor((e.clientX-r.left)/PG.cw));});
  ru.addEventListener('keydown',e=>{
    const steg={ArrowLeft:-1,ArrowRight:1,Home:-1e3,End:1e3}[e.key]; if(steg==null)return;
    e.preventDefault(); prognosValj(Math.max(0,pTim.findIndex(h=>h.t===pVald))+steg,true);
  });
  prognosValj(Math.max(0,T.findIndex(h=>h.t===pVald)));
}
/* Fäll ut eller stäng. fran='bak' när det är historiken som säger det
   (telefonens bakåtknapp): då får ingen ny post läggas och ingen tas bort. */
function prognosVisa(pa,fran){
  pa=!!pa; if(pa===pOppen)return; pOppen=pa;
  const el=$('prognos'), kn=document.querySelector('.ruta.vader');
  if(kn)kn.setAttribute('aria-expanded',pa);
  if(pa){
    if(fran!=='bak'){try{history.pushState({prognos:1},'');}catch(e){}}
    prognosLage(); el.hidden=false; pNyckel=''; pVald=null; prognosRita();
    void el.offsetHeight; el.classList.add('oppen');
    /* När panelen fällt ut rullas sidan så mycket som behövs för att den ska
       synas, men aldrig längre än att rutan man tryckte på står kvar överst:
       då syns det var prognosen kom ifrån och var den stängs. */
    const fram=()=>{
      if(!pOppen)return;
      if(pPlats==='karta'){$('kartram').scrollIntoView({block:'nearest',behavior:STILLA?'auto':'smooth'});return;}
      const r=el.getBoundingClientRect(), k=document.querySelector('.ruta.vader'), tak=k?k.getBoundingClientRect().top-10:r.top-10, ner=Math.min(r.bottom+12-innerHeight,tak);
      if(ner>0)window.scrollBy({top:ner,behavior:STILLA?'auto':'smooth'});
    };
    // Först när höjden vuxit klart går det att veta hur långt sidan ska rullas. Tiden är reserv om webbläsaren inte säger till.
    if(STILLA)fram();
    else{let gjort=false; const en=e=>{if(gjort||(e&&e.target!==el))return; gjort=true; el.removeEventListener('transitionend',en); fram();}; el.addEventListener('transitionend',en); setTimeout(en,700);}
  }else{
    if(fran!=='bak'&&history.state&&history.state.prognos){try{history.back();}catch(e){}}
    const inne=el.contains(document.activeElement);
    el.classList.remove('oppen');
    const bort=()=>{if(!pOppen)el.hidden=true;}; if(STILLA)bort(); else setTimeout(bort,300);
    if(inne&&kn)kn.focus({preventScroll:true});
  }
}
function prognosStart(){
  // Laddas sidan om med prognosen öppen finns ingen prognos att visa än: börja stängd.
  try{if(history.state&&history.state.prognos)history.replaceState(null,'');}catch(e){}
  window.addEventListener('popstate',e=>prognosVisa(!!(e.state&&e.state.prognos),'bak'));
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&pOppen)prognosVisa(false);});
  window.addEventListener('resize',()=>{if(pOppen)prognosLage();});
}

/* ---------- bara i exempelläget (?demo) ---------- */
function ritaChips3(){
  const rad=(id,val,nu,valj)=>{
    const el=$(id); el.replaceChildren();
    for(const [v,namn] of val){
      const b=document.createElement('button'); b.type='button'; b.textContent=namn; b.setAttribute('aria-pressed',v===nu);
      b.addEventListener('click',()=>{valj(v); ritaChips3(); sistRutor=''; ritaRutor();});
      el.append(b);
    }
  };
  rad('chips3',[[null,'Riktig prognos'],...EXEMPEL.map(e=>[e.id,e.namn])],vEx,v=>{vEx=v; vExT0=Date.now(); pVald=null;});
  rad('chips4',[['rad','Under rutorna'],['karta','Över kartan']],pPlats,v=>{pPlats=v; pNyckel=''; if(pOppen){prognosLage(); prognosRita();}});
}
