export const brightspaceOrigin = 'https://brightspace.binghamton.edu'

export const viewPaths = Object.freeze({
  grades: '/d2l/lms/grades/my_grades/main.d2l',
  assignments: '/d2l/lms/dropbox/user/folders_list.d2l',
})

export function coursePage(rawUrl) {
  let url
  try {
    url = new URL(rawUrl)
  } catch {
    return null
  }

  if (url.origin !== brightspaceOrigin || url.username || url.password) return null
  const pathname = url.pathname.toLowerCase()
  const homeCourse = /^\/d2l\/home\/([1-9]\d{0,19})\/?$/.exec(pathname)?.[1]
  const view = Object.keys(viewPaths).find((name) => viewPaths[name] === pathname)
  const courseParams = url.searchParams.getAll('ou')

  if (homeCourse && (!courseParams.length || (courseParams.length === 1 && courseParams[0] === homeCourse))) {
    return { courseId: homeCourse, view: 'home' }
  }
  if (view && courseParams.length === 1 && /^[1-9]\d{0,19}$/.test(courseParams[0])) {
    return { courseId: courseParams[0], view }
  }
  return null
}

// This function is serialized by chrome.scripting, so its dependencies are local.
export function readCourseNavigation(origin, courseId, viewPaths) {
  if (location.origin !== origin) return { courseName: null, courseCode: null, views: {} }
  const links = []
  const roots = [document]
  // Brightspace can render course navigation in web components.
  for (const root of roots) {
    for (const item of root.querySelectorAll('*')) {
      if (item.shadowRoot) roots.push(item.shadowRoot)
      if (item.matches('a[href], d2l-navigation-link[href], d2l-menu-item-link[href]')) links.push(item)
    }
  }

  const views = {}
  const cleanLabel = (value) => value.replace(/(?:https?:\/\/|www\.)\S+|\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '').replace(/\s+/g, ' ').trim()
  let courseName = null
  let courseCode = null
  for (const link of links) {
    let url
    try {
      url = new URL(link.getAttribute('href'), location.href)
    } catch {
      continue
    }
    if (url.origin !== origin || url.username || url.password) continue

    if (url.pathname.replace(/\/$/, '') === '/d2l/home/' + courseId) {
      const label = cleanLabel(link.textContent || link.getAttribute('text') || '')
      if (!courseName && label && !/^(?:course )?home$/i.test(label)) {
        courseName = label.slice(0, 160)
        courseCode = /\b([A-Z]{2,6})[ -]?(\d{3}[A-Z]?)\b/.exec(label)?.slice(1).join(' ') ?? null
      }
    }

    const params = url.searchParams.getAll('ou')
    if (params.length !== 1 || params[0] !== courseId) continue
    for (const [view, path] of Object.entries(viewPaths)) {
      if (url.pathname.toLowerCase() === path) {
        // Rebuild documented course routes without redirect, session, or tracking parameters.
        views[view] = new URL(path + '?ou=' + courseId, origin).href
      }
    }
  }
  return { courseName, courseCode, views }
}

// Only read rendered rows with explicit column labels. Never read feedback, student
// details, navigation tokens, forms, or arbitrary page text.
export function readRenderedView(origin, pathname, courseId, view, html) {
  const current = new URL(html === undefined ? location.href : pathname + '?ou=' + courseId, origin)
  const template = html === undefined ? null : document.createElement('template')
  if (template) template.innerHTML = html
  const root = template?.content ?? document
  if (current.origin !== origin || current.pathname.toLowerCase() !== pathname ||
      current.searchParams.getAll('ou').length !== 1 || current.searchParams.get('ou') !== courseId) {
    return { recognized: false, rows: [], skipped: 0 }
  }

  const norm = (value) => value.replace(/\s+/g, ' ').trim()
  const cleanLabel = (value) => norm(value.replace(/(?:https?:\/\/|www\.)\S+|\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, ''))
  const isVisible = (element) => !element.closest('[hidden], [aria-hidden="true"], script, style, template') &&
    (template
      ? !element.closest('[style*="display: none"], [style*="display:none"], [style*="visibility: hidden"], [style*="visibility:hidden"]')
      : element.getClientRects().length > 0 && getComputedStyle(element).visibility === 'visible')
  const renderedText = (element) => {
    if (!element || !isVisible(element)) return ''
    return norm(element.innerText ?? element.textContent ?? '')
  }
  const number = (value) => {
    const cleaned = value.trim()
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(cleaned)) return null
    const parsed = Number(cleaned.replaceAll(',', ''))
    return Number.isFinite(parsed) && parsed <= 1_000_000 ? parsed : null
  }
  const titleKey = (title) => norm(title).toLowerCase()
  const names = new Set()
  const rows = []
  let recognized = false
  let skipped = 0
  let gradeCategory = null
  const pointsColumn = /^(?:points|score)$/i
  const expectedName = view === 'grades'
    ? /^(?:grade item|item|name)$/i
    : /^(?:assignments?|assignment name|name|folder(?: name)?)$/i
  const dueColumn = /^(?:due(?: date)?|deadline)$/i
  const field = (cells, index) => index < 0 ? null : cells[index]
  const tables = [...root.querySelectorAll('table')].filter(isVisible)
  for (const table of tables) {
    const header = table.tHead?.rows[0] ?? table.rows[0]
    if (!header) continue
    const labels = [...header.cells].map((cell) => renderedText(cell))
    const titleIndex = labels.findIndex((label) => expectedName.test(label))
    const scoreIndex = labels.findIndex((label) => pointsColumn.test(label))
    const dueIndex = labels.findIndex((label) => dueColumn.test(label))
    const maxIndex = labels.findIndex((label) => /^(?:max(?:imum)?|total) points$/i.test(label))
    if (titleIndex < 0 || (view === 'grades' && scoreIndex < 0)) continue
    recognized = true
    gradeCategory = null

    for (const row of table.rows) {
      if (rows.length >= 150) break
      if (row === header || row.closest('thead') || !isVisible(row)) continue
      const cells = [...row.cells]
      const titleCell = field(cells, titleIndex)
      if (!titleCell) continue
      const category = cleanLabel(row.getAttribute('data-grade-category') ?? '')
      if (view === 'grades' && category) gradeCategory = category.slice(0, 120)
      if (view === 'grades' && row.getAttribute('data-grade-row-type') === 'category') continue
      if (cells.length < labels.length || titleCell.colSpan !== 1) continue

      // An assignment row often puts the schedule and attachments in the same
      // cell. Read its actual title link when present.
      const assignmentLink = view === 'assignments' ? [...titleCell.querySelectorAll('a[href]')].find((link) => {
        const url = new URL(link.getAttribute('href'), current)
        return isVisible(link) && url.origin === origin &&
          url.pathname.toLowerCase() === '/d2l/lms/dropbox/user/folder_submit_files.d2l' &&
          url.searchParams.get('ou') === courseId && /^\d+$/.test(url.searchParams.get('db') ?? '')
      }) : null
      let title = renderedText(assignmentLink ?? titleCell)
      if (view === 'assignments' && !assignmentLink) {
        title = norm((titleCell.innerText ?? '').split('\n')[0])
      }
      title = cleanLabel(title)
      if (!title || title.length > 160 ||
          /^(?:final(?: (?:calculated|adjusted))? grade|(?:calculated|adjusted) final grade|overall grade|course total|total)$/i.test(title)) continue

      const points = renderedText(field(cells, scoreIndex))
      const pair = /^([\d,.]+)\s*\/\s*([\d,.]+)$/.exec(points)
      const score = pair ? number(pair[1]) : null
      const possible = pair ? number(pair[2]) : null

      const numericId = view === 'grades'
        ? row.getAttribute('data-grade-object-id') ?? row.getAttribute('data-grade-item-id')
        : assignmentLink && new URL(assignmentLink.getAttribute('href'), current).searchParams.get('db')
      const id = numericId && /^\d{1,20}$/.test(numericId) ? 'item-' + numericId : 'title-' + titleKey(title)
      if (names.has(id)) {
        skipped++
        continue
      }

      if (view === 'grades') {
        if (score === null || possible === null || possible <= 0) {
          skipped++
          continue
        }
        rows.push({ id, title, score, possible, category: gradeCategory })
      } else {
        const dueCell = field(cells, dueIndex)
        const dueText = renderedText(dueCell)
        const inRowDue = [...row.querySelectorAll('div, span, p, time')].filter(isVisible)
          .map(renderedText)
          .find((text) => /^due (?:on|date:)\s+/i.test(text) && text.length <= 100)
        const dueDateText = cleanLabel(dueText || inRowDue || '').slice(0, 160) || null
        const maxPoints = number(renderedText(field(cells, maxIndex)))
        const pointsPossible = maxPoints ?? possible
        rows.push({ id, title, dueDateText, possible: pointsPossible && pointsPossible > 0 ? pointsPossible : null })
      }
      names.add(id)
    }
    break
  }
  return { recognized, rows, skipped }
}

const pause = (duration) => new Promise((resolve) => setTimeout(resolve, duration))

async function execute(tabId, func, args) {
  const [entry] = await chrome.scripting.executeScript({ target: { tabId }, func, args })
  return entry?.result
}

async function navigate(tabId, url, courseId, view) {
  await chrome.tabs.update(tabId, { url })
  const deadline = Date.now() + 12_000
  while (Date.now() < deadline) {
    const tab = await chrome.tabs.get(tabId)
    if (tab.status === 'complete' && !tab.pendingUrl) {
      const page = coursePage(tab.url)
      if (page?.courseId === courseId && page.view === view) return
      if (tab.url && !tab.url.startsWith(brightspaceOrigin + '/')) break
    }
    await pause(150)
  }
  throw new Error('Brightspace did not open the requested page. Sign in and reopen this course before trying again.')
}

export async function collectCourse(tab) {
  const page = coursePage(tab?.url)
  if (!tab?.id || !page) {
    throw new Error('Sign in at Binghamton Brightspace, then open a course home, Grades, or Assignments page before using this extension.')
  }

  const navigation = await execute(tab.id, readCourseNavigation, [brightspaceOrigin, page.courseId, viewPaths])
  if (!navigation) throw new Error('The course is unavailable. Reopen the Brightspace tab and try again.')
  const payload = { courseId: page.courseId, courseName: navigation.courseName, courseCode: navigation.courseCode, grades: [], assignments: [] }
  const notes = []
  const views = page.view === 'assignments' ? ['assignments', 'grades'] : ['grades', 'assignments']
  for (const view of views) {
    try {
      if (view !== page.view) {
        const url = navigation.views[view] ?? new URL(viewPaths[view] + '?ou=' + page.courseId, brightspaceOrigin).href
        await navigate(tab.id, url, page.courseId, view)
      }
      let result
      for (let attempt = 0; attempt < 3; attempt++) {
        result = await execute(tab.id, readRenderedView, [brightspaceOrigin, viewPaths[view], page.courseId, view])
        if (result?.recognized) break
        await pause(250)
      }
      if (result?.recognized) {
        payload[view] = result.rows
        if (result.skipped) notes.push('Some ' + view + ' rows were skipped because they were duplicates or did not have usable point values.')
      } else {
        notes.push('The ' + view + ' table layout was not recognized on this course page.')
      }
    } catch {
      notes.push('Could not read ' + view + '. Check that this course is still open and signed in.')
    }
  }
  return { payload, notes }
}

export function visibleCourseIds(origin) {
  if (location.origin !== origin || location.pathname.replace(/\/$/, '') !== '/d2l/home') return []
  const ids = new Set()
  const roots = [document]
  for (const root of roots) {
    for (const element of root.querySelectorAll('*')) {
      if (element.shadowRoot) roots.push(element.shadowRoot)
      const href = element.getAttribute('href')
      if (!href || !element.getClientRects().length || getComputedStyle(element).visibility !== 'visible') continue
      try {
        const url = new URL(href, location.href)
        const id = /^\/d2l\/home\/([1-9]\d{0,19})\/?$/.exec(url.pathname)?.[1]
        if (id && url.origin === origin) ids.add(id)
      } catch {
        // Ignore links the browser cannot resolve.
      }
    }
  }
  return [...ids]
}

export async function collectVisibleCourses(tabId, shouldContinue, onProgress) {
  let ids = []
  for (let attempt = 0; attempt < 10 && !ids.length; attempt++) {
    ids = await execute(tabId, visibleCourseIds, [brightspaceOrigin]) ?? []
    if (!ids.length) await pause(500)
  }
  const imports = []
  if (!ids.length) return imports
  if (!(await chrome.offscreen.hasDocument())) {
    await chrome.offscreen.createDocument({
      url: 'background-reader.html',
      reasons: ['DOM_PARSER'],
      justification: 'Read assignment and grade tables without opening a browser tab.',
    })
  }
  try {
    for (const [index, courseId] of ids.entries()) {
      if (!(await shouldContinue())) break
      await onProgress(index + 1, ids.length)
      const result = await chrome.runtime.sendMessage({ type: 'med:background-read', courseId })
      if (result?.signedOut) throw new Error('Your Brightspace session ended. Sign in again to scan.')
      if (result?.payload) imports.push(result.payload)
    }
  } finally {
    await chrome.offscreen.closeDocument().catch(() => {})
  }
  return imports
}
