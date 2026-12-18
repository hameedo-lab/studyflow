import { useState } from "react";
import type { CSSProperties } from "react";
import { addDays, dayStat, heatCells, hoursText, kept, lastDays, report, subjectTime } from "./statscalc";
import { hm, ymd } from "./schedule";
import { subjectProgress } from "./types";
import type { AppData } from "./types";

const SHORT = ["أحد", "اثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"];
const PERIODS = [{ k: "day", n: 1, t: "اليوم" }, { k: "week", n: 7, t: "الأسبوع" }, { k: "month", n: 30, t: "الشهر" }] as const;
const hrs = (sec: number) => (sec / 3600).toFixed(1);

function Empty({ children }: { children: string }) { return <p className="muted">{children}</p>; }

export function StatsTab({ data, now }: { data: AppData; now: Date }) {
  const [pi, setPi] = useState(1);
  const [pick, setPick] = useState<{ date: string; sec: number } | null>(null);
  const P = PERIODS[pi];
  const r = report(data, P.n, now);
  const dates = lastDays(P.n, now);
  const week = lastDays(7, now).map((x) => dayStat(data, x, now));
  const maxWeek = Math.max(1, ...week.map((x) => Math.max(x.studiedSec / 3600, x.plannedMin / 60)));
  const subj = subjectTime(data, dates, now);
  const subjTotal = subj.reduce((a, x) => a + x.sec, 0);
  const hasAnyLog = data.logs.length > 0 || !!data.timer;

  // progress over the last 30 days, from the daily snapshots
  const snaps = data.snapshots.filter((s) => s.date >= lastDays(30, now)[0]);
  const pts = snaps.map((s) => {
    const ago = Math.round((new Date(ymd(now) + "T00:00:00").getTime() - new Date(s.date + "T00:00:00").getTime()) / 86400000);
    return { x: (ago / 29) * 300, y: 110 - (s.overall / 100) * 100, v: s.overall };
  });

  const heat = heatCells(data, 12, now);
  const level = (sec: number) => (sec <= 0 ? 0 : sec < 1800 ? 1 : sec < 5400 ? 2 : sec < 10800 ? 3 : 4);

  return (
    <>
      <h1 className="page">الإحصائيات</h1>
      <div className="seg">
        {PERIODS.map((p, i) => <button key={p.k} className={i === pi ? "on" : ""} onClick={() => setPi(i)}>{p.t}</button>)}
      </div>

      <section className="stats">
        <div><b>{hoursText(r.studiedSec)}</b><span>ساعات الدراسة</span></div>
        <div><b>{hm(r.plannedMin * 60)}</b><span>المخطط له</span></div>
        <div><b>{r.done} / {r.total}{r.total ? ` (${Math.round((r.done / r.total) * 100)}%)` : ""}</b><span>مهام مكتملة</span></div>
        <div><b>{r.late}</b><span>مهام متأخرة الآن</span></div>
        <div><b>{r.keptDays} / {P.n}</b><span>أيام ملتزم بها</span></div>
        <div><b>{r.avgSec === null ? "—" : hoursText(r.avgSec)}</b><span>متوسط الدراسة يوميًا</span></div>
      </section>
      {r.top && <p className="muted">أكثر مادة درستها في هذه الفترة: {r.top}</p>}
      {!hasAnyLog && <Empty>لا توجد جلسات دراسة مسجلة بعد. شغّل المؤقت من الرئيسية لتظهر ساعاتك هنا. وتُحتسب «المهام المكتملة» حتى دون مؤقت.</Empty>}

      <section className="card">
        <h1>الإنجاز الأسبوعي</h1>
        <p className="muted">آخر 7 أيام: الإطار المتقطع للمخطط له، والعمود الملوّن لما درسته فعلًا (بالساعات).</p>
        <div className="bars">
          {week.map((x) => (
            <div className="bcol" key={x.date}>
              <span>{x.studiedSec ? hrs(x.studiedSec) : ""}</span>
              <div className="bwrap">
                {x.plannedMin > 0 && <div className="bplan" style={{ height: `${(x.plannedMin / 60 / maxWeek) * 100}%` }} />}
                <div className="bdone" style={{ height: `${(x.studiedSec / 3600 / maxWeek) * 100}%` }} />
              </div>
              <span>{SHORT[new Date(x.date + "T00:00:00").getDay()]}</span>
            </div>
          ))}
        </div>
        {week.every((x) => x.plannedMin === 0 && x.studiedSec === 0) && <Empty>لا توجد بيانات كافية لهذا الأسبوع بعد.</Empty>}
      </section>

      <section className="card">
        <h1>توزيع الوقت على المواد</h1>
        {subj.length === 0 ? <Empty>لا يوجد وقت مسجّل في هذه الفترة.</Empty> : subj.map((s) => (
          <div className="hrow" key={s.id} style={{ ["--c" as string]: s.color } as CSSProperties}>
            <span>{s.name}</span><span className="muted">{hoursText(s.sec)} ({Math.round((s.sec / subjTotal) * 100)}%)</span>
            <span className="bar"><span style={{ width: `${(s.sec / subjTotal) * 100}%` }} /></span>
          </div>
        ))}
      </section>

      <section className="card">
        <h1>نسبة إكمال المواد</h1>
        {data.subjects.map((s) => (
          <div className="hrow" key={s.id} style={{ ["--c" as string]: s.color } as CSSProperties}>
            <span>{s.name}</span><span className="muted">{subjectProgress(s)}%</span>
            <span className="bar"><span style={{ width: `${subjectProgress(s)}%` }} /></span>
          </div>
        ))}
      </section>

      <section className="card">
        <h1>تطوّر الإنجاز الشهري</h1>
        {pts.length < 2 ? (
          <Empty>يبدأ التطبيق بتسجيل نسبة إنجازك كل يوم من الآن، فيظهر الرسم بعد يومين من الاستخدام.</Empty>
        ) : (
          <svg viewBox="0 0 300 120" className="line" role="img" aria-label="تطور نسبة إكمال المنهج">
            {[0, 50, 100].map((v) => <line key={v} x1="0" x2="300" y1={110 - v} y2={110 - v} stroke="currentColor" opacity=".15" />)}
            <polyline fill="none" stroke="var(--accent)" strokeWidth="2.5" points={pts.map((p) => `${p.x},${p.y}`).join(" ")} />
            {pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r="3" fill="var(--accent)" />)}
          </svg>
        )}
        {pts.length >= 2 && <p className="muted">من {pts[pts.length - 1].v}% إلى {pts[0].v}% خلال الفترة المسجّلة (الأحدث على اليسار).</p>}
      </section>

      <section className="card">
        <h1>خريطة النشاط اليومية</h1>
        <p className="muted">آخر 12 أسبوعًا، كل مربع يوم، وكلما اشتد اللون زادت ساعات الدراسة. اضغط على مربع لترى تفاصيله.</p>
        <div className="heat">
          {heat.map((c, i) => c
            ? <button key={i} aria-label={c.date} className={`cell l${level(c.sec)}`} onClick={() => setPick(c)} />
            : <span key={i} className="cell none" />)}
        </div>
        {pick && <p className="muted">{pick.date}: {pick.sec ? hoursText(pick.sec) : "لا دراسة مسجّلة"}</p>}
      </section>

      <section className="card">
        <h1>المخطط مقابل الفعلي (آخر 7 أيام)</h1>
        {week.map((x) => (
          <p key={x.date} className="muted cmp">
            {SHORT[new Date(x.date + "T00:00:00").getDay()]} {x.date.slice(5)}: مخطط {hm(x.plannedMin * 60)} — فعلي {hoursText(x.studiedSec)} — منجز {x.done}/{x.total}{kept(x) ? " ✓" : ""}
          </p>
        ))}
      </section>
    </>
  );
}
