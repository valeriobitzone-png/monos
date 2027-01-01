// Comprime i modelli dell'Ufficio senza cambiarne la forma: animazioni ricampionate, normali/uv/pesi quantizzati, meshopt; texture del braccio in WebP.
// Le posizioni restano in virgola mobile (niente scala sui nodi: vetro e ossa identici). Parte dagli originali in archivio/ e scrive in public/ufficio/.
// Uso: node scripts/comprimi_modelli.mjs   — stampa pesi ed errore massimo rispetto all'originale.
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { resample, dedup, reorder, quantize, textureCompress } from '@gltf-transform/functions';
import { EXTMeshoptCompression } from '@gltf-transform/extensions';
import sharp from 'sharp';
import { statSync } from 'node:fs';
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder,'meshopt.encoder':MeshoptEncoder});
const kb=f=>(statSync(f).size/1024|0)+'KB';
const firma=d=>{const r=d.getRoot();return {mat:r.listMaterials().map(m=>m.getName()),mesh:r.listMeshes().map(m=>m.getName()),nodi:r.listNodes().map(n=>n.getName()),anim:r.listAnimations().map(a=>a.getName()+':'+a.listChannels().length),skin:r.listSkins().map(s=>s.listJoints().length),tex:r.listTextures().map(t=>t.getName()+':'+t.getMimeType()),ext:r.listExtensionsUsed().map(e=>e.extensionName).sort()}};
// errore massimo: posizioni e animazioni campionate
function errori(a,b){
  let ep=0; const ma=a.getRoot().listMeshes(), mb=b.getRoot().listMeshes();
  let ew=0,en=0,eu=0;
  ma.forEach((m,i)=>m.listPrimitives().forEach((p,j)=>{const q=mb[i].listPrimitives()[j];
    const g=(pr,s)=>pr.getAttribute(s);const N=g(p,'POSITION').getCount();if(N!==g(q,'POSITION').getCount())throw new Error('conteggio vertici');if(p.getIndices().getCount()!==q.getIndices().getCount())throw new Error('indici');
    const PB=[];const t=[];for(let k=0;k<N;k++){g(q,'POSITION').getElement(k,t);const uv=[],nn=[];g(q,'TEXCOORD_0')&&g(q,'TEXCOORD_0').getElement(k,uv);g(q,'NORMAL').getElement(k,nn);const ln=Math.hypot(...nn)||1;PB.push([t[0],t[1],t[2],uv[0]||0,uv[1]||0,nn[0]/ln,nn[1]/ln,nn[2]/ln]);}
    const infl=(pr,k)=>{const o={};if(!g(pr,'JOINTS_0'))return o;const J=[],W=[];g(pr,'JOINTS_0').getElement(k,J);g(pr,'WEIGHTS_0').getElement(k,W);const sk=pr===p?a:b;for(let c=0;c<4;c++)if(W[c]>0)o[J[c]]=(o[J[c]]||0)+W[c];return o;};
    const passo=Math.max(1,Math.floor(N/500));
    for(let k=0;k<N;k+=passo){const u=[],uv=[];g(p,'POSITION').getElement(k,u);g(p,'TEXCOORD_0')&&g(p,'TEXCOORD_0').getElement(k,uv);const n0=[];g(p,'NORMAL').getElement(k,n0);let best=-1,bd=1e9;for(let n=0;n<N;n++){const v=PB[n];const d=Math.hypot(u[0]-v[0],u[1]-v[1],u[2]-v[2])+Math.hypot((uv[0]||0)-v[3],(uv[1]||0)-v[4])+1e-4*Math.hypot(n0[0]-v[5],n0[1]-v[6],n0[2]-v[7]);if(d<bd){bd=d;best=n;}}
      const v=PB[best];ep=Math.max(ep,Math.hypot(u[0]-v[0],u[1]-v[1],u[2]-v[2]));eu=Math.max(eu,Math.hypot((uv[0]||0)-v[3],(uv[1]||0)-v[4]));
      const A=infl(p,k),B=infl(q,best);for(const key of new Set([...Object.keys(A),...Object.keys(B)]))ew=Math.max(ew,Math.abs((A[key]||0)-(B[key]||0)));
      const na=[],nb=[];g(p,'NORMAL').getElement(k,na);g(q,'NORMAL').getElement(best,nb);const l=Math.hypot(...nb)||1;en=Math.max(en,Math.hypot(na[0]-nb[0]/l,na[1]-nb[1]/l,na[2]-nb[2]/l));}
  }));
  // animazioni: valore interpolato lineare a 60 campioni per canale
  let ea=0; const samp=(s,t)=>{const inp=s.getInput(),out=s.getOutput(),n=inp.getCount(),es=out.getElementSize();let k=0;while(k<n-1&&inp.getScalar(k+1)<t)k++;const k2=Math.min(k+1,n-1),t0=inp.getScalar(k),t1=inp.getScalar(k2),f=t1>t0?Math.min(1,Math.max(0,(t-t0)/(t1-t0))):0;const A=[],B=[];out.getElement(k,A);out.getElement(k2,B);if(s.getInterpolation()==='STEP')return A;const r=A.map((x,i)=>x+(B[i]-x)*f);if(es===4){let d=A[0]*B[0]+A[1]*B[1]+A[2]*B[2]+A[3]*B[3];if(d<0)for(let i=0;i<4;i++)r[i]=A[i]+(-B[i]-A[i])*f;const l=Math.hypot(...r);return r.map(x=>x/l);}return r;};
  a.getRoot().listAnimations().forEach((an,i)=>{const bn=b.getRoot().listAnimations()[i];const ca=an.listChannels(),cb=bn.listChannels();ca.forEach((c,j)=>{const d=cb.find(x=>x.getTargetNode().getName()===c.getTargetNode().getName()&&x.getTargetPath()===c.getTargetPath());if(!d)throw new Error('canale perso '+an.getName()+' '+c.getTargetNode().getName()+' '+c.getTargetPath());const sa=c.getSampler(),sb=d.getSampler();const inp=sa.getInput(),T=inp.getScalar(inp.getCount()-1);for(let k=0;k<=60;k++){const t=T*k/60,u=samp(sa,t),v=samp(sb,t);let e=0,e2=0;for(let q=0;q<u.length;q++){e=Math.max(e,Math.abs(u[q]-v[q]));e2=Math.max(e2,Math.abs(u[q]+v[q]));}ea=Math.max(ea,u.length===4?Math.min(e,e2):e);}});});
  return {posizione_m:+ep.toFixed(5),uv:+eu.toFixed(5),pesi:+ew.toFixed(4),normali:+en.toFixed(4),animazione:+ea.toFixed(5)};
}
for (const f of ['monos_glass','monos_lite','arm_anim']) {
  const src=`archivio/modelli_originali_9nov2026/${f}.glb`, dst=`public/ufficio/${f}.glb`;
  const a = await io.read(src); const d = await io.read(src);
  const tr=[dedup({propertyTypes:[PropertyType.ACCESSOR,PropertyType.MESH]}), resample()];
  if(f==='arm_anim') tr.push(textureCompress({encoder:sharp,targetFormat:'webp',quality:92}));
  // le posizioni restano in virgola mobile: niente scala sul nodo, quindi vetro (spessore) e ossa restano identici
  tr.push(reorder({encoder:MeshoptEncoder,level:'medium'}), quantize({pattern:/^(NORMAL|TANGENT|TEXCOORD|WEIGHTS|JOINTS)(_\d+)?$/,quantizeNormal:10,quantizeTexcoord:14,quantizeWeight:8}));
  d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.QUANTIZE});
  await d.transform(...tr);
  await io.write(dst, d);
  const b = await io.read(dst);
  const fa=firma(a), fb=firma(b); const uguali=k=>JSON.stringify(fa[k])===JSON.stringify(fb[k]);
  console.log(f, kb(src),'→',kb(dst), 'materiali',uguali('mat'),'mesh',uguali('mesh'),'nodi',uguali('nodi'),'anim',uguali('anim'),'skin',uguali('skin'), 'tex', fb.tex.join(','), '| ext', fb.ext.filter(e=>!fa.ext.includes(e)).join(','));
  console.log('   errore max', JSON.stringify(errori(a,b)));
}
