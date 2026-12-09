import React, { useState } from "react";
import { Avatar, Icon, Thumb, useToast } from "@laeti/ui";
import { local, pickFiles, squareImage } from "@laeti/core";
import { useProps } from "./Reports";
import { useMine } from "./AgentApp";
import { useApp } from "../app";
import { SettingsCards, TopBar } from "../shared";
import { APP_VERSION } from "../config";

export function Profile() {
  const { me } = useApp();
  const toast = useToast();
  const [avatar, setAvatar] = useState(local.get("laeti_avatar", ""));
  const props = useProps();
  const { data: mine } = useMine();
  return (
    <div className="page">
      <TopBar title="Profil" />
      <section className="row" style={{ marginBottom: 20 }}>
        <button type="button" aria-label="Changer ma photo" style={{ position: "relative", border: 0, background: "none", padding: 0, cursor: "pointer" }} onClick={async () => {
          const [f] = await pickFiles(false); if (!f) return;
          try { const img = await squareImage(f, 300); local.set("laeti_avatar", img); setAvatar(img); toast("Photo de profil mise à jour"); }
          catch { toast("Photo impossible à enregistrer", true); }
        }}>
          <Avatar name={me.name} src={avatar} size={76} />
          <span className="avatar-edit"><Icon name="cam" size={16} /></span>
        </button>
        <div className="grow"><div className="t-title">{me.name}</div><div className="t-sub">{me.account.name}</div></div>
      </section>
      {mine?.counter && (
        <section className="counter-card" style={{ marginBottom: 18 }}>
          <b className="t-num">{mine.counter.count}</b>
          <span>ménage{mine.counter.count > 1 ? "s" : ""} fait{mine.counter.count > 1 ? "s" : ""} en {new Date(mine.counter.month + "-15T12:00:00").toLocaleDateString("fr-FR", { month: "long" })}</span>
        </section>
      )}
      {props && (
        <section style={{ marginBottom: 18 }}>
          <h2 className="section-title" style={{ marginTop: 0 }}>Mes logements · {props.length}</h2>
          {props.length ? <div className="list">{props.map((p) => (
            <div key={p.id} className="list-item" style={{ cursor: "default" }}>
              <Thumb url={p.photo_url} />
              <div className="grow"><b>{p.name}</b><div className="t-muted">{p.address}</div></div>
            </div>
          ))}</div> : <div className="card flat"><span className="t-sub">Aucun logement ne t'est attribué pour l'instant. Demande à ton gestionnaire.</span></div>}
        </section>
      )}
      <div className="stack"><SettingsCards /></div>
      <p className="t-muted" style={{ textAlign: "center", marginTop: 20 }}>SLPCK CORP · version {APP_VERSION}</p>
    </div>
  );
}
