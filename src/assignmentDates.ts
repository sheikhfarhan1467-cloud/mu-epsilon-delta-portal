import { dateLabel } from "./portalData";
export function assignmentTime(value: string) {
  const timestamp = Date.parse(
    /^\d{4}-/.test(value) ? `${value}T12:00:00` : `${value} 2026 12:00:00`,
  );
  return Number.isFinite(timestamp) ? timestamp : Infinity;
}
export function displayDue(value: string) {
  return /^\d{4}-/.test(value) ? dateLabel(value) : value;
}
