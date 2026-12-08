// Récap du mois : chiffres clés, temps par agent, ménages regroupés par semaine.
import React, { useMemo, useState } from "react";
import { Empty, Icon, IconButton, Loading } from "@laeti/ui";
import { STATUS_LABEL, addDays, capitalize, durationLabel, minutesBetween, missionTitle, weekBounds, type Mission } from "@laeti/core";
import { useData, useNav } from "../app";
import { useDash } from "./AdminApp";

const AGENT_COLORS = ["#8970EC", "#5FC4D9", "#F3BC62", "#7FD6A4", "#FF8FB1", "#B7B3CC"];
/** Au-delà de ce pourcentage de dépassement, l'écart passe au rouge. */
const OVER_PCT = 15;

const realMin = (m: Mission) => (m.started_at && m.finished_at ? Math.max(0, Math.round((+new Date(m.finished_at) - +new Date(m.started_at)) / 60000)) : 0);
const planMin = (m: Mission) => minutesBetween(m.start_time, m.end_time);
const signed = (min: number) => (min === 0 ? "0h00" : `${min > 0 ? "+" : "−"}${durationLabel(Math.abs(min))}`);
const tone = (plan: number, real: number) => {
  if (!plan || !real) return "neutral";
  const pct = ((real - plan) / plan) * 100;
  return real <= plan ? "ok" : pct <= OVER_PCT ? "warn" : "bad";
};
const isOver = (m: Mission) => tone(planMin(m), realMin(m)) === "bad";
const monthLabel = (mo: string) => capitalize(new Date(mo + "-15T12:00:00").toLocaleDateString("fr-FR", { month: "long", year: "numeric" }));
const shiftMonth = (mo: string, k: number) => { const d = new Date(+mo.slice(0, 4), +mo.slice(5) - 1 + k, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };

function weekLabel(monday: string) {
  const a = new Date(monday + "T12:00:00"), b = new Date(addDays(monday, 6) + "T12:00:00");
  const m = (d: Date) => d.toLocaleDateString("fr-FR", { month: "long" });
  return a.getMonth() === b.getMonth() ? `Semaine du ${a.getDate()} au ${b.getDate()} ${m(b)}` : `Semaine du ${a.getDate()} ${m(a)} au ${b.getDate()} ${m(b)}`;
}

export function Recap() {
  const nav = useNav();
  const { data: d } = useDash();
  const [month, setMonth] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>("all");
  const [allWeeks, setAllWeeks] = useState(false);
  const mo = month ?? d?.today.slice(0, 7) ?? "";
  const { data, error } = useData<{ missions: Mission[] }>(`recap:${mo}`, (api) => (mo ? api.call("recap", { month: mo }) : Promise.resolve({ missions: [] })));
  const missions = data?.missions ?? [];

  const r = useMemo(() => {
    // Agents (on garde l'ordre d'apparition pour des couleurs stables)
    const agents: { key: string; name: string; color: string; n: number; plan: number; real: number; nReal: number }[] = [];
    const color: Record<string, string> = {};
    for (const m of missions) {
      const key = m.cleaner?.id ?? "none";
      let a = agents.find((x) => x.key === key);
      if (!a) { a = { key, name: m.cleaner?.name ?? "Sans agent", color: AGENT_COLORS[agents.length % AGENT_COLORS.length], n: 0, plan: 0, real: 0, nReal: 0 }; agents.push(a); color[key] = a.color; }
      a.n++; a.plan += planMin(m);
      const rm = realMin(m); if (rm) { a.real += rm; a.nReal++; }
    }
    agents.sort((a, b) => b.n - a.n);
    const plan = agents.reduce((s, a) => s + a.plan, 0), real = agents.reduce((s, a) => s + a.real, 0), nReal = agents.reduce((s, a) => s + a.nReal, 0);

    const shown = missions.filter((m) => filter === "all" || (filter === "over" ? isOver(m) : (m.cleaner?.id ?? "none") === filter));
    const weeks = new Map<string, Mission[]>();
    for (const m of [...shown].sort((a, b) => b.date.localeCompare(a.date))) {
      const k = weekBounds(m.date)[0];
      weeks.set(k, [...(weeks.get(k) ?? []), m]);
    }
    return { agents, color, plan, real, nReal, weeks: [...weeks.entries()], over: missions.filter(isOver).length };
  }, [missions, filter]);

  const csv = () => {
    const rows = [["Date", "Logement", "Mission", "Agent", "Statut", "Prévu (min)", "Réel (min)", "Écart (min)"],
      ...missions.map((m) => [m.date, m.property?.name ?? "", m.kind === "speciale" ? m.title ?? "" : "Ménage", m.cleaner?.name ?? "", STATUS_LABEL[m.status], planMin(m), realMin(m), realMin(m) ? realMin(m) - planMin(m) : ""])];
    const text = "﻿" + rows.map((x) => x.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(";")).join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" })); a.download = `menages-${mo}.csv`; a.click();
  };

  const diffAll = r.real - r.plan;
  const weeksShown = allWeeks ? r.weeks : r.weeks.slice(0, 2);
  const hidden = r.weeks.length - weeksShown.length;

  return (
    <div className="page wide recap">
      <header className="recap-head">
        <div className="grow">
          <div className="recap-kicker">Récap du mois</div>
          <div className="row" style={{ gap: 8, marginTop: 4 }}>
            <IconButton icon="back" label="Mois précédent" onClick={() => { setMonth(shiftMonth(mo, -1)); setAllWeeks(false); }} />
            <h1 className="recap-month">{mo ? monthLabel(mo) : "…"}</h1>
            <button type="button" className="icon-btn" aria-label="Mois suivant" onClick={() => { setMonth(shiftMonth(mo, 1)); setAllWeeks(false); }}><Icon name="chevron" /></button>
          </div>
        </div>
        <button type="button" className="btn" disabled={!missions.length} onClick={csv}><Icon name="download" />Exporter pour Excel</button>
      </header>

      {error && !data ? <Empty title="Récap indisponible">{error}</Empty> : !data ? <Loading /> : !missions.length ? (
        <div className="card flat" style={{ marginTop: 8 }}><span className="t-sub">Aucun ménage terminé en {monthLabel(mo).toLowerCase()}.</span></div>
      ) : (
        <>
          <section className="recap-kpis">
            <div className="recap-kpi hero"><b>{missions.length}</b><span>ménage{missions.length > 1 ? "s" : ""} terminé{missions.length > 1 ? "s" : ""}</span></div>
            <div className="recap-kpi"><b>{durationLabel(r.real)}</b><span>de travail pointé</span></div>
            <div className="recap-kpi"><b className={diffAll > 0 ? "warn" : "ok"}>{signed(diffAll)}</b><span>{diffAll > 0 ? "de plus" : diffAll < 0 ? "de moins" : "d'écart"} que prévu ({durationLabel(r.plan)})</span></div>
            <div className="recap-kpi"><b>{r.nReal ? durationLabel(Math.round(r.real / r.nReal)) : "—"}</b><span>en moyenne par ménage</span></div>
          </section>

          <section>
            <h2 className="recap-h2">Agents</h2>
            <div className="recap-agents">
              {r.agents.map((a) => {
                const max = Math.max(a.plan, a.real, 1) * 1.15, d = a.real - a.plan;
                return (
                  <article key={a.key} className="recap-agent">
                    <div className="row">
                      <span className="recap-av" style={{ background: a.color }}>{a.name.trim()[0]?.toUpperCase()}</span>
                      <div className="grow"><div className="t-h">{a.name}</div><div className="t-muted">{a.n} ménage{a.n > 1 ? "s" : ""}{a.nReal ? ` · ${durationLabel(Math.round(a.real / a.nReal))} en moyenne` : ""}</div></div>
                      {a.nReal > 0 && <span className={`recap-chip ${d > 0 ? "warn" : "ok"}`}>{signed(d)}</span>}
                    </div>
                    <div className="grid-2">
                      <div className="recap-cell"><span>Prévu</span><b>{durationLabel(a.plan)}</b></div>
                      <div className="recap-cell"><span>Réel</span><b>{a.nReal ? durationLabel(a.real) : "—"}</b></div>
                    </div>
                    <div>
                      <div className="recap-bar"><i style={{ width: `${(a.real / max) * 100}%`, background: a.color }} /><em style={{ left: `${(a.plan / max) * 100}%` }} /></div>
                      <div className="t-muted t-small" style={{ marginTop: 8 }}>Trait blanc : temps prévu</div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          <section>
            <div className="recap-listhead">
              <h2 className="recap-h2 grow" style={{ margin: 0 }}>Ménages du mois</h2>
              <div className="chips" role="group" aria-label="Filtrer">
                <button type="button" className="chip" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>Tous · {missions.length}</button>
                {r.agents.map((a) => <button key={a.key} type="button" className="chip" aria-pressed={filter === a.key} onClick={() => setFilter(a.key)}>{a.name.split(" ")[0]} · {a.n}</button>)}
                {r.over > 0 && <button type="button" className="chip" aria-pressed={filter === "over"} onClick={() => setFilter("over")}>Dépassements · {r.over}</button>}
              </div>
            </div>

            {weeksShown.length ? weeksShown.map(([monday, list]) => (
              <div key={monday} className="recap-week">
                <div className="recap-weekhead"><b>{weekLabel(monday)}</b><span>{list.length} ménage{list.length > 1 ? "s" : ""} · {durationLabel(list.reduce((s, m) => s + realMin(m), 0))}</span></div>
                <div className="recap-rows">
                  {list.map((m) => {
                    const p = planMin(m), re = realMin(m), t = tone(p, re), max = Math.max(p, re, 1) * 1.15, dd = re - p;
                    const dt = new Date(m.date + "T12:00:00");
                    return (
                      <button key={m.id} type="button" className="recap-row" onClick={() => nav.push({ type: "mission", id: m.id })}>
                        <span className="recap-date"><span>{dt.toLocaleDateString("fr-FR", { weekday: "short" })}</span><b>{dt.getDate()}</b></span>
                        <span className="recap-stripe" style={{ background: r.color[m.cleaner?.id ?? "none"] }} />
                        <span className="grow recap-what">
                          {m.kind === "speciale" && <span className="pill flag" style={{ marginBottom: 4 }}>Mission particulière</span>}
                          <b>{missionTitle(m)}</b>
                          <span>{m.kind === "speciale" ? `${m.property?.name ?? ""} · ` : ""}{m.cleaner?.name ?? "Sans agent"}</span>
                        </span>
                        <span className="recap-time">
                          <span className="row" style={{ justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                            <b>{re ? durationLabel(re) : "—"}</b>
                            <span className={`recap-diff ${t}`}>{!re ? "non pointé" : dd === 0 ? "pile à l'heure" : `${dd > 0 ? "+" : "−"}${Math.abs(dd)} min`}</span>
                          </span>
                          {p > 0 && re > 0 && <span className="recap-bar thin"><i className={t} style={{ width: `${(re / max) * 100}%` }} /><em style={{ left: `${(p / max) * 100}%` }} /></span>}
                          <span className="t-small t-muted">{p ? `prévu ${durationLabel(p)}` : "horaire libre"}</span>
                        </span>
                        <span className="recap-status"><span className={`pill ${m.status === "validee" ? "validee" : "terminee"}`}>{m.status === "validee" ? "Validée" : "À valider"}</span></span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )) : <div className="card flat"><span className="t-sub">Aucun ménage pour ce filtre.</span></div>}

            {hidden > 0 && <button type="button" className="recap-more" onClick={() => setAllWeeks(true)}>Voir {hidden > 1 ? `les ${hidden} semaines précédentes` : "la semaine précédente"}</button>}
            <p className="t-muted">Seuls les ménages terminés ou validés sont comptés. « Réel » = temps entre le début et la fin pointés dans l'appli. Écart en vert : dans les temps ; ambre : jusqu'à {OVER_PCT} % de plus ; rouge : au-delà.</p>
          </section>
        </>
      )}
    </div>
  );
}
