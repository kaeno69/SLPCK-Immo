// Prestations Upsell vendues au voyageur, affichées sur la mission de l'agent.
import React from "react";
import { Icon } from "@laeti/ui";
import { euros, fshort, type Mission, type UpsellEntry } from "@laeti/core";
import { upsellIcon } from "./public/Shop";

const when = (u: UpsellEntry) => {
  const h = u.time ? u.time.replace(":", " h ") : "";
  if (u.timing === "arrivee") return h ? `Voyageur attendu à ${h} le ${fshort(u.arrival)} : tout doit être prêt avant` : `Prêt pour l'arrivée du ${fshort(u.arrival)}`;
  if (u.timing === "depart") return h ? `Départ du voyageur à ${h} : ne pas entrer avant` : `Le jour du départ, ${fshort(u.departure)}`;
  return `Le ${fshort(u.date)}${h ? ` à ${h}` : ""}, pendant le séjour`;
};

export function UpsellTasks({ m }: { m: Mission }) {
  if (!m.upsells?.length) return null;
  return (
    <section className="card up-tasks" style={{ marginTop: 16 }}>
      <div className="row gap-s"><span className="up-badge"><Icon name="gift" size={14} />Upsells</span><h3 className="t-h grow">Commandés par le voyageur</h3></div>
      {m.upsells.map((u, k) => (
        <div key={u.order_id + u.item_id + k} className="up-task">
          <span className="shop-item-ic"><Icon name={upsellIcon(u.icon)} size={22} /></span>
          <div className="grow">
            <div className="row gap-s"><b className="grow" style={{ fontSize: 17 }}>{u.name}{u.qty > 1 ? ` × ${u.qty}` : ""}</b>{u.total_cents != null && <b className="t-num up-paid">{euros(u.total_cents)}</b>}</div>
            {u.time && <div className="up-time">{u.timing === "depart" ? "Heure de départ" : u.timing === "arrivee" ? "Heure d'arrivée" : "Heure"} choisie par le voyageur : <b>{u.time.replace(":", " h ")}</b></div>}
            <div className="up-task-when"><Icon name="clock" size={15} />{when(u)}</div>
            {u.instructions && <div className="up-instr pre"><Icon name="note" size={15} />{u.instructions}</div>}
            {u.guest_note && <div className="t-sub" style={{ marginTop: 8 }}>Message du voyageur ({u.guest_name}) : « {u.guest_note} »</div>}
          </div>
        </div>
      ))}
    </section>
  );
}
