import { useId, useState, type FormEvent } from 'react'
import { displayDue } from './assignmentDates'
import type { BrightspaceCalendarEntry } from './brightspaceTypes'
import { brightspaceOrigin, brightspaceUrlMaxLength, isBrightspaceUrl } from './useBrightspace'
import type { useBrightspaceCalendar } from './useBrightspaceCalendar'

type CalendarSync = ReturnType<typeof useBrightspaceCalendar>
type CourseFeed = ReturnType<CalendarSync['getCourse']>

const syncTimestamp = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/New_York',
})
const clock = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' })

function courseCalendarLink(link: string | null) {
  if (!isBrightspaceUrl(link)) return null
  const url = new URL(link)
  return /^\/d2l\/le\/calendar\/[1-9]\d*$/.test(url.pathname) && !url.search ? link : null
}

function CalendarDates({ items }: { items: BrightspaceCalendarEntry[] }) {
  return (
    <ul className="brightspace-calendar-list">
      {items.map(item => {
        const time = item.time ? clock.format(new Date(`2000-01-01T${item.time}:00Z`)) + ' ET' : null
        return (
          <li key={item.id} className="brightspace-calendar-row">
            <div>
              <strong>{item.title}</strong>
              <div className="muted">
                {item.kind === 'due' ? 'Due ' : ''}
                <time dateTime={item.date}>{displayDue(item.date)}</time>
                {time && ` · ${time}`}
              </div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

export function SyncedAssignmentDates({ feed, onOpenConnection }: {
  feed: CourseFeed
  onOpenConnection: () => void
}) {
  const items = feed.items.filter(item => item.kind === 'due')
  return (
    <section className="academic-panel brightspace-panel">
      <header className="academic-panel-heading">
        <h2>Synced assignment dates</h2>
        <button className="link-button" type="button" onClick={onOpenConnection}>{feed.connected ? 'Manage calendar sync' : 'Set up calendar sync'}</button>
      </header>
      {!feed.connected && <p>Link your course calendar to see deadlines published by your instructor.</p>}
      {feed.connected && feed.error && <p className="muted">Calendar sync needs attention. Showing dates from the last successful sync, if available.</p>}
      {feed.connected && !feed.syncedAt && !feed.error && <p role="status">Waiting for the first calendar sync.</p>}
      {feed.connected && feed.syncedAt && !items.length && <p>No entries are marked as due in this course’s calendar feed.</p>}
      {items.length > 0 && <CalendarDates items={items} />}
    </section>
  )
}

export default function BrightspaceCalendar({ courseId, state }: {
  courseId: string
  state: CalendarSync
}) {
  const headingId = useId()
  const [url, setUrl] = useState('')
  const [inputError, setInputError] = useState('')
  const feed = state.getCourse(courseId)
  const dueCount = feed.items.filter(item => item.kind === 'due').length
  const otherDates = feed.items.filter(item => item.kind === 'calendar')
  const calendarLink = courseCalendarLink(feed.items[0]?.link ?? null)

  function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const error = state.connect(courseId, url)
    setInputError(error)
    if (!error) setUrl('')
  }

  return (
    <section className="academic-panel brightspace-panel" aria-labelledby={headingId}>
      <header className="academic-panel-heading">
        <div>
          <p className="eyebrow">BRIGHTSPACE CALENDAR</p>
          <h2 id={headingId}>Assignment dates</h2>
        </div>
        {feed.syncedAt && <span className="badge">Calendar linked</span>}
      </header>
      <p>Published due dates from Brightspace Calendar appear in Assignments. Check Brightspace for undated work, submission details, and grades.</p>
      {state.storageError && <p role="alert">Browser storage is unavailable. Changes to this connection may only last while Academics is open.</p>}
      {!feed.connected ? (
        <>
          <p>In Brightspace, open <strong>Calendar → Subscribe</strong>. Select this course and copy its subscription link. If Subscribe is missing, check Calendar settings for <strong>Enable Calendar Feeds</strong>.</p>
          <form className="brightspace-fields" onSubmit={connect}>
            <label className="brightspace-wide">
              Course calendar subscription link
              <input type="password" autoComplete="off" spellCheck={false} required maxLength={brightspaceUrlMaxLength}
                placeholder={brightspaceOrigin} value={url} onChange={event => { setUrl(event.target.value); setInputError('') }} />
            </label>
            <button className="button primary" type="submit">Connect calendar</button>
          </form>
          {inputError && <p className="import-notice" role="alert">{inputError}</p>}
          <p className="muted">The link grants access to this calendar. This browser stores the link and sends it to the portal server when syncing.</p>
        </>
      ) : (
        <>
          <div className="row-actions">
            <button className="button" type="button" disabled={feed.syncing} onClick={() => void state.sync(courseId)}>{feed.syncing ? 'Syncing calendar…' : 'Sync calendar now'}</button>
            <button className="link-button" type="button" onClick={() => state.disconnect(courseId)}>Disconnect calendar</button>
            {calendarLink && <a href={calendarLink} target="_blank" rel="noreferrer" className="link-button">Open in Brightspace</a>}
          </div>
          {feed.error && <p className="import-notice" role="alert">{feed.error} {feed.syncedAt && 'Dates from the last successful sync are still available.'}</p>}
          {feed.syncedAt && (
            <p className="muted" role="status">
              Last synced {syncTimestamp.format(new Date(feed.syncedAt))} ET · {dueCount} published {dueCount === 1 ? 'due date' : 'due dates'}
            </p>
          )}
          <p className="muted">Refreshes every 15 minutes while Academics is open and visible.</p>
        </>
      )}
      {otherDates.length > 0 && (
        <details className="brightspace-calendar-other">
          <summary>Other calendar dates ({otherDates.length})</summary>
          <CalendarDates items={otherDates} />
        </details>
      )}
    </section>
  )
}
