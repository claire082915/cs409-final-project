import { PackageOpen } from 'lucide-react'
import ItemNameButton from './ItemNameButton.jsx'
import ItemTags from './ItemTags.jsx'
import '../styles/components/item-card.css'

export default function ItemCard({ item, onOpen, children }) {
  return (
    <article className="item-card">
      <div className="item-card-photo">
        {item.photos?.[0] ? (
          <img src={item.photos[0]} alt="" loading="lazy" />
        ) : (
          <PackageOpen size={56} aria-hidden="true" />
        )}
      </div>
      <div className="item-card-body">
        <h3 className="item-card-title">
          <ItemNameButton name={item.name} onClick={onOpen} />
        </h3>
        <ItemTags category={item.category} condition={item.condition} />
        {children}
      </div>
    </article>
  )
}
