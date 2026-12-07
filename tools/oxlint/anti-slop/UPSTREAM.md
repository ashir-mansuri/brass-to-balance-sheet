# Vendored anti-slop Oxlint plugin

- **Source:** the `install-anti-slop` skill bundle (`assets/anti-slop`), MIT licence, © 2026 Dillon Mulroy (see `LICENSE` here).
- **Upstream repository and commit:** unknown – the bundle carries no repository URL or commit id.
- **Pristine snapshot:** 38 files copied verbatim on 2026-12-07 with the skill's `scripts/install.mjs`. SHA-256 of the sorted per-file `sha256sum` list of the bundle: `24f771967ed0c6595fcac4adb93086b4996ccb06a570146f059e720bbf807acf`. Re-run that command on a newer bundle to see whether it changed.
- **Installed path:** `tools/oxlint/anti-slop/` (generic plugin `index.ts`; the opt-in `effect/` plugin is copied but not registered – this project does not use Effect).
- **Configuration:** `.oxlintrc.json` at the project root registers the plugin and enables all generic rules at `error`, plus `oxc/no-accumulating-spread`.
- **Nested vendor code:** `vendor/eslint-stylistic/` keeps its own `LICENSE` and `UPSTREAM.md`.

## Local deviations

- `LICENSE` added beside the plugin (the MIT notice must travel with copies). No rule files were changed.

## Not yet done

- **Dependencies are not installed.** The machine that set this up had no access to the npm registry, so the current versions could not be looked up. To run the rules, install the same exact version of both packages as development dependencies, for example:
  `npm install --save-dev --save-exact oxlint@<version> @oxlint/plugins@<version>` (check the version with `npm view oxlint version`), then run `npx oxlint`.
- Until then the rules were applied with an equivalent check on the TypeScript compiler, and the code was cleaned to zero findings (December 2026).
