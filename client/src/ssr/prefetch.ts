import { trpc } from "@/lib/trpc";
import { BRAND_OG_IMAGE, SITE_DESCRIPTION, SITE_NAME } from "@shared/siteMeta";
import { type QueryClient } from "@tanstack/react-query";
import { getQueryKey } from "@trpc/react-query";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../../server/routers";

export type HeadMeta = {
  title: string;
  description: string;
  ogType?: "website" | "article";
  ogImage?: string;
  ogImageAlt?: string;
  publishedTime?: string;
  modifiedTime?: string;
  canonicalPath?: string;
  locale?: string;
  noindex?: boolean;
  notFound?: boolean;
};

type RouterOutput = inferRouterOutputs<AppRouter>;

export type SsrPrefetch = {
  publicCollection: (slug: string) => Promise<RouterOutput["collections"]["publicBySlug"]>;
};

async function seed(queryClient: QueryClient, key: unknown, data: unknown) {
  (queryClient as any).setQueryData(key, data);
}

export async function prefetchForPath(url: string, queryClient: QueryClient, prefetch: SsrPrefetch): Promise<HeadMeta> {
  let path = url.split("?")[0];
  try { path = decodeURI(path); } catch { /* conserver le chemin reçu */ }
  const clean = path.replace(/\/+$/, "") || "/";
  const homeHead = { title: `${SITE_NAME} — La solidarité, simplement organisée`, description: SITE_DESCRIPTION, ogImage: BRAND_OG_IMAGE, ogImageAlt: "Une famille africaine réunie autour d’un geste de solidarité", canonicalPath: "/", locale: "fr_FR" };

  if (clean === "/") return homeHead;
  const collectionMatch = clean.match(/^\/c\/([^/]+)$/);
  if (collectionMatch) {
    const slug = collectionMatch[1];
    const collection = await prefetch.publicCollection(slug);
    if (!collection) return { ...homeHead, notFound: true };
    await seed(queryClient, getQueryKey(trpc.collections.publicBySlug, { slug }, "query"), collection);
    return {
      title: collection.title?.trim() ? `${collection.title} · ${SITE_NAME}` : SITE_NAME,
      description: collection.description || SITE_DESCRIPTION,
      ogType: "article",
      ogImage: collection.photoUrl || BRAND_OG_IMAGE,
      ogImageAlt: `Collecte ${collection.title}`,
      publishedTime: collection.createdAt ? new Date(collection.createdAt).toISOString() : undefined,
      modifiedTime: collection.updatedAt ? new Date(collection.updatedAt).toISOString() : undefined,
      canonicalPath: clean,
      locale: "fr_FR",
    };
  }
  if (clean === "/dashboard" || clean === "/nouvelle-collecte" || clean === "/parametres" || clean === "/partager-avis" || clean === "/admin") return { ...homeHead, noindex: true, canonicalPath: undefined };
  if (clean === "/conditions-generales") return { title: `Conditions générales d’utilisation · ${SITE_NAME}`, description: "Les conditions d’utilisation du service Cotisation+.", canonicalPath: clean, locale: "fr_FR" };
  if (clean === "/confidentialite") return { title: `Politique de confidentialité · ${SITE_NAME}`, description: "La politique de confidentialité du service Cotisation+.", canonicalPath: clean, locale: "fr_FR" };
  if (clean === "/mentions-legales") return { title: `Mentions légales · ${SITE_NAME}`, description: "Les mentions légales du service Cotisation+.", canonicalPath: clean, locale: "fr_FR" };
  return { ...homeHead, notFound: true, canonicalPath: undefined };
}
