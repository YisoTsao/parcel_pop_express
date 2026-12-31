import { create } from 'zustand';

/** Screen-space anchors of each board row (CSS px within the stage canvas), for DOM arrow buttons. */
export interface RowAnchor {
  y: number;
  left: number;
  right: number;
  height: number;
}

/** Screen-space anchors of each board column: x centre, top/bottom rim, cell width. */
export interface ColAnchor {
  x: number;
  topY: number;
  bottomY: number;
  width: number;
}

/** The free rectangle (stage px) between the DOM HUD and the controls; the camera fits the tray inside it. */
export interface BoardRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface LayoutState {
  rows: RowAnchor[] | null;
  cols: ColAnchor[] | null;
  boardRect: BoardRect | null;
  /** The home 3D diorama drew its first frame (its static placeholder may fade out). */
  homeSceneReady: boolean;
  /** The level board has drawn a frame and can take input (cleared when it unmounts). */
  boardReady: boolean;
  set(rows: RowAnchor[], cols: ColAnchor[]): void;
  setBoardRect(r: BoardRect): void;
}

export const useLayout = create<LayoutState>((set, get) => ({
  rows: null,
  cols: null,
  boardRect: null,
  homeSceneReady: false,
  boardReady: false,
  set: (rows, cols) => set({ rows, cols }),
  setBoardRect: (r) => {
    const o = get().boardRect;
    if (o && Math.abs(o.x - r.x) < 0.5 && Math.abs(o.y - r.y) < 0.5 && Math.abs(o.w - r.w) < 0.5 && Math.abs(o.h - r.h) < 0.5) return;
    set({ boardRect: r });
  },
}));
