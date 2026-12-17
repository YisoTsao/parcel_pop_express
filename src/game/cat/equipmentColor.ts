import { BufferAttribute, Color, MeshStandardMaterial, MeshPhysicalMaterial, type BufferGeometry, type Material } from 'three';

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

const greenish = (color: Color) => color.g > color.r * 1.08 && color.g > color.b * 1.08;

/**
 * Material-coloured garments (no vertex colours, e.g. the postal apron) get the same recolour on their green
 * cloth materials: a clone tinted with the brightness the vertex path would give. Thread and brass stay as they are.
 * Returns the material to use (the source itself when nothing is green); the caller disposes clones.
 */
export function recolorMaterial(source: Material, tint: string): Material {
  if (!(source instanceof MeshStandardMaterial) || !greenish(source.color)) return source;
  const material = source.clone();
  const tone = new Color(tint);
  // Material colours are darker than baked vertex colours (lighting does the shading), so start brighter.
  material.color.copy(tone).multiplyScalar(Math.min(1.2, .9 + source.color.g * 1.6));
  if (material instanceof MeshPhysicalMaterial && source instanceof MeshPhysicalMaterial && greenish(source.sheenColor)) {
    material.sheenColor.copy(tone).multiplyScalar(.12);
  }
  return material;
}
