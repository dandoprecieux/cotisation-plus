import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRoot } from "react-dom/client";
import App from "./App";
import { startLogin } from "./const";
import "./index.css";


function shouldRedirectOnUnauthorized() {
  return typeof window !== "undefined" && window.location.pathname !== "/";
}
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error: any) => {
        if (error?.status === 401 && shouldRedirectOnUnauthorized()) {
          startLogin();
          return false;
        }
        return failureCount < 2;
      },
    },
    mutations: {
      onError: (error: any) => {
        if (error?.status === 401 && shouldRedirectOnUnauthorized()) {
          startLogin();
        }
      },
    },
  },
});

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queryClient}>
    <App />
  </QueryClientProvider>
);
