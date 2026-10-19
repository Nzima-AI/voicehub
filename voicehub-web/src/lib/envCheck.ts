/**
 * Next.js doesn't have a single "server boot" hook the way a plain Node
 * process does — every serverless function is its own cold start. This
 * runs once per cold start (imported from db.ts, which nearly every route
 * touches) and warns loudly in the function logs if something critical is
 * missing, rather than letting it fail confusingly three requests later
 * inside whatever code path first happens to touch that var.
 */
const REQUIRED_IN_PRODUCTION = [
  'DATABASE_URL',
  'NEXTAUTH_SECRET',
  'RUNTIME_API_SECRET',
  'APOLLO_KEY_ENCRYPTION_SECRET',
];

let checked = false;

export function checkRequiredEnvVars() {
  if (checked || process.env.NODE_ENV !== 'production') return;
  checked = true;

  const missing = REQUIRED_IN_PRODUCTION.filter((name) => !process.env[name]);
  if (missing.length) {
    console.error(
      `[env-check] Missing required production env vars: ${missing.join(', ')}. ` +
        'Features depending on them will fail at request time rather than at build time.'
    );
  }
}
