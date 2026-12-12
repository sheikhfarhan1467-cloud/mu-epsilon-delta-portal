import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Task } from './academicData'
import { displayDue } from './assignmentDates'
import type {
  BrightspaceAnnouncement,
  BrightspaceSuggestion,
} from './brightspaceTypes'
import {
  brightspaceOrigin,
  brightspaceRequest,
  brightspaceUrlMaxLength,
  isBrightspaceUrl,
  isPlanningAssignment,
  type AssignmentTarget,
  type SavedUpdate,
  type useBrightspace,
} from './useBrightspace'
import './BrightspaceUpdates.css'

const labels: Record<BrightspaceSuggestion['kind'], string> = {
  assignment: 'Assignment',
  lecture: 'Lecture',
  lab: 'Lab',
  practice: 'Practice work',
}
const actionLabels: Record<BrightspaceSuggestion['action'], string> = {
  add: 'New item',
  update: 'Change',
  cancel: 'Cancellation',
}
const timestamp = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'America/New_York',
})

function readableTimestamp(value: string | null) {
  if (!value || !Number.isFinite(Date.parse(value))) return ''
  return timestamp.format(new Date(value))
}

function officialAnnouncementLink(link: string | null) {
  if (!isBrightspaceUrl(link)) return null
  const url = new URL(link)
  return url.pathname.startsWith('/d2l/') &&
    !url.pathname.toLowerCase().includes('/rss/')
    ? link
    : null
}

function isSuggestion(value: unknown): value is BrightspaceSuggestion {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Record<string, unknown>
  return (
    typeof item.kind === 'string' &&
    Object.hasOwn(labels, item.kind) &&
    typeof item.action === 'string' &&
    Object.hasOwn(actionLabels, item.action) &&
    typeof item.title === 'string' &&
    typeof item.details === 'string' &&
    typeof item.evidence === 'string' &&
    (item.date === null ||
      (typeof item.date === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(item.date))) &&
    (item.time === null ||
      (typeof item.time === 'string' && /^\d{2}:\d{2}$/.test(item.time)))
  )
}

export function BrightspacePlan({
  updates,
  toggleComplete,
  assignments = false,
}: {
  updates: SavedUpdate[]
  toggleComplete: (id: string) => void
  assignments?: boolean
}) {
  if (assignments && !updates.length) return null
  return (
    <section className="academic-panel brightspace-panel">
      <h2>
        {assignments
          ? 'Brightspace planning assignments'
          : 'Saved course updates'}
      </h2>
      {assignments && (
        <p>Track this work here. These reminders carry no grade or points.</p>
      )}
      {!updates.length && (
        <p>
          Review an announcement to save an assignment, class change, or
          practice item.
        </p>
      )}
      {updates.map((item) => (
        <article className="brightspace-entry" key={item.id}>
          <div className="brightspace-entry-meta">
            <span className="badge">{labels[item.kind]}</span>
            <span>{actionLabels[item.action]}</span>
            {item.completed && <span className="badge">Done</span>}
          </div>
          <h3>{item.title}</h3>
          {(item.date || item.time) && (
            <p>
              {item.date ? displayDue(item.date) : 'Date to confirm'}
              {item.time ? ` · ${item.time}` : ''}
            </p>
          )}
          {item.details && <p>{item.details}</p>}
          {item.assignmentId && (
            <p>Due date updated on the selected assignment.</p>
          )}
          <button
            className="button"
            type="button"
            onClick={() => toggleComplete(item.id)}
          >
            {item.completed ? 'Reopen item' : 'Mark done'}
          </button>
        </article>
      ))}
    </section>
  )
}

type AssignmentChoice = AssignmentTarget & {
  title: string
  date: string | null
}

function ReviewSuggestion({
  suggestion,
  assignments,
  onSave,
}: {
  suggestion: BrightspaceSuggestion
  assignments: AssignmentChoice[]
  onSave: (
    suggestion: BrightspaceSuggestion,
    target: AssignmentTarget | null,
  ) => void
}) {
  const [draft, setDraft] = useState(suggestion)
  const [assignmentId, setAssignmentId] = useState('')
  const [saved, setSaved] = useState(false)
  const canApplyDate =
    draft.kind === 'assignment' &&
    draft.action === 'update' &&
    Boolean(draft.date)
  const selectedAssignment = canApplyDate
    ? assignments.find((item) => item.id === assignmentId)
    : undefined
  function changeDraft<K extends keyof BrightspaceSuggestion>(
    key: K,
    value: BrightspaceSuggestion[K],
  ) {
    setDraft((current) => ({ ...current, [key]: value }))
    setSaved(false)
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft.title.trim()) return
    onSave(draft, selectedAssignment ?? null)
    setSaved(true)
  }
  return (
    <form className="brightspace-suggestion" onSubmit={submit}>
      <h3>
        {labels[suggestion.kind]} · {actionLabels[suggestion.action]}
      </h3>
      {suggestion.evidence && <blockquote>{suggestion.evidence}</blockquote>}
      <div className="brightspace-fields">
        <label>
          Item title
          <input
            required
            maxLength={180}
            value={draft.title}
            onChange={(event) => changeDraft('title', event.target.value)}
          />
        </label>
        <label>
          Date
          <input
            type="date"
            value={draft.date ?? ''}
            onChange={(event) =>
              changeDraft('date', event.target.value || null)
            }
          />
        </label>
        <label>
          Time
          <input
            type="time"
            value={draft.time ?? ''}
            onChange={(event) =>
              changeDraft('time', event.target.value || null)
            }
          />
        </label>
        <label className="brightspace-wide">
          Details
          <textarea
            rows={3}
            maxLength={600}
            value={draft.details}
            onChange={(event) => changeDraft('details', event.target.value)}
          />
        </label>
        {canApplyDate && assignments.length > 0 && (
          <label className="brightspace-wide">
            Apply due date to an existing assignment
            <select
              value={assignmentId}
              onChange={(event) => {
                setAssignmentId(event.target.value)
                setSaved(false)
              }}
            >
              <option value="">Save as a planning item</option>
              {assignments.map((assignment) => (
                <option key={assignment.id} value={assignment.id}>
                  {assignment.title} ·{' '}
                  {assignment.date ? displayDue(assignment.date) : 'No date'}
                  {assignment.kind === 'planning' ? ' · Brightspace plan' : ''}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <button className="button primary" type="submit" disabled={saved}>
        {selectedAssignment ? 'Confirm due date change' : 'Save update'}
      </button>
      {saved && (
        <p className="muted" role="status">
          Saved for this course.
        </p>
      )}
    </form>
  )
}

type Review = {
  announcement: BrightspaceAnnouncement
  suggestions: BrightspaceSuggestion[]
}

export default function BrightspaceUpdates({
  courseId,
  courseCode,
  state,
  tasks,
  onAssignmentDateChange,
}: {
  courseId: string
  courseCode: string
  state: ReturnType<typeof useBrightspace>
  tasks: Task[]
  onAssignmentDateChange: (taskId: string, dueDate: string) => void
}) {
  const feed = state.getCourse(courseId)
  const assignments: AssignmentChoice[] = [
    ...tasks.map((task): AssignmentChoice => ({
      kind: 'task',
      id: task.id,
      title: task.title,
      date: task.dueDate,
    })),
    ...feed.updates
      .filter(isPlanningAssignment)
      .map((item): AssignmentChoice => ({
        kind: 'planning',
        id: item.id,
        title: item.title,
        date: item.date,
      })),
  ]
  const [url, setUrl] = useState('')
  const [connectError, setConnectError] = useState('')
  const [analysisError, setAnalysisError] = useState('')
  const [analyzing, setAnalyzing] = useState<string | null>(null)
  const [review, setReview] = useState<Review | null>(null)
  const analysisRequest = useRef<AbortController | null>(null)
  const reviewPanel = useRef<HTMLElement>(null)
  useEffect(() => {
    if (review) reviewPanel.current?.focus()
  }, [review])
  useEffect(
    () => () => {
      analysisRequest.current?.abort()
    },
    [],
  )

  function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = url.trim()
    if (!isBrightspaceUrl(trimmed)) {
      setConnectError('Enter the RSS link copied from Binghamton Brightspace.')
      return
    }
    state.connect(courseId, trimmed)
    setUrl('')
    setConnectError('')
  }

  function disconnect() {
    analysisRequest.current?.abort()
    analysisRequest.current = null
    state.disconnect(courseId)
    setReview(null)
    setAnalyzing(null)
    setAnalysisError('')
  }

  async function analyze(announcement: BrightspaceAnnouncement) {
    if (analysisRequest.current) return
    const controller = new AbortController()
    analysisRequest.current = controller
    setAnalyzing(announcement.id)
    setAnalysisError('')
    setReview(null)
    const { title, text, publishedAt } = announcement
    try {
      const result = await brightspaceRequest(
        'analyze',
        { announcement: { title, text, publishedAt } },
        AbortSignal.any([controller.signal, AbortSignal.timeout(55_000)]),
      )
      if (
        !Array.isArray(result.suggestions) ||
        !result.suggestions.every(isSuggestion)
      )
        throw new Error('The portal returned unreadable suggestions.')
      if (controller.signal.aborted) return
      setReview({ announcement, suggestions: result.suggestions })
    } catch (error) {
      if (controller.signal.aborted) return
      setAnalysisError(
        error instanceof Error && error.name !== 'TimeoutError'
          ? error.message
          : 'Analysis timed out. Try again.',
      )
    } finally {
      if (analysisRequest.current === controller) {
        analysisRequest.current = null
        setAnalyzing(null)
      }
    }
  }

  const reviewIsCurrent =
    review &&
    feed.items.some(
      (item) =>
        item.id === review.announcement.id &&
        item.revision === review.announcement.revision,
    )
  const freshCount = feed.items.filter((item) =>
    feed.revisions.some(
      (revision) => revision.id === item.id && revision.status !== 'read',
    ),
  ).length
  return (
    <div className="brightspace-stack">
      <section className="academic-panel brightspace-panel">
        <header className="academic-panel-heading">
          <div>
            <p className="eyebrow">{courseCode}</p>
            <h2>Brightspace announcements</h2>
          </div>
          {feed.connected && (
            <span className="badge">
              {feed.checkedAt ? 'RSS connected' : 'Feed awaiting first check'}
            </span>
          )}
        </header>
        {state.storageError && (
          <p role="alert">
            Browser storage is unavailable. This connection and saved updates
            will last until you leave Academics.
          </p>
        )}
        {!feed.connected ? (
          <>
            <p>
              Open this course’s Announcements page in Binghamton Brightspace,
              choose RSS, and paste the link here. The link may grant access to
              course announcements. Keep it private.
            </p>
            <form className="brightspace-fields" onSubmit={connect}>
              <label className="brightspace-wide">
                Announcement RSS link
                <input
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  required
                  maxLength={brightspaceUrlMaxLength}
                  placeholder={brightspaceOrigin}
                  value={url}
                  onChange={(event) => {
                    setUrl(event.target.value)
                    setConnectError('')
                  }}
                />
              </label>
              <button className="button primary" type="submit">
                Connect feed
              </button>
            </form>
            {connectError && (
              <p className="import-notice" role="alert">
                {connectError}
              </p>
            )}
          </>
        ) : (
          <>
            <div className="row-actions">
              <button
                className="button"
                type="button"
                disabled={feed.loading}
                onClick={() => void state.refresh(courseId)}
              >
                {feed.loading ? 'Checking …' : 'Check now'}
              </button>
              <button
                className="link-button"
                type="button"
                onClick={disconnect}
              >
                Disconnect feed
              </button>
            </div>
            <p className="muted">
              Feeds refresh every 15 minutes while Academics is open and
              visible. This browser saves the RSS link and sends it to the
              portal server to check for announcements.
            </p>
            {feed.error && (
              <p className="import-notice" role="alert">
                {feed.error}
              </p>
            )}
            {feed.checkedAt && (
              <p className="muted" role="status">
                Last checked {readableTimestamp(feed.checkedAt)} Eastern ·{' '}
                {freshCount} new or updated
              </p>
            )}
          </>
        )}
        {feed.connected && feed.items.length > 0 && (
          <>
            <p className="grade-caveat">
              Choose “Find changes” to send that announcement to Claude for
              suggestions. You review changes before they’re saved.
            </p>
            {feed.items.map((item) => {
              const status = feed.revisions.find(
                (revision) => revision.id === item.id,
              )?.status
              const link = officialAnnouncementLink(item.link)
              return (
                <article className="brightspace-entry" key={item.id}>
                  <div className="brightspace-entry-meta">
                    {status === 'new' && <span className="badge">New</span>}
                    {status === 'updated' && (
                      <span className="badge">Updated</span>
                    )}
                    {item.publishedAt && (
                      <span>{readableTimestamp(item.publishedAt)}</span>
                    )}
                  </div>
                  <h3>{item.title}</h3>
                  {item.text && (
                    <details>
                      <summary>Read announcement</summary>
                      <p className="brightspace-body">{item.text}</p>
                    </details>
                  )}
                  <div className="row-actions">
                    <button
                      className="button"
                      type="button"
                      disabled={Boolean(analyzing)}
                      onClick={() => void analyze(item)}
                    >
                      {analyzing === item.id
                        ? 'Looking for changes …'
                        : 'Find changes'}
                    </button>
                    {status !== 'read' && (
                      <button
                        className="link-button"
                        type="button"
                        onClick={() => state.markRead(courseId, item)}
                      >
                        Mark read
                      </button>
                    )}
                    {link && (
                      <a
                        href={link}
                        target="_blank"
                        rel="noreferrer"
                        className="link-button"
                      >
                        Open in Brightspace
                      </a>
                    )}
                  </div>
                </article>
              )
            })}
          </>
        )}
        {feed.connected &&
          !feed.loading &&
          feed.checkedAt &&
          !feed.items.length &&
          !feed.error && <p>No announcements in the feed yet.</p>}
        {analysisError && (
          <p className="import-notice" role="alert">
            {analysisError}
          </p>
        )}
      </section>
      {review && (
        <section
          className="academic-panel brightspace-panel"
          aria-label="Review suggested changes"
          tabIndex={-1}
          ref={reviewPanel}
        >
          <header className="academic-panel-heading">
            <div>
              <p className="eyebrow">REVIEW SUGGESTIONS</p>
              <h2>{review.announcement.title}</h2>
            </div>
            <button
              type="button"
              className="link-button"
              onClick={() => setReview(null)}
            >
              Close review
            </button>
          </header>
          {!reviewIsCurrent ? (
            <p>
              This announcement changed during your review. Find changes again
              to see the latest suggestions.
            </p>
          ) : review.suggestions.length ? (
            <>
              <p>
                Check the quoted text and correct any dates or details before
                saving.
              </p>
              {review.suggestions.map((item, index) => (
                <ReviewSuggestion
                  key={`${review.announcement.revision}-${index}`}
                  suggestion={item}
                  assignments={assignments}
                  onSave={(suggestion, target) => {
                    if (target?.kind === 'task' && suggestion.date)
                      onAssignmentDateChange(target.id, suggestion.date)
                    state.saveUpdate(
                      courseId,
                      review.announcement.id,
                      suggestion,
                      target,
                    )
                  }}
                />
              ))}
            </>
          ) : (
            <p>
              No assignment or class changes were found in this announcement.
            </p>
          )}
        </section>
      )}
      <BrightspacePlan
        updates={feed.updates}
        toggleComplete={state.toggleComplete}
      />
    </div>
  )
}
