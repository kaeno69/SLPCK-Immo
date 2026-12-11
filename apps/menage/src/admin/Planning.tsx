import React, { useEffect, useState } from "react";
import { Button, Chips, Empty, Icon, IconButton, Loading, PhotoTag, useToast } from "@laeti/ui";
import { addDays, capitalize, dayLabel, durationLabel, fdate, fshort, local, minutesBetween, plural, weekBounds, type ArchiveMission, type Mission, type SyncResult } from "@laeti/core";
import { AGENT_COLORS, TimeGrid } from "../timegrid";
import { MissionPeek } from "./MissionPeek";
import { DayHead } from "../agent/Planning";
import { MonthLabels } from "../month";
import { ChannelTag } from "../channel";
import { Segmented } from "@laeti/ui";
import { useApp, useData, useNav } from "../app";
import { PushNudge, TopBar } from "../shared";
import { NewPill, useSeen } from "../agent/Planning";
import { useDash } from "./AdminApp";

type Filter = "upcoming" | "validate" | "past" | "cancelled" | "archive";

export function AdminMeta({ m }: { m: Mission }) {
  return (
    <span className="meta" style={{ color: m.cleaner ? undefined : "var(--danger)" }}>
      <Icon name="user" />{m.cleaner?.name ?? "Sans agent"}{m.source === "manuel" && <span className="t-muted"> · ajoutée à la main</span>}
      <ChannelTag c={m.channel} />
    </span>
  );
}

export function AdminPlanning() {
  const { api, me, invalidate } = useApp();
  const nav = useNav();
  const toast = useToast();
  const { data, error } = useDash();
  const [f, setF] = useState<Filter>("upcoming");
  const [mode, setModeState] = useState<"list" | "day" | "week" | "month">(() => local.get("laeti_admin_view", "list"));
  const setMode = (v: "list" | "day" | "week" | "month") => { setModeState(v); local.set("laeti_admin_view", v); };
  const [who, setWho] = useState<string>("all");
  const [ref, setRef] = useState<string | null>(null);
  const isNew = useSeen(data?.missions, "admin");
  const [peek, setPeek] = useState<string | null>(null);
  const [wide, setWide] = useState(() => matchMedia("(min-width: 1360px)").matches);
  useEffect(() => { const q = matchMedia("(min-width: 1360px)"); const f = () => setWide(q.matches); q.addEventListener?.("change", f); return () => q.removeEventListener?.("change", f); }, []);
  if (error && !data) return <div className="page wide"><Empty title="Tableau de bord indisponible">{error}</Empty></div>;
  if (!data) return <div className="page wide"><TopBar title="Planning" /><Loading /></div>;
  const t = data.today;
  const colorOf = (m: Mission) => { const i = data.cleaners.findIndex((c) => c.id === m.cleaner_id); return i < 0 ? "#FF5A6E" : AGENT_COLORS[i % AGENT_COLORS.length]; };
  const peekM = wide && peek ? data.missions.find((m) => m.id === peek) ?? null : null;
  const ms = data.missions.filter((m) => who === "all" || (who === "none" ? !m.cleaner_id : m.cleaner_id === who));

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
    <div className={`page wide${peekM && mode !== "list" && mode !== "month" ? " peeking" : ""}`}>
      {head}
      <PushNudge />
      {errs.length > 0 && <div className="notice bad" style={{ marginBottom: 14 }}><Icon name="alert" /><span>Calendrier illisible pour {errs.map((p) => p.name).join(", ")}. Vérifie le lien iCal dans Logements.</span></div>}
      <div className="stats-4">
        <div className="stat"><b>{counts.today}</b><span>aujourd'hui</span></div>
        <div className="stat"><b>{counts.todo}</b><span>à faire</span></div>
        <button type="button" className="stat" style={{ textAlign: "left", cursor: "pointer" }} onClick={() => setF("validate")}><b>{counts.validate}</b><span>à valider</span></button>
        <div className={`stat${counts.noagent ? " alert" : ""}`}><b>{counts.noagent}</b><span>sans agent</span></div>
      </div>
      <div className="plan-toolbar">
        <div style={{ minWidth: 300 }}><Segmented label="Affichage" value={mode} onChange={setMode} options={[["list", "Liste"], ["day", "Jour"], ["week", "Semaine"], ["month", "Mois"]]} /></div>
        <div className="chips" role="group" aria-label="Agent" style={{ flex: "1 1 300px" }}>
          <button type="button" className="chip" aria-pressed={who === "all"} onClick={() => setWho("all")}>Tous les agents</button>
          {data.cleaners.map((c, i) => (
            <button key={c.id} type="button" className="chip" aria-pressed={who === c.id} onClick={() => setWho(c.id)}>
              <span style={{ width: 10, height: 10, borderRadius: "50%", background: AGENT_COLORS[i % AGENT_COLORS.length] }} />{c.name.split(" ")[0]}
            </button>
          ))}
          <button type="button" className="chip" aria-pressed={who === "none"} onClick={() => setWho("none")}>Sans agent</button>
        </div>
      </div>
      {mode !== "list" ? (peekM && mode !== "month" ? (
        <div className="peek-layout"><div className="grow" style={{ minWidth: 0 }}>{Grid()}</div>
          <MissionPeek m={peekM} stays={data.stays ?? []} color={colorOf(peekM)} onClose={() => setPeek(null)} onOpen={() => nav.push({ type: "mission", id: peekM.id })} /></div>
      ) : Grid()) : <>
      <div style={{ margin: "4px 0 4px" }}>
        <Chips label="Filtrer" value={f} onChange={setF} options={[["upcoming", "À venir"], ["validate", "À valider", counts.validate], ["past", "Passées"], ["cancelled", "Annulées"], ["archive", "Photos archivées"]]} />
      </div>
      {f === "archive" ? <Archive /> : days.length ? days.map((d) => (
        <section key={d}>
          <h2 className="section-title" style={d === t ? { color: "var(--brand-text)" } : undefined}>{d === t ? "Aujourd'hui · " : ""}{capitalize(fdate(d))}</h2>
          <div className="mission-grid">{list.filter((m) => m.date === d).map((m) => (
            <PhotoTag key={m.id} m={m} color={colorOf(m)} onClick={() => nav.push({ type: "mission", id: m.id })} extra={<><AdminMeta m={m} />{isNew(m) && <NewPill />}</>} />
          ))}</div>
        </section>
      )) : <div className="card flat" style={{ marginTop: 10 }}><span className="t-sub">Rien à afficher ici.</span></div>}
      </>}
    </div>
  );

  // Vues agenda : Jour (une colonne par agent) et Semaine (une colonne par jour)
  function Grid() {
    const r = ref ?? t, live = ms.filter((m) => m.status !== "annulee");
    const open = (m: Mission) => (wide && mode !== "month" ? setPeek(peek === m.id ? null : m.id) : nav.push({ type: "mission", id: m.id }));
    if (mode === "month") return <MonthLabels missions={ms} properties={data!.properties} today={t} onOpen={open} showAgent cleanerColor={colorOf} />;
    if (mode === "day") {
      const list = live.filter((m) => m.date === r);
      const agents = data!.cleaners.map((c, i) => ({ c, i })).filter(({ c }) => who === "all" || who === c.id);
      const cols = agents.map(({ c, i }) => {
        const own = list.filter((m) => m.cleaner_id === c.id);
        return { key: c.id, date: r, missions: own, head: (
          <div className="lane-head"><span className="avatar-dot" style={{ background: AGENT_COLORS[i % AGENT_COLORS.length] }}>{c.name[0]}</span>
            <span style={{ minWidth: 0 }}><b>{c.name}</b><small>{own.length ? `${plural(own.length, "mission")} · ${durationLabel(own.reduce((s, m) => s + minutesBetween(m.start_time, m.end_time), 0))}` : "libre"}</small></span></div>) };
      });
      const none = list.filter((m) => !m.cleaner_id);
      if ((who === "all" && none.length) || who === "none") cols.push({ key: "none", date: r, missions: none, head: (
        <div className="lane-head"><span className="avatar-dot" style={{ background: "var(--danger-soft)", color: "var(--danger)" }}>?</span><span><b>Sans agent</b><small style={{ color: "var(--danger)" }}>{none.length ? `${none.length} à attribuer` : "aucune"}</small></span></div>) });
      return (
        <>
          <Stepper label={`${dayLabel(r, t)} · ${fdate(r, { day: "numeric", month: "long" })}`} onPrev={() => setRef(addDays(r, -1))} onNext={() => setRef(addDays(r, 1))} onToday={r !== t ? () => setRef(null) : undefined} />
          <div style={{ overflowX: "auto" }}><div style={{ minWidth: cols.length * 170 + 60 }}>
            <TimeGrid columns={cols} onOpen={open} colorOf={colorOf} hourHeight={60} showChannel selectedId={peekM?.id} />
          </div></div>
        </>
      );
    }
    const [a, b] = weekBounds(r);
    const days = Array.from({ length: 7 }, (_, i) => addDays(a, i));
    const A = new Date(a + "T12:00:00"), B = new Date(b + "T12:00:00");
    return (
      <>
        <Stepper label={`${A.getDate()} ${A.toLocaleDateString("fr-FR", { month: "short" })} – ${B.getDate()} ${B.toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}`}
          onPrev={() => setRef(addDays(r, -7))} onNext={() => setRef(addDays(r, 7))} onToday={weekBounds(t)[0] !== a ? () => setRef(null) : undefined} />
        <div style={{ overflowX: "auto" }}><div style={{ minWidth: peekM ? 680 : 760 }}>
          <TimeGrid showChannel columns={days.map((d) => ({ key: d, date: d, highlight: d === t, head: <DayHead iso={d} today={t} />, missions: live.filter((m) => m.date === d) }))}
            selectedId={peekM?.id}
            onOpen={open} colorOf={colorOf} hourHeight={52} subtitle={(m) => (m.kind === "speciale" ? m.property?.name : m.cleaner?.name ?? "Sans agent")} />
        </div></div>
      </>
    );
  }
}

function Stepper({ label, onPrev, onNext, onToday }: { label: string; onPrev: () => void; onNext: () => void; onToday?: () => void }) {
  return (
    <div className="row" style={{ margin: "6px 0 12px" }}>
      <IconButton icon="back" label="Précédent" onClick={onPrev} />
      <b className="grow t-h" style={{ textAlign: "center" }}>{label}</b>
      {onToday && <Button size="sm" onClick={onToday}>Aujourd'hui</Button>}
      <button type="button" className="icon-btn" aria-label="Suivant" onClick={onNext}><Icon name="chevron" /></button>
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

