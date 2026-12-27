import * as THREE from 'three';
import { distanceToHall } from './site';
import { sampleTerrain, terrainBounds } from './levels';
import { bakedOnly, lightMap, noiseGLSL } from './materials';
import light from './light.json';

// The sky is drawn this much brighter than its file; the haze on the ground has to match.
export const SKY_GAIN = 1.25;

export function groundY(x: number, z: number): number {
  return sampleTerrain(x, z);
}

// Pale stone slabs with a skirt of setts round the walls, all in metres so nothing repeats.
const pavingGLSL = `
  vec2 hallP = vec2(vHallGround.x * .944 + vHallGround.z * .33, -vHallGround.x * .33 + vHallGround.z * .944);
  float hallD = vHallDistance;
  float hallSetts = step(hallD, 1.2);
  vec2 hallCell = mix(vec2(.62, .3), vec2(.2, .125), hallSetts);
  float hallRow = floor(hallP.y / hallCell.y);
  float hallX = hallP.x / hallCell.x + hallHash(vec3(hallRow, 2., 7.));
  vec3 hallId = vec3(floor(hallX), hallRow, hallSetts);
  vec2 hallIn = vec2(fract(hallX), fract(hallP.y / hallCell.y)) * hallCell;
  vec2 hallEdge = min(hallIn, hallCell - hallIn);
  float hallPx = max(fwidth(hallP.x), fwidth(hallP.y));
  float hallE = min(hallEdge.x, hallEdge.y) + (hallNoise(vec3(hallP * 40., 0.)) - .5) * .003;
  float hallFar = smoothstep(.04, .25, hallPx);
  // joints thinner than a pixel fade by the share of it they cover
  float hallJoint = (1. - smoothstep(.004, .004 + hallPx, hallE)) * min(1., .012 / hallPx);
  float hallTone = mix(hallHash(hallId), .5, hallFar);
  vec3 hallC = mix(vec3(.265, .222, .16), vec3(.375, .322, .235), hallTone);
  if (hallSetts > .5) hallC = mix(vec3(.3, .235, .165), vec3(.36, .285, .2), hallTone);
  hallC *= 1. + .12 * (hallNoise(vec3(hallP * 90., 1.)) - .5) * (1. - hallFar);
  hallC *= .97 + .06 * hallFbm(vec3(hallP * .23, 4.));
  diffuseColor.rgb = mix(hallC, hallC * .45, hallJoint);
  vec2 hallLip = sign(hallIn - hallCell * .5) * (1. - smoothstep(vec2(.003), vec2(.014), hallEdge));
  vec2 hallTilt = (hallLip * .2 + (vec2(hallHash(hallId + 5.), hallHash(hallId + 6.)) - .5) * mix(.006, .06, hallSetts)) * (1. - hallFar);
`;

export async function createGround(sky: THREE.Texture, normalMap: THREE.Texture): Promise<THREE.Mesh> {
  // Fine near the hall, coarse out to the horizon.
  const centreX = (terrainBounds.minX + terrainBounds.maxX) / 2, centreZ = (terrainBounds.minZ + terrainBounds.maxZ) / 2;
  const axis = (centre: number) => {
    const out: number[] = [];
    for (let v = -46; v <= 46; v += .75) out.push(centre + v);
    for (let v = 50, s = 4; v < 280; s *= 1.3, v += s) { out.push(centre + v); out.unshift(centre - v); }
    return out;
  };
  const xs = axis(centreX), zs = axis(centreZ);
  const positions: number[] = [], uv: number[] = [], planUv: number[] = [], hallDistance: number[] = [];
  for (const z of zs) for (const x of xs) {
    positions.push(x, groundY(x, z), z);
    uv.push(x, -z);
    planUv.push((x + light.ground) / (2 * light.ground), (-z + light.ground) / (2 * light.ground));
    hallDistance.push(distanceToHall(x, z));
  }
  const indices: number[] = [];
  for (let row = 0; row < zs.length - 1; row++) {
    for (let column = 0; column < xs.length - 1; column++) {
      const a = row * xs.length + column;
      const b = a + xs.length;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('uv1', new THREE.Float32BufferAttribute(planUv, 2));
  geometry.setAttribute('hallDistance', new THREE.Float32BufferAttribute(hallDistance, 1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const baked = await lightMap('light_ground', 0);
  // uses uv1; the image's top row is north, as baked
  baked.lightMap.channel = 1;
  const grain = normalMap.clone();
  grain.repeat.set(1, 1);
  const material = new THREE.MeshStandardMaterial({ ...baked, normalMap: grain, normalScale: new THREE.Vector2(.5, .5), roughness: .86, fog: false });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.hallSky = material.userData.hallSky ??= { value: sky };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float hallDistance;\nvarying float vHallDistance;\nvarying vec3 vHallGround;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHallDistance = hallDistance;\nvHallGround = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D hallSky;
        varying float vHallDistance;
        varying vec3 vHallGround;` + noiseGLSL)
      .replace('#include <map_fragment>', pavingGLSL)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal + mat3(viewMatrix) * vec3(hallTilt.x * .944 - hallTilt.y * .33, 0., hallTilt.x * .33 + hallTilt.y * .944));`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularF90 = .25;')
      // Haze thickens with distance until the paving is the sky's own horizon colour.
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        vec3 hallView = normalize(vHallGround - cameraPosition);
        vec2 hallUv = vec2(atan(hallView.z, hallView.x) * 0.15915494 + 0.5, 0.5);
        float hallMist = smoothstep(24., 58., vHallDistance + (hallFbm(vec3(vHallGround.xz * .12, 2.)) - .5) * 9.);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, textureLod(hallSky, hallUv, 0.0).rgb * ${SKY_GAIN}, hallMist);`);
    bakedOnly(shader);
  };
  material.customProgramCacheKey = () => 'town-hall-paving';

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Ground';
  mesh.receiveShadow = true;
  return mesh;
}
