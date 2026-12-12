// Modèle de données partagé par toutes les applis SLPCK CORP.

export type Role = "admin" | "cleaner";
export type MissionStatus = "a_faire" | "en_cours" | "terminee" | "validee" | "annulee";
export type MissionKind = "menage" | "speciale";
export type ReportType = "equipement" | "proprete" | "degradation" | "autre" | "linge" | "consommable" | "casse";

export interface Whoami {
  role: Role;
  name: string;
  account: { name: string; owner_name: string; is_owner: boolean };
  emergency: { name: string; phone: string };
  /** Administrateur connecté (gestionnaire) ; principal = peut gérer les autres administrateurs */
  admin?: { id: string | null; is_primary: boolean } | null;
}

export interface AdminUser {
  id: string;
  name: string;
  contact: string;
  is_primary: boolean;
  created_at: string;
  /** C'est l'administrateur connecté */
  me: boolean;
  /** Lien d'accès (visible par l'administrateur principal, et chacun pour le sien) */
  token: string | null;
}

export interface PropertyInfo {
  id: string;
  name: string;
  address: string;
  photo_url: string | null;
  checklist: string[];
  consumables: string[];
  notes: string;
  access_info: string;
  equipment: string;
  stock: Record<string, number>;
}

export interface Property extends PropertyInfo {
  account_id: string;
  ical_urls: string[];
  default_start: string;
  default_end: string;
  cleaner_id: string | null;
  /** Identifiant du lien public Upsell (…/?boutique=…) */
  public_id?: string;
  /** Tarif du ménage payé à l'agent pour ce logement (en centimes) */
  price_cents?: number;
  last_sync_at: string | null;
  last_sync_error: string | null;
}

export interface Cleaner { id: string; name: string; phone: string; token: string; /** Logements attribués (onglet Agents) */ property_ids: string[]; }

export interface Photo { id: string; kind: "avant" | "apres"; room: string | null; url: string; created_at?: string }

export interface Mission {
  id: string;
  property_id: string;
  cleaner_id: string | null;
  date: string;
  start_time: string | null;
  end_time: string | null;
  status: MissionStatus;
  kind: MissionKind;
  title: string | null;
  description: string;
  checklist: string[];
  checklist_state: Record<string, boolean>;
  require_photo: boolean;
  source: "ical" | "manuel";
  guest_label: string | null;
  comment: string;
  started_at: string | null;
  finished_at: string | null;
  next_checkin: string | null;
  property: PropertyInfo | null;
  cleaner: { id: string; name: string } | null;
  /** Prestations Upsell à réaliser pendant cette mission */
  upsells?: UpsellEntry[];
  /** Plateforme d'origine de la réservation (airbnb, booking), si connue */
  channel?: string | null;
}

export interface MissionDetail extends Mission { photos: Photo[]; reports: Report[] }

export interface Report {
  id: string;
  type: ReportType;
  title: string;
  comment: string;
  items: string[];
  status: "nouveau" | "traite";
  created_at: string;
  mission_id: string | null;
  property: { id: string; name: string } | null;
  cleaner: { id: string; name: string } | null;
  photos: { id: string; url: string }[];
}

export interface MyMissions { today: string; missions: Mission[]; open_reports: number; /** Logements attribués à l'agent */ properties?: PropertyInfo[];
  /** Compteur de l'agent : ménages faits ce mois-ci */ counter?: { month: string; count: number } | null; }

export interface StayUpsell { order_id: string; item_id: string; reference: string; name: string; qty: number; date: string; time: string | null }
/** Séjour d'un voyageur (calendrier Airbnb, Booking…) avec ses Upsells validés */
export interface Stay {
  id: string;
  property_id: string;
  /** Arrivée */
  start: string;
  /** Départ */
  end: string;
  source: string | null;
  guest_name: string | null;
  upsells: StayUpsell[];
}

export interface Dashboard {
  today: string;
  properties: Property[];
  cleaners: Cleaner[];
  missions: Mission[];
  reports: Report[];
  stays?: Stay[];
  admin_token: string;
}

export interface ArchiveMission extends Mission { n_avant: number; n_apres: number; purge_on: string }

export interface ClientAccount {
  id: string;
  name: string;
  owner_name: string;
  contact: string;
  notes: string;
  is_owner: boolean;
  active: boolean;
  created_at: string;
  n_props: number;
  n_agents: number;
  n_missions_30j: number;
  admin_token: string | null;
}

export interface SyncResult { property: string; created: number; updated: number; cancelled: number; error: string | null }

// ------------------------------------------------------------ comptabilité

export interface ComptaEntry { id: string; amount_cents: number; label: string; created_by: string; created_at: string; month?: string; cleaner_id?: string; cleaner?: { name: string } }
export interface ComptaPayment {
  id: string; cleaner_id: string; month: string; missions: number; rate_cents: number;
  missions_cents: number; supplements_cents: number; total_cents: number; paid_by: string; paid_at: string;
  cleaner?: { name: string };
}
export interface ComptaAgent {
  id: string; name: string; phone: string; active: boolean;
  n_missions: number; n_to_validate: number;
  missions: { id: string; date: string; kind: MissionKind; status: MissionStatus; title: string; property_id: string; property_name: string; price_cents: number }[];
  /** Ménages du mois regroupés par logement, au tarif de chaque logement */
  by_property: { property_id: string; name: string; count: number; price_cents: number; total_cents: number }[];
  /** Ménages dont le logement n'a pas encore de tarif */
  missing_price: number;
  /** Missions spéciales faites (non comptées comme ménages) */
  n_specials: number;
  missions_cents: number; entries: ComptaEntry[]; supplements_cents: number; total_cents: number;
  payment: ComptaPayment | null;
}
export interface ComptaMonth { month: string; agents: ComptaAgent[]; total_cents: number; paid_cents: number; remaining_cents: number }

// ------------------------------------------------------------ upsell

export type UpsellTiming = "arrivee" | "depart" | "sejour";
/** en_attente = en attente de paiement · signale = paiement signalé · planifiee = validé · refusee · annulee */
export type UpsellStatus = "en_attente" | "signale" | "planifiee" | "refusee" | "annulee";
export interface UpsellItem {
  id: string; name: string; description: string; agent_instructions: string; price_cents: number; icon: string;
  timing: UpsellTiming; ask_time: boolean; max_qty: number; property_ids: string[]; active: boolean; position: number;
  category: string; min_nights: number; lead_days: number; date_from: string | null; date_to: string | null; check_turnover: boolean;
  /** Prix selon l'heure choisie (ex. arrivée anticipée) ; vide = prix unique */
  time_slots: TimeSlot[];
}
export interface TimeSlot { time: string; price_cents: number }
export interface UpsellLine {
  item_id: string; name: string; icon: string; timing: UpsellTiming; qty: number; unit_cents: number; total_cents: number;
  date: string; time: string | null; description: string; instructions: string;
  /** Prix demandé au départ, quand le gestionnaire a modifié le prix de la ligne */
  original_cents?: number;
}
/** Ce que l'agent voit sur sa mission */
export interface UpsellEntry {
  order_id: string; reference: string; item_id: string; name: string; icon: string; qty: number; timing: UpsellTiming;
  date: string; time: string | null; instructions: string; guest_name: string; guest_note: string; arrival: string; departure: string;
  /** Montant payé pour cette prestation */
  total_cents?: number;
}
export interface UpsellOrder {
  id: string; property_id: string; reference: string; guest_name: string; guest_email: string; guest_phone: string;
  arrival: string; departure: string; reservation_id: string | null; items: UpsellLine[]; total_cents: number; guest_note: string;
  status: UpsellStatus; paid_at: string | null; paid_by: string | null; mission_ids: string[]; created_at: string;
  signaled_at: string | null; decided_at: string | null; decided_by: string | null; refuse_reason: string;
  property: { id: string; name: string } | null;
  reservation: { id: string; start: string | null; end: string | null; match: "exacte" | "proche" } | null;
}
export interface UpsellBank { holder: string; iban: string; bic: string; note: string; intro: string; account_name: string }
export interface UpsellOverview {
  today: string; items: UpsellItem[]; orders: UpsellOrder[];
  properties: { id: string; name: string; public_id: string; city: string }[];
  reservations: { id: string; property_id: string; start: string; end: string }[];
  bank: UpsellBank; can_edit_bank: boolean;
}
export interface UpsellPlacement { mission_id: string; date: string; created: boolean; items: string[]; cleaner_id: string | null; moved?: string }
export interface PublicShop {
  property: { name: string; city: string; photo_url: string | null };
  brand: string; intro: string; can_pay: boolean; today: string; has_items: boolean;
  /** Lien personnel d'une réservation (…&resa=) : dates de la réservation, non modifiables */
  stay: { arrival: string; departure: string } | null;
}
export type PublicItem = Pick<UpsellItem, "id" | "name" | "description" | "price_cents" | "icon" | "timing" | "ask_time" | "max_qty" | "category" | "time_slots">;
export interface PublicOrder {
  reference: string; status: UpsellStatus; guest_name: string; arrival: string; departure: string; total_cents: number; created_at: string;
  items: { name: string; icon: string; qty: number; unit_cents: number; total_cents: number; original_cents: number | null; date: string; time: string | null }[];
  signaled_at: string | null; refuse_reason: string; property_name: string; transfer_label: string;
}
/** bank est null une fois la commande validée, refusée ou annulée */
export interface PublicPayment { order: PublicOrder; bank: { holder: string; iban: string; bic: string; note: string } | null }
