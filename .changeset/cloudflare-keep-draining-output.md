---
'@shopify/plugin-cloudflare': patch
---

`shopify app dev` keeps reading cloudflared's output after the tunnel connects, so a long session no longer stalls the tunnel once cloudflared has logged enough.
