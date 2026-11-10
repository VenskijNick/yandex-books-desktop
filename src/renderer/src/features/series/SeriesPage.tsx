import { useParams } from 'react-router'
import { BookGrid } from '@renderer/components/BookGrid'
import { Page } from '@renderer/components/Page'
import { EmptyState, ErrorState, OpenOnSite, Spinner } from '@renderer/components/States'
import { useSeries } from '@renderer/lib/queries'

export function SeriesPage() {
  const { uuid = '' } = useParams()
  const series = useSeries(uuid)
  if (series.isPending) return <Spinner />
  if (series.isError)
    return (
      <Page>
        <ErrorState
          error={series.error}
          onRetry={() => void series.refetch()}
          siteUrl={`https://books.yandex.ru/series/${uuid}`}
        />
      </Page>
    )
  const s = series.data
  return (
    <Page title={s.title} actions={<OpenOnSite url={`https://books.yandex.ru/series/${s.uuid}`} />}>
      {s.parts.length === 0 ? (
        <EmptyState title="В серии пока нет книг" />
      ) : (
        <BookGrid
          items={s.parts.map((p) => ({
            resource: p.resource,
            caption: p.positionLabel ? `Часть ${p.positionLabel}` : undefined
          }))}
        />
      )}
    </Page>
  )
}
