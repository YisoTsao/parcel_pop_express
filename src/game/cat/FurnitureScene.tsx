import { HouseKit } from './houseMaterials';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { BufferGeometry, CanvasTexture, DoubleSide, Plane, Raycaster, Vector2, Vector3, type Group } from 'three';
import { Kit, bakeStatic } from '../render3d/kitbash';
import { furnitureModel } from './houseModels';
import { ROOM_HALF, furnitureDefinition, renderPlacement, rotatedSize, type FurnitureInstance } from './furniturePlacement';
import type { Point } from './houseCatalog';

export interface FurnitureEditPreview {
  project?: (x: number, y: number) => void;
  candidate: FurnitureInstance | null;
  invalid: string | null;
  select: (item: FurnitureInstance) => void;
  move: (id: string, point: Point) => void;
}

function floorGrid(width: number) {
  const points: Vector3[] = [];
  const [w, d] = ROOM_HALF;
  for (let x = -w; x <= width - w; x++) points.push(new Vector3(x, .023, -d), new Vector3(x, .023, d));
  for (let z = -d; z <= d; z++) points.push(new Vector3(-w, .023, z), new Vector3(width - w, .023, z));
  return new BufferGeometry().setFromPoints(points);
}

function ambientShadow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d')!;
  const gradient = context.createRadialGradient(32, 32, 3, 32, 32, 31);
  gradient.addColorStop(0, 'rgba(55,45,35,.51)');
  gradient.addColorStop(.54, 'rgba(55,45,35,.28)');
  gradient.addColorStop(1, 'rgba(55,45,35,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  return new CanvasTexture(canvas);
}

type FurnitureCache = { kit: Kit; models: Map<string, Group> };
function Piece({ item, height, cache, shadow, candidate, invalid, onClick, onDown }: {
  item: FurnitureInstance; height: number; cache: FurnitureCache; shadow: CanvasTexture; candidate: boolean; invalid: boolean;
  onClick?: (event: ThreeEvent<MouseEvent>) => void; onDown?: (event: ThreeEvent<PointerEvent>) => void;
}) {
  const model = useMemo(() => {
    let source = cache.models.get(item.productId);
    if (!source) {
      source = bakeStatic(furnitureModel(cache.kit, item.productId), cache.kit);
      cache.models.set(item.productId, source);
    }
    return source.clone(true);
  }, [cache, item.productId]);
  const definition = furnitureDefinition(item.productId)!;
  const [w, d] = definition.footprint;
  const color = invalid ? '#ce5049' : '#619c55';
  const markerW = w + .18;
  const markerD = d + .18;
  const lines = useMemo(() => {
    const x = markerW / 2;
    const z = markerD / 2;
    const corners = [[-x, -z], [x, -z], [x, z], [-x, z]];
    const points = corners.flatMap(([x, z], i) => {
      const [nextX, nextZ] = corners[(i + 1) % corners.length]!;
      return [new Vector3(x, .09, z), new Vector3(nextX, .09, nextZ), new Vector3(x, .027, z), new Vector3(x, .09, z)];
    });
    return new BufferGeometry().setFromPoints(points);
  }, [markerW, markerD]);
  useEffect(() => () => lines.dispose(), [lines]);
  return <group name={item.id} position={[item.position[0], height, item.position[1]]} rotation={[0, item.turn * Math.PI / 2, 0]}>
    {definition.collisionBounds && <mesh position={[0, .012, 0]} rotation={[-Math.PI/2, 0, 0]} raycast={() => null}>
      <planeGeometry args={[w * 1.75, d * 1.75]} />
      <meshBasicMaterial map={shadow} transparent depthWrite={false} opacity={.55} />
    </mesh>}
    {candidate && <>
      <mesh position={[0, .086, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <planeGeometry args={[markerW, markerD]} />
        <meshBasicMaterial color={color} transparent opacity={.34} depthWrite={false} side={DoubleSide} />
      </mesh>
      <lineSegments geometry={lines} raycast={() => null}><lineBasicMaterial color={invalid ? color : '#ffda72'} /></lineSegments>
    </>}
    <group onClick={onClick} onPointerDown={onDown}><primitive object={model} /></group>
  </group>;
}

export function FurnitureScene({ width = 8, layout, edit, showGrid, selected, onFurniture }: {
  width?: number; layout: readonly FurnitureInstance[]; edit?: FurnitureEditPreview; showGrid: boolean; selected: string | null;
  onFurniture: (item: FurnitureInstance) => void;
}) {
  const { gl, camera } = useThree();
  const cache = useMemo<FurnitureCache>(() => ({ kit: new HouseKit(), models: new Map() }), []);
  const shadow = useMemo(ambientShadow, []);
  const grid = useMemo(() => floorGrid(width), [width]);
  const projection = useMemo(() => new Vector3(), []);
  useFrame(({ size }) => {
    if (!edit?.candidate || !edit.project) return;
    const item = renderPlacement(edit.candidate, layout);
    projection.set(item.position[0], item.height + .45, item.position[1]).project(camera);
    edit.project((projection.x + 1) * size.width / 2, (1 - projection.y) * size.height / 2);
  });
  const drag = useRef<{ identifier: number; item: FurnitureInstance; offset: Point; height: number } | null>(null);
  const editRef = useRef(edit);
  editRef.current = edit;
  useEffect(() => () => grid.dispose(), [grid]);
  const ground = useMemo(() => {
    const plane = new Plane(new Vector3(0, 1, 0), 0);
    const pointer = new Vector2();
    const ray = new Raycaster();
    const hit = new Vector3();
    return (event: Pick<PointerEvent, 'clientX' | 'clientY'>, height: number): Point | null => {
      const bounds = gl.domElement.getBoundingClientRect();
      pointer.set((event.clientX - bounds.left) * 2 / bounds.width - 1, 1 - (event.clientY - bounds.top) * 2 / bounds.height);
      ray.setFromCamera(pointer, camera);
      plane.constant = -height;
      const point = ray.ray.intersectPlane(plane, hit);
      return point ? [point.x, point.z] : null;
    };
  }, [camera, gl]);

  useEffect(() => () => { cache.kit.dispose(); shadow.dispose(); }, [cache, shadow]);
  useEffect(() => {
    const canvas = gl.domElement;
    const pointers = new Set<number>();
    const down = (event: PointerEvent) => {
      pointers.add(event.pointerId);
      if (pointers.size > 1) drag.current = null;
    };
    const move = (event: PointerEvent) => {
      const active = drag.current;
      if (!active || active.identifier !== event.pointerId || pointers.size !== 1) return;
      const point = ground(event, active.height);
      if (point) editRef.current?.move(active.item.id, [point[0] + active.offset[0], point[1] + active.offset[1]]);
    };
    const end = (event: PointerEvent) => {
      pointers.delete(event.pointerId);
      if (drag.current?.identifier === event.pointerId) drag.current = null;
    };
    canvas.addEventListener('pointerdown', down, true);
    canvas.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    return () => {
      canvas.removeEventListener('pointerdown', down, true);
      canvas.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
  }, [gl, ground]);

  const dragStart = (item: FurnitureInstance, event: ThreeEvent<PointerEvent>, candidate: boolean, height: number) => {
    if (!edit || event.button !== 0 || !event.nativeEvent.isPrimary) return;
    event.stopPropagation();
    if (!candidate) edit.select(item);
    const point = ground(event.nativeEvent, height);
    if (!point) return;
    gl.domElement.setPointerCapture(event.pointerId);
    drag.current = { identifier: event.pointerId, item, height, offset: [item.position[0] - point[0], item.position[1] - point[1]] };
  };
  const pieces = edit?.candidate ? [...layout.filter(item => item.id !== edit.candidate!.id), edit.candidate] : layout;
  return <>
    {edit && showGrid && <lineSegments geometry={grid} raycast={() => null}>
      <lineBasicMaterial color="#fff4dc" transparent opacity={.30} />
    </lineSegments>}
    {pieces.map(item => {
      const candidate = edit?.candidate?.id === item.id;
      const mounted = renderPlacement(item, pieces);
      return <Piece key={item.id} item={mounted} height={mounted.height} cache={cache} shadow={shadow} candidate={candidate}
        invalid={candidate && !!edit?.invalid} onDown={edit ? event => dragStart(mounted, event, candidate, mounted.height) : undefined}
        onClick={edit ? undefined : event => {
          if (event.delta <= 6) { event.stopPropagation(); onFurniture(item); }
        }} />;
    })}
    {!!selected && !edit && (() => {
      const item = pieces.find(piece => piece.id === selected);
      const definition = item && furnitureDefinition(item.productId);
      if (!definition?.collisionBounds || !item) return null;
      const [w, d] = rotatedSize(definition.footprint, item.turn);
      return <mesh position={[item.position[0], .024, item.position[1]]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <planeGeometry args={[w + .12, d + .12]} /><meshBasicMaterial color="#e6bd61" transparent opacity={.31} depthWrite={false} />
      </mesh>;
    })()}
  </>;
}
