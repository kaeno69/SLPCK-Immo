// Grille d'agenda : les heures sur le côté, une colonne par jour ou par
// agent, chaque mission placée à son horaire. Utilisée par le planning
// de l'agent (jour, semaine) et du gestionnaire (jour par agent, semaine).
import { Icon } from "@laeti/ui";
import { ChannelTag } from "./channel";
import React, { useEffect, useState } from "react";
import { hm, missionTitle, toIso, type Mission } from "@laeti/core";

export interface GridColumn {
  key: string;
  /** En-tête de colonne (jour ou agent) */
  head: React.ReactNode;
  missions: Mission[];
  /** Colonne mise en avant (aujourd'hui) */
  highlight?: boolean;
  /** Date de la colonne, pour tracer la ligne « maintenant » */
  date?: string;
}

const toMin = (t?: string | null) => { if (!t) return null; const [h, m] = t.split(":").map(Number); return h * 60 + m; };

/** Place les missions qui se chevauchent côte à côte. */
function layout(list: Mission[]) {
  const timed = list.filter((m) => toMin(m.start_time) !== null)
    .map((m) => ({ m, a: toMin(m.start_time)!, b: Math.max(toMin(m.end_time) ?? 0, toMin(m.start_time)! + 30) }))
    .sort((x, y) => x.a - y.a || y.b - x.b);
  const out: { m: Mission; a: number; b: number; col: number; cols: number }[] = [];
  let cluster: typeof out = [], end = -1;
  const flush = () => { const n = Math.max(1, ...cluster.map((c) => c.col + 1)); cluster.forEach((c) => (c.cols = n)); out.push(...cluster); cluster = []; };
  for (const e of timed) {
    if (cluster.length && e.a >= end) flush(), (end = -1);
    const used = new Set(cluster.filter((c) => c.b > e.a).map((c) => c.col));
    let col = 0; while (used.has(col)) col++;
    cluster.push({ ...e, col, cols: 1 }); end = Math.max(end, e.b);
  }
  flush();
  return out;
}

export function TimeGrid({ columns, onOpen, colorOf, compact, hourHeight = 56, subtitle, showChannel, selectedId }: {
  /** Mission dont la fiche est ouverte à côté */
  selectedId?: string;
  /** Gestionnaire : affiche la provenance (Airbnb, Booking) */
  showChannel?: boolean;
  columns: GridColumn[];
  onOpen: (m: Mission) => void;
  /** Couleur de repère d'une mission (par agent) */
  colorOf?: (m: Mission) => string;
  /** Colonnes étroites (semaine sur téléphone) : texte réduit */
  compact?: boolean;
  hourHeight?: number;
  /** Seconde ligne d'un bloc : par défaut, le logement d'une mission particulière */
  subtitle?: (m: Mission) => string | undefined;
}) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(t); }, []);

  // Plage horaire : 7h–20h, élargie si une mission en sort
  const all = columns.flatMap((c) => c.missions);
  const starts = all.map((m) => toMin(m.start_time)).filter((x): x is number => x !== null);
  const ends = all.map((m) => toMin(m.end_time)).filter((x): x is number => x !== null);
  const from = Math.min(7, ...starts.map((x) => Math.floor(x / 60)));
  const to = Math.max(20, ...ends.map((x) => Math.ceil(x / 60)));
  const H = hourHeight, total = (to - from) * H;
  const y = (min: number) => ((min - from * 60) / 60) * H;
  const today = toIso(now), nowMin = now.getHours() * 60 + now.getMinutes();
  const untimed = columns.some((c) => c.missions.some((m) => !m.start_time));

  return (
    <div className={`tg${compact ? " compact" : ""}`}>
      <div className="tg-head">
        <div className="tg-rail" />
        {columns.map((c) => <div key={c.key} className={`tg-colhead${c.highlight ? " on" : ""}`}>{c.head}</div>)}
      </div>
      {untimed && (
        <div className="tg-allday">
          <div className="tg-rail"><span>libre</span></div>
          {columns.map((c) => (
            <div key={c.key} className="tg-allday-col">
              {c.missions.filter((m) => !m.start_time).map((m) => (
                <button key={m.id} type="button" className={`tg-chip ${m.status}`} style={{ borderLeftColor: colorOf?.(m) }} onClick={() => onOpen(m)}>{missionTitle(m)}</button>
              ))}
            </div>
          ))}
        </div>
      )}
      <div className="tg-body" style={{ height: total }}>
        <div className="tg-rail">
          {Array.from({ length: to - from }, (_, i) => <span key={i} style={{ top: i * H }}>{from + i}h</span>)}
        </div>
        {Array.from({ length: to - from }, (_, i) => <div key={i} className="tg-line" style={{ top: i * H }} />)}
        {columns.map((c) => (
          <div key={c.key} className={`tg-col${c.highlight ? " on" : ""}`}>
            {layout(c.missions).map(({ m, a, b, col, cols }) => {
              const h = Math.max(22, y(b) - y(a) - 3);
              const sub = subtitle ? subtitle(m) : m.kind === "speciale" ? m.property?.name : undefined;
              return (
                <button key={m.id} type="button" className={`tg-block ${m.status}${m.property?.photo_url ? " has-photo" : ""}${m.upsells?.length ? " up" : ""}${!compact && cols === 1 && columns.length <= 3 ? " wide" : ""}${m.id === selectedId ? " sel" : ""}`} onClick={() => onOpen(m)}
                  title={`${missionTitle(m)} · ${hm(m.start_time)} – ${hm(m.end_time)}`}
                  style={{ top: y(a), height: h, left: `calc(${(col * 100) / cols}% + 3px)`, width: `calc(${100 / cols}% - 6px)`, ["--stripe" as string]: colorOf?.(m) }}>
                  {m.property?.photo_url && <><img className="tg-photo" src={m.property.photo_url} alt="" loading="lazy" /><span className="tg-shade" /></>}
                  {!(compact && cols > 1) && <>
                    <span className="tg-time"><span>{hm(m.start_time)}{!compact && cols === 1 && m.end_time ? ` – ${hm(m.end_time)}` : ""}</span>{showChannel && cols === 1 && <ChannelTag c={m.channel} small />}{!!m.upsells?.length && <span className="tg-upn" title={`${m.upsells.length} Upsell${m.upsells.length > 1 ? "s" : ""} pour ce séjour`}><Icon name="gift" size={11} />{m.upsells.length}</span>}</span>
                    <span className="tg-title">{missionTitle(m)}</span>
                  </>}
                  {!compact && sub && h > 64 && <span className="tg-sub">{sub}</span>}
                  {!compact && h > 84 && m.next_checkin === m.date && m.status !== "annulee" && <span className="tg-flag">Voyageurs le jour même</span>}
                </button>
              );
            })}
            {c.date === today && nowMin >= from * 60 && nowMin <= to * 60 && <div className="tg-now" style={{ top: y(nowMin) }} />}
          </div>
        ))}
      </div>
    </div>
  );
}

export const AGENT_COLORS = ["#8970EC", "#5FC4D9", "#F3BC62", "#7FD6A4", "#FF8FB1", "#B7B3CC"];
