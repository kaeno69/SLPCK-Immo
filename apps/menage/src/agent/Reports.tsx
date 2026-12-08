import React, { useMemo, useState } from "react";
import { Button, Empty, Field, Icon, Loading, PhotoGrid, Segmented, useSheet, useToast, type IconName } from "@laeti/ui";
import { LINGE, compressImage, pickFiles, type PropertyInfo, type Report, type ReportType } from "@laeti/core";
import { useApp, useData, useNav } from "../app";
import { EmergencyBody, TopBar } from "../shared";
import { useMine } from "./AgentApp";
import { focusMission } from "./Home";
import { useMission } from "./Mission";

export const REPORT_TYPES: Record<string, [string, IconName]> = {
  equipement: ["Équipement", "wrench"], proprete: ["Propreté", "broom"], degradation: ["Dégât", "hammer"], autre: ["Autre", "dots"],
  linge: ["Linge", "shirt"], consommable: ["Consommables", "bottle"], casse: ["Casse", "hammer"],
};
const PLACEHOLDER: Record<string, string> = {
  equipement: "Ex. : le mitigeur de la douche fuit", proprete: "Ex. : tache sur le canapé", degradation: "Ex. : verre cassé, mur abîmé", autre: "Ex. : clé introuvable",
};

export function useProps(): PropertyInfo[] | undefined {
  const { data } = useMine();
  return useMemo(() => data && (data.properties ?? [...new Map(data.missions.filter((m) => m.property).map((m) => [m.property!.id, m.property!])).values()]), [data]);
}

// ------------------------------------------------------------ consommables & linge

function stockIcon(name: string): IconName {
  const s = name.toLowerCase();
  return s.includes("papier") ? "roll" : s.includes("sac") ? "bag" : s.includes("éponge") || s.includes("eponge") ? "sponge"
    : /lessive|savon|gel|liquide|produit/.test(s) ? "bottle" : s.includes("café") || s.includes("thé") ? "cup" : "shirt";
}

export function StockView({ tab: tab0 }: { tab: "consommable" | "linge" }) {
  const { api, invalidate } = useApp();
  const toast = useToast();
  const props = useProps();
  const { data } = useMine();
  const [tab, setTab] = useState(tab0);
  const [pid, setPid] = useState<string | null>(null);
  const [local, setLocal] = useState<Record<string, Record<string, number>>>({});
  if (!props || !data) return <div className="page"><TopBar title="Stock" back /><Loading /></div>;
  if (!props.length) return <div className="page"><TopBar title="Stock" back /><Empty title="Aucun logement">Aucun logement ne t'est encore attribué.</Empty></div>;
  const p = props.find((x) => x.id === pid) ?? props.find((x) => x.id === focusMission(data.missions, data.today)?.property_id) ?? props[0];
  const stock = { ...p.stock, ...local[p.id] };
  const items = tab === "linge" ? LINGE : p.consumables;
  const low = items.filter((x) => (stock[x] ?? 0) <= 2);

  const set = async (item: string, q: number) => {
    setLocal((l) => ({ ...l, [p.id]: { ...l[p.id], [item]: q } }));
    try { await api.call("stock_set", { property_id: p.id, item, qty: q }); } catch (e) { toast((e as Error).message, true); }
  };
  const ask = async () => {
    if (!low.length) return toast("Tout est en stock");
    if (!confirm(`Demander le réapprovisionnement de :\n• ${low.join("\n• ")}`)) return;
    const fm = focusMission(data.missions, data.today);
    await api.call("report_create", { property_id: p.id, mission_id: fm?.property_id === p.id ? fm.id : undefined, type: tab, title: "Réapprovisionnement", items: low.map((x) => `${x} (${stock[x] ?? 0})`) });
    invalidate(); toast("Demande envoyée");
  };

  return (
    <div className="page">
      <TopBar title="Stock" back />
      {props.length > 1
        ? <Field label="Logement"><select value={p.id} onChange={(e) => setPid(e.target.value)}>{props.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
        : <p className="t-sub" style={{ margin: "-8px 0 14px" }}>{p.name}</p>}
      <div style={{ marginTop: 14 }}><Segmented label="Catégorie" value={tab} onChange={setTab} options={[["consommable", "Consommables"], ["linge", "Linge"]]} /></div>
      <div className="list" style={{ marginTop: 14 }}>
        {items.length ? items.map((x) => {
          const q = stock[x] ?? 0;
          return (
            <div key={x} className="list-item" style={{ cursor: "default" }}>
              <Icon name={stockIcon(x)} size={24} />
              <div className="grow"><b>{x}</b><div className={q <= 2 ? "t-small" : "t-muted t-small"} style={q <= 2 ? { color: "var(--danger)", fontWeight: 700 } : undefined}>{q <= 2 ? `Bas : ${q}` : `En stock : ${q}`}</div></div>
              <div className="stepper">
                <button type="button" aria-label={`Retirer un ${x}`} onClick={() => set(x, Math.max(0, q - 1))}>−</button>
                <b className="t-num">{q}</b>
                <button type="button" aria-label={`Ajouter un ${x}`} onClick={() => set(x, q + 1)}>+</button>
              </div>
            </div>
          );
        }) : <div className="list-item">Aucun consommable défini pour ce logement.</div>}
      </div>
      <p className="t-muted">Mets le stock à jour avant de partir. Tout ce qui est à 2 ou moins part dans la demande de réapprovisionnement.</p>
      <Button variant="primary" size="lg" block icon="cart" onClick={ask}>Demander le réapprovisionnement{low.length ? ` (${low.length})` : ""}</Button>
    </div>
  );
}

// ------------------------------------------------------------ signaler un problème

export function ReportForm({ missionId }: { missionId?: string }) {
  const { api, invalidate } = useApp();
  const nav = useNav();
  const toast = useToast();
  const props = useProps();
  const { data: mine } = useMine();
  const { data: mission } = useMission(missionId ?? "none");
  const [sheet, open] = useSheet();
  const [f, setF] = useState({ type: "equipement" as ReportType, title: "", comment: "", photos: [] as string[], prop: "" });
  const m = missionId ? mission : undefined;
  if (missionId && !m) return <div className="page"><TopBar title="Signaler" back /><Loading /></div>;
  if (!missionId && !props) return <div className="page"><TopBar title="Signaler" back /><Loading /></div>;
  if (!m && !props?.length) return <div className="page"><TopBar title="Signaler" back /><Empty title="Aucun logement">Aucun logement ne t'est encore attribué.</Empty></div>;
  const propId = m?.property_id ?? (f.prop || (mine && focusMission(mine.missions, mine.today)?.property_id) || props![0].id);

  const addPhotos = async () => {
    const files = await pickFiles(true), out = [...f.photos];
    for (const file of files.slice(0, 6 - out.length)) { try { out.push(await compressImage(file)); } catch (e) { toast((e as Error).message, true); } }
    setF((x) => ({ ...x, photos: out }));
  };
  const send = async () => {
    if (!f.title.trim()) throw new Error("Donne un titre au signalement");
    await api.call("report_create", { mission_id: m?.id, property_id: propId, type: f.type, title: f.title.trim(), comment: f.comment.trim(), photos: f.photos });
    invalidate(); toast("Signalement envoyé");
    if (nav.view) nav.back(); else nav.setTab("reports");
  };

  return (
    <div className="page">
      <TopBar title="Signaler" back right={<button type="button" className="icon-btn" style={{ background: "var(--danger)", color: "#fff", borderColor: "var(--danger)" }} aria-label="Appel d'urgence" onClick={() => open("Appel d'urgence", <EmergencyBody />)}><Icon name="phone" /></button>} />
      {m ? <p className="t-sub" style={{ margin: "-8px 0 14px" }}>{m.property?.name}</p>
        : props!.length > 1 && <Field label="Logement"><select value={propId} onChange={(e) => setF({ ...f, prop: e.target.value })}>{props!.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>}
      <div className="tiles" role="group" aria-label="Type de problème" style={{ marginTop: 14 }}>
        {(["equipement", "proprete", "degradation", "autre"] as const).map((k) => (
          <button key={k} type="button" className="tile" aria-pressed={f.type === k} onClick={() => setF({ ...f, type: k })}><Icon name={REPORT_TYPES[k][1]} />{REPORT_TYPES[k][0]}</button>
        ))}
      </div>
      <div className="card" style={{ marginTop: 14 }}>
        <Field label="Titre"><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder={PLACEHOLDER[f.type]} /></Field>
        <Field label="Description"><textarea value={f.comment} onChange={(e) => setF({ ...f, comment: e.target.value })} placeholder="Explique ce que tu as constaté" /></Field>
        <div className="field"><span>Photos (facultatif, 6 maximum)</span>
          <PhotoGrid photos={f.photos.map((u, i) => ({ id: String(i), url: u }))} onAdd={f.photos.length < 6 ? addPhotos : undefined}
            onDelete={(i) => setF({ ...f, photos: f.photos.filter((_, j) => String(j) !== i) })} addLabel="Ajouter" /></div>
      </div>
      <Button variant="primary" size="lg" block icon="send" style={{ marginTop: 16 }} onClick={send}>Envoyer le signalement</Button>
      {sheet}
    </div>
  );
}

// ------------------------------------------------------------ mes signalements

export function ReportsView() {
  const nav = useNav();
  const { data, error } = useData<{ reports: Report[] }>("myreports", (api) => api.call("my_reports"));
  const [sheet, open] = useSheet();
  return (
    <div className="page">
      <TopBar title="Signaler" />
      <button type="button" className="btn danger fill lg block" onClick={() => open("Appel d'urgence", <EmergencyBody />)}><Icon name="phone" />Appel d'urgence</button>
      <div className="grid-2" style={{ marginTop: 10 }}>
        <Button variant="primary" icon="alert" onClick={() => nav.push({ type: "report" })}>Un problème</Button>
        <Button icon="cart" onClick={() => nav.push({ type: "stock", tab: "consommable" })}>Stock et linge</Button>
      </div>
      <h2 className="section-title">Mes signalements</h2>
      {error && !data ? <Empty title="Liste indisponible">{error}</Empty> : !data ? <Loading /> : data.reports.length ? data.reports.map((r) => <ReportCard key={r.id} r={r} />)
        : <div className="card flat"><span className="t-sub">Aucun signalement envoyé pour l'instant.</span></div>}
      {sheet}
    </div>
  );
}

export function ReportCard({ r, action, showCleaner }: { r: Report; action?: React.ReactNode; showCleaner?: boolean }) {
  const [label, ic] = REPORT_TYPES[r.type] ?? [r.type, "dots"];
  return (
    <article className="card">
      <div className="row top">
        <span className="thumb" style={{ width: 42, height: 42, borderRadius: 12 }}><Icon name={ic} /></span>
        <div className="grow">
          <div className="t-h">{r.title || label}</div>
          <div className="t-muted">{label} · {r.property?.name ?? "Logement retiré"} · {new Date(r.created_at).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}{showCleaner && r.cleaner ? ` · ${r.cleaner.name}` : ""}</div>
        </div>
        <span className={`pill ${r.status === "traite" ? "traite" : showCleaner ? "nouveau" : "en_cours"}`}>{r.status === "traite" ? "Traité" : showCleaner ? "À traiter" : "Envoyé"}</span>
      </div>
      {r.items.length > 0 && <div style={{ marginTop: 10 }}>{r.items.join(" · ")}</div>}
      {r.comment && <p className="t-sub pre" style={{ margin: "8px 0 0" }}>{r.comment}</p>}
      {r.photos.length > 0 && <div style={{ marginTop: 10 }}><PhotoGrid photos={r.photos} /></div>}
      {action && <div style={{ marginTop: 12 }}>{action}</div>}
    </article>
  );
}
