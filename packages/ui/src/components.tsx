// Composants d'interface partagés par toutes les applis SLPCK CORP.
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { ICONS, type IconName } from "./icons";
import type { Mission, MissionStatus } from "@laeti/core";
import { STATUS_LABEL, hm, missionTitle } from "@laeti/core";

type Children = { children?: React.ReactNode };

export function Icon({ name, size = 20, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true" fill="none" stroke="currentColor"
      strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: ICONS[name] }} />
  );
}

export const Spinner = () => <span className="spinner" role="status" aria-label="Chargement" />;
export const Loading = () => <div className="center"><Spinner /></div>;

export function Empty({ title, children, action }: { title: string; action?: React.ReactNode } & Children) {
  return <div className="empty"><h3>{title}</h3>{children && <p>{children}</p>}{action}</div>;
}

// ------------------------------------------------------------ toasts

type ToastFn = (msg: string, err?: boolean) => void;
const ToastCtx = createContext<ToastFn>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: Children) {
  const [list, setList] = useState<{ id: number; msg: string; err?: boolean }[]>([]);
  const show = useCallback<ToastFn>((msg, err) => {
    const id = Date.now() + Math.random();
    setList((l) => [...l.slice(-2), { id, msg, err }]);
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), err ? 4800 : 2600);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div className="toasts" aria-live="polite">{list.map((t) => <div key={t.id} className={`toast${t.err ? " err" : ""}`}>{t.msg}</div>)}</div>
    </ToastCtx.Provider>
  );
}

// ------------------------------------------------------------ boutons

type BtnProps = Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> & {
  variant?: "primary" | "soft" | "ghost" | "danger" | "danger fill" | "default";
  size?: "sm" | "lg"; block?: boolean; icon?: IconName;
  /** Une action asynchrone : le bouton affiche un chargement et les erreurs partent en toast */
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => unknown;
};
export function Button({ variant = "default", size, block, icon, onClick, children, className = "", disabled, ...rest }: BtnProps) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);
  const cls = ["btn", variant !== "default" && variant, size, block && "block", className].filter(Boolean).join(" ");
  return (
    <button type="button" {...rest} className={cls} disabled={disabled || busy} onClick={async (e) => {
      if (!onClick) return;
      const r = onClick(e);
      if (r && typeof (r as Promise<unknown>).then === "function") {
        setBusy(true);
        try { await r; } catch (err) { toast((err as Error).message, true); } finally { if (alive.current) setBusy(false); }
      }
    }}>
      {busy ? <Spinner /> : icon && <Icon name={icon} />}{children}
    </button>
  );
}

export function IconButton({ icon, label, onClick, plain, dot }: { icon: IconName; label: string; onClick?: () => void; plain?: boolean; dot?: boolean }) {
  return (
    <button type="button" className={`icon-btn${plain ? " plain" : ""}`} aria-label={label} title={label} onClick={onClick}>
      <Icon name={icon} />{dot && <span className="dot" />}
    </button>
  );
}

// ------------------------------------------------------------ statut, progression

export function StatusPill({ status }: { status: MissionStatus }) {
  return <span className={`pill ${status}`}>{STATUS_LABEL[status] ?? status}</span>;
}
export function Progress({ pct, tone }: { pct: number; tone?: "warn" | "bad" }) {
  return <div className={`bar${tone ? " " + tone : ""}`} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} /></div>;
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map(([k, l]) => <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)}>{l}</button>)}
    </div>
  );
}
export function Chips<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string, number?][]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map(([k, l, n]) => <button key={k} type="button" className="chip" aria-pressed={value === k} onClick={() => onChange(k)}>{l}{n ? <span className="n">{n}</span> : null}</button>)}
    </div>
  );
}

// ------------------------------------------------------------ champ de formulaire

export function Field({ label, hint, children }: { label: string; hint?: React.ReactNode } & Children) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}

// ------------------------------------------------------------ feuille modale

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void } & Children) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="sheet-bg" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="row" style={{ marginBottom: 14 }}>
          <h2 className="grow t-title">{title}</h2>
          <IconButton icon="x" label="Fermer" plain onClick={onClose} />
        </div>
        {children}
      </div>
    </div>
  );
}
/** Petit gestionnaire de feuille : const [sheet, open] = useSheet(); open("Titre", <contenu/>) */
export function useSheet(): [React.ReactNode, (title: string, body: React.ReactNode) => void, () => void] {
  const [s, set] = useState<{ title: string; body: React.ReactNode } | null>(null);
  const close = useCallback(() => set(null), []);
  return [s ? <Sheet title={s.title} onClose={close}>{s.body}</Sheet> : null, (title, body) => set({ title, body }), close];
}

// ------------------------------------------------------------ photos

export function Lightbox({ url, onClose }: { url: string; onClose: () => void }) {
  return <div className="lightbox" onClick={onClose} role="dialog" aria-label="Photo"><img src={url} alt="" /></div>;
}
export function PhotoGrid({ photos, onDelete, onAdd, addLabel = "Ajouter" }: {
  photos: { id: string; url: string }[]; onDelete?: (id: string) => void; onAdd?: () => void; addLabel?: string;
}) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <>
      <div className="photos">
        {onAdd && <button type="button" className="ph-add" onClick={onAdd}><Icon name="cam" /><span>{addLabel}</span></button>}
        {photos.map((p) => (
          <div key={p.id} className="ph" onClick={() => setOpen(p.url)}>
            <img src={p.url} alt="" loading="lazy" />
            {onDelete && <button type="button" className="x" aria-label="Supprimer la photo" onClick={(e) => { e.stopPropagation(); onDelete(p.id); }}>×</button>}
          </div>
        ))}
      </div>
      {open && <Lightbox url={open} onClose={() => setOpen(null)} />}
    </>
  );
}
export function Thumb({ url, large }: { url?: string | null; large?: boolean }) {
  return <div className={`thumb${large ? " lg" : ""}`} style={url ? { backgroundImage: `url("${url}")` } : undefined}>{!url && <Icon name="home" />}</div>;
}
export function Avatar({ name, src, size = 48 }: { name: string; src?: string; size?: number }) {
  return <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.42, backgroundImage: src ? `url("${src}")` : undefined }}>{!src && (name.trim()[0] || "?").toUpperCase()}</span>;
}

// ------------------------------------------------------------ carte porte-clés (mission)

export function KeyTag({ m, onClick, compact, extra, today }: { m: Mission; onClick?: () => void; compact?: boolean; extra?: React.ReactNode; today?: string }) {
  const special = m.kind === "speciale";
  const sameDay = m.next_checkin && m.next_checkin === m.date;
  return (
    <div role="button" tabIndex={0} className={`keytag ${m.status}${compact ? " compact" : ""}`} onClick={onClick}
      onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) { e.preventDefault(); onClick?.(); } }}>
      <span className="keytag-stub">
        <span className="keytag-time">{m.start_time ? hm(m.start_time) : "Libre"}</span>
        {m.end_time && <span className="keytag-end">→ {hm(m.end_time)}</span>}
      </span>
      <span className="keytag-body">
        <span className="row" style={{ gap: 8, alignItems: "flex-start" }}>
          <span className="grow">
            {special && <span className="pill flag" style={{ marginBottom: 4 }}>Mission particulière</span>}
            <span className="keytag-title" style={{ display: "block" }}>{missionTitle(m)}</span>
          </span>
          {!!m.upsells?.length && <span className="up-badge" title="Upsells commandés par le voyageur"><Icon name="gift" size={14} />Upsells{m.upsells.length > 1 ? ` · ${m.upsells.length}` : ""}</span>}
          {m.status !== "a_faire" && <StatusPill status={m.status} />}
        </span>
        {special && <span className="meta"><Icon name="home" />{m.property?.name}</span>}
        {!!m.upsells?.length && !compact && <span className="meta up-meta"><Icon name="gift" />{m.upsells.map((u) => u.name + (u.qty > 1 ? ` ×${u.qty}` : "") + (u.time ? ` (${u.time.replace(":", " h ")})` : "")).join(" · ")}</span>}
        {m.next_checkin && m.status !== "annulee" && (
          <span className={`meta${sameDay ? " arrival" : ""}`}><Icon name="key" />{sameDay ? "Voyageurs attendus le jour même" : `Prochaine arrivée ${new Date(m.next_checkin + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" })}`}</span>
        )}
        {extra}
      </span>
    </div>
  );
}

/** Carte de mission avec la photo du logement en fond (planning, vue Liste). */
export function PhotoTag({ m, onClick, extra, color }: { m: Mission; onClick?: () => void; extra?: React.ReactNode; color?: string }) {
  const special = m.kind === "speciale";
  const sameDay = m.next_checkin && m.next_checkin === m.date;
  const photo = m.property?.photo_url;
  const ups = m.upsells ?? [];
  return (
    <div role="button" tabIndex={0} className={`phototag ${m.status}${photo ? "" : " nophoto"}${ups.length ? " up" : ""}`} onClick={onClick}
      style={{ ["--tint" as string]: color ?? "#8970EC" }}
      onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) { e.preventDefault(); onClick?.(); } }}>
      <span className="phototag-hero">
        {photo && <img src={photo} alt="" loading="lazy" />}
        <span className="phototag-shade" />
        <span className="phototag-top"><span className="phototag-time"><i style={{ background: color ?? "#8970EC" }} />{m.start_time ? hm(m.start_time) : "Libre"}{m.end_time ? ` → ${hm(m.end_time)}` : ""}</span>
        <span className="phototag-badges">
          {m.status !== "a_faire" && <StatusPill status={m.status} />}
          {!!ups.length && <span className="up-badge" title="Upsells commandés par le voyageur"><Icon name="gift" size={14} />Upsells{ups.length > 1 ? ` · ${ups.length}` : ""}</span>}
        </span></span>
        <span className="phototag-title">{special && <small>Mission particulière</small>}{missionTitle(m)}</span>
      </span>
      <span className="phototag-body">
        {special && <span className="meta"><Icon name="home" />{m.property?.name}</span>}
        {extra}
        {!!ups.length && <span className="phototag-ups">{ups.map((u, i) => <span key={i}>{u.name}{u.qty > 1 ? ` ×${u.qty}` : ""}{u.time ? ` (${u.time.replace(":", " h ")})` : ""}</span>)}</span>}
        {m.next_checkin && m.status !== "annulee" && (
          <span className={`meta${sameDay ? " arrival" : ""}`}><Icon name="key" />{sameDay ? "Voyageurs attendus le jour même" : `Prochaine arrivée ${new Date(m.next_checkin + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" })}`}</span>
        )}
      </span>
    </div>
  );
}

// ------------------------------------------------------------ navigation par onglets

export interface TabDef { key: string; label: string; icon: IconName; badge?: number; /** libellé court pour la barre du bas */ short?: string }
export function TabBar({ tabs, current, onSelect, brand, mobileMax = 6 }: { tabs: TabDef[]; current: string; onSelect: (k: string) => void; brand?: React.ReactNode; mobileMax?: number }) {
  const [more, setMore] = useState(false);
  const item = (t: TabDef, short: boolean, onClick = () => onSelect(t.key)) => (
    <button key={t.key} type="button" className="tab" aria-current={current === t.key ? "page" : undefined} onClick={onClick}>
      <span className="ic"><Icon name={t.icon} /></span><span>{short ? t.short ?? t.label : t.label}</span>
      {!!t.badge && <span className="badge">{t.badge}</span>}
    </button>
  );
  // Sur téléphone, au-delà de mobileMax onglets, les derniers passent dans « Plus »
  const overflow = tabs.length > mobileMax;
  const visible = overflow ? tabs.slice(0, mobileMax - 1) : tabs;
  const hidden = overflow ? tabs.slice(mobileMax - 1) : [];
  const hiddenOn = hidden.find((t) => t.key === current);
  const hiddenBadge = hidden.reduce((n, t) => n + (t.badge || 0), 0);
  return (
    <>
      <nav className="tabbar" aria-label="Navigation"><div className="tabbar-in">
        {visible.map((t) => item(t, true))}
        {overflow && item({ key: hiddenOn ? hiddenOn.key : "__more", label: hiddenOn ? hiddenOn.short ?? hiddenOn.label : "Plus", icon: hiddenOn ? hiddenOn.icon : "dots", badge: hiddenBadge || undefined }, false, () => setMore(true))}
      </div></nav>
      <nav className="side" aria-label="Navigation">{brand}{tabs.map((t) => item(t, false))}</nav>
      {more && (
        <Sheet title="Plus" onClose={() => setMore(false)}>
          <div className="list">
            {hidden.map((t) => (
              <button key={t.key} type="button" className="list-item" aria-current={current === t.key ? "page" : undefined} onClick={() => { setMore(false); onSelect(t.key); }}>
                <span className="more-ic"><Icon name={t.icon} /></span><b className="grow">{t.label}</b>
                {!!t.badge && <span className="badge static">{t.badge}</span>}<Icon name="chevron" />
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </>
  );
}
