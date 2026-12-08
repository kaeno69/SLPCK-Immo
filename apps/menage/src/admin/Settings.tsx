import React, { useState } from "react";
import { Button, Empty, Field, Icon, Loading, useToast } from "@laeti/ui";
import { type ClientAccount } from "@laeti/core";
import { useApp, useData, useNav } from "../app";
import { SettingsCards, TopBar, copy } from "../shared";
import { APP_VERSION } from "../config";
import { ShareLink, linkFor } from "./Agents";
import { useDash } from "./AdminApp";

export function Settings() {
  const { api, me, setMe } = useApp();
  const nav = useNav();
  const toast = useToast();
  const { data } = useDash();
  const [biz, setBiz] = useState({ name: me.account.name, owner: me.account.owner_name });
  const [em, setEm] = useState({ name: me.emergency.name, phone: me.emergency.phone });
  return (
    <div className="page wide">
      <TopBar title="Réglages" />
      <div className="settings-grid">
        <div className="stack">
          {me.account.is_owner && (
            <button type="button" className="card tap" style={{ borderColor: "var(--brand)" }} onClick={() => nav.push({ type: "accounts" })}>
              <span className="row">
                <span className="thumb" style={{ width: 40, height: 40, borderRadius: 11 }}><Icon name="users" size={22} /></span>
                <span className="grow"><b className="t-h">Comptes clients</b><span className="t-sub" style={{ display: "block" }}>Un espace séparé par conciergerie cliente : ses logements, ses agents, ses missions.</span></span>
                <Icon name="chevron" size={20} />
              </span>
            </button>
          )}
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
          {data && (
            <section className="card flat">
              <h3 className="t-h">Mon lien gestionnaire</h3>
              <p className="t-muted" style={{ margin: "4px 0 0" }}>Garde-le pour toi : il donne accès à tout.</p>
              <div className="code" style={{ marginTop: 8 }}>{linkFor(data.admin_token)}</div>
              <Button size="sm" icon="copy" style={{ marginTop: 8 }} onClick={() => copy(linkFor(data.admin_token), toast)}>Copier</Button>
            </section>
          )}
        </div>
      </div>
      <p className="t-muted" style={{ textAlign: "center", marginTop: 20 }}>SLPCK CORP · version {APP_VERSION}</p>
    </div>
  );
}

// ------------------------------------------------------------ comptes clients

export function Accounts() {
  const { api } = useApp();
  const nav = useNav();
  const toast = useToast();
  const { data, error, reload } = useData<{ accounts: ClientAccount[] }>("accounts", (a) => a.call("accounts_list"));
  if (error && !data) return <div className="page wide"><TopBar title="Comptes clients" back /><Empty title="Liste indisponible">{error}</Empty></div>;
  if (!data) return <div className="page wide"><TopBar title="Comptes clients" back /><Loading /></div>;
  const accs = data.accounts;
  return (
    <div className="page wide">
      <TopBar title="Comptes clients" back right={<Button variant="primary" icon="plus" onClick={() => nav.push({ type: "account" })}>Compte</Button>} />
      <div className="grid-2" style={{ gridTemplateColumns: "repeat(3, 1fr)", marginBottom: 14 }}>
        <div className="stat"><b>{accs.filter((a) => a.active && !a.is_owner).length}</b><span>clients actifs</span></div>
        <div className="stat"><b>{accs.reduce((s, a) => s + a.n_agents, 0)}</b><span>agents</span></div>
        <div className="stat"><b>{accs.reduce((s, a) => s + a.n_props, 0)}</b><span>logements</span></div>
      </div>
      {accs.map((a) => {
        const link = a.admin_token ? linkFor(a.admin_token) : "";
        const mail = /@/.test(a.contact) ? a.contact : undefined;
        return (
          <section key={a.id} className="card" style={a.active ? undefined : { opacity: 0.65 }}>
            <div className="row top">
              <div className="grow">
                <div className="row gap-s wrap"><span className="t-h">{a.name}</span>{a.is_owner ? <span className="pill validee">Toi</span> : !a.active && <span className="pill annulee">Suspendu</span>}</div>
                <div className="t-sub">{[a.owner_name, a.contact].filter(Boolean).join(" · ")}</div>
                <div className="t-muted">{a.n_props} logement{a.n_props > 1 ? "s" : ""}, {a.n_agents} agent{a.n_agents > 1 ? "s" : ""}, {a.n_missions_30j} mission{a.n_missions_30j > 1 ? "s" : ""} sur 30 jours · depuis le {new Date(a.created_at).toLocaleDateString("fr-FR")}</div>
                {a.notes && <div className="t-muted pre" style={{ marginTop: 4 }}>{a.notes}</div>}
              </div>
              {!a.is_owner && <Button size="sm" icon="edit" onClick={() => nav.push({ type: "account", id: a.id })}>Modifier</Button>}
            </div>
            {!a.is_owner && (
              <div className="field" style={{ marginTop: 12 }}><span>Lien gestionnaire du client</span>
                <ShareLink link={link} phone={mail ? undefined : a.contact} email={mail} subject="Ton accès SLPCK CORP"
                  message={`Bonjour${a.owner_name ? " " + a.owner_name : ""}, voici ton accès gestionnaire SLPCK CORP pour ${a.name} : ${link}\nOuvre-le sur ton téléphone et ajoute-le à l'écran d'accueil. Dans « Agents », tu pourras ajouter tes agents et leur envoyer leur propre lien.`} />
                <div className="row wrap gap-s" style={{ marginTop: 6 }}>
                  <Button size="sm" variant="ghost" icon="sync" onClick={async () => {
                    if (!confirm("Créer un nouveau lien pour ce client ? L'ancien cessera de fonctionner.")) return;
                    await api.call("account_new_link", { id: a.id }); toast("Nouveau lien créé"); reload();
                  }}>Nouveau lien</Button>
                  <Button size="sm" variant={a.active ? "danger" : "soft"} onClick={async () => {
                    if (a.active && !confirm("Suspendre ce compte ? Le client et ses agents n'auront plus accès (rien n'est supprimé).")) return;
                    await api.call("account_save", { id: a.id, active: !a.active }); toast(a.active ? "Compte suspendu" : "Compte réactivé"); reload();
                  }}>{a.active ? "Suspendre" : "Réactiver"}</Button>
                </div>
              </div>
            )}
          </section>
        );
      })}
      <p className="t-muted">Chaque client gère ses logements, agents et missions avec son lien. Suspendre un compte coupe son lien et ceux de ses agents, sans rien supprimer.</p>
    </div>
  );
}

export function AccountForm({ id }: { id?: string }) {
  const { api, cache, invalidate } = useApp();
  const nav = useNav();
  const toast = useToast();
  const a = (cache.get("accounts") as { accounts: ClientAccount[] } | undefined)?.accounts.find((x) => x.id === id);
  const [f, setF] = useState({ name: a?.name ?? "", owner: a?.owner_name ?? "", contact: a?.contact ?? "", notes: a?.notes ?? "" });
  return (
    <div className="page">
      <TopBar title={id ? "Modifier le compte" : "Nouveau compte client"} back />
      <section className="card">
        <Field label="Nom de l'entreprise ou de la conciergerie"><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Conciergerie du Port" /></Field>
        <Field label="Prénom du gérant"><input value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })} placeholder="Julie" /></Field>
        <Field label="Téléphone ou e-mail"><input value={f.contact} onChange={(e) => setF({ ...f, contact: e.target.value })} placeholder="06 12 34 56 78 ou julie@exemple.fr" /></Field>
        <Field label="Notes (visibles par toi seul)"><textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="Formule, tarif, fin de l'essai…" /></Field>
      </section>
      <Button variant="primary" size="lg" block style={{ marginTop: 14 }} onClick={async () => {
        if (!f.name.trim()) throw new Error("Donne un nom au compte");
        await api.call("account_save", { id, name: f.name.trim(), owner_name: f.owner.trim(), contact: f.contact.trim(), notes: f.notes.trim() });
        invalidate(); toast(id ? "Compte enregistré" : "Compte créé : envoie-lui son lien"); nav.back();
      }}>{id ? "Enregistrer" : "Créer le compte"}</Button>
      {!id && <p className="t-muted">Le compte est créé vide. Tu obtiens un lien gestionnaire à envoyer au client : il y ajoute ses logements et ses agents.</p>}
    </div>
  );
}
