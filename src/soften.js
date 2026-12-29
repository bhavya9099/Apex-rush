// Softer shadow edges: three.js takes five samples round each spot, too few to blur widely without going grainy.
// Eight costs about what five does; twelve cost more and could not be told from eight.
import * as THREE from 'three';

const FIVE = /shadow = \(\s*texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( 0, 5, phi \) \* radius[\s\S]*?vogelDiskSample\( 4, 5, phi \)[\s\S]*?\) \* 0\.2;/;
const EIGHT = `shadow = 0.0;
				for ( int i = 0; i < 8; i ++ ) shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, 8, phi ) * radius, shadowCoord.z ) );
				shadow /= 8.0;`;
const MARK = 'vogelDiskSample( i, 8, phi )';

// Call before anything is compiled. False (and nothing changed) if three.js's shadow code is not the one this knows.
export function softenShadows(chunks = THREE.ShaderChunk) {
  const code = chunks.shadowmap_pars_fragment;
  if (code.includes(MARK)) return true;
  if (!FIVE.test(code)) return false;
  chunks.shadowmap_pars_fragment = code.replace(FIVE, EIGHT);
  return true;
}
