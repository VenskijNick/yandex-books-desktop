import { useState } from 'react'
import type { Cover as CoverModel, ResourceKind } from '@shared/models'
import { Icon } from './Icon'

export function Cover({
  cover,
  kind,
  title,
  size = 'medium'
}: {
  cover: CoverModel
  kind: ResourceKind
  title: string
  size?: 'small' | 'medium' | 'large'
}) {
  const [failed, setFailed] = useState(false)
  const src = size === 'small' ? (cover.small ?? cover.large) : (cover.large ?? cover.small)
  const square = kind === 'audiobook'
  return (
    <div
      className={`cover cover--${size} ${square ? 'cover--square' : 'cover--book'}`}
      style={{ backgroundColor: cover.color ?? 'var(--surface-2)' }}
    >
      {src && !failed ? (
        <img src={src} alt={title} loading="lazy" draggable={false} onError={() => setFailed(true)} />
      ) : (
        <div className="cover__placeholder">
          <Icon name={kind === 'audiobook' ? 'headphones' : 'book'} size={size === 'small' ? 18 : 32} />
        </div>
      )}
      {kind === 'audiobook' && size !== 'large' && (
        <span className="cover__badge" title="Аудиокнига">
          <Icon name="headphones" size={12} />
        </span>
      )}
    </div>
  )
}
