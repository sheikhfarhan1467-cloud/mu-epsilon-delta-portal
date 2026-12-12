export const brightspaceOrigin = 'https://brightspace.binghamton.edu'
const maxFeedBytes = 1024 * 1024
const feedTimeoutMs = 12_000

export class BrightspaceFeedError extends Error {
  constructor(readonly status: number, message: string) {
    super(message)
    this.name = 'BrightspaceFeedError'
  }
}

export function isBrightspaceUrl(url: URL) {
  return url.protocol === 'https:' && url.origin === brightspaceOrigin && !url.username && !url.password
}

async function readFeedBody(response: Response, label: string) {
  const sizeError = () => new BrightspaceFeedError(422, `The Brightspace ${label} feed is too large to read.`)
  if (Number(response.headers.get('content-length')) > maxFeedBytes) {
    void response.body?.cancel().catch(() => {})
    throw sizeError()
  }
  if (!response.body) throw new BrightspaceFeedError(422, `Brightspace returned an empty ${label} feed response.`)
  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  const chunks: string[] = []
  let bytes = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > maxFeedBytes) throw sizeError()
      chunks.push(decoder.decode(value, { stream: true }))
    }
    chunks.push(decoder.decode())
    return chunks.join('')
  } catch (error) {
    void reader.cancel().catch(() => {})
    throw error
  } finally {
    reader.releaseLock()
  }
}

export async function fetchBrightspaceDocument(
  url: URL,
  { accept, label }: { accept: string; label: string },
  fetcher: typeof fetch = fetch,
): Promise<string> {
  if (!isBrightspaceUrl(url)) throw new BrightspaceFeedError(400, 'Use a Binghamton Brightspace feed URL.')
  try {
    const response = await fetcher(url, {
      redirect: 'manual',
      credentials: 'omit',
      headers: { Accept: accept },
      signal: AbortSignal.timeout(feedTimeoutMs),
    })
    const needsSignIn = (response.status >= 300 && response.status < 400) || response.status === 401 || response.status === 403
    const returnedHtml = response.headers.get('content-type')?.toLowerCase().startsWith('text/html')
    if (needsSignIn || !response.ok || returnedHtml) {
      void response.body?.cancel().catch(() => {})
      if (needsSignIn || returnedHtml) {
        throw new BrightspaceFeedError(422, `The Brightspace ${label} feed couldn’t be read without signing in. Check the subscription link from Brightspace.`)
      }
      throw new BrightspaceFeedError(502, `Brightspace couldn’t provide this ${label} feed right now. Check the subscription link or try again later.`)
    }
    return await readFeedBody(response, label)
  } catch (error) {
    if (error instanceof BrightspaceFeedError) throw error
    // Keep subscription URLs out of response messages and logs.
    throw new BrightspaceFeedError(502, `The Brightspace ${label} feed couldn’t be reached. Try again in a moment.`)
  }
}
