import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateGrade,
  categoryResult,
  initialCourses,
  letterGrade,
  neededScore,
  type Course,
} from "../src/academicData.ts";
const close = (actual: number | null, expected: number) =>
  assert.ok(
    actual !== null && Math.abs(actual - expected) < 1e-8,
    `${actual} != ${expected}`,
  );
const course: Course = {
  id: "test",
  code: "TEST",
  name: "Test",
  instructor: "Test",
  location: "",
  days: "",
  time: "",
  categories: [
    { name: "Exams", weight: 60, dropLowest: 0 },
    { name: "Quiz", weight: 40, dropLowest: 1 },
  ],
  gradedItems: [
    {
      id: "e",
      title: "Exam",
      category: "Exams",
      score: 80,
      possible: 100,
      dueDate: "",
    },
    {
      id: "q1",
      title: "Quiz 1",
      category: "Quiz",
      score: 5,
      possible: 10,
      dueDate: "",
    },
    {
      id: "q2",
      title: "Quiz 2",
      category: "Quiz",
      score: 18,
      possible: 20,
      dueDate: "",
    },
  ],
};
test("weights categories, drops the lowest percentage, and pools retained points", () => {
  close(calculateGrade(course), 84);
  assert.deepEqual(categoryResult(course, course.categories[1]), {
    percent: 90,
    dropped: 1,
    counted: 1,
  });
});
test("sample course projections retain existing results", () => {
  [88.875, 82.8, 90.5].forEach((expected, index) =>
    close(calculateGrade(initialCourses[index]), expected),
  );
});
test("ungraded categories normalize, pending work does not become zero", () => {
  close(
    calculateGrade({ ...course, gradedItems: course.gradedItems.slice(0, 1) }),
    80,
  );
  assert.equal(calculateGrade({ ...course, gradedItems: [] }), null);
});
test("drop rules always retain one valid score", () => {
  const single = {
    ...course,
    categories: [{ name: "Quiz", weight: 100, dropLowest: 3 }],
    gradedItems: course.gradedItems.slice(1, 2),
  };
  close(calculateGrade(single), 50);
  close(
    calculateGrade({
      ...single,
      gradedItems: [
        ...single.gradedItems,
        { ...single.gradedItems[0], possible: 0 },
      ],
    }),
    50,
  );
});
test("target score reaches the target and detects impossible goals", () => {
  const needed = neededScore(course, "Exams", 100, 85);
  assert.notEqual(needed, null);
  assert.ok(
    (calculateGrade(course, {
      category: "Exams",
      score: needed!,
      possible: 100,
    }) ?? 0) >= 85,
  );
  assert.equal(neededScore(course, "Exams", 1, 100), null);
});
test("zero target can require zero; invalid scenario input is rejected", () => {
  assert.equal(neededScore(course, "Exams", 100, 0), 0);
  for (const value of [NaN, Infinity, 0, -1])
    assert.equal(neededScore(course, "Exams", value, 90), null);
  assert.equal(neededScore(course, "missing", 100, 90), null);
  assert.equal(neededScore(course, "Exams", 100, NaN), null);
});
test("grade functions leave recorded work untouched", () => {
  const before = JSON.stringify(course);
  calculateGrade(course, { category: "Quiz", score: 10, possible: 10 });
  neededScore(course, "Quiz", 10, 90);
  assert.equal(JSON.stringify(course), before);
});
test("letter boundaries and ungraded display", () => {
  assert.equal(letterGrade(null), "—");
  assert.equal(letterGrade(93), "A");
  assert.equal(letterGrade(90), "A−");
  assert.equal(letterGrade(59.9), "F");
});

test("local data validation rejects malformed academic records", async () => {
  const { validCourses, validTasks } =
    await import("../src/academicValidation.ts");
  assert.equal(validCourses(initialCourses), true);
  assert.equal(validCourses([]), false);
  assert.equal(validCourses([{ id: "broken", categories: [] }]), false);
  assert.equal(
    validCourses([
      {
        ...course,
        gradedItems: [{ ...course.gradedItems[0], possible: null }],
      },
    ]),
    false,
  );
  assert.equal(validTasks([{ title: "missing fields" }]), false);
});
