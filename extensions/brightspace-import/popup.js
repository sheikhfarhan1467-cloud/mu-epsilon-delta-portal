import { coursePage } from './collector.js'

const collectButton = document.querySelector('#collect')
const autoButton = document.querySelector('#auto')
const status = document.querySelector('#status')
const permission = { origins: ['https://brightspace.binghamton.edu/*'] }
const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
let enabled = (await chrome.storage.local.get('autoScan')).autoScan === true &&
  await chrome.permissions.contains(permission)

function showMode() {
  autoButton.textContent = enabled ? 'Turn off automatic scan' : 'Enable automatic scan'
}
showMode()
collectButton.disabled = !coursePage(tab?.url)

autoButton.addEventListener('click', async () => {
  if (!enabled && !(await chrome.permissions.request(permission))) return
  enabled = !enabled
  await chrome.storage.local.set({ autoScan: enabled })
  if (!enabled) {
    await chrome.permissions.remove(permission)
    await chrome.storage.session.set({ scanStatus: 'Automatic scanning is off.' })
    await chrome.action.setBadgeText({ text: '' })
  }
  showMode()
  status.textContent = enabled
    ? 'Open the main Brightspace homepage to scan the courses shown there.'
    : 'Automatic scanning is off.'
  if (enabled && /^https:\/\/brightspace\.binghamton\.edu\/d2l\/home\/?(?:\?|#|$)/.test(tab?.url ?? '')) {
    await chrome.runtime.sendMessage({ type: 'med:auto', tabId: tab.id })
  }
})

collectButton.addEventListener('click', async () => {
  collectButton.disabled = true
  status.textContent = 'Reading grades and assignments…'
  try {
    const result = await chrome.runtime.sendMessage({ type: 'med:collect', tabId: tab.id })
    status.textContent = result.error ?? (result.count ? 'Review opened in the portal.' : result.notes?.join(' ') || 'No usable rows found.')
  } catch {
    status.textContent = 'The scan could not start. Reopen the course and try again.'
  } finally {
    collectButton.disabled = false
  }
})

document.querySelector('#queued').addEventListener('click', async () => {
  const result = await chrome.runtime.sendMessage({ type: 'med:open-queued-review' })
  status.textContent = result?.error ?? 'Review opened in the portal.'
})

const scanStatus = document.querySelector('#scan-status')
const queuedButton = document.querySelector('#queued')
function showScanState(state) {
  const count = state.medPortalBrightspaceBatch?.length ?? 0
  scanStatus.textContent = state.scanStatus ?? (enabled ? 'Ready. Open the Brightspace homepage to scan.' : 'Automatic scanning is off.')
  queuedButton.disabled = !count
  queuedButton.textContent = count ? `Review scanned course (${count} left)` : 'Review scanned course'
}
async function refreshScanState() {
  showScanState(await chrome.storage.session.get(['scanStatus', 'medPortalBrightspaceBatch']))
}
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'session' && (changes.scanStatus || changes.medPortalBrightspaceBatch)) void refreshScanState()
})
await refreshScanState()
