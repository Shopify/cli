---
id: MISSING_AUTHORIZATION_CHECK
version: 4
severity: high
precedence: prefer-agent
---

Find controller actions or route handlers that access resources without
checking whether the current user is authorized to access them, beyond
authentication. Authentication verifies WHO you are; authorization verifies
WHAT you can do. An app can be authenticated but still access resources
belonging to another merchant if authorization checks are missing.

This is distinct from `MISSING_TENANT_ISOLATION` (database query
scoping) — this check looks for missing policy/permission checks on
actions, even when the data access is scoped. For example, an app might
scope queries by shop but not check whether the merchant has the right to
delete a resource, or whether a staff member can access admin-only
actions.

## What to look for

1. **Find authorization frameworks.** Check what the app uses:
   - Rails: Pundit (`authorize`, `policy`, `Pundit`), CanCanCan
     (`can?`, `ability`), action_access filters
   - Remix/Express: middleware that checks roles/permissions
   - Custom: `before_action :check_admin`, `if current_user.can?`

2. **Find actions without authorization checks.** For each controller
   action or route handler, determine:
   - Is there a `before_action` that checks authorization (not just
     authentication)?
   - Is there a Pundit `authorize` call?
   - Is there a CanCanCan `authorize!` or `can?` check?
   - Is there a custom permission check?

3. **Check for `skip_idor_protection` or equivalent opt-outs.** These
   disable IDOR/authorization checks. For each, determine:
   - Is the skip justified? (e.g., public endpoint, webhook, health check)
   - Does the skip expose a state-changing action to unauthorised users?
   - Is there a compensating control (HMAC, session token, etc.)?

4. **Check for admin-only functionality reachable by merchants.** Look for:
   - Controllers under `admin/` namespace that don't check staff vs merchant
   - Actions that modify app configuration without checking the caller's role
   - Staff-only operations accessible through the merchant-facing UI

5. **Check for missing object-level authorization.** Even if the query
   is scoped by shop, does the handler verify that the specific resource
   belongs to the current merchant?
   - `Order.find(params[:id])` scoped by shop — but does it check the
     merchant can access this specific order?
   - `Product.find(params[:id])` — is there a policy check, or just
     tenant scoping?

6. **Compare authorization across state transitions.** Do not stop at one
   handler. Compare create/read/update/delete paths, replay after role or UI
   changes, direct URLs that survive permission downgrades, and backend actions
   that remain callable after a feature is hidden or disabled in the UI.

## Shopify embedded apps (React Router)

`authenticate.admin(request)` verifies the Shopify session token, so the caller is a staff member of that shop whom Shopify has granted access to this app. With offline tokens (the SDK default), Admin API calls use the app's granted scopes rather than the staff member's own permissions. That is Shopify's standard embedded app model, not a finding by itself. Report a handler only when it skips a concrete authorization boundary inside the app:

- The app defines its own roles, owners, or allowlists (for example a check on `sessionToken.sub`, `onlineAccessInfo.associated_user`, `account_owner`, or an app database role), and a handler that performs the same or a more privileged operation doesn't apply it. Compare each route's loader and action, and sibling routes.
- A request-supplied identifier selects an app-owned record that belongs to another user of the app.
- The app uses online tokens to respect staff permissions on some paths, but a privileged path falls back to an offline session.

If none of these applies, the handler is not a finding.

## App proxy routes

Shopify signs every app proxy request, but the signature proves only which store the request came through, not who sent it: any visitor to the online store can send one. The signature is an HMAC, like a webhook's, but it authorizes nothing for the store. When an app proxy route changes settings for the whole store, one anonymous request can change the store for every buyer and for the merchant.

Start from the `[app_proxy]` section of the app configuration, and find every handler that its URL and subpath reach: React Router or Remix routes that call `authenticate.public.appProxy(request)`, handlers that verify the `signature` query parameter by hand, and routes behind middleware that verifies it. A route that verifies no signature is an app proxy route too. Follow each handler through the helpers, services and background jobs that it calls or starts, in every module.

Report a write that an app proxy request reaches and that changes state for the whole store:

- These Admin API mutations:
  - `metafieldsSet`, when its owner is the shop or the app installation
  - `scriptTagCreate` and `scriptTagUpdate`
  - `themeFilesUpsert`, `themeFilesCopy`, `themeFilesDelete` and `themePublish`
  - `shopPolicyUpdate`, `urlRedirectCreate`, `urlRedirectUpdate`, `menuUpdate` and `checkoutBrandingUpsert`
- Other Admin API writes that change the store for every buyer or for the merchant, such as web pixel settings, store languages, or a metafield or metaobject that the app or the theme reads as store configuration.
- Writes to the app's own database that change settings for the whole store: rows that only the shop keys, such as the app's settings, feature flags, or plan and billing state.

The deterministic part reports the listed mutations when an exported React Router `loader` or `action`, or an Express route registration, verifies the app proxy request and reaches the mutation in its own module. Your result replaces its result, so report those writes too, and also the ones it can't see: in another module, in a background job, behind middleware or a wrapper, or in another framework. Cite the line of the write, and name the app proxy route that reaches it.

These app proxy writes are not findings:

- A write for the logged-in customer, such as a wishlist, that the signed `logged_in_customer_id` query parameter keys. A customer ID from the request body, a form field, the path or a cookie is request input: a write that it keys can change another customer's data, so report it.
- Content from a buyer that waits for the merchant to approve it, such as a product review in a moderation queue.
- Records of one buyer or one request that don't change what other buyers see or how the app works for the store, such as a cart, a form submission or an analytics event.
- A write in an admin route that `authenticate.admin(request)` protects, in a webhook handler, or in a job that no app proxy request starts. A helper module that admin routes and app proxy routes share counts only on the paths that an app proxy route reaches.

## What to report

For each action that exposes a concrete unauthorized operation beyond authentication:

```json
{
  "file": "app/controllers/orders_controller.rb",
  "line": 15,
  "message": "Destroy action has no authorization check beyond authentication",
  "snippet": "def destroy\n  Order.find(params[:id]).destroy\nend",
  "evidence": [
    {
      "file": "app/controllers/orders_controller.rb",
      "line": 15,
      "quote": "def destroy"
    },
    {
      "file": "app/controllers/orders_controller.rb",
      "line": 5,
      "quote": "before_action :authenticate_user (no authorize check)"
    }
  ],
  "confidence": "medium",
  "reasoning": "The destroy action authenticates the user but does not call authorize or check a policy. Any authenticated merchant can delete any order within their shop, even if they shouldn't have delete permissions."
}
```

Only report when you can show an unauthorized operation is actually reachable;
different helper names or inconsistent UI affordances are not enough by themselves.

Do not report:

- Actions with explicit `authorize` / `can?` / policy checks
- Actions protected by a `before_action` that checks authorization
- Public endpoints (health checks, static content). An app proxy route is not one: see App proxy routes.
- Webhook handlers (HMAC is the authorization)
- Actions that only read data the merchant owns (scoped by session.shop
  AND no object-level access control needed)
- Internal/staff-only controllers (under `Internal::` namespace, behind
  employee SSO like `EmployeeIdentity`, `IdentityClient`, etc.)
- Test files (under test/ or \*\_test.rb)
- Test controllers
