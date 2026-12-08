import React, { useState } from "react";
import { Button, Empty, Field, Loading } from "@laeti/ui";
import { STATUS_LABEL, durationLabel, fshort, minutesBetween, type Mission } from "@laeti/core";
import { useData } from "../app";
import { TopBar } from "../shared";
import { useDash } from "./AdminApp";

const real = (m: Mission) => (m.started_at && m.finished_at ? Math.round((+new Date(m.finished_at) - +new Date(m.started_at)) / 60000) : 0);

export function Recap() {
  const { data: d } = useDash();
  const [month, setMonth] = useState<string | null>(null);
  const mo = month ?? d?.today.slice(0, 7) ?? "";
  const { data, error } = useData<{ missions: Mission[] }>(`recap:${mo}`, (api) => (mo ? api.call("recap", { month: mo }) : Promise.resolve({ missions: [] })));

  const by: Record<string, { n: number; plan: number; real: number }> = {};
  data?.missions.forEach((m) => {
    const k = m.cleaner?.name ?? "Sans agent";
    by[k] ??= { n: 0, plan: 0, real: 0 };
    by[k].n++; by[k].plan += minutesBetween(m.start_time, m.end_time); by[k].real += real(m);
  });
  const csv = () => {
    const rows = [["Date", "Logement", "Mission", "Agent", "Statut", "Prévu (min)", "Réel (min)"],
      ...data!.missions.map((m) => [m.date, m.property?.name ?? "", m.kind === "speciale" ? m.title ?? "" : "Ménage", m.cleaner?.name ?? "", STATUS_LABEL[m.status], minutesBetween(m.start_time, m.end_time), real(m)])];
    const text = "﻿" + rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(";")).join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" })); a.download = `menages-${mo}.csv`; a.click();
  };

  return (
    <div className="page wide">
      <TopBar title="Récap du mois" />
      <div style={{ maxWidth: 260 }}><Field label="Mois"><input type="month" value={mo} onChange={(e) => setMonth(e.target.value)} /></Field></div>
      {error && !data ? <Empty title="Récap indisponible">{error}</Empty> : !data ? <Loading /> : data.missions.length ? (
        <>
          <section className="card" style={{ marginTop: 16 }}>
            <table className="t"><thead><tr><th>Agent</th><th className="n">Missions</th><th className="n">Prévu</th><th className="n">Réel</th></tr></thead>
              <tbody>{Object.entries(by).map(([k, v]) => <tr key={k}><td>{k}</td><td className="n">{v.n}</td><td className="n">{durationLabel(v.plan)}</td><td className="n">{durationLabel(v.real)}</td></tr>)}</tbody></table>
          </section>
          <section className="card" style={{ overflowX: "auto" }}>
            <table className="t"><thead><tr><th>Date</th><th>Logement</th><th>Agent</th><th className="n">Réel</th></tr></thead>
              <tbody>{data.missions.map((m) => <tr key={m.id}><td>{fshort(m.date)}</td><td>{m.kind === "speciale" && m.title ? `${m.title} · ` : ""}{m.property?.name}</td><td>{m.cleaner?.name ?? "—"}</td><td className="n">{real(m) ? durationLabel(real(m)) : "—"}</td></tr>)}</tbody></table>
          </section>
          <Button block icon="download" style={{ marginTop: 12 }} onClick={csv}>Exporter pour Excel (CSV)</Button>
          <p className="t-muted">Seules les missions terminées ou validées sont comptées. « Réel » = temps entre le début et la fin pointés dans l'appli.</p>
        </>
      ) : <div className="card flat" style={{ marginTop: 16 }}><span className="t-sub">Aucune mission terminée ce mois-ci.</span></div>}
    </div>
  );
}
