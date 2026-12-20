import { useState } from "react";
import { addLectures, applyOutcome, checksOf, reqsOf, setChecks, setTaskItem } from "./chapterlink";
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
  const [checks, setCk] = useState<string[]>(() => (subject && item ? checksOf(subject, item) : []));
  const [review, setReview] = useState(item?.status === "needs_review");
  const [lecNow, setLecNow] = useState("");
  if (!task || !subject || !item) return null;
  const counter = item.kind === "counter";
  const reqs = reqsOf(subject);
  const useReqs = !counter && reqs.length > 0;
  const save = () => {
    const o: Outcome = counter ? { kind: "add", n: Math.max(0, Math.round(Number(n) || 0)) }
      : choice === "partial" ? { kind: "partial", percent: percent === "" ? null : Math.max(0, Math.min(100, Math.round(Number(percent)))) }
      : { kind: choice };
    apply((d) => {
      let next = useReqs
        ? { ...d, subjects: d.subjects.map((s) => (s.id === subject.id ? setChecks(s, item.id, checks, review) : s)) }
        : applyOutcome(d, subject.id, item.id, o);
      next = addLectures(next, subject.id, item.id, Math.round(Number(lecNow) || 0));
      const finishedNow = useReqs ? checks.length >= reqs.length : choice === "complete";
      if (!counter && finishedNow && schedule && !next.reviews.some((r) => r.itemId === item.id)) {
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
            {useReqs ? (
              <div className="checklist">
                <p className="muted">ضع علامة على ما استوفيته من شروط الإكمال:</p>
                {reqs.map((r) => (
                  <label className="check" key={r.id}>
                    <input type="checkbox" checked={checks.includes(r.id)} onChange={(e) => setCk(e.target.checked ? [...checks, r.id] : checks.filter((x) => x !== r.id))} />
                    {r.label}
                  </label>
                ))}
                <label className="check"><input type="checkbox" disabled={checks.length < reqs.length} checked={review} onChange={(e) => setReview(e.target.checked)} />يحتاج إلى مراجعة</label>
                {checks.length >= reqs.length && <label className="check"><input type="checkbox" checked={schedule} onChange={(e) => setSchedule(e.target.checked)} />جدولة مراجعة متباعدة لهذا الموضوع</label>}
              </div>
            ) : (
            <div className="opts">
              {opt("partial", "ما زلت أدرسه")}
              {opt("complete", "أكملته")}
              {opt("review", "أكملته لكنه يحتاج إلى مراجعة")}
              {opt("none", "لا تغيير")}
            </div>
            )}
            {item.lectures ? <input className="sel" type="number" inputMode="numeric" min={0} placeholder={`محاضرات شاهدتها الآن (${item.lecturesDone ?? 0} من ${item.lectures})`} value={lecNow} onChange={(e) => setLecNow(e.target.value)} /> : null}
            {!useReqs && choice === "partial" && <input className="sel" type="number" inputMode="numeric" min={0} max={100} placeholder="نسبة إنجازه تقريبًا % (اختياري)" value={percent} onChange={(e) => setPercent(e.target.value)} />}
            {!useReqs && choice === "complete" && <label className="check"><input type="checkbox" checked={schedule} onChange={(e) => setSchedule(e.target.checked)} />جدولة مراجعة متباعدة لهذا الموضوع</label>}
          </>
        )}
        <div className="actions"><button className="primary" onClick={save}>حفظ</button><button onClick={onClose}>تخطي</button></div>
      </div>
    </div>
  );
}
