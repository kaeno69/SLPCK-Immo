// Checklists : une tâche par ligne, « # Pièce » ouvre une rubrique.
import type { Mission } from "./types";

export interface ChecklistGroup { room: string; items: string[] }

export function parseChecklist(list: string[] = []): ChecklistGroup[] {
  const groups: ChecklistGroup[] = [];
  let cur: ChecklistGroup | null = null;
  for (const raw of list) {
    const t = String(raw).trim();
    if (!t) continue;
    if (t.startsWith("#")) { cur = { room: t.replace(/^#+\s*/, ""), items: [] }; groups.push(cur); }
    else { if (!cur) { cur = { room: "Général", items: [] }; groups.push(cur); } cur.items.push(t); }
  }
  return groups.filter((g) => g.items.length);
}

export const ckKey = (room: string, item: string) => `${room}|${item}`;
export const missionChecklist = (m: Mission) => (m.checklist?.length ? m.checklist : m.property?.checklist ?? []);
export const missionTitle = (m: Mission) => (m.kind === "speciale" && m.title ? m.title : m.property?.name ?? "");
export const isChecked = (state: Record<string, boolean>, room: string, item: string) => !!(state[ckKey(room, item)] || state[item]);

export function progress(m: Mission, state = m.checklist_state || {}) {
  let n = 0, d = 0;
  for (const g of parseChecklist(missionChecklist(m))) for (const i of g.items) { n++; if (isChecked(state, g.room, i)) d++; }
  return { n, d, pct: n ? Math.round((d / n) * 100) : 0 };
}

export const DEFAULT_ROOMS = ["Chambre", "Salon", "Cuisine", "Salle de bain"];
export function roomsOf(m: Mission) {
  const r = parseChecklist(missionChecklist(m)).map((g) => g.room).filter((x) => x !== "Général" && !/partir|départ|sortie/i.test(x));
  return r.length ? r : DEFAULT_ROOMS;
}

export const DEFAULT_CHECKLIST = [
  "# Salon & séjour", "Dépoussiérer les surfaces", "Nettoyer la TV et les meubles", "Aspirer et laver le sol", "Vérifier l'état du canapé",
  "# Cuisine", "Vaisselle propre et rangée", "Plan de travail et plaques", "Frigo vidé et nettoyé", "Poubelles vidées",
  "# Chambre", "Draps et housses changés", "Lit fait", "Aspirer et laver le sol",
  "# Salle de bain", "Douche et lavabo", "WC désinfectés", "Serviettes propres",
  "# Avant de partir", "Toutes les fenêtres sont fermées", "Toutes les lumières sont éteintes",
];
export const DEFAULT_CONSUMABLES = [
  "Papier toilette", "Produits ménagers", "Sacs poubelle", "Éponges", "Lessive", "Savon / gel douche", "Liquide vaisselle", "Café / thé",
];
export const LINGE = ["Draps", "Housses de couette", "Taies d'oreiller", "Serviettes de bain", "Serviettes de main", "Tapis de bain", "Torchons"];
export const SPECIAL_IDEAS = [
  "Installer les décorations de Noël", "Retirer les décorations de Noël", "Vérification du logement", "Grand ménage de printemps",
  "Nettoyage des vitres", "Remise des clés", "Accueil d'un artisan", "Réception d'une livraison", "Inventaire du linge", "Relevé des compteurs",
];
