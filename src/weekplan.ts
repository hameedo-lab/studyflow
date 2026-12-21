import type { AppData, Slot, Subject } from "./types";
import { subjectProgress } from "./types";
import { toMin } from "./schedule";
import type { ParsedRow } from "./importer";

const ORDER = [6, 0, 1, 2, 3, 4, 5];
export interface PlanSummary { subjectId: string; name: string; pinned: boolean; sessions: number; minutes: number; remaining: number }
export interface PlanResult { days: { weekday: number; slots: Slot[] }[]; summary: PlanSummary[]; notes: string[] }

const byStart = (a: Slot, b: Slot) => toMin(a.start) - toMin(b.start);

/**
 * Keeps the times of the weekly timetable and decides which subject goes in each study slot:
 * pinned subjects take the first slots of every day; the other slots are shared among the remaining
 * subjects in proportion to how much is left in each one (and its priority), with one session per day at most.
 */
export function planWeek(d: AppData, pinnedIds: string[]): PlanResult {
  const notes: string[] = [];
  const subj = new Map(d.subjects.map((s) => [s.id, s] as const));
  const remaining = (s: Subject) => 1 - subjectProgress(s) / 100;
  const weight = (s: Subject) => remaining(s) * (s.priority === "high" ? 1.5 : 1);
  const pinned = pinnedIds.map((id) => subj.get(id)).filter((s): s is Subject => !!s)
    .sort((a, b) => (b.priority === "high" ? 1 : 0) - (a.priority === "high" ? 1 : 0) || remaining(b) - remaining(a));
  const pinnedSet = new Set(pinned.map((s) => s.id));
  const finished = d.subjects.filter((s) => !pinnedSet.has(s.id) && remaining(s) <= 0.0001);
  const others = d.subjects.filter((s) => !pinnedSet.has(s.id) && remaining(s) > 0.0001);

  const days = ORDER.map((wd) => {
    const all = d.template.filter((s) => s.weekday === wd).sort(byStart);
    return { wd, all, study: all.filter((s) => s.kind === "study") };
  }).filter((x) => x.study.length > 0);
  if (!days.length) return { days: [], summary: [], notes: ["لا توجد حصص دراسة في جدولك الأسبوعي. استورد جدولًا أو أضف حصصًا أولًا."] };

  const assigned = new Map<string, string>();
  days.forEach((day) => pinned.forEach((s, i) => { if (day.study[i]) assigned.set(day.study[i].id, s.id); }));
  if (pinned.length > Math.min(...days.map((x) => x.study.length))) notes.push("عدد المواد المثبتة أكبر من عدد الحصص في بعض الأيام، فلن تُدرس كلها في تلك الأيام.");
  if (pinned.length > 3) notes.push("تثبيت أكثر من 3 مواد يترك وقتًا قليلًا لباقي المواد.");
  if (finished.length) notes.push(`مواد مكتملة لن تُجدول: ${finished.map((s) => s.name).join("، ")}.`);

  const slotsFor = (day: (typeof days)[number]) => day.study.slice(pinned.length);
  const total = days.reduce((a, x) => a + slotsFor(x).length, 0);
  if (others.length && total) {
    const W = others.reduce((a, s) => a + weight(s), 0);
    const share = others.map((s) => (weight(s) / W) * total);
    const q = share.map((x) => Math.min(days.length, Math.max(1, Math.floor(x))));
    const sum = () => q.reduce((a, b) => a + b, 0);
    while (sum() < total) {
      let best = -1;
      q.forEach((v, i) => { if (v < days.length && (best < 0 || share[i] - v > share[best] - q[best])) best = i; });
      if (best < 0) break;
      q[best]++;
    }
    while (sum() > total) {
      let worst = -1;
      q.forEach((v, i) => { if (v > 0 && (worst < 0 || q[i] - share[i] > q[worst] - share[worst] || (v > 1 && q[worst] <= 1))) worst = i; });
      if (worst < 0) break;
      q[worst]--;
    }
    const dropped = others.filter((_, i) => q[i] === 0);
    if (dropped.length) notes.push(`لا يتسع الوقت المتاح لـ: ${dropped.map((s) => s.name).join("، ")}. ثبّت مواد أقل أو أضف حصصًا.`);
    const left = new Map(others.map((s, i) => [s.id, q[i]] as const));
    const last = new Map<string, number>();
    days.forEach((day, di) => {
      const used = new Set<string>();
      for (const slot of slotsFor(day)) {
        const cands = others.filter((s) => !used.has(s.id));
        if (!cands.length) break;
        cands.sort((a, b) => (left.get(b.id)! - left.get(a.id)!) || ((last.get(a.id) ?? -9) - (last.get(b.id) ?? -9)) || weight(b) - weight(a));
        const pick = cands[0];
        assigned.set(slot.id, pick.id);
        used.add(pick.id);
        left.set(pick.id, left.get(pick.id)! - 1);
        last.set(pick.id, di);
      }
    });
  }

  else if (others.length) notes.push(`لا تتسع حصص الأسبوع لباقي المواد: ${others.map((s) => s.name).join("، ")}. ثبّت مواد أقل لتحصل على وقت لها.`);

  const outDays = days.map((day) => ({
    weekday: day.wd,
    slots: day.all.map((s) => {
      const sid = assigned.get(s.id);
      if (!sid) return s;
      return { ...s, subjectId: sid, title: s.subjectId === sid ? s.title : subj.get(sid)!.name };
    }),
  }));
  const count = new Map<string, { n: number; min: number }>();
  for (const day of outDays) for (const s of day.slots) if (assigned.has(s.id) && s.subjectId) {
    const c = count.get(s.subjectId) ?? { n: 0, min: 0 };
    count.set(s.subjectId, { n: c.n + 1, min: c.min + toMin(s.end) - toMin(s.start) });
  }
  const summary: PlanSummary[] = [...count.entries()].map(([id, c]) => {
    const s = subj.get(id)!;
    return { subjectId: id, name: s.name, pinned: pinnedSet.has(id), sessions: c.n, minutes: c.min, remaining: Math.round(remaining(s) * 100) };
  }).sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.minutes - a.minutes);
  return { days: outDays, summary, notes };
}

/** Rows for applyImport: every slot of each planned weekday, so the whole day is replaced consistently. */
export const planToRows = (plan: { days: { weekday: number; slots: Slot[] }[] }): ParsedRow[] =>
  plan.days.flatMap((day) => day.slots.map((s) => ({
    id: s.id, weekday: day.weekday, date: null, start: s.start, end: s.end, kind: s.kind, subjectId: s.subjectId, title: s.title, raw: "", notes: [],
  })));
