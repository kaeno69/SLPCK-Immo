// Page publique Upsell : le voyageur choisit ses options pour son séjour,
// laisse ses coordonnées puis paie par virement avec une référence unique.
// Ouverte avec …/?boutique=<identifiant du logement> (aucun compte requis).
import React, { useEffect, useMemo, useState } from "react";
import { Button, Empty, Icon, Loading, useToast, type IconName } from "@laeti/ui";
import { addDays, euros, fdate, fshort, type Api, type PublicItem, type PublicPayment, type PublicShop, type UpsellTiming } from "@laeti/core";
import { copy } from "../shared";

const TIMING: Record<UpsellTiming, string> = { arrivee: "Prêt à votre arrivée", depart: "Le jour de votre départ", sejour: "Pendant votre séjour" };
const TIMES = Array.from({ length: 27 }, (_, i) => { const m = 7 * 60 + i * 30; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; });
// Le lien du logement est permanent et partagé par tous les voyageurs : rien n'est gardé
// dans le navigateur. Chaque demande a sa propre adresse de suivi (…&ref=SLP-XXXXX).
const forgetOld = () => { try { for (const k of Object.keys(localStorage)) if (k.startsWith("slpck_order_")) localStorage.removeItem(k); } catch { /* */ } };
const trackUrl = (ref: string) => { const q = new URLSearchParams(location.search); q.set("ref", ref); return `${location.origin}${location.pathname}?${q}`; };
export const upsellIcon = (name: string): IconName => (["sparkle", "gift", "clock", "bed", "cup", "wine", "car", "key", "chef", "bag", "baby", "flower"].includes(name) ? name as IconName : "sparkle");

type Pick = { qty: number; time: string; date: string };

export function Shop({ api, shopId }: { api: Api; shopId: string }) {
  const resaId = new URLSearchParams(location.search).get("resa") ?? "";
  const [shop, setShop] = useState<PublicShop | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [paid, setPaid] = useState<PublicPayment | null>(null);
  useEffect(() => {
    api.call<{ shop: PublicShop }>("public_shop_get", { shop: shopId, resa: resaId || undefined }).then((r) => {
      setShop(r.shop);
      document.title = `${r.shop.property.name} · Options de séjour`;
      forgetOld();
      const ref = new URLSearchParams(location.search).get("ref");
      if (ref) api.call<PublicPayment>("public_order_get", { shop: shopId, reference: ref }).then(setPaid, () => setRef());
    }, (e) => setErr(e.message));
  }, [api, shopId]);

  if (err) return <div className="page"><Empty title="Lien indisponible">{err}. Demandez un nouveau lien à votre hôte.</Empty></div>;
  if (!shop) return <div className="page"><Loading /></div>;
  const setRef = (ref?: string) => {
    const q = new URLSearchParams(location.search);
    if (ref) q.set("ref", ref); else q.delete("ref");
    history.replaceState(null, "", `${location.pathname}?${q}`);
  };
  // Nouvelle demande : formulaire vierge, adresse du lien permanent sans référence
  if (paid) return <Payment key={paid.order.reference} shop={shop} pay={paid} onSent={() => setRef()} onNew={() => { setRef(); setPaid(null); scrollTo(0, 0); }} api={api} shopId={shopId} />;
  return <Order shop={shop} api={api} shopId={shopId} resaId={resaId} onDone={(p) => { setRef(p.order.reference); setPaid(p); scrollTo(0, 0); }} />;
}

function Hero({ shop }: { shop: PublicShop }) {
  return (
    <header className="shop-hero" style={shop.property.photo_url ? { backgroundImage: `linear-gradient(180deg, rgba(9,8,19,.1) 30%, rgba(9,8,19,.92)), url("${shop.property.photo_url}")` } : undefined}>
      <div className="shop-hero-in">
        <span className="shop-brand">{shop.brand}</span>
        <h1>{shop.property.name}</h1>
        {shop.property.city && <span className="shop-city"><Icon name="pin" size={16} />{shop.property.city}</span>}
      </div>
    </header>
  );
}

function Order({ shop, api, shopId, resaId, onDone }: { shop: PublicShop; api: Api; shopId: string; resaId: string; onDone: (p: PublicPayment) => void }) {
  const toast = useToast();
  const qs = new URLSearchParams(location.search);
  const [arrival, setArrival] = useState(shop.stay?.arrival ?? qs.get("arrivee") ?? "");
  const [departure, setDeparture] = useState(shop.stay?.departure ?? qs.get("depart") ?? "");
  const [items, setItems] = useState<PublicItem[] | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [picks, setPicks] = useState<Record<string, Pick>>({});
  const [guest, setGuest] = useState({ name: "", email: "", phone: "", note: "", website: "" });
  const [busy, setBusy] = useState(false);
  const datesOk = !!arrival && !!departure && departure > arrival;
  const stayDays = useMemo(() => {
    if (!datesOk) return [];
    const out: string[] = []; for (let d = arrival; d <= departure && out.length < 62; d = addDays(d, 1)) out.push(d);
    return out;
  }, [arrival, departure, datesOk]);

  // Les options proposées dépendent des dates du séjour
  useEffect(() => {
    if (!datesOk) { setItems(null); return; }
    let live = true;
    // Nouvelles dates : on repart de zéro, rien n'est sélectionnable tant que la réservation n'est pas vérifiée
    setItems(null); setLoadErr(null); setPicks({});
    const t = setTimeout(() => api.call<{ items: PublicItem[] }>("public_shop_items", { shop: shopId, arrival, departure, resa: resaId || undefined }).then((r) => {
      if (!live) return;
      setItems(r.items);
      setPicks((p) => Object.fromEntries(Object.entries(p).filter(([id]) => r.items.some((i) => i.id === id))));
    }, (e) => live && setLoadErr(e.message)), 250);
    return () => { live = false; clearTimeout(t); };
  }, [api, shopId, arrival, departure, datesOk]);

  // Tarifs et horaires toujours à jour avec le catalogue : relus quand le voyageur revient sur la page
  const refreshItems = () => {
    if (!datesOk) return Promise.resolve();
    return api.call<{ items: PublicItem[] }>("public_shop_items", { shop: shopId, arrival, departure, resa: resaId || undefined }).then((r) => {
      setItems(r.items);
      setPicks((p) => Object.fromEntries(Object.entries(p).filter(([id, pk]) => {
        const it = r.items.find((i) => i.id === id);
        return it && (!it.time_slots?.length || !pk.time || it.time_slots.some((x) => x.time === pk.time));
      })));
    }, (e) => setLoadErr(e.message));
  };
  useEffect(() => {
    const onShow = () => { if (document.visibilityState === "visible") refreshItems(); };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  });

  const groups = useMemo(() => {
    const g = new Map<string, PublicItem[]>();
    for (const i of items ?? []) g.set(i.category, [...(g.get(i.category) ?? []), i]);
    return [...g.entries()];
  }, [items]);
  // Prix d'une option : celui du créneau choisi quand l'option a des créneaux (calculé, jamais saisi)
  const unitOf = (i: PublicItem, p?: Pick) => {
    if (!i.time_slots?.length) return i.price_cents;
    return i.time_slots.find((x) => x.time === p?.time)?.price_cents ?? null;
  };
  const total = (items ?? []).reduce((s, i) => s + (picks[i.id] ? (unitOf(i, picks[i.id]) ?? 0) * picks[i.id].qty : 0), 0);
  const missingSlot = (items ?? []).some((i) => picks[i.id] && i.time_slots?.length && unitOf(i, picks[i.id]) === null);
  const n = Object.keys(picks).length;
  const toggle = (id: string) => setPicks((p) => { const c = { ...p }; if (c[id]) delete c[id]; else c[id] = { qty: 1, time: "", date: "" }; return c; });
  const set = (id: string, k: keyof Pick, v: string | number) => setPicks((p) => ({ ...p, [id]: { ...p[id], [k]: v } }));

  const submit = async () => {
    setBusy(true);
    try {
      const r = await api.call<PublicPayment>("public_order_create", {
        shop: shopId, resa: resaId || undefined, arrival, departure, guest_name: guest.name, guest_email: guest.email, guest_phone: guest.phone,
        guest_note: guest.note, website: guest.website,
        items: Object.entries(picks).map(([item_id, p]) => ({ item_id, qty: p.qty, time: p.time || undefined, date: p.date || undefined })),
        expected_total_cents: total,
      });
      onDone(r);
    } catch (e) {
      toast((e as Error).message, true);
      if (/mis à jour|plus disponible|n'est pas proposée/i.test((e as Error).message)) await refreshItems();
    } finally { setBusy(false); }
  };

  if (!shop.can_pay || !shop.has_items) {
    return <div className="shop"><Hero shop={shop} /><div className="shop-body"><Empty title="Aucune option pour l'instant">Les options de séjour de ce logement ne sont pas encore disponibles.</Empty></div></div>;
  }

  return (
    <div className="shop">
      <Hero shop={shop} />
      <div className="shop-body">
        {shop.intro && <p className="shop-intro pre">{shop.intro}</p>}

        <section className="shop-sec">
          <h2><span className="shop-step">1</span>Vos dates de séjour</h2>
          {shop.stay ? (
            <div className="shop-stay"><Icon name="cal" size={20} /><span><b>Votre réservation</b><span>Arrivée le {fdate(shop.stay.arrival)} · départ le {fdate(shop.stay.departure)}</span></span></div>
          ) : (
            <div className="shop-dates">
              <label className="field"><span>Arrivée</span><input type="date" value={arrival} min={addDays(shop.today, -30)} onChange={(e) => { setArrival(e.target.value); if (departure && e.target.value >= departure) setDeparture(""); }} /></label>
              <label className="field"><span>Départ</span><input type="date" value={departure} min={arrival || shop.today} onChange={(e) => setDeparture(e.target.value)} /></label>
            </div>
          )}
          {datesOk && <p className="t-muted" style={{ margin: "8px 2px 0" }}>{stayDays.length - 1} nuit{stayDays.length > 2 ? "s" : ""}, du {fdate(arrival)} au {fdate(departure)}</p>}
        </section>

        <section className="shop-sec">
          <h2><span className="shop-step">2</span>Vos options</h2>
          {!datesOk ? <div className="shop-wait">Indiquez vos dates d'arrivée et de départ : les options disponibles pour votre séjour s'afficheront ici.</div>
            : loadErr ? <div className="shop-block" role="alert"><Icon name="alert" size={20} /><span>{loadErr}</span></div>
            : !items ? <Loading />
            : !items.length ? <div className="shop-wait">Aucune option n'est disponible pour ces dates.</div>
            : groups.map(([cat, list]) => (
              <div key={cat} className="shop-cat">
                <h3>{cat}</h3>
                <div className="shop-items">
                  {list.map((it) => {
                    const p = picks[it.id];
                    return (
                      <div key={it.id} className={`shop-item${p ? " on" : ""}`}>
                        <label className="shop-item-main">
                          <input type="checkbox" className="shop-cb" checked={!!p} onChange={() => toggle(it.id)} />
                          <span className="shop-item-ic"><Icon name={upsellIcon(it.icon)} size={22} /></span>
                          <span className="grow">
                            <b>{it.name}</b>
                            {it.description && <span className="shop-item-desc">{it.description}</span>}
                            <span className="shop-item-when">{TIMING[it.timing]}{it.time_slots?.length ? ` · ${it.time_slots.length} horaires au choix` : ""}</span>
                          </span>
                          <b className="t-num shop-price">{it.time_slots?.length
                            ? (p && unitOf(it, p) !== null ? euros(unitOf(it, p)!) : <><small>dès</small> {euros(Math.min(...it.time_slots.map((x) => x.price_cents)))}</>)
                            : euros(it.price_cents)}</b>
                        </label>
                        {p && it.time_slots?.length > 0 && (
                          <div className="shop-slots" role="radiogroup" aria-label={it.timing === "depart" ? "Heure de départ" : "Heure d'arrivée"}>
                            <span className="shop-slots-label">{it.timing === "depart" ? "Choisissez votre heure de départ" : "Choisissez votre heure d'arrivée"}</span>
                            <div className="shop-slots-grid">
                              {it.time_slots.map((x) => (
                                <button key={x.time} type="button" role="radio" aria-checked={p.time === x.time} className="shop-slot" onClick={() => set(it.id, "time", x.time)}>
                                  <b>{x.time.replace(":", " h ")}</b><span className="t-num">{euros(x.price_cents)}</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                        {p && (it.max_qty > 1 || (it.ask_time && !it.time_slots?.length) || it.timing === "sejour") && (
                          <div className="shop-item-opts">
                            {it.max_qty > 1 && (
                              <div className="field"><span>Quantité</span>
                                <span className="stepper">
                                  <button type="button" aria-label="Moins" onClick={() => set(it.id, "qty", Math.max(1, p.qty - 1))}>−</button>
                                  <b className="t-num">{p.qty}</b>
                                  <button type="button" aria-label="Plus" onClick={() => set(it.id, "qty", Math.min(it.max_qty, p.qty + 1))}>+</button>
                                </span>
                              </div>
                            )}
                            {it.timing === "sejour" && (
                              <label className="field"><span>Jour</span>
                                <select value={p.date} onChange={(e) => set(it.id, "date", e.target.value)}>
                                  <option value="">Choisir…</option>
                                  {stayDays.map((d) => <option key={d} value={d}>{fshort(d)}</option>)}
                                </select>
                              </label>
                            )}
                            {it.ask_time && !it.time_slots?.length && (
                              <label className="field"><span>{it.timing === "arrivee" ? "Heure d'arrivée" : it.timing === "depart" ? "Heure de départ" : "Heure"}</span>
                                <select value={p.time} onChange={(e) => set(it.id, "time", e.target.value)}>
                                  <option value="">Choisir…</option>
                                  {TIMES.map((t) => <option key={t} value={t}>{t.replace(":", " h ")}</option>)}
                                </select>
                              </label>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
        </section>

        {n > 0 && (
          <section className="shop-sec">
            <h2><span className="shop-step">3</span>Récapitulatif</h2>
            <div className="card flat shop-recap">
              {(items ?? []).filter((i) => picks[i.id]).map((i) => {
                const p = picks[i.id];
                return (
                  <div key={i.id} className="pay-line">
                    <span className="shop-item-ic sm"><Icon name={upsellIcon(i.icon)} size={18} /></span>
                    <span className="grow"><b>{i.name}{p.qty > 1 ? ` × ${p.qty}` : ""}</b>
                      <small>{p.qty > 1 && unitOf(i, p) !== null ? `${euros(unitOf(i, p)!)} l'unité · ` : ""}{TIMING[i.timing]}{p.date ? ` · ${fshort(p.date)}` : ""}{p.time ? ` à ${p.time.replace(":", " h ")}` : i.time_slots?.length ? " · heure à choisir" : ""}</small></span>
                    <b className="t-num">{unitOf(i, p) !== null ? euros(unitOf(i, p)! * p.qty) : "—"}</b>
                  </div>
                );
              })}
              <div className="pay-line total"><span className="grow">Total à régler</span><b className="t-num">{euros(total)}</b></div>
            </div>
          </section>
        )}

        {n > 0 && (
          <section className="shop-sec">
            <h2><span className="shop-step">4</span>Vos coordonnées</h2>
            <div className="stack">
              <label className="field"><span>Nom et prénom</span><input autoComplete="name" value={guest.name} onChange={(e) => setGuest({ ...guest, name: e.target.value })} /></label>
              <div className="shop-dates">
                <label className="field"><span>E-mail</span><input type="email" autoComplete="email" value={guest.email} onChange={(e) => setGuest({ ...guest, email: e.target.value })} /></label>
                <label className="field"><span>Téléphone</span><input type="tel" autoComplete="tel" value={guest.phone} onChange={(e) => setGuest({ ...guest, phone: e.target.value })} /></label>
              </div>
              <label className="field"><span>Un message pour votre hôte (facultatif)</span><textarea value={guest.note} onChange={(e) => setGuest({ ...guest, note: e.target.value })} placeholder="Heure d'arrivée prévue, âge du bébé, allergies…" /></label>
              <input className="hp" tabIndex={-1} autoComplete="off" aria-hidden="true" value={guest.website} onChange={(e) => setGuest({ ...guest, website: e.target.value })} />
            </div>
            <p className="t-small t-muted" style={{ marginTop: 10 }}>Vos coordonnées servent uniquement à préparer votre séjour. Le paiement se fait ensuite par virement bancaire.</p>
          </section>
        )}
      </div>

      <div className="shop-bar">
        <div className="shop-bar-in">
          <span className="grow"><b className="t-num">{euros(total)}</b><small>{loadErr ? "Aucune réservation trouvée" : missingSlot ? "Choisissez l'heure de votre option" : n ? `${n} option${n > 1 ? "s" : ""} · paiement par virement` : datesOk ? "Cochez au moins une option" : "Choisissez vos dates"}</small></span>
          <Button variant="primary" size="lg" disabled={!n || busy || !items || !!loadErr || missingSlot} onClick={submit}>{busy ? "Envoi…" : "Payer par virement"}</Button>
        </div>
      </div>
    </div>
  );
}

const STEPS: [string, string][] = [["en_attente", "Commande enregistrée"], ["signale", "Virement signalé"], ["planifiee", "Paiement validé"]];

function Payment({ shop, pay, onNew, onSent, api, shopId }: { shop: PublicShop; pay: PublicPayment; onNew: () => void; onSent: () => void; api: Api; shopId: string }) {
  const toast = useToast();
  const [p, setP] = useState(pay);
  const [busy, setBusy] = useState(false);
  const o = p.order;
  const refresh = () => api.call<PublicPayment>("public_order_get", { shop: shopId, reference: o.reference }).then(setP, () => {});
  const signal = async () => {
    if (!confirm(`Confirmez-vous avoir fait le virement de ${euros(o.total_cents)} avec le motif « ${o.transfer_label} » ?`)) return;
    setBusy(true);
    try {
      setP(await api.call<PublicPayment>("public_order_signal", { shop: shopId, reference: o.reference }));
      onSent();   // la demande est envoyée : le lien redevient vierge pour le prochain voyageur
      scrollTo(0, 0);
    }
    catch (e) { toast((e as Error).message, true); } finally { setBusy(false); }
  };
  const step = o.status === "planifiee" ? 2 : o.status === "signale" ? 1 : 0;
  const Row = ({ label, value, big }: { label: string; value: string; big?: boolean }) => (
    <div className={`pay-row${big ? " big" : ""}`}>
      <span className="grow"><small>{label}</small><b className="t-num">{value}</b></span>
      <button type="button" className="btn sm" onClick={() => copy(value.replace(/\s+€$/, ""), toast, `${label} copié`)}><Icon name="copy" size={16} />Copier</button>
    </div>
  );
  const status = {
    en_attente: { ic: "bank", cls: "", title: "Paiement par virement", text: "Faites le virement avec les informations ci-dessous, puis cliquez sur « J'ai effectué mon virement »." },
    signale: { ic: "clock", cls: " wait", title: "Virement signalé, merci !", text: "Votre hôte vérifie la réception du virement sur son compte. Vos options seront confirmées dès cette vérification." },
    planifiee: { ic: "check", cls: " ok", title: "Paiement validé", text: "Votre hôte a bien reçu votre virement : vos options sont prévues pour votre séjour. À bientôt !" },
    refusee: { ic: "alert", cls: " ko", title: "Paiement non validé", text: o.refuse_reason || "Votre hôte n'a pas pu confirmer la réception du virement. Contactez-le pour en savoir plus." },
    annulee: { ic: "alert", cls: " ko", title: "Commande annulée", text: "Contactez votre hôte pour en savoir plus." },
  }[o.status];
  return (
    <div className="shop">
      <Hero shop={shop} />
      <div className="shop-body">
        {o.status !== "refusee" && o.status !== "annulee" && (
          <ol className="pay-steps" aria-label="Étapes">
            {STEPS.map(([k, label], i) => <li key={k} className={i < step ? "done" : i === step ? "on" : ""}><span>{i < step ? "✓" : i + 1}</span>{label}</li>)}
          </ol>
        )}
        <section className={`pay-status${status.cls}`}>
          <span className="pay-status-ic"><Icon name={status.ic as IconName} size={26} /></span>
          <div><h2>{status.title}</h2><p className="pre">{status.text}</p></div>
        </section>

        {p.bank && (
          <section className="shop-sec">
            <h2>Coordonnées bancaires</h2>
            <div className="pay-card">
              <Row label="Montant à régler" value={euros(o.total_cents)} big />
              <Row label="Bénéficiaire" value={p.bank.holder} />
              <Row label="IBAN" value={p.bank.iban} />
              {p.bank.bic && <Row label="BIC" value={p.bank.bic} />}
              <Row label="Motif du virement" value={o.transfer_label} big />
            </div>
            <p className="t-sub" style={{ margin: "10px 2px 0" }}>Recopiez exactement le <b>motif du virement</b> : il permet à votre hôte de retrouver votre logement et votre réservation.</p>
            {p.bank.note && <p className="t-muted pre" style={{ margin: "8px 2px 0" }}>{p.bank.note}</p>}
          </section>
        )}

        <section className="shop-sec">
          <h2>Votre commande</h2>
          <div className="card flat">
            <div className="t-muted" style={{ marginBottom: 10 }}>{o.property_name} · {o.guest_name} · du {fshort(o.arrival)} au {fshort(o.departure)}</div>
            {o.items.map((i, k) => (
              <div key={k} className="pay-line">
                <span className="shop-item-ic sm"><Icon name={upsellIcon(i.icon)} size={18} /></span>
                <span className="grow"><b>{i.name}{i.qty > 1 ? ` × ${i.qty}` : ""}</b><small>{fshort(i.date)}{i.time ? ` à ${i.time.replace(":", " h ")}` : ""}</small></span>
                <span className="t-num" style={{ textAlign: "right" }}>
                  {i.original_cents != null && <s className="t-muted" style={{ display: "block", fontSize: 13 }}>{euros(i.original_cents)}</s>}
                  <b>{euros(i.total_cents)}</b>
                </span>
              </div>
            ))}
            {o.items.some((i) => i.original_cents != null) && <div className="t-muted" style={{ fontSize: 13, margin: "6px 0 0" }}>Prix mis à jour par notre équipe.</div>}
            <div className="pay-line total"><span className="grow">Total</span><b className="t-num">{euros(o.total_cents)}</b></div>
          </div>
        </section>

        <div className="stack" style={{ marginTop: 16 }}>
          {o.status === "en_attente" && <Button variant="primary" size="lg" block icon="check" disabled={busy} onClick={signal}>J'ai effectué mon virement</Button>}
          {o.status !== "en_attente" && (
            <div className="card flat pay-track">
              <b>Suivre votre demande</b>
              <span className="t-sub">Gardez ce lien personnel pour voir quand votre hôte aura validé le paiement.</span>
              <Button size="sm" icon="copy" onClick={() => copy(trackUrl(o.reference), toast, "Lien de suivi copié")}>Copier mon lien de suivi</Button>
            </div>
          )}
          {o.status === "signale" && <Button block icon="sync" onClick={refresh}>Actualiser</Button>}
          <Button block variant={o.status === "en_attente" ? "ghost" : "default"} onClick={onNew}>{o.status === "en_attente" ? "Annuler et revenir au début" : "Terminer"}</Button>
        </div>
      </div>
    </div>
  );
}
