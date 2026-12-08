import React, { useState } from "react";
import { Avatar, Icon, Thumb, useToast } from "@laeti/ui";
import { propDept, departements, local, pickFiles, squareImage } from "@laeti/core";
import { DeptTag } from "../dept";
import { useMine } from "./AgentApp";
import { useProps } from "./Reports";
import { useApp } from "../app";
import { SettingsCards, TopBar } from "../shared";
import { APP_VERSION } from "../config";

export function Profile() {
  const { me } = useApp();
  const toast = useToast();
  const [avatar, setAvatar] = useState(local.get("laeti_avatar", ""));
  const props = useProps();
  const { data: mine } = useMine();
  const myDepts = mine?.departments?.length ? mine.departments : props ? departements(props) : [];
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
        <div className="grow"><div className="t-title">{me.name}</div><div className="t-sub">{me.account.name}</div>
          {myDepts.length > 0 && <div className="row gap-s wrap" style={{ marginTop: 6 }}>{myDepts.map((d) => <DeptTag key={d} d={d} />)}</div>}</div>
      </section>
      {props && (
        <section style={{ marginBottom: 18 }}>
          <h2 className="section-title" style={{ marginTop: 0 }}>Mes logements · {props.length}</h2>
          {props.length ? <div className="list">{props.map((p) => (
            <div key={p.id} className="list-item" style={{ cursor: "default" }}>
              <Thumb url={p.photo_url} />
              <div className="grow"><div className="row gap-s"><b>{p.name}</b>{propDept(p) && <DeptTag d={propDept(p)!} />}</div><div className="t-muted">{p.address}</div></div>
            </div>
          ))}</div> : <div className="card flat"><span className="t-sub">Aucun logement ne t'est attribué pour l'instant. Demande à ton gestionnaire.</span></div>}
        </section>
      )}
      <div className="stack"><SettingsCards /></div>
      <p className="t-muted" style={{ textAlign: "center", marginTop: 20 }}>SLPCK CORP · version {APP_VERSION}</p>
    </div>
  );
}
