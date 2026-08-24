import { SITE_NAME } from "@shared/siteMeta";
import { useEffect } from "react";
import { useLocation } from "wouter";

const titles: Record<string, string> = {
  "/": `${SITE_NAME} — La solidarité, simplement organisée`,
  "/dashboard": `Tableau de bord · ${SITE_NAME}`,
  "/nouvelle-collecte": `Nouvelle collecte · ${SITE_NAME}`,
};

export function Head() {
  const [location] = useLocation();
  useEffect(() => {
    const title = titles[location.replace(/\/+$/, "") || "/"];
    if (title) document.title = title;
  }, [location]);
  return null;
}

export function useDocumentTitle(title: string | undefined) {
  useEffect(() => {
    document.title = title?.trim() ? `${title} · ${SITE_NAME}` : SITE_NAME;
  }, [title]);
}
