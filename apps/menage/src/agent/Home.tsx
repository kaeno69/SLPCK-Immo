import React, { useState } from "react";
import { Avatar, Button, Empty, Icon, IconButton, KeyTag, Loading, useToast, type IconName } from "@laeti/ui";
import { addDays, capitalize, dayLabel, fdate, firstName, local, plural, weekBounds, type Mission } from "@laeti/core";
import { useApp, useNav } from "../app";
import { PushNudge } from "../shared";
import { useMine } from "./AgentApp";

/** La mission sur laquelle l'agent travaille ou va travailler. */
export function focusMission(list: Mission[], today: string) {
  return list.find((m) => m.status === "en_cours")
    ?? list.find((m) => m.date === today && m.status === "a_faire")
    ?? list.find((m) => m.date >= today && m.status === "a_faire") ?? null;
}

export function Home() {
  const { me, api, invalidate } = useApp();
  const nav = useNav();
  const toast = useToast();
  const { data, error } = useMine();
  const [day, setDay] = useState<string | null>(null);
  if (error && !data) return <div className="page"><Empty title="Impossible de charger tes missions">{error}</Empty></div>;
  if (!data) return <div className="page"><Loading /></div>;

  const t = data.today, d = day ?? t;
  const list = data.missions.filter((m) => m.date === d);
  const [wa, wb] = weekBounds(t);
  const week = data.missions.filter((m) => m.date >= wa && m.date <= wb && m.status !== "annulee").length;
  const todo = data.missions.filter((m) => m.date >= t && m.status === "a_faire").length;
  const avatar = local.get<string>("laeti_avatar", "");
  const quick = (k: string) => {
    if (k === "consommable" || k === "linge") return nav.push({ type: "stock", tab: k });
    const m = focusMission(data.missions, t);
    if (!m) return toast("Aucune mission à venir pour le moment");
    nav.push({ type: k, id: m.id });
  };

  return (
    <div className="page">
      <header className="row" style={{ marginBottom: 22 }}>
        <Avatar name={me.name} src={avatar} size={46} />
        <div className="grow">
          <div className="t-display" style={{ fontSize: 28 }}>Bonjour {firstName(me.name)}</div>
          <div className="t-sub">{capitalize(fdate(t))}</div>
        </div>
        <IconButton icon="bell" label="Notifications et réglages" onClick={() => nav.setTab("profile")} />
      </header>
      <PushNudge />

      <div className="row" style={{ marginBottom: 12 }}>
        <IconButton icon="back" label="Jour précédent" onClick={() => setDay(addDays(d, -1))} />
        <div className="grow" style={{ textAlign: "center" }}>
          <div className="t-h">{dayLabel(d, t)}</div>
          <div className="t-muted">{list.length ? plural(list.filter((m) => m.status !== "annulee").length, "mission") : "Rien de prévu"} · {fdate(d, { day: "numeric", month: "long" })}</div>
        </div>
        <button type="button" className="icon-btn" aria-label="Jour suivant" onClick={() => setDay(addDays(d, 1))}><Icon name="chevron" /></button>
      </div>

      {list.length ? list.map((m) => (
        <KeyTag key={m.id} m={m} onClick={() => nav.push({ type: "mission", id: m.id })} extra={
          (m.status === "a_faire" || m.status === "en_cours") && (
            <Button variant={m.status === "en_cours" ? "primary" : "soft"} size="sm" icon={m.status === "en_cours" ? "check" : "play"} style={{ justifySelf: "start", marginTop: 4 }}
              onClick={async (e) => {
                e.stopPropagation();
                if (m.status === "a_faire") { await api.call("mission_start", { id: m.id }); invalidate(); nav.push({ type: "photos", id: m.id, kind: "avant" }); return; }
                nav.push({ type: "mission", id: m.id });
              }}>
              {m.status === "a_faire" ? "Commencer" : "Continuer"}
            </Button>
          )
        } />
      )) : (
        <div className="card flat" style={{ textAlign: "center", padding: "26px 16px" }}>
          <div className="t-h">{d === t ? "Journée libre" : "Pas de ménage ce jour-là"}</div>
          <div className="t-muted">{todo ? `Prochaine mission : ${dayLabel(data.missions.find((m) => m.date >= d && m.status === "a_faire")?.date ?? t, t).toLowerCase()}` : "Aucune mission à venir pour l'instant."}</div>
        </div>
      )}
      {d !== t && <Button variant="ghost" block onClick={() => setDay(null)} style={{ marginTop: 6 }}>Revenir à aujourd'hui</Button>}

      <div className="grid-2" style={{ gridTemplateColumns: "repeat(3, 1fr)", marginTop: 22 }}>
        <div className="stat"><b>{week}</b><span>cette semaine</span></div>
        <div className="stat"><b>{todo}</b><span>à faire</span></div>
        <button type="button" className={`stat${data.open_reports ? " alert" : ""}`} style={{ textAlign: "left", cursor: "pointer" }} onClick={() => nav.setTab("reports")}>
          <b>{data.open_reports}</b><span>signalements en attente</span></button>
      </div>

      <h2 className="section-title">Raccourcis</h2>
      <div className="tiles">
        {([["checklist", "Checklist", "check"], ["photos", "Photos", "photo"], ["consommable", "Stock", "bottle"], ["linge", "Linge", "shirt"]] as [string, string, IconName][]).map(([k, l, ic]) => (
          <button key={k} type="button" className="tile" onClick={() => quick(k)}><Icon name={ic} />{l}</button>
        ))}
      </div>
    </div>
  );
}
