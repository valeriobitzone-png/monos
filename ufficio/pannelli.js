// MONO ∞ — Pannelli curvi della cupola, oggetto 3D sopra il tavolo, viewport 3D dello Studio, Tool Vault, logo.
// Contenuti disegnati dal software e marcati ESEMPIO finché non arrivano dati veri dalle API (MONO.setProjectWall ecc.). Nessun nome di progetto inventato.
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {polar} from './ambiente.js';
import {T} from './lingua.js';
import {lumeSec} from './tema.js';

const FONT='Inter,system-ui,sans-serif';
const FONT_T="Doto,Inter,system-ui,sans-serif"; // titoli: Doto (punti), pesante perché a corpo piccolo si legga
const cvs=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
const rr=(c,x,y,w,h,r)=>{c.beginPath();c.roundRect(x,y,w,h,r);};
/** Accorcia il testo con «…» finché sta in `maxW` con il carattere corrente del contesto: niente testo che esce dal suo riquadro. */
const taglia=(c,t,maxW)=>{t=String(t);if(c.measureText(t).width<=maxW)return t;while(t.length>1&&c.measureText(t+'…').width>maxW)t=t.slice(0,-1);return t.trimEnd()+'…';};

// ---- icone disegnate a tratti (nessun file esterno) ----
function icon(c,k,x,y,s,col){c.save();c.translate(x,y);c.strokeStyle=col;c.fillStyle=col;c.lineWidth=s*.085;c.lineCap='round';c.lineJoin='round';const p=(...a)=>{c.beginPath();c.moveTo(a[0]*s,a[1]*s);for(let i=2;i<a.length;i+=2)c.lineTo(a[i]*s,a[i+1]*s);};
  if(k==='folder'){p(-.5,-.3,-.15,-.3,0,-.15,.5,-.15,.5,.4,-.5,.4);c.closePath();c.stroke();}
  else if(k==='cube'){p(0,-.5,.43,-.25,.43,.25,0,.5,-.43,.25,-.43,-.25);c.closePath();c.stroke();p(-.43,-.25,0,0,.43,-.25);c.stroke();p(0,0,0,.5);c.stroke();}
  else if(k==='code'){p(-.2,-.32,-.5,0,-.2,.32);c.stroke();p(.2,-.32,.5,0,.2,.32);c.stroke();p(.08,-.4,-.08,.4);c.stroke();}
  else if(k==='layers'){for(const dy of [-.22,0,.22]){p(0,dy-.2,.5,dy,0,dy+.2,-.5,dy);c.closePath();c.stroke();}}
  else if(k==='gear'){c.beginPath();c.arc(0,0,.26*s,0,7);c.stroke();for(let i=0;i<8;i++){const a=i*Math.PI/4;p(Math.cos(a)*.34,Math.sin(a)*.34,Math.cos(a)*.5,Math.sin(a)*.5);c.stroke();}}
  else if(k==='nodes'){for(const [a,b] of [[0,-.35],[-.4,.3],[.4,.3]]){c.beginPath();c.arc(a*s,b*s,.12*s,0,7);c.stroke();}p(0,-.23,-.33,.2);c.stroke();p(0,-.23,.33,.2);c.stroke();p(-.28,.3,.28,.3);c.stroke();}
  else if(k==='pen'){p(-.4,.4,-.35,.15,.3,-.5,.5,-.3,-.15,.35);c.closePath();c.stroke();}
  else if(k==='box'){c.beginPath();c.rect(-.45*s,-.2*s,.9*s,.62*s);c.stroke();p(-.3,-.2,-.3,-.42,.3,-.42,.3,-.2);c.stroke();}
  else if(k==='chip'){c.beginPath();c.rect(-.28*s,-.28*s,.56*s,.56*s);c.stroke();for(const t of [-.14,.14]){p(t,-.28,t,-.5);c.stroke();p(t,.28,t,.5);c.stroke();p(-.28,t,-.5,t);c.stroke();p(.28,t,.5,t);c.stroke();}}
  else if(k==='check'){p(-.28,.02,-.08,.24,.3,-.2);c.stroke();}
  else if(k==='play'){p(-.16,-.25,.3,0,-.16,.25);c.closePath();c.fill();}
  else if(k==='dash'){p(-.25,0,.25,0);c.stroke();}
  else if(k==='eye'){p(-.5,0,-.2,-.2,.2,-.2,.5,0,.2,.2,-.2,.2);c.closePath();c.stroke();}
  c.restore();}
function chipAmber(c,x,y,t,w=null){c.font=`700 ${24}px ${FONT}`;const ww=w||c.measureText(t).width+44;c.fillStyle='#e9a23b';rr(c,x,y,ww,42,21);c.fill();c.fillStyle='#3a2a05';c.textBaseline='middle';c.fillText(t,x+22,y+22);return ww;}
function panelBase(c,W,H,title,ic,chip='ESEMPIO · non collegato'){
  c.clearRect(0,0,W,H);
  // vetro liquido satinato: azzurro luminoso, più chiaro in alto, con velo lattiginoso e bagliore morbido sul bordo
  const g=c.createLinearGradient(0,0,0,H);g.addColorStop(0,'rgba(150,186,255,.74)');g.addColorStop(.55,'rgba(104,146,243,.76)');g.addColorStop(1,'rgba(72,110,214,.82)');c.fillStyle=g;rr(c,6,6,W-12,H-12,38);c.fill();
  const rg=c.createRadialGradient(W*.5,H*.18,10,W*.5,H*.18,Math.max(W,H)*.75);rg.addColorStop(0,'rgba(235,244,255,.42)');rg.addColorStop(.5,'rgba(200,225,255,.12)');rg.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=rg;rr(c,6,6,W-12,H-12,38);c.fill();
  const gl=c.createLinearGradient(0,0,W,H*.5);gl.addColorStop(0,'rgba(255,255,255,0)');gl.addColorStop(.45,'rgba(255,255,255,.17)');gl.addColorStop(.6,'rgba(255,255,255,.04)');gl.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=gl;rr(c,6,6,W-12,H*0.5,38);c.fill();
  c.save();c.shadowColor=lumeSec('rgba(255,246,236,1)');c.shadowBlur=26;c.lineWidth=7;c.strokeStyle=lumeSec('rgba(255,255,255,.96)');rr(c,6,6,W-12,H-12,38);c.stroke();c.restore();
  c.lineWidth=2;c.strokeStyle=lumeSec('rgba(220,236,255,.7)');rr(c,20,20,W-40,H-40,30);c.stroke();
  icon(c,ic,66,78,66,'#ffffff');c.fillStyle='#fff';c.font=`800 46px ${FONT_T}`;c.textBaseline='middle';c.fillText(title,116,78);
  if(chip){c.font=`700 24px ${FONT}`;const w=c.measureText(chip).width+44;chipAmber(c,W-w-34,34,chip,w);}
}
// ---- porzione di cupola: gli schermi sono attaccati alla cupola (sfera), non a una parete ----
const D2R=Math.PI/180;
function patchGeo(Rp,sp,segA=64,segE=28){const pos=[],uv=[],idx=[];
  for(let j=0;j<=segE;j++){const el=(sp.e0+(sp.e1-sp.e0)*j/segE)*D2R;for(let i=0;i<=segA;i++){const az=(sp.az-sp.w/2+sp.w*i/segA)*D2R;
    pos.push(Math.sin(az)*Math.cos(el)*Rp,Math.sin(el)*Rp,-Math.cos(az)*Math.cos(el)*Rp);uv.push(i/segA,j/segE);}}
  for(let j=0;j<segE;j++)for(let i=0;i<segA;i++){const a=j*(segA+1)+i,b=a+1,c=a+segA+1,d=c+1;idx.push(a,c,b,b,c,d);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;}
function sub(sp,fx0,fx1,fy0,fy1){return {az:sp.az+(((fx0+fx1)/2)-.5)*sp.w,w:sp.w*(fx1-fx0),e1:sp.e1-(sp.e1-sp.e0)*fy0,e0:sp.e1-(sp.e1-sp.e0)*fy1};}
// tubo luminoso lungo un parallelo (azimut) o un meridiano (elevazione) della cupola
function arcTube(Rp,pts,rad,mat){const v=pts.map(([az,el])=>new THREE.Vector3(Math.sin(az*D2R)*Math.cos(el*D2R)*Rp,Math.sin(el*D2R)*Rp,-Math.cos(az*D2R)*Math.cos(el*D2R)*Rp));
  return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(v),Math.max(8,pts.length*2),rad,6,false),mat);}
const flat=(map)=>new THREE.MeshBasicMaterial({map,transparent:true,toneMapped:false,side:THREE.DoubleSide,depthWrite:false});
const ctex=(c)=>{const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t;};

// ---- l'oggetto di prova: un meccanismo generico, un solo «documento» con più viste (tavolo, viewport, esploso) ----
function gearShape(r,teeth,th,hole){const s=new THREE.Shape(),N=teeth*4;for(let i=0;i<=N;i++){const a=i/N*Math.PI*2,ph=i%4,rad=(ph===1||ph===2)?r+th:r;const x=Math.cos(a)*rad,y=Math.sin(a)*rad;if(i===0)s.moveTo(x,y);else s.lineTo(x,y);}
  const h=new THREE.Path();h.absarc(0,0,hole,0,Math.PI*2,true);s.holes.push(h);return s;}
export function makeAssembly(explode=0){
  const g=new THREE.Group(),parts=[];
  const metal=(c=0xaab2c4,r=.28)=>new THREE.MeshPhysicalMaterial({color:c,metalness:1,roughness:r,envMapIntensity:1.7,clearcoat:.35});
  const pearl=()=>new THREE.MeshPhysicalMaterial({color:0xdcdce8,roughness:.34,metalness:.25,clearcoat:.8,clearcoatRoughness:.2,envMapIntensity:1.05});
  const dark=()=>new THREE.MeshStandardMaterial({color:0x3a4158,metalness:.7,roughness:.4});
  const accent=()=>new THREE.MeshBasicMaterial({color:new THREE.Color(0x9fd0ff).multiplyScalar(1.6),toneMapped:false});
  const add=(mesh,x)=>{mesh.userData.bx=x;mesh.position.x=x;g.add(mesh);parts.push(mesh);return mesh;};
  const alongX=(geo)=>{geo.rotateY(Math.PI/2);return geo;};
  const gear=(r,t,d,hole,mat)=>{const gg=new THREE.ExtrudeGeometry(gearShape(r,t,r*.16,hole),{depth:d,bevelEnabled:true,bevelSize:.008,bevelThickness:.008,bevelSegments:2,curveSegments:8});gg.translate(0,0,-d/2);return new THREE.Mesh(alongX(gg),mat);};
  const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,1.9,32),metal(0xd7dcea,.18));shaft.rotation.z=Math.PI/2;g.add(shaft);
  add(gear(.36,20,.14,.075,metal()),-.62);
  add(new THREE.Mesh(new THREE.TorusGeometry(.27,.035,16,64).rotateY(Math.PI/2),pearl()),-.38);
  add(gear(.28,16,.16,.075,pearl()),-.15);
  add(new THREE.Mesh(new THREE.CylinderGeometry(.2,.2,.1,40).rotateZ(Math.PI/2),dark()),.04);
  {const t=new THREE.Group();const hub=new THREE.Mesh(new THREE.CylinderGeometry(.12,.12,.14,32).rotateZ(Math.PI/2),metal(0xc9cfe0,.2));t.add(hub);
    for(let i=0;i<10;i++){const b=new THREE.Mesh(new RoundedBoxGeometry(.05,.2,.1,2,.015),metal(0xe4e8f4,.22));const a=i/10*Math.PI*2;b.position.set(0,Math.cos(a)*.2,Math.sin(a)*.2);b.rotation.set(a,0,0.5);t.add(b);}
    t.add(new THREE.Mesh(new THREE.TorusGeometry(.3,.025,12,64).rotateY(Math.PI/2),pearl()));add(t,.27);}
  add(new THREE.Mesh(new THREE.CylinderGeometry(.35,.35,.46,48,1,true,0,Math.PI*1.55).rotateZ(Math.PI/2),Object.assign(pearl(),{side:THREE.DoubleSide})),.58);
  add(new THREE.Mesh(new THREE.TorusGeometry(.22,.018,10,64).rotateY(Math.PI/2),accent()),.58);
  add(new THREE.Mesh(new THREE.SphereGeometry(.3,40,24,0,Math.PI*2,0,Math.PI/2).rotateZ(-Math.PI/2),metal(0xb8c0d6,.25)),.88);
  g.userData.parts=parts;g.userData.setExplode=(e)=>{const n=parts.length;parts.forEach((p,i)=>{p.position.x=p.userData.bx+(i-(n-1)/2)*.34*e;});};g.userData.setExplode(explode);
  return g;}

export function buildPannelli(C){
  const {scene,world,renderer,camera,glow,TOP,table,REDUCE,monosList,q}=C;
  const RDm=C.RD,Rp=RDm-0.25,out={rows:null,teamT:0,logoImg:null};
  // misure della tela (proporzioni dei disegni) e misure fisiche in metri: schermi alti 9,6 m attaccati alla cupola
  const S={pw:5.0,main:6.2,team:3.6,studio:5.2,piano:5.0,widget:5.0},H=3.9;
  const HM=9.6,kS=HM/H,EL0=4.5,EL1=EL0+HM/Rp/D2R,ELM=(EL0+EL1)/2;
  const wdeg=(m)=>m/(Rp*Math.cos(ELM*D2R))/D2R;
  const GAP=2.2,wMain=wdeg(S.main*kS),wPw=wdeg(S.pw*kS),wTeam=wdeg(S.team*kS),wStu=wdeg(S.studio*kS),wPiano=wdeg(S.piano*kS),wWid=wdeg(S.widget*kS);
  const SP={main:{az:0,w:wMain,e0:EL0,e1:EL1}};
  SP.pw={az:-(wMain/2+GAP+wPw/2),w:wPw,e0:EL0,e1:EL1};
  SP.piano={az:SP.pw.az-(wPw/2+GAP+wPiano/2),w:wPiano,e0:EL0,e1:EL1};
  SP.widget={az:SP.piano.az-(wPiano/2+GAP+wWid/2),w:wWid,e0:EL0,e1:EL1};
  SP.team={az:wMain/2+GAP+wTeam/2,w:wTeam,e0:EL0,e1:EL1};
  SP.studio={az:SP.team.az+wTeam/2+GAP+wStu/2,w:wStu,e0:EL0,e1:EL1};
  const logoW=wdeg(7.8),LE0=EL1+1.2;SP.logo={az:0,w:logoW,e0:LE0,e1:LE0+2.6/Rp/D2R};
  const vaultAz=SP.studio.az+wStu/2+GAP+5.5;
  out.layout={panels:SP,vaultAz,Rp,EL0,EL1};
  const patch=(sp,mat,dR=0,order=3)=>{const m=new THREE.Mesh(patchGeo(Rp+dR,sp),mat);m.renderOrder=order;m.frustumCulled=false;return m;};
  // alone morbido dietro lo schermo + bordo di luce calda (vetro satinato luminoso)
  const haloMat=(wm,hm)=>{const cw=512,ch=Math.max(64,Math.round(512*hm/wm)),c=cvs(cw,ch),g=c.getContext('2d');g.save();g.shadowColor='rgba(255,184,28,1)';g.shadowBlur=46;g.strokeStyle='rgba(255,200,90,.9)';g.lineWidth=14;rr(g,52,52,cw-104,ch-104,50);g.stroke();g.restore();
    const t=ctex(c);return new THREE.MeshBasicMaterial({map:t,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false,side:THREE.DoubleSide,opacity:.9});};
  // luce a LED giallo ambra come tutte le altre (mai la tinta del tema): un'anima calda e due aloni morbidi, non una linea
  const AMBRA=0xffb81c;
  const ledTubo=(Rp_,p,rad)=>{const gr=new THREE.Group();gr.add(arcTube(Rp_,p,rad*.7,glow(0xffd88a,1.5)));
    for(const [k,op] of [[2.6,.2],[5.5,.07]])gr.add(arcTube(Rp_,p,rad*k,new THREE.MeshBasicMaterial({color:AMBRA,transparent:true,opacity:op,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false})));
    return gr;};
  function frame(sp,withHalo=true){const gr=new THREE.Group();world.add(gr);
    if(withHalo){const k=1.16,hs={az:sp.az,w:sp.w*k,e0:ELM-(ELM-sp.e0)*k*1.07,e1:ELM+(sp.e1-ELM)*k*1.07};const wm=sp.w*D2R*Rp*Math.cos(ELM*D2R)*k,hm=(hs.e1-hs.e0)*D2R*Rp;
      gr.add(patch(hs,haloMat(wm,hm),0.06,2));}
    const n=24,pt=(az,el)=>[az,el],top=[],bot=[],lft=[],rgt=[];
    for(let i=0;i<=n;i++){const az=sp.az-sp.w/2+sp.w*i/n;top.push(pt(az,sp.e1+.25));bot.push(pt(az,sp.e0-.25));}
    for(let j=0;j<=12;j++){const el=sp.e0+(sp.e1-sp.e0)*j/12;lft.push(pt(sp.az-sp.w/2-.25,el));rgt.push(pt(sp.az+sp.w/2+.25,el));}
    for(const p of [top,bot,lft,rgt])gr.add(ledTubo(Rp-0.02,p,.05));
    return gr;}

  // ---------- PROJECT WALL ----------
  {const W=1200,Hc=Math.round(W*H/S.pw),c=cvs(W,Hc),g=c.getContext('2d'),tx=ctex(c),mesh=patch(SP.pw,flat(tx));world.add(mesh);frame(SP.pw);
    const STATI=[['Completato','check','#34c27d'],['In esecuzione','play','#5aa0ff'],['In verifica','eye','#f1b94a'],['Assegnato','dash','#a9b8e8'],['Da fare','dash','#8d9bcf']];
    out.drawWall=()=>{panelBase(g,W,Hc,'PROJECT WALL','folder',out.rows?null:'ESEMPIO · non collegato');
      const rows=out.rows||STATI.map((s,i)=>({nome:'Attività di esempio '+(i+1),stato:s[0]}));
      rows.slice(0,6).forEach((r,i)=>{const y=150+i*132,st=STATI.find(s=>s[0]===r.stato)||STATI[3];
        g.fillStyle='rgba(255,255,255,.14)';rr(g,40,y,W-80,98,26);g.fill();g.strokeStyle='rgba(255,255,255,.35)';g.lineWidth=2;rr(g,40,y,W-80,98,26);g.stroke();
        icon(g,'cube',100,y+49,50,'#ffffff');g.fillStyle='#fff';g.font=`600 36px ${FONT}`;g.textBaseline='middle';g.fillText(taglia(g,r.nome,W-150-150-170),150,y+49);   // il nome non può passare sotto lo stato a destra
        g.fillStyle=st[2];g.beginPath();g.arc(W-110,y+49,26,0,7);g.fill();icon(g,st[1],W-110,y+49,40,'#0c1c44');
        g.font=`500 24px ${FONT}`;g.fillStyle='rgba(255,255,255,.85)';g.textAlign='right';g.fillText(st[0],W-150,y+49);g.textAlign='left';});
      tx.needsUpdate=true;};out.drawWall();}

  // ---------- LAVAGNA DEL PIANO DI MISSIONE (passi veri delle missioni attive; vuota = lo dice, nessun esempio) ----------
  {const W=1200,Hc=Math.round(W*H/S.piano),c=cvs(W,Hc),g=c.getContext('2d'),tx=ctex(c),mesh=patch(SP.piano,flat(tx));world.add(mesh);frame(SP.piano);
    out.piano=null;
    out.drawPiano=()=>{const r=out.piano;panelBase(g,W,Hc,'PIANO','check',r&&r.length?null:'NESSUN PIANO');g.textBaseline='middle';
      if(!r||!r.length){g.fillStyle='rgba(255,255,255,.85)';g.font=`600 38px ${FONT}`;g.textAlign='center';g.fillText('Nessuna missione attiva con dei passi',W/2,Hc/2-20);g.font=`500 30px ${FONT}`;g.fillStyle='rgba(255,255,255,.65)';g.fillText('Si aggiungono dai Monos, nella scheda della missione',W/2,Hc/2+36);g.textAlign='left';tx.needsUpdate=true;return;}
      const top=150,bh=Math.floor((Hc-top-50)/Math.max(1,r.length));
      r.forEach((m,i)=>{const y=top+i*bh;g.fillStyle='rgba(255,255,255,.14)';rr(g,40,y,W-80,bh-18,26);g.fill();g.strokeStyle='rgba(255,255,255,.35)';g.lineWidth=2;rr(g,40,y,W-80,bh-18,26);g.stroke();
        g.fillStyle='#fff';g.font=`700 32px ${FONT}`;g.fillText(taglia(g,m.monos+' · '+m.missione,W-80-60-210),68,y+38);
        const bx=W-80-170,bw=170;g.fillStyle='rgba(255,255,255,.22)';rr(g,bx,y+26,bw,24,12);g.fill();if(m.fatti>0){g.fillStyle='#34c27d';rr(g,bx,y+26,Math.max(24,bw*m.fatti/m.totale),24,12);g.fill();}
        g.fillStyle='rgba(255,255,255,.9)';g.font=`600 24px ${FONT}`;g.textAlign='right';g.fillText(m.fatti+'/'+m.totale,bx-12,y+38);g.textAlign='left';
        const righe=Math.max(2,Math.floor((bh-18-70)/44)),prima=m.passi.filter(p=>!p.fatto),dopo=m.passi.filter(p=>p.fatto),ord=[...prima,...dopo],mostra=ord.slice(0,righe);
        mostra.forEach((p,k)=>{const yy=y+84+k*44;g.fillStyle=p.fatto?'#34c27d':'rgba(255,255,255,.28)';rr(g,68,yy-14,28,28,8);g.fill();if(p.fatto)icon(g,'check',82,yy,22,'#0c1c44');
          g.fillStyle=p.fatto?'rgba(255,255,255,.6)':'#fff';g.font=`500 28px ${FONT}`;g.fillText(taglia(g,p.testo,W-80-60-70),116,yy);});
        if(ord.length>mostra.length){g.fillStyle='rgba(255,255,255,.7)';g.font=`500 24px ${FONT}`;g.fillText('e altri '+(ord.length-mostra.length),116,y+84+mostra.length*44-6);}});
      tx.needsUpdate=true;};out.drawPiano();}

  // ---------- PANNELLO WIDGET: il widget della chat portato qui (stessa scena appiattita; vuoto = lo dice) ----------
  {const W=1200,Hc=Math.round(W*H/S.widget),c=cvs(W,Hc),g=c.getContext('2d'),tx=ctex(c),mesh=patch(SP.widget,flat(tx));world.add(mesh);frame(SP.widget);
    out.scena=null;
    out.drawWidget=()=>{const sc=out.scena;panelBase(g,W,Hc,sc?taglia(g,String(sc.titolo).toUpperCase(),600):'WIDGET','cube',sc?(sc.demo?'DATI D’ESEMPIO':null):'NESSUN WIDGET');g.textBaseline='middle';
      if(!sc){g.fillStyle='rgba(255,255,255,.85)';g.font=`600 38px ${FONT}`;g.textAlign='center';g.fillText('Nessun widget portato qui',W/2,Hc/2-20);g.font=`500 30px ${FONT}`;g.fillStyle='rgba(255,255,255,.65)';g.fillText('Dalla chat: «Porta nell’Ufficio» sotto un widget',W/2,Hc/2+36);g.textAlign='left';tx.needsUpdate=true;return;}
      let y=150;const X=60,Wd=W-120,riga=(h)=>{const r=y;y+=h;return r;};
      for(const r of sc.righe){if(y>Hc-90)break;
        if(r.k==='testo'){g.fillStyle=r.tono==='secondario'?'rgba(255,255,255,.7)':'#fff';g.font=`${r.tono==='forte'?700:500} 32px ${FONT}`;g.fillText(taglia(g,r.t,Wd),X,riga(50)+20);}
        else if(r.k==='etichetta'){g.fillStyle='rgba(255,255,255,.2)';g.font=`600 26px ${FONT}`;const w=g.measureText(r.t).width+34,yy=riga(52);rr(g,X,yy,w,40,20);g.fill();g.fillStyle='#fff';g.fillText(r.t,X+17,yy+21);}
        else if(r.k==='barre'){const dati=r.dati.slice(0,6);for(const d of dati){if(y>Hc-90)break;const yy=riga(52);g.fillStyle='#fff';g.font=`500 26px ${FONT}`;g.fillText(taglia(g,d.etichetta,230),X,yy+22);const bx=X+250,bw=Wd-250-150;g.fillStyle='rgba(255,255,255,.2)';rr(g,bx,yy+8,bw,28,14);g.fill();g.fillStyle='#5aa0ff';rr(g,bx,yy+8,Math.max(8,bw*Math.max(0,Math.min(1,d.valore/r.max))),28,14);g.fill();g.fillStyle='#fff';g.textAlign='right';g.fillText(d.valore+(r.unita?' '+r.unita:''),X+Wd,yy+22);g.textAlign='left';}}
        else if(r.k==='linea'){const dati=r.dati.slice(0,8);const yy=riga(52);g.fillStyle='#fff';g.font=`500 26px ${FONT}`;g.fillText(taglia(g,'Andamento: '+dati.map(d=>d.valore).join(' · ')+(r.unita?' '+r.unita:''),Wd),X,yy+22);}
        else if(r.k==='tabella'){g.font=`700 24px ${FONT}`;g.fillStyle='#ffd27a';const n=Math.max(1,r.colonne.length),cw=Wd/n;const yy=riga(44);r.colonne.forEach((t,i)=>g.fillText(taglia(g,t,cw-10),X+i*cw,yy+18));g.font=`500 26px ${FONT}`;g.fillStyle='#fff';for(const rg of r.righe.slice(0,4)){if(y>Hc-90)break;const y2=riga(42);rg.forEach((t,i)=>g.fillText(taglia(g,String(t),cw-10),X+i*cw,y2+18));}}
        else if(r.k==='elenco'){g.font=`700 24px ${FONT}`;g.fillStyle='#ffd27a';g.fillText(r.titolo.toUpperCase(),X,riga(40)+16);g.font=`500 26px ${FONT}`;g.fillStyle='#fff';for(const v of r.voci.slice(0,4)){if(y>Hc-90)break;g.fillText(taglia(g,v,Wd),X,riga(40)+16);}}
        else if(r.k==='controllo'){g.fillStyle='rgba(255,255,255,.14)';const yy=riga(56);rr(g,X,yy,Wd,46,16);g.fill();g.fillStyle='#fff';g.font=`600 26px ${FONT}`;g.fillText(taglia(g,r.t,Wd-30),X+18,yy+24);}}
      if(sc.omessi){g.fillStyle='rgba(255,255,255,.7)';g.font=`500 24px ${FONT}`;g.fillText('e altre '+sc.omessi+' righe, solo nella chat',X,Hc-60);}
      tx.needsUpdate=true;};out.drawWidget();}

  // ---------- STATO DELL'OGGETTO IN LAVORAZIONE (compare solo quando ci si lavora; cambia a seconda dell'oggetto) ----------
  const state={cur:false,demo:false,nome:'',explode:0,exT:0,s:0};
  const objSceneBg=(()=>{const c=cvs(8,256),g=c.getContext('2d'),gr=g.createLinearGradient(0,0,0,256);gr.addColorStop(0,'#aebfe6');gr.addColorStop(1,'#dfe7f7');g.fillStyle=gr;g.fillRect(0,0,8,256);return ctex(c);})();
  function viewport(w,h,dist){const rt=new THREE.WebGLRenderTarget(w,h,{samples:4});rt.texture.colorSpace=THREE.SRGBColorSpace;
    const s=new THREE.Scene();s.background=objSceneBg;s.environment=scene.environment;s.environmentIntensity=.55;const slot=new THREE.Group();s.add(slot);
    const d=new THREE.DirectionalLight(0xffffff,.8);d.position.set(2,3,3);s.add(d);s.add(new THREE.HemisphereLight(0xffffff,0x9aa8d8,.3));
    return {rt,s,slot,cam:new THREE.PerspectiveCamera(32,w/h,.1,50),dist};}
  const vpA=viewport(1280,800,3.6),vpB=viewport(960,720,4.0);
  // pannello centrale: viewport 3D vera dell'oggetto
  const MW=1500,MH=Math.round(MW*H/S.main),cM=cvs(MW,MH),gM=cM.getContext('2d'),txM=ctex(cM);
  world.add(patch(SP.main,flat(txM)));frame(SP.main);
  const mainInset=patch(sub(SP.main,.0403,.9597,.178,.883),new THREE.MeshBasicMaterial({map:vpA.rt.texture,toneMapped:false,side:THREE.DoubleSide}),-0.02,4);world.add(mainInset);
  function drawMain(){panelBase(gM,MW,MH,'STUDIO · OGGETTO IN LAVORAZIONE','cube',state.cur&&state.demo?'OGGETTO DI PROVA':null);
    if(!state.cur){gM.textAlign='center';gM.textBaseline='middle';icon(gM,'cube',MW/2,MH/2-110,170,'rgba(255,255,255,.35)');gM.fillStyle='#fff';gM.font=`800 64px ${FONT_T}`;gM.fillText('Nessun oggetto in lavorazione',MW/2,MH/2+60);
      gM.font=`500 36px ${FONT}`;gM.fillStyle='rgba(255,255,255,.8)';gM.fillText('Compare qui e sopra il tavolo quando si lavora su un oggetto',MW/2,MH/2+130);gM.textAlign='left';}
    else if(state.nome){gM.fillStyle='#fff';gM.font=`600 40px ${FONT}`;gM.textBaseline='middle';gM.fillText(state.nome,70,MH-62);}
    txM.needsUpdate=true;mainInset.visible=state.cur;}
  // logo ufficiale sopra al pannello (file dell'utente, tracciato in vettoriale)
  {const lc=cvs(1024,342),lg=lc.getContext('2d'),lt=ctex(lc);world.add(patch(SP.logo,flat(lt),-0.03,4));
    const img=new Image();img.onload=()=>{lg.clearRect(0,0,1024,342);lg.save();lg.shadowColor='rgba(190,215,255,1)';lg.shadowBlur=34;for(let i=0;i<3;i++)lg.drawImage(img,0,0);lg.restore();lg.drawImage(img,0,0);lt.needsUpdate=true;out.logoImg=img;};img.src=C.logoUrl||'./logo/MONOS_logo_bianco_1024.png';}

  // ---------- TEAM MAP + COGNITIVE CORE (WorldCore, Boderom e WHAT IF ne sono parti) ----------
  {const W=860,Hc=Math.round(W*H/S.team),c=cvs(W,Hc),g=c.getContext('2d'),tx=ctex(c);world.add(patch(SP.team,flat(tx)));frame(SP.team);
    out.drawTeam=()=>{panelBase(g,W,Hc,'TEAM MAP','nodes',window.__reale?'MONOS veri':'ESEMPIO');g.textBaseline='middle';
      // tutto deve stare dentro la tela (Hc): 5 MONOS + 3 collegamenti, passo fisso, margine in basso
      const RH=78,PITCH=92;
      monosList.slice(0,5).forEach((m,i)=>{const y=132+i*PITCH;g.fillStyle='rgba(255,255,255,.14)';rr(g,36,y,W-72,RH,24);g.fill();
        g.fillStyle='#'+m.skin.color.getHexString();g.beginPath();g.arc(96,y+RH/2,28,0,7);g.fill();g.strokeStyle='#fff';g.lineWidth=3;g.stroke();
        g.fillStyle='#0b1020';rr(g,78,y+RH/2-8,36,16,8);g.fill();g.fillStyle='#fff';g.beginPath();g.arc(89,y+RH/2,3.6,0,7);g.arc(103,y+RH/2,3.6,0,7);g.fill();
        const stato=m.working?(m.compito?'lavora · '+m.compito:'lavora'):(m.statoEtichetta&&m.statoEtichetta!=='Libero'&&m.statoEtichetta!=='Errore'?m.statoEtichetta.toLowerCase()+(m.compito?' · '+m.compito:''):m.statoVero==='errore'?'bloccato'+(m.compito?' · '+m.compito:''):window.__reale&&window.__nucleoOk!==true?'stato non collegato':'libero');
        g.font=`600 32px ${FONT}`;g.fillStyle='#fff';g.fillText(taglia(g,m.sp.name,W-72-150-70),142,y+27);
        g.font=`500 24px ${FONT}`;g.fillStyle=m.working?'#9fe3b8':m.statoEtichetta==='Novità'?'#ffcf70':'rgba(255,255,255,.72)';g.fillText(taglia(g,stato,W-72-150-70),142,y+57);
        g.fillStyle=m.working?'#34c27d':'rgba(255,255,255,.4)';g.beginPath();g.arc(W-78,y+RH/2,11,0,7);g.fill();});
      const core=out.core,cs=!core?'non letto':core.stato==='in-corso'?('in corso'+(core.ultimo_ciclo?' · '+core.ultimo_ciclo:'')):core.stato==='volume-non-montato'?'SSD non collegato':core.stato==='core-non-trovato'?'non trovato sull’SSD':core.stato==='nessun-ciclo'?'nessun ciclo':'fermo o in ritardo'+(core.ultimo_ciclo?' · '+core.ultimo_ciclo:'');
      // WorldCore, World Model Plane, Boderom e WHAT IF sono parti del Cognitive Core, non voci separate: UNA scheda sola con le sue parti, ognuna con un dato vero letto da lì
      const att=(()=>{const c=out.core;if(!c||typeof c!=='object')return{mondo:cs,cosase:cs,eta:''};
        const eta=c.battito&&typeof c.battito.eta_s==='number'?(c.battito.eta_s<90?'battito ora':c.battito.eta_s<5400?'battito '+Math.round(c.battito.eta_s/60)+' min fa':'battito '+Math.round(c.battito.eta_s/3600)+' h fa'):'';
        const nc=Array.isArray(c.compiti)?c.compiti.length:null;
        return{mondo:c.ultimo_ciclo?('ciclo '+c.ultimo_ciclo+(c.cicli?' · '+c.cicli+' in tutto':'')):cs,
          cosase:nc!==null?(nc+' compiti'+(typeof c.errori==='number'?' · '+(c.errori?c.errori+(c.errori===1?' errore':' errori'):'nessun errore'):'')):cs,
          eta:c.stato!=='volume-non-montato'?eta:''};})();
      {const y=132+5*PITCH+22,h=3*PITCH-14,viva=core&&core.stato==='in-corso';
        g.fillStyle='rgba(255,255,255,.2)';rr(g,36,y,W-72,h,39);g.fill();g.strokeStyle='rgba(255,255,255,.55)';g.lineWidth=2.5;rr(g,36,y,W-72,h,39);g.stroke();
        icon(g,'chip',96,y+RH/2,44,'#fff');g.fillStyle='#fff';g.font=`700 30px ${FONT}`;g.fillText('COGNITIVE CORE',142,y+RH/2);
        g.font=`500 22px ${FONT}`;g.fillStyle=viva?'#9fe3b8':'rgba(255,255,255,.7)';g.textAlign='right';const wT=g.measureText('COGNITIVE CORE').width;g.fillText(taglia(g,cs+(att.eta?' · '+att.eta:''),W-72-142-wT-70),W-64,y+RH/2);g.textAlign='left';
        g.fillStyle='rgba(255,255,255,.25)';g.fillRect(64,y+RH+4,W-128,2);
        [['Mondo e ciclo',att.mondo],['Scenari «e se…»',att.cosase]].forEach(([et,v],k)=>{const yy=y+RH+34+k*46;g.font=`600 24px ${FONT}`;g.fillStyle='rgba(255,255,255,.85)';g.fillText(et,76,yy);g.font=`500 22px ${FONT}`;g.fillStyle=viva?'#9fe3b8':'rgba(255,255,255,.7)';g.textAlign='right';g.fillText(taglia(g,v,W-72-76-250),W-64,yy);g.textAlign='left';});}
      tx.needsUpdate=true;};out.drawTeam();
    out.setCore=(info)=>{out.core=info&&typeof info==='object'?info:null;out.drawTeam();};}

  // ---------- STUDIO (menu + viewport in esploso) ----------
  const SW=1250,SH=Math.round(SW*H/S.studio),cS=cvs(SW,SH),gS=cS.getContext('2d'),txS=ctex(cS);world.add(patch(SP.studio,flat(txS)));frame(SP.studio);
  const IX=480,IY=150,IW=SW-IX-36,IH=Math.round(SH*0.62);
  const studioInset=patch(sub(SP.studio,IX/SW,(IX+IW)/SW,IY/SH,(IY+IH)/SH),new THREE.MeshBasicMaterial({map:vpB.rt.texture,toneMapped:false,side:THREE.DoubleSide}),-0.02,4);world.add(studioInset);
  function drawStudio(){panelBase(gS,SW,SH,'STUDIO','cube','ESEMPIO · non collegato');
    const items=[['3D / CAD','cube'],['Design','pen'],['Code','code'],['Simulazione','layers'],['Produzione','box']];gS.textBaseline='middle';
    items.forEach(([t,ic],i)=>{const y=150+i*118,on=i===0;gS.fillStyle=on?'rgba(255,255,255,.3)':'rgba(255,255,255,.14)';rr(gS,36,y,410,96,26);gS.fill();gS.strokeStyle=on?'#fff':'rgba(255,255,255,.4)';gS.lineWidth=on?4:2;rr(gS,36,y,410,96,26);gS.stroke();icon(gS,ic,92,y+48,52,'#fff');gS.fillStyle='#fff';gS.font=`${on?700:600} 38px ${FONT}`;gS.fillText(t,144,y+48);});
    gS.fillStyle='rgba(255,255,255,.14)';rr(gS,IX,IY,IW,IH,26);gS.fill();
    if(!state.cur){gS.textAlign='center';gS.fillStyle='rgba(255,255,255,.75)';gS.font=`600 38px ${FONT}`;gS.fillText('Nessun oggetto',IX+IW/2,IY+IH/2);gS.textAlign='left';}
    else{gS.fillStyle='rgba(255,255,255,.85)';gS.font=`600 30px ${FONT}`;gS.fillText('Vista esplosa',IX+24,IY+IH+44);}
    for(let i=0;i<3;i++){gS.fillStyle='rgba(255,255,255,.3)';rr(gS,IX+10,IY+IH+84+i*34,240+i*130,12,6);gS.fill();}
    txS.needsUpdate=true;studioInset.visible=state.cur;}

  // ---------- TOOL VAULT (forma ancora APERTA: colonna scultorea provvisoria; tessere che si accendono solo da MONO.vaultActivate) ----------
  {const [x,z]=polar(vaultAz,Rp-2.4);const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=Math.atan2(-x,-z);g.scale.setScalar(1.8);world.add(g);
    // stesso materiale delle capsule: liquid glass satinato morbido, con luci perimetrali calde
    const pearl=new THREE.MeshPhysicalMaterial({color:0xf3f6ff,roughness:.46,metalness:0,transmission:.9,thickness:.6,ior:1.4,attenuationColor:new THREE.Color(0xdde8ff),attenuationDistance:1.6,clearcoat:.55,clearcoatRoughness:.35,emissive:new THREE.Color(0xe3ecff),emissiveIntensity:.24,envMapIntensity:1.15,specularIntensity:.8});
    const rrp=(q,w,h,r)=>{q.moveTo(-w/2+r,-h/2);q.lineTo(w/2-r,-h/2);q.absarc(w/2-r,-h/2+r,r,-Math.PI/2,0);q.lineTo(w/2,h/2-r);q.absarc(w/2-r,h/2-r,r,0,Math.PI/2);q.lineTo(-w/2+r,h/2);q.absarc(-w/2+r,h/2-r,r,Math.PI/2,Math.PI);q.lineTo(-w/2,-h/2+r);q.absarc(-w/2+r,-h/2+r,r,Math.PI,Math.PI*1.5);};
    const outline=(w,h,r,t)=>{const sh=new THREE.Shape();rrp(sh,w,h,r);const ho=new THREE.Path();rrp(ho,w-2*t,h-2*t,Math.max(.01,r-t));sh.holes.push(ho);return new THREE.ShapeGeometry(sh,12);};
    const WARMC=0xffb81c;   // LED giallo caldo, lo stesso delle capsule dei progetti
    const ledOut=(w_,h_,r_,t_,x,y,z)=>{const gr=new THREE.Group();const c=new THREE.Mesh(outline(w_,h_,r_,t_),glow(WARMC,1.2));c.renderOrder=7;gr.add(c);
      for(const [k,op] of [[2.8,.2],[5.5,.08]]){const m=new THREE.Mesh(outline(w_,h_,r_,t_*k),new THREE.MeshBasicMaterial({color:WARMC,transparent:true,opacity:op,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false,side:THREE.DoubleSide}));m.position.z=-0.002;m.renderOrder=6;gr.add(m);}
      gr.position.set(x,y,z);return gr;};
    const body=new THREE.Mesh(new RoundedBoxGeometry(1.9,4.3,1.0,6,.32),pearl);body.position.y=2.15;g.add(body);
    const face=new THREE.Mesh(new RoundedBoxGeometry(1.6,3.1,.06,4,.22),new THREE.MeshPhysicalMaterial({color:0x7f9de6,transparent:true,opacity:.5,roughness:.4,clearcoat:.6,clearcoatRoughness:.35,emissive:0x9bb8ff,emissiveIntensity:.3,metalness:0,depthWrite:false}));face.position.set(0,1.95,.49);face.renderOrder=6;g.add(face);
    g.add(ledOut(1.78,4.18,.34,.03,0,2.15,.506));
    g.add(ledOut(1.64,3.14,.24,.02,0,1.95,.524));
    g.add(ledOut(1.56,.06,.025,.02,0,.5,.506));
    {const c=cvs(256,512),gg=c.getContext('2d'),rg=gg.createRadialGradient(128,256,10,128,256,250);rg.addColorStop(0,'rgba(255,238,220,.55)');rg.addColorStop(.55,'rgba(255,226,196,.16)');rg.addColorStop(1,'rgba(255,226,196,0)');gg.fillStyle=rg;gg.fillRect(0,0,256,512);
      const hl=new THREE.Mesh(new THREE.PlaneGeometry(3.6,6.4),new THREE.MeshBasicMaterial({map:ctex(c),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));hl.position.set(0,2.2,-.56);hl.renderOrder=1;g.add(hl);}
    const hc=cvs(512,140),hg=hc.getContext('2d');hg.fillStyle='#fff';hg.font=`800 64px ${FONT_T}`;hg.textBaseline='middle';hg.textAlign='center';hg.fillText('TOOL',256,46);hg.fillText('VAULT',256,106);const hm=new THREE.Mesh(new THREE.PlaneGeometry(1.5,.41),new THREE.MeshBasicMaterial({map:ctex(hc),transparent:true,toneMapped:false}));hm.position.set(0,3.78,.51);hm.renderOrder=8;g.add(hm);
    // ---- TOOL VAULT navigabile: 8 icone per argomento → elenco a cascata (a pagine) → scheda dello strumento. Le tessere si accendono ancora
    // quando un agente usa uno strumento (vaultActivate); il tocco apre l'argomento. Dati: strumenti.json (catalogo unico) + skill/MCP/plugin dal Mac.
    const ARG=[['gear','Agente','Agente'],['code','Codice','Codice e terminale'],['nodes','Rete','Rete e collegamenti'],['layers','File','File e documenti'],['chip','Modelli','Modelli e ricerca'],['pen','Creare','Creare in 3D'],['eye','Vedere','Vedere e riparare'],['cube','Stampa','Scomporre e stampare']];
    const vs={arg:-1,pag:0,tool:null,stat:[],live:[],rows:[]};
    const tiles=[];
    ARG.forEach(([k,corto],i)=>{const c=cvs(256,256),tg=c.getContext('2d');const t=new THREE.Mesh(new THREE.PlaneGeometry(.66,.66),new THREE.MeshBasicMaterial({map:ctex(c),transparent:true,toneMapped:false}));
      t.position.set((i%2?1:-1)*.42,3.2-Math.floor(i/2)*.78,.53);t.renderOrder=8;t.userData.vaultTopic=i;g.add(t);
      const tile={t,until:0,on:false,draw:null};
      tile.draw=(on)=>{if(on!==undefined)tile.on=on;const sel=vs.arg===i,lit=tile.on;tg.clearRect(0,0,256,256);
        tg.fillStyle=lit?'rgba(255,230,190,.95)':sel?'rgba(255,214,120,.55)':'rgba(255,255,255,.22)';rr(tg,8,8,240,240,60);tg.fill();
        tg.strokeStyle=lit||sel?'#ffc13a':'rgba(255,255,255,.55)';tg.lineWidth=sel?8:5;rr(tg,8,8,240,240,60);tg.stroke();
        icon(tg,k,128,100,104,lit?'#5a3a10':'rgba(255,255,255,.95)');
        tg.fillStyle=lit?'#5a3a10':'#fff';tg.textAlign='center';tg.textBaseline='middle';let fs=40;tg.font=`700 ${fs}px ${FONT}`;while(tg.measureText(corto).width>206&&fs>20){fs-=2;tg.font=`700 ${fs}px ${FONT}`;}tg.fillText(corto,128,200);tg.textAlign='left';
        t.material.map.needsUpdate=true;};
      tile.draw(false);tiles.push(tile);});
    // pannello a cascata, accanto alla colonna
    const FW=1000,FH=1320,fcv=cvs(FW,FH),fg=fcv.getContext('2d'),ftx=ctex(fcv);
    const fly=new THREE.Mesh(new THREE.PlaneGeometry(2.5,2.5*FH/FW),new THREE.MeshBasicMaterial({map:ftx,transparent:true,toneMapped:false,depthWrite:false,side:THREE.DoubleSide}));
    fly.position.set(2.5,2.1,.52);fly.renderOrder=9;fly.visible=false;g.add(fly);
    const STATO={integrato:['integrato','#4cd28a','#06301a'],esterno:['programma esterno','#8db4ff','#0a1f4d'],'non-verificato':['non provato','#ffc13a','#3a2a05'],previsto:['previsto','#aab3cc','#1d2438'],mac:['sul Mac','#8db4ff','#0a1f4d']};
    const TIPO={skill:'skill',subagente:'sub-agente',mcp:'server MCP',plugin:'plugin',hook:'hook',istruzioni:'istruzioni'};
    const ARG_TIPO={skill:0,subagente:0,plugin:0,istruzioni:0,mcp:2,hook:1};
    const adatta=(c,t,maxW,px,w='600')=>{let s=px;c.font=`${w} ${s}px ${FONT}`;while(c.measureText(t).width>maxW&&s>18){s-=2;c.font=`${w} ${s}px ${FONT}`;}return s;};
    const tronca=(c,t,maxW)=>{if(c.measureText(t).width<=maxW)return t;let a=t;while(a.length>1&&c.measureText(a+'…').width>maxW)a=a.slice(0,-1);return a.trimEnd()+'…';};
    function righe(c,t,maxW,maxRighe){const par=String(t||'').split(/\s+/),out_=[];let r='';for(const w of par){const p=r?r+' '+w:w;if(c.measureText(p).width>maxW&&r){out_.push(r);r=w;}else r=p;}if(r)out_.push(r);
      if(out_.length>maxRighe){const x=out_.slice(0,maxRighe);x[maxRighe-1]=tronca(c,x[maxRighe-1]+' …',maxW);return x;}return out_;}
    function chipStato(c,x,y,etichetta,bg,fgc){c.font=`700 26px ${FONT}`;const w=c.measureText(etichetta).width+34;c.fillStyle=bg;rr(c,x-w,y,w,44,22);c.fill();c.fillStyle=fgc;c.textBaseline='middle';c.fillText(etichetta,x-w+17,y+23);return w;}
    const elencoArg=(a)=>[...vs.stat.filter((s)=>s.argomento===a).map((s)=>({k:'s',s})),...vs.live.filter((s)=>s.argomento===a).map((s)=>({k:'l',s}))];
    const PP=6;
    function disegna(){const c=fg;c.clearRect(0,0,FW,FH);vs.rows=[];if(vs.arg<0)return;
      c.fillStyle='rgba(28,36,58,.93)';rr(c,6,6,FW-12,FH-12,64);c.fill();c.lineWidth=6;c.strokeStyle='#ffb81c';rr(c,6,6,FW-12,FH-12,64);c.stroke();
      c.textBaseline='middle';const [ik,,nome]=ARG[vs.arg];icon(c,ik,84,92,70,'#ffd27a');c.fillStyle='#fff';{const T_=T(nome).toUpperCase();let fs=52;c.font=`800 ${fs}px ${FONT_T}`;while(c.measureText(T_).width>FW-330&&fs>20){fs-=2;c.font=`800 ${fs}px ${FONT_T}`;}c.fillText(T_,140,92);}
      // chiudi
      c.fillStyle='rgba(255,255,255,.14)';rr(c,FW-130,48,84,84,26);c.fill();c.strokeStyle='#fff';c.lineWidth=6;c.lineCap='round';c.beginPath();c.moveTo(FW-110,68);c.lineTo(FW-66,112);c.moveTo(FW-66,68);c.lineTo(FW-110,112);c.stroke();vs.rows.push({x:FW-130,y:48,w:84,h:84,az:'chiudi'});
      c.fillStyle='rgba(255,255,255,.2)';c.fillRect(48,168,FW-96,3);
      if(vs.tool)return dettaglio(c);
      const l=elencoArg(vs.arg),tot=Math.max(1,Math.ceil(l.length/PP));vs.pag=Math.min(vs.pag,tot-1);
      if(!l.length){c.fillStyle='rgba(255,255,255,.8)';c.font=`600 38px ${FONT}`;c.textAlign='center';c.fillText('Nessuno strumento in questo argomento',FW/2,FH/2-20);c.font=`500 30px ${FONT}`;c.fillStyle='rgba(255,255,255,.6)';c.fillText(vs.arg<=2?'Servono l’app Mac e i framework installati':'Il catalogo è vuoto',FW/2,FH/2+30);c.textAlign='left';return;}
      l.slice(vs.pag*PP,vs.pag*PP+PP).forEach((v,i)=>{const y=198+i*168,s=v.s,live=v.k==='l';
        c.fillStyle='rgba(255,255,255,.1)';rr(c,40,y,FW-80,150,32);c.fill();c.strokeStyle='rgba(255,255,255,.28)';c.lineWidth=3;rr(c,40,y,FW-80,150,32);c.stroke();
        const [et,bg,fgc]=live?STATO.mac:(STATO[s.stato]||STATO.previsto);const tag=live?(TIPO[s.tipo]||s.tipo):et;
        c.font=`700 26px ${FONT}`;const cw=c.measureText(tag).width+34;
        c.fillStyle='#fff';adatta(c,s.nome,FW-80-60-cw-24,46,'700');c.fillText(tronca(c,s.nome,FW-80-60-cw-24),70,y+46);
        chipStato(c,FW-70,y+22,tag,bg,fgc);
        c.fillStyle='rgba(225,232,255,.85)';c.font=`500 28px ${FONT}`;c.fillText(tronca(c,(live?(s.descrizione||s.origine):s.cosa)||'',FW-80-60),70,y+104);
        vs.rows.push({x:40,y,w:FW-80,h:150,az:'apri',v});});
      // pagine
      if(tot>1){const y=FH-130;for(const [d,x] of [[-1,60],[1,FW-60-150]]){const on=(d<0?vs.pag>0:vs.pag<tot-1);c.fillStyle=on?'rgba(255,255,255,.22)':'rgba(255,255,255,.07)';rr(c,x,y,150,90,30);c.fill();c.strokeStyle=on?'#fff':'rgba(255,255,255,.3)';c.lineWidth=7;c.lineCap='round';c.lineJoin='round';c.beginPath();c.moveTo(x+(d<0?86:64),y+26);c.lineTo(x+(d<0?58:92),y+45);c.lineTo(x+(d<0?86:64),y+64);c.stroke();if(on)vs.rows.push({x,y,w:150,h:90,az:d<0?'prec':'succ'});}
        c.fillStyle='rgba(255,255,255,.8)';c.font=`600 34px ${FONT}`;c.textAlign='center';c.fillText(`${vs.pag+1} / ${tot} · ${l.length} strumenti`,FW/2,y+45);c.textAlign='left';}
      else{c.fillStyle='rgba(255,255,255,.6)';c.font=`500 30px ${FONT}`;c.textAlign='center';c.fillText(`${l.length} ${l.length===1?'strumento':'strumenti'}`,FW/2,FH-85);c.textAlign='left';}}
    function dettaglio(c){const v=vs.tool,s=v.s,live=v.k==='l',M=64,W=FW-2*M;let y=206;
      c.fillStyle='#fff';const sz=adatta(c,s.nome,W-250,58,'800');c.fillText(tronca(c,s.nome,W-250),M,y+34);
      const [et,bg,fgc]=live?STATO.mac:(STATO[s.stato]||STATO.previsto);chipStato(c,FW-M,y+10,live?(TIPO[s.tipo]||s.tipo):et,bg,fgc);y+=96;
      const blocco=(titolo,testo,n)=>{if(!testo)return;c.fillStyle='#ffd27a';c.font=`700 28px ${FONT}`;c.fillText(T(titolo).toUpperCase(),M,y+14);y+=44;c.fillStyle='rgba(240,244,255,.95)';c.font=`500 33px ${FONT}`;for(const r of righe(c,testo,W,n)){c.fillText(r,M,y+18);y+=46;}y+=22;};
      blocco(live?'Che cos’è':'Cosa fa',live?(s.descrizione||'Installato sul Mac; Monos legge solo il nome e la descrizione.'):s.cosa,5);
      if(!live)blocco('Limite',s.limite,5);
      if(!live&&s.licenza)blocco('Licenza',s.licenza,2);
      if(live)blocco('Origine',s.origine==='utente'?'Installato dall’utente':s.origine==='plugin'?'Arriva da un plugin':String(s.origine||''),2);
      if(s.operazioni&&s.operazioni.length){c.fillStyle='#ffd27a';c.font=`700 28px ${FONT}`;c.fillText('OPERAZIONI',M,y+14);y+=44;
        for(const o of s.operazioni.slice(0,4)){c.fillStyle='rgba(255,255,255,.12)';rr(c,M,y,W,84,24);c.fill();c.fillStyle='#fff';c.font=`700 31px ${FONT}`;c.fillText(tronca(c,o.id,W-40),M+22,y+28);c.fillStyle='rgba(225,232,255,.85)';c.font=`500 25px ${FONT}`;c.fillText(tronca(c,o.descrizione+' · '+(o.livello==='lettura'?'sola lettura':o.livello==='esecuzione'?'esegue':'scrive nella cartella di lavoro'),W-40),M+22,y+62);y+=96;}}
      const by=FH-130;c.fillStyle='rgba(255,255,255,.2)';rr(c,M,by,260,90,30);c.fill();c.strokeStyle='#fff';c.lineWidth=4;rr(c,M,by,260,90,30);c.stroke();c.fillStyle='#fff';c.font=`700 36px ${FONT}`;c.textAlign='center';c.fillText('‹ Indietro',M+130,by+46);c.textAlign='left';vs.rows.push({x:M,y:by,w:260,h:90,az:'indietro'});}
    function mostra(){fly.visible=vs.arg>=0;disegna();ftx.needsUpdate=true;tiles.forEach((t)=>t.draw());}
    // tocco (un raggio del mouse, del dito o del controller): true se ha colpito il Vault
    out.vaultPick=(rc)=>{const bers=rc.intersectObjects([...tiles.map((t)=>t.t),...(fly.visible?[fly]:[])],false);if(!bers.length)return false;const h=bers[0];
      if(h.object===fly){const px=h.uv.x*FW,py=(1-h.uv.y)*FH;const r=vs.rows.find((q)=>px>=q.x&&px<=q.x+q.w&&py>=q.y&&py<=q.y+q.h);
        if(r){if(r.az==='chiudi'){vs.arg=-1;vs.tool=null;}else if(r.az==='apri')vs.tool=r.v;else if(r.az==='indietro')vs.tool=null;else if(r.az==='prec')vs.pag=Math.max(0,vs.pag-1);else if(r.az==='succ')vs.pag++;mostra();}return true;}
      const i=h.object.userData.vaultTopic;if(vs.arg===i){vs.arg=-1;vs.tool=null;}else{vs.arg=i;vs.pag=0;vs.tool=null;}mostra();return true;};
    /** statici: strumenti.json; live: skill, server MCP e plugin letti dall'app Mac (sola lettura). */
    out.vaultDati=(stat,live)=>{if(Array.isArray(stat))vs.stat=stat;if(Array.isArray(live))vs.live=live.map((x)=>({...x,argomento:ARG_TIPO[x.tipo]??0}));if(vs.arg>=0)mostra();};
    out.vaultStato=()=>({arg:vs.arg,pag:vs.pag,tool:vs.tool?vs.tool.s.nome:null,righe:vs.rows.length,statici:vs.stat.length,live:vs.live.length});
    out.vault={tiles};
    out.vaultActivate=(i,sec=1.6)=>{const v=out.vault.tiles[i];if(v){v.draw(true);v.until=out.T+sec;}};}

  // ---------- OGGETTO SOPRA IL TAVOLO: c'è solo quando si lavora su un oggetto; a riposo restano piedistallo e anelli spenti ----------
  const tg=new THREE.Group();tg.position.set(0,TOP+0.52,0);tg.visible=false;table.add(tg);
  const ped=new THREE.Mesh(new RoundedBoxGeometry(.7,.3,.7,4,.06),new THREE.MeshPhysicalMaterial({color:0xeaf2ff,roughness:.05,transparent:true,opacity:.3,clearcoat:1,envMapIntensity:2,depthWrite:false}));ped.position.set(0,TOP+.17,0);ped.renderOrder=5;table.add(ped);
  const ringM=[];for(const [r,w] of [[.82,.012],[.55,.01]]){const m=glow(0xbfe0ff,1.7);const t=new THREE.Mesh(new THREE.TorusGeometry(r,w,8,96),m);t.rotation.x=Math.PI/2;t.position.y=TOP+.035;table.add(t);ringM.push([m,m.color.clone()]);}
  const discM=new THREE.MeshBasicMaterial({color:new THREE.Color(0x9cc8ff).multiplyScalar(.8),transparent:true,opacity:.25,toneMapped:false,depthWrite:false});const disc=new THREE.Mesh(new THREE.CircleGeometry(.84,64),discM);disc.rotation.x=-Math.PI/2;disc.position.y=TOP+.03;table.add(disc);
  const labC=cvs(768,110),labG=labC.getContext('2d'),labT=ctex(labC);const lm=new THREE.Mesh(new THREE.PlaneGeometry(1.0,.143),new THREE.MeshBasicMaterial({map:labT,transparent:true,toneMapped:false,depthWrite:false}));lm.position.set(0,TOP+.012,1.05);lm.rotation.x=-Math.PI/2;lm.rotation.z=Math.PI;table.add(lm);
  function drawTableLabel(){labG.clearRect(0,0,768,110);if(!state.cur){labT.needsUpdate=true;return;}
    labG.fillStyle='rgba(34,40,58,.88)';rr(labG,4,10,760,90,45);labG.fill();labG.strokeStyle='rgba(255,255,255,.4)';labG.lineWidth=3;rr(labG,4,10,760,90,45);labG.stroke();
    labG.textBaseline='middle';labG.fillStyle='#fff';labG.font=`600 40px ${FONT}`;labG.fillText(state.nome||'Oggetto',34,56);
    if(state.demo){labG.font=`700 22px ${FONT}`;const w=labG.measureText('PROVA').width+34;labG.fillStyle='#e9a23b';rr(labG,768-w-26,36,w,40,20);labG.fill();labG.fillStyle='#3a2a05';labG.fillText('PROVA',768-w-9,57);}
    labT.needsUpdate=true;}
  function fit(w,maxH,maxW,mode){const b=new THREE.Box3().setFromObject(w),sz=new THREE.Vector3();b.getSize(sz);const k=Math.min(maxH/Math.max(sz.y,1e-3),maxW/Math.max(sz.x,sz.z,1e-3));w.scale.multiplyScalar(k);b.setFromObject(w);const c=new THREE.Vector3();b.getCenter(c);
    w.position.x-=c.x;w.position.z-=c.z;w.position.y-=(mode==='base'?b.min.y:c.y);return w;}
  function prepExplode(inst){ // esploso generico: ogni parte si allontana dal centro dell'oggetto
    inst.updateMatrixWorld(true);let node=inst,d=0;while(node.children.length===1&&d++<4)node=node.children[0];const kids=node.children;
    if(kids.length<2){inst.userData.setExplode=()=>{};return;}
    const bb=new THREE.Box3().setFromObject(node),cc=new THREE.Vector3(),sz=new THREE.Vector3();bb.getCenter(cc);bb.getSize(sz);const mag=sz.length()*.3;
    const list=kids.map(k=>{const kb=new THREE.Box3().setFromObject(k),kc=new THREE.Vector3();kb.getCenter(kc);const dir=kc.sub(cc);if(dir.length()<1e-4)dir.set(1,0,0);dir.normalize();return {k,base:k.position.clone(),dir};});
    inst.userData.setExplode=(e)=>{for(const o of list)o.k.position.copy(o.base).addScaledVector(o.dir,mag*e);};}
  const applyEx=(e)=>{for(const g of [tgInst,vpAInst,vpBInst]){if(g&&g.userData.setExplode)g.userData.setExplode(g===vpBInst?1:e);}};
  let tgInst=null,vpAInst=null,vpBInst=null,proto=null,loadingTok=0;
  function clear(){for(const g of [tg,vpA.slot,vpB.slot])while(g.children.length)g.remove(g.children[0]);tgInst=vpAInst=vpBInst=null;}
  out.setTableObject=async(src,opts={})=>{const tok=++loadingTok;
    if(!src){state.cur=false;state.nome='';state.demo=false;state.exT=0;drawMain();drawStudio();drawTableLabel();return;}
    let demo=false,pr=null;
    if(src==='prova'){demo=true;}else if(typeof src==='string'){try{pr=(await C.loader.loadAsync(src)).scene;}catch(e){console.warn('oggetto non caricato',e);return;}}else if(src.isObject3D)pr=src;else return;
    if(tok!==loadingTok)return;
    clear();const make=()=>{const inst=demo?makeAssembly(0):pr.clone(true);if(!demo)prepExplode(inst);return inst;};
    const mk=(slotGrp,maxH,maxW,mode)=>{const inst=make();const w=new THREE.Group();w.add(inst);fit(w,maxH,maxW,mode);const holder=new THREE.Group();holder.add(w);slotGrp.add(holder);return {inst,holder};};
    const t=mk(tg,1.15,1.5,'base'),a=mk(vpA.slot,1.3,1.8,'center'),b=mk(vpB.slot,1.3,1.8,'center');
    tgInst=t.inst;vpAInst=a.inst;vpBInst=b.inst;tgHolder=t.holder;vpAHolder=a.holder;vpBHolder=b.holder;
    state.cur=true;state.demo=demo;state.nome=opts.nome||(demo?'Oggetto di prova':'Oggetto');state.s=0;state.explode=0;state.exT=opts.esploso?1:0;applyEx(state.explode);
    drawMain();drawStudio();drawTableLabel();};
  let tgHolder=null,vpAHolder=null,vpBHolder=null;
  out.setExplode=(v)=>{state.exT=Math.max(0,Math.min(1,v));};
  drawMain();drawStudio();drawTableLabel();
  if(document.fonts&&document.fonts.load)document.fonts.load('800 46px Doto').then(()=>{drawMain();drawStudio();drawTableLabel();out.drawWall&&out.drawWall();out.drawPiano&&out.drawPiano();out.drawWidget&&out.drawWidget();out.drawTeam&&out.drawTeam();}).catch(()=>{});

  // ---------- aggiornamento ----------
  let acc=0,toggle=0;out.T=0;
  out.step=(dt,T)=>{out.T=T;acc+=dt;if(acc>.5){acc=0;out.drawTeam();}
    for(const v of out.vault.tiles){if(v.until&&T>v.until){v.draw(false);v.until=0;}}
    // comparsa morbida sopra il tavolo e anelli che si accendono
    const tgt=state.cur?1:0;state.s+=(tgt-state.s)*Math.min(1,dt*3.2);if(Math.abs(tgt-state.s)<.002)state.s=tgt;
    const e=state.s<=0?0:state.s>=1?1:(()=>{const x=state.s-1;return 1+1.9*x*x*x+.9*x*x;})();
    tg.visible=state.s>0.01;tg.scale.setScalar(Math.max(0.02,e));
    for(const [m,c0] of ringM)m.color.copy(c0).multiplyScalar(.22+.78*state.s);discM.opacity=.08+.17*state.s;
    if(state.cur){state.explode+=(state.exT-state.explode)*Math.min(1,dt*3);if(Math.abs(state.exT-state.explode)>.001)applyEx(state.explode);
      if(tgHolder)tgHolder.rotation.y=REDUCE?0:T*.35;}};
  out.renderViewports=(T)=>{if(!state.cur)return;toggle^=1;const vp=toggle?vpA:vpB,h=toggle?vpAHolder:vpBHolder;if(!h)return;
    h.rotation.y=REDUCE?0.6:T*.25+(toggle?0:1.5);vp.cam.position.set(Math.sin(.6)*vp.dist,.5,Math.cos(.6)*vp.dist);vp.cam.lookAt(0,0,0);
    const prev=renderer.getRenderTarget();renderer.setRenderTarget(vp.rt);renderer.render(vp.s,vp.cam);renderer.setRenderTarget(prev);};
  out.renderBoth=(T)=>{out.renderViewports(T);out.renderViewports(T);};
  out.setProjectWall=(rows)=>{out.rows=rows;out.drawWall();};
  out.setWidget=(sc)=>{out.scena=sc;out.drawWidget();};
  out.setPiano=(r)=>{out.piano=r;out.drawPiano();};
  out.setMark=(img)=>{};
  return out;
}
