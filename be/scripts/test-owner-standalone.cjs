/* Windows/Linux: node be/scripts/test-owner-standalone.cjs [--regression] */
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '../src');
require.extensions['.ts'] = (mod, file) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      experimentalDecorators: true,
      emitDecoratorMetadata: true,
      esModuleInterop: true,
    },
    fileName: file,
  });
  mod._compile(outputText, file);
};
require(path.join(root, 'owner/standalone/owner-standalone.http.spec.ts'));
if (process.argv.includes('--regression')) {
  for (const spec of [
    'bookings/booking-policy.spec.ts',
    'bookings/booking-transitions.spec.ts',
    'owner/pricing/price-calculator.spec.ts',
    'complaints/complaint-policy.spec.ts',
    'auth/auth.service.spec.ts',
    'integration/web-projection.spec.ts',
  ]) require(path.join(root, spec));
}
