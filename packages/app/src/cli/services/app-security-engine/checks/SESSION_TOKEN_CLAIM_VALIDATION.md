---
id: SESSION_TOKEN_CLAIM_VALIDATION
version: 1
severity: high
precedence: prefer-agent
---

# Session Token Claim Validation

Find code that accepts a Shopify session token, the ID token that token exchange calls `subject_token`, after verifying its signature but without validating every claim. Any shop that installs the app gets session tokens signed with the app's own client secret, so a valid signature proves only that Shopify issued the token for some shop and some user. The claims say which ones.

A session token is an HS256 JWT. Validating it means all of these:

1. The signature verifies with the app's client secret, with the algorithm pinned to HS256, so `none` and other algorithms are rejected.
2. `exp` is in the future and `nbf` is in the past, allowing only a small clock skew (seconds, not minutes).
3. `aud` is the app's client ID (API key). When one backend serves several apps, the client ID and secret belong to the same app.
4. `iss` and `dest` name the same shop: `iss` is `https://<shop>.myshopify.com/admin` and `dest` is `https://<shop>.myshopify.com`.
5. The shop that the app acts for comes from the verified `dest`. A shop that the request supplies elsewhere, such as a `shop` query parameter, header, body field or cookie, is ignored or must equal `dest`.
6. The staff member's identity, when the app uses it, comes from the verified `sub`.

The deterministic implementation covers direct calls in one JavaScript or TypeScript file: `jsonwebtoken`'s `verify` and `jose`'s `jwtVerify` in a file that handles session tokens, when their literal options turn off the `exp` or `nbf` check, when they get no `audience` and the file never reads `aud`, or when they get no `issuer` and the file never reads `dest` or `iss`; and `decodeSessionToken` called with `checkAudience: false`. It doesn't follow helpers, options in variables, or claims checked in other files. Report those semantic cases too, and rule out its findings where another file checks the claim.

## What to look for

1. **Find where session tokens are accepted.** Search for `Authorization: Bearer` handling, `id_token`, `idToken`, `sessionToken`, `session_token`, `subject_token`, `urn:ietf:params:oauth:grant-type:token-exchange` and `/admin/oauth/access_token` requests, and for JWT libraries such as `jsonwebtoken`, `jose`, `jwt-decode`, Ruby `jwt`, PHP `firebase/php-jwt` and Python `PyJWT`.
2. **Recognize library validation.** Shopify app libraries verify the signature, `exp`, `nbf` and `aud` of a session token: `authenticate.admin(request)` in `@shopify/shopify-app-react-router` and `@shopify/shopify-app-remix`, `shopify.validateAuthenticatedSession()` in `@shopify/shopify-app-express`, `shopify.session.decodeSessionToken()` in `@shopify/shopify-api`, `ShopifyAPI::Auth::JwtPayload` in Ruby, and the session token helpers of Shopify's PHP library. Code that relies on them, and takes the shop and user from their result, is not a finding by itself. Report code that turns their checks off, such as `decodeSessionToken(token, {checkAudience: false})`, or that takes the shop from somewhere else (point 5).
3. **Check each hand-written verification against every claim above.** Read the options passed to the JWT library and what the library checks by default. For example, `jsonwebtoken`'s `verify` and `jose`'s `jwtVerify` check `exp` and `nbf` unless told not to, and check `aud` and `iss` only when given `audience` and `issuer`; Ruby's `JWT.decode` checks `aud` only when given `aud:` and `verify_aud: true`, and PHP's `firebase/php-jwt` doesn't check `aud` at all. Follow helpers and middleware to every place that reads the decoded payload, because a later explicit comparison counts.
4. **Find decoding without verification.** A token decoded with `jwt.decode`, `jwt-decode`, `JWT.decode(token, nil, false)`, base64 splitting or similar, whose claims are then trusted, has no signature check at all.
5. **Trace the shop and user.** Follow the shop and user from the verified token to every session lookup, offline token use, database query and token exchange request. Report a path where a request-supplied shop or user replaces or overrides the verified `dest` or `sub`.

## What to report

Report a finding only when you can show the token source, the claim that goes unchecked or the request value that overrides it, and the shop data or Admin API access that a token for another shop, another app or an expired token reaches.

```json
{
  "file": "server/middleware/verify-session-token.ts",
  "line": 18,
  "message": "Session token is verified without an audience, and the shop is read from the shop query parameter instead of dest",
  "evidence": [
    { "file": "server/middleware/verify-session-token.ts", "line": 18, "quote": "jwt.verify(token, process.env.SHOPIFY_API_SECRET, {algorithms: ['HS256']})" },
    { "file": "server/middleware/verify-session-token.ts", "line": 21, "quote": "const shop = req.query.shop" },
    { "file": "server/middleware/verify-session-token.ts", "line": 22, "quote": "const session = await sessionStorage.findSessionsByShop(shop)" }
  ],
  "confidence": "high",
  "reasoning": "A merchant who installs the app on their own shop gets a validly signed token, sends it with another shop's domain in the shop query parameter, and the middleware loads that shop's offline session."
}
```

Do not report:
- tokens validated by a Shopify app library, when the app takes the shop and user from the library's result;
- hand-written validation that checks every claim above;
- JWTs that aren't Shopify session tokens, such as the app's own tokens or another identity provider's;
- test code and fixtures.
