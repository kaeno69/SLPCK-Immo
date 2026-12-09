import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "@laeti/ui/styles.css";
import "./app.css";
import { Button, Empty, Loading, ToastProvider } from "@laeti/ui";
import { applyTheme, createApi, firstName, readToken, type Api, type Whoami } from "@laeti/core";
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

function Root() {
  const [me, setMe] = useState<Whoami | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [welcome, setWelcome] = useState(() => { try { return sessionStorage.getItem("laeti_welcome") !== "1"; } catch { return false; } });
  useEffect(() => {
    if (!token) return;
    api.call<Whoami>("whoami").then((w) => {
      setMe(w);
      if (w.role === "admin") {
        // Icônes et manifeste propres au gestionnaire (?v= force le rafraîchissement du cache)
        document.querySelector<HTMLLinkElement>("link[rel=manifest]")?.setAttribute("href", "manifest-admin.webmanifest?v=3");
        document.querySelector<HTMLLinkElement>("link[rel=icon]")?.setAttribute("href", "admin-192.png?v=3");
        document.querySelector<HTMLLinkElement>("link[rel=apple-touch-icon]")?.setAttribute("href", "admin-180.png?v=3");
      }
    }, (e) => setErr(e.message));
  }, []);

  if (!token) return <NoLink />;
  if (err) return <div className="page"><Empty title="Accès impossible">{err}. Demande un nouveau lien à ton gestionnaire.</Empty></div>;
  if (!me) return <div className="page"><Loading /></div>;
  if (welcome) return <Welcome me={me} onGo={() => { try { sessionStorage.setItem("laeti_welcome", "1"); } catch { /* */ } setWelcome(false); }} />;
  return (
    <AppProvider api={api} me={me} demo={!!demoRole}>
      <NavProvider initialTab={me.role === "admin" ? "planning" : "home"}>
        {me.role === "admin" ? <AdminApp /> : <AgentApp />}
        {demoRole && <div className="demo-flag">Démo</div>}
      </NavProvider>
    </AppProvider>
  );
}

function Welcome({ me, onGo }: { me: Whoami; onGo: () => void }) {
  const admin = me.role === "admin";
  return (
    <div className="welcome">
      <div className="welcome-in">
        <div className="welcome-tag" aria-hidden="true"><span /></div>
        <h1 className="welcome-name">SLPCK CORP</h1>
        <p className="welcome-line">{admin ? "Ménages, logements et agents, au même endroit." : "Tes ménages du jour, pièce par pièce."}</p>
        <p className="welcome-hi">Bonjour {firstName(me.name)}</p>
        <Button size="lg" block className="welcome-go" onClick={onGo}>{admin ? "Ouvrir le planning" : "Voir mes missions"}</Button>
      </div>
    </div>
  );
}

function NoLink() {
  return (
    <div className="page">
      <Empty title="Lien d'accès manquant">Ouvre l'appli avec le lien personnel que ton gestionnaire t'a envoyé.</Empty>
      <div className="card flat" style={{ textAlign: "center" }}>
        <p className="t-sub" style={{ marginTop: 0 }}>Envie de faire le tour sans compte ?</p>
        <div className="row gap-s" style={{ justifyContent: "center" }}>
          <a className="btn" href="?demo=agent">Démo agent</a><a className="btn" href="?demo=admin">Démo gestionnaire</a>
        </div>
      </div>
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
