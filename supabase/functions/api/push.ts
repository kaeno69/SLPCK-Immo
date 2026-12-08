// Notifications push (Web Push / VAPID).
// Clés à générer une fois : `npx web-push generate-vapid-keys`
// puis `supabase secrets set VAPID_PUBLIC_KEY=… VAPID_PRIVATE_KEY=… VAPID_SUBJECT=mailto:vous@exemple.fr`
import webpush from "npm:web-push@3.6.7";
import { db } from "./lib.ts";

const PUB = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
const PRIV = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
if (PUB && PRIV) webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT") ?? "mailto:contact@example.com", PUB, PRIV);

export const vapidPublicKey = () => PUB;

export type Push = { title: string; body: string; tag?: string; url?: string };
export type Target = { accountId: string; admins?: boolean; cleanerId?: string | null };

/** Envoie une notification aux gestionnaires et/ou à un agent d'un compte. */
export async function notify(target: Target, msg: Push) {
  if (!PUB || !PRIV) return;
  const { data } = await db.from("push_subscriptions").select("endpoint, subscription, role, cleaner_id").eq("account_id", target.accountId);
  const subs = (data ?? []).filter((s) =>
    (target.admins && s.role === "admin") || (target.cleanerId && s.cleaner_id === target.cleanerId)
  );
  await Promise.all(subs.map((s) => sendOne(s.endpoint, s.subscription, msg)));
}

export async function sendOne(endpoint: string, subscription: unknown, msg: Push) {
  try {
    await webpush.sendNotification(subscription as any, JSON.stringify(msg), { TTL: 60 * 60 * 12 });
  } catch (e) {
    const code = (e as { statusCode?: number }).statusCode;
    if (code === 404 || code === 410) await db.from("push_subscriptions").delete().eq("endpoint", endpoint);
  }
}
