import { ReadingArt } from '../ReadingArt'

export function NumberArtwork({ quantity, illustration = 'apple', compact = false }: { quantity: number; illustration?: string; compact?: boolean }) {
  const count = Math.max(0, Math.min(100, Math.floor(quantity)))
  if (!count) return <div className="nm-count-empty" aria-label="Không có đồ vật"><span>∅</span><p>Không có đồ vật nào</p></div>
  const tens = count > 20 ? Math.floor(count / 10) : 0
  const ones = tens ? count % 10 : count
  return <div className={`nm-quantity ${compact ? 'is-compact' : ''}`} role="img" aria-label={`${count} đồ vật${tens ? `, ${tens} nhóm mười và ${ones} đồ vật lẻ` : ''}`}>
    {Array.from({ length: tens }, (_, index) => <div className="nm-ten" key={`ten-${index}`} aria-hidden="true">{Array.from({length:10},(_,offset)=><i key={offset} />)}<span>10</span></div>)}
    {Array.from({ length: ones }, (_, index) => <div className="nm-unit" key={`unit-${index}`} aria-hidden="true"><ReadingArt kind={illustration} /></div>)}
  </div>
}
