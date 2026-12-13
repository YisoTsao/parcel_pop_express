import * as T from 'three';
import { Kit, bakeStatic, bush, fence, fern, flowerClump, flowerPot, lampPost, lavender, mailbox, parcel, stonePath, tulipPatch } from '../render3d/kitbash';
import { HOUSE_BY_ID } from './houseCatalog';
import type { HouseLightPreset } from './HouseLighting';
import type { RoomId } from './houseProgression';
import type { FloorPlan } from './houseFloorPlan';

const wood = '#BD8953';
const honey = '#E2AA55';
const linen = '#F9E7B7';
const moss = '#809655';
const forest = '#3F6750';

function place<TNode extends T.Object3D>(g: T.Group, mesh: TNode, x: number, y: number, z: number, angle = 0) {
  mesh.position.set(x, y, z);
  mesh.rotation.y = angle;
  g.add(mesh);
  return mesh;
}

export function paw(k: Kit, color: string, scale = 1) {
  const g = new T.Group();
  place(g, k.ball(.17, color, 'paint', 1, .77, .12), 0, -.05, 0);
  [-.19, -.065, .065, .19].forEach((x, i) =>
    place(g, k.ball(.065, color, 'paint', .86, 1.16, .17), x, i === 0 || i === 3 ? .093 : .157, 0));
  g.scale.setScalar(scale);
  return g;
}

function windowFrame(k: Kit, g: T.Group, x: number, preset: HouseLightPreset) {
  const y = 2.28, z = -3.48;
  const sky = {
    day: ['#ABD8D8', '#91B681', '#B5CE8A', '#FFF0BF'],
    dusk: ['#CD9AA0', '#776D83', '#9F8381', '#FFD5A1'],
    night: ['#3E5276', '#34495A', '#52647E', '#E3ECFF'],
  }[preset]!;
  const glass = k.box(2.52, 1.75, .035, sky[0]!, 'glow', .025);
  glass.castShadow = false;
  place(g, glass, x, y, z - .1);
  for (let i = 0; i < 7; i++) {
    place(g, k.ball(.48, sky[i % 2 + 1]!, 'glow', 1.25, .67 + i % 3 * .2, .08),
      x - .91 + i * .30, y - .56, z - .05);
  }
  const sunHeight = preset === 'dusk' ? .29 : .51;
  place(g, k.ball(preset === 'night' ? .17 : .23, sky[3]!, 'glow', 1, 1, .09), x + .60, y + sunHeight, z - .047);
  if (preset === 'night') {
    for (const [dx, dy] of [[-.87,.53],[-.57,.24],[-.29,.68],[.23,.35],[.91,.62]] as const) {
      place(g, k.ball(.026, '#e5edee', 'glow', .8, .8, .3), x + dx, y + dy, z - .043);
    }
  }
  for (const xx of [-1.29, 0, 1.29]) place(g, k.box(.095, 1.88, .16, wood, 'wood'), x + xx, y, z);
  for (const yy of [-.9, 0, .9]) place(g, k.box(2.68, .1, .16, '#D1A578', 'wood'), x, y + yy, z);
  place(g, k.box(2.97, .14, .43, wood, 'wood'), x, y - .92, z + .13);
  place(g, k.cyl(.037, .037, 3.17, '#80563A', 'wood').rotateZ(Math.PI / 2), x, y + .99, z + .3);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const px = x + side * (1.09 + (i - 2.5) * .09);
      place(g, k.ball(.32, i % 2 ? '#A3AC6E' : '#B5B87C', 'fabric', .28, 2.74, .32), px, y + .04, z + .22 + i % 2 * .06);
    }
    place(g, k.box(.46, .085, .19, honey, 'fabric'), x + side * 1.09, y - .32, z + .32);
  }
  place(g, flowerPot(k, 11, '#FFF2AB'), x - .62, 1.45, -3.15);
}

function picture(k: Kit, g: T.Group, x: number, y: number, z: number, scale: number, angle = 0) {
  const frame = new T.Group();
  place(frame, k.box(.72, .84, .09, '#996737', 'wood'), 0, 0, 0);
  place(frame, k.box(.59, .71, .035, '#F9E6B7'), 0, 0, .055);
  place(frame, paw(k, '#B88D52', .83), 0, -.03, .08);
  frame.scale.setScalar(scale);
  place(g, frame, x, y, z, angle);
}

function FloorModule(k: Kit, g: T.Group, floor: string, width: number, room: RoomId = 'living') {
  const dark = floor === 'walnut-floor';
  place(g, k.box(width + .23, .29, 7.22, room === 'garden' ? '#7F6A4C' : '#91633F', 'wood', .09), (width - 8) / 2, -.2, 0);
  k.castShadow = false;
  // The garden is outdoors: a lawn of grass tiles (a walnut floor choice becomes a deck instead).
  const shades = room === 'garden' && !dark ? ['#9DB27A', '#A6BA80', '#94AA73', '#A2B77D']
    : dark ? ['#9D694B', '#B47D5A', '#A77554', '#BC8963'] : ['#CFAC88', '#C8A381', '#DBB894', '#D2AD88'];
  for (let row = 0; row < 20; row++) {
    const z = -3.325 + row * .35;
    const first = row % 2 === 0 ? 0 : 1;
    for (let x = -4; x < width - 4;) {
      const w = Math.min(width - 4 - x, x === -4 && first ? 1 : 2);
      place(g, k.box(w - .014, .064, .342, shades[(row * 3 + Math.round(x + 4)) % 4]!, room === 'garden' && !dark ? 'leaf' : 'wood', .008), x + w / 2, -.033, z);
      x += w;
    }
  }
}

/** Wallpaper per room when the default cream wall is chosen; the sage wall stays sage everywhere. */
const ROOM_WALLS: Record<Exclude<RoomId, 'garden'>, [string, string]> = {
  living: ['#F2E4C7', '#E9D7BA'],
  bedroom: ['#DCE3EA', '#CED8E2'],
  playroom: ['#F5DFA8', '#EDD396'],
};
/** Height of a partition wall in the whole-house (walls-down) view. */
export const CUT_WALL = 1.0;
const FULL_WALL = 3.69;

interface WallOptions { green: boolean; width: number; room: RoomId; cutNorth: boolean; cutWest: boolean }

function WallModule(k: Kit, g: T.Group, { green, width, room, cutNorth, cutWest }: WallOptions) {
  if (room === 'garden') return TrellisModule(k, g, width, cutNorth, cutWest);
  const wallColors = green ? ['#C4D0A6', '#B0C19A'] : ROOM_WALLS[room];
  const door = width > 8 ? width - 4.95 : null;
  for (let i = 0; i < width * 4; i++) {
    const x = -3.875 + i * .25;
    const color = wallColors[i % 2]!;
    if (cutNorth) {
      // Walls-down: a low partition with an open doorway where the door would be.
      if (door === null || Math.abs(x - door) > .55) place(g, k.box(.25, CUT_WALL, .13, color, 'paint', .001), x, CUT_WALL / 2, -3.56);
    } else if (x > -2.43 && x < .06) {
      place(g, k.box(.25, 1.37, .13, color, 'paint', .001), x, .685, -3.56);
      place(g, k.box(.25, .49, .13, color, 'paint', .001), x, 3.445, -3.56);
    } else {
      place(g, k.box(.25, FULL_WALL, .13, color, 'paint', .001), x, FULL_WALL / 2, -3.56);
    }
  }
  const westHeight = cutWest ? CUT_WALL : FULL_WALL;
  for (let i = 0; i < 28; i++) {
    const z = -3.375 + i * .25;
    place(g, k.box(.13, westHeight, .25, wallColors[(i + 1) % 2]!, 'paint', .001), -4.02, westHeight / 2, z);
  }
}

/** Garden "walls": a full-height timber trellis with vines, so wall pictures still have something to hang on. */
function TrellisModule(k: Kit, g: T.Group, width: number, cutNorth: boolean, cutWest: boolean) {
  const north = cutNorth ? CUT_WALL : FULL_WALL;
  const west = cutWest ? CUT_WALL : FULL_WALL;
  const timber = '#A9774A';
  for (let x = -4; x <= width - 4 + .001; x += 1) {
    // Leave the arbor opening where the other rooms have their window (no pictures may hang there either).
    if (!cutNorth && x > -2.43 && x < .06) continue;
    place(g, k.box(.12, north, .12, timber, 'wood', .02), x, north / 2, -3.56);
  }
  for (let z = -3.5; z <= 3.5 + .001; z += 1) place(g, k.box(.12, west, .12, timber, 'wood', .02), -4.02, west / 2, z);
  for (const y of [.35, .95, 1.6, 2.25, 2.9, 3.55]) {
    if (y < north) {
      if (!cutNorth && y > 1.3) {
        place(g, k.box(1.6, .07, .06, '#C89A66', 'wood', .01), -3.2, y, -3.53);
        place(g, k.box(width - 4.06, .07, .06, '#C89A66', 'wood', .01), (width - 3.94) / 2, y, -3.53);
      } else place(g, k.box(width, .07, .06, '#C89A66', 'wood', .01), width / 2 - 4, y, -3.53);
    }
    if (y < west) place(g, k.box(.06, .07, 7.05, '#C89A66', 'wood', .01), -3.99, y, 0);
  }
  if (!cutNorth) place(g, k.box(2.8, .16, .3, timber, 'wood', .04), -1.19, 3.62, -3.53);
  const vine = (x: number, y: number, z: number, seed: number) => place(g, k.ball(.2 + (seed % 3) * .04, seed % 2 ? '#7E9A57' : '#91AC66', 'leaf', 1.3, .8, .7), x, y, z);
  for (let i = 0; i < 9; i++) {
    const x = -3.6 + i * (width - .8) / 8;
    if (!cutNorth && x > -2.5 && x < .1) continue;
    vine(x, Math.min(north, 1.6) - .25 + (i % 3) * .35, -3.47, i);
  }
  for (let i = 0; i < 7; i++) vine(-3.95, Math.min(west, 1.6) - .25 + (i % 3) * .3, -3 + i, i + 3);
}

function BaseboardModule(k: Kit, g: T.Group, width: number, cutNorth = false, cutWest = false) {
  for (const y of [.15, .91, 3.65]) {
    if (!cutNorth || y < CUT_WALL) place(g, k.box(width + .14, .11, .18, '#C59B66', 'wood'), (width - 8) / 2, y, -3.49);
    if (!cutWest || y < CUT_WALL) place(g, k.box(.18, .11, 7, '#C59B66', 'wood'), -3.96, y, 0);
  }
  // Cut walls get a wooden cap so they read as a deliberate cutaway, not a broken wall.
  if (cutNorth) place(g, k.box(width + .14, .07, .2, '#B98D5A', 'wood'), (width - 8) / 2, CUT_WALL + .035, -3.56);
  if (cutWest) place(g, k.box(.2, .07, 7.13, '#B98D5A', 'wood'), -4.02, CUT_WALL + .035, 0);
}

/** One signature element per room so the rooms read differently at a glance. */
function RoomAccent(k: Kit, g: T.Group, room: RoomId, width: number, cutNorth: boolean) {
  if (cutNorth) return;
  if (room === 'bedroom') {
    // A moon-and-stars garland above the window.
    place(g, k.ball(.17, '#FFE7A6', 'glow', 1, 1, .25), -1.19, 3.38, -3.44);
    place(g, k.ball(.15, ROOM_WALLS.bedroom[0], 'paint', 1, 1, .3), -1.11, 3.43, -3.42);
    for (let i = 0; i < 9; i++) {
      const x = -3.6 + i * .45;
      place(g, k.ball(.045, '#FFF1C4', 'glow', 1, 1, 1), x, 3.3 - Math.sin(i / 8 * Math.PI) * .22, -3.4);
    }
  } else if (room === 'playroom') {
    // Bunting across the north wall.
    const colors = ['#E58A6F', '#F3C55E', '#7FAF8E', '#8CB4D8'];
    const count = Math.floor((width - .6) / .42);
    for (let i = 0; i < count; i++) {
      const x = -3.7 + i * .42;
      // A 3-sided cylinder turned on its side is a downward-pointing pennant.
      const flag = place(g, k.cyl(.17, .17, .03, colors[i % 4]!, 'fabric', 3), x, 3.28 - Math.sin(i / Math.max(1, count - 1) * Math.PI) * .2, -3.42);
      flag.rotation.set(Math.PI / 2, 0, 0);
    }
  }
}

function DoorModule(k: Kit, g: T.Group, x: number) {
  place(g, k.box(1.17, 2.22, .10, '#9B7853', 'wood', .06), x, 1.11, -3.46);
  place(g, k.box(1.01, 2.10, .08, '#9FB18C', 'paint', .04), x, 1.05, -3.39);
  place(g, k.box(.66, .60, .045, '#B9D7CC', 'paint'), x, 1.58, -3.33);
  place(g, k.box(.04, .63, .05, linen, 'wood'), x, 1.58, -3.30);
  place(g, k.ball(.057, honey, 'metal'), x + .32, 1.03, -3.3);
}

export interface ShellOptions {
  room?: RoomId;
  /** Walls-down partitions for the whole-house view (houseFloorPlan). */
  cutNorth?: boolean;
  cutWest?: boolean;
  /** The per-room lawn border; the whole-house view draws one shared base instead. */
  border?: boolean;
}

export function cabinShell(k: Kit, wall: string, floor: string, preset: HouseLightPreset = 'day', width = 8, options: ShellOptions = {}) {
  const { room = 'living', cutNorth = false, cutWest = false, border = true } = options;
  const garden = room === 'garden';
  const shell = new T.Group();
  function module(name: string, build: (part: T.Group) => void) {
    const part = new T.Group();
    part.name = name;
    build(part);
    shell.add(bakeStatic(part, k));
  }
  if (border) module('GardenBorder', g => {
    place(g,k.box(width + 1.15,.19,8.02,'#9DAF7D','leaf',.09),(width - 8) / 2,-.42,0);
    for (const [x,z,seed] of [[-4.22,-2.6,17],[-4.18,2.94,13],[width-3.72,-2.94,28],[width-3.7,-2.47,19]] as const) {
      place(g,bush(k,seed,.72),x,-.33,z);
      place(g,flowerClump(k,seed+4,linen),x+.08,-.17,z+.19);
    }
    for (const x of [-1.75,-.89,-.06])
      place(g,k.cyl(.27,.32,.07,'#CAB99C','stone',12),x,-.29,3.74).scale.set(1.35,1,.63);
  });
  module('Floor', g => FloorModule(k,g,floor,width,room));
  module('Walls', g => WallModule(k,g,{ green: wall === 'sage-wall', width, room, cutNorth, cutWest }));
  if (!garden) module('Baseboards', g => BaseboardModule(k,g,width,cutNorth,cutWest));
  k.castShadow = true;
  if (!garden) module('Corner', g => {
    const h = cutNorth || cutWest ? CUT_WALL + .07 : 3.72;
    place(g,k.box(.16,h,.16,wood,'wood'),-3.94,h / 2,-3.46);
  });
  if (!garden && !cutNorth) module('Window', g => windowFrame(k,g,-1.19,preset));
  if (!cutNorth && width > 8) module('Door', g => DoorModule(k,g,width - 4.95));
  module('RoomAccent', g => RoomAccent(k,g,room,width,cutNorth));
  module('RoomFixtures', g => {
    if (!cutWest && !garden) {
      place(g, k.box(1.16, .11, .42, wood, 'wood'), -3.7, 2.97, 1.86, Math.PI / 2);
      place(g, flowerPot(k, 20), -3.68, 3.03, 1.64);
    }
    // Fixed obstacles (furniturePlacement FIXED_OBSTACLES): a floor lamp, or a garden lamp post outdoors.
    if (garden) place(g, lampPost(k), 3.53, 0, .18);
    else {
      const lamp = new T.Group();
      place(lamp, k.cyl(.19, .22, .075, '#8A653F', 'wood', 24), 0, .048, 0);
      place(lamp, k.cyl(.034, .049, 1.22, '#8A653F', 'wood', 18), 0, .63, 0);
      place(lamp, k.cyl(.16, .31, .41, '#F7D69A', 'fabric', 24), 0, 1.32, 0);
      place(lamp, k.cyl(.311, .312, .025, '#B68D57', 'fabric', 24), 0, 1.12, 0);
      place(g, lamp, 3.53, 0, .18);
    }
    place(g, flowerPot(k, 17), 3.35, 0, -1.13);
  });
  return shell;
}

/** Soft-edged lawn disc: opaque grass in the middle, fading into the backdrop gradient at the rim. */
function lawnTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, '#fff');
  gradient.addColorStop(.74, '#fff');
  gradient.addColorStop(1, '#0000');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return new T.CanvasTexture(canvas);
}

/**
 * V7 §4 yard around the cat house (STREET_ART / HOUSE_ART language): lawn, a stepping-stone path to the
 * front, picket fence, flower beds, bushes and a few round trees behind the walls. Everything sits outside
 * `box` (the framed room) so it never covers furniture, and is baked into a handful of meshes.
 */
export function yardModel(k: Kit, [x0, x1, z0, z1]: [number, number, number, number]) {
  const root = new T.Group();
  root.name = 'Yard';
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  k.castShadow = false;
  const props = new T.Group();
  const tree = (x: number, z: number, seed: number, s = 1) => {
    place(props, k.cyl(.16 * s, .22 * s, 1.5 * s, '#8A6243', 'wood', 9), x, .75 * s - .5, z);
    const crown = place(props, bush(k, seed, 2.1 * s), x, 1.05 * s - .5, z);
    crown.scale.y = 1.2;
  };
  tree(x0 + 1.2, z0 - 1.7, 31, 1.15);
  tree(cx + .8, z0 - 2.4, 37, 1.3);
  tree(x1 - .6, z0 - 1.5, 41, 1.05);
  tree(x0 - 1.9, cz - 1, 43, 1.2);
  tree(x0 - 2.3, z1 - .4, 47, .95);
  tree(x1 + 2.1, z0 + .8, 53, 1.1);
  for (const [x, z, seed] of [[x1 + 1.3, cz + 1.4, 11], [x0 - 1.1, z1 + 1.1, 15], [x1 + .9, z1 + 1.9, 21], [x0 + .6, z1 + 3.4, 25]] as const) {
    place(props, bush(k, seed, .9), x, -.5, z);
  }
  place(props, tulipPatch(k, 5), x1 - 1.4, -.5, z1 + 1.3);
  place(props, tulipPatch(k, 9), x0 + 1.6, -.5, z1 + 2.2);
  place(props, lavender(k, 3), x1 + .2, -.5, z1 + .9);
  place(props, fern(k, 7, 1.1), x0 - .6, -.5, z1 + .4);
  for (const [x, z, seed] of [[x1 - 2.6, z1 + 2.7, 2], [x0 + 3, z1 + 1.1, 6]] as const) place(props, flowerClump(k, seed, linen), x, -.48, z);
  // Path from the front step down toward the viewer, with a fence across the front yard either side of it.
  const pathX = cx - .9;
  place(props, stonePath(k, [pathX, z1 + .25], [pathX + .9, z1 + 8.4], 1.1, 9), 0, -.53, 0);
  // Front garden past the fence: mailbox by the path, beds and bushes, so a tall phone screen shows a yard, not a void.
  place(props, mailbox(k), pathX + 1.75, -.5, z1 + 5.3, -.4);
  for (const [x, z, seed] of [[x0 + .2, z1 + 5.8, 61], [x1 - .3, z1 + 6.3, 67], [x0 + 2.4, z1 + 7.6, 71], [x1 + 1.4, z1 + 4.8, 73]] as const) {
    place(props, bush(k, seed, 1.05), x, -.5, z);
  }
  place(props, tulipPatch(k, 13, ['#E58FB0', '#F2C14E', '#F7F0E0']), cx + 2.3, -.5, z1 + 5.4);
  place(props, lavender(k, 17), x0 + 1.3, -.5, z1 + 5.1);
  place(props, tulipPatch(k, 19), x1 - 2, -.5, z1 + 7.4);
  place(props, fern(k, 23, 1.2), pathX - 1.2, -.5, z1 + 6.6);
  for (const [x, z, seed] of [[cx + .6, z1 + 6.8, 8], [x0 + 3.3, z1 + 4.9, 12]] as const) place(props, flowerClump(k, seed, linen), x, -.48, z);
  place(props, fence(k, Math.max(1, Math.floor((pathX - .9 - (x0 - 1)) / .9))), x0 - 1, -.5, z1 + 3.9);
  const rightRun = Math.max(1, Math.floor((x1 + 1 - (pathX + 1.6)) / .9));
  place(props, fence(k, rightRun), pathX + 1.6, -.5, z1 + 3.9);
  place(props, fence(k, Math.max(1, Math.floor((z1 + 3.9 - (z0 + 1)) / .9))), x1 + 1.75, -.5, z1 + 3.9, Math.PI / 2);
  root.add(bakeStatic(props, k));
  const lawn = new T.Mesh(k.own(new T.CircleGeometry(Math.max(x1 - x0, z1 - z0) * 1.75, 48)),
    k.own(new T.MeshStandardMaterial({ color: '#A3B985', roughness: 1, alphaMap: k.own(lawnTexture()), transparent: true, depthWrite: false })));
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.set(cx, -.54, cz + 3);
  lawn.receiveShadow = true;
  lawn.renderOrder = -1;
  root.add(lawn);
  return root;
}

/**
 * Shared ground for the whole-house view, in house space: one lawn slab under every room, the
 * hallway behind the living-room door, and a few bushes on the outer corners.
 */
export function houseBase(k: Kit, plan: FloorPlan, wall: string) {
  const g = new T.Group();
  g.name = 'HouseBase';
  const [minX, maxX, minZ, maxZ] = plan.bounds;
  k.castShadow = false;
  place(g, k.box(maxX - minX, .19, maxZ - minZ, '#9DAF7D', 'leaf', .09), (minX + maxX) / 2, -.42, (minZ + maxZ) / 2);
  place(g, k.box(maxX - minX - .3, .5, maxZ - minZ - .3, '#7E6248', 'stone', .09), (minX + maxX) / 2, -.75, (minZ + maxZ) / 2);
  for (const [x, z, seed] of [[minX + .3, maxZ - .4, 13], [minX + .3, minZ + .6, 17], [maxX - .35, minZ + .5, 28], [maxX - .4, maxZ - .5, 19]] as const) {
    place(g, bush(k, seed, .72), x, -.33, z);
    place(g, flowerClump(k, seed + 4, linen), x + .08, -.17, z + .19);
  }
  if (plan.hallway) {
    const [x0, x1, z0, z1] = plan.hallway;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
    place(g, k.box(w, .29, d, '#91633F', 'wood', .05), cx, -.2, cz);
    for (let z = z0 + .18; z < z1; z += .35) place(g, k.box(w - .02, .064, .342, Math.round(z * 3) % 2 ? '#CFAC88' : '#C8A381', 'wood', .008), cx, -.033, z);
    const runner = k.box(Math.min(1.1, w - .4), .03, d - 1.2, '#A2AA7B', 'fabric', .02);
    place(g, runner, cx, .02, cz);
    k.castShadow = true;
    // Outer back wall of the hallway (full height: nothing stands behind it).
    const colors = wall === 'sage-wall' ? ['#C4D0A6', '#B0C19A'] : ROOM_WALLS.living;
    for (let x = x0 + .125, i = 0; x < x1; x += .25, i++) place(g, k.box(.25, FULL_WALL, .13, colors[i % 2]!, 'paint', .001), x, FULL_WALL / 2, z0 + .06);
    place(g, flowerPot(k, 9), cx, 0, z0 + .55);
    place(g, k.box(.5, 1.0, .35, wood, 'wood', .05), cx, .5, z0 + 1.6);
    place(g, parcel(k, .32), cx, 1.16, z0 + 1.6);
  }
  return bakeStatic(g, k);
}

/** D99 花店溫室植栽系列 (town florist). Footprints follow their placement type / slot. */
function plantModel(k: Kit, id: string): T.Group | null {
  const g = new T.Group();
  const leaf = '#6F9A5E', leafLt = '#93B77A', clay = '#B5654A';
  if (id === 'herb-pots') {
    place(g, k.box(.46, .05, .2, '#B57E4C', 'wood', .015), 0, .025, 0);
    for (const [x, tone] of [[-.15, '#7FA36A'], [0, '#A3C48A'], [.15, '#6C9460']] as const) {
      place(g, k.cyl(.065, .05, .11, clay, 'clay', 12), x, .105, 0);
      for (let i = 0; i < 4; i++) place(g, k.ball(.045, tone, 'leaf', .8, 1.3, .8), x + Math.sin(i * 1.6) * .025, .19 + i * .025, Math.cos(i * 1.6) * .025);
    }
    return g;
  }
  if (id === 'hanging-ivy') {
    for (const a of [0, 2.1, 4.2]) {
      const rope = k.cyl(.008, .008, .4, '#C8A877', 'fabric', 5);
      rope.rotation.z = Math.cos(a) * .22; rope.rotation.x = Math.sin(a) * .22;
      place(g, rope, Math.cos(a) * .05, .5, Math.sin(a) * .05);
    }
    place(g, k.cyl(.18, .12, .16, '#C9A06A', 'fabric', 16), 0, .26, 0);
    place(g, k.ball(.17, leaf, 'leaf', 1.2, .6, 1.2), 0, .36, 0);
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * Math.PI * 2;
      for (let j = 0; j < 3; j++) place(g, k.ball(.05, j % 2 ? leafLt : leaf, 'leaf', 1, 1.2, 1), Math.cos(a) * .17, .22 - j * .09 - (i % 3) * .03, Math.sin(a) * .17);
    }
    return g;
  }
  if (id === 'flower-stand') {
    const wood = '#B57E4C';
    for (const x of [-.66, .66]) for (const z of [-.3, .3]) place(g, k.box(.06, z < 0 ? 1.2 : .45, .06, wood, 'wood', .015), x, z < 0 ? .6 : .225, z);
    [[.42, .2], [.82, -.05], [1.18, -.25]].forEach(([y, z], tier) => {
      place(g, k.box(1.42, .05, .26, '#CFA272', 'wood', .015), 0, y!, z!);
      for (let i = 0; i < 4; i++) {
        const x = -.5 + i * .33;
        place(g, k.cyl(.09, .07, .15, clay, 'clay', 12), x, y! + .1, z!);
        const tone = ['#F2B8A8', '#FFF2AB', '#FFF8EA', '#D98AA0'][(i + tier) % 4]!;
        place(g, k.ball(.1, leaf, 'leaf', 1, .8, 1), x, y! + .22, z!);
        for (let f = 0; f < 3; f++) place(g, k.ball(.035, tone, 'fabric'), x + Math.cos(f * 2.1) * .06, y! + .29, z! + Math.sin(f * 2.1) * .06);
      }
    });
    return g;
  }
  if (id === 'flower-arch') {
    const wood = '#CFA272';
    for (const x of [-.5, .5]) for (const z of [-.42, .42]) place(g, k.box(.07, 1.55, .07, wood, 'wood', .015), x, .775, z);
    for (const z of [-.42, .42]) place(g, k.box(1.12, .07, .07, wood, 'wood', .015), 0, 1.58, z);
    for (let i = 0; i < 5; i++) place(g, k.box(.06, .05, .96, wood, 'wood', .01), -.44 + i * .22, 1.64, 0);
    for (let i = 0; i < 26; i++) {
      const t = i / 25;
      const side = i % 2 ? .5 : -.5;
      const y = t < .6 ? .3 + t * 2 : 1.62;
      const x = t < .6 ? side : -.5 + (t - .6) / .4;
      const z = Math.sin(i * 1.9) * .42;
      place(g, k.ball(.12, i % 3 ? leaf : leafLt, 'leaf'), x, y, z);
      if (i % 3 === 0) place(g, k.ball(.06, i % 2 ? '#D9735A' : '#F2B8A8', 'fabric'), x + .05, y + .06, z + .05);
    }
    place(g, k.box(1.14, .04, 1.05, '#C9BEAC', 'stone', .01), 0, .02, 0);
    return g;
  }
  return null;
}

export function furnitureModel(k: Kit, id: string) {
  const g = new T.Group();
  g.name = id;
  const product = HOUSE_BY_ID.get(id);
  if (product?.kind !== 'furniture') return g;
  const plant = plantModel(k, id);
  if (plant) { g.add(plant); return g; }
  if (product.placement === 'Rug') {
    const rug = k.cyl(1.58, 1.6, .045, '#A2AA7B', 'fabric', 56);
    rug.scale.set(1.04, 1, .76);
    place(g, rug, 0, .022, 0);
    const inset = k.cyl(1.44, 1.46, .016, '#E8D9B5', 'fabric', 56);
    inset.scale.copy(rug.scale);
    place(g, inset, 0, .048, 0);
    place(g, paw(k, '#C6AF7F', 1.8), .19, .061, .15).rotateX(-Math.PI / 2);
    return g;
  }
  if (product.placement === 'Wall') {
    picture(k, g, 0, 0, .105, 1);
    return g;
  }
  if (product.placement === 'Surface') {
    place(g, flowerPot(k, 6, '#F3C55E'), 0, 0, 0);
    return g;
  }
  if (product.placement === 'Hanging') {
    place(g, k.cyl(.13, .13, .07, '#836645', 'wood', 24), 0, .65, 0);
    place(g, k.cyl(.021, .021, .48, '#73634a', 'fabric', 16), 0, .42, 0);
    place(g, k.cyl(.16, .36, .33, '#F3D9AC', 'fabric', 28), 0, .13, 0);
    place(g, k.cyl(.36, .36, .032, '#C4A075', 'fabric', 28), 0, -.032, 0);
    place(g, k.ball(.101, '#FFF2CE', 'glow', 1, .56, 1), 0, -.051, 0);
    return g;
  }
  if (id === 'reading-settee') {
    for (const x of [-.73,.73]) for (const z of [-.43,.43])
      place(g,k.cyl(.067,.048,.24,wood,'wood'),x,.12,z);
    place(g,k.box(1.78,.18,1.18,wood,'wood',.065),0,.26,0);
    place(g,k.box(1.62,.64,.26,'#859C76','fabric',.12),0,.63,-.47);
    for (const x of [-.39,.39]) place(g,k.box(.76,.21,.86,'#BED0A0','fabric',.10),x,.43,.04);
    for (const x of [-.81,.81]) place(g,k.box(.18,.4,1.1,'#94A981','fabric',.088),x,.48,0);
    const cushion = place(g,k.box(.49,.43,.19,'#F1D599','fabric',.09),-.44,.72,-.24);
    cushion.rotation.z = .12;
    place(g,paw(k,forest,.42),-.45,.74,-.13);
    return g;
  }
  switch (product.slot) {
    case 'bed': {
      const color = id === 'honey-bed' ? '#C78C45' : moss;
      place(g, k.box(1.79, .27, 1.38, color, 'fabric', .14), 0, .16, 0);
      place(g, k.box(1.62, .23, 1.16, linen, 'fabric', .115), 0, .29, .03);
      place(g, k.box(1.78, .43, .35, color, 'fabric', .17), 0, .35, -.51);
      for (const side of [-1, 1]) place(g, k.box(.28, .34, 1.16, color, 'fabric', .135), side * .76, .33, 0);
      place(g, k.box(.68, .19, .42, '#FFF0C9', 'fabric', .095), -.21, .44, -.26, -.15);
      place(g, paw(k, '#F6D999', .64), 0, .21, .707);
      break;
    }
    case 'meal': {
      const color = id === 'rose-bowl' ? '#B65850' : forest;
      place(g, k.box(1.13, .065, .70, '#C89C64', 'wood', .03), 0, .037, 0);
      for (const x of [-.27, .27]) {
        place(g, k.cyl(.245, .177, .145, color, 'paint', 32), x, .133, 0);
        const rim = k.mesh(k.own(new T.TorusGeometry(.219, .024, 9, 32)), k.mat(linen));
        rim.rotateX(-Math.PI / 2);
        place(g, rim, x, .212, 0);
        place(g, k.cyl(.198, .198, .012, x < 0 ? '#A46D43' : '#91C3C0', 'paint', 30), x, .190, 0);
      }
      for (let i = 0; i < 12; i++) {
        const a = i * 2.4;
        const r = .15 * Math.sqrt(i / 12);
        place(g, k.ball(.037, i % 2 ? '#BE8A4E' : '#985A35', 'paint'), -.27 + Math.sin(a) * r, .215, Math.cos(a) * r);
      }
      break;
    }
    case 'play': {
      const berry = id === 'berry-yarn';
      const ball = place(g, k.ball(.265, berry ? '#A94E54' : honey, 'fabric'), -.15, .264, 0);
      for (let i = 0; i < 9; i++) {
        const y = (i - 4) * .048;
        const thread = k.mesh(k.own(new T.TorusGeometry(Math.sqrt(.267 ** 2 - y ** 2), .014, 6, 26)),
          k.mat(berry ? '#D88A87' : '#EBC47B', 'fabric'));
        thread.position.y = y;
        thread.rotateX(Math.PI / 2);
        ball.add(thread);
      }
      ball.rotateZ(.53);
      const tail = new T.CatmullRomCurve3([new T.Vector3(.04,.12,0), new T.Vector3(.16,.035,.07), new T.Vector3(.36,.035,-.12), new T.Vector3(.45,.035,.09)]);
      g.add(k.mesh(k.own(new T.TubeGeometry(tail, 16, .022, 6)), k.mat(berry ? '#D88A87' : '#EBC47B', 'fabric')));
      break;
    }
    case 'climb': {
      place(g, k.box(1.1, .13, 1.03, honey, 'wood'), 0, .065, 0);
      for (const [x, z, h] of [[-.27, -.21, 1.99], [.25, .26, 1.24]]) {
        place(g, k.cyl(.082, .096, h!, '#BD9666', 'wood'), x!, h! / 2, z!);
        for (let y = .14; y < h!; y += .072) place(g, k.cyl(.094, .094, .024, '#DCBA86', 'fabric'), x!, y, z!);
        place(g, k.box(.65, .12, .58, honey, 'wood'), x!, h!, z!);
      }
      place(g, k.box(.58, .52, .61, '#D5A65F', 'wood'), -.18, .44, -.17);
      const hole = k.cyl(.161, .161, .018, '#775237', 'wood', 28);
      hole.rotateX(Math.PI / 2);
      place(g, hole, -.18, .44, .14);
      place(g, k.cyl(.009, .009, .22, '#A5804C', 'fabric'), -.33, 1.82, .04);
      place(g, k.ball(.07, '#F1C068', 'fabric'), -.33, 1.69, .04);
      break;
    }
    case 'wardrobe': {
      place(g, k.box(1.29, 2.02, .73, '#BD905F', 'wood', .085), 0, 1.1, 0);
      place(g, k.box(1.39, .13, .81, '#D1A06D', 'wood'), 0, 2.11, 0);
      for (const x of [-.31, .31]) {
        place(g, k.box(.58, 1.55, .089, '#F3D7A2', 'wood'), x, 1.19, .38);
        place(g, k.box(.44, 1.34, .03, '#E8C896', 'wood'), x, 1.19, .433);
        place(g, k.ball(.052, '#AB793B', 'metal'), x * .39, 1.2, .48);
      }
      place(g, k.box(1.2, .27, .08, '#A9AD77', 'wood'), 0, .28, .38);
      place(g, k.box(.21, .041, .045, '#B67E3C', 'metal'), 0, .28, .449);
      break;
    }
    case 'post': {
      for (const x of [-.67, .67]) place(g, k.box(.11, 1.96, .66, wood, 'wood'), x, .98, 0);
      place(g, k.box(1.27, 1.73, .07, '#A77348', 'wood'), 0, .98, -.29);
      for (const y of [.12, .69, 1.25, 1.91]) place(g, k.box(1.42, .10, .67, '#C19163', 'wood'), 0, y, 0);
      for (let i = 0; i < 9; i++) {
        const y = i < 5 ? .96 : .35;
        const x = -.54 + (i % 5) * .143;
        place(g, k.box(.115, .44 - .029 * (i % 3), .29, ['#879268', '#E6BD83', '#AE805B'][i % 3]!, 'fabric'), x, y, .06, i % 2 * .13);
      }
      place(g, parcel(k, .46), .34, 1.29, .035, -.25);
      place(g, parcel(k, .27), -.36, 1.29, .03, .18);
      place(g, parcel(k, .34), .51, .75, .035, .2);
      break;
    }
  }
  return g;
}

export function cottageModel(k: Kit, level = 1) {
  const g = new T.Group();
  place(g, k.box(3.28, .24, 2.78, '#99795C', 'stone', .09), 0, .15, 0);
  place(g, k.box(2.94, 2.15, 2.49, '#F2D8A5', 'wood', .09), 0, 1.28, 0);
  const gable = new T.Shape();
  gable.moveTo(-1.47, 2.32);
  gable.lineTo(0, 3.27);
  gable.lineTo(1.47, 2.32);
  gable.closePath();
  place(g, k.mesh(k.own(new T.ExtrudeGeometry(gable, { depth: 2.49, bevelEnabled: false })), k.mat('#E7C492', 'wood')), 0, 0, -1.245);
  for (const side of [-1, 1]) {
    const roof = new T.Group();
    roof.rotateZ(side * -.54);
    roof.position.set(side * .83, 2.83, 0);
    g.add(roof);
    place(roof, k.box(1.98, .16, 3.08, '#6D493C', 'wood'), 0, 0, 0);
    for (let i = 0; i < 7; i++) {
      place(roof, k.box(1.97, .086, .43, ['#B46E45', '#AB613C', '#C88350'][i % 3]!, 'paint', .035), 0, .08, -1.31 + .435 * i);
    }
  }
  place(g, k.box(.68, .1, .52, '#D4A875', 'wood'), 0, .23, 1.51);
  place(g, k.box(1.03, 1.53, .16, '#906745', 'wood', .075), 0, 1.04, 1.25);
  place(g, k.box(.81, 1.34, .1, '#547954', 'wood', .08), 0, 1.04, 1.38);
  place(g, paw(k, '#EDCE84', .92), 0, 1.27, 1.44);
  place(g, k.ball(.07, '#E9B65C', 'metal'), .28, .92, 1.46);
  for (const x of [-1.03, 1.03]) {
    place(g, k.box(.55, .66, .11, '#966C48', 'wood'), x, 1.38, 1.26);
    place(g, k.box(.44, .54, .075, '#A3C6B8', 'paint'), x, 1.38, 1.34);
    place(g, k.box(.04, .56, .09, linen, 'wood'), x, 1.38, 1.40);
    place(g, k.box(.46, .04, .09, linen, 'wood'), x, 1.38, 1.40);
    place(g, flowerPot(k, x < 0 ? 17 : 27, '#FFF0BA'), x, .24, 1.56);
  }
  place(g, k.box(.37, .95, .43, '#9F6450', 'stone'), .86, 3.0, -.58);
  place(g, k.box(.49, .15, .53, '#B78063', 'stone'), .86, 3.5, -.58);
  place(g, bush(k, 49, .65), 1.59, .05, -.24);
  if (level >= 2) {
    place(g, k.box(1.1, 1.45, 1.8, '#E7CCA0', 'wood', .06), 1.9, .94, .1);
    place(g, k.box(.85, .77, .10, '#946D46', 'wood'), 1.9, 1.12, 1.01);
    for (const x of [1.70, 2.10]) place(g, k.box(.32, .59, .07, '#B6D8CE', 'paint'), x, 1.12, 1.09);
    place(g, k.box(1.4, .15, 2.12, forest, 'paint'), 1.9, 1.82, .1).rotation.z = -.16;
    place(g, k.box(.94, .22, .3, wood, 'wood'), 1.9, .70, 1.13);
    for (const x of [1.61,1.94,2.20]) place(g, bush(k, 17, .17), x, .77, 1.14);
  }
  if (level >= 3) {
    place(g, k.box(1.48, .94, .84, linen, 'wood'), 0, 2.82, .97);
    for (const side of [-1,1]) {
      place(g, k.box(.93, .14, 1.10, forest, 'paint'), side * .4, 3.51, .97).rotation.z = side * -.46;
      place(g, k.box(.37, .48, .09, '#91BDB3', 'paint'), side * .24, 2.91, 1.43);
    }
    place(g, k.box(1.04, .11, .22, wood, 'wood'), 0, 2.6, 1.44);
  }
  if (level >= 4) {
    // Lv.4 playroom tower on the west side: round window, pyramid roof, pennant.
    place(g, k.box(1.2, 2.7, 1.3, '#F0D9AE', 'wood', .07), -1.98, 1.42, -.05);
    const window = k.cyl(.27, .27, .07, '#B6D8CE', 'paint', 24);
    window.rotation.x = Math.PI / 2;
    place(g, window, -1.98, 2.05, .62);
    const rim = k.cyl(.32, .32, .05, '#946D46', 'wood', 24);
    rim.rotation.x = Math.PI / 2;
    place(g, rim, -1.98, 2.05, .6);
    place(g, k.box(.66, .9, .1, '#547954', 'wood', .05), -1.98, .62, .62);
    place(g, k.cyl(0, 1.0, 1.05, '#C26F45', 'paint', 4), -1.98, 3.3, -.05, Math.PI / 4);
    place(g, k.cyl(.025, .025, .7, '#6D493C', 'wood', 6), -1.98, 4.1, -.05);
    place(g, k.box(.42, .24, .03, '#C65D42', 'fabric', .01), -1.76, 4.3, -.05);
  }
  return bakeStatic(g, k);
}

export function merchandiseModel(k: Kit, id: string) {
  const g = new T.Group();
  if (id === 'round-glasses') {
    for (const side of [-1, 1]) {
      const rim = k.mesh(k.own(new T.TorusGeometry(.062, .009, 8, 26)), k.mat('#69432B', 'wood'));
      place(g, rim, side * .079, .113, .015);
      place(g, k.box(.014, .015, .10, '#69432B', 'wood', .006), side * .138, .113, -.032);
    }
    place(g, k.box(.046, .015, .017, '#69432B', 'wood', .006), 0, .127, .017);
  } else if (id === 'bell-collar') {
    const band = k.mesh(k.own(new T.TorusGeometry(.117, .015, 9, 32)), k.mat('#B36548', 'fabric'));
    place(g, band, 0, -.018, -.084).rotateX(Math.PI / 2);
    place(g, k.ball(.045, '#E6AD4D', 'metal'), 0, -.071, .043);
    place(g, k.box(.036, .009, .008, '#885D35'), 0, -.082, .084);
  } else if (id === 'cat-biscuits') {
    place(g, k.box(.76, .82, .36, '#BC8657', 'wood', .09), 0, .43, 0);
    place(g, k.box(.72, .12, .33, forest, 'fabric'), 0, .86, 0);
    place(g, k.box(.65, .51, .045, linen), 0, .43, .18);
    place(g, paw(k, '#A87342', .94), 0, .45, .207);
    place(g, k.ball(.14, '#D9A365', 'wood', 1.14, .73, 1), .38, .09, .23);
  } else if (id.endsWith('-wall') || id.endsWith('-floor')) {
    const wall = id.endsWith('-wall');
    const palette = id === 'sage-wall' ? ['#BAC9A1', '#9DB28D'] : id === 'cream-wall' ? ['#F3DCB1', '#E4C796'] :
      id === 'oak-floor' ? ['#D9A974', '#E9B986'] : ['#9F6C4E', '#BC8761'];
    for (let i = 0; i < 8; i++) {
      const strip = k.box(wall ? .15 : 1.18, wall ? .93 : .115, .06, palette[i % 2]!, wall ? 'paint' : 'wood', .012);
      place(g, strip, wall ? -.525 + i * .15 : 0, wall ? .48 : .08 + i * .115, 0);
    }
  } else {
    return furnitureModel(k, id);
  }
  return g;
}

function cuttingMatTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#5F8595';
  context.fillRect(0, 0, 256, 256);
  for (let i = 0; i <= 256; i += 16) {
    const major = i % 64 === 0;
    context.fillStyle = major ? 'rgba(255,248,234,.46)' : 'rgba(255,248,234,.17)';
    const w = major ? 2 : 1;
    context.fillRect(i - w / 2, 0, w, 256);
    context.fillRect(0, i - w / 2, 256, w);
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

function pencil(k: Kit) {
  const g = new T.Group();
  const along = (mesh: T.Mesh, x: number) => { mesh.rotation.z = -Math.PI / 2; mesh.position.x = x; g.add(mesh); };
  along(k.cyl(.11, .11, 2.4, '#E4AD48', 'paint', 6), 0);
  along(k.cyl(0, .11, .42, '#EBCF95', 'wood', 6), 1.41);
  along(k.cyl(0, .036, .12, '#3D3A36', 'paint', 6), 1.61);
  along(k.cyl(.116, .116, .16, '#BDB8AC', 'metal', 12), -1.28);
  along(k.cyl(.11, .11, .22, '#C65D42', 'paint', 12), -1.47);
  return g;
}

function ruler(k: Kit) {
  const g = new T.Group();
  place(g, k.box(4.4, .05, .5, '#EBCF95', 'wood', .02), 0, 0, 0);
  for (let i = 0; i <= 21; i++) {
    const long = i % 5 === 0;
    place(g, k.box(.026, .012, long ? .22 : .12, '#6B4E32', 'paint', .001), -2.1 + i * .2, .03, -.25 + (long ? .11 : .06));
  }
  return g;
}

function paintCan(k: Kit, color: string) {
  const g = new T.Group();
  place(g, k.cyl(.36, .36, .62, '#BDB8AC', 'metal', 20), 0, .31, 0);
  place(g, k.cyl(.365, .365, .3, color, 'paint', 20), 0, .3, 0);
  place(g, k.cyl(.37, .37, .05, color, 'paint', 20), 0, .645, 0);
  place(g, k.ball(.07, color, 'paint', 1, 1.6, 1), .3, .5, .17);
  return g;
}

/**
 * Edit mode (GAME_LOOP_REDESIGN §7.6): the cabin sits on a model maker's workbench —
 * wood tabletop, vintage-blue cutting mat, pencil, ruler, tape and paint pots around it.
 */
export function workbenchModel(k: Kit, width = 8) {
  const g = new T.Group();
  g.name = 'Workbench';
  const castBefore = k.castShadow;
  const cx = (width - 8) / 2;
  const top = -.515;
  k.castShadow = false;
  const matW = width + 3.6, matD = 10.8;
  // A finite tabletop (edges in frame) so the cabin reads as a model on a bench, not on an endless floor.
  const planks = ['#B98552', '#AE7B4A'];
  const tableW = matW + 5.2;
  for (let i = 0; i < 12; i++) place(g, k.box(tableW, .34, 1.26, planks[i % 2]!, 'wood', 0), cx, top - .22, -7.2 + i * 1.3);
  place(g, k.box(tableW + .2, .5, .3, '#8A5C37', 'wood', .06), cx, top - .3, 8.2);
  place(g, k.box(.3, .5, 15.6, '#8A5C37', 'wood', .06), cx + tableW / 2 + .05, top - .3, .55);
  place(g, k.box(matW, .05, matD, '#4D7383', 'paint', .02), cx, top - .025, .3);
  const texture = cuttingMatTexture();
  texture.repeat.set(matW / 2.4, matD / 2.4);
  const sheet = k.decal(matW - .28, matD - .28, texture, { roughness: .92 });
  sheet.rotation.x = -Math.PI / 2;
  place(g, sheet, cx, top + .002, .3);
  place(g, k.box(.74, .02, .74, '#F3D57A', 'card', .01), width - 2.55, top + .01, -.9, .32);
  place(g, k.box(.74, .02, .74, '#F3D57A', 'card', .01), width - 2.3, top + .03, -.55, -.12);
  k.castShadow = true;
  place(g, pencil(k), width - 2.15, top + .11, 1.6, .62);
  place(g, ruler(k), cx - 1.6, top + .025, 5.25, .06);
  place(g, k.cyl(.62, .62, .34, '#E8DCC0', 'paint', 28), width - 2.2, top + .17, -3.5);
  place(g, k.cyl(.36, .36, .35, '#A77C4A', 'card', 20), width - 2.2, top + .175, -3.5);
  const square = new T.Group();
  place(square, k.box(.2, .07, 2.3, '#8A5C37', 'wood', .02), 0, 0, 0);
  place(square, k.box(1.5, .04, .17, '#BDB8AC', 'metal', .01), .85, .02, -1.06);
  place(g, square, width - 1.75, top + .035, 3.2, -.35);
  for (const [x, z, color] of [[-5.7, 4.5, '#91A783'], [-5.05, 5.35, '#C65D42'], [-6.25, 5.5, '#E4AD48']] as const) {
    place(g, paintCan(k, color), x, top, z);
  }
  place(g, parcel(k, .55), width - 1.25, top, 5.0, .4);
  k.castShadow = castBefore;
  return bakeStatic(g, k);
}
