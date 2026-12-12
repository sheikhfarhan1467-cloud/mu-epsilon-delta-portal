import test from "node:test";
import assert from "node:assert/strict";
import {
  calendarEntries,
  calendarFile,
  normalizeTime,
  startOfWeek,
  isoDate,
} from "../src/calendarData.ts";
import { assignmentTime } from "../src/assignmentDates.ts";
import type { ScheduledClass } from "../src/academicData.ts";
const meeting: ScheduledClass = {
  id: "class-test",
  courseCode: "BIO 101",
  courseName: "Biology",
  section: "01",
  professor: "Test",
  meetingType: "lecture",
  days: ["Mon"],
  startTime: "9:00 AM",
  endTime: "10:00 AM",
  location: "Test, Room 1",
};
test("recurring personal meetings stay separate from chapter events", () => {
  const entries = calendarEntries(new Date(2026, 9, 19, 12), 7, [meeting]);
  assert.equal(entries.filter((item) => item.private).length, 1);
  assert.equal(entries.filter((item) => !item.private).length, 1);
  assert.equal(entries.find((item) => item.private)?.date, "2026-10-19");
});
test("recurrence is bounded by the demo term", () =>
  assert.equal(
    calendarEntries(new Date(2027, 0, 4, 12), 7, [meeting]).length,
    0,
  ));
test("calendar week starts on Monday even on Sunday", () =>
  assert.equal(isoDate(startOfWeek(new Date(2026, 9, 25, 12))), "2026-10-19"));
test("12-hour clock parsing handles midnight, noon, and invalid times", () => {
  assert.equal(normalizeTime("12:00 AM"), "00:00");
  assert.equal(normalizeTime("12:00 PM"), "12:00");
  assert.equal(normalizeTime("9:30 pm"), "21:30");
  assert.equal(normalizeTime("25:90"), null);
});
test("calendar export escapes text, preserves privacy, includes only requested reminders", () => {
  const entries = calendarEntries(new Date(2026, 9, 19, 12), 1, [meeting]);
  const content = calendarFile(entries, [entries[0].id]);
  assert.match(content, /CLASS:PRIVATE/);
  assert.match(content, /LOCATION:Test\\, Room 1/);
  assert.match(content, /DTSTART:20261019T090000/);
  assert.match(content, /BEGIN:VALARM/);
  assert.doesNotMatch(calendarFile(entries), /VALARM/);
  assert.ok(content.endsWith("END:VCALENDAR\r\n"));
});
test("assignment dates sort chronologically across months and years", () => {
  assert.ok(assignmentTime("Oct 21") < assignmentTime("Nov 02"));
  assert.ok(assignmentTime("2026-12-31") < assignmentTime("2027-01-01"));
});
