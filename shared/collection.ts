export const EVENT_TYPES = ["obseques", "mariage", "bapteme", "dot", "tontine", "autre"] as const;

export type EventType = (typeof EVENT_TYPES)[number];

export const EVENT_LABELS: Record<EventType, string> = {
  obseques: "Obsèques",
  mariage: "Mariage",
  bapteme: "Baptême",
  dot: "Dot",
  tontine: "Tontine",
  autre: "Autre événement",
};

export function slugifyCollectionTitle(title: string) {
  const normalized = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 54);

  return normalized || "cotisation";
}

export function collectionIsOpen(deadline: Date | null, status: "active" | "closed"): boolean {
  if (status !== "active") return false;
  if (!deadline) return true;

  // Utiliser une méthode plus fiable pour la comparaison des dates
  const now = new Date();
  const deadlineDate = new Date(deadline);
  deadlineDate.setHours(0, 0, 0, 0);
  now.setHours(0, 0, 0, 0);

  return deadlineDate.getTime() >= now.getTime();
}

export function formatFcfa(amount: number) {
  return `${new Intl.NumberFormat("fr-FR").format(amount)} FCFA`;
}
