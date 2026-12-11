import { readFileSync } from 'node:fs';
import { Texture } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
export const DRONE_FILE = new URL('../public/models/drone.glb', import.meta.url);
export const DRONE_ASSET_JSON = new URL('../docs/art/drone/asset.json', import.meta.url);
export const droneBytes = () => readFileSync(DRONE_FILE);
export const droneAssetMeta = (): any => JSON.parse(readFileSync(DRONE_ASSET_JSON, 'utf8'));

/** The GLB's JSON chunk, as written by scripts/drone/build.py. */
export function droneJson(): any {
  const b = droneBytes(), n = b.readUInt32LE(12);
  return JSON.parse(b.subarray(20, 20 + n).toString('utf8'));
}

/** Node tests inspect geometry and material bindings; images are stubbed like tests/load-cannon.ts. */
export async function loadDrone() {
  const b = droneBytes();
  const loader = new GLTFLoader();
  loader.register(parser => ({
    name: 'NodeImageMetadata',
    loadTexture: async (index: number) => {
      const texture = new Texture();
      texture.name = parser.json.textures[index].name ?? parser.json.images[parser.json.textures[index].source].name;
      return texture;
    },
  }));
  return loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
}
