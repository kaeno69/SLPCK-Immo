// Réglages de déploiement (voir .env.example).
const env = (import.meta as any).env ?? {};

/** URL de la fonction Edge Supabase "api" */
export const API_URL: string = env.VITE_API_URL ?? "";
/** Version affichée dans le profil, injectée au moment du build */
export const APP_VERSION: string = env.VITE_APP_VERSION ?? "dev";
