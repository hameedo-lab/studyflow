import type { AppData, Slot, TaskKind } from "./types";
import { subjectProgress } from "./types";
import { toMin } from "./schedule";
import { dailyLimit } from "./makeup";
import { aliasMap, clean, findDay, norm, strip } from "./importer";

export type DayKind = "study" | "keep" | "off" | "test" | "review";
export interface SubjectNeed { included: boolean; mode: "auto" | "daily" | "weekly"; n: number; minutes: number | null; boost: boolean }
export interface Needs { dailyMin: number; returnMin: number; lunchMin: number; bedMin: number; breakMin: number; review: boolean; fillMin: number; dayKind: Record<number, DayKind>; subjects: Record<string, SubjectNeed> }
export interface BuildResult { days: { weekday: number; slots: Slot[] }[]; clear: number[]; summary: { subjectId: string; name: string; sessions: number; minutes: number }[]; notes: string[] }

const ORDER = [6, 0, 1, 2, 3, 4, 5];
const DAY_NAME = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const mm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export function defaultNeeds(d: AppData): Needs {
  const study = d.template.filter((s) => s.kind === "study");
  const firstStudy = study.length ? Math.min(...study.map((s) => toMin(s.start))) : 870;
  const firstAny = d.template.length ? Math.min(...d.template.map((s) => toMin(s.start))) : 780;
  const dayKind: Record<number, DayKind> = {};
  for (let w = 0; w < 7; w++) dayKind[w] = d.template.some((s) => s.weekday === w && s.kind === "study") ? "study" : d.template.length ? "keep" : w === 5 ? "keep" : "study";
  const pinned = d.settings.pinned ?? [];
  const subjects: Record<string, SubjectNeed> = {};
  for (const s of d.subjects) subjects[s.id] = { included: true, mode: pinned.includes(s.id) ? "daily" : "auto", n: 3, minutes: null, boost: false };
  return {
    dailyMin: dailyLimit(d), returnMin: firstAny, lunchMin: Math.max(0, firstStudy - firstAny) || 90,
    bedMin: d.template.length ? Math.min(1440, Math.max(...d.template.map((s) => toMin(s.end)))) : 1440,
    breakMin: 15, review: true, fillMin: 50, dayKind, subjects,
  };
}

const NUM: Record<string, number> = { واحد: 1, واحده: 1, اثنين: 2, اثنتين: 2, ثلاث: 3, ثلاثه: 3, اربع: 4, اربعه: 4, خمس: 5, خمسه: 5, ست: 6, سته: 6, سبع: 7, سبعه: 7, ثماني: 8, ثمان: 8, ثمانيه: 8, تسع: 9, تسعه: 9, عشر: 10, عشره: 10 };
const ORD: Record<string, number> = { الواحده: 1, الثانيه: 2, الثالثه: 3, الرابعه: 4, الخامسه: 5, السادسه: 6, السابعه: 7, الثامنه: 8, التاسعه: 9, العاشره: 10 };
function digitize(c: string): string {
  return norm(c)
    .replace(/الحاديه عشره/g, "11").replace(/الثانيه عشره/g, "12")
    .replace(/\S+/g, (w) => (w in ORD ? String(ORD[w]) : w in NUM ? String(NUM[w]) : w))
    .replace(/ساعتين|ساعتان/g, "2 ساعات").replace(/مرتين/g, "2 مرات")
    .replace(/نصف ساعه/g, "30 دقيقه").replace(/ساعه ونصف|ساعه ونص/g, "90 دقيقه")
    .replace(/(لمده|مده)\s+ساعه(?=\s|$)/g, "$1 1 ساعات");
}
const minutesIn = (c: string): number | null => {
  const h = c.match(/(\d+(?:\.\d+)?)\s*ساع/);
  if (h) return Math.round(parseFloat(h[1]) * 60);
  const m = c.match(/(\d+)\s*دق/);
  return m ? +m[1] : null;
};
const clock = (hh: number, mi: number, bed: boolean) => {
  let h = hh;
  if (bed) { if (h === 12 || h === 0) return 1440; if (h < 12) h += 12; return Math.min(1440, h * 60 + mi); }
  if (h >= 1 && h <= 6) h += 12;
  return h * 60 + mi;
};

/** Turns an everyday description into settings. Anything not recognised is returned, never guessed. */
export function parseNeeds(text: string, d: AppData): { needs: Needs; understood: string[]; unknown: string[] } {
  const needs = defaultNeeds(d);
  const understood: string[] = [];
  const unknown: string[] = [];
  const aliases = aliasMap(d.subjects);
  const name = (id: string) => d.subjects.find((s) => s.id === id)?.name ?? id;
  for (const raw of clean(text).split(/[،,.؛;\n]+/)) {
    const clause = raw.trim();
    if (!clause) continue;
    const c = digitize(clause);
    const words = clause.split(/\s+/);
    let hit = false;
    const ret = c.match(/(?:اعود|ارجع|رجوع|الدوام)[^\d]*?(\d{1,2})(?::(\d{2}))?/);
    if (ret) { needs.returnMin = clock(+ret[1], +(ret[2] ?? 0), false); understood.push(`العودة من المدرسة ${mm(needs.returnMin)}`); hit = true; }
    const bed = c.match(/(?:انام|نومي|النوم)[^\d]*?(\d{1,2})(?::(\d{2}))?/);
    if (bed) { needs.bedMin = clock(+bed[1], +(bed[2] ?? 0), true); understood.push(`النوم ${mm(needs.bedMin)}`); hit = true; }
    const brk = c.match(/استراح[^\d]*(\d+)\s*دق/);
    if (brk) { needs.breakMin = Math.max(5, Math.min(40, +brk[1])); understood.push(`الاستراحة بين الجلسات ${needs.breakMin} دقيقة`); hit = true; }
    const ses = c.match(/جلس[^\d]*(\d+)\s*(دق|ساع)/);
    if (ses) { needs.fillMin = ses[2] === "دق" ? +ses[1] : +ses[1] * 60; understood.push(`مدة الجلسة ${needs.fillMin} دقيقة`); hit = true; }
    const dayW = findDay(words);
    if (dayW) {
      const kind: DayKind | null = /اختبار|امتحان/.test(c) ? "test" : /مراجعه/.test(c) ? "review" : /راحه|عطله|اجازه|فراغ|ارتاح/.test(c) ? "off" : null;
      if (kind) { needs.dayKind[dayW.weekday] = kind; understood.push(`${DAY_NAME[dayW.weekday]}: ${kind === "test" ? "اختبارات" : kind === "review" ? "مراجعة" : "راحة"}`); hit = true; }
    }
    const ids = [...new Set(words.flatMap((w) => strip(w).map((x) => aliases.get(x)).filter((x): x is string => !!x)))];
    const mins = minutesIn(c);
    const daily = /يوميا|كل يوم|يوميه/.test(c);
    const wk = c.match(/(\d+)\s*(?:مرات|مره|ايام)/);
    const boost = /(وقتا|وقت)\s*(اكبر|اكثر)|اهتمام\S*\s*(اكبر|اكثر)|اركز\s*على|اولويه/.test(c);
    if (ids.length) {
      for (const id of ids) {
        const n = needs.subjects[id];
        if (!n) continue;
        const parts: string[] = [];
        if (daily) { n.mode = "daily"; parts.push("يوميًا"); }
        else if (wk) { n.mode = "weekly"; n.n = Math.max(1, Math.min(7, +wk[1])); parts.push(`${n.n} مرات أسبوعيًا`); }
        if (mins) { n.minutes = Math.max(20, Math.min(180, mins)); parts.push(`${n.minutes} دقيقة للجلسة`); }
        if (boost) { n.boost = true; if (n.mode === "auto") n.mode = "daily"; parts.push("وقت أكبر"); }
        if (parts.length) { understood.push(`${name(id)}: ${parts.join("، ")}`); hit = true; } else if (!hit) { hit = true; understood.push(`${name(id)}: ضمن المواد`); }
      }
    } else if (mins && /ساع/.test(c) && (daily || /ادرس|دراس/.test(c)) && !ret && !bed) {
      needs.dailyMin = Math.max(120, Math.min(720, mins)); understood.push(`ساعات الدراسة اليومية ${needs.dailyMin / 60}`); hit = true;
    }
    if (!hit) unknown.push(clause);
  }
  return { needs, understood, unknown };
}

type Sess = { sid: string; minutes: number; fixed: boolean };

/** Lays the week out around the user's times: fixed requests first, then the rest shared by remaining work. */
export function buildWeek(d: AppData, n: Needs, variant = 0): BuildResult {
  const notes: string[] = [];
  const subj = new Map(d.subjects.map((s) => [s.id, s] as const));
  const rem = (id: string) => 1 - subjectProgress(subj.get(id)!) / 100;
  const prio = (id: string) => (subj.get(id)!.priority === "high" ? 1.5 : 1) * (n.subjects[id]?.boost ? 1.5 : 1);
  const incl = d.subjects.filter((s) => n.subjects[s.id]?.included);
  const studyDays = ORDER.filter((w) => n.dayKind[w] === "study");
  const reviewMin = n.review && n.dailyMin >= 240 ? 30 : 0;
  const cap = Math.max(60, n.dailyMin - reviewMin);
  const studyStart = n.returnMin + n.lunchMin;
  const out: BuildResult = { days: [], clear: [], summary: [], notes };
  if (!studyDays.length && !ORDER.some((w) => ["test", "review", "off"].includes(n.dayKind[w]))) { notes.push("لم يتبقَّ يوم دراسة. غيّر نوع اليوم."); return out; }

  const days = new Map<number, Sess[]>(studyDays.map((w) => [w, []]));
  const load = (w: number) => days.get(w)!.reduce((a, x) => a + x.minutes, 0);
  const has = (w: number, sid: string) => days.get(w)!.some((x) => x.sid === sid);
  const dflt = (id: string) => n.subjects[id].minutes ?? (n.subjects[id].boost ? 90 : 60);

  // 1. daily requests
  for (const s of incl.filter((x) => n.subjects[x.id].mode === "daily")) {
    const miss: number[] = [];
    for (const w of studyDays) {
      const m = Math.min(dflt(s.id), 180);
      if (load(w) + m > cap) { miss.push(w); continue; }
      days.get(w)!.push({ sid: s.id, minutes: m, fixed: true });
    }
    if (miss.length) notes.push(`«${s.name}»: جلستها اليومية (${Math.min(dflt(s.id), 180)} د) لا تتسع في ${miss.map((w) => DAY_NAME[w]).join("، ")} لأن الطلبات اليومية أكبر من حد الدراسة (${n.dailyMin / 60} ساعات، منها ${reviewMin} د مراجعة). ارفع الساعات أو قلّل المدد.`);
  }
  // 2. weekly counts, spread over distinct days with the lightest load
  const weekly = incl.filter((x) => n.subjects[x.id].mode === "weekly").sort((a, b) => prio(b.id) - prio(a.id));
  for (const s of weekly) {
    const cnt = Math.min(n.subjects[s.id].n, studyDays.length);
    if (n.subjects[s.id].n > studyDays.length) notes.push(`«${s.name}»: طلبت ${n.subjects[s.id].n} مرات لكن أيام الدراسة ${studyDays.length} فقط.`);
    const chosen: number[] = [];
    for (let k = 0; k < cnt; k++) {
      const m = dflt(s.id);
      const cands = studyDays.filter((w) => !has(w, s.id) && load(w) + m <= cap);
      if (!cands.length) { notes.push(`«${s.name}»: لا يتسع إلا ${k} من ${cnt} جلسات أسبوعيًا ضمن حد الدراسة اليومي.`); break; }
      const L = studyDays.length;
      const pref = Math.round((k * L) / cnt + variant) % L; // evenly spaced days; a new variant shifts the pattern
      const circ = (w: number) => { const x = Math.abs(studyDays.indexOf(w) - pref); return Math.min(x, L - x); };
      cands.sort((a, b) => load(a) * 2 + circ(a) * 30 - (load(b) * 2 + circ(b) * 30));
      days.get(cands[0])!.push({ sid: s.id, minutes: m, fixed: true });
      chosen.push(cands[0]);
    }
  }
  // 3. fill the remaining time with the other subjects, by what is left in each
  const fillers = incl.filter((x) => n.subjects[x.id].mode === "auto" && rem(x.id) > 0.0001);
  const count = new Map<string, number>();
  for (const w of studyDays) {
    for (let guard = 0; guard < 8; guard++) {
      const left = cap - load(w);
      if (left < 30) break;
      const c = fillers.filter((x) => !has(w, x.id));
      if (!c.length) break;
      c.sort((a, b) => (rem(b.id) * prio(b.id)) / ((count.get(b.id) ?? 0) + 1) - (rem(a.id) * prio(a.id)) / ((count.get(a.id) ?? 0) + 1) || ((a.id.charCodeAt(0) + variant) % 7) - ((b.id.charCodeAt(0) + variant) % 7));
      const m = Math.min(left, 90, left <= n.fillMin + 25 ? left : n.fillMin);
      days.get(w)!.push({ sid: c[0].id, minutes: Math.floor(m / 5) * 5, fixed: false });
      count.set(c[0].id, (count.get(c[0].id) ?? 0) + 1);
    }
  }
  for (const s of incl) if (n.subjects[s.id].mode === "auto" && rem(s.id) > 0.0001 && !(count.get(s.id))) notes.push(`«${s.name}» لم تحصل على جلسة. ارفع ساعات الدراسة اليومية أو قلّل الطلبات الثابتة.`);

  // 4. lay each day out with breaks, review and free time; drop sessions that would run past bedtime
  const slot = (w: number, i: number, start: number, end: number, kind: TaskKind, sid: string | null, title: string): Slot => ({ id: `b${w}-${i}`, weekday: w, start: mm(start), end: mm(end), kind, subjectId: sid, title });
  for (const w of ORDER) {
    const kind = n.dayKind[w];
    if (kind === "keep") continue;
    if (kind === "off") { out.clear.push(w); continue; }
    const slots: Slot[] = [];
    let t = n.returnMin;
    const push = (end: number, k: TaskKind, sid: string | null, title: string) => { slots.push(slot(w, slots.length, t, end, k, sid, title)); t = end; };
    if (n.lunchMin > 0) push(studyStart, "break", null, "الغداء والراحة");
    if (kind === "test" || kind === "review") {
      const blocks: [number, string][] = kind === "test" ? [[120, "اختبار أسبوعي"], [60, "مراجعة نقاط الضعف"], [60, "تعويض المهام المتأخرة"]] : [[60, "مراجعة عامة"], [60, "مراجعة نقاط الضعف"], [60, "تعويض المهام المتأخرة"]];
      blocks.forEach(([m, title], i) => { push(t + m, "review", null, title); if (i < blocks.length - 1) push(t + n.breakMin, "break", null, "استراحة"); });
    } else {
      let list = [...days.get(w)!].sort((a, b) => Number(b.fixed) - Number(a.fixed) || prio(b.sid) - prio(a.sid) || b.minutes - a.minutes || (a.sid < b.sid ? -1 : 1));
      const fits = (l: Sess[]) => { let e = studyStart, tot = 0; l.forEach((x, i) => { e += x.minutes; tot += x.minutes; if (i < l.length - 1) e += tot >= 180 && tot - x.minutes < 180 ? 40 : n.breakMin; }); return e + (reviewMin ? n.breakMin + reviewMin : 0) <= n.bedMin - 60; };
      while (list.length && !fits(list)) { const dropped = list.pop()!; notes.push(`${DAY_NAME[w]}: حُذفت جلسة «${subj.get(dropped.sid)!.name}» لأن اليوم ينتهي بعد وقت النوم (يلزم ساعة قبله على الأقل).`); }
      let tot = 0, meal = false;
      list.forEach((x, i) => {
        push(t + x.minutes, "study", x.sid, subj.get(x.sid)!.name);
        tot += x.minutes;
        if (i < list.length - 1) { if (!meal && tot >= 180) { meal = true; push(t + 40, "break", null, "راحة وطعام"); } else push(t + n.breakMin, "break", null, "استراحة"); }
      });
      if (reviewMin && list.length) { push(t + n.breakMin, "break", null, "استراحة"); push(t + reviewMin, "review", null, "مراجعة أخطاء اليوم"); }
    }
    if (t < n.bedMin) push(n.bedMin, "free", null, "وقت حر والاستعداد للنوم");
    out.days.push({ weekday: w, slots });
  }
  const sum = new Map<string, { n: number; m: number }>();
  for (const day of out.days) for (const s of day.slots) if (s.kind === "study" && s.subjectId) { const c = sum.get(s.subjectId) ?? { n: 0, m: 0 }; sum.set(s.subjectId, { n: c.n + 1, m: c.m + toMin(s.end) - toMin(s.start) }); }
  out.summary = [...sum].map(([id, c]) => ({ subjectId: id, name: subj.get(id)!.name, sessions: c.n, minutes: c.m })).sort((a, b) => b.minutes - a.minutes);
  return out;
}
