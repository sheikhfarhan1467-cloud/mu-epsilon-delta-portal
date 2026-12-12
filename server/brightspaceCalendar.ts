import { createHash } from 'node:crypto'
import ICAL from 'ical.js'
import type { BrightspaceCalendarEntry } from '../src/brightspaceTypes.js'
import { BrightspaceFeedError, brightspaceOrigin, fetchBrightspaceDocument, isBrightspaceUrl } from './brightspaceFetch.js'

const calendarFeedPath = '/d2l/le/calendar/feed/user/feed.ics'
const easternTimeZone = 'America/New_York'
const easternAliases = new Set([easternTimeZone.toLowerCase(), 'us/eastern', 'eastern standard time'])
const maxCalendarEntries = 500
const dueCategories = new Set(['due', 'due date', 'deadline', 'assignment due', 'assignment due date'])

function readCalendarUrl(rawUrl: string) {
  const invalidUrl = () => new BrightspaceFeedError(400, 'Copy the Calendar → Subscribe link for one course in Binghamton Brightspace.')
  if (rawUrl.length > 4096) throw invalidUrl()
  let url: URL
  try {
    url = new URL(rawUrl.trim())
  } catch {
    throw invalidUrl()
  }
  const courses = url.searchParams.getAll('feedOU')
  const tokens = url.searchParams.getAll('token')
  const [courseId] = courses
  if (!isBrightspaceUrl(url) || url.hash || url.pathname !== calendarFeedPath
    || courses.length !== 1 || !/^[1-9]\d{0,19}$/.test(courseId)
    || tokens.length !== 1 || !tokens[0].trim()) {
    throw invalidUrl()
  }
  // Only the subscription parameters are forwarded.
  return { url: new URL(calendarFeedPath + '?' + new URLSearchParams({ feedOU: courseId, token: tokens[0] }), brightspaceOrigin), courseId }
}

function propertyString(component: ICAL.Component, property: string) {
  const value: unknown = component.getFirstProperty(property)?.toJSON()[3]
  return typeof value === 'string' ? value : ''
}

const easternFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: easternTimeZone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

function dateAndTimeInEastern(instant: number) {
  const parts = easternFormatter.formatToParts(instant)
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(item => item.type === type)?.value
  return { date: `${part('year')}-${part('month')}-${part('day')}`, time: `${part('hour')}:${part('minute')}` }
}

function instantFromZonedWallTime(wallTime: number, timeZone: string) {
  // Try the offsets on both sides of a daylight-saving transition. An
  // ambiguous fall-back time uses the first occurrence.
  const formatter = new Intl.DateTimeFormat('en', { timeZone, timeZoneName: 'longOffset' })
  const offsetAt = (instant: number) => {
    const zone = formatter.formatToParts(instant).find(part => part.type === 'timeZoneName')?.value
    if (zone === 'GMT') return 0
    const offset = /^GMT([+-])(\d{2}):(\d{2})$/.exec(zone ?? '')
    if (!offset) return NaN
    return (Number(offset[2]) * 60 + Number(offset[3])) * (offset[1] === '-' ? -60_000 : 60_000)
  }
  const day = 86_400_000
  const candidates = [offsetAt(wallTime - day), offsetAt(wallTime + day)]
    .map(offset => wallTime - offset)
    .filter(instant => Number.isFinite(instant) && instant + offsetAt(instant) === wallTime)
  return Math.min(...candidates)
}

function readDate(component: ICAL.Component, property: string): Pick<BrightspaceCalendarEntry, 'date' | 'time'> | null {
  const value = propertyString(component, property)
  const match = /^(\d{4}-\d{2}-\d{2})(?:T((?:[01]\d|2[0-3]):[0-5]\d):[0-5]\d(Z)?)?$/.exec(value)
  if (!match) return null

  const [, date, time, utc] = match
  const wallTime = Date.parse(date + 'T' + (time ? value.slice(11, 19) : '00:00:00') + 'Z')
  if (!Number.isFinite(wallTime) || new Date(wallTime).toISOString().slice(0, 10) !== date) return null
  if (!time) return { date, time: null }
  if (utc) return dateAndTimeInEastern(wallTime)

  const zone = component.getFirstProperty(property)?.getParameter('tzid')
  if (!zone || (typeof zone === 'string' && easternAliases.has(zone.toLowerCase()))) return { date, time }
  if (typeof zone !== 'string') return null
  try {
    const instant = instantFromZonedWallTime(wallTime, zone)
    return Number.isFinite(instant) ? dateAndTimeInEastern(instant) : null
  } catch {
    return null
  }
}

function isDeadline(component: ICAL.Component, title: string) {
  if (/^(?:due(?: date)?|deadline)\s*:/i.test(title) || /(?:\s[-–—:]\s*|\s+\()(?:due(?: date)?|deadline)\)?$/i.test(title)) return true
  return component.getAllProperties('categories').some(property =>
    property.getValues().some((value: unknown) => typeof value === 'string' && dueCategories.has(value.trim().toLowerCase())),
  )
}

type CalendarVersion = {
  sequence: number
  modifiedAt: string
  canceled: boolean
  entry: BrightspaceCalendarEntry | null
}

function newerVersion(left: CalendarVersion, right: CalendarVersion) {
  return (left.sequence - right.sequence || left.modifiedAt.localeCompare(right.modifiedAt) || Number(left.canceled) - Number(right.canceled)) > 0
}

function parseCalendar(document: string, courseId: string): BrightspaceCalendarEntry[] {
  const invalidCalendar = () => new BrightspaceFeedError(422, 'Brightspace didn’t return a readable course calendar. Copy the subscription link from Calendar → Subscribe.')
  try {
    const source = document.trim()
    if (!/^BEGIN:VCALENDAR\r?\n/i.test(source) || !/\r?\nEND:VCALENDAR$/i.test(source)) throw invalidCalendar()
    const calendar = new ICAL.Component(ICAL.parse(source))
    if (calendar.name !== 'vcalendar' || propertyString(calendar, 'method').toUpperCase() === 'CANCEL') throw invalidCalendar()
    const components = calendar.getAllSubcomponents().filter(component => component.name === 'vevent' || component.name === 'vtodo')
    if (components.length > maxCalendarEntries) {
      throw new BrightspaceFeedError(422, 'This course calendar has too many entries to sync.')
    }

    const versions = new Map<string, CalendarVersion>()
    const link = `${brightspaceOrigin}/d2l/le/calendar/${courseId}`
    let invalidEntries = 0
    for (const component of components) {
      const uid = propertyString(component, 'uid').trim()
      if (!uid) {
        invalidEntries++
        continue
      }
      // Leave repeated series to Brightspace. Concrete recurrence exceptions can
      // still be shown because they refer to a single event.
      if (component.hasProperty('rrule') || component.hasProperty('rdate')) continue

      const recurrence = propertyString(component, 'recurrence-id')
      const id = createHash('sha256').update(JSON.stringify([courseId, component.name, uid, recurrence])).digest('hex')
      const canceled = propertyString(component, 'status').toUpperCase() === 'CANCELLED'
      const sequence = Number(component.getFirstPropertyValue('sequence')) || 0
      const modifiedAt = propertyString(component, 'last-modified') || propertyString(component, 'dtstamp')
      let entry: BrightspaceCalendarEntry | null = null
      if (!canceled) {
        const title = propertyString(component, 'summary').replace(/[\p{Cc}\s]+/gu, ' ').trim().slice(0, 300)
        const isTask = component.name === 'vtodo'
        const date = readDate(component, isTask ? 'due' : 'dtstart')
        if (isTask && !component.hasProperty('due')) continue
        if (!date || !title) {
          invalidEntries++
          continue
        }
        const kind = isTask || isDeadline(component, title) ? 'due' : 'calendar'
        entry = { id, title, ...date, kind, link }
      }
      const version = { sequence, modifiedAt, canceled, entry }
      const previous = versions.get(id)
      if (!previous || newerVersion(version, previous)) versions.set(id, version)
    }

    const entries = [...versions.values()].flatMap(version => version.entry ? [version.entry] : [])
    if (!entries.length && invalidEntries) throw invalidCalendar()
    return entries.sort((left, right) => `${left.date}T${left.time ?? ''}`.localeCompare(`${right.date}T${right.time ?? ''}`))
  } catch (error) {
    if (error instanceof BrightspaceFeedError) throw error
    throw invalidCalendar()
  }
}

export async function fetchBrightspaceCalendar(rawUrl: string, fetcher: typeof fetch = fetch) {
  const { url, courseId } = readCalendarUrl(rawUrl)
  const document = await fetchBrightspaceDocument(url, { accept: 'text/calendar', label: 'course calendar' }, fetcher)
  return parseCalendar(document, courseId)
}
