import { createHash } from 'node:crypto'
import { Parser } from 'htmlparser2'
import { SaxesParser } from 'saxes'
import type { BrightspaceAnnouncement } from '../src/brightspaceTypes.js'
import { BrightspaceFeedError, brightspaceOrigin, fetchBrightspaceDocument, isBrightspaceUrl } from './brightspaceFetch.js'

// The course Announcements RSS button exports this course-scoped route.
const feedPath = /^\/d2l\/le\/news\/rss\/(\d{1,20})\/course\/?$/
const maxAnnouncements = 30
const maxAnnouncementText = 6_000
const blockedHtml = new Set(['script', 'style', 'template', 'noscript', 'iframe', 'object'])
const blockHtml = new Set(['br', 'div', 'p', 'li', 'ul', 'ol', 'tr', 'section', 'blockquote', 'pre', 'h1', 'h2', 'h3'])

function readFeedUrl(rawUrl: string) {
  const invalidUrl = () => new BrightspaceFeedError(400, 'Copy the RSS link from a Binghamton Brightspace course’s Announcements page.')
  if (rawUrl.length > 4_096) throw invalidUrl()
  let url: URL
  try {
    url = new URL(rawUrl.trim())
  } catch {
    throw invalidUrl()
  }
  const courseId = feedPath.exec(url.pathname)?.[1]
  if (!isBrightspaceUrl(url) || !courseId || url.hash) throw invalidUrl()
  const courseParameters = url.searchParams.getAll('ou')
  if (courseParameters.some(value => value !== courseId)) throw invalidUrl()
  return { url, courseId }
}

function plainText(html: string) {
  const chunks: string[] = []
  let blocked = 0
  const parser = new Parser({
    onopentag(name) {
      if (blockedHtml.has(name)) blocked += 1
      if (!blocked && blockHtml.has(name)) chunks.push('\n')
    },
    ontext(value) {
      if (!blocked) chunks.push(value)
    },
    onclosetag(name) {
      if (blockedHtml.has(name)) blocked -= 1
      if (!blocked && blockHtml.has(name)) chunks.push('\n')
    },
  })
  parser.end(html)
  return chunks.join('')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function announcementLink(value: string, courseId: string) {
  try {
    const url = new URL(value, brightspaceOrigin)
    const match = /^\/d2l\/le\/news\/(\d{1,20})\/(\d{1,20})\/view\/?$/.exec(url.pathname)
    if (isBrightspaceUrl(url) && match?.[1] === courseId) {
      // Reconstruct a navigational link without copying feed or login parameters.
      return `${brightspaceOrigin}/d2l/le/news/${courseId}/${match[2]}/view?ou=${courseId}`
    }
  } catch {
    // Ignore malformed URLs supplied by the feed.
  }
  return null
}

function digest(value: unknown) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex')
}

function feedDate(value: string) {
  const date = Date.parse(value)
  return Number.isFinite(date) ? new Date(date).toISOString() : null
}

type Field = 'title' | 'description' | 'content:encoded' | 'guid' | 'link' | 'pubdate' | 'dc:date'
const itemFields = new Set<string>(['title', 'description', 'content:encoded', 'guid', 'link', 'pubdate', 'dc:date'])

function parseRss(xml: string, courseId: string): BrightspaceAnnouncement[] {
  const parser = new SaxesParser()
  const names: string[] = []
  const items = new Map<string, BrightspaceAnnouncement>()
  let hasChannel = false
  let fields: Partial<Record<Field, string>> | undefined
  let field: Field | undefined
  let chunks: string[] = []
  const invalidFeed = () => new BrightspaceFeedError(422, 'Brightspace didn’t return a readable Announcements RSS feed. Check that you copied the RSS link, rather than the course page.')

  parser.on('doctype', () => { throw invalidFeed() })
  parser.on('opentag', ({ name }) => {
    const lower = name.toLowerCase()
    names.push(lower)
    if (names.length > 64 || (names.length === 1 && lower !== 'rss')) throw invalidFeed()
    if (names.length === 2 && lower === 'channel') hasChannel = true
    if (names.length === 3 && names[1] === 'channel' && lower === 'item') {
      fields = {}
    } else if (fields && names.length === 4 && itemFields.has(lower)) {
      field = lower as Field
      chunks = []
    } else if (field && names.length > 4) {
      // Some feeds use inline elements rather than escaping the announcement HTML.
      chunks.push(`<${lower}>`)
    }
  })
  const capture = (value: string) => { if (field) chunks.push(value) }
  parser.on('text', capture)
  parser.on('cdata', capture)
  parser.on('closetag', () => {
    const depth = names.length
    const name = names.pop()
    if (field && depth > 4) {
      chunks.push(`</${name}>`)
      return
    }
    if (field && fields && depth === 4) {
      fields[field] ??= chunks.join('').trim()
      field = undefined
      chunks = []
      return
    }
    if (depth !== 3 || !fields || name !== 'item') return

    const title = plainText(fields.title ?? '') || 'Untitled announcement'
    const text = plainText(fields['content:encoded'] || fields.description || '')
    const publishedAt = feedDate(fields.pubdate || fields['dc:date'] || '')
    const sourceLink = fields.link && announcementLink(fields.link, courseId)
    if (fields.title || text) {
      const identity = fields.guid || sourceLink || [title, publishedAt]
      const id = digest([courseId, identity])
      if (!items.has(id)) {
        const link = sourceLink || `${brightspaceOrigin}/d2l/lms/news/main.d2l?ou=${courseId}`
        items.set(id, {
          id,
          revision: digest([title, text, publishedAt]),
          title: title.slice(0, 300),
          text: text.slice(0, maxAnnouncementText),
          publishedAt,
          link,
        })
      }
    }
    fields = undefined
  })

  try {
    parser.write(xml).close()
  } catch {
    throw invalidFeed()
  }
  if (!hasChannel) throw invalidFeed()
  return [...items.values()]
    .sort((left, right) => (right.publishedAt ?? '').localeCompare(left.publishedAt ?? ''))
    .slice(0, maxAnnouncements)
}

export async function fetchBrightspaceFeed(rawUrl: string, fetcher: typeof fetch = fetch): Promise<BrightspaceAnnouncement[]> {
  const { url, courseId } = readFeedUrl(rawUrl)
  const xml = await fetchBrightspaceDocument(url, {
    accept: 'application/rss+xml, application/xml, text/xml',
    label: 'announcements',
  }, fetcher)
  return parseRss(xml, courseId)
}
