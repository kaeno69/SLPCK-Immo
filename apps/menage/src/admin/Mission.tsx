import React, { useState } from "react";
import { Button, Empty, Field, Icon, Loading, PhotoGrid, Progress, Segmented, StatusPill, useToast } from "@laeti/ui";
import {
  SPECIAL_IDEAS, STATUS_LABEL, capitalize, durationLabel, fdate, fdatetime, isChecked, missionChecklist, missionTitle, parseChecklist, progress, slot,
  type Dashboard, type MissionDetail, type MissionKind, type MissionStatus,
} from "@laeti/core";
import { useApp, useNav } from "../app";
import { TopBar } from "../shared";
import { UpsellTasks } from "../upsell";
import { useMission } from "../agent/Mission";
import { ReportCard } from "../agent/Reports";
import { useDash } from "./AdminApp";

export function AdminMission({ id }: { id: string }) {
  const { api, invalidate } = useApp();
  const nav = useNav();
  const toast = useToast();
  const { data: m, error, mutate } = useMission(id);
  if (error && !m) return <div className="page wide"><TopBar title="Mission" back /><Empty title="Mission introuvable">{error}</Empty></div>;
  if (!m) return <div className="page wide"><TopBar title="Mission" back /><Loading /></div>;
  const groups = parseChecklist(missionChecklist(m)), st = m.checklist_state || {}, pr = progress(m);
  const av = m.photos.filter((x) => x.kind === "avant"), ap = m.photos.filter((x) => x.kind === "apres");
  const dur = m.started_at && m.finished_at ? Math.round((+new Date(m.finished_at) - +new Date(m.started_at)) / 60000) : null;
  const act = (action: string, msg: string) => async () => { mutate((await api.call(action, { id })).mission); invalidate(); toast(msg); };
  const special = m.kind === "speciale";

  return (
    <div className="page wide">
      <TopBar title={m.property?.name ?? "Mission"} back right={<StatusPill status={m.status} />} />
      <section className="card">
        {special && <span className="pill flag">Mission particulière</span>}
        <h2 className="t-title" style={{ margin: "4px 0 2px" }}>{missionTitle(m)}</h2>
        <p className="t-sub" style={{ margin: "0 0 14px" }}>{capitalize(fdate(m.date))}</p>
        <dl className="kv">
          <dt>Agent</dt><dd>{m.cleaner?.name ?? <span style={{ color: "var(--danger)" }}>Aucun</span>}</dd>
          <dt>Créneau</dt><dd>{slot(m.start_time, m.end_time)}</dd>
          <dt>Arrivée suivante</dt><dd>{m.next_checkin ? fdate(m.next_checkin) : "—"}</dd>
          <dt>Origine</dt><dd>{m.source === "ical" ? `Calendrier${m.guest_label ? ` (${m.guest_label})` : ""}` : "Ajoutée à la main"}</dd>
          {m.started_at && <><dt>Commencée</dt><dd>{fdatetime(m.started_at)}</dd></>}
          {m.finished_at && <><dt>Terminée</dt><dd>{fdatetime(m.finished_at)}{dur !== null && ` · ${durationLabel(dur)}`}</dd></>}
        </dl>
        {m.description && <div className="card flat" style={{ marginTop: 14 }}><div className="t-muted">Consignes</div><div className="pre">{m.description}</div></div>}
        {m.comment && <div className="card flat" style={{ marginTop: 10 }}><div className="t-muted">Mot de l'agent</div><div className="pre">{m.comment}</div></div>}
      </section>
      <UpsellTasks m={m} />

      <div className="row wrap gap-s" style={{ margin: "14px 0" }}>
        {m.status === "terminee" && <Button variant="primary" icon="check" onClick={act("mission_validate", "Mission validée")}>Valider</Button>}
        {(m.status === "terminee" || m.status === "validee") && <Button onClick={act("mission_reopen", "Mission rouverte")}>Rouvrir</Button>}
        <Button icon="edit" onClick={() => nav.push({ type: "missionForm", id })}>Modifier{m.source === "ical" && !special ? " ou personnaliser" : ""}</Button>
        {m.source === "manuel" && <Button variant="danger" icon="trash" onClick={async () => {
          if (!confirm("Supprimer cette mission ?")) return;
          await api.call("mission_delete", { id }); invalidate(); toast("Mission supprimée"); nav.back();
        }}>Supprimer</Button>}
      </div>

      <h2 className="section-title">Photos avant · {av.length}</h2>
      {av.length ? <PhotoGrid photos={av} /> : <p className="t-muted">Aucune</p>}
      <h2 className="section-title">Checklist · {pr.d}/{pr.n}{m.checklist?.length ? " · propre à cette mission" : ""}</h2>
      <div className="card" style={{ paddingBlock: 6 }}>
        {pr.n > 0 && <div style={{ padding: "8px 0" }}><Progress pct={pr.pct} /></div>}
        {groups.length ? groups.map((g) => (
          <div key={g.room} style={{ padding: "6px 0" }}>
            <div className="t-muted" style={{ fontWeight: 700 }}>{g.room}</div>
            {g.items.map((i) => { const ok = isChecked(st, g.room, i); return <div key={i} className="row" style={{ padding: "5px 0", gap: 10, color: ok ? undefined : "var(--ink-3)" }}><Icon name={ok ? "check" : "dots"} size={18} />{i}</div>; })}
          </div>
        )) : <p className="t-muted">Pas de checklist</p>}
      </div>
      <h2 className="section-title">Photos après · {ap.length}</h2>
      {ap.length ? <PhotoGrid photos={ap} /> : <p className="t-muted">Aucune</p>}
      {m.reports.length > 0 && <><h2 className="section-title">Signalements</h2>{m.reports.map((r) => <ReportCard key={r.id} r={r} showCleaner />)}</>}
    </div>
  );
}

// ------------------------------------------------------------ créer / modifier

export function MissionForm({ missionId, kind: kind0 }: { missionId?: string; kind?: MissionKind }) {
  const { data: d } = useDash();
  const { data: m } = useMission(missionId ?? "none");
  if (!d || (missionId && !m)) return <div className="page"><TopBar title="Mission" back /><Loading /></div>;
  if (!d.properties.length) return <div className="page"><TopBar title="Nouvelle mission" back /><Empty title="Aucun logement">Ajoute d'abord un logement.</Empty></div>;
  return <MissionFormBody key={missionId ?? "new"} d={d} m={m} kind0={kind0} />;
}

function MissionFormBody({ d, m, kind0 }: { d: Dashboard; m?: MissionDetail; kind0?: MissionKind }) {
  const { api, invalidate } = useApp();
  const nav = useNav();
  const toast = useToast();
    const p0 = m ? d!.properties.find((p) => p.id === m.property_id) : d!.properties[0];
    const ownCk = !!m?.checklist?.length;
    const [kind, setKind] = useState<MissionKind>(m?.kind ?? kind0 ?? "speciale");
    const [f, setF] = useState({
      title: m?.title ?? "", property_id: m?.property_id ?? p0?.id ?? "", date: m?.date ?? d!.today,
      start_time: m?.start_time ?? p0?.default_start ?? "10:00", end_time: m?.end_time ?? p0?.default_end ?? "16:00",
      cleaner_id: m ? m.cleaner_id ?? "" : p0?.cleaner_id ?? "", status: (m?.status ?? "a_faire") as MissionStatus,
      description: m?.description ?? "", own: ownCk,
      checklist: ownCk ? m!.checklist.join("\n") : "", require_photo: m ? m.require_photo : true,
    });
    const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setF({ ...f, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value });
    const prop = d!.properties.find((p) => p.id === f.property_id);
    const ckText = f.checklist || (kind === "menage" && f.own ? (prop?.checklist ?? []).join("\n") : "");
    const save = async () => {
      if (kind === "speciale" && !f.title.trim()) throw new Error("Donne un intitulé à la mission");
      const useCk = kind === "speciale" || f.own;
      await api.call("mission_save", {
        id: m?.id, property_id: f.property_id, date: f.date, start_time: f.start_time, end_time: f.end_time, cleaner_id: f.cleaner_id,
        status: m ? f.status : undefined, kind, title: kind === "speciale" ? f.title.trim() : null, description: f.description.trim(),
        checklist: useCk ? ckText.split("\n").map((x) => x.trim()).filter(Boolean) : [], require_photo: f.require_photo,
      });
      invalidate(); toast(m ? "Mission enregistrée" : "Mission créée, l'agent est prévenu"); nav.back();
    };

    return (
      <div className="page">
        <TopBar title={m ? "Modifier la mission" : "Nouvelle mission"} back />
        {!m && <Segmented label="Type" value={kind} onChange={setKind} options={[["speciale", "Mission particulière"], ["menage", "Ménage"]]} />}
        <div className="card" style={{ marginTop: 14 }}>
          {kind === "speciale" && <Field label="Intitulé"><input value={f.title} onChange={set("title")} list="ideas" placeholder="Ex. : installer les décorations de Noël" />
            <datalist id="ideas">{SPECIAL_IDEAS.map((x) => <option key={x} value={x} />)}</datalist></Field>}
          <Field label="Logement"><select value={f.property_id} disabled={!!m} onChange={(e) => {
            const p = d!.properties.find((x) => x.id === e.target.value)!;
            setF({ ...f, property_id: p.id, start_time: p.default_start, end_time: p.default_end, cleaner_id: p.cleaner_id ?? "" });
          }}>{d!.properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
          <Field label="Date"><input type="date" value={f.date} onChange={set("date")} /></Field>
          <div className="grid-2">
            <Field label="Début"><input type="time" value={f.start_time} onChange={set("start_time")} /></Field>
            <Field label="Fin"><input type="time" value={f.end_time} onChange={set("end_time")} /></Field>
          </div>
          <Field label="Agent" hint={f.cleaner_id && !d!.cleaners.find((c) => c.id === f.cleaner_id)?.property_ids?.includes(f.property_id) ? "Ce logement n'est pas encore attribué à cet agent : il lui sera attribué en enregistrant." : undefined}>
            <select value={f.cleaner_id} onChange={set("cleaner_id")}><option value="">Aucun pour l'instant</option>
              {d!.cleaners.map((c) => <option key={c.id} value={c.id}>{c.name}{c.property_ids?.includes(f.property_id) ? "" : " (non attribué)"}</option>)}</select></Field>
          {m && <Field label="Statut"><select value={f.status} onChange={set("status")}>{Object.entries(STATUS_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>}
          <Field label={kind === "speciale" ? "Consignes de la mission" : "Consignes pour ce ménage"}>
            <textarea value={f.description} onChange={set("description")} placeholder={kind === "speciale" ? "Ex. : les décos sont dans le carton rouge du placard." : "Facultatif : ex. arrivée anticipée à 14h, lit bébé à installer…"} /></Field>
          {kind === "menage" && <label className="check"><input type="checkbox" checked={f.own} onChange={set("own")} /><span>Checklist spéciale pour ce ménage (sinon celle du logement)</span></label>}
          {(kind === "speciale" || f.own) && <Field label={kind === "speciale" ? "Checklist (facultatif)" : "Checklist de ce ménage"} hint="Une tâche par ligne. « # Nom » crée une rubrique (une pièce, par exemple).">
            <textarea style={{ minHeight: 170 }} value={ckText} onChange={(e) => setF({ ...f, checklist: e.target.value })} placeholder={"# Salon\nInstaller le sapin\n# Extérieur\nGuirlande sur le balcon"} /></Field>}
          <label className="check"><input type="checkbox" checked={f.require_photo} onChange={set("require_photo")} /><span>Photo « après » obligatoire pour terminer</span></label>
        </div>
        <Button variant="primary" size="lg" block style={{ marginTop: 14 }} onClick={save}>{m ? "Enregistrer" : "Créer et prévenir l'agent"}</Button>
        {!m && <p className="t-muted">Les ménages liés aux réservations sont créés automatiquement. Ici, tu ajoutes un ménage ponctuel ou une mission particulière (décorations, vérification, livraison…).</p>}
      </div>
    );
}
