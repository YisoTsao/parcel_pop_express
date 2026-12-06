import type { LevelDefinition } from '../engine';

/** Standalone visual-review scenario, outside the campaign's validated ID range. */
export const visualTestLevel: LevelDefinition = {
  id: 0,
  name: '森林分揀站',
  width: 8,
  height: 8,
  colors: 5,
  seed: 721,
  moveLimit: 22,
  allowColumnMoves: true,
  board: [
    'RGBYPGRB',
    'BGRYPBRG',
    'PYG1RPBY',
    'GRBGPYRG',
    'YPRBGYBP',
    'RBGYPRGB',
    'PYGRBYPG',
    'GBYPRGBY',
  ],
  objectives: [
    { type: 'collectColor', color: 'R', count: 18 },
    { type: 'collectColor', color: 'G', count: 16 },
    { type: 'clearCrates', count: 1 },
  ],
  witnessMoves: [
    { line: 'row', index: 2, direction: 'left' },
    { line: 'col', index: 3, direction: 'down' },
    { line: 'col', index: 2, direction: 'up' },
    { line: 'col', index: 3, direction: 'up' },
    { line: 'row', index: 2, direction: 'left' },
  ],
};
