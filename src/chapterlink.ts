import type { AppData, Item, Subject, Task } from "./types";

export type Outcome =
  | { kind: "complete" }
  | { kind: "partial"; percent: number | null }
  | { kind: "review" }
  | { kind: "none" }
  | { kind: "add"; n: number };

const subjectOf = (d: AppData, t: Task) => d.subjects.find((s) => s.id === t.subjectId);
/** The chapter or topic a task is linked to, if it still exists. */
export const itemOf = (d: AppData, t: Task): Item | undefined => subjectOf(d, t)?.items.find((i) => i.id === t.itemId);

/** The next thing to study in a subject: what is in progress, else the first not started, else an unfinished counter. */
export function suggestItem(s: Subject | undefined): Item | undefined {
  if (!s) return undefined;
  const singles = s.items.filter((i) => i.kind === "single");
  return singles.find((i) => i.status === "in_progress")
    ?? singles.find((i) => i.status === "not_started")
    ?? s.items.find((i) => i.kind === "counter" && (i.done ?? 0) < (i.total ?? 0))
    ?? singles.find((i) => i.status === "needs_review");
}

export const setTaskItem = (d: AppData, taskId: string, itemId: string | undefined): AppData =>
  ({ ...d, tasks: d.tasks.map((t) => (t.id === taskId ? { ...t, itemId } : t)) });

/** Records what the user achieved on a chapter after a session. Completion is never assumed. */
export function applyOutcome(d: AppData, subjectId: string, itemId: string, o: Outcome): AppData {
  if (o.kind === "none") return d;
  const subjects = d.subjects.map((s) => s.id !== subjectId ? s : {
    ...s,
    items: s.items.map((i): Item => {
      if (i.id !== itemId) return i;
      if (i.kind === "counter") return o.kind === "add" ? { ...i, done: Math.min(i.total ?? 0, Math.max(0, (i.done ?? 0) + o.n)) } : i;
      if (o.kind === "complete") return { ...i, status: "done", percent: null };
      if (o.kind === "review") return { ...i, status: "needs_review", percent: null };
      if (o.kind === "partial") return { ...i, status: "in_progress", percent: o.percent ?? (i.status === "in_progress" ? i.percent : null) };
      return i;
    }),
  });
  return { ...d, subjects };
}

// ---- completion requirements ----
export const reqsOf = (s: Subject) => s.requirements ?? [];
/** Requirements already met for a chapter. A chapter marked complete before requirements existed counts as having met them all. */
export function checksOf(s: Subject, i: Item): string[] {
  const ids = reqsOf(s).map((r) => r.id);
  if (i.checks) return i.checks.filter((id) => ids.includes(id));
  return i.status === "done" || i.status === "needs_review" ? ids : [];
}
/** Updates the met requirements; the status follows from them (all met = complete, some = in progress). */
export function setChecks(s: Subject, itemId: string, checks: string[], review: boolean): Subject {
  const total = reqsOf(s).length;
  return {
    ...s,
    items: s.items.map((i): Item => {
      if (i.id !== itemId || i.kind !== "single" || total === 0) return i;
      const n = checks.length;
      const status = n === 0 ? "not_started" : n >= total ? (review ? "needs_review" : "done") : "in_progress";
      return { ...i, checks, status, percent: status === "in_progress" ? Math.round((n / total) * 100) : null };
    }),
  };
}
export function addLectures(d: AppData, subjectId: string, itemId: string, n: number): AppData {
  if (!(n > 0)) return d;
  return { ...d, subjects: d.subjects.map((s) => s.id !== subjectId ? s : { ...s, items: s.items.map((i) => i.id === itemId && i.lectures ? { ...i, lecturesDone: Math.min(i.lectures, (i.lecturesDone ?? 0) + n) } : i) }) };
}
