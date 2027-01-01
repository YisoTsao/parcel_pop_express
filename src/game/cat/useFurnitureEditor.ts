import { playSfx } from '../../shared/audio';
import { useMemo, useState } from 'react';
import { HOUSE_BY_ID, type Point } from './houseCatalog';
import { attachedLayout, availablePosition, countPlaced, furnitureDefinition, nextTurn, placementError, preferredPosition,
  snapPlacement, type FurnitureInstance } from './furniturePlacement';
import { unreachableFurniture } from './housePath';
import { roomWidth, stageOf } from './houseProgression';
import { availableRoomInventory, type HouseSave } from './houseSave';
import { t } from '../../shared/i18n';

type History = { past: FurnitureInstance[][]; layout: FurnitureInstance[]; future: FurnitureInstance[][] };
const historyOf = (layout: FurnitureInstance[]): History => ({ past: [], layout, future: [] });

export function useFurnitureEditor(house: HouseSave, saveLayout: (layout: FurnitureInstance[]) => boolean, notify: (text: string) => void) {
  const [history, setHistory] = useState(() => historyOf(house.layout));
  const [candidate, setCandidate] = useState<FurnitureInstance | null>(null);
  const [dirty, setDirty] = useState(false);
  const { layout, past, future } = history;
  const width = roomWidth(house.level, house.activeRoom);
  const existing = !!candidate && layout.some(item => item.id === candidate.id);
  const invalid = useMemo(() => {
    if (!candidate) return null;
    const error = placementError(candidate, layout, width);
    if (error) return error;
    const proposed = attachedLayout([...layout.filter(item => item.id !== candidate.id), candidate]);
    const blocked = unreachableFurniture(proposed, width);
    return blocked ? t('請保留通往{name}的通道', { name: HOUSE_BY_ID.get(blocked.productId)?.name ?? '' }) : null;
  }, [candidate, layout, width]);
  const reset = () => { setHistory(historyOf(house.layout)); setCandidate(null); setDirty(false); };
  const confirmChange = (proposed: FurnitureInstance[]) => {
    const next = attachedLayout(proposed);
    const blocked = unreachableFurniture(next, width);
    if (blocked) {
      notify(t('請保留通往{name}的通道', { name: HOUSE_BY_ID.get(blocked.productId)?.name ?? t('家具') }));
      return;
    }
    playSfx('thud');
    setHistory({ past: [...past.slice(-39), layout], layout: next, future: [] });
    setCandidate(null);
    setDirty(true);
    notify(t('配置已變更，記得儲存。'));
  };
  const start = (id: string) => {
    const available = (availableRoomInventory(house)[id] ?? 0) - countPlaced(layout, id);
    if (available <= 0 || layout.length >= stageOf(house.level).capacity) { notify(t('倉庫目前沒有可放置的這款家具。')); return; }
    const initial: FurnitureInstance = { id: crypto.randomUUID(), productId: id, turn: 0, position: preferredPosition(id) };
    setCandidate(availablePosition(initial, layout, width) ?? initial);
    notify('');
  };
  const select = (item: FurnitureInstance) => { setCandidate(item); notify(''); };
  const move = (id: string, point: Point) => {
    setCandidate(before => {
      if (before?.id !== id) return before;
      const after = snapPlacement(before, point, layout);
      return before.position[0] === after.position[0] && before.position[1] === after.position[1] &&
        before.turn === after.turn && before.mount === after.mount ? before : after;
    });
  };
  const moveToHost = (id: string) => {
    const host = layout.find(item => item.id === id);
    if (host) setCandidate(before => before && { ...before, position: host.position, mount: host.id });
  };
  const nudge = (delta: Point) => {
    if (candidate) move(candidate.id, [candidate.position[0] + delta[0], candidate.position[1] + delta[1]]);
  };
  const rotate = () => setCandidate(before => {
    if (!before) return before;
    if (furnitureDefinition(before.productId)?.type === 'Wall') {
      const next: FurnitureInstance = before.turn === 0 ? { ...before, position: [-4, -1.75], turn: 1 } :
        { ...before, position: [1, -3.5], turn: 0 };
      return availablePosition(next, layout.filter(item => item.id !== before.id), width) ?? next;
    }
    return { ...before, turn: nextTurn(before.turn) };
  });
  const confirm = () => {
    if (!candidate || invalid) return;
    confirmChange(existing ? layout.map(other => other.id === candidate.id ? candidate : other) : [...layout, candidate]);
  };
  const putAway = () => {
    if (existing) confirmChange(layout.filter(other => other.id !== candidate!.id && other.mount !== candidate!.id));
    else setCandidate(null);
  };
  const undo = () => {
    const previous = past.at(-1);
    if (!previous) return;
    setCandidate(null);
    setDirty(true);
    setHistory({ past: past.slice(0, -1), layout: previous, future: [layout, ...future] });
  };
  const redo = () => {
    const next = future[0];
    if (!next) return;
    setCandidate(null);
    setDirty(true);
    setHistory({ past: [...past, layout], layout: next, future: future.slice(1) });
  };
  const save = () => {
    if (candidate) { notify(t('請先確認或取消目前的家具擺放。')); return; }
    if (!saveLayout(layout)) { notify(t('無法儲存，請檢查家具數量與通道。')); return; }
    setDirty(false);
    playSfx('stamp');
    notify(t('房間配置已儲存。'));
  };

  return { layout, candidate, existing, invalid, dirty, canUndo: past.length > 0, canRedo: future.length > 0,
    reset, start, select, move, moveToHost, nudge, rotate, confirm, putAway, undo, redo, save,
    cancel: () => setCandidate(null) };
}
