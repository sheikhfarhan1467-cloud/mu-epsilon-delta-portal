import { useEffect, useId, useRef, type ReactNode } from "react";

export type IconName =
  | "home"
  | "calendar"
  | "book"
  | "users"
  | "academic"
  | "search"
  | "bell"
  | "menu"
  | "close"
  | "chevron"
  | "check"
  | "briefcase"
  | "flag"
  | "megaphone"
  | "download"
  | "logout";
const paths: Record<IconName, string> = {
  home: "M3 10 12 3l9 7v11h-6v-7H9v7H3z",
  calendar: "M7 3v4m10-4v4M3 10h18M4 5h16v16H4z",
  book: "M3 4h6l3 2 3-2h6v16h-6l-3 2-3-2H3zM12 6v16",
  users:
    "M3 21v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8m8 3a4 4 0 0 1 4 4v3m-4-18a4 4 0 0 1 0 8",
  academic: "m2 9 10-5 10 5-10 5L2 9zm4 3v6c4 3 8 3 12 0v-6m4-3v8",
  search: "m16 16 5 5M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16",
  bell: "M5 17h14l-2-4V9a5 5 0 0 0-10 0v4l-2 4zm5 3h4",
  menu: "M4 6h16M4 12h16M4 18h16",
  close: "m6 6 12 12M6 18 18 6",
  chevron: "m9 5 7 7-7 7",
  check: "m5 12 4 4L19 6",
  briefcase: "M8 6V3h8v3M3 7h18v14H3zM3 12h18M10 12v3h4v-3",
  flag: "M5 22V3h14l-3 5 3 5H5",
  megaphone: "m3 9 16-5v16L3 15V9zm2 7 2 5h4l-2-4",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
  logout: "M10 3H3v18h7m4-15 6 6-6 6m-6-6h12",
};
export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      className="ui-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
export function PageHeading({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <header className="workspace-heading">
      <div>
        <p className="kicker">{eyebrow}</p>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {children}
    </header>
  );
}
export function Panel({
  title,
  eyebrow,
  action,
  children,
  className = "",
}: {
  title: string;
  eyebrow?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel ${className}`}>
      <header className="panel-heading">
        <div>
          {eyebrow && <p className="kicker">{eyebrow}</p>}
          <h2>{title}</h2>
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}
export function Modal({
  className = "",
  title,
  onClose,
  children,
}: {
  className?: string;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const titleId = useId();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`workspace-dialog ${className}`}
      aria-labelledby={titleId}
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          const box = event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < box.left ||
            event.clientX > box.right ||
            event.clientY < box.top ||
            event.clientY > box.bottom
          )
            onClose();
        }
      }}
    >
      <header>
        <h2 id={titleId}>{title}</h2>
        <button
          className="icon-control"
          onClick={onClose}
          aria-label="Close dialog"
        >
          <Icon name="close" />
        </button>
      </header>
      {children}
    </dialog>
  );
}
export function Progress({
  label,
  value,
  max,
  unit = "",
}: {
  label: string;
  value: number;
  max: number;
  unit?: string;
}) {
  return (
    <div className="progress-item">
      <div>
        <span>{label}</span>
        <strong>
          {value} / {max} {unit}
        </strong>
      </div>
      <progress aria-label={label} value={value} max={max} />
    </div>
  );
}
