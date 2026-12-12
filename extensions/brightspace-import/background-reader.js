import { brightspaceOrigin, readRenderedView, viewPaths } from './collector.js'

async function readCourse(courseId) {
  const payload = { courseId, courseName: null, courseCode: null, grades: [], assignments: [] }
  for (const [view, pathname] of Object.entries(viewPaths)) {
    const response = await fetch(brightspaceOrigin + pathname + '?ou=' + courseId, {
      credentials: 'include',
      redirect: 'manual',
      cache: 'no-store',
      signal: AbortSignal.timeout(12_000),
    })
    if (response.type === 'opaqueredirect' || response.status === 401) return { signedOut: true }
    if (!response.ok) continue
    const reader = response.body?.getReader()
    if (!reader) continue
    const decoder = new TextDecoder()
    let html = ''
    let size = 0
    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        size += value.byteLength
        if (size > 2_000_000) {
          await reader.cancel()
          break
        }
        html += decoder.decode(value, { stream: true })
      }
    } finally {
      reader.releaseLock()
    }
    if (size > 2_000_000) continue
    const parsed = readRenderedView(brightspaceOrigin, pathname, courseId, view, html + decoder.decode())
    if (parsed.recognized) payload[view] = parsed.rows
  }
  return { payload: payload.grades.length || payload.assignments.length ? payload : null }
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.tab || sender.id !== chrome.runtime.id || message?.type !== 'med:background-read' ||
      typeof message.courseId !== 'string' || !/^[1-9]\d{0,19}$/.test(message.courseId)) return
  readCourse(message.courseId).then(reply, () => reply({ payload: null }))
  return true
})
