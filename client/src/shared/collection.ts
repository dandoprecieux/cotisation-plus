// Minimal stub for shared collection utilities used in the UI
// In the original project these would contain proper implementations.

export type EventType = string; // placeholder – actual enum omitted

// Collection of event types (placeholder – actual enum omitted)
export const EVENT_TYPES: ReadonlyArray<EventType> = [] as const;

// Simple label mapping (placeholder)
export const EVENT_LABELS: Record<EventType, string> = {};

// Basic FCFA formatter – formats a number as a string with thousands separator and "FCFA"
export function formatFcfa(value: number): string {
  return `${value.toLocaleString('fr-FR')} FCFA`;
}
