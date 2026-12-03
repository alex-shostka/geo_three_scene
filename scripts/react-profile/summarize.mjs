import { readFileSync } from 'node:fs';
import { summarizeCommits } from './summarizeCommits.mjs';

const args = process.argv.slice(2);
const file = args.find((arg) => !arg.startsWith('--'));

if (!file) {
  console.error('usage: node scripts/react-profile/summarize.mjs <recording.json> [--all]');
  process.exit(1);
}

const recording = JSON.parse(readFileSync(file, 'utf8'));
const { components, topBySelfMs, topByRenders, ...totals } = summarizeCommits(recording, {
  all: args.includes('--all'),
});

console.log(`${recording.url} · ${recording.width}×${recording.height} · DPR ${recording.devicePixelRatio}`);
console.log(recording.userAgent);
console.table(totals);
console.log('Top components by self time');
console.table(topBySelfMs);
console.log('Top components by renders');
console.table(topByRenders);
console.log(`CesiumGlobe renders: ${components.find(({ name }) => name === 'CesiumGlobe')?.renders ?? 0}`);
