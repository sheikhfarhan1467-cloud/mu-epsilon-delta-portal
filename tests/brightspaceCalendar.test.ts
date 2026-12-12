import assert from 'node:assert/strict'
import test from 'node:test'
import { fetchBrightspaceCalendar } from '../server/brightspaceCalendar.ts'
import { BrightspaceFeedError } from '../server/brightspaceFetch.ts'

const origin = 'https://brightspace.binghamton.edu'
const url = origin + '/d2l/le/calendar/feed/user/feed.ics?feedOU=113&token=synthetic-private-token'
const courseLink = origin + '/d2l/le/calendar/113'

function calendar(...components: string[]) {
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Synthetic Course Calendar//EN', ...components, 'END:VCALENDAR'].join('\r\n') + '\r\n'
}

function event(...lines: string[]) {
  return ['BEGIN:VEVENT', ...lines, 'END:VEVENT'].join('\r\n')
}

function mockCalendar(...components: string[]): typeof fetch {
  return async () => new Response(calendar(...components), { headers: { 'Content-Type': 'text/calendar' } })
}

function rejectsWithStatus(status: number) {
  return (error: unknown) => error instanceof BrightspaceFeedError && error.status === status && !error.message.includes('synthetic-private-token')
}

test('returns dated coursework from ICS and keeps availability separate from deadlines', async () => {
  const entries = await fetchBrightspaceCalendar(url, mockCalendar(
    event('UID:due-1', 'DTSTART:20261211T043000Z', 'SUMMARY:Essay\\, sources - Due', 'URL:https://evil.test/synthetic-private-token', 'DESCRIPTION:Ignored'),
    event('UID:availability-1', 'DTSTART;VALUE=DATE:20261209', 'SUMMARY:Essay - Available', 'CATEGORIES:Assignment'),
    ['BEGIN:VTODO', 'UID:task', 'DUE;VALUE=DATE:20261212', 'SUMMARY:Lab prep', 'END:VTODO'].join('\r\n'),
  ))
  assert.deepEqual(entries.map(({ id, ...entry }) => ({ ...entry, safeId: /^[a-f0-9]{64}$/.test(id) })), [
    { safeId: true, title: 'Essay - Available', date: '2026-12-09', time: null, kind: 'calendar', link: courseLink },
    { safeId: true, title: 'Essay, sources - Due', date: '2026-12-10', time: '23:30', kind: 'due', link: courseLink },
    { safeId: true, title: 'Lab prep', date: '2026-12-12', time: null, kind: 'due', link: courseLink },
  ])
  assert.doesNotMatch(JSON.stringify(entries), /synthetic-private-token|Ignored|evil\.test/)
})

test('respects all-day, floating Eastern, and named time zones, including cross-date conversion', async () => {
  const entries = await fetchBrightspaceCalendar(url, mockCalendar(
    event('UID:day', 'DTSTART;VALUE=DATE:20261125', 'SUMMARY:All-day due', 'CATEGORIES:Due date'),
    event('UID:floating', 'DTSTART:20261126T090000', 'SUMMARY:Floating - Due'),
    event('UID:los-angeles', 'DTSTART;TZID=America/Los_Angeles:20261126T230000', 'SUMMARY:Pacific'),
    event('UID:alias', 'DTSTART;TZID=Eastern Standard Time:20261128T083000', 'SUMMARY:Eastern alias'),
  ))
  assert.deepEqual(entries.map(({ date, time, kind }) => [date, time, kind]), [
    ['2026-11-25', null, 'due'],
    ['2026-11-26', '09:00', 'due'],
    ['2026-11-27', '02:00', 'calendar'],
    ['2026-11-28', '08:30', 'calendar'],
  ])
})

test('keeps stable item IDs across deadline changes and honors the newest cancellation', async () => {
  const first = await fetchBrightspaceCalendar(url, mockCalendar(
    event('UID:essay', 'DTSTART;VALUE=DATE:20261211', 'SUMMARY:Essay - Due'),
    event('UID:quiz', 'DTSTART;VALUE=DATE:20261212', 'SUMMARY:Quiz - Due'),
  ))
  const changed = await fetchBrightspaceCalendar(url, mockCalendar(
    event('UID:essay', 'DTSTART;VALUE=DATE:20261215', 'SUMMARY:Essay extension - Due', 'SEQUENCE:1'),
    event('UID:essay', 'DTSTART;VALUE=DATE:20261211', 'SUMMARY:Essay - Due', 'SEQUENCE:0'),
    event('UID:quiz', 'STATUS:CANCELLED', 'SEQUENCE:2'),
    event('UID:quiz', 'DTSTART;VALUE=DATE:20261212', 'SUMMARY:Quiz - Due', 'SEQUENCE:1'),
  ))
  assert.equal(changed.length, 1)
  assert.equal(changed[0].id, first[0].id)
  assert.equal(changed[0].date, '2026-12-15')
})

test('does not turn recurring class events into one-off dates or accept malformed snapshots', async () => {
  assert.deepEqual(await fetchBrightspaceCalendar(url, mockCalendar(
    event('UID:class', 'DTSTART:20261201T090000', 'RRULE:FREQ=WEEKLY', 'SUMMARY:Lecture'),
  )), [])
  await assert.rejects(fetchBrightspaceCalendar(url, mockCalendar(
    event('UID:bad', 'DTSTART;VALUE=DATE:20260231', 'SUMMARY:Bad date - Due'),
  )), rejectsWithStatus(422))
  await assert.rejects(fetchBrightspaceCalendar(url, async () => new Response('BEGIN:VCALENDAR\nBEGIN:VEVENT')), rejectsWithStatus(422))
  assert.deepEqual(await fetchBrightspaceCalendar(url, mockCalendar()), [])
})

test('only requests the canonical course calendar endpoint, forwarding no session cookies or extra parameters', async () => {
  let calls = 0
  const fetcher: typeof fetch = async (resource, options) => {
    calls++
    assert.equal(String(resource), url)
    assert.equal(options?.redirect, 'manual')
    assert.equal(options?.credentials, 'omit')
    assert.equal(new Headers(options?.headers).get('accept'), 'text/calendar')
    assert.equal(new Headers(options?.headers).has('cookie'), false)
    return new Response(calendar(), { headers: { 'Content-Type': 'text/calendar' } })
  }
  await fetchBrightspaceCalendar(url + '&next=' + encodeURIComponent('https://example.com/'), fetcher)
  for (const invalid of [
    url.replace(origin, 'https://brightspace.binghamton.edu.example.test'),
    url.replace(origin, 'http://brightspace.binghamton.edu'),
    url.replace(origin, 'https://user:pass@brightspace.binghamton.edu'),
    url.replace('feed.ics', 'other.ics'),
    url.replace('feedOU=113', 'feedOU=0'),
    url.replace('feedOU=113', 'feedOU=113&feedOU=114'),
    url.replace('token=synthetic-private-token', 'ignored=yes'),
    url + '&token=second',
    url + '#secret',
  ]) {
    await assert.rejects(fetchBrightspaceCalendar(invalid, fetcher), rejectsWithStatus(400))
  }
  assert.equal(calls, 1)
})

test('rejects expired calendar links without following redirects or disclosing secrets', async () => {
  await assert.rejects(fetchBrightspaceCalendar(url, async () => Response.redirect('https://cas.example/')), rejectsWithStatus(422))
  await assert.rejects(fetchBrightspaceCalendar(url, async () => new Response('<html>Sign in</html>', {
    headers: { 'Content-Type': 'text/html' },
  })), rejectsWithStatus(422))
  await assert.rejects(fetchBrightspaceCalendar(url, async () => { throw new Error(url) }), rejectsWithStatus(502))
})
