// Comptabilité : ce que l'on doit à chaque agent pour un mois donné.
// Total = ménages terminés ou validés × prix au ménage de l'agent + suppléments.
// Chaque supplément validé s'ajoute à l'historique, classé par mois.
import React, { useEffect, useMemo, useState } from "react";
import { Avatar, Button, Empty, Field, Icon, IconButton, Loading, useToast } from "@laeti/ui";
import { capitalize, euros, fshort, parseEuros, plural, type ComptaAgent, type ComptaEntry, type ComptaMonth } from "@laeti/core";
import { useApp, useData } from "../app";
import { TopBar } from "../shared";
import { useDash } from "./AdminApp";

const monthLabel = (mo: string) => capitalize(new Date(mo + "-15T12:00:00").toLocaleDateString("fr-FR", { month: "long", year: "numeric" }));
const shiftMonth = (mo: string, k: number) => { const d = new Date(+mo.slice(0, 4), +mo.slice(5) - 1 + k, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
const money = (c: number) => (c / 100).toFixed(2).replace(".", ",");

export function Compta() {
  const { data: d } = useDash();
  const [month, setMonth] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [histAll, setHistAll] = useState(false);
  const mo = month ?? d?.today.slice(0, 7) ?? "";
  const { data, error, reload } = useData<ComptaMonth>(`compta:${mo}`, (api) => (mo ? api.call("compta_month", { month: mo }) : Promise.resolve(null as unknown as ComptaMonth)));
  const agent = data?.agents.find((a) => a.id === sel) ?? data?.agents[0];
  const hist = useData<{ entries: ComptaEntry[] }>(`compta:hist:${histAll ? "all" : agent?.id ?? ""}`, (api) =>
    api.call("compta_entries_history", histAll || !agent ? {} : { cleaner_id: agent.id }));
  const refresh = () => { reload(); hist.reload(); };

  const totals = useMemo(() => ({
    missions: data?.agents.reduce((s, a) => s + a.n_missions, 0) ?? 0,
    missionsCents: data?.agents.reduce((s, a) => s + a.missions_cents, 0) ?? 0,
    supp: data?.agents.reduce((s, a) => s + a.supplements_cents, 0) ?? 0,
    total: data?.agents.reduce((s, a) => s + a.total_cents, 0) ?? 0,
  }), [data]);

  const csv = () => {
    if (!data) return;
    const rows = [["Mois", "Agent", "Ménages", "Prix au ménage (€)", "Ménages (€)", "Suppléments (€)", "Total (€)"],
      ...data.agents.map((a) => [mo, a.name, a.n_missions, money(a.rate_cents), money(a.missions_cents), money(a.supplements_cents), money(a.total_cents)]),
      [], ["Suppléments du mois"], ["Agent", "Justification", "Date", "Montant (€)"],
      ...data.agents.flatMap((a) => a.entries.map((e) => [a.name, e.label, e.created_at.slice(0, 10), money(e.amount_cents)]))];
    const text = "﻿" + rows.map((x) => x.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(";")).join("\n");
    const el = document.createElement("a"); el.href = URL.createObjectURL(new Blob([text], { type: "text/csv" })); el.download = `comptabilite-${mo}.csv`; el.click();
  };

  // Historique groupé par mois, avec le total de chaque mois
  const months = useMemo(() => {
    const g = new Map<string, ComptaEntry[]>();
    for (const e of hist.data?.entries ?? []) g.set(e.month!, [...(g.get(e.month!) ?? []), e]);
    return [...g.entries()];
  }, [hist.data]);

  return (
    <div className="page wide compta">
      <TopBar title="Comptabilité" right={<Button icon="download" disabled={!data?.agents.length} onClick={csv}>Exporter</Button>} />
      <div className="row" style={{ marginBottom: 16 }}>
        <IconButton icon="back" label="Mois précédent" onClick={() => setMonth(shiftMonth(mo, -1))} />
        <h2 className="grow recap-month" style={{ textAlign: "center", fontSize: 26 }}>{mo ? monthLabel(mo) : "…"}</h2>
        <button type="button" className="icon-btn" aria-label="Mois suivant" onClick={() => setMonth(shiftMonth(mo, 1))}><Icon name="chevron" /></button>
      </div>

      {error && !data ? <Empty title="Comptabilité indisponible">{error}</Empty> : !data ? <Loading /> : !data.agents.length ? (
        <Empty title="Aucun agent">Ajoute un agent dans l'onglet Agents pour suivre ce que tu lui dois.</Empty>
      ) : (
        <>
          <section className="recap-kpis compta-kpis">
            <div className="recap-kpi hero"><b>{euros(totals.total)}</b><span>à payer pour {monthLabel(mo).toLowerCase()}</span></div>
            <div className="recap-kpi"><b>{euros(totals.missionsCents)}</b><span>{plural(totals.missions, "ménage")}</span></div>
            <div className="recap-kpi"><b>{euros(totals.supp)}</b><span>de suppléments</span></div>
          </section>

          <div className="compta-cols">
            <section>
              <h2 className="recap-h2">Agents</h2>
              <div className="list">
                {data.agents.map((a) => (
                  <button key={a.id} type="button" className={`list-item compta-agent${agent?.id === a.id ? " on" : ""}`} onClick={() => { setSel(a.id); if (matchMedia("(max-width: 900px)").matches) setTimeout(() => document.getElementById("compta-detail")?.scrollIntoView({ behavior: "smooth" }), 50); }}>
                    <Avatar name={a.name} size={40} />
                    <span className="grow">
                      <b>{a.name}</b>
                      <span className="t-muted" style={{ display: "block" }}>{plural(a.n_missions, "ménage")}{a.supplements_cents ? ` · ${euros(a.supplements_cents)} de suppl.` : ""}</span>
                    </span>
                    <b className="t-num" style={{ fontSize: 17 }}>{euros(a.total_cents)}</b>
                  </button>
                ))}
              </div>
            </section>
            {agent && <AgentDetail key={agent.id + mo} a={agent} month={mo} onChange={refresh} />}
          </div>

          <section>
            <div className="row wrap" style={{ marginBottom: 12 }}>
              <h2 className="recap-h2 grow" style={{ margin: 0 }}>Historique</h2>
              <div className="segmented" role="group" aria-label="Historique de" style={{ minWidth: 220 }}>
                <button type="button" aria-pressed={!histAll} onClick={() => setHistAll(false)}>{agent?.name.split(" ")[0] ?? "Agent"}</button>
                <button type="button" aria-pressed={histAll} onClick={() => setHistAll(true)}>Tous les agents</button>
              </div>
            </div>
            {!hist.data ? <Loading /> : months.length ? months.map(([m, list]) => (
              <div key={m} className="hist-month">
                <div className="hist-head"><b>{monthLabel(m)}</b><span className="t-num">{plural(list.length, "supplément")} · {euros(list.reduce((s, e) => s + e.amount_cents, 0))}</span></div>
                <div className="list">
                  {list.map((e) => (
                    <div key={e.id} className="list-item" style={{ cursor: "default", alignItems: "flex-start" }}>
                      <span className="grow">
                        <b className="pre" style={{ display: "block" }}>{e.label}</b>
                        <span className="t-muted">{histAll && e.cleaner?.name ? `${e.cleaner.name} · ` : ""}le {fshort(e.created_at.slice(0, 10))}{e.created_by ? ` par ${e.created_by}` : ""}</span>
                      </span>
                      <b className="t-num" style={{ color: e.amount_cents < 0 ? "var(--danger)" : undefined, whiteSpace: "nowrap" }}>{e.amount_cents > 0 ? "+" : ""}{euros(e.amount_cents)}</b>
                    </div>
                  ))}
                </div>
              </div>
            )) : <div className="card flat"><span className="t-sub">Aucun supplément pour l'instant. Chaque supplément validé s'ajoute ici, classé par mois.</span></div>}
          </section>
        </>
      )}
    </div>
  );
}

function AgentDetail({ a, month, onChange }: { a: ComptaAgent; month: string; onChange: () => void }) {
  const { api, invalidate } = useApp();
  const toast = useToast();
  const [rate, setRate] = useState(money(a.rate_cents));
  const [amount, setAmount] = useState("");
  const [label, setLabel] = useState("");
  useEffect(() => setRate(money(a.rate_cents)), [a.rate_cents]);
  const rateChanged = parseEuros(rate) !== a.rate_cents;

  return (
    <div className="stack" id="compta-detail">
      <section className="card">
        <div className="row top">
          <Avatar name={a.name} size={48} />
          <div className="grow">
            <span className="t-title" style={{ fontSize: 22 }}>{a.name}</span>
            <div className="t-muted">{monthLabel(month)}</div>
          </div>
        </div>
        <div className="compta-rate">
          <Field label="Prix au ménage" hint="Appliqué à tous ses ménages terminés ou validés.">
            <div className="row gap-s">
              <span className="euro-input"><input inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} aria-label="Prix au ménage en euros" /><span>€</span></span>
              <Button variant={rateChanged ? "primary" : "default"} disabled={!rateChanged} onClick={async () => {
                const c = parseEuros(rate);
                if (c === null || c < 0) throw new Error("Prix invalide : écris par exemple 20 ou 22,50");
                await api.call("compta_rate_set", { cleaner_id: a.id, rate_cents: c }); toast("Prix enregistré"); invalidate(); onChange();
              }}>Enregistrer</Button>
            </div>
          </Field>
        </div>
        <div className="compta-calc">
          <div className="compta-line"><span>{plural(a.n_missions, "ménage")} × {euros(a.rate_cents)}</span><b className="t-num">{euros(a.missions_cents)}</b></div>
          {a.n_to_validate > 0 && <div className="t-small" style={{ color: "var(--amber)", marginTop: -4 }}>dont {a.n_to_validate} encore à valider dans le Planning</div>}
          <div className="compta-line"><span>Suppléments</span><b className="t-num">{a.supplements_cents >= 0 ? "+" : ""}{euros(a.supplements_cents)}</b></div>
          <div className="compta-line total"><span>Total à payer</span><b className="t-num">{euros(a.total_cents)}</b></div>
        </div>
        {a.entries.length > 0 && (
          <>
            <h3 className="t-h" style={{ margin: "18px 0 8px" }}>Suppléments du mois</h3>
            <div className="list">
              {a.entries.map((e) => (
                <div key={e.id} className="list-item" style={{ cursor: "default", alignItems: "flex-start" }}>
                  <span className="grow"><b className="pre" style={{ display: "block" }}>{e.label}</b><span className="t-muted">le {fshort(e.created_at.slice(0, 10))}{e.created_by ? ` par ${e.created_by}` : ""}</span></span>
                  <b className="t-num" style={{ color: e.amount_cents < 0 ? "var(--danger)" : undefined, whiteSpace: "nowrap" }}>{e.amount_cents > 0 ? "+" : ""}{euros(e.amount_cents)}</b>
                  <button type="button" className="icon-btn plain" aria-label={`Supprimer « ${e.label} »`} onClick={async () => {
                    if (!confirm(`Supprimer le supplément « ${e.label} » ?`)) return;
                    try { await api.call("compta_entry_delete", { id: e.id }); toast("Supplément supprimé"); onChange(); } catch (err) { toast((err as Error).message, true); }
                  }}><Icon name="trash" /></button>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      <section className="card compta-supp">
        <h3 className="t-h">Ajouter un supplément</h3>
        <p className="t-muted" style={{ margin: "4px 0 6px" }}>Pour {a.name.split(" ")[0]}, en {monthLabel(month).toLowerCase()}. Un montant négatif enregistre une retenue.</p>
        <label className="field"><span>Somme</span>
          <span className="euro-input big"><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="45,00" aria-label="Somme du supplément en euros" /><span>€</span></span>
        </label>
        <label className="field"><span>Justification</span>
          <textarea value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Ex. : avance de frais pour des produits ménagers, remise des clés un dimanche…" />
        </label>
        <Button variant="primary" size="lg" block icon="check" style={{ marginTop: 14 }} onClick={async () => {
          const c = parseEuros(amount);
          if (c === null || c === 0) throw new Error("Indique une somme, par exemple 45 ou 12,50");
          if (!label.trim()) throw new Error("Indique la justification du supplément");
          await api.call("compta_entry_add", { cleaner_id: a.id, month, amount_cents: c, label: label.trim() });
          setAmount(""); setLabel(""); toast("Supplément ajouté à l'historique"); onChange();
        }}>Valider le supplément</Button>
      </section>
    </div>
  );
}
