import { collectCourse, collectVisibleCourses } from './collector.js'
import { isPortalOrigin, nonceFromHash, openPortalReview, pendingImportKey } from './handoff.js'

function isReviewTab(sender, nonce) {
  if (!sender.tab || sender.frameId !== 0 || !sender.url) return false
  try {
    const url = new URL(sender.url)
    return isPortalOrigin(url.origin) && url.pathname === '/' && !url.search && nonceFromHash(url.hash) === nonce
  } catch {
    return false
  }
}

async function readImport(message, sender) {
  if (typeof message.nonce !== 'string' || !isReviewTab(sender, message.nonce)) {
    return { error: 'Open the review from the extension.' }
  }
  const record = (await chrome.storage.session.get(pendingImportKey))[pendingImportKey]
  if (!record || record.nonce !== message.nonce || record.origin !== new URL(sender.url).origin) {
    return { error: 'This import is no longer available. Collect it again from Brightspace.' }
  }
  if (message.type === 'med:extension:discard' || record.expiresAt <= Date.now()) {
    await chrome.storage.session.remove(pendingImportKey)
    if (message.type === 'med:extension:discard') {
      const batch = (await chrome.storage.session.get(batchKey))[batchKey]
      await updateBadge(batch?.length ?? 0)
    }
    return message.type === 'med:extension:discard'
      ? { discarded: true }
      : { error: 'This review expired. Collect it again from Brightspace.' }
  }
  return { payload: record.payload }
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message?.type !== 'med:extension:read' && message?.type !== 'med:extension:discard') return
  readImport(message, sender).then(reply, () => reply({ error: 'The extension couldn’t open this import. Collect it again.' }))
  return true
})

let scanning = false
const batchKey = 'medPortalBrightspaceBatch'
const home = 'https://brightspace.binghamton.edu/d2l/home'
const hostGrant = { origins: ['https://brightspace.binghamton.edu/*'] }

async function autoEnabled() {
  return (await chrome.storage.local.get('autoScan')).autoScan === true &&
    await chrome.permissions.contains(hostGrant)
}

async function updateBadge(count) {
  await chrome.action.setBadgeText({ text: count ? String(count) : '' })
}

async function openBatch(imports) {
  const [first, ...remaining] = imports
  if (!first) return
  await chrome.storage.session.set({ [batchKey]: remaining })
  await openPortalReview(first)
  await updateBadge(remaining.length)
}

async function autoScan(tabId) {
  if (scanning) return
  scanning = true
  try {
    if (!(await autoEnabled())) return
    const previous = (await chrome.storage.session.get(pendingImportKey))[pendingImportKey]
    const queued = (await chrome.storage.session.get(batchKey))[batchKey]
    if (previous?.expiresAt > Date.now() || queued?.length) return
    await chrome.action.setBadgeText({ text: '…' })
    await chrome.storage.session.set({ scanStatus: 'Looking for courses on the Brightspace homepage…' })
    const imports = await collectVisibleCourses(tabId, autoEnabled, (current, total) =>
      chrome.storage.session.set({ scanStatus: `Scanning course ${current} of ${total}…` }))
    if (!(await autoEnabled())) {
      await updateBadge(0)
      await chrome.storage.session.set({ scanStatus: 'Automatic scanning is off.' })
      return
    }
    await chrome.storage.session.set({
      [batchKey]: imports,
      scanStatus: imports.length
        ? `Scan finished. ${imports.length} ${imports.length === 1 ? 'course is' : 'courses are'} ready to review.`
        : 'Scan finished. No grades or assignments were available to import.',
    })
    await updateBadge(imports.length)
  } catch (error) {
    await chrome.action.setBadgeText({ text: '!' })
    const message = error?.message === 'Your Brightspace session ended. Sign in again to scan.'
      ? error.message : 'Scan stopped. Reload the signed-in Brightspace homepage to try again.'
    await chrome.storage.session.set({ scanStatus: message })
  } finally {
    scanning = false
  }
}

chrome.tabs.onUpdated.addListener((tabId, change, tab) => {
  if (change.status !== 'complete' || !tab.url) return
  const url = new URL(tab.url)
  if (url.origin + url.pathname.replace(/\/$/, '') === home) void autoScan(tabId)
})

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.url !== chrome.runtime.getURL('popup.html')) return
  if (message?.type === 'med:open-queued-review') {
    chrome.storage.session.get(batchKey).then(async stored => {
      const queued = stored[batchKey]
      const pending = (await chrome.storage.session.get(pendingImportKey))[pendingImportKey]
      if (pending?.expiresAt > Date.now()) return { error: 'Finish the open course review before opening the next one.' }
      if (!queued?.length) return { error: 'No scanned courses are ready to review.' }
      await openBatch(queued)
      return { opened: true }
    }).then(reply, () => reply({ error: 'Could not open the portal review.' }))
    return true
  }
  if (message?.type !== 'med:collect' && message?.type !== 'med:auto') return
  if (message.type === 'med:auto') {
    void autoScan(message.tabId)
    reply({ started: true })
    return
  }
  if (scanning) {
    reply({ error: 'A Brightspace scan is already running.' })
    return
  }
  scanning = true
  chrome.tabs.get(message.tabId).then(collectCourse).then(async ({ payload, notes }) => {
    if (payload.grades.length || payload.assignments.length) await openBatch([payload])
    reply({ count: payload.grades.length + payload.assignments.length, notes })
  }).catch(error => reply({ error: error.message })).finally(() => { scanning = false })
  return true
})
