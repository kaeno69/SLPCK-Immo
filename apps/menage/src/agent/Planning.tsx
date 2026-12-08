import React, { useEffect, useState } from "react";
import { Button, Empty, Icon, IconButton, KeyTag, Loading, Segmented } from "@laeti/ui";
import { addDays, capitalize, fdate, local, weekBounds, type Mission } from "@laeti/core";
import { useNav } from "../app";
import { TopBar } from "../shared";
import { useMine } from "./AgentApp";

// ------------------------------------------------------------ « Nouveau »
const seenKey = (m: Mission) => `${m.id}|${m.date}|${m.start_time ?? ""}|${m.end_time ?? ""}`;
export function useSeen(list: Mission[] | undefined, role = "agent") {
  const key = `laeti_seen_${role}`;
  const [seen] = useState(() => { const s = local.get<string[] | null>(key, null); return { set: new Set(s ?? []), first: s === null }; });
  useEffect(() => {
    if (!list) return;
    const id = setTimeout(() => local.set(key, [...new Set([...list.map(seenKey), ...[...seen.set].slice(-400)])]), 4000);
    return () => clearTimeout(id);
  }, [list]); // eslint-disable-line react-hooks/exhaustive-deps
  return (m: Mission) => !seen.first && !seen.set.has(seenKey(m)) && (m.status === "a_faire" || m.status === "en_cours");
}
export const NewPill = () => <span className="pill nouveau" style={{ justifySelf: "start" }}>Nouveau</span>;

function DayHeading({ iso, today }: { iso: string; today: string }) {
  const d = new Date(iso + "T12:00:00");
  return (
    <div className="row" style={{ margin: "18px 2px 8px", gap: 10 }}>
      <span className="t-h" style={{ color: iso === today ? "var(--brand-text)" : undefined }}>{iso === today ? "Aujourd'hui" : capitalize(d.toLocaleDateString("fr-FR", { weekday: "long" }))}</span>
      <span className="t-muted">{d.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}</span>
    </div>
  );
}

export function Planning() {
  const nav = useNav();
  const { data, error } = useMine();
  const [mode, setMode] = useState<"week" | "month">(() => local.get("laeti_view", "week"));
  const [ref, setRef] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const isNew = useSeen(data?.missions);
  if (error && !data) return <div className="page"><Empty title="Planning indisponible">{error}</Empty></div>;
  if (!data) return <div className="page"><TopBar title="Planning" /><Loading /></div>;
  const t = data.today, r = ref ?? t;
  const open = (m: Mission) => nav.push({ type: "mission", id: m.id });
  const card = (m: Mission) => <KeyTag key={m.id} m={m} compact onClick={() => open(m)} extra={isNew(m) && <NewPill />} />;

  let body: React.ReactNode;
  if (mode === "week") {
    const [a, b] = weekBounds(r);
    const A = new Date(a + "T12:00:00"), B = new Date(b + "T12:00:00");
    const lbl = A.getMonth() === B.getMonth()
      ? `${A.getDate()} – ${B.getDate()} ${B.toLocaleDateString("fr-FR", { month: "long" })}`
      : `${A.getDate()} ${A.toLocaleDateString("fr-FR", { month: "short" })} – ${B.getDate()} ${B.toLocaleDateString("fr-FR", { month: "short" })}`;
    const list = data.missions.filter((m) => m.date >= a && m.date <= b);
    const days = [...new Set(list.map((m) => m.date))];
    body = (
      <>
        <Stepper label={lbl} prev={() => setRef(addDays(r, -7))} next={() => setRef(addDays(r, 7))} />
        {days.length ? days.map((d) => <div key={d}><DayHeading iso={d} today={t} />{list.filter((m) => m.date === d).map(card)}</div>)
          : <div className="card flat" style={{ textAlign: "center", marginTop: 14 }}><span className="t-sub">Aucune mission cette semaine.</span></div>}
        {weekBounds(r)[0] !== weekBounds(t)[0] && <Button variant="ghost" block onClick={() => setRef(null)} style={{ marginTop: 10 }}>Revenir à cette semaine</Button>}
      </>
    );
  } else {
    const month = r.slice(0, 7), day = sel ?? t;
    const [y, mo] = month.split("-").map(Number);
    const firstDow = (new Date(y, mo - 1, 1).getDay() + 6) % 7, n = new Date(y, mo, 0).getDate();
    const byDay: Record<string, Mission[]> = {};
    data.missions.forEach((m) => (byDay[m.date] ??= []).push(m));
    const cells: React.ReactNode[] = Array.from({ length: firstDow }, (_, i) => <span key={"e" + i} />);
    for (let i = 1; i <= n; i++) {
      const k = `${month}-${String(i).padStart(2, "0")}`, ms = byDay[k] ?? [];
      cells.push(
        <button key={k} type="button" className={`cal-d${k === t ? " today" : ""}${k === day ? " sel" : ""}`} onClick={() => setSel(k)} aria-label={`${fdate(k)} : ${ms.length} mission(s)`}>
          <span>{i}</span><span className="cal-dots">{ms.slice(0, 3).map((m) => <i key={m.id} className={m.status} />)}</span>
        </button>,
      );
    }
    const shift = (k: number) => { const d = new Date(y, mo - 1 + k, 1); setRef(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`); };
    body = (
      <>
        <Stepper label={capitalize(new Date(y, mo - 1, 15).toLocaleDateString("fr-FR", { month: "long", year: "numeric" }))} prev={() => shift(-1)} next={() => shift(1)} />
        <div className="card" style={{ padding: 10, marginTop: 10 }}>
          <div className="cal">{["L", "M", "M", "J", "V", "S", "D"].map((x, i) => <span key={i} className="cal-dow">{x}</span>)}{cells}</div>
        </div>
        <DayHeading iso={day} today={t} />
        {(byDay[day] ?? []).length ? byDay[day].map(card) : <p className="t-muted" style={{ margin: "0 2px" }}>Pas de ménage ce jour-là.</p>}
      </>
    );
  }

  return (
    <div className="page">
      <TopBar title="Planning" />
      <Segmented label="Affichage" value={mode} onChange={(v) => { setMode(v); local.set("laeti_view", v); }} options={[["week", "Semaine"], ["month", "Mois"]]} />
      {body}
    </div>
  );
}

function Stepper({ label, prev, next }: { label: string; prev: () => void; next: () => void }) {
  return (
    <div className="row" style={{ marginTop: 14 }}>
      <IconButton icon="back" label="Précédent" plain onClick={prev} />
      <b className="grow t-h" style={{ textAlign: "center" }}>{label}</b>
      <button type="button" className="icon-btn plain" aria-label="Suivant" onClick={next}><Icon name="chevron" /></button>
    </div>
  );
}

export function MissionsList() {
  const nav = useNav();
  const { data, error, reload } = useMine();
  const isNew = useSeen(data?.missions);
  if (error && !data) return <div className="page"><Empty title="Missions indisponibles">{error}</Empty></div>;
  if (!data) return <div className="page"><TopBar title="Mes missions" /><Loading /></div>;
  const t = data.today, ms = data.missions;
  const groups: [string, Mission[]][] = [
    ["En cours", ms.filter((m) => m.status === "en_cours")],
    ["En retard", ms.filter((m) => m.status === "a_faire" && m.date < t)],
    ["À venir", ms.filter((m) => m.status === "a_faire" && m.date >= t)],
    ["Terminées", ms.filter((m) => m.status === "terminee" || m.status === "validee").reverse().slice(0, 15)],
  ];
  return (
    <div className="page">
      <TopBar title="Mes missions" right={<IconButton icon="sync" label="Actualiser" onClick={reload} />} />
      {ms.length ? groups.filter(([, l]) => l.length).map(([label, l]) => (
        <section key={label}>
          <h2 className="section-title">{label} <span className="t-muted">{l.length}</span></h2>
          {l.map((m) => (
            <div key={m.id} className="row top" style={{ marginBottom: 10, gap: 10 }}>
              <div className="mday"><span>{new Date(m.date + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "")}</span><b>{+m.date.slice(8)}</b></div>
              <div className="grow"><KeyTag m={m} compact onClick={() => nav.push({ type: "mission", id: m.id })} extra={isNew(m) && <NewPill />} /></div>
            </div>
          ))}
        </section>
      )) : <Empty title="Aucune mission">Tes ménages apparaîtront ici dès qu'une réservation sera enregistrée.</Empty>}
    </div>
  );
}
