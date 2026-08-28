import { HydrationBoundary, QueryClient, QueryClientProvider, type DehydratedState } from "@tanstack/react-query";
import { hydrateRoot } from "react-dom/client";
import App from "./App";
import { startLogin } from "./const";
import "./index.css";

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } });

function redirectToLoginIfUnauthorized(error: unknown) {
  // Do not redirect on landing page
  if (typeof window !== 'undefined' && window.location.pathname === '/') {
    return;
  }
  if (error instanceof Error && error.message === 'Unauthorized') {
    startLogin();
  }
}

queryClient.getQueryCache().subscribe((event) => {
  if (event.type === "updated" && event.action.type === "error") {
    redirectToLoginIfUnauthorized(event.query.state.error);
  }
});

const rawState = (window as Window & { __RQ_STATE__?: unknown }).__RQ_STATE__;
const dehydratedState = (rawState ? JSON.parse(JSON.stringify(rawState)) : undefined) as DehydratedState | undefined;
const root = document.getElementById("root");

if (root) {
  hydrateRoot(root, <QueryClientProvider client={queryClient}><HydrationBoundary state={dehydratedState}><App /></HydrationBoundary></QueryClientProvider>);
}
