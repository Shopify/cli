---
'@shopify/plugin-cloudflare': patch
---

`shopify app dev` no longer stops its Cloudflare tunnel 40 seconds after a failed start attempt, which left the app answering 530 through the tunnel.
