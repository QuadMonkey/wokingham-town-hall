import * as T from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'

/**
 * Loads the CC0 sky, turns it so its sun sits at `bearing` degrees from north, and replaces
 * everything below the horizon with the horizon colour so misted ground can fade into it.
 */
export async function loadSky(renderer:T.WebGLRenderer,bearing:number){
  const loader=new HDRLoader()
  loader.setDataType(T.FloatType)
  const hdr=await loader.loadAsync(import.meta.env.BASE_URL+'textures/sky.hdr')
  const {width:w,height:h,data}=hdr.image as {width:number,height:number,data:Float32Array}
  const lum=(i:number)=>data[i]*.2126+data[i+1]*.7152+data[i+2]*.0722
  let best=0
  for(let i=0;i<w*h*4;i+=4)if(lum(i)>lum(best))best=i
  const sunColumn=(best/4)%w,sunRow=Math.floor(best/4/w)
  const elevation=(.5-(sunRow+.5)/h)*Math.PI
  // three maps column u to the direction (cos, sin) of (u - .5) turns, measured from +x towards +z.
  const wanted=Math.round(((bearing-90)/360+.5)*w)
  const shift=((wanted-sunColumn)%w+w)%w

  // Average colour just above the horizon for each column, smoothed round the full circle.
  const band=[0,1,2].map(c=>Float32Array.from({length:w},(_,x)=>{
    let sum=0
    for(let y=Math.round(h*.465);y<h*.49;y++)sum+=Math.min(3,data[(y*w+x)*4+c])
    return sum/(Math.round(h*.49-h*.465)||1)
  }))
  const smooth=band.map(row=>Float32Array.from(row,(_,x)=>{
    let sum=0
    for(let k=-60;k<=60;k+=6)sum+=row[(x+k+w)%w]
    return sum/21
  }))
  // Pale morning haze: the same all round so the horizon shows no bands, a touch warmer towards the sun.
  smooth.forEach((row,c)=>row.forEach((_,x)=>{
    const towards=Math.cos((x-wanted+shift)/w*2*Math.PI-shift/w*2*Math.PI)*.5+.5
    row[x]=[.7,.76,.86][c]+[.07,.04,.01][c]*towards**3
  }))

  const sky=new Float32Array(data.length),light=new Float32Array(data.length)
  for(let y=0;y<h;y++){
    const up=.5-(y+.5)/h // fraction of half a turn above the horizon
    // a bank of morning mist a few metres deep round the horizon
    const mist=1-T.MathUtils.smoothstep(up,0,.055)
    for(let x=0;x<w;x++){
      const from=(y*w+x)*4,sx=(x+shift)%w,to=(y*w+sx)*4
      // A camera holds back the blue: draw the clear sky paler than the file has it.
      const pale=lum(from)
      for(let c=0;c<3;c++)sky[to+c]=(data[from+c]+(pale-data[from+c])*.55)*(1-mist)+smooth[c][x]*mist
      sky[to+3]=1
      // Reflection copy: no sun disc (the directional light supplies it), ground below the horizon.
      const cap=Math.min(1,4/(lum(from)+1e-5))
      for(let c=0;c<3;c++)light[to+c]=up>.012?data[from+c]*cap:[.17,.14,.12][c]
      light[to+3]=1
    }
  }
  const texture=(pixels:Float32Array)=>{
    const t=new T.DataTexture(pixels,w,h,T.RGBAFormat,T.FloatType)
    t.mapping=T.EquirectangularReflectionMapping
    t.colorSpace=T.LinearSRGBColorSpace
    t.flipY=true
    t.minFilter=t.magFilter=T.LinearFilter
    t.needsUpdate=true
    return t
  }
  const lightTexture=texture(light)
  const pmrem=new T.PMREMGenerator(renderer)
  const environment=pmrem.fromEquirectangular(lightTexture).texture
  pmrem.dispose()
  lightTexture.dispose()
  hdr.dispose()

  const azimuth=T.MathUtils.degToRad(bearing)
  return {
    background:texture(sky),
    environment,
    haze:new T.Color().setRGB(.7,.72,.76),
    sunDirection:new T.Vector3(Math.cos(elevation)*Math.sin(azimuth),Math.sin(elevation),-Math.cos(elevation)*Math.cos(azimuth))
  }
}
