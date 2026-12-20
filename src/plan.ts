import type { AppData, Task } from "./types";
import { isStudy, toMin } from "./schedule";

export interface Planned { id: number; key: string; at: number; body: string }

const atTime = (date: string, hm: string) => {
  const [y, m, d] = date.split("-").map(Number);
  const [h, mi] = hm.split(":").map(Number);
  return new Date(y, m - 1, d, h, mi).getTime(); // "24:00" rolls over to midnight
};
const nid = (key: string) => {
  let h = 5381;
  for (const c of key) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0;
  return (h % 2147483000) + 1;
};
const byStart = (a: Task, b: Task) => toMin(a.start) - toMin(b.start);

/** The notifications to schedule for the next 48 hours, from the tasks that are still pending. */
export function buildPlan(d: AppData, nowMs: number): Planned[] {
  const name = (t: Task) => { const it = d.subjects.find((s) => s.id === t.subjectId)?.items.find((i) => i.id === t.itemId); return it ? `${t.title} — ${it.title}` : t.title; };
  if (!d.settings.notify) return [];
  const lead = d.settings.leadMin;
  const raw: { key: string; at: number; body: string }[] = [];
  for (const day of new Set(d.tasks.map((t) => t.date))) {
    const list = d.tasks.filter((t) => t.date === day).sort(byStart);
    list.forEach((t, i) => {
      const next = list[i + 1];
      if (isStudy(t) && t.status === "pending") {
        if (lead > 0) raw.push({ key: t.id + ":pre", at: atTime(t.date, t.start) - lead * 60000, body: `بعد ${lead} ${lead <= 10 ? "دقائق" : "دقيقة"} تبدأ جلسة ${name(t)}. جهّز دفترك.` });
        const prev = list[i - 1];
        // When a break ends exactly as this session starts, one combined notification is sent (below) instead of two.
        const merged = prev && prev.kind === "break" && prev.end === t.start;
        if (!merged) raw.push({ key: t.id + ":start", at: atTime(t.date, t.start), body: `بدأ وقت ${name(t)}.` });
        raw.push({ key: t.id + ":end", at: atTime(t.date, t.end), body: next && next.kind === "break" ? `انتهت جلسة ${name(t)}. حان وقت الاستراحة.` : `انتهت جلسة ${name(t)}.` });
      } else if (t.kind === "break") {
        const following = list.slice(i + 1).find((x) => isStudy(x) && x.status === "pending");
        if (following) {
          const direct = following.date === t.date && following.start === t.end;
          raw.push({ key: t.id + ":end", at: atTime(t.date, t.end), body: direct ? `انتهت الاستراحة. بدأ وقت ${name(following)}.` : `انتهت الاستراحة. استعد لجلسة ${name(following)}.` });
        }
      }
    });
  }
  return raw
    .filter((p) => p.at > nowMs + 5000 && p.at < nowMs + 48 * 3600 * 1000)
    .sort((a, b) => a.at - b.at)
    .slice(0, 60)
    .map((p) => ({ ...p, id: nid(p.key) }));
}
