// Plomberie commune de l'appli : accès API, données en cache, navigation.
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { Api, Whoami } from "@laeti/core";

// ------------------------------------------------------------ contexte appli

interface AppCtx {
  api: Api;
  me: Whoami;
  setMe: (m: Whoami) => void;
  demo: boolean;
  cache: Map<string, unknown>;
  version: number;
  /** Force le rechargement de toutes les données affichées */
  invalidate: () => void;
}
const Ctx = createContext<AppCtx>(null as unknown as AppCtx);
export const useApp = () => useContext(Ctx);

export function AppProvider({ api, me: me0, demo, children }: { api: Api; me: Whoami; demo: boolean; children: React.ReactNode }) {
  const [me, setMe] = useState(me0);
  const [version, setVersion] = useState(0);
  const cache = useRef(new Map<string, unknown>()).current;
  const invalidate = useCallback(() => setVersion((v) => v + 1), []);
  // Rafraîchit en revenant sur l'appli et sur ordre du service worker (notification)
  useEffect(() => {
    const vis = () => document.visibilityState === "visible" && invalidate();
    const msg = (e: MessageEvent) => e.data?.type === "refresh" && invalidate();
    document.addEventListener("visibilitychange", vis);
    navigator.serviceWorker?.addEventListener("message", msg);
    return () => { document.removeEventListener("visibilitychange", vis); navigator.serviceWorker?.removeEventListener("message", msg); };
  }, [invalidate]);
  return <Ctx.Provider value={{ api, me, setMe, demo, cache, version, invalidate }}>{children}</Ctx.Provider>;
}

/** Charge une donnée (avec cache) et la recharge après chaque invalidate(). */
export function useData<T>(key: string, load: (api: Api) => Promise<T>) {
  const { api, cache, version } = useApp();
  const [data, setData] = useState<T | undefined>(cache.get(key) as T | undefined);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    load(api).then((d) => { if (live) { cache.set(key, d); setData(d); setError(null); } })
      .catch((e) => live && setError(e.message));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version, tick]);
  const mutate = useCallback((d: T) => { cache.set(key, d); setData(d); }, [key, cache]);
  return { data, error, reload: () => setTick((t) => t + 1), mutate };
}

// ------------------------------------------------------------ navigation
// Onglets + pile d'écrans, branchée sur l'historique du navigateur pour
// que le bouton « retour » du téléphone fonctionne.

export type View = { type: string; [k: string]: any };
interface NavCtx {
  tab: string;
  view: View | null;
  setTab: (t: string) => void;
  push: (v: View) => void;
  back: () => void;
  /** Remplace l'écran courant (ex. après un enregistrement) */
  replace: (v: View | null) => void;
}
const Nav = createContext<NavCtx>(null as unknown as NavCtx);
export const useNav = () => useContext(Nav);

export function NavProvider({ initialTab, children }: { initialTab: string; children: React.ReactNode }) {
  const [tab, setTabState] = useState(initialTab);
  const [stack, setStack] = useState<View[]>([]);
  const depth = useRef(0);

  useEffect(() => {
    const pop = () => {
      if (depth.current > 0) { depth.current--; setStack((s) => s.slice(0, -1)); scrollTo(0, 0); }
    };
    addEventListener("popstate", pop);
    return () => removeEventListener("popstate", pop);
  }, []);

  const push = useCallback((v: View) => {
    depth.current++; history.pushState({ d: depth.current }, "");
    setStack((s) => [...s, v]); scrollTo(0, 0);
  }, []);
  const back = useCallback(() => { if (depth.current > 0) history.back(); }, []);
  const replace = useCallback((v: View | null) => {
    if (v) { setStack((s) => [...s.slice(0, -1), v]); scrollTo(0, 0); }
    else if (depth.current > 0) history.back(); // le popstate retire l'écran
  }, []);
  const setTab = useCallback((t: string) => {
    if (depth.current > 0) { history.go(-depth.current); depth.current = 0; }
    setStack([]); setTabState(t); scrollTo(0, 0);
  }, []);
  return <Nav.Provider value={{ tab, view: stack[stack.length - 1] ?? null, setTab, push, back, replace }}>{children}</Nav.Provider>;
}

/** Barre de titre d'un écran secondaire (avec retour). */
export function useBack() { return useNav().back; }
