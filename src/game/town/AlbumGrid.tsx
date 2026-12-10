import type { ParkBackdrop } from './townSave';
import type { Photo } from './album';
import { localizeRecord, t } from '../../shared/i18n';

export const POSES = localizeRecord({ sit: '坐著', wave: '打招呼', happy: '開心跳', sleep: '打盹' });
export type Pose = keyof typeof POSES;
export const SEASON_NAMES: Record<ParkBackdrop, string> = localizeRecord({ summer: '夏日草地', spring: '春天櫻花', autumn: '秋天落葉', winter: '冬天雪景' });

/** Album grid (park photo booth and the lighthouse collection). Newest first. */
export function Album({ album, onDelete }: { album: Photo[]; onDelete?(id: string): void }) {
  if (!album.length) return <p className="park-empty">{t('相簿還是空的。到森林公園幫橘貓拍第一張照片吧！')}</p>;
  return <ul className="park-album" aria-label={t('相簿')}>
    {[...album].reverse().map(photo => <li key={photo.id}>
      <img src={photo.image} alt={`${photo.date}・${SEASON_NAMES[photo.backdrop]}・${POSES[photo.pose as Pose] ?? ''}`} width={180} height={135} />
      <small>{photo.date}・{SEASON_NAMES[photo.backdrop]}</small>
      {onDelete && <button type="button" aria-label={t('刪除 {date} 的照片', { date: photo.date })} onClick={() => onDelete(photo.id)}>×</button>}
    </li>)}
  </ul>;
}
