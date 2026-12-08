// Actions de l'application Ménage (agent + gestionnaire).
import {
  addDays, db, isDate, isTime, lines, must, PHOTO_RETENTION_DAYS, removeFiles, signUrls, str, today,
  uploadDataUrl, UserError, uuidOrNull,
} from "./lib.ts";
import { currentToken, issueToken, requireAdmin, requireOwner, type Ctx } from "./auth.ts";
import { notify } from "./push.ts";
import { syncAccount, syncProperty } from "./ical.ts";

type Body = Record<string, any>;
type Action = (ctx: Ctx, b: Body) => Promise<unknown>;

const PROP_COLS = "id, name, address, photo_path, checklist, consumables, notes, access_info, equipment, stock";
const MISSION_COLS = `id, property_id, cleaner_id, date, start_time, end_time, status, kind, title, description,
  checklist, checklist_state, require_photo, source, guest_label, comment, started_at, finished_at, created_at,
  property:properties(${PROP_COLS}), cleaner:cleaners(id, name)`;
const frShort = (iso: string) =>
  new Date(iso + "T12:00:00Z").toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

// ------------------------------------------------------------ mise en forme

async function shapeMissions(rows: any[]) {
  const propIds = [...new Set(rows.map((m) => m.property_id))];
  const minDate = rows.reduce((a, m) => (m.date < a ? m.date : a), "9999-12-31");
  const { data: res } = propIds.length
    ? await db.from("reservations").select("property_id, start_date").in("property_id", propIds).gte("start_date", minDate).order("start_date")
    : { data: [] };
  const urls = await signUrls(rows.map((m) => m.property?.photo_path));
  return rows.map((m) => {
    const next = (res ?? []).find((r) => r.property_id === m.property_id && r.start_date >= m.date);
    const p = m.property ? { ...m.property, photo_url: urls[m.property.photo_path] ?? null } : null;
    if (p) delete p.photo_path;
    return {
      ...m, start_time: m.start_time?.slice(0, 5) ?? null, end_time: m.end_time?.slice(0, 5) ?? null,
      next_checkin: next?.start_date ?? null, property: p,
    };
  });
}

async function shapeReports(rows: any[]) {
  const urls = await signUrls(rows.flatMap((r) => r.photo_paths ?? []));
  return rows.map(({ photo_paths, ...r }) => ({
    ...r, photos: (photo_paths ?? []).map((p: string) => ({ id: p, url: urls[p] })).filter((p: any) => p.url),
  }));
}
const REPORT_COLS = "id, type, title, comment, items, photo_paths, status, created_at, mission_id, property:properties(id, name), cleaner:cleaners(id, name)";

async function missionFor(ctx: Ctx, id: string) {
  const m = must(await db.from("missions").select(MISSION_COLS).eq("id", id).eq("account_id", ctx.accountId).maybeSingle()) as any;
  if (!m) throw new UserError("Mission introuvable", 404);
  if (ctx.role === "cleaner" && m.cleaner_id !== ctx.cleanerId) throw new UserError("Cette mission ne t'est pas attribuée", 403);
  return m;
}

async function missionDetail(ctx: Ctx, id: string) {
  const [m] = await shapeMissions([await missionFor(ctx, id)]);
  const { data: ph } = await db.from("photos").select("id, kind, room, path, created_at").eq("mission_id", id).order("created_at");
  const urls = await signUrls((ph ?? []).map((p) => p.path));
  const { data: rep } = await db.from("reports").select(REPORT_COLS).eq("mission_id", id).order("created_at", { ascending: false });
  return {
    ...m,
    photos: (ph ?? []).map(({ path, ...p }) => ({ ...p, url: urls[path] })),
    reports: await shapeReports(rep ?? []),
  };
}

async function startIfNeeded(m: any) {
  if (m.status === "a_faire") {
    await db.from("missions").update({ status: "en_cours", started_at: m.started_at ?? new Date().toISOString() }).eq("id", m.id);
  }
}

// ------------------------------------------------------------ actions communes

export const common: Record<string, Action> = {
  async whoami(ctx) {
    return {
      role: ctx.role, name: ctx.name,
      account: { name: ctx.account.name, owner_name: ctx.account.owner_name, is_owner: ctx.account.is_owner },
      emergency: { name: ctx.account.emergency_name || ctx.account.owner_name, phone: ctx.account.emergency_phone },
    };
  },

  async mission_get(ctx, b) { return { mission: await missionDetail(ctx, b.id) }; },
};

// ------------------------------------------------------------ agent

export const agent: Record<string, Action> = {
  async my_missions(ctx) {
    const t = today();
    let q = db.from("missions").select(MISSION_COLS).eq("account_id", ctx.accountId)
      .or(`date.gte.${addDays(t, -45)},status.eq.en_cours`).order("date").order("start_time");
    if (ctx.role === "cleaner") q = q.eq("cleaner_id", ctx.cleanerId!);
    const rows = must(await q) as any[];
    let rq = db.from("reports").select("id", { count: "exact", head: true })
      .eq("account_id", ctx.accountId).eq("status", "nouveau");
    if (ctx.role === "cleaner") rq = rq.eq("cleaner_id", ctx.cleanerId!);
    const { count } = await rq;
    return { today: t, missions: await shapeMissions(rows), open_reports: count ?? 0 };
  },

  async mission_start(ctx, b) {
    const m = await missionFor(ctx, b.id);
    if (["terminee", "validee", "annulee"].includes(m.status)) throw new UserError("Cette mission est déjà close");
    await startIfNeeded(m);
    return { mission: await missionDetail(ctx, m.id) };
  },

  async checklist_update(ctx, b) {
    const m = await missionFor(ctx, b.id);
    if (["terminee", "validee"].includes(m.status)) throw new UserError("Mission terminée : la checklist est verrouillée");
    const state: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(b.state ?? {})) if (v) state[str(k, 400)] = true;
    await db.from("missions").update({ checklist_state: state }).eq("id", m.id);
    await startIfNeeded(m);
    return { ok: true };
  },

  async mission_finish(ctx, b) {
    const m = await missionFor(ctx, b.id);
    if (!["a_faire", "en_cours"].includes(m.status)) throw new UserError("Cette mission ne peut plus être terminée");
    if (m.require_photo) {
      const { count } = await db.from("photos").select("id", { count: "exact", head: true }).eq("mission_id", m.id).eq("kind", "apres");
      if (!count) throw new UserError("Ajoute au moins une photo « après » pour terminer");
    }
    const now = new Date().toISOString();
    await db.from("missions").update({
      status: "terminee", finished_at: now, started_at: m.started_at ?? now, comment: str(b.comment, 2000),
    }).eq("id", m.id);
    const what = m.kind === "speciale" ? m.title : "Ménage";
    await notify({ accountId: ctx.accountId, admins: true },
      { title: `${what} terminé`, body: `${m.property?.name} · ${ctx.name}`, tag: m.id });
    return { mission: await missionDetail(ctx, m.id) };
  },

  async photo_add(ctx, b) {
    const m = await missionFor(ctx, b.id);
    if (["terminee", "validee", "annulee"].includes(m.status)) throw new UserError("Mission close : impossible d'ajouter des photos");
    const kind = b.kind === "apres" ? "apres" : "avant";
    const path = await uploadDataUrl(`missions/${m.id}`, b.data);
    must(await db.from("photos").insert({ mission_id: m.id, kind, room: str(b.room, 80) || null, path }));
    await startIfNeeded(m);
    return { mission: await missionDetail(ctx, m.id) };
  },

  async photo_delete(ctx, b) {
    const m = await missionFor(ctx, b.mission_id);
    if (["terminee", "validee"].includes(m.status) && ctx.role !== "admin") throw new UserError("Mission terminée : photos verrouillées");
    const { data: p } = await db.from("photos").select("id, path").eq("id", b.id).eq("mission_id", m.id).maybeSingle();
    if (p) { await db.from("photos").delete().eq("id", p.id); await removeFiles([p.path]); }
    return { mission: await missionDetail(ctx, m.id) };
  },

  async stock_set(ctx, b) {
    const p = must(await db.from("properties").select("id, stock").eq("id", b.property_id).eq("account_id", ctx.accountId).maybeSingle()) as any;
    if (!p) throw new UserError("Logement introuvable", 404);
    const stock = { ...(p.stock ?? {}), [str(b.item, 120)]: Math.max(0, Math.min(999, Math.round(Number(b.qty) || 0))) };
    await db.from("properties").update({ stock }).eq("id", p.id);
    return { stock };
  },

  async report_create(ctx, b) {
    const prop = must(await db.from("properties").select("id, name").eq("id", b.property_id).eq("account_id", ctx.accountId).maybeSingle()) as any;
    if (!prop) throw new UserError("Logement introuvable", 404);
    let missionId: string | null = uuidOrNull(b.mission_id);
    if (missionId) { const m = await missionFor(ctx, missionId).catch(() => null); missionId = m ? m.id : null; }
    const photos: string[] = [];
    for (const d of (b.photos ?? []).slice(0, 6)) photos.push(await uploadDataUrl(`reports/${prop.id}`, d));
    const type = ["equipement", "proprete", "degradation", "autre", "linge", "consommable", "casse"].includes(b.type) ? b.type : "autre";
    const title = str(b.title, 160);
    if (!title) throw new UserError("Donne un titre au signalement");
    must(await db.from("reports").insert({
      account_id: ctx.accountId, property_id: prop.id, mission_id: missionId, cleaner_id: ctx.cleanerId,
      type, title, comment: str(b.comment, 3000), items: lines(b.items, 60), photo_paths: photos,
    }));
    await notify({ accountId: ctx.accountId, admins: true },
      { title: `Signalement · ${prop.name}`, body: `${title}${ctx.role === "cleaner" ? " (" + ctx.name + ")" : ""}`, tag: "report" });
    return { ok: true };
  },

  async my_reports(ctx) {
    let q = db.from("reports").select(REPORT_COLS).eq("account_id", ctx.accountId).order("created_at", { ascending: false }).limit(60);
    if (ctx.role === "cleaner") q = q.eq("cleaner_id", ctx.cleanerId!);
    return { reports: await shapeReports(must(await q) as any[]) };
  },
};

// ------------------------------------------------------------ gestionnaire

async function propsOf(ctx: Ctx) {
  const rows = must(await db.from("properties").select("*").eq("account_id", ctx.accountId).eq("active", true).order("name")) as any[];
  const urls = await signUrls(rows.map((p) => p.photo_path));
  return rows.map(({ photo_path, ...p }) => ({
    ...p, photo_url: urls[photo_path] ?? null, default_start: p.default_start.slice(0, 5), default_end: p.default_end.slice(0, 5),
  }));
}
async function cleanersOf(ctx: Ctx) {
  const rows = must(await db.from("cleaners").select("id, name, phone").eq("account_id", ctx.accountId).eq("active", true).order("name")) as any[];
  return Promise.all(rows.map(async (c) => ({ ...c, token: await currentToken(ctx.accountId, "cleaner", c.id) })));
}

export const admin: Record<string, Action> = {
  async dashboard(ctx) {
    requireAdmin(ctx);
    const t = today();
    const [properties, cleaners, missions, reports] = await Promise.all([
      propsOf(ctx), cleanersOf(ctx),
      db.from("missions").select(MISSION_COLS).eq("account_id", ctx.accountId)
        .or(`date.gte.${addDays(t, -60)},status.in.(en_cours,terminee)`).order("date").order("start_time")
        .then((r) => shapeMissions(must(r) as any[])),
      db.from("reports").select(REPORT_COLS).eq("account_id", ctx.accountId).order("created_at", { ascending: false }).limit(200)
        .then((r) => shapeReports(must(r) as any[])),
    ]);
    return { today: t, properties, cleaners, missions, reports, admin_token: ctx.token };
  },

  async sync_now(ctx) { requireAdmin(ctx); return { results: await syncAccount(ctx.accountId) }; },

  async mission_save(ctx, b) {
    requireAdmin(ctx);
    const prop = must(await db.from("properties").select("id, name").eq("id", b.property_id).eq("account_id", ctx.accountId).maybeSingle()) as any;
    if (!prop) throw new UserError("Choisis un logement");
    if (!isDate(b.date)) throw new UserError("Date invalide");
    const kind = b.kind === "speciale" ? "speciale" : "menage";
    const title = kind === "speciale" ? str(b.title, 160) : null;
    if (kind === "speciale" && !title) throw new UserError("Donne un intitulé à la mission");
    const cleanerId = uuidOrNull(b.cleaner_id);
    if (cleanerId) {
      const { data: c } = await db.from("cleaners").select("id").eq("id", cleanerId).eq("account_id", ctx.accountId).maybeSingle();
      if (!c) throw new UserError("Agent introuvable");
    }
    const row: Record<string, unknown> = {
      date: b.date, start_time: isTime(b.start_time) ? b.start_time : null, end_time: isTime(b.end_time) ? b.end_time : null,
      cleaner_id: cleanerId, kind, title, description: str(b.description, 4000), checklist: lines(b.checklist),
      require_photo: b.require_photo !== false,
    };
    let id = uuidOrNull(b.id);
    let notifyCleaner = cleanerId;
    if (id) {
      const old = await missionFor(ctx, id);
      if (b.status && ["a_faire", "en_cours", "terminee", "validee", "annulee"].includes(b.status)) row.status = b.status;
      if (old.cleaner_id === cleanerId && old.date === b.date) notifyCleaner = null;
      must(await db.from("missions").update(row).eq("id", id));
    } else {
      const ins = must(await db.from("missions").insert({
        ...row, account_id: ctx.accountId, property_id: prop.id, source: "manuel",
      }).select("id").single()) as any;
      id = ins.id;
    }
    if (notifyCleaner) {
      await notify({ accountId: ctx.accountId, cleanerId: notifyCleaner }, {
        title: kind === "speciale" ? "Nouvelle mission" : "Nouveau ménage",
        body: `${title ? title + " · " : ""}${prop.name} · ${frShort(b.date)}`, tag: id!,
      });
    }
    return { mission: await missionDetail(ctx, id!) };
  },

  async mission_delete(ctx, b) {
    requireAdmin(ctx);
    const m = await missionFor(ctx, b.id);
    if (m.source !== "manuel") throw new UserError("Un ménage issu du calendrier ne se supprime pas : annule-le à la place");
    const { data: ph } = await db.from("photos").select("path").eq("mission_id", m.id);
    await removeFiles((ph ?? []).map((p) => p.path));
    await db.from("missions").delete().eq("id", m.id);
    if (m.cleaner_id && m.status === "a_faire") {
      await notify({ accountId: ctx.accountId, cleanerId: m.cleaner_id }, { title: "Mission supprimée", body: `${m.property?.name} · ${frShort(m.date)}` });
    }
    return { ok: true };
  },

  async mission_validate(ctx, b) {
    requireAdmin(ctx);
    const m = await missionFor(ctx, b.id);
    if (m.status !== "terminee") throw new UserError("Seule une mission terminée peut être validée");
    await db.from("missions").update({ status: "validee" }).eq("id", m.id);
    return { mission: await missionDetail(ctx, m.id) };
  },

  async mission_reopen(ctx, b) {
    requireAdmin(ctx);
    const m = await missionFor(ctx, b.id);
    await db.from("missions").update({ status: "en_cours", finished_at: null }).eq("id", m.id);
    if (m.cleaner_id) await notify({ accountId: ctx.accountId, cleanerId: m.cleaner_id }, { title: "Mission rouverte", body: `${m.property?.name} · à reprendre`, tag: m.id });
    return { mission: await missionDetail(ctx, m.id) };
  },

  async report_update(ctx, b) {
    requireAdmin(ctx);
    must(await db.from("reports").update({ status: b.status === "traite" ? "traite" : "nouveau" }).eq("id", b.id).eq("account_id", ctx.accountId));
    return { ok: true };
  },

  async archive(ctx) {
    requireAdmin(ctx);
    const since = addDays(today(), -PHOTO_RETENTION_DAYS);
    const rows = must(await db.from("missions").select(MISSION_COLS).eq("account_id", ctx.accountId)
      .in("status", ["terminee", "validee"]).gte("date", since).order("date", { ascending: false })) as any[];
    const ids = rows.map((m) => m.id);
    const { data: ph } = ids.length ? await db.from("photos").select("mission_id, kind").in("mission_id", ids) : { data: [] };
    const missions = (await shapeMissions(rows)).map((m) => ({
      ...m,
      n_avant: (ph ?? []).filter((p) => p.mission_id === m.id && p.kind === "avant").length,
      n_apres: (ph ?? []).filter((p) => p.mission_id === m.id && p.kind === "apres").length,
      purge_on: addDays(m.date, PHOTO_RETENTION_DAYS + 1),
    }));
    return { missions, retention_days: PHOTO_RETENTION_DAYS };
  },

  async recap(ctx, b) {
    requireAdmin(ctx);
    if (!/^\d{4}-\d{2}$/.test(b.month ?? "")) throw new UserError("Mois invalide");
    const [y, mo] = b.month.split("-").map(Number);
    const end = new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10);
    const rows = must(await db.from("missions").select(MISSION_COLS).eq("account_id", ctx.accountId)
      .in("status", ["terminee", "validee"]).gte("date", `${b.month}-01`).lte("date", end).order("date")) as any[];
    return { missions: await shapeMissions(rows) };
  },

  // ---- logements
  async property_save(ctx, b) {
    requireAdmin(ctx);
    const name = str(b.name, 120);
    if (!name) throw new UserError("Donne un nom au logement");
    const urls = lines(b.ical_urls, 10);
    for (const u of urls) if (!/^(https?|webcal):\/\//i.test(u)) throw new UserError(`Lien de calendrier invalide : ${u}`);
    const cleanerId = uuidOrNull(b.cleaner_id);
    const row = {
      name, address: str(b.address, 300), ical_urls: urls.map((u) => u.replace(/^webcal:/i, "https:")),
      default_start: isTime(b.default_start) ? b.default_start : "10:00", default_end: isTime(b.default_end) ? b.default_end : "16:00",
      cleaner_id: cleanerId, checklist: lines(b.checklist), consumables: lines(b.consumables, 80),
      notes: str(b.notes), access_info: str(b.access_info), equipment: str(b.equipment),
    };
    let id = uuidOrNull(b.id);
    if (id) {
      must(await db.from("properties").update(row).eq("id", id).eq("account_id", ctx.accountId));
      if (b.apply_cleaner) {
        await db.from("missions").update({ cleaner_id: cleanerId, start_time: row.default_start, end_time: row.default_end })
          .eq("property_id", id).eq("source", "ical").eq("status", "a_faire").gte("date", today());
      }
    } else {
      id = (must(await db.from("properties").insert({ ...row, account_id: ctx.accountId }).select("id").single()) as any).id;
    }
    const sync = urls.length ? await syncProperty(id!) : null;
    return { id, sync };
  },

  async property_delete(ctx, b) {
    requireAdmin(ctx);
    must(await db.from("properties").update({ active: false, ical_urls: [] }).eq("id", b.id).eq("account_id", ctx.accountId));
    await db.from("missions").update({ status: "annulee" }).eq("property_id", b.id).eq("status", "a_faire").gte("date", today());
    return { ok: true };
  },

  async property_photo(ctx, b) {
    requireAdmin(ctx);
    const p = must(await db.from("properties").select("id, photo_path").eq("id", b.id).eq("account_id", ctx.accountId).maybeSingle()) as any;
    if (!p) throw new UserError("Logement introuvable", 404);
    const path = await uploadDataUrl(`properties/${p.id}`, b.data);
    await db.from("properties").update({ photo_path: path }).eq("id", p.id);
    if (p.photo_path) await removeFiles([p.photo_path]);
    return { ok: true };
  },

  // ---- agents
  async cleaner_save(ctx, b) {
    requireAdmin(ctx);
    const name = str(b.name, 100);
    if (!name) throw new UserError("Donne le prénom et le nom de l'agent");
    const row = { name, phone: str(b.phone, 40) };
    const id = uuidOrNull(b.id);
    if (id) { must(await db.from("cleaners").update(row).eq("id", id).eq("account_id", ctx.accountId)); return { id }; }
    const c = must(await db.from("cleaners").insert({ ...row, account_id: ctx.accountId }).select("id").single()) as any;
    await issueToken(ctx.accountId, "cleaner", c.id, false);
    return { id: c.id };
  },
  async cleaner_delete(ctx, b) {
    requireAdmin(ctx);
    must(await db.from("cleaners").update({ active: false }).eq("id", b.id).eq("account_id", ctx.accountId));
    await db.from("access_tokens").update({ revoked: true }).eq("cleaner_id", b.id);
    await db.from("push_subscriptions").delete().eq("cleaner_id", b.id);
    return { ok: true };
  },
  async cleaner_new_link(ctx, b) {
    requireAdmin(ctx);
    const { data: c } = await db.from("cleaners").select("id").eq("id", b.id).eq("account_id", ctx.accountId).maybeSingle();
    if (!c) throw new UserError("Agent introuvable", 404);
    await db.from("push_subscriptions").delete().eq("cleaner_id", c.id);
    return { token: await issueToken(ctx.accountId, "cleaner", c.id) };
  },

  // ---- réglages
  async settings_save(ctx, b) {
    requireAdmin(ctx);
    const row: Record<string, string> = {};
    if ("name" in b) { row.name = str(b.name, 120); if (!row.name) throw new UserError("Le nom de l'entreprise est obligatoire"); }
    if ("owner_name" in b) row.owner_name = str(b.owner_name, 80);
    if ("emergency_name" in b) row.emergency_name = str(b.emergency_name, 80);
    if ("emergency_phone" in b) row.emergency_phone = str(b.emergency_phone, 40);
    must(await db.from("accounts").update(row).eq("id", ctx.accountId));
    return { ok: true };
  },

  // ---- comptes clients (propriétaire de la plateforme uniquement)
  async accounts_list(ctx) {
    requireOwner(ctx);
    const accs = must(await db.from("accounts").select("*").order("is_owner", { ascending: false }).order("created_at")) as any[];
    const since = addDays(today(), -30);
    const out = [];
    for (const a of accs) {
      const [p, c, m] = await Promise.all([
        db.from("properties").select("id", { count: "exact", head: true }).eq("account_id", a.id).eq("active", true),
        db.from("cleaners").select("id", { count: "exact", head: true }).eq("account_id", a.id).eq("active", true),
        db.from("missions").select("id", { count: "exact", head: true }).eq("account_id", a.id).gte("date", since),
      ]);
      out.push({ ...a, n_props: p.count ?? 0, n_agents: c.count ?? 0, n_missions_30j: m.count ?? 0,
        admin_token: a.is_owner ? null : await currentToken(a.id, "admin", null) });
    }
    return { accounts: out };
  },
  async account_save(ctx, b) {
    requireOwner(ctx);
    const id = uuidOrNull(b.id);
    if (id && "active" in b && Object.keys(b).length <= 3) {
      must(await db.from("accounts").update({ active: !!b.active }).eq("id", id).eq("is_owner", false));
      return { ok: true };
    }
    const name = str(b.name, 120);
    if (!name) throw new UserError("Donne un nom au compte");
    const row = { name, owner_name: str(b.owner_name, 80), contact: str(b.contact, 120), notes: str(b.notes) };
    if (id) { must(await db.from("accounts").update(row).eq("id", id)); return { id }; }
    const a = must(await db.from("accounts").insert({ ...row, emergency_name: row.owner_name }).select("id").single()) as any;
    await issueToken(a.id, "admin", null, false);
    return { id: a.id };
  },
  async account_new_link(ctx, b) {
    requireOwner(ctx);
    const { data: a } = await db.from("accounts").select("id, is_owner").eq("id", b.id).maybeSingle();
    if (!a || a.is_owner) throw new UserError("Compte introuvable", 404);
    return { token: await issueToken(a.id, "admin", null) };
  },
};

// ------------------------------------------------------------ tâche de nuit

export async function nightly() {
  const { data: accs } = await db.from("accounts").select("id").eq("active", true);
  const sync = [];
  for (const a of accs ?? []) sync.push(...await syncAccount(a.id));
  // Purge des photos de mission au-delà de la durée de conservation
  const limit = addDays(today(), -PHOTO_RETENTION_DAYS);
  const { data: old } = await db.from("photos").select("id, path, mission:missions!inner(date)").lt("mission.date", limit).limit(1000);
  await removeFiles((old ?? []).map((p) => p.path));
  if (old?.length) await db.from("photos").delete().in("id", old.map((p) => p.id));
  return { synced: sync.length, purged: old?.length ?? 0 };
}
