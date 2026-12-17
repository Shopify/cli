---
'@shopify/app': patch
---

`shopify app logs` now says how long to wait when a search is throttled, and `--json` gives the wait in `error.details.retryAfterSeconds` and the remaining budget in `throttleStatus`.
