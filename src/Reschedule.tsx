import { useMemo, useState } from "react";
import { applyProposals, dailyLimit, proposeMakeup } from "./reschedule";
import type { Options, Proposal, Unplaced } from "./reschedule";
import { deleteTask, hm, isLate, minOf, toMin, ymd } from "./schedule";
import type { Apply } from "./Today";
import type { AppData } from "./types";

const DAY_NAMES = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const label = (date: string) => `${DAY_NAMES[new Date(date + "T00:00:00").getDay()]} ${date}`;

function ProposalList({ props, unplaced, limit }: { props: Proposal[]; unplaced: Unplaced[]; limit: number }) {
  return (
    <>
      {props.map((p) => (
        <div className="row" key={p.key}>
          <div className="top"><span className="title">{p.title}{p.part ? ` (جزء ${p.part})` : ""}</span></div>
          <span className="muted">من {label(p.from)}</span>
          <span className="chip" dir="ltr">{label(p.to.date)} {p.to.start}–{p.to.end}</span>
          {p.over && <p className="warn">⚠ يتجاوز حد الدراسة اليومي ({hm(limit * 60)}). لا يُعتمد إلا بموافقتك.</p>}
        </div>
      ))}
      {unplaced.map((u) => <p key={u.taskId} className="warn">⚠ لا يتسع الوقت المتاح لـ «{u.title}» ({u.minutes} د). غيّر حد الدراسة اليومي من الإعدادات أو اختر يومًا آخر.</p>)}
    </>
  );
}

/** The six options shown when a task is postponed or missed. */
export function RescheduleSheet({ data, now, apply, taskId, onClose }: { data: AppData; now: Date; apply: Apply; taskId: string; onClose: () => void }) {
  const task = data.tasks.find((t) => t.id === taskId);
  const [view, setView] = useState<"menu" | "result" | "date" | "replace">("menu");
  const [res, setRes] = useState<{ proposals: Proposal[]; unplaced: Unplaced[] }>({ proposals: [], unplaced: [] });
  const [date, setDate] = useState(ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)));
  const [subjectId, setSubjectId] = useState("");
  const [title, setTitle] = useState("");
  const [msg, setMsg] = useState("");
  if (!task) return null;
  const limit = dailyLimit(data);
  const today = ymd(now);
  const run = (o: Options) => { setRes(proposeMakeup(data, [task.id], now, o)); setView("result"); setMsg(""); };
  const approve = () => {
    if (res.proposals.some((p) => p.over) && !confirm("هذا النقل يتجاوز حد الدراسة اليومي. هل توافق؟")) return;
    apply((d) => applyProposals(d, res.proposals));
    onClose();
  };
  const replace = () => {
    const sub = data.subjects.find((s) => s.id === subjectId);
    const name = title.trim() || sub?.name || "";
    if (!name) return setMsg("اختر مادة أو اكتب اسم المهمة.");
    if (task.date < today || (task.date === today && toMin(task.end) <= minOf(now))) return setMsg("انتهى وقت هذه المهمة، فلا يمكن استبدالها في موعدها. انقلها إلى وقت آخر.");
    apply((d) => ({ ...d, tasks: d.tasks.map((t) => (t.id === task.id ? { ...t, subjectId: sub?.id ?? null, title: name, status: "pending" as const } : t)) }));
    onClose();
  };
  const tomorrow = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));

  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <h2>إعادة جدولة: {task.title}</h2>
        <p className="muted">{label(task.date)} — {task.start}–{task.end} ({toMin(task.end) - toMin(task.start)} د)</p>
        {view === "menu" && (
          <div className="opts">
            <button onClick={() => run({ dates: [today] })}>نقلها إلى وقت لاحق اليوم</button>
            <button onClick={() => run({ dates: [tomorrow] })}>نقلها إلى الغد</button>
            <button onClick={() => setView("date")}>نقلها إلى يوم آخر</button>
            <button onClick={() => run({ forceSplit: true })}>تقسيمها إلى مهام أصغر</button>
            <button onClick={() => setView("replace")}>استبدالها بمهمة أخرى</button>
            <button className="danger" onClick={() => { if (confirm("حذف هذه المهمة؟")) { apply((d) => deleteTask(d, task.id, Date.now())); onClose(); } }}>حذف المهمة</button>
            <button onClick={onClose}>إغلاق دون تغيير</button>
          </div>
        )}
        {view === "date" && (
          <>
            <input type="date" className="sel" value={date} onChange={(e) => setDate(e.target.value)} />
            <div className="actions"><button className="primary" onClick={() => date ? run({ dates: [date] }) : setMsg("اختر التاريخ.")}>اقتراح وقت</button><button onClick={() => setView("menu")}>رجوع</button></div>
          </>
        )}
        {view === "replace" && (
          <>
            <select className="sel" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
              <option value="">بدون مادة</option>
              {data.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <input className="sel" placeholder="اسم المهمة الجديدة (اختياري)" value={title} onChange={(e) => setTitle(e.target.value)} />
            <div className="actions"><button className="primary" onClick={replace}>استبدال</button><button onClick={() => setView("menu")}>رجوع</button></div>
          </>
        )}
        {view === "result" && (
          <>
            {res.proposals.length === 0 && <p className="warn">لا يوجد وقت متاح بهذا الخيار.</p>}
            <ProposalList props={res.proposals} unplaced={res.unplaced} limit={limit} />
            <div className="actions">
              {res.proposals.length > 0 && <button className="primary" onClick={approve}>اعتماد</button>}
              <button onClick={() => setView("menu")}>رجوع</button>
            </div>
          </>
        )}
        {msg && <p className="err">{msg}</p>}
      </div>
    </div>
  );
}

/** A make-up plan for all late tasks, shown for approval. */
export function MakeupView({ data, now, apply, onClose }: { data: AppData; now: Date; apply: Apply; onClose: () => void }) {
  const [t0] = useState(now);
  const today = ymd(t0);
  const late = data.tasks.filter((t) => isLate(t, today, minOf(t0))).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const [sel, setSel] = useState<string[]>(() => late.map((t) => t.id));
  const res = useMemo(() => proposeMakeup(data, sel, t0), [data.tasks, sel]);
  const limit = dailyLimit(data);
  const approve = () => {
    if (res.proposals.some((p) => p.over) && !confirm("بعض الأوقات المقترحة تتجاوز حد الدراسة اليومي. هل توافق على اعتماد الجدول كما هو؟")) return;
    apply((d) => applyProposals(d, res.proposals));
    onClose();
  };
  return (
    <>
      <h1 className="page">جدول تعويضي مقترح</h1>
      <p className="muted">يوزّع التطبيق المهام المتأخرة على الأيام الأخف حملًا، دون تجاوز حد الدراسة اليومي ({hm(limit * 60)}) إلا إذا لم يتسع الوقت، ولن يتغير شيء قبل موافقتك. الأوقات المقترحة داخل الوقت الحر قبل النوم أو في الأيام التي لا جدول ثابتًا لها.</p>
      <div className="form">
        <b>المهام المراد تعويضها</b>
        {late.map((t) => (
          <label className="check" key={t.id}>
            <input type="checkbox" checked={sel.includes(t.id)} onChange={() => setSel((s) => (s.includes(t.id) ? s.filter((x) => x !== t.id) : [...s, t.id]))} />
            {t.title} — {label(t.date)} ({toMin(t.end) - toMin(t.start)} د)
          </label>
        ))}
        {late.length === 0 && <span className="muted">لا توجد مهام متأخرة.</span>}
      </div>
      <ProposalList props={res.proposals} unplaced={res.unplaced} limit={limit} />
      <div className="actions">
        {res.proposals.length > 0 && <button className="primary" onClick={approve}>اعتماد الجدول التعويضي</button>}
        <button onClick={onClose}>إغلاق</button>
      </div>
    </>
  );
}
