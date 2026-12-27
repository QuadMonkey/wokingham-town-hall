import * as T from 'three'
import light from './light.json'

// Brick and stone are CC0 scans from Poly Haven (see ATTRIBUTION.md) at true size. Tone variation,
// dark courses and weathering are laid over them in the shader; slates and paving are drawn there.
const loader=new T.TextureLoader()
const url=(name:string)=>import.meta.env.BASE_URL+'textures/'+name+'.jpg'

async function scan(name:string,size:number){
  const [map,normalMap,arm]=await Promise.all(['diff','nor','arm'].map(k=>loader.loadAsync(url(name+'_'+k))))
  for(const t of [map,normalMap,arm]){
    t.wrapS=t.wrapT=T.RepeatWrapping
    t.repeat.set(1/size,1/size)
    t.anisotropy=16
  }
  map.colorSpace=T.SRGBColorSpace
  // arm packs occlusion, roughness and metalness into red, green and blue.
  return {map,normalMap,aoMap:arm,roughnessMap:arm}
}

/** Baked sky and bounce light on the second texture coordinates (Working/bake_light.py). */
export async function lightMap(name:string,channel:number){
  const t=await loader.loadAsync(url(name))
  t.colorSpace=T.SRGBColorSpace
  t.flipY=channel===0
  t.channel=channel
  return {lightMap:t,lightMapIntensity:Math.PI*light.lightScale}
}

export const noiseGLSL=`
  float hallHash(vec3 p){p=fract(p*vec3(.1031,.103,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
  float hallNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(mix(hallHash(i),hallHash(i+vec3(1,0,0)),f.x),mix(hallHash(i+vec3(0,1,0)),hallHash(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(hallHash(i+vec3(0,0,1)),hallHash(i+vec3(1,0,1)),f.x),mix(hallHash(i+vec3(0,1,1)),hallHash(i+vec3(1,1,1)),f.x),f.y),f.z);}
  float hallFbm(vec3 p){return hallNoise(p)*.55+hallNoise(p*2.7)*.3+hallNoise(p*7.1)*.15;}`

/**
 * The baked map already holds all the diffuse sky light, so the environment map only gives
 * reflections, and those are dimmed where the bake says little sky can be seen.
 */
export function bakedOnly(shader:T.WebGLProgramParametersWithUniforms){
  shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_maps>',
    T.ShaderChunk.lights_fragment_maps.replace('irradiance += getIBLIrradiance( geometryNormal );','')+`
    #if defined( USE_LIGHTMAP ) && defined( USE_ENVMAP )
      radiance*=clamp(dot(lightMapTexel.rgb,vec3(.33))*lightMapIntensity*.45,0.,1.);
    #endif`)
}

type Surface={
  head?:string   // extra declarations
  colour:string  // runs after the colour map; may set hallRough, hallBump (tangent, up) and use hallOpen, hallBroad
  vertex?:string,vary?:number,grime?:number,streak?:number,moss?:number,lichen?:number,soot?:number,f90?:number,floor?:number
}

function surface<M extends T.MeshStandardMaterial>(m:M,key:string,o:Surface){
  const n=(v?:number)=>(v??0).toFixed(3)
  m.userData.hallKey=key
  m.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec3 vHallPos;varying vec3 vHallNormal;varying vec2 vHallUv;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvHallPos=position;vHallNormal=normal;vHallUv=uv;'+(o.vertex??''))
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nvarying vec3 vHallPos;varying vec3 vHallNormal;varying vec2 vHallUv;'+noiseGLSL+(o.head??''))
      .replace('#include <map_fragment>',`#include <map_fragment>
        float hallRough=-1.;vec2 hallBump=vec2(0.);
        float hallOpen=1.;
        #ifdef USE_LIGHTMAP
          hallOpen=smoothstep(.02,.3,dot(texture2D(lightMap,vLightMapUv).rgb,vec3(.33)));
        #endif
        float hallBroad=hallFbm(vHallPos*.55);
        float hallUp=vHallNormal.y;
        float hallAbove=vHallPos.y-(-.5-.035*vHallPos.z);
        ${o.colour}
        diffuseColor.rgb*=1.+(hallBroad-.5)*${n(o.vary)};
        // damp, darker foot of the wall with a ragged tide line
        float hallDamp=(1.-smoothstep(.15,1.5,hallAbove+(hallFbm(vHallPos*1.7)-.5)*1.3))*${n(o.grime)};
        diffuseColor.rgb*=mix(vec3(1.),vec3(.55,.56,.5),hallDamp);
        // rain runs below the eaves, strings and sills, strongest just under each ledge
        float hallRun=smoothstep(.45,.8,hallNoise(vec3(vHallPos.x*7.,vHallPos.y*.55,vHallPos.z*7.))*.7+hallNoise(vec3(vHallPos.x*23.,vHallPos.y*2.,vHallPos.z*23.))*.3);
        float hallUnder=0.;
        for(int i=0;i<5;i++){
          float ledge=i==0?8.55:i==1?8.15:i==2?4.36:i==3?3.58:13.6;
          float d=ledge-vHallPos.y;
          if(d>0.)hallUnder=max(hallUnder,exp(-d*2.4));
        }
        diffuseColor.rgb*=1.-hallRun*(.25+.75*hallUnder)*${n(o.streak)}*step(abs(hallUp),.5);
        // soot gathers where the rain cannot reach
        diffuseColor.rgb*=1.-(1.-hallOpen)*${n(o.soot)}*(.5+hallFbm(vHallPos*5.));
        float hallMoss=smoothstep(.5,.72,hallFbm(vHallPos*2.6)*.6+hallNoise(vHallPos*23.)*.4)
          *smoothstep(.25,.6,hallUp)*(1.-smoothstep(.93,1.,hallUp)*.5)*${n(o.moss)};
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.06,.07,.018)*(.6+.9*hallNoise(vHallPos*41.)),hallMoss);
        float hallLichen=smoothstep(.66,.74,hallFbm(vHallPos*6.3+11.))*smoothstep(.1,.7,hallUp+hallBroad-.3)*${n(o.lichen)};
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.36,.38,.3),vec3(.42,.3,.07),step(.62,hallNoise(vHallPos*.9))),hallLichen);`)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nif(hallRough>=0.)roughnessFactor=hallRough;')
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        {vec3 hallN=normalize(vHallNormal);
        vec3 hallT=abs(hallN.y)>.999?vec3(1,0,0):normalize(vec3(hallN.z,0.,-hallN.x));
        vec3 hallB=normalize(cross(hallN,hallT));
        normal=normalize(normal+mat3(viewMatrix)*(hallT*hallBump.x+hallB*hallBump.y));}`)
    // Masonry has no grazing-angle sheen; without this, walls seen edge-on look like pale glass.
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>\nmaterial.specularF90=${n(o.f90??.05)};`)
    bakedOnly(shader)
    // Leaf clumps shade themselves in the bake far more than real foliage does.
    if(o.floor)shader.fragmentShader=shader.fragmentShader.replace('irradiance += lightMapIrradiance;',`irradiance += max(lightMapIrradiance,vec3(${n(o.floor)}));`)
  }
  m.customProgramCacheKey=()=>'hall-'+key
  return m
}

// The scan is 1.4 m square: twenty 70 mm courses of 233 mm stretchers, every other course half over.
// gain corrects its albedo to the colour measured from photographs of the hall.
const brickGLSL=`
  const vec3 hallGain=vec3(.86,.51,.335);
  // Mortar is much less saturated than brick in the scan.
  float hallMortarAt(vec3 c){return 1.-smoothstep(.5,.7,(c.r-c.b)/max(c.r,.001));}`

const wallGLSL=`
  float hallMortar=hallMortarAt(diffuseColor.rgb);
  float hallRow=floor((vHallUv.y+.0014)/.07);
  float hallCol=floor((vHallUv.x-(mod(hallRow,2.)<.5?.1654:.0492))/.23333);
  vec3 hallId=vec3(hallCol,hallRow,3.);
  float hallWall=step(abs(hallUp),.4);
  float hallR=hallHash(hallId),hallK=hallHash(hallId+17.3);
  vec3 hallTone=vec3(.86+.28*hallK);
  if(hallR<.03)hallTone*=vec3(.5,.47,.52);else if(hallR<.16)hallTone*=vec3(1.12,1.14,.95);else if(hallR<.26)hallTone*=vec3(.86,.78,.86);
  float hallSoft=smoothstep(.004,.03,max(fwidth(vHallUv.x),fwidth(vHallUv.y)));
  diffuseColor.rgb*=hallGain*mix(mix(hallTone,vec3(1.),hallSoft*.6),vec3(.92),hallMortar);
  // pale lime mortar, whitest and dirtiest at the foot of the wall
  diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.3,.205,.125),vec3(.4,.34,.25),1.-smoothstep(.6,1.1,hallAbove)),hallMortar*.75);
  diffuseColor.rgb*=mix(1.,.78+.3*hallNoise(vHallPos*9.),(1.-smoothstep(.6,.95,hallAbove))*(1.-hallMortar));
  // near-black brown-plum courses, unevenly spaced and broken by the odd browner brick
  float hallBand=mod(hallRow,16.);
  // the curved courtyard wall has only about one dark course a metre
  float hallYard=step(.05,(vHallPos.z-13.5)*.934-(vHallPos.x+1.5)*.358)*step(vHallPos.y,4.5);
  float hallDark=(step(abs(hallBand-2.),.5)+(1.-hallYard)*(step(abs(hallBand-7.),.5)+step(abs(hallBand-12.),.5)*step(.4,hallHash(vec3(floor(hallRow/16.),5.,2.)))))
    *hallWall*step(.55,vHallPos.y)*step(vHallPos.y,8.32);
  if(hallDark>0.){
    float hallLum=dot(diffuseColor.rgb,vec3(.3,.6,.1));
    vec3 hallBurnt=vec3(.052,.031,.025)*(.4+hallLum*5.)*(.6+.8*hallHash(hallId+4.));
    if(hallHash(hallId+9.)<.14)hallBurnt=diffuseColor.rgb*.55;
    diffuseColor.rgb=mix(hallBurnt,diffuseColor.rgb*.6,hallMortar);
  }`

// Cut arch bricks and other pieces take the same scan, one brick along each wedge.
const archVertex=`
  if(uv.x>50.){
    float brick=floor(uv.x/100.+.5)-1.;
    vec2 local=vec2(uv.x-100.*(brick+1.),1.-uv.y);
    float row=mod(brick,6.)*3.+1.;
    vec2 centre=vec2((mod(row,2.)<.5?.1654:.0492)+.1167+.23333*floor(brick/6.+mod(brick,3.)),row*.07+.0336);
    vec2 scanUv=(centre+vec2(local.x*.62,local.y*.45))/1.4;
    vMapUv=scanUv;vNormalMapUv=scanUv;vRoughnessMapUv=scanUv;vAoMapUv=scanUv;
  }`

const archGLSL=(tint:string)=>`
  float hallLum=dot(diffuseColor.rgb,vec3(.3,.6,.1));
  vec3 hallId=floor(vHallPos*9.+.5);
  diffuseColor.rgb=${tint};
  diffuseColor.rgb*=.8+.4*hallNoise(vHallPos*13.);`

const slateGLSL=`
  float hallRow=floor(vHallUv.y/.15);
  float hallX=vHallUv.x/.24+mod(hallRow,2.)*.5;
  vec3 hallId=vec3(floor(hallX),hallRow,0.);
  float hallIn=fract(vHallUv.y/.15);
  float hallPx=max(fwidth(vHallUv.x),fwidth(vHallUv.y));
  float hallFar=smoothstep(.01,.06,hallPx);
  float hallTone=mix(hallHash(hallId+3.),.5,hallFar);
  diffuseColor.rgb=mix(vec3(.056,.062,.07),vec3(.092,.098,.105),hallTone)*diffuse;
  float hallSlot=1.-smoothstep(.002,.002+hallPx,min(fract(hallX),1.-fract(hallX))*.24);
  float hallLap=1.-smoothstep(0.,.07+hallPx*4.,hallIn);
  diffuseColor.rgb*=1.-(hallLap*.45+hallSlot*.2)*(1.-hallFar*.8);
  hallBump=vec2((hallHash(hallId+1.)-.5)*.03,(hallLap*.3-.05+(hallHash(hallId+2.)-.5)*.03))*(1.-hallFar);
  hallRough=.72+.08*hallHash(hallId+4.);`
/** Lime wash below the lead work, moss in the valleys, chipped slates: from the owner's roof photos. */
const slateWear=`
  vec2 slateAt=vHallPos.xz-vec2(2.103,-5.477);
  float slateS=dot(slateAt,vec2(.944,.330)),slateV=dot(slateAt,vec2(-.330,.944));
  float slateMain=step(abs(slateS),7.3)*step(abs(slateV),4.4)*step(8.7,vHallPos.y);
  float slateRun=hallFbm(vec3(slateS*3.,vHallPos.y*.25,slateV*.25));
  float slateWash=smoothstep(1.7,.9,abs(slateS))*smoothstep(12.9,12.2,vHallPos.y)*.55*step(slateV,0.);
  slateWash+=(smoothstep(.55,.2,abs(slateS+3.57))+smoothstep(.55,.2,abs(slateS+.05))+smoothstep(.55,.2,abs(slateS-3.5)))*smoothstep(12.2,11.4,vHallPos.y)*.5*step(slateV,0.);
  slateWash+=smoothstep(.9,.1,7.3-abs(slateS))*.5;
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.21,.225,.24),clamp(slateMain*slateWash*smoothstep(.3,.62,slateRun)+smoothstep(.62,.8,slateRun)*.22,0.,.75));
  float slateGreen=slateMain*step(slateV,0.)*smoothstep(12.2,9.6,vHallPos.y)*smoothstep(.48,.68,hallFbm(vec3(slateS*1.6,vHallPos.y*.5,3.)));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.085,.095,.022),slateGreen*.6);
  diffuseColor.rgb*=1.-.75*step(.965,hallHash(hallId+9.))*step(hallIn,.45)*step(.3,fract(hallX))*step(fract(hallX),.6)*(1.-hallFar);`

/** Old wavy panes over an imagined room: curtains and blinds upstairs, a cafe behind the arches. */
function glass(){
  const m=new T.MeshStandardMaterial({color:0x000000,roughness:.015,metalness:0})
  m.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nattribute vec4 pane;varying vec4 vPane;varying vec3 vHallPos;varying vec3 vHallNormal;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvPane=pane;vHallPos=position;vHallNormal=normal;')
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nvarying vec4 vPane;varying vec3 vHallPos;varying vec3 vHallNormal;'+noiseGLSL+roomGLSL)
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance=hallRoom();')
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        {vec3 p=vHallPos*vec3(5.,3.2,5.);
        normal=normalize(normal+(vec3(hallNoise(p),hallNoise(p+19.),hallNoise(p+41.))-.5)*.045);}`)
      .replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\nmaterial.specularColor=vec3(.09);material.specularColorBlended=vec3(.09);material.specularF90=1.;\nif(vPane.z>450.){material.specularColorBlended=vec3(0.);material.specularF90=0.;}else if(vPane.z<50.){material.specularColorBlended=vec3(.012);material.specularF90=.04;material.roughness=.7;}')
  }
  m.customProgramCacheKey=()=>'hall-glass'
  return m
}

const roomGLSL=`
  vec3 hallRoom(){
    float kind=floor(vPane.z/100.+.001),w=vPane.z-kind*100.,h=vPane.w;
    float x=-vPane.x,y=vPane.y;
    vec3 n=normalize(vHallNormal),t=normalize(vec3(n.z,0.,-n.x));
    vec3 seed=floor((vHallPos-t*x-vec3(0.,y,0.))*3.+.5);
    float a=hallHash(seed),b=hallHash(seed+5.),c=hallHash(seed+11.);
    if(kind>3.5&&kind<4.5){                                   // notice board: pinned sheets on green felt
      vec2 q=vec2(x,y)*vec2(4.6,3.4)+.5,cell=floor(q),f=fract(q);
      float paper=step(.12,f.x)*step(f.x,.86)*step(.1,f.y)*step(f.y,.9)*step(.28,hallHash(vec3(cell,a)));
      float type=step(.35,fract(f.y*11.))*step(.2,f.x)*step(f.x,.2+.55*hallHash(vec3(cell,floor(f.y*11.))));
      return mix(vec3(.012,.05,.03),vec3(.55,.53,.46)*(1.-type*.6),paper);
    }
    vec3 ray=normalize(vHallPos-cameraPosition);
    vec3 d=vec3(dot(ray,t),ray.y,max(dot(ray,-n),.03));
    bool cafe=(kind>1.5&&kind<2.5)||kind>4.5;
    vec3 lo=vec3(-w*.5-(cafe?.5:.3),cafe?-.5:-.9,0.),hi=vec3(w*.5+(cafe?.5:.3),h+(cafe?.6:.45),cafe?4.6:2.8+c);
    vec3 from=vec3(x,y,0.);
    vec3 far=(mix(lo,hi,step(0.,d))-from)/(d+1e-5);
    float dist=min(min(far.x,far.y),far.z);
    vec3 p=from+d*dist;
    vec3 wall=a<.4?vec3(.42,.34,.22):a<.7?vec3(.3,.32,.3):vec3(.45,.43,.38);
    vec3 col=wall;
    if(dist==far.y)col=d.y>0.?vec3(.5,.48,.43):vec3(.12,.065,.03)*(.8+.4*step(.5,fract(p.x*7.)));
    else if(dist==far.x)col=wall*.65;
    else{                                           // back wall: a door, shelves or a picture
      if(cafe){
        float shelf=step(1.4,p.y-lo.y)*step(p.y-lo.y,2.5);
        col=mix(wall,vec3(.14,.07,.03),shelf);
        col=mix(col,vec3(.35,.3,.22)*hallHash(vec3(floor(p.x*9.),floor(p.y*2.6),a))*1.6,shelf*step(.3,fract(p.y*2.6))*step(.25,fract(p.x*9.)));
      }else col=mix(wall,vec3(.14,.08,.04),step(abs(p.x-(b-.5)*w),.4)*step(p.y-lo.y,2.1));
    }
    float depth=smoothstep(0.,hi.z,p.z);
    float light=mix(.3,.07,depth)*(cafe?1.25:1.);
    col*=light;
    if(cafe){
      // counter, then two rows of tables and chair backs, each at its own depth
      for(int i=0;i<3;i++){
        float z=i==0?3.1:i==1?1.9:.8;
        float s=z/d.z;
        if(s>dist)continue;
        vec3 q=from+d*s;
        float up=q.y-lo.y;
        if(i==0){
          if(up<1.1&&q.x*(b>.5?1.:-1.)>-.3){col=mix(vec3(.09,.045,.02),vec3(.22,.2,.17),step(1.02,up))*.8;dist=s;}
        }else{
          float k=(q.x+b*3.+float(i)*.7)/1.25,f=abs(fract(k)-.5)*1.25;
          bool table=(up>.72&&up<.77&&f<.34)||(up<.72&&f<.03);
          bool chair=abs(f-.46)<.09&&((up>.42&&up<.9&&f>.42)||up<.46);
          if(table||chair){col=(table?vec3(.2,.11,.05):vec3(.04,.035,.03))*(i==2?.55:.35);dist=s;}
        }
      }
      // pendant lamps
      float s=1.7/d.z;
      if(s<dist){
        vec3 q=from+d*s;
        float k=(q.x+a*2.)/.9,f=(fract(k)-.5)*.9;
        float lamp=length(vec2(f,(q.y-(h*.72))*1.3));
        col+=vec3(1.3,.75,.32)*smoothstep(.09,.05,lamp)+vec3(.12,.07,.03)*smoothstep(.4,0.,lamp);
        if(q.y>h*.72&&abs(f)<.006)col*=.3;
      }
    }else if(kind>.5&&kind<1.5){
      // curtains tied back, or a half-drawn blind, just behind the glass
      float s=.13/d.z;vec3 q=from+d*s;
      float u=q.x/w+.5,v=q.y/h;
      if(c<.55){
        float open=.14+.14*b-.1*smoothstep(.0,.35,v)*(1.-smoothstep(.35,.7,v));
        if(u<open||u>1.-open){
          float fold=.65+.35*sin(u*w*75.+hallNoise(vec3(u*9.,v*2.,a))*4.);
          col=(a<.5?vec3(.36,.3,.2):vec3(.16,.06,.05))*fold*.55;
        }
      }else if(c<.85&&v>.45+.4*b)col=vec3(.5,.46,.36)*.42*(.93+.07*sin(v*h*60.));
    }
    if(kind<.5||(kind>2.5&&kind<3.5))col*=.2;
    if(kind>4.5)col*=.4;
    return col;
  }`

/** Materials keyed by the names used in Working/build_hall.py. */
export async function hallMaterials(){
  const [brick,stone,baked]=await Promise.all([scan('brick',1.4),scan('stone',1.2),lightMap('light_hall',1)])
  const std=(p:T.MeshStandardMaterialParameters)=>new T.MeshStandardMaterial({...p,...baked})
  const grain=(k:number,size=.5)=>{
    const t=stone.normalMap.clone()
    t.repeat.set(1/size,1/size)
    return {normalMap:t,normalScale:new T.Vector2(k,k)}
  }
  const paint=(key:string,hex:number,roughness:number,o:Partial<Surface>={},p:T.MeshStandardMaterialParameters={})=>
    surface(std({color:hex,roughness,...grain(.18,.35),...p}),key,{vary:.25,grime:.6,streak:.25,soot:.2,f90:1,
      colour:`diffuseColor.rgb*=.9+.2*hallNoise(vHallPos*vec3(30.,3.,30.));hallRough=${roughness.toFixed(2)}+.25*hallNoise(vHallPos*6.);`,...o})
  const clay={head:brickGLSL,vary:.3,grime:.55,streak:.22,soot:.3}
  const fired=()=>std({...brick,color:0xffffff,roughness:1})
  return {
    brick:surface(fired(),'brick',{...clay,colour:wallGLSL}),
    darkbrick:surface(fired(),'darkbrick',{...clay,vertex:archVertex,moss:.2,colour:archGLSL('vec3(.046,.028,.023)*(.4+hallLum*5.)')}),
    terracotta:surface(fired(),'terracotta',{...clay,vertex:archVertex,moss:.25,lichen:.15,colour:archGLSL('diffuseColor.rgb*hallGain*(hallHash(hallId)<.7?vec3(1.,.95,.95):vec3(1.15,1.2,1.15))')}),
    // Pale dressed stone: the scan supplies only a faint grain.
    stone:surface(std({...stone,color:0xffffff,roughness:1}),'stone',{vary:.35,grime:.6,streak:.45,soot:.5,moss:.45,lichen:.4,
      colour:`float hallSeam=dot(diffuseColor.rgb,vec3(.3,.6,.1));
        vec3 hallBlock=floor(vec3(vHallPos.x*1.7,vHallPos.y*3.3,vHallPos.z*1.7));
        diffuseColor.rgb=vec3(.42,.345,.225)*(.7+.8*hallSeam)*(.92+.16*hallHash(hallBlock));`}),
    slate:surface(std({color:0xffffff,...grain(.12,.6),metalness:0}),'slate',{colour:slateGLSL+slateWear,vary:.2,streak:.12,moss:.06,f90:.15}),
    // Old wooden shingles of the spire: grey-brown, mossy towards the top.
    shingle:surface(std({color:0xffffff,...grain(.3,.4),metalness:0}),'shingle',{colour:slateGLSL.replaceAll('/.15)','/.17)').replaceAll('/.24','/.15').replace('*.24)','*.15)').replace('vec3(.056,.062,.07),vec3(.092,.098,.105)','vec3(.068,.056,.041),vec3(.15,.128,.095)')+'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.14,.03),smoothstep(.5,.75,hallFbm(vHallPos*3.))*smoothstep(18.,21.5,vHallPos.y)*.8);',vary:.4,streak:.2,f90:.2}),
    glass:glass(),
    white:paint('white',0xc4c1b4,.45),
    // Sloping brick tops and aprons: burnt, damp and mossy.
    oldbrick:surface(fired(),'oldbrick',{...clay,moss:.8,lichen:.35,streak:.4,colour:wallGLSL+'diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.42,.4,.42),vec3(.05,.038,.03),.35);'}),
    // Dull buff brick of the north bands and the toothed rows.
    buff:surface(fired(),'buff',{...clay,moss:.15,colour:'float hallLum=dot(diffuseColor.rgb,vec3(.3,.6,.1));diffuseColor.rgb=vec3(.34,.265,.15)*(.55+hallLum*2.6)*(.85+.3*hallHash(floor(vHallPos*vec3(4.3,14.3,4.3))));'}),
    // Weathered mouldings, cornices and copings: brown-grey, stained and mossy.
    ledge:surface(std({...stone,color:0xffffff,roughness:1}),'ledge',{vary:.35,grime:.3,streak:.3,soot:.35,moss:.55,lichen:.35,
      colour:`float hallSeam=dot(diffuseColor.rgb,vec3(.3,.6,.1));
        diffuseColor.rgb=mix(vec3(.33,.275,.18),vec3(.19,.165,.115),smoothstep(.42,.7,hallFbm(vHallPos*3.1)+.2*max(hallUp,0.)))*(.7+.8*hallSeam);`}),
    pipe:paint('pipe',0x2c5143,.5),
    green:paint('green',0x1f4f44,.5),
    teal:paint('teal',0x1c4a4a,.45),
    iron:paint('iron',0x17181a,.4,{colour:`float rust=smoothstep(.62,.8,hallFbm(vHallPos*9.));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.09,.03,.012),rust);hallRough=mix(.35,.85,rust);`},{metalness:.55}),
    lead:paint('lead',0x767b80,.55,{lichen:.25,streak:.35,colour:`diffuseColor.rgb*=.7+.6*hallFbm(vHallPos*vec3(2.5,8.,2.5));
      hallRough=.42+.3*hallNoise(vHallPos*4.);`},{metalness:.35}),
    props:surface(std({color:0xffffff,vertexColors:true,roughness:.65,side:T.DoubleSide,...grain(.3,.35)}),'props',{vary:.3,f90:.3,floor:.75,
      colour:`diffuseColor.rgb*=.8+.4*hallNoise(vHallPos*37.);`}),
  } as Record<string,T.MeshStandardMaterial>
}

/** Turns the pane data Blender stored in the two texture coordinate sets into one attribute. */
export function paneAttribute(g:T.BufferGeometry){
  const {uv,uv1}=g.attributes
  const pane=new Float32Array(4*uv.count)
  for(let i=0;i<uv.count;i++)pane.set([uv.getX(i),1-uv.getY(i),uv1.getX(i),1-uv1.getY(i)],i*4)
  g.setAttribute('pane',new T.BufferAttribute(pane,4))
}

/** Rain streaks below each sill; `sills` holds x, y, z, along x/z, out x/z and width per window. */
export function sillStreaks(sills:number[]){
  const position:number[]=[],uv:number[]=[],index:number[]=[]
  for(let i=0;i<sills.length;i+=8){
    const [x,y,z,dx,dz,nx,nz,w]=sills.slice(i,i+8)
    const k=position.length/3,drop=.75
    for(const [s,t] of [[-.5,0],[.5,0],[-.5,1],[.5,1]]){
      position.push(x+dx*w*s-nx*.012,y-drop*t,z+dz*w*s-nz*.012)
      uv.push((s+.5)*w+i,t)
    }
    index.push(k,k+2,k+1,k+1,k+2,k+3)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(index)
  return new T.Mesh(g,new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:noiseGLSL+`
      varying vec2 vUv;
      void main(){
        float run=smoothstep(.35,.85,hallNoise(vec3(vUv.x*11.,vUv.y*1.5,0.))*.7+hallNoise(vec3(vUv.x*37.,vUv.y*4.,3.))*.3);
        gl_FragColor=vec4(.012,.01,.006,run*(1.-vUv.y)*.55);
      }`
  }))
}

/** Metre texture coordinates from each face: horizontal along the wall or slope, then up it. */
export function metreUVs(g:T.BufferGeometry){
  const {position:p,normal:n}=g.attributes
  const uv=new Float32Array(2*p.count)
  const own=g.attributes.uv
  for(let i=0;i<p.count;i++){
    if(own&&own.getX(i)>50){uv[i*2]=own.getX(i);uv[i*2+1]=own.getY(i);continue}
    const nx=n.getX(i),ny=n.getY(i),nz=n.getZ(i),a=Math.hypot(nx,nz)
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    if(a<.02){uv[i*2]=x;uv[i*2+1]=-z;continue}
    const tx=nz/a,tz=-nx/a
    uv[i*2]=x*tx+z*tz
    uv[i*2+1]=Math.abs(ny)<.05?y:x*ny*tz+y*(nz*tx-nx*tz)-z*ny*tx
  }
  g.setAttribute('uv',new T.BufferAttribute(uv,2))
}
