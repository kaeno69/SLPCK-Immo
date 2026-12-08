// Outils communs à toutes les actions de l'API.
import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";

export const db: SupabaseClient = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

export const TZ = Deno.env.get("APP_TIMEZONE") ?? "Europe/Paris";
export const BUCKET = "photos";
export const PHOTO_RETENTION_DAYS = Number(Deno.env.get("PHOTO_RETENTION_DAYS") ?? 30);

/** Erreur affichée telle quelle à l'utilisateur. */
export class UserError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export function today(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
}
export function addDays(iso: string, n: number): string {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Lève une UserError si la requête Supabase a échoué, sinon renvoie data. */
export function must<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

// ------------------------------------------------------------ photos

export async function signUrls(paths: (string | null | undefined)[]): Promise<Record<string, string>> {
  const list = [...new Set(paths.filter((p): p is string => !!p))];
  if (!list.length) return {};
  const { data, error } = await db.storage.from(BUCKET).createSignedUrls(list, 60 * 60 * 24);
  if (error) throw new Error(error.message);
  const out: Record<string, string> = {};
  for (const r of data ?? []) if (r.path && r.signedUrl) out[r.path] = r.signedUrl;
  return out;
}

/** Enregistre une image envoyée en data URL (JPEG compressé côté téléphone). */
export async function uploadDataUrl(folder: string, dataUrl: string): Promise<string> {
  const m = /^data:(image\/[a-z+]+);base64,(.+)$/i.exec(dataUrl ?? "");
  if (!m) throw new UserError("Image invalide");
  const bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
  if (bytes.length > 6 * 1024 * 1024) throw new UserError("Image trop lourde (6 Mo maximum)");
  const ext = m[1].includes("png") ? "png" : "jpg";
  const path = `${folder}/${crypto.randomUUID()}.${ext}`;
  const { error } = await db.storage.from(BUCKET).upload(path, bytes, { contentType: m[1], upsert: false });
  if (error) throw new Error(error.message);
  return path;
}

export async function removeFiles(paths: string[]) {
  if (paths.length) await db.storage.from(BUCKET).remove(paths);
}

// ------------------------------------------------------------ petits utilitaires
export const str = (v: unknown, max = 5000) => String(v ?? "").trim().slice(0, max);
export const lines = (v: unknown, max = 300): string[] =>
  (Array.isArray(v) ? v : String(v ?? "").split("\n")).map((x) => str(x, 300)).filter(Boolean).slice(0, max);
export const isDate = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
export const isTime = (v: unknown) => typeof v === "string" && /^\d{2}:\d{2}(:\d{2})?$/.test(v);
export const uuidOrNull = (v: unknown) =>
  typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v) ? v : null;
