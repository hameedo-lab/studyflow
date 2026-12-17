import { uid } from "./types";
import type { AppData, Slot, Task, TaskKind, TaskStatus, TimerState } from "./types";

export const pad = (n: number) => String(n).padStart(2, "0");
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const toMin = (hm: string) => { const [h, m] = hm.split(":").map(Number); return h * 60 + m; };
export const minOf = (d: Date) => d.getHours() * 60 + d.getMinutes();
export const fmt = (sec: number) => `${pad(Math.floor(sec / 3600))}:${pad(Math.floor((sec % 3600) / 60))}:${pad(sec % 60)}`;
export const hm = (sec: number) => { const h = Math.floor(sec / 3600); const m = Math.floor((sec % 3600) / 60); return h ? `${h} س ${m} د` : `${m} د`; };
export const isStudy = (t: Task) => t.kind === "study" || t.kind === "review";
export const isLate = (t: Task, today: string, nowMin: number) =>
  isStudy(t) && t.status !== "done" && (t.date < today || t.status !== "pending" || (t.date === today && toMin(t.end) <= nowMin));
export const overlaps = (a: { date: string; start: string; end: string }, b: { date: string; start: string; end: string }) =>
  a.date === b.date && toMin(a.start) < toMin(b.end) && toMin(b.start) < toMin(a.end);

const NAMES: Record<string, string> = { math: "الرياضيات", physics: "الفيزياء", chem: "الكيمياء", bio: "الأحياء", english: "الإنكليزي", arabic: "العربي", islamic: "الإسلامية" };
// JS weekday: 6 = Saturday, 0 = Sunday ... 4 = Thursday. Friday has no fixed slots on purpose.
const FOURTH_FIFTH: Record<number, [string, string]> = {
  6: ["bio", "arabic"], 0: ["english", "islamic"], 1: ["arabic", "bio"],
  2: ["english", "islamic"], 3: ["bio", "arabic"], 4: ["english", "arabic"],
};

export function seedTemplate(): Slot[] {
  const out: Slot[] = [];
  for (const wd of [6, 0, 1, 2, 3, 4]) {
    const [a, b] = FOURTH_FIFTH[wd];
    const rows: [string, string, TaskKind, string | null, string][] = [
      ["13:00", "14:30", "break", null, "الغداء والراحة"],
      ["14:30", "16:00", "study", "math", NAMES.math],
      ["16:00", "16:15", "break", null, "استراحة"],
      ["16:15", "17:25", "study", "physics", NAMES.physics],
      ["17:25", "17:40", "break", null, "استراحة"],
      ["17:40", "18:50", "study", "chem", NAMES.chem],
      ["18:50", "19:30", "break", null, "راحة وطعام"],
      ["19:30", "20:20", "study", a, NAMES[a]],
      ["20:20", "20:35", "break", null, "استراحة"],
      ["20:35", "21:25", "study", b, NAMES[b]],
      ["21:25", "21:40", "break", null, "استراحة"],
      ["21:40", "22:10", "review", null, "مراجعة أخطاء اليوم"],
      ["22:10", "24:00", "free", null, "وقت حر والاستعداد للنوم"],
    ];
    rows.forEach(([start, end, kind, subjectId, title], i) => out.push({ id: `w${wd}-${i}`, weekday: wd, start, end, kind, subjectId, title }));
  }
  return out;
}

/** Creates the tasks of the next `days` days from the weekly template, once per day. */
export function ensureTasks(d: AppData, from: Date, days = 14): AppData {
  const tasks = [...d.tasks];
  const gen = [...d.generatedDates];
  let changed = false;
  for (let k = 0; k < days; k++) {
    const dt = new Date(from.getFullYear(), from.getMonth(), from.getDate() + k);
    const key = ymd(dt);
    if (gen.includes(key)) continue;
    gen.push(key);
    changed = true;
    for (const s of d.template.filter((x) => x.weekday === dt.getDay())) {
      tasks.push({ id: uid("t"), date: key, start: s.start, end: s.end, kind: s.kind, subjectId: s.subjectId, title: s.title, status: "pending" });
    }
  }
  return changed ? { ...d, tasks, generatedDates: gen } : d;
}

// ---- timer: based on timestamps, so closing the app never loses time ----
export const timerSec = (t: TimerState, nowMs: number) =>
  Math.floor((t.accMs + (t.runningSince === null ? 0 : nowMs - t.runningSince)) / 1000);

export function finishTimer(d: AppData, nowMs: number): AppData {
  const t = d.timer;
  if (!t) return d;
  const seconds = timerSec(t, nowMs);
  const logs = seconds >= 1 ? [...d.logs, { id: uid("l"), date: ymd(new Date(nowMs)), subjectId: t.subjectId, taskId: t.taskId, seconds }] : d.logs;
  return { ...d, logs, timer: null };
}
export function startTimer(d: AppData, task: Task, nowMs: number): AppData {
  return { ...finishTimer(d, nowMs), timer: { taskId: task.id, subjectId: task.subjectId, accMs: 0, runningSince: nowMs } };
}
export function pauseTimer(d: AppData, nowMs: number): AppData {
  const t = d.timer;
  if (!t || t.runningSince === null) return d;
  return { ...d, timer: { ...t, accMs: t.accMs + (nowMs - t.runningSince), runningSince: null } };
}
export function resumeTimer(d: AppData, nowMs: number): AppData {
  const t = d.timer;
  if (!t || t.runningSince !== null) return d;
  return { ...d, timer: { ...t, runningSince: nowMs } };
}
export function setTaskStatus(d: AppData, id: string, status: TaskStatus, nowMs: number): AppData {
  const base = status !== "pending" && d.timer?.taskId === id ? finishTimer(d, nowMs) : d;
  return { ...base, tasks: base.tasks.map((t) => (t.id === id ? { ...t, status } : t)) };
}
export function deleteTask(d: AppData, id: string, nowMs: number): AppData {
  const base = d.timer?.taskId === id ? finishTimer(d, nowMs) : d;
  return { ...base, tasks: base.tasks.filter((t) => t.id !== id) };
}

export function todayStats(d: AppData, today: string, nowMs: number, nowMin: number) {
  const day = d.tasks.filter((t) => t.date === today && isStudy(t));
  const plannedMin = day.reduce((s, t) => s + toMin(t.end) - toMin(t.start), 0);
  const logged = d.logs.filter((l) => l.date === today).reduce((s, l) => s + l.seconds, 0);
  const studiedSec = logged + (d.timer ? timerSec(d.timer, nowMs) : 0);
  const done = day.filter((t) => t.status === "done").length;
  const late = d.tasks.filter((t) => isLate(t, today, nowMin)).length;
  return { plannedMin, studiedSec, done, total: day.length, late };
}
