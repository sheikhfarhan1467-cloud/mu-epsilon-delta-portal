import { useState, type FormEvent } from 'react'
import type { Course, Task } from './academicData'
import type { BrightspaceCourseImport } from './brightspaceImportTypes'
import {
  approvedImportRows,
  browserImportPrefix,
  buildImportDrafts,
  normalizeImportTitle,
  validateImportRow,
  type ApprovedBrightspaceImport,
  type ImportDraft,
} from './brightspaceImportDrafts'
import { Modal } from './components/ui'
import './BrightspaceImportReview.css'

type Props = {
  payload: BrightspaceCourseImport
  courses: Course[]
  tasks: Task[]
  preferredCourseId: string | null
  onClose: () => void
  onAddCourse: () => void
  onSave: (courseId: string, approved: ApprovedBrightspaceImport) => void
}

function linkedCourseIds(payload: BrightspaceCourseImport, courses: Course[], tasks: Task[]) {
  const gradePrefix = browserImportPrefix(payload.courseId, 'grade')
  const assignmentPrefix = browserImportPrefix(payload.courseId, 'assignment')
  return new Set([
    ...courses.filter(course => course.gradedItems.some(item => item.id.startsWith(gradePrefix))).map(course => course.id),
    ...tasks.filter(task => task.id.startsWith(assignmentPrefix)).map(task => task.courseId),
  ])
}

export default function BrightspaceImportReview({ payload, courses, tasks, preferredCourseId, onClose, onAddCourse, onSave }: Props) {
  const linked = linkedCourseIds(payload, courses, tasks)
  const available = linked.size === 0 ? courses : courses.filter(course => linked.has(course.id))
  const exactMatch = payload.courseCode
    ? available.find(course => course.code.replace(/\s/g, '').toUpperCase() === payload.courseCode!.replace(/\s/g, '').toUpperCase())
    : undefined
  const suggested = available.find(course => course.id === preferredCourseId) ??
    (linked.size === 1 ? available[0] : exactMatch)
  const [courseId, setCourseId] = useState(suggested?.id ?? '')
  const [rows, setRows] = useState(() => buildImportDrafts(payload, suggested, tasks))
  const [shown, setShown] = useState<ImportDraft['kind']>(payload.grades.length ? 'grade' : 'assignment')
  const [formError, setFormError] = useState('')
  const course = available.find(item => item.id === courseId)
  const chosen = rows.filter(row => row.selected)
  const validation = course ? chosen.map(row => validateImportRow(row, course)).filter(Boolean) : []

  function selectCourse(nextId: string) {
    setCourseId(nextId)
    setRows(buildImportDrafts(payload, available.find(item => item.id === nextId), tasks))
    setFormError('')
  }

  function updateRow(id: string, update: Partial<Omit<ImportDraft, 'id' | 'kind'>>) {
    setRows(current => current.map(row => row.id === id ? { ...row, ...update } : row))
    setFormError('')
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!course) {
      setFormError('Choose the portal course for this import.')
      return
    }
    const approved = approvedImportRows(rows, course)
    if (!approved) {
      setFormError(chosen.length ? 'Check the fields on every selected row before importing.' : 'Select at least one row to import.')
      return
    }
    onSave(course.id, approved)
  }

  return (
    <Modal className="brightspace-import-review" title="Review Brightspace import" onClose={onClose}>
      <p className="muted">
        From {payload.courseName || payload.courseCode || 'Brightspace course'} · Brightspace course ID {payload.courseId}.
        Review the rows before saving them in this browser.
      </p>
      <form onSubmit={submit} noValidate>
        <div className="brightspace-import-course">
          <label>
            Save to portal course
            <select value={courseId} onChange={event => selectCourse(event.target.value)} required>
              <option value="">Choose the matching course</option>
              {available.map(item => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}
            </select>
          </label>
          {linked.size === 0 && <button className="button" type="button" onClick={onAddCourse}>Add a course</button>}
        </div>
        {linked.size > 0 && <p className="muted">This Brightspace course has records saved in the listed portal course.</p>}
        {!course && <p>Choose a course to review and select imported rows.</p>}
        {course && (
          <>
            <div className="brightspace-import-switch" aria-label="Import items">
              <button type="button" className="course-tool" aria-pressed={shown === 'grade'} onClick={() => setShown('grade')}>
                Grades ({payload.grades.length})
              </button>
              <button type="button" className="course-tool" aria-pressed={shown === 'assignment'} onClick={() => setShown('assignment')}>
                Assignments ({payload.assignments.length})
              </button>
            </div>
            <p className="muted">
              Select the rows you want to save. Grade categories use your portal course weights. A blank assignment point value creates a reminder.
            </p>
            <div className="brightspace-import-items">
              {rows.filter(row => row.kind === shown).map(row => {
                const existing = row.kind === 'grade' ? course.gradedItems : tasks.filter(task => task.courseId === course.id)
                const same = existing.some(item => item.id === row.id)
                const duplicateTitle = existing.some(item => item.id !== row.id &&
                  normalizeImportTitle(item.title) === normalizeImportTitle(row.title))
                const error = row.selected ? validateImportRow(row, course) : ''
                return (
                  <fieldset className="brightspace-import-row" key={row.id}>
                    <legend>{row.title}</legend>
                    <label className="brightspace-import-check">
                      <input type="checkbox" checked={row.selected} onChange={event => updateRow(row.id, { selected: event.target.checked })} />
                      {same ? 'Update this imported row' : 'Include this row'}
                    </label>
                    {duplicateTitle && <p className="muted">The portal already has a row with this title. Including it creates a separate entry.</p>}
                    {row.sourceDue && <p className="muted">Brightspace shows: {row.sourceDue}</p>}
                    <div className="brightspace-import-fields">
                      <label className="brightspace-import-title">Title
                        <input value={row.title} maxLength={200} onChange={event => updateRow(row.id, { title: event.target.value })} />
                      </label>
                      <label>Category
                        <select value={row.category} onChange={event => updateRow(row.id, { category: event.target.value })}>
                          <option value="">Choose a category</option>
                          {course.categories.map(category => <option key={category.name}>{category.name}</option>)}
                        </select>
                      </label>
                      {row.kind === 'grade' && <label>Earned points
                        <input type="number" min="0" step="any" value={row.score} onChange={event => updateRow(row.id, { score: event.target.value })} />
                      </label>}
                      <label>Points possible
                        <input type="number" min="0" step="any" value={row.possible} onChange={event => updateRow(row.id, { possible: event.target.value })} />
                      </label>
                      <label>Due date
                        <input type="date" value={row.dueDate} onChange={event => updateRow(row.id, { dueDate: event.target.value })} />
                      </label>
                    </div>
                    {error && <p className="brightspace-import-error">{error}</p>}
                  </fieldset>
                )
              })}
              {!rows.some(row => row.kind === shown) && <p>No {shown === 'grade' ? 'grades' : 'assignments'} were found on this page.</p>}
            </div>
          </>
        )}
        <div className="brightspace-import-actions">
          <p className="muted" aria-live="polite">{chosen.length} selected{validation.length > 0 && ` · ${validation.length} to check`}</p>
          {formError && <p className="brightspace-import-error" role="alert">{formError}</p>}
          <button className="button primary" type="submit" disabled={!course || !chosen.length}>Save selected rows</button>
        </div>
      </form>
    </Modal>
  )
}
