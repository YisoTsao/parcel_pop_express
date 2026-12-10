import * as T from 'three';
import { Kit, PAL, bakeStatic, brandSignTexture, bush, fence, flowerClump, flowerPot, handCart, lampPost, mailbox, parcel, stonePath } from '../render3d/kitbash';
import { lotModel } from '../cat/houseLot';
import { BUILDING_IDS, type BuildingId } from './townProgression';
import { buildingLevel, type TownSave } from './townSave';

/**
 * Forest town map (docs/TOWN_EXPANSION_SPEC.md §3, §7): the house lot in the middle, the post
 * office island in front and five building plots joined by stone paths. Kit props only, and the
 * whole map is baked into one mesh per material (PERFORMANCE_BUDGET).
 */
/** Yaw that turns a model's front (+z) toward the town map camera (view direction x 7.4, z 9.6). */
export const TOWN_FACING = Math.atan2(7.4, 9.6) * .6;

export type PlotState = 'built' | 'building' | 'open' | 'locked';

/** World [x, z] of each island centre and its radius. The house lot uses LOT_RADIUS 4.4 at the origin. */
export const TOWN_LAYOUT: Record<BuildingId | 'house' | 'post', { at: [number, number]; radius: number }> = {
  house: { at: [0, 0], radius: 4.4 },
  post: { at: [0, 8.4], radius: 3.1 },
  bakery: { at: [-7.6, 4.2], radius: 2.9 },
  depot: { at: [7.6, 4.2], radius: 2.9 },
  park: { at: [-8.2, -4.4], radius: 2.9 },
  florist: { at: [8.2, -4.4], radius: 2.9 },
  lighthouse: { at: [0, -9.4], radius: 2.9 },
};

/** Footprint of the whole map, for camera framing: [minX, maxX, minZ, maxZ]. */
export const TOWN_BOUNDS: [number, number, number, number] = (() => {
  const boxes = Object.values(TOWN_LAYOUT);
  return [
    Math.min(...boxes.map(b => b.at[0] - b.radius)), Math.max(...boxes.map(b => b.at[0] + b.radius)),
    Math.min(...boxes.map(b => b.at[1] - b.radius)), Math.max(...boxes.map(b => b.at[1] + b.radius)),
  ];
})();

function place<TNode extends T.Object3D>(g: T.Group, node: TNode, x: number, y: number, z: number, angle = 0) {
  node.position.set(x, y, z);
  node.rotation.y = angle;
  g.add(node);
  return node;
}

/** Floating grass island (same look as the house lot, any radius). */
function island(k: Kit, r: number, seed: number) {
  const g = new T.Group();
  place(g, k.cyl(r, r, .32, '#9DB07B', 'leaf', 36), 0, -.16, 0);
  place(g, k.cyl(r + .02, r - .2, .22, '#7E6248', 'stone', 36), 0, -.42, 0);
  place(g, k.cyl(r - .2, 1.1, 1.3, '#8E6E52', 'stone', 18), 0, -1.17, 0);
  const a = seed * 1.7;
  place(g, k.ball(.32, '#B7AA95', 'stone', 1.3, .55, 1), Math.cos(a) * (r - .5), .02, Math.sin(a) * (r - .5));
  return g;
}

interface ShopOptions { w: number; d: number; h: number; wall: string; roof: string; trim?: string }

/** A small gabled shop facing +z: walls, two-slope roof, door, two windows and a sign board. */
function shopHouse(k: Kit, o: ShopOptions) {
  const g = new T.Group();
  const trim = o.trim ?? PAL.woodDk;
  place(g, k.box(o.w + .2, .16, o.d + .2, PAL.stone, 'stone', .04), 0, .08, 0);
  place(g, k.box(o.w, o.h, o.d, o.wall, 'paint', .05), 0, .16 + o.h / 2, 0);
  const rise = o.w * .32;
  const slope = Math.hypot(o.w / 2 + .18, rise);
  const angle = Math.atan2(rise, o.w / 2 + .18);
  for (const side of [-1, 1]) {
    const panel = k.box(slope, .14, o.d + .36, o.roof, 'paint', .04);
    panel.rotation.z = -side * angle;
    place(g, panel, side * (o.w / 4 + .05), .16 + o.h + rise / 2 + .04, 0);
  }
  // gable infill so the roof is closed from the front
  const gable = k.box(o.w * .62, rise * .8, .1, o.wall, 'paint', .02);
  place(g, gable, 0, .16 + o.h + rise * .36, o.d / 2 - .06);
  place(g, k.box(.62, 1.05, .08, trim, 'wood', .03), 0, .16 + .525, o.d / 2 + .02);
  place(g, k.ball(.04, PAL.gold, 'metal'), .2, .7, o.d / 2 + .08);
  for (const x of [-o.w * .3, o.w * .3]) {
    place(g, k.box(.62, .55, .06, '#8EC3CF', 'glass', .02), x, .16 + o.h * .55, o.d / 2 + .01);
    place(g, k.box(.74, .08, .12, trim, 'wood', .02), x, .16 + o.h * .55 - .32, o.d / 2 + .05);
  }
  return g;
}

/** 麵包坊: cream walls, striped awning, chimney, loaf sign, display table and flour sacks. Lv.2 adds café tables. */
export function bakeryModel(k: Kit, level: number) {
  const g = new T.Group();
  g.name = `Bakery${level}`;
  const h = 1.55;
  g.add(shopHouse(k, { w: 2.5, d: 1.9, h, wall: '#F6E7C8', roof: '#C65D42', trim: '#8A5C37' }));
  // striped awning over the front
  for (let i = 0; i < 6; i++) {
    const stripe = k.box(.42, .06, .62, i % 2 ? '#FFF8EA' : '#D9735A', 'fabric', .02);
    stripe.rotation.x = .38;
    place(g, stripe, -1.05 + i * .42, .16 + h + .02, 1.18);
  }
  // chimney with a soft puff of oven smoke
  place(g, k.box(.34, .9, .34, '#B9614A', 'stone', .04), .7, .16 + h + .7, -.35);
  place(g, k.ball(.2, '#F4EFE6', 'fabric', 1.2, .9, 1.2), .72, .16 + h + 1.35, -.35);
  // loaf sign on a bracket
  place(g, k.box(.06, .06, .5, PAL.iron, 'metal', .01), -1.32, .16 + h - .1, 1.15);
  place(g, k.box(.66, .4, .06, PAL.kraft, 'wood', .03), -1.32, .16 + h - .38, 1.38, Math.PI / 2);
  place(g, k.ball(.17, '#C98A45', 'wood', 1.5, .8, 1), -1.27, .16 + h - .38, 1.38);
  // display table with loaves
  place(g, k.box(1.0, .08, .42, PAL.woodLt, 'wood', .02), .55, .55, 1.45);
  for (const x of [.2, .9]) place(g, k.box(.06, .5, .06, PAL.woodDk, 'wood', .01), x, .3, 1.45);
  for (const [x, s] of [[.25, 1], [.55, .85], [.85, 1.1]] as const) place(g, k.ball(.11, '#C98A45', 'wood', 1.6 * s, .75, 1), x, .66, 1.45);
  // flour sacks and a crate
  place(g, k.ball(.22, '#EFE3CB', 'fabric', 1, 1.2, 1), -.55, .26, 1.6);
  place(g, k.ball(.18, '#EFE3CB', 'fabric', 1, 1.2, 1), -.2, .22, 1.75);
  place(g, parcel(k, .34), 1.45, 0, .55, .3);
  place(g, flowerPot(k, 9, '#F2B8A8'), -1.5, 0, .2);
  if (level >= 2) {
    // café terrace: two round tables with parasols, flower boxes under the windows, a second chimney
    for (const [x, z, tone] of [[-1.55, 2.15, '#D9735A'], [.05, 2.3, '#7FA8C8']] as const) {
      place(g, k.cyl(.3, .3, .05, PAL.white, 'paint', 18), x, .62, z);
      place(g, k.cyl(.035, .035, 1.35, PAL.iron, 'metal', 6), x, .68, z);
      place(g, k.cyl(.04, .62, .3, tone, 'fabric', 12), x, 1.42, z);
      for (const dx of [-.42, .42]) place(g, k.box(.26, .38, .26, PAL.woodLt, 'wood', .03), x + dx, .19, z);
    }
    for (const x of [-.75, .75]) {
      place(g, k.box(.66, .16, .18, PAL.wood, 'wood', .02), x, .16 + h * .55 - .42, 1.08);
      place(g, flowerClump(k, 21 + x * 10, '#FFF2AB'), x, .16 + h * .55 - .34, 1.08);
    }
    place(g, k.box(.28, .7, .28, '#B9614A', 'stone', .04), -.7, .16 + h + .55, -.4);
  }
  return g;
}

/** 包裹驛站: blue-roofed sorting office with a loading dock, parcel chute and a delivery bike. Lv.2 adds a second bay and a clock. */
export function depotModel(k: Kit, level: number) {
  const g = new T.Group();
  g.name = `Depot${level}`;
  const h = 1.5;
  g.add(shopHouse(k, { w: 2.6, d: 1.9, h, wall: '#E7EEF2', roof: '#4F7FA0', trim: '#3E5F78' }));
  // red postal band and stamp-shaped sign
  place(g, k.box(2.62, .16, .04, '#C65D42', 'paint', .02), 0, .16 + h - .18, .97);
  place(g, k.box(.72, .46, .06, PAL.white, 'card', .03), 0, .16 + h + .42, .99);
  place(g, k.box(.56, .3, .02, '#C65D42', 'paint', .02), 0, .16 + h + .42, 1.03);
  // loading dock with roller door and parcels
  place(g, k.box(1.0, .3, .7, PAL.stone, 'stone', .03), 1.65, .15, .45);
  place(g, k.box(.06, .95, .7, '#3E5F78', 'paint', .02), 1.3, .62, .45);
  for (let i = 0; i < 5; i++) place(g, k.box(.9, .05, .02, '#9FB4C3', 'metal', .005), 1.68, .45 + i * .16, .8);
  for (const [x, y, z, s, r] of [[1.5, .3, .35, .34, .2], [1.85, .3, .55, .3, -.3], [1.65, .57, .4, .26, .5]] as const) place(g, parcel(k, s), x, y, z, r);
  // parcel chute from the side wall into a cart
  const chute = k.box(.32, .05, 1.0, '#9FB4C3', 'metal', .01);
  chute.rotation.x = -.5;
  place(g, chute, -1.55, .75, .1);
  place(g, handCart(k), -1.65, 0, .85, .3);
  place(g, parcel(k, .3), -1.6, .38, .85, .2);
  // delivery bicycle leaning by the door
  for (const x of [-.75, -.15]) {
    const wheel = k.mesh(k.own(new T.TorusGeometry(.17, .025, 6, 20)), k.mat(PAL.iron, 'metal'));
    place(g, wheel, x, .19, 1.45, Math.PI / 2 - .1);
  }
  place(g, k.box(.62, .04, .04, '#C65D42', 'paint', .01), -.45, .32, 1.45);
  place(g, k.box(.3, .2, .24, PAL.kraft, 'card', .02), -.12, .42, 1.45);
  place(g, mailbox(k), .95, 0, 1.55, -.2);
  if (level >= 2) {
    // second sorting bay and a station clock
    const bay = new T.Group();
    bay.add(shopHouse(k, { w: 1.4, d: 1.3, h: 1.1, wall: '#E7EEF2', roof: '#4F7FA0', trim: '#3E5F78' }));
    place(g, bay, -.6, 0, -1.55);
    place(g, k.cyl(.22, .22, .06, PAL.white, 'paint', 20), .75, .16 + h + .1, .99).rotation.x = Math.PI / 2;
    place(g, k.box(.03, .14, .02, PAL.iron, 'metal', .005), .75, .16 + h + .14, 1.03);
    place(g, k.box(.1, .03, .02, PAL.iron, 'metal', .005), .79, .16 + h + .1, 1.03);
    place(g, lampPost(k), 2.1, 0, -.6);
  }
  return g;
}

export type ParkSeason = 'summer' | 'spring' | 'autumn' | 'winter';
const FOLIAGE: Record<ParkSeason, [string, string]> = {
  summer: ['#7FA36A', '#93B77A'], spring: ['#F2B8C6', '#F7D3DC'], autumn: ['#D98A45', '#E7B15A'], winter: ['#F4F6F8', '#E4EAEE'],
};

/** 森林公園: trees, pond with a little bridge, benches and a photo frame stand. Lv.2 adds a gazebo and flower beds. */
export function parkModel(k: Kit, level: number, season: ParkSeason = 'summer') {
  const g = new T.Group();
  g.name = `Park${level}`;
  const [leafA, leafB] = FOLIAGE[season];
  for (const [x, z, s] of [[-1.4, -1.0, 1], [-.3, -1.7, .75], [1.3, -1.3, .9], [-1.9, .2, .65]] as const) {
    place(g, k.cyl(.08 * s + .02, .11 * s + .02, .95 * s, PAL.woodDk, 'wood', 8), x, .47 * s, z);
    place(g, k.ball(.55 * s, leafA, 'leaf'), x, 1.15 * s, z);
    place(g, k.ball(.38 * s, leafB, 'leaf'), x + .22 * s, 1.45 * s, z + .1);
  }
  if (season === 'winter') {
    const snow = k.cyl(2.5, 2.5, .03, '#F8FAFC', 'fabric', 32);
    place(g, snow, 0, .02, 0);
  }
  const pond = k.cyl(.8, .8, .05, season === 'winter' ? '#CFE3EE' : '#8EC3CF', 'glass', 28);
  pond.scale.set(1.15, 1, .7);
  place(g, k.cyl(.9, .92, .06, '#C8BCA8', 'stone', 28), .8, .03, .75).scale.set(1.15, 1, .7);
  place(g, pond, .8, .07, .75);
  // arched footbridge over the pond
  for (let i = 0; i < 5; i++) {
    const t = (i - 2) / 2;
    place(g, k.box(.2, .05, .5, PAL.woodLt, 'wood', .01), .8 + t * .38, .2 - t * t * .1, .75);
  }
  // benches
  for (const [x, z, r] of [[-.8, .9, 0], [1.9, -.1, -1.2]] as const) {
    const bench = new T.Group();
    place(bench, k.box(1.0, .07, .34, PAL.wood, 'wood', .02), 0, .4, 0);
    place(bench, k.box(1.0, .3, .05, PAL.wood, 'wood', .02), 0, .62, -.16);
    for (const dx of [-.4, .4]) place(bench, k.box(.06, .4, .32, PAL.iron, 'metal', .01), dx, .2, 0);
    place(g, bench, x, 0, z, r);
  }
  // photo frame stand (where the cat poses)
  place(g, k.box(.06, 1.0, .06, PAL.woodDk, 'wood', .01), -.05, .5, 1.75);
  place(g, k.box(.7, .55, .05, '#F6E7C8', 'card', .02), -.05, 1.15, 1.75);
  place(g, k.box(.56, .41, .02, '#8EC3CF', 'glass', .01), -.05, 1.15, 1.78);
  place(g, lampPost(k), -2.1, 0, -1.0);
  if (level >= 2) {
    // gazebo and seasonal flower beds
    for (const [x, z] of [[1.5, .9], [2.3, .9], [1.5, 1.7], [2.3, 1.7]] as const) place(g, k.cyl(.04, .04, 1.1, PAL.white, 'paint', 6), x - .1, .55, z - 1.0);
    place(g, k.cyl(.05, .75, .45, '#C65D42', 'paint', 8), 1.8, 1.32, .3);
    for (const [x, z, seed] of [[-1.2, 1.7, 41], [.6, 1.9, 43], [-2.0, 1.1, 47]] as const) {
      place(g, flowerClump(k, seed, season === 'autumn' ? '#E7B15A' : season === 'winter' ? '#D98AA0' : '#F2B8A8'), x, 0, z);
    }
    place(g, fence(k, 3), -.6, 0, 2.3);
  }
  return g;
}

/** 花店溫室: shop front with flower buckets and a glasshouse behind. Lv.2 adds a second greenhouse wing and an arch. */
export function floristModel(k: Kit, level: number) {
  const g = new T.Group();
  g.name = `Florist${level}`;
  // glasshouse (frame + glazing)
  const glass = (w: number, d: number, h: number, x: number, z: number) => {
    place(g, k.box(w + .1, .14, d + .1, PAL.stone, 'stone', .03), x, .07, z);
    place(g, k.box(w, h, d, '#CFE6E8', 'glass', .02), x, .14 + h / 2, z);
    const rise = w * .3;
    for (const side of [-1, 1]) {
      const pane = k.box(Math.hypot(w / 2, rise) + .04, .04, d + .06, '#CFE6E8', 'glass', .01);
      pane.rotation.z = -side * Math.atan2(rise, w / 2);
      place(g, pane, x + side * w / 4, .14 + h + rise / 2, z);
    }
    for (let i = 0; i <= 4; i++) place(g, k.box(.04, h, .04, PAL.white, 'paint', .005), x - w / 2 + i * w / 4, .14 + h / 2, z + d / 2);
    place(g, k.box(w, .04, .04, PAL.white, 'paint', .005), x, .14 + h, z + d / 2);
    for (let i = 0; i < 4; i++) place(g, k.ball(.2, i % 2 ? '#7FA36A' : '#93B77A', 'leaf'), x - w / 2 + .35 + i * (w - .7) / 3, .4, z - d / 4);
  };
  glass(2.0, 1.4, 1.1, .1, -.7);
  // shop front: green awning, flower buckets on tiered crates
  g.add(shopHouse(k, { w: 1.6, d: 1.0, h: 1.2, wall: '#F6E7C8', roof: '#5E8A5A', trim: '#8A5C37' }).translateX(-.95).translateZ(.75));
  for (let i = 0; i < 4; i++) {
    const stripe = k.box(.4, .05, .5, i % 2 ? PAL.white : '#5E8A5A', 'fabric', .02);
    stripe.rotation.x = .38;
    place(g, stripe, -1.55 + i * .4, 1.36, 1.42);
  }
  const tones = ['#F2B8A8', '#FFF2AB', PAL.white, '#D98AA0', '#E7B15A'];
  [[.2, 1.45, 0], [.65, 1.45, 1], [1.1, 1.45, 2], [.42, 1.1, 3], [.88, 1.1, 4]].forEach(([x, z, i]) => {
    place(g, k.box(.4, .3, .34, PAL.kraft, 'wood', .02), x!, .15, z!);
    place(g, k.cyl(.12, .1, .2, '#9FB4C3', 'metal', 10), x!, .4, z!);
    for (let f = 0; f < 5; f++) place(g, k.ball(.06, tones[(i! + f) % 5]!, 'fabric'), x! + Math.cos(f * 1.3) * .07, .56 + (f % 2) * .05, z! + Math.sin(f * 1.3) * .07);
  });
  place(g, flowerPot(k, 13, '#F2B8A8'), -1.9, 0, 1.4);
  if (level >= 2) {
    glass(1.2, 1.0, .85, 1.75, .2);
    const archPost = (x: number) => place(g, k.box(.06, 1.3, .06, PAL.woodLt, 'wood', .01), x, .65, 2.05);
    archPost(-.55); archPost(.35);
    place(g, k.box(1.0, .06, .1, PAL.woodLt, 'wood', .01), -.1, 1.32, 2.05);
    for (let i = 0; i < 9; i++) place(g, k.ball(.1, i % 3 ? '#7FA36A' : '#F2B8A8', 'leaf'), -.55 + (i % 5) * .22, i < 5 ? 1.36 : .4 + (i - 5) * .25, 2.05);
  }
  return g;
}

/** 觀星燈塔: striped tower with gallery, keeper's cottage and a telescope deck. Lv.2 lights the lamp and adds bunting. */
export function lighthouseModel(k: Kit, level: number) {
  const g = new T.Group();
  g.name = `Lighthouse${level}`;
  place(g, k.cyl(.9, 1.0, .2, PAL.stone, 'stone', 18), -.3, .1, -.3);
  const bands = ['#FFF8EA', '#C65D42', '#FFF8EA', '#C65D42'];
  bands.forEach((tone, i) => place(g, k.cyl(.62 - i * .07, .66 - i * .07, .8, tone, 'paint', 18), -.3, .6 + i * .8, -.3));
  for (const y of [1.2, 2.0]) place(g, k.box(.2, .28, .06, '#8EC3CF', 'glass', .02), -.3, y, .24);
  place(g, k.cyl(.6, .6, .07, PAL.iron, 'metal', 18), -.3, 3.25, -.3);
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2;
    place(g, k.box(.03, .22, .03, PAL.iron, 'metal', .005), -.3 + Math.cos(a) * .57, 3.39, -.3 + Math.sin(a) * .57);
  }
  place(g, k.cyl(.36, .36, .5, '#FFE7A3', level >= 2 ? 'glow' : 'glass', 14), -.3, 3.55, -.3);
  place(g, k.cyl(.05, .48, .42, '#3F6B57', 'paint', 14), -.3, 4.0, -.3);
  place(g, k.ball(.06, PAL.gold, 'metal'), -.3, 4.24, -.3);
  // keeper's cottage
  const cottage = new T.Group();
  cottage.add(shopHouse(k, { w: 1.3, d: 1.0, h: .95, wall: '#F6E7C8', roof: '#3F6B57' }));
  place(g, cottage, 1.15, 0, .55);
  // telescope deck
  place(g, k.box(.9, .08, .7, PAL.woodLt, 'wood', .02), -1.25, .3, 1.15);
  for (const [x, z] of [[-1.6, .9], [-.9, .9], [-1.6, 1.4], [-.9, 1.4]] as const) place(g, k.box(.05, .3, .05, PAL.woodDk, 'wood', .01), x, .15, z);
  place(g, k.cyl(.02, .02, .5, PAL.iron, 'metal', 6), -1.25, .6, 1.15);
  const scope = k.cyl(.06, .09, .55, PAL.gold, 'metal', 10);
  scope.rotation.z = .9;
  place(g, scope, -1.2, .9, 1.15);
  if (level >= 2) {
    // star bunting from the gallery to the cottage
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      const flag = k.box(.14, .16, .02, i % 2 ? PAL.gold : '#7FA8C8', 'fabric', .005);
      place(g, flag, -.3 + t * 1.45, 3.0 - t * 1.75 - Math.sin(t * Math.PI) * .25, -.3 + t * .85);
    }
    place(g, lampPost(k), 2.0, 0, -.5);
  }
  return g;
}

export const BUILDING_MODELS: Record<BuildingId, (k: Kit, level: number) => T.Group> = {
  bakery: bakeryModel, depot: depotModel, park: parkModel, florist: floristModel, lighthouse: lighthouseModel,
};

/** Survey stakes, rope and a sign board: a plot that is not built yet. */
function stakes(k: Kit, open: boolean) {
  const g = new T.Group();
  const corners: [number, number][] = [[-1.1, -.9], [1.1, -.9], [1.1, .9], [-1.1, .9]];
  for (const [x, z] of corners) {
    place(g, k.box(.08, .5, .08, '#C9A06A', 'wood', .015), x, .25, z);
    place(g, k.box(.1, .06, .1, open ? '#C65D42' : '#9C9488', 'paint', .01), x, .49, z);
  }
  corners.forEach(([x, z], i) => {
    const [nx, nz] = corners[(i + 1) % 4]!;
    place(g, k.box(Math.hypot(nx - x, nz - z), .022, .022, '#EAD9B5', 'fabric', .005), (x + nx) / 2, .4, (z + nz) / 2, -Math.atan2(nz - z, nx - x));
  });
  place(g, k.box(.06, .9, .06, '#B57E4C', 'wood', .015), 1.5, .45, 1.2);
  place(g, k.box(.62, .4, .05, '#F6E7C8', 'card', .02), 1.5, .82, 1.23);
  return g;
}

/** Scaffold and crates: a building under construction. */
function scaffold(k: Kit) {
  const g = new T.Group();
  const tall = 2.3;
  for (const dx of [-1, 1]) for (const dz of [-.75, .75]) place(g, k.cyl(.045, .045, tall, '#C9A06A', 'wood', 6), dx, tall / 2, dz);
  for (const y of [tall * .45, tall * .9]) {
    place(g, k.box(2.2, .06, .5, '#B57E4C', 'wood', .02), 0, y, .75);
    place(g, k.box(2.1, .04, .04, '#A77C4A', 'wood', .01), 0, y - .3, -.75);
  }
  place(g, k.box(1.8, .9, 1.3, '#EFE3CB', 'paint', .03), 0, .45, 0); // walls going up
  place(g, parcel(k, .5), 1.55, 0, 1.2, .3);
  place(g, parcel(k, .42, '#A77C4A'), 1.65, 0, .55, -.2);
  return g;
}

/** Simple forest post office for the front island (the menu diorama's GLB is not loaded here). */
function postOffice(k: Kit) {
  const g = new T.Group();
  g.add(shopHouse(k, { w: 2.9, d: 2.0, h: 1.7, wall: '#F3E6CC', roof: '#3F6B57' }));
  const sign = k.decal(1.5, .56, brandSignTexture());
  place(g, sign, 0, 2.28, 1.08);
  place(g, k.box(1.6, .64, .06, PAL.woodDk, 'wood', .02), 0, 2.28, 1.03);
  place(g, mailbox(k), -1.7, 0, 1.3, .3);
  place(g, lampPost(k), 1.8, 0, 1.2);
  place(g, handCart(k), 1.0, 0, 1.9, .4);
  return g;
}

export function plotState(town: TownSave, id: BuildingId, open: boolean): PlotState {
  if (town.construction?.building === id) return 'building';
  if (buildingLevel(town, id) > 0) return 'built';
  return open ? 'open' : 'locked';
}

/**
 * The whole town for one save state, baked. `open` lists unbuilt plots the player can order next
 * (their stakes get red tips). Rebuilt only when levels or construction change.
 */
export function townModel(k: Kit, houseLevel: number, town: TownSave, open: ReadonlySet<BuildingId>, exclude: BuildingId | null = null) {
  const g = new T.Group();
  g.name = 'Town';
  g.add(lotModel(k, houseLevel));
  const add = (node: T.Group, [x, z]: [number, number]) => place(g, node, x, 0, z);
  const post = new T.Group();
  post.add(island(k, TOWN_LAYOUT.post.radius, 2));
  post.add(postOffice(k));
  add(post, TOWN_LAYOUT.post.at);
  for (const [index, id] of BUILDING_IDS.entries()) {
    const { at, radius } = TOWN_LAYOUT[id];
    const plot = new T.Group();
    plot.add(island(k, radius, index + 3));
    const state = plotState(town, id, open.has(id));
    // Fronts (+z) turn toward the map camera so every shop window and sign is visible.
    const facing = TOWN_FACING;
    if (id === exclude) {
      // being unveiled: TownScene animates this building on its own until the reveal ends
    } else if (state === 'built') {
      const model = BUILDING_MODELS[id](k, buildingLevel(town, id));
      model.rotation.y = facing;
      plot.add(model);
    } else if (state === 'building') {
      plot.add(scaffold(k));
    } else {
      const s = stakes(k, state === 'open');
      s.rotation.y = facing;
      plot.add(s);
    }
    place(plot, bush(k, 11 + index * 7, .7), Math.cos(index) * (radius - .6), 0, Math.sin(index) * (radius - .6));
    add(plot, at);
  }
  // Stone paths from the house lot (and post office) to every island.
  for (const id of [...BUILDING_IDS, 'post'] as const) {
    const { at, radius } = TOWN_LAYOUT[id];
    const len = Math.hypot(at[0], at[1]);
    const ux = at[0] / len, uz = at[1] / len;
    const from: [number, number] = [ux * (TOWN_LAYOUT.house.radius - .9), uz * (TOWN_LAYOUT.house.radius - .9)];
    const to: [number, number] = [at[0] - ux * (radius - .6), at[1] - uz * (radius - .6)];
    g.add(stonePath(k, from, to, .8, 50 + Math.round(len * 3)));
    // plank bridge under the gap between islands
    const mx = (from[0] + to[0]) / 2, mz = (from[1] + to[1]) / 2;
    const gap = Math.hypot(to[0] - from[0], to[1] - from[1]);
    place(g, k.box(.95, .1, gap * .7, PAL.wood, 'wood', .02), mx, -.05, mz, Math.atan2(ux, uz));
  }
  return bakeStatic(g, k);
}
