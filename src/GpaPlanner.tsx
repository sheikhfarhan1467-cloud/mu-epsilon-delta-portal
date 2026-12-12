import { useState } from "react";
import type { Course } from "./academicData";
export default function GpaPlanner({ courses }: { courses: Course[] }) {
  const [rows, setRows] = useState<
    Record<string, { credits: string; points: string }>
  >({});
  const configured = courses.map((course) => ({
    course,
    credits: Number(rows[course.id]?.credits || 0),
    points: Number(rows[course.id]?.points ?? "NaN"),
  }));
  const valid = configured.filter(
    (row) =>
      Number.isFinite(row.credits) &&
      row.credits > 0 &&
      Number.isFinite(row.points),
  );
  const credits = valid.reduce((sum, row) => sum + row.credits, 0);
  const gpa =
    credits > 0
      ? valid.reduce((sum, row) => sum + row.credits * row.points, 0) / credits
      : null;
  function update(id: string, field: "credits" | "points", value: string) {
    setRows((current) => ({
      ...current,
      [id]: {
        credits: current[id]?.credits ?? "",
        points: current[id]?.points ?? "",
        [field]: value,
      },
    }));
  }
  return (
    <section className="academic-panel">
      <div className="academic-panel-heading">
        <div>
          <p className="eyebrow">PERSONAL PLANNING SCENARIO</p>
          <h2>Explore a term GPA</h2>
        </div>
      </div>
      <p className="grade-caveat">
        Enter your own credits and expected grade points (0–4). This is an
        unofficial scenario, not Binghamton’s verified grading policy or a
        cumulative GPA. Blank courses are excluded; values are not saved.
      </p>
      {courses.map((course) => (
        <div className="gpa-grid" key={course.id}>
          <strong>{course.code}</strong>
          <label>
            Credits
            <input
              type="number"
              min="0"
              max="30"
              step="0.5"
              value={rows[course.id]?.credits ?? ""}
              placeholder="e.g. 4"
              onChange={(event) =>
                update(course.id, "credits", event.target.value)
              }
            />
          </label>
          <label>
            Expected grade points
            <select
              value={rows[course.id]?.points ?? ""}
              onChange={(event) =>
                update(course.id, "points", event.target.value)
              }
            >
              <option value="">Choose points</option>
              {[4, 3.7, 3.3, 3, 2.7, 2.3, 2, 1.7, 1.3, 1, 0].map((points) => (
                <option key={points} value={points}>
                  {points.toFixed(1)}
                </option>
              ))}
            </select>
          </label>
        </div>
      ))}
      <p className="scenario-answer" aria-live="polite">
        <strong>
          {gpa === null
            ? "Add credits and grade points"
            : `${gpa.toFixed(2)} scenario GPA`}
        </strong>
        <span>
          {credits} credits across {valid.length} courses included
        </span>
      </p>
    </section>
  );
}
