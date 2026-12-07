import { BufferAttribute, Color, type BufferGeometry } from 'three';

/** Replace green cloth vertex colors, preserving embroidery and the garment's shading. */
export function recolorUniform(source: BufferGeometry, tint: string) {
  const colors = source.getAttribute('color');
  if (!colors) return source;
  const geo = source.clone();
  const result: number[] = [];
  const tone = new Color(tint);
  const pixel = new Color();
  for (let i = 0; i < colors.count; i++) {
    pixel.setRGB(colors.getX(i), colors.getY(i), colors.getZ(i));
    if (pixel.g > pixel.r * 1.08 && pixel.g > pixel.b * 1.08) {
      pixel.copy(tone).multiplyScalar(Math.min(1.27, .5 + pixel.g * 2.65));
    }
    result.push(pixel.r, pixel.g, pixel.b);
    if (colors.itemSize === 4) result.push(colors.getW(i));
  }
  geo.setAttribute('color', new BufferAttribute(new Float32Array(result), colors.itemSize));
  return geo;
}
