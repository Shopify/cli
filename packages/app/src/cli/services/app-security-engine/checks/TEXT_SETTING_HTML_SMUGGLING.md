---
id: TEXT_SETTING_HTML_SMUGGLING
version: 4
severity: high
---

Find settings that put HTML or JavaScript on a page in either of two ways:

- **Unsafe rendering.** The app renders merchant-configurable text settings
  as HTML without sanitisation, allowing HTML to be smuggled past custom-JS
  detection.
- **Custom code settings.** A setting stores JavaScript or HTML that a user
  writes, and the app serves it to storefronts by design. Also find the write
  paths of those settings that let someone other than the store owner change
  them, or that don't record who changed them.

Many apps have settings fields where merchants can enter custom text —
header text, banner content, widget titles, custom CSS, "additional
HTML" fields. If the app renders these settings as raw HTML server-side
or in Liquid, the merchant can inject arbitrary HTML including script
tags, iframes, or event handlers.

When an app stores code from a user and serves it to a storefront, the app
becomes the delivery path for that code. Anyone who can change the setting
can run their own script for every buyer on the store: an attacker with a
compromised merchant or staff account, a support or internal tool, or an
unauthenticated endpoint. For a custom code setting, the principal is
whoever can change the setting, the untrusted source is the stored code, the
sink is the storefront page, and the affected authority is script execution
for every buyer who visits the store. Escaping at the output doesn't fix it,
because the setting exists to run as code.

This is distinct from `UNSAFE_INNERHTML` (which targets JavaScript
DOM writes). HTML smuggling via text settings bypasses custom-JS detection
because the HTML is rendered server-side or in Liquid, not via
`innerHTML` in JavaScript. A scanner looking for `innerHTML` will miss it.

## What to look for

### Unsafe rendering

1. **Find text/settings fields that accept arbitrary input.** Search for:
   - Rails: settings models, `ShopSetting`, `AppConfig`, preference columns
     that store text/HTML
   - Remix: settings mutations that store text in metafields or app data
   - Liquid: theme settings schema with text fields (`"type": "text"`,
     `"type": "richtext"`)
   - Any field named `header_html`, `custom_html`, `banner_text`,
     `additional_script`, `tracking_code`

2. **Trace where the setting value is rendered.** For each setting:
   - Rails: `render html: setting.value`, `render(inline: setting.value)`,
     `<%= raw setting.value %>`, `setting.value.html_safe`
   - Liquid: `{{ setting.value }}` in HTML or executable contexts without context-appropriate escaping or structured rendering
   - CSS: a CSS setting output raw inside a `<style>` element when nothing
     removes or blocks `</style>` or `<`. The value can close the element
     and start a `<script>` element.
   - JavaScript: if the setting value flows into `innerHTML` — this
     overlaps with `UNSAFE_INNERHTML` but the entry point is a settings
     field, not a URL param
   - React: `dangerouslySetInnerHTML` where the HTML comes from a
     settings/metafield value
   - Generated JavaScript/service workers, email or PDF rendering, operator/admin
     UIs, and previews that later treat the stored field as executable content
   - App Proxy HTML/Liquid/JavaScript responses or script/iframe URL builders fed
     by the same persisted setting

3. **Check whether the setting is merchant-configurable.** The key
   question is: can the merchant (or an attacker who compromised the
   merchant account), or another app installed on the shop, control this value?
   - If the value is set by the app developer in code and stored only where
     other writers can't reach it — not user-controlled
   - If the value is set by the merchant through a settings UI — user-controlled
   - If the value is stored in a metafield that the merchant can edit — user-controlled
   - If the value comes from a product/customer metafield — user-controlled
   - If the value is stored in a metafield or metaobject outside the app-owned
     namespace (`$app`, `$app:<sub-namespace>`, `app--…`, or
     `app.metafields`; in Liquid, for example
     `product.metafields["$app:custom"]`) —
     user-controlled. The merchant and any other installed app with write
     access to that resource can overwrite it, and a compromised app is a
     lower-trust writer. HTML or script stored there is not trusted author
     content, even if this app is the usual writer.

4. **Check for sanitisation.** Is the setting value sanitised before
   rendering?
   - `sanitize_html(setting.value)` or equivalent
   - Content type set to `text/plain` instead of `text/html`
   - Context-appropriate Liquid filters such as `escape`, `json`, or `metafield_tag`
   - Allowlist of permitted HTML tags

5. **Look for richtext settings.** Theme extension settings with
   `"type": "richtext"` are designed to accept HTML. Report one that the app
   renders without sanitisation in a context where script execution is
   possible only when a lower-trust writer can set its value, as the theme
   editor item under "Do not report these as custom code settings" says.

6. **Trace every persisted field to every renderer.** A settings write that looks
   harmless in one route can become executable later in a preview, email, PDF,
   service worker, or operator/admin UI. Do not stop at the first renderer.

### Custom code settings

7. **Find settings that store code.** A setting is a value that a user of the
   app, such as the merchant, their staff or the app's support staff, can
   change after install, and that the app stores: a database column, a
   metafield or metaobject field, a form field, or a settings object. Look
   for:
   - names such as `customJs`, `custom_js`, `customScript`,
     `custom_script`, `headHtml`, `head_html`, `customHtml`,
     `custom_html`, `footerHtml`, `trackingCode` and `additionalScripts`
   - code editor fields in the app's admin UI: a textarea labelled "Custom
     JavaScript", "Custom HTML" or "Head code", or an editor component such
     as CodeMirror, Monaco or Ace that is bound to a setting
   - settings imported from a file or an API that the app stores unchanged
     and outputs as markup or script

8. **Trace each setting to a storefront.** Follow the stored value to every
   place where it leaves the app for a storefront:
   - Liquid in a theme app extension that outputs the value, such as
     `{{ app.metafields.settings.custom_js }}` or
     `{{ shop.metafields["$app"].head_html }}`, in an app block or an app
     embed block
   - an app proxy response that returns the value as HTML, Liquid or
     JavaScript
   - a script endpoint that storefronts load, such as `/widget.js` or
     `/embed/:shop.js`, that inlines or concatenates the value
   - a Storefront API value, such as a metafield with
     `access.storefront = "public_read"`, that storefront JavaScript inserts
     as HTML or runs (`innerHTML`, `insertAdjacentHTML`, `document.write`,
     `eval`, `new Function`, or a created `<script>` element)
   - a ScriptTag, web pixel or other storefront script that the app builds
     from the value

   A path counts when the storefront parses or runs the value as HTML or
   JavaScript. A value that the storefront only shows as text, after
   escaping, is not a path for a custom code setting.

9. **Report each custom code setting once.** Report one finding for each
   setting that reaches a storefront. This finding replaces the unsafe
   rendering finding of steps 1 to 6 for the same output: don't report that
   output again under steps 1 to 6. Report it also when another check, such
   as `LIQUID_UNSAFE_RENDER`, reports the same output. Use the line where the
   value reaches the storefront as the finding's `file` and `line`, and cite
   where the value is saved as evidence. When the value reaches storefronts
   in more than one place, use one of them and cite the others as evidence.

10. **Check who can change each custom code setting.** Read every write path
    of the setting: the admin route or action that saves it, API endpoints,
    webhooks, background jobs, imports, and support or internal tools. Report
    a write path as its own finding when any of these is true, and name each
    one in the finding. Use the call that saves the value on that write path
    as the finding's `file` and `line`, such as the `metafieldsSet` mutation
    call or the database `upsert`, so that a suppression of the finding stays
    on that line.
    - **The write runs with only an offline access token.** No online session
      or verified session token identifies the user who made the change. This
      includes `unauthenticated.admin(shop)`, a stored offline session,
      background jobs, webhooks, app proxy requests, internal tools and
      unauthenticated endpoints. A request that `authenticate.admin(request)`
      handles in an embedded app doesn't meet this condition, also when the
      app uses offline sessions: it verifies the session token, and the
      token's `sub` claim identifies the user.
    - **No check limits the write to the store owner.** The code doesn't
      confirm that the user is the store owner before it saves.
      `authenticate.admin(request)` alone doesn't confirm it: it proves that
      the caller is a staff member who can open the app, not that the caller
      owns the store. So a write can pass the first condition and still meet
      this one. These checks confirm the owner:
      - `session.onlineAccessInfo.associated_user.account_owner`. Only an
        online session has it, so the app must use online access tokens,
        such as `useOnlineTokens: true` in `shopifyApp`.
      - With offline sessions, the `isShopOwner` field of the GraphQL Admin
        API's `StaffMember` for the user in the session token's `sub` claim.
    - **No audit record of the change.** Nothing durable, such as a database
      table or an audit log service, records who changed the setting, when,
      and the old and new values. Console output, such as `console.log`,
      doesn't count.

## What to report

For each setting rendered as HTML without sanitisation:

```json
{
  "file": "app/controllers/settings_controller.rb",
  "line": 20,
  "message": "Merchant-configurable header_text setting rendered as raw HTML",
  "snippet": "render html: shop_setting.header_text",
  "evidence": [
    {
      "file": "app/controllers/settings_controller.rb",
      "line": 20,
      "quote": "render html: shop_setting.header_text"
    },
    {
      "file": "app/models/shop_setting.rb",
      "line": 5,
      "quote": "field :header_text, :text (merchant-configurable)"
    }
  ],
  "confidence": "high",
  "reasoning": "The header_text setting is merchant-configurable and rendered as raw HTML without sanitisation. A merchant (or attacker who compromised the merchant account) can inject arbitrary HTML including script tags."
}
```

For each custom code setting that reaches a storefront:

```json
{
  "file": "extensions/storefront-widget/blocks/custom-code.liquid",
  "line": 2,
  "message": "Custom JavaScript setting saved to an app metafield and served to every storefront page",
  "snippet": "{{ app.metafields.settings.custom_js }}",
  "evidence": [
    {
      "file": "extensions/storefront-widget/blocks/custom-code.liquid",
      "line": 2,
      "quote": "{{ app.metafields.settings.custom_js }}"
    },
    {
      "file": "app/routes/app.settings.tsx",
      "line": 31,
      "quote": "{namespace: 'settings', key: 'custom_js', value: String(formData.get('customJs'))}"
    }
  ],
  "confidence": "high",
  "reasoning": "The settings page stores a script that a user writes, and the app embed block outputs it inside a <script> element on every storefront page. Anyone who can change the setting runs their own script for every buyer on the store."
}
```

For each write path that meets a condition of step 10, report a finding on
the call that saves the value, with evidence for the write and for the
storefront path, and name each missing control in the message, for example
"Custom JavaScript setting can be changed by any staff member, and no audit
record keeps the change".

Do not report:

- Settings rendered as `text/plain` (no HTML parsing)
- Settings that are developer-configured constants (not merchant-editable)
- Settings with explicit HTML sanitisation (`sanitize_html`, an allowlist of
  permitted tags). Report them only when the sanitiser allows `script`
  elements, event handler attributes such as `onerror`, or `javascript:` URLs.
- Liquid output with context-appropriate escaping/serialization for its destination
- `{% raw %}` blocks that contain no dynamic output
- Test files and fixtures

Do not report these as custom code settings. Steps 1 to 6 still decide
whether their output is unsafe rendering.

- A custom CSS setting alone. Steps 1 to 6 still report it when the app
  outputs it raw in a `<style>` element and nothing removes or blocks
  `</style>` or `<`.
- A field that stores structured configuration, such as JSON with colors,
  fonts, layouts or labels, that the code parses and renders escaped.
- A code editor that only the app's developers use at build time and that
  never reaches a store, such as a template in the repository or a seed
  script.
- A setting that never reaches a storefront, such as one that only the app's
  own admin pages render.
- Block and section settings that the merchant changes in the theme editor,
  which Shopify stores in the theme and not in the app. Steps 1 to 6 report
  such a setting only when a lower-trust writer can set its value, such as a
  value that the block reads from a metafield outside the app-owned
  namespace (step 3), or when the block renders a `text` setting raw. Don't
  report an `html`, `liquid` or `richtext` setting that only the theme editor
  sets: themes give theme editor users settings of these types to add their
  own markup and code.
