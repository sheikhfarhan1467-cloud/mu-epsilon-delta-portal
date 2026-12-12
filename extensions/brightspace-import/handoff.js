// Session storage is private to this extension's trusted contexts.
export const pendingImportKey = 'medPortalPendingBrightspaceImport'

export function isPortalOrigin(origin) {
  return /^http:\/\/(localhost|127\.0\.0\.1):517[34]$/.test(origin)
}

export function nonceFromHash(hash) {
  return /^#brightspace-import=([a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12})$/.exec(hash)?.[1] ?? null
}

export async function openPortalReview(payload, portalOrigin = 'http://localhost:5173') {
  if (!isPortalOrigin(portalOrigin)) throw new Error('Open the local portal on port 5173 or 5174.')
  if (!payload?.grades?.length && !payload?.assignments?.length) {
    throw new Error('Collect a grade or assignment before opening the portal.')
  }

  const nonce = crypto.randomUUID()
  const pending = { nonce, origin: portalOrigin, expiresAt: Date.now() + 10 * 60_000, payload }
  await chrome.storage.session.set({ [pendingImportKey]: pending })
  try {
    const url = portalOrigin + '/#brightspace-import=' + nonce
    return await chrome.tabs.create({ url })
  } catch {
    const current = (await chrome.storage.session.get(pendingImportKey))[pendingImportKey]
    if (current?.nonce === nonce) await chrome.storage.session.remove(pendingImportKey)
    throw new Error('The portal review tab could not be opened. Try again.')
  }
}
