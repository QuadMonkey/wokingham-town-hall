import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {runInNewContext} from 'node:vm'
import {sampleTerrain} from '../src/levels.ts'
import {ring} from '../src/site.ts'

const file=readFileSync(new URL('../public/hall.glb',import.meta.url))
const jsonLength=file.readUInt32LE(12)
const gltf=JSON.parse(file.toString('utf8',20,20+jsonLength))
const bin=file.subarray(28+jsonLength)

test('hall model stays within the laptop budget',()=>{
  let triangles=0,calls=0
  for(const mesh of gltf.meshes)for(const p of mesh.primitives){
    triangles+=gltf.accessors[p.indices].count/3
    calls++
  }
  assert.ok(triangles<1e6,String(triangles))
  assert.ok(calls<=30,String(calls))
})

test('walls reach below the sloping ground all round the collision outline',async()=>{
  const low:[number,number][]=[]
  const box:{DracoDecoderModule?:any}={}
  runInNewContext(readFileSync(new URL(import.meta.resolve('three/examples/jsm/libs/draco/gltf/draco_decoder.js')),'utf8')+';this.DracoDecoderModule=DracoDecoderModule',box)
  const draco=await box.DracoDecoderModule()
  for(const mesh of gltf.meshes)for(const p of mesh.primitives){
    const packed=p.extensions.KHR_draco_mesh_compression,view=gltf.bufferViews[packed.bufferView]
    const decoder=new draco.Decoder(),cloud=new draco.Mesh(),out=new draco.DracoFloat32Array()
    const start=view.byteOffset??0
    assert.ok(decoder.DecodeArrayToMesh(new Int8Array(bin.subarray(start,start+view.byteLength)),view.byteLength,cloud).ok())
    decoder.GetAttributeFloatForAllPoints(cloud,decoder.GetAttributeByUniqueId(cloud,packed.attributes.POSITION),out)
    for(let i=0;i<out.size();i+=3){
      const x=out.GetValue(i),y=out.GetValue(i+1),z=out.GetValue(i+2)
      if(y<sampleTerrain(x,z)-.3)low.push([x,z])
    }
  }
  for(const [x,z] of ring)assert.ok(low.some(([a,b])=>Math.hypot(a-x,b-z)<1.2),'no wall below ground near '+x+', '+z)
})
