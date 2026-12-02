import { useEffect, useState, type FormEvent } from 'react'
import AcademicWorkspace from './AcademicWorkspace'
import type { ScheduledClass } from './academicData'
import './App.css'

type Section = 'Overview' | 'Calendar' | 'Academics' | 'Resources' | 'Chapter'
type IconName = 'grid' | 'calendar' | 'book' | 'users' | 'arrow' | 'lock' | 'check' | 'spark' | 'academic'

const navigation: { section: Section; label: string; icon: IconName }[] = [
  { section: 'Overview', label: 'Overview', icon: 'grid' },
  { section: 'Calendar', label: 'Chapter calendar', icon: 'calendar' },
  { section: 'Academics', label: 'Academics', icon: 'academic' },
  { section: 'Resources', label: 'Resource library', icon: 'book' },
  { section: 'Chapter', label: 'Leadership', icon: 'users' },
]

const events = [
  { date: 'OCT 24', category: 'CLINICAL', title: 'Inside the OR', detail: 'A conversation with Dr. Simone Ellis · 6:30 PM' },
  { date: 'OCT 29', category: 'SERVICE', title: 'Community health evening', detail: 'Eastside Community Clinic · 4:00 PM' },
  { date: 'NOV 02', category: 'CHAPTER', title: 'Monthly chapter meeting', detail: 'Health Sciences Building, Room 214 · 7:00 PM' },
]

const resources = [
  { tag: 'MCAT PREP', title: 'A calmer MCAT study plan', detail: 'A six-week framework from members who have been there.' },
  { tag: 'CAREER', title: 'Finding your clinical hours', detail: 'A guide to local shadowing, volunteering, and patient care roles.' },
  { tag: 'ACADEMICS', title: 'Course planning notes', detail: 'Upper-year advice for balancing science courses and chapter life.' },
]

function restoreScheduledClasses(): ScheduledClass[] {
  try {
    const saved = localStorage.getItem('prehealth.academic.schedule.v1')
    return saved ? JSON.parse(saved) as ScheduledClass[] : []
  } catch {
    return []
  }
}

function Icon({ name }: { name: IconName }) {
  const paths: Record<IconName, string> = {
    grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
    calendar: 'M7 3v3m10-3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13H4V6a1 1 0 0 1 1-1z',
    book: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 1 4 17.5zM4 16.5A2.5 2.5 0 0 1 6.5 14H20M8 7h7',
    users: 'M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20m6-8a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm7-7.5a3.5 3.5 0 0 1 0 6.8m3 8.7v-1.5a3.5 3.5 0 0 0-2.7-3.4',
    arrow: 'M5 12h14m-6-6 6 6-6 6',
    lock: 'M6 10V7a6 6 0 0 1 12 0v3m-13 0h14v11H5z',
    check: 'm5 12 4 4L19 6',
    spark: 'm12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3zm6 12 .9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9L18 15z',
    academic: 'M3 9.5 12 5l9 4.5-9 4.5-9-4.5zm3.5 2v5c3.4 2.4 7.6 2.4 11 0v-5M21 9.5v6',
  }

  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="icon" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  )
}

function App() {
  const [isSignedIn, setIsSignedIn] = useState(false)
  const [email, setEmail] = useState('')
  const [activeSection, setActiveSection] = useState<Section>('Overview')
  const [rsvpedEvents, setRsvpedEvents] = useState<string[]>([])
  const [savedResources, setSavedResources] = useState<string[]>([])
  const [scheduledClasses, setScheduledClasses] = useState<ScheduledClass[]>(restoreScheduledClasses)

  useEffect(() => {
    try {
      localStorage.setItem('prehealth.academic.schedule.v1', JSON.stringify(scheduledClasses))
    } catch {
      // The current session still works if browser storage is unavailable.
    }
  }, [scheduledClasses])

  function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIsSignedIn(true)
  }

  function toggleRsvp(title: string) {
    setRsvpedEvents((current) => current.includes(title)
      ? current.filter((eventTitle) => eventTitle !== title)
      : [...current, title])
  }

  function toggleSaved(title: string) {
    setSavedResources((current) => current.includes(title)
      ? current.filter((resourceTitle) => resourceTitle !== title)
      : [...current, title])
  }

  if (!isSignedIn) {
    return (
      <div className="login-shell">
        <aside className="welcome-panel">
          <div className="brand-lockup brand-lockup-light">
            <span className="crest" aria-hidden="true">M<span>ED</span></span>
            <span className="brand-name">MU EPSILON DELTA<br /><small>PRE-HEALTH FRATERNITY</small></span>
          </div>
          <div className="welcome-copy">
            <p className="eyebrow eyebrow-gold">MEMBER COMMUNITY · EST. 1987</p>
            <h1>For the care<br />you&apos;ll give<br /><em>tomorrow.</em></h1>
            <p className="welcome-description">A place to learn alongside people who believe medicine is built on more than science.</p>
          </div>
          <div className="welcome-bottom">
            <span className="gold-rule" />
            <p>LEARN WITH PURPOSE <span>·</span> SERVE WITH HEART</p>
          </div>
          <div className="panel-mark" aria-hidden="true">ΜΕΔ</div>
        </aside>

        <main className="login-main">
          <div className="login-topline"><span>CHAPTER MEMBERS</span><span className="term-indicator"><i /> FALL 2026</span></div>
          <section className="login-form-wrap" aria-labelledby="login-heading">
            <div className="login-icon"><Icon name="lock" /></div>
            <p className="eyebrow">YOUR CHAPTER, IN ONE PLACE</p>
            <h2 id="login-heading">Welcome back.</h2>
            <p className="login-intro">Sign in to connect with your chapter and keep your next step in medicine close.</p>
            <form className="sign-in-form" onSubmit={signIn}>
              <label htmlFor="member-email">Member email</label>
              <input id="member-email" type="email" autoComplete="email" placeholder="you@university.edu" value={email} onChange={(event) => setEmail(event.target.value)} required />
              <label htmlFor="member-password">Password</label>
              <input id="member-password" type="password" autoComplete="current-password" placeholder="Enter your password" required />
              <button className="primary-button sign-in-button" type="submit">Sign in to your chapter <Icon name="arrow" /></button>
            </form>
            <p className="access-note"><Icon name="lock" /> Member access only. Contact your chapter administrator if you need help signing in.</p>
          </section>
          <footer className="login-footer"><span>© 2026 MU EPSILON DELTA</span><span>MEMBER PREVIEW · AUTHENTICATION NOT CONNECTED</span></footer>
        </main>
      </div>
    )
  }

  return (
    <div className="portal-shell">
      <aside className="sidebar">
        <div className="brand-lockup sidebar-brand">
          <span className="crest" aria-hidden="true">M<span>ED</span></span>
          <span className="brand-name">MU EPSILON DELTA<br /><small>PRE-HEALTH FRATERNITY</small></span>
        </div>
        <div className="chapter-label"><span>CHAPTER</span><strong>Binghamton University</strong><small>FALL 2026</small></div>
        <nav className="primary-nav" aria-label="Member portal">
          <span className="nav-caption">YOUR SPACE</span>
          {navigation.map((item) => (
            <button key={item.section} className={`nav-link ${activeSection === item.section ? 'is-active' : ''}`} onClick={() => setActiveSection(item.section)} aria-current={activeSection === item.section ? 'page' : undefined}>
              <Icon name={item.icon} /><span>{item.label}</span>{item.section === 'Calendar' && <b className="nav-count">3</b>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="chapter-motto"><span>OUR PURPOSE</span><p>Better together,<br />in service of care.</p><span className="motto-line" /></div>
          <div className="profile-row"><span className="avatar">{email ? email.slice(0, 1).toUpperCase() : 'M'}</span><span className="profile-copy"><strong>{email ? email.split('@')[0] : 'Member'}</strong><small>Active member</small></span><button className="sign-out" onClick={() => setIsSignedIn(false)} aria-label="Sign out" title="Sign out"><Icon name="arrow" /></button></div>
        </div>
      </aside>

      <main className="portal-main">
        <header className="portal-header"><div><p className="eyebrow">BINGHAMTON UNIVERSITY CHAPTER <span>·</span> MEMBER WORKSPACE</p><p className="header-date">Monday, October 19, 2026</p></div><div className="header-right"><span className="term-pill"><i /> FALL TERM</span><span className="header-avatar">{email ? email.slice(0, 1).toUpperCase() : 'M'}</span></div></header>
        <div className="page-content">
          {activeSection === 'Overview' && <Overview email={email} rsvpedEvents={rsvpedEvents} onToggleRsvp={toggleRsvp} onNavigate={setActiveSection} />}
          {activeSection === 'Calendar' && <Calendar rsvpedEvents={rsvpedEvents} onToggleRsvp={toggleRsvp} scheduledClasses={scheduledClasses} />}
          {activeSection === 'Academics' && <AcademicWorkspace scheduledClasses={scheduledClasses} onAddClasses={(newClasses) => setScheduledClasses((current) => [...current, ...newClasses])} onRemoveClass={(id) => setScheduledClasses((current) => current.filter((item) => item.id !== id))} />}
          {activeSection === 'Resources' && <Resources savedResources={savedResources} onToggleSaved={toggleSaved} />}
          {activeSection === 'Chapter' && <Chapter />}
          <footer className="portal-footer"><span>MU EPSILON DELTA</span><span>BUILT ON SERVICE · GROWING THROUGH COMMUNITY</span></footer>
        </div>
      </main>
    </div>
  )
}

function Overview({ email, rsvpedEvents, onToggleRsvp, onNavigate }: { email: string; rsvpedEvents: string[]; onToggleRsvp: (title: string) => void; onNavigate: (section: Section) => void }) {
  const firstName = email.split('@')[0]?.split(/[._-]/)[0] || 'Member'
  const featuredEvent = events[0]

  return (
    <>
      <section className="welcome-heading"><div><p className="eyebrow">MONDAY, OCTOBER 19 <span>·</span> WEEK 08</p><h1>Good morning, {firstName}.</h1><p>Your people, your plans, and the path ahead.</p></div><div className="welcome-seal"><Icon name="spark" /><span>SPRING<br />FORWARD</span></div></section>
      <section className="stat-row" aria-label="Chapter at a glance"><div className="stat-item"><span className="stat-label">UP NEXT</span><strong>Oct 24</strong><small>Inside the OR</small></div><div className="stat-item"><span className="stat-label">CHAPTER HOURS</span><strong>12.5 <small>hrs</small></strong><small>of 20 this term</small></div><div className="stat-item"><span className="stat-label">YOUR COMMUNITY</span><strong>38</strong><small>members growing together</small></div></section>
      <div className="dashboard-grid">
        <section className="feature-event">
          <div className="feature-topline"><span className="event-type"><i /> UPCOMING CONVERSATION</span><span className="feature-number">01 / 03</span></div>
          <div className="feature-body"><p className="feature-date">{featuredEvent.date}</p><p className="feature-category">{featuredEvent.category} · PHYSICIAN SERIES</p><h2>{featuredEvent.title}</h2><p className="feature-description">Step into the operating room through the stories of a surgeon who turned curiosity into a career in care.</p><div className="event-meta"><span><b>24</b> OCT</span><p>Health Sciences Building<br />6:30 PM · Lecture Hall B</p></div><button className={`light-button ${rsvpedEvents.includes(featuredEvent.title) ? 'is-confirmed' : ''}`} onClick={() => onToggleRsvp(featuredEvent.title)}>{rsvpedEvents.includes(featuredEvent.title) ? <><Icon name="check" /> You&apos;re on the list</> : <>Save my seat <Icon name="arrow" /></>}</button></div>
          <div className="feature-decoration" aria-hidden="true">ΜΕΔ</div>
        </section>
        <section className="updates-panel"><div className="section-heading"><div><p className="eyebrow">AROUND THE CHAPTER</p><h2>Notes for the week</h2></div><span className="new-indicator">2 NEW</span></div><article className="update-item"><span className="update-date">OCT 16 <i /></span><div><h3>Peer mentoring matches are here</h3><p>Check your inbox for your fall mentor pairing. First coffee is on us.</p><span className="update-byline">MEMBER EXPERIENCE · 2 DAYS AGO</span></div></article><article className="update-item"><span className="update-date">OCT 14</span><div><h3>Volunteer shifts opened</h3><p>There are new Saturday shifts at the student-run clinic.</p><span className="update-byline">SERVICE COMMITTEE · 4 DAYS AGO</span></div></article><button className="text-button" onClick={() => onNavigate('Chapter')}>Meet chapter leadership <Icon name="arrow" /></button></section>
      </div>
      <section className="upcoming-strip"><div className="upcoming-title"><p className="eyebrow">KEEP THE MOMENTUM</p><h2>Coming up</h2></div>{events.slice(1).map((event) => <article className="mini-event" key={event.title}><span className="mini-date">{event.date}</span><span className="mini-event-copy"><strong>{event.title}</strong><small>{event.detail}</small></span><button className="icon-button" onClick={() => onToggleRsvp(event.title)} aria-label={rsvpedEvents.includes(event.title) ? `Remove RSVP for ${event.title}` : `RSVP for ${event.title}`} title={rsvpedEvents.includes(event.title) ? 'RSVP saved' : 'Save your seat'}>{rsvpedEvents.includes(event.title) ? <Icon name="check" /> : <Icon name="arrow" />}</button></article>)}</section>
    </>
  )
}

function Calendar({ rsvpedEvents, onToggleRsvp, scheduledClasses }: { rsvpedEvents: string[]; onToggleRsvp: (title: string) => void; scheduledClasses: ScheduledClass[] }) {
  return <section className="directory-view"><div className="view-heading"><div><p className="eyebrow">CHAPTER EVENTS · OCTOBER 2026</p><h1>Chapter calendar</h1><p>Chapter gatherings and your recurring class meetings.</p></div><span className="term-pill"><i /> 3 EVENTS</span></div>{scheduledClasses.length > 0 && <section className="personal-class-schedule"><div className="academic-panel-heading"><div><p className="eyebrow">YOUR WEEKLY TIMETABLE</p><h2>Class meetings</h2></div><span className="source-note">{scheduledClasses.length} MEETINGS ADDED</span></div>{scheduledClasses.map((meeting) => <article className="personal-class-row" key={meeting.id}><span className="class-days">{meeting.days.join(' · ') || 'Days not set'}</span><span className="class-info"><strong>{meeting.courseCode} · {meeting.courseName}</strong><small>Section {meeting.section} · {meeting.meetingType} · Prof. {meeting.professor}</small></span><span className="class-time">{meeting.startTime}–{meeting.endTime}</span></article>)}</section>}<div className="event-list">{events.map((event) => <article className="event-row" key={event.title}><div className="event-date-block"><strong>{event.date.split(' ')[1]}</strong><span>{event.date.split(' ')[0]}</span></div><div className="event-row-content"><span className="event-category">{event.category}</span><h2>{event.title}</h2><p>{event.detail}</p></div><button className={`outline-button ${rsvpedEvents.includes(event.title) ? 'is-confirmed' : ''}`} onClick={() => onToggleRsvp(event.title)}>{rsvpedEvents.includes(event.title) ? <><Icon name="check" /> Going</> : 'RSVP'}</button></article>)}</div></section>
}

function Resources({ savedResources, onToggleSaved }: { savedResources: string[]; onToggleSaved: (title: string) => void }) {
  return <section className="directory-view"><div className="view-heading"><div><p className="eyebrow">STUDY, CAREER & PRE-HEALTH GUIDES</p><h1>Resource library</h1><p>Member-shared guides organized by topic. Save useful reads for later.</p></div><span className="resource-count">{savedResources.length} SAVED · 3 GUIDES</span></div><div className="resource-grid">{resources.map((resource, index) => <article className="resource-item" key={resource.title}><span className="resource-index">0{index + 1}</span><span className="event-category">{resource.tag}</span><h2>{resource.title}</h2><p>{resource.detail}</p><button className="text-button" onClick={() => onToggleSaved(resource.title)}>{savedResources.includes(resource.title) ? <><Icon name="check" /> Saved to your list</> : <>Save for later <Icon name="arrow" /></>}</button></article>)}</div></section>
}

function Chapter() {
  return <section className="directory-view"><div className="view-heading"><div><p className="eyebrow">BINGHAMTON UNIVERSITY · CHAPTER OFFICERS</p><h1>Leadership</h1><p>Meet the chapter officers and read a note from your president.</p></div><span className="term-pill"><i /> FALL 2026</span></div><div className="chapter-grid"><article className="chapter-note"><p className="eyebrow eyebrow-gold">A NOTE FROM THE PRESIDENT</p><blockquote>“The best thing we build here is the kind of community we hope to bring into healthcare.”</blockquote><p className="note-credit">JORDAN LEE <span>·</span> CHAPTER PRESIDENT</p></article><article className="leadership-list"><p className="eyebrow">CHAPTER LEADERSHIP</p><div className="leader-row"><span className="leader-initials">JL</span><span><strong>Jordan Lee</strong><small>President · Class of 2027</small></span></div><div className="leader-row"><span className="leader-initials">AM</span><span><strong>Amara Mitchell</strong><small>Vice President · Class of 2027</small></span></div><div className="leader-row"><span className="leader-initials">SK</span><span><strong>Sam Kim</strong><small>Service Chair · Class of 2028</small></span></div></article></div></section>
}

export default App
