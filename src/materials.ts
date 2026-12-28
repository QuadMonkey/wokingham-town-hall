import * as T from 'three'
import light from './light.json'

// Stone is a CC0 scan from Poly Haven (see ATTRIBUTION.md); the brick is English bond laid from faces cut out of
// the owner's photos (Working/make_brick.py). Tone variation, dark courses and weathering are laid over them in
// the shader; slates and paving are drawn there.
const loader=new T.TextureLoader()
const url=(name:string)=>import.meta.env.BASE_URL+'textures/'+name+'.jpg'

async function scan(name:string,width:number,height=width,lift=0){
  const [map,normalMap,arm]=await Promise.all(['diff','nor','arm'].map(k=>loader.loadAsync(url(name+'_'+k))))
  for(const t of [map,normalMap,arm]){
    t.wrapS=t.wrapT=T.RepeatWrapping
    t.repeat.set(1/width,1/height)
    t.offset.y=lift/height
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

// Cornish-type granite: slivers of 2-5 mm lying every way, in the fountain's own frame for stains and shade.
const graniteGLSL=`
  vec2 hallCut=vec2(0.);   // slope of the cut letters
  float hallShade=0.;   // soot-dark inside the lower opening, so it takes no sky shine either
  const vec3 NICHE=vec3(-5.56,-.04,-12.624),MOUTH=vec3(-5.55,1.082,-12.657);
  const vec2 OUT=vec2(.331,-.944),RIGHT=vec2(-.944,-.331);
  vec3 hallTone(float id){return id<.05?vec3(.017,.023,.029):id<.27?vec3(.073,.096,.117):id<.64?vec3(.198,.248,.29):vec3(.37,.487,.583);}
  vec3 hallCrystal(vec3 q){
    vec3 i=floor(q),f=fract(q),s=step(.5,f)*2.-1.;
    float best=9.,next=9.,id=0.,id2=0.;
    for(int k=0;k<8;k++){
      vec3 o=vec3(float(k&1),float((k>>1)&1),float((k>>2)&1))*s,c=mod(i+o,289.);
      vec3 v=o+vec3(hallHash(c),hallHash(c+31.1),hallHash(c+67.7))*.8+.1-f;
      vec3 axis=normalize(vec3(hallHash(c+7.3),hallHash(c+19.9),hallHash(c+43.1))-.5);
      float along=dot(v,axis),d=sqrt(max(dot(v,v)-.72*along*along,0.)),h=hallHash(c+113.5);
      if(d<best){next=best;id2=id;best=d;id=h;}else if(d<next){next=d;id2=h;}
    }
    return mix(hallTone(id),hallTone(id2),.5*(1.-smoothstep(0.,.16,next-best)));
  }
  // The date 1881 (photo 42): x = distance into a stroke of the cut (0..1), yz = way to its middle.
  vec3 hallStroke(vec2 p,vec2 a,vec2 b,float w){
    vec2 v=a+(b-a)*clamp(dot(p-a,b-a)/dot(b-a,b-a),0.,1.)-p;
    return vec3(max(0.,1.-length(v)/w),v/max(length(v),1e-4));
  }
  vec3 hallRing(vec2 p,vec2 c,vec2 r,float w){
    vec2 q=(p-c)/r;float d=(length(q)-1.)*min(r.x,r.y);
    return vec3(max(0.,1.-abs(d)/w),-sign(d)*normalize(q/r+1e-5));
  }
  vec3 hallDeeper(vec3 a,vec3 b){return a.x>b.x?a:b;}
  // returns the cut: x depth, yz slope toward the middle; faint = the two worn 1s
  vec3 hallDate(vec2 p,out float eight){
    vec3 one=vec3(0.),two=vec3(0.);
    for(int i=0;i<2;i++){
      vec2 q=p-vec2(i==0?-.146:.110,0.);
      one=hallDeeper(one,hallDeeper(hallStroke(q,vec2(0.,.002),vec2(0.,.073),.0085),
        hallDeeper(hallStroke(q,vec2(0.,.073),vec2(-.019,.069),.006),hallStroke(q,vec2(0.,.073),vec2(.012,.071),.005))));
      vec2 e=p-vec2(i==0?-.069:.035,0.);
      two=hallDeeper(two,hallDeeper(hallRing(e,vec2(0.,.0205),vec2(.0235,.0185),.0088),hallRing(e,vec2(0.,.0555),vec2(.0195,.0165),.008)));
    }
    eight=step(one.x,two.x);
    return two.x>=one.x?two:one;
  }
  vec3 hallGranite(vec3 pos){
    float a=dot(pos.xz-NICHE.xz,RIGHT),z=dot(pos.xz-NICHE.xz,OUT),h=pos.y-NICHE.y;
    // on the carving itself (proud of the niche back) the speckle is held back so the form reads
    float contrast=1.-.65*(1.-step(.24,abs(a)))*step(-.009,z)*step(1.04,h)*step(h,1.76)*step(z,.2);
    vec3 q=pos/.0036;
    vec3 speck=hallCrystal(q+(vec3(hallNoise(q*1.9),hallNoise(q*1.9+9.),hallNoise(q*1.9+23.))-.5)*.8);
    speck=mix(speck,vec3(.198,.257,.306),1.-contrast*(1.-smoothstep(3.5,11.,distance(cameraPosition,pos))));
    speck*=.86+.28*hallFbm(pos*9.);
    // the niche is darker, streaked with rust and black where water runs
    float niche=(1.-smoothstep(.24,.265,abs(a)))*step(z,.13)*step(.9,h)*step(h,1.96);
    speck*=mix(1.,.66,niche);
    float rusty=smoothstep(.48,.72,hallFbm(vec3(pos.x*19.,pos.y*7.,pos.z*19.)))*(.35+.65*smoothstep(1.3,1.8,h));
    speck=mix(speck,speck*vec3(.82,.56,.36),niche*rusty);
    float black=smoothstep(.62,.76,hallFbm(vec3(pos.x*31.,pos.y*9.,pos.z*31.)+17.));
    speck*=1.-niche*black*.6;
    float green=smoothstep(.45,.7,hallFbm(pos*17.+5.))*(1.-smoothstep(1.04,1.18,h))*step(z,.13)*step(.9,h);
    speck*=mix(vec3(1.),vec3(.74,.82,.56),green*.8);
    // the open mouth, and the hollow between the legs
    vec3 m=(pos-MOUTH-vec3(0.,.006,0.))/vec3(.064,.042,.11);
    speck*=mix(.12,1.,smoothstep(.75,1.2,length(m)));
    float under=(1.-smoothstep(.274,.278,abs(a-.035)))*(1.-smoothstep(.398,.401,h));
    if(z>.99&&abs(a)<.27&&h>.58&&h<.72){
      float eight;
      vec3 cut=hallDate(vec2(a-.047,h-.616)+(vec2(hallNoise(pos*140.),hallNoise(pos*140.+5.))-.5)*.004,eight);
      float deep=smoothstep(0.,.5,cut.x)*mix(.68,1.,eight)*(.65+.55*hallNoise(pos*55.));
      vec2 wall=cut.yz*deep*(1.-smoothstep(.35,.8,cut.x));
      hallCut=wall*1.1;
      speck*=1.-deep*.34-max(0.,-wall.y)*.45;        // the upper side of the cut holds shadow
      speck=mix(speck,speck*vec3(.66,.72,.42),deep*eight*smoothstep(.28,.62,hallNoise(pos*30.+2.)));
    }
    hallShade=under*(1.-smoothstep(.98,1.078,z))*(1.-.85*step(h,.14)*step(.81,z));   // the front kerb catches the light
    speck=mix(speck,speck*vec3(.075,.062,.05),hallShade);
    return speck;
  }`

type Surface={
  colour:string  // runs after the colour map; may set hallRough, hallBump (tangent, up) and use hallOpen, hallBroad
  head?:string,vary?:number,grime?:number,streak?:number,moss?:number,lichen?:number,soot?:number,f90?:number,floor?:number,f0?:number|string
}

function surface<M extends T.MeshStandardMaterial>(m:M,key:string,o:Surface){
  const n=(v?:number)=>(v??0).toFixed(3)
  m.userData.hallKey=key
  m.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec3 vHallPos;varying vec3 vHallNormal;varying vec2 vHallUv;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvHallPos=position;vHallNormal=normal;vHallUv=uv;')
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
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>\nmaterial.specularF90=${n(o.f90??.05)};material.specularColor*=${typeof o.f0==='string'?o.f0:n(o.f0??1)};`)
    bakedOnly(shader)
    // Leaf clumps shade themselves in the bake far more than real foliage does.
    if(o.floor)shader.fragmentShader=shader.fragmentShader.replace('irradiance += lightMapIrradiance;',`irradiance += max(lightMapIrradiance,vec3(${n(o.floor)}));`)
  }
  m.customProgramCacheKey=()=>'hall-'+key
  return m
}

// The brick texture is 1.72 x 1.68 m: 24 courses of 70 mm in English bond, a course of 215 mm stretchers and then
// one of 107.5 mm headers, arrises at v = course * .07 - .0014 (the model's courses). Blue of the arm map marks mortar.
// Coordinates above 50 along the wall belong to one cut brick: 100 * (brick + 1) + metres along it, metres across.
// Below -50 they are a turned frame for slanted brickwork (the model gives u < -500, see metreUVs): the same bond without dark courses.
const brickHead=(cut:boolean)=>`
  vec2 hallUv;
  const vec2 hallTile=vec2(1.72,1.68);
  void hallSetUv(){
    hallUv=vMapUv;
    if(vHallUv.x>50.){
      // one plain stretcher face for the whole piece
      float n=floor(vHallUv.x/100.+.5)-1.;
      vec2 local=vec2(vHallUv.x-100.*(n+1.),1.-vHallUv.y);
      vec2 face=vec2((mod(n*3.,8.)+.5)*.215,mod(n*5.,12.)*.14+.035);
      hallUv=(face+clamp(local*vec2(.6,.7),vec2(-.098,-.027),vec2(.098,.027)))/hallTile;
    }${cut?`else{
      // cut work and strips: joints between bricks in a course, never a course joint across them
      float wave=abs(fract(vHallUv.y/.14)*2.-1.);
      hallUv=vec2(vHallUv.x,.105+(wave-.5)*.044)/hallTile;
    }`:''}
  }
  #define vMapUv hallUv
  #define vNormalMapUv hallUv
  #define vRoughnessMapUv hallUv
  #define vAoMapUv hallUv
  // linear albedo of the mortar in the texture, and of what it is on the building
  const vec3 hallLime=vec3(.40,.33,.25);
  // the scan is pinker than the hall: measured against photos 18, 24 and 60
  const vec3 hallRed=vec3(.76,.49,.38);
  const vec3 hallBrickMean=vec3(.335,.122,.075);
  // freshly repointed, whiter joints: the street fronts facing south-east, below the first ledge
  float hallFront(vec3 p){
    vec2 a=vec2(15.6,-2.61),b=vec2(12.47,4.55),c=vec2(-1.18,13.69),q=p.xz;
    float d=min(distance(q,a+(b-a)*clamp(dot(q-a,b-a)/dot(b-a,b-a),0.,1.)),distance(q,b+(c-b)*clamp(dot(q-b,c-b)/dot(c-b,c-b),0.,1.)));
    return (1.-smoothstep(1.1,1.3,d))*(1.-smoothstep(4.3,4.4,p.y));
  }
  vec3 hallJoint(vec3 p){return mix(vec3(.3,.23,.16),vec3(.56,.47,.36),hallFront(p))*(.9+.2*hallNoise(p*2.3));}
  // one brick's own tone: gentle differences, a few plum or browner ones
  vec3 hallShade(vec3 id){
    float r=hallHash(id),k=hallHash(id+17.3);
    vec3 t=vec3(.87+.26*k);
    if(r<.05)t*=vec3(.68,.66,.76);else if(r<.14)t*=vec3(.84,.82,.86);else if(r<.24)t*=vec3(1.1,1.18,1.05);
    return t;
  }
  // Courses counted up the walls in photos 18, 34, 52, 57 and 61; metreUVs puts each on its own row.
  float hallIs(float row,float n){return step(abs(row-n),.5);}
  // the hall and its corners, north of the porches, have two more dark courses (photo 50)
  float hallHigh(vec3 p){return step(p.z,mix(-4.15,4.3,(p.x+12.5)/25.));}
  float hallCourse(float row,float yard){
    if(yard>.5)return hallIs(row,9.)+hallIs(row,18.)+hallIs(row,20.)+hallIs(row,36.)+hallIs(row,43.);
    return hallIs(row,9.)+hallIs(row,18.)+hallIs(row,20.)+hallIs(row,36.)+hallIs(row,56.)+hallIs(row,62.)+hallIs(row,67.)
      +hallIs(row,70.)+hallIs(row,78.)+hallIs(row,82.)+hallIs(row,92.)+hallIs(row,95.)+hallIs(row,104.);
  }
  // round lichen spots: one, at most, in each cell
  float hallDots(vec2 uv,float cell,float radius,float share){
    vec2 c=floor(uv/cell);
    vec3 id=vec3(c,cell*100.);
    if(hallHash(id)>share)return 0.;
    float r=radius*(.25+.75*hallHash(id+1.)*hallHash(id+2.)),px=length(fwidth(uv))*.7;
    vec2 at=(c+.5)*cell+(vec2(hallHash(id+3.),hallHash(id+4.))-.5)*max(cell-2.*r,0.);
    return 1.-smoothstep(r-px,r+px,distance(uv,at));
  }
  // blue-black brick, some browner, worn through to brown-red in patches
  vec3 hallBurnt(vec3 c,vec3 id,vec3 p,float wear){
    float detail=clamp(dot(c,vec3(.3,.6,.1))/dot(hallBrickMean,vec3(.3,.6,.1)),.5,1.6);
    float k=hallHash(id+9.);
    vec3 dark=k<.3?vec3(.062,.038,.029):k<.55?vec3(.052,.038,.048):k<.82?vec3(.043,.041,.043):vec3(.044,.053,.072);
    dark*=(.75+.5*hallHash(id+4.))*(.45+.55*detail);
    return mix(dark,vec3(.16,.064,.042)*detail,smoothstep(.6,.76,hallFbm(p*vec3(31.,47.,31.)))*wear*.85);
  }`
const brickStart=`
  float hallMortar=texture2D(roughnessMap,vRoughnessMapUv).b;
  float hallPiece=step(50.,vHallUv.x),hallTurned=step(vHallUv.x,-50.);
  hallMortar*=1.-hallPiece;
  float hallRow=floor((vHallUv.y+.0014)/.07);
  float hallLong=1.-mod(hallRow,2.);
  float hallCol=floor((vHallUv.x-(1.-hallLong)*.05375)/mix(.1075,.215,hallLong));
  vec3 hallId=hallPiece>0.?vec3(floor(vHallUv.x/100.+.5),71.,5.):vec3(hallCol,hallRow,3.);
  float hallSoft=hallPiece>0.?0.:smoothstep(.02,.09,max(fwidth(vHallUv.x),fwidth(vHallUv.y)));`

const wallGLSL=brickStart+`
  vec3 hallTone=mix(hallShade(hallId),vec3(.97),hallSoft*.7);
  diffuseColor.rgb=diffuseColor.rgb*mix(hallTone*hallRed,vec3(1.),hallMortar)+(hallJoint(vHallPos)-hallLime)*hallMortar;
  // damp dirt low down
  diffuseColor.rgb*=mix(1.,.82+.3*hallNoise(vHallPos*9.),(1.-smoothstep(.6,.95,hallAbove))*(1.-hallMortar));
  // dark courses, unevenly spaced and broken by the odd browner brick; filtered over a pixel so they do not crawl
  {float wall=step(abs(hallUp),.3)*step(.1,vHallPos.y)*step(vHallPos.y,8.32)*(1.-hallPiece)*(1.-hallTurned);
  // the curved courtyard wall has fewer
  float yard=step(.05,(vHallPos.z-13.5)*.934-(vHallPos.x+1.5)*.358)*step(vHallPos.y,4.5+1.8*step(distance(vHallPos.xz,vec2(-12.36,14.46)),2.6));
  float at=(vHallUv.y+.0014)/.07,px=max(fwidth(vHallUv.y)/.07,.001),dark=0.;
  for(int i=-1;i<2;i++){
    float row=floor(at)+float(i);
    dark+=(hallCourse(row,yard)+(hallIs(row,35.)+hallIs(row,40.))*hallHigh(vHallPos)*step(dot(vHallNormal,vec3(-.33,0.,-.944)),.98))*clamp((min(at+px*.5,row+1.)-max(at-px*.5,row))/px,0.,1.);
  }
  dark*=wall;
  if(dark>0.){
    vec3 burnt=hallBurnt(diffuseColor.rgb,hallId,vHallPos,.35);
    if(hallHash(hallId+9.)>.93)burnt=diffuseColor.rgb*.55;
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(burnt,diffuseColor.rgb*.75,hallMortar),dark);
    hallRough=mix(.85,mix(hallHash(hallId+9.)>.82?.55:.85,.9,hallMortar),dark);
  }}
  // sooty chimneys: the tall ones above the roof, and the six lower stacks where they stand
  float hallSoot=smoothstep(12.2,12.8,vHallPos.y);
  vec2 hallAt=vHallPos.xz;
  float hallStack=min(min(min(distance(hallAt,vec2(-8.58,-3.05)),distance(hallAt,vec2(-15.85,5.41))),min(distance(hallAt,vec2(-2.99,11.88)),distance(hallAt,vec2(2.38,10.57)))),
    min(distance(hallAt,vec2(-3.36,-1.15)),distance(hallAt,vec2(3.41,1.2))));
  hallSoot=max(hallSoot,step(hallStack,1.2)*smoothstep(8.7,9.3,vHallPos.y));
  float hallStreet=min(distance(hallAt,vec2(7.92,7.11)),distance(hallAt,vec2(1.78,11.15)));   // the two street-front stacks, sooty down to the parapet
  hallSoot=max(hallSoot,step(hallStreet,1.3)*smoothstep(8.35,8.8,vHallPos.y));
  diffuseColor.rgb*=1.-.3*step(hallStreet,1.3)*smoothstep(8.35,8.8,vHallPos.y);
  diffuseColor.rgb=mix(diffuseColor.rgb,mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.3,.6,.1))),.2)*vec3(.4,.36,.36),hallSoot);
`

// Cut pieces and strips of dark, red and buff brick: tint replaces the brick colour, joints stay mortar.
const cutGLSL=(tint:string)=>brickStart+`
  if(hallPiece<1.)hallId=vec3(floor((vHallUv.x-.05375)/.1075),floor(vHallPos.y/.21),9.);
  vec3 hallClay=${tint};
  diffuseColor.rgb=mix(hallClay,hallJoint(vHallPos)*(.9+.2*hallNoise(vHallPos*90.)),hallMortar);
`

// The foot of the wall is worn: buff goes dull grey, and moss takes hold next to the ground.
const footGLSL=(dull:number)=>`
  {float low=1.-smoothstep(.45,.75,hallAbove);
  diffuseColor.rgb*=mix(vec3(1.),vec3(.5,.54,.58),low*${dull.toFixed(2)});
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.3,.6,.1))),low*${(.45*dull).toFixed(2)});
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.035,.04,.014),(1.-smoothstep(.05,.4,hallAbove))*smoothstep(.45,.7,hallFbm(vHallPos*6.+2.))*.8);}
`

// Sloping brick tops and aprons are burnt, damp and mossy; the upright panels are ordinary brick, a little duller.
const oldGLSL=wallGLSL+`
  {float slope=smoothstep(.1,.2,hallUp),detail=clamp(dot(diffuseColor.rgb,vec3(.3,.6,.1))/.19,.4,1.6);
  vec3 old=mix(vec3(.07,.036,.027),vec3(.047,.041,.031),smoothstep(.35,.7,hallFbm(vHallPos*4.)))*(.45+.55*detail)*(.6+.8*hallHash(hallId+2.));
  old=mix(old,vec3(.022,.018,.013),hallMortar);
  old=mix(old,vec3(.032,.034,.008)*(.6+.8*hallNoise(vHallPos*55.)),smoothstep(.52,.72,hallFbm(vHallPos*7.+5.))*.85);
  float cluster=smoothstep(.3,.65,hallFbm(vHallPos*6.+31.));
  float spot=max(hallDots(vHallUv,.03,.0125,cluster*.55),hallDots(vHallUv+7.3,.012,.0045,cluster*.6));
  spot=mix(spot,cluster*.13,smoothstep(.006,.02,length(fwidth(vHallUv))));
  old=mix(old,vec3(.36,.37,.33)*(.75+.5*hallNoise(vHallPos*90.)),spot*.5*(1.-.93*step(4.0,vHallPos.y)*step(vHallPos.y,5.4)));   // the sills over the north ledge are barely spotted
  old=mix(old,vec3(.018,.028,.007),smoothstep(.45,.62,hallFbm(vHallPos*2.6+9.))*step(4.0,vHallPos.y)*step(vHallPos.y,5.4)*.9);   // moss patches on those sills
  diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.84,.85,.87),old,slope);}
`

const slateGLSL=`
  float hallRow=floor(vHallUv.y/.2);
  float hallX=vHallUv.x/.25+mod(hallRow,2.)*.5;
  vec3 hallId=vec3(floor(hallX),hallRow,0.);
  float hallIn=fract(vHallUv.y/.2);
  float hallPx=max(fwidth(vHallUv.x),fwidth(vHallUv.y));
  float hallFar=smoothstep(.01,.06,hallPx);
  float hallTone=mix(hallHash(hallId+3.),.5,hallFar);
  diffuseColor.rgb=mix(vec3(.013,.016,.022),vec3(.04,.046,.058),hallTone)*diffuse;
  float hallSlot=1.-smoothstep(.006,.006+hallPx,min(fract(hallX),1.-fract(hallX))*.24);
  float hallLap=1.-smoothstep(0.,.07+hallPx*4.,hallIn);
  diffuseColor.rgb*=1.-(hallLap*.72+hallSlot*.6)*(1.-hallFar*.6);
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
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.15,.163,.18),clamp(slateMain*slateWash*smoothstep(.3,.62,slateRun)+smoothstep(.62,.8,slateRun)*.22,0.,.4));
  float slateGreen=slateMain*step(slateV,0.)*smoothstep(12.2,9.6,vHallPos.y)*smoothstep(.48,.68,hallFbm(vec3(slateS*1.6,vHallPos.y*.5,3.)));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.085,.095,.022),slateGreen*.6);
  diffuseColor.rgb*=1.-.75*step(.965,hallHash(hallId+9.))*step(hallIn,.45)*step(.3,fract(hallX))*step(fract(hallX),.6)*(1.-hallFar);`

/** Old wavy panes, plain and dark: nothing behind the glass is modelled. */
function glass(){
  const m=new T.MeshStandardMaterial({color:0x000000,roughness:.015,metalness:0})
  m.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nattribute vec4 pane;varying vec4 vPane;varying vec3 vHallPos;varying vec3 vHallNormal;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvPane=pane;vHallPos=position;vHallNormal=normal;')
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nvarying vec4 vPane;varying vec3 vHallPos;varying vec3 vHallNormal;'+noiseGLSL)
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance=vec3(.011,.013,.015)*(.6+.8*vPane.y/max(vPane.w,.1));')
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        {vec3 p=vHallPos*vec3(5.,3.2,5.);
        normal=normalize(normal+(vec3(hallNoise(p),hallNoise(p+19.),hallNoise(p+41.))-.5)*.045);}`)
      .replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\nfloat hallSky=mix(.35,1.,smoothstep(3.,4.2,vHallPos.y));material.specularColor=vec3(.09*hallSky);material.specularColorBlended=vec3(.09*hallSky);material.specularF90=hallSky; // street level mirrors buildings, not sky\nif(vPane.z>450.){material.specularColorBlended=vec3(.02);material.specularF90=.2;}else if(vPane.z<50.){material.specularColorBlended=vec3(.012);material.specularF90=.04;material.roughness=.7;}')
  }
  m.customProgramCacheKey=()=>'hall-glass'
  return m
}

/** Materials keyed by the names used in Working/build_hall.py. */
export async function hallMaterials(){
  const [brick,stone,baked,signs,...plaques]=await Promise.all([scan('brick',1.72,1.68,.0014),scan('stone',1.2),lightMap('light_hall',1),loader.loadAsync(url('signs')),
    ...['plaques','plaques_nor','plaques_arm'].map(n=>loader.loadAsync(url(n)))])
  for(const t of plaques){t.flipY=false;t.anisotropy=16}
  const [plaqueMap,plaqueNor,plaqueArm]=plaques
  plaqueMap.colorSpace=T.SRGBColorSpace
  signs.colorSpace=T.SRGBColorSpace
  signs.flipY=false
  signs.anisotropy=16
  const std=(p:T.MeshStandardMaterialParameters)=>new T.MeshStandardMaterial({...p,...baked})
  const grain=(k:number,size=.5)=>{
    const t=stone.normalMap.clone()
    t.repeat.set(1/size,1/size)
    return {normalMap:t,normalScale:new T.Vector2(k,k)}
  }
  const paint=(key:string,hex:number,roughness:number,o:Partial<Surface>={},p:T.MeshStandardMaterialParameters={})=>
    surface(std({color:hex,roughness,...grain(.12,.35),...p}),key,{vary:.05,grime:.2,streak:.08,soot:.08,f90:1,
      colour:`diffuseColor.rgb*=.98+.04*hallNoise(vHallPos*vec3(30.,3.,30.));hallRough=${roughness.toFixed(2)}+.25*hallNoise(vHallPos*6.);`,...o})
  const clay={vary:.3,grime:.55,streak:.22,soot:.3}
  const fired=(key:string,colour:string,o:Partial<Surface>={},cut=false)=>{
    const m=surface(std({...brick,color:0xffffff,roughness:1}),key,{...clay,colour,...o})
    const compile=m.onBeforeCompile
    m.onBeforeCompile=(shader,renderer)=>{
      compile.call(m,shader,renderer)
      // cut and rubbed bricks are smoother than wall brick
      shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\nnormal=normalize(mix(normal,nonPerturbedNormal,'+(cut?'.5':'.5*hallPiece')+'));')
      shader.fragmentShader=shader.fragmentShader.replace('void main() {',brickHead(cut)+'\nvoid main() {\n  hallSetUv();') // after the uv declarations
    }
    return m
  }
  return {
    brick:fired('brick',wallGLSL),
    darkbrick:fired('darkbrick',cutGLSL('hallBurnt(diffuseColor.rgb,hallId,vHallPos,mix(.35,.9,step(.8,hallHash(hallId+6.))))'),{moss:.2},true),
    terracotta:fired('terracotta',cutGLSL('diffuseColor.rgb*hallShade(hallId)*vec3(1.,.62,.45)')+footGLSL(.35),{moss:.25,lichen:.15},true),
    voussoir:fired('voussoir',cutGLSL('mix(vec3(.3,.25,.155),vec3(.13,.115,.08),smoothstep(.45,.75,hallFbm(vHallPos*4.))*(1.-hallOpen*.6))*(.7+.3*clamp(dot(diffuseColor.rgb,vec3(.3,.6,.1))/.19,.5,1.5))*(.85+.3*hallHash(hallId+1.))')+footGLSL(1),{vary:.15,soot:.2,streak:.1,grime:.35},true),
    // Pale dressed stone: the scan supplies only a faint grain.
    stone:surface(std({...stone,color:0xffffff,roughness:1}),'stone',{vary:.2,grime:.4,streak:.25,soot:.35,moss:.45,lichen:.25,
      colour:`float hallSeam=dot(diffuseColor.rgb,vec3(.3,.6,.1));
        vec3 hallBlock=floor(vec3(vHallPos.x*1.7,vHallPos.y*3.3,vHallPos.z*1.7));
        float hallNorth=smoothstep(.3,.8,-vHallNormal.z);
        diffuseColor.rgb=mix(vec3(.42,.33,.205),vec3(.32,.29,.23),hallNorth)*(.8+.5*hallSeam)*(.93+.14*hallHash(hallBlock));
        // north front hoods and pier panels: weathered grey-buff, rough
        float hallGrey=hallNorth*step(2.3,vHallPos.y)*step(vHallPos.y,4.2);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.25,.235,.19)*(.62+.55*hallFbm(vHallPos*11.)+.35*hallNoise(vHallPos*70.)),hallGrey);`}),
    // Brass plates, name strips and the papers in the noticeboards (Working/make_plaques.py): engraving in the normal map, roughness and metal in arm.
    plaque:surface(std({map:plaqueMap,normalMap:plaqueNor,roughnessMap:plaqueArm,metalnessMap:plaqueArm,roughness:1,metalness:1}),'plaque',{colour:'',f90:.15}),
    // Carvings, shop lettering and frosted glass: the owner's own photographs, straightened (Working/make_signs.py).
    sign:surface(std({map:signs,roughness:.6}),'sign',{colour:'diffuseColor.rgb*=.8;'}),
    // Fountain: crystals of 3-6 mm in three greys and a few black, stains in the niche.
    granite:surface(std({color:0xffffff,roughness:.75}),'granite',{vary:.1,grime:.2,soot:.15,moss:.05,head:graniteGLSL,f0:'(1.-.95*hallShade)',
      colour:'diffuseColor.rgb=hallGranite(vHallPos);hallBump+=hallCut;'}),
    // Gloss post-office red of the telephone box: even, no weathering.
    gloss:surface(std({color:0x801a00,roughness:.42}),'gloss',{f90:.08,f0:.3,colour:'diffuseColor.rgb*=mix(vec3(1.),vec3(.8,.7,.7),smoothstep(.7,1.6,vHallPos.y));'}),
    slate:surface(std({color:0xffffff,...grain(.12,.6),metalness:0}),'slate',{colour:slateGLSL+slateWear,vary:.2,streak:.12,moss:.06,f90:.15}),
    // Small dark grey slates of the spire in close courses, a little lichen towards the top (photos 06, 30, 33).
    shingle:surface(std({color:0xffffff,...grain(.3,.4),metalness:0}),'shingle',{colour:slateGLSL.replaceAll('/.15)','/.13)').replaceAll('/.24','/.14').replace('*.24)','*.14)').replace('vec3(.013,.016,.022),vec3(.04,.046,.058)','vec3(.022,.023,.025),vec3(.07,.068,.064)')+'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.085,.082,.045),smoothstep(.55,.75,hallFbm(vHallPos*3.))*smoothstep(18.,21.5,vHallPos.y)*.5);',vary:.4,streak:.2,f90:.2}),
    glass:glass(),
    white:paint('white',0xe4e4df,.45),
    oldbrick:fired('oldbrick',oldGLSL,{moss:.45,streak:.4}),
    // Dull buff brick of the north bands and the toothed rows.
    buff:fired('buff',cutGLSL('mix(vec3(.43,.34,.2),vec3(.22,.175,.11),smoothstep(.45,.75,hallFbm(vHallPos*4.))*(1.-hallOpen*.6))*(.7+.3*clamp(dot(diffuseColor.rgb,vec3(.3,.6,.1))/.19,.5,1.5))*(.85+.3*hallHash(hallId+1.))')+footGLSL(1),{vary:.15,soot:.2,streak:.1,grime:.35},true),
    // Burnt brick of the bay roof: damp and dark, without the lichen of the other mossy slopes.
    roofbrick:fired('roofbrick',wallGLSL+'diffuseColor.rgb*=vec3(.2,.3,.34);',{moss:.3,streak:.3}),
    // Worn grey-red brick of the weatherings and foot courses.
    mossbrick:fired('mossbrick',wallGLSL+'diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.86,.9,.9),vec3(.075,.062,.045),.25*hallMortar+.75*smoothstep(.45,.75,hallFbm(vHallPos*3.)));',{moss:.45,lichen:.2,streak:.3}),
    // Weathered mouldings, cornices and copings: brown-grey, stained and mossy.
    ledge:surface(std({...stone,color:0xffffff,roughness:1}),'ledge',{vary:.2,grime:.2,streak:.15,soot:.2,moss:.55,lichen:.35,
      colour:`float hallSeam=dot(diffuseColor.rgb,vec3(.3,.6,.1));
        float hallWet=max(smoothstep(.15,.5,hallUp),smoothstep(.3,.8,-hallUp)*.75);
        hallWet=max(hallWet,smoothstep(.55,.75,hallFbm(vHallPos*3.1))*.45);
        diffuseColor.rgb=mix(vec3(.27,.235,.175),vec3(.055,.05,.042),hallWet)*(.75+.65*hallSeam);`}),
    // Lichen-black weathered stone on top of the cornices (photo 56), also the spire's lead-dark hips.
    cap:surface(std({...stone,color:0xffffff,roughness:1}),'cap',{vary:.35,grime:.3,streak:.3,soot:.35,f90:.15,
      colour:`float hallSeam=dot(diffuseColor.rgb,vec3(.3,.6,.1));
        diffuseColor.rgb=mix(vec3(.05,.048,.04),vec3(.17,.155,.115),smoothstep(.55,.75,hallFbm(vHallPos*9.)))*(.7+.8*hallSeam);`}),
    // The porch piers above their plaques: plain dark red brick (photo 64).
    pierbrick:fired('pierbrick',wallGLSL+'diffuseColor.rgb*=vec3(.62,.5,.55);',{moss:.15,lichen:.12}),
    // Near-black dark green balcony iron, matte so the sky does not grey it (photos 24, 63).
    railing:paint('railing',0x101c19,.6,{f90:.04,streak:0,soot:0},{metalness:1}),
    pipe:paint('pipe',0x1d4649,.5),
    green:paint('green',0x144b44,.6),
    teal:paint('teal',0xffffff,.45,{colour:`
      // blue east door (photo 64), green police door (photo 4), teal clock stage
      diffuseColor.rgb=vHallPos.y>5.?vec3(.0116,.0685,.0685):vHallPos.x>0.?vec3(.010,.056,.082):vec3(.009,.05,.05);
      diffuseColor.rgb*=.98+.04*hallNoise(vHallPos*vec3(30.,3.,30.));hallRough=.55+.2*hallNoise(vHallPos*6.);`}),
    iron:paint('iron',0x17181a,.4,{colour:`float rust=smoothstep(.62,.8,hallFbm(vHallPos*9.));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.09,.03,.012),rust);hallRough=mix(.35,.85,rust);`},{metalness:.55}),
    lead:paint('lead',0x4c5257,.55,{lichen:.25,streak:.35,colour:`diffuseColor.rgb*=.7+.6*hallFbm(vHallPos*vec3(2.5,8.,2.5));
      hallRough=.42+.3*hallNoise(vHallPos*4.);`},{metalness:.35}),
    props:surface(std({color:0xffffff,vertexColors:true,roughness:.65,side:T.DoubleSide,...grain(.3,.35)}),'props',{f0:'((vColor.r<.04&&vColor.r>vColor.g*1.3&&vColor.g<.025&&vHallPos.y<.45)?.05:1.)',vary:.3,f90:.3,floor:.75,
      colour:`diffuseColor.rgb*=.8+.4*hallNoise(vHallPos*37.);
        if(vColor.r<.04&&vColor.r>vColor.g*1.3&&vColor.g<.025)diffuseColor.rgb*=.45+1.3*hallNoise(vHallPos*85.)*hallNoise(vHallPos*31.+4.)+.4*hallNoise(vHallPos*200.);   // crumbs of soil
        if(vColor.r<.04&&vColor.r>vColor.g*1.3&&vColor.g<.025&&vHallPos.y<.45)diffuseColor.rgb*=.14;   // in the dark under the trough`}),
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
export function metreUVs(g:T.BufferGeometry,cut=false,brick=false){
  const {position:p,normal:n}=g.attributes
  const uv=new Float32Array(2*p.count)
  const own=g.attributes.uv
  for(let i=0;i<p.count;i++){
    if(own&&own.getX(i)>50){uv[i*2]=own.getX(i);uv[i*2+1]=own.getY(i);continue}
    // slanted brickwork: u = -(1000 + x), v = y in a turned frame, moved to a whole number of tiles below zero
    if(own&&own.getX(i)<-500){uv[i*2]=-own.getX(i)-1000-116*1.72;uv[i*2+1]=1-own.getY(i);continue}
    const nx=n.getX(i),ny=n.getY(i),nz=n.getZ(i),a=Math.hypot(nx,nz)
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    if(a<.02){uv[i*2]=x;uv[i*2+1]=-z;continue}
    const tx=nz/a,tz=-nx/a
    uv[i*2]=x*tx+z*tz
    uv[i*2+1]=Math.abs(ny)<.05?y:x*ny*tz+y*(nz*tx-nx*tz)-z*ny*tx
  }
  if(cut)singleBricks(g,uv)
  // the texture's courses are 70 mm and its stretchers 215; the building's are 75.5 (course 0 starts at -.144, see course() in build_hall.py) and 228
  if(brick)for(let i=0;i<uv.length;i+=2){
    if(uv[i]>50)continue
    const turned=uv[i]<-50,shift=turned?116*1.72:0
    uv[i]=(uv[i]+shift)/1.06-shift
    uv[i+1]=(uv[i+1]+(turned?0:.144))*.07/.0755-(turned?0:.0014)
  }
  g.setAttribute('uv',new T.BufferAttribute(uv,2))
}

/** Cut work narrower than a brick (chequers, teeth, short lengths of strip) shows one header face, never a joint across it. */
function singleBricks(g:T.BufferGeometry,uv:Float32Array){
  const count=g.index?.count??uv.length/2,from=uv.slice()
  for(let i=0;i<count;i+=3){
    const t=[0,1,2].map(k=>g.index?g.index.getX(i+k):i+k),u=t.map(k=>from[k*2])
    const lo=Math.min(...u),width=Math.max(...u)-lo
    if(width>.3||lo>50||lo<-50)continue
    const centre=lo+width/2,header=.05375+(Math.floor((centre-.05375)/.1075)+.5)*.1075
    for(const k of t)uv[k*2]=header+(from[k*2]-centre)*Math.min(1,.08/width)
  }
}
