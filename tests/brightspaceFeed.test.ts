import assert from 'node:assert/strict'
import test from 'node:test'
import { fetchBrightspaceFeed } from '../server/brightspaceFeed.ts'
import { BrightspaceFeedError } from '../server/brightspaceFetch.ts'

const feedUrl = 'https://brightspace.binghamton.edu/d2l/le/news/rss/12345/course?ou=12345&token=sample-subscription-secret'
const rss = (items: string) => `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/">
  <channel><title>Test course</title>${items}</channel>
</rss>`
const fixture = (description = '<p>The lab <strong>moves</strong> to Thursday.</p>') => rss(`
  <item>
    <title>Schedule &amp; practice</title>
    <link>https://brightspace.binghamton.edu/d2l/le/news/12345/678/view?ou=12345&amp;token=sample-subscription-secret</link>
    <guid isPermaLink="false">test-678</guid>
    <pubDate>Thu, 03 Dec 2026 15:00:00 GMT</pubDate>
    <description><![CDATA[${description}<script>do not include script</script><p>See practice &amp; review.</p>]]></description>
  </item>`)
const responseFrom = (xml: string): typeof fetch => async () => new Response(xml, { headers: { 'content-type': 'application/rss+xml' } })

test('reads a course RSS feed, preserving editable text and safe navigation', async () => {
  const [item] = await fetchBrightspaceFeed(feedUrl, async (url, options) => {
    assert.equal(String(url), feedUrl)
    assert.equal(options?.redirect, 'manual')
    assert.equal(options?.credentials, 'omit')
    assert.ok(options?.signal)
    return new Response(fixture())
  })
  assert.equal(item.title, 'Schedule & practice')
  assert.match(item.text, /The lab moves to Thursday\./)
  assert.match(item.text, /See practice & review\./)
  assert.doesNotMatch(JSON.stringify(item), /sample-subscription-secret|do not include script|<p>/)
  assert.equal(item.publishedAt, '2026-12-03T15:00:00.000Z')
  assert.equal(item.link, 'https://brightspace.binghamton.edu/d2l/le/news/12345/678/view?ou=12345')
})

test('edits change the content revision and preserve announcement identity', async () => {
  const [original] = await fetchBrightspaceFeed(feedUrl, responseFrom(fixture()))
  const [edited] = await fetchBrightspaceFeed(feedUrl, responseFrom(fixture('The lab moves to Friday.')))
  assert.equal(original.id, edited.id)
  assert.notEqual(original.revision, edited.revision)
  assert.match(edited.text, /Friday/)
})

test('detects edits beyond the saved preview limit', async () => {
  const longBody = 'x'.repeat(6_000)
  const [first] = await fetchBrightspaceFeed(feedUrl, responseFrom(fixture(`${longBody}original`)))
  const [second] = await fetchBrightspaceFeed(feedUrl, responseFrom(fixture(`${longBody}edited`)))
  assert.equal(first.text, second.text)
  assert.equal(first.text.length, 6_000)
  assert.notEqual(first.revision, second.revision)
})

test('deduplicates repeated item IDs, accepts encoded body, and handles unsafe links', async () => {
  const item = `<item><title>One</title><guid>123</guid><link>https://unrelated.invalid/route</link>
  <description>Summary only</description><content:encoded>&lt;p&gt;Whole announcement&lt;/p&gt;</content:encoded></item>`
  const entries = await fetchBrightspaceFeed(feedUrl, responseFrom(rss(`${item}${item}`)))
  assert.equal(entries.length, 1)
  assert.equal(entries[0].text, 'Whole announcement')
  assert.equal(entries[0].link, 'https://brightspace.binghamton.edu/d2l/lms/news/main.d2l?ou=12345')
})

test('accepts an empty channel, rejects invalid XML and rejects document type declarations', async () => {
  assert.deepEqual(await fetchBrightspaceFeed(feedUrl, responseFrom(rss(''))), [])
  for (const xml of ['<rss><channel></rss>', '<rss/>', '<html><body>Page</body></html>', '<!DOCTYPE rss><rss><channel/></rss>']) {
    await assert.rejects(fetchBrightspaceFeed(feedUrl, responseFrom(xml)), { name: 'BrightspaceFeedError', status: 422 })
  }
})

test('rejects wrong origins, credentials, other routes and cross-course requests before fetching', async () => {
  const mustNotFetch: typeof fetch = async () => { assert.fail('URL should have been rejected before fetching') }
  const invalid = [
    feedUrl.replace('https:', 'http:'),
    feedUrl.replace('binghamton.edu', 'binghamton.edu.example.com'),
    feedUrl.replace('.edu/', '.edu:8443/'),
    feedUrl.replace('https://', 'https://preview:password@'),
    feedUrl.replace('news/rss/12345/course', 'lms/news/main.d2l'),
    feedUrl.replace('ou=12345', 'ou=67890'),
    `${feedUrl}#fragment`,
  ]
  for (const url of invalid) {
    await assert.rejects(fetchBrightspaceFeed(url, mustNotFetch), { name: 'BrightspaceFeedError', status: 400 })
  }
})

test('never follows redirects or exposes subscription secrets in failures', async () => {
  let calls = 0
  await assert.rejects(fetchBrightspaceFeed(feedUrl, async () => {
    calls++
    return new Response(null, { status: 302, headers: { location: 'https://sso.example.com/' } })
  }), { name: 'BrightspaceFeedError', status: 422 })
  assert.equal(calls, 1)
  await assert.rejects(fetchBrightspaceFeed(feedUrl, async () => { throw new Error(`Request failed for ${feedUrl}`) }), error => {
    assert.ok(error instanceof BrightspaceFeedError)
    assert.equal(error.status, 502)
    assert.doesNotMatch(error.message, /sample-subscription-secret/)
    return true
  })
})

test('enforces size limits with a streamed response and no content length', async () => {
  let cancelled = false
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(600_000))
      controller.enqueue(new Uint8Array(600_000))
    },
    cancel() { cancelled = true },
  })
  await assert.rejects(fetchBrightspaceFeed(feedUrl, async () => new Response(stream)), /too large/)
  assert.equal(cancelled, true)
})
