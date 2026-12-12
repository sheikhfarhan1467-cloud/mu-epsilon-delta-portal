import { useEffect, useState } from 'react'
import { importNonce, readCollectedCourse, type BrightspaceCourseImport } from './brightspaceImportTypes'

export function useBrightspaceImport() {
  const [nonce, setNonce] = useState(() => importNonce(window.location.hash))
  const [payload, setPayload] = useState<BrightspaceCourseImport | null>(null)
  const [error, setError] = useState('')
  const pending = Boolean(nonce && !payload && !error)

  useEffect(() => {
    if (!nonce) return

    const origin = window.location.origin
    const timeout = window.setTimeout(() => {
      setError('The extension didn’t respond. Check that it’s enabled, then open the review again from Brightspace.')
    }, 4000)
    function receive(event: MessageEvent) {
      if (event.origin !== origin || event.source !== window || event.data?.nonce !== nonce ||
        event.data?.type !== 'med:brightspace-import:response') return

      window.clearTimeout(timeout)
      const result = readCollectedCourse(event.data.result?.payload)
      if (result) {
        setError('')
        setPayload(result)
      } else {
        const message = event.data.result?.error
        setError(typeof message === 'string' ? message : 'The extension returned an unreadable course import.')
      }
    }
    window.addEventListener('message', receive)
    window.postMessage({ type: 'med:brightspace-import:request', nonce }, origin)
    return () => {
      window.clearTimeout(timeout)
      window.removeEventListener('message', receive)
    }
  }, [nonce])

  function dismiss() {
    if (!nonce) return
    const origin = window.location.origin
    const hash = '#brightspace-import=' + nonce
    function clearLocation() {
      window.removeEventListener('message', discarded)
      if (window.location.hash === hash) history.replaceState(null, '', window.location.pathname + window.location.search)
    }
    function discarded(event: MessageEvent) {
      if (event.origin === origin && event.source === window && event.data?.nonce === nonce &&
        event.data?.type === 'med:brightspace-import:discarded') {
        window.clearTimeout(timeout)
        clearLocation()
      }
    }
    const timeout = window.setTimeout(clearLocation, 1000)
    window.addEventListener('message', discarded)
    window.postMessage({ type: 'med:brightspace-import:discard', nonce }, origin)
    setNonce(null)
    setPayload(null)
    setError('')
  }

  return { pending, payload, error, dismiss }
}
