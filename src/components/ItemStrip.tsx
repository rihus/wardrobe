import { Link } from 'react-router-dom'
import type { Item } from '../lib/types'
import { Photo } from './Photo'

/** A row of small item photos, each linking to the item; names as captions. */
export function ItemStrip({ items, link = true }: { items: Item[]; link?: boolean }) {
  return (
    <ul className="strip">
      {items.map((i) =>
        link ? (
          <li key={i.id}>
            <Link to={`/item/${i.id}`} title={i.name}>
              <Photo item={i} />
              <span className="strip__name">{i.name}</span>
            </Link>
          </li>
        ) : (
          <li key={i.id} title={i.name}>
            <Photo item={i} />
            <span className="strip__name">{i.name}</span>
          </li>
        ),
      )}
    </ul>
  )
}
