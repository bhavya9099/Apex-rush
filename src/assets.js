// The photographed sky, ground, plants, rocks and the car. The build packs the files into the page,
// so nothing is fetched from the network; loadAssets unpacks them once at start.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

import carGlb from '../assets/car.glb';
import boulderGlb from '../assets/boulder.glb';
import coastRockGlb from '../assets/coast-rock.glb';
import envHdr from '../assets/env.hdr';
import sky from '../assets/sky.webp';
import sun from '../assets/sun.json';
import envSnow from '../assets/env-snow.hdr';
import skySnow from '../assets/sky-snow.webp';
import envRain from '../assets/env-rain.hdr';
import skyRain from '../assets/sky-rain.webp';
import suns from '../assets/suns.json';
import snow from '../assets/snow-color.webp';
import snowNormal from '../assets/snow-normal.webp';
import plantSizes from '../assets/plants.json';
import road from '../assets/asphalt_track-color.webp';
import roadNormal from '../assets/asphalt_track-normal.webp';
import grass from '../assets/rocky_terrain_02-color.webp';
import grassNormal from '../assets/rocky_terrain_02-normal.webp';
import dry from '../assets/aerial_grass_rock-color.webp';
import cliff from '../assets/rock_face-color.webp';
import cliffNormal from '../assets/rock_face-normal.webp';
import sand from '../assets/coast_sand_01-color.webp';
import sandNormal from '../assets/coast_sand_01-normal.webp';
import gravel from '../assets/gravelly_sand-color.webp';
import gravelNormal from '../assets/gravelly_sand-normal.webp';
import leafFir from '../assets/leaf-fir.webp';
import leafOak from '../assets/leaf-oak.webp';
import leafBroad from '../assets/leaf-broad.webp';
import barkFir from '../assets/bark-fir.webp';
import barkFirNormal from '../assets/bark-fir-normal.webp';
import barkOak from '../assets/bark-oak.webp';
import mountainBytes from '../assets/mountains.bin';
import mountainMeta from '../assets/mountains.json';
import tuft from '../assets/plant-grass.webp';

const COLOUR = { road, grass, dry, cliff, sand, gravel, snow };
const NORMAL = { road: roadNormal, grass: grassNormal, cliff: cliffNormal, sand: sandNormal, gravel: gravelNormal, snow: snowNormal };
const PLANTS = { grass: tuft };
const LEAVES = { fir: leafFir, oak: leafOak, broad: leafBroad };
const BARK = { fir: barkFir, oak: barkOak };

export async function loadAssets(renderer) {
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const images = new THREE.TextureLoader();
  const picture = async (url, colour = true, repeat = true) => {
    const t = await images.loadAsync(url);
    if (colour) t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = anisotropy;
    return t;
  };
  const many = async (urls, ...how) => Object.fromEntries(await Promise.all(Object.entries(urls).map(async ([name, url]) => [name, await picture(url, ...how)])));

  const models = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const model = async (bytes) => (await models.parseAsync(bytes.slice().buffer, '')).scene;

  const lightFrom = (bytes) => {
    const env = new HDRLoader().createDataTexture(bytes.slice().buffer);
    env.mapping = THREE.EquirectangularReflectionMapping;
    return env;
  };

  const [car, boulder, coastRock, colour, normal, plants, leaves, bark, firNormal, ...photos] = await Promise.all([
    model(carGlb), model(boulderGlb), model(coastRockGlb), many(COLOUR), many(NORMAL, false), many(PLANTS, true, false),
    many(LEAVES, true, false), many(BARK), picture(barkFirNormal, false), picture(sky), picture(skySnow), picture(skyRain),
  ]);
  // One sky for each map: the photograph, the high-range version that lights the scene, and where its sun is.
  const skies = {
    coast: { map: photos[0], env: lightFrom(envHdr), sun },
    snow: { map: photos[1], env: lightFrom(envSnow), sun: suns.snow },
    rain: { map: photos[2], env: lightFrom(envRain), sun: suns.rain },
  };
  return { car, boulder, coastRock, skies, colour, normal, plants, plantSizes, leaves, bark: { ...bark, firNormal }, mountains: { bytes: mountainBytes, meta: mountainMeta } };
}
