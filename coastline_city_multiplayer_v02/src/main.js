import * as THREE from 'three';
import { MultiplayerClient } from './multiplayer.js';

const $ = id => document.getElementById(id);
const isTouch = matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 0;
let scene, camera, renderer, clock, player, car, driving=false, paused=false;
let yaw=0, pitch=.22, velocity=new THREE.Vector3(), stamina=100, health=100;
let multiplayer;
const keys={}, colliders=[], trafficCars=[];
const WORLD=260;
const mat=(color,roughness=0.85)=>new THREE.MeshStandardMaterial({color,roughness});
const materials={
 grass:mat('#5b8064'), road:mat('#303940'), sidewalk:mat('#9ba6a5'), white:mat('#e8e6dc'),
 glass: new THREE.MeshStandardMaterial({color:'#6b9ba5',roughness:.22,metalness:.25}),
 building:[mat('#b8a99a'),mat('#8d9fa4'),mat('#d0c5b0'),mat('#687d86'),mat('#b7bfc0')],
 tree:mat('#315c48'), trunk:mat('#725640'), car:mat('#c44f3c'), dark:mat('#17232b')
};
function box(parent,w,h,d,material,x,y,z){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m}
function makeWorld(){
 scene=new THREE.Scene();scene.background=new THREE.Color('#8bb8cb');scene.fog=new THREE.Fog('#8bb8cb',95,235);
 camera=new THREE.PerspectiveCamera(65,innerWidth/innerHeight,.1,500);
 renderer=new THREE.WebGLRenderer({antialias:!isTouch,powerPreference:'high-performance'});
 renderer.setPixelRatio(Math.min(devicePixelRatio,isTouch?1.35:1.7));renderer.setSize(innerWidth,innerHeight);
 renderer.shadowMap.enabled=!isTouch;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
 document.body.appendChild(renderer.domElement);
 clock=new THREE.Clock();
 const hemi=new THREE.HemisphereLight('#d7efff','#52634f',2.0);scene.add(hemi);
 const sun=new THREE.DirectionalLight('#fff0d2',2.3);sun.position.set(-65,100,55);sun.castShadow=!isTouch;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-100;sun.shadow.camera.right=100;sun.shadow.camera.top=100;sun.shadow.camera.bottom=-100;scene.add(sun);
 const ground=new THREE.Mesh(new THREE.PlaneGeometry(520,520),materials.grass);ground.rotation.x=-Math.PI/2;ground.position.y=-.12;ground.receiveShadow=true;scene.add(ground);
 buildCity();buildBeach();buildPlayer();buildCar();buildTraffic();
}
function buildCity(){
 // Four-lane avenues and cross streets on a regular, readable city grid.
 for(let x=-120;x<=120;x+=60){box(scene,15,.08,270,materials.road,x,.01,0);for(let z=-125;z<130;z+=12)box(scene, .22,.035,5,materials.white,x,.07,z)}
 for(let z=-120;z<=120;z+=60){box(scene,270,.08,15,materials.road,0,.02,z);for(let x=-125;x<130;x+=12)box(scene,5,.035,.22,materials.white,x,.08,z)}
 // Blocks with sidewalks, buildings and pocket parks.
 for(let bx=-2;bx<=2;bx++)for(let bz=-2;bz<=2;bz++){
  const cx=bx*60,cz=bz*60;
  box(scene,42,.25,42,materials.sidewalk,cx,.02,cz);
  for(let i=0;i<7;i++){
   const x=cx+(Math.random()-.5)*34,z=cz+(Math.random()-.5)*34;
   if(Math.abs(x-cx)<5||Math.abs(z-cz)<5)continue;
   const w=5+Math.random()*7,d=5+Math.random()*7,h=8+Math.random()* (Math.abs(bx)+Math.abs(bz)<2?35:18);
   const b=box(scene,w,h,d,materials.building[Math.floor(Math.random()*materials.building.length)],x,h/2,z);
   // Window bands give buildings visible detail without expensive textures.
   for(let yy=2.5;yy<h-1;yy+=3.2){box(scene,w*.78,.45,.035,materials.glass,x,yy,z+d/2+.02);box(scene,.035,.45,d*.78,materials.glass,x+w/2+.02,yy,z)}
   colliders.push({x,z,w:w+1,d:d+1});
  }
  // Trees around block edges.
  for(let i=0;i<5;i++){const x=cx+(Math.random()-.5)*37,z=cz+(Math.random()-.5)*37;if(Math.abs(x-cx)<9&&Math.abs(z-cz)<9)continue;tree(x,z)}
 }
 // waterfront promenade and distant skyline landmark
 box(scene,65,.1,5,materials.sidewalk,0,.08,126);
 for(let i=0;i<9;i++){const h=28+Math.random()*35;box(scene,10,h,10,materials.building[i%5],-110+i*27,h/2,-145)}
}
function tree(x,z){const g=new THREE.Group();g.position.set(x,0,z);const trunk= new THREE.Mesh(new THREE.CylinderGeometry(.25,.4,3,7),materials.trunk);trunk.position.y=1.5;g.add(trunk);const crown=new THREE.Mesh(new THREE.SphereGeometry(2.1,7,6),materials.tree);crown.position.y=4;g.add(crown);scene.add(g)}
function buildBeach(){
 const sand=mat('#d7c69a');box(scene,300,.15,55,sand,0,-.05,155);
 const water=new THREE.Mesh(new THREE.PlaneGeometry(500,220),new THREE.MeshStandardMaterial({color:'#267f9b',roughness:.28,metalness:.12}));water.rotation.x=-Math.PI/2;water.position.set(0,-.25,285);scene.add(water);
 for(let i=0;i<14;i++){const x=-125+i*19;const pole=box(scene,.22,5,.22,mat('#39484a'),x,2.5,120);const lamp=new THREE.PointLight('#ffe2a3',.5,13);lamp.position.set(x,5,120);scene.add(lamp)}
}
function buildPlayer(){
 player=new THREE.Group();player.position.set(0,0,10);scene.add(player);
 const body= new THREE.Mesh(new THREE.CapsuleGeometry(.48,.9,4,8),mat('#d46c4e'));body.position.y=1.05;body.castShadow=true;player.add(body);
 const head=new THREE.Mesh(new THREE.SphereGeometry(.32,12,10),mat('#c58e6a'));head.position.y=1.95;head.castShadow=true;player.add(head);
 const legMat=mat('#263b50');for(const x of [-.22,.22]){const leg=new THREE.Mesh(new THREE.BoxGeometry(.22,.7,.25),legMat);leg.position.set(x,.38,0);player.add(leg)}
}
function buildCar(){
 car=new THREE.Group();scene.add(car);car.position.set(8,0,13);
 box(car,2.1,.65,4,mat('#c94c3c'),0,.75,0);
 box(car,1.65,.65,1.9,mat('#253c4b'),0,1.32,-.15);
 for(const x of [-1.08,1.08])for(const z of [-1.25,1.25]){const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.42,.42,.25,12),mat('#15191d'));wheel.rotation.z=Math.PI/2;wheel.position.set(x,.42,z);car.add(wheel)}
 const light=mat('#fff0b0');box(car,.48,.16,.06,light,-.62,.83,2.03);box(car,.48,.16,.06,light,.62,.83,2.03);
 car.userData.speed=0;
}
function buildTraffic(){
 const colors=['#d7b34d','#547f9d','#e3e4df','#4c5b51'];
 for(let i=0;i<9;i++){const g=new THREE.Group();box(g,1.7,.6,3.4,mat(colors[i%colors.length]),0,.65,0);box(g,1.25,.5,1.5,materials.glass,0,1.15,-.1);g.position.set(-120+Math.random()*240,0,-120+Math.random()*240);g.userData.v=5+Math.random()*5;g.userData.axis=i%2;scene.add(g);trafficCars.push(g)}
}
function collides(x,z){return colliders.some(c=>Math.abs(x-c.x)<c.w/2+.6&&Math.abs(z-c.z)<c.d/2+.6)}
function movePlayer(dt){
 const forward=(keys.KeyW?1:0)-(keys.KeyS?1:0),side=(keys.KeyD?1:0)-(keys.KeyA?1:0);
 let f=forward,s=side;
 if(isTouch){f=-touchY;s=touchX}
 const moving=Math.abs(f)+Math.abs(s)>.05;
 const sprint=(keys.ShiftLeft||mobile.sprint)&&stamina>0&&moving;
 const speed=sprint?10:5.5;
 if(sprint)stamina=Math.max(0,stamina-25*dt);else stamina=Math.min(100,stamina+15*dt);
 $('stamina-bar').style.width=stamina+'%';
 if(moving){const dir=new THREE.Vector3(s,0,-f).normalize().applyAxisAngle(new THREE.Vector3(0,1,0),yaw);player.position.x+=dir.x*speed*dt;player.position.z+=dir.z*speed*dt;player.rotation.y=Math.atan2(dir.x,dir.z)}
 if(keys.Space||mobile.jump){if(player.position.y<.03)velocity.y=7.2}
 velocity.y-=18*dt;player.position.y=Math.max(0,player.position.y+velocity.y*dt);if(player.position.y===0)velocity.y=0;
 player.position.x=THREE.MathUtils.clamp(player.position.x,-145,145);player.position.z=THREE.MathUtils.clamp(player.position.z,-115,185);
 if(collides(player.position.x,player.position.z)){player.position.x-=0;player.position.z-=0}
}
const mobile={jump:false,sprint:false};
function moveCar(dt){
 const accel=(keys.KeyW?1:0)-(keys.KeyS?1:0);
 car.userData.speed+=accel*18*dt;car.userData.speed*=Math.pow(.985,dt*60);car.userData.speed=THREE.MathUtils.clamp(car.userData.speed,-12,38);
 const steer=(keys.KeyD?1:0)-(keys.KeyA?1:0);
 car.rotation.y-=steer*dt*(.6+Math.abs(car.userData.speed)*.035)*Math.sign(car.userData.speed||1);
 const dir=new THREE.Vector3(Math.sin(car.rotation.y),0,Math.cos(car.rotation.y));
 const nx=car.position.x+dir.x*car.userData.speed*dt,nz=car.position.z+dir.z*car.userData.speed*dt;
 if(!collides(nx,nz)){car.position.x=nx;car.position.z=nz}else car.userData.speed*=-.25;
 $('speed').classList.remove('hidden');$('speed').innerHTML=Math.round(Math.abs(car.userData.speed)*3.6)+' <small>KM/H</small>';
}
function updateCamera(dt){
 const target=driving?car.position:player.position;const distance=driving?10:7;
 const desired=new THREE.Vector3(target.x+Math.sin(yaw)*distance,target.y+(driving?4:3.2)+pitch*5,target.z+Math.cos(yaw)*distance);
 camera.position.lerp(desired,1-Math.pow(.001,dt));camera.lookAt(target.x,target.y+(driving?1.1:1.45),target.z);
}
function animate(){
 requestAnimationFrame(animate);if(paused)return;const dt=Math.min(clock.getDelta(),.04);
 if(driving)moveCar(dt);else movePlayer(dt);
 trafficCars.forEach(t=>{if(t.userData.axis===0)t.position.x+=t.userData.v*dt;else t.position.z+=t.userData.v*dt;if(t.position.x>140)t.position.x=-140;if(t.position.z>140)t.position.z=-140});
 updateCamera(dt);multiplayer?.updateLocal({x:driving?car.position.x:player.position.x,z:driving?car.position.z:player.position.z,y:driving?car.position.y:player.position.y,yaw:driving?car.rotation.y:player.rotation.y,driving});multiplayer?.renderRemote(dt);renderer.render(scene,camera);
}
function enterExit(){
 if(driving){driving=false;player.visible=true;player.position.copy(car.position).add(new THREE.Vector3(2,0,0));$('speed').classList.add('hidden');$('hint').textContent='WASD move · Shift sprint · Space jump · F enter/exit car';return}
 if(player.position.distanceTo(car.position)<5){driving=true;player.visible=false;car.userData.speed=0;$('hint').textContent='WASD drive · F exit vehicle · ESC pause'}
}
let touchX=0,touchY=0,lookPointer=null,lastLook={x:0,y:0};
function setupInput(){
 addEventListener('keydown',e=>{keys[e.code]=true;if(e.code==='KeyF')enterExit();if(e.code==='Escape')togglePause();if(['Space','ArrowUp','ArrowDown'].includes(e.code))e.preventDefault()});
 addEventListener('keyup',e=>keys[e.code]=false);
 renderer.domElement.addEventListener('click',()=>{if(!isTouch&&!paused)renderer.domElement.requestPointerLock?.()});
 document.addEventListener('mousemove',e=>{if(document.pointerLockElement===renderer.domElement){yaw-=e.movementX*.0025;pitch=THREE.MathUtils.clamp(pitch+e.movementY*.0015,-.3,.8)}});
 const zone=$('look-zone');zone.addEventListener('pointerdown',e=>{lookPointer=e.pointerId;lastLook={x:e.clientX,y:e.clientY};zone.setPointerCapture(e.pointerId)});
 zone.addEventListener('pointermove',e=>{if(e.pointerId!==lookPointer)return;yaw-=(e.clientX-lastLook.x)*.008;pitch=THREE.MathUtils.clamp(pitch+(e.clientY-lastLook.y)*.004,-.3,.8);lastLook={x:e.clientX,y:e.clientY}});
 zone.addEventListener('pointerup',()=>lookPointer=null);zone.addEventListener('pointercancel',()=>lookPointer=null);
 const stick=$('stick-zone'),knob=$('stick-knob');let stickId=null,origin={x:0,y:0};
 stick.addEventListener('pointerdown',e=>{stickId=e.pointerId;origin={x:e.clientX,y:e.clientY};stick.setPointerCapture(e.pointerId);stickMove(e)});
 function stickMove(e){if(e.pointerId!==stickId)return;let dx=e.clientX-origin.x,dy=e.clientY-origin.y;const len=Math.hypot(dx,dy),scale=Math.min(1,48/(len||1));dx*=scale;dy*=scale;knob.style.transform=`translate(${dx}px,${dy}px)`;touchX=dx/48;touchY=dy/48}
 stick.addEventListener('pointermove',stickMove);const reset=()=>{stickId=null;touchX=touchY=0;knob.style.transform=''};stick.addEventListener('pointerup',reset);stick.addEventListener('pointercancel',reset);
 document.querySelectorAll('[data-action]').forEach(b=>{const a=b.dataset.action;b.addEventListener('pointerdown',e=>{e.preventDefault();if(a==='jump')mobile.jump=true;if(a==='sprint')mobile.sprint=true;if(a==='interact'||a==='exit')enterExit()});b.addEventListener('pointerup',()=>{if(a==='jump')mobile.jump=false;if(a==='sprint')mobile.sprint=false});b.addEventListener('pointerleave',()=>{if(a==='jump')mobile.jump=false;if(a==='sprint')mobile.sprint=false})});
 $('pause').onclick=togglePause;$('resume').onclick=togglePause;
 $('quality').onchange=e=>setQuality(e.target.value);
 addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});
}
function setQuality(q){const dpr=q==='high'?1.8:q==='medium'?1.4:1;renderer.setPixelRatio(Math.min(devicePixelRatio,dpr));renderer.shadowMap.enabled=q==='high'&&!isTouch}
function togglePause(){paused=!paused;$('pause-menu').classList.toggle('hidden',!paused);if(paused&&document.pointerLockElement)document.exitPointerLock();if(!paused)clock.getDelta()}
function start(){
 try{makeWorld();setupInput();multiplayer=new MultiplayerClient(scene, THREE, $('net-status'), $('room-code-display'), $('players-list'));
 $('join-room').onclick=()=>multiplayer.connect($('player-name').value,$('room-code').value);
 $('leave-room').onclick=()=>multiplayer.disconnect();
 $('copy-room').onclick=()=>{const code=$('room-code-display').textContent;if(code&&code!=='—')navigator.clipboard?.writeText(code)};
 $('loading').classList.add('hidden');$('game-ui').classList.remove('hidden');$('multiplayer-panel').classList.remove('hidden');$('quality').value=isTouch?'low':'medium';setQuality($('quality').value);animate()}
 catch(e){$('loading').classList.add('hidden');$('error').classList.remove('hidden');$('error').textContent='Could not start the 3D game.\\n'+e.stack}
}
start();
