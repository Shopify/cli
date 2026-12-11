---
'@shopify/app': patch
---

Update `ws` to 8.23.0, which fixes a memory exhaustion issue from unbounded automatic pong responses (GHSA-37g9-w4hg-h9qr) in the WebSocket server used by `shopify app dev`.
