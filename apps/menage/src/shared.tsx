// Éléments communs aux écrans agent et gestionnaire.
import React, { useEffect, useState } from "react";
import { Button, Icon, IconButton, useSheet, useToast, type IconName } from "@laeti/ui";
import { disablePush, enablePush, isIOS, pushState, setTheme, themeMode, type PushState, type ThemeMode } from "@laeti/core";
import { useApp, useNav } from "./app";

export function TopBar({ title, back, right }: { title: React.ReactNode; back?: boolean; right?: React.ReactNode }) {
  const nav = useNav();
  return (
    <header className="topbar">
      {back && <IconButton icon="back" label="Retour" plain onClick={nav.back} />}
      <h1 className="ellipsis">{title}</h1>
      {right}
    </header>
  );
}

export function copy(text: string, toast: (m: string, e?: boolean) => void, done = "Lien copié") {
  navigator.clipboard?.writeText(text).then(() => toast(done), () => prompt("Copie ce lien :", text));
}

/** Notifications, abonnement agenda, apparence. */
export function SettingsCards() {
  const { api, me, demo } = useApp();
  const toast = useToast();
  const [st, setSt] = useState<PushState | null>(null);
  const [mode, setMode] = useState<ThemeMode>(themeMode());
  const [sheet, open] = useSheet();
  const reload = () => pushState(api).then(setSt, () => setSt("unsupported"));
  useEffect(() => { reload(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const feed = api.feedUrl().replace(/^https:/, "");
  const label = st && { on: "Activées sur ce téléphone", off: "Désactivées", denied: "Bloquées dans les réglages du téléphone", install: "Désactivées", unsupported: "Non disponibles sur ce navigateur" }[st];
  const tabName = me.role === "admin" ? "Réglages" : "Profil";

  const howToInstall = () => open("Activer les notifications", (
    <div className="stack" style={{ gap: 14 }}>
      <p style={{ margin: 0 }}>Sur iPhone, les notifications ne marchent qu'avec l'appli posée sur l'écran d'accueil :</p>
      <ol style={{ margin: 0, paddingLeft: 22, display: "grid", gap: 8 }}>
        <li>Touche <b>Partager</b> <Icon name="share" size={18} /> en bas de Safari.</li>
        <li>Choisis <b>Sur l'écran d'accueil</b>, puis <b>Ajouter</b>.</li>
        <li>Ouvre <b>SLPCK CORP</b> depuis la nouvelle icône.</li>
        <li>Va dans <b>{tabName}</b> et touche <b>Activer les notifications</b>.</li>
      </ol>
      <p className="t-muted" style={{ margin: 0 }}>Ton lien personnel est gardé : tu arriveras directement sur ton compte.</p>
    </div>
  ));
  const unblock = () => open("Notifications bloquées", (
    <p style={{ margin: 0 }}>{isIOS
      ? <>Ouvre Réglages › <b>Notifications</b> › <b>SLPCK CORP</b> et active <b>Autoriser les notifications</b>.</>
      : <>Dans Chrome, touche le cadenas à gauche de l'adresse › <b>Autorisations</b> › <b>Notifications</b> › Autoriser.</>} Reviens ensuite ici et touche Activer.</p>
  ));

  return (
    <>
      <section className="card">
        <div className="row top"><SettingIcon icon="bell" /><div className="grow"><h3 className="t-h">Notifications</h3><div className="t-sub">{label ?? "…"}</div></div></div>
        <p className="t-muted" style={{ margin: "10px 0 0" }}>{me.role === "admin" ? "Nouveau ménage, changement ou annulation, ménage terminé, signalement." : "Nouveau ménage, changement d'horaire ou annulation."}</p>
        {(st === "off" || st === "install" || st === "unsupported") && (
          <Button variant="primary" block style={{ marginTop: 14 }} onClick={async () => {
            if (demo) return toast("Les notifications ne fonctionnent pas en mode démo", true);
            if (st === "install") return howToInstall();
            if (st === "unsupported") return toast("Ce navigateur ne gère pas les notifications. Ouvre le lien dans Chrome ou Safari.", true);
            await enablePush(api); toast("Notifications activées"); reload();
          }}>Activer les notifications</Button>
        )}
        {st === "denied" && <Button block style={{ marginTop: 14 }} onClick={unblock}>Comment les débloquer ?</Button>}
        {st === "on" && (
          <div className="row gap-s" style={{ marginTop: 14 }}>
            <Button size="sm" onClick={async () => { await api.call("push_test"); toast("Notification de test envoyée"); }}>Envoyer un test</Button>
            <Button size="sm" variant="danger" onClick={async () => { await disablePush(api); toast("Notifications désactivées"); reload(); }}>Désactiver</Button>
          </div>
        )}
      </section>

      <section className="card">
        <div className="row top"><SettingIcon icon="cal" /><div className="grow"><h3 className="t-h">Ajouter à mon agenda</h3>
          <div className="t-sub">{me.role === "admin" ? "Tous les ménages" : "Tes ménages"} s'affichent dans l'agenda du téléphone et se mettent à jour tout seuls.</div></div></div>
        <div className="stack" style={{ marginTop: 14, gap: 8 }}>
          <a className="btn block" href={`webcal:${feed}`}>iPhone : Calendrier Apple</a>
          <a className="btn block" href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent("webcal:" + feed)}`} target="_blank" rel="noopener">Android : Google Agenda</a>
          <Button variant="ghost" icon="copy" onClick={() => copy("https:" + feed, toast)}>Copier le lien d'abonnement</Button>
        </div>
      </section>

      <section className="card">
        <div className="row top"><SettingIcon icon={mode === "dark" ? "moon" : mode === "light" ? "sun" : "auto"} /><div className="grow"><h3 className="t-h">Apparence</h3></div></div>
        <div className="segmented" role="group" aria-label="Apparence" style={{ marginTop: 12 }}>
          {([["auto", "Automatique"], ["light", "Clair"], ["dark", "Sombre"]] as [ThemeMode, string][]).map(([k, l]) => (
            <button key={k} type="button" aria-pressed={mode === k} onClick={() => { setTheme(k); setMode(k); }}>{l}</button>
          ))}
        </div>
      </section>
      {sheet}
    </>
  );
}

function SettingIcon({ icon }: { icon: IconName }) {
  return <span className="thumb" style={{ width: 40, height: 40, borderRadius: 11 }}><Icon name={icon} /></span>;
}

/** Bandeau qui invite à activer les notifications. */
export function PushNudge() {
  const { api, me, demo } = useApp();
  const nav = useNav();
  const [st, setSt] = useState<PushState | null>(null);
  useEffect(() => { if (!demo) pushState(api).then(setSt, () => {}); }, [api, demo]);
  if (st !== "off" && st !== "install") return null;
  return (
    <button type="button" className="notice" style={{ marginBottom: 14 }} onClick={() => nav.setTab(me.role === "admin" ? "settings" : "profile")}>
      <Icon name="bell" /><span className="grow">{st === "install" ? "Ajoute SLPCK CORP à l'écran d'accueil pour recevoir les notifications." : "Active les notifications pour être prévenu·e des nouveaux ménages."}</span><Icon name="chevron" />
    </button>
  );
}

export function EmergencyBody() {
  const { me } = useApp();
  const e = me.emergency, tel = (e.phone || "").replace(/[^\d+]/g, "");
  return (
    <div className="stack">
      {tel
        ? <a className="list-item card" href={`tel:${tel}`} style={{ padding: 14 }}><Icon name="phone" /><span className="grow"><b>Appeler {e.name || "le gestionnaire"}</b><br /><span className="t-muted">{e.phone}</span></span></a>
        : <p className="t-muted">Le numéro du gestionnaire n'est pas encore renseigné.</p>}
      <a className="btn danger fill lg block" href="tel:112"><Icon name="alert" />Urgences : 112</a>
      <div className="grid-2"><a className="btn block" href="tel:18">Pompiers : 18</a><a className="btn block" href="tel:15">SAMU : 15</a></div>
      <p className="t-muted" style={{ margin: 0 }}>Fuite d'eau, odeur de gaz, porte bloquée, blessure : en cas de danger, mets-toi d'abord en sécurité.</p>
    </div>
  );
}
