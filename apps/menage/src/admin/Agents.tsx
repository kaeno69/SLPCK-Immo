import React, { useState } from "react";
import { Avatar, Button, Empty, Field, Icon, Loading, useToast } from "@laeti/ui";
import { propDept, departements, firstName, waPhone, type Cleaner, type Property } from "@laeti/core";
import { useApp, useNav } from "../app";
import { TopBar, copy } from "../shared";
import { DeptPicker, DeptTag } from "../dept";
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
        const props = data.properties.filter((p) => c.property_ids?.includes(p.id));
        return (
          <section key={c.id} className="card">
            <div className="row top">
              <Avatar name={c.name} size={44} />
              <div className="grow">
                <div className="row gap-s wrap"><span className="t-h">{c.name}</span>{(c.departments?.length ? c.departments : departements(props)).map((d) => <DeptTag key={d} d={d} />)}</div>
                <div className="t-sub">{c.phone ? c.phone + " · " : ""}{upcoming} mission{upcoming > 1 ? "s" : ""} à venir</div>
              </div>
              <Button size="sm" icon="edit" onClick={() => nav.push({ type: "agent", id: c.id })}>Modifier</Button>
            </div>
            <button type="button" className="assigned" onClick={() => nav.push({ type: "agent", id: c.id })}>
              <Icon name="home" size={18} />
              {props.length ? <span className="grow">{props.length} logement{props.length > 1 ? "s" : ""} : {props.map((p) => p.name).join(", ")}</span>
                : <span className="grow" style={{ color: "var(--danger)" }}>Aucun logement attribué : cet agent ne voit aucune mission</span>}
              <Icon name="chevron" size={16} />
            </button>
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
  return <AgentFormBody key={id ?? "new"} c={data.cleaners.find((x) => x.id === id)} properties={data.properties} />;
}

export { DeptTag } from "../dept";

function AgentFormBody({ c, properties }: { c?: Cleaner; properties: Property[] }) {
  const { api, invalidate } = useApp();
  const nav = useNav();
  const toast = useToast();
  const [name, setName] = useState(c?.name ?? ""), [phone, setPhone] = useState(c?.phone ?? "");
  const [ids, setIds] = useState<string[]>(c?.property_ids ?? []);
  const [depts, setDepts] = useState<string[]>(c?.departments ?? []);
  const toggle = (pid: string) => setIds((l) => (l.includes(pid) ? l.filter((x) => x !== pid) : [...l, pid]));
  const removed = (c?.property_ids ?? []).filter((p) => !ids.includes(p));
  // Logements regroupés par département
  // Les départements de l'agent en premier
  const groups = [...new Set(properties.map((p) => propDept(p) ?? "—"))].sort((a, b) => Number(!depts.includes(a)) - Number(!depts.includes(b)) || a.localeCompare(b)).map((d) => [d, properties.filter((p) => (propDept(p) ?? "—") === d)] as const);
  return (
    <div className="page">
      <TopBar title={c ? "Modifier l'agent" : "Nouvel agent"} back />
      <section className="card">
        <Field label="Prénom et nom"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Sophie Martin" autoComplete="off" /></Field>
        <Field label="Téléphone" hint="Pour lui envoyer son lien par WhatsApp ou SMS."><input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="06 12 34 56 78" /></Field>
      </section>
      <section className="card">
        <h3 className="t-h">Départements</h3>
        <p className="t-muted" style={{ margin: "4px 0 10px" }}>Les tags affichés sur la fiche de l'agent. Ils mettent en avant ses logements dans la liste ci-dessous.</p>
        <DeptPicker multiple value={depts} onChange={setDepts} extra={properties.map(propDept).filter((x): x is string => !!x)} />
        {depts.length > 0 && <div className="row gap-s wrap" style={{ marginTop: 10 }}><span className="t-muted">Tags enregistrés :</span>{depts.map((d) => <DeptTag key={d} d={d} />)}</div>}
      </section>
      <section className="card">
        <div className="row"><h3 className="t-h grow">Logements attribués</h3><span className="t-muted">{ids.length} sur {properties.length}</span></div>
        <p className="t-muted" style={{ margin: "4px 0 8px" }}>L'agent ne voit que ces logements : leurs ménages, leurs consignes, leur stock, et il ne reçoit des notifications que pour eux.</p>
        {properties.length ? groups.map(([d, list]) => (
          <div key={d}>
            <div className="row gap-s" style={{ margin: "12px 0 2px" }}>
              {d !== "—" ? <DeptTag d={d} /> : <span className="t-muted">Sans code postal</span>}
              <button type="button" className="btn ghost sm" style={{ marginLeft: "auto" }} onClick={() => {
                const all = list.every((p) => ids.includes(p.id));
                setIds((l) => (all ? l.filter((x) => !list.some((p) => p.id === x)) : [...new Set([...l, ...list.map((p) => p.id)])]));
              }}>{list.every((p) => ids.includes(p.id)) ? "Tout retirer" : "Tout cocher"}</button>
            </div>
            {list.map((p) => (
              <label key={p.id} className="check" style={{ borderTop: "1px solid var(--line)" }}>
                <input type="checkbox" checked={ids.includes(p.id)} onChange={() => toggle(p.id)} />
                <span className="grow"><b>{p.name}</b><span className="t-muted" style={{ display: "block" }}>{p.address || "Adresse non renseignée"}</span></span>
              </label>
            ))}
          </div>
        )) : <p className="t-muted">Aucun logement pour l'instant : ajoute-les dans l'onglet Logements.</p>}
        {removed.length > 0 && <div className="notice warn" style={{ marginTop: 10 }}><Icon name="alert" /><span>Les ménages à venir de {removed.length > 1 ? "ces logements" : "ce logement"} lui seront retirés et passeront en « sans agent ».</span></div>}
      </section>
      <Button variant="primary" size="lg" block style={{ marginTop: 14 }} onClick={async () => {
        await api.call("cleaner_save", { id: c?.id, name: name.trim(), phone: phone.trim(), property_ids: ids, departments: depts });
        invalidate(); toast(c ? "Agent enregistré" : "Agent ajouté : envoie-lui son lien"); nav.back();
      }}>{c ? "Enregistrer" : "Ajouter l'agent"}</Button>
      {c && <Button variant="danger" block style={{ marginTop: 8 }} onClick={async () => {
        if (!confirm(`Désactiver ${c.name} ? Son lien cessera de fonctionner.`)) return;
        await api.call("cleaner_delete", { id: c.id }); invalidate(); toast("Agent désactivé"); nav.back();
      }}>Désactiver cet agent</Button>}
    </div>
  );
}
