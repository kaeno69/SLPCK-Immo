// Fonctions liées au téléphone : photos, notifications, thème.
import type { Api } from "./api";

// ------------------------------------------------------------ photos

/** Réduit une photo (1600 px, JPEG 72 %) avant envoi. */
export function compressImage(file: File, max = 1600, quality = 0.72): Promise<string> {
  return new Promise((res, rej) => {
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => {
      let w = img.naturalWidth, h = img.naturalHeight;
      if (w > max || h > max) { const k = max / Math.max(w, h); w = Math.round(w * k); h = Math.round(h * k); }
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      c.getContext("2d")!.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url); res(c.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => rej(new Error("Image illisible"));
    img.src = url;
  });
}

/** Recadre en carré (avatar). */
export function squareImage(file: File, size = 300): Promise<string> {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(img.naturalWidth, img.naturalHeight), c = document.createElement("canvas");
      c.width = c.height = size;
      c.getContext("2d")!.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, size, size);
      URL.revokeObjectURL(url); res(c.toDataURL("image/jpeg", 0.8));
    };
    img.onerror = () => rej(new Error("Image illisible")); img.src = url;
  });
}

export function pickFiles(multiple = true): Promise<File[]> {
  return new Promise((res) => {
    const f = document.createElement("input");
    f.type = "file"; f.accept = "image/*"; f.multiple = multiple;
    f.onchange = () => res([...(f.files ?? [])]);
    f.click();
  });
}

// ------------------------------------------------------------ notifications

export const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const isStandalone = matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true;
export const pushSupported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
export type PushState = "on" | "off" | "denied" | "install" | "unsupported";

function b64u(s: string) {
  const p = "=".repeat((4 - (s.length % 4)) % 4);
  const r = atob((s + p).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...r].map((c) => c.charCodeAt(0)));
}
async function registration() {
  return Promise.race([navigator.serviceWorker.ready, new Promise<null>((r) => setTimeout(() => r(null), 2500))]);
}

export async function pushState(api: Api): Promise<PushState> {
  if (!pushSupported) return isIOS && !isStandalone ? "install" : "unsupported";
  if (Notification.permission === "denied") return "denied";
  const reg = await registration();
  if (!reg) return "unsupported";
  const sub = await reg.pushManager.getSubscription();
  if (!sub || Notification.permission !== "granted") return "off";
  try { const r = await api.call("push_status", { endpoint: sub.endpoint }); return r.registered ? "on" : "off"; } catch { return "off"; }
}

export async function enablePush(api: Api) {
  if (!pushSupported) throw new Error(isIOS ? "Ajoute d'abord l'appli à l'écran d'accueil, puis ouvre-la depuis l'icône." : "Ce navigateur ne gère pas les notifications.");
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error("Notifications refusées. Autorise-les dans les réglages du téléphone.");
  const reg = await navigator.serviceWorker.ready;
  const { key } = await api.call("push_key");
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(key) });
  await api.call("push_subscribe", { subscription: sub.toJSON() });
  await api.call("push_test");
}

export async function disablePush(api: Api) {
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (sub) { await api.call("push_unsubscribe", { endpoint: sub.endpoint }); await sub.unsubscribe(); }
}

// ------------------------------------------------------------ thème

export type ThemeMode = "auto" | "light" | "dark";
const THEME_KEY = "laeti_theme";
export function themeMode(): ThemeMode {
  try { return (localStorage.getItem(THEME_KEY) as ThemeMode) || "auto"; } catch { return "auto"; }
}
export function applyTheme(mode = themeMode()) {
  const dark = mode === "dark" || (mode === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  const meta = document.querySelector<HTMLMetaElement>("meta[name=theme-color]");
  if (meta) meta.content = dark ? "#121816" : "#F2F4F1";
}
export function setTheme(mode: ThemeMode) {
  try { localStorage.setItem(THEME_KEY, mode); } catch { /* */ }
  applyTheme(mode);
}

// ------------------------------------------------------------ petit stockage local
export const local = {
  get<T>(k: string, d: T): T { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* */ } },
};
