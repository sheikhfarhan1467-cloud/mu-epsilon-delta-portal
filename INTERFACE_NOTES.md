# Member workspace redesign

The app keeps React, TypeScript, Vite, Express, the existing `/api` routes, and Claude schedule extraction. It extends the original navy/ivory/gold identity through shared tokens in `src/index.css`, reusable UI in `src/components/ui.tsx`, and responsive workspace styles in `src/Workspace.css`.

The proposed secondary gray and gold are retained in the palette; text uses darker gray/gold variants to meet contrast requirements on ivory and tinted surfaces.

## Working interactions

- Grouped, collapsible desktop navigation; sticky header; mobile bottom navigation and full navigation drawer.
- Search palette (`Command/Ctrl + K`, arrow keys, Tab, Enter, Escape) across navigation and sample resources, members, events, and announcements. Private academic data is excluded.
- Dashboard reads the same local courses and assignments as Academics. Priorities, bookmarks, notification read states, and preview RSVPs save in browser storage.
- Calendar month/week/agenda views, date navigation, category filters, event details, local RSVP toggles, ICS export, and optional 30-minute calendar-app alarms. Export respects the visible range and selected categories. Imported classes remain browser-local and separate from sample chapter events. Since imports lack term dates, recurrence is explicitly bounded to Aug 24–Dec 18, 2026, without university holiday exceptions. Exports use floating local times; confirm the destination calendar timezone before using them.
- Academics has Overview, My Courses, and Class Schedule. Each selected course contains Course details, Gradebook, Grade calculator, Assignments, and Syllabus. Gradebook displays only the selected course’s recorded scores. Assignment creation and score entry are scoped to that course; changing courses clears unfinished entry fields. Syllabus filenames are tracked separately per course for the current session. The multi-course GPA planner remains in the academic Overview. Category breakdowns share the grade engine's actual counted/dropped scores. Target-score calculations preserve weighting and drops. The GPA planner uses manually entered credits and grade points; it does not infer university policy or cumulative GPA.
- Assignment dates now retain their year and sort chronologically. Existing month/day dates remain supported under the Fall 2026 sample term. Schedule requests ignore stale results, and reviewed meetings require valid time ranges.
- Resource text previews, category/course/contributor search, and local bookmarks. Member/leadership directories include search, group/committee/family filters and profile details. All directory identities remain clearly labelled fictional samples with initials rather than generated photographs.

## Backend dependencies and privacy boundaries

This remains a demo, not production member access. The email/password form opens a preview and does not transmit or store passwords. It verifies no identity or membership. Local data is shared by browser profile, not isolated by signed-in email; signing out does not clear it. No private academic data is added to the community directory or chapter records.

All sessions are unverified. There is no administrative navigation, role switcher, moderation action, payment action, or privileged endpoint to enable accidentally. Before adding them, implement an identity provider, server session verification, an approved membership record, and server-enforced role permissions. Hiding a button is not access control.

Chapter requirements, attendance, events, announcements, opportunities, and directory records are sample data. RSVP actions are explicitly local previews, not registrations. Notification center uses sample announcements and has no push/email delivery. Semester control offers Fall 2026 only; other terms need scoped course, event, task, and requirement records.

Syllabus selection remains the existing placeholder; no syllabus extraction or saving is claimed. Future extraction must provide editable human review and explicit confirmation, following the schedule importer. Schedule files still go to Claude through the existing server endpoint and remain subject to that provider's retention policies.

Resource submission is an explicitly disabled workflow preview. Production needs private file storage, upload validation/scanning, sharing-permission confirmation, moderation queues, server authorization, and approved downloads. Profiles need authenticated editing, explicit contact-sharing consent, and approved chapter photographs. Account deletion and privacy controls require an authenticated data model.

## Validation

`npm test` runs 15 checks covering academic regression cases, weights, dropped work, ungraded categories, target feasibility and invalid inputs, immutable recorded work, calendar recurrence/range/privacy/export/reminders, and date sorting. Run `npm run build`, `npm run lint`, and `npm run check:server` before releasing.

Deployment remains on the existing Render service. Build with `npm ci --include=dev && npm run build`, start with `npm start`, and keep `ANTHROPIC_API_KEY` only in the server environment. This redesign does not create or migrate hosting.

### Browser review completed

Headless Chrome checks exercised desktop and 390px mobile navigation, collapse/expand, keyboard command search, resource search/bookmarks/text previews, calendar views/details, course breakdowns, GPA controls, assignment creation, and mobile sign-out. A mocked schedule response verified the professor-required review and explicit confirmation before saving a personal meeting. No live AI call was needed. Axe WCAG A/AA scans reported no violations in the tested dashboard, calculator, schedule import, calendar, mobile member directory, profile dropdown, and mobile course/gradebook views. This is automated coverage, not a certification or a substitute for testing with real members and assistive technology.
