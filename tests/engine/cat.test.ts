import { readFileSync } from 'node:fs';
import { AnimationClip, Group, Object3D, VectorKeyframeTrack } from 'three';
import { expect, it } from 'vitest';
import { sanitize } from '../../src/shared/storage';
import { CatAnimation, CAT_CLIPS } from '../../src/game/cat/catAnimation';
import { CHARACTER, ITEMS, SOCKETS, STARTER_ITEMS } from '../../src/game/cat/catalog';
import { commitLook, defaultWardrobe, purchase } from '../../src/game/cat/wardrobeSave';

it('migrates existing progress and sanitizes slots and ownership independently', () => {
  expect(sanitize({ schemaVersion: 1, completedLevelIds: [1], lastLevelId: 2 })).toMatchObject({
    completedLevelIds: [1], lastLevelId: 2, wardrobe: defaultWardrobe(),
  });
  const save = sanitize({ schemaVersion: 1, wardrobe: {
    coins: 42, owned: ['delivery-parcel', 'forged', 'delivery-parcel'],
    equipped: { back: 'delivery-parcel', neck: 'delivery-parcel', fur: 'caramel-tabby' },
    collection: [{ name: '郵差', slots: { back: 'delivery-parcel', chest: 'delivery-parcel' } }],
  } });
  expect(save.wardrobe).toEqual({
    coins: 42, owned: [...STARTER_ITEMS, 'delivery-parcel'], equipped: { back: 'delivery-parcel' },
    collection: [{ name: '郵差', slots: { back: 'delivery-parcel' } }],
  });
});

it('charges once, handles simultaneous slots, and keeps outfit snapshots separate from equipped items', () => {
  const parcel = purchase(defaultWardrobe(), 'delivery-parcel')!;
  const mixed = purchase(parcel, 'caramel-tabby')!;
  expect(mixed.coins).toBe(0);
  expect(purchase(mixed, 'delivery-parcel')).toBeNull();
  expect(purchase(mixed, 'post-office-apron')).toBeNull();
  const look = { back: 'delivery-parcel', fur: 'caramel-tabby' };
  expect(commitLook(mixed, { back: 'caramel-tabby' })).toBeNull();
  const dressed = commitLook(mixed, look)!;
  expect(dressed.equipped).toEqual(look);
  const collected = commitLook(dressed, look, '外出')!;
  const bare = commitLook(collected, {})!;
  expect(bare.equipped).toEqual({});
  expect(bare.collection).toEqual([{ name: '外出', slots: look }]);
});

it('queues sleep and wake transitions and returns one-shot activities to their base loop', () => {
  const group = new Group();
  const bone = new Object3D();
  bone.name = 'Root';
  group.add(bone);
  const clips = CAT_CLIPS.map((name, i) => new AnimationClip(name, .2, [
    new VectorKeyframeTrack('Root.position', [0, .2], [0, i, 0, 0, i + .1, 0]),
  ]));
  const animator = new CatAnimation(group, clips);
  animator.request('sleeping');
  expect(animator.clip).toBe('SitDown');
  animator.update(.21);
  expect(animator.clip).toBe('SitLoop');
  animator.update(.02);
  expect(animator.clip).toBe('LieDown');
  animator.update(.21);
  expect(animator.clip).toBe('SleepLoop');
  animator.request('idle');
  expect(animator.clip).toBe('WakeUp');
  animator.update(.21);
  expect(animator.clip).toBe('Idle');
  animator.request('eating');
  animator.update(.21);
  animator.update(.03);
  expect(animator.clip).toBe('Eat');
  animator.update(.21);
  expect(animator.clip).toBe('SitLoop');
  animator.setReducedMotion(true);
  animator.request('sleeping');
  expect(animator.clip).toBe('SleepLoop');
  animator.dispose();
});

it('ships every catalog asset and all master clips, sockets and lowered idle arms', () => {
  for (const item of ITEMS) {
    const path = item.mode === 'material' ? item.map : item.model;
    if (path) expect(readFileSync(`public${path}`).length).toBeGreaterThan(0);
    if (item.thumbnail) expect(readFileSync(`public${item.thumbnail}`).length).toBeGreaterThan(0);
  }
  const glb = readFileSync(`public${CHARACTER.model}`);
  const header = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
  const names = header.nodes.map((node: { name: string }) => node.name);
  expect(names).toEqual(expect.arrayContaining([CHARACTER.rig, CHARACTER.body, ...Object.values(SOCKETS)]));
  expect(header.skins).toHaveLength(1);
  expect(header.animations.map((clip: { name: string }) => clip.name).sort()).toEqual([...CAT_CLIPS].sort());
  const idle = header.animations.find((clip: { name: string }) => clip.name === 'Idle');
  expect(idle.channels).toContainEqual(expect.objectContaining({ target: { node: names.indexOf('UpperArm_L'), path: 'rotation' } }));
});

it('finds collision-free paths between the spawn and every furniture anchor', async () => {
  const { housePath, walkableSegment } = await import('../../src/game/cat/housePath');
  const { SPAWN, ROOMS } = await import('../../src/game/cat/houseCatalog');
  const anchors = Object.values(ROOMS).map(room => room.anchor);
  for (const from of [SPAWN, ...anchors]) for (const to of anchors) {
    const path = housePath(from, to);
    expect(path).not.toBeNull();
    expect(path!.at(-1)).toEqual(to);
    let previous = from;
    for (const waypoint of path!) {
      expect(walkableSegment(previous, waypoint)).toBe(true);
      previous = waypoint;
    }
  }
});
