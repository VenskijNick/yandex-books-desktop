import { Link } from 'react-router'
import type { PersonRef } from '@shared/models'

export function People({ people, max = 4 }: { people: PersonRef[]; max?: number }) {
  return (
    <>
      {people.slice(0, max).map((p, i) => (
        <span key={`${p.uuid}-${i}`}>
          {i > 0 && ', '}
          {p.uuid ? <Link to={`/author/${p.uuid}`}>{p.name}</Link> : p.name}
        </span>
      ))}
      {people.length > max && ' и др.'}
    </>
  )
}
