import type { IconName } from "./components/ui";
export type Section =
  | "Overview"
  | "Calendar"
  | "Announcements"
  | "Academics"
  | "Opportunities"
  | "Resources"
  | "Members"
  | "Requirements"
  | "Leadership";
export const navigation: {
  group: string;
  section: Section;
  label: string;
  icon: IconName;
}[] = [
  { group: "Workspace", section: "Overview", label: "Overview", icon: "home" },
  {
    group: "Workspace",
    section: "Calendar",
    label: "My Calendar",
    icon: "calendar",
  },
  {
    group: "Workspace",
    section: "Announcements",
    label: "Announcements",
    icon: "megaphone",
  },
  {
    group: "Academic & Career",
    section: "Academics",
    label: "Academics",
    icon: "academic",
  },
  {
    group: "Academic & Career",
    section: "Opportunities",
    label: "Opportunities",
    icon: "briefcase",
  },
  {
    group: "Academic & Career",
    section: "Resources",
    label: "Resource Library",
    icon: "book",
  },
  { group: "Chapter", section: "Members", label: "Members", icon: "users" },
  {
    group: "Chapter",
    section: "Requirements",
    label: "My Requirements",
    icon: "flag",
  },
  {
    group: "Chapter",
    section: "Leadership",
    label: "Leadership",
    icon: "users",
  },
];
export type ChapterEvent = {
  id: string;
  title: string;
  date: string;
  start: string;
  end: string;
  category: "Professional" | "Service" | "Chapter" | "Social";
  location: string;
  description: string;
};
export const events: ChapterEvent[] = [
  {
    id: "or",
    title: "Inside the OR",
    date: "2026-10-24",
    start: "18:30",
    end: "19:30",
    category: "Professional",
    location: "Health Sciences Building · Lecture Hall B",
    description:
      "A conversation with Dr. Simone Ellis about curiosity, clinical practice, and the path into surgery.",
  },
  {
    id: "clinic",
    title: "Community health evening",
    date: "2026-10-29",
    start: "16:00",
    end: "18:00",
    category: "Service",
    location: "Eastside Community Clinic",
    description:
      "Meet fellow members for a community service evening. This is a sample event, not an active volunteer placement.",
  },
  {
    id: "meeting",
    title: "Monthly chapter meeting",
    date: "2026-11-02",
    start: "19:00",
    end: "20:00",
    category: "Chapter",
    location: "Health Sciences Building · Room 214",
    description:
      "Chapter updates, committee conversations, and a look at the month ahead.",
  },
];
export const announcements = [
  {
    id: "mentors",
    title: "Peer mentoring matches are here",
    date: "2026-10-16",
    group: "Member experience",
    body: "Fall mentor pairings are ready in this example announcement. In the member portal, this space will hold pairing details and next steps.",
    pinned: true,
  },
  {
    id: "volunteer",
    title: "Volunteer shifts opened",
    date: "2026-10-14",
    group: "Service committee",
    body: "New Saturday shifts at the student-run clinic are featured in this sample update. Confirm real availability with your service coordinator.",
    pinned: false,
  },
];
export const resources = [
  {
    id: "mcat",
    category: "MCAT prep",
    course: "MCAT",
    title: "A calmer MCAT study plan",
    contributor: "Academic committee",
    date: "2026-10-12",
    description:
      "A six-week framework for balancing content review, practice, and recovery.",
    content:
      "Sample guide preview\n\nWeeks 1–2: Identify your strengths and build a realistic weekly study routine.\nWeeks 3–4: Pair topic review with practice questions and review your reasoning.\nWeeks 5–6: Revisit weak areas and schedule recovery time.\n\nThis is illustrative content, not a complete or approved chapter resource.",
  },
  {
    id: "clinical",
    category: "Career",
    course: "All courses",
    title: "Finding your clinical hours",
    contributor: "Career committee",
    date: "2026-10-10",
    description:
      "Questions to ask when exploring shadowing, volunteering, and patient care roles.",
    content:
      "Sample guide preview\n\nConsider your schedule, transportation, training requirements, and the responsibilities of each role. Ask a coordinator about supervision and onboarding before committing.\n\nLocal placements and application links will be added after chapter approval.",
  },
  {
    id: "planning",
    category: "Academics",
    course: "BIOL 201",
    title: "Course planning notes",
    contributor: "Peer mentoring team",
    date: "2026-10-08",
    description:
      "A weekly planning template for science courses and chapter life.",
    content:
      "Sample guide preview\n\n1. List fixed class meetings and work shifts.\n2. Add upcoming deadlines and study blocks.\n3. Reserve time for service, chapter events, and rest.\n4. Revisit the plan at the end of each week.\n\nCourse codes and advice are demonstration content.",
  },
];
export const members = [
  {
    id: "jordan",
    name: "Jordan Lee",
    initials: "JL",
    role: "President",
    group: "E-board",
    year: "2027",
    committee: "Executive board",
    family: "Sample family A",
    bio: "Interested in community health, peer mentorship, and building a welcoming chapter.",
  },
  {
    id: "amara",
    name: "Amara Mitchell",
    initials: "AM",
    role: "Vice President",
    group: "E-board",
    year: "2027",
    committee: "Member experience",
    family: "Sample family B",
    bio: "Helps members find meaningful ways to connect through chapter life.",
  },
  {
    id: "sam",
    name: "Sam Kim",
    initials: "SK",
    role: "Service Chair",
    group: "E-board",
    year: "2028",
    committee: "Service",
    family: "Sample family A",
    bio: "Coordinates conversations around service and community partnerships.",
  },
  {
    id: "alex",
    name: "Alex Rivera",
    initials: "AR",
    role: "Active member",
    group: "Active members",
    year: "2028",
    committee: "Academic support",
    family: "Sample family B",
    bio: "Exploring research, study groups, and the many paths into healthcare.",
  },
  {
    id: "taylor",
    name: "Taylor Morgan",
    initials: "TM",
    role: "Alumni mentor",
    group: "Alumni",
    year: "2024",
    committee: "Alumni relations",
    family: "Sample family A",
    bio: "An example alumni profile showing where future mentoring information can live.",
  },
];
export const requirements = [
  { label: "Service hours", value: 12.5, max: 20, unit: "hrs" },
  { label: "Chapter attendance", value: 5, max: 6, unit: "meetings" },
  { label: "Professional development", value: 2, max: 3, unit: "events" },
];
export function dateLabel(
  date: string,
  options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" },
) {
  return new Date(`${date}T12:00:00`).toLocaleDateString("en-US", options);
}
