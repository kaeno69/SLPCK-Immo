import React, { useState } from "react";
import { Button, Chips, Empty, Loading, useToast } from "@laeti/ui";
import { useApp } from "../app";
import { TopBar } from "../shared";
import { ReportCard } from "../agent/Reports";
import { useDash } from "./AdminApp";

export function AdminReports() {
  const { api, invalidate } = useApp();
  const toast = useToast();
  const { data, error } = useDash();
  const [f, setF] = useState<"nouveau" | "traite" | "all">("nouveau");
  if (error && !data) return <div className="page wide"><Empty title="Signalements indisponibles">{error}</Empty></div>;
  if (!data) return <div className="page wide"><TopBar title="Signalements" /><Loading /></div>;
  const list = data.reports.filter((r) => f === "all" || r.status === f);
  const open = data.reports.filter((r) => r.status === "nouveau");

  // Liste de courses : tout ce que les agents ont demandé, par logement
  const shop: Record<string, string[]> = {};
  open.filter((r) => r.type === "linge" || r.type === "consommable").forEach((r) => (shop[r.property?.name ?? "—"] ??= []).push(...r.items));

  return (
    <div className="page wide">
      <TopBar title="Signalements" />
      <Chips label="Filtrer" value={f} onChange={setF} options={[["nouveau", "À traiter", open.length], ["traite", "Traités"], ["all", "Tous"]]} />
      {f === "nouveau" && Object.keys(shop).length > 0 && (
        <section className="card" style={{ marginTop: 14, borderColor: "var(--brand)" }}>
          <h3 className="t-h">Liste de courses</h3>
          {Object.entries(shop).sort().map(([p, items]) => (
            <div key={p} style={{ marginTop: 8 }}><b>{p}</b><div className="t-sub">{[...new Set(items)].join(" · ")}</div></div>
          ))}
        </section>
      )}
      <div style={{ marginTop: 14 }}>
        {list.length ? list.map((r) => (
          <ReportCard key={r.id} r={r} showCleaner action={
            <Button size="sm" variant={r.status === "nouveau" ? "soft" : "default"} icon={r.status === "nouveau" ? "check" : undefined} onClick={async () => {
              await api.call("report_update", { id: r.id, status: r.status === "nouveau" ? "traite" : "nouveau" });
              invalidate(); toast(r.status === "nouveau" ? "Marqué comme traité" : "Remis à traiter");
            }}>{r.status === "nouveau" ? "Marquer comme traité" : "Remettre à traiter"}</Button>
          } />
        )) : <div className="card flat"><span className="t-sub">{f === "nouveau" ? "Rien à traiter. Les signalements des agents arriveront ici." : "Aucun signalement."}</span></div>}
      </div>
    </div>
  );
}
