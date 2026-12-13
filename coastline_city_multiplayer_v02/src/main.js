import * as THREE from 'three';
import { MultiplayerClient } from './multiplayer.js';

const $ = id => document.getElementById(id);
const isTouch = matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 0;
let scene, camera, renderer, clock, player, car, driving=false, paused=false, mapOpen=false;
let yaw=0, pitch=.22, velocity=new THREE.Vector3(), stamina=100, health=100, multiplayer;
const keys={}, colliders=[], trafficCars=[], trees=[];
const WORLD_X=145, WORLD_Z=185;
const mat=(color,roughness=.85,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
const materials={
  grass:mat('#527d59'), grassLight:mat('#6d9667'), sand:mat('#d8c28f'), road:mat('#303b40'),
  roadLine:mat('#e9e4d4'), sidewalk:mat('#a7aaa0'), glass:mat('#6b9ba5',.22,.25),
  building:[mat('#c5b7a0'),mat('#9baeb0'),mat('#d8cdb8'),mat('#778c91'),mat('#b8c4bd')],
  tree:mat('#28583f'), tree2:mat('#3f7650'), trunk:mat('#725640'), car:mat('#c94c3c'),
  dark:mat('#17232b'), rock:mat('#68786d')
};

// Island silhouette is a hand-shaped low-poly coastline inspired by the supplied map.
const island = [
  [-5,-181],[-42,-171],[-77,-148],[-105,-116],[-126,-75],[-137,-30],
  [-130,20],[-112,66],[-91,103],[-69,132],[-47,153],[-24,171],
  [0,180],[23,166],[43,146],[67,122],[91,91],[113,54],[128,13],
  [125,-30],[110,-72],[87,-111],[61,-143],[33,-166],[8,-180]
];
function pointInPoly(x,z,poly=island){
  let inside=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const xi=poly[i][0],zi=poly[i][1],xj=poly[j][0],zj=poly[j][1];
    const hit=((zi>z)!==(zj>z))&&(x<(xj-xi)*(z-zi)/(zj-zi+1e-9)+xi);
    if(hit)inside=!inside;
  }
  return inside;
}
function islandHeight(x,z){
  const ridge=Math.max(0,1-Math.hypot((x+18)/82,(z+48)/110));
  const southHill=Math.max(0,1-Math.hypot((x-15)/50,(z-112)/58));
  return .7 + ridge*10 + southHill*4 + Math.sin(x*.055)*.65 + Math.cos(z*.045)*.55;
}
function box(parent,w,h,d,material,x,y,z){
  const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
  m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
}
function makeWorld(){
  scene=new THREE.Scene();
  scene.background=new THREE.Color('#91c5d3');
  scene.fog=new THREE.Fog('#91c5d3',190,440);
  camera=new THREE.PerspectiveCamera(65,innerWidth/innerHeight,.1,700);
  renderer=new THREE.WebGLRenderer({antialias:!isTouch,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,isTouch?1:1.5));
  renderer.setSize(innerWidth,innerHeight);
  renderer.shadowMap.enabled=!isTouch;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.12;
  document.body.appendChild(renderer.domElement);
  clock=new THREE.Clock();

  const hemi=new THREE.HemisphereLight('#d9f2ff','#526b4b',2.1);scene.add(hemi);
  const sun=new THREE.DirectionalLight('#fff0d2',2.4);
  sun.position.set(-90,150,80);sun.castShadow=!isTouch;
  sun.shadow.mapSize.set(isTouch?512:1024,isTouch?512:1024);
  sun.shadow.camera.left=-190;sun.shadow.camera.right=190;
  sun.shadow.camera.top=210;sun.shadow.camera.bottom=-210;scene.add(sun);

  const ocean=new THREE.Mesh(new THREE.PlaneGeometry(700,760),new THREE.MeshStandardMaterial({color:'#147e9e',roughness:.24,metalness:.12}));
  ocean.rotation.x=-Math.PI/2;ocean.position.y=-1.8;scene.add(ocean);
  buildIsland();
  buildRoadNetwork();
  buildDistrict();
  buildNature();
  buildBeachDetails();
  buildPlayer();buildCar();buildTraffic();
}
function buildIsland(){
  // Sand shelf follows a slightly expanded version of the coastline.
  const sandShape=new THREE.Shape();
  island.forEach(([x,z],i)=>{const px=x*1.045,pz=z*1.045;i?sandShape.lineTo(px,pz):sandShape.moveTo(px,pz)});
  sandShape.closePath();
  const sandMesh=new THREE.Mesh(new THREE.ShapeGeometry(sandShape,2),materials.sand);
  sandMesh.rotation.x=-Math.PI/2;sandMesh.position.y=-.25;sandMesh.receiveShadow=true;scene.add(sandMesh);

  // Height-field mesh, clipped to the island silhouette.
  const nx=92,nz=116,verts=[],indices=[],colors=[];
  for(let iz=0;iz<=nz;iz++){
    const z=-WORLD_Z+(iz/nz)*WORLD_Z*2;
    for(let ix=0;ix<=nx;ix++){
      const x=-WORLD_X+(ix/nx)*WORLD_X*2;
      const land=pointInPoly(x,z);
      const h=land?islandHeight(x,z):-.15;
      verts.push(x,h,z);
      const c=new THREE.Color(land?(h>7?'#66866b':'#65936b'):'#147e9e');
      colors.push(c.r,c.g,c.b);
    }
  }
  for(let iz=0;iz<nz;iz++)for(let ix=0;ix<nx;ix++){
    const a=iz*(nx+1)+ix,b=a+1,c=a+nx+1,d=c+1;
    const cx=-WORLD_X+((ix+.5)/nx)*WORLD_X*2,cz=-WORLD_Z+((iz+.5)/nz)*WORLD_Z*2;
    if(pointInPoly(cx,cz)){indices.push(a,c,b,b,c,d)}
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);geo.computeVertexNormals();
  const terrain=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.96}));
  terrain.receiveShadow=true;terrain.castShadow=false;scene.add(terrain);

  // Mountain ridges and rocky outcrops.
  for(let i=0;i<32;i++){
    const x=-62+Math.random()*85,z=-115+Math.random()*125;
    if(!pointInPoly(x,z))continue;
    const r=2+Math.random()*5,h=2+Math.random()*8;
    const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(r,0),materials.rock);
    rock.position.set(x,islandHeight(x,z)+h*.28,z);rock.scale.y=.45+Math.random()*.5;rock.rotation.set(Math.random(),Math.random(),Math.random());rock.castShadow=true;scene.add(rock);
  }
}
function addRoad(points,width=7){
  const curve=new THREE.CatmullRomCurve3(points.map(([x,z])=>new THREE.Vector3(x,islandHeight(x,z)+.16,z)));
  const road=new THREE.Mesh(new THREE.TubeGeometry(curve,Math.max(60,points.length*18),width/2,6,false),materials.road);
  road.receiveShadow=true;scene.add(road);
  // A thin pale center line gives the main routes better readability.
  const lineCurve=new THREE.CatmullRomCurve3(points.map(([x,z])=>new THREE.Vector3(x,islandHeight(x,z)+.19,z)));
  const line=new THREE.Mesh(new THREE.TubeGeometry(lineCurve,Math.max(60,points.length*18),.075,4,false),materials.roadLine);
  scene.add(line);
}
function buildRoadNetwork(){
  addRoad([[-12,-157],[-30,-125],[-37,-85],[-18,-42],[12,-5],[40,35],[48,82],[30,125],[8,157]],8);
  addRoad([[-108,-55],[-75,-35],[-35,-25],[5,-34],[48,-48],[88,-35],[112,-10]],7);
  addRoad([[-103,48],[-68,67],[-28,76],[15,68],[58,48],[92,58],[111,82]],7);
  addRoad([[-70,-116],[-45,-88],[-10,-70],[30,-74],[70,-92],[96,-112]],6);
  addRoad([[-82,108],[-45,115],[-8,110],[28,94],[58,105],[83,127]],6);
  // Bridge causeway to the small southern islet.
  addRoad([[-10,157],[0,174],[8,190],[12,207]],5);
}
function building(x,z,w,d,h,material){
  const baseY=islandHeight(x,z);
  const group=new THREE.Group();group.position.set(x,baseY,z);
  box(group,w,h,d,material,0,h/2,0);
  box(group,w*.86,.25,d*.86,mat('#d4d0c2'),0,h+.12,0);
  // Window strips on two visible facades.
  const glass=materials.glass;
  for(let y=2.5;y<h-1;y+=3.2){
    box(group,w*.72,.42,.035,glass,0,y,d/2+.02);
    box(group,.035,.42,d*.72,glass,w/2+.02,y,0);
  }
  scene.add(group);colliders.push({x,z,w:w+1,d:d+1});return group;
}
function buildDistrict(){
  // Compact downtown on the eastern/south-eastern side, matching the urban zone in the reference.
  for(let i=0;i<34;i++){
    const x=22+Math.random()*70,z=-8+Math.random()*105;
    if(!pointInPoly(x,z)||Math.hypot(x-48,z-42)<15)continue;
    const w=5+Math.random()*7,d=5+Math.random()*8,h=9+Math.random()*22;
    building(x,z,w,d,h,materials.building[i%materials.building.length]);
  }
  // Coastal neighbourhoods with lower buildings.
  for(let i=0;i<32;i++){
    const x=-100+Math.random()*190,z=-140+Math.random()*280;
    if(!pointInPoly(x,z)||Math.hypot(x-35,z-40)<38)continue;
    if(Math.random()<.52)continue;
    building(x,z,4+Math.random()*5,4+Math.random()*6,5+Math.random()*8,materials.building[(i+2)%5]);
  }
  // Airport apron / runway on the broad southern-east flat.
  const airport=box(scene,48,.18,22,mat('#555f62'),55, islandHeight(55,130)+.2,132);
  airport.rotation.y=-.12;
  for(let i=0;i<9;i++)box(scene,.22,.04,2.8,materials.roadLine,55, islandHeight(55,130)+.32,124+i*2);
}
function tree(x,z,scale=1){
  const g=new THREE.Group();g.position.set(x,islandHeight(x,z),z);g.scale.setScalar(scale);
  const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.22,.38,2.7,7),materials.trunk);trunk.position.y=1.35;trunk.castShadow=true;g.add(trunk);
  const crown=new THREE.Mesh(new THREE.SphereGeometry(1.9,8,7),Math.random()>.5?materials.tree:materials.tree2);
  crown.position.y=3.3;crown.scale.set(1,1.25,1);crown.castShadow=true;g.add(crown);scene.add(g);trees.push(g);
}
function buildNature(){
  for(let i=0;i<210;i++){
    const x=-130+Math.random()*260,z=-175+Math.random()*350;
    if(!pointInPoly(x,z))continue;
    // Keep the dense urban core and main road corridors clear.
    if(x>15&&x<100&&z>-15&&z<105)continue;
    if(Math.abs(x)<8&&z>-150&&z<165)continue;
    tree(x,z,.65+Math.random()*.7);
  }
}
function buildBeachDetails(){
  for(let i=0;i<38;i++){
    const x=-120+Math.random()*240,z=-160+Math.random()*320;
    if(!pointInPoly(x,z))continue;
    if(Math.random()<.7)continue;
    const post=box(scene,.12,1.2,.12,mat('#78684d'),x,islandHeight(x,z)+.6,z);
    const lamp=new THREE.PointLight('#ffe2a3',.16,9);lamp.position.set(x,islandHeight(x,z)+2,z);scene.add(lamp);
  }
}
function buildPlayer(){
  player=new THREE.Group();player.position.set(0,islandHeight(0,10),10);scene.add(player);
  const body=new THREE.Mesh(new THREE.CapsuleGeometry(.48,.9,4,8),mat('#d46c4e'));body.position.y=1.05;body.castShadow=true;player.add(body);
  const head=new THREE.Mesh(new THREE.SphereGeometry(.32,12,10),mat('#c58e6a'));head.position.y=1.95;head.castShadow=true;player.add(head);
  const legMat=mat('#263b50');
  for(const x of [-.22,.22]){const leg=new THREE.Mesh(new THREE.BoxGeometry(.22,.7,.25),legMat);leg.position.set(x,.38,0);player.add(leg)}
}
function buildCar(){
  car=new THREE.Group();scene.add(car);car.position.set(10,islandHeight(10,18),18);
  box(car,2.1,.65,4,mat('#c94c3c'),0,.75,0);box(car,1.65,.65,1.9,mat('#253c4b'),0,1.32,-.15);
  for(const x of [-1.08,1.08])for(const z of [-1.25,1.25]){
    const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.42,.42,.25,12),mat('#15191d'));wheel.rotation.z=Math.PI/2;wheel.position.set(x,.42,z);car.add(wheel);
  }
  const light=mat('#fff0b0');box(car,.48,.16,.06,light,-.62,.83,2.03);box(car,.48,.16,.06,light,.62,.83,2.03);
  car.userData.speed=0;
}
function buildTraffic(){
  const colors=['#d7b34d','#547f9d','#e3e4df','#4c5b51'];
  for(let i=0;i<7;i++){
    const g=new THREE.Group();box(g,1.7,.6,3.4,mat(colors[i%colors.length]),0,.65,0);box(g,1.25,.5,1.5,materials.glass,0,1.15,-.1);
    const x=-65+Math.random()*130,z=-80+Math.random()*170;
    if(!pointInPoly(x,z))continue;
    g.position.set(x,islandHeight(x,z),z);g.userData.v=3+Math.random()*4;g.userData.axis=i%2;scene.add(g);trafficCars.push(g);
  }
}
function collides(x,z){return colliders.some(c=>Math.abs(x-c.x)<c.w/2+.6&&Math.abs(z-c.z)<c.d/2+.6)}
function movePlayer(dt){
  const forward=(keys.KeyW?1:0)-(keys.KeyS?1:0),side=(keys.KeyD?1:0)-(keys.KeyA?1:0);
  let f=forward,s=side;if(isTouch){f=-touchY;s=touchX}
  const moving=Math.abs(f)+Math.abs(s)>.05,sprint=(keys.ShiftLeft||mobile.sprint)&&stamina>0&&moving,speed=sprint?9.5:5.2;
  if(sprint)stamina=Math.max(0,stamina-25*dt);else stamina=Math.min(100,stamina+15*dt);
  $('stamina-bar').style.width=stamina+'%';
  const old=player.position.clone();
  if(moving){
    const dir=new THREE.Vector3(s,0,-f).normalize().applyAxisAngle(new THREE.Vector3(0,1,0),yaw);
    const nx=player.position.x+dir.x*speed*dt,nz=player.position.z+dir.z*speed*dt;
    if(pointInPoly(nx,nz)&&!collides(nx,nz)){player.position.x=nx;player.position.z=nz}
    player.rotation.y=Math.atan2(dir.x,dir.z);
  }
  if(keys.Space||mobile.jump){if(player.position.y-islandHeight(player.position.x,player.position.z)<.04)velocity.y=7.2}
  velocity.y-=18*dt;player.position.y=Math.max(islandHeight(player.position.x,player.position.z),player.position.y+velocity.y*dt);
  if(player.position.y<=islandHeight(player.position.x,player.position.z))velocity.y=0;
}
const mobile={jump:false,sprint:false};
function moveCar(dt){
  const accel=(keys.KeyW?1:0)-(keys.KeyS?1:0);
  car.userData.speed+=accel*17*dt;car.userData.speed*=Math.pow(.986,dt*60);car.userData.speed=THREE.MathUtils.clamp(car.userData.speed,-10,32);
  const steer=(keys.KeyD?1:0)-(keys.KeyA?1:0);
  car.rotation.y-=steer*dt*(.6+Math.abs(car.userData.speed)*.035)*Math.sign(car.userData.speed||1);
  const dir=new THREE.Vector3(Math.sin(car.rotation.y),0,Math.cos(car.rotation.y));
  const nx=car.position.x+dir.x*car.userData.speed*dt,nz=car.position.z+dir.z*car.userData.speed*dt;
  if(pointInPoly(nx,nz)&&!collides(nx,nz)){car.position.x=nx;car.position.z=nz;car.position.y=islandHeight(nx,nz)}else car.userData.speed*=-.22;
  $('speed').classList.remove('hidden');$('speed').innerHTML=Math.round(Math.abs(car.userData.speed)*3.6)+' <small>KM/H</small>';
}
function updateCamera(dt){
  const target=driving?car.position:player.position,distance=driving?10:7;
  const desired=new THREE.Vector3(target.x+Math.sin(yaw)*distance,target.y+(driving?4:3.2)+pitch*5,target.z+Math.cos(yaw)*distance);
  camera.position.lerp(desired,1-Math.pow(.001,dt));camera.lookAt(target.x,target.y+(driving?1.1:1.45),target.z);
}
function updateMapMarker(){
  const wrap=$('map-image-wrap'),img=$('island-map-image'),marker=$('map-player-marker');
  if(!wrap||!img||!marker)return;
  const rect=wrap.getBoundingClientRect(),iw=img.clientWidth,ih=img.clientHeight;
  if(!iw||!ih)return;
  const x=driving?car.position.x:player.position.x,z=driving?car.position.z:player.position.z;
  const u=(x+WORLD_X)/(WORLD_X*2),v=(z+WORLD_Z)/(WORLD_Z*2);
  // Image uses object-fit:contain; center the marker in the actual image bounds.
  const scale=Math.min(rect.width/536,rect.height/718),drawW=536*scale,drawH=718*scale;
  const left=(rect.width-drawW)/2,top=(rect.height-drawH)/2;
  marker.style.left=(left+u*drawW)+'px';marker.style.top=(top+v*drawH)+'px';
}
function toggleMap(force){
  mapOpen=typeof force==='boolean'?force:!mapOpen;
  $('map-screen').classList.toggle('hidden',!mapOpen);
  $('map-screen').setAttribute('aria-hidden',String(!mapOpen));
  if(mapOpen){if(document.pointerLockElement)document.exitPointerLock();updateMapMarker()}
}
function animate(){
  requestAnimationFrame(animate);if(paused||mapOpen)return;
  const dt=Math.min(clock.getDelta(),.04);
  if(driving)moveCar(dt);else movePlayer(dt);
  trafficCars.forEach(t=>{
    if(t.userData.axis===0)t.position.x+=t.userData.v*dt;else t.position.z+=t.userData.v*dt;
    if(!pointInPoly(t.position.x,t.position.z)){t.userData.v*=-1}
    t.position.y=islandHeight(t.position.x,t.position.z);
  });
  updateCamera(dt);
  multiplayer?.updateLocal({x:driving?car.position.x:player.position.x,z:driving?car.position.z:player.position.z,y:driving?car.position.y:player.position.y,yaw:driving?car.rotation.y:player.rotation.y,driving});
  multiplayer?.renderRemote(dt);renderer.render(scene,camera);
  if(mapOpen)updateMapMarker();
}
function enterExit(){
  if(driving){driving=false;player.visible=true;player.position.copy(car.position).add(new THREE.Vector3(2,0,0));player.position.y=islandHeight(player.position.x,player.position.z);$('speed').classList.add('hidden');$('hint').textContent='WASD move · Shift sprint · Space jump · F enter/exit car · M map';return}
  if(player.position.distanceTo(car.position)<5){driving=true;player.visible=false;car.userData.speed=0;$('hint').textContent='WASD drive · F exit vehicle · M map'}
}
let touchX=0,touchY=0,lookPointer=null,lastLook={x:0,y:0};
function setupInput(){
  addEventListener('keydown',e=>{
    if(e.code==='KeyM'){if(!paused)toggleMap();return}
    if(e.code==='Escape'){if(mapOpen){toggleMap(false);return}togglePause();return}
    if(mapOpen||paused)return;
    keys[e.code]=true;if(e.code==='KeyF')enterExit();
    if(['Space','ArrowUp','ArrowDown'].includes(e.code))e.preventDefault();
  });
  addEventListener('keyup',e=>keys[e.code]=false);
  renderer.domElement.addEventListener('click',()=>{if(!isTouch&&!paused&&!mapOpen)renderer.domElement.requestPointerLock?.()});
  document.addEventListener('mousemove',e=>{if(document.pointerLockElement===renderer.domElement&&!mapOpen){yaw-=e.movementX*.0025;pitch=THREE.MathUtils.clamp(pitch+e.movementY*.0015,-.3,.8)}});
  const zone=$('look-zone');
  zone.addEventListener('pointerdown',e=>{if(mapOpen)return;lookPointer=e.pointerId;lastLook={x:e.clientX,y:e.clientY};zone.setPointerCapture(e.pointerId)});
  zone.addEventListener('pointermove',e=>{if(e.pointerId!==lookPointer||mapOpen)return;yaw-=(e.clientX-lastLook.x)*.008;pitch=THREE.MathUtils.clamp(pitch+(e.clientY-lastLook.y)*.004,-.3,.8);lastLook={x:e.clientX,y:e.clientY}});
  zone.addEventListener('pointerup',()=>lookPointer=null);zone.addEventListener('pointercancel',()=>lookPointer=null);
  const stick=$('stick-zone'),knob=$('stick-knob');let stickId=null,origin={x:0,y:0};
  stick.addEventListener('pointerdown',e=>{if(mapOpen)return;stickId=e.pointerId;origin={x:e.clientX,y:e.clientY};stick.setPointerCapture(e.pointerId);stickMove(e)});
  function stickMove(e){if(e.pointerId!==stickId)return;let dx=e.clientX-origin.x,dy=e.clientY-origin.y;const len=Math.hypot(dx,dy),scale=Math.min(1,48/(len||1));dx*=scale;dy*=scale;knob.style.transform=`translate(${dx}px,${dy}px)`;touchX=dx/48;touchY=dy/48}
  stick.addEventListener('pointermove',stickMove);const reset=()=>{stickId=null;touchX=touchY=0;knob.style.transform=''};stick.addEventListener('pointerup',reset);stick.addEventListener('pointercancel',reset);
  document.querySelectorAll('[data-action]').forEach(b=>{
    const a=b.dataset.action;
    b.addEventListener('pointerdown',e=>{e.preventDefault();if(a==='map'){toggleMap();return}if(a==='jump')mobile.jump=true;if(a==='sprint')mobile.sprint=true;if(a==='interact')enterExit()});
    b.addEventListener('pointerup',()=>{if(a==='jump')mobile.jump=false;if(a==='sprint')mobile.sprint=false});
    b.addEventListener('pointerleave',()=>{if(a==='jump')mobile.jump=false;if(a==='sprint')mobile.sprint=false});
  });
  $('pause').onclick=togglePause;$('resume').onclick=togglePause;
  $('map-button').onclick=()=>toggleMap();$('close-map').onclick=()=>toggleMap(false);
  $('quality').onchange=e=>setQuality(e.target.value);
  addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);if(mapOpen)updateMapMarker()});
}
function setQuality(q){
  const dpr=q==='high'?1.65:q==='medium'?1.25:.9;
  renderer.setPixelRatio(Math.min(devicePixelRatio, isTouch ? .9 : dpr));
  renderer.shadowMap.enabled=q!=='low'&&!isTouch;
}
function togglePause(){
  if(mapOpen)return;
  paused=!paused;$('pause-menu').classList.toggle('hidden',!paused);
  if(paused&&document.pointerLockElement)document.exitPointerLock();
  if(!paused)clock.getDelta();
}
function start(){
  try{
    makeWorld();setupInput();
    multiplayer=new MultiplayerClient(scene,THREE,$('net-status'),$('room-code-display'),$('players-list'));
    $('join-room').onclick=()=>multiplayer.connect($('player-name').value,$('room-code').value);
    $('leave-room').onclick=()=>multiplayer.disconnect();
    $('copy-room').onclick=()=>{const code=$('room-code-display').textContent;if(code&&code!=='—')navigator.clipboard?.writeText(code)};
    $('loading').classList.add('hidden');$('game-ui').classList.remove('hidden');$('multiplayer-panel').classList.remove('hidden');
    $('quality').value=isTouch?'low':'medium';setQuality($('quality').value);animate();
  }catch(e){$('loading').classList.add('hidden');$('error').classList.remove('hidden');$('error').textContent='Could not start the 3D game.\\n'+e.stack}
}
start();
