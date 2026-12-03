---
'@shopify/plugin-cloudflare': patch
---

Cloudflare tunnels now require post-quantum key agreement; set `SHOPIFY_CLI_CLOUDFLARED_ENFORCE_POST_QUANTUM=0` to allow classical key agreement on networks that can't negotiate it.
