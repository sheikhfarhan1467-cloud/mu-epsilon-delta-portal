import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { BrightspaceCalendarEntry } from './brightspaceTypes'
import { brightspaceRequest, isBrightspaceUrl } from './useBrightspace'
import { readLocal } from './storage'

type Connection = {
  courseId: string
  url: string
  syncedAt: string | null
  items: BrightspaceCalendarEntry[]
}

type SyncStatus = { syncing: boolean; error: string }

const storageKey = 'prehealth.academic.brightspace.calendar.v1'
const refreshInterval = 15 * 60_000
const emptyStatus: SyncStatus = { syncing: false, error: '' }

function calendarCourseId(value: unknown) {
  if (!isBrightspaceUrl(value)) return null
  const url = new URL(value)
  const courseIds = url.searchParams.getAll('feedOU')
  const tokens = url.searchParams.getAll('token')
  if (
    url.pathname !== '/d2l/le/calendar/feed/user/feed.ics' ||
    courseIds.length !== 1 ||
    !/^[1-9]\d*$/.test(courseIds[0]) ||
    tokens.length !== 1 ||
    !tokens[0].trim()
  ) return null
  return courseIds[0]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isCalendarEntry(value: unknown): value is BrightspaceCalendarEntry {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    typeof value.title !== 'string' ||
    typeof value.date !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value.date) ||
    (value.kind !== 'due' && value.kind !== 'calendar') ||
    (value.time !== null && (typeof value.time !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value.time))) ||
    (value.link !== null && typeof value.link !== 'string')
  ) return false
  const day = new Date(value.date + 'T00:00:00Z')
  return Number.isFinite(day.valueOf()) && day.toISOString().slice(0, 10) === value.date
}

function isConnection(value: unknown): value is Connection {
  return isRecord(value) &&
    typeof value.courseId === 'string' &&
    Boolean(calendarCourseId(value.url)) &&
    (value.syncedAt === null || (typeof value.syncedAt === 'string' && Number.isFinite(Date.parse(value.syncedAt)))) &&
    Array.isArray(value.items) && value.items.every(isCalendarEntry)
}

function loadConnections() {
  return readLocal<Connection[]>(storageKey, [], value => Array.isArray(value) && value.every(isConnection))
}

function syncedDueDates(connections: Connection[]) {
  return connections.flatMap(connection => connection.items
    .filter(item => item.kind === 'due')
    .map(({ id, title, date, time }) => ({ id, title, date, time, courseId: connection.courseId })))
}

export function readSyncedDueDates() {
  return syncedDueDates(loadConnections())
}

export function useBrightspaceCalendar() {
  const [connections, setConnections] = useState(loadConnections)
  const [status, setStatus] = useState<Record<string, SyncStatus>>({})
  const [storageError, setStorageError] = useState(false)
  const current = useRef(connections)
  const requests = useRef(new Map<string, AbortController>())

  function save(next: Connection[]) {
    current.current = next
    setConnections(next)
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      setStorageError(false)
    } catch {
      setStorageError(true)
    }
  }

  async function sync(courseId: string) {
    const connection = current.current.find(item => item.courseId === courseId)
    if (!connection || requests.current.has(courseId)) return
    const controller = new AbortController()
    requests.current.set(courseId, controller)
    setStatus(current => ({ ...current, [courseId]: { syncing: true, error: '' } }))
    const isCurrent = () => requests.current.get(courseId) === controller && !controller.signal.aborted
    try {
      const result = await brightspaceRequest(
        'calendar',
        { url: connection.url },
        AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]),
      )
      if (!Array.isArray(result.items) || !result.items.every(isCalendarEntry)) {
        throw new Error('The portal returned unreadable calendar dates.')
      }
      if (!isCurrent()) return
      const items = result.items
      save(current.current.map(item => item.courseId === courseId
        ? { ...item, syncedAt: new Date().toISOString(), items }
        : item))
      setStatus(current => ({ ...current, [courseId]: emptyStatus }))
    } catch (error) {
      if (!isCurrent()) return
      const message = error instanceof Error && error.name !== 'TimeoutError'
        ? error.message
        : 'Brightspace took too long to respond. Try syncing again.'
      setStatus(current => ({ ...current, [courseId]: { syncing: false, error: message } }))
    } finally {
      if (requests.current.get(courseId) === controller) requests.current.delete(courseId)
    }
  }

  const syncConnected = useEffectEvent(async (signal: AbortSignal) => {
    const visible = () => document.visibilityState !== 'hidden'
    if (!visible()) return
    for (const { courseId } of current.current) {
      if (signal.aborted || !visible()) break
      await sync(courseId)
    }
  })

  useEffect(() => {
    const controller = new AbortController()
    const active = requests.current
    const check = () => { void syncConnected(controller.signal) }
    const first = window.setTimeout(check, 0)
    const interval = window.setInterval(check, refreshInterval)
    return () => {
      controller.abort()
      window.clearTimeout(first)
      window.clearInterval(interval)
      for (const request of active.values()) request.abort()
      active.clear()
    }
  }, [])

  function connect(courseId: string, value: string) {
    const url = value.trim()
    const sourceCourseId = calendarCourseId(url)
    if (!sourceCourseId) return 'Copy the Calendar subscription link for one Binghamton Brightspace course.'
    if (current.current.some(item => item.courseId !== courseId && calendarCourseId(item.url) === sourceCourseId)) {
      return 'This Brightspace calendar is already linked to another course in this browser.'
    }
    requests.current.get(courseId)?.abort()
    requests.current.delete(courseId)
    save([...current.current.filter(item => item.courseId !== courseId), { courseId, url, syncedAt: null, items: [] }])
    void sync(courseId)
    return ''
  }

  function disconnect(courseId: string) {
    requests.current.get(courseId)?.abort()
    requests.current.delete(courseId)
    save(current.current.filter(item => item.courseId !== courseId))
    setStatus(current => ({ ...current, [courseId]: emptyStatus }))
  }

  function getCourse(courseId: string) {
    const connection = connections.find(item => item.courseId === courseId)
    return {
      connected: Boolean(connection),
      syncedAt: connection?.syncedAt ?? null,
      items: connection?.items ?? [],
      ...status[courseId] ?? emptyStatus,
    }
  }

  const dueDates = syncedDueDates(connections)

  return { getCourse, dueDates, connect, disconnect, sync, storageError }
}
