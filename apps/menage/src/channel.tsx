// Provenance d'une réservation (Airbnb, Booking), affichée discrètement côté gestionnaire.
// Rien n'est affiché si la provenance est inconnue.
import React from "react";

const LABEL: Record<string, string> = { airbnb: "Airbnb", booking: "Booking" };

export function ChannelTag({ c, small }: { c?: string | null; small?: boolean }) {
  const label = c ? LABEL[c] : null;
  if (!label) return null;
  return <span className={`ch-tag ${c}${small ? " sm" : ""}`} title={`Réservation ${label}`}>{label}</span>;
}
