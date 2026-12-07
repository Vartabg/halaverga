import { DataTexture, NoColorSpace, RGBAFormat, UnsignedByteType, Vector2 } from 'three';

let fallback: DataTexture | null = null;
/** Neutral 1x1 cloud texture (opaque mid-ash) used only if Water renders before Sky mounts. */
export function fallbackCloudTexture(): DataTexture {
  if (!fallback) {
    fallback = new DataTexture(new Uint8Array([140, 128, 128, 255]), 1, 1, RGBAFormat, UnsignedByteType);
    fallback.colorSpace = NoColorSpace;
    fallback.needsUpdate = true;
  }
  return fallback;
}

/** Shared link so Water reflects the exact same drifting ash cloud ceiling Sky renders, with zero extra texture generation. */
export const cloudLink: { texture: DataTexture | null; readonly wind: Vector2 } = {
  texture: null,
  wind: new Vector2(),
};
