export type BrightspaceAnnouncement = {
  id: string
  revision: string
  title: string
  text: string
  publishedAt: string | null
  link: string | null
}

export const brightspaceKinds = ['assignment', 'lecture', 'lab', 'practice'] as const
export const brightspaceActions = ['add', 'update', 'cancel'] as const

export type BrightspaceSuggestion = {
  kind: typeof brightspaceKinds[number]
  action: typeof brightspaceActions[number]
  title: string
  date: string | null
  time: string | null
  details: string
  evidence: string
}

export type BrightspaceCalendarEntry = {
  id: string
  title: string
  date: string
  time: string | null
  kind: 'due' | 'calendar'
  link: string | null
}
