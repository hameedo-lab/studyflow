import { useEffect, useState } from "react";

export default function App() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <main className="shell">
      <header>
        <p className="day">{now.toLocaleDateString("ar-IQ", { weekday: "long", day: "numeric", month: "long" })}</p>
        <p className="clock" dir="ltr">{now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</p>
      </header>
      <section className="card">
        <h1>StudyFlow</h1>
        <p>التطبيق يعمل على هاتفك. هذه نسخة البنية الأساسية، والميزات تُضاف مرحلة بمرحلة.</p>
        <p className="build">رقم النسخة: {__BUILD__}</p>
      </section>
    </main>
  );
}
