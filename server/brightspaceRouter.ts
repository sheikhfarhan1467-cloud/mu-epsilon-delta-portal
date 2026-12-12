import express, { type ErrorRequestHandler, type RequestHandler } from 'express'
import { rateLimit } from 'express-rate-limit'
import { analyzeBrightspaceAnnouncement, BrightspaceAnalysisError, readAnnouncement } from './brightspaceAnalysis.js'
import { fetchBrightspaceFeed } from './brightspaceFeed.js'
import { BrightspaceFeedError } from './brightspaceFetch.js'
import { fetchBrightspaceCalendar } from './brightspaceCalendar.js'

export const brightspaceRouter = express.Router()

const feedLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many Brightspace feed checks. Try again in a few minutes.' },
})

const analysisLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many announcement analyses. Try again in 15 minutes.' },
})

brightspaceRouter.use((_request, response, next) => {
  response.set('Cache-Control', 'no-store')
  next()
})

const json = express.json({ limit: '64kb' })

function feedHandler(fetchFeed: (url: string) => Promise<unknown>, invalidUrl: string): RequestHandler {
  return async (request, response) => {
    const url: unknown = request.body?.url
    if (typeof url !== 'string' || !url.trim() || url.length > 4096) {
      response.status(400).json({ error: invalidUrl })
      return
    }
    try {
      response.json({ items: await fetchFeed(url.trim()) })
    } catch (error) {
      if (error instanceof BrightspaceFeedError) {
        response.status(error.status).json({ error: error.message })
        return
      }
      response.status(502).json({ error: 'The Brightspace feed could not be checked. Try again shortly.' })
    }
  }
}

brightspaceRouter.post('/feed', feedLimit, json, feedHandler(
  fetchBrightspaceFeed,
  'Paste the RSS feed link from a Binghamton Brightspace course’s Announcements page.',
))

brightspaceRouter.post('/calendar', feedLimit, json, feedHandler(
  fetchBrightspaceCalendar,
  'Paste the subscription link from a Binghamton Brightspace course’s Calendar page.',
))

brightspaceRouter.post('/analyze', analysisLimit, json, async (request, response) => {
  const announcement = readAnnouncement(request.body?.announcement)
  if (!announcement) {
    response.status(400).json({ error: 'Select a Brightspace announcement to check for changes.' })
    return
  }
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim()
  if (!apiKey) {
    response.status(503).json({ error: 'Announcement analysis needs the Claude API key configured on the server. You can still read your feed.' })
    return
  }
  try {
    const model = process.env.ANTHROPIC_ANNOUNCEMENT_MODEL || process.env.ANTHROPIC_SCHEDULE_MODEL || 'claude-sonnet-4-6'
    response.json({ suggestions: await analyzeBrightspaceAnnouncement(announcement, apiKey, model) })
  } catch (error) {
    if (error instanceof BrightspaceAnalysisError) {
      response.status(error.status).json({ error: error.message })
      return
    }
    response.status(502).json({ error: 'Announcement analysis could not finish. Try again shortly.' })
  }
})

const handleBodyError: ErrorRequestHandler = (error, _request, response, _next) => {
  if (error.status === 413) {
    response.status(413).json({ error: 'This Brightspace request is too large.' })
    return
  }
  response.status(400).json({ error: 'The request could not be read. Reload the page and try again.' })
}
brightspaceRouter.use(handleBodyError)
