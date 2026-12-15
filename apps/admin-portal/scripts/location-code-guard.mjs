// Checks lib/location-code.ts against codes read from the live citizen site, so the portal shows
// the same code the citizen site and the API give for the same spot.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = await readFile(path.join(root, 'lib/location-code.ts'), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
});
const lib = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
const { points } = JSON.parse(await readFile(path.join(root, 'scripts/fixtures/live-location-codes.json'), 'utf8'));

const failures = [];
const assert = (condition, message) => {
  if (!condition) failures.push(message);
};

function metresBetween([lat1, lon1], [lat2, lon2]) {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6_371_008.8 * Math.asin(Math.sqrt(a));
}

for (const [latitude, longitude, code] of points) {
  assert(lib.encodeLocationCode(latitude, longitude) === code, `${latitude}, ${longitude} should encode to ${code}`);
  const decoded = lib.decodeLocationCode(code);
  assert(decoded?.code === code, `${code} should decode`);
  if (decoded) {
    assert(lib.encodeLocationCode(decoded.latitude, decoded.longitude) === code, `${code} centre should re-encode to itself`);
    // Half the diagonal of a 5 m square is 3.54 m.
    assert(metresBetween([latitude, longitude], [decoded.latitude, decoded.longitude]) <= 3.6, `${code} centre should sit inside its square`);
  }
}

const example = lib.decodeLocationCode('bi cnza 6847');
assert(example?.code === 'BI-CNZA-6847', 'lower case and spaces should be accepted');
assert(example && metresBetween([example.latitude, example.longitude], [3.753111, 8.781322]) < 1, 'BI-CNZA-6847 should be in Malabo');
assert(example?.row === 68 && example?.column === 47, 'spot digits are row then column');
assert(lib.spotOutline(example).length === 4 && lib.areaOutline(example).length === 4, 'outlines have four corners');
assert(lib.spotGridLines(example, 10).length === 22, 'a grid every 10 spots has 11 lines each way');

for (const bad of ['', 'XX-CNZA-6847', 'BI-CNZI-6847', 'BI-CNZA-684', 'EG-BN-MALABO-001A', 'BI-ZZZZ-0000']) {
  assert(lib.decodeLocationCode(bad) === null, `"${bad}" should not decode`);
}
assert(lib.encodeLocationCode(0, 0) === null, 'a point outside the national grids has no code');

if (failures.length) {
  console.error(`location-code-guard failed:\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log(`location-code-guard passed (${points.length} live codes)`);
