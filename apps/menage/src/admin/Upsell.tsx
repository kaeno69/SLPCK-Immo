// Upsell (gestionnaire) : commandes des voyageurs, catalogue des prestations,
// liens publics par logement et coordonnées bancaires pour le virement.
import React, { useMemo, useState } from "react";
import { Button, Empty, Field, Icon, Loading, Segmented, useToast } from "@laeti/ui";
import { euros, fdatetime, fshort, parseEuros, plural, type UpsellItem, type UpsellOrder, type UpsellOverview, type UpsellPlacement, type UpsellTiming } from "@laeti/core";
import { useApp, useData, useNav } from "../app";
import { TopBar, copy } from "../shared";
import { upsellIcon } from "../public/Shop";

export const useUpsell = () => useData<UpsellOverview>("upsell", (api) => api.call("upsell_overview"));
const WHEN: Record<UpsellTiming, string> = { arrivee: "À l'arrivée", depart: "Au départ", sejour: "Pendant le séjour" };
export const STATUS: Record<UpsellOrder["status"], string> = { en_attente: "En attente de paiement", signale: "Paiement signalé", planifiee: "Validé", refusee: "Refusé", annulee: "Annulé" };
const STATUS_CLS: Record<UpsellOrder["status"], string> = { en_attente: "neutral", signale: "nouveau", planifiee: "validee", refusee: "annulee", annulee: "annulee" };
const STEPS: [string, string][] = [["en_attente", "En attente de paiement"], ["signale", "Paiement signalé"], ["planifiee", "Validé"]];
export const CATEGORIES = ["Arrivée et départ", "Confort", "Gourmandises", "Services"];
const ICON_CHOICES = ["sparkle", "gift", "clock", "bed", "baby", "cup", "wine", "car", "key", "chef", "bag", "flower"];
/** Lien permanent du logement, ou lien personnel d'une réservation (dates fixées, rattachement garanti) */
export const shopUrl = (publicId: string, reservationId?: string) =>
  `${location.origin}${location.pathname}?boutique=${publicId}${reservationId ? `&resa=${reservationId}` : ""}`;
const hh = (t: string | null) => (t ? t.replace(":", " h ") : "");

function Analysis({ o }: { o: UpsellOrder }) {
  const r = o.reservation;
  if (!r) return <span className="up-match none"><Icon name="alert" size={15} />Réservation introuvable (annulée ou modifiée)</span>;
  if (r.match === "exacte") return <span className="up-match ok"><Icon name="check" size={15} />Rattachée à la réservation {fshort(r.start!)} → {fshort(r.end!)}</span>;
  return <span className="up-match near"><Icon name="cal" size={15} />Réservation proche{r.start ? ` : ${fshort(r.start)} → ${fshort(r.end)}` : ""}</span>;
}

type UpsellTab = "orders" | "catalog" | "links";
let lastTab: UpsellTab = "orders";

export function Upsell() {
  const nav = useNav();
  const { data, error } = useUpsell();
  // La rubrique choisie est gardée quand on revient d'une fiche (ex. après avoir créé une prestation)
  const [tab, setTabState] = useState<UpsellTab>(lastTab);
  const setTab = (t: UpsellTab) => { lastTab = t; setTabState(t); };
  return (
    <div className="page wide upsell">
      <TopBar title="Upsell" right={tab === "catalog" ? <Button variant="primary" icon="plus" onClick={() => nav.push({ type: "upsellItem" })}>Prestation</Button> : undefined} />
      <div style={{ marginBottom: 18 }}>
        <Segmented label="Rubrique" value={tab} onChange={setTab} options={[["orders", "Commandes"], ["catalog", "Catalogue"], ["links", "Liens et virement"]]} />
      </div>
      {error && !data ? <Empty title="Upsell indisponible">{error}</Empty> : !data ? <Loading /> :
        tab === "orders" ? <Orders d={data} /> : tab === "catalog" ? <Catalog d={data} /> : <Links d={data} />}
    </div>
  );
}

// ------------------------------------------------------------ commandes

function Orders({ d }: { d: UpsellOverview }) {
  const nav = useNav();
  const [f, setF] = useState<"signale" | "en_attente" | "planifiee" | "refusee" | "all">("signale");
  const month = d.today.slice(0, 7);
  const waiting = d.orders.filter((o) => o.status === "signale");
  const unpaid = d.orders.filter((o) => o.status === "en_attente");
  const cashed = d.orders.filter((o) => o.status === "planifiee" && (o.paid_at ?? "").slice(0, 7) === month);
  const list = f === "all" ? d.orders : d.orders.filter((o) => o.status === f || (f === "refusee" && o.status === "annulee"));
  return (
    <>
      <section className="recap-kpis compta-kpis">
        <div className="recap-kpi hero"><b>{euros(waiting.reduce((s, o) => s + o.total_cents, 0))}</b><span>{plural(waiting.length, "paiement signalé", "paiements signalés")} à valider</span></div>
        <div className="recap-kpi"><b>{euros(cashed.reduce((s, o) => s + o.total_cents, 0))}</b><span>encaissés ce mois</span></div>
        <div className="recap-kpi"><b>{cashed.reduce((s, o) => s + o.items.reduce((n, i) => n + i.qty, 0), 0)}</b><span>options vendues ce mois</span></div>
      </section>
      <div style={{ margin: "4px 0 14px" }}>
        <Segmented label="Filtrer" value={f} onChange={setF} options={[["signale", `À valider${waiting.length ? ` (${waiting.length})` : ""}`], ["en_attente", `Attente paiement${unpaid.length ? ` (${unpaid.length})` : ""}`], ["planifiee", "Validées"], ["refusee", "Refusées"], ["all", "Toutes"]]} />
      </div>
      {list.length ? (
        <div className="up-orders">
          {list.map((o) => (
            <button key={o.id} type="button" className="up-order" onClick={() => nav.push({ type: "upsellOrder", id: o.id })}>
              <div className="row gap-s wrap">
                <b className="grow up-order-name">{o.guest_name}</b>
                <span className={`pill ${STATUS_CLS[o.status]}`}>{STATUS[o.status]}</span>
              </div>
              <div className="t-sub">{o.property?.name} · {fshort(o.arrival)} → {fshort(o.departure)}</div>
              <div className="up-order-items">
                {o.items.map((i, k) => <span key={k} className="up-chip"><Icon name={upsellIcon(i.icon)} size={15} />{i.name}{i.qty > 1 ? ` ×${i.qty}` : ""}</span>)}
              </div>
              <div className="row gap-s wrap" style={{ marginTop: 10 }}>
                <span className="up-ref">{o.reference}</span>
                {o.status !== "annulee" && o.status !== "refusee" && <Analysis o={o} />}
                <b className="t-num up-total">{euros(o.total_cents)}</b>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className="card flat"><span className="t-sub">{f === "signale" ? "Aucun paiement à valider. Quand un voyageur clique sur « J'ai effectué mon virement », sa demande arrive ici avec une notification." : f === "en_attente" ? "Aucune commande en attente de paiement." : "Aucune commande ici pour l'instant."}</span></div>
      )}
    </>
  );
}

export function UpsellOrderView({ id }: { id: string }) {
  const { data } = useUpsell();
  const o = data?.orders.find((x) => x.id === id);
  if (!data) return <div className="page"><TopBar title="Commande" back /><Loading /></div>;
  if (!o) return <div className="page"><TopBar title="Commande" back /><Empty title="Commande introuvable">Elle a peut-être été supprimée.</Empty></div>;
  return <OrderBody o={o} d={data} />;
}

function OrderBody({ o, d }: { o: UpsellOrder; d: UpsellOverview }) {
  const { api, invalidate } = useApp();
  const nav = useNav();
  const toast = useToast();
  const [placed, setPlaced] = useState<UpsellPlacement[] | null>(null);
  const prop = d.properties.find((p) => p.id === o.property_id);
  const link = prop ? `${shopUrl(prop.public_id)}&ref=${o.reference}` : "";
  const message = `Bonjour ${o.guest_name.split(" ")[0]}, merci pour votre commande ${o.reference} (${o.items.map((i) => i.name + (i.qty > 1 ? ` ×${i.qty}` : "")).join(", ")}). `
    + `Pour la confirmer, merci de faire un virement de ${euros(o.total_cents)} à ${d.bank.holder}, IBAN ${d.bank.iban}${d.bank.bic ? `, BIC ${d.bank.bic}` : ""}, `
    + `en indiquant le motif ${o.reference}. Une fois le virement fait, cliquez sur « J'ai effectué mon virement » ici : ${link}`;
  const [refusing, setRefusing] = useState(false);
  const [reason, setReason] = useState("");
  const confirm_ = async () => {
    if (o.status !== "planifiee" && !confirm(`As-tu bien reçu le virement de ${euros(o.total_cents)} (motif ${o.reference}) sur ton compte ?\n\nLes Upsells seront ajoutés à la réservation et visibles par l'agent.`)) return;
    const r = await api.call<{ placements: UpsellPlacement[] }>("upsell_order_confirm", { id: o.id });
    setPlaced(r.placements); invalidate(); toast(o.status === "planifiee" ? "Commande replacée sur le planning" : "Paiement validé : Upsells ajoutés à la réservation");
  };
  const step = o.status === "planifiee" ? 2 : o.status === "signale" ? 1 : 0;
  const canPrice = o.status === "en_attente" || o.status === "signale" || o.status === "planifiee";
  const [pricing, setPricing] = useState<string[] | null>(null);
  const priced = pricing?.map((v) => parseEuros(v));
  const newTotal = priced && priced.every((v) => v != null && v >= 0) ? (priced as number[]).reduce((s, v) => s + v, 0) : null;
  const savePrices = async () => {
    if (newTotal == null) return;
    await api.call("upsell_order_prices", { id: o.id, prices: priced });
    invalidate(); setPricing(null);
    toast(o.status === "en_attente" ? `Nouveau montant : ${euros(newTotal)}. Le voyageur le voit sur sa page de paiement.` : `Prix mis à jour : ${euros(newTotal)}`);
  };
  return (
    <div className="page">
      <TopBar title={o.guest_name} back />
      <section className="card">
        <div className="row gap-s wrap">
          <span className="up-ref big">{o.reference}</span>
          <span className={`pill ${STATUS_CLS[o.status]}`}>{STATUS[o.status]}</span>
        </div>
        <div className="up-total-big t-num">{euros(o.total_cents)}</div>
        <div className="t-muted">Commandée le {fdatetime(o.created_at)}{o.signaled_at ? ` · virement signalé le ${fdatetime(o.signaled_at)}` : ""}</div>
        {o.decided_at && <div className="t-muted">{o.status === "planifiee" ? "Validé" : o.status === "refusee" ? "Refusé" : "Décidé"} le {fdatetime(o.decided_at)}{o.decided_by ? ` par ${o.decided_by}` : ""}</div>}
        {o.status === "refusee" && o.refuse_reason && <div className="up-note pre" style={{ marginTop: 8 }}>Motif du refus : {o.refuse_reason}</div>}
        {o.status !== "refusee" && o.status !== "annulee" && (
          <ol className="pay-steps" aria-label="Étapes" style={{ margin: "16px 0 0" }}>
            {STEPS.map(([k, label], i) => <li key={k} className={i < step ? "done" : i === step ? "on" : ""}><span>{i < step ? "✓" : i + 1}</span>{label}</li>)}
          </ol>
        )}
      </section>
      {o.status === "signale" && (
        <div className="notice warn"><Icon name="bank" /><span>Le voyageur indique avoir fait le virement. Vérifie sur ton compte bancaire qu'un virement de <b>{euros(o.total_cents)}</b> avec le motif <b>{o.reference}</b> est bien arrivé, puis valide ou refuse.</span></div>
      )}
      {o.status === "en_attente" && (
        <div className="notice"><Icon name="clock" /><span>Le voyageur n'a pas encore signalé son virement. Tu peux quand même valider si tu as reçu le paiement.</span></div>
      )}

      <section className="card">
        <h3 className="t-h">Réservation</h3>
        <div className="row gap-s wrap" style={{ margin: "10px 0 6px" }}><b>{o.property?.name}</b></div>
        <div className="t-sub">Séjour indiqué : du {fshort(o.arrival)} au {fshort(o.departure)}</div>
        <div style={{ marginTop: 10 }}><Analysis o={o} /></div>
        <p className="t-muted" style={{ margin: "10px 0 0" }}>
          {!o.reservation ? "La réservation à laquelle cette demande était rattachée n'est plus dans le calendrier du logement (séjour annulé ou modifié). La demande ne peut pas être validée : contacte le voyageur, puis refuse-la."
            : o.reservation.match === "exacte" ? "La demande a été vérifiée et rattachée à cette réservation, synchronisée depuis le calendrier du logement (Airbnb, Booking…)."
            : "Les dates de la réservation ont changé depuis la demande : vérifie avec le voyageur avant de valider."}
        </p>
      </section>

      <section className="card">
        <div className="row gap-s" style={{ marginBottom: 8 }}>
          <h3 className="t-h grow">Prestations</h3>
          {canPrice && !pricing && <Button size="sm" icon="edit" onClick={() => setPricing(o.items.map((i) => (i.total_cents / 100).toFixed(2).replace(".", ",")))}>Modifier le prix</Button>}
        </div>
        {pricing && (
          <p className="t-muted" style={{ margin: "0 0 6px" }}>
            {o.status === "en_attente" ? "Le voyageur verra le nouveau montant sur sa page de paiement, avant de faire son virement."
              : o.status === "signale" ? "Le voyageur a déjà signalé son virement : vérifie le montant reçu sur ton compte."
              : "La commande est déjà validée : le nouveau prix est aussi mis à jour dans la fiche du ménage."}
          </p>
        )}
        {o.items.map((i, k) => (
          <div key={k} className="up-line">
            <span className="shop-item-ic sm"><Icon name={upsellIcon(i.icon)} size={18} /></span>
            <div className="grow">
              <div className="row gap-s">
                <b className="grow">{i.name}{i.qty > 1 ? ` × ${i.qty}` : ""}</b>
                {pricing ? (
                  <span className="price-edit">
                    <input inputMode="decimal" aria-label={`Prix de ${i.name}`} value={pricing[k]} className={priced?.[k] == null ? "invalid" : ""}
                      onChange={(e) => setPricing(pricing.map((v, j) => (j === k ? e.target.value : v)))} onFocus={(e) => e.target.select()} />€
                  </span>
                ) : (
                  <span className="t-num" style={{ textAlign: "right" }}>
                    {i.original_cents != null && <s className="t-muted" style={{ display: "block", fontSize: 13 }}>{euros(i.original_cents)}</s>}
                    <b>{euros(i.total_cents)}</b>
                  </span>
                )}
              </div>
              {pricing && i.original_cents != null && <div className="t-muted" style={{ fontSize: 13 }}>Prix demandé au départ : {euros(i.original_cents)}</div>}
              <div className="t-sub">{WHEN[i.timing]} · {fshort(i.date)}{i.time ? ` à ${hh(i.time)}` : ""}</div>
              {i.instructions && <div className="up-instr pre"><Icon name="note" size={15} />{i.instructions}</div>}
            </div>
          </div>
        ))}
        {pricing && (
          <>
            <div className="row gap-s price-total"><span className="grow">Nouveau total</span><b className="t-num">{newTotal == null ? "—" : euros(newTotal)}</b></div>
            {newTotal == null && <div className="t-muted" style={{ fontSize: 13, color: "var(--danger)" }}>Écris un prix valide, par exemple 25 ou 25,50.</div>}
            <div className="row gap-s" style={{ marginTop: 12 }}>
              <Button variant="primary" icon="check" disabled={newTotal == null} onClick={savePrices}>Enregistrer les prix</Button>
              <Button variant="ghost" onClick={() => setPricing(null)}>Annuler</Button>
            </div>
          </>
        )}
      </section>

      <section className="card">
        <h3 className="t-h" style={{ marginBottom: 8 }}>Voyageur</h3>
        <div className="stack" style={{ gap: 6 }}>
          <b>{o.guest_name}</b>
          {o.guest_email && <a href={`mailto:${o.guest_email}`}>{o.guest_email}</a>}
          {o.guest_phone && <a href={`tel:${o.guest_phone.replace(/\s/g, "")}`}>{o.guest_phone}</a>}
          {o.guest_note && <div className="up-note pre">« {o.guest_note} »</div>}
        </div>
      </section>

      {placed && (
        <section className="card up-placed">
          <h3 className="t-h">Ajouté au planning</h3>
          {placed.map((p) => (
            <button key={p.mission_id} type="button" className="list-item" onClick={() => nav.push({ type: "mission", id: p.mission_id })}>
              <Icon name="cal" />
              <span className="grow"><b>{fshort(p.date)} · {p.created ? "nouvelle mission" : "ménage existant"}</b>
                <span className="t-muted" style={{ display: "block" }}>{p.items.join(", ")}{p.moved ? ` · début décalé ${p.moved}` : ""}{p.cleaner_id ? "" : " · aucun agent attribué"}</span></span>
              <Icon name="chevron" size={18} />
            </button>
          ))}
        </section>
      )}

      {!placed && o.status === "planifiee" && o.mission_ids.length > 0 && (
        <section className="card">
          <h3 className="t-h" style={{ marginBottom: 6 }}>Sur le planning</h3>
          {o.mission_ids.map((mid, k) => (
            <button key={mid} type="button" className="list-item" onClick={() => nav.push({ type: "mission", id: mid })}>
              <Icon name="cal" /><b className="grow">Mission {k + 1}</b><Icon name="chevron" size={18} />
            </button>
          ))}
        </section>
      )}

      <div className="stack" style={{ marginTop: 14 }}>
        {(o.status === "en_attente" || o.status === "signale") && !refusing && (
          <>
            <Button variant="primary" size="lg" block icon="check" disabled={!o.reservation} onClick={confirm_}>Valider le paiement et l'Upsell</Button>
            <Button variant="danger" block onClick={() => setRefusing(true)}>Refuser</Button>
          </>
        )}
        {refusing && (
          <section className="card">
            <h3 className="t-h">Refuser la demande</h3>
            <p className="t-muted" style={{ margin: "4px 0 10px" }}>L'Upsell ne sera pas activé : rien n'apparaît chez les agents. Le voyageur voit « Paiement non validé » sur sa page.</p>
            <Field label="Message pour le voyageur (facultatif)"><textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex. : virement non reçu, contactez-nous au 06…" /></Field>
            <div className="row gap-s" style={{ marginTop: 12 }}>
              <Button variant="danger fill" onClick={async () => {
                await api.call("upsell_order_refuse", { id: o.id, reason: reason.trim() }); invalidate(); toast("Demande refusée"); setRefusing(false);
              }}>Confirmer le refus</Button>
              <Button variant="ghost" onClick={() => setRefusing(false)}>Retour</Button>
            </div>
          </section>
        )}
        {o.status === "planifiee" && <Button block icon="sync" onClick={confirm_}>Replacer sur le planning</Button>}
        {o.status === "en_attente" && <Button block icon="message" onClick={() => copy(message, toast, "Message copié")}>Copier le message de paiement</Button>}
        {o.status === "planifiee" && <Button variant="danger" block onClick={async () => {
          if (!confirm(`Annuler l'Upsell ${o.reference} ? Les prestations sont retirées de la réservation et l'agent est prévenu.`)) return;
          await api.call("upsell_order_cancel", { id: o.id }); invalidate(); toast("Upsell annulé");
        }}>Annuler l'Upsell</Button>}
        {(o.status === "annulee" || o.status === "refusee") && <Button variant="danger" block onClick={async () => {
          if (!confirm("Supprimer définitivement cette commande ?")) return;
          await api.call("upsell_order_delete", { id: o.id }); invalidate(); toast("Commande supprimée"); nav.back();
        }}>Supprimer la commande</Button>}
      </div>
    </div>
  );
}

// ------------------------------------------------------------ catalogue

function Catalog({ d }: { d: UpsellOverview }) {
  const nav = useNav();
  if (!d.items.length) return <Empty title="Aucune prestation" action={<Button variant="primary" onClick={() => nav.push({ type: "upsellItem" })}>Créer une prestation</Button>}>Crée les options que tes voyageurs pourront commander : arrivée anticipée, pack de bienvenue, lit bébé…</Empty>;
  const groups = new Map<string, UpsellItem[]>();
  for (const i of d.items) groups.set(i.category || "Autres options", [...(groups.get(i.category || "Autres options") ?? []), i]);
  return (
    <div className="stack" style={{ gap: 20 }}>
    {[...groups.entries()].map(([cat, list]) => (
    <section key={cat}>
    <h2 className="recap-h2" style={{ marginBottom: 10 }}>{cat}</h2>
    <div className="list">
      {list.map((i) => (
        <button key={i.id} type="button" className="list-item" style={i.active ? undefined : { opacity: .55 }} onClick={() => nav.push({ type: "upsellItem", id: i.id })}>
          <span className="shop-item-ic"><Icon name={upsellIcon(i.icon)} size={22} /></span>
          <span className="grow">
            <b>{i.name}</b>
            <span className="t-muted" style={{ display: "block" }}>{WHEN[i.timing]}{i.time_slots?.length ? ` · ${i.time_slots.length} horaires, de ${euros(Math.min(...i.time_slots.map((x) => x.price_cents)))} à ${euros(Math.max(...i.time_slots.map((x) => x.price_cents)))}` : i.ask_time ? " · heure au choix" : ""}{i.min_nights ? ` · ${i.min_nights} nuits min.` : ""}{i.check_turnover ? " · si le logement est libre" : ""}{i.max_qty > 1 ? ` · jusqu'à ${i.max_qty}` : ""} · {i.property_ids.length ? plural(i.property_ids.length, "logement") : "tous les logements"}{i.active ? "" : " · masquée"}</span>
          </span>
          <b className="t-num">{i.time_slots?.length ? <><small className="t-muted">dès </small>{euros(i.price_cents)}</> : euros(i.price_cents)}</b>
          <Icon name="chevron" size={18} />
        </button>
      ))}
    </div>
    </section>
    ))}
    </div>
  );
}

export function UpsellItemForm({ id }: { id?: string }) {
  const { data } = useUpsell();
  if (!data) return <div className="page"><TopBar title="Prestation" back /><Loading /></div>;
  return <ItemFormBody key={id ?? "new"} d={data} it={data.items.find((x) => x.id === id)} />;
}

function ItemFormBody({ d, it }: { d: UpsellOverview; it?: UpsellItem }) {
  const { api, invalidate } = useApp();
  const nav = useNav();
  const toast = useToast();
  const [f, setF] = useState({
    name: it?.name ?? "", price: it ? (it.price_cents / 100).toFixed(2).replace(".", ",") : "", icon: it?.icon ?? "gift",
    timing: (it?.timing ?? "arrivee") as UpsellTiming, ask_time: it?.ask_time ?? false, max_qty: String(it?.max_qty ?? 1),
    description: it?.description ?? "", instructions: it?.agent_instructions ?? "", props: it?.property_ids ?? [], active: it?.active ?? true,
    category: it?.category ?? CATEGORIES[0], min_nights: String(it?.min_nights ?? 0), lead_days: String(it?.lead_days ?? 1),
    date_from: it?.date_from ?? "", date_to: it?.date_to ?? "", check_turnover: it?.check_turnover ?? false,
  });
  // Prix selon l'heure choisie (ex. arrivée anticipée : 12 h = 40 €, 13 h = 30 €…)
  const money = (c: number) => (c / 100).toFixed(2).replace(".", ",");
  // « Le voyageur choisit une heure » : chaque horaire proposé a son prix, et tous apparaissent sur le lien voyageur
  const [bySlot, setBySlot] = useState(!!it?.time_slots?.length || !!it?.ask_time);
  const [slots, setSlots] = useState<{ time: string; price: string }[]>(
    it?.time_slots?.length ? it.time_slots.map((x) => ({ time: x.time, price: money(x.price_cents) }))
      : it?.ask_time && it.price_cents
        ? ["12:00", "13:00", "14:00", "15:00"].map((time) => ({ time, price: money(it.price_cents) }))
        : [{ time: "12:00", price: "40,00" }, { time: "13:00", price: "30,00" }, { time: "14:00", price: "20,00" }, { time: "15:00", price: "10,00" }]);
  const setSlot = (i: number, k: "time" | "price", v: string) => setSlots(slots.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const cats = [...new Set([...CATEGORIES, ...d.items.map((i) => i.category).filter(Boolean)])];
  const all = !f.props.length;
  return (
    <div className="page">
      <TopBar title={it ? it.name : "Nouvelle prestation"} back />
      <section className="card">
        <Field label="Nom"><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Ex. : Arrivée anticipée" /></Field>
        <div className="field"><span>Catégorie</span>
          <div className="pick-row">
            {cats.map((c) => <button key={c} type="button" className="pick-opt" aria-pressed={f.category === c} onClick={() => setF({ ...f, category: c })}>{c}</button>)}
          </div>
          <input style={{ marginTop: 8 }} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} placeholder="Ou écris une autre catégorie" aria-label="Catégorie" />
          <small>Sur la page du voyageur, les options sont regroupées par catégorie.</small>
        </div>
        <div className="grid-2">
          <Field label="Prix" hint={bySlot ? "Remplacé par le prix de chaque horaire ci-dessous." : undefined}><span className="euro-input"><input inputMode="decimal" disabled={bySlot} value={bySlot ? "" : f.price} onChange={(e) => setF({ ...f, price: e.target.value })} placeholder={bySlot ? "selon l'heure" : "25"} aria-label="Prix en euros" /><span>€</span></span></Field>
          <Field label="Quantité maximum" hint="1 pour une option simple, 7 pour « par nuit »…"><input type="number" min={1} max={20} value={f.max_qty} onChange={(e) => setF({ ...f, max_qty: e.target.value })} /></Field>
        </div>
        <div className="field"><span>Icône</span>
          <div className="up-icons" role="radiogroup" aria-label="Icône">
            {ICON_CHOICES.map((ic) => <button key={ic} type="button" role="radio" aria-checked={f.icon === ic} aria-label={ic} className="up-icon" onClick={() => setF({ ...f, icon: ic })}><Icon name={upsellIcon(ic)} size={22} /></button>)}
          </div>
        </div>
        <div className="field"><span>Quand</span>
          <Segmented label="Quand" value={f.timing} onChange={(v) => setF({ ...f, timing: v })} options={[["arrivee", "À l'arrivée"], ["depart", "Au départ"], ["sejour", "Pendant le séjour"]]} />
          <small>{f.timing === "arrivee" ? "Ajoutée au ménage qui précède l'arrivée du voyageur." : f.timing === "depart" ? "Ajoutée au ménage du jour du départ (un départ tardif décale son heure de début)." : "Le voyageur choisit le jour : une mission dédiée est créée ce jour-là."}</small>
        </div>
        <label className="check"><input type="checkbox" checked={bySlot} onChange={(e) => setBySlot(e.target.checked)} /><span>Le voyageur choisit une heure</span></label>
        {bySlot && (
          <div className="slot-editor">
            <b>Horaires proposés et prix</b>
            <small className="t-muted">Tous ces horaires apparaissent sur le lien voyageur, chacun avec son prix. Le prix de l'horaire choisi s'applique automatiquement : le voyageur ne saisit jamais de montant.</small>
            {slots.map((x, i) => (
              <div key={i} className="slot-row">
                <input type="time" value={x.time} onChange={(e) => setSlot(i, "time", e.target.value)} aria-label={`Heure ${i + 1}`} />
                <span className="euro-input"><input inputMode="decimal" value={x.price} onChange={(e) => setSlot(i, "price", e.target.value)} aria-label={`Prix de l'horaire ${i + 1} en euros`} /><span>€</span></span>
                <button type="button" className="icon-btn plain" aria-label={`Retirer l'horaire ${i + 1}`} onClick={() => setSlots(slots.filter((_, j) => j !== i))}><Icon name="trash" size={18} /></button>
              </div>
            ))}
            <Button size="sm" icon="plus" onClick={() => setSlots([...slots, { time: "", price: "" }])}>Ajouter un horaire</Button>
          </div>
        )}
      </section>
      <section className="card">
        <h3 className="t-h">Disponibilité selon les dates</h3>
        <p className="t-muted" style={{ margin: "4px 0 10px" }}>Le voyageur choisit d'abord ses dates : seules les options qui respectent ces règles lui sont proposées.</p>
        <div className="grid-2">
          <Field label="Nuits minimum"><input type="number" min={0} max={60} value={f.min_nights} onChange={(e) => setF({ ...f, min_nights: e.target.value })} /></Field>
          <Field label="À commander au moins" hint="jour(s) avant la prestation"><input type="number" min={0} max={60} value={f.lead_days} onChange={(e) => setF({ ...f, lead_days: e.target.value })} /></Field>
        </div>
        <div className="grid-2">
          <Field label="Disponible du (facultatif)"><input type="date" value={f.date_from} onChange={(e) => setF({ ...f, date_from: e.target.value })} /></Field>
          <Field label="au"><input type="date" value={f.date_to} onChange={(e) => setF({ ...f, date_to: e.target.value })} /></Field>
        </div>
        {f.timing !== "sejour" && (
          <label className="check"><input type="checkbox" checked={f.check_turnover} onChange={(e) => setF({ ...f, check_turnover: e.target.checked })} />
            <span>{f.timing === "arrivee" ? "Seulement si aucun voyageur ne part le jour de l'arrivée (selon le calendrier)" : "Seulement si aucun voyageur n'arrive le jour du départ (selon le calendrier)"}</span></label>
        )}
      </section>
      <section className="card">
        <Field label="Description pour le voyageur" hint="Ce qu'il voit sur la page publique."><textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Accédez au logement dès midi au lieu de 15 h." /></Field>
        <Field label="Consignes précises pour l'agent" hint="Affichées sur sa mission avec l'icône Upsell : où trouver le matériel, quoi installer, quand."><textarea style={{ minHeight: 130 }} value={f.instructions} onChange={(e) => setF({ ...f, instructions: e.target.value })} placeholder="Prendre 1 bouteille et 1 boîte de chocolats dans le placard réserve. Disposer sur la table du séjour…" /></Field>
      </section>
      <section className="card">
        <div className="field"><span>Logements</span>
          <div className="pick-row">
            <button type="button" className="pick-opt" aria-pressed={all} onClick={() => setF({ ...f, props: [] })}>Tous</button>
            {d.properties.map((p) => (
              <button key={p.id} type="button" className="pick-opt" aria-pressed={f.props.includes(p.id)}
                onClick={() => setF({ ...f, props: f.props.includes(p.id) ? f.props.filter((x) => x !== p.id) : [...f.props, p.id] })}>{p.name}</button>
            ))}
          </div>
        </div>
        <label className="check"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /><span>Visible sur la page publique</span></label>
      </section>
      <Button variant="primary" size="lg" block style={{ marginTop: 14 }} onClick={async () => {
        let time_slots: { time: string; price_cents: number }[] = [];
        if (bySlot) {
          time_slots = slots.filter((x) => x.time || x.price).map((x) => {
            const pc = parseEuros(x.price);
            if (!/^\d{2}:\d{2}$/.test(x.time)) throw new Error("Indique l'heure de chaque horaire");
            if (pc === null || pc < 0) throw new Error(`Prix invalide pour l'horaire de ${x.time.replace(":", " h ")}`);
            return { time: x.time, price_cents: pc };
          });
          if (!time_slots.length) throw new Error("Ajoute au moins un horaire, ou décoche « Le voyageur choisit une heure »");
          if (new Set(time_slots.map((x) => x.time)).size !== time_slots.length) throw new Error("Deux horaires sont identiques");
        }
        const c = bySlot ? Math.min(...time_slots.map((x) => x.price_cents)) : parseEuros(f.price);
        if (c === null || c < 0) throw new Error("Prix invalide : écris par exemple 25 ou 12,50");
        await api.call("upsell_item_save", { id: it?.id, name: f.name.trim(), price_cents: c, icon: f.icon, timing: f.timing, ask_time: bySlot,
          max_qty: Number(f.max_qty) || 1, description: f.description.trim(), agent_instructions: f.instructions.trim(), property_ids: f.props, active: f.active,
          category: f.category.trim(), min_nights: Number(f.min_nights) || 0, lead_days: Number(f.lead_days) || 0, date_from: f.date_from || null, date_to: f.date_to || null,
          check_turnover: f.timing !== "sejour" && f.check_turnover, time_slots });
        invalidate(); toast("Prestation enregistrée"); nav.back();
      }}>Enregistrer</Button>
      {it && <Button variant="danger" block style={{ marginTop: 8 }} onClick={async () => {
        if (!confirm(`Supprimer « ${it.name} » ? Les commandes déjà passées ne changent pas.`)) return;
        await api.call("upsell_item_delete", { id: it.id }); invalidate(); toast("Prestation supprimée"); nav.back();
      }}>Supprimer</Button>}
    </div>
  );
}

// ------------------------------------------------------------ liens publics et virement

function Links({ d }: { d: UpsellOverview }) {
  const { api, invalidate } = useApp();
  const toast = useToast();
  const [b, setB] = useState({ holder: d.bank.holder, iban: d.bank.iban, bic: d.bank.bic, note: d.bank.note, intro: d.bank.intro });
  const dirty = JSON.stringify(b) !== JSON.stringify({ holder: d.bank.holder, iban: d.bank.iban, bic: d.bank.bic, note: d.bank.note, intro: d.bank.intro });
  const byProp = useMemo(() => new Map(d.properties.map((p) => [p.id, d.reservations.filter((r) => r.property_id === p.id).slice(0, 4)])), [d]);
  const ready = !!(d.bank.iban && d.bank.holder);
  const activeItems = d.items.filter((i) => i.active).length;
  return (
    <div className="compta-cols">
      <section>
        <h2 className="recap-h2">Liens publics</h2>
        <div className="card flat up-checks" style={{ marginBottom: 12 }}>
          <b>Pour que les liens acceptent des commandes</b>
          <span className={ready ? "ok" : "ko"}><Icon name={ready ? "check" : "alert"} size={16} />{ready ? "Coordonnées bancaires enregistrées" : "Enregistre ton IBAN et le titulaire du compte dans « Virement »"}</span>
          <span className={activeItems ? "ok" : "ko"}><Icon name={activeItems ? "check" : "alert"} size={16} />{activeItems ? `${plural(activeItems, "option visible", "options visibles")} dans le catalogue` : "Crée au moins une option dans le Catalogue"}</span>
        </div>
        {!d.properties.length && <div className="card flat"><span className="t-sub">Aucun logement : ajoute-en un dans l'onglet Logements, son lien apparaîtra ici.</span></div>}
        <div className="stack">
          {d.properties.map((p) => (
            <div key={p.id} className="card">
              <div className="row gap-s wrap"><b className="grow">{p.name}</b></div>
              <div className="up-link t-num">{shopUrl(p.public_id).replace(/^https?:\/\//, "")}</div>
              <div className="t-small t-muted" style={{ marginBottom: 10 }}>Lien permanent : à envoyer à tous tes voyageurs, autant de fois que tu veux. Chaque demande est enregistrée séparément.</div>
              <div className="row gap-s wrap">
                <Button size="sm" icon="copy" onClick={() => copy(shopUrl(p.public_id), toast)}>Copier le lien</Button>
                <a className="btn sm" href={shopUrl(p.public_id)} target="_blank" rel="noreferrer"><Icon name="ext" size={16} />Ouvrir</a>
              </div>
              {(byProp.get(p.id) ?? []).length > 0 && (
                <div className="up-resv">
                  <div className="t-small t-muted" style={{ marginBottom: 4 }}>Prochaines réservations : lien personnel lié à chaque réservation (dates déjà fixées)</div>
                  {byProp.get(p.id)!.map((r) => (
                    <div key={r.id} className="row gap-s">
                      <span className="grow t-sub">{fshort(r.start)} → {fshort(r.end)}</span>
                      <button type="button" className="btn sm ghost" onClick={() => copy(shopUrl(p.public_id, r.id), toast, "Lien de la réservation copié")}><Icon name="copy" size={15} />Copier</button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
      <section>
        <h2 className="recap-h2">Virement</h2>
        <div className="card">
          {!d.can_edit_bank && <p className="t-sub" style={{ marginTop: 0 }}>Seul l'administrateur principal peut modifier les coordonnées bancaires.</p>}
          <fieldset disabled={!d.can_edit_bank} style={{ border: 0, padding: 0, margin: 0 }}>
            <Field label="Titulaire du compte"><input value={b.holder} onChange={(e) => setB({ ...b, holder: e.target.value })} placeholder="SLPCK CORP" /></Field>
            <Field label="IBAN"><input value={b.iban} onChange={(e) => setB({ ...b, iban: e.target.value })} placeholder="FR76 …" autoComplete="off" /></Field>
            <Field label="BIC"><input value={b.bic} onChange={(e) => setB({ ...b, bic: e.target.value })} placeholder="AGRIFRPP" autoComplete="off" /></Field>
            <Field label="Message sous le virement (facultatif)"><textarea value={b.note} onChange={(e) => setB({ ...b, note: e.target.value })} placeholder="Le virement instantané est le plus rapide." /></Field>
            <Field label="Texte d'accueil de la page publique"><textarea value={b.intro} onChange={(e) => setB({ ...b, intro: e.target.value })} placeholder="Choisissez vos options, nous préparons tout avant votre arrivée." /></Field>
            <Button variant="primary" block disabled={!dirty} icon="bank" onClick={async () => {
              await api.call("upsell_settings_save", b); invalidate(); toast("Coordonnées enregistrées");
            }}>Enregistrer</Button>
          </fieldset>
        </div>
      </section>
    </div>
  );
}
