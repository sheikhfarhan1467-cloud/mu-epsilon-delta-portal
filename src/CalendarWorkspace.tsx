import { useState } from "react";
import type { ScheduledClass } from "./academicData";
import {
  addDays,
  calendarCategories,
  calendarEntries,
  downloadCalendar,
  isoDate,
  startOfWeek,
  type CalendarCategory,
  type CalendarEntry,
} from "./calendarData";
import { dateLabel } from "./portalData";
import { Icon, Modal, PageHeading } from "./components/ui";
import { isStringArray, useLocal } from "./storage";
export default function CalendarWorkspace({
  classes,
  rsvps,
  toggleRsvp,
}: {
  classes: ScheduledClass[];
  rsvps: string[];
  toggleRsvp: (id: string) => void;
}) {
  const [view, setView] = useState<"Month" | "Week" | "Agenda">("Month");
  const [cursor, setCursor] = useState(new Date(2026, 9, 19, 12));
  const [filters, setFilters] = useState<CalendarCategory[]>([
    ...calendarCategories,
  ]);
  const [selected, setSelected] = useState<CalendarEntry | null>(null);
  const [reminders, setReminders] = useLocal<string[]>(
    "prehealth.calendar.reminders.v1",
    [],
    isStringArray,
  );
  const monthStart = new Date(cursor.getFullYear(), cursor.getMonth(), 1, 12);
  const start =
    view === "Month"
      ? startOfWeek(monthStart)
      : view === "Week"
        ? startOfWeek(cursor)
        : monthStart;
  const count =
    view === "Month"
      ? 42
      : view === "Week"
        ? 7
        : new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
  const entries = calendarEntries(start, count, classes).filter((event) =>
    filters.includes(event.category),
  );
  const days = Array.from({ length: count }, (_, index) =>
    addDays(start, index),
  );
  function move(direction: number) {
    setCursor((current) =>
      view === "Week"
        ? addDays(current, direction * 7)
        : new Date(
            current.getFullYear(),
            current.getMonth() + direction,
            1,
            12,
          ),
    );
  }
  return (
    <>
      <PageHeading
        eyebrow="WORKSPACE"
        title="My calendar"
        description="Chapter life and your personal timetable, thoughtfully together."
      >
        <button
          className="button"
          disabled={!entries.length}
          onClick={() => downloadCalendar(entries, reminders)}
        >
          <Icon name="download" />
          Export visible events
        </button>
      </PageHeading>
      <p className="preview-note">
        Chapter events are samples. Academic meetings stay in this browser,
        separate from chapter records. Recurrence is limited to the Fall 2026
        demo term (Aug 24–Dec 18); university closures are not applied.
      </p>
      <div className="calendar-toolbar">
        <div className="row-actions">
          <button
            className="icon-control"
            onClick={() => move(-1)}
            aria-label={`Previous ${view === "Week" ? "week" : "month"}`}
          >
            <span aria-hidden="true">‹</span>
          </button>
          <h2>
            {cursor.toLocaleDateString("en-US", {
              month: "long",
              year: "numeric",
            })}
          </h2>
          <button
            className="icon-control"
            onClick={() => move(1)}
            aria-label={`Next ${view === "Week" ? "week" : "month"}`}
          >
            <span aria-hidden="true">›</span>
          </button>
          <button
            className="link-button"
            onClick={() => setCursor(new Date(2026, 9, 19, 12))}
          >
            Demo term
          </button>
        </div>
        <div className="segmented" aria-label="Calendar view">
          {(["Month", "Week", "Agenda"] as const).map((item) => (
            <button
              key={item}
              aria-pressed={view === item}
              className={view === item ? "active" : ""}
              onClick={() => setView(item)}
            >
              {item}
            </button>
          ))}
        </div>
      </div>
      <fieldset className="calendar-filters">
        <legend className="sr-only">Visible calendars</legend>
        {calendarCategories.map((category) => (
          <label
            className={`calendar-filter category-${category.toLowerCase()}`}
            key={category}
          >
            <input
              type="checkbox"
              checked={filters.includes(category)}
              onChange={() =>
                setFilters((current) =>
                  current.includes(category)
                    ? current.filter((item) => item !== category)
                    : [...current, category],
                )
              }
            />
            {category}
            {category === "Academic" && (
              <span className="private-label">Personal</span>
            )}
          </label>
        ))}
      </fieldset>
      {view === "Agenda" ? (
        <div className="agenda-list">
          {entries.map((event) => (
            <button
              className="agenda-event"
              key={event.id}
              onClick={() => setSelected(event)}
            >
              <span className="date-chip">{dateLabel(event.date)}</span>
              <span>
                <strong>{event.title}</strong>
                <small>
                  {event.start}–{event.end} ·{" "}
                  {event.location || "Location not set"}
                </small>
              </span>
              <span className="badge">{event.category}</span>
            </button>
          ))}
          {!entries.length && (
            <p className="empty-copy">
              No events match this month and your filters.
            </p>
          )}
        </div>
      ) : (
        <div className="calendar-scroll">
          <div className={`calendar-grid ${view.toLowerCase()}`}>
            <div className="calendar-weekdays">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
                <span key={day}>{day}</span>
              ))}
            </div>
            <div className="calendar-days">
              {days.map((day) => {
                const date = isoDate(day);
                return (
                  <section
                    key={date}
                    className={`calendar-day ${day.getMonth() !== cursor.getMonth() ? "outside-month" : ""} ${date === isoDate(new Date()) ? "today" : ""}`}
                    aria-label={dateLabel(date, {
                      month: "long",
                      day: "numeric",
                      year: "numeric",
                    })}
                  >
                    <span className="day-number">{day.getDate()}</span>
                    {entries
                      .filter((event) => event.date === date)
                      .map((event) => (
                        <button
                          key={event.id}
                          className={`calendar-event category-${event.category.toLowerCase()}`}
                          onClick={() => setSelected(event)}
                        >
                          <small>{event.start}</small>
                          <strong>{event.title}</strong>
                          {rsvps.includes(event.id) && (
                            <small>RSVP saved</small>
                          )}
                        </button>
                      ))}
                  </section>
                );
              })}
            </div>
          </div>
        </div>
      )}
      <p className="muted">
        Export contains only the visible range and selected calendars. Event
        times export as local wall-clock times; confirm your calendar’s
        timezone. Reminder alerts are delivered by your calendar app after
        import.
      </p>
      {selected && (
        <Modal title={selected.title} onClose={() => setSelected(null)}>
          <span className="badge">
            {selected.private
              ? "Personal class meeting"
              : `${selected.category} · sample event`}
          </span>
          <p>
            {dateLabel(selected.date, {
              weekday: "long",
              month: "long",
              day: "numeric",
              year: "numeric",
            })}{" "}
            · {selected.start}–{selected.end}
          </p>
          <p>{selected.location || "Location not set"}</p>
          <p>{selected.description}</p>
          {!selected.private && (
            <>
              <button
                className="button primary"
                onClick={() => toggleRsvp(selected.id)}
              >
                {rsvps.includes(selected.id)
                  ? "Remove local RSVP"
                  : "Save local RSVP"}
              </button>
              <p className="muted">
                Preview RSVP · saved to this browser, not sent to an organizer.
              </p>
            </>
          )}
          <label className="priority-row">
            <input
              type="checkbox"
              checked={reminders.includes(selected.id)}
              onChange={() =>
                setReminders((current) =>
                  current.includes(selected.id)
                    ? current.filter((id) => id !== selected.id)
                    : [...current, selected.id],
                )
              }
            />
            Include a 30-minute reminder in calendar export
          </label>
          <button
            className="button"
            onClick={() => downloadCalendar([selected], reminders)}
          >
            Download this event
          </button>
        </Modal>
      )}
    </>
  );
}
