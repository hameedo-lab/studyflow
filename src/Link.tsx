import { useState } from "react";
import { applyOutcome, setTaskItem } from "./chapterlink";
import type { Outcome } from "./chapterlink";
import { newCard } from "./spaced";
import { STATUS_LABEL } from "./types";
import type { AppData } from "./types";
import type { Apply } from "./Today";

/** Choose the chapter or topic a task is about. */
export function ItemPicker({ data, taskId, apply, onClose }: { data: AppData; taskId: string; apply: Apply; onClose: () => void }) {
  const task = data.tasks.find((t) => t.id === taskId);
  const subject = data.subjects.find((s) => s.id === task?.subjectId);
  if (!task) return null;
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <h2>ماذا ستدرس في {task.title}؟</h2>
        {!subject ? <p className="warn">هذه المهمة غير مرتبطة بمادة، فلا يمكن اختيار فصل لها.</p> : (
          <div className="opts">
            {subject.items.length === 0 && <p className="muted">لا توجد فصول في هذه المادة بعد. أضفها من صفحة المادة.</p>}
            {subject.items.map((i) => (
              <button key={i.id} onClick={() => { apply((d) => setTaskItem(d, taskId, i.id)); onClose(); }}>
                {(i.group ? i.group + " — " : "") + i.title}
                <small className="muted"> {i.kind === "counter" ? `${i.done ?? 0} من ${i.total ?? 0}` : STATUS_LABEL[i.status]}{task.itemId === i.id ? " — المختار" : ""}</small>
              </button>
            ))}
            {task.itemId && <button onClick={() => { apply((d) => setTaskItem(d, taskId, undefined)); onClose(); }}>إزالة الربط</button>}
          </div>
        )}
        <div className="actions"><button onClick={onClose}>إغلاق</button></div>
      </div>
    </div>
  );
}

/** After "I finished the task": what did the session achieve on this chapter? */
export function ProgressSheet({ data, taskId, itemId, apply, onClose }: { data: AppData; taskId: string; itemId: string; apply: Apply; onClose: () => void }) {
  const task = data.tasks.find((t) => t.id === taskId);
  const subject = data.subjects.find((s) => s.id === task?.subjectId);
  const item = subject?.items.find((i) => i.id === itemId);
  const [choice, setChoice] = useState<"partial" | "complete" | "review" | "none">("partial");
  const [percent, setPercent] = useState(item?.status === "in_progress" && item.percent !== null ? String(item.percent) : "");
  const [n, setN] = useState("1");
  const [schedule, setSchedule] = useState(true);
  if (!task || !subject || !item) return null;
  const counter = item.kind === "counter";
  const save = () => {
    const o: Outcome = counter ? { kind: "add", n: Math.max(0, Math.round(Number(n) || 0)) }
      : choice === "partial" ? { kind: "partial", percent: percent === "" ? null : Math.max(0, Math.min(100, Math.round(Number(percent)))) }
      : { kind: choice };
    apply((d) => {
      let next = applyOutcome(d, subject.id, item.id, o);
      if (!counter && choice === "complete" && schedule && !next.reviews.some((r) => r.itemId === item.id)) {
        next = { ...next, reviews: [...next.reviews, newCard(new Date(), subject.id, `${subject.name} — ${item.title}`, item.id)] };
      }
      return next;
    });
    onClose();
  };
  const opt = (k: typeof choice, label: string) => <button className={choice === k ? "sel-on" : ""} onClick={() => setChoice(k)}>{label}</button>;
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <h2>ما الذي أنجزته في «{item.title}»؟</h2>
        <p className="muted">{subject.name} — لا يُحتسب الفصل مكتملًا إلا إذا اخترت ذلك أنت.</p>
        {counter ? (
          <>
            <input className="sel" type="number" inputMode="numeric" min={0} value={n} onChange={(e) => setN(e.target.value)} />
            <p className="muted">الحالي: {item.done ?? 0} من {item.total ?? 0}. سيُضاف إليه هذا العدد.</p>
          </>
        ) : (
          <>
            <div className="opts">
              {opt("partial", "ما زلت أدرسه")}
              {opt("complete", "أكملته")}
              {opt("review", "أكملته لكنه يحتاج إلى مراجعة")}
              {opt("none", "لا تغيير")}
            </div>
            {choice === "partial" && <input className="sel" type="number" inputMode="numeric" min={0} max={100} placeholder="نسبة إنجازه تقريبًا % (اختياري)" value={percent} onChange={(e) => setPercent(e.target.value)} />}
            {choice === "complete" && <label className="check"><input type="checkbox" checked={schedule} onChange={(e) => setSchedule(e.target.checked)} />جدولة مراجعة متباعدة لهذا الموضوع</label>}
          </>
        )}
        <div className="actions"><button className="primary" onClick={save}>حفظ</button><button onClick={onClose}>تخطي</button></div>
      </div>
    </div>
  );
}
