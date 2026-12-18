---
'@shopify/cli': minor
---

Update `@shopify/cli-hydrogen` from `13.1.0` to `13.2.2`:

- **Upload retries & telemetry cleanup (`@shopify/oxygen-cli@6.0.2`):** Rebuild upload `FormData` and file read streams on each retry, fail fast on non-retryable `4xx` GCS rejections (such as expired upload policies), include the HTTP status and GCS error code in failure messages, and remove unused deployment telemetry requests.
- **Deploy routability check removed (`@shopify/oxygen-cli@5.0.0`):** `shopify hydrogen deploy` now completes once Oxygen marks the deployment complete instead of polling `HEAD /.oxygen/deployment`. `--no-verify` remains accepted as a hidden no-op so existing scripts keep working.
- **Structured JSON, watch cancellation & single-session dev/preview (`@shopify/cli-hydrogen@13.2.0`–`13.2.2`):** Add `--json` support to `hydrogen dev`, `hydrogen preview`, and `hydrogen debug cpu`, plus `--json --watch` schemas for `hydrogen build` and `hydrogen codegen`, with clean signal/cancellation handling for `hydrogen debug cpu` and `hydrogen codegen --json --watch`. `hydrogen dev` and `hydrogen preview` now enforce a single active session per project/environment/branch/env-file (regardless of `--port`) and write session metadata/logs under `.shopify/dev/`.
- **Legacy route generation hidden (`@shopify/cli-hydrogen@13.2.0`):** Hide `shopify hydrogen generate route` and `shopify hydrogen generate routes` from `--help` and docs (both commands remain callable).
