// Identification par lien d'accès (?t=jeton). Pas de mot de passe :
// chaque gestionnaire et chaque agent reçoit son propre lien.
import { db, UserError } from "./lib.ts";

export type Ctx = {
  token: string;
  role: "admin" | "cleaner";
  accountId: string;
  isOwner: boolean;
  cleanerId: string | null;
  name: string;
  account: {
    id: string; name: string; owner_name: string; is_owner: boolean;
    emergency_name: string; emergency_phone: string;
  };
};

export async function resolveToken(token: string, app = "menage"): Promise<Ctx> {
  if (!token || token.length < 20) throw new UserError("Lien d'accès manquant ou incomplet", 401);
  const { data: t } = await db.from("access_tokens")
    .select("token, role, account_id, cleaner_id, apps, revoked")
    .eq("token", token).maybeSingle();
  if (!t || t.revoked) throw new UserError("Ce lien n'est plus valable", 401);
  if (t.apps && !t.apps.includes(app)) throw new UserError("Ce lien ne donne pas accès à cette application", 403);

  const { data: acc } = await db.from("accounts")
    .select("id, name, owner_name, is_owner, active, emergency_name, emergency_phone")
    .eq("id", t.account_id).single();
  if (!acc) throw new UserError("Compte introuvable", 401);
  if (!acc.active) throw new UserError("Ce compte est suspendu", 403);

  let name = acc.owner_name || acc.name;
  if (t.role === "cleaner") {
    const { data: c } = await db.from("cleaners").select("name, active").eq("id", t.cleaner_id).single();
    if (!c || !c.active) throw new UserError("Ce lien n'est plus valable", 401);
    name = c.name;
  }
  return {
    token, role: t.role, accountId: acc.id, isOwner: acc.is_owner, cleanerId: t.cleaner_id, name,
    account: {
      id: acc.id, name: acc.name, owner_name: acc.owner_name, is_owner: acc.is_owner,
      emergency_name: acc.emergency_name, emergency_phone: acc.emergency_phone,
    },
  };
}

export function requireAdmin(ctx: Ctx) {
  if (ctx.role !== "admin") throw new UserError("Réservé au gestionnaire", 403);
}
export function requireOwner(ctx: Ctx) {
  if (ctx.role !== "admin" || !ctx.isOwner) throw new UserError("Réservé au propriétaire de la plateforme", 403);
}

/** Crée (ou remplace) le lien d'un agent ou d'un gestionnaire. */
export async function issueToken(accountId: string, role: "admin" | "cleaner", cleanerId: string | null, revokeOld = true) {
  if (revokeOld) {
    let q = db.from("access_tokens").update({ revoked: true }).eq("account_id", accountId).eq("role", role);
    q = cleanerId ? q.eq("cleaner_id", cleanerId) : q.is("cleaner_id", null);
    await q;
  }
  const { data, error } = await db.from("access_tokens")
    .insert({ account_id: accountId, role, cleaner_id: cleanerId }).select("token").single();
  if (error) throw new Error(error.message);
  return data.token as string;
}

export async function currentToken(accountId: string, role: "admin" | "cleaner", cleanerId: string | null) {
  let q = db.from("access_tokens").select("token").eq("account_id", accountId).eq("role", role).eq("revoked", false);
  q = cleanerId ? q.eq("cleaner_id", cleanerId) : q.is("cleaner_id", null);
  const { data } = await q.order("created_at", { ascending: false }).limit(1);
  return data?.[0]?.token ?? (await issueToken(accountId, role, cleanerId, false));
}
