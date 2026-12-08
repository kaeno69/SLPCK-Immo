import React, { useState } from "react";
import { Avatar, Icon, useToast } from "@laeti/ui";
import { local, pickFiles, squareImage } from "@laeti/core";
import { useApp } from "../app";
import { SettingsCards, TopBar } from "../shared";
import { APP_VERSION } from "../config";

export function Profile() {
  const { me } = useApp();
  const toast = useToast();
  const [avatar, setAvatar] = useState(local.get("laeti_avatar", ""));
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
      <div className="stack"><SettingsCards /></div>
      <p className="t-muted" style={{ textAlign: "center", marginTop: 20 }}>SLPCK CORP · version {APP_VERSION}</p>
    </div>
  );
}
