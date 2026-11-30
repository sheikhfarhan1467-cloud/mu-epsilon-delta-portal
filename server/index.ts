import 'dotenv/config'
import express from 'express'
import { rateLimit } from 'express-rate-limit'
import multer from 'multer'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const app = express()
const port = Number(process.env.PORT ?? process.env.API_PORT ?? 8787)
const host = process.env.HOST ?? (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1')
const clientDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '../dist')
const maxFileSize = 12 * 1024 * 1024
const acceptedMimeTypes = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
const scheduleAnalysisLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many schedule analyses. Please wait 15 minutes and try again.' },
})

app.disable('x-powered-by')
if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1)

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxFileSize, files: 1, fields: 0 },
  fileFilter: (_request, file, callback) => {
    if (!acceptedMimeTypes.has(file.mimetype)) {
      callback(new Error('Choose a PDF, JPG, PNG, or WebP schedule file.'))
      return
    }
    callback(null, true)
  },
})

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readExtractedMeetings(value: unknown) {
  if (!isRecord(value) || !Array.isArray(value.classes)) return null
  const validDays = new Set(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
  const validTypes = new Set(['lecture', 'lab', 'discussion', 'recitation', 'other'])

  const meetings = value.classes.filter((item) => {
    if (!isRecord(item)) return false
    return typeof item.courseCode === 'string'
      && typeof item.courseName === 'string'
      && (item.section === null || typeof item.section === 'string')
      && (item.professor === null || typeof item.professor === 'string')
      && typeof item.meetingType === 'string'
      && validTypes.has(item.meetingType)
      && Array.isArray(item.days)
      && item.days.every((day) => typeof day === 'string' && validDays.has(day))
      && (item.startTime === null || typeof item.startTime === 'string')
      && (item.endTime === null || typeof item.endTime === 'string')
      && (item.location === null || typeof item.location === 'string')
  })

  return meetings.length === value.classes.length && meetings.length > 0 ? meetings : null
}

const geminiMeetingSchema = {
  type: 'OBJECT',
  required: ['courseCode', 'courseName', 'section', 'professor', 'meetingType', 'days', 'startTime', 'endTime', 'location'],
  properties: {
    courseCode: { type: 'STRING' },
    courseName: { type: 'STRING' },
    section: { type: 'STRING', nullable: true },
    professor: { type: 'STRING', nullable: true },
    meetingType: { type: 'STRING', enum: ['lecture', 'lab', 'discussion', 'recitation', 'other'] },
    days: { type: 'ARRAY', items: { type: 'STRING', enum: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] } },
    startTime: { type: 'STRING', nullable: true },
    endTime: { type: 'STRING', nullable: true },
    location: { type: 'STRING', nullable: true },
  },
}

app.get('/api/health', (_request, response) => {
  response.json({ ready: Boolean(process.env.GEMINI_API_KEY) })
})

app.post('/api/schedule/analyze', scheduleAnalysisLimit, (request, response) => {
  upload.single('schedule')(request, response, async (uploadError) => {
    if (uploadError) {
      const message = uploadError instanceof multer.MulterError && uploadError.code === 'LIMIT_FILE_SIZE'
        ? 'Schedule file must be 12 MB or smaller.'
        : uploadError.message || 'The schedule file could not be read.'
      response.status(400).json({ error: message })
      return
    }

    const file = request.file
    if (!file) {
      response.status(400).json({ error: 'Choose a schedule PDF or image to analyze.' })
      return
    }

    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) {
      response.status(503).json({ error: 'Schedule analysis is not configured. Add GEMINI_API_KEY to the server environment and restart it.' })
      return
    }

    try {
      const model = process.env.GEMINI_SCHEDULE_MODEL ?? 'gemini-3.1-flash-lite'
      const aiResponse = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: {
          'x-goog-api-key': apiKey,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(90_000),
        body: JSON.stringify({
          contents: [{
            parts: [
              {
                text: 'Extract every distinct class meeting visible in this semester schedule. It may be a student portal list of course cards, not a weekly grid. A single course can have multiple meeting times or sections; return a separate entry for each distinct meeting. Read course code, course name, section/CRN, professor/instructor, meeting type, weekdays, start/end time, and location. Do not infer missing details; use null for missing scalar values and an empty array when no weekday can be read. Normalize weekdays to Mon, Tue, Wed, Thu, Fri, Sat, Sun. Normalize times to 12-hour strings with AM/PM. Return only JSON matching the provided schema.',
              },
              {
                inlineData: {
                  mimeType: file.mimetype,
                  data: file.buffer.toString('base64'),
                },
              },
            ],
          }],
          generationConfig: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: 'OBJECT',
              required: ['classes'],
              properties: {
                classes: { type: 'ARRAY', items: geminiMeetingSchema },
              },
            },
          },
        }),
      })

      if (!aiResponse.ok) {
        let providerMessage = ''
        let providerStatus = ''
        try {
          const providerJson: unknown = await aiResponse.clone().json()
          if (isRecord(providerJson) && isRecord(providerJson.error)) {
            if (typeof providerJson.error.message === 'string') providerMessage = providerJson.error.message
            if (typeof providerJson.error.status === 'string') providerStatus = providerJson.error.status
          }
        } catch {
          providerMessage = ''
        }
        console.error('Gemini schedule analysis failed', aiResponse.status, providerStatus, providerMessage)

        if (aiResponse.status === 429) {
          response.status(429).json({ error: 'Gemini free-tier quota or rate limit reached. Check the Google AI Studio project limits, then wait and retry.' })
          return
        }
        if (aiResponse.status === 503) {
          response.status(503).json({ error: 'Gemini is temporarily experiencing high demand. Your key and model are recognized; wait a few minutes, then retry.' })
          return
        }
        if (aiResponse.status === 401 || aiResponse.status === 403) {
          response.status(502).json({ error: 'Gemini rejected the API key. Check that GEMINI_API_KEY is valid and enabled for the Generative Language API.' })
          return
        }
        if (aiResponse.status === 400) {
          response.status(502).json({ error: 'Gemini rejected the request. Check that the selected model supports image/PDF input and JSON output.' })
          return
        }
        response.status(502).json({ error: 'The schedule could not be analyzed right now. Check the file and try again.' })
        return
      }

      const responseBody: unknown = await aiResponse.json()
      let outputText: string | null = null
      if (isRecord(responseBody) && Array.isArray(responseBody.candidates)) {
        const candidate = responseBody.candidates[0]
        if (isRecord(candidate) && isRecord(candidate.content) && Array.isArray(candidate.content.parts)) {
          outputText = candidate.content.parts
            .filter((part): part is Record<string, unknown> => isRecord(part) && typeof part.text === 'string')
            .map((part) => part.text as string)
            .join('')
        }
      }
      if (!outputText) {
        response.status(422).json({ error: 'No class meetings were found. Try a clearer image or PDF export of your schedule.' })
        return
      }

      const parsed: unknown = JSON.parse(outputText)
      const meetings = readExtractedMeetings(parsed)
      if (!meetings) {
        response.status(422).json({ error: 'The schedule details could not be read reliably. Try a clearer file or enter classes manually.' })
        return
      }

      response.json({ classes: meetings })
    } catch (error) {
      console.error('Schedule analysis request failed', error instanceof Error ? error.message : 'Unknown error')
      response.status(502).json({ error: 'Schedule analysis failed. Please try again.' })
    }
  })
})

app.use('/api', (_request, response) => {
  response.status(404).json({ error: 'API route not found.' })
})

app.use(express.static(clientDirectory, { maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0 }))
app.use((_request, response) => {
  response.sendFile(resolve(clientDirectory, 'index.html'))
})

app.listen(port, host, () => {
  console.log(`Member portal server listening on http://${host}:${port}`)
})