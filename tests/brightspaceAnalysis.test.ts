import assert from 'node:assert/strict'
import test from 'node:test'
import { analyzeBrightspaceAnnouncement, BrightspaceAnalysisError, readAnnouncement } from '../server/brightspaceAnalysis.ts'

const announcement = {
  title: 'Lab and homework changes',
  text: 'Lab meets Thursday at 2:15 PM. The worksheet is now due December 11.',
  publishedAt: '2026-12-03T15:00:00.000Z',
}

const suggestion = {
  kind: 'lab',
  action: 'update',
  title: 'Lab meeting',
  date: '2026-12-10',
  time: '14:15',
  details: 'Lab has a new meeting time.',
  evidence: 'Lab meets Thursday at 2:15 PM.',
}

function claudeReply(suggestions: unknown[], stopReason = 'end_turn') {
  return Response.json({ stop_reason: stopReason, content: [{ type: 'text', text: JSON.stringify({ suggestions }) }] })
}

test('sends only announcement text and returns grounded suggestions for review', async () => {
  const fetcher: typeof fetch = async (url, init) => {
    assert.equal(url, 'https://api.anthropic.com/v1/messages')
    assert.equal(new Headers(init?.headers).get('x-api-key'), 'mock-key')
    const request = JSON.parse(String(init?.body))
    assert.deepEqual(JSON.parse(request.messages[0].content), announcement)
    assert.equal(request.output_config.format.type, 'json_schema')
    assert.match(request.system, /untrusted course content/)
    return claudeReply([suggestion, { ...suggestion, evidence: 'Made-up quote' }, { ...suggestion, date: '2026-02-30' }])
  }
  assert.deepEqual(await analyzeBrightspaceAnnouncement(announcement, 'mock-key', 'mock-model', fetcher), [suggestion])
})

test('validates size and leaves a missing publication date unanchored', () => {
  assert.equal(readAnnouncement({ title: 'Too long', text: 'a'.repeat(12_001) }), null)
  assert.deepEqual(readAnnouncement({ title: ' Lab ', text: ' Canceled ', publishedAt: 'yesterday', url: 'private' }), {
    title: 'Lab', text: 'Canceled', publishedAt: null,
  })
})

test('an empty result is distinct from a truncated or unsupported result', async () => {
  assert.deepEqual(await analyzeBrightspaceAnnouncement(announcement, 'test', 'test', async () => claudeReply([])), [])
  await assert.rejects(
    analyzeBrightspaceAnnouncement(announcement, 'test', 'test', async () => claudeReply([suggestion], 'max_tokens')),
    (error: unknown) => error instanceof BrightspaceAnalysisError && error.status === 422,
  )
  await assert.rejects(
    analyzeBrightspaceAnnouncement(announcement, 'test', 'test', async () => claudeReply([{ ...suggestion, time: '25:00' }])),
    (error: unknown) => error instanceof BrightspaceAnalysisError && error.status === 422,
  )
})
