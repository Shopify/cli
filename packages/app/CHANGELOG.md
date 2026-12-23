# @shopify/app

## 5.2.10

### Patch Changes

- `shopify app dev` now serves UI extension previews under a URL path that is unique to each run. After you restart `app dev`, open the new preview link or scan the new QR code.
- Updated dependencies
  - @shopify/theme@5.2.10
  - @shopify/organizations@5.2.10
  - @shopify/cli-kit@5.2.10
  - @shopify/plugin-cloudflare@5.2.10

## 5.2.9

### Patch Changes

- Updated dependencies
  - @shopify/theme@5.2.9
  - @shopify/organizations@5.2.9
  - @shopify/cli-kit@5.2.9
  - @shopify/plugin-cloudflare@5.2.9

## 5.2.8

### Patch Changes

- Updated dependencies
  - @shopify/cli-kit@5.2.8
  - @shopify/organizations@5.2.8
  - @shopify/plugin-cloudflare@5.2.8
  - @shopify/theme@5.2.8

## 5.2.7

### Patch Changes

- `shopify app dev` now applies only the extension fields that hosts can change from WebSocket update messages.
- Updated dependencies
  - @shopify/organizations@5.2.7
  - @shopify/cli-kit@5.2.7
  - @shopify/theme@5.2.7
  - @shopify/plugin-cloudflare@5.2.7

## 5.2.6

### Patch Changes

- `app dev` serves UI extension assets only from the extension's build output, and no longer follows symbolic links that point outside of it
- Updated dependencies
  - @shopify/organizations@5.2.6
  - @shopify/cli-kit@5.2.6
  - @shopify/theme@5.2.6
  - @shopify/plugin-cloudflare@5.2.6

## 5.2.5

### Patch Changes

- Updated dependencies
  - @shopify/cli-kit@5.2.5
  - @shopify/theme@5.2.5
  - @shopify/organizations@5.2.5
  - @shopify/plugin-cloudflare@5.2.5

## 5.2.4

### Patch Changes

- Fix security scan false positives for static HTML and missed literal-prefixed dynamic HTML.
- Updated dependencies
  - @shopify/organizations@5.2.4
  - @shopify/cli-kit@5.2.4
  - @shopify/theme@5.2.4
  - @shopify/plugin-cloudflare@5.2.4

## 5.2.3

### Patch Changes

- Fix `app dev` on Windows not reloading the app when `shopify.app.toml` changes
- Updated dependencies
  - @shopify/cli-kit@5.2.3
  - @shopify/organizations@5.2.3
  - @shopify/plugin-cloudflare@5.2.3
  - @shopify/theme@5.2.3

## 5.2.2

### Patch Changes

- Update function-runner to v9.2.4, which fixes GHSA-rm8f-vcr6-px49 and GHSA-r867-x5wq-42pr.
- Updated dependencies
  - @shopify/organizations@5.2.2
  - @shopify/cli-kit@5.2.2
  - @shopify/theme@5.2.2
  - @shopify/plugin-cloudflare@5.2.2

## 5.2.1

### Patch Changes

- Updated dependencies
  - @shopify/organizations@5.2.1
  - @shopify/cli-kit@5.2.1
  - @shopify/theme@5.2.1
  - @shopify/plugin-cloudflare@5.2.1

## 5.2.0

### Minor Changes

- Commands that authenticate as the app, such as `app execute`, the bulk operation commands and `app dev`, read the app's client secret from `SHOPIFY_CLI_APP_CLIENT_SECRET` when it's set. Older CLI versions ignore this variable, so upgrade before you set it.
- Add `shopify app logs` to list historical app logs by type, filter, and time window.
- Keep app configuration in `app dev` previews after extension changes when the TOML still has the deprecated `include_config_on_deploy = false`

### Patch Changes

- Updated dependencies
  - @shopify/theme@5.2.0
  - @shopify/cli-kit@5.2.0
  - @shopify/organizations@5.2.0
  - @shopify/plugin-cloudflare@5.2.0

## 5.1.0

### Minor Changes

- Run `shopify app dev --store` on a dev store with `SHOPIFY_SERVICE_ACCOUNT_TOKEN`.
- Add `--fail-on-unresolved` to `shopify app security review`, so an unresolved check or one with no result fails the gate.
- Run the deterministic `app security check` source rules that don't need React Router on any JavaScript or TypeScript app, and add a `WEAK_SHOP_VALIDATION` rule for shop-domain checks that aren't anchored.
- Add `--sarif` to `shopify app security review` to print the reviewed checks as SARIF 2.1.0 for GitHub code scanning and other scanning tools.
- Add support for suppressing app security findings.
- `shopify app init --template node` and `--template remix` are deprecated and now show a warning. They will be removed in the next major release. Use `--template reactRouter` or a GitHub template URL instead.

### Patch Changes

- Stop `app security review` from calling deterministic-only checks passed, say how many checks still need the coding agent and how to run them, and print suggested commands' `--path` as an absolute path when the app is outside the working directory.
- Report configuration lines for callback URL, ScriptTag scope, and API version findings in `app security check`, with distinct keys for insecure URLs.
- Fix four `shopify app security check` agent prompts that could skip real issues: `MISSING_EMBEDDED_CSP` now detects embedded apps from `embedded = true`, `SSRF_REQUEST_FORGERY` and `SCRIPT_TAG_URL_INJECTION` no longer treat an https-only URL as safe, and `THEME_EXTENSION_XSS` no longer exempts `escape` in executable contexts or `textContent` on `<script>` elements
- Report the correct source lines for API version and offline token findings after line comments in `app security check`.
- Show a clear error instead of ENOENT when `app deploy --no-build` finds no built web pixel bundle.
- Show `Extension initialized` instead of `Configuration accepted` when config-only extensions start in a new `app dev` session.
- Explain the managed-install requirement before deploying Events subscriptions with legacy install flow enabled.
- `app dev` no longer crashes when a client of the `/extensions` WebSocket sends a malformed frame.
- Stop `app dev` from exiting when an `/extensions` WebSocket client sends invalid JSON or an invalid message shape
- Fix `spawn ETXTBSY` errors when several CLI processes download and run the same function binary at once
- Stop `app build` and `app function build` from crashing with `Unable to update lock within the stale threshold` when the function build lock is reported as compromised, for example on FUSE filesystems.
- Keep app-specific webhook subscriptions with relative URIs when an extension hot reloads during `app dev`.
- Updated dependencies
  - @shopify/cli-kit@5.1.0
  - @shopify/theme@5.1.0
  - @shopify/organizations@5.1.0
  - @shopify/plugin-cloudflare@5.1.0

## 5.0.0

### Major Changes

- 4282952: Remove `app logs` and `app logs sources`; use `app dev` to stream Function logs and save them to `.shopify/logs`.

### Minor Changes

- 587b14d: Record `app dev` sessions, preview status, and JSONL logs so agents can reuse a running session.
- 62d961a: Improve `app security check` accuracy and safely scan untrusted repositories; add `--print-instructions`, deprecate `--yes`, and require Git 2.38.0 or later for Git operations.
- e71ac0e: Add typed JSON output to `app security` commands.
- 5d5d91c: Let theme app extensions declare the network origins they contact with `[extensions.capabilities.network_access] allowed_sources` in `shopify.extension.toml`.
- 62d961a: Add typed JSON output across CLI commands; update scripts for the new schemas with `--json-schema`, read `store execute` query results from `.data`, and use `--no-watch` with `app function replay --json`.

### Patch Changes

- 30fbfab: Reduce `app dev` file watching by excluding Cargo `target` directories, Function build output, `.shopify` files, and editor temporary files.
- 62d961a: Fix lost Shop scopes in `app config link`, legacy Checkout and POS extension migration detection, and UI extension builds with multiple `should_render` targets.
- adb6a43: Have coding agents run `app security` commands with `--json --no-input` and read their results instead of parsing terminal output.
- 12cc647: Exit 0 instead of failing when you decline to scan without app configuration in `app security check`.
- 525289f: Report clipboard failures in `app security instructions --copy` as errors, and in `app security check` as warnings, instead of crashing.
- e3d8ebb: Report app security results files with out-of-range values as invalid.
- 62d961a: Fix development theme previews on stores with market subfolders when using account authentication, improve Theme Access authentication, keep pulled files inside the theme directory, and support browser identity verification.
- Updated dependencies [62d961a]
- Updated dependencies [62d961a]
- Updated dependencies [62d961a]
- Updated dependencies [c86f804]
- Updated dependencies [bcbaec8]
- Updated dependencies [730d051]
- Updated dependencies [87cc186]
- Updated dependencies [62d961a]
- Updated dependencies [e85a56f]
- Updated dependencies [62d961a]
- Updated dependencies [349478a]
  - @shopify/cli-kit@5.0.0
  - @shopify/plugin-cloudflare@5.0.0
  - @shopify/theme@5.0.0
  - @shopify/organizations@5.0.0

## 4.9.0

### Minor Changes

- b36c592: Add a JSON output schema for `app versions list` and clarify its missing-app error.
- 3793fab: Add typed JSON output with organization status, shop count, and URL to `organization list`.
- a80a926: Support owner types in UI extension metafield configuration.
- 574a949: Allow `--config` and `--client-id` together on `app deploy`, `app dev`, and `app dev clean` to use the selected configuration with a different app
- 265ada1: Allow Flow trigger lifecycle callback `url`s to be relative to the app's `application_url`
- 5658023: Support `input_variables` on function targets, alongside the extension-level `[input.variables]`
- 3385c63: Move `app import-extensions` and `app import-custom-data-definitions` under the new `app import` topic; the old paths still work but are deprecated
- ba84763: Add `shopify app security` commands to check an app's source code for Shopify-specific security issues. `check` runs deterministic rules and generates checks for your coding agent to investigate, `record` saves the agent's findings, `review` shows the combined results, `instructions` prints the workflow for a coding agent, and `clean` removes local results.
- a1c34f0: Add an `--unsafe-validation` flag to `shopify app dev`.

### Patch Changes

- ebd7430: Refer to `shopify app security` results and instructions as an app security check instead of the title-cased "App Security"
- 73ad604: Stop reporting a missing configured asset path and a missing extension build output as unknown CLI bugs during app build
- f1b8250: Clarify `app config link` flags and recommend `--file-name` when both `--config` and `--client-id` are provided
- e2e1eec: Fix unchanged event subscriptions appearing as updates during app deploy and avoid redundant subscription API versions when linking config.
- 93cc4d8: Recover gracefully when pnpm blocks dependency build scripts during `app generate extension`: clean up the partially generated extension and explain how to approve the builds
- fa5989a: Emit info and warning banners as JSON diagnostics on stderr in JSON mode.
- f6700aa: Bump Shopify/theme-tools packages
- Updated dependencies [9945ebf]
- Updated dependencies [267c622]
- Updated dependencies [9832404]
- Updated dependencies [fa5989a]
- Updated dependencies [83fe8a2]
- Updated dependencies [065cd24]
- Updated dependencies [b5d1f33]
- Updated dependencies [f6700aa]
- Updated dependencies [02fbf6e]
- Updated dependencies [ab16257]
- Updated dependencies [46dcc14]
- Updated dependencies [58d1f09]
- Updated dependencies [fd4a5db]
- Updated dependencies [667c628]
- Updated dependencies [2a9b3a4]
  - @shopify/cli-kit@4.9.0
  - @shopify/theme@4.9.0
  - @shopify/organizations@4.9.0
  - @shopify/plugin-cloudflare@4.9.0

## 4.8.0

### Minor Changes

- 86d164b: Add support for the `intercepts` UI extension target capability.
- 4830793: Add a "Create a new dev store" option to the store picker in `app dev`.
- 51de064: Show the organization name and ID in `app info`
- af95c3e: Add `shopify app doctor` commands for Shopify-specific security reviews and coding-agent handoffs.
- a4d5bb0: Allow `app dev` to create a development store when the organization has none.
- 509c9de: Show a confirmation when configuration-only extensions are accepted during `shopify app dev`
- 71ca2e7: Support the bundle_size_exception extension capability

### Patch Changes

- 30c4e00: Report extension compressed bundle size using Brotli
- a0cc4a9: Prompt to generate the localhost certificate again instead of aborting on `app dev --use-localhost`
  - @shopify/organizations@4.8.0
  - @shopify/cli-kit@4.8.0
  - @shopify/theme@4.8.0
  - @shopify/plugin-cloudflare@4.8.0

## 4.7.0

### Minor Changes

- c55bb75: Add WebAssembly profiling to `app function run`

### Patch Changes

- ff7745e: Generate concrete GraphQL scalar types for JavaScript and TypeScript Shopify Functions
- 2f7ce52: Update the Javy and function-runner binaries to fix issue with larger QuickJS bytecode.
- Updated dependencies [81c77bf]
- Updated dependencies [5651055]
- Updated dependencies [92c7be5]
- Updated dependencies [ba02a02]
- Updated dependencies [cd9c440]
  - @shopify/theme@4.7.0
  - @shopify/cli-kit@4.7.0
  - @shopify/organizations@4.7.0
  - @shopify/plugin-cloudflare@4.7.0

## 4.6.0

### Patch Changes

- 9bafc2f: Add `--client-id` and `--file-name` options to `app config link`.
- 7f4ec70: Allow `app config validate` to target configs by client ID and report the validated configuration.
- c64f190: Add non-interactive `app dev` options: `--store-password` and `--install-mkcert`.
- 6c6cc2a: Allow app and theme commands to authenticate with a Shopify account alias without changing the current CLI session.
- 57eff80: Fix store lookup by domain to require an exact domain match.
- 1c23036: Stop theme check from crashing when a theme file becomes unreadable while the checks run
- e628b7e: Update function-runner to v9.2.1.
- Updated dependencies [6c6cc2a]
- Updated dependencies [196cea0]
- Updated dependencies [77f8eca]
- Updated dependencies [700bbe9]
- Updated dependencies [1c23036]
- Updated dependencies [5187101]
- Updated dependencies [ba47dd4]
  - @shopify/cli-kit@4.6.0
  - @shopify/theme@4.6.0
  - @shopify/organizations@4.6.0
  - @shopify/plugin-cloudflare@4.6.0

## 4.5.0

### Patch Changes

- @shopify/organizations@4.5.0
- @shopify/cli-kit@4.5.0
- @shopify/theme@4.5.0
- @shopify/plugin-cloudflare@4.5.0

## 4.4.0

### Minor Changes

- 92d78d2: Send Shopify-managed crawler signature headers with theme app extension previews.
- eddf36d: Add `shopify app graphiql` and `shopify store graphiql` commands for opening authenticated local Admin API GraphiQL sessions.

### Patch Changes

- da3d2e5: Fix dev/deploy bundle uploads feigning success when the GCS upload fails
- d93a90b: Update Shopify Functions Javy, Javy plugin, and function-runner binaries.
- Updated dependencies [8ac5e57]
- Updated dependencies [ac82281]
- Updated dependencies [3ad1710]
- Updated dependencies [c954426]
- Updated dependencies [8604491]
- Updated dependencies [eddf36d]
- Updated dependencies [73cebde]
- Updated dependencies [25d9adb]
  - @shopify/cli-kit@4.4.0
  - @shopify/theme@4.4.0
  - @shopify/organizations@4.4.0
  - @shopify/plugin-cloudflare@4.4.0

## 4.3.0

### Patch Changes

- f5cfb40: Attach local app metadata to analytics for any command run inside an app project.
- e1a5d65: Fix issue when using `--no-build` during deploy
- 08eb0ad: Improve JSON Schema validation error messages for arrays and add a TOML table hint for object/array mismatches.
- 0323612: Avoid checking flags for unrelated extension templates when generating a requested template.
- Updated dependencies [08eb0ad]
- Updated dependencies [d22ad61]
- Updated dependencies [2b3d2e2]
  - @shopify/cli-kit@4.3.0
  - @shopify/organizations@4.3.0
  - @shopify/plugin-cloudflare@4.3.0
  - @shopify/theme@4.3.0

## 4.2.0

### Minor Changes

- e9e8ed7: Allow Flow action extension URLs to be written as relative paths that are resolved against the application URL during dev and deploy

### Patch Changes

- 16d24c5: `app dev` now shows a clear error when `--localhost-port`, `--theme-app-extension-port`, or `--graphiql-port` is given an invalid value. The port must be a number between 1 and 65535.
- 6ac3a7e: Fix `app env pull --env-file` with absolute paths.
- 9dca5eb: Fix `app deploy` reusing signed upload URLs across apps in the same organization.
- 2070cf2: Fix `app dev` always prompting for storefront password
- 59df0bc: `runThemeCheck` now respects a user's `.theme-check.yml` in the theme app extension root. When present, theme-check-node auto-discovery is used; otherwise the bundled `theme-check:theme-app-extension` config is applied as before. This lets extensions ignore source directories (e.g. a `src/` folder containing uncompiled Liquid templates) without forking the CLI.
- edcb122: Bump Shopify/theme-tools packages:

  - @shopify/theme-check-node: 3.26.0 → 3.26.1
  - @shopify/theme-language-server-node: 2.21.2 → 2.21.3

- Updated dependencies [e50cf1c]
- Updated dependencies [38bc94a]
- Updated dependencies [ef14e49]
- Updated dependencies [334e2d4]
- Updated dependencies [30895ae]
- Updated dependencies [c9c2faa]
- Updated dependencies [16d24c5]
- Updated dependencies [f2c1f50]
- Updated dependencies [16d24c5]
- Updated dependencies [89535d6]
- Updated dependencies [edcb122]
  - @shopify/theme@4.2.0
  - @shopify/cli-kit@4.2.0
  - @shopify/organizations@4.2.0
  - @shopify/plugin-cloudflare@4.2.0

## 4.1.0

### Minor Changes

- 8943b19: Update extension-only template to include app home by default

### Patch Changes

- 45b1884: Fix `shopify app init` leaving dangling `node_modules` symlinks on Windows when using `pnpm` (and similarly affected package managers). The scaffolded project is now moved to its final directory before dependencies are installed, so package-manager-managed symlinks/junctions resolve to the final location instead of the temporary scaffold path.
- Updated dependencies [8943b19]
- Updated dependencies [5156580]
  - @shopify/cli-kit@4.1.0
  - @shopify/plugin-cloudflare@4.1.0
  - @shopify/theme@4.1.0

## 4.0.0

### Major Changes

- 96281e6: Remove the deprecated `--force` (`-f`) flag and `SHOPIFY_FLAG_FORCE` environment variable from `shopify app deploy`. Use `--allow-updates` for CI/CD environments, or `--allow-updates --allow-deletes` if you also want to allow removals. The `--no-release` flag continues to work and implicitly allows updates and deletes.
- ad69d29: Remove the deprecated `--type` (`-t`) flag and `SHOPIFY_FLAG_EXTENSION_TYPE` environment variable from `shopify app generate extension`. Use `--template` (`SHOPIFY_FLAG_EXTENSION_TEMPLATE`) instead.
- f23fe6c: Remove the deprecated `shopify app generate schema` command. Use `shopify app function schema` instead.
- c36d5c2: Remove the deprecated `--force` (`-f`) flag and `SHOPIFY_FLAG_FORCE` environment variable from `shopify app release`. Use `--allow-updates` for CI/CD environments, or `--allow-updates --allow-deletes` if you also want to allow removals. Passing both `--allow-updates` and `--allow-deletes` skips the confirmation prompt (matching the previous `--force` behavior).
- ec867ef: Remove the deprecated `shopify app scaffold extension` command. Use `shopify app generate extension` instead. (The command was already unregistered from the CLI command map but the file remained on disk; this change deletes the orphaned source file.)
- 60d2697: Remove the deprecated top-level `shopify webhook trigger` alias. Use `shopify app webhook trigger` instead.
- 38ce793: Remove the deprecated `--shared-secret` flag and `SHOPIFY_FLAG_SHARED_SECRET` environment variable from `shopify app webhook trigger`. Use `--client-secret` (`SHOPIFY_FLAG_CLIENT_SECRET`) instead.
- 0c35553: Drop support for Node 20

### Patch Changes

- 2520541: Fix Spawn ETXTBSY bug with multiple Functions using trampoline binaries
- e4ec92b: Show Local URL in dev info when no App URL is available
- f8eabc1: Detect files added during a running dev session
- a7d448b: Handle modern Bun `bun.lock` files when cleaning up app templates so non-Bun projects do not keep stale Bun lockfiles or `.gitignore` entries.
- e94c94e: Fix `shopify app build` intermittently failing with "Source and destination must not be the same" on UI extensions when the local esbuild output directory and the bundle output directory resolve to the same path but differ as strings (e.g. due to `.` segments, trailing slashes, or path joining quirks). The same-path guard now normalizes both paths via `resolvePath` before comparison.
- 1bf342d: Fix `uid` being written outside the `[[extensions]]` block in single-entry array-of-tables TOMLs (the shape produced by `shopify app init` templates).
- 926db8b: Guard app bundle uploads against oversized bundles and asset paths resolving outside the app directory
- 8a9c5a1: Display a friendly error message instead of a stack trace when running `shopify app config link --client-id=<id>` against a Dev Dashboard app and the client ID does not exist.
- 6cb484f: Hide the deprecated `remix` template from `shopify app init --template` help text and validation messages. The React Router template has replaced Remix as the supported choice. Passing `--template remix` continues to work for backwards compatibility.
- c70e536: The CLI-generated `shopify.d.ts` now types the `shopify` binding as `Api & ShopifyGlobal` (intersection) for UI extension targets whose `.d.ts` re-exports a `ShopifyGlobal` type. Existing consumers who access the target API via `shopify.*` are unaffected; new host-level APIs like `shopify.addEventListener` now type-check automatically for opt-in targets (e.g. POS background extensions). Targets that do not re-export `ShopifyGlobal` emit the same output as before.
- d5028b5: Fix unhelpful error when extension locale file has invalid UTF-8
- Updated dependencies [67745ee]
- Updated dependencies [a7d448b]
- Updated dependencies [1e8963e]
- Updated dependencies [c6a114d]
- Updated dependencies [8f4e546]
- Updated dependencies [2cb5f44]
- Updated dependencies [a960ee9]
- Updated dependencies [0c35553]
  - @shopify/cli-kit@4.0.0
  - @shopify/theme@4.0.0
  - @shopify/plugin-cloudflare@4.0.0

## 3.94.0

### Minor Changes

- 3d38f4a: Render footer links in `app dev` as hyperlinks, if supported by the terminal.
- 66b41fd: Added a separate Dev Console link to the `app dev` output for non-embedded apps
- dbcdf9f: report file size for extensions on build and dev

### Patch Changes

- 3e3c971: Bump Shopify/theme-tools packages
  - @shopify/theme-check-node: 3.24.0 → 3.25.0
  - @shopify/theme-language-server-node: 2.20.2 → 2.21.0

  Includes ValidScopedCSSClass theme check, color_palette input support, and various fixes.

- bb884b1: Avoid spurious config prompts:
  - Skip TOML selection prompt when using --reset flag
  - Use default shopify.app.toml without prompting when running `config link --client-id` with no existing TOML files
- Updated dependencies [3e3c971]
- Updated dependencies [b2fc8bc]
- Updated dependencies [a95ee0f]
- Updated dependencies [04b8492]
  - @shopify/theme@3.94.0
  - @shopify/cli-kit@3.94.0
  - @shopify/plugin-cloudflare@3.94.0

## 3.93.0

### Minor Changes

- f7c2de7: Add `shopify organization list` command to list Shopify organizations you have access to. Supports `--json` flag for structured output.
- a52b36d: Add support for SHOPIFY_APP_AUTOMATION_TOKEN env var as a new name for SHOPIFY_CLI_PARTNERS_TOKEN

### Patch Changes

- f09f258: Deprecation warning for `--force` flag on `app deploy` and `app release`. The flag will be removed in the next major release. Use `--allow-updates` for CI/CD environments, or `--allow-updates --allow-deletes` if you also want to allow removals. The `SHOPIFY_FLAG_FORCE` environment variable is also deprecated.
- 0bef4a6: Fix crash when organization is not found in app-management-client by throwing NoOrgError instead of accessing properties on undefined
- 280da79: Enable non-interactive `app init` via a new `--organization-id` flag and not prompting to link to an existing app if `--name` is provided.
- Updated dependencies [07d4304]
- Updated dependencies [ae77bc6]
- Updated dependencies [35ba22b]
- Updated dependencies [a910517]
- Updated dependencies [a52b36d]
- Updated dependencies [f0db25b]
- Updated dependencies [34e19bc]
- Updated dependencies [9a39b44]
- Updated dependencies [962e932]
- Updated dependencies [5dd39d0]
  - @shopify/cli-kit@3.93.0
  - @shopify/theme@3.93.0
  - @shopify/plugin-cloudflare@3.93.0

## 3.92.0

### Minor Changes

- 9ca669c: Emit esbuild metafiles for ui extensions

### Patch Changes

- Updated dependencies [ce34c6d]
  - @shopify/theme@3.92.0
  - @shopify/cli-kit@3.92.0
  - @shopify/plugin-cloudflare@3.92.0

## 3.91.0

### Patch Changes

- Updated dependencies [947025f]
- Updated dependencies [d0e135b]
- Updated dependencies [fa8364d]
- Updated dependencies [7750c0c]
- Updated dependencies [6a7bfce]
- Updated dependencies [19faac6]
- Updated dependencies [5e13c83]
- Updated dependencies [12a4037]
- Updated dependencies [8048cb9]
  - @shopify/theme@3.91.0
  - @shopify/cli-kit@3.91.0
  - @shopify/plugin-cloudflare@3.91.0

## 3.90.0

### Minor Changes

- f903c47: Added CLI support for extensions.supported_features in toml
- 82b1c33: Enable custom headers in CLI GraphiQL. Users can now set custom headers like `Shopify-Search-Query-Debug=1` in the GraphiQL interface to pass debugging headers to the Admin API.

### Patch Changes

- Updated dependencies [d935cfb]
- Updated dependencies [f903c47]
- Updated dependencies [f9cf001]
  - @shopify/theme@3.90.0
  - @shopify/cli-kit@3.90.0
  - @shopify/plugin-cloudflare@3.90.0

## 3.89.0

### Minor Changes

- 2f3ae6c: Add `shopify app import-custom-data-definitions` -- a command to automatically convert existing metafields and metaobjects to declarative TOML.
- b19f3fc: Add --allow-updates and --allow-delete flags to deploy and release
- 437aedf: Add support for an optional name field for webhook subscriptions in shopify.app.toml

### Patch Changes

- 6869482: Support flexible templates in `shopify app init`
- Updated dependencies [e92155e]
- Updated dependencies [04917c9]
- Updated dependencies [eda441d]
  - @shopify/theme@3.89.0
  - @shopify/cli-kit@3.89.0
  - @shopify/plugin-cloudflare@3.89.0

## 3.88.0

### Minor Changes

- a1a72b7: Added `app config pull` command to fetch the latest configuration for an already-linked app and update the local TOML

### Patch Changes

- 61d1a5d: Enable types to be re-generated when extensions are rebuilt during dev
- Updated dependencies [6f306ee]
- Updated dependencies [226b49e]
- Updated dependencies [9b97dfa]
- Updated dependencies [9450302]
- Updated dependencies [cf9a602]
  - @shopify/cli-kit@3.88.0
  - @shopify/theme@3.88.0
  - @shopify/plugin-cloudflare@3.88.0

## 3.87.0

### Minor Changes

- 64d1fc7: Use the handle to set the app version name, and the TOML name as a fallback
- a75046c: Added a `function info` command to display function information.
- 703bf85: Removed support for "--api-key" and "SHOPIFY_API_KEY". Use "--client-id" or "SHOPIFY_FLAG_CLIENT_ID" instead

### Patch Changes

- c251710: Guard against extension_points being omitted from config
- Updated dependencies [a407016]
- Updated dependencies [a80d5c9]
- Updated dependencies [64d1fc7]
- Updated dependencies [3ac7982]
- Updated dependencies [c30af25]
- Updated dependencies [60eb2a2]
- Updated dependencies [14c1504]
- Updated dependencies [32f489c]
  - @shopify/cli-kit@3.87.0
  - @shopify/theme@3.87.0
  - @shopify/plugin-cloudflare@3.87.0

## 3.86.0

### Patch Changes

- 7c417ca: Remove redundant Admin print action extension uniqueness validator
- d59a924: Bump theme-tools packages
- 8cce83b: Update Functions binaries to version supporting normalize method on JS strings
- 835dd39: Add support for Windows on ARM cpus for Functions binaries
- 0d80b3b: Fix automatic token refresh in some situations to avoid 401 errors
- ccbd42a: Add support to `app dev` for dev stores with custom domains
- Updated dependencies [a657b4b]
- Updated dependencies [d59a924]
- Updated dependencies [e81c29c]
- Updated dependencies [7fad402]
  - @shopify/theme@3.86.0
  - @shopify/cli-kit@3.86.0
  - @shopify/plugin-cloudflare@3.86.0

## 3.85.0

### Minor Changes

- 94b8857: Support Functions Wasm API v2
- 6497461: Add `auth login` command with multi-session support
- 799820f: Update Javy, Javy plugin, and function-runner

### Patch Changes

- 9ccd361: Do not require authentication for shopify app config use
- 9fc6f93: Fix concurrency issue with downloading Functions binaries
- a60f23e: Show IDs next to organization names when there are duplicates
- 7f2f69a: Added optional `error` property to ExtensionPayload which include the `message` and `file`
- c16eada: shopify app init now recommends the React Router template by default
- f148928: Modify app access config update message for legacy install flow
- 95c82ef: Bump theme-tool packages
- Updated dependencies [c2b6097]
- Updated dependencies [7f54a36]
- Updated dependencies [b855ec1]
- Updated dependencies [87bedd2]
- Updated dependencies [84a7b10]
- Updated dependencies [a883d5b]
- Updated dependencies [9574ca8]
- Updated dependencies [74fc99c]
- Updated dependencies [4d377e8]
- Updated dependencies [9966ba6]
- Updated dependencies [c12289e]
- Updated dependencies [abff4d4]
- Updated dependencies [be916a1]
- Updated dependencies [acf3248]
- Updated dependencies [8702cdc]
- Updated dependencies [1416fe1]
- Updated dependencies [1ee6a38]
- Updated dependencies [809d355]
- Updated dependencies [f1f5581]
- Updated dependencies [95c82ef]
- Updated dependencies [6497461]
- Updated dependencies [f8df96b]
- Updated dependencies [c5e181c]
  - @shopify/theme@3.85.0
  - @shopify/cli-kit@3.85.0
  - @shopify/plugin-cloudflare@3.85.0

## 3.84.0

### Minor Changes

- 6efb593: Relative app proxy urls. App proxy url values that start with / are automatically prepended with the application_url

### Patch Changes

- f3d3326: Added an app information box to the `app dev` command, to make current app information more accessible. Press 'i' to access it.
- 2c2999c: Bump theme-tools packages
- Updated dependencies [1f4fd78]
- Updated dependencies [e301450]
- Updated dependencies [9b872dc]
- Updated dependencies [b382a89]
- Updated dependencies [d2ad0b4]
- Updated dependencies [864c687]
- Updated dependencies [828bf47]
- Updated dependencies [b47f879]
- Updated dependencies [1161f7a]
- Updated dependencies [52f999f]
- Updated dependencies [281b50b]
- Updated dependencies [4839fb0]
- Updated dependencies [40e2d6f]
- Updated dependencies [45ff625]
- Updated dependencies [2c2999c]
- Updated dependencies [f330c9f]
- Updated dependencies [d19e3d7]
- Updated dependencies [bfc6325]
- Updated dependencies [62d6b9a]
- Updated dependencies [9dd353c]
- Updated dependencies [a12a7cc]
  - @shopify/theme@3.84.0
  - @shopify/cli-kit@3.84.0
  - @shopify/plugin-cloudflare@3.84.0

## 3.83.0

### Minor Changes

- e66b6e3: Opt-out removed for validation of unsupported app configuration sections
- 0718cf2: Remove opt-out of TOML patching with SHOPIFY_CLI_DISABLE_WASM_TOML_PATCH
- 39dbde0: Add `--no-build` flag to `shopify app deploy`. When provided, the deploy command will assume you have already run `shopify app build` or otherwise put build files in place.

### Patch Changes

- 478adc7: Make dev store creation link clickable
- 5349676: Fix issue in `app build` when the app has certain extension types
- 4ff98f1: Bump theme-tools packages
- Updated dependencies [bb061b9]
- Updated dependencies [521fb07]
- Updated dependencies [b1feb1d]
- Updated dependencies [ee353e9]
- Updated dependencies [f4f29ec]
- Updated dependencies [4ff98f1]
- Updated dependencies [e73e9a5]
  - @shopify/theme@3.83.0
  - @shopify/cli-kit@3.83.0
  - @shopify/plugin-cloudflare@3.83.0

## 3.82.0

### Minor Changes

- 386bf0e: Add support for displaying UI Extension dev logs
- d691457: Unsupported sections in your app.toml file will present a validation error. Opt-out with SHOPIFY_CLI_DISABLE_UNSUPPORTED_CONFIG_PROPERTY_CHECKS.

### Patch Changes

- c487f84: Fixes the `Encryption certificate fingerprint can't be blank` error when generating a custom credit card payments extension with the `shopify app generate extension` command.
- b9683e0: Adds a validation to prevent app-specific webhooks and legacy install flow
- Updated dependencies [02b417b]
- Updated dependencies [0edf793]
- Updated dependencies [9b52391]
- Updated dependencies [5188073]
- Updated dependencies [4176bf5]
- Updated dependencies [c9c07b5]
- Updated dependencies [eee4978]
  - @shopify/theme@3.82.0
  - @shopify/cli-kit@3.82.0
  - @shopify/plugin-cloudflare@3.82.0

## 3.81.1

### Patch Changes

- Updated dependencies [b838f21]
  - @shopify/theme@3.81.1
  - @shopify/cli-kit@3.81.1
  - @shopify/plugin-cloudflare@3.81.1

## 3.81.0

### Minor Changes

- 4aab034: Use @shopify/toml-patch for TOML updates; Opt out via SHOPIFY_CLI_DISABLE_WASM_TOML_PATCH
- eb19684: Removed overrides for SHOPIFY_CLI_NO_THEME_BUNDLING and SHOPIFY_CLI_BUNDLED_THEME_CLI
- 24aa2dd: Drop support for Node 18
- ce3dfdc: Print all log messages to stderr instead of stdout

### Patch Changes

- 0c2911e: Adjust phrasing in CLI for the Remix templates from Early Access to Release Candidate
- d192947: Minify JS extensions by default on app dev. To opt-out: SHOPIFY_CLI_DISABLE_MINIFICATION_ON_DEV=1
- c20381f: Update error message when types for the target cannot be found in the installed @shopify/ui-extensions version
- 933a2f8: Fix type definition generation for POLARIS_UNIFIED extensions
- Updated dependencies [c39ba5e]
- Updated dependencies [e18c9f6]
- Updated dependencies [dc78463]
- Updated dependencies [23d4b0b]
- Updated dependencies [451a3a8]
- Updated dependencies [16406ae]
- Updated dependencies [eb19684]
- Updated dependencies [24aa2dd]
- Updated dependencies [53c2a92]
- Updated dependencies [642bb3e]
- Updated dependencies [ce3dfdc]
- Updated dependencies [219e6d1]
- Updated dependencies [9a9e51e]
  - @shopify/theme@3.81.0
  - @shopify/cli-kit@3.81.0
  - @shopify/plugin-cloudflare@3.81.0

## 3.80.0

### Minor Changes

- 16fb774: Adding trampolining process during function build to guest modules using the Wasm API to allow for it to copy data between the memory of the provider and guest modules.
- a6d28e0: Add new Remix templates behind the `POLARIS_UNIFIED` environment variable
- 6fcf4d4: Made the `--use-localhost` and `--localhost-port` flags public for the `shopify app dev` command

  When the `--use-localhost` flag is present a tunnel won't be used. Instead, the app will be loaded using https localhost. A self-signed cert will be generated using mkcert. This flag is not compatible with Shopify features which directly invoke your app (such as Webhooks, App proxy, and Flow actions), or those which require testing your app from another'.

  `--use-localhost` will always try to use port 3458. If port 3458 is not available the CLI will warn the user and automaticlly select a different port. Alternatively use the `--localhost-port` flag to specify that you want to develop using localhost on a specific port. For example: `shopify app dev --localhost-port=4000`.

### Patch Changes

- 9ccf6fa: Fixes editor extension collection validation being run on generate
- a5ff255: Use terminal hyperlinks for `app dev` preview and GraphiQL links.
- aebbc75: Fix: Pin GraphiQL CSS version to match JS version
- c3a5189: Bug-fix: Handling mis-configured extension TOML files
- acc904f: Bump Shopify/theme-tools packages to
  - Fix validation for static blocks in JSON templates
  - Introduce ability the disable theme checks for the next Liquid statement

- Updated dependencies [0cc639e]
- Updated dependencies [c2673be]
- Updated dependencies [431fd6e]
- Updated dependencies [431fd6e]
- Updated dependencies [9cae395]
- Updated dependencies [8422004]
- Updated dependencies [737c9ab]
- Updated dependencies [eaa8b7c]
- Updated dependencies [44e8bc7]
- Updated dependencies [6517e43]
- Updated dependencies [ae9e30d]
- Updated dependencies [acc904f]
  - @shopify/cli-kit@3.80.0
  - @shopify/theme@3.80.0
  - @shopify/plugin-cloudflare@3.80.0

## 3.79.0

### Minor Changes

- 7cdc129: Improved how port selection works when using localhost development

  Added a `--localhost-port` flag. Use this to specify that you want to develop using localhost on a specific port. For example: `shopify app dev --localhost-port=4000`

  `shopify app dev --use-localhost` will always try to use port 3458. If port 3458 is not available the CLI will warn the user and select a different port.

- 68b53f6: Add support to use App Management API with CLI Tokens.

### Patch Changes

- 6dba2c8: Improve type definition support for POLARIS_UNIFIED extensions
- aa85a63: Bump theme-tools packages
- 0b1e588: Show the multiple CLI installations warning only once a day
- 321e2e2: Enable multi-memory with wasm-opt
- 3d0fc1a: Auto grant declared scopes during dev sessions. Replace action required message with information on granted scopes.
- 4f17786: Prevent deploy requests from timing out
- 8772a75: Name `apiKey` consistently, so log scrubbing will work correctly
- a463e4b: Allow a deprecatedFromCliVersion to be configured for app management extension templates
  Use 2025-10 as the version for remote dom UI extension
- db8131b: Updated Binaryen version to 123.0.0
- 5839055: Added formatting and comment preserving TOML support via @shopify/toml-patch; opt-in by setting "SHOPIFY_CLI_USE_WASM_TOML_PATCH"
- 164bbbe: The hidden `.shopify` folder now has its own generic .gitignore file
- e647600: Fix 401 error during the app log resubscribe process
- d8f017d: Bump theme check & language libraries
- e2902c9: Improve app preview messages to include store context.
- 748f607: Fix issue when using `--reset` not creating a new config toml file
- Updated dependencies [f9ac5cf]
- Updated dependencies [aa85a63]
- Updated dependencies [0b1e588]
- Updated dependencies [94362f9]
- Updated dependencies [4f17786]
- Updated dependencies [036bcaf]
- Updated dependencies [164bbbe]
- Updated dependencies [d8f017d]
- Updated dependencies [d9c7b4c]
- Updated dependencies [68b53f6]
- Updated dependencies [4134504]
- Updated dependencies [031feb7]
  - @shopify/cli-kit@3.79.0
  - @shopify/theme@3.79.0
  - @shopify/plugin-cloudflare@3.79.0

## 3.78.0

### Minor Changes

- a50cc5e: Update 'shopify theme check'
- 5b71f87: integrates app management client with developer dashboard endpoints for app logs
- 04477ba: Enable support for Polaris Unified extensions using an experimental environment variable

### Patch Changes

- 57f1ba5: Fix the first import in shopify.d.ts to be a relative path
  Fix the globalThis type
- Updated dependencies [a50cc5e]
- Updated dependencies [5c18310]
- Updated dependencies [3ec5649]
  - @shopify/theme@3.78.0
  - @shopify/cli-kit@3.78.0
  - @shopify/plugin-cloudflare@3.78.0

## 3.77.0

### Minor Changes

- af938f8: refactors fetching app logs to the developer platform client
- 36dccd6: Automatic cancellation of slow network requests

### Patch Changes

- 9f3c958: Bump `theme-check` packages
- 4f7dcf7: Bump Shopify/theme-tools packages
- 6a2c0a1: Added a --use-localhost flag to shopify app dev (E.g: shopify app dev --use-localhost).

  When the --use-localhost flag is present a tunnel won't be used. Instead, the app will be loaded using https localhost. A self-signed cert will be generated using mkcert. This flag works for testing App Bridge, Admin UI, Checkout UI or Pixel extensions. Do not use it for testing Webhooks, Flow Action, App Proxy or POS features.

  We are releasing this as a hidden flag to gather feedback. If you encounter issues, please post here: https://community.shopify.dev/new-topic?title=[Feedback%20for%20--use-localhost]&category=shopify-cli-libraries&tags=app-dev-on-localhost

- 7f4a223: Update codegen graphql API for business-platform
- Updated dependencies [dbde56d]
- Updated dependencies [73c78ac]
- Updated dependencies [9f3c958]
- Updated dependencies [0d1d9ce]
- Updated dependencies [4f7dcf7]
- Updated dependencies [1163bb1]
- Updated dependencies [f3f66ef]
- Updated dependencies [36dccd6]
  - @shopify/theme@3.77.0
  - @shopify/cli-kit@3.77.0
  - @shopify/plugin-cloudflare@3.77.0

## 3.76.0

### Patch Changes

- 80a53da: Fix issue with extension devUUID being lost when app is reloaded
  Fix issue with the extension instances being out of date in the Dev Console when app is reloaded
- 17d5150: Fix search for dev stores prompt
- 8c28a89: Fix an issue when re-linking an invalid but cached config file
- Updated dependencies [fca9c19]
- Updated dependencies [4a3895c]
- Updated dependencies [38e8d7b]
- Updated dependencies [0b515f3]
- Updated dependencies [b1ed29d]
- Updated dependencies [fa2fa08]
- Updated dependencies [6449aa6]
- Updated dependencies [d361f3a]
  - @shopify/theme@3.76.0
  - @shopify/cli-kit@3.76.0
  - @shopify/plugin-cloudflare@3.76.0

## 3.75.0

### Patch Changes

- 61a1a10: Improve error message in function replay command when log directory doesnt exist
- 63192ff: Enable include_config_on_deploy by default for new apps
- f16483e: Bump `function-runner` version to v7.0.1
- Updated dependencies [da606a6]
- Updated dependencies [f3498c3]
- Updated dependencies [88ba848]
- Updated dependencies [4aee075]
- Updated dependencies [ab407f3]
  - @shopify/cli-kit@3.75.0
  - @shopify/theme@3.75.0
  - @shopify/plugin-cloudflare@3.75.0

## 3.74.0

### Minor Changes

- bb3b100731: Give `app info` a facelift and correct a few display bugs

### Patch Changes

- 2d92db780b: Add support for "variables" query param in graphiql
- 6df2563cb8: Remove localization file size validations from the CLI and move them into Shopify's backend.
- 4969c1f0a8: Better error message for certain types of invalid app TOML files
- f4c7577151: Validate the @shopify/shopify_function NPM package version is compatible with the Javy version
- f004019bb9: Utilize Admin API to determine if a storefront is password protected
- Updated dependencies [7e34195c30]
- Updated dependencies [b7cda8c890]
- Updated dependencies [1b8ad07153]
- Updated dependencies [1a5aec270d]
- Updated dependencies [404fa77c90]
- Updated dependencies [bb3b100731]
- Updated dependencies [5be14a5b08]
- Updated dependencies [369351435b]
- Updated dependencies [6380277a7a]
- Updated dependencies [f004019bb9]
  - @shopify/cli-kit@3.74.0
  - @shopify/theme@3.74.0
  - @shopify/plugin-cloudflare@3.74.0

## 3.73.0

### Minor Changes

- d5b69b8c24: Bump function-runner version to v7.0.0
- adcce6d664: Use Shopify Functions Javy plugin instead of default Javy plugin for building JS Shopify Functions

### Patch Changes

- a92307dce8: Bump Shopify/theme-tools packages
- 03fb93e3c9: Remove all template lockfiles, except the one used to install dependencies
- Updated dependencies [9d47c0f5f2]
- Updated dependencies [a92307dce8]
- Updated dependencies [df9d347d73]
- Updated dependencies [beab713acd]
- Updated dependencies [beab713acd]
- Updated dependencies [4d722c64fc]
- Updated dependencies [03fb93e3c9]
  - @shopify/theme@3.73.0
  - @shopify/cli-kit@3.73.0
  - @shopify/plugin-cloudflare@3.73.0

## 3.72.0

### Minor Changes

- 178c17e820: Bump minor version

### Patch Changes

- @shopify/cli-kit@3.72.0
- @shopify/theme@3.72.0
- @shopify/plugin-cloudflare@3.72.0

## 3.71.5

### Patch Changes

- 44844a7752: Update function-runner to v6.4.0
- 78cbc67c26: Download Javy plugin ahead of time with Javy CLI
- Updated dependencies [94a7d4ce4f]
  - @shopify/cli-kit@3.71.5
  - @shopify/plugin-cloudflare@3.71.5
  - @shopify/theme@3.71.5

## 3.71.4

### Patch Changes

- Updated dependencies [94953a671e]
  - @shopify/cli-kit@3.71.4
  - @shopify/plugin-cloudflare@3.71.4
  - @shopify/theme@3.71.4

## 3.71.3

### Patch Changes

- d5b0856f78: Increase extension localization file size limit
- 73eb727757: Fix function drafts not working during dev
  - @shopify/cli-kit@3.71.3
  - @shopify/theme@3.71.3
  - @shopify/plugin-cloudflare@3.71.3

## 3.71.2

### Patch Changes

- Updated dependencies [a395820e7b]
  - @shopify/cli-kit@3.71.2
  - @shopify/plugin-cloudflare@3.71.2
  - @shopify/theme@3.71.2

## 3.71.1

### Patch Changes

- 4b93d76290: Fix error when downloading Javy plugin in parallel
  - @shopify/cli-kit@3.71.1
  - @shopify/theme@3.71.1
  - @shopify/plugin-cloudflare@3.71.1

## 3.71.0

### Patch Changes

- 1c9d74988e: Update Javy invocation to use Javy plugin
- 08f3ddba1f: Update Javy to 3.2.0 and function-runner to 6.3.0
- 93d65a6c38: Remove PHP template from app creation options
- 33f713e06e: Bump @shopify/theme-check-node & @shopify/theme-language-server
- Updated dependencies [5107f4e805]
- Updated dependencies [5fd19d2920]
- Updated dependencies [ff994c34d3]
- Updated dependencies [1e267a2e04]
- Updated dependencies [7017b9e31c]
- Updated dependencies [5531731c11]
- Updated dependencies [057e2c6189]
- Updated dependencies [9548a34471]
- Updated dependencies [33f713e06e]
  - @shopify/theme@3.71.0
  - @shopify/cli-kit@3.71.0
  - @shopify/plugin-cloudflare@3.71.0

## 3.70.0

### Minor Changes

- a52719a831: Always ask to enable `include_config_on_deploy` and warn about deprecation
- 33477dd9d7: Notification system
- d060df761a: Enable local file systen sourcemap generation for UI extensions

### Patch Changes

- 82786bc78c: Bump Shopify/theme-tools packages
- 851867cbb2: adding optional preloads to ui extension targets
- 03b39a67b3: Show a warning when there are multiple CLI installations
- 8f44866aaa: Updated Javy to 3.1.2
- Updated dependencies [404cd2674c]
- Updated dependencies [ade20307dc]
- Updated dependencies [5aecb3eecb]
- Updated dependencies [82786bc78c]
- Updated dependencies [57abf0b31c]
- Updated dependencies [eccb52dccd]
- Updated dependencies [7d89068e32]
- Updated dependencies [03b39a67b3]
- Updated dependencies [8120536219]
- Updated dependencies [b981aea41c]
- Updated dependencies [33477dd9d7]
  - @shopify/theme@3.70.0
  - @shopify/cli-kit@3.70.0
  - @shopify/plugin-cloudflare@3.70.0

## 3.69.0

### Minor Changes

- 371d53d3e: Remove `legacy` flag and `Ruby` implementation for configuring `theme app extensions` via the `shopify app dev` command

### Patch Changes

- 0b297075f: Removed deprecated extension templates
- Updated dependencies [a7f7dc300]
- Updated dependencies [82dd1daf8]
- Updated dependencies [1fe7024e6]
- Updated dependencies [371d53d3e]
- Updated dependencies [c75c8e201]
- Updated dependencies [87b52747d]
- Updated dependencies [8c6906c06]
- Updated dependencies [283aa815c]
- Updated dependencies [3b6159e8a]
- Updated dependencies [265d3e178]
- Updated dependencies [a38952cd6]
- Updated dependencies [df7b178da]
- Updated dependencies [707b901a7]
- Updated dependencies [3f10612f0]
- Updated dependencies [41bfd221f]
- Updated dependencies [a6abeb289]
- Updated dependencies [d9fff2c30]
- Updated dependencies [89250c301]
- Updated dependencies [1f5d13cf1]
- Updated dependencies [51178f2f6]
  - @shopify/theme@3.69.0
  - @shopify/cli-kit@3.69.0
  - @shopify/plugin-cloudflare@3.69.0

## 3.68.0

### Patch Changes

- 5548552e2: Updates Javy to version 3.1.1
- 53459a23f: Fixes a bug where some users were unable to intialize their app dev command with theme app extensions
- Updated dependencies [fc7d5ce58]
- Updated dependencies [cce54b10b]
- Updated dependencies [53459a23f]
- Updated dependencies [4d89691ad]
- Updated dependencies [492225c47]
- Updated dependencies [dc30dca87]
- Updated dependencies [a2f31c249]
- Updated dependencies [a1887fc14]
- Updated dependencies [d6c661f06]
  - @shopify/theme@3.68.0
  - @shopify/cli-kit@3.68.0
  - @shopify/plugin-cloudflare@3.68.0

## 3.67.0

### Minor Changes

- 4b4146186: Default to Typescript implementation for theme commands. Legacy implementation is stil available via the `--legacy` flag.
- a8223592d: Bumps function-runner version to include details on dynamic resource limits.
- e9aeab01e: Ensure output is also interactive when prompting

### Patch Changes

- af9876efe: Updates the function-runner version to 6.2.1
- 60ff8754c: Bump Shopify/theme-tools packages
- 57e497b31: Add proper user-agent header for pollAppLogs
- 8e78b9d72: Add timeout and retries to Javy and function-runner download
- 97aade125: Remove duplicated slashes when deploying webhooks with relative URIs
- 3c35e6e34: Ensure Javy is always installed before running it
- 30b000f08: Allow managed stores
- Updated dependencies [435c88bf1]
- Updated dependencies [60ff8754c]
- Updated dependencies [9cc4d7c1d]
- Updated dependencies [4b4146186]
- Updated dependencies [e9aeab01e]
  - @shopify/cli-kit@3.67.0
  - @shopify/theme@3.67.0
  - @shopify/create-app@3.67.0
  - @shopify/plugin-cloudflare@3.67.0

## 3.66.0

### Minor Changes

- 0ba29e06dd: Add required_scopes to the app_access module

### Patch Changes

- 40a7b1229a: CLI now better handles 429 rate limiting for large projects
- dd4b730962: Small UI fix when using an invalid shop
- 3b1ec3dcfa: Disable app linking prompt on deploy when API key is provided
- 8e071fa939: Avoid duplicated error messages for invalid URLs in the TOML
- de35ac212c: Fix: Only proxy frontend web service, do not direct requests to any other web service
- 8fa8542e16: Fix Javy and function-runner downloads on Windows
- Updated dependencies [05cbe63566]
- Updated dependencies [40a7b1229a]
- Updated dependencies [dd4b730962]
- Updated dependencies [93bfa6419d]
  - @shopify/cli-kit@3.66.0
  - @shopify/plugin-cloudflare@3.66.0
  - @shopify/create-app@3.66.0

## 3.65.0

### Minor Changes

- 2387329cad: Introduce `.wasm` asset support for theme app extensions

### Patch Changes

- 253d1cec0a: Fix webhook URI transformation in TOML to relative path when the app URL ends with a slash
- Updated dependencies [00d80ea3d1]
  - @shopify/create-app@3.65.0
  - @shopify/cli-kit@3.65.0
  - @shopify/plugin-cloudflare@3.65.0

## 3.64.0

### Patch Changes

- Updated dependencies [f76debde5]
- Updated dependencies [593019155]
  - @shopify/cli-kit@3.64.0
  - @shopify/create-app@3.64.0
  - @shopify/plugin-cloudflare@3.64.0

## 3.63.0

### Minor Changes

- 53811a2dc: Bump Shopify/theme-tools packages
- 2a6341b3b: - Add VariableName check
  - Update Theme Check to use jsonc parser
- 0f833358e: Added watch support for function replay
- 7742994a5: Log streaming for Shopify Functions within `app dev` and re-execution of function runs via `app function replay` are available in beta. See [Shopify Functions documentation](https://shopify.dev/docs/apps/build/functions/log-streaming-and-replay) for more information.

### Patch Changes

- Updated dependencies [9d3a6bade]
  - @shopify/cli-kit@3.63.0
  - @shopify/create-app@3.63.0
  - @shopify/plugin-cloudflare@3.63.0

## 3.62.0

### Minor Changes

- 2ae9341e7: Added support for JSON Schema based module validation

### Patch Changes

- ec0854a44: Fix deploy prompt with existing Subscription UI
- 3cbe734b6: Fix validation for Pub/Sub URLs in webhook trigger
- 379c0e9f6: Update duplicate print action message
- 5f103676e: Allow CORS to check if local GraphiQL is running
- 343de48c7: Remove local templates - all extension templates will now be pulled from the API
- Updated dependencies [08b6acce2]
- Updated dependencies [2ae9341e7]
  - @shopify/cli-kit@3.62.0
  - @shopify/create-app@3.62.0
  - @shopify/plugin-cloudflare@3.62.0

## 3.61.0

### Minor Changes

- caa015042: Add optional_scopes to the app_access module
- 79a951f3c: Allow empty names in config link
- 87a6cc590: Dev stores are no longer automatically made transfer-disabled

### Patch Changes

- 0c117d0f4: Updated the output of `app dev` to include extension handles in log messages.
- b2b041f56: Create new remote only extension app includes the access scopes
- Updated dependencies [65be1de87]
- Updated dependencies [79a951f3c]
- Updated dependencies [87a6cc590]
- Updated dependencies [0c117d0f4]
- Updated dependencies [009a43078]
  - @shopify/create-app@3.61.0
  - @shopify/cli-kit@3.61.0
  - @shopify/plugin-cloudflare@3.61.0

## 3.60.0

### Minor Changes

- 0ff96c777: Introduce `.json` support for theme app extensions
- 427d9dc0f: Webhook trigger now reads from the configuration instead of .env and accepts more flags

### Patch Changes

- 2ac5142dc: Skip name prompt in config link when the app is already linked
- 5bca2e386: Update express to 4.19.2
- fed261a9b: Fix issue when you create a new remix app, include some scopes and run dev. A message saying scopes mismatch appeared.
- Updated dependencies [0ff96c777]
  - @shopify/cli-kit@3.60.0
  - @shopify/create-app@3.60.0
  - @shopify/plugin-cloudflare@3.60.0

## 3.59.0

### Minor Changes

- ca218cd31: Shopify CLI now defaults to be Global

### Patch Changes

- ca218cd31: Filter env vars to always be valid for ESBuild, nothing beginning with a number
- ca218cd31: Link uses api client config as fallback when the app doesnt have an active app version or the existing one doesn't include any configuration app module
- ca218cd31: Fix selection of apps beyond the initial result set
- ca218cd31: Add SHOPIFY_CLI_DYNAMIC_CONFIG support
- ca218cd31: Fix bug when you deploy an empty array of redirect_urls
- ca218cd31: Use a random port for GraphiQL when the default one is not available
- ca218cd31: Do not show api-key flag deprecation warning when using SHOPIFY_API_KEY
- ca218cd31: Bump Shopify/theme-tools packages
  - TL;DR
    - (New) `ValidJson` check - JSON schema validation on `.json` files
    - (New) Section/block schema `t:` translation completion
    - (Updated) `MatchingTranslations` check - extend support to `.schema.json` files
    - (Updated) Translation completion is now fuzzy instead of partial
    - Dynamic JSON schema management without requiring new releases
    - Internal API changes
  - https://github.com/Shopify/theme-tools/blob/main/packages/theme-language-server-node/CHANGELOG.md
  - https://github.com/Shopify/theme-tools/blob/main/packages/theme-check-common/CHANGELOG.md

- Updated dependencies [ca218cd31]
- Updated dependencies [ca218cd31]
  - @shopify/plugin-cloudflare@3.59.0
  - @shopify/create-app@3.59.0
  - @shopify/cli-kit@3.59.0

## 3.58.0

### Minor Changes

- 960cdc0a2: Add a new "app init" command

### Patch Changes

- 94da7f678: Move webhook commands under app
- Updated dependencies [960cdc0a2]
- Updated dependencies [ab752de6e]
- Updated dependencies [3affd6bbe]
- Updated dependencies [cedd14e6c]
  - @shopify/create-app@3.58.0
  - @shopify/cli-kit@3.58.0
  - @shopify/plugin-cloudflare@3.58.0

## 3.57.0

### Minor Changes

- c9cbf05b4: Remove zod schemas from app info (JSON format)

### Patch Changes

- 3879af1a3: spec reverseTransform receives betas
  - @shopify/cli-kit@3.57.0
  - @shopify/plugin-cloudflare@3.57.0

## 3.56.0

### Minor Changes

- 390729c33: `app config push` and `app update-url` commands dropped

### Patch Changes

- 36f900124: Remover versiond app config beta
- ea4983751: Remove api client configuration from the link command
- c3c9fbc12: Link command uses current version app configuration modules instead extensions registrations
- a73bfbde1: Remove GetConfig query
- e7ba7f4cd: Refine scope parsing format
- 78fb46806: Add support for "query" query param in graphiql
- f3210b895: Link overwrites redirect urls
- 6732bca77: Display empty sections inside the deploy release prompt
- Updated dependencies [1220290ec]
  - @shopify/cli-kit@3.56.0
  - @shopify/plugin-cloudflare@3.56.0

## 3.55.0

### Minor Changes

- c5faed951: - Deploy command will push the configuration to the server
  - Added the new flag `update_config_on_deploy` to the toml to opt-in/opt-out deploying the configuration with the deploy command
  - Deploy and release prompts will display the differences between the local and the remote app configuration
  - Deploy and release prompts will display if the dashboard managed extensions are new or deleted for the new version
  - Added support to configure the `Direct API offline access` in the `toml`
  - Configuration will be pushed automatically to the draft version when you run the `dev` command

### Patch Changes

- @shopify/cli-kit@3.55.0
- @shopify/plugin-cloudflare@3.55.0

## 3.54.0

### Minor Changes

- a9e847717: Upgrade oclif to v3 (improved help menus and more)

### Patch Changes

- a9e847717: Update @shopify/polaris and @shopify/polaris-icons to latest version
- a9e847717: Refresh token when updating extension draft
- a9e847717: Update app and store links from GraphiQL when dev is restarted
- da15e40c2: Remove internal versioned app config beta flag
- Updated dependencies [a9e847717]
- Updated dependencies [a9e847717]
- Updated dependencies [a9e847717]
- Updated dependencies [a9e847717]
- Updated dependencies [a9e847717]
- Updated dependencies [a9e847717]
  - @shopify/plugin-cloudflare@3.54.0
  - @shopify/cli-kit@3.54.0

## 3.53.0

### Minor Changes

- 1d6fe3475: Increase minimum Node version to 18
- 0d60cf64b: Emit semicolons in generated WIT for Functions
- 1b81646ff: Serve GraphiQL on localhost
- 0896e62b1: Versioned app config support
- 3cb5c5900: Enable GraphiQL for everyone by default

### Patch Changes

- a53985314: Eliminate status flicker when reconnecting to dev
- cc3ada0a2: Raise an error properly and prompt reauthentication when authentication expires
- e76f79ac6: Restyle GraphiQL top bar yet again for better icons, alignment, and arrangement
- 121cc9f93: Add a custom user agent for GraphiQL
- Updated dependencies [1d6fe3475]
- Updated dependencies [cc3ada0a2]
- Updated dependencies [0896e62b1]
- Updated dependencies [72b1daaee]
  - @shopify/plugin-cloudflare@3.53.0
  - @shopify/cli-kit@3.53.0

## 3.52.0

### Minor Changes

- 060bd75cf: Support client credentials flow (currently used in GraphiQL)
- 4a09085f2: Restyle GraphiQL top bar and install screen using Polaris
- 4bc740a4e: Bump required node version to "^16.17.0 || >=18.12.0" to match polaris, the most stringent CLI dependency to date

### Patch Changes

- 306c0f6d3: Add extra layer of security for GraphiQL
- 77da9c8a3: Fix select box in GraphiQL
- 98574587c: Touch up GraphiQL visuals
- Updated dependencies [4ea4c08dd]
- Updated dependencies [1de8122c4]
- Updated dependencies [060bd75cf]
- Updated dependencies [060bd75cf]
- Updated dependencies [9cbe46e06]
  - @shopify/cli-kit@3.52.0
  - @shopify/plugin-cloudflare@3.52.0

## 3.51.0

### Minor Changes

- 533c66492: Support Company and Company Contact commerce objects in Flow Action and Flow Trigger extensions
- 63ef7bfad: Enable dev preview in non interactive terminals

### Patch Changes

- f7e840953: Redirect to customer account url with target and source param.
- e72b4f1c8: Refresh Partners token in the background as necessary during dev
- 47ab30db8: Fix run CLI manually in spin
- f5caf4da4: Add new --json flag to theme list and app versions list commands
- 652a14f93: Fetch partners account info regarding using an user or a service account. Display used partners account in the info command output. Add partners account information inside the no org found error banner
- Updated dependencies [533c66492]
- Updated dependencies [a8c8b1e6b]
- Updated dependencies [8b7ce36b1]
- Updated dependencies [b90f24b2e]
- Updated dependencies [8c979a621]
- Updated dependencies [ac74bbc13]
- Updated dependencies [7802bffa9]
- Updated dependencies [28e629078]
- Updated dependencies [0b8b97993]
- Updated dependencies [64b49598b]
- Updated dependencies [e72b4f1c8]
  - @shopify/cli-kit@3.51.0
  - @shopify/plugin-cloudflare@3.51.0

## 3.50.0

### Minor Changes

- 0354bebfd: Add the GraphiQL Explorer to dev

### Patch Changes

- c5473d3ad: Javy must only be installed in case the app includes at least one js function
- cf5bbff61: Do not report "not found" errors
- 634df1e70: Running config commands works properly when they are run outside the app root folder
- 5827664a3: Fix store not found error message
- 83179cf42: Uuid is no longer generated during `app deploy` because it's generated in the backend, instead.
- a3936e745: Adding support to test locales with functions in Dev mode.
- e18d1c5d0: Retain previuos proxy url subpath
- 66fe731e4: Allow enabling and disabling dev store preview mode with dashboard managed extensions.
- 3ed6ae88e: Dev component rethrow the exception to display error banner
- 1087f2b88: Add missing Manage app permission to the organization not found error banner
- 9c9db3d55: Javascript functions/extensions now support environment variable sustitution.
- e0cd881e1: Add monorail config for reliability metrics
- Updated dependencies [4bb8fff29]
- Updated dependencies [3f36e9463]
- Updated dependencies [516893d44]
- Updated dependencies [cf5bbff61]
- Updated dependencies [46a72a6b4]
- Updated dependencies [3ed6ae88e]
- Updated dependencies [d6b02afcf]
- Updated dependencies [e0cd881e1]
- Updated dependencies [20d667246]
  - @shopify/cli-kit@3.50.0
  - @shopify/plugin-cloudflare@3.50.0

## 3.49.1

### Patch Changes

- ea9e2a2aa: Fix issue with adding a react extension to an extensions only app with npm or yarn
  - @shopify/cli-kit@3.49.1
  - @shopify/plugin-cloudflare@3.49.1

## 3.49.0

### Minor Changes

- b2e93d9c3: Validate deploy flags in non-TTY environments

### Patch Changes

- 56bb0c823: Generate sourcemaps when running dev
- a22987448: Remove deprecated label field from AppVersionsQuery
- 986480774: Added support for wasm export choice in 'app function run'.
- 8f5ac815e: Remove dev preview enabled flickering status
- 13feacfe1: Improve error message for invalid configuration files
- 3d6abe3b7: Remove rolled out beta flag
- d230b8773: - Enable dev preview mode on startup.
  - Add dev log footer shortcut to toggle dev preview mode on/off.
  - Disabke dev preview mode when exit
- fa7937b65: Updated the simplified deployments info banner
- b16ea6664: Abort versions list and release commands early when deployments beta is disabled
- da3e660f8: Enable draft pushing for UI extensions when using unified deploys
- 5cffc35a5: Fix redirection issue for customer account ui extension
- 8538c8f7c: Use lighter query for polling developer preview status
- Updated dependencies [6211a4aea]
- Updated dependencies [b2e93d9c3]
- Updated dependencies [8f5ac815e]
- Updated dependencies [f1a774c78]
- Updated dependencies [1914affaf]
- Updated dependencies [8d3578b87]
- Updated dependencies [b4c9439c4]
- Updated dependencies [6ab0ce1a8]
- Updated dependencies [d230b8773]
- Updated dependencies [3c88932af]
- Updated dependencies [c4396fd58]
  - @shopify/cli-kit@3.49.0
  - @shopify/plugin-cloudflare@3.49.0

## 3.48.0

### Minor Changes

- b6ee5f3d8: Support building JS Function with multiple export targets
- 6e0d87220: Remove ngrok plugin
- 0a42ba962: minor updates to some extension names and template groupings for a better `shopify app generate extension` developer experience
- edabd59a6: Add DangerousConfirmationPrompt component to call developer attention to dangerous yes/no decisions
- a17e43672: Implement Unified Deployments
- fea8981d2: Added support for configuring a sidekick HMR server in web frontend app TOML files

### Patch Changes

- 8519a9701: Update helper for return the surface for each extension target to account for new target names
- 78869c4e6: Only assign a single port when frontend and backend are the same web
- ffc9ced68: Update APIs to use "app version" terminology instead of "deployment" terminology
- a156c8b7b: Display infoTables with a single column and custom bullets
- b184203d2: Modified app unified deployment opt-in banner display logic based on beta flag
- f32c66bf6: Display dev preview warn message running dev command
- 144acba38: Update app version name validation to prohibit forward slashes
- 2afacc5e1: Dev preview is not automatically enabled/disabled when running the commands dev and deploy
- e50e3c6d4: Remove distribution percentage info from versions list
- 3125555ca: Added automatic upgrade date to deployment availability banner
- 1088e8202: Rename extension templates toml file to shopify.extension.toml
- c22d49b6d: Update 404 error message for the Extensions Dev Server to refer to extension targets
- ec90885f4: Drop support for setting a translatable label at the extension point level.
  The translatable merchant-facing string should be set at using the extension's name instead.
- 90b8636a9: Allow continuing with extension creation when dev doesn't want to match extensions on deploy/dev
- a8dce9e56: Add new command to import flow extensions
- f0adf0651: Improve Cloudflare errors
- 029b49795: Keep showing the footer when running dev with extension only apps
- 6c71745e2: Fix subscription ui extension using pnpm
- 7c5b453b7: Adapt group and extensions names and sorting displayed with the extensions prompt
- d0756ec77: Rename customer-account.order-details targets to order-status
- 2a1cfc206: The status of registered, but unreleased, CLI-managed extensions in the deploy confirmation prompt are based on their relation to the active app version (or a blank slate if there's no active version)
- e65c18d83: Fix deploy for tax calculation extensions
- Updated dependencies [91e7a1fd8]
- Updated dependencies [598812ca0]
- Updated dependencies [a156c8b7b]
- Updated dependencies [f32c66bf6]
- Updated dependencies [cf52851b7]
- Updated dependencies [2afacc5e1]
- Updated dependencies [48f5934d7]
- Updated dependencies [0705bc30f]
- Updated dependencies [6e0d87220]
- Updated dependencies [9311df3a7]
- Updated dependencies [6a1b88228]
- Updated dependencies [934c53968]
- Updated dependencies [f0adf0651]
- Updated dependencies [64f0d4821]
- Updated dependencies [029b49795]
- Updated dependencies [7d512e1b0]
- Updated dependencies [a17e43672]
- Updated dependencies [2a1cfc206]
  - @shopify/cli-kit@3.48.0
  - @shopify/plugin-cloudflare@3.48.0

## 3.47.0

### Minor Changes

- 598276299: - Unify web processes, having more of the same environment variables in all cases
  - Allow for multiple `roles` to be passed instead of a single `type`
  - Allow for `background` webs with neither frontend nor backend properties
- 597c1185a: Use platform-hosted endpoint for web app URL

### Patch Changes

- 3a7ad2396: Fix installing function dependencies when using npm with workspaces
- 48a644c31: Display dev command footer when using no-update or/and no-tunnel
- bc37e1e91: Function extensions are now supported by 'shopify app dev'. They are built and updated in extension drafts on dev startup, and on file change.
- dad44212c: Skip .DS_Dtore files when the theme app extension bundle content is created
- d88380d70: Allow theme app extensions to exclude files from deploying via `.shopifyignore` file
- 2d91f1988: Add api key to template specifications query
- 4ded88051: Show extensions as disabled during generation when they have reached their limit
- 31ec34bc5: Fix app loader error message when not specification is found
- 330119712: Fix APP_UNINSTALLED webhook triggered on app reset so it also works for frontend-only apps
- 6990de4ef: Skip node_modules when scanning for webs and extensions
- fb42522da: Rename api-key flag to client-id
- e217b34eb: Add React deduplication plugin for ESBuild & extensions
- Updated dependencies [ad3894aea]
- Updated dependencies [99df79caf]
- Updated dependencies [9bb98c029]
- Updated dependencies [ca2461e94]
- Updated dependencies [4ded88051]
- Updated dependencies [99fc03fbc]
- Updated dependencies [e217b34eb]
  - @shopify/cli-kit@3.47.0
  - @shopify/plugin-cloudflare@3.47.0
  - @shopify/plugin-ngrok@3.47.0

## 3.47.0-pre.0

### Patch Changes

- 3a7ad2396: Fix installing function dependencies when using npm with workspaces
- 48a644c31: Display dev command footer when using no-update or/and no-tunnel
- 2d91f1988: Add api key to template specifications query
- 4ded88051: Show extensions as disabled during generation when they have reached their limit
- 31ec34bc5: Fix app loader error message when not specification is found
- 330119712: Fix APP_UNINSTALLED webhook triggered on app reset so it also works for frontend-only apps
- Updated dependencies [ad3894aea]
- Updated dependencies [ca2461e94]
- Updated dependencies [4ded88051]
  - @shopify/cli-kit@3.47.0-pre.0
  - @shopify/plugin-cloudflare@3.47.0-pre.0
  - @shopify/plugin-ngrok@3.47.0-pre.0

## 3.46.0

### Minor Changes

- 162504891: Introduce the `--notify` flag in the shopify app/theme dev commands
- 9de04da4d: Introduce `.jpeg` support for theme app extensions
- 5fdf453c7: Default to type frontend in the web configuration file

### Patch Changes

- 63b78ff74: Add local extension templates for UI and theme extensions
- 2c6e98652: Enable ui-extensions-server-kit to send translated strings for the requested locales
- 94d197f63: Display clear error message when prompting fails due to non-TTY terminal
- 05a853f8b: Fix auth_callback_path config for frontends
- 6d273f23e: Remove folder created when a new extension is being generated but an error arises during the execution
- 6200c45d9: Fix issue that retuns an error when you deploy an app only with function extensions
- ff2d126a7: Update functions limit to 50 in total
- 37b53a5be: Install exact versions with NPM by default
- 069e38ecf: Fix graphql query for products to only retrieve published products
- Updated dependencies [d9ef6c3f6]
- Updated dependencies [33881af95]
- Updated dependencies [2729e3784]
- Updated dependencies [3b1da7747]
- Updated dependencies [a7c1eabeb]
- Updated dependencies [cc37858fb]
- Updated dependencies [1707ef75a]
- Updated dependencies [94d197f63]
- Updated dependencies [162504891]
- Updated dependencies [9e4c97b52]
- Updated dependencies [9de04da4d]
- Updated dependencies [f95e3a1d5]
- Updated dependencies [1c8afb7f4]
- Updated dependencies [151684a25]
- Updated dependencies [37b53a5be]
- Updated dependencies [01988114d]
- Updated dependencies [beda7c241]
- Updated dependencies [07d0be690]
- Updated dependencies [6663b3a8f]
- Updated dependencies [3169c1e44]
- Updated dependencies [069e38ecf]
  - @shopify/cli-kit@3.46.0
  - @shopify/plugin-cloudflare@3.46.0
  - @shopify/plugin-ngrok@3.46.0

## 3.46.0-pre.3

### Patch Changes

- 6200c45d9: Fix issue that retuns an error when you deploy an app only with function extensions
- 069e38ecf: Fix graphql query for products to only retrieve published products
- Updated dependencies [d9ef6c3f6]
- Updated dependencies [cc37858fb]
- Updated dependencies [1c8afb7f4]
- Updated dependencies [6663b3a8f]
- Updated dependencies [069e38ecf]
  - @shopify/cli-kit@3.46.0-pre.3
  - @shopify/plugin-cloudflare@3.46.0-pre.3
  - @shopify/plugin-ngrok@3.46.0-pre.3

## 3.46.0-pre.2

### Minor Changes

- 162504891: Introduce the `--notify` flag in the shopfiy app/theme dev commands

### Patch Changes

- 05a853f8b: Fix auth_callback_path config for frontends
- Updated dependencies [a7c1eabeb]
- Updated dependencies [162504891]
- Updated dependencies [151684a25]
- Updated dependencies [01988114d]
  - @shopify/cli-kit@3.46.0-pre.2
  - @shopify/plugin-cloudflare@3.46.0-pre.2
  - @shopify/plugin-ngrok@3.46.0-pre.2

## 3.46.0-pre.1

### Patch Changes

- ff2d126a7: Update functions limit to 50 in total
- Updated dependencies [beda7c241]
- Updated dependencies [3169c1e44]
  - @shopify/cli-kit@3.46.0-pre.1
  - @shopify/plugin-cloudflare@3.46.0-pre.1
  - @shopify/plugin-ngrok@3.46.0-pre.1

## 3.46.0-pre.0

### Minor Changes

- 5fdf453c7: Default to type frontend in the web configuration file

### Patch Changes

- Updated dependencies [f95e3a1d5]
  - @shopify/cli-kit@3.46.0-pre.0
  - @shopify/plugin-cloudflare@3.46.0-pre.0
  - @shopify/plugin-ngrok@3.46.0-pre.0

## 3.45.0

### Minor Changes

- 1dd35b0b2: Enable environments for themes
- e85f718cd: Use `-e` as an alias for --environment and remove the current one for --theme-editor-sync
- 47856bde2: Set cloudflare as tunneling solution by default
- 04f67f727: [Internal] Implement new unified deployment flow for organizations with the right beta flag

### Patch Changes

- 09ff5a34e: Exclude system files from theme app extensions
- 705cb92eb: Get redirect url of the preview link for customer-accounts-ui-extension on dev console
- d6f278863: Integrate Theme App Extension output with the new UI Kit
- 0c95d6e70: Fix deploy command when the partners token is used. Now CD pipeline works but without unified deployment support
- 326e9b2fb: Update esbuild to 0.17.10
- b650d2234: Update the cart_transform templatePath to point to checkout/${lang}/cart-transform/default
- 7ff4f45db: Read function specifications from Partners API
- 821055088: Fix: Only display each extension once, even if multiple of the same type are present.
- da6a3bdf8: Adding support for the new naming convention of extension points
- 7b409222e: Allow to specify a custom port in toml for frontend/backend processes
- 8fbf5d50f: Add default api_version to the TOML for the ui-extension template
- fae45ff9d: Add remote template specification version param to the request
- b895bb5e9: Fix template for ui_extension to not contain unsupported extensions points
- 67d919a73: Disable function type validation except on deploy
- Updated dependencies [da01d3595]
- Updated dependencies [1dd35b0b2]
- Updated dependencies [db5981a1e]
- Updated dependencies [7f8a9436d]
- Updated dependencies [d2a352442]
- Updated dependencies [25fc42ae2]
- Updated dependencies [fe32fb789]
- Updated dependencies [4d5cff225]
- Updated dependencies [a4b0953d9]
- Updated dependencies [6735253e6]
- Updated dependencies [d6f278863]
- Updated dependencies [ddb967914]
- Updated dependencies [c3d5ce5e6]
- Updated dependencies [e85f718cd]
- Updated dependencies [4bb549840]
- Updated dependencies [b2e066fc0]
- Updated dependencies [9c253511e]
- Updated dependencies [e6753f4ed]
- Updated dependencies [47856bde2]
- Updated dependencies [657593b1a]
- Updated dependencies [ce1457036]
- Updated dependencies [163df5e9a]
- Updated dependencies [b3ea29a21]
- Updated dependencies [2ca5b35d8]
- Updated dependencies [067199cf6]
- Updated dependencies [645b085b8]
- Updated dependencies [7153dff92]
  - @shopify/cli-kit@3.45.0
  - @shopify/plugin-cloudflare@3.45.0
  - @shopify/plugin-ngrok@3.45.0

## 3.45.0-pre.5

### Minor Changes

- e85f718cd: Use `-e` as an alias for --environment and remove the current one for --theme-editor-sync
- 47856bde2: Set cloudflare as tunneling solution by default

### Patch Changes

- 09ff5a34e: Exclude system files from theme app extensions
- 326e9b2fb: Update esbuild to 0.17.10
- 7ff4f45db: Read function specifications from Partners API
- Updated dependencies [da01d3595]
- Updated dependencies [6735253e6]
- Updated dependencies [e85f718cd]
- Updated dependencies [e6753f4ed]
- Updated dependencies [47856bde2]
- Updated dependencies [645b085b8]
  - @shopify/cli-kit@3.45.0-pre.5
  - @shopify/plugin-cloudflare@3.45.0-pre.5
  - @shopify/plugin-ngrok@3.45.0-pre.5

## 3.45.0-pre.4

### Minor Changes

- 04f67f727: [Internal] Implement new unified deployment flow for organizations with the right beta flag

### Patch Changes

- b650d2234: Update the cart_transform templatePath to point to checkout/${lang}/cart-transform/default
- 7b409222e: Allow to specify a custom port in toml for frontend/backend processes
- Updated dependencies [ce1457036]
- Updated dependencies [2ca5b35d8]
  - @shopify/cli-kit@3.45.0-pre.4
  - @shopify/plugin-cloudflare@3.45.0-pre.4
  - @shopify/plugin-ngrok@3.45.0-pre.4

## 3.45.0-pre.3

### Patch Changes

- Updated dependencies [ddb967914]
- Updated dependencies [7153dff92]
  - @shopify/cli-kit@3.45.0-pre.3
  - @shopify/plugin-cloudflare@3.45.0-pre.3
  - @shopify/plugin-ngrok@3.45.0-pre.3

## 3.45.0-pre.2

### Patch Changes

- Updated dependencies [9c253511e]
  - @shopify/cli-kit@3.45.0-pre.2
  - @shopify/plugin-cloudflare@3.45.0-pre.2
  - @shopify/plugin-ngrok@3.45.0-pre.2

## 3.45.0-pre.1

### Minor Changes

- 1dd35b0b2: Enable environments for themes

### Patch Changes

- 705cb92eb: Get redirect url of the preview link for customer-accounts-ui-extension on dev console
- d6f278863: Integrate Theme App Extension output with the new UI Kit
- 8fbf5d50f: Add default api_version to the TOML for the ui-extension template
- 67d919a73: Disable function type validation except on deploy
- Updated dependencies [1dd35b0b2]
- Updated dependencies [db5981a1e]
- Updated dependencies [7f8a9436d]
- Updated dependencies [fe32fb789]
- Updated dependencies [4d5cff225]
- Updated dependencies [a4b0953d9]
- Updated dependencies [d6f278863]
- Updated dependencies [c3d5ce5e6]
- Updated dependencies [b3ea29a21]
- Updated dependencies [067199cf6]
  - @shopify/cli-kit@3.45.0-pre.1
  - @shopify/plugin-cloudflare@3.45.0-pre.1
  - @shopify/plugin-ngrok@3.45.0-pre.1

## 3.44.1-pre.0

### Patch Changes

- da6a3bdf8: Adding support for the new naming convention of extension points
- b895bb5e9: Fix template for ui_extension to not contain unsupported extensions points
- Updated dependencies [25fc42ae2]
- Updated dependencies [b2e066fc0]
- Updated dependencies [657593b1a]
  - @shopify/cli-kit@3.44.1-pre.0
  - @shopify/plugin-ngrok@3.44.1-pre.0

## 3.44.0

### Patch Changes

- b61c5972c: Speed up app dev by running web requests in parallel
- 2def6f113: Use app host for frontend url in spin when available
- 7925a40b2: Fix loading JS functions when there are UI extensions. Improve theme dev loading time.
- 6802b0876: Always populate host theme
- 26bee3526: Fix proxy crashing with ECONNREFUSED/ECONNRESET when a process isn't ready to receive packets.
- d2adeb5ec: Extract the ownership of host themes to the CLI3
- Updated dependencies [999a2fc79]
- Updated dependencies [b61c5972c]
- Updated dependencies [d44250676]
- Updated dependencies [c8e75ac24]
- Updated dependencies [fb22cb013]
- Updated dependencies [159df5d07]
- Updated dependencies [2def6f113]
- Updated dependencies [ef3846d91]
- Updated dependencies [3a75ed0a7]
- Updated dependencies [d2adeb5ec]
  - @shopify/cli-kit@3.44.0
  - @shopify/plugin-ngrok@3.44.0

## 3.43.0

### Minor Changes

- 4b0cc57ce: Theme bundling is now an opt-in feature

### Patch Changes

- Updated dependencies [f732207fa]
- Updated dependencies [4b0cc57ce]
- Updated dependencies [b6f93cfa7]
  - @shopify/cli-kit@3.43.0
  - @shopify/plugin-ngrok@3.43.0

## 3.42.0

### Minor Changes

- 66653aecd: Added the template for the new cart & checkout validation function

### Patch Changes

- Updated dependencies [2203d4e6f]
  - @shopify/cli-kit@3.42.0
  - @shopify/plugin-ngrok@3.42.0

## 3.41.2

### Patch Changes

- dd3d0c846: Update to latest version of javy and function-runner
  - @shopify/cli-kit@3.41.2
  - @shopify/plugin-ngrok@3.41.2

## 3.41.1

### Patch Changes

- 830617a4d: Fix bug when deploying apps that contain only theme app extensions
  - @shopify/cli-kit@3.41.1
  - @shopify/plugin-ngrok@3.41.1

## 3.41.0

### Minor Changes

- 9d9480341: Add developer experience preview for JavaScript functions

### Patch Changes

- Updated dependencies [9d9480341]
  - @shopify/cli-kit@3.41.0
  - @shopify/plugin-ngrok@3.41.0

## 3.40.3

### Patch Changes

- 9e7e226dd: Fix dev console link not appearing
  - @shopify/cli-kit@3.40.3
  - @shopify/plugin-ngrok@3.40.3

## 3.40.2

### Patch Changes

- c729e470d: Fix preview banner not showing when there are only UI extensions
- Updated dependencies [7c0b13944]
- Updated dependencies [7ca9a667d]
  - @shopify/cli-kit@3.40.2
  - @shopify/plugin-ngrok@3.40.2

## 3.40.1

### Patch Changes

- df3f6e629: Revert change to update Checkout UI template to use the new extension format
- 3314a972b: Fix windows not storing dev selected values correctly
  - @shopify/cli-kit@3.40.1
  - @shopify/plugin-ngrok@3.40.1

## 3.40.0

### Minor Changes

- cfb4b7f68: Improve output of preview instructions in dev command
- 9e74a9fc0: Send an app/uninstalled webhook to the app when the user selects a different app, to force the app to clean up the store's database entry
- 64bcf07c7: Enable Shopify Plus Sandbox stores
- 48122f791: Add the ability to migrate checkout ui extensions to the new ui extension type
- af42f22f6: Update Checkout UI template to use the new extension format

### Patch Changes

- 1661f80a2: Various copy improvements
- 228328a6d: Remove old `ui` module from cli-kit exports
- c30eb6978: Rename experimental presets feature to environments
- 3e94c0e0f: Fix the partnersWebIdentifier for the ui_extension specification
- Updated dependencies [91e15fed4]
- Updated dependencies [cfb4b7f68]
- Updated dependencies [9e74a9fc0]
- Updated dependencies [1661f80a2]
- Updated dependencies [ae22dfbaf]
- Updated dependencies [7734a7ed3]
- Updated dependencies [5ba869fb2]
- Updated dependencies [228328a6d]
- Updated dependencies [c30eb6978]
  - @shopify/cli-kit@3.40.0
  - @shopify/plugin-ngrok@3.40.0

## 3.39.0

### Minor Changes

- 11f6fbec6: Add description configuration to POS UI Extension

### Patch Changes

- afe541577: Adopt the CLI UI kit in the `shopify theme package` command
- b8a96a215: Fix next steps in deploy success banner
- 91a44020b: Warn the user if there are more than 25 apps in app selection prompt
- Updated dependencies [afe541577]
- Updated dependencies [f4d5fb1a8]
- Updated dependencies [91a44020b]
  - @shopify/cli-kit@3.39.0
  - @shopify/plugin-ngrok@3.39.0

## 3.38.0

### Patch Changes

- da8c87a9f: Fix an issue with CLI2 not printing to the right stdout
  - @shopify/cli-kit@3.38.0
  - @shopify/plugin-ngrok@3.38.0

## 3.37.0

### Patch Changes

- Updated dependencies [a5224543b]
  - @shopify/cli-kit@3.37.0
  - @shopify/plugin-ngrok@3.37.0

## 3.36.2

### Patch Changes

- Updated dependencies [3ddd21dba]
  - @shopify/cli-kit@3.36.2
  - @shopify/plugin-ngrok@3.36.2

## 3.36.1

### Patch Changes

- Updated dependencies [d81271abd]
  - @shopify/cli-kit@3.36.1
  - @shopify/plugin-ngrok@3.36.1

## 3.36.0

### Minor Changes

- c2a7c17e0: Refresh command UIs with newly implemented Ink components
- 335a96a24: Improved dev console with new UX & functionality. New functionality: Preview app link and QRCode, better post purchase extension instructions, copy button for all preview links, support for upcoming UI extension changes

### Patch Changes

- Updated dependencies [c2a7c17e0]
  - @shopify/cli-kit@3.36.0
  - @shopify/plugin-ngrok@3.36.0

## 3.35.0

### Patch Changes

- Updated dependencies [50c0b2cd3]
- Updated dependencies [2aa5c07aa]
- Updated dependencies [1a482191a]
- Updated dependencies [a4f78e95f]
  - @shopify/cli-kit@3.35.0
  - @shopify/plugin-ngrok@3.35.0

## 3.34.0

### Minor Changes

- 39d6bcae8: Update to app_function_set: Adds new feature Input Query Variables - adds optional inqut query varialbes, updates schema + tests

### Patch Changes

- @shopify/cli-kit@3.34.0
- @shopify/plugin-ngrok@3.34.0

## 3.33.0

### Minor Changes

- d7b582cb1: Add the @shopify/ngrok plugin to the @shopify/app package
- 9eb807bf7: Add confirmation summary when deploying your app to Shopify. This will show new extensions, updated extensions and extensions which are missing locally. You can pass `--force` to the deploy command to skip this prompt.

### Patch Changes

- Updated dependencies [eee1293ef]
- Updated dependencies [5e7474fab]
- Updated dependencies [9eb807bf7]
  - @shopify/cli-kit@3.33.0
  - @shopify/plugin-ngrok@3.33.0

## 3.32.1

### Patch Changes

- Updated dependencies [39315c3d0]
  - @shopify/cli-kit@3.32.1

## 3.32.0

### Minor Changes

- aaa9730d: New update-url command

### Patch Changes

- Updated dependencies [a8489366]
- Updated dependencies [00de42e8]
  - @shopify/cli-kit@3.32.0

## 3.31.1

### Patch Changes

- 21a15024: Fix loading function specifications
  - @shopify/cli-kit@3.31.1

## 3.31.0

### Minor Changes

- 49f8f895: Add support for multiple custom OAuth callback paths by setting auth_callback_path to an array in shopify.web.toml

### Patch Changes

- a786f371: Fix bug in functions using a custom template repository
- b37ace4c: Fix extension generate not accepting some template values
- Updated dependencies [80c6638c]
- Updated dependencies [dcf53ece]
  - @shopify/cli-kit@3.31.0

## 3.30.2

### Patch Changes

- Updated dependencies [ba91a2da]
- Updated dependencies [23b1cc84]
  - @shopify/cli-kit@3.30.2

## 3.30.1

### Patch Changes

- Updated dependencies [2ac83ce6]
  - @shopify/cli-kit@3.30.1

## 3.30.0

### Minor Changes

- eb1ef02d: Added support for extensions and functions plugins

### Patch Changes

- 31de285b: Add appId to extensions payload
- Updated dependencies [737ca469]
  - @shopify/cli-kit@3.30.0

## 3.29.0

### Minor Changes

- 06b6b00d: Allow searching for apps to connect to by title
- b549291a: Update @oclif/core to 1.21.0

### Patch Changes

- 36d4a22c: Fix the loading of extensions failing because we treat .d.ts files as ESM modules
- Updated dependencies [eaf98706]
- Updated dependencies [d12ece22]
- Updated dependencies [aeca53c6]
- Updated dependencies [3b37c679]
- Updated dependencies [b549291a]
- Updated dependencies [06b6b00d]
  - @shopify/cli-kit@3.29.0

## 3.28.0

### Minor Changes

- 07c95c01: Adds api_access ability for UI Extensions

### Patch Changes

- 97e6e7bf: Fix bug generating functions without type
  - @shopify/cli-kit@3.28.0

## 3.27.0

### Patch Changes

- 2678d5a1: Fix bug generating theme app extensions
- 081db917: Add support for configuring the directories to load shopify.web.toml files from via the attribute web_directories in the shopify.app.toml file
- 93f22d6c: Only request necessary information to speed up fetching apps list
- 26c8ef33: Fix template for Delivery Customization extensions
- Updated dependencies [32bbe23d]
  - @shopify/cli-kit@3.27.0

## 3.26.0

### Patch Changes

- a6a3f2b4: Redirect extension output messages to concurrent output UI component
- 32cec194: Checkout ui extension React TypeScript template has ts error
- 127c0558: Fixed backend's shopify.web.toml parsing issue which causes auth_callback_path setting getting ignored
- Updated dependencies [0d8ac8c9]
- Updated dependencies [ab76be51]
- Updated dependencies [a6a3f2b4]
- Updated dependencies [ca8141bc]
  - @shopify/cli-kit@3.26.0

## 3.25.0

### Minor Changes

- d7064a0c: Fix issue where extensions could not import .graphql files
- 2555e5a9: Add ui.enable_create option for function toml configuration

### Patch Changes

- Updated dependencies [78196a78]
  - @shopify/cli-kit@3.25.0

## 3.24.1

### Patch Changes

- Updated dependencies [7e5c492a]
  - @shopify/cli-kit@3.24.1

## 3.24.0

### Minor Changes

- 76120036: Remove metadata.json from function extension
- fdaee1fc: Bring consistency to the environment variables that we pass to the web frontend and backend processes

### Patch Changes

- cb0990df: Fixed no organization error formatting
- Updated dependencies [d47a6e80]
- Updated dependencies [a9d4be9e]
- Updated dependencies [aca90638]
- Updated dependencies [cb0990df]
  - @shopify/cli-kit@3.24.0

## 3.23.0

### Patch Changes

- 5afb99e5: Add event trigger command
- Updated dependencies [c15ad5df]
- Updated dependencies [1ee1cfd1]
  - @shopify/cli-kit@3.23.0

## 3.22.1

### Patch Changes

- b9275c2b: Fix dev-console not loading because it can't be found
  - @shopify/cli-kit@3.22.1

## 3.22.0

### Patch Changes

- Updated dependencies [e0b5c20b]
- Updated dependencies [6de19ebd]
- Updated dependencies [6c0cd13d]
- Updated dependencies [7035d36b]
  - @shopify/cli-kit@3.22.0

## 3.21.0

### Minor Changes

- ad31c0bd: Adding support for a new auth_callback_path setting in web.shopify.toml, which overrides the values in the app setup when running the dev command.

  This enables apps to use custom paths for their OAuth callback, but still have the CLI set the appropriate value in the Partners Dashboard to keep the development flow unchanged.

  If you use a non-standard OAuth callback path, you can set this value to have the CLI automatically set the correct value for you.

- 5cda6300: Enable external access to cli inside a spin instance

### Patch Changes

- e4352f2e: Do not report handled tunnel plugin errors to Bugsnag
- Updated dependencies [e4352f2e]
- Updated dependencies [c906187f]
- Updated dependencies [5cda6300]
  - @shopify/cli-kit@3.21.0
  - @shopify/shopify-cli-extensions@3.21.0

## 3.20.1

### Patch Changes

- Updated dependencies [3f285ff9]
  - @shopify/cli-kit@3.20.1
  - @shopify/shopify-cli-extensions@3.20.1

## 3.20.0

### Minor Changes

- 96d5b175: Enable experimental presets feature for apps and themes
- 1e157c5b: Default to Node for building and deving extensions
- 4bd05555: Add experimental preset flag for pre-specifying command line flags

### Patch Changes

- 48dfd98e: Include the approvalScopes attributes when serving extensions form the new extensions' server implemented in Node
- Updated dependencies [96d5b175]
- Updated dependencies [0a8ee2a3]
- Updated dependencies [efa5b071]
- Updated dependencies [4bd05555]
  - @shopify/cli-kit@3.20.0
  - @shopify/shopify-cli-extensions@3.20.0

## 3.19.0

### Patch Changes

- Updated dependencies [7bb5c23f]
  - @shopify/cli-kit@3.19.0
  - @shopify/shopify-cli-extensions@3.19.0

## 3.18.0

### Minor Changes

- b4dafa4f: Add timestamps to logs and introduce first UI kit components
- 65625f47: Send a new environment variable to apps in dev command with the spin store domain.

### Patch Changes

- 1455ee44: Improve how concurrent processes output looks
- 5a73a0e2: Remove old workaround for extensions resource_url
- 0d674d64: Output messages with partners urls fixed when running against an spin instance
- Updated dependencies [ef42fda6]
- Updated dependencies [514f2cb5]
- Updated dependencies [1455ee44]
- Updated dependencies [b4dafa4f]
- Updated dependencies [65625f47]
- Updated dependencies [0d674d64]
  - @shopify/cli-kit@3.18.0
  - @shopify/shopify-cli-extensions@3.18.0

## 3.17.0

### Patch Changes

- 7576f700: Send capabilities in payload as camelCase
- dac186b2: Removing unnecessary calls to enqueue and check compilation status
- Updated dependencies [dac186b2]
- Updated dependencies [5617050a]
- Updated dependencies [5703ce9b]
- Updated dependencies [483318aa]
  - @shopify/cli-kit@3.17.0
  - @shopify/shopify-cli-extensions@3.17.0

## 3.16.3

### Patch Changes

- 58147c33: Added back the React import for scaffolded checkout ui extensions.
- Updated dependencies [fc4d6c58]
  - @shopify/cli-kit@3.16.3
  - @shopify/shopify-cli-extensions@3.16.3

## 3.16.2

### Patch Changes

- b02e2ff1: add jsx transform support to extensions build
- ca6c7295: React types dependency version should be overwritten when generating React Typescript extensions
- Updated dependencies [ca6c7295]
  - @shopify/cli-kit@3.16.2
  - @shopify/shopify-cli-extensions@3.16.2

## 3.16.1

### Patch Changes

- b0b66f8a: Fix error deploying extensions with capabilities
  - @shopify/cli-kit@3.16.1
  - @shopify/shopify-cli-extensions@3.16.1

## 3.16.0

### Minor Changes

- d460e738: Add the `app generate schema <function-name>` command
- 66d31140: Migrate the logic for serving extensions from Go to Node

### Patch Changes

- 2030174c: Print relevant error message when function wasm blob fails to upload
- Updated dependencies [d460e738]
  - @shopify/cli-kit@3.16.0
  - @shopify/shopify-cli-extensions@3.16.0

## 3.15.0

### Minor Changes

- 9f7d90d9: Add dev, build, deploy and another additional baseline instrumentantion

### Patch Changes

- 5fa4439c: Show `env pull` and `env show` in the `help` command output and move them under the `app` topic
- Updated dependencies [9f7d90d9]
  - @shopify/cli-kit@3.15.0
  - @shopify/shopify-cli-extensions@3.15.0

## 3.14.0

### Minor Changes

- ddba7e55: Use tunnel by default again (temporary change)

### Patch Changes

- Updated dependencies [1dba11ec]
  - @shopify/cli-kit@3.14.0
  - @shopify/shopify-cli-extensions@3.14.0

## 3.13.1

### Patch Changes

- ac0d42b1: React depency only added for generated extensions with react flavor
- 14737f76: Fix extensions generate not working with react templates
- Updated dependencies [81d3ca50]
  - @shopify/cli-kit@3.13.1
  - @shopify/shopify-cli-extensions@3.13.1

## 3.13.0

### Minor Changes

- 42ba3761: Add tunnel flag and use localhost by default instead of tunneling
- 5336b01f: Added support for extension development server to pass permissions metadata about the parent app to extension host systems
- 2239cad9: - `@shopify/cli-kit` - Add support to partners tokens in the `execCLI2` function
  - `@shopify/app` - Add support to theme app extensions in the `app dev` command

### Patch Changes

- 0c29f260: Fix an issue to avoid duplicated app selection when users execute `dev --reset`
- Updated dependencies [a979c0de]
- Updated dependencies [afa808cb]
- Updated dependencies [a225e415]
- Updated dependencies [5336b01f]
- Updated dependencies [2239cad9]
  - @shopify/cli-kit@3.13.0
  - @shopify/shopify-cli-extensions@3.13.0

## 3.12.0

### Minor Changes

- 8f3d677f: Add support for configuring extensions' directories via the attribute extension_directories in the shopify.app.toml file
- 3e98501c: [Web Pixel Extension] - the `configuration` property has been renamed to `settings` in the shopify.ui.extension.toml

### Patch Changes

- 5fa3c854: Rename `web-env` command to `env pull` and `env show`
- Updated dependencies [454641be]
  - @shopify/cli-kit@3.12.0
  - @shopify/shopify-cli-extensions@3.12.0

## 3.11.0

### Minor Changes

- 81283e95: Move the extension creation business logic from the Go binary to the @shopify/app package
- 922c204e: New Result type for handling errors

### Patch Changes

- 38dedc05: Fix getRandomPort retries
- 70f3578a: Fixed upload unit test
- Updated dependencies [38dedc05]
- Updated dependencies [79508f56]
- Updated dependencies [922c204e]
- Updated dependencies [ddbf7ee4]
  - @shopify/cli-kit@3.11.0
  - @shopify/shopify-cli-extensions@3.11.0

## 3.10.1

### Patch Changes

- f04ec835: Fix store initialization for Homebrew (project version error)
- b23e0461: Add theme info command
- Updated dependencies [f04ec835]
- Updated dependencies [dc364f39]
- Updated dependencies [b23e0461]
  - @shopify/cli-kit@3.10.1
  - @shopify/shopify-cli-extensions@3.10.1

## 3.10.0

### Minor Changes

- 16627bb4: Add --api-key flag for app deploy

### Patch Changes

- 4c8853f1: Use hooks to communicate with ngrok plugin
- Updated dependencies [4c8853f1]
  - @shopify/cli-kit@3.10.0
  - @shopify/shopify-cli-extensions@3.10.0

## 3.9.2

### Patch Changes

- @shopify/cli-kit@3.9.2
- @shopify/shopify-cli-extensions@3.9.2

## 3.9.1

### Patch Changes

- b777c41e: Fixed bug when running CLI on Windows machine. The node executable path is now pointing directly to a node file instead of relying in the node generated files.
- Updated dependencies [08c42c45]
  - @shopify/cli-kit@3.9.1
  - @shopify/shopify-cli-extensions@3.9.1

## 3.9.0

### Minor Changes

- c7137a3b: Grouping extension types in scaffold select type prompt

### Patch Changes

- 3b94965e: Be more consistent in how we refer to the Partners Dashboard
- 4a987a07: Displayed app URL more clearly in console output
- Updated dependencies [c7137a3b]
  - @shopify/cli-kit@3.9.0
  - @shopify/shopify-cli-extensions@3.9.0

## 3.8.0

### Minor Changes

- 391f02a1: Fix using the wrong package manager when installing dependencies in dev
- db4e6089: Releasing extensions binary in an automatic way
- 79df925d: New update URL flow
- 8a03b1cc: Fix a bug that caused pnpm not to work with Shopify app projects.
- 03bd5f28: Added `web-env` command to show and generate .env files without erasing existing ones

### Patch Changes

- Updated dependencies [db4e6089]
- Updated dependencies [79df925d]
- Updated dependencies [03bd5f28]
- Updated dependencies [79df925d]
  - @shopify/cli-kit@3.8.0
  - @shopify/shopify-cli-extensions@3.8.0

## 3.7.1

### Minor Changes

- bba213f9: Shopify Functions identifiers have been changed to ULIDs. Existing projects will be updated during the next deploy.

### Patch Changes

- Updated dependencies [18717ad5]
- Updated dependencies [29f46e8f]
- Updated dependencies [bba213f9]
  - @shopify/cli-kit@3.7.1
  - @shopify/shopify-cli-extensions@3.7.1

## 3.6.2

### Patch Changes

- Updated dependencies [59d56a40]
  - @shopify/cli-kit@3.6.2

## 3.6.1

### Patch Changes

- c33a6dcf: Bug-fix for running embedded apps without a backend
  - @shopify/cli-kit@3.6.1

## 3.6.0

### Minor Changes

- 1d438b3c: Support for new internal extension type identifiers

### Patch Changes

- d9351df4: Use a custom list of safe nouns and adjectives to generate default names for apps and extensions
- 858e3faf: Human facing internal extension type ids
- ffd33ec1: Fix logs when reusing dev values
- Updated dependencies [073e514c]
- Updated dependencies [d9351df4]
  - @shopify/cli-kit@3.6.0

## 3.5.0

### Minor Changes

- b6c4c709: Use the same package manager consistently througout all the CLI workflows

### Patch Changes

- dabc4bab: Refactor rejection tests to follow recommended implementation by Vitest
- Updated dependencies [dabc4bab]
  - @shopify/cli-kit@3.5.0

## 3.4.0

### Patch Changes

- a696df0c: Update some copies
- 3cf308d4: Loosen the convention of the web component having to be under the /web directory
- 690cfb75: Allow websocket connections to support vite HMR
- Updated dependencies [08366831]
- Updated dependencies [feae2499]
- Updated dependencies [19ab3f99]
- Updated dependencies [0da6c7e8]
  - @shopify/cli-kit@3.4.0

## 3.3.3

### Patch Changes

- ceacde28: Add a new flag to dev command that makes possible to access the app directly using localhost and a local port instead of going through an http tunnel.
- Updated dependencies [e89dfa81]
  - @shopify/cli-kit@3.3.3

## 3.3.2

### Patch Changes

- @shopify/cli-kit@3.3.2

## 3.3.1

### Patch Changes

- @shopify/cli-kit@3.3.1

## 3.3.0

### Minor Changes

- f7708fcc: Replace fastify/http-proxy with node-http-proxy to support Node < 17

### Patch Changes

- Updated dependencies [f7708fcc]
  - @shopify/cli-kit@3.3.0

## 3.2.0

### Minor Changes

- 9c10736a: Stop using semantic versioning for @shopify/cli-kit and pin the version from all the dependent packages

### Patch Changes

- 86b04187: Exit without error message on deliberate user actions
- Updated dependencies [86b04187]
  - @shopify/cli-kit@3.2.0

## 3.1.0

### Patch Changes

- de8ee02d: [FEATURE] Add query to fetch shop by domain
- 45f0f0b9: Bump theme-check version
- Updated dependencies [740f73ac]
- Updated dependencies [d17770e8]
- Updated dependencies [d17770e8]
- Updated dependencies [de8ee02d]
- Updated dependencies [45f0f0b9]
  - @shopify/cli-kit@3.1.0

## 3.0.27

### Patch Changes

- Updated dependencies [e2e8b4db]
  - @shopify/cli-kit@3.0.27

## 3.0.26

### Patch Changes

- 022a4e24: Internal: build cli-kit using tsc instead of rollup+esbuild
- e81e52b1: Report error events
- 87f7843f: Show validation errors when deploying UI extensions
- 0a9dbc63: Fix path outputs for the working directory
- 2d8e4458: Log Listr task titles to logfile
- Updated dependencies [dbcffdbb]
- Updated dependencies [022a4e24]
- Updated dependencies [e81e52b1]
- Updated dependencies [c16035f1]
- Updated dependencies [61f595df]
- Updated dependencies [87f7843f]
- Updated dependencies [8ff4e3d7]
- Updated dependencies [168bb4c6]
- Updated dependencies [0a9dbc63]
- Updated dependencies [2d8e4458]
  - @shopify/cli-kit@3.0.26

## 3.0.25

### Patch Changes

- 2a666db7: Only include the "do you have access" next step if the organization id is passed
- 1b735810: Add ping to the websocket proxy to keep connections alive
- 0c3aba7d: Make @shopify/cli-kit a dependency instead of a peerDependency
- 025be76b: Run extensions server only when there are UI extensions
- 3360289d: Compile function module before deploying function to the registry
- Updated dependencies [a6ea9c8d]
- Updated dependencies [822d0fd3]
- Updated dependencies [bf8137c2]
- Updated dependencies [e650b499]
- Updated dependencies [3360289d]
- Updated dependencies [2a666db7]
  - @shopify/cli-kit@3.0.25

## 3.0.24

### Patch Changes

- 73ca5002: Automatically add the @shopify/web-pixels-extension dependency when scaffolding a web pixel extension
- 687c2835: Check before "Next steps in Shopify Partners"

## 3.0.23

## 3.0.22

### Patch Changes

- 8916cac2: Tweak post-scaffolding line breaks and indents
- 7f32e9ac: Fix race-condition when the organization can't be found and improve the error message
- c17e5b56: Add flag to override tunnel URL

## 3.0.21

## 3.0.20

### Patch Changes

- 5d422ea9: - Use a shallow repo clone to speed up cloning template repos
  - Display progress of git clones
- 7cccc42d: Update checkout ui extensions dependency to ^0.17.0
- 742e70aa: Last version of human facing extension names
- a0b066ca: Fix checking against the wrong list of extension types

## 3.0.19

### Patch Changes

- d73ea66a: Ask to reuse dev config if it's the first time deploying
- 3015a702: removed version from web_pixel_extension payload
- f5a73830: Abort create-app if a directory with the same name already exists
- 8e9e3486: Validate all extension types simultaneously
- 45866b2a: include apiVersion from toml when deploying a function
- 57cc65b1: Reverted Human-facing extension type names
- 9bf1af7c: Set react version to ^17.0.0 when scaffolding extensions
- 5f3d2fc8: update to extensions version v0.20.1
- cc4c0151: Simplify query complexity when fetching organizations
- 8548577c: Pass the environment variables in .env to the Go binary

## 3.0.18

### Patch Changes

- d23daa09: Sending a buffer instead of a string when uploading the function .wasm file
- 1b3a3a45: Human-facing extension type names
- 84438079: Add logging to file and command to access logs
- 0426f958: Remove POS UI extension type from scaffold
- fd10fc01: Add a confirmation prompt before opening the browser to continue auth
- 8ef8a3ab: Add deployment of theme extensions
- 0243890b: Fix function appBridge variables not being set during GraphQL mutation
- fa518a0d: Report events with the analytics helper from cli-kit
- cb1caa7c: Improve create app error message when using an invalid template flag value

## 3.0.17

### Patch Changes

- 336ae141: Fix analytics report for dev command
- 1400291a: Include input.query when uploading functions
- e982e9d3: Fix web pixel extension's URL in the "next steps" section in the deploy's output
- 94cea939: Fix some issues with surface/renderer in extensions server
- e982e9d3: Use the right FQDN in the URLs that are output in the next steps section of the deploy command
- e982e9d3: Ensure that identifiers are persisted in the .env file on failing deployments
- c7918e9e: Fix renderer version for web_pixel (and other configs)
- e982e9d3: Not include the next steps section if there are no next steps in deployment
- bc7dd282: Deploy functions sequentially to avoid API rate issues
- e982e9d3: Throw an error if the API key in the .env is invalid or points to an app that the user doesn't have access to
- df0d0347: Use inquirer with SHOPIFY_USE_INQUIRER
- a8f5b806: Remove React template option for web pixel extension
- 6657a57c: Stop passing configuration when deploying a function

## 3.0.16

### Patch Changes

- eb915dee: Loose version requirements to help dependency managers dedupe dependencies
- d532467d: Use the exact renderer version for extensions instead of a relative one
- 3f6c188b: Remove the next steps message for functions
- a750e67c: Update app info format to --json not --format=json
- a750e67c: Improve extension scaffolding copy
- 2ecbff43: Fix issues with windows being reported as unsuported platform
- a750e67c: Improve dependency upgrade messages to leverage new shopify upgrade command

## 3.0.15

### Patch Changes

- 99378ca0: Push dependency manager detection into cli-kit
- af64c637: Improve deploy copies including next steps
- 99378ca0: Add command to upgrade all project types
- 6989f388: Fix the extension configuration sent to dev/deploy to match the required fields
- Updated dependencies [c3b711ec]
- Updated dependencies [99378ca0]
  - @shopify/cli-kit@3.0.15

## 3.0.14

### Patch Changes

- 4be13097: Show all output URLs before the build process
- 788fedb1: Fix binary the extensions' binary download on Windows OSs
- 9fa8e79b: Add two new flags: subscription-product-url and checkout-cart-url as resource urls
- 8f82bd36: Remove unneeded callbacks while updating Partners URLs
- 9d9a1d97: Add --output-web-env flag to deploy to output the web environment
- Updated dependencies [8f82bd36]
- Updated dependencies [ae3823c8]
- Updated dependencies [8f82bd36]
- Updated dependencies [c383ed42]
  - @shopify/cli-kit@3.0.14

## 3.0.13

### Patch Changes

- 29669e3b: Remove use_msgpack flag from functions metadata
- 3a76edd8: Remove unused use_msgpack metadata field for functions
- 604d7d97: Fix some unhandled promises and errors
- 5a46a903: Keep shipping and payment functions as internal
- 3e7815fe: Re-use functions' ids across deploys
- Updated dependencies [604d7d97]
  - @shopify/cli-kit@3.0.13

## 3.0.12

### Patch Changes

- 8c690cca: Provide haikunator-style default names for apps and extensions
- 783a3714: Support Typescript UI extensions
- 8178cf2d: Add Shopify POS extension type
- 504b502a: Accept a flag to specify extension template for scaffolding, React or vanilla JS
- cb8e2c25: Copy improvements
- 7ad2b9fa: Fix the extension point name used for discounts
- 11d09f7f: Encourage upgrading if not up-to-date
- 783a3714: Add support for dev'ing Typescript extensions
- 9ee5feb5: Rename SHOPIFY_APP_API_KEY to SHOPIFY_API_KEY for consistency with Shopify CLI 2.0
- 687bd47b: Do not include the extension name in the extension URL
- Updated dependencies [e05749dc]
- Updated dependencies [89a48ba9]
- Updated dependencies [1f45ddc4]
- Updated dependencies [8c690cca]
- Updated dependencies [11d09f7f]
- Updated dependencies [783a3714]
- Updated dependencies [e12c82b3]
- Updated dependencies [cb8e2c25]
  - @shopify/cli-kit@3.0.12

## 3.0.11

### Patch Changes

- 279cfc37: Removed the --tunnel flag from the dev command
- d79cdf1b: Not throw an error when generating the ids if the app doesn't have UI or theme extensions
- 1f10093b: Fix a bug that arises when we try to colorize the JSON response that we get from the API
- 3de7c180: Don't store app metadata in development
- Updated dependencies [1f10093b]
  - @shopify/cli-kit@3.0.11

## 3.0.10

### Patch Changes

- Include the host header in all the proxied requests
  - @shopify/cli-kit@3.0.10

## 3.0.9

### Patch Changes

- 3024598f: Pass the signal instance to make sure we kill the processes if one of them fails
- 3024598f: Only load the web configuration files from the web directory
- 3024598f: Pass environment variables to the frontend process too
  - @shopify/cli-kit@3.0.9

## 3.0.8

### Patch Changes

- Pass the PORT variable when running the frontend web side
  - @shopify/cli-kit@3.0.8

## 3.0.7

### Patch Changes

- 63e2fb89: Don't assume the location of the source file for extensions
- f26960e0: Extension types selector grouped by category
- 3b98649b: Don't output the web/ link if the app doesn't have web/
- 8fc77262: Don't assume web is present when dev'ing an app
- a8245232: Make web/ optional in apps
- Updated dependencies [8de7f95d]
  - @shopify/cli-kit@3.0.7

## 3.0.6

### Patch Changes

- 27677c2d: Added support for apps_next beta flag when creating apps
- dfd212f6: Add --reset flag to deploy
- Updated dependencies [1e4d024e]
- Updated dependencies [27677c2d]
  - @shopify/cli-kit@3.0.6

## 3.0.5

### Patch Changes

- f6d0e62f: Fix issue when dev'ing extensions with spaces/uppercase in name
  - @shopify/cli-kit@3.0.5

## 3.0.4

### Patch Changes

- Fix create-app not using 3.0.3
- Updated dependencies
  - @shopify/cli-kit@3.0.4

## 3.0.2

### Patch Changes

- 91e25520: Fix an issue where CLI checks for a Ruby env even if not needed (no theme extension present)
- 79cb9f72: Add manual matching for extensions IDs when deploying
- 7f783134: Rename Beacon to WebPixel and add deploy configuration

## 3.0.1

### Patch Changes

- 9d324502: Add locale configuration to checkout_ui_extensions
- Updated dependencies [c01cd9a5]
- Updated dependencies [9d324502]
  - @shopify/cli-kit@3.0.1

## 3.0.0

### Major Changes

- Bump to 3.0.0

### Patch Changes

- Updated dependencies
  - @shopify/cli-kit@3.0.0

## 2.0.15

### Patch Changes

- 19e343ea: Add support to dev checkout_ui_extension
- eaf69a92: Improve app info output contents and copy
- Updated dependencies [19e343ea]
- Updated dependencies [eaf69a92]
- Updated dependencies [5ed34580]
  - @shopify/cli-kit@2.0.15

## 2.0.14

### Patch Changes

- Improve several copies
- Updated dependencies [87e51326]
- Updated dependencies [87e51326]
- Updated dependencies [b10ddafc]
  - @shopify/cli-kit@2.0.14

## 2.0.13

### Patch Changes

- Updated dependencies [1fb2da6c]
  - @shopify/cli-kit@2.0.13

## 2.0.12

### Patch Changes

- 28d6ab49: Persist local state globally and scoped to the project's directory instead of using a .env.local file
- b13810e6: Only allow to scaffold one post purchase extension

## 2.0.10

### Patch Changes

- abf1c08c: Do not allow to scaffold extensions that already reached the quota limit
- 31b75488: Derive app name from package.json, not TOML config
- Updated dependencies [31b75488]
  - @shopify/cli-kit@2.0.10

## 2.0.9

### Patch Changes

- 4170ac8e: Improve copies related to `dev`
- 4170ac8e: Always create a tunnel when running dev
- Updated dependencies [4170ac8e]
- Updated dependencies [4170ac8e]
  - @shopify/cli-kit@2.0.9

## 2.0.8

### Patch Changes

- Updated dependencies
  - @shopify/cli-kit@2.0.8

## 2.0.7

### Patch Changes

- 9b17ef2c: Add utility function to obtain the renderer runtime package for a given extension type
- Updated dependencies [0d2e8e50]
- Updated dependencies [739e8e9d]
- Updated dependencies [c95660a6]
  - @shopify/cli-kit@2.0.7

## 2.0.6

### Patch Changes

- 904218a1: Use the tunnel on dev when there are extensions
- Updated dependencies [f7e74d33]
  - @shopify/cli-kit@2.0.6

## 2.0.5

### Patch Changes

- 56b31022: Install UI extensions' runtime dependencies when scaffolding new extensions
- Updated dependencies [56b31022]
  - @shopify/cli-kit@2.0.5

## 2.0.3

### Patch Changes

- 30daa213: Install dependencies as part of the dev workflow
- 8421ec9e: Enable creation of checkout-ui extensions
- ba003f7b: Automatically make stores non-transferable when selecting them for `dev`
- b00ac480: Remove appType prompt, add createAsNew prompt
- Updated dependencies [30daa213]
- Updated dependencies [07bcb005]
- Updated dependencies [ba003f7b]
- Updated dependencies [b00ac480]
  - @shopify/cli-kit@2.0.3

## 2.0.2

### Patch Changes

- 99018b84: Print loadable app/extensions data even when there is some invalid configuration
- c6a9450b: Add support to scaffold function extensions
- Updated dependencies [c6a9450b]
- Updated dependencies [70d8d50d]
  - @shopify/cli-kit@2.0.2

## 2.0.1

### Patch Changes

- 9cb99f12: Add new UI selection type: autocomplete
- 651ecb0f: Add support for scaffolding theme extensions
- 882e54e6: Improve validation of --api-key and --store flags for dev
- Updated dependencies [9cb99f12]
- Updated dependencies [882e54e6]
  - @shopify/cli-kit@2.0.1

## 1.1.1

### Patch Changes

- 22ff40a: Add support for running the extensions' CLI through the sources
- 5763a76: Determine terminal coloring vs monochrome globally
- Updated dependencies [488c06a]
- Updated dependencies [f156c37]
- Updated dependencies [5763a76]
  - @shopify/cli-kit@1.1.1

## 1.0.9

### Patch Changes

- Updated dependencies [df1c523]
  - @shopify/cli-kit@1.0.9

## 1.0.8

### Patch Changes

- Updated dependencies [8e2c3d3]
  - @shopify/cli-kit@1.0.8

## 1.0.6

### Patch Changes

- Add deploy command
- Updated dependencies
  - @shopify/cli-kit@1.0.6

## 1.0.5

### Patch Changes

- Updated dependencies
  - @shopify/cli-kit@1.0.5

## 1.0.4

### Patch Changes

- e2e working
- Updated dependencies
  - @shopify/cli-kit@1.0.4

## 1.0.1

### Patch Changes

- Some fixes
- Updated dependencies
  - @shopify/cli-kit@1.0.1

## 1.0.0

### Minor Changes

- e744db7: Rename UI Extensions back to Extensions

### Patch Changes

- Get workflows working e2e
- Updated dependencies
  - @shopify/cli-kit@1.0.0

## 0.33.8

### Patch Changes

- Remove unnecessary dependencies
- Updated dependencies
  - @shopify/cli-kit@0.33.8

## 0.33.7

### Patch Changes

- Add .gitignore to the app template
- Updated dependencies
  - @shopify/cli-kit@0.33.7

## 0.33.3

### Patch Changes

- Updated dependencies
  - @shopify/cli-kit@0.33.3

## 0.33.2

### Patch Changes

- Version 0.33.2
- Updated dependencies
  - @shopify/cli-kit@0.33.2

## 0.33.1

### Patch Changes

- Updated dependencies [e1b7b31]
  - @shopify/cli-kit@0.33.1

## 0.31.3

### Patch Changes

- Updated dependencies
  - @shopify/cli-kit@0.31.3

## 0.31.0

### Minor Changes

- a9ae85a: Rename extensions to UI extensions consistently

### Patch Changes

- Updated dependencies [e701cf5]
- Updated dependencies [563f225]
  - @shopify/cli-kit@0.31.0

## 0.30.2

### Patch Changes

- Add scaffold to the package.json's scripts section of the app template
- Updated dependencies
  - @shopify/cli-kit@0.30.2

## 0.30.1

### Patch Changes

- New CLI version
- Updated dependencies
  - @shopify/cli-kit@0.30.1

## 0.29.1

### Patch Changes

- d61706c: Add command: app scaffold extension
- e699434: Add app info command for basic loaded app information
- Updated dependencies [c31bb1e]
  - @shopify/cli-kit@0.29.1

## 0.15.0

### Minor Changes

- 4189370: Include ui-extensions runtime APIs

## 0.5.2

### Patch Changes

- Add @shopify/support and fix dependencies' setup
- Updated dependencies
  - @shopify/cli-kit@0.5.2
  - @shopify/support@0.5.2

## 0.5.0

### Minor Changes

- Fix the executable and add a templates folder

## 0.3.0

### Minor Changes

- Draft the CLI interface

### Patch Changes

- Updated dependencies
  - @shopify/cli-kit@0.3.0
  - @shopify/support@0.3.0

## 0.2.0

### Minor Changes

- Move from Lerna to changeset

### Patch Changes

- Updated dependencies
  - @shopify/cli-kit@0.2.0
  - @shopify/support@0.2.0
