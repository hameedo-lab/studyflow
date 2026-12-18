import type { AppData, Task } from "./types";
import { uid } from "./types";
import { isStudy, minOf, pad, toMin, ymd } from "./schedule";

export interface Placement { date: string; start: string; end: string }
export interface Proposal { key: string; taskId: string; title: string; subjectId: string | null; from: string; to: Placement; part?: string; over: boolean; minutes: number }
export interface Unplaced { taskId: string; title: string; minutes: number }
export interface Options { dates?: string[]; forceSplit?: boolean }

const hmm = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const dur = (t: { start: string; end: string }) => toMin(t.end) - toMin(t.start);
const counts = (t: Task) => isStudy(t) && (t.status === "pending" || t.status === "done");

/** Daily study limit: the user's setting, or the heaviest day of the weekly timetable. */
export function dailyLimit(d: AppData): number {
  if (d.settings.dailyLimitMin) return d.settings.dailyLimitMin;
  const by = new Map<number, number>();
  for (const s of d.template) if (s.kind === "study" || s.kind === "review") by.set(s.weekday, (by.get(s.weekday) ?? 0) + dur(s));
  return by.size ? Math.max(...by.values()) : 360;
}
const bedtime = (d: AppData) => (d.template.length ? Math.min(1440, Math.max(...d.template.map((s) => toMin(s.end)))) : 1440);
const firstStudyStart = (d: AppData) => { const st = d.template.filter((s) => s.kind === "study").map((s) => toMin(s.start)); return st.length ? Math.min(...st) : 870; };

/** Free time on a day where a make-up session can go: the "free time" block (minus 30 min before bed), or a day with no fixed slots. */
function gapsOf(d: AppData, work: Task[], date: string, nowMin: number | null): [number, number][] {
  const bed = bedtime(d);
  const frees = work.filter((t) => t.date === date && t.kind === "free");
  let wins: [number, number][] = frees.length ? frees.map((t) => [toMin(t.start), Math.min(toMin(t.end), bed - 30)] as [number, number]) : [[firstStudyStart(d), bed - 30]];
  if (nowMin !== null) { const from = Math.ceil((nowMin + 10) / 5) * 5; wins = wins.map(([a, b]) => [Math.max(a, from), b] as [number, number]); }
  const busy = work.filter((t) => t.date === date && t.kind !== "free" && (t.status === "pending" || t.status === "done")).map((t) => [toMin(t.start), toMin(t.end)] as [number, number]).sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const [a, b] of wins) {
    let cur = a;
    for (const [s, e] of busy) { if (e <= cur || s >= b) continue; if (s > cur) out.push([cur, s]); cur = Math.max(cur, e); }
    if (cur < b) out.push([cur, b]);
  }
  return out.filter(([a, b]) => b - a >= 20);
}

export function horizon(d: AppData, now: Date): string[] {
  const out: string[] = [];
  const exam = d.examDate && d.examDate > ymd(now) ? d.examDate : null;
  for (let k = 0; k < 14; k++) {
    const key = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + k));
    if (exam && key >= exam) break;
    out.push(key);
  }
  return out.length ? out : [ymd(now)];
}

/**
 * Proposes new times for the given tasks. Each task goes to the day with the lightest load (earlier days and
 * high-priority subjects first, the same subject not twice in one day), never above the daily limit unless nothing else fits,
 * and is split in two when no single gap is long enough. Nothing is changed until the user approves.
 */
export function proposeMakeup(d: AppData, ids: string[], now: Date, opts: Options = {}): { proposals: Proposal[]; unplaced: Unplaced[] } {
  const today = ymd(now);
  const nowMin = minOf(now);
  const limit = dailyLimit(d);
  const dates = opts.dates ?? horizon(d, now);
  const high = (t: Task) => d.subjects.find((s) => s.id === t.subjectId)?.priority === "high";
  const moving = d.tasks.filter((t) => ids.includes(t.id) && isStudy(t))
    .sort((a, b) => Number(high(b)) - Number(high(a)) || a.date.localeCompare(b.date) || dur(b) - dur(a));
  let work = d.tasks.filter((t) => !ids.includes(t.id));
  const load = (date: string) => work.filter((t) => t.date === date && counts(t)).reduce((s, t) => s + dur(t), 0);
  const proposals: Proposal[] = [];
  const unplaced: Unplaced[] = [];

  const tryPlace = (t: Task, mins: number, allowOver: boolean) => {
    let best: { date: string; start: number; over: boolean } | null = null;
    let bestScore = Infinity;
    for (let di = 0; di < dates.length; di++) {
      const date = dates[di];
      if (date < today) continue;
      const l = load(date);
      const over = l + mins > limit;
      if (over && !allowOver) continue;
      const g = gapsOf(d, work, date, date === today ? nowMin : null).find(([a, b]) => b - a >= mins);
      if (!g) continue;
      const same = work.some((x) => x.date === date && x.subjectId === t.subjectId && counts(x));
      const score = l + di * (high(t) ? 45 : 30) + (same ? 40 : 0) + (over ? 500 + (l + mins - limit) : 0);
      if (score < bestScore) { bestScore = score; best = { date, start: g[0], over }; }
    }
    return best;
  };

  for (const t of moving) {
    const mins = dur(t);
    const half = Math.ceil(mins / 2 / 5) * 5;
    const split = mins >= 50 ? [half, mins - half] : null;
    const place = (parts: number[], allowOver: boolean): Proposal[] | null => {
      const saved = work;
      const out: Proposal[] = [];
      for (let i = 0; i < parts.length; i++) {
        const p = tryPlace(t, parts[i], allowOver);
        if (!p) { work = saved; return null; }
        const to = { date: p.date, start: hmm(p.start), end: hmm(p.start + parts[i]) };
        out.push({ key: `${t.id}:${i}`, taskId: t.id, title: t.title, subjectId: t.subjectId, from: t.date, to, part: parts.length > 1 ? `${i + 1}/${parts.length}` : undefined, over: p.over, minutes: parts[i] });
        work = [...work, { ...t, id: `${t.id}~${i}`, date: to.date, start: to.start, end: to.end, status: "pending" as const }];
      }
      return out;
    };
    const tries: [number[] | null, boolean][] = opts.forceSplit ? [[split, false], [split, true]] : [[[mins], false], [split, false], [[mins], true], [split, true]];
    let got: Proposal[] | null = null;
    for (const [parts, over] of tries) { if (!parts) continue; got = place(parts, over); if (got) break; }
    if (got) proposals.push(...got); else unplaced.push({ taskId: t.id, title: t.title, minutes: mins });
  }
  return { proposals, unplaced };
}

/** Moves each task to its approved time (a split task becomes two tasks). */
export function applyProposals(d: AppData, props: Proposal[]): AppData {
  const byTask = new Map<string, Proposal[]>();
  for (const p of props) byTask.set(p.taskId, [...(byTask.get(p.taskId) ?? []), p]);
  let tasks = d.tasks;
  for (const [id, ps] of byTask) {
    const t = tasks.find((x) => x.id === id);
    if (!t) continue;
    if (ps.length === 1 && !ps[0].part) {
      tasks = tasks.map((x) => (x.id === id ? { ...x, date: ps[0].to.date, start: ps[0].to.start, end: ps[0].to.end, status: "pending" as const } : x));
    } else {
      tasks = [...tasks.filter((x) => x.id !== id), ...ps.map((p) => ({ ...t, id: uid("t"), title: `${t.title} (جزء ${p.part})`, date: p.to.date, start: p.to.start, end: p.to.end, status: "pending" as const }))];
    }
  }
  return { ...d, tasks };
}
