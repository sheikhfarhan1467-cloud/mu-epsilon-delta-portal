export type BrightspaceCollectedGrade = {
  id: string
  title: string
  score: number
  possible: number
  category: string | null
}

export type BrightspaceCollectedAssignment = {
  id: string
  title: string
  dueDateText: string | null
  possible: number | null
}

export type BrightspaceCourseImport = {
  courseId: string
  courseName: string | null
  courseCode: string | null
  grades: BrightspaceCollectedGrade[]
  assignments: BrightspaceCollectedAssignment[]
}

export function importNonce(hash: string) {
  return /^#brightspace-import=([a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12})$/.exec(hash)?.[1] ?? null
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function text(value: unknown, limit: number): value is string {
  return typeof value === 'string' && !!value.trim() && value.length <= limit
}

function optionalText(value: unknown, limit: number): value is string | null {
  return value === null || text(value, limit)
}

function points(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1_000_000
}

function grade(value: unknown): value is BrightspaceCollectedGrade {
  return record(value) && text(value.id, 220) && text(value.title, 300) && points(value.score) &&
    points(value.possible) && value.possible > 0 && optionalText(value.category, 180)
}

function assignment(value: unknown): value is BrightspaceCollectedAssignment {
  return record(value) && text(value.id, 220) && text(value.title, 300) &&
    optionalText(value.dueDateText, 300) && (value.possible === null || (points(value.possible) && value.possible > 0))
}

export function readCollectedCourse(value: unknown): BrightspaceCourseImport | null {
  if (!record(value) || typeof value.courseId !== 'string' || !/^[1-9]\d{0,19}$/.test(value.courseId) ||
    !optionalText(value.courseName, 300) || !optionalText(value.courseCode, 80)) return null

  const { grades, assignments } = value
  if (!Array.isArray(grades) || grades.length > 150 || !grades.every(grade) ||
    !Array.isArray(assignments) || assignments.length > 150 || !assignments.every(assignment) ||
    (!grades.length && !assignments.length)) return null

  return {
    courseId: value.courseId,
    courseName: value.courseName,
    courseCode: value.courseCode,
    grades: grades
      .filter((row, index) => grades.findIndex(item => item.id === row.id) === index)
      .map(({ id, title, score, possible, category }) => ({ id, title, score, possible, category })),
    assignments: assignments
      .filter((row, index) => assignments.findIndex(item => item.id === row.id) === index)
      .map(({ id, title, dueDateText, possible }) => ({ id, title, dueDateText, possible })),
  }
}
