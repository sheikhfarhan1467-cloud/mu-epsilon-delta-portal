import { useEffect, useRef, useState, type FormEvent } from "react";
import AcademicWorkspace from "./AcademicWorkspace";
import CalendarWorkspace from "./CalendarWorkspace";
import {
  Announcements,
  Community,
  Dashboard,
  Opportunities,
  Requirements,
  ResourceLibrary,
} from "./WorkspaceViews";
import {
  announcements,
  navigation,
  resources,
  members,
  events,
  type Section,
} from "./portalData";
import { Icon, Modal } from "./components/ui";
import { isStringArray, useLocal } from "./storage";
import type { ScheduledClass } from "./academicData";
import { importNonce } from "./brightspaceImportTypes";
import "./App.css";
import "./Workspace.css";

function validSchedule(value: unknown) {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        item &&
        [
          "id",
          "courseCode",
          "courseName",
          "section",
          "professor",
          "meetingType",
          "startTime",
          "endTime",
          "location",
        ].every((key) => typeof item[key] === "string") &&
        isStringArray(item.days),
    )
  );
}
function App() {
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [email, setEmail] = useState("");
  const [activeSection, setActiveSection] = useState<Section>("Overview");
  const [collapsed, setCollapsed] = useLocal(
    "prehealth.sidebar.collapsed",
    false,
    (value) => typeof value === "boolean",
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [readNotifications, setReadNotifications] = useLocal<string[]>(
    "prehealth.notifications.read.v1",
    [],
    isStringArray,
  );
  const [rsvps, setRsvps, rsvpError] = useLocal<string[]>(
    "prehealth.rsvps.v1",
    [],
    isStringArray,
  );
  const [savedResources, setSavedResources, bookmarkError] = useLocal<string[]>(
    "prehealth.bookmarks.v1",
    [],
    isStringArray,
  );
  const [scheduledClasses, setScheduledClasses, scheduleError] = useLocal<
    ScheduledClass[]
  >("prehealth.academic.schedule.v1", [], validSchedule);
  const sidebarRef = useRef<HTMLElement>(null);
  const mobileMoreRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!mobileOpen) return;
    const sidebar = sidebarRef.current;
    const returnTarget = mobileMoreRef.current;
    const buttons = () =>
      Array.from(
        sidebar?.querySelectorAll<HTMLButtonElement>("button") ?? [],
      ).filter((button) => button.getClientRects().length > 0);
    buttons()[0]?.focus();
    const listener = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const items = buttons();
      const first = items[0];
      const last = items.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", listener);
    return () => {
      document.removeEventListener("keydown", listener);
      returnTarget?.focus();
    };
  }, [mobileOpen]);
  const headingRef = useRef<HTMLDivElement>(null);
  const changedSection = useRef(false);
  function navigate(section: Section) {
    changedSection.current = true;
    setActiveSection(section);
    setMobileOpen(false);
    setSearchOpen(false);
    setNotificationsOpen(false);
    setProfileOpen(false);
    setQuery("");
  }
  useEffect(() => {
    if (changedSection.current) {
      headingRef.current?.focus();
      changedSection.current = false;
    }
  }, [activeSection]);
  useEffect(() => {
    if (!isSignedIn) return;
    const listener = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setNotificationsOpen(false);
        setProfileOpen(false);
        setSearchOpen((current) => !current);
      }
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [isSignedIn]);
  function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (importNonce(window.location.hash)) setActiveSection("Academics");
    setIsSignedIn(true);
  }
  function toggleRsvp(id: string) {
    setRsvps((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  }
  function toggleSaved(id: string) {
    setSavedResources((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  }
  function signOut() {
    setProfileOpen(false);
    setIsSignedIn(false);
    setEmail("");
    setActiveSection("Overview");
  }
  const name = email.split("@")[0]?.split(/[._-]/)[0] || "Member";
  const searchItems = [
    ...navigation.map((item) => ({
      title: item.label,
      detail: item.group,
      section: item.section,
    })),
    ...resources.map((item) => ({
      title: item.title,
      detail: `Resource · ${item.course}`,
      section: "Resources" as Section,
    })),
    ...members.map((item) => ({
      title: item.name,
      detail: `Member · ${item.role}`,
      section: "Members" as Section,
    })),
    ...events.map((item) => ({
      title: item.title,
      detail: `Event · ${item.date}`,
      section: "Calendar" as Section,
    })),
    ...announcements.map((item) => ({
      title: item.title,
      detail: "Announcement",
      section: "Announcements" as Section,
    })),
  ].filter((item) =>
    `${item.title} ${item.detail} ${item.section}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  if (!isSignedIn)
    return (
      <div className="login-shell">
        <aside className="welcome-panel">
          <div className="brand-lockup brand-lockup-light">
            <span className="crest" aria-hidden="true">
              M<span>ED</span>
            </span>
            <span className="brand-name">
              MU EPSILON DELTA
              <br />
              <small>PRE-HEALTH FRATERNITY</small>
            </span>
          </div>
          <div className="welcome-copy">
            <p className="eyebrow eyebrow-gold">
              MU EPSILON DELTA · MEMBER COMMUNITY
            </p>
            <h1>
              For the care
              <br />
              you&apos;ll give
              <br />
              <em>tomorrow.</em>
            </h1>
            <p className="welcome-description">
              A place to learn alongside people who believe medicine is built on
              more than science.
            </p>
          </div>
          <div className="welcome-bottom">
            <span className="gold-rule" />
            <p>
              LEARN WITH PURPOSE <span>·</span> SERVE WITH HEART
            </p>
          </div>
          <div className="panel-mark" aria-hidden="true">
            ΜΕΔ
          </div>
        </aside>

        <main className="login-main">
          <div className="login-topline">
            <span>BINGHAMTON UNIVERSITY</span>
            <span className="term-indicator">
              <i /> FALL 2026
            </span>
          </div>
          <section className="login-form-wrap" aria-labelledby="login-heading">
            <div className="login-icon">
              <Icon name="academic" />
            </div>
            <p className="eyebrow">YOUR CHAPTER, IN ONE PLACE</p>
            <h2 id="login-heading">Welcome back.</h2>
            <p className="login-intro">
              Sign in to connect with your chapter and keep your next step in
              medicine close.
            </p>
            <form className="sign-in-form" onSubmit={signIn}>
              <label htmlFor="member-email">Member email</label>
              <input
                id="member-email"
                type="email"
                autoComplete="email"
                placeholder="you@university.edu"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
              <label htmlFor="member-password">Password</label>
              <input
                id="member-password"
                type="password"
                autoComplete="off"
                placeholder="Use a made-up password"
                required
              />
              <button className="primary-button sign-in-button" type="submit">
                Enter workspace preview
              </button>
            </form>
            <p className="access-note">
              <Icon name="academic" /> Demo access: any valid email and a
              made-up password. Authentication is not connected.
            </p>
          </section>
          <footer className="login-footer">
            <span>© 2026 MU EPSILON DELTA</span>
            <span>MEMBER PREVIEW · AUTHENTICATION NOT CONNECTED</span>
          </footer>
        </main>
      </div>
    );
  return (
    <div className={`member-app ${collapsed ? "sidebar-collapsed" : ""}`}>
      <a className="skip-link" href="#workspace-main">
        Skip to content
      </a>
      <aside
        ref={sidebarRef}
        className={`workspace-sidebar ${mobileOpen ? "mobile-open" : ""}`}
        aria-label="Chapter navigation"
      >
        <div className="sidebar-identity">
          <span className="monogram" aria-hidden="true">
            ΜΕΔ
          </span>
          <div className="sidebar-copy">
            <strong>Mu Epsilon Delta</strong>
            <small>Binghamton University</small>
          </div>
          <button
            className="icon-control sidebar-collapse"
            onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
          >
            <Icon name="menu" />
          </button>
          <button
            className="icon-control mobile-close"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          >
            <Icon name="close" />
          </button>
        </div>
        <div className="sidebar-chapter sidebar-copy">
          <span className="kicker">MEMBER WORKSPACE</span>
          <p>
            Learn with purpose.
            <br />
            Serve with heart.
          </p>
        </div>
        <nav>
          {["Workspace", "Academic & Career", "Chapter"].map((group) => (
            <div className="navigation-group" key={group}>
              <p className="sidebar-copy">{group}</p>
              {navigation
                .filter((item) => item.group === group)
                .map((item) => (
                  <button
                    key={item.section}
                    className={`workspace-nav-item ${activeSection === item.section ? "active" : ""}`}
                    aria-current={
                      activeSection === item.section ? "page" : undefined
                    }
                    aria-label={item.label}
                    title={collapsed ? item.label : undefined}
                    onClick={() => navigate(item.section)}
                  >
                    <Icon name={item.icon} />
                    <span className="sidebar-copy">{item.label}</span>
                    {item.section === "Announcements" && (
                      <span className="nav-badge sidebar-copy">
                        {announcements.length}
                      </span>
                    )}
                  </button>
                ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-foot">
          <span className="badge sidebar-copy">Member preview</span>
          <p className="sidebar-copy">
            Made for the care
            <br />
            you’ll give tomorrow.
          </p>
          <button
            className="workspace-nav-item"
            aria-label="Sign out of preview"
            onClick={signOut}
          >
            <Icon name="logout" />
            <span className="sidebar-copy">Leave preview</span>
          </button>
        </div>
      </aside>
      {mobileOpen && (
        <button
          className="mobile-scrim"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <div className="workspace-body" inert={mobileOpen}>
        <header className="workspace-topbar">
          <div className="breadcrumb">
            <span>Member workspace</span>
            <Icon name="chevron" />
            <strong>
              {navigation.find((item) => item.section === activeSection)?.label}
            </strong>
          </div>
          <div className="topbar-actions">
            <button
              className="global-search"
              onClick={() => setSearchOpen(true)}
              aria-label="Search workspace (Command or Control K)"
            >
              <Icon name="search" />
              <span>Search workspace</span>
              <kbd>⌘ K</kbd>
            </button>
            <label className="semester-control">
              <span className="sr-only">Semester</span>
              <select defaultValue="fall-2026">
                <option value="fall-2026">Fall 2026</option>
                <option disabled>Spring 2027 · not available</option>
              </select>
            </label>
            <button
              className="icon-control notification-trigger"
              onClick={() => setNotificationsOpen(true)}
              aria-label={`Notifications, ${announcements.filter((item) => !readNotifications.includes(item.id)).length} unread sample announcements`}
            >
              <Icon name="bell" />
              {announcements.some(
                (item) => !readNotifications.includes(item.id),
              ) && <span className="unread-dot" />}
            </button>
            <button
              className="profile-trigger"
              onClick={() => setProfileOpen(true)}
              aria-label="Open profile menu"
            >
              {name.slice(0, 1).toUpperCase()}
            </button>
          </div>
        </header>
        <main
          id="workspace-main"
          className="workspace-content"
          ref={headingRef}
          tabIndex={-1}
        >
          <div className="demo-banner">
            <span className="badge">Workspace preview</span>
            <span>
              Sample chapter data · personal changes save in this browser ·
              membership is not verified
            </span>
          </div>
          {(rsvpError || bookmarkError || scheduleError) && (
            <p role="alert" className="preview-note">
              Browser storage is unavailable. Your changes will last only for
              this session.
            </p>
          )}
          {activeSection === "Overview" && (
            <Dashboard
              name={name}
              rsvps={rsvps}
              toggleRsvp={toggleRsvp}
              navigate={navigate}
            />
          )}
          {activeSection === "Calendar" && (
            <CalendarWorkspace
              classes={scheduledClasses}
              rsvps={rsvps}
              toggleRsvp={toggleRsvp}
            />
          )}
          {activeSection === "Academics" && (
            <AcademicWorkspace
              scheduledClasses={scheduledClasses}
              onAddClasses={(classes) =>
                setScheduledClasses((current) => [...current, ...classes])
              }
              onRemoveClass={(id) =>
                setScheduledClasses((current) =>
                  current.filter((item) => item.id !== id),
                )
              }
            />
          )}
          {activeSection === "Announcements" && <Announcements />}
          {activeSection === "Requirements" && <Requirements />}
          {activeSection === "Resources" && (
            <ResourceLibrary saved={savedResources} toggleSaved={toggleSaved} />
          )}
          {activeSection === "Members" && <Community />}
          {activeSection === "Leadership" && <Community leadership />}
          {activeSection === "Opportunities" && <Opportunities />}
          <footer className="workspace-footer">
            <span>MU EPSILON DELTA · BINGHAMTON UNIVERSITY</span>
            <span>Built on service. Growing through community.</span>
          </footer>
        </main>
      </div>
      <nav
        className="mobile-bottom-nav"
        aria-label="Quick navigation"
        inert={mobileOpen}
      >
        {navigation
          .filter((item) =>
            ["Overview", "Calendar", "Academics"].includes(item.section),
          )
          .map((item) => (
            <button
              key={item.section}
              aria-current={activeSection === item.section ? "page" : undefined}
              onClick={() => navigate(item.section)}
            >
              <Icon name={item.icon} />
              <span>
                {item.section === "Calendar" ? "Calendar" : item.label}
              </span>
            </button>
          ))}
        <button onClick={() => setSearchOpen(true)}>
          <Icon name="search" />
          <span>Search</span>
        </button>
        <button
          ref={mobileMoreRef}
          onClick={() => setMobileOpen(true)}
          aria-expanded={mobileOpen}
        >
          <Icon name="menu" />
          <span>More</span>
        </button>
      </nav>
      {searchOpen && (
        <Modal
          title="Search workspace"
          onClose={() => {
            setSearchOpen(false);
            setQuery("");
          }}
        >
          <label className="search-field command-input">
            <Icon name="search" />
            <span className="sr-only">
              Search pages, sample members, events, and guides
            </span>
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Pages, people, resources…"
              onKeyDown={(event) => {
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  event.currentTarget
                    .closest("dialog")
                    ?.querySelector<HTMLButtonElement>(
                      ".command-results button",
                    )
                    ?.focus();
                }
              }}
            />
          </label>
          <p className="muted">
            Navigate pages and sample chapter content. Private grades and
            documents are excluded.
          </p>
          <div
            className="command-results"
            onKeyDown={(event) => {
              if (!["ArrowDown", "ArrowUp"].includes(event.key)) return;
              const buttons = Array.from(
                event.currentTarget.querySelectorAll("button"),
              );
              const index = buttons.indexOf(
                document.activeElement as HTMLButtonElement,
              );
              event.preventDefault();
              buttons[
                (index +
                  (event.key === "ArrowDown" ? 1 : -1) +
                  buttons.length) %
                  buttons.length
              ]?.focus();
            }}
          >
            {searchItems.map((item) => (
              <button
                key={`${item.section}-${item.title}`}
                onClick={() => navigate(item.section)}
              >
                <span>{item.title}</span>
                <small>{item.detail}</small>
              </button>
            ))}
            {!searchItems.length && (
              <p className="empty-copy">
                No results. Try a page name, course code, or member name.
              </p>
            )}
          </div>
        </Modal>
      )}
      {notificationsOpen && (
        <Modal
          title="Notification center"
          onClose={() => setNotificationsOpen(false)}
        >
          <p className="preview-note">
            Sample announcement feed · no email or push delivery.
          </p>
          <button
            className="link-button"
            onClick={() =>
              setReadNotifications(announcements.map((item) => item.id))
            }
          >
            Mark all as read locally
          </button>
          {announcements.map((item) => (
            <article className="notification-item" key={item.id}>
              <h3>{item.title}</h3>
              <p>{item.body}</p>
              <button
                className="link-button"
                onClick={() => {
                  setReadNotifications((current) => [
                    ...new Set([...current, item.id]),
                  ]);
                  navigate("Announcements");
                }}
              >
                {readNotifications.includes(item.id)
                  ? "Read announcement"
                  : "Read unread announcement"}
              </button>
            </article>
          ))}
        </Modal>
      )}
      {profileOpen && (
        <Modal
          className="profile-popover"
          title="Your workspace"
          onClose={() => setProfileOpen(false)}
        >
          <div className="profile-summary">
            <span className="member-initials">{name[0]?.toUpperCase()}</span>
            <div>
              <strong>{name}</strong>
              <p>{email}</p>
              <span className="badge">Unverified preview session</span>
            </div>
          </div>
          <details className="privacy-details">
            <summary>Privacy & profile settings</summary>
            <p>
              Academic information and priorities stay in this browser. Signing
              out does not erase browser data. This is shared-device storage,
              not an authenticated private account.
            </p>
            <p>
              Directory contact visibility is hidden. Profile editing, contact
              sharing, membership verification, and administration remain
              unavailable until real authentication and server authorization are
              connected.
            </p>
          </details>
          <button className="button" onClick={signOut}>
            <Icon name="logout" />
            Leave preview
          </button>
        </Modal>
      )}
    </div>
  );
}
export default App;
