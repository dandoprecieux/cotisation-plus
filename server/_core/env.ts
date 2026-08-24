/**
 * Configuration d'environnement validée
 * Les variables requises doivent être définies pour un fonctionnement correct
 */

// Variables requises en production mais optionnelles en développement
const REQUIRED_ENV_VARS = [
  'VITE_APP_ID',
  'JWT_SECRET',
  'DATABASE_URL',
  'OAUTH_SERVER_URL',
  'OWNER_OPEN_ID',
  'BUILT_IN_FORGE_API_KEY',
] as const;

function validateEnvVars() {
  const missing: string[] = [];
  for (const key of REQUIRED_ENV_VARS) {
    if (!process.env[key] && process.env.NODE_ENV === "production") {
      missing.push(key);
    }
  }

  if (missing.length > 0) {
    console.warn(`[Env] Variables manquantes: ${missing.join(', ')}`);
  }
}

validateEnvVars();

export const ENV = {
  appId: process.env.VITE_APP_ID ?? "",
  cookieSecret: process.env.JWT_SECRET ?? "",
  databaseUrl: process.env.DATABASE_URL ?? "",
  oAuthServerUrl: process.env.OAUTH_SERVER_URL ?? "",
  ownerOpenId: process.env.OWNER_OPEN_ID ?? "",
  isProduction: process.env.NODE_ENV === "production",
  forgeApiUrl: process.env.BUILT_IN_FORGE_API_URL ?? "",
  forgeApiKey: process.env.BUILT_IN_FORGE_API_KEY ?? "",
  pawaPayApiToken: process.env.PAWAPAY_API_TOKEN ?? "",
  pawaPayBaseUrl: process.env.PAWAPAY_BASE_URL ?? "https://api.sandbox.pawapay.io",
  exchangeRateApiKey: process.env.EXCHANGERATE_API_KEY ?? "",
};
