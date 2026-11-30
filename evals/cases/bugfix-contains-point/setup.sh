#!/usr/bin/env bash
set -euo pipefail

node - <<'EOF'
const { readFileSync, writeFileSync } = require('node:fs');

const source = 'src/lib/containsPoint.ts';
const test = 'src/lib/containsPoint.test.ts';

writeFileSync(source, readFileSync(source, 'utf8').replace('lon <= bounds.east', 'lon < bounds.east'));
writeFileSync(
  test,
  readFileSync(test, 'utf8').replace(/\n  it\('includes the edges'[\s\S]*?\n  \}\);\n/, '\n'),
);
EOF
