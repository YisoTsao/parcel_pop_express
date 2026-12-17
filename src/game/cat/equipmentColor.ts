import { BufferAttribute, Color, MeshPhysicalMaterial, MeshStandardMaterial, type BufferGeometry } from 'three';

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
    if (greenCloth(pixel)) {
      pixel.copy(tone).multiplyScalar(Math.min(1.27, .5 + pixel.g * 2.65));
    }
    result.push(pixel.r, pixel.g, pixel.b);
    if (colors.itemSize === 4) result.push(colors.getW(i));
  }
  geo.setAttribute('color', new BufferAttribute(new Float32Array(result), colors.itemSize));
  return geo;
}

function greenCloth(color: Color) {
  return color.g > color.r * 1.08 && color.g > color.b * 1.08;
}

/** The apron export uses solid fabric materials with normal maps instead of vertex colors. */
export function recolorUniformMaterial(source: MeshStandardMaterial, tint: string) {
  if (!greenCloth(source.color)) return source;
  const material = source.clone();
  material.color.set(tint).multiplyScalar(Math.min(1.27, .64 + source.color.g * 2.65));
  if (material instanceof MeshPhysicalMaterial && greenCloth(material.sheenColor)) {
    material.sheenColor.copy(material.color).multiplyScalar(.18);
  }
  return material;
}
