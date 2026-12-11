import { storage } from '../../shared/platform';
import { PARK_BACKDROPS, type ParkBackdrop } from './townSave';

/**
 * 森林公園相簿 (docs/TOWN_EXPANSION_SPEC.md §4, T3). Photos are small JPEG data URLs kept under their own
 * localStorage key, so the main save (written after every level) stays small. Every access is guarded.
 */
export const ALBUM_KEY = 'parcel-pop-express.album';
export const ALBUM_LIMIT = 12;
/** Longest accepted data URL (~60 KB): a 360×270 JPEG at quality .72 is about 20–35 KB. */
const MAX_PHOTO_CHARS = 80_000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export interface Photo {
  id: string;
  date: string;
  backdrop: ParkBackdrop;
  pose: string;
  image: string;
}

export function sanitizeAlbum(raw: unknown): Photo[] {
  if (!Array.isArray(raw)) return [];
  const out: Photo[] = [];
  for (const p of raw) {
    if (!p || typeof p !== 'object') continue;
    const o = p as Partial<Photo>;
    if (typeof o.id !== 'string' || o.id.length > 40 || typeof o.date !== 'string' || !DATE.test(o.date)) continue;
    if (!PARK_BACKDROPS.includes(o.backdrop as ParkBackdrop) || typeof o.pose !== 'string' || o.pose.length > 20) continue;
    if (typeof o.image !== 'string' || !o.image.startsWith('data:image/jpeg;base64,') || o.image.length > MAX_PHOTO_CHARS) continue;
    out.push({ id: o.id, date: o.date, backdrop: o.backdrop as ParkBackdrop, pose: o.pose, image: o.image });
  }
  return out.slice(-ALBUM_LIMIT);
}

/** Newest last; the oldest photo drops off past the limit. */
export function addPhoto(album: readonly Photo[], photo: Photo): Photo[] {
  return sanitizeAlbum([...album, photo]);
}

export const removePhoto = (album: readonly Photo[], id: string) => album.filter(p => p.id !== id);

export function loadAlbum(): Photo[] {
  try {
    const s = storage.getItem(ALBUM_KEY);
    return s ? sanitizeAlbum(JSON.parse(s)) : [];
  } catch {
    return [];
  }
}

/** False when storage is full or unavailable (the caller tells the player). */
export function writeAlbum(album: readonly Photo[]): boolean {
  try {
    storage.setItem(ALBUM_KEY, JSON.stringify(album));
    return true;
  } catch {
    return false;
  }
}
