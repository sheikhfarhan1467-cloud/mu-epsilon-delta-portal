import { useState } from "react";
import {
  calculateGrade,
  initialCourses,
  initialTasks,
  letterGrade,
  type Course,
  type Task,
} from "./academicData";
import {
  announcements,
  dateLabel,
  events,
  members,
  requirements,
  resources,
  type Section,
} from "./portalData";
import { Icon, Modal, PageHeading, Panel, Progress } from "./components/ui";
import { validCourses, validTasks } from "./academicValidation";
import { assignmentTime, displayDue } from "./assignmentDates";
import { readLocal, useLocal, isStringArray } from "./storage";
import { readSyncedDueDates } from "./useBrightspaceCalendar";

export function Dashboard({
  name,
  rsvps,
  toggleRsvp,
  navigate,
}: {
  name: string;
  rsvps: string[];
  toggleRsvp: (id: string) => void;
  navigate: (section: Section) => void;
}) {
  const courses = readLocal<Course[]>(
    "prehealth.academic.courses.v1",
    initialCourses,
    validCourses,
  );
  const tasks = readLocal<Task[]>(
    "prehealth.academic.tasks.v1",
    initialTasks,
    validTasks,
  );
  const [priorities, setPriorities, storageError] = useLocal<string[]>(
    "prehealth.priorities.v1",
    [],
    isStringArray,
  );
  const [draft, setDraft] = useState("");
  const [today] = useState(() => new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date()));
  const todayTime = assignmentTime(today);
  const syncedDates = readSyncedDueDates();
  const dueRows = [
    ...tasks.filter((task) => !task.completed).map((task) => ({ ...task, dueTime: null, source: "assignment" as const })),
    ...syncedDates.map((item) => ({
      id: `brightspace-calendar-${item.courseId}-${item.id}`,
      courseId: item.courseId,
      title: item.title,
      dueDate: item.date,
      dueTime: item.time,
      source: "calendar" as const,
      possible: null,
    })),
  ].sort((left, right) => {
    const leftTime = assignmentTime(left.dueDate);
    const rightTime = assignmentTime(right.dueDate);
    const pastPriority = syncedDates.length ? Number(leftTime < todayTime) - Number(rightTime < todayTime) : 0;
    return pastPriority || leftTime - rightTime;
  });
  const event = events[0];
  return (
    <>
      <PageHeading
        eyebrow="YOUR CHAPTER, YOUR NEXT STEP"
        title={`Welcome back, ${name}.`}
        description="A little structure for everything you’re working toward."
      >
        <button
          className="button primary"
          onClick={() => navigate("Academics")}
        >
          Open academic workspace
        </button>
      </PageHeading>
      <div className="dashboard-bento">
        <Panel
          title="Your chapter, at a glance"
          eyebrow="REQUIREMENTS · SAMPLE RECORD"
          className="requirements-card"
          action={
            <button
              className="link-button"
              onClick={() => navigate("Requirements")}
            >
              View all
            </button>
          }
        >
          <div className="progress-stack">
            {requirements.map((item) => (
              <Progress key={item.label} {...item} />
            ))}
          </div>
          <p className="muted">
            Attendance: 5 of 6 meetings · example chapter record
          </p>
        </Panel>
        <Panel
          title={event.title}
          eyebrow="NEXT CHAPTER EVENT · SAMPLE"
          className="next-event-card"
        >
          <p className="event-date-large">
            {dateLabel(event.date, { month: "short", day: "numeric" })}
            <span>6:30 PM · Professional</span>
          </p>
          <p>{event.description}</p>
          <p className="event-location">{event.location}</p>
          <button className="button light" onClick={() => toggleRsvp(event.id)}>
            {rsvps.includes(event.id)
              ? "RSVP saved on this device"
              : "Save my RSVP"}
          </button>
          <small>Preview RSVP · not sent to chapter organizers</small>
        </Panel>
        <Panel
          title="On your study desk"
          eyebrow="PERSONAL ACADEMICS"
          action={
            <button
              className="link-button"
              onClick={() => navigate("Academics")}
            >
              View courses
            </button>
          }
        >
          <div className="snapshot-grades">
            {courses.map((course) => {
              const grade = calculateGrade(course);
              return (
                <div key={course.id}>
                  <span>{course.code}</span>
                  <strong>
                    {grade?.toFixed(1) ?? "—"}
                    <small>%</small>
                  </strong>
                  <div className="grade-meter">
                    <span
                      style={{
                        width: `${Math.max(0, Math.min(grade ?? 0, 100))}%`,
                      }}
                    />
                  </div>
                  <small>{letterGrade(grade)} projection</small>
                </div>
              );
            })}
          </div>
          <p className="muted">
            Graded work only · sample courses with your local updates
          </p>
        </Panel>
        <Panel
          title="Upcoming assignments"
          eyebrow="KEEP YOUR NEXT STEP CLOSE"
          action={
            <button
              className="link-button"
              onClick={() => navigate("Academics")}
            >
              Manage work
            </button>
          }
        >
          {dueRows
            .slice(0, 3)
            .map((task) => (
              <div className="list-row" key={task.id}>
                <span className="date-chip">{task.dueDate ? displayDue(task.dueDate) : "No date"}</span>
                <div>
                  <strong>{task.title}</strong>
                  <small>
                    {
                      courses.find((course) => course.id === task.courseId)
                        ?.code
                    }{" "}
                    · {task.source === "calendar" ? "Brightspace Calendar" : task.possible === null ? "Brightspace import" : `${task.possible} pts`}
                    {task.dueTime && ` · ${task.dueTime} ET`}
                  </small>
                </div>
              </div>
            ))}
          {dueRows.length === 0 && (
            <p className="empty-copy">Your assignment list is clear.</p>
          )}
        </Panel>
        <Panel
          title="Personal priorities"
          eyebrow="A SMALL PLAN GOES A LONG WAY"
        >
          <form
            className="inline-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (draft.trim()) {
                setPriorities((current) => [...current, draft.trim()]);
                setDraft("");
              }
            }}
          >
            <label className="sr-only" htmlFor="priority">
              New personal priority
            </label>
            <input
              id="priority"
              placeholder="What matters this week?"
              value={draft}
              maxLength={160}
              onChange={(event) => setDraft(event.target.value)}
              required
            />
            <button className="button" type="submit">
              Add
            </button>
          </form>
          {priorities.map((priority, index) => (
            <label className="priority-row" key={`${priority}-${index}`}>
              <input
                type="checkbox"
                onChange={() =>
                  setPriorities((current) =>
                    current.filter((_, i) => i !== index),
                  )
                }
              />
              <span>{priority}</span>
            </label>
          ))}
          {!priorities.length && (
            <p className="empty-copy">
              Add a priority. Check it off when you’re done.
            </p>
          )}
          <p className="muted">
            {storageError
              ? "Browser storage unavailable; priorities last for this session."
              : "Saved only in this browser."}
          </p>
        </Panel>
        <Panel
          title="Around the chapter"
          eyebrow="ANNOUNCEMENTS · SAMPLE"
          action={
            <button
              className="link-button"
              onClick={() => navigate("Announcements")}
            >
              Read all
            </button>
          }
        >
          {announcements.map((item) => (
            <article className="announcement-compact" key={item.id}>
              <p className="kicker">
                {item.group} · {dateLabel(item.date)}
              </p>
              <h3>{item.title}</h3>
              <p>{item.body}</p>
            </article>
          ))}
        </Panel>
      </div>
    </>
  );
}

export function Announcements() {
  return (
    <>
      <PageHeading
        eyebrow="WORKSPACE"
        title="Announcements"
        description="The latest conversations and updates from your chapter."
      />
      <p className="preview-note">
        Sample announcements · publishing and delivery need a verified chapter
        backend.
      </p>
      <div className="stack">
        {announcements.map((item) => (
          <Panel
            title={item.title}
            key={item.id}
            eyebrow={`${item.group} · ${dateLabel(item.date)}`}
            action={
              item.pinned ? <span className="badge">Pinned</span> : undefined
            }
          >
            <p>{item.body}</p>
          </Panel>
        ))}
      </div>
    </>
  );
}
export function Requirements() {
  return (
    <>
      <PageHeading
        eyebrow="MY CHAPTER"
        title="My requirements"
        description="Make room for service, connection, and professional growth."
      />
      <p className="preview-note">
        Sample record · requirements and attendance are not connected to
        official chapter records.
      </p>
      <div className="three-columns">
        {requirements.map((item) => (
          <Panel key={item.label} title={item.label}>
            <strong className="metric">
              {item.value}
              <small> / {item.max}</small>
            </strong>
            <Progress {...item} />
            <p className="muted">Fall 2026 example goal</p>
          </Panel>
        ))}
      </div>
      <Panel title="Attendance summary" eyebrow="PREVIEW">
        <p>
          5 chapter meetings attended out of 6. Official attendance, event
          check-in, and requirement approval will appear here after membership
          verification and chapter record storage are connected.
        </p>
      </Panel>
    </>
  );
}

export function ResourceLibrary({
  saved,
  toggleSaved,
}: {
  saved: string[];
  toggleSaved: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [bookmarks, setBookmarks] = useState(false);
  const [selected, setSelected] = useState<(typeof resources)[number] | null>(
    null,
  );
  const [submission, setSubmission] = useState(false);
  const shown = resources.filter(
    (item) =>
      (category === "All" || item.category === category) &&
      (!bookmarks || saved.includes(item.id)) &&
      `${item.title} ${item.course} ${item.contributor}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <>
      <PageHeading
        eyebrow="ACADEMIC & CAREER"
        title="Resource library"
        description="Good advice travels further when we share it."
      >
        <button className="button" onClick={() => setSubmission(true)}>
          Submission preview
        </button>
      </PageHeading>
      <p className="preview-note">
        Illustrative guides · bookmarks save in this browser. No uploaded or
        approved chapter files yet.
      </p>
      <div className="filter-bar">
        <label className="search-field">
          <Icon name="search" />
          <span className="sr-only">
            Search resources by title, course code, or contributor
          </span>
          <input
            placeholder="Search guides, courses, contributors…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <label>
          <span className="sr-only">Resource category</span>
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            {["All", "MCAT prep", "Career", "Academics"].map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <button
          className={`button ${bookmarks ? "selected" : ""}`}
          aria-pressed={bookmarks}
          onClick={() => setBookmarks(!bookmarks)}
        >
          Bookmarks ({saved.length})
        </button>
      </div>
      <div className="three-columns">
        {shown.map((item) => (
          <Panel
            title={item.title}
            eyebrow={`${item.category} · ${item.course}`}
            key={item.id}
            className="resource-card"
          >
            <p>{item.description}</p>
            <div className="resource-byline">
              {item.contributor}
              <br />
              Added {dateLabel(item.date)}
            </div>
            <div className="row-actions">
              <button className="button" onClick={() => setSelected(item)}>
                Read preview
              </button>
              <button
                className="link-button"
                aria-pressed={saved.includes(item.id)}
                onClick={() => toggleSaved(item.id)}
              >
                {saved.includes(item.id) ? "Bookmarked" : "Bookmark"}
              </button>
            </div>
          </Panel>
        ))}
      </div>
      {shown.length === 0 && (
        <p className="empty-copy">
          No resources match. Try another search or filter.
        </p>
      )}
      {selected && (
        <Modal title={selected.title} onClose={() => setSelected(null)}>
          <span className="badge">Sample guide</span>
          <p className="preserve-lines">{selected.content}</p>
        </Modal>
      )}
      {submission && (
        <Modal title="Share a resource" onClose={() => setSubmission(false)}>
          <p className="preview-note">
            Submission workflow preview · uploads are unavailable.
          </p>
          <ol className="workflow-list">
            <li>Submit a title, course code, source, and file.</li>
            <li>Confirm you have permission to share the content.</li>
            <li>A verified chapter moderator reviews it before publication.</li>
          </ol>
          <p>
            Secure file storage, membership verification, and moderation are
            required before submissions can be enabled.
          </p>
          <button className="button" disabled>
            Uploads not connected
          </button>
        </Modal>
      )}
    </>
  );
}

export function Community({ leadership = false }: { leadership?: boolean }) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("All");
  const [selected, setSelected] = useState<(typeof members)[number] | null>(
    null,
  );
  const shown = members.filter(
    (item) =>
      (!leadership || item.group === "E-board") &&
      (group === "All" ||
        [item.group, item.committee, item.family].includes(group)) &&
      `${item.name} ${item.role} ${item.committee} ${item.family}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <>
      <PageHeading
        eyebrow="BINGHAMTON UNIVERSITY · MU EPSILON DELTA"
        title={leadership ? "Chapter leadership" : "Your chapter community"}
        description={
          leadership
            ? "The people helping our chapter move forward."
            : "Find your people, from your first meeting to what comes next."
        }
      />
      <p className="preview-note">
        Demonstration directory · fictional profiles, initials only, no personal
        contact data.
      </p>
      {leadership && (
        <div className="president-note">
          <p className="kicker">A NOTE FROM THE PRESIDENT · SAMPLE</p>
          <blockquote>
            “The best thing we build here is the kind of community we hope to
            bring into healthcare.”
          </blockquote>
          <span>Jordan Lee · Chapter President</span>
        </div>
      )}
      <div className="filter-bar">
        <label className="search-field">
          <Icon name="search" />
          <span className="sr-only">Search members</span>
          <input
            placeholder="Search people, committees, families…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        {!leadership && (
          <label>
            <span className="sr-only">Member group</span>
            <select
              value={group}
              onChange={(event) => setGroup(event.target.value)}
            >
              {[
                "All",
                "E-board",
                "Active members",
                "Alumni",
                "Service",
                "Academic support",
                "Sample family A",
                "Sample family B",
              ].map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="three-columns">
        {shown.map((item) => (
          <button
            className="member-card"
            key={item.id}
            onClick={() => setSelected(item)}
          >
            <span className="member-initials">{item.initials}</span>
            <span className="badge">{item.group}</span>
            <h2>{item.name}</h2>
            <p>
              {item.role} · Class of {item.year}
            </p>
            <span className="muted">{item.committee}</span>
            <span className="profile-link">View sample profile</span>
          </button>
        ))}
      </div>
      {!shown.length && (
        <p className="empty-copy">No members match your search.</p>
      )}
      {selected && (
        <Modal title={selected.name} onClose={() => setSelected(null)}>
          <span className="member-initials">{selected.initials}</span>
          <p>
            {selected.role} · Class of {selected.year}
          </p>
          <p>{selected.bio}</p>
          <dl className="details-list">
            <dt>Committee</dt>
            <dd>{selected.committee}</dd>
            <dt>Family</dt>
            <dd>{selected.family}</dd>
            <dt>Contact visibility</dt>
            <dd>Hidden · no contact details stored</dd>
          </dl>
          <p className="preview-note">
            Future verified members will control which contact details they
            share. Privacy settings require authenticated member profiles.
          </p>
        </Modal>
      )}
    </>
  );
}
export function Opportunities() {
  return (
    <>
      <PageHeading
        eyebrow="ACADEMIC & CAREER"
        title="Opportunities"
        description="Make your next experience a meaningful one."
      />
      <p className="preview-note">
        Planning preview · these are example pathways, not active listings or
        placements.
      </p>
      <div className="three-columns">
        {[
          {
            title: "Clinical experience",
            text: "Explore shadowing, patient-facing roles, and training requirements with your career committee.",
          },
          {
            title: "Community service",
            text: "Find a service opportunity that fits your availability and the needs of a community partner.",
          },
          {
            title: "Research & mentorship",
            text: "Prepare questions about research interests, lab responsibilities, and mentor expectations.",
          },
        ].map((item) => (
          <Panel key={item.title} title={item.title} eyebrow="PATHWAY PREVIEW">
            <p>{item.text}</p>
            <span className="badge">Verified listings coming later</span>
          </Panel>
        ))}
      </div>
    </>
  );
}
