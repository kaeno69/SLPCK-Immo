import React, { useState } from "react";
import { Button, Chips, Empty, Icon, IconButton, KeyTag, Loading, useToast } from "@laeti/ui";
import { capitalize, fdate, fshort, type ArchiveMission, type Mission, type SyncResult } from "@laeti/core";
import { useApp, useData, useNav } from "../app";
import { PushNudge, TopBar } from "../shared";
import { NewPill, useSeen } from "../agent/Planning";
import { useDash } from "./AdminApp";

type Filter = "upcoming" | "validate" | "past" | "cancelled" | "archive";

export function AdminMeta({ m }: { m: Mission }) {
  return (
    <span className="meta" style={{ color: m.cleaner ? undefined : "var(--danger)" }}>
      <Icon name="user" />{m.cleaner?.name ?? "Sans agent"}{m.source === "manuel" && <span className="t-muted"> · ajoutée à la main</span>}
    </span>
  );
}

export function AdminPlanning() {
  const { api, me, invalidate } = useApp();
  const nav = useNav();
  const toast = useToast();
  const { data, error } = useDash();
  const [f, setF] = useState<Filter>("upcoming");
  const isNew = useSeen(data?.missions, "admin");
  if (error && !data) return <div className="page wide"><Empty title="Tableau de bord indisponible">{error}</Empty></div>;
  if (!data) return <div className="page wide"><TopBar title="Planning" /><Loading /></div>;
  const t = data.today, ms = data.missions;

  const sync = async () => {
    const r: { results: SyncResult[] } = await api.call("sync_now");
    const errs = r.results.filter((x) => x.error);
    const created = r.results.reduce((a, x) => a + x.created, 0);
    toast(errs.length ? `Calendrier en erreur : ${errs.map((x) => `${x.property} (${x.error})`).join(", ")}` : created ? `${created} nouveau${created > 1 ? "x" : ""} ménage${created > 1 ? "s" : ""}` : "Calendriers à jour", !!errs.length);
    invalidate();
  };
  const head = (
    <TopBar title={me.account.is_owner ? "Planning" : me.account.name} right={<>
      <IconButton icon="sync" label="Synchroniser les calendriers" onClick={() => { sync().catch((e) => toast(e.message, true)); }} />
      <Button variant="primary" icon="plus" onClick={() => nav.push({ type: "missionForm" })}>Mission</Button>
    </>} />
  );
  if (!data.properties.length) {
    return <div className="page wide">{head}<Empty title="Commence par ajouter un logement" action={<Button variant="primary" onClick={() => { nav.setTab("properties"); nav.push({ type: "property" }); }}>Ajouter un logement</Button>}>
      Colle son lien de calendrier Airbnb ou Booking : un ménage se crée tout seul à chaque départ de voyageurs.</Empty></div>;
  }

  const counts = {
    today: ms.filter((m) => m.date === t && m.status !== "annulee").length,
    todo: ms.filter((m) => m.date >= t && m.status === "a_faire").length,
    validate: ms.filter((m) => m.status === "terminee").length,
    noagent: ms.filter((m) => m.date >= t && !m.cleaner_id && m.status === "a_faire").length,
  };
  let list = ms;
  if (f === "upcoming") list = ms.filter((m) => (m.date >= t && m.status !== "annulee") || m.status === "en_cours");
  if (f === "validate") list = ms.filter((m) => m.status === "terminee");
  if (f === "past") list = ms.filter((m) => m.date < t && m.status !== "annulee").reverse();
  if (f === "cancelled") list = ms.filter((m) => m.status === "annulee");
  const errs = data.properties.filter((p) => p.last_sync_error);
  const days = [...new Set(list.map((m) => m.date))];

  return (
    <div className="page wide">
      {head}
      <PushNudge />
      {errs.length > 0 && <div className="notice bad" style={{ marginBottom: 14 }}><Icon name="alert" /><span>Calendrier illisible pour {errs.map((p) => p.name).join(", ")}. Vérifie le lien iCal dans Logements.</span></div>}
      <div className="stats-4">
        <div className="stat"><b>{counts.today}</b><span>aujourd'hui</span></div>
        <div className="stat"><b>{counts.todo}</b><span>à faire</span></div>
        <button type="button" className="stat" style={{ textAlign: "left", cursor: "pointer" }} onClick={() => setF("validate")}><b>{counts.validate}</b><span>à valider</span></button>
        <div className={`stat${counts.noagent ? " alert" : ""}`}><b>{counts.noagent}</b><span>sans agent</span></div>
      </div>
      <div style={{ margin: "16px 0 4px" }}>
        <Chips label="Filtrer" value={f} onChange={setF} options={[["upcoming", "À venir"], ["validate", "À valider", counts.validate], ["past", "Passées"], ["cancelled", "Annulées"], ["archive", "Photos archivées"]]} />
      </div>
      {f === "archive" ? <Archive /> : days.length ? days.map((d) => (
        <section key={d}>
          <h2 className="section-title" style={d === t ? { color: "var(--brand-text)" } : undefined}>{d === t ? "Aujourd'hui · " : ""}{capitalize(fdate(d))}</h2>
          <div className="mission-grid">{list.filter((m) => m.date === d).map((m) => (
            <KeyTag key={m.id} m={m} compact onClick={() => nav.push({ type: "mission", id: m.id })} extra={<><AdminMeta m={m} />{isNew(m) && <NewPill />}</>} />
          ))}</div>
        </section>
      )) : <div className="card flat" style={{ marginTop: 10 }}><span className="t-sub">Rien à afficher ici.</span></div>}
    </div>
  );
}

function Archive() {
  const nav = useNav();
  const { data, error } = useData<{ missions: ArchiveMission[]; retention_days: number }>("archive", (api) => api.call("archive"));
  if (error && !data) return <Empty title="Archives indisponibles">{error}</Empty>;
  if (!data) return <Loading />;
  return (
    <>
      <div className="notice" style={{ margin: "8px 0 14px" }}><Icon name="archive" /><span>Les photos avant et après sont gardées <b>{data.retention_days} jours</b>, puis supprimées automatiquement. Télécharge celles dont tu as besoin (litige, état des lieux).</span></div>
      {data.missions.length ? <div className="list">{data.missions.map((m) => (
        <button key={m.id} type="button" className="list-item" onClick={() => nav.push({ type: "mission", id: m.id })}>
          <div className="grow"><b>{m.kind === "speciale" && m.title ? `${m.title} · ` : ""}{m.property?.name}</b>
            <div className="t-muted">{capitalize(fdate(m.date))} · {m.cleaner?.name ?? "—"}</div>
            <div className="t-muted">{m.n_avant} avant · {m.n_apres} après · suppression le {fshort(m.purge_on)}</div></div>
          <Icon name="chevron" size={18} />
        </button>
      ))}</div> : <div className="card flat"><span className="t-sub">Aucune mission terminée ces {data.retention_days} derniers jours.</span></div>}
    </>
  );
}

