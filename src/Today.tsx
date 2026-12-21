import { useState } from "react";
import type { CSSProperties } from "react";
import { deleteTask, finishTimer, fmt, hm, isLate, isStudy, minOf, overlaps, pauseTimer, resumeTimer, setTaskStatus, startTimer, timerSec, toMin, todayStats, ymd } from "./schedule";
import { KIND_LABEL, TASK_STATUS_LABEL, uid } from "./types";
import type { AppData, Task, TaskStatus } from "./types";
import { ImportView } from "./ImportView";
import { MakeupView } from "./Reschedule";
import { BuilderView } from "./Builder";
import type { ParseResult } from "./importer";
import { itemOf, setTaskItem, suggestItem } from "./chapterlink";

export type Apply = (f: (d: AppData) => AppData) => void;
const tint = (c: string) => ({ "--c": c }) as CSSProperties;
const colorOf = (d: AppData, id: string | null) => d.subjects.find((s) => s.id === id)?.color ?? "var(--muted)";
const byStart = (a: Task, b: Task) => toMin(a.start) - toMin(b.start);

export function NextTask({ data, now, apply, onResched, onPick, onProgress }: { data: AppData; now: Date; apply: Apply; onResched: (id: string) => void; onPick: (id: string) => void; onProgress: (taskId: string, itemId: string) => void }) {
  const today = ymd(now);
  const nm = minOf(now);
  const timer = data.timer;
  const pending = data.tasks.filter((t) => t.date === today && isStudy(t) && t.status === "pending").sort(byStart);
  const current = pending.find((t) => toMin(t.start) <= nm && nm < toMin(t.end));
  const task = (timer ? data.tasks.find((t) => t.id === timer.taskId) : undefined) ?? current ?? pending.find((t) => toMin(t.start) > nm);
  if (!task) {
    return <section className="card"><h1>مهمتك التالية</h1><p className="muted">لا توجد مهام قادمة اليوم.</p></section>;
  }
  const running = timer?.taskId === task.id;
  const subject = data.subjects.find((s) => s.id === task.subjectId);
  const linked = itemOf(data, task);
  const item = linked ?? suggestItem(subject);
  const isNow = running || current?.id === task.id;
  const left = toMin(task.end) - nm;
  const act = (f: (d: AppData, ms: number) => AppData) => apply((d) => f(d, Date.now()));
  const mark = (s: TaskStatus) => act((d, ms) => setTaskStatus(d, task.id, s, ms));
  return (
    <section className="card next" style={tint(colorOf(data, task.subjectId))}>
      <p className="muted">{running ? "جلسة جارية" : isNow ? "مهمتك الحالية" : "مهمتك التالية"}</p>
      <h1>{task.title}</h1>
      <p className="muted" dir="ltr" style={{ textAlign: "right" }}>{task.start} – {task.end}</p>
      {subject && (
        <p className="muted">{linked ? "الفصل: " : item ? "المقترح: " : ""}<b>{item ? item.title : "لا فصول في هذه المادة"}</b> <button className="link" onClick={() => onPick(task.id)}>{linked ? "تغيير" : "اختيار"}</button></p>
      )}
      {isNow && <p className="muted">{left > 0 ? `ينتهي الوقت المخصص بعد ${left} دقيقة` : "انتهى الوقت المخصص لهذه المهمة"}</p>}
      {timer && running && <p className="timer" dir="ltr">{fmt(timerSec(timer, now.getTime()))}</p>}
      <div className="actions">
        {running && timer ? (
          <>
            <button className="primary" onClick={() => act((d, ms) => (timer.runningSince === null ? resumeTimer(d, ms) : pauseTimer(d, ms)))}>
              {timer.runningSince === null ? "استئناف" : "إيقاف مؤقت"}
            </button>
            <button onClick={() => act((d, ms) => finishTimer(d, ms))}>إنهاء الجلسة</button>
          </>
        ) : (
          <button className="primary" onClick={() => act((d, ms) => startTimer(item ? setTaskItem(d, task.id, item.id) : d, task, ms))}>ابدأ الدراسة</button>
        )}
        <button onClick={() => { mark("done"); if (item) { apply((d) => setTaskItem(d, task.id, item.id)); onProgress(task.id, item.id); } }}>أنجزت المهمة</button>
        <button onClick={() => { mark("postponed"); onResched(task.id); }}>تأجيل المهمة</button>
        <button className="danger" onClick={() => { mark("missed"); onResched(task.id); }}>لم أستطع إنجازها</button>
      </div>
    </section>
  );
}

export function TodayStatsCard({ data, now }: { data: AppData; now: Date }) {
  const s = todayStats(data, ymd(now), now.getTime(), minOf(now));
  const pct = s.total ? Math.round((s.done / s.total) * 100) : 0;
  return (
    <section className="stats">
      <div><b>{hm(s.plannedMin * 60)}</b><span>مطلوب اليوم</span></div>
      <div><b>{hm(s.studiedSec)}</b><span>تمت دراسته</span></div>
      <div><b>{s.done} / {s.total} ({pct}%)</b><span>مهام اليوم المكتملة</span></div>
      <div><b>{s.late}</b><span>مهام متأخرة</span></div>
    </section>
  );
}

export function ExamCard({ data, now, apply }: { data: AppData; now: Date; apply: Apply }) {
  const days = data.examDate
    ? Math.round((new Date(data.examDate + "T00:00:00").getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86400000)
    : null;
  return (
    <section className="card">
      <h1>موعد الامتحان</h1>
      <input type="date" value={data.examDate ?? ""} onChange={(e) => apply((d) => ({ ...d, examDate: e.target.value || null }))} />
      <p className="muted">
        {days === null ? "أدخل الموعد عندما يتحدد، ويمكنك تغييره في أي وقت." : days > 0 ? `المتبقي ${days} يومًا` : days === 0 ? "الامتحان اليوم" : "انتهى هذا الموعد"}
      </p>
    </section>
  );
}

function TaskRow({ t, data, today, apply, onResched, onPick, onProgress }: { t: Task; data: AppData; today: string; apply: Apply; onResched: (id: string) => void; onPick: (id: string) => void; onProgress: (taskId: string, itemId: string) => void }) {
  const linked = itemOf(data, t);
  const sug = linked ?? suggestItem(data.subjects.find((s) => s.id === t.subjectId));
  return (
    <div className={t.status === "done" ? "row done" : "row"} style={tint(colorOf(data, t.subjectId))}>
      <div className="top">
        <span className="title">{t.title}</span>
        <button className="link" onClick={() => { if (confirm("حذف هذه المهمة؟")) apply((d) => deleteTask(d, t.id, Date.now())); }}>حذف</button>
      </div>
      <span className="muted" dir="ltr">{t.date !== today ? t.date + "  " : ""}{t.start} – {t.end}</span>
      <span className="chip">{isStudy(t) ? TASK_STATUS_LABEL[t.status] : KIND_LABEL[t.kind]}</span>
      {linked && <span className="chip">{linked.title}</span>}
      {isStudy(t) && t.status !== "done" && (
        <button className="link" onClick={() => { apply((d) => setTaskStatus(sug ? setTaskItem(d, t.id, sug.id) : d, t.id, "done", Date.now())); if (sug) onProgress(t.id, sug.id); }}>تمّت</button>
      )}
      {isStudy(t) && t.status !== "done" && <button className="link" onClick={() => onResched(t.id)}>إعادة جدولة</button>}
      {isStudy(t) && t.status !== "done" && t.subjectId && <button className="link" onClick={() => onPick(t.id)}>الفصل</button>}
    </div>
  );
}

function AddTask({ data, today, apply, onClose }: { data: AppData; today: string; apply: Apply; onClose: () => void }) {
  const [title, setTitle] = useState("");
  const [subjectId, setSubjectId] = useState(data.subjects[0]?.id ?? "");
  const [date, setDate] = useState(today);
  const [start, setStart] = useState("20:00");
  const [end, setEnd] = useState("21:00");
  const [err, setErr] = useState("");
  const save = () => {
    const subject = data.subjects.find((s) => s.id === subjectId);
    const name = title.trim() || subject?.name || "";
    if (!name) return setErr("اكتب اسم المهمة أو اختر مادة.");
    if (!date || !start || !end || toMin(end) <= toMin(start)) return setErr("تأكد من التاريخ، ومن أن وقت النهاية بعد البداية.");
    const clash = data.tasks.find((t) => t.kind !== "free" && overlaps(t, { date, start, end }));
    if (clash && !confirm(`تتعارض مع «${clash.title}» (${clash.start} – ${clash.end}). هل تريد الإضافة رغم ذلك؟`)) return;
    apply((d) => ({ ...d, tasks: [...d.tasks, { id: uid("t"), date, start, end, kind: "study", subjectId: subject?.id ?? null, title: name, status: "pending" }] }));
    onClose();
  };
  return (
    <div className="form">
      <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
        <option value="">بدون مادة</option>
        {data.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
      <input placeholder="اسم المهمة (مثل: الفصل الثاني – المحاضرة الأولى)" value={title} onChange={(e) => setTitle(e.target.value)} />
      <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      <input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
      <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
      {err && <p className="err">{err}</p>}
      <div className="actions">
        <button className="primary" onClick={save}>إضافة</button>
        <button onClick={onClose}>إلغاء</button>
      </div>
    </div>
  );
}

export function TodayTab({ data, now, apply, onResched, onPick, onProgress }: { data: AppData; now: Date; apply: Apply; onResched: (id: string) => void; onPick: (id: string) => void; onProgress: (taskId: string, itemId: string) => void }) {
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [showMakeup, setShowMakeup] = useState(false);
  const [builder, setBuilder] = useState<string | null>(null);
  const [importInit, setImportInit] = useState<ParseResult | undefined>(undefined);
  const today = ymd(now);
  const list = data.tasks.filter((t) => t.date === today).sort(byStart);
  const makeup = data.tasks.filter((t) => t.date < today && isLate(t, today, minOf(now))).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const lateAll = data.tasks.filter((t) => isLate(t, today, minOf(now)));
  if (showMakeup) return <MakeupView data={data} now={now} apply={apply} onClose={() => setShowMakeup(false)} />;
  if (builder !== null) return <BuilderView data={data} apply={apply} initialText={builder} onClose={() => setBuilder(null)} onEdit={(rows) => { setImportInit({ rows, unparsed: [], notes: ["جدول مولَّد من منشئ الجداول: عدّله ثم اعتمده."] }); setBuilder(null); setImporting(true); }} />;
  if (importing) return <ImportView data={data} now={now} apply={apply} initial={importInit} onBuild={(t) => { setImporting(false); setImportInit(undefined); setBuilder(t); }} onClose={() => { setImporting(false); setImportInit(undefined); }} />;
  return (
    <>
      <h1 className="page">مهام اليوم</h1>
      <button className="add" style={{ marginTop: 0, marginBottom: 16 }} onClick={() => setImporting(true)}>استيراد جدول من نص</button>
      <button className="add" style={{ marginTop: 0, marginBottom: 16 }} onClick={() => setBuilder("")}>منشئ الجداول الذكي</button>
      {lateAll.length > 0 && <button className="add" style={{ marginTop: 0, marginBottom: 16 }} onClick={() => setShowMakeup(true)}>اقتراح جدول تعويضي ({lateAll.length} متأخرة)</button>}
      {list.length === 0 && <p className="muted">لا توجد مهام مجدولة لهذا اليوم. أضف مهامك بنفسك، مثل الاختبار الأسبوعي والمراجعة.</p>}
      {list.map((t) => <TaskRow key={t.id} t={t} data={data} today={today} apply={apply} onResched={onResched} onPick={onPick} onProgress={onProgress} />)}
      {adding ? <AddTask data={data} today={today} apply={apply} onClose={() => setAdding(false)} /> : <button className="add" onClick={() => setAdding(true)}>إضافة مهمة</button>}
      {makeup.length > 0 && (
        <>
          <h2 className="sub">مهام سابقة تحتاج إلى تعويض</h2>
          {makeup.map((t) => <TaskRow key={t.id} t={t} data={data} today={today} apply={apply} onResched={onResched} onPick={onPick} onProgress={onProgress} />)}
        </>
      )}
    </>
  );
}
