import { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";

export { COOKIE_NAME, ONE_YEAR_MS };

// Redirect to the Cloudflare Worker auth endpoint for Google login via Supabase
export const startLogin = () => {
  window.location.href = "https://cotisation-plus.dahoundoprecieux414.workers.dev/api/auth/login";
};
