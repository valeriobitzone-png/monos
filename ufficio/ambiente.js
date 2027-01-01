// MONO ∞ — Ambiente dell'Ufficio: cielo, pavimento (texture, riflessi, pavimento intelligente), parete a pannelli, Sfera, pouf e piante.
// Tutto procedurale (nessun asset di terzi). Le texture sono disegnate qui; niente dati inventati.
import * as THREE from 'three';
import {Reflector} from 'three/addons/objects/Reflector.js';

const mulberry=(a)=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
export const polar=(aDeg,r)=>{const a=aDeg*Math.PI/180;return [Math.sin(a)*r,-Math.cos(a)*r];};
const cvs=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
const tex=(c,o={})=>{const t=new THREE.CanvasTexture(c);t.colorSpace=o.linear?THREE.NoColorSpace:THREE.SRGBColorSpace;t.anisotropy=8;if(o.repeat){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(...o.repeat);}return t;};

export function buildAmbiente(C){
  const {scene,world,renderer,camera,glow,REDUCE,TIER,q,monosList,arms}=C;
  const FR=C.RD, K=C.K; // raggio della pianta = raggio della cupola: niente pareti
  camera.far=500;camera.updateProjectionMatrix();
  const out={};

  // ---------- SFONDO FUORI DALLA CUPOLA: bianco-grigio chiaro con puntini tutti uguali e distribuiti in modo regolare (niente stelle, niente pianeta) ----------
  {const c=cvs(8,512),g=c.getContext('2d'),gr=g.createLinearGradient(0,0,0,512);gr.addColorStop(0,'#f4f4f6');gr.addColorStop(.5,'#ededf0');gr.addColorStop(1,'#e4e4e8');g.fillStyle=gr;g.fillRect(0,0,8,512);
    const bg=new THREE.CanvasTexture(c);bg.colorSpace=THREE.SRGBColorSpace;bg.mapping=THREE.EquirectangularReflectionMapping;scene.background=bg;out.sky=bg;
    // reticolo di Fibonacci sulla sfera: stessa distanza tra i puntini in ogni direzione; stessa grandezza per tutti
    const N=+q.get('puntini')||9000,pos=[],ga=Math.PI*(3-Math.sqrt(5));
    for(let i=0;i<N;i++){const y=1-2*(i+.5)/N;if(y<-0.1)continue;const r=Math.sqrt(1-y*y),th=ga*i;pos.push(Math.cos(th)*r*300,y*300,Math.sin(th)*r*300);}
    const sg=new THREE.BufferGeometry();sg.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    const dc=cvs(64,64),dg=dc.getContext('2d'),rg=dg.createRadialGradient(32,32,0,32,32,32);rg.addColorStop(0,'rgba(255,255,255,1)');rg.addColorStop(.72,'rgba(255,255,255,1)');rg.addColorStop(1,'rgba(255,255,255,0)');dg.fillStyle=rg;dg.fillRect(0,0,64,64);
    const dt=new THREE.CanvasTexture(dc);
    const dots=new THREE.Points(sg,new THREE.PointsMaterial({size:3.6,sizeAttenuation:true,map:dt,color:new THREE.Color('#9b9da8'),transparent:true,opacity:.3,depthWrite:false,toneMapped:false,fog:false}));
    dots.frustumCulled=false;dots.renderOrder=-1;scene.add(dots);out.dots=dots;}

  // ---------- PAVIMENTO: texture dettagliata + riflessi + ombre ----------
  const floorTex=(()=>{const S=2048,c=cvs(S,S),g=c.getContext('2d'),M=S/2/FR,cx=S/2;
    const gr=g.createRadialGradient(cx,cx,0,cx,cx,cx);gr.addColorStop(0,'#e6e9f7');gr.addColorStop(.42,'#d9ddf0');gr.addColorStop(.8,'#cdd2ea');gr.addColorStop(1,'#b9bfdd');g.fillStyle=gr;g.fillRect(0,0,S,S);
    // spicchi alternati tra 6,4 e 9 m e tra 9 e 13,4 m
    for(const [r0,r1,a] of [[6.4,10.5,.20],[10.5,14.8,.12],[14.8,18.6,.16]]){for(let k=0;k<24;k+=2){g.fillStyle=`rgba(255,255,255,${a})`;g.beginPath();g.arc(cx,cx,r1*M,k*Math.PI/12,(k+1)*Math.PI/12);g.arc(cx,cx,r0*M,(k+1)*Math.PI/12,k*Math.PI/12,true);g.closePath();g.fill();}}
    // giunti radiali
    g.lineWidth=2.4;for(let k=0;k<24;k++){const a=k*Math.PI/12;g.strokeStyle='rgba(95,106,160,.38)';g.beginPath();g.moveTo(cx+Math.cos(a)*6.4*M,cx+Math.sin(a)*6.4*M);g.lineTo(cx+Math.cos(a)*(FR-0.6)*M,cx+Math.sin(a)*(FR-0.6)*M);g.stroke();
      g.strokeStyle='rgba(255,255,255,.55)';g.beginPath();g.moveTo(cx+Math.cos(a+0.004)*6.4*M,cx+Math.sin(a+0.004)*6.4*M);g.lineTo(cx+Math.cos(a+0.004)*(FR-0.6)*M,cx+Math.sin(a+0.004)*(FR-0.6)*M);g.stroke();}
    // giunti concentrici: filo scuro + filo chiaro
    for(const r of [5.3,6.4,10.5,14.8,18.6,FR-0.6]){g.lineWidth=4;g.strokeStyle='rgba(95,106,160,.5)';g.beginPath();g.arc(cx,cx,r*M,0,7);g.stroke();g.lineWidth=2.5;g.strokeStyle='rgba(255,255,255,.8)';g.beginPath();g.arc(cx,cx,r*M+4,0,7);g.stroke();}
    // alone azzurro dell'anello del tavolo e dell'anello esterno
    for(const [r,w,col] of [[6.2,26,'rgba(130,185,255,.55)'],[FR-0.9,22,'rgba(255,225,200,.6)'],[15.4,14,'rgba(150,195,255,.4)']]){g.save();g.shadowColor=col;g.shadowBlur=w*2;g.lineWidth=w/4;g.strokeStyle=col;g.beginPath();g.arc(cx,cx,r*M,0,7);g.stroke();g.restore();}
    // grana fine (variazione di lucidità)
    const rnd=mulberry(11);for(let i=0;i<26000;i++){const x=rnd()*S,y=rnd()*S;g.fillStyle=`rgba(${rnd()<.5?'255,255,255':'90,100,150'},${0.02+rnd()*0.04})`;g.fillRect(x,y,2+rnd()*3,2+rnd()*3);}
    return tex(c);})();
  const floorGeo=new THREE.CircleGeometry(FR,128);
  const floorPlain=new THREE.Mesh(floorGeo,new THREE.MeshPhysicalMaterial({map:floorTex,roughness:.22,metalness:0,clearcoat:1,clearcoatRoughness:.08,envMapIntensity:1.1}));
  floorPlain.rotation.x=-Math.PI/2;floorPlain.receiveShadow=true;world.add(floorPlain);
  const useRefl=(q.get('riflessi')!=='0')&&TIER!=='lite'&&!REDUCE?true:(q.get('riflessi')==='1');
  let refl=null;
  if(useRefl){
    const sh={name:'FloorMirror',uniforms:{color:{value:null},tDiffuse:{value:null},textureMatrix:{value:null},tFloor:{value:floorTex},uK:{value:.5}},
      vertexShader:`uniform mat4 textureMatrix;varying vec4 vUv;varying vec2 vUv2;varying float vR;void main(){vUv=textureMatrix*vec4(position,1.);vUv2=uv;vR=length(position.xy);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`uniform vec3 color;uniform sampler2D tDiffuse;uniform sampler2D tFloor;uniform float uK;varying vec4 vUv;varying vec2 vUv2;varying float vR;
        void main(){vec4 base=texture2D(tFloor,vUv2);vec2 p=vUv.xy/vUv.w;float s=0.006;
          vec3 r=texture2D(tDiffuse,p).rgb*.28;r+=texture2D(tDiffuse,p+vec2(s,0.)).rgb*.12;r+=texture2D(tDiffuse,p-vec2(s,0.)).rgb*.12;r+=texture2D(tDiffuse,p+vec2(0.,s)).rgb*.12;r+=texture2D(tDiffuse,p-vec2(0.,s)).rgb*.12;
          r+=texture2D(tDiffuse,p+vec2(2.*s,2.*s)).rgb*.06+texture2D(tDiffuse,p-vec2(2.*s,2.*s)).rgb*.06+texture2D(tDiffuse,p+vec2(2.*s,-2.*s)).rgb*.06+texture2D(tDiffuse,p+vec2(-2.*s,2.*s)).rgb*.06;
          float k=uK*(1.-smoothstep(4.,${(FR-1).toFixed(2)},vR)*.7);
          gl_FragColor=vec4(mix(base.rgb,r*.92,k),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`};
    const W=Math.round(renderer.domElement.width*0.5),H=Math.round(renderer.domElement.height*0.5);
    refl=new Reflector(floorGeo,{textureWidth:W,textureHeight:H,clipBias:0.003,shader:sh,multisample:0});
    refl.rotation.x=-Math.PI/2;refl.position.y=0.0005;world.add(refl);floorPlain.visible=false;
  }
  const shadowCatch=new THREE.Mesh(new THREE.CircleGeometry(FR-0.4,96),new THREE.ShadowMaterial({opacity:.22,depthWrite:false}));
  shadowCatch.rotation.x=-Math.PI/2;shadowCatch.position.y=0.003;shadowCatch.receiveShadow=true;shadowCatch.renderOrder=1;world.add(shadowCatch);
  out.setReflections=(on)=>{if(refl){refl.visible=on;floorPlain.visible=!on;}};

  // ---------- PAVIMENTO INTELLIGENTE: luce morbida che segue chi si muove (solo effetto; le collisioni sono separate) ----------
  const sfU={uT:{value:0},uP:{value:Array.from({length:8},()=>new THREE.Vector3(0,0,0))},uR:{value:REDUCE?1:0}};
  const sf=new THREE.Mesh(new THREE.CircleGeometry(FR-0.2,96),new THREE.ShaderMaterial({uniforms:sfU,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,
    vertexShader:`varying vec2 vXZ;void main(){vXZ=(modelMatrix*vec4(position,1.)).xz;gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float uT;uniform vec3 uP[8];uniform float uR;varying vec2 vXZ;
      void main(){float a=0.;for(int i=0;i<8;i++){vec3 p=uP[i];float d=length(vXZ-p.xy);float env=exp(-d*d*.42)*p.z;float rip=uR>.5?.5:.5+.5*sin(d*7.-uT*2.4);a+=env*(.28+.72*rip);}
        a*=smoothstep(${(FR-0.5).toFixed(2)},${(FR-4).toFixed(2)},length(vXZ));gl_FragColor=vec4(vec3(.55,.78,1.)*a*.42,1.);}`}));
  sf.rotation.x=-Math.PI/2;sf.position.y=0.006;sf.renderOrder=0;world.add(sf);

  // ---------- NESSUNA PARETE: la cupola scende fino al pavimento; gli schermi curvi sono attaccati alla cupola (pannelli.js) ----------

  // ---------- SFERA in cima alla cupola (ingresso immersivo): vetro con anelli; il marchio si inserisce con MONO.setMark ----------
  {const g=new THREE.Group();g.position.set(0,FR*.8,-1.0);g.scale.setScalar(K);world.add(g);
    const shell=new THREE.Mesh(new THREE.SphereGeometry(1.5,64,48),new THREE.MeshPhysicalMaterial({color:0x9db9f5,roughness:.08,transparent:true,opacity:.42,envMapIntensity:2.0,clearcoat:1,clearcoatRoughness:.05,emissive:0x6f93e6,emissiveIntensity:.35,depthWrite:false}));shell.renderOrder=5;g.add(shell);
    const wire=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1.18,2)),new THREE.LineBasicMaterial({color:0xffffff,transparent:true,opacity:.28,toneMapped:false}));g.add(wire);
    const core=new THREE.Mesh(new THREE.SphereGeometry(.34,32,24),glow(0xdce9ff,1.5));g.add(core);
    const rings=[];for(const [r,rx,rz,sp] of [[2.05,.5,.2,.22],[2.5,1.1,-.35,-.16],[3.0,.2,.9,.12]]){const t=new THREE.Mesh(new THREE.TorusGeometry(r,0.018,8,160),glow(0xffffff,1.2));t.rotation.set(rx,0,rz);g.add(t);rings.push({t,sp});}
    // il segno «M» è ricavato dalla scritta ufficiale MONOS (logo/MONOS_M_bianco.png); piatto, rivolto verso il basso: si legge guardando la sfera dal pavimento
    const mk=new THREE.Mesh(new THREE.PlaneGeometry(1.9,1.065),new THREE.MeshBasicMaterial({transparent:true,toneMapped:false,opacity:0,depthWrite:false,side:THREE.DoubleSide}));mk.rotation.x=Math.PI/2;mk.position.y=-0.05;mk.renderOrder=6;g.add(mk);
    out.sphere={g,wire,rings,mark:mk,core};}

  // ---------- POUF e PIANTE: tolti (davano solo ingombro davanti alla galleria) ----------

  // ---------- aggiornamento per fotogramma ----------
  let slow=0,off=false;
  out.step=(dt,T)=>{
    sfU.uT.value=T;let n=0;const P=sfU.uP.value;
    for(const m of monosList){if(n>=8)break;P[n++].set(m.inst.position.x,m.inst.position.z,m.working?1.0:0.45);}
    for(const a of arms){if(n>=8)break;P[n++].set(a.root.position.x,a.root.position.z,.8);}
    while(n<8)P[n++].set(0,0,0);
    if(out.sphere&&!REDUCE){const s=out.sphere;s.wire.rotation.y+=dt*.12;for(const r of s.rings)r.t.rotation.y+=dt*r.sp;s.g.position.y=FR*.8+Math.sin(T*.5)*.1;}
    // se il disegno rallenta di continuo, spegne i riflessi (una sola volta)
    if(refl&&!off&&q.get('riflessi')!=='1'){slow=dt>0.045?slow+1:Math.max(0,slow-2);if(slow>120){off=true;out.setReflections(false);console.log('riflessi spenti: disegno lento');}}
  };
  out.setMark=(img)=>{if(!out.sphere)return;
    // la M con un alone morbido, disegnata su tela
    const c=cvs(768,432),g=c.getContext('2d'),w=img.width||img.naturalWidth,h=img.height||img.naturalHeight,s=Math.min(640/w,340/h),dw=w*s,dh=h*s,x=(768-dw)/2,y=(432-dh)/2;
    g.save();g.shadowColor='rgba(120,160,255,1)';g.shadowBlur=30;for(let i=0;i<2;i++)g.drawImage(img,x,y,dw,dh);g.restore();g.drawImage(img,x,y,dw,dh);
    const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;const m=out.sphere.mark;m.material.map=t;m.material.opacity=1;m.material.needsUpdate=true;out.sphere.core.visible=false;};
  {const im=new Image();im.onload=()=>out.setMark(im);im.src='./logo/MONOS_M_bianco.png';}
  return out;
}
