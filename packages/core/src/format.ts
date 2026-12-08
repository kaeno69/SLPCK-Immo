// Dates, heures et libellés en français.
import type { MissionStatus } from "./types";

export const STATUS_LABEL: Record<MissionStatus, string> = {
  a_faire: "À faire", en_cours: "En cours", terminee: "Terminée", validee: "Validée", annulee: "Annulée",
};

const D = (iso: string) => new Date(iso + "T12:00:00");

export const hm = (t?: string | null) => (t ? t.slice(0, 5).replace(":", "h") : "");
export const slot = (a?: string | null, b?: string | null) => (a ? `${hm(a)} – ${hm(b)}` : "Horaire libre");

export function fdate(iso: string | null | undefined, o: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" }) {
  return iso ? D(iso).toLocaleDateString("fr-FR", o) : "";
}
export const fshort = (iso?: string | null) => fdate(iso, { weekday: "short", day: "numeric", month: "short" });
export const fdatetime = (ts?: string | null) =>
  ts ? new Date(ts).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : "";

export function addDays(iso: string, n: number) {
  const d = D(iso); d.setDate(d.getDate() + n);
  return toIso(d);
}
export function toIso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
/** Lundi et dimanche de la semaine contenant iso */
export function weekBounds(iso: string): [string, string] {
  const d = D(iso); const w = (d.getDay() + 6) % 7;
  const a = addDays(iso, -w);
  return [a, addDays(a, 6)];
}
export function dayLabel(iso: string, today: string) {
  if (iso === today) return "Aujourd'hui";
  if (iso === addDays(today, 1)) return "Demain";
  if (iso === addDays(today, -1)) return "Hier";
  return capitalize(fdate(iso, { weekday: "long" }));
}
export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const firstName = (n?: string) => String(n || "").trim().split(/\s+/)[0] || "";

export function minutesBetween(a?: string | null, b?: string | null) {
  if (!a || !b) return 0;
  const [h1, m1] = a.split(":").map(Number), [h2, m2] = b.split(":").map(Number);
  return Math.max(0, h2 * 60 + m2 - (h1 * 60 + m1));
}
export const durationLabel = (min: number) => `${Math.floor(min / 60)}h${String(min % 60).padStart(2, "0")}`;
export const plural = (n: number, one: string, many = one + "s") => `${n} ${n > 1 ? many : one}`;

/** Numéro au format international pour WhatsApp (France par défaut) */
export const waPhone = (p?: string) => (p || "").replace(/[^\d+]/g, "").replace(/^\+/, "").replace(/^0/, "33");

/** Département à partir du code postal de l'adresse : « 69 », « 2A », « 974 »… */
export function departement(address?: string | null): string | null {
  const m = /\b(\d{5})\b/.exec(address ?? "");
  if (!m) return null;
  const cp = m[1];
  if (cp.startsWith("97") || cp.startsWith("98")) return cp.slice(0, 3);
  if (cp.startsWith("20")) return +cp < 20200 ? "2A" : "2B";
  return cp.slice(0, 2);
}
/** Département d'un logement : celui choisi dans sa fiche, sinon celui du code postal */
export const propDept = (p: { department?: string | null; address?: string | null }) => p.department || departement(p.address);
/** Départements distincts d'une liste de logements, triés */
export const departements = (props: { department?: string | null; address?: string | null }[]) =>
  [...new Set(props.map(propDept).filter((d): d is string => !!d))].sort();
/** Départements proposés d'office dans la fiche d'un logement */
export const DEPARTEMENTS_PROPOSES: [string, string][] = [["69", "Rhône"], ["42", "Loire"], ["01", "Ain"]];
