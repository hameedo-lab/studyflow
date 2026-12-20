export type Status = "not_started" | "in_progress" | "done" | "needs_review";

export const STATUS_LABEL: Record<Status, string> = {
  not_started: "لم يبدأ",
  in_progress: "قيد الدراسة",
  done: "مكتمل",
  needs_review: "يحتاج إلى مراجعة",
};

export interface Item {
  id: string;
  title: string;
  group?: string;
  kind: "single" | "counter";
  status: Status;
  percent: number | null; // used when status is in_progress; null = not entered yet
  total?: number; // counter items
  done?: number; // counter items
  lectures?: number; // lectures needed to finish this chapter
  lecturesDone?: number;
  hours?: number; // study hours estimated to finish it
  target?: string; // target completion date YYYY-MM-DD
  checks?: string[]; // ids of the subject's completion requirements already met
}

export interface Requirement { id: string; label: string }

export interface Subject {
  id: string;
  name: string;
  color: string;
  priority: "high" | "normal";
  items: Item[];
  requirements?: Requirement[]; // what must be done before a chapter counts as complete (editable)
  target?: string; // target completion date for the whole subject
}

export interface AppData {
  version: 1;
  fileName: string;
  subjects: Subject[];
  template: Slot[]; // weekly timetable the daily tasks are generated from
  tasks: Task[];
  generatedDates: string[]; // days whose tasks were already generated, so deleted tasks stay deleted
  logs: StudyLog[];
  timer: TimerState | null;
  examDate: string | null; // YYYY-MM-DD, entered by the user
  reviews: ReviewCard[]; // spaced repetition
  snapshots: Snapshot[]; // one progress reading per day, so progress over time can be charted
  settings: { notify: boolean; leadMin: number; pinned?: string[]; planAt?: string; dailyLimitMin?: number };
}

export type TaskKind = "study" | "break" | "review" | "free";
export type TaskStatus = "pending" | "done" | "postponed" | "missed";
export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  pending: "بانتظار الدراسة", done: "منجزة", postponed: "مؤجلة", missed: "لم تُنجز",
};
export const KIND_LABEL: Record<TaskKind, string> = { study: "دراسة", review: "مراجعة", break: "استراحة", free: "وقت حر" };

export interface Slot { id: string; weekday: number; start: string; end: string; kind: TaskKind; subjectId: string | null; title: string }
export interface Task { id: string; date: string; start: string; end: string; kind: TaskKind; subjectId: string | null; title: string; status: TaskStatus; itemId?: string }
export interface StudyLog { id: string; date: string; subjectId: string | null; taskId: string | null; seconds: number }
export interface TimerState { taskId: string; subjectId: string | null; accMs: number; runningSince: number | null }

/** Units of work finished vs. total for one item. */
export function itemProgress(i: Item): { done: number; total: number } {
  if (i.kind === "counter") return { done: i.done ?? 0, total: i.total ?? 0 };
  if (i.status === "done" || i.status === "needs_review") return { done: 1, total: 1 };
  if (i.status === "in_progress") return { done: (i.percent ?? 0) / 100, total: 1 };
  return { done: 0, total: 1 };
}

export function subjectProgress(s: Subject): number {
  return progressOf(s.items);
}

export function overallProgress(d: AppData): number {
  return progressOf(d.subjects.flatMap((s) => s.items));
}

function progressOf(items: Item[]): number {
  let done = 0;
  let total = 0;
  for (const i of items) {
    const p = itemProgress(i);
    done += p.done;
    total += p.total;
  }
  return total === 0 ? 0 : Math.round((done / total) * 100);
}

export const uid = (prefix: string) => prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

export interface Snapshot { date: string; overall: number }

export type Rating = "forgot" | "hard" | "good" | "easy";
export interface ReviewCard {
  id: string; subjectId: string | null; itemId?: string; title: string; note?: string;
  interval: number; // days until the next review, after the last rating
  due: string; // YYYY-MM-DD
  added: string; history: { date: string; rating: Rating }[];
}
