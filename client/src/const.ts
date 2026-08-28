import { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";
import { API_BASE } from "@/lib/api";

export { COOKIE_NAME, ONE_YEAR_MS };

// Redirect to the Cloudflare Worker auth endpoint for Google login via Supabase
export const startLogin = () => {
  window.location.href = `${API_BASE}/auth/login`;
};
