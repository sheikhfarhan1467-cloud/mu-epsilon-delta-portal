import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type SetStateAction,
} from 'react'
import type {
  BrightspaceAnnouncement,
  BrightspaceSuggestion,
} from './brightspaceTypes'
import { readLocal } from './storage'

export const brightspaceOrigin = 'https://brightspace.binghamton.edu'
const storageKey = 'prehealth.academic.brightspace.v1'
const refreshInterval = 15 * 60_000
const maxTrackedAnnouncements = 80
export const brightspaceUrlMaxLength = 4096

type AnnouncementStatus = 'new' | 'updated' | 'read'
type Revision = { id: string; revision: string; status: AnnouncementStatus }
type Connection = {
  courseId: string
  url: string
  checkedAt: string | null
  revisions: Revision[]
}
export type SavedUpdate = Omit<BrightspaceSuggestion, 'evidence'> & {
  id: string
  courseId: string
  sourceId: string
  assignmentId: string | null
  completed: boolean
}
export type AssignmentTarget = { id: string; kind: 'task' | 'planning' }

export function isPlanningAssignment(update: SavedUpdate) {
  return (
    update.kind === 'assignment' &&
    update.action !== 'cancel' &&
    !update.assignmentId
  )
}

type StoredBrightspace = { connections: Connection[]; updates: SavedUpdate[] }
type FeedView = {
  items: BrightspaceAnnouncement[]
  loading: boolean
  error: string
}
const emptyState: StoredBrightspace = { connections: [], updates: [] }
const emptyFeed: FeedView = { items: [], loading: false, error: '' }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

const optionalString = (value: unknown) =>
  value === null || typeof value === 'string'

function isStoredBrightspace(value: unknown) {
  return (
    isRecord(value) &&
    Array.isArray(value.connections) &&
    Array.isArray(value.updates) &&
    value.connections.every(
      (connection) =>
        isRecord(connection) &&
        typeof connection.courseId === 'string' &&
        isBrightspaceUrl(connection.url) &&
        optionalString(connection.checkedAt) &&
        Array.isArray(connection.revisions) &&
        connection.revisions.every(
          (item) =>
            isRecord(item) &&
            typeof item.id === 'string' &&
            typeof item.revision === 'string' &&
            ['new', 'updated', 'read'].includes(String(item.status)),
        ),
    ) &&
    value.updates.every(
      (update) =>
        isRecord(update) &&
        ['id', 'courseId', 'sourceId', 'title', 'details'].every(
          (key) => typeof update[key] === 'string',
        ) &&
        typeof update.completed === 'boolean' &&
        optionalString(update.assignmentId) &&
        optionalString(update.date) &&
        optionalString(update.time) &&
        ['assignment', 'lecture', 'lab', 'practice'].includes(
          String(update.kind),
        ) &&
        ['add', 'update', 'cancel'].includes(String(update.action)),
    )
  )
}

export function isBrightspaceUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > brightspaceUrlMaxLength)
    return false
  try {
    const url = new URL(value)
    return (
      url.origin === brightspaceOrigin &&
      !url.username &&
      !url.password &&
      !url.hash
    )
  } catch {
    return false
  }
}

function isAnnouncement(value: unknown): value is BrightspaceAnnouncement {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.revision === 'string' &&
    typeof value.title === 'string' &&
    typeof value.text === 'string' &&
    optionalString(value.publishedAt) &&
    optionalString(value.link)
  )
}

export async function brightspaceRequest(
  path: 'feed' | 'analyze' | 'calendar',
  body: unknown,
  signal: AbortSignal,
) {
  const response = await fetch(`/api/brightspace/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
    signal,
  })
  const result: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    // Server errors are intentionally generic and omit private RSS links.
    throw new Error(
      isRecord(result) && typeof result.error === 'string'
        ? result.error
        : 'Brightspace request failed. Try again later.',
    )
  }
  if (!isRecord(result))
    throw new Error('The portal returned an unreadable Brightspace response.')
  return result
}

function mergeRevisions(
  previous: Revision[],
  announcements: BrightspaceAnnouncement[],
) {
  const previousById = new Map(previous.map((item) => [item.id, item]))
  const current = announcements.map(({ id, revision }): Revision => {
    const old = previousById.get(id)
    previousById.delete(id)
    if (!old) return { id, revision, status: 'new' }
    if (old.revision !== revision) return { id, revision, status: 'updated' }
    return old
  })
  // Keep a bounded history so entries temporarily missing from the feed aren't marked new again.
  return [...current, ...previousById.values()].slice(
    0,
    maxTrackedAnnouncements,
  )
}

export function useBrightspace() {
  const [stored, setStored] = useState(() =>
    readLocal(storageKey, emptyState, isStoredBrightspace),
  )
  const [storageError, setStorageError] = useState(false)
  const [feeds, setFeeds] = useState<Record<string, FeedView>>({})
  const current = useRef(stored)
  const requests = useRef(new Map<string, AbortController>())

  const changeStored = useCallback(
    (update: SetStateAction<StoredBrightspace>) => {
      const next =
        typeof update === 'function' ? update(current.current) : update
      current.current = next
      setStored(next)
      try {
        localStorage.setItem(storageKey, JSON.stringify(next))
        setStorageError(false)
      } catch {
        setStorageError(true)
      }
    },
    [],
  )

  const refresh = useCallback(
    async (courseId: string) => {
      const connection = current.current.connections.find(
        (item) => item.courseId === courseId,
      )
      if (!connection || requests.current.has(courseId)) return
      const controller = new AbortController()
      requests.current.set(courseId, controller)
      setFeeds((views) => ({
        ...views,
        [courseId]: {
          ...(views[courseId] ?? emptyFeed),
          loading: true,
          error: '',
        },
      }))
      const isCurrent = () =>
        requests.current.get(courseId) === controller &&
        !controller.signal.aborted
      try {
        const result = await brightspaceRequest(
          'feed',
          { url: connection.url },
          AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]),
        )
        if (!Array.isArray(result.items) || !result.items.every(isAnnouncement))
          throw new Error(
            'The portal returned an unreadable announcement feed.',
          )
        if (!isCurrent()) return
        const items = result.items.slice(0, maxTrackedAnnouncements)
        changeStored((state) => ({
          ...state,
          connections: state.connections.map((item) =>
            item.courseId === courseId
              ? {
                  ...item,
                  checkedAt: new Date().toISOString(),
                  revisions: mergeRevisions(item.revisions, items),
                }
              : item,
          ),
        }))
        setFeeds((views) => ({
          ...views,
          [courseId]: { items, loading: false, error: '' },
        }))
      } catch (error) {
        if (!isCurrent()) return
        const message =
          error instanceof Error && error.name !== 'TimeoutError'
            ? error.message
            : 'Brightspace took too long to respond. Try checking again.'
        setFeeds((views) => ({
          ...views,
          [courseId]: {
            ...(views[courseId] ?? emptyFeed),
            loading: false,
            error: message,
          },
        }))
      } finally {
        if (requests.current.get(courseId) === controller)
          requests.current.delete(courseId)
      }
    },
    [changeStored],
  )

  const refreshConnected = useEffectEvent(async (signal: AbortSignal) => {
    const visible = () => document.visibilityState !== 'hidden'
    if (!visible()) return
    for (const connection of current.current.connections) {
      if (signal.aborted || !visible()) break
      await refresh(connection.courseId)
    }
  })

  useEffect(() => {
    const controller = new AbortController()
    const activeRequests = requests.current
    const check = () => {
      void refreshConnected(controller.signal)
    }
    const first = window.setTimeout(check, 0)
    const interval = window.setInterval(check, refreshInterval)
    return () => {
      controller.abort()
      window.clearTimeout(first)
      window.clearInterval(interval)
      for (const request of activeRequests.values()) request.abort()
      activeRequests.clear()
    }
  }, [])

  function disconnect(courseId: string) {
    requests.current.get(courseId)?.abort()
    requests.current.delete(courseId)
    setFeeds((views) => ({ ...views, [courseId]: emptyFeed }))
    changeStored((state) => ({
      ...state,
      connections: state.connections.filter(
        (item) => item.courseId !== courseId,
      ),
    }))
  }

  function connect(courseId: string, url: string) {
    if (
      !isBrightspaceUrl(url) ||
      current.current.connections.some((item) => item.courseId === courseId)
    )
      return
    changeStored((state) => ({
      ...state,
      connections: [
        ...state.connections,
        { courseId, url, checkedAt: null, revisions: [] },
      ],
    }))
    void refresh(courseId)
  }

  function markRead(courseId: string, announcement: BrightspaceAnnouncement) {
    changeStored((state) => ({
      ...state,
      connections: state.connections.map((item) =>
        item.courseId === courseId
          ? {
              ...item,
              revisions: item.revisions.map((revision) =>
                revision.id === announcement.id &&
                revision.revision === announcement.revision
                  ? { ...revision, status: 'read' }
                  : revision,
              ),
            }
          : item,
      ),
    }))
  }

  function saveUpdate(
    courseId: string,
    sourceId: string,
    suggestion: BrightspaceSuggestion,
    target: AssignmentTarget | null,
  ) {
    const title = suggestion.title.trim()
    const { kind, action, date, time, details } = suggestion
    const assignmentId = target?.id ?? null
    const sameUpdate = (entry: SavedUpdate) =>
      entry.courseId === courseId &&
      entry.sourceId === sourceId &&
      entry.kind === kind &&
      entry.title.toLowerCase() === title.toLowerCase() &&
      entry.assignmentId === assignmentId
    changeStored((state) => ({
      ...state,
      updates: [
        {
          id: state.updates.find(sameUpdate)?.id ?? crypto.randomUUID(),
          courseId,
          sourceId,
          title,
          kind,
          action,
          date,
          time,
          details: details.trim(),
          assignmentId,
          completed: false,
        },
        ...state.updates
          .filter((entry) => !sameUpdate(entry))
          .map((entry) => {
            if (
              target?.kind !== 'planning' ||
              entry.id !== target.id ||
              entry.courseId !== courseId ||
              !date ||
              !isPlanningAssignment(entry)
            )
              return entry
            return { ...entry, date, time: time ?? entry.time }
          }),
      ],
    }))
  }

  function toggleComplete(updateId: string) {
    changeStored((state) => ({
      ...state,
      updates: state.updates.map((item) =>
        item.id === updateId ? { ...item, completed: !item.completed } : item,
      ),
    }))
  }

  function getCourse(courseId: string) {
    const connection = stored.connections.find(
      (item) => item.courseId === courseId,
    )
    return {
      connected: Boolean(connection),
      checkedAt: connection?.checkedAt ?? null,
      revisions: connection?.revisions ?? [],
      ...(feeds[courseId] ?? emptyFeed),
      updates: stored.updates.filter((item) => item.courseId === courseId),
    }
  }

  return {
    getCourse,
    connect,
    disconnect,
    refresh,
    markRead,
    saveUpdate,
    toggleComplete,
    storageError,
    updates: stored.updates,
  }
}
