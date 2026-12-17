/** English dictionary: zh-TW source text → English. Split by area; merged here. */
import { PLAY } from './en/play';
import { MENU } from './en/menu';
import { CAT } from './en/cat';
import { TOWN } from './en/town';
import { DATA } from './en/data';
import { LEVELS } from './en/levels';
import { GUIDE } from './en/guide';

export const EN: Readonly<Record<string, string>> = { ...PLAY, ...MENU, ...CAT, ...TOWN, ...DATA, ...LEVELS, ...GUIDE };
