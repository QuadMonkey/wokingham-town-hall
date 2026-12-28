import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { loadSky } from './sky'
import { hallMaterials, metreUVs, paneAttribute, sillStreaks } from './materials'
import { softShadows } from './shadows'
import light from './light.json'
import { createGround, groundY, SKY_GAIN } from './terrain'
import { move } from './walk'
import { distanceToHall } from './site'
const EYE=1.5

const byId=(id:string)=>document.getElementById(id)!
const start=byId('start') as HTMLButtonElement
const dialog=document.querySelector('dialog')!
const renderer=new T.WebGLRenderer({antialias:true})
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.BasicShadowMap
renderer.shadowMap.autoUpdate=false
const canvas=renderer.domElement
canvas.setAttribute('aria-label','Interactive exterior of Wokingham Town Hall')
document.body.prepend(canvas)
renderer.toneMapping=T.ACESFilmicToneMapping
const scene=new T.Scene()
const camera=new T.PerspectiveCamera(44,1,.3,300)
camera.rotation.order='YXZ'
// One low morning sun from the east-north-east drives the sky, the bake and the shadows.
const sun=new T.DirectionalLight(new T.Color().setRGB(1,.76,.52),light.sun)
sun.castShadow=true
sun.shadow.mapSize.set(4096,4096)
sun.shadow.bias=-.0002
sun.shadow.normalBias=.028
scene.add(sun)
// Fit the shadow map tightly round the building as the sun sees it.
// Like any camera, expose for what is in view: looking towards the sun shows shaded walls.
const facing=new T.Vector3(),toSun=new T.Vector3()
function render(){
  camera.getWorldDirection(facing).setY(0).normalize()
  toSun.copy(sun.position).setY(0).normalize()
  renderer.toneMappingExposure=clouded?.95:.56
  // close to the walls the brickwork fills the frame, so meter for it
  renderer.toneMappingExposure*=1+(clouded?.45:.2)*(1-T.MathUtils.smoothstep(Math.hypot(distanceToHall(camera.position.x,camera.position.z),camera.position.y-1.6),4,14))
  renderer.toneMappingExposure*=1+1.25*Math.max(0,facing.dot(toSun))*(clouded?.6:1)
  if(drafted)renderer.toneMappingExposure=clouded?.9:1
  renderer.render(scene,camera)
}
let clouded=false,drafted=false
function fitShadow(object:T.Object3D){
  const box=new T.Box3().setFromObject(object)
  const view=new T.Matrix4().lookAt(sun.position,new T.Vector3(),new T.Vector3(0,1,0)).setPosition(sun.position).invert()
  const fit=new T.Box3()
  for(let i=0;i<8;i++)fit.expandByPoint(new T.Vector3(i&1?box.max.x:box.min.x,i&2?box.max.y:box.min.y,i&4?box.max.z:box.min.z).applyMatrix4(view))
  Object.assign(sun.shadow.camera,{left:fit.min.x-1,right:fit.max.x+1,bottom:fit.min.y-1,top:fit.max.y+1,near:1,far:130})
  sun.shadow.camera.updateProjectionMatrix()
  softShadows(Math.max(fit.max.x-fit.min.x,fit.max.y-fit.min.y)+2,129)
  renderer.shadowMap.needsUpdate=true
}
const views=[
  {name:'North front',overview:[-11.2,6,-39.2],spawn:[6,-21]},
  {name:'East entrance',overview:[39.2,6,2.4],spawn:[25,-7]},
  {name:'South apse',overview:[-23.2,5.2,36.8],spawn:[-10,27]},
  {name:'West entrance',overview:[-36.8,6,-15.2],spawn:[-25,-5]}
]
let index=0,walking=false,ready=false,dirty=true,drag=false
const keys=new Set<string>()
const touchScreen=matchMedia('(pointer:coarse)').matches
const stick=byId('stick'),knob=stick.firstElementChild as HTMLElement
const REACH=48
let thumb:{id:number,x:number,y:number}|undefined,finger:{id:number,x:number,y:number}|undefined
const push={right:0,forward:0}
function aim(reset=false){
  const {name,overview,spawn}=views[index]
  byId('view').textContent=name
  byId('index').textContent='0'+(index+1)+' / 04'
  if(walking){
    if(reset){
      const [x,z]=spawn
      camera.position.set(x,groundY(x,z)+EYE,z)
      camera.lookAt(0,6,0)
    }
    // tall phone screens need a taller view to see enough either side
    camera.fov=T.MathUtils.clamp(T.MathUtils.radToDeg(2*Math.atan(.47/camera.aspect)),72,88)
  }else{
    camera.position.fromArray(overview)
    camera.lookAt(0,9.6,0)
    camera.fov=Math.max(43,T.MathUtils.radToDeg(2*Math.atan(.43/camera.aspect)))
    byId('bearing').style.transform='rotate('+camera.rotation.y+'rad)'
  }
  camera.updateProjectionMatrix()
  dirty=true
}
function resize(){
  const ratio=Math.min(devicePixelRatio,1.5)
  renderer.setPixelRatio(ratio)
  renderer.setSize(innerWidth,innerHeight)
  camera.aspect=innerWidth/innerHeight
  aim()
}
window.addEventListener('resize',resize)
resize()
function select(step:number){index=(index+step+views.length)%views.length;aim()}
byId('previous').onclick=()=>select(-1)
byId('next').onclick=()=>select(1)
byId('help').onclick=()=>dialog.showModal()
function pause(){
  if(!walking)return
  keys.clear()
  walking=drag=false
  finger=undefined
  releaseStick()
  document.body.classList.remove('walking')
  if(document.pointerLockElement===canvas)document.exitPointerLock()
  aim()
}
start.onclick=()=>{
  if(!ready)return
  walking=true
  document.body.classList.add('walking')
  start.blur()
  aim(true)
  if(!touchScreen)try{canvas.requestPointerLock?.()?.catch(()=>{ /* Drag fallback below. */ })}catch{}
}
document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement)pause()})
window.addEventListener('blur',pause)
// Touch: the left thumb walks, any other finger looks.
function releaseStick(){
  thumb=undefined
  push.right=push.forward=0
  stick.removeAttribute('style')
  knob.style.transform=''
}
byId('leave').onclick=pause
canvas.addEventListener('pointermove',e=>{
  if(e.pointerId===thumb?.id){
    const dx=e.clientX-thumb.x,dy=e.clientY-thumb.y
    const k=1/Math.max(REACH,Math.hypot(dx,dy))
    push.right=dx*k
    push.forward=-dy*k
    knob.style.transform=`translate(${dx*k*REACH}px,${dy*k*REACH}px)`
  }else if(e.pointerId===finger?.id){
    look((finger.x-e.clientX)*.0045,(finger.y-e.clientY)*.0045)
    finger.x=e.clientX
    finger.y=e.clientY
  }
})
for(const type of ['pointerup','pointercancel'] as const)canvas.addEventListener(type,e=>{
  if(e.pointerId===thumb?.id)releaseStick()
  if(e.pointerId===finger?.id)finger=undefined
})
canvas.onpointerdown=e=>{
  if(walking&&e.pointerType==='touch'){
    canvas.setPointerCapture(e.pointerId)
    const at={id:e.pointerId,x:e.clientX,y:e.clientY}
    if(!thumb&&e.clientX<innerWidth*.45){
      thumb=at
      Object.assign(stick.style,{left:at.x+'px',top:at.y+'px',bottom:'auto'})
    }else finger??=at
    return
  }
  if(walking&&!document.pointerLockElement){drag=true;canvas.setPointerCapture(e.pointerId)}
}
canvas.onlostpointercapture=()=>{drag=false}
function look(dx:number,dy:number){
  camera.rotation.y-=dx
  camera.rotation.x=T.MathUtils.clamp(camera.rotation.x-dy,-1.45,1.53)
  dirty=true
}
document.onmousemove=e=>{if(walking&&(drag||document.pointerLockElement===canvas))look(e.movementX*.002,e.movementY*.002)}
window.onkeydown=e=>{
  if(dialog.open)return
  if(!walking){
    if(e.code==='ArrowLeft')select(-1)
    if(e.code==='ArrowRight')select(1)
    return
  }
  if(e.code==='Escape')pause()
  else if(e.code==='KeyR')aim(true)
  else keys.add(e.code)
}
window.onkeyup=e=>keys.delete(e.code)
const axis=(a:string,b:string)=>Number(keys.has(a))-Number(keys.has(b))
let previous=0
function frame(time:number){
  const elapsed=(time-previous)/1000
  const dt=Math.min(.08,elapsed)
  previous=time
  if(walking&&(keys.size||thumb)){
    look(axis('ArrowRight','ArrowLeft')*dt*1.4,axis('ArrowDown','ArrowUp')*dt*1.4)
    const forward=axis('KeyW','KeyS')+push.forward,right=axis('KeyD','KeyA')+push.right
    const sin=Math.sin(camera.rotation.y),cos=Math.cos(camera.rotation.y)
    const v=5*Math.min(.2,elapsed)/Math.max(1,Math.hypot(forward,right))
    const {x,z}=camera.position
    const dx=(right*cos-forward*sin)*v,dz=(-right*sin-forward*cos)*v
    const dist=distanceToHall(x,z)
    const ease=dist>13.5&&distanceToHall(x+dx,z+dz)>dist?Math.max(.12,(15-dist)/1.5):1
    const [nx,nz]=move(x,z,dx*ease,dz*ease)
    camera.position.set(nx,groundY(nx,nz)+EYE,nz)
  }
  if(ready&&dirty){render();dirty=false}
  requestAnimationFrame(frame)
}
async function load(){
  const [sky,materials,{scene:hall}]=await Promise.all([
    loadSky(renderer,74),
    hallMaterials(),
    new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath(import.meta.env.BASE_URL+'draco/')).loadAsync(import.meta.env.BASE_URL+'hall.glb')
  ])
  scene.background=sky.background
  scene.environment=sky.environment
  scene.environmentIntensity=light.sky*.65
  scene.backgroundIntensity=SKY_GAIN
  Object.assign(materials.glass,{envMap:sky.environment,envMapIntensity:light.sky*.65})
  sun.position.copy(sky.sunDirection).multiplyScalar(60)
  scene.add(await createGround(sky.background,materials.stone.normalMap!))
  hall.traverse(o=>{
    if(!(o instanceof T.Mesh))return
    const name=(o.material as T.Material).name
    o.castShadow=o.receiveShadow=true
    if(name==='glass')paneAttribute(o.geometry)
    else if(name!=='sign'&&name!=='plaque')metreUVs(o.geometry,['darkbrick','terracotta','buff','voussoir'].includes(name),/brick$|terracotta|buff|voussoir/.test(name)&&name!=='roofbrick')
    o.material=materials[name]??o.material
  })
  scene.add(hall)
  fitShadow(hall)
  scene.add(sillStreaks(hall.getObjectByName('sills')!.userData.sills))
  ready=true
  start.disabled=false
  start.querySelector('span')!.textContent='Start walking'
  requestAnimationFrame(frame)
}
load().catch(error=>{console.error(error);start.textContent='Hall unavailable · reload'})

if(import.meta.env.DEV)Object.assign(window,{
  // Used to take comparison captures from the development server only.
  // Plain sky light instead of the baked map, for checking geometry before a bake.
  hallDraft(){
    scene.add(new T.HemisphereLight(0xe4ecf6,0x9a8b78,2.7))
    sun.intensity*=.7
    drafted=true
    scene.traverse(o=>{
      if(!(o instanceof T.Mesh)||!o.material.lightMap)return
      o.material.lightMap=null
      o.material.needsUpdate=true
    })
  },
  hallShot(position:[number,number,number],target:[number,number,number],fov:number,cloudy=false){
    if(cloudy)overcast()
    camera.position.fromArray(position)
    camera.lookAt(...target)
    camera.fov=fov
    camera.updateProjectionMatrix()
    render()
    return renderer.info.render
  }
})

// Flat grey daylight, so that captures can be compared with photographs taken under cloud.
function overcast(){
  if(clouded)return
  clouded=true
  const grey=new T.Scene()
  grey.background=new T.Color().setRGB(.95,.96,.98)
  scene.environment=new T.PMREMGenerator(renderer).fromScene(grey).texture
  // a texture, not a colour, so that the sky and the ground mist are tone mapped alike
  const white=new T.DataTexture(new Float32Array([1.75,1.78,1.82,1]),1,1,T.RGBAFormat,T.FloatType)
  white.needsUpdate=true
  scene.background=white
  sun.intensity=1.1
  sun.position.set(0,60,0)
  sun.castShadow=false
  sun.color.setRGB(1,1,1)
  scene.traverse(o=>{
    if(!(o instanceof T.Mesh))return
    const m=o.material as T.MeshStandardMaterial
    if(m.userData.hallSky){
      m.userData.hallSky.value=white
    }
    if(m.userData.hallKey==='slate')m.color.setRGB(.75,.72,.66)
    if(m.userData.hallKey===undefined&&o.name==='glass')m.envMapIntensity*=.3
    if(m.lightMap){m.lightMapIntensity*=1.1;m.needsUpdate=true}
    if(m.envMap){m.envMap=scene.environment;m.needsUpdate=true}
  })
}
