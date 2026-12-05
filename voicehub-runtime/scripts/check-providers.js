/** Local version of GET /diagnostics: node scripts/check-providers.js (needs the provider keys in the environment). */
const { checkProviders } = require('../src/lib/diagnostics');

checkProviders().then((out) => { console.log(JSON.stringify(out, null, 2)); process.exit(); });
