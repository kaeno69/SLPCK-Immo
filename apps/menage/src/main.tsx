import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "@laeti/ui/styles.css";
import "./app.css";
import { Button, Empty, Loading, ToastProvider } from "@laeti/ui";
import { applyTheme, createApi, readToken, type Api, type Whoami } from "@laeti/core";
import { API_URL } from "./config";
import { AppProvider, NavProvider } from "./app";
import { demoTransport } from "./demo";
import { AgentApp } from "./agent/AgentApp";
import { AdminApp } from "./admin/AdminApp";
import { Shop } from "./public/Shop";

applyTheme();
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => applyTheme());
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});

const qs = new URLSearchParams(location.search);
// Boutique Upsell publique : …/?boutique=<identifiant du logement>
const shopId = qs.get("boutique");
const demoRole = qs.get("demo") === "admin" ? "admin" : qs.get("demo") === "agent" ? "cleaner" : null;
const token = shopId ? "" : demoRole ? "demo" : readToken();
const api: Api = shopId
  ? createApi({ url: API_URL, app: "menage" }, "", shopId.startsWith("demo-") ? demoTransport("admin") : undefined)
  : createApi({ url: API_URL, app: "menage" }, token, demoRole ? demoTransport(demoRole) : undefined);

// ------------------------------------------------------------ accès personnel et écran d'accueil
// Le lien personnel (…?t=…) est l'accès : il est gardé sur l'appareil et toujours
// présent dans l'adresse, pour que « Ajouter à l'écran d'accueil » le conserve.
const TOKEN_KEY = "laeti_token";
if (token && !demoRole && !shopId && !qs.get("t")) {
  const q = new URLSearchParams(location.search); q.set("t", token);
  history.replaceState(null, "", `${location.pathname}?${q}`);
}
const forgetToken = () => { try { localStorage.removeItem(TOKEN_KEY); } catch { /* */ } };

/** Manifeste propre à l'utilisateur : l'appli installée s'ouvre directement sur SON espace */
function personalManifest(role: string | null) {
  const base = `${location.origin}${location.pathname}`;
  const admin = role === "admin";
  try { localStorage.setItem("laeti_role", role ?? ""); } catch { /* */ }
  const icon = (f: string) => new URL(f, base).href;
  const manifest = {
    name: admin ? "SLPCK CORP · Gestion" : "SLPCK CORP", short_name: admin ? "SLPCK Admin" : "SLPCK CORP",
    id: `${location.pathname}?t=${token}`, start_url: `${base}?t=${token}`, scope: base,
    display: "standalone", background_color: "#090813", theme_color: "#090813", lang: "fr",
    icons: admin
      ? [{ src: icon("admin-192.png"), sizes: "192x192", type: "image/png" }, { src: icon("admin-512.png"), sizes: "512x512", type: "image/png", purpose: "any maskable" }]
      : [{ src: icon("icon-192.png"), sizes: "192x192", type: "image/png" }, { src: icon("icon-512.png"), sizes: "512x512", type: "image/png", purpose: "any" }],
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(manifest)], { type: "application/manifest+json" }));
  document.querySelector<HTMLLinkElement>("link[rel=manifest]")?.setAttribute("href", url);
  if (admin) {
    document.querySelector<HTMLLinkElement>("link[rel=icon]")?.setAttribute("href", "admin-192.png?v=3");
    document.querySelector<HTMLLinkElement>("link[rel=apple-touch-icon]")?.setAttribute("href", "admin-180.png?v=3");
  }
  document.querySelector<HTMLMetaElement>("meta[name=apple-mobile-web-app-title]")?.setAttribute("content", manifest.short_name);
}

// Dès l'ouverture : le manifeste porte déjà le lien personnel (avant même la réponse du serveur),
// pour qu'« Ajouter à l'écran d'accueil » le garde quel que soit le moment où on l'utilise.
if (token && !demoRole && !shopId) {
  let role: string | null = null;
  try { role = localStorage.getItem("laeti_role"); } catch { /* */ }
  personalManifest(role);
}

function Root() {
  const [me, setMe] = useState<Whoami | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!token) return;
    api.call<Whoami>("whoami").then((w) => {
      setMe(w);
      if (!demoRole) personalManifest(w.role);
    }, (e) => {
      // Lien révoqué ou invalide : on l'oublie pour ne pas rester bloqué dessus
      if (/n.est plus valable/i.test(e.message)) forgetToken();
      setErr(e.message);
    });
  }, []);

  if (!token) return <NoLink />;
  if (err && /n.est plus valable/i.test(err)) return <NoLink note="Ce lien n'est plus valable : colle le nouveau lien qu'on t'a envoyé." />;
  if (err) return <div className="page"><Empty title="Accès impossible">{err}. Ouvre à nouveau le lien personnel qu'on t'a envoyé, ou demande-en un nouveau.</Empty></div>;
  if (!me) return <div className="page"><Loading /></div>;
  // Directement l'espace correspondant au lien : gestionnaire ou agent, sans écran intermédiaire
  return (
    <AppProvider api={api} me={me} demo={!!demoRole}>
      <NavProvider initialTab={me.role === "admin" ? "planning" : "home"}>
        {me.role === "admin" ? <AdminApp /> : <AgentApp />}
        {demoRole && <div className="demo-flag">Démo</div>}
      </NavProvider>
    </AppProvider>
  );
}

/** Aucun lien trouvé (ex. appli installée sur iPhone avant la mise à jour) : on colle son lien une fois, il est gardé */
function NoLink({ note }: { note?: string }) {
  const [v, setV] = useState("");
  const [err, setErr] = useState("");
  const go = () => {
    const m = /[?&]t=([a-f0-9]{16,})/i.exec(v.trim()) ?? /^([a-f0-9]{16,})$/i.exec(v.trim());
    if (!m) { setErr("Ce n'est pas un lien d'accès : il doit contenir « ?t= » suivi d'une suite de lettres et de chiffres."); return; }
    try { localStorage.setItem(TOKEN_KEY, m[1]); } catch { /* */ }
    location.replace(`${location.pathname}?t=${m[1]}`);
  };
  return (
    <div className="page">
      <section className="card" style={{ marginTop: 24 }}>
        <h1 className="t-title" style={{ marginTop: 0 }}>Connecte ton appli</h1>
        {note && <p className="t-small" style={{ color: "var(--amber)" }}>{note}</p>}
        <p className="t-sub">Colle ici le lien personnel qu'on t'a envoyé. L'appli le garde : elle s'ouvrira ensuite toujours directement sur ton espace.</p>
        <label className="field"><span>Ton lien personnel</span>
          <input value={v} onChange={(e) => { setV(e.target.value); setErr(""); }} placeholder="https://…/SLPCK-Immo/?t=…" autoComplete="off" inputMode="url" />
        </label>
        {err && <p className="t-small" style={{ color: "var(--danger)" }}>{err}</p>}
        <Button variant="primary" size="lg" block style={{ marginTop: 12 }} disabled={!v.trim()} onClick={go}>Ouvrir mon espace</Button>
      </section>
    </div>
  );
}

/** Évite un écran vide si une erreur inattendue survient : affiche un message et un bouton pour recharger */
class Guard extends React.Component<{ children: React.ReactNode }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(e: unknown) { return { error: e instanceof Error ? e.message : String(e) }; }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="page">
        <Empty title="La page n'a pas pu s'afficher" action={<Button variant="primary" onClick={() => location.reload()}>Recharger la page</Button>}>
          Recharge la page. Si le problème continue, la mise à jour du site n'est peut-être pas terminée. (Détail : {this.state.error})
        </Empty>
      </div>
    );
  }
}

createRoot(document.getElementById("root")!).render(<ToastProvider><Guard>{shopId ? <Shop api={api} shopId={shopId} /> : <Root />}</Guard></ToastProvider>);
