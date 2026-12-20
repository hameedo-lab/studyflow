import { useEffect, useMemo, useRef, useState } from "react";
import { loadData, saveData } from "./storage";
import { overallProgress, uid } from "./types";
import type { AppData, Subject } from "./types";
import { SubjectDetail, SubjectsList } from "./Subjects";
import { ExamCard, NextTask, TodayStatsCard, TodayTab } from "./Today";
import { ensureTasks, isLate, minOf, timerSec, ymd } from "./schedule";
import { SettingsTab } from "./Settings";
import { PlannerView } from "./Planner";
import { StatsTab } from "./Stats";
import { ReviewHomeCard, ReviewView } from "./Review";
import { newCard } from "./spaced";
import { RescheduleSheet } from "./Reschedule";
import { ItemPicker, ProgressSheet } from "./Link";
import { buildPlan } from "./plan";
import { nativeNotifications, syncNotifications } from "./notify";

type Tab = "home" | "today" | "subjects" | "stats" | "settings";

export default function App() {
  const [data, setData] = useState<AppData | null>(null);
  const [tab, setTab] = useState<Tab>("home");
  const [openId, setOpenId] = useState<string | null>(null);
  const [planning, setPlanning] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [reschedId, setReschedId] = useState<string | null>(null);
  const [pickId, setPickId] = useState<string | null>(null);
  const [prog, setProg] = useState<{ taskId: string; itemId: string } | null>(null);
  const [now, setNow] = useState(new Date());
  const loaded = useRef(false);
  const todayKey = ymd(now);
  const [info, setInfo] = useState({ scheduled: 0, error: "" });
  // Re-schedule reminders whenever the tasks, the settings or the day change.
  const sig = useMemo(
    () => (data ? [data.settings.notify, data.settings.leadMin, todayKey, data.tasks.map((t) => t.id + t.date + t.start + t.end + t.status + t.title).join("|")].join("#") : ""),
    [data?.tasks, data?.settings, todayKey],
  );
  useEffect(() => {
    if (!data || !nativeNotifications()) return;
    const plan = buildPlan(data, Date.now());
    syncNotifications(plan)
      .then(() => setInfo({ scheduled: plan.length, error: "" }))
      .catch((e) => setInfo({ scheduled: 0, error: String(e?.message ?? e) }));
  }, [sig]);

  useEffect(() => { loadData().then((d) => { loaded.current = true; setData(ensureTasks(d, new Date())); }); }, []);
  useEffect(() => { setData((d) => (d ? ensureTasks(d, new Date()) : d)); }, [todayKey]);
  const overallNow = data ? overallProgress(data) : -1;
  useEffect(() => {
    if (!loaded.current || overallNow < 0) return;
    setData((d) => {
      if (!d) return d;
      const last = d.snapshots[d.snapshots.length - 1];
      if (last && last.date === todayKey && last.overall === overallNow) return d;
      const rest = last && last.date === todayKey ? d.snapshots.slice(0, -1) : d.snapshots;
      return { ...d, snapshots: [...rest, { date: todayKey, overall: overallNow }].slice(-400) };
    });
  }, [overallNow, todayKey]);
  useEffect(() => {
    if (!data || !loaded.current) return;
    const t = setTimeout(() => { void saveData(data); }, 300);
    return () => clearTimeout(t);
  }, [data]);
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  // The phone's back button closes the subject page instead of leaving the app.
  useEffect(() => {
    const onPop = () => setOpenId(null);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  if (!data) return <main className="shell"><p className="muted">جارٍ تحميل بياناتك…</p></main>;

  const apply = (f: (d: AppData) => AppData) => setData((d) => (d ? f(d) : d));
  const open = openId ? data.subjects.find((s) => s.id === openId) : undefined;
  const update = (s: Subject) => setData({ ...data, subjects: data.subjects.map((x) => (x.id === s.id ? s : x)) });
  const overall = overallProgress(data);
  const go = (t: Tab) => { setTab(t); setOpenId(null); setPlanning(false); setReviewing(false); window.scrollTo(0, 0); };

  return (
    <div className="app">
      <main className="shell">
        {reviewing && <ReviewView data={data} now={now} apply={apply} onClose={() => setReviewing(false)} />}
        {!reviewing && tab === "home" && (
          <>
            <header>
              <p className="day">{now.toLocaleDateString("ar-IQ", { weekday: "long", day: "numeric", month: "long" })}</p>
              <p className="clock" dir="ltr">{now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</p>
            </header>
            <NextTask data={data} now={now} apply={apply} onResched={setReschedId} onPick={setPickId} onProgress={(taskId, itemId) => setProg({ taskId, itemId })} />
            <TodayStatsCard data={data} now={now} />
            <ReviewHomeCard data={data} now={now} onOpen={() => { setReviewing(true); window.scrollTo(0, 0); }} />
            <ExamCard data={data} now={now} apply={apply} />
            <section className="card">
              <h1>تقدّمك في المنهج</h1>
              <p className="big">{overall}%</p>
              <span className="bar"><span style={{ width: overall + "%" }} /></span>
              <p className="muted">{data.fileName}</p>
            </section>
          </>
        )}
        {!reviewing && tab === "today" && <TodayTab data={data} now={now} apply={apply} onResched={setReschedId} onPick={setPickId} onProgress={(taskId, itemId) => setProg({ taskId, itemId })} />}
        {!reviewing && tab === "stats" && <StatsTab data={data} now={now} />}
        {!reviewing && tab === "settings" && <SettingsTab data={data} apply={apply} info={info} />}
        {!reviewing && tab === "subjects" && planning && <PlannerView data={data} apply={apply} onClose={() => setPlanning(false)} />}
        {!reviewing && tab === "subjects" && !planning && !open && (
          <>
            <h1 className="page">المواد</h1>
            <SubjectsList data={data} onPlan={() => { setPlanning(true); window.scrollTo(0, 0); }} onOpen={(id) => { history.pushState({ s: id }, ""); setOpenId(id); window.scrollTo(0, 0); }}
              onAdd={(v) => setData({ ...data, subjects: [...data.subjects, { id: uid("s"), ...v, items: [] }] })} />
          </>
        )}
        {!reviewing && tab === "subjects" && !planning && open && (
          <>
            <div className="topbar"><button aria-label="رجوع" onClick={() => history.back()}>→ رجوع</button><span>{open.name}</span></div>
            <SubjectDetail info={{ studiedSec: data.logs.filter((l) => l.subjectId === open.id).reduce((a, l) => a + l.seconds, 0) + (data.timer?.subjectId === open.id ? timerSec(data.timer, now.getTime()) : 0), late: data.tasks.filter((t) => t.subjectId === open.id && isLate(t, todayKey, minOf(now))).length }} reviews={data.reviews} onReview={(it) => setData({ ...data, reviews: [...data.reviews, newCard(new Date(), open.id, `${open.name} — ${it.title}`, it.id)] })} subject={open} taken={data.subjects.filter((x) => x.id !== open.id).map((x) => x.name)} onChange={update}
              onDelete={() => { setData({ ...data, subjects: data.subjects.filter((x) => x.id !== open.id) }); history.back(); }} />
          </>
        )}
      </main>
      {reschedId && <RescheduleSheet data={data} now={now} apply={apply} taskId={reschedId} onClose={() => setReschedId(null)} />}
      {pickId && <ItemPicker data={data} taskId={pickId} apply={apply} onClose={() => setPickId(null)} />}
      {prog && <ProgressSheet data={data} taskId={prog.taskId} itemId={prog.itemId} apply={apply} onClose={() => setProg(null)} />}
      <nav className="tabs">
        <button className={tab === "home" ? "on" : ""} onClick={() => go("home")}>الرئيسية</button>
        <button className={tab === "today" ? "on" : ""} onClick={() => go("today")}>اليوم</button>
        <button className={tab === "subjects" ? "on" : ""} onClick={() => go("subjects")}>المواد</button>
        <button className={tab === "stats" ? "on" : ""} onClick={() => go("stats")}>الإحصائيات</button>
        <button className={tab === "settings" ? "on" : ""} onClick={() => go("settings")}>الإعدادات</button>
      </nav>
    </div>
  );
}
