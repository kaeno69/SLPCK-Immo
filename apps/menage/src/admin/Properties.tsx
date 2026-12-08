import React, { useState } from "react";
import { Button, Empty, Field, Icon, Loading, Thumb, useToast } from "@laeti/ui";
import { DEFAULT_CHECKLIST, DEFAULT_CONSUMABLES, compressImage, DEPARTEMENTS_PROPOSES, departement, fdatetime, propDept, pickFiles, slot, type Dashboard, type Property } from "@laeti/core";
import { DeptTag } from "./Agents";
import { useApp, useNav } from "../app";
import { TopBar } from "../shared";
import { useDash } from "./AdminApp";

export function Properties() {
  const nav = useNav();
  const { data, error } = useDash();
  if (error && !data) return <div className="page wide"><Empty title="Logements indisponibles">{error}</Empty></div>;
  if (!data) return <div className="page wide"><TopBar title="Logements" /><Loading /></div>;
  return (
    <div className="page wide">
      <TopBar title="Logements" right={<Button variant="primary" icon="plus" onClick={() => nav.push({ type: "property" })}>Logement</Button>} />
      {data.properties.length ? <div className="list">{data.properties.map((p) => (
        <button key={p.id} type="button" className="list-item" onClick={() => nav.push({ type: "property", id: p.id })}>
          <Thumb url={p.photo_url} />
          <div className="grow">
            <div className="row gap-s"><span className="t-h">{p.name}</span>{propDept(p) && <DeptTag d={propDept(p)!} />}</div>
            <div className="t-sub">{slot(p.default_start, p.default_end)} · {(() => { const ag = data.cleaners.filter((c) => c.property_ids?.includes(p.id)); return ag.length ? ag.map((c) => c.name.split(" ")[0]).join(", ") : "Aucun agent attribué"; })()}</div>
            <div className="t-muted">{p.ical_urls.length ? `${p.ical_urls.length} calendrier${p.ical_urls.length > 1 ? "s" : ""} · ${p.last_sync_at ? "synchro " + fdatetime(p.last_sync_at) : "jamais synchronisé"}` : "Pas de calendrier : missions ajoutées à la main"}</div>
            {p.last_sync_error && <div className="t-small" style={{ color: "var(--danger)", fontWeight: 700 }}>{p.last_sync_error}</div>}
          </div>
          <Icon name="chevron" size={18} />
        </button>
      ))}</div> : <Empty title="Aucun logement" action={<Button variant="primary" onClick={() => nav.push({ type: "property" })}>Ajouter un logement</Button>}>Ajoute ton premier logement avec son lien de calendrier.</Empty>}
    </div>
  );
}

export function PropertyForm({ id }: { id?: string }) {
  const { data } = useDash();
  if (!data) return <div className="page"><TopBar title="Logement" back /><Loading /></div>;
  return <PropertyFormBody key={id ?? "new"} d={data} p={data.properties.find((x) => x.id === id)} />;
}

function PropertyFormBody({ d, p }: { d: Dashboard; p?: Property }) {
  const { api, invalidate } = useApp();
  const nav = useNav();
  const toast = useToast();
  const [photo, setPhoto] = useState(p?.photo_url ?? null);
  const [f, setF] = useState({
    name: p?.name ?? "", address: p?.address ?? "", ical: (p?.ical_urls ?? []).join("\n"),
    start: p?.default_start ?? "10:00", end: p?.default_end ?? "16:00", cleaner: p ? p.cleaner_id ?? "" : d.cleaners[0]?.id ?? "",
    apply: true, checklist: (p?.checklist ?? DEFAULT_CHECKLIST).join("\n"), consumables: (p?.consumables ?? DEFAULT_CONSUMABLES).join("\n"),
    notes: p?.notes ?? "", access: p?.access_info ?? "", equipment: p?.equipment ?? "",
    dept: p?.department ?? departement(p?.address) ?? "",
  });
  // 69, 42, 01 proposés d'office, plus les autres départements déjà utilisés
  const known = DEPARTEMENTS_PROPOSES.map(([c]) => c);
  const choices: [string, string][] = [...DEPARTEMENTS_PROPOSES, ...[...new Set(d.properties.map(propDept).filter((x): x is string => !!x && !known.includes(x)))].sort().map((c) => [c, ""] as [string, string])];
  const [other, setOther] = useState(!!f.dept && !choices.some(([c]) => c === f.dept));
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value });
  const lines = (v: string) => v.split("\n").map((x) => x.trim()).filter(Boolean);

  const save = async () => {
    const r = await api.call("property_save", {
      id: p?.id, name: f.name.trim(), address: f.address.trim(), ical_urls: lines(f.ical), default_start: f.start, default_end: f.end,
      cleaner_id: f.cleaner, apply_cleaner: f.apply, checklist: lines(f.checklist), consumables: lines(f.consumables),
      notes: f.notes.trim(), access_info: f.access.trim(), equipment: f.equipment.trim(), department: f.dept,
    });
    if (r.sync?.error) toast(`Logement enregistré, mais le calendrier est illisible : ${r.sync.error}`, true);
    else toast(r.sync ? `Logement enregistré · ${r.sync.created} ménage${r.sync.created > 1 ? "s" : ""} créé${r.sync.created > 1 ? "s" : ""}` : "Logement enregistré");
    invalidate(); nav.back();
  };
  const stock = Object.entries(p?.stock ?? {});

  return (
    <div className="page">
      <TopBar title={p ? p.name : "Nouveau logement"} back />
      {p && (
        <section className="card row" style={{ marginBottom: 12 }}>
          <Thumb url={photo} large />
          <div className="grow"><b>Photo du logement</b><div className="t-muted">Elle aide l'agent à reconnaître le logement.</div>
            <Button size="sm" icon="cam" style={{ marginTop: 8 }} onClick={async () => {
              const [file] = await pickFiles(false); if (!file) return;
              const data = await compressImage(file);
              await api.call("property_photo", { id: p.id, data }); setPhoto(data); invalidate(); toast("Photo enregistrée");
            }}>{photo ? "Changer" : "Ajouter"}</Button></div>
        </section>
      )}
      <section className="card">
        <h3 className="t-h" style={{ marginBottom: 12 }}>Le logement</h3>
        <Field label="Nom"><input value={f.name} onChange={set("name")} placeholder="Ex. : T2 rue du 1er Mai" /></Field>
        <Field label="Adresse (visible par l'agent)"><input value={f.address} onChange={(e) => {
          const address = e.target.value, guess = departement(address);
          setF({ ...f, address, dept: f.dept || guess || "" });
        }} placeholder="12 rue Paul Bert, 69003 Lyon" /></Field>
        <div className="field"><span>Département</span>
          <div className="dept-pick" role="group" aria-label="Département">
            {choices.map(([c, label]) => (
              <button key={c} type="button" aria-pressed={!other && f.dept === c} onClick={() => { setOther(false); setF({ ...f, dept: f.dept === c && !other ? "" : c }); }}>
                <b>{c}</b>{label && <small>{label}</small>}
              </button>
            ))}
            <button type="button" aria-pressed={other} onClick={() => { setOther(true); setF({ ...f, dept: "" }); }}><b>Autre</b></button>
          </div>
          {other && <input style={{ marginTop: 8, maxWidth: 160 }} value={f.dept} maxLength={3} inputMode="numeric" placeholder="Ex. : 38" aria-label="Autre département"
            onChange={(e) => setF({ ...f, dept: e.target.value.toUpperCase().replace(/[^0-9AB]/g, "") })} />}
          <small>Il s'affiche en tag sur le logement et sur les agents qui y sont attribués, et sert à trier les logements dans leur fiche.</small>
        </div>
        <Field label="Liens de calendrier iCal" hint={<>Un lien par ligne. Airbnb : Annonces › le logement › Disponibilités › Connecter des calendriers › Exporter. Booking : Tarifs et disponibilités › Synchroniser les calendriers.</>}>
          <textarea value={f.ical} onChange={set("ical")} placeholder="https://www.airbnb.fr/calendar/ical/123456.ics?s=…" /></Field>
      </section>
      <section className="card">
        <h3 className="t-h" style={{ marginBottom: 12 }}>Ménages</h3>
        <div className="grid-2"><Field label="Ménage de"><input type="time" value={f.start} onChange={set("start")} /></Field><Field label="à"><input type="time" value={f.end} onChange={set("end")} /></Field></div>
        <Field label="Agent attitré" hint="Il reçoit automatiquement les ménages créés par le calendrier, et ce logement lui est attribué. D'autres agents peuvent y être attribués depuis l'onglet Agents."><select value={f.cleaner} onChange={set("cleaner")}><option value="">Aucun</option>{d.cleaners.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        {p && <label className="check"><input type="checkbox" checked={f.apply} onChange={set("apply")} /><span>Appliquer l'agent et l'horaire aux ménages à venir déjà créés</span></label>}
        <Field label="Checklist" hint="Une tâche par ligne. Commence une ligne par # pour créer une pièce (ex. « # Cuisine ») : checklist et photos seront rangées par pièce.">
          <textarea style={{ minHeight: 240 }} value={f.checklist} onChange={set("checklist")} /></Field>
        <Field label="Consommables à surveiller (un par ligne)"><textarea style={{ minHeight: 140 }} value={f.consumables} onChange={set("consumables")} /></Field>
      </section>
      <section className="card">
        <h3 className="t-h" style={{ marginBottom: 12 }}>Pour l'agent</h3>
        <Field label="Consignes"><textarea value={f.notes} onChange={set("notes")} placeholder="Local poubelles, où ranger le linge sale, points d'attention…" /></Field>
        <Field label="Accès et code"><textarea value={f.access} onChange={set("access")} placeholder="Code de la boîte à clés, digicode, étage, place de parking…" /></Field>
        <Field label="Équipements"><textarea value={f.equipment} onChange={set("equipment")} placeholder="Aspirateur dans le placard de l'entrée, produits sous l'évier…" /></Field>
        {stock.length > 0 && <div className="field"><span>Stock déclaré par l'agent</span><div className="t-sub">{stock.map(([k, v], i) => <span key={k} style={v <= 2 ? { color: "var(--danger)", fontWeight: 700 } : undefined}>{i ? " · " : ""}{k} : {v}</span>)}</div></div>}
      </section>
      <Button variant="primary" size="lg" block style={{ marginTop: 14 }} onClick={save}>{f.ical.trim() ? "Enregistrer et synchroniser" : "Enregistrer"}</Button>
      {p && <Button variant="danger" block style={{ marginTop: 8 }} onClick={async () => {
        if (!confirm("Retirer ce logement ? Ses ménages à venir sont annulés, l'historique reste dans le récap.")) return;
        await api.call("property_delete", { id: p.id }); invalidate(); toast("Logement retiré"); nav.back();
      }}>Retirer ce logement</Button>}
    </div>
  );
}
