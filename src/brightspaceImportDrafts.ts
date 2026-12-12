import type { Course, GradedItem, Task } from './academicData'
import type { BrightspaceCourseImport } from './brightspaceImportTypes'

export type ImportDraft = {
  id: string
  kind: 'grade' | 'assignment'
  title: string
  category: string
  score: string
  possible: string
  dueDate: string
  sourceDue: string | null
  selected: boolean
}

const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

function isDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value + 'T00:00:00Z')
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value
}

export function parseBrightspaceDueDate(source: string | null) {
  if (!source) return ''
  const possible = [...source.matchAll(/\b(\d{4}-\d{2}-\d{2})(?=\b|T)/g)].map(match => match[1])
  const monthPatterns = source.matchAll(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+(\d{1,2}),?\s+(\d{4})\b/gi)
  for (const [, month, day, year] of monthPatterns) {
    const position = months.indexOf(month.slice(0, 3).toLowerCase()) + 1
    possible.push([year, String(position).padStart(2, '0'), day.padStart(2, '0')].join('-'))
  }
  const dates = [...new Set(possible)]
  return dates.length === 1 && isDate(dates[0]) ? dates[0] : ''
}

export function browserImportPrefix(courseId: string, kind: ImportDraft['kind']) {
  return `brightspace-browser:${courseId}:${kind}:`
}

export function browserImportId(courseId: string, kind: ImportDraft['kind'], rowId: string) {
  return browserImportPrefix(courseId, kind) + encodeURIComponent(rowId)
}

export function isBrowserAssignment(task: Task) {
  return /^brightspace-browser:\d+:assignment:/.test(task.id)
}

export function isBrowserGrade(item: GradedItem) {
  return /^brightspace-browser:\d+:grade:/.test(item.id)
}

export function normalizeImportTitle(value: string) {
  return value.trim().replace(/\s+/g, ' ').toLowerCase()
}

export function buildImportDrafts(payload: BrightspaceCourseImport, course: Course | undefined, existingTasks: Task[]): ImportDraft[] {
  const gradedTitles = new Set(course?.gradedItems.map(item => normalizeImportTitle(item.title)))
  const taskTitles = new Set(existingTasks
    .filter(task => task.courseId === course?.id)
    .map(task => normalizeImportTitle(task.title)))
  return [
    ...payload.grades.map((item): ImportDraft => {
      const category = course?.categories.find(candidate => candidate.name === item.category)?.name ?? ''
      return {
        id: browserImportId(payload.courseId, 'grade', item.id),
        kind: 'grade',
        title: item.title,
        score: String(item.score),
        possible: String(item.possible),
        category,
        dueDate: '',
        sourceDue: null,
        selected: Boolean(category) && !gradedTitles.has(normalizeImportTitle(item.title)),
      }
    }),
    ...payload.assignments.map((item): ImportDraft => {
      const title = normalizeImportTitle(item.title)
      return {
        id: browserImportId(payload.courseId, 'assignment', item.id),
        kind: 'assignment',
        title: item.title,
        score: '',
        possible: item.possible === null ? '' : String(item.possible),
        category: '',
        dueDate: parseBrightspaceDueDate(item.dueDateText),
        sourceDue: item.dueDateText,
        selected: item.possible === null && !taskTitles.has(title) && !gradedTitles.has(title),
      }
    }),
  ]
}

function pointValue(value: string) {
  const input = value.trim()
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(input)) return null
  const number = Number(input)
  return Number.isFinite(number) && number <= 1_000_000 ? number : null
}

export function validateImportRow(row: ImportDraft, course: Course) {
  const possible = pointValue(row.possible)
  if (!row.title.trim()) return 'Enter a title.'
  if (row.dueDate && !isDate(row.dueDate)) return 'Enter a valid date.'
  if (row.kind === 'grade') {
    if (pointValue(row.score) === null) return 'Enter earned points as a nonnegative number.'
    if (!possible) return 'Enter the points possible.'
  } else if (row.possible.trim() && !possible) {
    return 'Enter a positive point value, or leave it blank.'
  }
  if (row.category && !course.categories.some(category => category.name === row.category)) return 'Choose a category in this course.'
  if (possible !== null && !row.category) return 'Choose a grading category.'
  return ''
}

export type ApprovedBrightspaceImport = { grades: GradedItem[]; assignments: Task[] }

export function approvedImportRows(rows: ImportDraft[], course: Course): ApprovedBrightspaceImport | null {
  const checked = rows.filter(row => row.selected)
  if (!checked.length || checked.some(row => validateImportRow(row, course))) return null

  const grades: GradedItem[] = []
  const assignments: Task[] = []
  for (const row of checked) {
    const title = row.title.trim()
    if (row.kind === 'grade') {
      grades.push({
        id: row.id,
        title,
        category: row.category,
        score: Number(row.score),
        possible: Number(row.possible),
        dueDate: row.dueDate,
      })
    } else {
      assignments.push({
        id: row.id,
        title,
        courseId: course.id,
        category: row.category || 'Brightspace import',
        possible: pointValue(row.possible),
        dueDate: row.dueDate,
      })
    }
  }
  return { grades, assignments }
}

export function upsertBrowserGrades(current: GradedItem[], imported: GradedItem[]) {
  const updates = new Map(imported.map(item => [item.id, item]))
  const replaced = current.map(item => {
    const update = updates.get(item.id)
    if (!update) return item
    updates.delete(item.id)
    return update
  })
  return [...replaced, ...updates.values()]
}

export function upsertBrowserAssignments(current: Task[], imported: Task[]) {
  const updates = new Map(imported.map(item => [item.id, item]))
  const replaced = current.map(item => {
    const update = updates.get(item.id)
    if (!update || update.courseId !== item.courseId) return item
    updates.delete(item.id)
    return { ...update, completed: item.completed }
  })
  const existingIds = new Set(replaced.map(item => item.id))
  return [...replaced, ...[...updates.values()].filter(item => !existingIds.has(item.id))]
}
