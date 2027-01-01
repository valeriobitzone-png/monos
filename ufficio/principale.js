import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';   // i GLB sono compressi con meshopt (scripts/comprimi_modelli.mjs)
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {MonosEyes} from './eyes/monos_eyes.js';
import {buildAmbiente} from './ambiente.js';
import {buildPannelli} from './pannelli.js';
import {creaVita} from './vita.js';
import {creaRegistratore} from './registratore.js';
import * as L from './logica.js';
import { normalizzaProgetti } from '../src/progetti.ts';
import * as S from './spazio.js';
import { iniziaLingua, T as Tr } from './lingua.js';

await iniziaLingua();   // la lingua scelta nell'app, prima di disegnare qualsiasi testo

const q=new URLSearchParams(location.search);
const FULL=!q.get('w');
const TIT='Doto,Inter,system-ui,sans-serif'; // titoli in Doto (punti)
const W=FULL?innerWidth:+q.get('w'), H=FULL?innerHeight:+q.get('h')||720;
const TIER=q.get('tier')||(/OculusBrowser|Quest/i.test(navigator.userAgent)?'lite':'glass');           // glass | lite (desktop debole/VR; MAI telefono: lì solo Workspace 2D)
const REDUCE_ADATTA=q.get('adatta')==='0';
const REDUCE=matchMedia('(prefers-reduced-motion: reduce)').matches||q.get('reduce')==='1';
const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:false});
renderer.setPixelRatio(FULL?Math.min(devicePixelRatio,2):1);renderer.setSize(W,H);document.body.appendChild(renderer.domElement);
const registratore=creaRegistratore(renderer.domElement);window.__registratore=registratore;
renderer.toneMapping=THREE.NeutralToneMapping;renderer.toneMappingExposure=+q.get('exp')||1.0;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
const scene=new THREE.Scene();
{const cv=document.createElement('canvas');cv.width=8;cv.height=256;const c=cv.getContext('2d');
 const g=c.createLinearGradient(0,0,0,256);g.addColorStop(0,'#eceaf7');g.addColorStop(1,'#d3d2e6');c.fillStyle=g;c.fillRect(0,0,8,256);
 const t=new THREE.CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;scene.background=t;}
const pm=new THREE.PMREMGenerator(renderer);
scene.environment=pm.fromScene(new RoomEnvironment(),0.03).texture;
scene.environmentIntensity=+q.get('env')||1.0;

const key=new THREE.DirectionalLight(0xffffff,+q.get('key')||1.6);key.position.set(7,14,10);key.castShadow=true;
key.shadow.mapSize.set(TIER==='lite'?2048:4096,TIER==='lite'?2048:4096);Object.assign(key.shadow.camera,{left:-13,right:13,top:13,bottom:-13,near:1,far:50});key.shadow.bias=-0.0004;key.shadow.radius=5;scene.add(key);
const back=new THREE.DirectionalLight(0xcfe0ff,0.9);back.position.set(-8,6,-10);scene.add(back);
scene.add(new THREE.HemisphereLight(0xffffff,0xc9c7e0,0.55));

// ---------- materiali ----------
function glass(o={}){
  if(TIER==='lite') return new THREE.MeshPhysicalMaterial({color:o.color??0xeaf2ff,roughness:.18,transparent:true,opacity:o.lite??0.34,envMapIntensity:1.5,clearcoat:1,clearcoatRoughness:.08,side:o.side??THREE.FrontSide,depthWrite:false});
  return new THREE.MeshPhysicalMaterial({color:o.color??0xffffff,roughness:o.rough??0.14,metalness:0,transmission:1,thickness:o.thick??0.09,ior:1.45,
    attenuationColor:new THREE.Color(o.att??0xcfe3ff),attenuationDistance:o.attD??1.1,iridescence:o.irid??0.35,iridescenceIOR:1.3,iridescenceThicknessMinimum:110,iridescenceThicknessMaximum:380,
    clearcoat:1,clearcoatRoughness:.06,specularIntensity:1,envMapIntensity:o.env??1.3,emissive:new THREE.Color(o.emis??0x9cc2ff),emissiveIntensity:o.emisI??.1,side:o.side??THREE.FrontSide});
}
const metal=()=>new THREE.MeshPhysicalMaterial({color:0x9aa2b2,metalness:.85,roughness:.32,clearcoat:.35,clearcoatRoughness:.3,envMapIntensity:1.2});
const glow=(c,i=1.2)=>new THREE.MeshBasicMaterial({color:new THREE.Color(c).multiplyScalar(i),toneMapped:false});
// condivisione: i materiali e le geometrie che non cambiano mai si creano una volta sola (meno chiamate, meno memoria sulla scheda video). Ciò che si anima (colore/opacità per elemento) resta con glow()/new.
const _cm=new Map(),_cg=new Map();
const glowS=(c,i=1.2)=>{const k=c+'|'+i;let m=_cm.get(k);if(!m){m=glow(c,i);_cm.set(k,m);}return m;};
// Un filo di luce deve sembrare un LED: anima sottile + due aloni morbidi sommati (additivi), non una linea piatta.
const aloneLed=(c,op)=>new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:op,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false});
function ledToro(parent,r,tubo,c,y,rotX=Math.PI/2){const gr=new THREE.Group();gr.rotation.x=rotX;gr.position.y=y;
  gr.add(new THREE.Mesh(new THREE.TorusGeometry(r,tubo,8,260),glowS(c,1.3)));
  for(const [k,op] of [[3,.2],[7,.07]])gr.add(new THREE.Mesh(new THREE.TorusGeometry(r,tubo*k,8,260),aloneLed(c,op)));
  parent.add(gr);return gr;}
function ledAnello(parent,r,larg,c,y){const gr=new THREE.Group();gr.rotation.x=-Math.PI/2;gr.position.y=y;
  gr.add(new THREE.Mesh(new THREE.RingGeometry(r,r+larg*2,160),glowS(c,1.3)));
  for(const [k,op] of [[4,.16],[10,.06]])gr.add(new THREE.Mesh(new THREE.RingGeometry(r-larg*k,r+larg*2+larg*k,160),aloneLed(c,op)));
  parent.add(gr);return gr;}
const geoS=(k,f)=>{let g=_cg.get(k);if(!g){g=f();_cg.set(k,g);}return g;};
const rbg=(w,h,d,sg,r)=>geoS('rb|'+[w,h,d,sg,r].map(v=>+v.toFixed(5)).join(','),()=>new RoundedBoxGeometry(w,h,d,sg,r));

const world=new THREE.Group();scene.add(world);
const under=new THREE.PointLight(0x9cc8ff,18,10,1.4);under.position.set(0,0.4,0);scene.add(under);
// ---------- pavimento + cupola ----------
const K=1.4,RD=15.0*K; // pianta più grande (×1,4 in raggio, ×2 in area); nessuna parete: la cupola scende fino al pavimento
{
  const fl=new THREE.Mesh(new THREE.CircleGeometry(RD,128),new THREE.MeshPhysicalMaterial({color:0xc3c9e2,roughness:.34,clearcoat:.6,clearcoatRoughness:.2,envMapIntensity:.9}));
  fl.rotation.x=-Math.PI/2;fl.receiveShadow=true;fl.visible=false;world.add(fl);
  for(const [r,w,c] of [[6.2,0.02,0xe3eeff],[10.5,0.014,0xeef4ff],[14.8,0.014,0xeef4ff],[RD-0.06,0.05,0xffffff]]){
    ledAnello(world,r,w,c,0.002);}
  // alone di luce sotto il tavolo
  const cv=document.createElement('canvas');cv.width=cv.height=256;const c=cv.getContext('2d');
  const g=c.createRadialGradient(128,128,10,128,128,128);g.addColorStop(0,'rgba(150,200,255,.55)');g.addColorStop(.5,'rgba(170,200,255,.14)');g.addColorStop(1,'rgba(170,200,255,0)');c.fillStyle=g;c.fillRect(0,0,256,256);
  const tex=new THREE.CanvasTexture(cv);tex.colorSpace=THREE.SRGBColorSpace;
  const halo=new THREE.Mesh(new THREE.CircleGeometry(9.5,64),new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,toneMapped:false}));
  halo.rotation.x=-Math.PI/2;halo.position.y=0.004;world.add(halo);
  // cupola: vetro quasi invisibile + nervature
  const dome=new THREE.Mesh(new THREE.SphereGeometry(RD,64,32,0,Math.PI*2,0,Math.PI/2),
    new THREE.MeshPhysicalMaterial({color:0xffffff,roughness:.02,transparent:true,opacity:.09,envMapIntensity:2.2,clearcoat:1,emissive:0xeaf2ff,emissiveIntensity:.08,side:THREE.DoubleSide,depthWrite:false}));
  world.add(dome);
  // niente nervature né paralleli: la cupola è solo vetro; resta un filo di luce calda dove finisce il pavimento
  ledToro(world,RD-0.3,0.05,0xffb81c,0.05);
}
// ---------- tavolo (dal concept: anello a settori di vetro, parete interna, piedistallo e gambe satinate) ----------
const TOP=0.78,TH=0.09,R_OUT=4.6,R_IN=1.9;
const table=new THREE.Group();world.add(table);
{
  const gm=glass({rough:.2,thick:.16,att:0x7fb0ff,attD:.32,lite:.45});
  const BEV=0.016;
  const SEG=12;
  for(let k=0;k<SEG;k++){
    const a0=k*2*Math.PI/SEG+0.008,a1=(k+1)*2*Math.PI/SEG-0.008,r0=R_IN+BEV,r1=R_OUT-BEV;
    const s=new THREE.Shape();s.absarc(0,0,r1,a0,a1,false);s.absarc(0,0,r0,a1,a0,true);s.closePath();
    const g=new THREE.ExtrudeGeometry(s,{depth:TH-2*BEV,bevelEnabled:true,bevelSize:BEV,bevelThickness:BEV,bevelSegments:4,curveSegments:20});
    g.rotateX(-Math.PI/2);g.translate(0,TOP-TH+BEV,0);
    const m=new THREE.Mesh(g,gm);m.renderOrder=2;table.add(m);
  }
  const mt=metal();
  // anello sotto il vetro
  {const s=new THREE.Shape();s.absarc(0,0,R_OUT-0.3,0,Math.PI*2,false);const h=new THREE.Path();h.absarc(0,0,R_IN+0.05,0,Math.PI*2,true);s.holes.push(h);
   const g=new THREE.ExtrudeGeometry(s,{depth:0.05,bevelEnabled:true,bevelSize:.01,bevelThickness:.01,bevelSegments:3,curveSegments:128});g.rotateX(-Math.PI/2);g.translate(0,TOP-TH-0.065,0);
   const m=new THREE.Mesh(g,mt);m.castShadow=true;m.receiveShadow=true;table.add(m);}
  // gambe
  const legH=TOP-TH-0.065;
  for(let k=0;k<6;k++){const a=k*Math.PI/3+Math.PI/6;const g=rbg(0.9,legH,0.5,5,0.08);
   const m=new THREE.Mesh(g,mt);m.position.set(Math.sin(a)*3.4,legH/2,Math.cos(a)*3.4);m.rotation.y=a;m.castShadow=true;table.add(m);}
  // piedistallo centrale
  {const pts=[];const R=1.25,H2=TOP+0.02;pts.push(new THREE.Vector2(0.001,0));pts.push(new THREE.Vector2(R,0));pts.push(new THREE.Vector2(R,H2-0.08));
   for(let i=0;i<=8;i++){const a=i/8*Math.PI/2;pts.push(new THREE.Vector2(R-0.08+Math.cos(a)*0.08,H2-0.08+Math.sin(a)*0.08));}
   pts.push(new THREE.Vector2(0.001,H2));
   const m=new THREE.Mesh(new THREE.LatheGeometry(pts,96),mt);m.castShadow=true;table.add(m);
   const hub=new THREE.Mesh(new THREE.TorusGeometry(1.1,0.01,8,160),glowS(0xbfe0ff,1.4));hub.rotation.x=Math.PI/2;hub.position.y=H2+0.002;table.add(hub);}
  // parete interna di vetro (la "cupola" del tavolo)
  {const pts=[],r0=R_IN,r1=R_IN+0.06,h=0.5,c=0.03;
   pts.push(new THREE.Vector2(r0,TOP));pts.push(new THREE.Vector2(r0,TOP+h-c));
   for(let i=0;i<=8;i++){const a=Math.PI-(i/8)*Math.PI;pts.push(new THREE.Vector2((r0+r1)/2+Math.cos(a)*c,TOP+h-c+Math.sin(a)*c));}
   pts.push(new THREE.Vector2(r1,TOP));
   const m=new THREE.Mesh(new THREE.LatheGeometry(pts,128),glass({side:THREE.DoubleSide,rough:.1,thick:.04,lite:.3}));m.renderOrder=3;table.add(m);
   ledToro(table,(r0+r1)/2,0.007,0xffb81c,TOP+h);}
  // filo di luce sul bordo esterno
  ledToro(table,R_OUT-0.006,0.008,0xffb81c,TOP-TH/2);
}
// ---------- braccio robotico (dato) sul piedistallo ----------
const clock=new THREE.Clock();
const loader=new GLTFLoader();loader.setMeshoptDecoder(MeshoptDecoder);
const arms=[];
const monosList=[];
// ---------- DEVICE DI VETRO A MEZZ'ARIA: escono solo quando il MONOS lavora davvero ----------
const SCR_W=1280,SCR_H=800,DEV_W=0.78,DEV_H=0.49;
function rrect(c,x,y,w,h,r){c.beginPath();c.roundRect(x,y,w,h,r);}
// pittogrammi dello schermo di lavoro per profilo: solo la FORMA dello strumento (nessun testo o dato inventato)
function picto(c,kind,x,y,s){
  c.save();c.translate(x,y);c.strokeStyle='#3b4a78';c.fillStyle='rgba(59,74,120,.12)';c.lineWidth=7;c.lineCap='round';c.lineJoin='round';
  const R=(a,b,w,h,r=18)=>{c.beginPath();c.roundRect(a,b,w,h,r);};
  const L2=(...p)=>{c.beginPath();c.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);c.stroke();};
  switch(kind){
    case 'terminale':R(0,s*.1,s,s*.8);c.fill();c.stroke();L2(s*.18,s*.38,s*.34,s*.5,s*.18,s*.62);L2(s*.44,s*.66,s*.7,s*.66);break;
    case 'immagine':R(0,s*.1,s,s*.8);c.fill();c.stroke();L2(s*.12,s*.78,s*.38,s*.46,s*.55,s*.66,s*.68,s*.52,s*.88,s*.78);c.beginPath();c.arc(s*.7,s*.32,s*.07,0,7);c.stroke();
      [[.06,.16],[.94,.16],[.06,.84],[.94,.84]].forEach(([a,b])=>{c.beginPath();c.arc(s*a,s*b,6,0,7);c.fill();});break;
    case 'browser':R(0,s*.1,s,s*.8);c.fill();c.stroke();L2(0,s*.3,s,s*.3);c.beginPath();c.arc(s*.5,s*.62,s*.2,0,7);c.stroke();L2(s*.3,s*.62,s*.7,s*.62);L2(s*.5,s*.42,s*.5,s*.82);break;
    case 'fonti':[0,1,2].forEach(i=>{R(s*.08*i,s*(.12+.12*i),s*.8,s*.34);c.fill();c.stroke();});break;
    case 'misure':L2(s*.1,s*.2,s*.1,s*.8);L2(s*.1,s*.5,s*.9,s*.5);for(let i=0;i<5;i++)L2(s*(.1+.2*i),s*.44,s*(.1+.2*i),s*.56);L2(s*.1,s*.8,s*.9,s*.8);break;   // quote e righello: il modello lo proietta il tavolo
    case 'parametri':[.25,.5,.75].forEach((y,i)=>{L2(s*.1,s*y,s*.9,s*y);c.beginPath();c.arc(s*(.3+.2*i),s*y,s*.07,0,7);c.fill();});break;   // cursori di stampa: nessun modello sul dispositivo
    case 'grafici':L2(s*.1,s*.1,s*.1,s*.9,s*.95,s*.9);L2(s*.2,s*.7,s*.4,s*.45,s*.6,s*.58,s*.88,s*.2);break;
    case 'calendario':R(0,s*.14,s,s*.74);c.fill();c.stroke();L2(0,s*.34,s,s*.34);L2(s*.3,s*.06,s*.3,s*.22);L2(s*.7,s*.06,s*.7,s*.22);for(let i=0;i<3;i++)for(let j=0;j<3;j++){c.beginPath();c.arc(s*(.25+.25*i),s*(.5+.17*j),5,0,7);c.fill();}break;
    case 'documento':L2(s*.15,s*.05,s*.65,s*.05,s*.85,s*.25,s*.85,s*.95,s*.15,s*.95,s*.15,s*.05);L2(s*.65,s*.05,s*.65,s*.25,s*.85,s*.25);L2(s*.3,s*.5,s*.7,s*.5);L2(s*.3,s*.65,s*.7,s*.65);L2(s*.3,s*.8,s*.55,s*.8);break;
    case 'video':R(0,s*.15,s,s*.7);c.fill();c.stroke();c.beginPath();c.moveTo(s*.42,s*.35);c.lineTo(s*.65,s*.5);c.lineTo(s*.42,s*.65);c.closePath();c.stroke();break;
    case 'chat':R(0,s*.1,s,s*.6,26);c.fill();c.stroke();L2(s*.25,s*.7,s*.2,s*.92,s*.45,s*.7);L2(s*.2,s*.3,s*.8,s*.3);L2(s*.2,s*.48,s*.6,s*.48);break;
    case 'scudo':L2(s*.5,s*.05,s*.9,s*.2,s*.85,s*.6,s*.5,s*.95,s*.15,s*.6,s*.1,s*.2,s*.5,s*.05);L2(s*.32,s*.5,s*.46,s*.64,s*.7,s*.36);break;
    case 'flusso':[[.15,.5],[.5,.2],[.85,.5],[.5,.8]].forEach(([a,b])=>{c.beginPath();c.arc(s*a,s*b,s*.09,0,7);c.stroke();});L2(s*.24,s*.44,s*.42,s*.26);L2(s*.58,s*.26,s*.76,s*.44);L2(s*.76,s*.56,s*.58,s*.74);break;
    case 'agenda':c.beginPath();c.arc(s*.5,s*.5,s*.4,0,7);c.stroke();L2(s*.5,s*.28,s*.5,s*.5,s*.66,s*.6);break;
    case 'campagna':L2(s*.1,s*.4,s*.45,s*.4,s*.85,s*.12,s*.85,s*.88,s*.45,s*.6,s*.1,s*.6,s*.1,s*.4);L2(s*.25,s*.6,s*.3,s*.88);break;
    default:break;
  }
  c.restore();
}
function realScreen(cv,name,compito,profilo,x){ // MONOS vero: solo ciò che il Nucleo ha dichiarato (nome, ruolo, stato, compito, di chi è il controllo). Nessuna riga finta.
  x=x||{};const c=cv.getContext('2d');const W=cv.width,H=cv.height;
  const g=c.createLinearGradient(0,0,0,H);g.addColorStop(0,'#f6f9ff');g.addColorStop(1,'#d9e4f7');c.fillStyle=g;c.fillRect(0,0,W,H);
  const ctl=x.controllo,lav=x.lavora===undefined?true:x.lavora;
  c.fillStyle='rgba(255,255,255,.7)';c.fillRect(0,0,W,86);c.fillStyle='#26304d';c.font='800 40px '+TIT;c.textBaseline='middle';c.fillText(name,36,43);
  c.fillStyle=ctl?'#e9a23b':lav?'#2fae6b':'#9aa3bd';c.beginPath();c.arc(W-52,43,13,0,7);c.fill();
  const sc=profilo&&L.scenaDi(profilo);
  if(sc){picto(c,sc.schermo,W-360,150,280);c.fillStyle='#3b4a78';c.font='600 34px Inter,system-ui,sans-serif';c.textAlign='right';c.fillText(sc.ruolo,W-60,480);c.textAlign='left';}
  c.fillStyle='#26304d';c.font='700 64px Inter,system-ui,sans-serif';c.fillText(ctl?'Hai il controllo':lav?'Sta lavorando':(x.stato||'Libero'),60,300);
  c.fillStyle='#4b5578';c.font='500 44px Inter,system-ui,sans-serif';
  const testo=Tr(ctl?(name+' aspetta che tu finisca'+(ctl.compito?'. Prima: '+ctl.compito:'')):String(compito||(lav?'':'Nessun lavoro in corso')));
  const righe=[];let r='';for(const w of testo.split(/\s+/).filter(Boolean)){const t=r?r+' '+w:w;if(c.measureText(t).width>W-120&&r){righe.push(r);r=w;}else r=t;}if(r)righe.push(r);
  righe.slice(0,4).forEach((t,i)=>c.fillText(t,60,400+i*64));
  c.fillStyle='#6b7599';c.font='500 28px Inter,system-ui,sans-serif';c.fillText(x.agganciato?'Agganciato al pannello · tocca per riprenderlo':'Stato dichiarato da MONO',60,H-48);
}
function demoScreen(cv,name,t,idx){ // PROVA GRAFICA: nessun testo inventato, solo la struttura di uno schermo di lavoro
  const c=cv.getContext('2d');const W=cv.width,H=cv.height;
  const g=c.createLinearGradient(0,0,0,H);g.addColorStop(0,'#f6f9ff');g.addColorStop(1,'#d9e4f7');c.fillStyle=g;c.fillRect(0,0,W,H);
  c.fillStyle='rgba(255,255,255,.7)';c.fillRect(0,0,W,86);
  c.fillStyle='#26304d';c.font='800 40px '+TIT;c.textBaseline='middle';c.fillText(name,36,43);
  c.fillStyle='#2fae6b';c.beginPath();c.arc(W-52,43,13,0,7);c.fill();
  c.fillStyle='#e9a23b';rrect(c,W-520,22,430,42,21);c.fill();c.fillStyle='#3a2a05';c.font='600 24px Inter,system-ui,sans-serif';c.fillText('PROVA GRAFICA · non è lavoro reale',W-500,44);
  // pannello laterale
  c.fillStyle='rgba(120,140,190,.18)';c.fillRect(0,86,300,H-86);
  for(let k=0;k<9;k++){c.fillStyle=k===2?'rgba(60,110,230,.55)':'rgba(90,105,150,.35)';rrect(c,28,120+k*58,60+((k*47+idx*31)%150),22,11);c.fill();}
  // area di lavoro: righe che si "scrivono"
  const lines=14,prog=(t*0.6+idx)%1;
  for(let k=0;k<lines;k++){const w=220+((k*173+idx*61)%520);const shown=Math.min(1,Math.max(0,(prog*lines*1.4-k)));
    c.fillStyle=k%5===0?'rgba(60,110,230,.7)':'rgba(70,85,125,.45)';rrect(c,340+(k%4===3?60:0),130+k*40,w*shown,16,8);c.fill();}
  if(Math.floor(t*2)%2===0){c.fillStyle='#26304d';c.fillRect(340,130+Math.min(lines-1,Math.floor(prog*lines*1.4))*40-4,6,24);}
  c.fillStyle='rgba(90,105,150,.3)';rrect(c,340,H-70,W-400,18,9);c.fill();c.fillStyle='rgba(60,110,230,.75)';rrect(c,340,H-70,(W-400)*prog,18,9);c.fill();
}
function frameShape(w,h,r,t){return geoS('fs|'+[w,h,r,t].map(v=>+v.toFixed(5)).join(','),()=>frameShape0(w,h,r,t));}
function frameShape0(w,h,r,t){const sh=new THREE.Shape();const rr=(p,w_,h_,r_)=>{p.moveTo(-w_/2+r_,-h_/2);p.lineTo(w_/2-r_,-h_/2);p.absarc(w_/2-r_,-h_/2+r_,r_,-Math.PI/2,0);p.lineTo(w_/2,h_/2-r_);p.absarc(w_/2-r_,h_/2-r_,r_,0,Math.PI/2);p.lineTo(-w_/2+r_,h_/2);p.absarc(-w_/2+r_,h_/2-r_,r_,Math.PI/2,Math.PI);p.lineTo(-w_/2,-h_/2+r_);p.absarc(-w_/2+r_,-h_/2+r_,r_,Math.PI,Math.PI*1.5);};
  rr(sh,w+0.004,h+0.004,r);const hole=new THREE.Path();rr(hole,w-t,h-t,Math.max(0.002,r-t/2));sh.holes.push(hole);return new THREE.ShapeGeometry(sh,12);}
function makeMonitor(){
  const grp=new THREE.Group();const body=new THREE.Group();grp.add(body);
  const slab=new THREE.Mesh(new RoundedBoxGeometry(DEV_W,DEV_H,0.014,4,0.022),glass({rough:.1,thick:.02,lite:.5}));slab.renderOrder=4;slab.userData.tab=true;body.add(slab);
  const fg=frameShape(DEV_W,DEV_H,0.022,0.012);
  const fa=new THREE.Mesh(fg,glowS(0xcfe3ff,1.2));fa.position.z=0.0085;body.add(fa);const fb=new THREE.Mesh(fg,glowS(0xcfe3ff,1.2));fb.position.z=-0.0085;fb.rotation.y=Math.PI;body.add(fb);
  const cv=document.createElement('canvas');cv.width=SCR_W;cv.height=SCR_H;
  const tex=new THREE.CanvasTexture(cv);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=8;
  const sm=new THREE.MeshBasicMaterial({map:tex,toneMapped:false});
  const pf=new THREE.Mesh(new THREE.PlaneGeometry(DEV_W*0.95,DEV_H*0.93),sm);pf.position.z=0.0092;body.add(pf);
  const pb=new THREE.Mesh(new THREE.PlaneGeometry(DEV_W*0.95,DEV_H*0.93),sm);pb.position.z=-0.0092;pb.rotation.y=Math.PI;body.add(pb); // leggibile anche dal lato di chi guarda
  body.rotation.x=-0.18;
  return {grp,body,slab,cv,tex,real:null,s:0,dock:null,mano:null,ritorno:null};
}
// ---------- FINESTRE SUL PIANO DEL TAVOLO (desktop del computer locale; tocco/mano) ----------
const wins=[];
function winCanvas(title,kind,w,h,reale){
  const cv=document.createElement('canvas');cv.width=1280;cv.height=Math.round(1280*h/w);const c=cv.getContext('2d');const W=cv.width,H=cv.height;
  c.fillStyle=kind==='term'?'#1c2236':'#f2f6ff';c.fillRect(0,0,W,H);
  c.fillStyle=kind==='term'?'#2b3452':'rgba(255,255,255,.85)';c.fillRect(0,0,W,78);
  c.fillStyle=kind==='term'?'#dfe6ff':'#26304d';c.font='800 36px '+TIT;c.textBaseline='middle';c.fillText(title,36,39);
  for(const [k,col] of [[0,'#ff6b6b'],[1,'#ffc04d'],[2,'#4cd28a']]){c.fillStyle=col;c.beginPath();c.arc(W-40-k*40,39,11,0,7);c.fill();}
  if(!reale){c.fillStyle='rgba(233,162,59,1)';rrect(c,W-640,18,330,42,21);c.fill();c.fillStyle='#3a2a05';c.font='600 22px Inter,system-ui,sans-serif';c.fillText('ESEMPIO · non collegato',W-622,40);}
  const bar=(x,y,w_,col)=>{c.fillStyle=col;rrect(c,x,y,w_,16,8);c.fill();};
  if(kind==='mac'){const m=reale||{};c.fillStyle='rgba(60,110,230,.14)';rrect(c,40,110,W-80,H-150,28);c.fill();c.fillStyle='#26304d';c.font='700 '+Math.round(H*.16)+'px Inter,system-ui,sans-serif';c.textAlign='center';c.fillText(title,W/2,H*.5);c.font='500 30px Inter,system-ui,sans-serif';c.fillStyle='rgba(38,48,77,.62)';c.fillText('finestra aperta sul Mac · '+(m.w||'?')+' × '+(m.h||'?'),W/2,H*.5+Math.round(H*.12));c.textAlign='left';}
  else if(kind==='desk'){for(let r=0;r<3;r++)for(let k=0;k<6;k++){c.fillStyle='rgba(60,110,230,.22)';rrect(c,70+k*190,130+r*190,120,120,26);c.fill();bar(70+k*190,264+r*190,120,'rgba(70,85,125,.4)');}}
  else if(kind==='list'){for(let k=0;k<9;k++){c.fillStyle='rgba(60,110,230,.25)';rrect(c,60,120+k*68,40,40,10);c.fill();bar(124,132+k*68,260+((k*97)%380),'rgba(70,85,125,.42)');}}
  else if(kind==='web'){c.fillStyle='rgba(120,140,190,.2)';rrect(c,40,100,W-80,56,28);c.fill();for(let k=0;k<3;k++){c.fillStyle='rgba(60,110,230,.18)';rrect(c,40+k*410,190,380,250,24);c.fill();bar(60+k*410,470,300,'rgba(70,85,125,.4)');bar(60+k*410,500,220,'rgba(70,85,125,.3)');}}
  else {for(let k=0;k<12;k++)bar(40,120+k*50,180+((k*131)%700),k%4===0?'rgba(120,200,255,.7)':'rgba(190,200,230,.4)');}
  const tex=new THREE.CanvasTexture(cv);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=8;return {cv,tex};
}
function makeWindow(o){
  const w=o.w||1.5,h=o.h||0.95,{cv,tex}=winCanvas(o.title,o.kind||'list',w,h,o.reale);
  const g=new THREE.Group();
  const slab=new THREE.Mesh(new RoundedBoxGeometry(w,0.016,h,4,0.007),glass({rough:.1,thick:.02,lite:.5}));slab.renderOrder=4;g.add(slab);
  const fr=new THREE.Mesh(frameShape(w,h,0.03,0.012),glowS(0xcfe3ff,1.2));fr.rotation.x=-Math.PI/2;fr.position.y=0.0095;g.add(fr);
  const sc=new THREE.Mesh(new THREE.PlaneGeometry(w*0.96,h*0.94),new THREE.MeshBasicMaterial({map:tex,toneMapped:false}));sc.rotation.x=-Math.PI/2;sc.position.y=0.0095;g.add(sc);
  const a=o.ang*Math.PI/180,r=o.r;g.position.set(Math.sin(a)*r,TOP+0.012,-Math.cos(a)*r);g.rotation.y=Math.PI-a;
  g.userData={hit:slab,w,h};slab.userData.win=g;
  table.add(g);wins.push({g,cv,tex,real:null,title:o.title,esempio:!o.reale,macId:o.macId||null,asp:w/h});return wins[wins.length-1];
}
// ---- MONOS veri: l'elenco arriva dal guscio (window.__monosElenco) o, sullo stesso indirizzo dell'app, dall'archivio dei MONOS ----
const PRESET11=[['pearl_white','#E6E3EE'],['electric_blue','#0B55F0'],['crimson_red','#E01A2E'],['vermilion','#F2461F'],['golden_yellow','#FFC61A'],['emerald_green','#12A86B'],['vivid_violet','#7B35E6'],['coral_red','#EE2F7E'],['warm_amber','#F58A14'],['onyx_black','#25262E'],['storm_grey','#9497A3']];
function presetDi(hex){const v=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));const ok=/^#[0-9a-fA-F]{6}$/.test(hex);const [r,g,b]=v(ok?hex:'#E6E3EE');let best=PRESET11[0][0],bd=1e18;
  for(const [id,h] of PRESET11){const [pr,pg,pb]=v(h);const d=(r-pr)**2*.3+(g-pg)**2*.59+(b-pb)**2*.11;if(d<bd){bd=d;best=id;}}return best;}
const IDLE_PER={Calmo:'Idle_respiro',Curioso:'Pensiero',Energico:'Ascolto',Meticoloso:'Pensiero',Giocoso:'Idle_respiro'};
const OCCHI_PER={felice:'felice',sorpreso:'sorpresa',curioso:'pensiero',arrabbiato:'concentrato'};
const ANGOLI={1:[0],2:[-22,22],3:[-38,0,38],4:[-48,-16,16,48],5:[-50,-25,0,25,50]};
const MAX_MONOS=10;
// da 6 in su si stringe il passo (≥1 m fra due MONOS a bordo tavolo): l'arco davanti alla camera si allarga fino a ±50°
function angoliPer(n){if(ANGOLI[n])return ANGOLI[n];const passo=Math.min(20,100/Math.max(1,n-1));return Array.from({length:n},(_,i)=>+((i-(n-1)/2)*passo).toFixed(2));}
function elencoVero(){
  let l=window.__monosElenco;if(window.__roster&&window.__roster.monos&&window.__roster.monos.length)l=window.__roster.monos;
  if(!Array.isArray(l)){try{l=JSON.parse(localStorage.getItem('mono.monos.v1')||'[]');}catch(e){l=[];}}
  l=(Array.isArray(l)?l:[]).filter(x=>x&&typeof x.nome==='string'&&x.nome.trim()).slice(0,MAX_MONOS);
  const a=angoliPer(l.length);
  return l.map((x,i)=>({id:x.id||('n-'+x.nome.trim().toLowerCase().replace(/[^a-z0-9]+/g,'-')),name:x.nome.trim().slice(0,24),preset:presetDi(x.tuta),ang:a[i],
    idle:IDLE_PER[x.carattere]||'Idle_respiro',eye:OCCHI_PER[x.occhi]||null,off:i*0.55,work:[],profilo:typeof x.profilo==='string'?x.profilo:undefined}));
}
// ---- Roster (MONOS + bracci creati in Monos): arriva dal Nucleo (/mono/v1/roster, vale l'ultimo per tempo) o dall'archivio locale ----
window.__roster=null;
async function caricaRoster(){
  const N=window.__monosNucleo;if(!N||!N.base)return null;
  try{const ctl=new AbortController();const t=setTimeout(()=>ctl.abort(),2500);
    const r=await fetch(String(N.base).replace(/\/+$/,'')+'/mono/v1/roster',{headers:N.codice?{Authorization:'Bearer '+N.codice}:{},signal:ctl.signal});clearTimeout(t);
    if(!r.ok)return null;const j=await r.json();if(!j||!j.testo)return null;const o=JSON.parse(j.testo);
    if(o&&o.v===1)return {ts:j.ts||0,monos:Array.isArray(o.monos)?o.monos:[],bracci:Array.isArray(o.bracci)?o.bracci:[],progetti:Array.isArray(o.progetti)?o.progetti:null};}catch(e){}
  return null;
}
// elenco dei bracci: null = nessuna informazione (si usano i due di serie); [] = l'utente non ne ha creati → nessun braccio
function bracciVeri(){
  let l=window.__roster&&Array.isArray(window.__roster.bracci)?window.__roster.bracci:window.__bracciElenco;
  if(!Array.isArray(l)){try{const g=localStorage.getItem('mono.bracci.v1');l=g===null?null:JSON.parse(g);}catch(e){l=null;}}
  if(!Array.isArray(l))return null;
  const GESTI=[['Saluto','Indicare','Afferra','Lavoro_scrivendo','Pensiero','Esultanza'],['Indicare','Lavoro_scrivendo','Saluto','Ascolto','Afferra','Esultanza']];
  return l.filter(x=>x&&typeof x.nome==='string'&&x.nome.trim()).slice(0,6).map((x,i)=>({id:x.id||('b-'+i),nome:x.nome.trim().slice(0,24),preset:presetDi(x.tuta),
    phase:i*3.4,dir:i%2?-1:1,gest:GESTI[i%2],t0:2+i*3.5,puo:{sposta:!(x.puo&&x.puo.sposta===false),presenta:!(x.puo&&x.puo.presenta===false)},
    guidatoDa:x.decisore==='guidato'&&x.guidatoDa?x.guidatoDa:undefined}));
}
// progetti veri (creati in Monos): null = nessuna informazione → Project Wall ed espositori restano dichiarati ESEMPIO / PROVA GRAFICA
function progettiVeri(){
  let l=window.__roster&&Array.isArray(window.__roster.progetti)?window.__roster.progetti:null;
  if(!l){try{const g=localStorage.getItem('mono.progetti.v1');l=g===null?null:JSON.parse(g);}catch(e){l=null;}}
  return Array.isArray(l)?l.filter(p=>p&&typeof p.nome==='string'&&p.nome.trim()):null;
}
let _firmaWidget=null;
// pannello WIDGET: la scena portata dalla chat (appiattita e già convalidata là); se il dato non ha la forma giusta il pannello resta vuoto
function applicaWidget(){
  if(!pan||!pan.setWidget)return;
  let sc=null;try{const t=localStorage.getItem(L.chiavePin);if(t){const o=JSON.parse(t);if(o&&o.v===1&&Array.isArray(o.righe)&&typeof o.titolo==='string'&&o.righe.length<=12)sc=o;}}catch(e){sc=null;}
  const f=JSON.stringify(sc);if(f===_firmaWidget)return;_firmaWidget=f;pan.setWidget(sc);window.__widgetApplicato=sc?sc.id:null;
}
let _firmaPiano=null;
// lavagna del piano: passi veri delle missioni attive dei MONOS (stessa sorgente dell'elenco MONOS); senza passi resta vuota e lo dichiara
function applicaPiano(){
  if(!pan||!pan.setPiano)return;
  let l=window.__monosElenco;if(window.__roster&&window.__roster.monos&&window.__roster.monos.length)l=window.__roster.monos;
  if(!Array.isArray(l)){try{l=JSON.parse(localStorage.getItem('mono.monos.v1')||'[]');}catch(e){l=[];}}
  const r=L.lavagna(l),f=JSON.stringify(r);if(f===_firmaPiano)return;_firmaPiano=f;pan.setPiano(r);
  window.__pianoApplicato=r.length;
}
let _firmaProg=null;
function applicaProgetti(){
  const l=progettiVeri();if(l===null||!pan)return;
  const f=JSON.stringify(l);if(f===_firmaProg)return;_firmaProg=f;
  const pv=normalizzaProgetti(l);pan.setProjectWall(L.parete(pv));setGallery(L.vetrina(pv));
  window.__progettiApplicati=(window.__progettiApplicati||0)+1;
}
// firma di ciò che l'Ufficio mostra: se cambia (nuovo MONOS, braccio, colore, permessi) la scena si ricostruisce
function firmaScena(){return JSON.stringify([elencoVero().map(m=>[m.id,m.name,m.preset,m.idle,m.eye]),bracciVeri()]);}
window.__roster_firma=null;
window.__reale=false;
let SPEC=[ // work = finestre di tempo del DEMO (stati simulati, dichiarati); in uso vero decide MONO.setWorking()
  {name:'MONOS 1',preset:'electric_blue',ang:-50,idle:'Idle_respiro',eye:'concentrato',off:0.0,work:[[0.6,1e9]]},
  {name:'MONOS 2',preset:'crimson_red',ang:-25,idle:'Ascolto',eye:'felice',off:0.6,work:[[5.0,1e9]]},
  {name:'MONOS 3',preset:'emerald_green',ang:0,idle:'Pensiero',eye:'pensiero',off:1.1,work:[[3.0,1e9]]},
  {name:'MONOS 4',preset:'vivid_violet',ang:25,idle:'Idle_respiro',eye:'scan',off:0.3,work:[[40,1e9]]},
  {name:'MONOS 5',preset:'golden_yellow',ang:50,idle:'Ascolto',eye:'concentrato',off:1.7,work:[[1.4,1e9]]},
];
let COMP=null;   // bagliore (bloom): SPENTO di base, solo con ?bagliore=1 (Valerio, 6 nov: nell'Ufficio non lo vuole)
let RIM={strength:1.0,power:2.4,whiten:.5},PELLE=null;
// pelle «satin liquid-glass»: stessa ricetta del 2D (public/monos/pelle.json). Se il file manca resta il materiale del GLB.
const _haloTex=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');const r=g.createRadialGradient(64,64,4,64,64,64);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(0.4,'rgba(255,255,255,0.4)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,128,128);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;})();
/** Alone morbido dietro il corpo, nella tinta della tuta (stessa intensità `halo` di pelle.json usata dal 2D). */
function alone(colore){const m=new THREE.SpriteMaterial({map:_haloTex,color:colore.clone().lerp(new THREE.Color(1,1,1),0.2),transparent:true,opacity:Math.min(1,(PELLE?PELLE.halo:0.5)*0.8),depthWrite:false,fog:false});const sp=new THREE.Sprite(m);sp.scale.setScalar(2.4);sp.position.y=0.95;sp.renderOrder=-1;sp.name='alone';return sp;}
function pelle(m){if(!PELLE)return;const P=PELLE;m.roughness=P.roughness;m.clearcoat=P.clearcoat;m.clearcoatRoughness=P.clearcoatRoughness;m.sheen=P.sheen;m.sheenRoughness=P.sheenRoughness;
  m.sheenColor=m.color.clone().lerp(new THREE.Color(1,1,1),P.sheenMix);m.ior=P.ior;m.envMapIntensity=P.env;m.emissive=m.color.clone();m.emissiveIntensity=P.emissive;RIM=P.rim;
  const T=P.trasparenza;   // vetro liquido satinato: si vede attraverso, la luce scivola sulla superficie
  if(T&&TIER==='glass'){const tinta=m.color.clone();m.userData.tinta=tinta;m.color.lerp(new THREE.Color(1,1,1),T.schiarisci||0);   // al centro il vetro è chiaro, ai bordi (rim) prende la tinta piena
    m.transmission=T.quanto;m.thickness=T.spessore;m.attenuationColor=tinta;m.attenuationDistance=T.distanza;m.specularIntensity=T.speculare;
    m.iridescence=T.iridescenza;m.iridescenceIOR=1.3;m.iridescenceThicknessMinimum=120;m.iridescenceThicknessMaximum=360;}else m.transmission=0;}
function patchRim(m){
  const rc=(m.userData.tinta||m.color).clone().lerp(new THREE.Color(1,1,1),RIM.whiten);
  m.onBeforeCompile=(sh)=>{sh.uniforms.rimColor={value:rc};sh.uniforms.rimK={value:new THREE.Vector2(RIM.strength,RIM.power)};
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform vec3 rimColor;uniform vec2 rimK;')
     .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n{float fr=pow(1.0-clamp(dot(normalize(normal),normalize(vViewPosition)),0.0,1.0),rimK.y);totalEmissiveRadiance+=rimColor*fr*rimK.x;}');};
  m.customProgramCacheKey=()=>'rim'+rc.getHexString();m.needsUpdate=true;
}
async function init(){
  window.__roster=await caricaRoster();
  try{PELLE=await (await fetch('../monos/pelle.json')).json();}catch(e){PELLE=null;}
  if(TIER==='glass'&&q.get('bagliore')==='1'){try{
    const [{EffectComposer},{RenderPass},{UnrealBloomPass},{OutputPass}]=await Promise.all([import('three/addons/postprocessing/EffectComposer.js'),import('three/addons/postprocessing/RenderPass.js'),import('three/addons/postprocessing/UnrealBloomPass.js'),import('three/addons/postprocessing/OutputPass.js')]);
    COMP=new EffectComposer(renderer);COMP.setPixelRatio(renderer.getPixelRatio());COMP.setSize(renderer.domElement.clientWidth||W,renderer.domElement.clientHeight||H);
    COMP.addPass(new RenderPass(scene,camera));
    COMP.addPass(new UnrealBloomPass(new THREE.Vector2(W,H),+q.get('bf')||0.35,0.5,+q.get('bs')||1.6));   // forza, raggio, soglia: si illumina solo ciò che emette davvero (occhi, luci, schermi)
    COMP.addPass(new OutputPass());
  }catch(e){COMP=null;console.warn('bagliore non disponibile',e);}}
  const [monosG,armG,shape,an]=await Promise.all([
    loader.loadAsync(TIER==='lite'?'monos_lite.glb':'monos_glass.glb'),loader.loadAsync('arm_anim.glb'),
    fetch('./eyes/eyes_shape.json').then(r=>r.json()),fetch('./eyes/eyes_animations.json').then(r=>r.json())]);
  // bracci robotici (dati, con animazioni IK e colori dei MONOS): alti come un MONOS, girano per tutto l'ufficio
  {const aj=armG.parser.json;const S=1.65/1.7;
   const DI_SERIE=[{preset:'pearl_white',phase:0.0,dir:1,gest:['Saluto','Indicare','Afferra','Lavoro_scrivendo','Pensiero','Esultanza'],t0:2.0},
               {preset:'electric_blue',phase:3.4,dir:-1,gest:['Indicare','Lavoro_scrivendo','Saluto','Ascolto','Afferra','Esultanza'],t0:5.5}];
   const veri=elencoVero().length?bracciVeri():null;   // PROVA GRAFICA (nessun MONOS vero): i due di serie
   const ARMS=veri===null?DI_SERIE:veri;
   for(const A of ARMS){
     const r=SkeletonUtils.clone(armG.scene);r.scale.setScalar(S);
     const mi=aj.materials.findIndex(m=>m.name==='braccio_'+A.preset);
     const mat=(await armG.parser.getDependency('material',mi)).clone();
     r.traverse(o=>{if(o.isMesh){o.castShadow=true;o.frustumCulled=false;o.material=mat;mat.envMapIntensity=1.1;}});
     world.add(r);
     const mixer=new THREE.AnimationMixer(r);const act={};
     for(const c of armG.animations){const a=mixer.clipAction(c);a.clampWhenFinished=false;act[c.name]=a;if(c.name==='Scivola'||c.name==='Riposo'){a.setLoop(THREE.LoopRepeat);}else{a.setLoop(THREE.LoopOnce);}}
     act.Scivola.play();
     const lr=new THREE.Mesh(new THREE.RingGeometry(0.62,0.68,64),glowS(0xbfe0ff,1.3));lr.rotation.x=-Math.PI/2;lr.position.y=0.006;world.add(lr);
     arms.push({root:r,mixer,act,ring:lr,A,id:A.id||('esempio-'+arms.length),cur:'Scivola',busyUntil:0,next:A.t0,k:0});
   }}
  const json=monosG.parser.json;
  const matIndex=(n)=>json.materials.findIndex(m=>m.name===n);
  const R=3.0; // raggio a cui stanno i MONOS
  {const vero=elencoVero();if(vero.length){SPEC=vero;window.__reale=true;}} SPEC.forEach((x,i)=>{if(!x.id)x.id='prova-'+(i+1);}); // senza MONOS veri resta la PROVA GRAFICA
  for(const sp of SPEC){
    const inst=SkeletonUtils.clone(monosG.scene);
    const base=await monosG.parser.getDependency('material',matIndex('body_skin_'+sp.preset));
    const skin=base.clone();if(sp.preset==='pearl_white')skin.color.set('#A4A1AA');pelle(skin);patchRim(skin);
    const visorBase=await monosG.parser.getDependency('material',matIndex('visor_black'));
    const visor=visorBase.clone();
    const eyes=new MonosEyes(shape,an,{width:1024});eyes.autoBlink=!REDUCE;
    const tex=new THREE.CanvasTexture(eyes.canvas);tex.channel=1;tex.flipY=false;tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=8;visor.emissiveMap=tex;visor.emissive=new THREE.Color(1,1,1);visor.emissiveIntensity=1.5;eyes.draw();tex.needsUpdate=true;
    inst.traverse(o=>{if(o.isMesh){o.castShadow=true;o.frustumCulled=false;const n=(o.material.name||'');
      if(n.startsWith('body_skin'))o.material=skin;else if(n==='visor_black')o.material=visor;}});
    const a=sp.ang*Math.PI/180;const x=Math.sin(a)*R*0.62,z=-Math.cos(a)*R*0.62; // arco più stretto, davanti alla camera
    inst.position.set(Math.sin(a)*(R_OUT+0.48),0,-Math.cos(a)*(R_OUT+0.48));
    inst.rotation.y=Math.atan2(-inst.position.x,-inst.position.z);
    const mixer=new THREE.AnimationMixer(inst);
    const acts={idle:mixer.clipAction(monosG.animations.find(c=>c.name===sp.idle)),work:mixer.clipAction(monosG.animations.find(c=>c.name==='Lavoro_scrivendo'))};
    acts.idle.play();acts.idle.time=sp.off;if(sp.eye)setTimeout(()=>eyes.play(sp.eye,{loop:true}),0);
    world.add(inst);
    if(TIER==='glass'&&q.get('alone')==='1')inst.add(alone(skin.color));
    const mon=makeMonitor();world.add(mon.grp);mon.grp.visible=false;
    monosList.push({sp,compito:'',statoVero:undefined,gesto:0,gestoAct:null,clips:monosG.animations,idleEye:sp.eye||null,inst,mixer,eyes,tex,skin,visor,acts,mon,working:false,override:undefined,idx:monosList.length,fwd:new THREE.Vector3(Math.sin(inst.rotation.y),0,Math.cos(inst.rotation.y))});
    mon.slab.userData.mono=monosList[monosList.length-1];
  }
  const ctx={scene,world,renderer,camera,glow,rrect,TOP,table,REDUCE,TIER,q,monosList,arms,loader,RD,K,logoUrl:'./logo/MONOS_logo_bianco_1024.png'};
  amb=buildAmbiente(ctx);pan=buildPannelli(ctx);
  {const l=pan.layout,sp=l.panels.piano,D=Math.PI/180,az=sp.az*D,el=(sp.e0+sp.e1)/2*D;CAMS.piano=[[0,2.0,0],[Math.sin(az)*Math.cos(el)*l.Rp,Math.sin(el)*l.Rp,-Math.cos(az)*Math.cos(el)*l.Rp],52];}
  {const l=pan.layout,sp=l.panels.widget,D=Math.PI/180,az=sp.az*D,el=(sp.e0+sp.e1)/2*D;CAMS.team=(()=>{const sp=pan.layout.panels.team,D=Math.PI/180,az=sp.az*D,el=(sp.e0+sp.e1)/2*D,Rp=pan.layout.Rp;return [[0,2.0,0],[Math.sin(az)*Math.cos(el)*Rp,Math.sin(el)*Rp,-Math.cos(az)*Math.cos(el)*Rp],52];})();CAMS.widget=[[0,2.0,0],[Math.sin(az)*Math.cos(el)*l.Rp,Math.sin(el)*l.Rp,-Math.cos(az)*Math.cos(el)*l.Rp],52];}   // viste sulla lavagna del piano e sul pannello widget
  setTimeout(()=>window.__caricaVault&&window.__caricaVault(),400);
  vita=creaVita({world,get camera(){return camera},monosList,arms,glow,REDUCE,TOP,roamDi:(a)=>roamPos(a,a.tt||0),pan:()=>pan,registra:(id)=>registratore.registra(id)});vita.inizializza();vita.attiva(VITA_ON());
  if(q.get('oggetto')==='prova')pan.setTableObject('prova',{nome:'Oggetto di prova'});
  window.__hud&&window.__hud();seguiNucleo();
  window.__roster_firma=firmaScena();
  applicaProgetti();applicaPiano();applicaWidget();
  window.__ready=true;
  guardaRoster();
}
// quando cambia l'elenco (da questo o da un altro dispositivo) la scena si ricostruisce: ricarica con la stessa pagina
let _rr=0;
function guardaRoster(){
  const controlla=async()=>{
    if(window.__roster_firma===null||_rr)return;
    const nuovo=await caricaRoster();if(nuovo&&(!window.__roster||nuovo.ts!==window.__roster.ts)){const v=window.__roster;window.__roster=nuovo;
      if(firmaScena()!==window.__roster_firma){_rr=1;window.__roster_ricarica=(window.__roster_ricarica||0)+1;if(!window.__senzaRicarica)location.reload();return;}window.__roster=nuovo;applicaProgetti();applicaPiano();applicaWidget();}
  };
  setInterval(controlla,4000);
  window.addEventListener('storage',e=>{if(e.key==='mono.progetti.v1'){applicaProgetti();return;}if(e.key==='mono.monos.v1')applicaPiano();if(e.key===L.chiavePin)applicaWidget();if(e.key==='mono.monos.v1'||e.key==='mono.bracci.v1'){if(firmaScena()!==window.__roster_firma&&!_rr){_rr=1;window.__roster_ricarica=(window.__roster_ricarica||0)+1;if(!window.__senzaRicarica)location.reload();}}});
}
let T=0,amb=null,pan=null,vita=null;
const VITA_ON=()=>!!window.__reale||q.get('vita')==='1';   // la vita vera dei MONOS: solo con MONOS veri (o in prova esplicita ?vita=1)
// posizione di ronda di un braccio: dipende dal suo tempo proprio a.tt (si ferma quando il braccio lascia libera l'area)
function roamPos(a,tt){const t=tt+a.A.phase,d=a.A.dir;const th=d*(t*0.14)+0.4,rad=10.8+2.7*Math.sin(t*0.21)+1.2*Math.sin(t*0.53+1);
  const t2=t+0.05,th2=d*(t2*0.14)+0.4,rad2=10.8+2.7*Math.sin(t2*0.21)+1.2*Math.sin(t2*0.53+1);
  const px=Math.sin(th)*rad,pz=-Math.cos(th)*rad;return {x:px,z:pz,yaw:Math.atan2(Math.sin(th2)*rad2-px,-Math.cos(th2)*rad2-pz)};}
// gesto singolo (una volta sola) per un evento REALE: «ha finito» → Esultanza, «si è bloccato» → No_scuote. Mai per riempire il tempo.
function gestoMonos(m,nome,occhi){
  const c=m.clips&&m.clips.find(x=>x.name===nome);if(!c||REDUCE)return;
  const a=m.mixer.clipAction(c);a.reset();a.setLoop(THREE.LoopOnce,1);a.clampWhenFinished=true;a.play();
  (m.working?m.acts.work:m.acts.idle).crossFadeTo(a,0.3,false);m.gestoAct=a;m.gesto=T+Math.min(c.duration||2,4);
  if(occhi)m.eyes.play(occhi,{loop:true});
}
window.__gesto=(i,n,o)=>gestoMonos(monosList[i],n,o);
function step(dt,leggero){
  T+=dt;
  if(vita)vita.step(dt,T);
  for(const m of monosList){
    const vv=!!(m.v&&m.v.attivo);
    if(vv){m.override=undefined;}   // con la vita attiva lo stato lo decide il Nucleo, non l'orario di prova
    const sched=m.sp.work.some(([a,b])=>T>=a&&T<b); const want=m.override!==undefined?m.override:sched;
    // il gesto di un evento vero finisce da sé; lo interrompe solo un nuovo lavoro. Il passaggio a «libero» aspetta la fine del gesto.
    if(!vv&&m.gesto&&(T>=m.gesto||want)){m.working=want;const cur=want?m.acts.work:m.acts.idle;cur.reset().play();if(m.gestoAct)m.gestoAct.crossFadeTo(cur,0.35,false);m.gesto=0;m.gestoAct=null;m.eyes.stop();if(want)m.eyes.play('concentrato',{loop:true});else if(m.idleEye)m.eyes.play(m.idleEye,{loop:true});}
    if(!vv&&want!==m.working&&!m.gesto){m.working=want;const to=want?m.acts.work:m.acts.idle,from=want?m.acts.idle:m.acts.work;to.reset();to.play();from.crossFadeTo(to,0.5,false);
      if(want)m.eyes.play('concentrato',{loop:true});else{m.eyes.stop();if(m.idleEye)m.eyes.play(m.idleEye,{loop:true});}}
    if(!REDUCE)m.mixer.update(dt);if(!leggero&&m.eyes.update(dt))m.tex.needsUpdate=true;
    // il device esce dal petto solo se lavora; rientra quando smette. Se lo hai in mano o è agganciato a un pannello, resta fuori.
    const k=m.mon;
    const dev=(k.mano||k.dock)?true:vv?!!m.v.deviceMostra:m.working;
    k.s+=((dev?1:0)-k.s>0?1:-1)*Math.min(Math.abs((dev?1:0)-k.s),dt*1.6);
    const e=k.s<=0?0:k.s>=1?1:(()=>{const x=k.s-1;return 1+2.70158*x*x*x+1.70158*x*x;})(); // easeOutBack
    k.grp.visible=k.s>0.01;
    if(k.grp.visible&&!leggero){
      const tiltV=(k.dock||k.mano)?0:-0.18;k.body.rotation.x+=(tiltV-k.body.rotation.x)*Math.min(1,dt*6);
      if(k.mano){   // in mano (mouse, dito o controller): segue il raggio e guarda chi lo tiene
        const q=Math.min(1,dt*14);k.grp.position.lerp(k.mano.pos,q);k.grp.scale.setScalar(k.grp.scale.x+(1-k.grp.scale.x)*q);
        k.grp.lookAt(camera.position.x,k.grp.position.y,camera.position.z);
      }else if(k.dock){   // agganciato al pannello curvo: vola al suo posto e ci resta, dritto, rivolto verso il centro
        const d=k.dock;d.t=Math.min(1,d.t+dt*2.2);const u=d.t*d.t*(3-2*d.t);
        k.grp.position.lerpVectors(d.p0,d.dest,u);k.grp.scale.setScalar(d.s0+(d.sT-d.s0)*u);k.grp.lookAt(0,k.grp.position.y,0);
      }else{
        const f=m.fwd,fl=0.78,fy=1.14+0.012*Math.sin(T*1.3+m.idx);
        k.grp.position.set(m.inst.position.x+f.x*(0.12+(fl-0.12)*e),0.95+(fy-0.95)*e,m.inst.position.z+f.z*(0.12+(fl-0.12)*e));
        k.grp.rotation.y=m.inst.rotation.y+Math.PI;k.grp.scale.setScalar(Math.max(0.02,e));
        if(k.ritorno){   // lasciato fuori da un pannello (o sganciato): torna al petto in volo, senza salti
          const r=k.ritorno;r.t=Math.min(1,r.t+dt*2.4);const u=r.t*r.t*(3-2*r.t),sT=k.grp.scale.x;
          k.grp.position.lerpVectors(r.p0,k.grp.position.clone(),u);k.grp.scale.setScalar(r.s0+(sT-r.s0)*u);if(r.t>=1)k.ritorno=null;}
      }
      if(k.real){k.firma=null;if(T-(k.last||-1)>0.066){k.last=T;k.cv.getContext('2d').drawImage(k.real,0,0,k.cv.width,k.cv.height);k.tex.needsUpdate=true;}}
      else if(T-(k.last||-1)>0.1){k.last=T;
        if(window.__reale){   // schermo vero: è fermo finché non cambia ciò che dichiara → si ridisegna (e si ricarica la texture) solo allora
          const f=m.sp.name+'|'+(m.compito||'')+'|'+(m.sp.profilo||'')+'|'+m.working+'|'+(m.statoEtichetta||'')+'|'+!!k.dock;
          if(f!==k.firma){k.firma=f;realScreen(k.cv,m.sp.name,m.compito,m.sp.profilo,{lavora:m.working,stato:m.statoEtichetta,controllo:L.controlloDi(m.compito),agganciato:!!k.dock});k.tex.needsUpdate=true;}
        }else{demoScreen(k.cv,m.sp.name,T,m.idx);k.tex.needsUpdate=true;}}}
  }
  for(const a of arms){
    const vitaAttiva=!!(vita&&vita.stato.attiva);
    const libero=!(a.task||a.rientro);
    const fermo=!!(a.ferma||a.fermoBolla);   // tenuto fermo da chi lo ha cliccato (mentre la bolla è aperta o finché non lo riprende)
    if(libero){
      if(!(vitaAttiva&&a.pausa)&&!fermo&&!a.manuale)a.tt=(a.tt||0)+dt;        // «libera area»: con un MONOS vicino il braccio si ferma
      const r=roamPos(a,a.tt);
      a.root.position.set(r.x,0,r.z);a.root.rotation.y=r.yaw+(window.ARM_OFF||0);a.ring.position.set(r.x,0.006,r.z);
      // regia dei gesti d'ambiente: solo nella prova grafica. Con MONOS veri un braccio si muove perché deve fare qualcosa.
      if(!vitaAttiva&&!fermo&&!a.manuale){
        if(T>=a.next&&a.cur==='Scivola'){const g=a.A.gest[a.k++%a.A.gest.length];const ac=a.act[g];ac.reset();ac.play();a.act.Scivola.crossFadeTo(ac,0.45,false);a.cur=g;a.busyUntil=T+ac.getClip().duration-0.45;}
        else if(a.cur!=='Scivola'&&a.cur!=='Riposo'&&T>=a.busyUntil){const ac=a.act[a.cur];const sc=a.act.Scivola;sc.reset();sc.play();ac.crossFadeTo(sc,0.45,false);a.cur='Scivola';a.next=T+4+((a.k*3)%4);}
      }
      // gesto su richiesta (bolla del braccio): finito, torna a pattugliare o a riposo
      if(a.manuale&&T>=a.busyUntil){a.manuale=false;aPosa(a,fermo?'Riposo':'Scivola');}
      // fermo ⇒ Riposo; di nuovo libero ⇒ Scivola (anche a fine di un gesto d'ambiente cominciato prima del fermo)
      else if(!a.manuale&&(a.cur==='Scivola'||a.cur==='Riposo'||T>=a.busyUntil)){const v=fermo?'Riposo':'Scivola';if(a.cur!==v)aPosa(a,v);}
    }else if(a.cur==='Riposo'){a.manuale=false;aPosa(a,'Scivola');}   // un compito del motore ha la precedenza sul fermo
    if(!REDUCE)a.mixer.update(dt);
  }
  if(vita)vita.dopoMixer(dt);
  if(leggero)return;   // prove: niente galleria, ambiente e pannelli
  galleryStep(dt);
  if(amb)amb.step(dt,T);if(pan)pan.step(dt,T);
}
// pose del braccio: una sola azione di base alla volta (Scivola = pattuglia, Riposo = fermo)
function aPosa(a,nome){const n=a.act[nome];if(!n)return;n.reset();n.play();const da=a.act[a.cur];if(da&&da!==n)da.crossFadeTo(n,0.45,false);a.cur=nome;}
/** Gesto su richiesta dalla bolla del braccio: solo se è libero (un compito del motore ha la precedenza). */
function gestoManuale(a,nome){
  if(a.task||a.rientro||!a.act[nome]||nome==='Scivola'||nome==='Riposo')return false;
  const ac=a.act[nome];ac.reset();ac.play();const da=a.act[a.cur];if(da&&da!==ac)da.crossFadeTo(ac,0.3,false);
  a.cur=nome;a.manuale=true;a.busyUntil=T+Math.max(0.8,ac.getClip().duration-0.3);return true;}
/** Ciò che la bolla del braccio mostra: sono dati veri dell'Ufficio, non dell'app. */
function statoBraccio(a){const A=a.A;
  const hex=(PRESET11.find(p=>p[0]===A.preset)||[0,'#E6E3EE'])[1];
  const servito=A.guidatoDa?(elencoVero().find(m=>m.id===A.guidatoDa)||{}).name:undefined;
  const libero=!(a.task||a.rientro);
  return {id:a.id,nome:A.nome||('Braccio '+(arms.indexOf(a)+1)),colore:hex,
    fase:a.task?a.task.fase:a.rientro?'rientro':(a.ferma||a.fermoBolla)?'ferma':a.pausa?'pausa':'ronda',
    gesto:libero&&a.cur!=='Scivola'&&a.cur!=='Riposo'?a.cur:null,ferma:!!a.ferma,occupato:!libero,
    puo:A.puo||{sposta:true,presenta:true},decisore:A.guidatoDa?'guidato':'motore',servito,esempio:!A.id};}
// stato dei due modi di visita (devono esistere prima del primo disegno): camminata in prima persona e realtà virtuale (Quest 3)
const walk={on:false,x:0,z:9.5,yaw:0,pitch:0,tasti:new Set(),salvata:null};
const xr={supp:false,on:false,rig:null,ctrl:[],sel:[null,null],giro:false,card:null,salvata:null};
const camera=new THREE.PerspectiveCamera(+q.get('fov')||40,W/H,0.05,120);
const CAMS={monos:[[-0.9,1.55,-1.6],[-1.5,1.15,-4.7],26],hero:[[0,4.6,10.5],[0,1.1,-3.6],44],close:[[4.0,2.7,3.4],[0,1.0,-4.2],40],top:[[0.001,40,4],[0,0,0],46],low:[[-5.5,1.7,5.5],[0,1.0,-3],44],wide:[[0,7.5,17],[0,4,-8],58],
  galleria:[[-3,2.2,7],[-17,3.0,-4],62],galleria2:[[4,2.2,0],[-15.5,3.0,-11],58],vetrina:[[-8,1.8,-1],[-16.2,2.4,-6.5],55],
  ufficio:[[0,2.6,11],[0,8.5,-20],72],pannelli:[[0,2.0,8],[0,9,-19],68],cupola:[[0,1.6,4.5],[0,17,-3],78],vault:[[6,2.2,-7],[18.2,4.2,2.2],62],filtri:[[-3,2.0,6],[-10.7,2.8,13.1],60],tavolo:[[2.6,2.4,3.4],[0,1.6,0],45]};
window.cam=(n)=>{const [p,t,f]=CAMS[n];camera.fov=f;camera.updateProjectionMatrix();camera.position.set(...p);camera.lookAt(...t);if(ctl){ctl.target.set(...t);ctl.update();}};
let ctl=null;
if(FULL){ctl=new OrbitControls(camera,renderer.domElement);ctl.enableDamping=true;ctl.maxPolarAngle=Math.PI*0.49;ctl.minDistance=2;ctl.maxDistance=40;}
window.cam(q.get('cam')||'hero');
window.armPos=(i=0)=>arms[i]?arms[i].root.position.toArray():[0,0,0];
// ---- Nucleo di Mono: l'Ufficio legge SOLO gli stati dichiarati (agente.stato) dei MONOS veri e muove ciò che è davvero in corso ----
function seguiNucleo(){
  const N=window.__monosNucleo;if(!window.__reale){return;}
  if(!N||!N.base){window.__nucleoOk=false;window.__hud&&window.__hud();return;}
  const base=String(N.base).replace(/\/+$/,'')+'/mono/v1/eventi',h=N.codice?{Authorization:'Bearer '+N.codice}:{};
  let cur=0;const stati={},visti=new Set();
  let inGiro=false;   // un giro alla volta: se il Nucleo è lento le richieste non si accavallano
  let lunga=false;    // il primo giro è breve (lo stato del collegamento si sa subito); poi, se il Nucleo risponde ad `attendi` (attesa lunga: la richiesta resta aperta finché c'è un evento)? Uno vecchio no: giri a tempo
  async function giro(){if(inGiro)return;inGiro=true;try{await unGiro();}finally{inGiro=false;}}
  async function unGiro(){
    let ok=false;const nuovi=[];
    try{for(let i=0;i<20;i++){const att=lunga&&i===0,ac=new AbortController(),tm=setTimeout(()=>ac.abort(),att?35000:8000);let r;try{r=await fetch(base+'?dopo='+cur+'&tipi=agente.stato,agente.strumento,agente.passa'+(att?'&attendi=25':''),{headers:h,signal:ac.signal});}finally{clearTimeout(tm);}if(!r.ok)throw new Error('http');const j=await r.json();if(i===0)lunga=j.lunga===true;
      if(typeof j.totale==='number'&&j.totale<cur){cur=0;for(const k in stati)delete stati[k];visti.clear();continue;}
      nuovi.push(...L.ripiega(j.eventi||[],stati,visti,Date.now()));   // stati dichiarati + strumenti/passaggi NUOVI (≤15 s)
      if(typeof j.ultimo==='number')cur=j.ultimo;if(!j.ancora)break;}ok=true;}catch(e){ok=false;}
    if(window.__nucleoOk!==ok){window.__nucleoOk=ok;window.__hud&&window.__hud();pan&&pan.drawTeam&&pan.drawTeam();}
    if(ok&&vita){const cambio=vita.applicaStati(stati,Date.now());vita.suNuovi(nuovi);if(cambio&&pan&&pan.drawTeam)pan.drawTeam();}
  }
  // Con l'attesa lunga un giro dura finché succede qualcosa (o 25 s): subito il successivo. Senza (Nucleo vecchio) o in caso di errore ogni 1,5 s.
  (async function ciclo(){for(;;){const t0=Date.now();await giro();await new Promise(r=>setTimeout(r,(!lunga||!window.__nucleoOk||Date.now()-t0<500)?1500:0));}})();
}
// prova senza Nucleo (?vita=1): si danno gli eventi a mano, con la stessa strada dei veri
const PROVA={stati:{},visti:new Set()};
window.__vitaFeed=(eventi)=>{if(!vita)return;const ora=Date.now();const nuovi=L.ripiega(eventi||[],PROVA.stati,PROVA.visti,ora);const c=vita.applicaStati(PROVA.stati,ora);vita.suNuovi(nuovi);if(c&&pan&&pan.drawTeam)pan.drawTeam();};
// ---- API per il collegamento vero (nessun dato inventato: senza chiamate l'ufficio resta in PROVA GRAFICA) ----
window.MONO={demo:true,
  setWorking:(i,b)=>{monosList[i].override=b;window.MONO.demo=false;},
  setScreen:(i,src)=>{monosList[i].mon.real=src;},          // canvas / video / immagine con lo schermo reale
  addWindow:(o)=>{const w=makeWindow(o);if(o.source)w.real=o.source;return wins.indexOf(w);},
  setWindowSource:(i,src)=>{wins[i].real=src;},
  setDesktopWindows:(info)=>setDesktopWindows(info),          // dal guscio Mac: le finestre VERE aperte sul desktop diventano schermi sul tavolo {schermo:{w,h},finestre:[{id,app,l,t,r,b}]}
  moveWindow:(i,x,z)=>placeWin(wins[i].g,x,z),
  setGallery:(items)=>setGallery(items),                    // elenco dei progetti FINITI dalla Project Wall: {nome,categoria,versione,consegnato,origine,modello|anteprima}
  setTableObject:(src,o)=>pan&&pan.setTableObject(src,o),    // 'prova' | url GLB | Object3D | null: l'oggetto compare sopra il tavolo (e nel pannello Studio) solo mentre ci si lavora
  setExplode:(v)=>{if(!pan)return;if(vita&&vita.stato.attiva&&v>0.01&&!window.__esploso){window.__esploso=true;vita.accompagna(()=>pan.setExplode(v));}else{if(v<=0.01)window.__esploso=false;pan.setExplode(v);}},   // 0..1: esploso dell'oggetto; un braccio lo indica mentre si apre
  muoviPezzo:(da,a,nome)=>vita?vita.sposta({da,a,nome}):false,   // un braccio sposta un pezzo virtuale da un punto del tavolo a un altro {x,z}
  setProjectWall:(rows)=>pan&&pan.setProjectWall(rows),      // [{nome, stato:'Da fare|Assegnato|In esecuzione|In verifica|Completato'}] dalla Project Wall
  vaultActivate:(i,sec)=>pan&&pan.vaultActivate(i,sec),       // accende la tessera i del Tool Vault quando un MONOS usa davvero lo strumento
  setMark:(img)=>amb&&amb.setMark(img),                       // marchio per la Sfera (file ufficiale)
  setGalleryFilter:(k)=>{gal.filter=k;applyFilter();},
  onOpenProject:null,                                        // callback(item) quando si tocca un espositore
  pointer:(ray,phase)=>handlePointer(ray,phase),             // aggancio per il tracciamento della mano (da collegare)
};
window.camXYZ=(x,y,z,tx,ty,tz)=>{camera.position.set(x,y,z);camera.lookAt(tx,ty,tz);};
window.setT=(t)=>{ // deterministico per le prove
  const dt=1/30;const n=Math.round(t*30);for(const m of monosList){m.mixer.setTime(m.sp.off);}T=0;for(const a of arms){a.tt=0;a.cur='Scivola';a.k=0;a.next=a.A.t0;a.mixer.stopAllAction();a.act.Scivola.reset().play();}for(let i=0;i<n;i++)step(dt);};
window.avanza=(sec)=>{const n=Math.round(sec*30);for(let i=0;i<n;i++)step(1/30,true);};   // per le prove: avanza il tempo senza azzerarlo
window.shot=()=>{if(pan)pan.renderBoth(T);COMP?COMP.render():renderer.render(scene,camera);return renderer.domElement.toDataURL('image/png');};
window.info=()=>({progetti:{applicati:window.__progettiApplicati||0,parete:pan&&pan.rows||null,galleria:gal.niches.map(n=>n.item?n.item.nome:null)},bracci:arms.map(a=>({id:a.A.id||null,nome:a.A.nome||null,preset:a.A.preset,puo:a.A.puo||null,guidatoDa:a.A.guidatoDa||null})),ricariche:window.__roster_ricarica||0,vita:vita?vita.info():null,calls:renderer.info.render.calls,tris:renderer.info.render.triangles,tex:renderer.info.memory.textures,tier:TIER,reale:window.__reale,nucleo:window.__nucleoOk,monos:monosList.map(m=>({id:m.sp.id,nome:m.sp.name,profilo:m.sp.profilo||null,preset:m.sp.preset,lavora:m.working,stato:m.statoVero,gesto:!!m.gesto||!!(m.v&&m.v.una),compito:m.compito}))});
window.THREE=THREE;window.__scene=scene;window.__renderer=renderer;window.__camera=camera;
if(FULL){addEventListener('resize',()=>{renderer.setSize(innerWidth,innerHeight);if(COMP)COMP.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();});
  window.__hud=()=>{const base=!window.__reale?'stati dei MONOS: PROVA GRAFICA (simulati)':window.__nucleoOk===true?'MONOS veri · stato dal Nucleo di Mono':'MONOS veri · stato non collegato (nessun Nucleo raggiungibile)';
    const modo=xr.on?'VR · levetta sinistra: cammina · destra: ruota · grilletto: seleziona e trascina · punta un MONOS per la sua card':walk.on?'WASD o frecce: cammina · Maiusc: corri · trascina per guardarti attorno · Esc: esci':'trascina lo sfondo per girare · trascina una finestra sul tavolo · prendi un tablet e rilascialo su un pannello';
    document.getElementById('hud').textContent=(window.__hint?window.__hint+' · ':'')+modo+' · '+base;};window.__hud();
  // risoluzione adattiva: se il fotogramma resta lento si scende di un gradino (mai sotto 0,75), se torna veloce si risale. Solo a schermo intero e fuori dal visore.
  const PR_MAX=renderer.getPixelRatio(),PR_MIN=Math.min(PR_MAX,0.75);let ema=16,nF=0,tPrec=performance.now();window.__prAdattivo=()=>renderer.getPixelRatio();window.__adattaInfo=()=>({ema:+ema.toFixed(1),nF});
  const adatta=(ms)=>{ema=ema*.9+ms*.1;if(++nF<(+q.get("na")||45))return;nF=0;const pr=renderer.getPixelRatio();let np=pr;if(ema>26&&pr>PR_MIN)np=Math.max(PR_MIN,pr-.25);else if(ema<13&&pr<PR_MAX)np=Math.min(PR_MAX,pr+.25);
    if(np!==pr){renderer.setPixelRatio(np);renderer.setSize(innerWidth,innerHeight);if(COMP){COMP.setPixelRatio(np);COMP.setSize(innerWidth,innerHeight);}ema=16;}};
  renderer.setAnimationLoop(()=>{const t0=performance.now();if(!xr.on&&!REDUCE_ADATTA){const ms=t0-tPrec;if(ms<2000)adatta(ms);}tPrec=t0;const dt=Math.min(clock.getDelta(),0.05);walkStep(dt);xrStep(dt);step(dt);if(ctl&&!walk.on&&!xr.on)ctl.update();
    if(pan){const e=renderer.xr.enabled;renderer.xr.enabled=false;pan.renderViewports(T);renderer.xr.enabled=e;}   // le viste 3D dei pannelli non devono usare la camera del visore
    COMP&&!xr.on?COMP.render():renderer.render(scene,camera);registratore.fotogramma();});}

const WINDEFS=[{title:'Desktop locale',kind:'desk',ang:180,r:3.0,w:2.1,h:1.3},{title:'Cartella progetto',kind:'list',ang:143,r:3.35,w:1.5,h:1.0},
  {title:'Browser',kind:'web',ang:-143,r:3.35,w:1.7,h:1.05},{title:'Terminale',kind:'term',ang:108,r:3.5,w:1.3,h:0.8},{title:'Documento',kind:'list',ang:-108,r:3.5,w:1.3,h:0.9}];

// ---------- DESKTOP VERO: una finestra aperta sul Mac = uno schermo sul tavolo (stessa app, stesse proporzioni, stessa posizione a sinistra/destra) ----------
// Senza questo dato (browser, telefono) restano gli schermi di ESEMPIO dichiarati; con il guscio Mac gli esempi spariscono.
const MAXMAC=7;
// una finestra che esce dal tavolo libera tutto ciò che occupa sulla scheda video: geometrie, materiali e la texture del suo schermo
function togliFinestra(w){table.remove(w.g);w.g.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){if(o.material.map)o.material.map.dispose();o.material.dispose();}});}
function setDesktopWindows(info){
  if(!info||!Array.isArray(info.finestre))return;
  const SW=(info.schermo&&info.schermo.w)||1440,SH=(info.schermo&&info.schermo.h)||900;
  // via gli schermi di esempio, una volta sola
  for(let i=wins.length-1;i>=0;i--){const w=wins[i];if(w.esempio){togliFinestra(w);wins.splice(i,1);}}
  window.__desktopVero=true;
  const viste=new Set();   // un tratto del bordo per finestra: sul tavolo ogni finestra compare una volta sola, con le sue misure vere
  const lista=info.finestre.filter(f=>f&&f.r-f.l>=120&&f.b-f.t>=60).filter(f=>{const n=String(f.id).split('_')[0];if(viste.has(n))return false;viste.add(n);return true;}).slice(0,MAXMAC);
  // stessa firma = stesse finestre con le stesse proporzioni: non si tocca nulla (chi ha trascinato uno schermo lo ritrova dov'è)
  const veroAsp=(f)=>(f.larg&&f.alt)?f.larg/f.alt:(f.r-f.l)/(f.b-f.t);
  const firma=lista.map(f=>String(f.id).split('_')[0]+':'+(f.app||'')+':'+Math.round(veroAsp(f)*5)).join('|');
  if(firma===setDesktopWindows.firma)return;
  setDesktopWindows.firma=firma;
  for(let i=wins.length-1;i>=0;i--){const w=wins[i];if(w.macId){togliFinestra(w);wins.splice(i,1);}}
  // da sinistra a destra come sullo schermo del Mac, distribuite attorno al tavolo senza sovrapporsi
  const ord=lista.map(f=>({f,cx:((f.l+f.r)/2)/SW})).sort((a,b)=>a.cx-b.cx);
  const n=ord.length,span=n<2?0:Math.min(96,26*(n-1)+8);
  ord.forEach(({f},k)=>{
    const fw=f.larg||(f.r-f.l),fh=f.alt||(f.b-f.t),asp=Math.max(0.6,Math.min(2.4,fw/fh)),app=(f.app||'Finestra').slice(0,22);
    const h=Math.min(1.2,Math.max(0.75,1.4/Math.sqrt(asp))),w=h*asp;
    const d=n<2?0:(0.5-k/(n-1))*span;                  // gradi attorno al tavolo: positivo = a sinistra di chi guarda
    makeWindow({title:app,kind:'mac',w,h,ang:180+d,r:3.05,reale:{w:Math.round(fw),h:Math.round(fh)},macId:String(f.id).split('_')[0]});
  });
}
window.__monosFinestreMac=(info)=>setDesktopWindows(info);
// Miniatura viva dal guscio Mac: l'immagine vera della finestra dentro lo schermo del tavolo. Senza il permesso «Registrazione schermo»
// resta la scheda con il nome dell'app e lo dice (non si finge di vedere dentro).
window.__monosMiniatura=(id,data,permesso)=>{
  const w=wins.find(x=>x.macId&&x.macId===String(id).split('_')[0]);if(!w)return;
  const c=w.cv.getContext('2d'),W=w.cv.width,H=w.cv.height;
  if(!data){if(permesso===false&&!w.nota){w.nota=true;c.fillStyle='rgba(233,162,59,1)';rrect(c,40,H-96,W-80,60,30);c.fill();c.fillStyle='#3a2a05';c.font='700 28px Inter,system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText('Serve «Registrazione schermo» per vedere dentro la finestra',W/2,H-66);w.tex.needsUpdate=true;}return;}
  const im=new Image();im.onload=()=>{
    const bar=78;c.fillStyle='#e9eef9';c.fillRect(0,0,W,H);
    const k=Math.min(W/im.width,(H-bar)/im.height),iw=im.width*k,ih=im.height*k;
    c.drawImage(im,(W-iw)/2,bar+((H-bar)-ih)/2,iw,ih);
    c.fillStyle='rgba(255,255,255,.88)';c.fillRect(0,0,W,bar);
    c.fillStyle='#26304d';c.font='800 36px '+TIT;c.textAlign='left';c.textBaseline='middle';c.fillText(w.title,36,bar/2);
    c.fillStyle='rgba(76,210,138,1)';c.beginPath();c.arc(W-40,bar/2,11,0,7);c.fill();   // verde = specchio vivo
    w.tex.needsUpdate=true;w.vivo=true;};
  im.src=data;};
// ---- Tool Vault: catalogo unico (strumenti.json) + skill, server MCP e plugin letti dall'app Mac (sola lettura, solo nomi e descrizioni) ----
async function caricaVault(){
  if(!pan||!pan.vaultDati)return;
  try{const r=await fetch(new URL('strumenti.json',location.href).href,{cache:'no-cache'});if(r.ok){const j=await r.json();if(j&&Array.isArray(j.strumenti))pan.vaultDati(j.strumenti,null);}}catch(e){}
  const N=window.__monosNucleo;if(!N||!N.base)return;
  const live=[];
  for(const fw of ['claude-code','hermes','openclaw']){
    try{const ctl=new AbortController();const t=setTimeout(()=>ctl.abort(),4000);
      const r=await fetch(String(N.base).replace(/\/+$/,'')+'/mono/v1/capacita?framework='+fw,{headers:N.codice?{Authorization:'Bearer '+N.codice}:{},signal:ctl.signal});clearTimeout(t);
      if(r.ok){const j=await r.json();if(j&&Array.isArray(j.voci))for(const v of j.voci.slice(0,600))if(v&&typeof v.nome==='string'&&typeof v.tipo==='string')live.push({tipo:v.tipo,nome:v.nome.slice(0,80),descrizione:typeof v.descrizione==='string'?v.descrizione.slice(0,200):'',origine:typeof v.origine==='string'?v.origine:'utente'});}}catch(e){}}
  if(live.length)pan.vaultDati(null,live);
}
window.__caricaVault=caricaVault;
// Cognitive Core (sull'SSD AMBRO): lo stato arriva dal guscio Mac, che lo LEGGE soltanto; qui si mostra sulla Team Map
window.__monosCore=(info)=>{if(pan&&pan.setCore)pan.setCore(info);};
window.vaultStato=()=>pan&&pan.vaultStato?pan.vaultStato():null;
// Tocco (senza trascinare) su uno schermo-finestra: l'app vera passa davanti. Solo nel guscio Mac; altrove non fa nulla e lo dice.
function toccaFinestraMac(w){
  const id=w&&w.macId;if(!id)return false;
  try{const h=(window.webkit||(window.top&&window.top.webkit)||{}).messageHandlers;
    if(h&&h.monosUfficio){h.monosUfficio.postMessage({t:'finestra',op:'porta-avanti',id});suggerimento('Porto avanti '+w.title+' sul Mac');setTimeout(()=>suggerimento(null),1800);return true;}}catch(e){}
  suggerimento('Portare avanti la finestra vera funziona solo nell\'app Monos per Mac');setTimeout(()=>suggerimento(null),2400);return false;}
for(const d of WINDEFS)makeWindow(d);
// ---------- PROJECT GALLERY: parete curva di espositori di vetro per i progetti FINITI ----------
// Regola: gli espositori si popolano solo dalla Project Wall (MONO.setGallery). Senza chiamate: PROVA GRAFICA dichiarata, mai nomi inventati.
const GAL={R:12.6,H:5.4,n:7,W:1.9,D:1.5,CH:3.55,pitch:2.15/12.6,pitchDeg:2.15/12.6*180/Math.PI,c0:146};   // la galleria sta nell'arco libero dietro chi entra (angoli 146°→205°), non davanti agli schermi: schermi da −136° a +97°
const galG=new THREE.Group();galG.scale.setScalar(K);world.add(galG); // la galleria cresce con la pianta
const gal={niches:[],filter:'Tutti',sel:-1,demo:true,panel:null,status:''};
const CATS=['Tutti','Hardware','Software','Design','Ricerca'];
// liquid glass satinato morbido: lo stesso materiale per capsule dei progetti e armadio dei tool
let _sat=null;const pearlM=()=>_sat||(_sat=new THREE.MeshPhysicalMaterial({color:0xf3f6ff,roughness:.46,metalness:0,transmission:.9,thickness:.6,ior:1.4,attenuationColor:new THREE.Color(0xdde8ff),attenuationDistance:1.6,clearcoat:.55,clearcoatRoughness:.35,emissive:new THREE.Color(0xe3ecff),emissiveIntensity:.24,envMapIntensity:1.15,specularIntensity:.8}));
const WARM=0xffc58a;
// Linee LED: giallo caldo SEMPRE uguale (capsule dei progetti, Tool Vault). Il bagliore (bloom) resta spento, quindi l'alone è finto:
// due strati additivi più larghi e molto tenui attorno a un nucleo pieno. Costante di proposito: nessuna pulsazione, nessun cambio di tinta.
const LED=0xffb81c;
const _led=new THREE.MeshBasicMaterial({color:new THREE.Color(LED).multiplyScalar(1.2),toneMapped:false});const ledM=()=>_led;
const _halo=new Map();const haloM=(op)=>{let m=_halo.get(op);if(!m){m=haloM0(op);_halo.set(op,m);}return m;};
const haloM0=(op)=>new THREE.MeshBasicMaterial({color:LED,transparent:true,opacity:op,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false,side:THREE.DoubleSide});
function ledFrame(w,h,r,t,x,y,z,rotX){const g=new THREE.Group();const c=new THREE.Mesh(frameShape(w,h,r,t),ledM());c.renderOrder=7;g.add(c);
  for(const [k,op] of [[2.8,.2],[5.5,.08]]){const m=new THREE.Mesh(frameShape(w,h,r,t*k),haloM(op));m.position.z=-0.002;m.renderOrder=3;g.add(m);}
  g.position.set(x,y,z);if(rotX)g.rotation.x=rotX;return g;}
function ledBar(w,h,d,x,y,z){const g=new THREE.Group();const c=new THREE.Mesh(rbg(w,h,d,2,Math.min(w,d)*.4),ledM());c.renderOrder=7;g.add(c);
  for(const [k,op] of [[3,.18],[6,.07]]){const m=new THREE.Mesh(rbg(w*k,h,d*k,2,Math.min(w,d)*k*.4),haloM(op));m.renderOrder=3;g.add(m);}
  g.position.set(x,y,z);return g;}
const glassBoxM=(op=.13)=>new THREE.MeshPhysicalMaterial({color:0xeaf3ff,roughness:.04,transparent:true,opacity:op,envMapIntensity:2.0,clearcoat:1,clearcoatRoughness:.04,emissive:0xcfe2ff,emissiveIntensity:.18,depthWrite:false});
const polar=(aDeg,r)=>{const a=aDeg*Math.PI/180;return [Math.sin(a)*r,-Math.cos(a)*r];};
// viste sulla galleria: calcolate dall'arco vero, così restano giuste se l'arco si sposta
{const A=GAL.c0+GAL.pitchDeg*(GAL.n-1)/2,P=(a,r,y)=>{const [x,z]=polar(a,r*K);return [x,y,z];};
  CAMS.galleria=[P(A,4.5,2.2),P(A,GAL.R,3.0),62];
  CAMS.galleria2=[P(A+30,5,2.2),P(A-4,GAL.R,3.0),58];
  CAMS.vetrina=[P(GAL.c0+GAL.pitchDeg*4+14,6,1.8),P(GAL.c0+GAL.pitchDeg*3,GAL.R,2.4),55];
  CAMS.filtri=[P(GAL.c0-GAL.pitchDeg*.5-9.5+24,6,2.0),P(GAL.c0-GAL.pitchDeg*.5-9.5,GAL.R-.5,2.8),60];}
function mkPlate(w,h,pw,ph){const cv=document.createElement('canvas');cv.width=pw;cv.height=ph;const tex=new THREE.CanvasTexture(cv);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=8;
  const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,toneMapped:false}));m.renderOrder=6;return {m,cv,tex};}
function fitText(c,t,maxW,size,weight='700'){t=String(t);let s=size;c.font=`${weight} ${s}px Inter,system-ui,sans-serif`;while(c.measureText(t).width>maxW&&s>26){s-=2;c.font=`${weight} ${s}px Inter,system-ui,sans-serif`;}
  while(c.measureText(t).width>maxW&&t.length>1)t=t.slice(0,-1);   // ancora troppo largo al corpo minimo: «…», mai testo fuori dal riquadro
  return t.length<String(arguments[1]).length?t.trimEnd()+'…':t;}
function drawLabel(n){const it=n.item;const c=n.label.cv.getContext('2d'),W=n.label.cv.width,H=n.label.cv.height;c.clearRect(0,0,W,H);
  c.fillStyle=it?'rgba(34,40,58,.86)':'rgba(70,78,100,.55)';rrect(c,6,6,W-12,H-12,46);c.fill();c.strokeStyle='rgba(255,255,255,.35)';c.lineWidth=3;rrect(c,6,6,W-12,H-12,46);c.stroke();
  c.textBaseline='middle';c.fillStyle='#f4f7ff';
  if(it){const nm=fitText(c,it.nome,W-80,56);c.fillText(nm,40,H*0.40);c.font='500 30px Inter,system-ui,sans-serif';c.fillStyle='rgba(220,230,255,.8)';c.fillText(fitText(c,it.categoria+(it.versione?' · v'+it.versione:''),W-80,30,'500'),40,H*0.74);}
  else{c.font='600 34px Inter,system-ui,sans-serif';c.fillStyle='rgba(235,240,255,.85)';c.fillText('Libero',40,H*0.5);}
  n.label.tex.needsUpdate=true;}
function drawInfo(n){const it=n.item;const c=n.info.cv.getContext('2d'),W=n.info.cv.width,H=n.info.cv.height;c.clearRect(0,0,W,H);
  c.fillStyle='rgba(236,241,252,.9)';rrect(c,4,4,W-8,H-8,30);c.fill();c.textBaseline='middle';
  if(!it){c.fillStyle='#4b5578';c.font='600 30px Inter,system-ui,sans-serif';c.fillText('Nessun progetto consegnato',28,H*0.36);c.font='500 24px Inter,system-ui,sans-serif';c.fillStyle='#6b7599';c.fillText('Si riempie dalla Project Wall',28,H*0.68);}
  else if(it.demo){c.fillStyle='#e9a23b';rrect(c,24,24,H*0+300,44,22);c.fill();c.fillStyle='#3a2a05';c.font='700 24px Inter,system-ui,sans-serif';c.fillText('PROVA GRAFICA',44,46);
    c.fillStyle='#4b5578';c.font='500 24px Inter,system-ui,sans-serif';c.fillText('Non è un progetto reale',28,H*0.74);}
  else{c.fillStyle='#26304d';c.font='700 28px Inter,system-ui,sans-serif';c.fillText('v'+(it.versione||'—')+(it.consegnato?' · '+it.consegnato:''),28,H*0.34);c.font='500 22px Inter,system-ui,sans-serif';c.fillStyle='#5a6485';c.fillText('origine: '+(it.origine||'non indicata'),28,H*0.68);}
  n.info.tex.needsUpdate=true;}
// ---- oggetti di prova (generici, dichiarati PROVA GRAFICA) ----
function demoObj(kind,i){const g=new THREE.Group();const pm=()=>new THREE.MeshPhysicalMaterial({color:0xf1f0fa,roughness:.28,metalness:.25,clearcoat:1,clearcoatRoughness:.15,envMapIntensity:1.3,iridescence:.5,iridescenceIOR:1.3,iridescenceThicknessMinimum:110,iridescenceThicknessMaximum:380});
  if(kind==='Hardware'&&i%2===0){const body=new THREE.Mesh(rbg(1.0,0.38,0.62,4,0.12),pm());body.position.y=0.36;g.add(body);
    const cab=new THREE.Mesh(rbg(0.5,0.28,0.48,4,0.1),new THREE.MeshPhysicalMaterial({color:0x1d2233,roughness:.12,clearcoat:1}));cab.position.set(0.1,0.62,0);g.add(cab);
    for(const [x,z] of [[-.34,-.36],[.34,-.36],[-.34,.36],[.34,.36]]){const w=new THREE.Mesh(new THREE.CylinderGeometry(.17,.17,.14,28),new THREE.MeshStandardMaterial({color:0x2b3042,roughness:.6}));w.rotation.x=Math.PI/2;w.position.set(x,.17,z);g.add(w);}}
  else if(kind==='Hardware'){const m=new THREE.Mesh(new THREE.CylinderGeometry(.42,.42,.72,56),metal());m.position.y=.36;g.add(m);
    for(const y of [.14,.58]){const r=new THREE.Mesh(new THREE.TorusGeometry(.44,.04,12,56),pm());r.rotation.x=Math.PI/2;r.position.y=y;g.add(r);}
    const cap=new THREE.Mesh(new THREE.SphereGeometry(.3,32,16,0,Math.PI*2,0,Math.PI/2),pm());cap.position.y=.72;g.add(cap);}
  else if(kind==='Software'){const mon=makeMonitor();demoScreen(mon.cv,'Software (prova)',i*0.7,i);mon.tex.needsUpdate=true;mon.grp.scale.setScalar(1.55);mon.grp.position.y=0.78;g.add(mon.grp);g.userData.screen=true;
    const st=new THREE.Mesh(new THREE.CylinderGeometry(.18,.24,.08,32),pm());st.position.y=.04;g.add(st);}
  else if(kind==='Design'){const k=new THREE.Mesh(new THREE.TorusKnotGeometry(.4,.14,180,24),pm());k.position.y=.7;g.add(k);}
  else {const s=new THREE.Mesh(new THREE.SphereGeometry(.58,48,32),glassBoxM(.22));s.position.y=.66;g.add(s);
    const core=new THREE.Mesh(new THREE.SphereGeometry(.2,32,24),pm());core.position.y=.66;g.add(core);
    for(const [rx,rz] of [[Math.PI/2,0],[Math.PI/3,.5]]){const r=new THREE.Mesh(new THREE.TorusGeometry(.5,.012,8,96),metal());r.rotation.set(rx,0,rz);r.position.y=.66;g.add(r);}}
  return g;}
function fitObj(w,maxH=1.55,maxW=1.35){const b=new THREE.Box3().setFromObject(w);const s=new THREE.Vector3();b.getSize(s);const k=Math.min(maxH/Math.max(s.y,1e-3),maxW/Math.max(s.x,s.z,1e-3));w.scale.multiplyScalar(k);b.setFromObject(w);const c=new THREE.Vector3();b.getCenter(c);w.position.x-=c.x;w.position.z-=c.z;w.position.y-=b.min.y;return w;}
// ---- espositore ----
let _colTex=null;function colTex(){if(_colTex)return _colTex;const c=document.createElement('canvas');c.width=4;c.height=256;const g=c.getContext('2d'),gr=g.createLinearGradient(0,0,0,256);gr.addColorStop(0,'rgba(255,238,220,.34)');gr.addColorStop(.4,'rgba(255,240,228,.05)');gr.addColorStop(.8,'rgba(200,225,255,.02)');gr.addColorStop(1,'rgba(190,220,255,.16)');g.fillStyle=gr;g.fillRect(0,0,4,256);_colTex=new THREE.CanvasTexture(c);_colTex.colorSpace=THREE.SRGBColorSpace;return _colTex;}
function makeNiche(i,aDeg){
  const [x,z]=polar(aDeg,GAL.R);const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=Math.atan2(-x,-z);galG.add(g);
  const {W,D,CH}=GAL;
  const base=new THREE.Mesh(rbg(W,0.55,D,4,0.12),pearlM());base.position.y=0.275;g.add(base);
  const disc=new THREE.Mesh(new THREE.CylinderGeometry(.74,.74,.05,64),pearlM());disc.position.y=0.575;g.add(disc);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.74,.011,8,96),glow(0xbfe0ff,1.3));ring.rotation.x=Math.PI/2;ring.position.y=0.603;g.add(ring);
  const cap=new THREE.Mesh(rbg(W,0.5,D,4,0.14),pearlM());cap.position.y=CH-0.25;g.add(cap);
  const ld=new THREE.Mesh(new THREE.CircleGeometry(.64,48),glowS(0xffffff,1.6));ld.rotation.x=Math.PI/2;ld.position.y=CH-0.505;g.add(ld);
  const gl=new THREE.Mesh(rbg(W-0.06,2.5,D-0.08,5,0.2),glassBoxM(.13));gl.position.y=0.55+1.25;gl.renderOrder=5;g.add(gl);
  const col=new THREE.Mesh(new THREE.CylinderGeometry(.78,.86,2.45,40,1,true),new THREE.MeshBasicMaterial({map:colTex(),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false,side:THREE.DoubleSide}));col.position.y=0.55+1.25;col.renderOrder=4;g.add(col);
  // luci perimetrali calde: contorno sul davanti, cornice della vetrina, montanti
  g.add(ledFrame(W-0.1,CH-0.1,0.36,0.05,0,CH/2,D/2+0.014));
  g.add(ledFrame(W-0.4,2.6,0.3,0.035,0,1.8,D/2+0.014));
  for(const sx of [-1,1])g.add(ledBar(0.035,2.5,0.035,sx*(W/2-0.12),1.8,D/2-0.1));
  g.add(ledFrame(W-0.3,D-0.3,0.16,0.035,0,0.552,0,-Math.PI/2));
  const label=mkPlate(1.5,0.5,768,256);label.m.position.set(0,2.78,D/2-0.1);g.add(label.m);
  const info=mkPlate(1.3,0.42,640,208);info.m.position.set(0,0.27,D/2+0.006);g.add(info.m);
  const spin=new THREE.Group();spin.position.y=0.6;g.add(spin);
  const n={i,g,ring,gl,label,info,spin,item:null,vis:1,show:true,kind:'',sel:false};gal.niches.push(n);gl.userData.niche=n;return n;}
function setNicheItem(n,it,obj){n.item=it;while(n.spin.children.length)n.spin.remove(n.spin.children[0]);
  if(it&&obj){const w=new THREE.Group();w.add(obj);fitObj(w);n.spin.add(w);n.kind=obj.userData.screen?'screen':'turn';}
  drawLabel(n);drawInfo(n);}
{const NN=GAL.n;for(let k=0;k<NN;k++)makeNiche(k,GAL.c0+k*GAL.pitchDeg);
 // strisce verticali tra gli espositori
 for(let k=0;k<=NN;k++){const aDeg=GAL.c0-GAL.pitchDeg/2+k*GAL.pitchDeg;const [x,z]=polar(aDeg,GAL.R-0.72);
   const st=ledBar(0.07,2.9,0.09,0,0,0);st.position.set(x,1.95,z);st.rotation.y=Math.atan2(-x,-z);galG.add(st);}}
// ---- pannello filtri (a sinistra, come nell'esempio) ----
{const [x,z]=polar(GAL.c0-GAL.pitchDeg*0.5-9.5,GAL.R-0.5);const g=new THREE.Group();g.position.set(x,1.95,z);g.rotation.y=Math.atan2(-x,-z);galG.add(g);
 const slab=new THREE.Mesh(rbg(2.1,3.1,0.05,4,0.1),glassBoxM(.2));slab.renderOrder=4;g.add(slab);
 const pl=mkPlate(2.0,3.0,640,960);pl.m.position.z=0.03;pl.m.material.depthWrite=false;g.add(pl.m);
 g.add(ledFrame(2.1,3.1,0.1,0.045,0,0,0.027));
 gal.panel={g,pl,hit:pl.m};}
const CHIP=(i)=>({x:40,y:372+i*98,w:560,h:78});
function drawPanel(){const {cv,tex}=gal.panel.pl;const c=cv.getContext('2d'),W=cv.width,H=cv.height;c.clearRect(0,0,W,H);
  c.fillStyle='rgba(244,247,255,.55)';rrect(c,6,6,W-12,H-12,50);c.fill();c.textBaseline='middle';
  c.fillStyle='#26304d';c.font='800 62px '+TIT;c.fillText('GALLERIA',40,92);c.fillText('PROGETTI',40,160);
  c.font='500 34px Inter,system-ui,sans-serif';c.fillStyle='#5a6485';c.fillText('Progetti completati',40,236);
  c.fillStyle='rgba(120,140,190,.4)';c.fillRect(40,284,560,3);
  if(gal.demo){c.fillStyle='#e9a23b';rrect(c,40,306,330,42,21);c.fill();c.fillStyle='#3a2a05';c.font='700 22px Inter,system-ui,sans-serif';c.fillText('PROVA GRAFICA',60,327);}
  CATS.forEach((k,i)=>{const r=CHIP(i),on=gal.filter===k;c.fillStyle=on?'rgba(60,110,230,.22)':'rgba(255,255,255,.55)';rrect(c,r.x,r.y,r.w,r.h,39);c.fill();
    c.strokeStyle=on?'rgba(60,110,230,.95)':'rgba(120,140,190,.4)';c.lineWidth=on?4:2;rrect(c,r.x,r.y,r.w,r.h,39);c.stroke();
    c.fillStyle=on?'#1f3a8a':'#3d4766';c.font=(on?'700':'500')+' 38px Inter,system-ui,sans-serif';c.fillText(k==='Tutti'?'Tutti':k,r.x+34,r.y+r.h/2+2);});
  c.fillStyle='#5a6485';c.font='500 26px Inter,system-ui,sans-serif';c.textBaseline='top';
  const st=gal.status||'Tocca un espositore per aprirlo';const words=st.split(' ');let line='',y=880;for(const w of words){const t=line?line+' '+w:w;if(c.measureText(t).width>560){c.fillText(line,40,y);line=w;y+=32;}else line=t;}c.fillText(line,40,y);
  tex.needsUpdate=true;}
function applyFilter(){for(const n of gal.niches){n.show=!n.item?gal.filter==='Tutti':(gal.filter==='Tutti'||n.item.categoria===gal.filter);}drawPanel();}
function selectNiche(n){gal.sel=n.i;for(const m of gal.niches)m.sel=(m===n);
  if(n.item){
    if(n.item.demo)gal.status='«'+n.item.nome+'»: esempio, nessun progetto da aprire';
    else if(typeof window.MONO.onOpenProject==='function'){gal.status='Apro «'+n.item.nome+'»';window.MONO.onOpenProject(n.item);}
    else if(n.item.id){   // progetto vero: lo stesso dell'app sul desktop. Il segnale passa dall'archivio della pagina (stessa origine dell'app) e il guscio porta l'app davanti
      try{localStorage.setItem('mono.apri.progetto',JSON.stringify({id:n.item.id,ts:Date.now()}));gal.status='Apro «'+n.item.nome+'» nell\'app';}catch(e){gal.status='Non riesco ad aprire «'+n.item.nome+'»';}
      try{const hh=(window.webkit||(window.top&&window.top.webkit)||{}).messageHandlers;if(hh&&hh.monosUfficio)hh.monosUfficio.postMessage({t:'app'});}catch(e){}}
    else gal.status='«'+n.item.nome+'»: progetto senza identificativo, non posso aprirlo';}
  else gal.status='Espositore libero';drawPanel();}
function galleryDown(){const targets=[gal.panel.hit,...gal.niches.map(n=>n.gl)];const hits=rc.intersectObjects(targets,false);if(!hits.length)return false;const h=hits[0];
  if(h.object===gal.panel.hit){const cy=(1-h.uv.y)*960,cx=h.uv.x*640;CATS.forEach((k,i)=>{const r=CHIP(i);if(cx>=r.x&&cx<=r.x+r.w&&cy>=r.y&&cy<=r.y+r.h){gal.filter=k;applyFilter();}});return true;}
  selectNiche(h.object.userData.niche);return true;}
function galleryStep(dt){const k=Math.min(1,dt*6);
  for(const n of gal.niches){n.vis+=((n.show?1:0)-n.vis)*k;const v=Math.max(0.001,n.vis);n.spin.scale.setScalar(v);
    n.label.m.material.opacity=0.25+0.75*n.vis;n.info.m.material.opacity=0.25+0.75*n.vis;
    n.gl.material.opacity=n.sel?.24:.13;n.ring.material.color.setHex(n.sel?0xffd9a8:0xbfe0ff).multiplyScalar(n.sel?2.0:1.3);
    n.spin.rotation.y=REDUCE?0:(n.kind==='screen'?0.4*Math.sin(T*0.5+n.i):T*0.45+n.i*0.9);}}
async function setGallery(items){gal.demo=false;gal.sel=-1;gal.status='';
  for(let i=0;i<gal.niches.length;i++){const n=gal.niches[i],it=items&&items[i];if(!it){setNicheItem(n,null,null);n.sel=false;continue;}
    let obj=null;if(it.modello&&it.modello.isObject3D)obj=it.modello;else if(typeof it.modello==='string'){try{obj=(await loader.loadAsync(it.modello)).scene;}catch(e){obj=null;}}
    else if(it.scheda){const mon=makeMonitor();progettoSuSchermo(mon.cv,it);mon.tex.needsUpdate=true;mon.grp.scale.setScalar(1.55);mon.grp.position.y=.78;const g=new THREE.Group();g.add(mon.grp);g.userData.screen=true;obj=g;}
    else if(it.anteprima){const mon=makeMonitor();mon.real=it.anteprima;mon.cv.getContext('2d').drawImage(it.anteprima,0,0,mon.cv.width,mon.cv.height);mon.tex.needsUpdate=true;mon.grp.scale.setScalar(1.55);mon.grp.position.y=.78;const g=new THREE.Group();g.add(mon.grp);g.userData.screen=true;obj=g;}
    setNicheItem(n,it,obj);n.sel=false;}
  applyFilter();}
function demoGallery(){gal.demo=true;const D=[['Hardware','Progetto di prova 1'],['Software','Progetto di prova 2'],['Hardware','Progetto di prova 3'],['Design','Progetto di prova 4'],['Ricerca','Progetto di prova 5'],['Software','Progetto di prova 6']];
  gal.niches.forEach((n,i)=>{const d=D[i];if(!d){setNicheItem(n,null,null);return;}const it={nome:d[1],categoria:d[0],demo:true};setNicheItem(n,it,demoObj(d[0],i));});applyFilter();}

// Lo schermo dentro la capsula di un progetto VERO: il doppione della sua pagina nell'app (stesso nome, stessa categoria, stessi lavori). Un tocco apre il progetto nell'app.
function progettoSuSchermo(cv,it){const c=cv.getContext('2d'),W=cv.width,H=cv.height;
  const g=c.createLinearGradient(0,0,0,H);g.addColorStop(0,'#f6f9ff');g.addColorStop(1,'#d9e4f7');c.fillStyle=g;c.fillRect(0,0,W,H);
  c.fillStyle='rgba(255,255,255,.75)';c.fillRect(0,0,W,86);c.textBaseline='middle';c.fillStyle='#26304d';
  let s=40;c.font='800 '+s+'px '+TIT;while(c.measureText(it.nome).width>W-330&&s>20){s-=2;c.font='800 '+s+'px '+TIT;}c.fillText(it.nome,36,43);
  const cat=it.categoria||'';c.font='700 24px Inter,system-ui,sans-serif';const cw=c.measureText(cat).width+36;c.fillStyle='rgba(60,110,230,.18)';rrect(c,W-cw-36,22,cw,42,21);c.fill();c.fillStyle='#26304d';c.fillText(cat,W-cw-18,44);
  const sc=it.scheda||{lavori:[],totale:0};
  sc.lavori.forEach((w,k)=>{const y=120+k*76;c.fillStyle='rgba(255,255,255,.78)';rrect(c,36,y,W-72,60,22);c.fill();
    c.fillStyle=w.fatto?'#2fae6b':'rgba(90,105,150,.5)';c.beginPath();c.arc(72,y+30,13,0,7);c.fill();
    c.fillStyle='#26304d';let f=28;c.font='600 '+f+'px Inter,system-ui,sans-serif';while(c.measureText(w.titolo).width>W-72-150-40&&f>16){f-=2;c.font='600 '+f+'px Inter,system-ui,sans-serif';}
    c.fillText(w.titolo,104,y+31);if(w.tipo){c.font='600 20px Inter,system-ui,sans-serif';c.fillStyle='rgba(38,48,77,.6)';c.textAlign='right';c.fillText(w.tipo,W-60,y+31);c.textAlign='left';}});
  if(sc.totale>sc.lavori.length){c.fillStyle='rgba(38,48,77,.6)';c.font='600 22px Inter,system-ui,sans-serif';c.fillText('+ '+(sc.totale-sc.lavori.length)+' altri lavori',40,H-40);}}
demoGallery();drawPanel();
const RMIN=R_IN+0.6,RMAX=R_OUT-0.5;
function placeWin(g,x,z){let r=Math.hypot(x,z);if(r>RMAX){x*=RMAX/r;z*=RMAX/r;}else if(r<RMIN){x*=RMIN/Math.max(r,1e-3);z*=RMIN/Math.max(r,1e-3);}
  g.position.x=x;g.position.z=z;const a=Math.atan2(x,-z);g.rotation.y=Math.PI-a;}
// trascinamento con mouse / dito (pointer events); lo stesso percorso accetta un raggio dalla mano
const rc=new THREE.Raycaster(),plane=new THREE.Plane(new THREE.Vector3(0,1,0),-(TOP+0.012)),hitp=new THREE.Vector3();let drag=null;
const ctlSu=(b)=>{if(ctl)ctl.enabled=!!b&&!walk.on&&!xr.on;};
// ---- tablet: si prende (mouse, dito, controller), si porta, si aggancia a un pannello curvo; un tocco su uno agganciato lo riprende ----
const tabletPreso=()=>{const l=monosList.filter(m=>m.mon.s>0.6&&m.mon.grp.visible).map(m=>m.mon.slab);return l.length?(rc.intersectObjects(l,false)[0]||null):null;};
function pannelloSotto(ray){const lay=pan&&pan.layout;if(!lay)return null;const h=S.sulla_cupola(ray.origin,ray.direction,lay.Rp);return h?S.pannelloSu(h.az,h.el,lay.panels):null;}
function agganciaTablet(m,nome){
  const lay=pan.layout,sp=lay.panels[nome];if(!sp)return false;
  const occ=monosList.filter(x=>x!==m&&x.mon.dock&&x.mon.dock.pannello===nome).map(x=>x.mon.dock.k);
  const k=S.postoLibero(occ);if(k<0)return false;
  const dest=S.postoDock(sp,k,lay.Rp),kk=m.mon;
  kk.dock={pannello:nome,k,t:0,p0:kk.grp.position.clone(),s0:kk.grp.scale.x,sT:dest.larghezza/DEV_W,dest:new THREE.Vector3(dest.x,dest.y,dest.z)};kk.ritorno=null;
  m.agganciato=nome;return true;
}
function sganciaTablet(m){const kk=m.mon;kk.ritorno={t:0,p0:kk.grp.position.clone(),s0:kk.grp.scale.x};kk.dock=null;m.agganciato=null;}
function suggerimento(t){if(window.__hint!==t){window.__hint=t;window.__hud&&window.__hud();}}
function handlePointer(ray,phase){
  rc.ray.copy(ray);
  if(phase==='down'){
    if(xrCardPreso()){drag={click:true};return true;}
    const th=tabletPreso();
    if(th){const m=th.object.userData.mono,k=m.mon,dist=Math.max(1,Math.min(6,th.distance));
      const pos=rc.ray.origin.clone().addScaledVector(rc.ray.direction,dist);
      drag={tab:m,dist,start:pos.clone(),moved:0,eraDock:!!k.dock};k.mano={pos};ctlSu(false);return true;}
    if(pan&&pan.vaultPick&&pan.vaultPick(rc)){drag={click:true};return true;}
    if(galleryDown()){drag={click:true};ctlSu(false);return true;}
    const hits=rc.intersectObjects(wins.map(w=>w.g.userData.hit),false);if(hits.length){const g=hits[0].object.userData.win;rc.ray.intersectPlane(plane,hitp);drag={g,dx:g.position.x-hitp.x,dz:g.position.z-hitp.z,w:wins.find(x=>x.g===g),p0:g.position.clone(),moved:0};g.position.y=TOP+0.04;ctlSu(false);return true;}}
  else if(phase==='move'&&drag){
    if(drag.click)return true;
    if(drag.tab){const k=drag.tab.mon;if(k.mano){k.mano.pos.copy(rc.ray.origin).addScaledVector(rc.ray.direction,drag.dist);drag.moved=Math.max(drag.moved,k.mano.pos.distanceTo(drag.start));}
      suggerimento(drag.moved>0.08&&pannelloSotto(rc.ray)?'Rilascia: il tablet si aggancia al pannello':null);return true;}
    if(rc.ray.intersectPlane(plane,hitp)){placeWin(drag.g,hitp.x+drag.dx,hitp.z+drag.dz);if(drag.p0)drag.moved=Math.max(drag.moved,drag.g.position.distanceTo(drag.p0));}return true;}
  else if(phase==='up'&&drag){
    if(drag.tab){const m=drag.tab,k=m.mon;
      if(drag.moved<0.08){ // un tocco: se era agganciato lo riprende, altrimenti resta com'è
        if(drag.eraDock)sganciaTablet(m);}
      else{const nome=pannelloSotto(rc.ray);if(!(nome&&agganciaTablet(m,nome)))sganciaTablet(m);}
      k.mano=null;suggerimento(null);}
    if(drag.g)drag.g.position.y=TOP+0.012;
    if(drag.g&&drag.w&&drag.w.macId&&drag.moved<0.04)toccaFinestraMac(drag.w);
    drag=null;ctlSu(true);return true;}
  return false;}
/** Il MONOS colpito dal raggio corrente (rc.ray), o null. */
/** Il MONOS o il braccio più vicino lungo il raggio corrente: {mono} o {arm}, oppure null. */
function oggettoColpito(){
  const hm=rc.intersectObjects(monosList.map(m=>m.inst),true)[0],ha=arms.length?rc.intersectObjects(arms.map(a=>a.root),true)[0]:null;
  if(ha&&(!hm||ha.distance<hm.distance)){let o=ha.object;while(o&&!arms.some(a=>a.root===o))o=o.parent;const arm=o&&arms.find(x=>x.root===o);return arm?{arm}:null;}
  if(hm){const mono=monoColpito();return mono?{mono}:null;}return null;}
function monoColpito(){const hit=rc.intersectObjects(monosList.map(m=>m.inst),true)[0];if(!hit)return null;let o=hit.object;while(o&&!monosList.some(m=>m.inst===o))o=o.parent;return o?monosList.find(x=>x.inst===o)||null:null;}
if(FULL){const el=renderer.domElement;el.style.touchAction='none';
  const toRay=(e)=>{const r=el.getBoundingClientRect();const v=new THREE.Vector2(((e.clientX-r.left)/r.width)*2-1,-((e.clientY-r.top)/r.height)*2+1);rc.setFromCamera(v,camera);return rc.ray.clone();};
  let giu=null;
  el.addEventListener('pointerdown',e=>{const preso=handlePointer(toRay(e),'down');giu=preso?null:{x:e.clientX,y:e.clientY};if(preso)el.setPointerCapture(e.pointerId);});
  el.addEventListener('pointermove',e=>{handlePointer(toRay(e),'move');if(walk.on&&giu&&!drag){const v=S.guarda(walk,e.movementX||0,e.movementY||0);walk.yaw=v.yaw;walk.pitch=v.pitch;}});
  el.addEventListener('pointerup',e=>{handlePointer(toRay(e),'up');
    // un clic (senza trascinare) su un MONOS apre la sua bolla (la stessa del compagno sul desktop); su un braccio, quella del braccio
    if(giu&&Math.hypot(e.clientX-giu.x,e.clientY-giu.y)<6){toRay(e);const h=oggettoColpito();if(h){if(h.arm)apriBollaBraccio(h.arm);else apriBolla(h.mono);}}
    giu=null;});}
// ---- la bolla del MONOS: la pagina dell'app in modalità «solo bolla», in un riquadro trasparente ----
let bollaEl=null;
let fuocoM=null;
let bollaBraccio=null;
function chiudiBolla(){if(bollaEl){bollaEl.remove();bollaEl=null;}if(fuocoM&&vita){vita.fuoco(fuocoM,null);fuocoM=null;}
  if(bollaBraccio){clearInterval(bollaBraccio.t);bollaBraccio.a.fermoBolla=false;bollaBraccio=null;}}
const _bb=new THREE.Box3(),_bv=new THREE.Vector3();
/** Rettangolo del MONOS sullo schermo (px della finestra), o null. La larghezza è limitata: il tablet o i bracci vicini non devono allargarla. */
const _bt=new THREE.Box3();
function schermoDi(m){_bb.makeEmpty();
  const rad=m.inst||m.root;try{rad.updateWorldMatrix(true,true);rad.traverse(o=>{if(o.isMesh&&o.geometry&&o.visible){if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();_bt.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);_bb.union(_bt);}});}catch(e){}
  if(_bb.isEmpty()){try{rad.getWorldPosition(_bv);_bb.set(new THREE.Vector3(_bv.x-.2,_bv.y,_bv.z-.2),new THREE.Vector3(_bv.x+.2,_bv.y+.6,_bv.z+.2));}catch(e){return null;}}
  const r=renderer.domElement.getBoundingClientRect();
  let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;
  for(const x of [_bb.min.x,_bb.max.x])for(const y of [_bb.min.y,_bb.max.y])for(const z of [_bb.min.z,_bb.max.z]){_bv.set(x,y,z).project(camera);if(_bv.z>1)return null;
    const sx=r.left+(_bv.x+1)/2*r.width,sy=r.top+(1-_bv.y)/2*r.height;x0=Math.min(x0,sx);x1=Math.max(x1,sx);y0=Math.min(y0,sy);y1=Math.max(y1,sy);}
  const cx=(x0+x1)/2,hw=Math.min((x1-x0)/2,90);return {x0:cx-hw,x1:cx+hw,y0,y1};}
function posizionaBolla(d,m){
  const BW=340,RO=120,M=8,r=schermoDi(m),VW=innerWidth,VH=innerHeight;
  if(!r){d.style.left=Math.max(M,VW-BW-20)+'px';d.style.top=M+'px';d.style.height=Math.min(640,VH-2*M)+'px';return;}
  const yRef=r.y0+(r.y1-r.y0)*0.38;                                     // all'altezza del busto
  let bottom=Math.min(VH-M,Math.max(300,yRef+RO+M));                    // il centro della corona sta all'altezza del MONOS
  const h=Math.min(640,bottom-M);
  let left=r.x1-14;                                                       // a destra del MONOS…
  if(left+BW>VW-M)left=r.x0+14-BW;                                        // …o a sinistra se a destra non c'è spazio
  left=Math.max(M,Math.min(VW-BW-M,left));
  d.style.left=Math.round(left)+'px';d.style.top=Math.round(bottom-h)+'px';d.style.height=Math.round(h)+'px';}
function apriBolla(m){
  chiudiBolla();
  const d=document.createElement('div');d.style.cssText='position:fixed;left:20px;top:20px;width:340px;height:min(640px,92vh);z-index:50;pointer-events:none;';
  const f=document.createElement('iframe');f.title='Bolla di '+(m.sp.name||m.sp.id);f.allowTransparency='true';
  f.style.cssText='width:100%;height:100%;border:0;background:transparent;color-scheme:normal;pointer-events:auto;';
  f.src=new URL('../?overlay=bolla&id='+encodeURIComponent(m.sp.id),location.href).href;
  d.appendChild(f);document.body.appendChild(d);bollaEl=d;
  // la bolla sta accanto al MONOS cliccato (sul lato con più spazio, all'altezza del busto) e lo segue se la camera o lui si muovono
  const tick=()=>{if(bollaEl!==d)return;posizionaBolla(d,m);requestAnimationFrame(tick);};tick();
  if(vita&&m.v){fuocoM=m;vita.fuoco(m,{x:camera.position.x,z:camera.position.z});}   // il MONOS selezionato si ferma e si volta verso chi lo guarda
}
/** La bolla del braccio: la pagina dell'app in modalità «braccio». Il braccio sta fermo finché è aperta; i dati veri glieli manda l'Ufficio. */
function apriBollaBraccio(a){
  chiudiBolla();
  const d=document.createElement('div');d.style.cssText='position:fixed;left:20px;top:20px;width:340px;height:min(640px,92vh);z-index:50;pointer-events:none;';
  const f=document.createElement('iframe');f.title='Bolla del braccio '+(a.A.nome||'');f.allowTransparency='true';
  f.style.cssText='width:100%;height:100%;border:0;background:transparent;color-scheme:normal;pointer-events:auto;';
  f.src=new URL('../?overlay=braccio&id='+encodeURIComponent(a.id),location.href).href;
  d.appendChild(f);document.body.appendChild(d);bollaEl=d;
  const invia=()=>{try{f.contentWindow.postMessage({mono:'braccio',t:'stato',stato:statoBraccio(a)},'*');}catch(e){}};
  bollaBraccio={a,f,invia,t:setInterval(invia,250)};a.fermoBolla=true;
  const tick=()=>{if(bollaEl!==d)return;posizionaBolla(d,a);requestAnimationFrame(tick);};tick();
}
window.addEventListener('keydown',e=>{if(e.key==='Escape'){if(bollaEl)chiudiBolla();else if(walk.on)walkSet(false);}});
window.addEventListener('message',(e)=>{
  const d=e.data;if(!d||d.mono!=='bolla')return;
  if(bollaBraccio&&e.source===bollaBraccio.f.contentWindow){   // i comandi del braccio arrivano solo dalla sua bolla
    const a=bollaBraccio.a;
    if(d.t==='pronto')bollaBraccio.invia();
    else if(d.t==='gesto'&&d.id===a.id&&typeof d.g==='string')gestoManuale(a,d.g);
    else if(d.t==='ferma'&&d.id===a.id){a.ferma=d.on===true;bollaBraccio.invia();}
    else if(d.t==='chiudi')chiudiBolla();
    return;}
  if(d.t==='chiudi')chiudiBolla();
  else if(d.t==='osserva'){const m=monosList.find(x=>x.sp.id===d.id);if(m&&m.v){m.v.device=true;clearTimeout(m.__devT);m.__devT=setTimeout(()=>{if(m.v&&m.v.stato!=='lavora')m.v.device=false;},12000);}}
  else if(d.t==='collabora'&&vita){const t=Date.now();vita.suNuovi([{tipo:'agente.passa',id:'bolla-'+t,ts:t,filo:d.da,verso:d.a,modo:'collabora',testo:''}]);}
});
window.dragTest=(i,x,z)=>{placeWin(wins[i].g,x,z);};

// ================= CAMMINATA IN PRIMA PERSONA + REALTÀ VIRTUALE (Quest 3) =================
// Si cammina a occhio d'uomo senza attraversare tavolo, MONOS, bracci ed espositori né uscire dalla cupola. La matematica è in spazio.js (provata con Node).
function ostacoliWalk(){
  const v=new THREE.Vector3();
  return S.ostacoliUfficio({monos:monosList.map(m=>({x:m.inst.position.x,z:m.inst.position.z})),bracci:arms.map(a=>({x:a.root.position.x,z:a.root.position.z})),
    nicchie:gal.niches.map(n=>{n.g.getWorldPosition(v);return {x:v.x,z:v.z};})});
}
function walkStep(dt){
  if(!walk.on)return;
  const t=walk.tasti,k=(...c)=>c.some(x=>t.has(x))?1:0;
  const p=S.passoCamminata({x:walk.x,z:walk.z},{avanti:k('KeyW','ArrowUp')-k('KeyS','ArrowDown'),lato:k('KeyD','ArrowRight')-k('KeyA','ArrowLeft'),yaw:walk.yaw,dt,corre:k('ShiftLeft','ShiftRight')>0},{ostacoli:ostacoliWalk(),limite:RD});
  walk.x=p.x;walk.z=p.z;
  camera.position.set(walk.x,S.ALTEZZA_OCCHI,walk.z);camera.rotation.order='YXZ';camera.rotation.set(walk.pitch,walk.yaw,0);
}
function walkSet(on){
  if(!FULL||on===walk.on||(on&&xr.on))return;
  if(on){
    walk.salvata={p:camera.position.clone(),t:ctl?ctl.target.clone():new THREE.Vector3(0,1,-3),fov:camera.fov};
    const d=new THREE.Vector3();camera.getWorldDirection(d);walk.yaw=Math.atan2(-d.x,-d.z);walk.pitch=0;
    let pos={x:camera.position.x,z:camera.position.z};const r=Math.hypot(pos.x,pos.z);if(r>RD-1||r<5)pos={x:0,z:9.5};
    const p=S.passoCamminata(pos,{dt:0},{ostacoli:ostacoliWalk(),limite:RD});walk.x=p.x;walk.z=p.z;
    camera.fov=66;camera.updateProjectionMatrix();if(ctl)ctl.enabled=false;
  }else{
    const sv=walk.salvata;walk.tasti.clear();camera.rotation.order='XYZ';camera.fov=sv.fov;camera.updateProjectionMatrix();
    camera.position.copy(sv.p);camera.lookAt(sv.t);if(ctl){ctl.target.copy(sv.t);ctl.enabled=true;ctl.update();}
  }
  walk.on=on;modiUI();window.__hud&&window.__hud();
}
{const nelCampo=(e)=>/^(INPUT|TEXTAREA|SELECT)$/.test((e.target&&e.target.tagName)||'');
 addEventListener('keydown',e=>{if(!walk.on||nelCampo(e))return;if(/^(Key[WASD]|Arrow(Up|Down|Left|Right)|Shift(Left|Right))$/.test(e.code)){walk.tasti.add(e.code);if(e.code.startsWith('Arrow'))e.preventDefault();}});
 addEventListener('keyup',e=>{walk.tasti.delete(e.code);});addEventListener('blur',()=>walk.tasti.clear());}

// ---- Quest 3 e altri visori: WebXR a sessione immersiva; il raggio del controller (o della mano che pizzica) fa le stesse cose del mouse ----
const xrRaggio=(c)=>{c.updateMatrixWorld(true);const o=new THREE.Vector3().setFromMatrixPosition(c.matrixWorld),d=new THREE.Vector3(0,0,-1).transformDirection(c.matrixWorld);return new THREE.Ray(o,d);};
const CARD_BTN=[{id:'osserva',x:40,y:372,w:330,h:76,t:'Osserva'},{id:'chiudi',x:398,y:372,w:330,h:76,t:'Chiudi'}];
function xrCardDisegna(){
  const c=xr.card;if(!c||!c.m)return;const m=c.m,g=c.cv.getContext('2d'),W=c.cv.width,H=c.cv.height;g.clearRect(0,0,W,H);
  g.fillStyle='rgba(244,247,255,.94)';rrect(g,4,4,W-8,H-8,44);g.fill();g.strokeStyle='rgba(120,140,190,.55)';g.lineWidth=4;rrect(g,4,4,W-8,H-8,44);g.stroke();
  const sc=m.sp.profilo&&L.scenaDi(m.sp.profilo),ctl=L.controlloDi(m.compito);
  g.textBaseline='middle';g.fillStyle='#26304d';g.font='800 56px '+TIT;g.fillText(m.sp.name,40,70);
  g.fillStyle='#4b5578';g.font='500 34px Inter,system-ui,sans-serif';g.fillText(sc?sc.ruolo:'Nessun ruolo dichiarato',40,128);
  g.fillStyle='#26304d';g.font='700 42px Inter,system-ui,sans-serif';g.fillText(ctl?'Hai il controllo':(m.statoEtichetta||'Libero'),40,200);
  g.fillStyle='#4b5578';g.font='500 32px Inter,system-ui,sans-serif';
  const t=ctl?(ctl.compito?'Prima: '+ctl.compito:''):(m.compito||'Nessun compito in corso.');let r='',y=256;
  for(const w of String(t).split(/\s+/).filter(Boolean)){const u=r?r+' '+w:w;if(g.measureText(u).width>W-80&&r){g.fillText(r,40,y);y+=42;r=w;if(y>330)break;}else r=u;}if(r&&y<=330)g.fillText(r,40,y);
  for(const b of CARD_BTN){g.fillStyle=b.id==='osserva'?'rgba(60,110,230,.9)':'rgba(120,140,190,.35)';rrect(g,b.x,b.y,b.w,b.h,38);g.fill();g.fillStyle=b.id==='osserva'?'#fff':'#26304d';g.font='700 34px Inter,system-ui,sans-serif';g.textAlign='center';g.fillText(b.t,b.x+b.w/2,b.y+b.h/2+2);g.textAlign='left';}
  c.tex.needsUpdate=true;
}
function xrCardApri(m){
  if(!xr.card){const cv=document.createElement('canvas');cv.width=768;cv.height=480;const tex=new THREE.CanvasTexture(cv);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=8;
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(1.2,0.75),new THREE.MeshBasicMaterial({map:tex,transparent:true,toneMapped:false,side:THREE.DoubleSide}));mesh.renderOrder=9;scene.add(mesh);xr.card={mesh,cv,tex,m:null};}
  const c=xr.card;c.m=m;c.mesh.position.set(m.inst.position.x+m.fwd.x*0.25,2.1,m.inst.position.z+m.fwd.z*0.25);c.mesh.visible=true;xrCardDisegna();
}
function xrCardPreso(){
  const c=xr.card;if(!c||!c.mesh.visible||!c.m)return false;const h=rc.intersectObject(c.mesh,false)[0];if(!h)return false;
  const x=h.uv.x*c.cv.width,y=(1-h.uv.y)*c.cv.height,b=CARD_BTN.find(b=>x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h);
  if(b&&b.id==='osserva'&&c.m.v){c.m.v.device=true;clearTimeout(c.m.__devT);const mm=c.m;mm.__devT=setTimeout(()=>{if(mm.v&&mm.v.stato!=='lavora')mm.v.device=false;},12000);}
  if(b&&b.id==='chiudi')c.mesh.visible=false;
  return true;
}
function xrSu(i){const ray=xrRaggio(xr.ctrl[i]);const preso=handlePointer(ray,'down');xr.sel[i]={preso,mono:preso?null:(rc.ray.copy(ray),monoColpito())};}
function xrGiu(i){const sel=xr.sel[i];if(!sel)return;const ray=xrRaggio(xr.ctrl[i]);handlePointer(ray,'up');
  if(!sel.preso&&sel.mono){rc.ray.copy(ray);if(monoColpito()===sel.mono)xrCardApri(sel.mono);}xr.sel[i]=null;}
function xrGira(ang){const h=new THREE.Vector3();camera.getWorldPosition(h);xr.rig.position.sub(h).applyAxisAngle(new THREE.Vector3(0,1,0),ang).add(h);xr.rig.rotation.y+=ang;}
function xrStep(dt){
  if(!xr.on)return;const sess=renderer.xr.getSession();if(!sess)return;
  for(let i=0;i<2;i++)if(xr.sel[i])handlePointer(xrRaggio(xr.ctrl[i]),'move');
  let av=0,la=0;const dz=(v)=>Math.abs(v)<0.15?0:v;
  for(const src of sess.inputSources){const g=src.gamepad;if(!g)continue;const a=g.axes,x=dz(a[2]!==undefined?a[2]:a[0]||0),y=dz(a[3]!==undefined?a[3]:a[1]||0);
    if(src.handedness==='left'){av=-y;la=x;}
    else if(src.handedness==='right'){const r=S.scatto(x,xr.giro);xr.giro=r.attivo;if(r.passo)xrGira(-r.passo*Math.PI/6);}}
  if(av||la){camera.updateMatrixWorld(true);const d=new THREE.Vector3(),h=new THREE.Vector3();camera.getWorldDirection(d);camera.getWorldPosition(h);
    const p=S.passoCamminata({x:h.x,z:h.z},{avanti:av,lato:la,yaw:Math.atan2(-d.x,-d.z),dt},{ostacoli:ostacoliWalk(),limite:RD});xr.rig.position.x+=p.x-h.x;xr.rig.position.z+=p.z-h.z;}
  if(xr.card&&xr.card.mesh.visible){const h=new THREE.Vector3();camera.getWorldPosition(h);xr.card.mesh.lookAt(h.x,xr.card.mesh.position.y,h.z);}
}
function xrPrepara(){
  if(!xr.rig){xr.rig=new THREE.Group();scene.add(xr.rig);
    for(let i=0;i<2;i++){const c=renderer.xr.getController(i);xr.rig.add(c);
      c.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0,0,0),new THREE.Vector3(0,0,-8)]),new THREE.LineBasicMaterial({color:0x6a8cff})));
      c.add(new THREE.Mesh(new THREE.SphereGeometry(0.012,12,8),new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false})));
      c.addEventListener('selectstart',()=>xrSu(i));c.addEventListener('selectend',()=>xrGiu(i));xr.ctrl.push(c);}}
  xr.salvata={p:camera.position.clone(),r:camera.rotation.clone(),fov:camera.fov};
  xr.rig.add(camera);xr.rig.position.set(0,0,9.5);xr.rig.rotation.set(0,0,0);camera.position.set(0,0,0);camera.rotation.set(0,0,0);
}
function xrFine(){
  xr.on=false;xr.sel=[null,null];if(xr.card)xr.card.mesh.visible=false;renderer.xr.enabled=false;
  if(xr.rig&&camera.parent===xr.rig){xr.rig.remove(camera);}
  if(xr.salvata){camera.position.copy(xr.salvata.p);camera.rotation.copy(xr.salvata.r);camera.fov=xr.salvata.fov;camera.updateProjectionMatrix();if(ctl){ctl.enabled=true;ctl.update();}}
  renderer.setSize(innerWidth,innerHeight);modiUI();window.__hud&&window.__hud();
}
async function xrAvvia(){
  if(xr.on||!xr.supp)return;walkSet(false);chiudiBolla();
  try{
    renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local-floor');
    const sess=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['local-floor','bounded-floor','hand-tracking']});
    sess.addEventListener('end',xrFine);
    await renderer.xr.setSession(sess);
    xr.on=true;xrPrepara();if(ctl)ctl.enabled=false;modiUI();window.__hud&&window.__hud();
  }catch(e){renderer.xr.enabled=false;window.__xrErrore=String(e&&e.message||e);const h=document.getElementById('hud');if(h)h.textContent='VR non avviata: '+window.__xrErrore;}
}
async function xrInit(){try{if(FULL&&navigator.xr&&await navigator.xr.isSessionSupported('immersive-vr')){xr.supp=true;modiUI();}}catch(e){xr.supp=false;}}
// bottoni dei modi di visita (in alto a destra)
function modiUI(){
  const box=document.getElementById('modi');if(!box||!FULL)return;box.textContent='';
  const b=(t,premuto,f,etichetta)=>{const x=document.createElement('button');x.type='button';x.textContent=t;x.setAttribute('aria-pressed',premuto?'true':'false');x.setAttribute('aria-label',etichetta);x.onclick=f;box.appendChild(x);return x;};
  b('Cammina',walk.on,()=>walkSet(!walk.on),walk.on?'Esci dalla camminata in prima persona':'Cammina nell’Ufficio in prima persona');
  if(xr.supp)b('Visore VR',xr.on,()=>{xrAvvia();},'Entra nell’Ufficio con il visore (Quest 3)');
}
window.__spazio={walk,xr,cammina:(on)=>walkSet(!!on),tablet:(i)=>{const k=monosList[i].mon;return {dock:k.dock?{pannello:k.dock.pannello,k:k.dock.k,t:k.dock.t}:null,mano:!!k.mano,visibile:k.grp.visible,pos:k.grp.position.toArray(),scala:k.grp.scale.x,s:k.s};},
  pannelli:()=>pan&&pan.layout,get camera(){return camera},passi:(n,dt)=>{for(let i=0;i<n;i++)walkStep(dt);},
  schermoDi:(x,y,z)=>{const v=new THREE.Vector3(x,y,z).project(camera);return [(v.x+1)/2*renderer.domElement.clientWidth,(1-v.y)/2*renderer.domElement.clientHeight];},
  raggioDa:(sx,sy)=>{const r=renderer.domElement.getBoundingClientRect();const v=new THREE.Vector2(((sx-r.left)/r.width)*2-1,-((sy-r.top)/r.height)*2+1);rc.setFromCamera(v,camera);return rc.ray.clone();}};
modiUI();xrInit();
if(document.fonts&&document.fonts.load)document.fonts.load('800 40px Doto').then(()=>{for(const m of monosList)m.mon.firma=null;try{if(typeof drawPanel==='function'&&gal&&gal.panel)drawPanel();}catch(e){}}).catch(()=>{});
if(q.get('cammina')==='1')setTimeout(()=>walkSet(true),0);
init().catch(e=>{console.error('Ufficio non caricato',e);window.__erroreInit=String(e&&e.message||e);const h=document.getElementById('hud');if(h){h.style.opacity='1';h.textContent='L\u2019Ufficio non si è caricato: '+window.__erroreInit+'. Ricarica la pagina.';}});
