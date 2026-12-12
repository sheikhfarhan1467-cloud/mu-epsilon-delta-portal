export type GradeCategory = {
  name: string
  weight: number
  dropLowest: number
}

export type GradedItem = {
  id: string
  title: string
  category: string
  score: number
  possible: number
  dueDate: string
}

export type Course = {
  id: string
  code: string
  name: string
  instructor: string
  location: string
  days: string
  time: string
  categories: GradeCategory[]
  gradedItems: GradedItem[]
}

export type Task = {
  id: string
  courseId: string
  title: string
  category: string
  dueDate: string
  possible: number | null
  completed?: boolean
}

export type ScheduledClass = {
  id: string
  courseCode: string
  courseName: string
  section: string
  professor: string
  meetingType: 'lecture' | 'lab' | 'discussion' | 'recitation' | 'other'
  days: string[]
  startTime: string
  endTime: string
  location: string
}

export const initialCourses: Course[] = [
  {
    id: 'bio-201',
    code: 'BIOL 201',
    name: 'Cell Biology',
    instructor: 'Dr. Elena Morris',
    location: 'Harris Hall 204',
    days: 'MWF',
    time: '10:00 AM',
    categories: [
      { name: 'Exams', weight: 45, dropLowest: 0 },
      { name: 'Lab Reports', weight: 25, dropLowest: 1 },
      { name: 'Quizzes', weight: 20, dropLowest: 1 },
      { name: 'Assignments', weight: 10, dropLowest: 0 },
    ],
    gradedItems: [
      { id: 'bio-e1', title: 'Exam 1', category: 'Exams', score: 84, possible: 100, dueDate: 'Oct 02' },
      { id: 'bio-e2', title: 'Exam 2', category: 'Exams', score: 91, possible: 100, dueDate: 'Oct 16' },
      { id: 'bio-l1', title: 'Microscopy lab', category: 'Lab Reports', score: 18, possible: 20, dueDate: 'Sep 24' },
      { id: 'bio-l2', title: 'Cell culture report', category: 'Lab Reports', score: 17, possible: 20, dueDate: 'Oct 08' },
      { id: 'bio-q1', title: 'Membrane transport quiz', category: 'Quizzes', score: 8, possible: 10, dueDate: 'Sep 18' },
      { id: 'bio-q2', title: 'Cell signaling quiz', category: 'Quizzes', score: 9, possible: 10, dueDate: 'Oct 09' },
      { id: 'bio-a1', title: 'Reading response 1', category: 'Assignments', score: 9, possible: 10, dueDate: 'Sep 15' },
    ],
  },
  {
    id: 'chem-221',
    code: 'CHEM 221',
    name: 'Organic Chemistry I',
    instructor: 'Prof. David Chen',
    location: 'Tech Institute 115',
    days: 'TR',
    time: '1:00 PM',
    categories: [
      { name: 'Exams', weight: 60, dropLowest: 0 },
      { name: 'Problem Sets', weight: 25, dropLowest: 1 },
      { name: 'Quizzes', weight: 15, dropLowest: 0 },
    ],
    gradedItems: [
      { id: 'chem-e1', title: 'Midterm 1', category: 'Exams', score: 78, possible: 100, dueDate: 'Oct 06' },
      { id: 'chem-p1', title: 'Problem set 3', category: 'Problem Sets', score: 18, possible: 20, dueDate: 'Sep 29' },
      { id: 'chem-p2', title: 'Problem set 4', category: 'Problem Sets', score: 17, possible: 20, dueDate: 'Oct 13' },
      { id: 'chem-q1', title: 'Nomenclature quiz', category: 'Quizzes', score: 9, possible: 10, dueDate: 'Sep 22' },
    ],
  },
  {
    id: 'psych-110',
    code: 'PSYC 110',
    name: 'Introduction to Psychology',
    instructor: 'Dr. Aisha Patel',
    location: 'University Hall 318',
    days: 'MW',
    time: '2:00 PM',
    categories: [
      { name: 'Exams', weight: 50, dropLowest: 0 },
      { name: 'Quizzes', weight: 30, dropLowest: 1 },
      { name: 'Reflections', weight: 20, dropLowest: 0 },
    ],
    gradedItems: [
      { id: 'psych-e1', title: 'Unit 1 exam', category: 'Exams', score: 89, possible: 100, dueDate: 'Oct 05' },
      { id: 'psych-q1', title: 'Methods quiz', category: 'Quizzes', score: 9, possible: 10, dueDate: 'Sep 21' },
      { id: 'psych-q2', title: 'Learning quiz', category: 'Quizzes', score: 8, possible: 10, dueDate: 'Oct 12' },
      { id: 'psych-r1', title: 'Observation reflection', category: 'Reflections', score: 19, possible: 20, dueDate: 'Sep 30' },
    ],
  },
]

export const initialTasks: Task[] = [
  { id: 'task-1', courseId: 'bio-201', title: 'Cell signaling problem set', category: 'Assignments', dueDate: 'Oct 21', possible: 20 },
  { id: 'task-2', courseId: 'chem-221', title: 'Synthesis worksheet 5', category: 'Problem Sets', dueDate: 'Oct 22', possible: 20 },
  { id: 'task-3', courseId: 'bio-201', title: 'Lab: enzyme kinetics', category: 'Lab Reports', dueDate: 'Oct 26', possible: 25 },
  { id: 'task-4', courseId: 'psych-110', title: 'Unit 2 exam', category: 'Exams', dueDate: 'Oct 28', possible: 100 },
]

export const syllabusSnapshot = [
  { label: 'Attendance', value: 'Required for labs; 2 absences permitted in lecture' },
  { label: 'Grade scale', value: 'A 93–100 · A− 90–92 · B+ 87–89 · B 83–86' },
  { label: 'Dropped work', value: 'Lowest lab report and lowest quiz are dropped' },
  { label: 'Exam count', value: '3 midterms + 1 cumulative final' },
]

export function categoryResult(course: Course, category: GradeCategory, hypothetical?: { category: string; score: number; possible: number }) {
  const items = course.gradedItems.filter(item => item.category === category.name)
    .map(item => ({ score: item.score, possible: item.possible }))
  if (hypothetical?.category === category.name) items.push({ score: hypothetical.score, possible: hypothetical.possible })
  const valid = items.filter(item => Number.isFinite(item.score) && Number.isFinite(item.possible) && item.possible > 0)
    .sort((left, right) => left.score / left.possible - right.score / right.possible)
  const dropped = Math.min(Math.max(0, Math.floor(category.dropLowest)), Math.max(valid.length - 1, 0))
  const usable = valid.slice(dropped)
  const possible = usable.reduce((total, item) => total + item.possible, 0)
  const earned = usable.reduce((total, item) => total + item.score, 0)
  return { percent: possible === 0 ? null : earned / possible * 100, dropped, counted: usable.length }
}

export function calculateGrade(course: Course, hypothetical?: { category: string; score: number; possible: number }): number | null {
  let weightedTotal = 0
  let countedWeight = 0
  for (const category of course.categories) {
    const result = categoryResult(course, category, hypothetical)
    if (result.percent === null) continue
    weightedTotal += result.percent / 100 * category.weight
    countedWeight += category.weight
  }
  return countedWeight === 0 ? null : weightedTotal / countedWeight * 100
}

export function neededScore(course: Course, category: string, possible: number, targetPercent: number): number | null {
  if (!Number.isFinite(possible) || !Number.isFinite(targetPercent) || possible <= 0 || targetPercent < 0 || targetPercent > 100 || !course.categories.some(item => item.name === category)) return null

  const gradeAt = (score: number) => calculateGrade(course, { category, score, possible })
  const maximumGrade = gradeAt(possible)
  if (maximumGrade === null || maximumGrade < targetPercent) return null

  if ((gradeAt(0) ?? -Infinity) >= targetPercent) return 0

  let low = 0
  let high = possible
  for (let iteration = 0; iteration < 32; iteration += 1) {
    const middle = (low + high) / 2
    const grade = gradeAt(middle)
    if (grade !== null && grade >= targetPercent) high = middle
    else low = middle
  }

  return Math.ceil(high * 10) / 10
}

export function letterGrade(percent: number | null): string {
  if (percent === null) return '—'
  if (percent >= 93) return 'A'
  if (percent >= 90) return 'A−'
  if (percent >= 87) return 'B+'
  if (percent >= 83) return 'B'
  if (percent >= 80) return 'B−'
  if (percent >= 77) return 'C+'
  if (percent >= 73) return 'C'
  if (percent >= 70) return 'C−'
  if (percent >= 60) return 'D'
  return 'F'
}
