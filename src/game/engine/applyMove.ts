import { isFixed, parseBoardRows } from './board';
import { addCounts, cloneProgress, emptyProgress, objectiveProgress, objectivesMet } from './objectives';
import { resolveBoard } from './resolve';
import { applyShift, movableCount } from './shift';
import {
  DEFAULT_COLOR_COUNT,
  EngineError,
  RULE_VERSION,
  type GameState,
  type LevelDefinition,
  type Move,
  type Progress,
  type StableBoard,
  type TurnEvent,
  type TurnResult,
} from './types';

/** Fresh state for a level. Restart = call this again. */
export function createGameState(level: LevelDefinition): GameState {
  const board = parseBoardRows(level.board, level.locks ?? []);
  return {
    ruleVersion: RULE_VERSION,
    levelId: level.id,
    width: board[0]?.length ?? level.width,
    height: board.length,
    colorCount: level.colors ?? DEFAULT_COLOR_COUNT,
    board,
    moveLimit: level.moveLimit,
    remainingMoves: level.moveLimit,
    allowColumnMoves: level.allowColumnMoves,
    conveyors: (level.conveyors ?? []).map((m) => ({ ...m })),
    objectives: level.objectives.map((o) => ({ ...o })),
    progress: emptyProgress(),
    rngState: level.seed >>> 0,
    comboCount: 0,
    maxCombo: 0,
    totalCleared: 0,
    specialsCreated: 0,
    score: 0,
    turn: 0,
    status: 'ready',
  };
}

export function isValidMove(move: unknown, allowColumnMoves = true, width = 6, height = width): move is Move {
  if (typeof move !== 'object' || move === null) return false;
  const m = move as Record<string, unknown>;
  if (typeof m.index !== 'number' || !Number.isInteger(m.index) || m.index < 0) return false;
  if (m.line === 'row') return m.index < height && (m.direction === 'left' || m.direction === 'right');
  if (m.line === 'col') return allowColumnMoves && m.index < width && (m.direction === 'up' || m.direction === 'down');
  return false;
}

/** v2.2: a line with fewer than 2 movable cells (holes / locks) cannot be shifted. */
export function lineCanShift(board: StableBoard, move: Move): boolean {
  return movableCount(board, move, isFixed) >= 2;
}

function addProgress(a: Progress, b: Progress): Progress {
  return {
    collected: addCounts(a.collected, b.collected),
    cratesCleared: a.cratesCleared + b.cratesCleared,
    iceBroken: a.iceBroken + b.iceBroken,
    locksOpened: a.locksOpened + b.locksOpened,
  };
}

/**
 * The single entry point for a player action: synchronously computes the whole turn and
 * returns the committed state plus the events the presenter animates. Never mutates `state`.
 */
export function applyMove(state: GameState, move: Move, maxRounds?: number): TurnResult {
  if (state.status !== 'ready') throw new EngineError('ENGINE_NOT_READY', `cannot move while status=${state.status}`);
  if (state.remainingMoves <= 0) throw new EngineError('ENGINE_NOT_READY', 'no moves remaining');
  if (!isValidMove(move, state.allowColumnMoves, state.width, state.height) || !lineCanShift(state.board, move))
    throw new EngineError('ENGINE_INVALID_MOVE', `invalid move ${JSON.stringify(move)}`);

  const turn = state.turn + 1;
  const events: TurnEvent[] = [{ type: 'LINE_SHIFTED', turn, move: { ...move } }];
  const shifted = applyShift(state.board, move);
  let res = resolveBoard(shifted as GameState['board'], state.rngState, turn, move, maxRounds, state.colorCount);
  events.push(...res.events);
  let progress = res.rounds > 0 ? addProgress(state.progress, res.gained) : cloneProgress(state.progress);

  // v2.2 conveyor phase (GAME_RULES §6.1): belts tick once after the player's cascade settles,
  // unless the delivery is already complete; then the board resolves again.
  let totals = { rounds: res.rounds, removedCells: res.removedCells, specialsCreated: res.specialsCreated, score: res.score };
  const belts = state.conveyors.filter((m) => lineCanShift(res.board, m));
  if (belts.length > 0 && !objectivesMet(state.objectives, progress)) {
    let b = res.board as GameState['board'];
    for (const m of belts) b = applyShift(b, m) as GameState['board'];
    events.push({ type: 'CONVEYOR_SHIFTED', turn, moves: belts.map((m) => ({ ...m })) });
    res = resolveBoard(b, res.rngState, turn, null, maxRounds, state.colorCount, totals.rounds);
    events.push(...res.events);
    if (res.rounds > 0) progress = addProgress(progress, res.gained);
    totals = {
      rounds: totals.rounds + res.rounds,
      removedCells: totals.removedCells + res.removedCells,
      specialsCreated: totals.specialsCreated + res.specialsCreated,
      score: totals.score + res.score,
    };
  }
  const remainingMoves = state.remainingMoves - 1;
  events.push({ type: 'OBJECTIVES_UPDATED', turn, progress: cloneProgress(progress), objectives: objectiveProgress(state.objectives, progress) });

  // Settlement (GAME_RULES §7): all cascades first, then objectives; a win beats running out of moves.
  const won = objectivesMet(state.objectives, progress);
  const status = won ? 'won' : remainingMoves === 0 ? 'lost' : 'ready';
  events.push({ type: 'TURN_COMPLETED', turn, remainingMoves });
  if (status === 'won') events.push({ type: 'LEVEL_WON', turn });
  if (status === 'lost') events.push({ type: 'LEVEL_LOST', turn });

  return {
    nextState: {
      ...state,
      board: res.board,
      remainingMoves,
      objectives: state.objectives.map((o) => ({ ...o })),
      progress,
      rngState: res.rngState,
      conveyors: state.conveyors.map((m) => ({ ...m })),
      comboCount: totals.rounds,
      maxCombo: Math.max(state.maxCombo, totals.rounds),
      totalCleared: state.totalCleared + totals.removedCells,
      specialsCreated: state.specialsCreated + totals.specialsCreated,
      score: state.score + totals.score,
      turn,
      status,
    },
    events,
  };
}

/** Replays moves from the level start; stops once the game ends. */
export function replay(level: LevelDefinition, moves: Move[]): { state: GameState; events: TurnEvent[] } {
  let state = createGameState(level);
  const all: TurnEvent[] = [];
  for (const m of moves) {
    if (state.status !== 'ready') break;
    const r = applyMove(state, m);
    state = r.nextState;
    all.push(...r.events);
  }
  return { state, events: all };
}

/** All legal moves in fixed order: rows 0..h-1 (left, right), then columns 0..w-1 (up, down) if allowed. */
export function legalMoves(allowColumnMoves: boolean, width = 6, height = width): Move[] {
  const out: Move[] = [];
  for (let i = 0; i < height; i++) {
    out.push({ line: 'row', index: i, direction: 'left' }, { line: 'row', index: i, direction: 'right' });
  }
  if (allowColumnMoves)
    for (let i = 0; i < width; i++) out.push({ line: 'col', index: i, direction: 'up' }, { line: 'col', index: i, direction: 'down' });
  return out;
}

export function moveLabel(m: Move): string {
  return `${m.line === 'row' ? 'R' : 'C'}${m.index}${m.direction[0]!.toUpperCase()}`;
}

/** Candidate moves for a level definition (uses its board size). Filter with `lineCanShift` per state on v2.2 boards. */
export function levelMoves(level: Pick<LevelDefinition, 'allowColumnMoves' | 'board'>): Move[] {
  return legalMoves(level.allowColumnMoves, level.board[0]?.length ?? 6, level.board.length);
}

/** Moves applyMove accepts in this state (holes / locks can make a line unshiftable). */
export function stateMoves(state: GameState, candidates: Move[] = legalMoves(state.allowColumnMoves, state.width, state.height)): Move[] {
  return candidates.filter((m) => lineCanShift(state.board, m));
}
