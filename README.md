# Mu Epsilon Delta Member Portal

A responsive React + TypeScript + Vite member-portal prototype for Mu Epsilon Delta. The chapter, roster, announcements, course details, grades, holidays, and event details are sample content in `src/portalData.ts`, `src/academicData.ts`, and `src/AcademicWorkspace.tsx`; replace them with your real chapter and university information.

## Academic workspace

The Academics section includes course-grade projections using weighted categories and dropped-score rules, target-score scenarios, an assignment list, assignment creation, and score logging. Course scores and assignments persist in browser local storage on the current device. This is prototype storage, not secure student-record storage or account synchronization.

The schedule importer accepts a PDF up to 12 MB or JPG/PNG/WebP screenshot up to 7.5 MB. The Node API sends the file to Anthropic Claude for structured class meeting extraction. Review and edit the course code/name, section, meeting type, weekdays, times, and location; professor is required, so enter it manually when it was not visible in the schedule. Approved meetings are saved to this browser and shown on the Chapter calendar. Syllabus summaries remain sample-only in this prototype.

## Brightspace announcements

In **Academics → My Courses**, add or select a course and open **Brightspace**. In the corresponding Binghamton Brightspace course, open **Announcements → RSS**. Copy the feed link into the portal. The portal checks it when you open Academics and every 15 minutes while that page is visible. **Check now** refreshes the feed immediately.

Select an announcement and choose **Find changes** to send its title and text to Claude using the existing server API key. Review the extracted date, time, and source excerpt before saving a change. New assignments appear as planning items without grade points. You can apply a confirmed date to an existing open assignment or a Brightspace planning reminder. Lecture, lab, and practice changes are saved as course updates.

Use a course RSS link that works outside your Brightspace login session. Feed links and confirmed updates are saved in this browser profile. Treat feed links as private, and disconnect a feed on shared devices. The feed reads recent announcements. Sync runs for the open browser session and does not retrieve Brightspace grades, submissions, or documents. See [D2L’s RSS instructions](https://community.d2l.com/brightspace/kb/articles/1800-subscribe-to-an-announcements-rss-feed).

## Sync Brightspace assignment dates

In the Brightspace **Calendar**, open **Settings**, enable calendar feeds if needed, and choose **Subscribe**. Select one course and copy its link. In the portal, open that course under **Academics → My Courses → Brightspace** and connect it under **Assignment dates**. Use a separate subscription for each course you want to sync.

The portal reads dates published in the Calendar. It checks on entry to Academics and every 15 minutes while the page is visible. Confirmed deadline entries appear under Assignments and in Coming due. Other entries, such as availability dates, appear in the feed panel. A successful refresh replaces the synced dates with the latest feed entries. The subscription and date list are saved in this browser profile. Disconnecting removes both.

For the complete Assignments list, including items without published calendar dates, Binghamton ITS would need to approve and register an app that students can authorize. See [D2L’s calendar instructions](https://community.d2l.com/brightspace/kb/articles/18153-manage-course-events-with-the-calendar-tool) and [Binghamton’s integration support](https://www.binghamton.edu/its/about/teams/technology-support-services/client-support-services/brightspace/).

## Try the desktop Brightspace import

1. Run the portal at `http://localhost:5173` with `npm run dev`.
2. In desktop Chrome, open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select `extensions/brightspace-import` from this repository.
3. Sign in at Binghamton Brightspace and open the course you want. Click **MED Brightspace Import** in Chrome’s extensions menu, then **Import to Portal**. If Chrome reports skipped rows, use **Open review** to continue with the rows it collected.
4. In the portal, enter the preview with a made-up password, choose the matching course, and review the grades and assignments before saving. The import stays in your browser. The extension reads the visible Grades and Assignments tables and leaves course records on Brightspace alone.

## Run locally

```sh
npm install
npm run dev
```

To enable schedule analysis, create an Anthropic API key in the Claude Console (https://console.anthropic.com/). Copy `.env.example` to `.env`, add the key to `ANTHROPIC_API_KEY`, then restart the dev server. The key is read only by the local API and must never use a `VITE_` prefix. `ANTHROPIC_SCHEDULE_MODEL` and `API_PORT` can be overridden in `.env`. The default model is `claude-sonnet-4-6`; check model availability, API billing, and usage limits for your account.

Use any valid email address and a non-empty password to enter the preview dashboard. `npm run build` creates the production bundle, `npm run check:server` type-checks the API, and `npm run lint` runs Oxlint.

## Deploy a private demo on Render

The included `render.yaml` configures one Node web service to build the Vite frontend and serve both the site and `/api` from Express.

1. Push this project to a GitHub repository. Do not commit `.env`; keep the Anthropic key out of source control.
2. In Render, choose **New → Blueprint**, connect the repository, and approve the `prehealth-member-portal` web service from `render.yaml`.
3. In the service environment settings, add `ANTHROPIC_API_KEY` as a secret. The model defaults to `claude-sonnet-4-6`; Render supplies `PORT` automatically.
4. Deploy and wait for `/api/health` to pass. Open the Render service URL, enter any valid email and non-empty password, then test with a non-sensitive schedule file.

The free Render service may sleep when idle, so the first request can take longer. Claude API billing, usage limits, and data-use terms depend on your Anthropic account and policies. A Claude chat subscription does not include API usage. The schedule analysis endpoint is limited to 8 requests per IP every 15 minutes, but there is no real member authentication yet; this is only suitable for a small, trusted test group with non-sensitive data. The sign-in screen accepts any credentials and does not protect the app. Add real authentication and server-side authorization before inviting the public or handling private student data.

## Access control

The sign-in screen is a frontend-only preview. It accepts any valid email and non-empty password; it does not verify membership, store credentials, or protect data. Before using this with real members or private information, connect it to a backend identity provider and enforce authorization on the server. Do not treat client-side visibility as access control.

In development, the API binds to localhost; in production it serves the built app and listens on the host-provided port. The schedule endpoint has a basic per-IP rate limit and upload size/type checks, but no member authentication. AI extraction may misread information; members must review every entry before adding it. University holidays are not currently inferred or verified.

## Redesigned member workspace

See [INTERFACE_NOTES.md](INTERFACE_NOTES.md) for the redesigned shell, dashboard, calendar, academic tools, resource library, community directory, working interactions, and backend dependencies. Run `npm test` for calculation and calendar regression checks. Render builds must use `npm ci --include=dev && npm run build`.
