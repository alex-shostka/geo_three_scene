---
name: deps-report
description: Read-only dependency update report — what can be updated, what breaks, which packages must move together, and whether typescript-eslint supports TypeScript 7 yet.
disable-model-invocation: true
allowed-tools: Read Grep Glob WebFetch WebSearch Bash(npm outdated) Bash(npm outdated *) Bash(npm view *) Bash(npm ls *)
---

# Dependency update report

Do not change anything: no file edits, no npm install or npm update, no git commands. Do not ask questions at the end; the report is the whole answer.

1. Run `npm outdated` and read package.json. For each direct dependency with a newer version, note the current, wanted and latest versions, and whether the range in package.json allows the latest. A caret on a 0.x version (`^0.185.1`) allows only patch releases.
2. For cesium, three, @react-three/fiber, @react-three/drei, vite, vitest and typescript, read the release notes or changelog between the installed and the latest version and list breaking changes and deprecations. three ships breaking changes in minor releases, so check the three.js migration guide for every release in between.
3. Check peer dependencies: would updating three, react or vite break the peer ranges of @react-three/fiber, @react-three/drei, three-stdlib, @vitejs/plugin-react or vitest? Note nested copies (`npm ls three`).
4. Check whether typescript-eslint supports TypeScript 7 yet; the project has no ESLint only because of that. Run `npm view typescript-eslint version peerDependencies` and `npm view typescript-eslint@canary version peerDependencies`. Support exists only when the `typescript` peer range includes the installed version (`npm ls typescript`); blog posts and issues don't count. Report both ranges, and if one includes it, the first version that does.

## Output

- A table: package, installed, latest, allowed by package.json (yes/no), risk (low/medium/high), action.
- Per medium- or high-risk package: the breaking changes that touch code in this repo, with file paths found by grep.
- Packages that must be updated together.
- The typescript-eslint answer.
- Sources: links to the changelogs you read.
