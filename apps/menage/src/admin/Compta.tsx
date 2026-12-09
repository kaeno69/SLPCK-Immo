// Comptabilité (design B « vue d'ensemble du mois ») : ce que l'on doit à
// chaque agent pour un mois. Total = ménages terminés ou validés × prix au
// ménage + suppléments. Chaque supplément validé s'ajoute à l'historique.
import React, { useMemo, useState } from "react";
import { Button, Empty, Icon, Loading, useToast } from "@laeti/ui";
import { capitalize, euros, fshort, parseEuros, plural, type ComptaAgent, type ComptaEntry, type ComptaMonth } from "@laeti/core";
import { useApp, useData, useNav } from "../app";
import { TopBar } from "../shared";
import { AGENT_COLORS } from "../timegrid";
import { useDash } from "./AdminApp";

const monthName = (mo: string) => capitalize(new Date(mo + "-15T12:00:00").toLocaleDateString("fr-FR", { month: "long" }));
const monthLabel = (mo: string) => capitalize(new Date(mo + "-15T12:00:00").toLocaleDateString("fr-FR", { month: "long", year: "numeric" }));
const shiftMonth = (mo: string, k: number) => { const d = new Date(+mo.slice(0, 4), +mo.slice(5) - 1 + k, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
const money = (c: number) => (c / 100).toFixed(2).replace(".", ",");
const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");

export function Compta() {
  const { data: d } = useDash();
  const [month, setMonth] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [filter, setFilter] = useState("all");
  const mo = month ?? d?.today.slice(0, 7) ?? "";
  const { data, error, reload } = useData<ComptaMonth>(`compta:${mo}`, (api) => (mo ? api.call("compta_month", { month: mo }) : Promise.resolve(null as unknown as ComptaMonth)));
  const hist = useData<{ entries: ComptaEntry[] }>("compta:hist", (api) => api.call("compta_entries_history", {}));
  const refresh = () => { reload(); hist.reload(); };
  const agents = data?.agents ?? [];
  const color = (id: string) => AGENT_COLORS[Math.max(0, agents.findIndex((a) => a.id === id)) % AGENT_COLORS.length];
  const agent = agents.find((a) => a.id === sel) ?? agents[0];
  const total = agents.reduce((s, a) => s + a.total_cents, 0);
  const nMissions = agents.reduce((s, a) => s + a.n_missions, 0);
  const supp = agents.reduce((s, a) => s + a.supplements_cents, 0);

  const csv = () => {
    if (!data) return;
    const rows = [["Mois", "Agent", "Ménages", "Ménages (€)", "Suppléments (€)", "Total (€)"],
      ...agents.map((a) => [mo, a.name, a.n_missions, money(a.missions_cents), money(a.supplements_cents), money(a.total_cents)]),
      [], ["Détail par logement"], ["Agent", "Logement", "Ménages", "Tarif du logement (€)", "Total (€)"],
      ...agents.flatMap((a) => a.by_property.map((g) => [a.name, g.name, g.count, money(g.price_cents), money(g.total_cents)])),
      [], ["Suppléments du mois"], ["Agent", "Justification", "Date", "Montant (€)"],
      ...agents.flatMap((a) => a.entries.map((e) => [a.name, e.label, e.created_at.slice(0, 10), money(e.amount_cents)]))];
    const text = "﻿" + rows.map((x) => x.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(";")).join("\n");
    const el = document.createElement("a"); el.href = URL.createObjectURL(new Blob([text], { type: "text/csv" })); el.download = `comptabilite-${mo}.csv`; el.click();
  };

  // Historique groupé par mois, filtrable par agent
  const months = useMemo(() => {
    const g = new Map<string, ComptaEntry[]>();
    for (const e of hist.data?.entries ?? []) if (filter === "all" || e.cleaner_id === filter) g.set(e.month!, [...(g.get(e.month!) ?? []), e]);
    return [...g.entries()];
  }, [hist.data, filter]);
  const histAgents = useMemo(() => {
    const m = new Map<string, string>();
    for (const a of agents) m.set(a.id, a.name);
    for (const e of hist.data?.entries ?? []) if (e.cleaner_id && e.cleaner?.name && !m.has(e.cleaner_id)) m.set(e.cleaner_id, e.cleaner.name);
    return [...m.entries()];
  }, [agents, hist.data]);

  return (
    <div className="page wide cb">
      <TopBar title="Comptabilité" right={<Button icon="download" disabled={!agents.length} onClick={csv}>Exporter</Button>} />
      <div className="cb-months" role="group" aria-label="Mois">
        <button type="button" className="cb-pill icon" aria-label="Mois précédent" onClick={() => setMonth(shiftMonth(mo, -1))}><Icon name="back" size={18} /></button>
        {mo && [-2, -1, 0, 1].map((k) => {
          const m = shiftMonth(mo, k);
          return <button key={m} type="button" className="cb-pill" aria-pressed={k === 0} onClick={() => setMonth(m)}>{monthName(m)}{m.slice(0, 4) !== (d?.today ?? "").slice(0, 4) ? ` ${m.slice(0, 4)}` : ""}</button>;
        })}
        <button type="button" className="cb-pill icon" aria-label="Mois suivant" onClick={() => setMonth(shiftMonth(mo, 1))}><Icon name="chevron" size={18} /></button>
      </div>

      {error && !data ? <Empty title="Comptabilité indisponible">{error}</Empty> : !data ? <Loading /> : !agents.length ? (
        <Empty title="Aucun agent">Ajoute un agent dans l'onglet Agents pour suivre ce que tu lui dois.</Empty>
      ) : (
        <>
          <section className="cb-summary">
            <div className="cb-total">
              <span>À payer pour {monthLabel(mo).toLowerCase()}</span>
              <b className="t-num">{euros(total)}</b>
            </div>
            <div className="cb-split">
              <div className="cb-bar" aria-hidden="true">
                {agents.filter((a) => a.total_cents > 0).map((a) => <span key={a.id} style={{ flexGrow: a.total_cents, background: color(a.id) }} />)}
                {!total && <span style={{ flexGrow: 1, background: "var(--line)" }} />}
              </div>
              <div className="cb-legend">
                {agents.map((a) => <span key={a.id}><i style={{ background: color(a.id) }} />{a.name} <b className="t-num">{euros(a.total_cents)}</b></span>)}
              </div>
              <div className="cb-chips">
                <span>{plural(nMissions, "ménage terminé", "ménages terminés")}</span>
                <span>{euros(supp)} de suppléments</span>
              </div>
            </div>
          </section>

          <div className="cb-body">
            <div className="cb-cards">
              {agents.map((a) => (
                <button key={a.id} type="button" className="cb-card" aria-pressed={agent?.id === a.id} onClick={() => {
                  setSel(a.id);
                  if (matchMedia("(max-width: 900px)").matches) setTimeout(() => document.getElementById("cb-panel")?.scrollIntoView({ behavior: "smooth" }), 50);
                }}>
                  <span className="cb-who"><span className="cb-ava" style={{ background: color(a.id) }}>{initials(a.name)}</span><b>{a.name}</b></span>
                  <span className="cb-amount t-num">{euros(a.total_cents)}</span>
                  <span className="cb-lines">
                    <span><span>{plural(a.n_missions, "ménage")}{a.by_property.length > 1 ? ` · ${plural(a.by_property.length, "logement")}` : ""}</span><b className="t-num">{euros(a.missions_cents)}</b></span>
                    <span><span>Suppléments</span><b className="t-num cb-plus">{a.supplements_cents ? `${a.supplements_cents > 0 ? "+" : ""}${euros(a.supplements_cents)}` : euros(0)}</b></span>
                  </span>
                  {a.n_to_validate > 0 && <span className="cb-warn">dont {a.n_to_validate} à valider dans le Planning</span>}
                  {a.missing_price > 0 && <span className="cb-warn">{plural(a.missing_price, "ménage")} sans tarif : à régler dans la fiche du logement</span>}
                </button>
              ))}
            </div>
            {agent && <Panel key={agent.id + mo} a={agent} color={color(agent.id)} month={mo} onChange={refresh} />}
          </div>

          <section className="cb-hist">
            <div className="row wrap" style={{ gap: 12, marginBottom: 12 }}>
              <h2 className="recap-h2 grow" style={{ margin: 0 }}>Historique</h2>
              <div className="cb-filters" role="group" aria-label="Filtrer l'historique">
                <button type="button" className="cb-pill sm" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>Tous</button>
                {histAgents.map(([id, name]) => <button key={id} type="button" className="cb-pill sm" aria-pressed={filter === id} onClick={() => setFilter(id)}>{name.split(" ")[0]}</button>)}
              </div>
            </div>
            {!hist.data ? <Loading /> : months.length ? (
              <div className="cb-table">
                <div className="cb-tr cb-th"><span>Date</span><span>Agent</span><span>Justification</span><span>Montant</span></div>
                {months.map(([m, list]) => (
                  <React.Fragment key={m}>
                    <div className="cb-month"><span>{monthLabel(m)}</span><b className="t-num">{euros(list.reduce((s, e) => s + e.amount_cents, 0))}</b></div>
                    {list.map((e) => (
                      <div key={e.id} className="cb-tr">
                        <span className="t-muted">{fshort(e.created_at.slice(0, 10))}</span>
                        <span className="cb-agent"><i style={{ background: color(e.cleaner_id ?? "") }} />{e.cleaner?.name ?? "—"}</span>
                        <span className="pre">{e.label}</span>
                        <b className="t-num" style={{ color: e.amount_cents < 0 ? "var(--danger)" : undefined }}>{e.amount_cents > 0 ? "+" : ""}{euros(e.amount_cents)}</b>
                      </div>
                    ))}
                  </React.Fragment>
                ))}
              </div>
            ) : <div className="card flat"><span className="t-sub">Aucun supplément pour l'instant. Chaque supplément validé s'ajoute ici, classé par mois.</span></div>}
          </section>
        </>
      )}
    </div>
  );
}

function Panel({ a, color, month, onChange }: { a: ComptaAgent; color: string; month: string; onChange: () => void }) {
  const { api } = useApp();
  const toast = useToast();
  const nav = useNav();
  const [amount, setAmount] = useState("");
  const [label, setLabel] = useState("");

  return (
    <aside className="cb-panel" id="cb-panel">
      <div className="cb-who"><span className="cb-ava" style={{ background: color }}>{initials(a.name)}</span>
        <span className="grow"><b style={{ display: "block", fontSize: 18 }}>{a.name}</b><span className="t-muted">{monthLabel(month)}</span></span></div>

      <div className="cb-props">
        <b>Ménages du mois par logement</b>
        {a.by_property.length ? a.by_property.map((g) => (
          <div key={g.property_id} className="cb-prop">
            <span className="grow"><span style={{ display: "block", fontWeight: 600 }}>{g.name}</span>
              {g.price_cents
                ? <small className="t-muted">{plural(g.count, "ménage")} × {euros(g.price_cents)}</small>
                : <button type="button" className="cb-missing" onClick={() => nav.push({ type: "property", id: g.property_id })}>{plural(g.count, "ménage")} · tarif à définir</button>}</span>
            <b className="t-num">{euros(g.total_cents)}</b>
          </div>
        )) : <span className="t-sub">Aucun ménage terminé ce mois-ci.</span>}
        {a.n_specials > 0 && <small className="t-muted">{plural(a.n_specials, "mission spéciale faite", "missions spéciales faites")} : non comptée{a.n_specials > 1 ? "s" : ""} comme ménage, ajoute un supplément si besoin.</small>}
        <small className="t-muted">Chaque ménage terminé compte une fois, au tarif du logement au moment où il a été fait. Le tarif se règle dans la fiche du logement.</small>
      </div>

      <div className="cb-form">
        <b>Nouveau supplément</b>
        <label className="field"><span>Somme</span>
          <span className="euro-input big"><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="45,00" aria-label="Somme du supplément en euros" /><span>€</span></span>
        </label>
        <label className="field"><span>Justification</span>
          <textarea value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Ex. : taxi pour récupérer les clés" />
        </label>
        <Button variant="primary" size="lg" block onClick={async () => {
          const c = parseEuros(amount);
          if (c === null || c === 0) throw new Error("Indique une somme, par exemple 45 ou 12,50");
          if (!label.trim()) throw new Error("Indique la justification du supplément");
          await api.call("compta_entry_add", { cleaner_id: a.id, month, amount_cents: c, label: label.trim() });
          setAmount(""); setLabel(""); toast("Supplément ajouté à l'historique"); onChange();
        }}>Valider le supplément</Button>
        <small className="t-muted">Un montant négatif enregistre une retenue.</small>
      </div>

      <div className="cb-month-list">
        <span className="t-muted" style={{ fontWeight: 600 }}>Ce mois-ci</span>
        {a.entries.length ? a.entries.map((e) => (
          <div key={e.id} className="cb-entry">
            <span className="grow"><span className="pre" style={{ display: "block" }}>{e.label}</span><small className="t-muted">le {fshort(e.created_at.slice(0, 10))}{e.created_by ? ` par ${e.created_by}` : ""}</small></span>
            <b className="t-num cb-plus" style={{ color: e.amount_cents < 0 ? "var(--danger)" : undefined }}>{e.amount_cents > 0 ? "+" : ""}{euros(e.amount_cents)}</b>
            <button type="button" className="icon-btn plain" aria-label={`Supprimer « ${e.label} »`} onClick={async () => {
              if (!confirm(`Supprimer le supplément « ${e.label} » ?`)) return;
              try { await api.call("compta_entry_delete", { id: e.id }); toast("Supplément supprimé"); onChange(); } catch (err) { toast((err as Error).message, true); }
            }}><Icon name="trash" size={18} /></button>
          </div>
        )) : <span className="t-sub">Aucun supplément pour l'instant.</span>}
      </div>
    </aside>
  );
}
