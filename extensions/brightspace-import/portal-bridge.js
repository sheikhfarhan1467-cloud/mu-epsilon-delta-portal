(() => {
  const { origin, pathname, search } = window.location
  if (!/^http:\/\/(localhost|127\.0\.0\.1):517[34]$/.test(origin) || pathname !== '/' || search) return
  if (!/^#brightspace-import=([a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12})$/.test(window.location.hash)) return

  window.addEventListener('message', async event => {
    if (event.source !== window || event.origin !== origin) return
    const { type, nonce } = event.data ?? {}
    if (typeof nonce !== 'string' || window.location.hash !== '#brightspace-import=' + nonce) return
    const discard = type === 'med:brightspace-import:discard'
    if (!discard && type !== 'med:brightspace-import:request') return

    let result
    try {
      result = await chrome.runtime.sendMessage({ type: discard ? 'med:extension:discard' : 'med:extension:read', nonce })
    } catch {
      result = { error: 'The extension was reloaded. Collect your course again.' }
    }
    window.postMessage({
      type: discard ? 'med:brightspace-import:discarded' : 'med:brightspace-import:response',
      nonce,
      result,
    }, origin)
  })
})()
