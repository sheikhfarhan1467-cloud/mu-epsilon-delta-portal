function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
const text = (item: Record<string, unknown>, keys: string[]) =>
  keys.every((key) => typeof item[key] === "string");
const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
export function validCourses(value: unknown) {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every(
      (item) =>
        record(item) &&
        text(item, [
          "id",
          "code",
          "name",
          "instructor",
          "location",
          "days",
          "time",
        ]) &&
        Array.isArray(item.categories) &&
        item.categories.length > 0 &&
        item.categories.every(
          (category) =>
            record(category) &&
            typeof category.name === "string" &&
            finite(category.weight) &&
            category.weight >= 0 &&
            finite(category.dropLowest) &&
            Number.isInteger(category.dropLowest) &&
            category.dropLowest >= 0,
        ) &&
        Array.isArray(item.gradedItems) &&
        item.gradedItems.every(
          (score) =>
            record(score) &&
            text(score, ["id", "title", "category", "dueDate"]) &&
            finite(score.score) &&
            finite(score.possible) &&
            score.possible > 0,
        ),
    )
  );
}
export function validTasks(value: unknown) {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        record(item) &&
        text(item, ["id", "courseId", "title", "category", "dueDate"]) &&
        (item.possible === null ||
          (finite(item.possible) && item.possible > 0)) &&
        (item.completed === undefined || typeof item.completed === "boolean"),
    )
  );
}
