---
'@shopify/app': patch
---

`app dev --use-localhost` checks the SHA-256 digest of the mkcert binary that it downloads, and doesn't save or run a binary that doesn't match
