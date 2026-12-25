// 풀스윙의 스트레스 공 그림(src/assets/stress.webp)을 만든다. 위에서부터 멀쩡한 얼굴, 찡그린 얼굴, 많이 맞은 얼굴, 날아가는 얼굴
// 개발 서버를 켜고 /scripts/stress/index.html을 투명 배경 2048x2048로 찍어 1536x1536 webp로 줄인다
import * as T from "/node_modules/three/build/three.module.js";
const S=512,COL=4,ROW=4;
let LV=0; // 맞은 정도. 0 멀쩡, 1 찡그림, 2 많이 맞음, 3 날아감
const cv=document.createElement("canvas");document.body.append(cv);
const r=new T.WebGLRenderer({canvas:cv,antialias:true,alpha:true,preserveDrawingBuffer:true});
r.setSize(S*COL,S*ROW);r.setClearColor(0,0);r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.15;r.setScissorTest(true);r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;
await document.fonts.load("900 100px 'Noto Sans KR'").catch(()=>{});
const cam=new T.PerspectiveCamera(22,1,.1,50);cam.position.set(0,.1,7.4);cam.lookAt(0,.02,0);
const M=(c,o={})=>new T.MeshPhysicalMaterial({color:c,roughness:.45,clearcoat:.25,...o});
const add=(g,geo,m,p,rot=[0,0,0],s=[1,1,1])=>{const x=new T.Mesh(geo,m);x.position.set(...p);x.rotation.set(...rot);x.scale.set(...s);x.castShadow=x.receiveShadow=true;g.add(x);return x};
const on=(x,y,k=1)=>[x,y,Math.sqrt(Math.max(0,1-x*x-y*y))*k];
const tube=(pts,w)=>new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p))),40,w,10);
// 둥근 몸 앞에 글자를 붙인다
function label(text,ink,edge){const c=document.createElement("canvas");c.width=1024;c.height=512;const g=c.getContext("2d");g.font="900 "+(text.length>2?300:370)+"px 'Noto Sans KR','Malgun Gothic'";g.textAlign="center";g.textBaseline="middle";g.lineJoin="round";g.lineWidth=46;g.strokeStyle=edge;g.strokeText(text,512,262);g.fillStyle=ink;g.fillText(text,512,262);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t}
function stitches(g,color){for(const s of[-1,1]){const m=M(color,{roughness:.6});for(let i=0;i<15;i++){const a=(i-7)*.135,y=Math.sin(a)*1.0,x=s*(.93-.17*Math.cos(a*1.1));const rr=Math.hypot(x,y);if(rr>.985)continue;const p=on(x,y,1);for(const d of[-1,1]){const h=add(g,new T.CapsuleGeometry(.014,.085,4,8),m,[p[0]+d*.036,p[1]+.012,on(Math.min(.98,Math.abs(p[0]+d*.036)),p[1])[2]||p[2]],[0,Math.asin(Math.max(-1,Math.min(1,x)))*1,d*-1.0]);}}}}
function eyes(g,{y=.2,gap=.27,w=.2,hurt,lid=0,lidc="#fff",look=[0,-.02]}){for(const s of[-1,1]){const p=on(s*gap,y,.93);
 if(LV===1){const m=M("#17181d");for(const d of[-1,1])add(g,new T.CapsuleGeometry(.034,.2,6,12),m,[p[0]-s*.01,p[1]+d*.065,p[2]+.13],[0,s*.2,s*d*-1.05+Math.PI/2*0+(s*d>0?Math.PI*0:0)]);continue}
 if(LV===2&&s>0){add(g,new T.SphereGeometry(w*1.12,32,24),M("#7d4a86",{roughness:.5}),p,[0,0,0],[1.05,.92,.75]);add(g,tube([[p[0]-.13,p[1]-.02,p[2]+.17],[p[0],p[1]-.055,p[2]+.2],[p[0]+.13,p[1]-.02,p[2]+.16]],.022),M("#1b1020"),[0,0,0]);continue}
 if(LV===2)hurt=true;
 if(hurt){const m=M("#17181d");for(const d of[-1,1])add(g,new T.CapsuleGeometry(.036,.24,6,12),m,[p[0],p[1],p[2]+.13],[0,s*.2,d*Math.PI/4]);continue}
 add(g,new T.SphereGeometry(w,32,24),M("#fbfaf6",{roughness:.2}),p,[0,0,0],[1,1.12,.55]);
 add(g,new T.SphereGeometry(w*.5,24,18),M("#111216",{roughness:.12}),[p[0]+look[0]-s*.03,p[1]+look[1],p[2]+w*.43],[0,0,0],[1,1.1,.5]);
 add(g,new T.SphereGeometry(w*.13,12,10),new T.MeshBasicMaterial({color:"#fff"}),[p[0]+look[0]-s*.03+.035,p[1]+look[1]+.045,p[2]+w*.67]);
 if(lid)add(g,new T.SphereGeometry(w*1.09,32,24,0,Math.PI*2,0,Math.PI*lid),M(lidc),p,[.25,0,0],[1,1.12,.62]);}}
function brows(g,c,y,tilt,w=.055,l=.24,gap=.28){if(LV&&LV<3){tilt=.35;y+=.07}for(const s of[-1,1]){const p=on(s*gap,y,1.06);add(g,new T.CapsuleGeometry(w,l,8,14),M(c,{roughness:.8}),p,[0,s*.25,Math.PI/2-s*tilt])}}
function mouth(g,hurt,y=-.36,angry=1){const z=on(0,y)[2];if(hurt||LV===2){add(g,new T.SphereGeometry(.17,28,20),M("#4a1216"),[0,y,z-.02],[-.25,0,0],[1,1.25,.35]);add(g,new T.SphereGeometry(.1,20,14),M("#e0606a"),[0,y-.1,z+.03],[-.25,0,0],[1,.6,.35]);return}
 if(angry){add(g,new T.SphereGeometry(.2,28,20),M("#4a1216"),[0,y,z-.03],[-.3,0,0],[1.35,.75,.3]);add(g,new T.BoxGeometry(.36,.075,.05),M("#fff"),[0,y+.07,z+.015],[-.3,0,0])}
 else add(g,tube([[-.16,y-.05,z],[0,y+.03,z+.05],[.16,y-.05,z]],.026),M("#2a1518"),[0,0,0])}
function body(g,c){add(g,new T.SphereGeometry(1,96,64),M(c,{roughness:.55}),[0,0,0])}
function words(g,t,ink,edge,y=-.38,h=.62){const geo=new T.SphereGeometry(1.012,64,32,Math.PI/2-.82,1.64,Math.PI/2-y-h/2+.02,h);const m=new T.MeshStandardMaterial({map:label(t,ink,edge),transparent:true,roughness:.6});const x=new T.Mesh(geo,m);g.add(x)}
const who=[
 (g,h)=>{ // 부장님
  const m=LV>0;
  body(g,"#f4e3cf");stitches(g,"#c4352c");
  const hair=M("#26211f",{roughness:.65});
  for(const s of[-1,1])add(g,new T.SphereGeometry(.3,32,24),hair,[s*.86,.3,-.05],[0,0,s*-.25],[.55,1.15,1.2]);
  for(let i=0;i<5;i++){const z=.42-i*.17,k=h?.16+.1*(i%3):0,u=m&&!h?.05+.09*((i*2)%3)*LV:0;add(g,tube(h?[[-.78,.6,z*.7],[-.62,.92,z],[-.38,1.1+k*.5,z+.04],[.1,1.2+k*.5,z]]:[[-.78,.6,z*.7],[-.42,.93+u*.4,z],[.08,1.03+u,z+.02],[.5,.9+u*1.3,z],u?[.72,.86+u*1.2,z*.8]:[.78,.62,z*.7]],.034),hair,[0,0,0])}
  eyes(g,{hurt:h,y:.16,gap:.31,w:.19,lid:.3,lidc:"#ecd5bd",look:[0,-.03]});
  brows(g,"#26211f",h?.56:.47,h?.35:-.38,.062,.26,.31);
  const fr=M("#15161a",{roughness:.25}),G=new T.Group();
  for(const s of[-1,1]){const sh=new T.Shape(),w=.27,q=.21,rd=.09;const rr=(P,w,q,rd)=>{P.moveTo(-w+rd,-q);P.lineTo(w-rd,-q);P.quadraticCurveTo(w,-q,w,-q+rd);P.lineTo(w,q-rd);P.quadraticCurveTo(w,q,w-rd,q);P.lineTo(-w+rd,q);P.quadraticCurveTo(-w,q,-w,q-rd);P.lineTo(-w,-q+rd);P.quadraticCurveTo(-w,-q,-w+rd,-q)};rr(sh,w,q,rd);const ho=new T.Path();rr(ho,w-.045,q-.045,rd-.03);sh.holes.push(ho);
   add(G,new T.ExtrudeGeometry(sh,{depth:.05,bevelEnabled:true,bevelSize:.012,bevelThickness:.012,bevelSegments:3}),fr,[s*.325,.15,1.12],[0,s*.16,0]);
   if((h||LV===2)&&s>0){const cr=M("#fff");for(const[a,b,l]of[[.2,.3,.2],[-.7,.1,.16],[1.2,.18,.18]])add(G,new T.CapsuleGeometry(.009,l,4,6),cr,[s*.325+Math.sin(a)*.05,.15+b*.2,1.19],[0,0,a])}}
  add(G,new T.BoxGeometry(.13,.045,.05),fr,[0,.19,1.16]);
  if(h){G.rotation.z=-.3;G.position.set(.06,.13,.04)}else if(m){G.rotation.z=-.09*LV;G.position.set(.02*LV,.03*LV-.02,.02)}g.add(G);
  add(g,new T.SphereGeometry(.12,24,18),M("#e9b99c"),[0,-.06,1.03],[0,0,0],[1.1,.85,.7]);
  mouth(g,h,-.42,1);
  // 넥타이
  const tie=M("#c8472a",{roughness:.5}),K=new T.Group();add(K,new T.BoxGeometry(.2,.15,.12),tie,[0,-1.0,.42],[-.3,0,0]);
  const ts=new T.Shape();ts.moveTo(-.08,0);ts.lineTo(.08,0);ts.lineTo(.13,-.2);ts.lineTo(0,-.3);ts.lineTo(-.13,-.2);add(K,new T.ExtrudeGeometry(ts,{depth:.05,bevelSize:.012,bevelThickness:.012}),tie,[h?.03:0,-1.04,.44],[h?.2:0,0,h?.9:0]);g.add(K)},
 (g,h)=>{ // 야근
  body(g,"#27365f");stitches(g,"#8fa6e6");eyes(g,{hurt:h,y:.3,gap:.29,w:.21,lid:h?0:.5,lidc:"#1f2b4d",look:[0,-.07]});
  if(!h)for(const s of[-1,1])add(g,tube([[s*.29-.13,.07,on(.42,.07)[2]+.03],[s*.29,.02,on(.29,.02)[2]+.045],[s*.29+.13,.07,on(.42,.07)[2]+.03]].map(p=>[p[0],p[1],on(p[0],p[1])[2]+.015]),.02),M("#141c34"),[0,0,0]);
  brows(g,"#121a30",.64,h?.35:.28,.045,.2);words(g,"야근","#ffd23e","#121a30")},
 (g,h)=>{ // 월요일
  body(g,"#d9493a");stitches(g,"#ffd9cf");eyes(g,{hurt:h,y:.3,gap:.28,w:.21,look:[0,-.02]});brows(g,"#3a0f0c",.55,h?.35:-.5,.06,.26);words(g,"월요일","#fffaf0","#5d1711")},
 (g,h)=>{ // 카드값
  body(g,"#1f8a63");stitches(g,"#c9f0dc");eyes(g,{hurt:h,y:.3,gap:.28,w:.21,lid:h?0:.28,lidc:"#19734f",look:[.05,-.02]});brows(g,"#0a3525",.58,h?.35:-.25,.055,.24);words(g,"카드값","#fff6cf","#0a3f2b")},
];
/** 반창고와 혹, 멍 */
function wounds(g,c){if(LV<1||LV>2)return;const b=new T.Group(),q=on(c?.42:.3,c?.8:.74,1.0);b.position.set(...q);b.lookAt(q[0]*2,q[1]*2,q[2]*2);b.rotateZ(.5);
 for(const a of LV>1?[.8,-.8]:[0]){add(b,new T.CapsuleGeometry(.055,.24,6,14),M("#e2ad78",{roughness:.8}),[0,0,.0],[0,0,Math.PI/2+a],[1,1,.35]);}add(b,new T.BoxGeometry(.1,.1,.03),M("#f3d9b4",{roughness:.9}),[0,0,.022]);g.add(b);
 if(LV>1){const k=M(["#f0928a","#5a6fb4","#ff8d78","#59c39a"][c],{roughness:.35});add(g,new T.SphereGeometry(.17,28,20),k,[-.42,.86,.2],[0,0,.4],[1,1.25,1]);add(g,new T.SphereGeometry(.12,28,20),k,[-.14,1.0,.1],[0,0,.1],[1,1.2,1]);add(g,new T.SphereGeometry(.15,28,20),M("#8a4f8e",{roughness:.7}),on(-.58,-.12,.94),[0,0,0],[1,.85,.5])}}
for(let c=0;c<COL;c++)for(let q=0;q<ROW;q++){
 const s=new T.Scene(),g=new T.Group();LV=q;who[c](g,q===3);wounds(g,c);g.scale.setScalar(c?1.1:.88);g.position.y=c?-.02:-.03;g.rotation.set(.04,[-.14,.1,-.08,.12][q],q?.0:.0);s.add(g);
 s.add(new T.HemisphereLight("#ffffff","#6a5a50",1.5));
 const k=new T.DirectionalLight("#fff3e0",3.1);k.position.set(-2.5,4,5);k.castShadow=true;k.shadow.mapSize.set(2048,2048);k.shadow.camera.left=k.shadow.camera.bottom=-2;k.shadow.camera.right=k.shadow.camera.top=2;k.shadow.bias=-.0008;k.shadow.normalBias=.02;k.shadow.radius=5;s.add(k);
 const rim=new T.DirectionalLight("#a9c8ff",2.2);rim.position.set(4,1.5,-3);s.add(rim);
 const y=(ROW-1-q)*S;r.setViewport(c*S,y,S,S);r.setScissor(c*S,y,S,S);r.render(s,cam);}
document.title="done";
