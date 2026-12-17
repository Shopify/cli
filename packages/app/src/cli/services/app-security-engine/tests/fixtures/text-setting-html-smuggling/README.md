# TEXT_SETTING_HTML_SMUGGLING fixtures

Two synthetic apps for the custom code settings that the `TEXT_SETTING_HTML_SMUGGLING` agent check reports. Each app has an admin settings page and a theme app extension with an app embed block.

- `flagged-app` saves a "Custom JavaScript" field to an app metafield. Its app embed block outputs the field in a `<script>` element on every storefront page. Any staff member who can open the app can change the field, and nothing records the change. The agent review reports two findings: the setting, on the line where the app embed block outputs it, and its write path, on the call that saves it.
- `fixed-app` offers structured settings instead: an accent color, a font, a layout and a headline. It validates them when it saves them, and its app embed block renders them escaped. The agent review reports nothing for this check.

To try the check, copy an app to a temporary directory, run `shopify app security check --path <directory>` there, and give the instructions it prints to your coding agent.
