// Client de l'API SLPCK CORP. Le jeton d'accès vient du lien (?t=…) et
// reste mémorisé sur le téléphone. Un "transport" de démonstration peut
// remplacer le serveur pour essayer l'appli sans données réelles.

export type Transport = (action: string, body: Record<string, unknown>) => Promise<any>;

export interface ApiOptions {
  /** URL de la fonction Edge, ex. https://xxxx.supabase.co/functions/v1/api */
  url: string;
  /** Identifiant de l'appli côté serveur (menage, finances…) */
  app: string;
  /** Clé de stockage local du jeton, partagée entre les applis du même site */
  storageKey?: string;
}

export function readToken(storageKey = "laeti_token"): string {
  const qs = new URLSearchParams(location.search);
  let t = qs.get("t") || "";
  try {
    if (t) localStorage.setItem(storageKey, t);
    else t = localStorage.getItem(storageKey) || "";
  } catch { /* navigation privée */ }
  return t;
}

export function createApi(opts: ApiOptions, token: string, transport?: Transport) {
  const http: Transport = async (action, body) => {
    let r: Response;
    try {
      r = await fetch(opts.url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, action, app: opts.app, token }),
      });
    } catch {
      throw new Error("Pas de connexion. Vérifie le réseau et réessaie.");
    }
    const d = await r.json().catch(() => ({ error: "Réponse invalide du serveur" }));
    if (!r.ok || d.error) {
      const msg = String(d.error || `Erreur ${r.status}`);
      // Fonction Edge pas redéployée avec la dernière version
      if (msg.startsWith("Action inconnue")) throw new Error(`Le serveur n'est pas à jour (${action}) : dans Supabase › Edge Functions › api, remplace tout le code par le fichier « 3 - serveur api.ts », puis clique sur Deploy.`);
      throw new Error(msg);
    }
    return d;
  };
  const send = transport ?? http;
  return {
    token,
    call<T = any>(action: string, body: Record<string, unknown> = {}): Promise<T> {
      return send(action, body);
    },
    /** Lien d'abonnement agenda (webcal / Google Agenda) */
    feedUrl(): string {
      return `${opts.url}?ical=${encodeURIComponent(token)}`;
    },
  };
}

export type Api = ReturnType<typeof createApi>;
