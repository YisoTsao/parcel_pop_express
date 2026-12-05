/**
 * Pure rule types for rules v2.0.0 (GAME_RULES.md is the authority).
 * Nothing in game/engine may import React, Three or DOM APIs.
 */
export const RULE_VERSION = '2.2.0' as const;
/** Level files written for these versions load unchanged (v2.2 only adds optional fields). */
export const COMPATIBLE_RULE_VERSIONS = ['2.1.0', '2.2.0'] as const;
/** Default board size (v2.0 levels). v2.1 levels may be 5..8 wide/high. */
export const BOARD_SIZE = 6;
export const MIN_BOARD = 5;
export const MAX_BOARD = 8;
/** Palette order is part of the RNG contract: colorIndex = state % colorCount over this prefix. */
export const COLORS = ['R', 'B', 'G', 'Y', 'P'] as const;
export const DEFAULT_COLOR_COUNT = 4;
export const MIN_COLORS = 3;
export const MAX_COLORS = 5;
export const MAX_CASCADE_ROUNDS = 64;

export type Color = (typeof COLORS)[number];
export type Special = 'rocketRow' | 'rocketCol' | 'bomb';

export interface ParcelTile {
  kind: 'parcel';
  color: Color;
  special?: Special;
  /** Frozen parcels move and fall but never match until thawed. */
  ice?: boolean;
  /** v2.2 locked (chained) parcel: pinned in place (no shift, no fall), still matches; a match or blast opens the lock. */
  lock?: boolean;
}
export interface CrateTile {
  kind: 'crate';
  /** Remaining hits (1 or 2). Removed at 0. */
  hp: number;
}
/** v2.2 irregular boards: a hole in the board. Never moves, matches, falls or refills. */
export interface VoidTile {
  kind: 'void';
}
export type Tile = ParcelTile | CrateTile | VoidTile;
export type Cell = Tile | null;
/** board[r][c]; r=0 top row, c=0 left column. */
export type Board = Cell[][];
/** Stable board: no nulls. */
export type StableBoard = Tile[][];

export type RowDirection = 'left' | 'right';
export type ColDirection = 'up' | 'down';
export type Direction = RowDirection | ColDirection;
export type Move =
  | { line: 'row'; index: number; direction: RowDirection }
  | { line: 'col'; index: number; direction: ColDirection };

export interface Pos {
  r: number;
  c: number;
}

export type Objective =
  | { type: 'collectColor'; color: Color; count: number }
  | { type: 'clearCrates'; count: number }
  | { type: 'breakIce'; count: number }
  | { type: 'openLocks'; count: number };
export type ObjectiveType = Objective['type'];

export interface LevelDefinition {
  id: number;
  name: string;
  /** 5..8 (v2.0 levels are always 6). */
  width: number;
  height: number;
  /** Colours in play: the first N of COLORS (R,B,G,Y,P). Defaults to 4. */
  colors?: number;
  moveLimit: number;
  seed: number;
  allowColumnMoves: boolean;
  /** `height` strings × `width` tokens: R/B/G/Y/P parcel, lowercase = frozen parcel, 1/2 tape crate with that many hits, `#` = hole (v2.2). */
  board: string[];
  /** v2.2: cells holding a locked parcel (must be plain, non-frozen parcels). */
  locks?: Pos[];
  /** v2.2: automatic belts. After the player's turn settles (and the level is not yet won) every belt shifts one cell, in list order, then the board resolves again. */
  conveyors?: Move[];
  objectives: Objective[];
  /** Test-only witness. Runtime never uses it to help the player. */
  witnessMoves: Move[];
  /** Optional designer note shown on level select / start. */
  hint?: string;
}

export interface LevelFile {
  ruleVersion: string;
  levels: LevelDefinition[];
}

export type GameStatus = 'ready' | 'resolving' | 'won' | 'lost';

export type ColorCount = Record<Color, number>;

export interface Progress {
  collected: ColorCount;
  cratesCleared: number;
  iceBroken: number;
  locksOpened: number;
}

export interface ObjectiveProgress {
  type: ObjectiveType;
  color?: Color;
  target: number;
  current: number;
  done: boolean;
}

export interface GameState {
  ruleVersion: typeof RULE_VERSION;
  levelId: number;
  width: number;
  height: number;
  colorCount: number;
  board: StableBoard;
  moveLimit: number;
  remainingMoves: number;
  allowColumnMoves: boolean;
  conveyors: Move[];
  objectives: Objective[];
  progress: Progress;
  rngState: number;
  comboCount: number;
  maxCombo: number;
  totalCleared: number;
  specialsCreated: number;
  score: number;
  turn: number;
  status: GameStatus;
}

export interface FallStep {
  from: Pos;
  to: Pos;
}
export interface SpawnStep {
  position: Pos;
  color: Color;
  /** Empty cells in that column (spawn height for animation). */
  dropDistance: number;
}
export interface CreatedSpecial {
  pos: Pos;
  color: Color;
  special: Special;
}
export interface Blast {
  origin: Pos;
  special: Special;
  cells: Pos[];
}

export type TurnEvent =
  | { type: 'LINE_SHIFTED'; turn: number; move: Move }
  | {
      type: 'MATCH_REMOVED';
      turn: number;
      cascadeIndex: number;
      /** Every parcel removed this round (matched or blasted), row-major. */
      cells: Pos[];
      colors: Color[];
      /** Cells that were part of a 3+ line (subset of cells ∪ created positions). */
      matched: Pos[];
      created: CreatedSpecial[];
      blasts: Blast[];
      /** Crates hit this round with their hp afterwards (0 = destroyed). */
      crateHits: { pos: Pos; hp: number }[];
      thawed: Pos[];
      /** v2.2: locked parcels opened this round (they stay on the board). */
      unlocked: Pos[];
    }
  | { type: 'CONVEYOR_SHIFTED'; turn: number; moves: Move[] }
  | { type: 'CELLS_FELL'; turn: number; cascadeIndex: number; falls: FallStep[] }
  | { type: 'CELLS_SPAWNED'; turn: number; cascadeIndex: number; spawns: SpawnStep[] }
  | { type: 'OBJECTIVES_UPDATED'; turn: number; progress: Progress; objectives: ObjectiveProgress[] }
  | { type: 'TURN_COMPLETED'; turn: number; remainingMoves: number }
  | { type: 'LEVEL_WON'; turn: number }
  | { type: 'LEVEL_LOST'; turn: number };

export interface TurnResult {
  nextState: GameState;
  events: TurnEvent[];
}

export type EngineErrorCode = 'ENGINE_CASCADE_LIMIT' | 'ENGINE_INVALID_MOVE' | 'ENGINE_NOT_READY';

export class EngineError extends Error {
  readonly code: EngineErrorCode;
  readonly detail: Record<string, unknown>;
  constructor(code: EngineErrorCode, message: string, detail: Record<string, unknown> = {}) {
    super(`${code}: ${message}`);
    this.name = 'EngineError';
    this.code = code;
    this.detail = detail;
  }
}

export type MatchEvent = Extract<TurnEvent, { type: 'MATCH_REMOVED' }>;
