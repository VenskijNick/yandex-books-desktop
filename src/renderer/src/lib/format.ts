import type { BookSummary, PersonRef } from '@shared/models'

export const names = (people: PersonRef[], max = 3): string => {
  const list = people.slice(0, max).map((p) => p.name)
  return people.length > max ? `${list.join(', ')} и др.` : list.join(', ')
}

export function plural(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few
  return many
}

export function routeFor(item: Pick<BookSummary, 'kind' | 'uuid'>): string {
  return item.kind === 'audiobook' ? `/audiobook/${item.uuid}` : `/book/${item.uuid}`
}

export function kindLabel(kind: BookSummary['kind']): string {
  return kind === 'audiobook' ? 'Аудиокнига' : kind === 'comicbook' ? 'Комикс' : 'Книга'
}
