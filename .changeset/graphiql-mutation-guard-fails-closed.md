---
'@shopify/cli-kit': patch
---

With mutations disabled, `shopify store graphiql` now refuses a request whose query is missing or isn't valid GraphQL, and the local GraphiQL server accepts only `unstable` or a `YYYY-MM` API version.
