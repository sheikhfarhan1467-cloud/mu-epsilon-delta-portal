import type { ScheduledClass } from "./academicData";
import { events } from "./portalData";
export const calendarCategories = [
  "Academic",
  "Chapter",
  "Service",
  "Social",
  "Professional",
] as const;
export type CalendarCategory = (typeof calendarCategories)[number];
export type CalendarEntry = {
  id: string;
  title: string;
  date: string;
  start: string;
  end: string;
  category: CalendarCategory;
  location: string;
  description: string;
  private: boolean;
};
export function isoDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function addDays(date: Date, days: number) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}
export function startOfWeek(date: Date) {
  return addDays(date, -((date.getDay() + 6) % 7));
}
export function normalizeTime(time: string) {
  const match = time.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const period = match[3]?.toUpperCase();
  if (minute > 59 || hour > (period ? 12 : 23) || hour < (period ? 1 : 0))
    return null;
  if (period) hour = (hour % 12) + (period === "PM" ? 12 : 0);
  return `${String(hour).padStart(2, "0")}:${match[2]}`;
}
export function calendarEntries(
  start: Date,
  count: number,
  classes: ScheduledClass[],
): CalendarEntry[] {
  const dates = Array.from({ length: count }, (_, index) =>
    isoDate(addDays(start, index)),
  );
  const entries: CalendarEntry[] = events
    .filter((event) => dates.includes(event.date))
    .map((event) => ({ ...event, private: false }));
  for (const date of dates) {
    // Fall 2026 demo term; the importer has no semester-range data yet.
    if (date < "2026-08-24" || date > "2026-12-18") continue;
    const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][
      new Date(`${date}T12:00:00`).getDay()
    ];
    for (const meeting of classes)
      if (meeting.days.includes(weekday))
        entries.push({
          id: `${meeting.id}-${date}`,
          title: `${meeting.courseCode} · ${meeting.meetingType}`,
          date,
          start: normalizeTime(meeting.startTime) ?? meeting.startTime,
          end: normalizeTime(meeting.endTime) ?? meeting.endTime,
          category: "Academic",
          location: meeting.location,
          description: `${meeting.courseName} · Section ${meeting.section} · Prof. ${meeting.professor}`,
          private: true,
        });
  }
  return entries.sort((a, b) =>
    `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`),
  );
}
export function calendarFile(
  entries: CalendarEntry[],
  reminders: string[] = [],
) {
  const escape = (value: string) =>
    value
      .replace(/\\/g, "\\\\")
      .replace(/\r?\n/g, "\\n")
      .replace(/;/g, "\\;")
      .replace(/,/g, "\\,");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Mu Epsilon Delta//Member Workspace//EN",
    "CALSCALE:GREGORIAN",
  ];
  for (const event of entries) {
    const start = normalizeTime(event.start);
    const end = normalizeTime(event.end);
    if (!start || !end || end <= start) continue;
    const stamp = (time: string) =>
      `${event.date.replaceAll("-", "")}T${time.replace(":", "")}00`;
    lines.push(
      "BEGIN:VEVENT",
      `UID:${escape(event.id)}@med-member-portal`,
      `DTSTAMP:${new Date()
        .toISOString()
        .replace(/[-:]/g, "")
        .replace(/\.\d{3}Z/, "Z")}`,
      `DTSTART:${stamp(start)}`,
      `DTEND:${stamp(end)}`,
      `SUMMARY:${escape(event.title)}`,
      `DESCRIPTION:${escape(event.description)}`,
      `LOCATION:${escape(event.location)}`,
      `CLASS:${event.private ? "PRIVATE" : "PUBLIC"}`,
    );
    if (reminders.includes(event.id))
      lines.push(
        "BEGIN:VALARM",
        "TRIGGER:-PT30M",
        "ACTION:DISPLAY",
        `DESCRIPTION:${escape(event.title)}`,
        "END:VALARM",
      );
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  // RFC 5545: fold at 75 octets, including the continuation space.
  const fold = (line: string) => {
    let result = "",
      bytes = 0;
    for (const char of line) {
      const size = new TextEncoder().encode(char).length;
      if (bytes + size > 75) {
        result += "\r\n ";
        bytes = 1;
      }
      result += char;
      bytes += size;
    }
    return result;
  };
  return lines.map(fold).join("\r\n") + "\r\n";
}
export function downloadCalendar(
  entries: CalendarEntry[],
  reminders: string[],
) {
  const url = URL.createObjectURL(
    new Blob([calendarFile(entries, reminders)], {
      type: "text/calendar;charset=utf-8",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "mu-epsilon-delta-calendar.ics";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
