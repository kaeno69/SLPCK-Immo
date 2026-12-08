// Calendriers : lecture des iCal Airbnb / Booking (création automatique
// des ménages) et flux iCal sortant (abonnement agenda des missions).
import { addDays, db, must, today, TZ } from "./lib.ts";
import { notify } from "./push.ts";
import type { Ctx } from "./auth.ts";

type Ev = { uid: string; start: string; end: string; summary: string };

export function parseIcs(text: string): Ev[] {
  const raw = text.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "").split("\n");
  const out: Ev[] = [];
  let cur: Record<string, string> | null = null;
  for (const line of raw) {
    if (line === "BEGIN:VEVENT") cur = {};
    else if (line === "END:VEVENT") {
      if (cur?.DTSTART && cur?.DTEND) {
        const d = (v: string) => { const m = /(\d{4})(\d{2})(\d{2})/.exec(v); return m ? `${m[1]}-${m[2]}-${m[3]}` : ""; };
        const start = d(cur.DTSTART), end = d(cur.DTEND);
        if (start && end && end > start) {
          out.push({ uid: cur.UID || `${start}_${end}`, start, end, summary: (cur.SUMMARY || "").replace(/\\,/g, ",").trim() });
        }
      }
      cur = null;
    } else if (cur) {
      const i = line.indexOf(":");
      if (i > 0) { const key = line.slice(0, i).split(";")[0].toUpperCase(); if (!(key in cur)) cur[key] = line.slice(i + 1); }
    }
  }
  return out;
}

// Les blocages posés à la main dans Airbnb ne sont pas des séjours.
const isBlock = (s: string) => /^airbnb \(not available\)$/i.test(s);
const genericLabel = (s: string) => /^(reserved|réservé|closed - not available|not available)$/i.test(s);
const frDate = (iso: string) =>
  new Date(iso + "T12:00:00Z").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

export async function syncProperty(propertyId: string) {
  const p = must(await db.from("properties")
    .select("id, account_id, name, ical_urls, default_start, default_end, cleaner_id, active")
    .eq("id", propertyId).single()) as {
      id: string; account_id: string; name: string; ical_urls: string[]; default_start: string;
      default_end: string; cleaner_id: string | null; active: boolean;
    };
  const res = { property: p.name, created: 0, updated: 0, cancelled: 0, error: null as string | null };
  if (!p.active || !p.ical_urls.length) return res;

  const t = today();
  const events = new Map<string, Ev>();
  try {
    for (const url of p.ical_urls) {
      const r = await fetch(url, { headers: { "User-Agent": "MyLaeti/2.0" } });
      if (!r.ok) throw new Error(`calendrier injoignable (${r.status})`);
      const txt = await r.text();
      if (!txt.includes("BEGIN:VCALENDAR")) throw new Error("ce lien n'est pas un calendrier iCal");
      for (const e of parseIcs(txt)) if (!isBlock(e.summary) && e.end >= addDays(t, -1)) events.set(e.uid, e);
    }
  } catch (e) {
    res.error = (e as Error).message;
    await db.from("properties").update({ last_sync_error: res.error, last_sync_at: new Date().toISOString() }).eq("id", p.id);
    return res;
  }

  // 1. Séjours
  const now = new Date().toISOString();
  if (events.size) {
    must(await db.from("reservations").upsert(
      [...events.values()].map((e) => ({ property_id: p.id, uid: e.uid, start_date: e.start, end_date: e.end, summary: e.summary, seen_at: now })),
      { onConflict: "property_id,uid" },
    ));
  }
  const { data: oldRes } = await db.from("reservations").select("id, uid").eq("property_id", p.id).gte("end_date", t);
  const gone = (oldRes ?? []).filter((r) => !events.has(r.uid)).map((r) => r.id);
  if (gone.length) await db.from("reservations").delete().in("id", gone);

  // 2. Ménages
  const { data: existing } = await db.from("missions")
    .select("id, reservation_uid, date, status, cleaner_id")
    .eq("property_id", p.id).eq("source", "ical").gte("date", addDays(t, -1));
  const byUid = new Map((existing ?? []).map((m) => [m.reservation_uid as string, m]));
  const notes: { cleanerId: string | null; title: string; body: string; tag: string }[] = [];

  for (const e of events.values()) {
    const m = byUid.get(e.uid);
    const label = genericLabel(e.summary) ? null : e.summary || null;
    if (!m) {
      if (e.end < t) continue;
      const ins = await db.from("missions").insert({
        account_id: p.account_id, property_id: p.id, cleaner_id: p.cleaner_id, date: e.end,
        start_time: p.default_start, end_time: p.default_end, source: "ical", reservation_uid: e.uid,
        guest_label: label, kind: "menage", require_photo: true,
      }).select("id").single();
      if (!ins.error) {
        res.created++;
        notes.push({ cleanerId: p.cleaner_id, title: "Nouveau ménage", body: `${p.name} · ${frDate(e.end)}`, tag: ins.data.id });
      }
    } else if (m.date !== e.end || m.status === "annulee") {
      if (["terminee", "validee", "en_cours"].includes(m.status)) continue;
      await db.from("missions").update({ date: e.end, status: "a_faire", guest_label: label }).eq("id", m.id);
      res.updated++;
      notes.push({
        cleanerId: m.cleaner_id,
        title: m.status === "annulee" ? "Ménage rétabli" : "Ménage déplacé",
        body: `${p.name} · ${m.status === "annulee" ? "" : frDate(m.date) + " → "}${frDate(e.end)}`, tag: m.id,
      });
    }
  }
  for (const m of existing ?? []) {
    if (!events.has(m.reservation_uid as string) && m.status === "a_faire" && m.date >= t) {
      await db.from("missions").update({ status: "annulee" }).eq("id", m.id);
      res.cancelled++;
      notes.push({ cleanerId: m.cleaner_id, title: "Ménage annulé", body: `${p.name} · ${frDate(m.date)}`, tag: m.id });
    }
  }

  await db.from("properties").update({ last_sync_error: null, last_sync_at: now }).eq("id", p.id);
  for (const n of notes) await notify({ accountId: p.account_id, admins: true, cleanerId: n.cleanerId }, n);
  return res;
}

export async function syncAccount(accountId: string) {
  const { data } = await db.from("properties").select("id").eq("account_id", accountId).eq("active", true);
  const results = [];
  for (const p of data ?? []) results.push(await syncProperty(p.id));
  return results;
}

// ------------------------------------------------------------ flux sortant

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
const dt = (d: string, t: string | null) => d.replace(/-/g, "") + (t ? "T" + t.slice(0, 5).replace(":", "") + "00" : "");

export async function feed(ctx: Ctx): Promise<string> {
  const t = today();
  let q = db.from("missions")
    .select("id, date, start_time, end_time, status, kind, title, description, updated_at, property:properties(name, address), cleaner:cleaners(name)")
    .eq("account_id", ctx.accountId).neq("status", "annulee")
    .gte("date", addDays(t, -30)).lte("date", addDays(t, 365));
  if (ctx.role === "cleaner") q = q.eq("cleaner_id", ctx.cleanerId!);
  const { data } = await q;
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const ev = (data ?? []).map((m: any) => {
    const what = m.kind === "speciale" && m.title ? m.title : "Ménage";
    const who = ctx.role === "admin" && m.cleaner?.name ? ` (${m.cleaner.name})` : "";
    const timed = m.start_time && m.end_time;
    return [
      "BEGIN:VEVENT", `UID:${m.id}@mylaeti`, `DTSTAMP:${stamp}`,
      timed ? `DTSTART;TZID=${TZ}:${dt(m.date, m.start_time)}` : `DTSTART;VALUE=DATE:${dt(m.date, null)}`,
      timed ? `DTEND;TZID=${TZ}:${dt(m.date, m.end_time)}` : `DTEND;VALUE=DATE:${dt(addDays(m.date, 1), null)}`,
      `SUMMARY:${esc(`${what} · ${m.property?.name ?? ""}${who}`)}`,
      m.property?.address ? `LOCATION:${esc(m.property.address)}` : "",
      m.description ? `DESCRIPTION:${esc(m.description)}` : "",
      "END:VEVENT",
    ].filter(Boolean).join("\r\n");
  });
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//My Laeti//Menage//FR", "CALSCALE:GREGORIAN",
    `X-WR-CALNAME:${esc(ctx.role === "admin" ? `Ménages · ${ctx.account.name}` : "Mes ménages")}`,
    "X-PUBLISHED-TTL:PT1H", ...ev, "END:VCALENDAR"].join("\r\n");
}
