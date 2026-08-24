import { httpBatchLink } from "@trpc/client";
import { dehydrate, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToString } from "react-dom/server";
import React from "react";
import superjson from "superjson";
import { Router } from "wouter";
import App from "./App";
import { trpc } from "./lib/trpc";
import { prefetchForPath, type HeadMeta, type SsrPrefetch } from "./ssr/prefetch";

export type RenderResult = { html: string; dehydratedState: unknown; head: HeadMeta };

export async function render(url: string, prefetch: SsrPrefetch): Promise<RenderResult> {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } });
  const separator = url.indexOf("?");
  const ssrPath = separator === -1 ? url : url.slice(0, separator);
  const ssrSearch = separator === -1 ? "" : url.slice(separator + 1);
  const head = await prefetchForPath(url, queryClient, prefetch);
  const trpcClient = trpc.createClient({ links: [httpBatchLink({ url: "/api/trpc", transformer: superjson })] });
  const html = renderToString(
    <trpc.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>
        <Router ssrPath={ssrPath} ssrSearch={ssrSearch}><App /></Router>
      </QueryClientProvider>
    </trpc.Provider>,
  );
  return { html, dehydratedState: dehydrate(queryClient), head };
}
