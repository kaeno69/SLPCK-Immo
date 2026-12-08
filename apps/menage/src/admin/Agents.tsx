import React, { useState } from "react";
import { Avatar, Button, Empty, Field, Icon, Loading, useToast } from "@laeti/ui";
import { firstName, waPhone, type Cleaner } from "@laeti/core";
import { useApp, useNav } from "../app";
import { TopBar, copy } from "../shared";
import { useDash } from "./AdminApp";

export const linkFor = (token: string) => `${location.origin}${location.pathname}?t=${token}`;

/** Boutons pour envoyer un lien d'accès (copier, WhatsApp, SMS, e-mail). */
export function ShareLink({ link, phone, email, message, subject }: { link: string; phone?: string; email?: string; message: string; subject?: string }) {
  const toast = useToast();
  const msg = encodeURIComponent(message);
  const wa = waPhone(phone);
  return (
    <>
      <div className="code" style={{ marginTop: 8 }}>{link}</div>
      <div className="row wrap gap-s" style={{ marginTop: 10 }}>
        <Button size="sm" icon="copy" onClick={() => copy(link, toast)}>Copier</Button>
        {wa.length > 6 && <a className="btn sm" href={`https://wa.me/${wa}?text=${msg}`} target="_blank" rel="noopener"><Icon name="message" />WhatsApp</a>}
        {phone && <a className="btn sm" href={`sms:${phone}?&body=${msg}`}>SMS</a>}
        {email && <a className="btn sm" href={`mailto:${email}?subject=${encodeURIComponent(subject ?? "Ton accès SLPCK CORP")}&body=${msg}`}><Icon name="mail" />E-mail</a>}
      </div>
    </>
  );
}

export function Agents() {
  const { api, invalidate } = useApp();
  const nav = useNav();
  const toast = useToast();
  const { data, error } = useDash();
  if (error && !data) return <div className="page wide"><Empty title="Agents indisponibles">{error}</Empty></div>;
  if (!data) return <div className="page wide"><TopBar title="Agents" /><Loading /></div>;
  return (
    <div className="page wide">
      <TopBar title="Agents" right={<Button variant="primary" icon="plus" onClick={() => nav.push({ type: "agent" })}>Agent</Button>} />
      {data.cleaners.length ? data.cleaners.map((c) => {
        const link = linkFor(c.token);
        const upcoming = data.missions.filter((m) => m.cleaner_id === c.id && m.date >= data.today && m.status === "a_faire").length;
        return (
          <section key={c.id} className="card">
            <div className="row">
              <Avatar name={c.name} size={44} />
              <div className="grow"><div className="t-h">{c.name}</div><div className="t-sub">{c.phone ? c.phone + " · " : ""}{upcoming} mission{upcoming > 1 ? "s" : ""} à venir</div></div>
              <Button size="sm" icon="edit" onClick={() => nav.push({ type: "agent", id: c.id })}>Modifier</Button>
            </div>
            <div className="field" style={{ marginTop: 14 }}><span>Son lien personnel</span>
              <ShareLink link={link} phone={c.phone} message={`Bonjour ${firstName(c.name)}, voici ton accès à SLPCK CORP : ${link}\nOuvre-le sur ton téléphone, ajoute-le à l'écran d'accueil, puis active les notifications dans Profil.`} />
              <Button size="sm" variant="ghost" icon="sync" style={{ marginTop: 6 }} onClick={async () => {
                if (!confirm("Créer un nouveau lien ? L'ancien cessera de fonctionner.")) return;
                await api.call("cleaner_new_link", { id: c.id }); invalidate(); toast("Nouveau lien créé");
              }}>Créer un nouveau lien</Button>
            </div>
          </section>
        );
      }) : <Empty title="Aucun agent" action={<Button variant="primary" onClick={() => nav.push({ type: "agent" })}>Ajouter un agent</Button>}>Ajoute ton agent de ménage pour lui envoyer son lien d'accès.</Empty>}
    </div>
  );
}

export function AgentForm({ id }: { id?: string }) {
  const { data } = useDash();
  if (!data) return <div className="page"><TopBar title="Agent" back /><Loading /></div>;
  return <AgentFormBody key={id ?? "new"} c={data.cleaners.find((x) => x.id === id)} />;
}
function AgentFormBody({ c }: { c?: Cleaner }) {
  const { api, invalidate } = useApp();
  const nav = useNav();
  const toast = useToast();
  const [name, setName] = useState(c?.name ?? ""), [phone, setPhone] = useState(c?.phone ?? "");
  return (
    <div className="page">
      <TopBar title={c ? "Modifier l'agent" : "Nouvel agent"} back />
      <section className="card">
        <Field label="Prénom et nom"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Sophie Martin" autoComplete="off" /></Field>
        <Field label="Téléphone" hint="Pour lui envoyer son lien par WhatsApp ou SMS."><input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="06 12 34 56 78" /></Field>
      </section>
      <Button variant="primary" size="lg" block style={{ marginTop: 14 }} onClick={async () => {
        await api.call("cleaner_save", { id: c?.id, name: name.trim(), phone: phone.trim() });
        invalidate(); toast(c ? "Agent enregistré" : "Agent ajouté : envoie-lui son lien"); nav.back();
      }}>{c ? "Enregistrer" : "Ajouter l'agent"}</Button>
      {c && <Button variant="danger" block style={{ marginTop: 8 }} onClick={async () => {
        if (!confirm(`Désactiver ${c.name} ? Son lien cessera de fonctionner.`)) return;
        await api.call("cleaner_delete", { id: c.id }); invalidate(); toast("Agent désactivé"); nav.back();
      }}>Désactiver cet agent</Button>}
    </div>
  );
}
