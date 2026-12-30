# @shopify/store

## 5.2.10

### Patch Changes

- Updated dependencies
  - @shopify/organizations@5.2.10
  - @shopify/cli-kit@5.2.10

## 5.2.9

### Patch Changes

- Updated dependencies
  - @shopify/organizations@5.2.9
  - @shopify/cli-kit@5.2.9

## 5.2.8

### Patch Changes

- Updated dependencies
  - @shopify/cli-kit@5.2.8
  - @shopify/organizations@5.2.8

## 5.2.7

### Patch Changes

- Updated dependencies
  - @shopify/organizations@5.2.7
  - @shopify/cli-kit@5.2.7

## 5.2.6

### Patch Changes

- Updated dependencies
  - @shopify/organizations@5.2.6
  - @shopify/cli-kit@5.2.6

## 5.2.5

### Patch Changes

- Updated dependencies
  - @shopify/cli-kit@5.2.5
  - @shopify/organizations@5.2.5

## 5.2.4

### Patch Changes

- Updated dependencies
  - @shopify/organizations@5.2.4
  - @shopify/cli-kit@5.2.4

## 5.2.3

### Patch Changes

- Updated dependencies
  - @shopify/cli-kit@5.2.3
  - @shopify/organizations@5.2.3

## 5.2.2

### Patch Changes

- Updated dependencies
  - @shopify/organizations@5.2.2
  - @shopify/cli-kit@5.2.2

## 5.2.1

### Patch Changes

- Updated dependencies
  - @shopify/organizations@5.2.1
  - @shopify/cli-kit@5.2.1

## 5.2.0

### Patch Changes

- Updated dependencies
  - @shopify/cli-kit@5.2.0
  - @shopify/organizations@5.2.0

## 5.1.0

### Patch Changes

- Updated dependencies
  - @shopify/cli-kit@5.1.0
  - @shopify/organizations@5.1.0

## 5.0.0

### Patch Changes

- Updated dependencies [62d961a]
- Updated dependencies [62d961a]
- Updated dependencies [62d961a]
- Updated dependencies [bcbaec8]
- Updated dependencies [730d051]
- Updated dependencies [62d961a]
- Updated dependencies [62d961a]
- Updated dependencies [349478a]
  - @shopify/cli-kit@5.0.0
  - @shopify/organizations@5.0.0

## 4.9.0

### Patch Changes

- fa5989a: Emit info and warning banners as JSON diagnostics on stderr in JSON mode.
- 0638841: Fix `store list --organization-id` reporting a valid organization as not found for accounts that belong to many organizations
- fd4a5db: Stop reporting an unavailable shop, an Admin API server error, and a cancelled request as unknown CLI bugs during Admin API version discovery
- Updated dependencies [9945ebf]
- Updated dependencies [267c622]
- Updated dependencies [9832404]
- Updated dependencies [fa5989a]
- Updated dependencies [83fe8a2]
- Updated dependencies [065cd24]
- Updated dependencies [b5d1f33]
- Updated dependencies [02fbf6e]
- Updated dependencies [ab16257]
- Updated dependencies [46dcc14]
- Updated dependencies [58d1f09]
- Updated dependencies [fd4a5db]
- Updated dependencies [667c628]
- Updated dependencies [2a9b3a4]
  - @shopify/cli-kit@4.9.0
  - @shopify/organizations@4.9.0

## 4.8.0

### Minor Changes

- 8ac01e0: Add `store list --type` to list only dev, production, client transfer, or collaborator stores
- 5bdb862: Show `store list` context in an info banner, with the organization as a label/value row
- f8ab0a2: Show each store's plan in `shopify store list`
- 91af04a: Add `shopify store create dev` to create a development store in a Shopify organization.
- 91af04a: Add `shopify store delete` to delete a development store from a Shopify organization.

### Patch Changes

- c60d9c3: Allow store auth recovery after a preview store is claimed.
- 4df7a53: Report the client transfer store type as `client-transfer` in `store info`
- 97943ff: Correct development store command help text.
  - @shopify/organizations@4.8.0
  - @shopify/cli-kit@4.8.0

## 4.7.0

### Patch Changes

- Updated dependencies [5651055]
- Updated dependencies [92c7be5]
- Updated dependencies [ba02a02]
- Updated dependencies [cd9c440]
  - @shopify/cli-kit@4.7.0
  - @shopify/organizations@4.7.0

## 4.6.0

### Patch Changes

- Updated dependencies [6c6cc2a]
- Updated dependencies [77f8eca]
- Updated dependencies [700bbe9]
  - @shopify/cli-kit@4.6.0
  - @shopify/organizations@4.6.0

## 4.5.0

### Minor Changes

- bacbcf2: Add `shopify store auth list` to list stores authenticated on this machine with `shopify store auth`.
- bacbcf2: Add `shopify store create preview` to create a preview Shopify store with no existing account required.
- bacbcf2: Add `shopify store list` to list stores in a Shopify organization.
- bacbcf2: Add `shopify store open` to open a store's storefront in your default web browser.

### Patch Changes

- @shopify/organizations@4.5.0
- @shopify/cli-kit@4.5.0

## 4.4.0

### Minor Changes

- 74a758d: Add `shopify store bulk execute`, `shopify store bulk status`, and `shopify store bulk cancel` so you can run Admin API bulk operations against a store using stored auth (`shopify store auth`), without needing an app. Mutations are disabled by default; pass `--allow-mutations` to run them.
- eddf36d: Add `shopify app graphiql` and `shopify store graphiql` commands for opening authenticated local Admin API GraphiQL sessions.

### Patch Changes

- 82674f9: Render `store info` details as a two-column data table and surface store URLs as clickable next-step actions (e.g. "View your store").
- 496e69e: Fix `store info` failing with an unhelpful error on a preview store after it has been claimed; it now prompts to run `store auth` to re-authenticate
- 73cebde: Allow `shopify theme pull` and `shopify theme push` to authenticate with a matching `shopify store auth` session when no theme password is provided.
- Updated dependencies [8ac5e57]
- Updated dependencies [ac82281]
- Updated dependencies [3ad1710]
- Updated dependencies [8604491]
- Updated dependencies [eddf36d]
- Updated dependencies [73cebde]
  - @shopify/cli-kit@4.4.0
  - @shopify/organizations@4.4.0

## 4.3.0

### Minor Changes

- 57c26ac: Add `shopify auth list` to list stores authenticated directly with `shopify store auth`.
- 9aecd52: Add `shopify store create preview` to create preview stores and persist their Admin API token in local store auth.
- 2b3d2e2: Add `shopify store list` to list the stores in the Shopify organizations available to the current CLI account.

### Patch Changes

- b0ae39d: `store info` now supports store-auth sessions, falling back to the Admin API when a stored store auth token is available and the Business Platform lookup can't be used.
- Updated dependencies [08eb0ad]
- Updated dependencies [d22ad61]
- Updated dependencies [2b3d2e2]
  - @shopify/cli-kit@4.3.0
  - @shopify/organizations@4.3.0

## 4.2.0

### Patch Changes

- Updated dependencies [ef14e49]
- Updated dependencies [334e2d4]
- Updated dependencies [16d24c5]
  - @shopify/cli-kit@4.2.0
  - @shopify/organizations@4.2.0

## 4.1.0

### Patch Changes

- Updated dependencies [8943b19]
- Updated dependencies [5156580]
  - @shopify/cli-kit@4.1.0

## 4.0.0

### Major Changes

- 0c35553: Drop support for Node 20

### Patch Changes

- Updated dependencies [67745ee]
- Updated dependencies [a7d448b]
- Updated dependencies [2cb5f44]
- Updated dependencies [0c35553]
  - @shopify/cli-kit@4.0.0

## 3.94.0

### Patch Changes

- Updated dependencies [04b8492]
  - @shopify/cli-kit@3.94.0
