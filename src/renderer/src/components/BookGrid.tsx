import { Link } from 'react-router'
import type { BookSummary } from '@shared/models'
import { names, routeFor } from '@renderer/lib/format'
import { Cover } from './Cover'

export interface GridItem {
  resource: BookSummary
  progress?: number
  finished?: boolean
  caption?: string
}

export function BookGrid({ items, testId }: { items: GridItem[]; testId?: string }) {
  return (
    <div className="grid" data-testid={testId}>
      {items.map(({ resource, progress, finished, caption }) => (
        <Link
          key={`${resource.kind}:${resource.uuid}`}
          to={routeFor(resource)}
          className="card"
          data-testid="book-card"
        >
          <Cover cover={resource.cover} kind={resource.kind} title={resource.title} />
          {progress !== undefined && progress > 0 && !finished && (
            <div className="progress" aria-label={`Прогресс ${Math.round(progress)}%`}>
              <div className="progress__bar" style={{ width: `${Math.min(100, progress)}%` }} />
            </div>
          )}
          <div className="card__title" title={resource.title}>
            {resource.title}
          </div>
          <div className="card__meta">{caption ?? (names(resource.authors, 2) || ' ')}</div>
          {finished && <div className="card__tag">Прочитано</div>}
        </Link>
      ))}
    </div>
  )
}
