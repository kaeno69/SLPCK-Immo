import React, { useState } from "react";
import { Button, Empty, Field, Icon, Loading, PhotoGrid, Progress, Segmented, StatusPill, useSheet, useToast, type IconName } from "@laeti/ui";
import {
  capitalize, compressImage, ckKey, fdate, fdatetime, isChecked, missionChecklist, missionTitle, parseChecklist, pickFiles, progress, roomsOf, slot,
  type MissionDetail,
} from "@laeti/core";
import { useApp, useData, useNav } from "../app";
import { TopBar } from "../shared";
import { UpsellTasks } from "../upsell";

export const useMission = (id: string) =>
  useData<MissionDetail>(`m:${id}`, (api) => (id === "none" ? Promise.resolve(undefined as unknown as MissionDetail) : api.call("mission_get", { id }).then((r) => r.mission)));

const closed = (m: MissionDetail) => m.status === "terminee" || m.status === "validee";

export function MissionView({ id }: { id: string }) {
  const { api, me, invalidate } = useApp();
  const nav = useNav();
  const toast = useToast();
  const { data: m, error } = useMission(id);
  const [sheet, open] = useSheet();
  if (error && !m) return <div className="page"><TopBar title="Mission" back /><Empty title="Mission introuvable">{error}</Empty></div>;
  if (!m) return <div className="page"><TopBar title="Mission" back /><Loading /></div>;
  const p = m.property, pr = progress(m), special = m.kind === "speciale";
  const av = m.photos.filter((x) => x.kind === "avant").length, ap = m.photos.filter((x) => x.kind === "apres").length;
  const done = closed(m), active = m.status === "en_cours";
  const by = me.emergency.name || "le gestionnaire";

  const steps: { title: string; detail: string; ok: boolean; icon: IconName; go: () => void }[] = [
    { title: "Photos avant", detail: av ? `${av} photo${av > 1 ? "s" : ""}` : "Une par pièce, en arrivant", ok: av > 0, icon: "cam", go: () => nav.push({ type: "photos", id, kind: "avant" }) },
    { title: special ? "Checklist de la mission" : "Checklist ménage", detail: pr.n ? `${pr.d} sur ${pr.n} cochés` : "Pas de checklist", ok: pr.n > 0 && pr.d === pr.n, icon: "check", go: () => nav.push({ type: "checklist", id }) },
    { title: "Photos après", detail: ap ? `${ap} photo${ap > 1 ? "s" : ""}` : m.require_photo ? "Au moins une, obligatoire" : "Facultatives", ok: ap > 0, icon: "photo", go: () => nav.push({ type: "photos", id, kind: "apres" }) },
    { title: special ? "Valider la mission" : "Valider le ménage", detail: done ? `Fait le ${fdatetime(m.finished_at)}` : "Avec un mot pour " + by, ok: done, icon: "send", go: () => nav.push({ type: "checklist", id }) },
  ];

  const info = (k: "notes" | "access_info" | "equipment", label: string) => open(label, p?.[k]
    ? <div className="pre" style={{ fontSize: 17, lineHeight: 1.55 }}>{p[k]}</div>
    : <p className="t-muted" style={{ margin: 0 }}>Rien de renseigné pour ce logement. Demande à {by} si besoin.</p>);

  return (
    <div className="page">
      <TopBar title="" back right={<StatusPill status={m.status} />} />
      {p?.photo_url && <div className="cover" style={{ backgroundImage: `url("${p.photo_url}")` }} />}
      {special && <span className="pill flag">Mission particulière</span>}
      <h1 className="t-display" style={{ margin: "6px 0 8px" }}>{missionTitle(m)}</h1>
      <div className="stack" style={{ gap: 4 }}>
        {special && <div className="meta"><Icon name="home" /><b>{p?.name}</b></div>}
        {p?.address && <a className="meta" href={`https://maps.google.com/?q=${encodeURIComponent(p.address)}`} target="_blank" rel="noopener" style={{ textDecoration: "underline", textUnderlineOffset: 3 }}><Icon name="pin" />{p.address}</a>}
        <div className="meta"><Icon name="clock" />{capitalize(fdate(m.date))} · {slot(m.start_time, m.end_time)}</div>
        <div className={`meta${m.next_checkin === m.date ? " arrival" : ""}`}><Icon name="key" />
          {m.next_checkin ? (m.next_checkin === m.date ? "Voyageurs attendus le jour même" : `Prochaine arrivée : ${fdate(m.next_checkin)}`) : "Pas d'arrivée prévue ensuite"}</div>
      </div>

      {m.description && <div className="notice" style={{ marginTop: 16 }}><Icon name="note" /><div><b>Consignes de la mission</b><div className="pre" style={{ color: "var(--ink)", fontWeight: 400, marginTop: 2 }}>{m.description}</div></div></div>}
      <UpsellTasks m={m} />

      {m.status === "a_faire" && (
        <Button variant="primary" size="lg" block icon="play" style={{ marginTop: 18 }} onClick={async () => {
          await api.call("mission_start", { id }); invalidate(); toast("C'est parti : commence par les photos avant");
          nav.push({ type: "photos", id, kind: "avant" });
        }}>Démarrer la mission</Button>
      )}
      {done && (
        <div className="notice" style={{ marginTop: 18, background: "var(--ok-soft)", color: "var(--ok)" }}><Icon name="check" />
          <div><b>{m.status === "validee" ? `Validé par ${by}` : "Terminé, en attente de validation"}</b>{m.comment && <div className="pre" style={{ fontWeight: 400 }}>{m.comment}</div>}</div></div>
      )}

      <h2 className="section-title">Étapes</h2>
      <ol className="steps">
        {steps.map((s, i) => (
          <li key={s.title}>
            <button type="button" className={`step${s.ok ? " ok" : ""}${active && !s.ok && steps.slice(0, i).every((x) => x.ok) ? " next" : ""}`} onClick={s.go} disabled={m.status === "a_faire" && i > 0 || m.status === "annulee"}>
              <span className="step-n">{s.ok ? <Icon name="check" /> : i + 1}</span>
              <span className="grow"><b>{s.title}</b><span className="t-muted" style={{ display: "block" }}>{s.detail}</span></span>
              {i === 1 && pr.n > 0 && <span style={{ width: 54 }}><Progress pct={pr.pct} /></span>}
              <Icon name="chevron" />
            </button>
          </li>
        ))}
      </ol>

      <h2 className="section-title">Le logement</h2>
      <div className="list">
        {([["notes", "Consignes", "note"], ["access_info", "Accès et code", "lock"], ["equipment", "Équipements", "box"]] as const).map(([k, l, ic]) => (
          <button key={k} type="button" className="list-item" onClick={() => info(k, l)}><Icon name={ic} size={22} /><span className="grow"><b>{l}</b>{!p?.[k] && <span className="t-muted"> · non renseigné</span>}</span><Icon name="chevron" size={18} /></button>
        ))}
      </div>

      <Button block icon="alert" style={{ marginTop: 18 }} onClick={() => nav.push({ type: "report", missionId: id })}>Signaler un problème</Button>
      {m.reports.length > 0 && <p className="t-muted" style={{ textAlign: "center" }}>{m.reports.length} signalement{m.reports.length > 1 ? "s" : ""} envoyé{m.reports.length > 1 ? "s" : ""} pour cette mission</p>}
      {sheet}
    </div>
  );
}

// ------------------------------------------------------------ checklist

export function ChecklistView({ id }: { id: string }) {
  const { api, invalidate } = useApp();
  const nav = useNav();
  const toast = useToast();
  const { data: m, mutate } = useMission(id);
  const [openRooms, setOpenRooms] = useState<Record<string, boolean>>({});
  const [comment, setComment] = useState<string | null>(null);
  if (!m) return <div className="page"><TopBar title="Checklist" back /><Loading /></div>;
  const st = m.checklist_state || {}, groups = parseChecklist(missionChecklist(m)), pr = progress(m), locked = closed(m), special = m.kind === "speciale";

  const toggle = async (room: string, item: string, on: boolean) => {
    const state = { ...st, [ckKey(room, item)]: on };
    if (!on) delete state[item];
    mutate({ ...m, checklist_state: state, status: m.status === "a_faire" ? "en_cours" : m.status });
    try { await api.call("checklist_update", { id, state }); if (m.status === "a_faire") invalidate(); } catch (e) { toast((e as Error).message, true); }
  };
  const finish = async () => {
    if (!m.photos.some((x) => x.kind === "apres") && m.require_photo) { toast("Ajoute au moins une photo « après » pour valider"); return nav.push({ type: "photos", id, kind: "apres" }); }
    const left = pr.n - pr.d;
    if (left && !confirm(`${left} point${left > 1 ? "s" : ""} non coché${left > 1 ? "s" : ""}. Valider quand même ?`)) return;
    const r = await api.call("mission_finish", { id, comment: comment ?? m.comment });
    mutate(r.mission); invalidate();
    toast(special ? "Mission validée, merci !" : "Ménage validé, merci !");
    nav.replace({ type: "mission", id });
  };

  return (
    <div className="page">
      <TopBar title={special ? "Checklist mission" : "Checklist ménage"} back />
      <div className="sticky-progress">
        <div className="row"><span className="grow t-sub ellipsis">{special ? `${m.title} · ${m.property?.name}` : m.property?.name}</span><b className="t-num">{pr.d} / {pr.n}</b></div>
        <Progress pct={pr.pct} />
      </div>
      {groups.length ? groups.map((g, gi) => {
        const dn = g.items.filter((i) => isChecked(st, g.room, i)).length, complete = dn === g.items.length;
        const firstOpen = groups.findIndex((x) => x.items.some((i) => !isChecked(st, x.room, i)));
        const op = openRooms[g.room] ?? (gi === (firstOpen === -1 ? 0 : firstOpen));
        return (
          <section key={g.room} className="room">
            <button type="button" className="room-head" aria-expanded={op} onClick={() => setOpenRooms({ ...openRooms, [g.room]: !op })}>
              <Icon name={roomIcon(g.room)} size={22} />
              <b className="grow">{g.room}</b>
              <span className={complete ? "pill validee" : "pill neutral"}>{dn}/{g.items.length}</span>
              <Icon name="down" size={18} className="chev" />
            </button>
            {op && <div className="room-body">{g.items.map((i) => {
              const on = isChecked(st, g.room, i);
              return <label key={i} className={`check${on ? " done" : ""}`}><input type="checkbox" checked={on} disabled={locked} onChange={(e) => toggle(g.room, i, e.target.checked)} /><span>{i}</span></label>;
            })}</div>}
          </section>
        );
      }) : <div className="card flat"><span className="t-sub">{special ? "Pas de checklist pour cette mission : suis les consignes, puis valide." : "Pas de checklist pour ce logement."}</span></div>}

      {locked ? (
        <div className="notice" style={{ marginTop: 16, background: "var(--ok-soft)", color: "var(--ok)" }}><Icon name="check" /><b>{special ? "Mission" : "Ménage"} {m.status === "validee" ? "validé" : "terminé"}</b></div>
      ) : m.status !== "annulee" && (
        <>
          <Field label="Un mot pour le gestionnaire (facultatif)">
            <textarea value={comment ?? m.comment} onChange={(e) => setComment(e.target.value)} placeholder="Tout s'est bien passé, clé laissée dans la boîte…" />
          </Field>
          <Button variant={pr.d === pr.n ? "primary" : "soft"} size="lg" block icon="send" style={{ marginTop: 14 }} onClick={finish}>{special ? "Valider la mission" : "Valider le ménage"}</Button>
        </>
      )}
    </div>
  );
}

export function roomIcon(r: string): IconName {
  const s = r.toLowerCase();
  return s.includes("cuisine") ? "chef" : s.includes("bain") || s.includes("wc") ? "bath" : s.includes("chambre") ? "bed" : s.includes("salon") || s.includes("séjour") ? "sofa" : s.includes("partir") ? "lock" : "home";
}

// ------------------------------------------------------------ photos

export function PhotosView({ id, kind: kind0 }: { id: string; kind: "avant" | "apres" }) {
  const { api, invalidate } = useApp();
  const nav = useNav();
  const toast = useToast();
  const { data: m, mutate } = useMission(id);
  const [kind, setKind] = useState(kind0);
  const [busy, setBusy] = useState(0);
  if (!m) return <div className="page"><TopBar title="Photos" back /><Loading /></div>;
  const locked = closed(m) || m.status === "annulee", rooms = roomsOf(m);
  const ph = m.photos.filter((x) => x.kind === kind);

  const add = async (room: string | null) => {
    const files = await pickFiles(true);
    if (!files.length) return;
    setBusy(files.length);
    let cur = m, n = 0;
    for (const f of files) {
      try { const data = await compressImage(f); cur = (await api.call("photo_add", { id, kind, data, room })).mission; mutate(cur); n++; }
      catch (e) { toast((e as Error).message, true); }
      setBusy((b) => b - 1);
    }
    if (n) { toast(n > 1 ? `${n} photos ajoutées` : "Photo ajoutée"); invalidate(); }
  };
  const del = async (pid: string) => {
    if (!confirm("Supprimer cette photo ?")) return;
    try { mutate((await api.call("photo_delete", { mission_id: id, id: pid })).mission); } catch (e) { toast((e as Error).message, true); }
  };

  return (
    <div className="page">
      <TopBar title="Photos" back />
      <p className="t-sub" style={{ margin: "-8px 0 14px" }}>{m.property?.name}</p>
      <Segmented label="Moment" value={kind} onChange={setKind} options={[["avant", "Avant le ménage"], ["apres", "Après le ménage"]]} />
      {busy > 0 && <div className="notice" style={{ marginTop: 12 }}><span className="spinner" />Envoi de {busy} photo{busy > 1 ? "s" : ""}…</div>}
      <div className="rooms">
        {rooms.map((r) => {
          const rp = ph.filter((x) => x.room === r), last = rp[rp.length - 1];
          return (
            <button key={r} type="button" className={`room-shot${last ? "" : " empty"}`} disabled={locked && !last}
              onClick={() => (locked ? last && window.open(last.url, "_blank") : add(r))} style={last ? { backgroundImage: `url("${last.url}")` } : undefined}>
              {!locked && <span className="cam"><Icon name="cam" /></span>}
              {rp.length > 1 && <span className="count">{rp.length}</span>}
              <span className="room-label">{r}</span>
            </button>
          );
        })}
      </div>
      {ph.length > 0 && <><h2 className="section-title">Toutes les photos {kind === "avant" ? "avant" : "après"} · {ph.length}</h2><PhotoGrid photos={ph} onDelete={locked ? undefined : del} /></>}
      {!locked && <Button variant="soft" block icon="cam" style={{ marginTop: 16 }} onClick={() => add(null)}>Ajouter d'autres photos</Button>}
      {!locked && kind === "avant" && <Button block style={{ marginTop: 10 }} onClick={() => nav.replace({ type: "checklist", id })}>Passer à la checklist</Button>}
      {!locked && kind === "apres" && ph.length > 0 && <Button variant="primary" block style={{ marginTop: 10 }} onClick={() => nav.replace({ type: "checklist", id })}>Aller valider</Button>}
      {locked && !ph.length && <Empty title="Aucune photo">Aucune photo {kind === "avant" ? "avant" : "après"} pour cette mission.</Empty>}
    </div>
  );
}

