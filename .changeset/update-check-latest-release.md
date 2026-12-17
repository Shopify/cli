---
'@shopify/cli-kit': patch
'@shopify/cli': patch
---

The update check reads only the latest release's metadata, a few kilobytes instead of several megabytes, when the latest release is the one to upgrade to
