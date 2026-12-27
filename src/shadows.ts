import * as T from 'three'

/**
 * Percentage-closer soft shadows for the one directional sun: sharp where the caster is close,
 * softer the further the shadow falls. Replaces three's unfiltered (basic) shadow lookup.
 * `width` is the shadow camera's width and `depth` its near-to-far range, both in metres.
 */
export function softShadows(width:number,depth:number){
  const chunk=T.ShaderChunk.shadowmap_pars_fragment
  // The last getShadow before the sun-cascade helpers is the basic one.
  const end=chunk.search(/#endif\s+#if NUM_SUN_LIGHT_SHADOWS > 0\s+float getSunShadow/)
  const start=chunk.lastIndexOf('float getShadow(',end)
  if(end<0||start<0)throw new Error('three.js shadow shader has changed')
  T.ShaderChunk.shadowmap_pars_fragment=chunk.slice(0,start)+`
    float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
      shadowCoord.xyz /= shadowCoord.w;
      shadowCoord.z += shadowBias;
      if( shadowCoord.x < 0. || shadowCoord.x > 1. || shadowCoord.y < 0. || shadowCoord.y > 1. || shadowCoord.z > 1. ) return 1.;
      float spin = 6.2832 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) );
      float texel = 1. / shadowMapSize.x, search = .22 / ${width.toFixed(2)};
      float sum = 0., found = 0.;
      for( int i = 0; i < 12; i ++ ) {
        float a = float( i ) * 2.39996 + spin, r = sqrt( ( float( i ) + .5 ) / 12. );
        float z = textureLod( shadowMap, shadowCoord.xy + vec2( cos( a ), sin( a ) ) * r * search, 0. ).r;
        if( z < shadowCoord.z ) { sum += z; found += 1.; }
      }
      if( found == 0. ) return 1.;
      // The sun is half a degree wide; a little more reads better at this scale.
      float gap = ( shadowCoord.z - sum / found ) * ${depth.toFixed(2)};
      float radius = clamp( gap * .009 / ${width.toFixed(2)}, texel * 1.3, search );
      float lit = 0.;
      for( int i = 0; i < 24; i ++ ) {
        float a = float( i ) * 2.39996 + spin, r = sqrt( ( float( i ) + .5 ) / 24. );
        lit += step( shadowCoord.z, textureLod( shadowMap, shadowCoord.xy + vec2( cos( a ), sin( a ) ) * r * radius, 0. ).r );
      }
      return mix( 1., lit / 24., shadowIntensity );
    }
  `+chunk.slice(end)
}
