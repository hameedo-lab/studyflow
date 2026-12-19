import { useState } from "react";
import type { CSSProperties } from "react";
import { dueCards, nextInterval, newCard, rate, RATING_LABEL } from "./spaced";
import { ymd } from "./schedule";
import type { AppData, Rating, ReviewCard } from "./types";
import type { Apply } from "./Today";

const tint = (c: string) => ({ "--c": c }) as CSSProperties;
const when = (days: number) => (days === 1 ? "غدًا" : days === 2 ? "بعد يومين" : days <= 10 ? `بعد ${days} أيام` : `بعد ${days} يومًا`);

export function ReviewHomeCard({ data, now, onOpen }: { data: AppData; now: Date; onOpen: () => void }) {
  const n = dueCards(data, ymd(now)).length;
  return (
    <section className="card">
      <h1>المراجعة المتباعدة</h1>
      <p className="muted">{data.reviews.length === 0 ? "لم تُجدول مراجعة بعد. بعد إنهاء موضوع اضغط «جدولة مراجعة» في صفحة المادة." : n ? `${n} موضوعًا مستحقًا للمراجعة الآن.` : "لا توجد مراجعات مستحقة اليوم."}</p>
      <div className="actions"><button className="primary" onClick={onOpen}>اختبر ذاكرتي</button></div>
    </section>
  );
}

export function ReviewView({ data, now, apply, onClose }: { data: AppData; now: Date; apply: Apply; onClose: () => void }) {
  const today = ymd(now);
  const due = dueCards(data, today);
  const card = due[0];
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState("");
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [subjectId, setSubjectId] = useState(data.subjects[0]?.id ?? "");
  const subj = (id: string | null) => data.subjects.find((s) => s.id === id);
  const answer = (c: ReviewCard, r: Rating) => {
    setMsg(r === "forgot" ? "لا بأس، سنعيد مراجعته غدًا." : `تم. المراجعة القادمة ${when(nextInterval(c.interval, r))}.`);
    setShow(false);
    apply((d) => ({ ...d, reviews: d.reviews.map((x) => (x.id === c.id ? rate(x, r, new Date()) : x)) }));
  };
  const add = () => {
    if (!title.trim()) return setMsg("اكتب اسم الموضوع.");
    apply((d) => ({ ...d, reviews: [...d.reviews, newCard(new Date(), subjectId || null, title.trim(), undefined, note)] }));
    setTitle(""); setNote(""); setAdding(false); setMsg("أُضيف الموضوع، وتبدأ مراجعته غدًا.");
  };
  const upcoming = data.reviews.filter((c) => c.due > today).sort((a, b) => a.due.localeCompare(b.due));

  return (
    <>
      <div className="topbar"><button aria-label="رجوع" onClick={onClose}>→ رجوع</button><span>اختبر ذاكرتي</span></div>
      {card ? (
        <section className="card next" style={tint(subj(card.subjectId)?.color ?? "var(--accent)")}>
          <p className="muted">{subj(card.subjectId)?.name ?? "موضوع"} — المتبقي اليوم: {due.length}</p>
          <h1>{card.title}</h1>
          <p className="muted">تذكّر ما تستطيع عن هذا الموضوع (القوانين، الأفكار الرئيسية، الأمثلة) قبل أن تقيّم نفسك.</p>
          {card.note && (show ? <p className="notebox">{card.note}</p> : <div className="actions"><button onClick={() => setShow(true)}>أظهر ما كتبته</button></div>)}
          <div className="rate">
            {(["forgot", "hard", "good", "easy"] as Rating[]).map((r) => (
              <button key={r} className={r === "forgot" ? "danger" : r === "easy" ? "primary" : ""} onClick={() => answer(card, r)}>
                {RATING_LABEL[r]}<small>{when(nextInterval(card.interval, r))}</small>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <section className="card"><h1>لا توجد مراجعات مستحقة</h1><p className="muted">{upcoming.length ? `أقرب مراجعة: ${upcoming[0].title} في ${upcoming[0].due}.` : "أضف موضوعًا للمراجعة من الأسفل، أو من صفحة المادة بعد إنهاء موضوع."}</p></section>
      )}
      {msg && <p className="muted">{msg}</p>}

      {upcoming.length > 0 && <h2 className="sub">المراجعات القادمة</h2>}
      {upcoming.map((c) => (
        <div className="row" key={c.id} style={tint(subj(c.subjectId)?.color ?? "#8a94a6")}>
          <div className="top"><span className="title">{c.title}</span>
            <button className="link" onClick={() => { if (confirm("حذف هذه المراجعة؟")) apply((d) => ({ ...d, reviews: d.reviews.filter((x) => x.id !== c.id) })); }}>حذف</button></div>
          <span className="muted" dir="ltr">{c.due}</span><span className="chip">{subj(c.subjectId)?.name ?? "—"}</span>
          <button className="link" onClick={() => apply((d) => ({ ...d, reviews: d.reviews.map((x) => (x.id === c.id ? { ...x, due: today } : x)) }))}>راجعه الآن</button>
        </div>
      ))}

      {adding ? (
        <div className="form">
          <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
            <option value="">بدون مادة</option>
            {data.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <input placeholder="الموضوع (مثل: قوانين نيوتن)" value={title} onChange={(e) => setTitle(e.target.value)} />
          <textarea className="report" rows={3} placeholder="نقاط تريد تذكّرها (اختياري)" value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="actions"><button className="primary" onClick={add}>إضافة</button><button onClick={() => setAdding(false)}>إلغاء</button></div>
        </div>
      ) : (
        <button className="add" onClick={() => setAdding(true)}>إضافة موضوع للمراجعة</button>
      )}
    </>
  );
}
