import * as T from 'three';
import { Kit, bakeStatic, bush, fence, flowerClump, handCart, lampPost, mailbox, parcel, stonePath } from '../render3d/kitbash';
import { cottageModel } from './houseModels';

/**
 * Homestead lot for the expansion overview (GAME_LOOP_REDESIGN §7.7): a floating grass island
 * with the cottage of the given stage and the yard features that stage unlocks.
 */
function place<TNode extends T.Object3D>(g: T.Group, node: TNode, x: number, y: number, z: number, angle = 0) {
  node.position.set(x, y, z);
  node.rotation.y = angle;
  g.add(node);
  return node;
}

export const LOT_RADIUS = 4.4;

function island(k: Kit) {
  const g = new T.Group();
  place(g, k.cyl(LOT_RADIUS, LOT_RADIUS, .32, '#9DB07B', 'leaf', 44), 0, -.16, 0);
  place(g, k.cyl(LOT_RADIUS + .02, LOT_RADIUS - .25, .22, '#7E6248', 'stone', 44), 0, -.42, 0);
  place(g, k.cyl(LOT_RADIUS - .25, 1.6, 1.5, '#8E6E52', 'stone', 22), 0, -1.27, 0);
  for (const [x, z, s] of [[-3.1, 1.9, .5], [2.2, -3.3, .42], [3.6, .6, .36]] as const) {
    const rock = k.ball(s, '#B7AA95', 'stone', 1.3, .55, 1);
    place(g, rock, x, .02, z);
  }
  return g;
}

function yard(k: Kit, level: number) {
  const g = new T.Group();
  place(g, stonePath(k, [0, 1.75], [0, level >= 6 ? 4.2 : 3.5], .65, 11), 0, 0, 0);
  place(g, bush(k, 23, .8), -2.9, 0, -1.9);
  place(g, flowerClump(k, 31), -1.2, 0, 2.2);
  if (level >= 2) place(g, fence(k, 5), -2.25, 0, -3.15);
  if (level >= 3) place(g, mailbox(k), 1.25, 0, 2.85, -.4);
  if (level >= 5) {
    // Lv.5 garden: pond, flower beds and an arbor.
    const pond = k.cyl(1.0, 1.0, .05, '#8EC3CF', 'glass', 32);
    pond.scale.set(1, 1, .68);
    place(g, k.cyl(1.1, 1.12, .07, '#C8BCA8', 'stone', 32), 2.7, .02, 2.0).scale.set(1, 1, .7);
    place(g, pond, 2.7, .06, 2.0);
    for (const [x, z, seed, tone] of [[1.9, 2.9, 5, '#F2B8A8'], [3.6, 1.4, 8, '#FFF2AB'], [3.4, 2.8, 12, '#F6E7C8']] as const) {
      place(g, flowerClump(k, seed, tone), x, 0, z);
    }
    for (const x of [-3.2, -2.2]) place(g, k.box(.12, 1.6, .12, '#B57E4C', 'wood', .03), x, .8, 2.4);
    place(g, k.box(1.3, .12, .5, '#91A783', 'leaf', .05), -2.7, 1.62, 2.4);
    place(g, flowerClump(k, 17, '#F2B8A8'), -2.7, 1.62, 2.4);
  }
  if (level >= 6) {
    // Lv.6: lamp-lit path and a parcel cart toward the post office.
    place(g, lampPost(k), -.85, 0, 3.7);
    place(g, lampPost(k), .85, 0, 3.7);
    place(g, handCart(k), -3.0, 0, .3, .6);
  }
  return g;
}

/** Island, cottage and yard for one house stage, baked into one mesh per material. */
export function lotModel(k: Kit, level: number) {
  const g = new T.Group();
  g.name = `Lot${level}`;
  g.add(island(k));
  g.add(cottageModel(k, level));
  g.add(yard(k, level));
  return bakeStatic(g, k);
}

/** Where the next stage's addition goes; the scaffold and crates stand there. */
const SITE: Record<number, [number, number, number]> = { 2: [2.15, 0, .2], 3: [0, 0, 2.1], 4: [-2.0, 0, .1], 5: [2.6, 0, 2.0], 6: [0, 0, 3.6] };

export function constructionSite(k: Kit, nextLevel: number) {
  const g = new T.Group();
  g.name = 'ConstructionSite';
  const [x, , z] = SITE[nextLevel] ?? [2.4, 0, 2];
  const tall = nextLevel === 3 || nextLevel === 4 ? 3.1 : 2.1;
  for (const dx of [-.7, .7]) for (const dz of [-.55, .55]) place(g, k.cyl(.045, .045, tall, '#C9A06A', 'wood', 6), x + dx, tall / 2, z + dz);
  for (const y of [tall * .45, tall * .9]) {
    place(g, k.box(1.6, .06, .5, '#B57E4C', 'wood', .02), x, y, z + .55);
    place(g, k.box(1.5, .04, .04, '#A77C4A', 'wood', .01), x, y - .3, z - .55);
  }
  const brace = k.box(1.7, .04, .04, '#A77C4A', 'wood', .01);
  brace.rotation.z = Math.atan2(tall * .45, 1.4);
  place(g, brace, x, tall * .45, z + .58);
  place(g, parcel(k, .5), x + 1.15, 0, z + .5, .3);
  place(g, parcel(k, .42, '#A77C4A'), x + 1.25, 0, z - .05, -.2);
  place(g, parcel(k, .36), x + 1.18, .39, z + .45, .5);
  return bakeStatic(g, k);
}

/** Next stage as a translucent blueprint over the current lot. */
export function blueprintModel(k: Kit, level: number) {
  // Pushed back in depth so faces shared with the current cottage stay hidden behind it; only the addition shows.
  const ghost = k.own(new T.MeshBasicMaterial({
    color: '#86BEDD', transparent: true, opacity: .42, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 8,
  }));
  const g = new T.Group();
  g.add(cottageModel(k, level));
  g.add(yard(k, level));
  const baked = bakeStatic(g, k);
  baked.traverse(node => {
    if (node instanceof T.Mesh) {
      node.material = ghost;
      node.castShadow = false;
      node.receiveShadow = false;
      node.renderOrder = 2;
    }
  });
  return { node: baked, material: ghost };
}

/** A stage that is not open yet: survey stakes and a rope ring mark where it will be built. */
export function surveyStakes(k: Kit, nextLevel: number) {
  const g = new T.Group();
  g.name = 'SurveyStakes';
  const [x, , z] = SITE[nextLevel] ?? [2.4, 0, 2];
  const corners: [number, number][] = [[-.75, -.6], [.75, -.6], [.75, .6], [-.75, .6]];
  for (const [dx, dz] of corners) {
    place(g, k.box(.08, .5, .08, '#C9A06A', 'wood', .015), x + dx, .25, z + dz);
    place(g, k.box(.1, .06, .1, '#C65D42', 'paint', .01), x + dx, .49, z + dz);
  }
  corners.forEach(([dx, dz], i) => {
    const [nx, nz] = corners[(i + 1) % 4]!;
    const length = Math.hypot(nx - dx, nz - dz);
    const rope = k.box(length, .022, .022, '#EAD9B5', 'fabric', .005);
    place(g, rope, x + (dx + nx) / 2, .4, z + (dz + nz) / 2, -Math.atan2(nz - dz, nx - dx));
  });
  place(g, k.box(.06, .9, .06, '#B57E4C', 'wood', .015), x + 1.05, .45, z + .7);
  place(g, k.box(.62, .4, .05, '#F6E7C8', 'card', .02), x + 1.05, .82, z + .73);
  return bakeStatic(g, k);
}
