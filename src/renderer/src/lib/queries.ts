import { QueryClient, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ResourceKind, SearchType } from '@shared/models'
import { useIsAuthorized } from '@renderer/state/app'
import { call, YbError } from './yb'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 10 * 60_000,
      refetchOnWindowFocus: false,
      retry: (count, err) =>
        count < 1 &&
        !(err instanceof YbError && ['unauthorized', 'not_found', 'forbidden', 'gone'].includes(err.code))
    }
  }
})

export const useBook = (uuid: string) =>
  useQuery({ queryKey: ['book', uuid], queryFn: () => call('api:book', uuid) })

export const useAudiobook = (uuid: string) =>
  useQuery({ queryKey: ['audiobook', uuid], queryFn: () => call('api:audiobook', uuid) })

export const usePlaylist = (uuid: string) =>
  useQuery({ queryKey: ['playlist', uuid], queryFn: () => call('api:playlist', uuid), staleTime: 5 * 60_000 })

export const useAuthor = (uuid: string) =>
  useQuery({ queryKey: ['author', uuid], queryFn: () => call('api:author', uuid) })

export const useAuthorBooks = (uuid: string) =>
  useInfiniteQuery({
    queryKey: ['authorBooks', uuid],
    queryFn: ({ pageParam }) => call('api:authorBooks', uuid, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) => (typeof last.next === 'number' ? last.next : undefined)
  })

export const useSeries = (uuid: string) =>
  useQuery({ queryKey: ['series', uuid], queryFn: () => call('api:series', uuid) })

export function useLibrary() {
  const authorized = useIsAuthorized()
  return useInfiniteQuery({
    queryKey: ['library'],
    queryFn: ({ pageParam }) => call('api:library', pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) => (typeof last.next === 'number' ? last.next : undefined),
    enabled: authorized
  })
}

export function useAudioLibrary() {
  const authorized = useIsAuthorized()
  return useInfiniteQuery({
    queryKey: ['audioLibrary'],
    queryFn: ({ pageParam }) => call('api:audioLibrary', pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) => (typeof last.next === 'number' ? last.next : undefined),
    enabled: authorized
  })
}

export const useSearch = (query: string, type: SearchType) =>
  useInfiniteQuery({
    queryKey: ['search', type, query],
    queryFn: ({ pageParam }) => call('api:search', query, type, pageParam),
    initialPageParam: '',
    getNextPageParam: (last) => (typeof last.next === 'string' ? last.next : undefined),
    enabled: query.trim().length >= 2,
    staleTime: 5 * 60_000
  })

function useInvalidateResource() {
  const qc = useQueryClient()
  return (kind: ResourceKind, uuid: string) => {
    void qc.invalidateQueries({ queryKey: [kind === 'audiobook' ? 'audioLibrary' : 'library'] })
    void qc.invalidateQueries({ queryKey: [kind === 'audiobook' ? 'audiobook' : 'book', uuid] })
  }
}

export function useLibraryActions(kind: ResourceKind, uuid: string) {
  const invalidate = useInvalidateResource()
  const onSuccess = () => invalidate(kind, uuid)
  const add = useMutation({ mutationFn: () => call('api:addToLibrary', kind, uuid), onSuccess })
  const remove = useMutation({
    mutationFn: (cardUuid: string) => call('api:removeFromLibrary', kind, cardUuid),
    onSuccess
  })
  const finish = useMutation({
    mutationFn: (cardUuid: string) => call('api:markFinished', kind, cardUuid),
    onSuccess
  })
  return { add, remove, finish }
}
