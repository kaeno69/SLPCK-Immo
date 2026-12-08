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
  /** Département choisi (69, 42, 01…) ; à défaut, déduit du code postal */
  department?: string | null;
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
  last_sync_at: string | null;
  last_sync_error: string | null;
}

export interface Cleaner { id: string; name: string; phone: string; token: string; /** Logements attribués (onglet Agents) */ property_ids: string[]; /** Départements choisis sur sa fiche */ departments?: string[] }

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

export interface MyMissions { today: string; missions: Mission[]; open_reports: number; /** Logements attribués à l'agent */ properties?: PropertyInfo[]; /** Départements choisis sur la fiche de l'agent */ departments?: string[] }

export interface Dashboard {
  today: string;
  properties: Property[];
  cleaners: Cleaner[];
  missions: Mission[];
  reports: Report[];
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
