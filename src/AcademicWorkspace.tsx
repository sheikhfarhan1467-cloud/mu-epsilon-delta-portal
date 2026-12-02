import { useEffect, useMemo, useState, type FormEvent, type ChangeEvent } from 'react'
import {
  calculateGrade,
  initialCourses,
  initialTasks,
  letterGrade,
  neededScore,
  syllabusSnapshot,
  type Course,
  type GradedItem,
  type ScheduledClass,
  type Task,
} from './academicData'
import './AcademicWorkspace.css'

type WorkspaceTab = 'Overview' | 'Courses' | 'Assignments' | 'Imports'

const tabLabels: Record<WorkspaceTab, string> = {
  Overview: 'Summary',
  Courses: 'Courses & grades',
  Assignments: 'Assignments',
  Imports: 'Syllabus & schedule',
}

const tabDescriptions: Record<WorkspaceTab, string> = {
  Overview: 'Grade snapshots, upcoming work, and term dates.',
  Courses: 'Review scores, syllabus weights, dropped work, and grade targets.',
  Assignments: 'Add homework, track due dates, and enter scores when work is returned.',
  Imports: 'Analyze a timetable, review extracted class details, and confirm missing information.',
}

type ExtractedMeeting = Omit<ScheduledClass, 'id'>

function restoreLocal<T>(key: string, fallback: T): T {
  try {
    const saved = localStorage.getItem(key)
    return saved ? JSON.parse(saved) as T : fallback
  } catch {
    return fallback
  }
}

function saveLocal(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // The workspace remains usable when browser storage is disabled or full.
  }
}

const universityDates = [
  { date: 'NOV 11', title: 'Veterans Day', detail: 'No classes · University holiday' },
  { date: 'NOV 26–27', title: 'Thanksgiving recess', detail: 'No classes · Campus offices closed' },
  { date: 'DEC 05', title: 'Reading period begins', detail: 'Regular classes end Dec 4' },
]

export default function AcademicWorkspace({ scheduledClasses, onAddClasses, onRemoveClass }: { scheduledClasses: ScheduledClass[]; onAddClasses: (classes: ScheduledClass[]) => void; onRemoveClass: (id: string) => void }) {
  const [tab, setTab] = useState<WorkspaceTab>('Overview')
  const [courses, setCourses] = useState<Course[]>(() => restoreLocal('prehealth.academic.courses.v1', initialCourses))
  const [tasks, setTasks] = useState<Task[]>(() => restoreLocal('prehealth.academic.tasks.v1', initialTasks))
  const [selectedCourseId, setSelectedCourseId] = useState(initialCourses[0].id)
  const [taskTitle, setTaskTitle] = useState('')
  const [taskCourseId, setTaskCourseId] = useState(initialCourses[0].id)
  const [taskCategory, setTaskCategory] = useState(initialCourses[0].categories[0].name)
  const [taskDueDate, setTaskDueDate] = useState('')
  const [taskPoints, setTaskPoints] = useState('100')
  const [scoreTaskId, setScoreTaskId] = useState<string | null>(null)
  const [scoreValue, setScoreValue] = useState('')
  const [syllabusName, setSyllabusName] = useState('')
  const [scheduleName, setScheduleName] = useState('')
  const [scheduleFile, setScheduleFile] = useState<File | null>(null)
  const [reviewClasses, setReviewClasses] = useState<ScheduledClass[]>([])
  const [isAnalyzingSchedule, setIsAnalyzingSchedule] = useState(false)
  const [importNotice, setImportNotice] = useState('')
  const [scenarioCategory, setScenarioCategory] = useState(initialCourses[0].categories[0].name)
  const [scenarioPoints, setScenarioPoints] = useState('100')
  const [targetGrade, setTargetGrade] = useState('90')

  const selectedCourse = courses.find((course) => course.id === selectedCourseId) ?? courses[0]
  const pendingTasks = useMemo(() => [...tasks].sort((a, b) => a.dueDate.localeCompare(b.dueDate)), [tasks])
  const currentGrade = calculateGrade(selectedCourse)
  const targetScore = neededScore(selectedCourse, scenarioCategory, Number(scenarioPoints), Number(targetGrade))
  const completedCount = courses.reduce((total, course) => total + course.gradedItems.length, 0)

  useEffect(() => {
    saveLocal('prehealth.academic.courses.v1', courses)
  }, [courses])

  useEffect(() => {
    saveLocal('prehealth.academic.tasks.v1', tasks)
  }, [tasks])

  function selectCourse(courseId: string) {
    const course = courses.find((item) => item.id === courseId)
    if (!course) return
    setSelectedCourseId(courseId)
    setScenarioCategory(course.categories[0].name)
  }

  function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!taskTitle.trim() || !taskDueDate || Number(taskPoints) <= 0) return
    const newTask: Task = {
      id: `task-${Date.now()}`,
      courseId: taskCourseId,
      title: taskTitle.trim(),
      category: taskCategory,
      dueDate: new Date(`${taskDueDate}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: '2-digit' }),
      possible: Number(taskPoints),
    }
    setTasks((current) => [...current, newTask])
    setTaskTitle('')
    setTaskDueDate('')
  }

  function logScore(event: FormEvent<HTMLFormElement>, task: Task) {
    event.preventDefault()
    const score = Number(scoreValue)
    if (!Number.isFinite(score) || score < 0 || score > task.possible) return
    const gradeItem: GradedItem = {
      id: `grade-${Date.now()}`,
      title: task.title,
      category: task.category,
      score,
      possible: task.possible,
      dueDate: task.dueDate,
    }
    setCourses((current) => current.map((course) => course.id === task.courseId
      ? { ...course, gradedItems: [...course.gradedItems, gradeItem] }
      : course))
    setTasks((current) => current.filter((item) => item.id !== task.id))
    setScoreTaskId(null)
    setScoreValue('')
  }

  function chooseSyllabus(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    setSyllabusName(file.name)
    setImportNotice('File selected in this browser only. AI extraction is not connected yet, so no course details have been inferred from it.')
  }

  function chooseSchedule(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    setScheduleName(file.name)
    setScheduleFile(file)
    setReviewClasses([])
    setImportNotice('')
  }

  async function analyzeSchedule() {
    if (!scheduleFile) return
    setIsAnalyzingSchedule(true)
    setImportNotice('Analyzing schedule. Review every class before adding it.')
    try {
      const formData = new FormData()
      formData.append('schedule', scheduleFile)
      const response = await fetch('/api/schedule/analyze', { method: 'POST', body: formData })
      const result = await response.json() as { classes?: ExtractedMeeting[]; error?: string }
      if (!response.ok) throw new Error(result.error ?? 'Schedule analysis failed. Try again.')
      if (!Array.isArray(result.classes) || result.classes.length === 0) {
        throw new Error('No classes were found. Try a clearer screenshot or PDF export.')
      }

      const foundClasses = result.classes.map((meeting, index) => ({
        id: `review-${Date.now()}-${index}`,
        courseCode: meeting.courseCode ?? '',
        courseName: meeting.courseName ?? '',
        section: meeting.section ?? '',
        professor: meeting.professor ?? '',
        meetingType: meeting.meetingType ?? 'other',
        days: meeting.days ?? [],
        startTime: meeting.startTime ?? '',
        endTime: meeting.endTime ?? '',
        location: meeting.location ?? '',
      }))
      setReviewClasses(foundClasses)
      setImportNotice(`Found ${foundClasses.length} class meeting${foundClasses.length === 1 ? '' : 's'}. Check the details and fill in any missing professor names before adding.`)
    } catch (error) {
      setReviewClasses([])
      setImportNotice(error instanceof Error ? error.message : 'Schedule analysis failed. Try again.')
    } finally {
      setIsAnalyzingSchedule(false)
    }
  }

  function updateReviewClass(id: string, field: keyof Omit<ScheduledClass, 'id' | 'days'>, value: string) {
    setReviewClasses((current) => current.map((meeting) => meeting.id === id ? { ...meeting, [field]: value } : meeting))
  }

  function toggleReviewDay(id: string, day: string) {
    setReviewClasses((current) => current.map((meeting) => meeting.id === id
      ? { ...meeting, days: meeting.days.includes(day) ? meeting.days.filter((item) => item !== day) : [...meeting.days, day] }
      : meeting))
  }

  function addReviewedClasses() {
    if (reviewClasses.length === 0 || reviewClasses.some((meeting) => !meeting.courseCode.trim() || !meeting.courseName.trim() || !meeting.section.trim() || !meeting.professor.trim() || meeting.days.length === 0 || !meeting.startTime.trim() || !meeting.endTime.trim())) return
    onAddClasses(reviewClasses.map((meeting) => ({ ...meeting, id: `class-${crypto.randomUUID()}` })))
    setImportNotice(`${reviewClasses.length} class meeting${reviewClasses.length === 1 ? '' : 's'} added to your class schedule.`)
    setReviewClasses([])
    setScheduleFile(null)
    setScheduleName('')
  }

  function isReviewComplete() {
    return reviewClasses.length > 0 && reviewClasses.every((meeting) => meeting.courseCode.trim() && meeting.courseName.trim() && meeting.section.trim() && meeting.professor.trim() && meeting.days.length > 0 && meeting.startTime.trim() && meeting.endTime.trim())
  }

  return (
    <section className="academic-workspace" aria-labelledby="academic-heading">
      <header className="academic-heading">
        <div>
          <p className="eyebrow">YOUR TERM, MADE MORE MANAGEABLE</p>
          <h1 id="academic-heading">Academic workspace</h1>
          <p>Keep assignments, grades, and class logistics in one place.</p>
        </div>
        <div className="academic-term"><span className="academic-pulse" /> FALL 2026</div>
      </header>

      <nav className="academic-tabs" aria-label="Academic tools">
        {(['Overview', 'Courses', 'Assignments', 'Imports'] as WorkspaceTab[]).map((item) => (
          <button key={item} className={tab === item ? 'academic-tab is-active' : 'academic-tab'} onClick={() => setTab(item)} aria-current={tab === item ? 'page' : undefined}>{tabLabels[item]}</button>
        ))}
      </nav>
      <p className="academic-tab-description">{tabDescriptions[tab]}</p>
      <p className="academic-storage-note">Course scores, assignments, and approved class times save in this browser only. Uploaded files are processed by the configured AI provider and are not saved by this app.</p>

      {tab === 'Overview' && (
        <>
          <div className="academic-summary">
            <div><span className="summary-label">COURSES THIS TERM</span><strong>03</strong><small>Active classes</small></div>
            <div><span className="summary-label">SCORES TRACKED</span><strong>{String(completedCount).padStart(2, '0')}</strong><small>Across all courses</small></div>
            <div><span className="summary-label">UPCOMING WORK</span><strong>{String(tasks.length).padStart(2, '0')}</strong><small>Assignments to plan</small></div>
            <div><span className="summary-label">NEXT DUE</span><strong>{pendingTasks[0]?.dueDate ?? '—'}</strong><small>{pendingTasks[0]?.title ?? 'All caught up'}</small></div>
          </div>
          <div className="academic-overview-grid">
            <section className="academic-panel course-overview-panel">
              <div className="academic-panel-heading"><div><p className="eyebrow">CURRENT SNAPSHOT</p><h2>Course projections</h2></div><button className="academic-link" onClick={() => setTab('Courses')}>View courses <span aria-hidden="true">→</span></button></div>
              <div className="course-projection-list">
                {courses.map((course) => {
                  const grade = calculateGrade(course)
                  return <button className="course-projection" key={course.id} onClick={() => { selectCourse(course.id); setTab('Courses') }}>
                    <span className="course-code-mark">{course.code.split(' ')[0]}</span>
                    <span className="course-projection-name"><strong>{course.name}</strong><small>{course.code} · {course.gradedItems.length} scores</small></span>
                    <span className="course-grade"><strong>{grade === null ? '—' : `${grade.toFixed(1)}%`}</strong><small>{letterGrade(grade)}</small></span>
                    <span className="grade-track"><i style={{ width: `${Math.min(grade ?? 0, 100)}%` }} /></span>
                  </button>
                })}
              </div>
              <p className="grade-caveat">Projection uses graded work only, applies listed dropped scores, and normalizes across categories with scores.</p>
            </section>
            <section className="academic-panel due-panel">
              <div className="academic-panel-heading"><div><p className="eyebrow">PLAN AHEAD</p><h2>Coming due</h2></div><button className="academic-link" onClick={() => setTab('Assignments')}>All work <span aria-hidden="true">→</span></button></div>
              {pendingTasks.slice(0, 4).map((task) => {
                const course = courses.find((item) => item.id === task.courseId)
                return <div className="due-row" key={task.id}><span className="due-date">{task.dueDate}</span><span className="due-copy"><strong>{task.title}</strong><small>{course?.code} · {task.category}</small></span><span className="due-points">{task.possible} pts</span></div>
              })}
              {pendingTasks.length === 0 && <p className="empty-message">No upcoming assignments. Add a task when new work is announced.</p>}
            </section>
          </div>
          <section className="academic-panel term-dates-panel"><div className="academic-panel-heading"><div><p className="eyebrow">PLAN YOUR SEMESTER</p><h2>University dates</h2></div><span className="source-note">SAMPLE DATES · VERIFY WITH YOUR UNIVERSITY</span></div><div className="term-dates-list">{universityDates.map((date) => <article key={date.title}><strong>{date.date}</strong><span><b>{date.title}</b><small>{date.detail}</small></span></article>)}</div></section>
        </>
      )}

      {tab === 'Courses' && (
        <div className="academic-course-layout">
          <aside className="academic-course-list" aria-label="Courses">
            <p className="eyebrow">YOUR COURSES</p>
            {courses.map((course) => {
              const grade = calculateGrade(course)
              return <button key={course.id} className={course.id === selectedCourseId ? 'course-select is-selected' : 'course-select'} onClick={() => selectCourse(course.id)}><span><strong>{course.code}</strong><small>{course.name}</small></span><b>{grade === null ? '—' : `${grade.toFixed(1)}%`}</b></button>
            })}
          </aside>
          <div className="academic-course-detail">
            <section className="academic-panel selected-course-panel">
              <div className="selected-course-title"><div><p className="eyebrow">{selectedCourse.code} · COURSE DETAIL</p><h2>{selectedCourse.name}</h2><p>{selectedCourse.instructor} <span>·</span> {selectedCourse.days}, {selectedCourse.time} <span>·</span> {selectedCourse.location}</p></div><div className="grade-badge"><strong>{currentGrade === null ? '—' : `${currentGrade.toFixed(1)}%`}</strong><span>{letterGrade(currentGrade)} PROJECTION</span></div></div>
              <p className="grade-caveat">Current projection from graded work only. Your official grade may differ based on remaining work, syllabus rules, and instructor adjustments.</p>
            </section>
            <section className="academic-panel grade-scenario-panel">
              <div className="academic-panel-heading"><div><p className="eyebrow">PLAN YOUR NEXT SCORE</p><h2>What do I need?</h2></div></div>
              <div className="scenario-controls"><label>Next item category<select value={scenarioCategory} onChange={(event) => setScenarioCategory(event.target.value)}>{selectedCourse.categories.map((category) => <option key={category.name} value={category.name}>{category.name}</option>)}</select></label><label>Points possible<input type="number" min="1" value={scenarioPoints} onChange={(event) => setScenarioPoints(event.target.value)} /></label><label>Target course grade<input type="number" min="0" max="100" value={targetGrade} onChange={(event) => setTargetGrade(event.target.value)} /></label></div>
              <div className="scenario-answer" aria-live="polite">{targetScore === null ? <><strong>Out of reach with this item alone</strong><span>Try a lower target or add more future assignments in the course plan.</span></> : <><strong>{targetScore > Number(scenarioPoints) ? 'Out of reach' : `${targetScore} / ${Number(scenarioPoints)} points`}</strong><span>{targetScore > Number(scenarioPoints) ? 'This single score cannot reach that target based on recorded grades.' : `Needed on this ${scenarioCategory.toLowerCase()} to project ${targetGrade}% or higher.`}</span></>}</div>
            </section>
            <section className="academic-panel gradebook-panel"><div className="academic-panel-heading"><div><p className="eyebrow">SCORES ENTERED</p><h2>Gradebook</h2></div><span className="source-note">DROPS APPLY PER CATEGORY</span></div><div className="grade-table-wrap"><table className="grade-table"><thead><tr><th>ITEM</th><th>CATEGORY</th><th>SCORE</th><th>RESULT</th></tr></thead><tbody>{selectedCourse.gradedItems.map((item) => <tr key={item.id}><td>{item.title}<small>{item.dueDate}</small></td><td>{item.category}</td><td>{item.score} / {item.possible}</td><td>{(item.score / item.possible * 100).toFixed(0)}%</td></tr>)}</tbody></table></div></section>
          </div>
        </div>
      )}

      {tab === 'Assignments' && (
        <div className="assignment-layout">
          <section className="academic-panel task-list-panel"><div className="academic-panel-heading"><div><p className="eyebrow">STAY A STEP AHEAD</p><h2>Assignments & homework</h2></div><span className="task-total">{tasks.length} OPEN</span></div>
            {pendingTasks.map((task) => {
              const course = courses.find((item) => item.id === task.courseId)
              return <article className="task-row" key={task.id}><span className="task-calendar"><strong>{task.dueDate.split(' ')[1]}</strong><small>{task.dueDate.split(' ')[0]}</small></span><span className="task-copy"><strong>{task.title}</strong><small>{course?.code} · {task.category} · {task.possible} points</small></span>{scoreTaskId === task.id ? <form className="score-entry" onSubmit={(event) => logScore(event, task)}><label className="visually-hidden" htmlFor={`score-${task.id}`}>Score earned</label><input id={`score-${task.id}`} type="number" min="0" max={task.possible} step="0.1" placeholder={`/${task.possible}`} value={scoreValue} onChange={(event) => setScoreValue(event.target.value)} required /><button className="small-action" type="submit">Save score</button><button className="cancel-score" type="button" onClick={() => setScoreTaskId(null)} aria-label="Cancel score entry">×</button></form> : <button className="small-action secondary-action" onClick={() => { setScoreTaskId(task.id); setScoreValue('') }}>Log score</button>}</article>
            })}
            {tasks.length === 0 && <div className="empty-state"><span>✓</span><h3>Nothing waiting on you.</h3><p>Your open work list is clear. Add an assignment when your instructor posts it.</p></div>}
          </section>
          <section className="academic-panel add-task-panel"><div className="academic-panel-heading"><div><p className="eyebrow">CAPTURE NEW WORK</p><h2>Add an assignment</h2></div></div><form className="add-task-form" onSubmit={addTask}><label>Assignment name<input value={taskTitle} onChange={(event) => setTaskTitle(event.target.value)} placeholder="e.g. Chapter 6 quiz" required /></label><label>Course<select value={taskCourseId} onChange={(event) => { setTaskCourseId(event.target.value); setTaskCategory(courses.find((course) => course.id === event.target.value)?.categories[0].name ?? '') }}>{courses.map((course) => <option key={course.id} value={course.id}>{course.code} · {course.name}</option>)}</select></label><label>Category<select value={taskCategory} onChange={(event) => setTaskCategory(event.target.value)}>{(courses.find((course) => course.id === taskCourseId)?.categories ?? []).map((category) => <option key={category.name} value={category.name}>{category.name}</option>)}</select></label><div className="task-form-split"><label>Due date<input type="date" value={taskDueDate} onChange={(event) => setTaskDueDate(event.target.value)} required /></label><label>Points<input type="number" min="1" value={taskPoints} onChange={(event) => setTaskPoints(event.target.value)} required /></label></div><button className="small-action add-task-submit" type="submit">Add to assignments <span aria-hidden="true">+</span></button></form></section>
        </div>
      )}

      {tab === 'Imports' && (
        <div className="imports-layout">
          <div className="import-intro"><p className="eyebrow">LESS TIME DECODING, MORE TIME LEARNING</p><h2>Bring your course logistics in.</h2><p>Analyze a semester schedule, verify extracted class meetings, and fill in missing professor names before adding anything.</p></div>
          <div className="import-grid">
            <section className="academic-panel import-panel"><span className="import-number">01</span><p className="eyebrow">SYLLABUS</p><h3>Course policies, at a glance</h3><p className="import-description">Attendance rules, grading weights, dropped work, exam counts, and due dates.</p><label className="upload-zone"><input type="file" accept=".pdf,.doc,.docx,.txt,application/pdf" onChange={chooseSyllabus} /><span className="upload-symbol" aria-hidden="true">↑</span><strong>{syllabusName || 'Choose a syllabus file'}</strong><small>PDF, Word, or text file · stays in this browser</small></label><div className="extraction-status"><span className="status-dot" /> AI extraction not connected</div><div className="snapshot-list">{syllabusSnapshot.map((item) => <div key={item.label}><span>{item.label}</span><strong>{item.value}</strong></div>)}</div><p className="snapshot-caption">Example summary layout only. These values are sample data, not extracted from your upload.</p></section>
            <section className="academic-panel import-panel"><span className="import-number">02</span><p className="eyebrow">CLASS SCHEDULE</p><h3>Import your semester timetable</h3><p className="import-description">Upload a schedule screenshot or PDF. Review every class meeting before it is added to your personal timetable.</p><label className="upload-zone schedule-upload"><input type="file" accept=".pdf,application/pdf,image/jpeg,image/png,image/webp" onChange={chooseSchedule} /><span className="upload-symbol" aria-hidden="true">↑</span><strong>{scheduleName || 'Choose a schedule screenshot or PDF'}</strong><small>PDF up to 12 MB · JPG, PNG, or WebP up to 7.5 MB</small></label><p className="schedule-privacy-note">The file is sent to the configured AI provider for extraction. It is not retained by this app.</p><button className="small-action analyze-schedule-button" type="button" onClick={analyzeSchedule} disabled={!scheduleFile || isAnalyzingSchedule}>{isAnalyzingSchedule ? 'Analyzing schedule…' : 'Analyze schedule'}</button></section>
          </div>
          {reviewClasses.length > 0 && <section className="academic-panel schedule-review-panel"><div className="academic-panel-heading"><div><p className="eyebrow">REVIEW BEFORE ADDING</p><h2>{reviewClasses.length} class meeting{reviewClasses.length === 1 ? '' : 's'} found</h2></div><span className="source-note">CHECK DETAILS AGAINST YOUR ORIGINAL</span></div>{reviewClasses.map((meeting) => <article className="review-meeting" key={meeting.id}><div className="review-meeting-heading"><strong>{meeting.courseCode || 'New class'}</strong><span>{meeting.meetingType}</span></div><div className="review-fields"><label>Course code<input value={meeting.courseCode} onChange={(event) => updateReviewClass(meeting.id, 'courseCode', event.target.value)} required /></label><label>Course name<input value={meeting.courseName} onChange={(event) => updateReviewClass(meeting.id, 'courseName', event.target.value)} required /></label><label>Section<input value={meeting.section} placeholder="Enter section" onChange={(event) => updateReviewClass(meeting.id, 'section', event.target.value)} required /></label><label className={!meeting.professor.trim() ? 'missing-professor' : ''}>Professor{!meeting.professor.trim() && <span className="field-required-note">Not found in schedule · enter manually</span>}<input value={meeting.professor} placeholder="Professor name" onChange={(event) => updateReviewClass(meeting.id, 'professor', event.target.value)} required /></label><label>Meeting type<select value={meeting.meetingType} onChange={(event) => updateReviewClass(meeting.id, 'meetingType', event.target.value)}><option value="lecture">Lecture</option><option value="lab">Lab</option><option value="discussion">Discussion</option><option value="recitation">Recitation</option><option value="other">Other</option></select></label><label>Start time<input value={meeting.startTime} placeholder="9:30 AM" onChange={(event) => updateReviewClass(meeting.id, 'startTime', event.target.value)} required /></label><label>End time<input value={meeting.endTime} placeholder="10:45 AM" onChange={(event) => updateReviewClass(meeting.id, 'endTime', event.target.value)} required /></label><label>Location<input value={meeting.location} placeholder="Building / room" onChange={(event) => updateReviewClass(meeting.id, 'location', event.target.value)} /></label></div><fieldset className="review-days"><legend>Meets on <span>(select all that apply)</span></legend><div>{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => <button key={day} type="button" className={meeting.days.includes(day) ? 'day-chip is-selected' : 'day-chip'} aria-pressed={meeting.days.includes(day)} onClick={() => toggleReviewDay(meeting.id, day)}>{day}</button>)}</div></fieldset></article>)}<div className="review-actions"><span>{isReviewComplete() ? 'All required details are ready.' : 'Complete course, section, professor, days, and times for every meeting.'}</span><button className="small-action add-task-submit" type="button" onClick={addReviewedClasses} disabled={!isReviewComplete()}>Add classes to my schedule <span aria-hidden="true">→</span></button></div></section>}
          {scheduledClasses.length > 0 && <section className="academic-panel saved-schedule-panel"><div className="academic-panel-heading"><div><p className="eyebrow">APPROVED CLASS MEETINGS</p><h2>My weekly schedule</h2></div><span className="source-note">{scheduledClasses.length} ADDED</span></div>{scheduledClasses.map((meeting) => <article className="saved-meeting-row" key={meeting.id}><span className="class-days">{meeting.days.join(' · ')}</span><span className="class-info"><strong>{meeting.courseCode} · {meeting.courseName}</strong><small>Section {meeting.section} · {meeting.meetingType} · Prof. {meeting.professor}</small></span><span className="class-time">{meeting.startTime}–{meeting.endTime}</span><button className="remove-meeting" type="button" onClick={() => onRemoveClass(meeting.id)} aria-label={`Remove ${meeting.courseCode} section ${meeting.section}`} title="Remove class">×</button></article>)}</section>}
          {importNotice && <p className="import-notice" role="status">{importNotice}</p>}
          <div className="integration-note"><strong>Review extracted data before adding</strong><span>AI extraction can misread schedule details. Confirm section, weekdays, time, location, and professor against the original. Class meetings stay in this browser and appear on the Chapter calendar.</span></div>
        </div>
      )}
    </section>
  )
}
