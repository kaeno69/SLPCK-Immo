// =====================================================================
// My Laeti · API unique (fonction Edge Supabase)
//   POST {action, token, ...}   → actions des applis
//   GET  ?ical=<token>          → flux agenda des missions
//   POST {action:"nightly"} + en-tête x-cron-secret → synchro + purge
// Chaque future appli ajoute son propre fichier d'actions (ex. finances.ts)
// et l'enregistre dans APPS ci-dessous.
// =====================================================================
import { resolveToken } from "./auth.ts";
import { UserError, db } from "./lib.ts";
import { admin, agent, common, nightly } from "./menage.ts";
import { feed } from "./ical.ts";
import { sendOne, vapidPublicKey } from "./push.ts";
import type { Ctx } from "./auth.ts";

type Action = (ctx: Ctx, b: Record<string, any>) => Promise<unknown>;

// Actions liées aux notifications, communes à toutes les applis
const push: Record<string, Action> = {
  async push_key() {
    const key = vapidPublicKey();
    if (!key) throw new UserError("Les notifications ne sont pas encore configurées sur le serveur");
    return { key };
  },
  async push_subscribe(ctx, b) {
    const s = b.subscription;
    if (!s?.endpoint) throw new UserError("Abonnement invalide");
    await db.from("push_subscriptions").upsert({
      endpoint: s.endpoint, subscription: s, account_id: ctx.accountId, role: ctx.role, cleaner_id: ctx.cleanerId,
    });
    return { ok: true };
  },
  async push_status(ctx, b) {
    const { data } = await db.from("push_subscriptions").select("endpoint").eq("endpoint", b.endpoint ?? "").eq("account_id", ctx.accountId).maybeSingle();
    return { registered: !!data };
  },
  async push_unsubscribe(ctx, b) {
    await db.from("push_subscriptions").delete().eq("endpoint", b.endpoint ?? "").eq("account_id", ctx.accountId);
    return { others: false };
  },
  async push_test(ctx) {
    let q = db.from("push_subscriptions").select("endpoint, subscription").eq("account_id", ctx.accountId).eq("role", ctx.role);
    if (ctx.cleanerId) q = q.eq("cleaner_id", ctx.cleanerId);
    const { data } = await q;
    await Promise.all((data ?? []).map((s) => sendOne(s.endpoint, s.subscription, {
      title: "My Laeti", body: "Les notifications fonctionnent sur ce téléphone.", tag: "test",
    })));
    return { sent: data?.length ?? 0 };
  },
};

const APPS: Record<string, Record<string, Action>> = {
  menage: { ...common, ...agent, ...admin, ...push },
};

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, authorization, apikey, x-client-info, x-cron-secret",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = new URL(req.url);

  try {
    if (req.method === "GET" && url.searchParams.get("ical")) {
      const ctx = await resolveToken(url.searchParams.get("ical")!);
      return new Response(await feed(ctx), {
        headers: { ...CORS, "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "no-cache" },
      });
    }
    if (req.method !== "POST") return json({ error: "Méthode non prise en charge" }, 405);

    const body = await req.json().catch(() => ({}));
    if (body.action === "nightly") {
      const secret = Deno.env.get("CRON_SECRET");
      if (!secret || req.headers.get("x-cron-secret") !== secret) return json({ error: "Interdit" }, 403);
      return json(await nightly());
    }

    const app = typeof body.app === "string" ? body.app : "menage";
    const actions = APPS[app];
    const fn = actions?.[body.action];
    if (!fn) return json({ error: `Action inconnue : ${body.action}` }, 400);
    const ctx = await resolveToken(body.token, app);
    return json(await fn(ctx, body));
  } catch (e) {
    if (e instanceof UserError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "Erreur du serveur, réessaie dans un instant" }, 500);
  }
});
