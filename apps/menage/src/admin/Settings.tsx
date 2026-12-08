import React, { useState } from "react";
import { Button, Empty, Field, Icon, Loading, useToast } from "@laeti/ui";
import { firstName, type AdminUser } from "@laeti/core";
import { Avatar } from "@laeti/ui";
import { useApp, useData, useNav } from "../app";
import { SettingsCards, TopBar, copy } from "../shared";
import { APP_VERSION } from "../config";
import { ShareLink, linkFor } from "./Agents";

export function Settings() {
  const { api, me, setMe } = useApp();
  const nav = useNav();
  const toast = useToast();
  const [biz, setBiz] = useState({ name: me.account.name, owner: me.account.owner_name });
  const [em, setEm] = useState({ name: me.emergency.name, phone: me.emergency.phone });
  return (
    <div className="page wide">
      <TopBar title="Réglages" />
      <div className="settings-grid">
        <div className="stack">
          <button type="button" className="card tap" onClick={() => nav.push({ type: "admins" })}>
            <span className="row">
              <span className="thumb" style={{ width: 40, height: 40, borderRadius: 11 }}><Icon name="key" size={22} /></span>
              <span className="grow"><b className="t-h">Administrateurs</b><span className="t-sub" style={{ display: "block" }}>{me.admin?.is_primary !== false ? "Crée des comptes administrateurs, chacun avec son lien personnel. Ton propre lien s'y trouve aussi." : "Les personnes qui gèrent ce compte avec toi, et ton lien personnel."}</span></span>
              <Icon name="chevron" size={20} />
            </span>
          </button>
          <section className="card">
            <h3 className="t-h">Mon entreprise</h3>
            <p className="t-muted" style={{ margin: "4px 0 6px" }}>Ces noms apparaissent dans l'appli et dans l'agenda partagé.</p>
            <div className="grid-2">
              <Field label="Nom de l'entreprise"><input value={biz.name} onChange={(e) => setBiz({ ...biz, name: e.target.value })} /></Field>
              <Field label="Ton prénom"><input value={biz.owner} onChange={(e) => setBiz({ ...biz, owner: e.target.value })} /></Field>
            </div>
            <Button block style={{ marginTop: 12 }} onClick={async () => {
              if (!biz.name.trim()) throw new Error("Le nom de l'entreprise est obligatoire");
              await api.call("settings_save", { name: biz.name.trim(), owner_name: biz.owner.trim() });
              setMe({ ...me, name: biz.owner.trim() || biz.name.trim(), account: { ...me.account, name: biz.name.trim(), owner_name: biz.owner.trim() } }); toast("Enregistré");
            }}>Enregistrer</Button>
          </section>
          <section className="card">
            <h3 className="t-h">Numéro d'urgence</h3>
            <p className="t-muted" style={{ margin: "4px 0 6px" }}>Le numéro que l'agent appelle depuis le bouton rouge. Le 112 est toujours proposé en plus.</p>
            <div className="grid-2">
              <Field label="Nom affiché"><input value={em.name} onChange={(e) => setEm({ ...em, name: e.target.value })} /></Field>
              <Field label="Téléphone"><input type="tel" value={em.phone} onChange={(e) => setEm({ ...em, phone: e.target.value })} placeholder="06 12 34 56 78" /></Field>
            </div>
            <Button block style={{ marginTop: 12 }} onClick={async () => {
              await api.call("settings_save", { emergency_name: em.name.trim(), emergency_phone: em.phone.trim() });
              setMe({ ...me, emergency: { name: em.name.trim(), phone: em.phone.trim() } }); toast("Numéro d'urgence enregistré");
            }}>Enregistrer</Button>
          </section>
        </div>
        <div className="stack">
          <SettingsCards />
        </div>
      </div>
      <p className="t-muted" style={{ textAlign: "center", marginTop: 20 }}>SLPCK CORP · version {APP_VERSION}</p>
    </div>
  );
}

// ------------------------------------------------------------ administrateurs

export function Admins() {
  const { api } = useApp();
  const nav = useNav();
  const toast = useToast();
  const { data, error, reload } = useData<{ admins: AdminUser[]; can_manage: boolean }>("admins", (a) => a.call("admins_list"));
  if (error && !data) return <div className="page wide"><TopBar title="Administrateurs" back /><Empty title="Liste indisponible">{error}</Empty></div>;
  if (!data) return <div className="page wide"><TopBar title="Administrateurs" back /><Loading /></div>;
  return (
    <div className="page wide">
      <TopBar title="Administrateurs" back right={data.can_manage ? <Button variant="primary" icon="plus" onClick={() => nav.push({ type: "adminForm" })}>Ajouter</Button> : undefined} />
      <p className="t-sub" style={{ marginTop: -6 }}>Chaque administrateur a <b>son propre lien</b> et voit tout le compte : planning, logements, agents, signalements, récap.
        {data.can_manage ? " Toi seul, en tant qu'administrateur principal, peux en ajouter ou en retirer." : ""}</p>
      {data.admins.map((a) => {
        const link = a.token ? linkFor(a.token) : "";
        const mail = /@/.test(a.contact) ? a.contact : undefined;
        return (
          <section key={a.id} className="card">
            <div className="row top">
              <Avatar name={a.name} size={44} />
              <div className="grow">
                <div className="row gap-s wrap"><span className="t-h">{a.name}</span>{a.is_primary && <span className="pill validee">Principal</span>}{a.me && <span className="pill neutral">Toi</span>}</div>
                <div className="t-muted">{a.contact ? a.contact + " · " : ""}depuis le {new Date(a.created_at).toLocaleDateString("fr-FR")}</div>
              </div>
              {data.can_manage && <Button size="sm" icon="edit" onClick={() => nav.push({ type: "adminForm", id: a.id })}>Modifier</Button>}
            </div>
            {a.token && (
              <div className="field" style={{ marginTop: 12 }}><span>{a.me ? "Ton lien d'accès" : "Son lien d'accès"}</span>
                {!a.me && <ShareLink link={link} phone={mail ? undefined : a.contact} email={mail} subject="Ton accès administrateur SLPCK CORP"
                  message={`Bonjour ${firstName(a.name)}, voici ton accès administrateur SLPCK CORP : ${link}\nOuvre-le sur ton téléphone et ajoute-le à l'écran d'accueil. Garde ce lien pour toi : il donne accès à tout le compte.`} />}
                {a.me && <><div className="code" style={{ marginTop: 8 }}>{link}</div><Button size="sm" icon="copy" style={{ marginTop: 8 }} onClick={() => copy(link, toast)}>Copier</Button></>}
                <Button size="sm" variant="ghost" icon="sync" style={{ marginTop: 6 }} onClick={async () => {
                  if (!confirm(a.me ? "Créer un nouveau lien pour toi ? L'ancien cessera de fonctionner : tu devras utiliser le nouveau." : `Créer un nouveau lien pour ${a.name} ? L'ancien cessera de fonctionner.`)) return;
                  const r = await api.call("admin_new_link", { id: a.id });
                  if (a.me) { toast("Nouveau lien créé : ouverture…"); location.href = linkFor(r.token); return; }
                  toast("Nouveau lien créé"); reload();
                }}>Créer un nouveau lien</Button>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

export function AdminForm({ id }: { id?: string }) {
  const { api, cache, invalidate } = useApp();
  const nav = useNav();
  const toast = useToast();
  const a = (cache.get("admins") as { admins: AdminUser[] } | undefined)?.admins.find((x) => x.id === id);
  const [name, setName] = useState(a?.name ?? ""), [contact, setContact] = useState(a?.contact ?? "");
  return (
    <div className="page">
      <TopBar title={id ? "Modifier l'administrateur" : "Nouvel administrateur"} back />
      <section className="card">
        <Field label="Prénom et nom"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Camille Roux" autoComplete="off" /></Field>
        <Field label="Téléphone ou e-mail" hint="Pour lui envoyer son lien par WhatsApp, SMS ou e-mail."><input value={contact} onChange={(e) => setContact(e.target.value)} placeholder="06 12 34 56 78 ou camille@exemple.fr" /></Field>
      </section>
      {!id && <div className="notice warn" style={{ marginTop: 12 }}><Icon name="alert" /><span>Un administrateur voit et modifie tout le compte : logements, codes d'accès, agents, missions. N'ajoute que des personnes de confiance.</span></div>}
      <Button variant="primary" size="lg" block style={{ marginTop: 14 }} onClick={async () => {
        if (!name.trim()) throw new Error("Donne le prénom et le nom de l'administrateur");
        await api.call("admin_save", { id, name: name.trim(), contact: contact.trim() });
        invalidate(); toast(id ? "Administrateur enregistré" : "Administrateur ajouté : envoie-lui son lien"); nav.back();
      }}>{id ? "Enregistrer" : "Ajouter l'administrateur"}</Button>
      {a && !a.is_primary && <Button variant="danger" block style={{ marginTop: 8 }} onClick={async () => {
        if (!confirm(`Retirer ${a.name} ? Son lien cessera immédiatement de fonctionner.`)) return;
        await api.call("admin_delete", { id: a.id }); invalidate(); toast("Administrateur retiré"); nav.back();
      }}>Retirer cet administrateur</Button>}
    </div>
  );
}
