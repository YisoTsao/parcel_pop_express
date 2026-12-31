import { ITEMS_BY_ID, type Loadout } from '../cat/catalog';
import { lookLayers } from '../cat/lookLayers';
import { useT } from '../../shared/i18n';

/** Still picture of the cat in a given look, stacked from pre-rendered layers. Works without WebGL. */
export function LookPortrait({ look, className = '' }: { look: Loadout; className?: string }) {
  const t = useT();
  const layers = lookLayers(look);
  const names = layers.flatMap(({ id }) => ITEMS_BY_ID.get(id)?.name ?? []);
  return <div className={`look-portrait ${className}`} role="img" data-testid="look-portrait" data-look={layers.map(layer => layer.id).join(' ')}
    aria-label={names.length ? t('橘貓穿著{names}', { names: names.join('、') }) : t('橘貓，沒有穿戴任何裝備')}>
    {layers.map(({ id, src }) => <img key={id} src={src} alt="" width="512" height="512" draggable={false} />)}
  </div>;
}
