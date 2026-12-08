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
    { id: "c1", name: "Laetitia Moreau", phone: "06 11 22 33 44", token: "demo-agent-laetitia", property_ids: ["p1", "p2", "p3"], departments: ["69", "42", "01"] },
    { id: "c2", name: "Sophie Martin", phone: "06 55 66 77 88", token: "demo-agent-sophie", property_ids: ["p3", "p4"], departments: ["69"] },
  ];
  const base = { account_id: "acc1", checklist: DEFAULT_CHECKLIST, consumables: DEFAULT_CONSUMABLES, ical_urls: ["https://www.airbnb.fr/calendar/ical/123456.ics?s=demo"], last_sync_at: new Date().toISOString(), last_sync_error: null as string | null };
  const properties: any[] = [
    { ...base, id: "p1", name: "T2 rue du 1er Mai", address: "12 rue Paul Bert, 69003 Lyon", department: "69", photo_url: photoOf(150, "T2 rue du 1er Mai"), default_start: "11:00", default_end: "14:00", cleaner_id: "c1",
      notes: "Linge sale dans le grand sac bleu de l'entrée.\nLocal poubelles au fond de la cour, à droite.", access_info: "Boîte à clés à gauche de la porte : code 2580.\nDigicode immeuble : B4712. 2e étage, porte de droite.", equipment: "Aspirateur et serpillière dans le placard de l'entrée.\nProduits sous l'évier.", stock: { "Papier toilette": 6, "Sacs poubelle": 2, "Éponges": 1, "Café / thé": 4, "Draps": 3, "Serviettes de bain": 5 } },
    { ...base, id: "p2", name: "Studio Jean-Jaurès", address: "4 place Jean-Jaurès, 42000 Saint-Étienne", department: "42", photo_url: photoOf(30, "Studio Jean-Jaurès"), default_start: "10:30", default_end: "12:30", cleaner_id: "c1",
      notes: "Bien aérer : odeur de friture si la fenêtre reste fermée.", access_info: "Clés chez le caviste en bas (ouvert dès 9h30).", equipment: "", stock: { "Papier toilette": 2, "Lessive": 1 } },
    { ...base, id: "p3", name: "Maison des Écluses", address: "8 quai des Écluses, 01000 Bourg-en-Bresse", department: "01", photo_url: null, default_start: "10:00", default_end: "15:00", cleaner_id: "c2", ical_urls: [], notes: "", access_info: "Portail : 0409#", equipment: "Lave-linge dans le garage.", stock: {} },
    { ...base, id: "p4", name: "Duplex Croix-Rousse", address: "21 montée de la Grande-Côte, 69001 Lyon", department: "69", photo_url: null, default_start: "10:00", default_end: "13:00", cleaner_id: "c2", ical_urls: [], notes: "", access_info: "", equipment: "", stock: {} },
  ];
  const M = (o: any) => ({
    id: uid(), cleaner_id: "c1", status: "a_faire", kind: "menage", title: null, description: "", checklist: [], checklist_state: {}, require_photo: true,
    source: "ical", guest_label: null, comment: "", started_at: null, finished_at: null, photos: [] as any[], ...o,
    start_time: o.start_time ?? properties.find((p) => p.id === o.property_id).default_start, end_time: o.end_time ?? properties.find((p) => p.id === o.property_id).default_end,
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
      properties: properties.filter((p) => !me || me.property_ids.includes(p.id)).map((p) => propLite(p.id)), departments: me?.departments ?? [] }),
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

    dashboard: () => ({ today, properties: clone(properties), cleaners: clone(cleaners), missions: sorted(missions).map(shape), reports: reports.map(shapeR), admin_token: "demo-admin" }),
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
      const row = { name: b.name, address: b.address, department: b.department || null, ical_urls: b.ical_urls, default_start: b.default_start, default_end: b.default_end, cleaner_id: b.cleaner_id || null, checklist: b.checklist, consumables: b.consumables, notes: b.notes, access_info: b.access_info, equipment: b.equipment };
      let p = properties.find((x) => x.id === b.id);
      if (p) Object.assign(p, row); else { p = { ...base, ...row, id: uid(), photo_url: null, stock: {} }; properties.push(p); }
      const ag = cleaners.find((x) => x.id === row.cleaner_id); if (ag && !ag.property_ids.includes(p.id)) ag.property_ids.push(p.id);
      return { id: p.id, sync: p.ical_urls.length ? { property: p.name, created: 0, updated: 0, cancelled: 0, error: null } : null };
    },
    property_delete: (b) => { properties.splice(properties.findIndex((p) => p.id === b.id), 1); return { ok: true }; },
    property_photo: (b) => { properties.find((p) => p.id === b.id).photo_url = b.data; return { ok: true }; },
    cleaner_save: (b) => {
      if (!b.name) throw new Error("Donne le prénom et le nom de l'agent");
      let c = cleaners.find((x) => x.id === b.id);
      if (c) Object.assign(c, { name: b.name, phone: b.phone }); else { c = { id: uid(), name: b.name, phone: b.phone, token: "demo-" + uid(), property_ids: [], departments: [] }; cleaners.push(c); }
      if (Array.isArray(b.departments)) c.departments = [...b.departments].sort();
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
    accounts_list: () => ({ accounts: accounts.map((a) => ({ ...a, n_props: a.id === "acc1" ? properties.length : 2, n_agents: a.id === "acc1" ? cleaners.length : 1, n_missions_30j: a.id === "acc1" ? missions.length : 7 })) }),
    account_save: (b) => { const a = accounts.find((x) => x.id === b.id); if (a && "active" in b) a.active = b.active; else if (a) Object.assign(a, b); else accounts.push({ id: uid(), name: b.name, owner_name: b.owner_name, contact: b.contact, notes: b.notes, is_owner: false, active: true, created_at: new Date().toISOString(), admin_token: "demo-" + uid() }); return { ok: true }; },
    account_new_link: (b) => { accounts.find((x) => x.id === b.id)!.admin_token = "demo-" + uid(); return { ok: true }; },
  };

  return async (action, body) => {
    await wait();
    const fn = A[action];
    if (!fn) throw new Error(`Action inconnue en démo : ${action}`);
    return clone(fn(body));
  };
}
