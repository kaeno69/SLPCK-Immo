// Planning (Jour, Semaine) sur grand écran : fiche du ménage sélectionné,
// avec la réservation suivante et ses Upsells validés.
import { Button, Icon, IconButton } from "@laeti/ui";
import { euros, hm, missionTitle, type Mission, type Stay } from "@laeti/core";

const fr = (d: string, long = false) => new Date(d + "T12:00:00").toLocaleDateString("fr-FR", long ? { weekday: "short", day: "numeric", month: "short" } : { weekday: "short", day: "numeric" });
const channel = (s?: string | null) => (s === "airbnb" ? "Airbnb" : s === "booking" ? "Booking" : null);

export function MissionPeek({ m, stays, color, onOpen, onClose }: { m: Mission; stays: Stay[]; color: string; onOpen: () => void; onClose: () => void }) {
  const ups = m.upsells ?? [];
  const next = m.next_checkin ? stays.find((s) => s.property_id === m.property_id && s.start === m.next_checkin) : undefined;
  const guest = next?.guest_name ?? ups[0]?.guest_name ?? null;
  const arrival = next?.start ?? ups[0]?.arrival ?? m.next_checkin ?? null;
  const departure = next?.end ?? ups[0]?.departure ?? null;
  const src = channel(next?.source ?? m.channel);
  const photo = m.property?.photo_url;
  return (
    <aside className="peek" aria-label="Détail du ménage">
      <div className="peek-hero" style={{ ["--tint" as string]: color }}>
        {photo && <img src={photo} alt="" />}
        <span className="phototag-shade" />
        <IconButton icon="x" label="Fermer" onClick={onClose} />
        <span className="peek-hero-text">
          <small>Ménage {fr(m.date, true)}{m.start_time ? ` · ${hm(m.start_time)}${m.end_time ? `–${hm(m.end_time)}` : ""}` : ""} · {m.cleaner?.name ?? "Sans agent"}</small>
          <b>{missionTitle(m)}</b>
        </span>
      </div>
      <div className="peek-body">
        <div className="t-sub">Réservation suivante</div>
        {arrival ? (
          <div className="row gap-s">
            <span className="peek-avatar">{(guest ?? src ?? "R")[0].toUpperCase()}</span>
            <span style={{ minWidth: 0 }}>
              <b style={{ fontSize: 16 }}>{guest ?? (src ? `Voyageur ${src}` : "Voyageur")}</b>
              <span className="t-sub" style={{ display: "block", fontSize: 13.5 }}>{fr(arrival, true)}{departure ? ` → ${fr(departure, true)}` : ""}{src ? ` · ${src}` : ""}</span>
            </span>
          </div>
        ) : <span className="t-muted">Aucune arrivée prévue après ce ménage.</span>}

        {ups.length ? (
          <div className="peek-ups">
            <div className="peek-ups-head"><Icon name="gift" size={16} />Upsells validés · {ups.length}</div>
            {ups.map((u, i) => (
              <div key={u.order_id + u.item_id + i} className="peek-up">
                <span className="peek-up-when"><b>{u.time ? hm(u.time) : "—"}</b><small>{fr(u.date || m.date)}</small></span>
                <span className="grow" style={{ minWidth: 0 }}>
                  <b>{u.name}{u.qty > 1 ? ` × ${u.qty}` : ""}</b>
                  {u.instructions && <small>{u.instructions}</small>}
                </span>
                {u.total_cents != null && <span className="peek-up-price">{euros(u.total_cents)}</span>}
              </div>
            ))}
          </div>
        ) : <div className="peek-none"><Icon name="gift" size={16} />Aucun Upsell pour ce séjour.</div>}

        <Button variant="primary" onClick={onOpen}>Ouvrir le ménage</Button>
        {!!ups.length && <span className="t-muted" style={{ fontSize: 12.5 }}>L'agent voit ces Upsells dans la fiche du ménage.</span>}
      </div>
    </aside>
  );
}
