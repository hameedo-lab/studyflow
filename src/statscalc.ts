import type { AppData } from "./types";
import { isLate, isStudy, minOf, timerSec, toMin, ymd } from "./schedule";

export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** The last n dates (YYYY-MM-DD), oldest first, ending today. */
export const lastDays = (n: number, now: Date) => Array.from({ length: n }, (_, i) => ymd(addDays(now, i - (n - 1))));

export function studiedSec(d: AppData, date: string, now: Date): number {
  let s = d.logs.filter((l) => l.date === date).reduce((a, l) => a + l.seconds, 0);
  if (d.timer && date === ymd(now)) s += timerSec(d.timer, now.getTime());
  return s;
}

export interface DayStat { date: string; studiedSec: number; plannedMin: number; done: number; total: number }
export function dayStat(d: AppData, date: string, now: Date): DayStat {
  const ts = d.tasks.filter((t) => t.date === date && isStudy(t));
  return {
    date, studiedSec: studiedSec(d, date, now),
    plannedMin: ts.reduce((a, t) => a + toMin(t.end) - toMin(t.start), 0),
    done: ts.filter((t) => t.status === "done").length, total: ts.length,
  };
}
/** A day counts as kept when at least 60% of its tasks were completed, or 60% of the planned time was studied. */
export const kept = (x: DayStat) => (x.total > 0 && x.done / x.total >= 0.6) || (x.plannedMin > 0 && x.studiedSec / 60 >= 0.6 * x.plannedMin);

export function subjectTime(d: AppData, dates: string[], now: Date) {
  const set = new Set(dates);
  const m = new Map<string, number>();
  for (const l of d.logs) if (set.has(l.date)) m.set(l.subjectId ?? "", (m.get(l.subjectId ?? "") ?? 0) + l.seconds);
  if (d.timer && set.has(ymd(now))) m.set(d.timer.subjectId ?? "", (m.get(d.timer.subjectId ?? "") ?? 0) + timerSec(d.timer, now.getTime()));
  return [...m].map(([id, sec]) => {
    const s = d.subjects.find((x) => x.id === id);
    return { id, name: s?.name ?? "أخرى", color: s?.color ?? "#8a94a6", sec };
  }).filter((x) => x.sec > 0).sort((a, b) => b.sec - a.sec);
}

export interface Report {
  days: number; studiedSec: number; plannedMin: number; done: number; total: number; late: number;
  keptDays: number; activeDays: number; avgSec: number | null; top: string | null;
}
export function report(d: AppData, n: number, now: Date): Report {
  const dates = lastDays(n, now);
  const stats = dates.map((x) => dayStat(d, x, now));
  const first = d.logs.map((l) => l.date).sort()[0];
  const activeDays = first ? dates.filter((x) => x >= first).length : 0;
  const studied = stats.reduce((a, x) => a + x.studiedSec, 0);
  const upToday = stats.filter((x) => x.date <= ymd(now));
  return {
    days: n, studiedSec: studied,
    plannedMin: upToday.reduce((a, x) => a + x.plannedMin, 0),
    done: upToday.reduce((a, x) => a + x.done, 0), total: upToday.reduce((a, x) => a + x.total, 0),
    late: d.tasks.filter((t) => isLate(t, ymd(now), minOf(now))).length,
    keptDays: stats.filter(kept).length, activeDays,
    avgSec: activeDays ? studied / activeDays : null,
    top: subjectTime(d, dates, now)[0]?.name ?? null,
  };
}

/** Activity map: `weeks` columns (oldest first), 7 rows from Saturday to Friday; null = a day in the future. */
export function heatCells(d: AppData, weeks: number, now: Date): ({ date: string; sec: number } | null)[] {
  const today = ymd(now);
  const dow = (now.getDay() + 1) % 7; // Saturday = 0
  const start = addDays(now, -(dow + (weeks - 1) * 7));
  return Array.from({ length: weeks * 7 }, (_, i) => {
    const date = ymd(addDays(start, i));
    return date > today ? null : { date, sec: studiedSec(d, date, now) };
  });
}

export const hoursText = (sec: number) => { const h = Math.floor(sec / 3600); const m = Math.floor((sec % 3600) / 60); return h ? `${h} س ${m} د` : `${m} د`; };
