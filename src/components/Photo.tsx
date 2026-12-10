import { usePhotoUrl } from '../lib/photos'
import type { Item } from '../lib/types'
import { CATEGORY_LABELS, COLOR_HEX } from '../lib/vocab'

/** The item's photo, or a color block with the category name until one is added. */
export function Photo({ item, className }: { item: Pick<Item, 'photo_path' | 'color_primary' | 'color_secondary' | 'category' | 'name'>; className?: string }) {
  const url = usePhotoUrl(item.photo_path)
  const cls = `photo ${className ?? ''}`
  if (url) return <img className={cls} src={url} alt={item.name} loading="lazy" />
  const a = COLOR_HEX[item.color_primary] ?? '#999'
  const b = item.color_secondary ? COLOR_HEX[item.color_secondary] : a
  return (
    <div className={`${cls} photo--empty`} style={{ background: `linear-gradient(135deg, ${a} 0 70%, ${b} 70%)` }} aria-label={item.name}>
      <span>{item.photo_path ? '…' : CATEGORY_LABELS[item.category]}</span>
    </div>
  )
}
