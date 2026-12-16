---
'@shopify/cli-kit': patch
---

Retry rate-limited mutations that returned no result so throttled writes back off instead of failing
