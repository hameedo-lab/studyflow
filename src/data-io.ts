import type { AppData, Item } from "./types";
import { STATUS_LABEL, TASK_STATUS_LABEL, itemProgress, overallProgress, subjectProgress } from "./types";
import { hm, isLate, minOf, seedTemplate, toMin, ymd } from "./schedule";

/** Data saved by older app versions lacks newer fields: fill them in without touching anything else. */
export function normalize(d: AppData): AppData {
  return {
    ...d,
    template: d.template ?? seedTemplate(),
    tasks: d.tasks ?? [],
    generatedDates: d.generatedDates ?? [],
    logs: d.logs ?? [],
    timer: d.timer ?? null,
    examDate: d.examDate ?? null,
    snapshots: d.snapshots ?? [],
    reviews: d.reviews ?? [],
    settings: d.settings ?? { notify: false, leadMin: 5 },
  };
}

export const backupJson = (d: AppData) => JSON.stringify({ app: "studyflow", exportedAt: new Date().toISOString(), data: d }, null, 2);

/** Reads and validates a backup file; throws an Arabic message when it is not a valid StudyFlow backup. */
export function parseBackup(text: string): AppData {
  let obj: { app?: string; data?: AppData };
  try { obj = JSON.parse(text); } catch { throw new Error("الملف ليس نسخة احتياطية صالحة (تعذّرت قراءته)."); }
  const d = obj?.data;
  if (obj?.app !== "studyflow" || !d || d.version !== 1 || !Array.isArray(d.subjects)) throw new Error("هذا الملف ليس نسخة احتياطية من StudyFlow.");
  for (const s of d.subjects) {
    if (typeof s.id !== "string" || typeof s.name !== "string" || !Array.isArray(s.items)) throw new Error("بيانات المواد في الملف تالفة.");
  }
  return normalize(d);
}

const DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

/** A plain-text progress report the user can paste into any AI assistant to get an updated schedule. */
export function buildAiExport(d: AppData, now: Date): string {
  const today = ymd(now);
  const nm = minOf(now);
  const L: string[] = [];
  L.push("أنا طالب أستخدم تطبيق StudyFlow لمتابعة دراستي. هذا تقرير تقدمي الحالي، وأريد منك جدولًا أسبوعيًا محدثًا.");
  L.push("");
  L.push(`التاريخ اليوم: ${DAYS[now.getDay()]} ${today}`);
  if (d.examDate) {
    const days = Math.round((new Date(d.examDate + "T00:00:00").getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86400000);
    L.push(`موعد الامتحان الذي أدخلته: ${d.examDate} (المتبقي ${days} يومًا). الموعد غير مؤكد وقد يتغير.`);
  } else L.push("موعد الامتحان: لم يتحدد بعد.");
  L.push(`ملف الدراسة: ${d.fileName}`);
  L.push(`نسبة إكمال المنهج الكلية: ${overallProgress(d)}%`);
  L.push("");
  L.push("الوقت المتاح في جدولي الحالي (الدراسة الفعلية دون الاستراحات):");
  for (const wd of [6, 0, 1, 2, 3, 4, 5]) {
    const slots = d.template.filter((s) => s.weekday === wd);
    if (!slots.length) { L.push(`- ${DAYS[wd]}: لا يوجد جدول ثابت`); continue; }
    const study = slots.filter((s) => s.kind === "study" || s.kind === "review").reduce((a, s) => a + (toMin(s.end) - toMin(s.start)) * 60, 0);
    L.push(`- ${DAYS[wd]}: ${hm(study)} دراسة، من ${slots.map((s) => s.start).sort()[0]} إلى ${slots.map((s) => s.end).sort().slice(-1)[0]}`);
  }
  const pinnedNames = (d.settings.pinned ?? []).map((id) => d.subjects.find((x) => x.id === id)?.name).filter(Boolean);
  if (pinnedNames.length) L.push(`المواد التي أدرسها يوميًا (مثبّتة): ${pinnedNames.join("، ")}`);
  L.push("");
  L.push("تقدّم المواد:");
  for (const s of d.subjects) {
    L.push(`* ${s.name}${s.priority === "high" ? " (أولوية عالية)" : ""} — ${subjectProgress(s)}%`);
    const singles = s.items.filter((i) => i.kind === "single");
    const names = (f: (i: Item) => boolean) => singles.filter(f).map((i) => i.title).join("، ") || "—";
    L.push(`  مكتمل: ${names((i) => i.status === "done" || i.status === "needs_review")}`);
    const inProg = singles.filter((i) => i.status === "in_progress").map((i) => `${i.title} (${i.percent === null ? "النسبة غير مدخلة" : i.percent + "%"})`);
    L.push(`  قيد الدراسة: ${inProg.join("، ") || "—"}`);
    L.push(`  لم يبدأ: ${names((i) => i.status === "not_started")}`);
    const rev = singles.filter((i) => i.status === "needs_review");
    if (rev.length) L.push(`  يحتاج مراجعة: ${rev.map((i) => i.title).join("، ")}`);
    for (const c of s.items.filter((i) => i.kind === "counter")) L.push(`  ${c.title}: ${c.done ?? 0} من ${c.total ?? 0}`);
  }
  const late = d.tasks.filter((t) => isLate(t, today, nm)).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  L.push("");
  L.push(late.length ? `المهام المتأخرة أو غير المنجزة (${late.length}):` : "المهام المتأخرة: لا يوجد.");
  for (const t of late.slice(0, 25)) L.push(`- ${t.date} ${t.start}-${t.end} ${t.title} (${TASK_STATUS_LABEL[t.status]})`);
  const since = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6));
  const bySubject = new Map<string, number>();
  for (const l of d.logs.filter((x) => x.date >= since)) {
    const name = d.subjects.find((s) => s.id === l.subjectId)?.name ?? "أخرى";
    bySubject.set(name, (bySubject.get(name) ?? 0) + l.seconds);
  }
  L.push("");
  if (bySubject.size) {
    L.push("ساعات الدراسة المسجلة آخر 7 أيام:");
    for (const [n, sec] of bySubject) L.push(`- ${n}: ${hm(sec)}`);
  } else L.push("ساعات الدراسة المسجلة آخر 7 أيام: لا توجد جلسات مسجلة بعد.");
  L.push("");
  L.push("المطلوب: اقترح جدولًا أسبوعيًا محدثًا يراعي المهام المتأخرة، ويعطي الأولوية للمواد ذات الأولوية العالية والفصول الأقل إنجازًا، ولا يتجاوز الساعات المتاحة أعلاه، ويضع استراحات بين الجلسات.");
  L.push("اكتب الجدول بهذه الصيغة بالضبط ليستورده التطبيق، دون أي شرح خارجه:");
  L.push("السبت:");
  L.push("14:30 - 16:00 رياضيات، الفصل الثاني.");
  L.push("16:00 - 16:15 استراحة.");
  L.push("16:15 - 17:25 فيزياء، الفصل الثالث.");
  L.push("الأحد:");
  L.push("... وهكذا لبقية أيام الأسبوع");
  return L.join("\n");
}
