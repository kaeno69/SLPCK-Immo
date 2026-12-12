// Mode démonstration : un faux serveur en mémoire pour essayer l'appli
// sans toucher aux vraies données. Ouvrir avec ?demo=agent ou ?demo=admin
import type { Transport } from "@laeti/core";
import { DEFAULT_CHECKLIST, DEFAULT_CONSUMABLES, addDays, toIso } from "@laeti/core";

const uid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10);
const wait = (ms = 220) => new Promise((r) => setTimeout(r, ms));
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

function photoOf(hue: number, label: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},32%,72%)"/><stop offset="1" stop-color="hsl(${hue + 30},28%,42%)"/></linearGradient></defs><rect width="640" height="480" fill="url(#g)"/><rect x="70" y="250" width="500" height="150" rx="10" fill="rgba(255,255,255,.35)"/><rect x="110" y="120" width="160" height="110" rx="6" fill="rgba(255,255,255,.45)"/><text x="320" y="440" font-family="sans-serif" font-size="26" fill="white" text-anchor="middle">${label}</text></svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

export function demoTransport(role: "admin" | "cleaner"): Transport {
  const today = toIso(new Date());
  const acc = { id: "acc1", name: "Conciergerie des Écluses", owner_name: "Matthis", is_owner: true, emergency_name: "Matthis", emergency_phone: "06 12 34 56 78" };
  const cleaners = [
    { id: "c1", name: "Laetitia Moreau", phone: "06 11 22 33 44", token: "demo-agent-laetitia", property_ids: ["p1", "p2", "p3"], rate_cents: 2000 },
    { id: "c2", name: "Sophie Martin", phone: "06 55 66 77 88", token: "demo-agent-sophie", property_ids: ["p3", "p4"], rate_cents: 2500 },
  ];
  const base = { account_id: "acc1", checklist: DEFAULT_CHECKLIST, consumables: DEFAULT_CONSUMABLES, ical_urls: ["https://www.airbnb.fr/calendar/ical/123456.ics?s=demo"], last_sync_at: new Date().toISOString(), last_sync_error: null as string | null };
  const properties: any[] = [
    { ...base, id: "p1", name: "T2 rue du 1er Mai", address: "12 rue Paul Bert, 69003 Lyon", photo_url: photoOf(150, "T2 rue du 1er Mai"), price_cents: 2500, default_start: "11:00", default_end: "14:00", cleaner_id: "c1",
      notes: "Linge sale dans le grand sac bleu de l'entrée.\nLocal poubelles au fond de la cour, à droite.", access_info: "Boîte à clés à gauche de la porte : code 2580.\nDigicode immeuble : B4712. 2e étage, porte de droite.", equipment: "Aspirateur et serpillière dans le placard de l'entrée.\nProduits sous l'évier.", stock: { "Papier toilette": 6, "Sacs poubelle": 2, "Éponges": 1, "Café / thé": 4, "Draps": 3, "Serviettes de bain": 5 } },
    { ...base, id: "p2", name: "Studio Jean-Jaurès", address: "4 place Jean-Jaurès, 42000 Saint-Étienne", photo_url: photoOf(30, "Studio Jean-Jaurès"), price_cents: 1800, ical_urls: ["https://admin.booking.com/hotel/hoteladmin/ical.html?t=demo"], default_start: "10:30", default_end: "12:30", cleaner_id: "c1",
      notes: "Bien aérer : odeur de friture si la fenêtre reste fermée.", access_info: "Clés chez le caviste en bas (ouvert dès 9h30).", equipment: "", stock: { "Papier toilette": 2, "Lessive": 1 } },
    { ...base, id: "p3", name: "Maison des Écluses", address: "8 quai des Écluses, 01000 Bourg-en-Bresse", photo_url: null, price_cents: 4000, default_start: "10:00", default_end: "15:00", cleaner_id: "c2", ical_urls: [], notes: "", access_info: "Portail : 0409#", equipment: "Lave-linge dans le garage.", stock: {} },
    { ...base, id: "p4", name: "Duplex Croix-Rousse", address: "21 montée de la Grande-Côte, 69001 Lyon", photo_url: null, price_cents: 0, default_start: "10:00", default_end: "13:00", cleaner_id: "c2", ical_urls: [], notes: "", access_info: "", equipment: "", stock: {} },
  ];
  const M = (o: any) => ({
    id: uid(), cleaner_id: "c1", status: "a_faire", kind: "menage", title: null, description: "", checklist: [], checklist_state: {}, require_photo: true,
    source: "ical", channel: null as string | null, guest_label: null, comment: "", started_at: null, finished_at: null, photos: [] as any[], upsells: [] as any[], ...o,
    start_time: o.start_time ?? properties.find((p) => p.id === o.property_id).default_start, end_time: o.end_time ?? properties.find((p) => p.id === o.property_id).default_end,
    ...((o.source ?? "ical") === "ical" && !("channel" in o) ? { channel: (properties.find((p) => p.id === o.property_id).ical_urls[0] ?? "").includes("booking") ? "booking" : (properties.find((p) => p.id === o.property_id).ical_urls[0] ?? "").includes("airbnb") ? "airbnb" : null } : {}),
  });
  const missions: any[] = [
    M({ property_id: "p2", date: today, status: "en_cours", started_at: new Date(Date.now() - 40 * 60000).toISOString(),
      checklist_state: { "Salon & séjour|Dépoussiérer les surfaces": true, "Salon & séjour|Nettoyer la TV et les meubles": true, "Cuisine|Vaisselle propre et rangée": true },
      photos: [{ id: uid(), kind: "avant", room: "Cuisine", url: photoOf(30, "Cuisine · avant") }, { id: uid(), kind: "avant", room: "Salon & séjour", url: photoOf(60, "Séjour · avant") }] }),
    M({ property_id: "p1", date: today, description: "Arrivée anticipée à 15h : prioriser la chambre et la salle de bain." }),
    M({ property_id: "p1", date: addDays(today, 2) }),
    M({ property_id: "p3", date: addDays(today, 1), cleaner_id: "c2", source: "manuel" }),
    M({ property_id: "p3", date: addDays(today, 3), kind: "speciale", title: "Installer les décorations de Noël", source: "manuel", cleaner_id: "c1",
      description: "Les décos sont dans le carton rouge du garage. Sapin dans le salon, guirlande sur la terrasse.", checklist: ["# Salon", "Monter le sapin", "Guirlande lumineuse", "# Extérieur", "Guirlande sur la terrasse"], require_photo: true }),
    M({ property_id: "p2", date: addDays(today, 5) }),
    M({ property_id: "p1", date: addDays(today, 8), cleaner_id: null }),
    M({ property_id: "p2", date: addDays(today, -2), status: "terminee", started_at: new Date(Date.now() - 49 * 3600e3).toISOString(), finished_at: new Date(Date.now() - 47 * 3600e3).toISOString(), comment: "RAS, clés rendues au caviste.",
      photos: [{ id: uid(), kind: "apres", room: "Cuisine", url: photoOf(140, "Cuisine · après") }] }),
    M({ property_id: "p1", date: addDays(today, -4), status: "validee", started_at: new Date(Date.now() - 97 * 3600e3).toISOString(), finished_at: new Date(Date.now() - 94.5 * 3600e3).toISOString(),
      photos: [{ id: uid(), kind: "apres", room: "Chambre", url: photoOf(200, "Chambre · après") }] }),
    M({ property_id: "p1", date: addDays(today, 4), status: "annulee" }),
  ];
  // Historique fictif pour le récap : ménages terminés sur les 6 dernières semaines
  const deltas = [-15, 20, 35, -5, 0, 10, -20, 45, 5, -10, 15, 25, 0, -5, 30, 10, -15, 5, 20, -10, 0, 40];
  deltas.forEach((dlt, i) => {
    const prop = ["p1", "p2", "p3"][i % 3], who = i % 3 === 2 ? "c2" : "c1";
    const date = addDays(today, -6 - i * 2), p = properties.find((x) => x.id === prop);
    const [h1, m1] = p.default_start.split(":").map(Number), [h2, m2] = p.default_end.split(":").map(Number);
    const plan = h2 * 60 + m2 - (h1 * 60 + m1), start = new Date(date + "T" + p.default_start + ":00");
    missions.push(M({ property_id: prop, date, cleaner_id: who, status: i < 3 ? "terminee" : "validee",
      started_at: start.toISOString(), finished_at: new Date(+start + (plan + dlt) * 60000).toISOString(),
      ...(i === 7 ? { kind: "speciale", title: "Grand ménage de printemps", source: "manuel" } : {}) }));
  });
  const reservations: Record<string, string[]> = { p1: [today, addDays(today, 3), addDays(today, 9)], p2: [addDays(today, 1), addDays(today, 6)], p3: [addDays(today, 4)] };
  const reports: any[] = [
    { id: uid(), type: "equipement", title: "Mitigeur de la douche qui goutte", comment: "Ça goutte même fermé à fond.", items: [], status: "nouveau", created_at: new Date(Date.now() - 26 * 3600e3).toISOString(), mission_id: null, property_id: "p1", cleaner_id: "c1", photos: [{ id: uid(), url: photoOf(190, "Mitigeur") }] },
    { id: uid(), type: "consommable", title: "Réapprovisionnement", comment: "", items: ["Papier toilette (2)", "Lessive (1)"], status: "nouveau", created_at: new Date(Date.now() - 3 * 3600e3).toISOString(), mission_id: null, property_id: "p2", cleaner_id: "c1", photos: [] },
    { id: uid(), type: "proprete", title: "Tache sur le canapé", comment: "Traitée au détachant, il reste une auréole.", items: [], status: "traite", created_at: new Date(Date.now() - 6 * 86400e3).toISOString(), mission_id: null, property_id: "p1", cleaner_id: "c2", photos: [] },
  ];
  const accounts = [
    { id: "acc1", name: acc.name, owner_name: "Matthis", contact: "", notes: "", is_owner: true, active: true, created_at: "2026-03-02T10:00:00Z", admin_token: null },
    { id: "acc2", name: "Conciergerie du Port", owner_name: "Julie", contact: "06 98 76 54 32", notes: "Essai gratuit jusqu'au 31 janvier.", is_owner: false, active: true, created_at: "2026-10-14T10:00:00Z", admin_token: "demo-client-port" },
  ];
  const me = role === "cleaner" ? cleaners[0] : null;
  // Comptabilité
  const monthOf = (iso: string) => iso.slice(0, 7);
  const prevMonth = (m: string) => { const d = new Date(+m.slice(0, 4), +m.slice(5) - 2, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
  const entries: any[] = [
    { id: uid(), cleaner_id: "c1", month: monthOf(today), amount_cents: 4500, label: "Avance : produits ménagers et sacs poubelle", created_by: "Matthis", created_at: new Date(Date.now() - 3 * 86400e3).toISOString() },
    { id: uid(), cleaner_id: "c2", month: monthOf(today), amount_cents: 3000, label: "Remise des clés un dimanche", created_by: "Matthis", created_at: new Date(Date.now() - 86400e3).toISOString() },
  ];
  const payments: any[] = [];
  const admins = [
    { id: "ad1", name: "Matthis", contact: "", is_primary: true, created_at: "2026-03-02T10:00:00Z", token: "demo-admin" },
    { id: "ad2", name: "Camille Roux", contact: "06 44 55 66 77", is_primary: false, created_at: "2026-11-20T10:00:00Z", token: "demo-admin-camille" },
  ];

  const propLite = (id: string) => { const p = properties.find((x) => x.id === id); if (!p) return null; const { ical_urls, default_start, default_end, cleaner_id, last_sync_at, last_sync_error, account_id, ...lite } = p; return lite; };
  const shape = (m: any) => {
    const { photos, ...rest } = m;
    return { ...rest, property: propLite(m.property_id), cleaner: cleaners.find((c) => c.id === m.cleaner_id) ?? null,
      next_checkin: (reservations[m.property_id] ?? []).filter((d) => d >= m.date).sort()[0] ?? null };
  };
  const shapeR = (r: any) => ({ ...r, property: properties.find((p) => p.id === r.property_id) ? { id: r.property_id, name: properties.find((p) => p.id === r.property_id).name } : null, cleaner: cleaners.find((c) => c.id === r.cleaner_id) ?? null });
  const detail = (id: string) => { const m = find(id); return { ...shape(m), photos: m.photos, reports: reports.filter((r) => r.mission_id === id).map(shapeR) }; };
  const find = (id: string) => { const m = missions.find((x) => x.id === id); if (!m) throw new Error("Mission introuvable"); return m; };
  const sorted = (l: any[]) => [...l].sort((a, b) => (a.date + (a.start_time ?? "")).localeCompare(b.date + (b.start_time ?? "")));
  const start = (m: any) => { if (m.status === "a_faire") { m.status = "en_cours"; m.started_at ??= new Date().toISOString(); } };

  const A: Record<string, (b: any) => any> = {
    whoami: () => ({ role, name: me ? me.name : acc.owner_name, admin: me ? null : { id: "ad1", is_primary: true }, account: { name: acc.name, owner_name: acc.owner_name, is_owner: acc.is_owner }, emergency: { name: acc.emergency_name, phone: acc.emergency_phone } }),
    my_missions: () => ({ today, missions: sorted(missions.filter((m) => !me || (m.cleaner_id === me.id && me.property_ids.includes(m.property_id)))).map(shape), open_reports: reports.filter((r) => r.status === "nouveau" && (!me || r.cleaner_id === me.id)).length,
      properties: properties.filter((p) => !me || me.property_ids.includes(p.id)).map((p) => propLite(p.id)),
      counter: me ? { month: monthOf(today), count: missions.filter((m) => m.cleaner_id === me.id && m.kind === "menage" && monthOf(m.date) === monthOf(today) && ["terminee", "validee"].includes(m.status)).length } : null }),
    mission_get: (b) => ({ mission: detail(b.id) }),
    mission_start: (b) => { start(find(b.id)); return { mission: detail(b.id) }; },
    checklist_update: (b) => { const m = find(b.id); m.checklist_state = b.state; start(m); return { ok: true }; },
    mission_finish: (b) => { const m = find(b.id); if (m.require_photo && !m.photos.some((p: any) => p.kind === "apres")) throw new Error("Ajoute au moins une photo « après » pour terminer"); m.status = "terminee"; m.finished_at = new Date().toISOString(); m.started_at ??= m.finished_at; m.comment = b.comment ?? ""; return { mission: detail(b.id) }; },
    photo_add: (b) => { const m = find(b.id); m.photos.push({ id: uid(), kind: b.kind, room: b.room, url: b.data }); start(m); return { mission: detail(b.id) }; },
    photo_delete: (b) => { const m = find(b.mission_id); m.photos = m.photos.filter((p: any) => p.id !== b.id); return { mission: detail(b.mission_id) }; },
    stock_set: (b) => { const p = properties.find((x) => x.id === b.property_id); p.stock = { ...p.stock, [b.item]: b.qty }; return { stock: p.stock }; },
    report_create: (b) => { if (!b.title) throw new Error("Donne un titre au signalement"); reports.unshift({ id: uid(), type: b.type, title: b.title, comment: b.comment ?? "", items: b.items ?? [], status: "nouveau", created_at: new Date().toISOString(), mission_id: b.mission_id ?? null, property_id: b.property_id, cleaner_id: me?.id ?? null, photos: (b.photos ?? []).map((u: string) => ({ id: uid(), url: u })) }); return { ok: true }; },
    my_reports: () => ({ reports: reports.filter((r) => !me || r.cleaner_id === me.id).map(shapeR) }),
    push_key: () => { throw new Error("Notifications indisponibles en mode démo"); },
    push_status: () => ({ registered: false }), push_subscribe: () => ({ ok: true }), push_unsubscribe: () => ({ ok: true }), push_test: () => ({ sent: 0 }),

    dashboard: () => ({ today, properties: clone(properties), cleaners: clone(cleaners), missions: sorted(missions).map(shape), reports: reports.map(shapeR), stays: demoStays(), admin_token: "demo-admin" }),
    sync_now: () => ({ results: properties.filter((p) => p.ical_urls.length).map((p) => ({ property: p.name, created: 0, updated: 0, cancelled: 0, error: null })) }),
    archive: () => ({ retention_days: 30, missions: sorted(missions.filter((m) => ["terminee", "validee"].includes(m.status))).reverse().map((m) => ({ ...shape(m), n_avant: m.photos.filter((p: any) => p.kind === "avant").length, n_apres: m.photos.filter((p: any) => p.kind === "apres").length, purge_on: addDays(m.date, 31) })) }),
    recap: (b) => ({ missions: sorted(missions.filter((m) => m.date.startsWith(b.month) && ["terminee", "validee"].includes(m.status))).map(shape) }),
    mission_save: (b) => {
      if (b.kind === "speciale" && !b.title) throw new Error("Donne un intitulé à la mission");
      const row = { date: b.date, start_time: b.start_time || null, end_time: b.end_time || null, cleaner_id: b.cleaner_id || null, kind: b.kind, title: b.title, description: b.description, checklist: b.checklist, require_photo: b.require_photo };
      let m = missions.find((x) => x.id === b.id);
      if (m) Object.assign(m, row, b.status ? { status: b.status } : {});
      else { m = M({ ...row, property_id: b.property_id, source: "manuel" }); missions.push(m); }
      const c = cleaners.find((x) => x.id === row.cleaner_id); if (c && !c.property_ids.includes(m.property_id)) c.property_ids.push(m.property_id);
      return { mission: detail(m.id) };
    },
    mission_delete: (b) => { missions.splice(missions.findIndex((m) => m.id === b.id), 1); return { ok: true }; },
    mission_validate: (b) => { find(b.id).status = "validee"; return { mission: detail(b.id) }; },
    mission_reopen: (b) => { const m = find(b.id); m.status = "en_cours"; m.finished_at = null; return { mission: detail(b.id) }; },
    report_update: (b) => { reports.find((r) => r.id === b.id).status = b.status; return { ok: true }; },
    property_save: (b) => {
      if (!b.name) throw new Error("Donne un nom au logement");
      const row = { name: b.name, address: b.address, ical_urls: b.ical_urls, default_start: b.default_start, default_end: b.default_end, cleaner_id: b.cleaner_id || null, checklist: b.checklist, consumables: b.consumables, notes: b.notes, access_info: b.access_info, equipment: b.equipment, price_cents: b.price_cents ?? 0 };
      let p = properties.find((x) => x.id === b.id);
      if (p) Object.assign(p, row); else { p = { ...base, ...row, id: uid(), photo_url: null, stock: {} }; properties.push(p); }
      const ag = cleaners.find((x) => x.id === row.cleaner_id); if (ag && !ag.property_ids.includes(p.id)) ag.property_ids.push(p.id);
      return { id: p.id, sync: p.ical_urls.length ? { property: p.name, created: 0, updated: 0, cancelled: 0, error: null } : null };
    },
    property_delete: (b) => { properties.splice(properties.findIndex((p) => p.id === b.id), 1); return { ok: true }; },
    property_photo: (b) => { properties.find((p) => p.id === b.id).photo_url = b.data; return { ok: true }; },
    cleaner_save: (b) => {
      if (!b.name) throw new Error("Donne le prénom et le nom de l'agent");
      let c: any = cleaners.find((x) => x.id === b.id);
      if (c) Object.assign(c, { name: b.name, phone: b.phone }); else { c = { id: uid(), name: b.name, phone: b.phone, token: "demo-" + uid(), property_ids: [], rate_cents: 0 }; cleaners.push(c); }
      if (Array.isArray(b.property_ids)) {
        const removed = c.property_ids.filter((p: string) => !b.property_ids.includes(p));
        missions.forEach((m) => { if (m.cleaner_id === c!.id && removed.includes(m.property_id) && m.status === "a_faire" && m.date >= today) m.cleaner_id = null; });
        properties.forEach((p) => { if (p.cleaner_id === c!.id && removed.includes(p.id)) p.cleaner_id = null; });
        c.property_ids = [...b.property_ids];
      }
      return { id: c.id };
    },
    cleaner_delete: (b) => { cleaners.splice(cleaners.findIndex((c) => c.id === b.id), 1); return { ok: true }; },
    cleaner_new_link: (b) => { const c = cleaners.find((x) => x.id === b.id)!; c.token = "demo-" + uid(); return { token: c.token }; },
    settings_save: (b) => { if ("name" in b) acc.name = b.name; if ("owner_name" in b) acc.owner_name = b.owner_name; if ("emergency_name" in b) acc.emergency_name = b.emergency_name; if ("emergency_phone" in b) acc.emergency_phone = b.emergency_phone; return { ok: true }; },
    admins_list: () => ({ can_manage: true, admins: admins.map((a) => ({ ...a, me: a.id === "ad1" })) }),
    admin_save: (b) => { if (!b.name) throw new Error("Donne le prénom et le nom de l'administrateur"); const a = admins.find((x) => x.id === b.id); if (a) Object.assign(a, { name: b.name, contact: b.contact }); else admins.push({ id: uid(), name: b.name, contact: b.contact ?? "", is_primary: false, created_at: new Date().toISOString(), token: "demo-" + uid() }); return { ok: true }; },
    admin_delete: (b) => { const i = admins.findIndex((x) => x.id === b.id); if (admins[i]?.is_primary) throw new Error("L'administrateur principal ne peut pas être retiré"); admins.splice(i, 1); return { ok: true }; },
    admin_new_link: (b) => { const a = admins.find((x) => x.id === (b.id ?? "ad1"))!; a.token = "demo-" + uid(); return { token: a.token }; },
    compta_month: (b) => {
      const calc = (c: any) => {
        const done = missions.filter((m) => m.cleaner_id === c.id && monthOf(m.date) === b.month && ["terminee", "validee"].includes(m.status));
        const nSpec = done.filter((m) => m.kind === "speciale").length;
        const ms = sorted(done.filter((m) => m.kind === "menage"))
          .map((m) => { const pr = properties.find((p) => p.id === m.property_id); return { id: m.id, date: m.date, kind: m.kind, status: m.status, title: m.kind === "speciale" && m.title ? m.title : pr?.name ?? "", property_id: m.property_id, property_name: pr?.name ?? "", price_cents: pr?.price_cents ?? 0 }; });
        const en = entries.filter((e) => e.cleaner_id === c.id && e.month === b.month);
        const sup = en.reduce((s2, e) => s2 + e.amount_cents, 0);
        const g = new Map<string, any>();
        for (const m of ms) { const x = g.get(m.property_id) ?? { property_id: m.property_id, name: m.property_name, count: 0, price_cents: m.price_cents, total_cents: 0 }; x.count++; x.total_cents += m.price_cents; g.set(m.property_id, x); }
        const mc = ms.reduce((s2, m) => s2 + m.price_cents, 0);
        return { missions: ms, entries: en, n_missions: ms.length, n_to_validate: ms.filter((m) => m.status === "terminee").length,
          by_property: [...g.values()], missing_price: ms.filter((m) => !m.price_cents).length, n_specials: nSpec,
          missions_cents: mc, supplements_cents: sup, total_cents: mc + sup };
      };
      const agents = cleaners.map((c: any) => ({ id: c.id, name: c.name, phone: c.phone, active: true, ...calc(c), payment: payments.find((p) => p.cleaner_id === c.id && p.month === b.month) ?? null }));
      const due = agents.reduce((s2, a) => s2 + (a.payment ? a.payment.total_cents : a.total_cents), 0), paid = agents.reduce((s2, a) => s2 + (a.payment ? a.payment.total_cents : 0), 0);
      return { month: b.month, agents, total_cents: due, paid_cents: paid, remaining_cents: due - paid };
    },
    compta_entry_add: (b) => {
      if (payments.some((p) => p.cleaner_id === b.cleaner_id && p.month === b.month)) throw new Error("Ce mois est déjà marqué payé pour cet agent : annule le paiement pour le modifier");
      if (!b.amount_cents) throw new Error("Indique un montant"); if (!b.label) throw new Error("Indique le motif du supplément");
      entries.push({ id: uid(), cleaner_id: b.cleaner_id, month: b.month, amount_cents: b.amount_cents, label: b.label, created_by: "Matthis", created_at: new Date().toISOString() }); return { ok: true };
    },
    compta_entry_delete: (b) => { const e = entries.find((x) => x.id === b.id); if (payments.some((p) => p.cleaner_id === e.cleaner_id && p.month === e.month)) throw new Error("Ce mois est déjà payé"); entries.splice(entries.indexOf(e), 1); return { ok: true }; },
    compta_pay: (b) => {
      const a = A.compta_month({ month: b.month }).agents.find((x: any) => x.id === b.cleaner_id);
      payments.push({ id: uid(), cleaner_id: b.cleaner_id, month: b.month, missions: a.n_missions, rate_cents: 0, missions_cents: a.missions_cents, supplements_cents: a.supplements_cents, total_cents: a.total_cents, paid_by: "Matthis", paid_at: new Date().toISOString() });
      return { ok: true };
    },
    compta_unpay: (b) => { const i = payments.findIndex((p) => p.cleaner_id === b.cleaner_id && p.month === b.month); if (i >= 0) payments.splice(i, 1); return { ok: true }; },
    compta_entries_history: (b) => ({ entries: entries.filter((e) => !b.cleaner_id || e.cleaner_id === b.cleaner_id).sort((x, y) => y.month.localeCompare(x.month) || y.created_at.localeCompare(x.created_at)).map((e) => ({ ...e, cleaner: { name: cleaners.find((c: any) => c.id === e.cleaner_id)?.name } })) }),
    compta_history: (b) => ({ payments: payments.filter((p) => !b.cleaner_id || p.cleaner_id === b.cleaner_id).sort((x, y) => y.month.localeCompare(x.month)).map((p) => ({ ...p, cleaner: { name: cleaners.find((c: any) => c.id === p.cleaner_id)?.name } })) }),
    accounts_list: () => ({ accounts: accounts.map((a) => ({ ...a, n_props: a.id === "acc1" ? properties.length : 2, n_agents: a.id === "acc1" ? cleaners.length : 1, n_missions_30j: a.id === "acc1" ? missions.length : 7 })) }),
    account_save: (b) => { const a = accounts.find((x) => x.id === b.id); if (a && "active" in b) a.active = b.active; else if (a) Object.assign(a, b); else accounts.push({ id: uid(), name: b.name, owner_name: b.owner_name, contact: b.contact, notes: b.notes, is_owner: false, active: true, created_at: new Date().toISOString(), admin_token: "demo-" + uid() }); return { ok: true }; },
    account_new_link: (b) => { accounts.find((x) => x.id === b.id)!.admin_token = "demo-" + uid(); return { ok: true }; },
  };

  function demoStays() {
    return resv.map((r) => {
      const os = orders.filter((o) => o.status === "planifiee" && (o.reservation_id === r.id || (o.property_id === r.property_id && o.arrival === r.start && o.departure === r.end)));
      return {
        id: r.id, property_id: r.property_id, start: r.start, end: r.end, source: r.property_id === "p2" ? "booking" : "airbnb",
        guest_name: os[0]?.guest_name ?? null,
        upsells: os.flatMap((o) => o.items.map((it: any) => ({ order_id: o.id, item_id: it.item_id, reference: o.reference, name: it.name, qty: it.qty ?? 1,
          date: it.timing === "depart" ? o.departure : it.timing === "arrivee" ? o.arrival : (it.date ?? o.arrival), time: it.time ?? null }))),
      };
    });
  }

  // ------------------------------------------------------------ Upsell
  for (const p of properties) p.public_id = "demo-" + p.id;
  const bank = { holder: "SLPCK CORP", iban: "FR76 3000 6000 0112 3456 7890 189", bic: "AGRIFRPP", note: "Le virement instantané est le plus rapide.", intro: "Rendez votre séjour encore plus agréable : choisissez vos options, nous préparons tout avant votre arrivée.", account_name: acc.name };
  const resv = [
    { id: "r1", property_id: "p1", start: today, end: addDays(today, 2) }, { id: "r2", property_id: "p1", start: addDays(today, 3), end: addDays(today, 8) },
    { id: "r3", property_id: "p1", start: addDays(today, 9), end: addDays(today, 12) }, { id: "r4", property_id: "p2", start: addDays(today, 1), end: addDays(today, 5) },
    { id: "r5", property_id: "p2", start: addDays(today, 6), end: addDays(today, 9) }, { id: "r6", property_id: "p3", start: addDays(today, 4), end: addDays(today, 7) },
  ];
  const I = (o: any) => ({ id: uid(), description: "", agent_instructions: "", icon: "sparkle", timing: "arrivee", ask_time: false, max_qty: 1, property_ids: [], active: true, position: 0, category: "Services", min_nights: 0, lead_days: 1, date_from: null, date_to: null, check_turnover: false, time_slots: [] as any[], ...o });
  const items: any[] = [
    I({ name: "Arrivée anticipée", category: "Arrivée et départ", check_turnover: true, icon: "clock", price_cents: 1000, ask_time: true,
      time_slots: [{ time: "12:00", price_cents: 4000 }, { time: "13:00", price_cents: 3000 }, { time: "14:00", price_cents: 2000 }, { time: "15:00", price_cents: 1000 }], description: "Accédez au logement dès midi au lieu de 15 h.", agent_instructions: "Le ménage doit être entièrement terminé avant l'heure d'arrivée indiquée. En cas de retard, prévenir Matthis immédiatement." }),
    I({ name: "Départ tardif", category: "Arrivée et départ", check_turnover: true, icon: "clock", price_cents: 1500, timing: "depart", ask_time: true,
      time_slots: [{ time: "12:00", price_cents: 1500 }, { time: "13:00", price_cents: 2000 }, { time: "14:00", price_cents: 2500 }], description: "Profitez du logement jusqu'à 14 h le jour du départ.", agent_instructions: "Ne pas entrer dans le logement avant l'heure de départ indiquée. Le ménage commence après." }),
    I({ name: "Pack bienvenue", category: "Gourmandises", icon: "gift", price_cents: 1800, description: "Une bouteille de vin de la région, des chocolats et du café pour votre arrivée.", agent_instructions: "Prendre 1 bouteille de Côtes-du-Rhône et 1 boîte de chocolats dans le placard réserve. Disposer sur la table du séjour avec la carte de bienvenue. Photo du pack installé obligatoire." }),
    I({ name: "Lit bébé", category: "Confort", icon: "baby", price_cents: 1500, description: "Lit parapluie installé avec draps, pour les moins de 3 ans.", agent_instructions: "Lit parapluie dans le placard du couloir. Le monter dans la chambre, côté fenêtre. Drap housse bébé dans le sac blanc." }),
    I({ name: "Ménage en cours de séjour", category: "Services", min_nights: 4, icon: "sparkle", price_cents: 4500, timing: "sejour", ask_time: true, description: "Un ménage complet pendant votre séjour, avec changement des serviettes.", agent_instructions: "Ménage complet sans toucher aux affaires des voyageurs. Changer les serviettes, vider les poubelles, refaire les lits." }),
    I({ name: "Place de parking", category: "Services", icon: "car", price_cents: 1000, max_qty: 7, property_ids: ["p1", "p4"], description: "Place en sous-sol à 50 m, par nuit.", agent_instructions: "Laisser le bip du parking sur la table de l'entrée, avec le plan d'accès." }),
  ].map((x, i) => ({ ...x, position: i }));
  const line = (name: string, o: any, qty = 1, time: string | null = null, date?: string) => {
    const it = items.find((x) => x.name === name);
    const unit = it.time_slots?.length ? (it.time_slots.find((x: any) => x.time === time)?.price_cents ?? (() => { throw new Error(`Choisissez une heure pour « ${it.name} »`); })()) : it.price_cents;
    return { item_id: it.id, name: it.name, icon: it.icon, timing: it.timing, qty, unit_cents: unit, total_cents: unit * qty, date: date ?? (it.timing === "depart" ? o.departure : o.arrival), time, description: it.description, instructions: it.agent_instructions };
  };
  const O = (o: any, lines: [string, number?, string?, string?][]) => {
    const order = { id: uid(), guest_email: "", guest_phone: "", guest_note: "", status: "en_attente", paid_at: null, paid_by: null, signaled_at: null, decided_at: null, decided_by: null, refuse_reason: "", mission_ids: [] as string[], created_mission_ids: [] as string[], reservation_id: null, ...o };
    order.items = lines.map(([n, q, t, d]) => line(n, order, q ?? 1, t ?? null, d));
    order.total_cents = order.items.reduce((s: number, l: any) => s + l.total_cents, 0);
    return order;
  };
  const orders: any[] = [
    O({ reference: "SLP-7KQ4M", property_id: "p1", guest_name: "Julie Bernard", guest_email: "julie.bernard@example.fr", guest_phone: "06 45 12 78 90", arrival: addDays(today, 3), departure: addDays(today, 8), guest_note: "Nous arrivons en train, vers 13 h.", status: "signale", signaled_at: new Date(Date.now() - 1 * 3600e3).toISOString(), created_at: new Date(Date.now() - 3 * 3600e3).toISOString() },
      [["Pack bienvenue"], ["Arrivée anticipée", 1, "13:00"], ["Place de parking", 2]]),
    O({ reference: "SLP-H2D9R", property_id: "p2", guest_name: "Thomas Leroy", guest_email: "t.leroy@example.com", arrival: addDays(today, 12), departure: addDays(today, 15), created_at: new Date(Date.now() - 26 * 3600e3).toISOString() },
      [["Ménage en cours de séjour", 1, "11:00", addDays(today, 13)]]),
    O({ reference: "SLP-4XN7P", property_id: "p1", guest_name: "Marc Dubois", guest_phone: "07 81 22 45 10", arrival: today, departure: addDays(today, 2), guest_note: "Bébé de 8 mois.", created_at: new Date(Date.now() - 50 * 3600e3).toISOString() },
      [["Lit bébé"], ["Départ tardif", 1, "14:00"]]),
  ];
  const place = (o: any) => {
    const out = new Map<string, any>();
    for (const it of o.items) {
      const entry = { order_id: o.id, reference: o.reference, item_id: it.item_id, name: it.name, icon: it.icon, qty: it.qty, timing: it.timing, date: it.date, time: it.time, instructions: it.instructions || it.description, total_cents: it.total_cents, guest_name: o.guest_name, guest_note: o.guest_note, arrival: o.arrival, departure: o.departure };
      const live = missions.filter((m) => m.property_id === o.property_id && m.status !== "annulee");
      let m = it.timing === "depart" ? live.find((x) => x.kind === "menage" && x.date === o.departure)
        : it.timing === "arrivee" ? sorted(live.filter((x) => x.kind === "menage" && x.date <= o.arrival && x.date >= addDays(o.arrival, -14))).pop()
        : live.find((x) => x.date === it.date);
      let created = false;
      if (!m) {
        const date = it.date < today ? today : it.date;
        m = missions.find((x) => o.created_mission_ids.includes(x.id) && x.date === date);
        if (!m) {
          const p = properties.find((x) => x.id === o.property_id);
          m = M({ property_id: o.property_id, date, kind: "speciale", source: "manuel", title: `Upsell · ${o.guest_name}`, start_time: it.time ?? p.default_start, end_time: null, cleaner_id: p.cleaner_id, description: `Commande ${o.reference} payée par virement.`, upsells: [] });
          missions.push(m); o.created_mission_ids.push(m.id); created = true;
        }
      }
      m.upsells = [...(m.upsells ?? []).filter((u: any) => !(u.order_id === o.id && u.item_id === it.item_id)), entry];
      let moved: string | undefined;
      if (it.timing === "depart" && it.time && m.start_time && m.start_time < it.time) {
        const mins = (x: string) => +x.slice(0, 2) * 60 + +x.slice(3, 5), s = m.start_time;
        if (m.end_time) { const e = Math.min(1439, mins(it.time) + mins(m.end_time) - mins(s)); m.end_time = `${String(Math.floor(e / 60)).padStart(2, "0")}:${String(e % 60).padStart(2, "0")}`; }
        m.start_time = it.time; moved = `${s} → ${it.time}`;
      }
      const pl = out.get(m.id) ?? { mission_id: m.id, date: m.date, created, items: [] as string[], cleaner_id: m.cleaner_id };
      pl.items.push(it.qty > 1 ? `${it.name} ×${it.qty}` : it.name); if (moved) pl.moved = moved;
      out.set(m.id, pl);
    }
    o.mission_ids = [...out.keys()];
    return [...out.values()];
  };
  const unplace = (o: any) => {
    for (const m of missions.filter((x) => o.mission_ids.includes(x.id) || o.created_mission_ids.includes(x.id))) {
      m.upsells = (m.upsells ?? []).filter((u: any) => u.order_id !== o.id);
      if (o.created_mission_ids.includes(m.id) && !m.upsells.length && m.status === "a_faire") missions.splice(missions.indexOf(m), 1);
    }
    o.mission_ids = []; o.created_mission_ids = [];
  };
  const availableFor = (p: any, arrival: string, departure: string) => {
    const nights = Math.round((Date.parse(departure) - Date.parse(arrival)) / 86400000);
    const busyBefore = resv.some((r) => r.property_id === p.id && r.end === arrival), busyAfter = resv.some((r) => r.property_id === p.id && r.start === departure);
    return items.filter((i) => i.active && (!i.property_ids.length || i.property_ids.includes(p.id))).filter((i) => {
      const first = i.timing === "depart" ? departure : arrival, last = i.timing === "arrivee" ? arrival : departure;
      if (nights < i.min_nights || last < addDays(today, i.lead_days)) return false;
      if ((i.date_from && last < i.date_from) || (i.date_to && first > i.date_to)) return false;
      if (i.check_turnover && ((i.timing === "arrivee" && busyBefore) || (i.timing === "depart" && busyAfter))) return false;
      return true;
    });
  };
  const needResv = (p: any, b: any) => {
    if (b.resa) { const r = resv.find((x) => x.id === b.resa && x.property_id === p.id); if (!r) throw new Error("Cette réservation n'existe plus (modifiée ou annulée). Contactez notre équipe."); return r; }
    const list = resv.filter((r) => r.property_id === p.id && r.start === b.arrival && r.end === b.departure);
    if (!list.length) throw new Error("Aucune réservation n'a été trouvée pour les dates sélectionnées sur ce logement. Veuillez vérifier vos dates ou contacter notre équipe.");
    if (list.length > 1) throw new Error("Plusieurs réservations correspondent à ces dates sur ce logement. Pour éviter toute erreur, contactez notre équipe : elle vous enverra un lien personnel lié à votre réservation.");
    return list[0];
  };
  const pubItem = ({ agent_instructions, property_ids, active, position, min_nights, lead_days, date_from, date_to, check_turnover, ...i }: any) => i;
  const shop = (s: string) => { const p = properties.find((x) => x.public_id === s); if (!p) throw new Error("Ce lien n'est pas valable"); return p; };
  const pubOrder = (o: any) => {
    const pname = properties.find((x) => x.id === o.property_id)?.name ?? "";
    const plain = pname.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9 /-]/g, " ").replace(/\s+/g, " ").trim();
    const dd = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
    return { reference: o.reference, status: o.status, guest_name: o.guest_name, arrival: o.arrival, departure: o.departure, total_cents: o.total_cents, created_at: o.created_at,
      signaled_at: o.signaled_at, refuse_reason: o.status === "refusee" ? o.refuse_reason : "", property_name: pname, transfer_label: `${o.reference} ${plain} ${dd(o.arrival)}-${dd(o.departure)}`,
      items: o.items.map((i: any) => ({ name: i.name, icon: i.icon, qty: i.qty, unit_cents: i.unit_cents, total_cents: i.total_cents, original_cents: i.original_cents ?? null, date: i.date, time: i.time })) };
  };
  const pubBank = (o?: any) => (!o || ["en_attente", "signale"].includes(o.status) ? { holder: bank.holder, iban: bank.iban, bic: bank.bic, note: bank.note } : null);
  const cityOf = (a: string) => /\b\d{5}\s+([^,\n]+)/.exec(a)?.[1].trim() ?? "";
  Object.assign(A, {
    upsell_overview: () => ({
      today, items: [...items].sort((a, b) => a.position - b.position),
      orders: [...orders].sort((a, b) => b.created_at.localeCompare(a.created_at)).map((o) => ({ ...o, property: { id: o.property_id, name: properties.find((p) => p.id === o.property_id)?.name }, reservation: (() => { const r = resv.find((x) => x.id === o.reservation_id); return r ? { id: r.id, start: r.start, end: r.end, match: r.start === o.arrival && r.end === o.departure ? "exacte" : "proche" } : null; })() })),
      properties: properties.map((p) => ({ id: p.id, name: p.name, public_id: p.public_id, city: cityOf(p.address) })),
      reservations: resv, bank, can_edit_bank: true,
    }),
    upsell_item_save: (b: any) => {
      if (!b.name) throw new Error("Donne un nom à la prestation");
      const row = { time_slots: b.time_slots ?? [], category: b.category ?? "", min_nights: b.min_nights ?? 0, lead_days: b.lead_days ?? 0, date_from: b.date_from ?? null, date_to: b.date_to ?? null, check_turnover: !!b.check_turnover, name: b.name, price_cents: b.price_cents, description: b.description, agent_instructions: b.agent_instructions, icon: b.icon, timing: b.timing, ask_time: !!b.ask_time, max_qty: b.max_qty, property_ids: b.property_ids ?? [], active: b.active !== false };
      const it = items.find((x) => x.id === b.id); if (it) Object.assign(it, row); else items.push(I({ ...row, position: items.length }));
      return { ok: true };
    },
    upsell_link_new: (b: any) => { const p = properties.find((x) => x.id === b.property_id); p.public_id = "demo-" + p.id + "-" + uid().slice(0, 4); return { public_id: p.public_id }; },
    upsell_item_delete: (b: any) => { items.splice(items.findIndex((x) => x.id === b.id), 1); return { ok: true }; },
    upsell_settings_save: (b: any) => { Object.assign(bank, { holder: b.holder, iban: String(b.iban).replace(/\s+/g, "").toUpperCase().replace(/(.{4})/g, "$1 ").trim(), bic: b.bic, note: b.note, intro: b.intro }); return { bank }; },
    upsell_order_confirm: (b: any) => {
      const o = orders.find((x) => x.id === b.id); if (o.status === "planifiee") unplace(o);
      const placements = place(o); o.status = "planifiee"; o.paid_at ??= new Date().toISOString(); o.paid_by ??= "Matthis"; o.decided_at = new Date().toISOString(); o.decided_by = "Matthis";
      return { placements };
    },
    upsell_order_cancel: (b: any) => { const o = orders.find((x) => x.id === b.id); unplace(o); o.status = "annulee"; return { ok: true }; },
    upsell_order_delete: (b: any) => { orders.splice(orders.findIndex((x) => x.id === b.id), 1); return { ok: true }; },
    public_shop_get: (b: any) => { const p = shop(b.shop); const st = b.resa ? needResv(p, b) : null; return { shop: { stay: st ? { arrival: st.start, departure: st.end } : null, property: { name: p.name, city: cityOf(p.address), photo_url: p.photo_url }, brand: acc.name, intro: bank.intro, can_pay: true, today, has_items: items.some((i) => i.active) } }; },
    public_shop_items: (b: any) => { const p = shop(b.shop); if (!b.arrival || !b.departure || b.departure <= b.arrival) throw new Error("Vérifiez vos dates de séjour"); needResv(p, b); return { items: availableFor(p, b.arrival, b.departure).map(pubItem) }; },
    public_order_create: (b: any) => {
      const p = shop(b.shop);
      if (!b.arrival || !b.departure) throw new Error("Indique tes dates d'arrivée et de départ");
      if (b.departure <= b.arrival) throw new Error("La date de départ doit être après l'arrivée");
      if (!b.guest_name) throw new Error("Indique ton nom");
      if (!b.guest_email && !b.guest_phone) throw new Error("Indique un e-mail ou un téléphone pour qu'on puisse te joindre");
      if (!b.items?.length) throw new Error("Choisis au moins une prestation");
      const o = O({ reference: "SLP-" + uid().slice(0, 5).toUpperCase(), property_id: p.id, guest_name: b.guest_name, guest_email: b.guest_email ?? "", guest_phone: b.guest_phone ?? "", arrival: b.arrival, departure: b.departure, guest_note: b.guest_note ?? "", created_at: new Date().toISOString() }, []);
      const rv = needResv(p, b);
      const avail = availableFor(p, b.arrival, b.departure);
      o.items = b.items.map((w: any) => { const it = avail.find((x) => x.id === w.item_id); if (!it) throw new Error("Une des options n'est pas disponible pour ces dates, recharge la page"); if (it.ask_time && !w.time) throw new Error(`Choisis une heure pour « ${it.name} »`); if (it.timing === "sejour" && !w.date) throw new Error(`Choisis un jour pendant ton séjour pour « ${it.name} »`); return line(it.name, o, w.qty ?? 1, w.time ?? null, it.timing === "sejour" ? w.date : undefined); });
      o.total_cents = o.items.reduce((s: number, l: any) => s + l.total_cents, 0);
      if (b.expected_total_cents != null && b.expected_total_cents !== o.total_cents) throw new Error("Les tarifs viennent d'être mis à jour : vérifiez le nouveau total, puis validez à nouveau.");
      o.reservation_id = rv.id;
      orders.push(o);
      return { order: pubOrder(o), bank: pubBank(o) };
    },
    public_order_get: (b: any) => { const o = orders.find((x) => x.reference === String(b.reference).toUpperCase()); if (!o) throw new Error("Commande introuvable"); return { order: pubOrder(o), bank: pubBank(o) }; },
    public_order_signal: (b: any) => { const o = orders.find((x) => x.reference === String(b.reference).toUpperCase()); if (o.status === "en_attente") { o.status = "signale"; o.signaled_at = new Date().toISOString(); } return { order: pubOrder(o), bank: pubBank(o) }; },
    upsell_order_prices: (b: any) => {
      const o = orders.find((x) => x.id === b.id);
      o.items = o.items.map((it: any, k: number) => {
        const v = Number(b.prices[k]); const original = it.original_cents ?? it.total_cents;
        const line = { ...it, total_cents: v, unit_cents: Math.round(v / Math.max(1, it.qty)) };
        if (v === original) delete line.original_cents; else line.original_cents = original;
        return line;
      });
      o.total_cents = o.items.reduce((s: number, l: any) => s + l.total_cents, 0);
      for (const m of missions) if (m.upsells?.length) m.upsells = m.upsells.map((u: any) => {
        if (u.order_id !== o.id) return u; const l = o.items.find((x: any) => x.item_id === u.item_id); return l ? { ...u, total_cents: l.total_cents } : u;
      });
      return { total_cents: o.total_cents };
    },
    upsell_order_refuse: (b: any) => { const o = orders.find((x) => x.id === b.id); if (o.status === "planifiee") unplace(o); Object.assign(o, { status: "refusee", refuse_reason: b.reason ?? "", decided_at: new Date().toISOString(), decided_by: "Matthis" }); return { ok: true }; },
  });
  for (const o of orders) o.reservation_id = resv.find((r) => r.property_id === o.property_id && r.start === o.arrival && r.end === o.departure)?.id ?? null;
  // La commande de Marc Dubois est déjà payée et placée sur le planning
  A.upsell_order_confirm({ id: orders[2].id });
  orders[2].paid_at = new Date(Date.now() - 40 * 3600e3).toISOString();

  // Mois précédent déjà payé, pour l'historique
  for (const c of cleaners) { const m = prevMonth(monthOf(today)); const a = A.compta_month({ month: m }).agents.find((x: any) => x.id === c.id); if (a.total_cents) A.compta_pay({ cleaner_id: c.id, month: m }); }
  payments.forEach((p) => (p.paid_at = new Date(+p.month.slice(0, 4), +p.month.slice(5), 3, 10).toISOString()));

  return async (action, body) => {
    await wait();
    const fn = A[action];
    if (!fn) throw new Error(`Action inconnue en démo : ${action}`);
    return clone(fn(body));
  };
}
