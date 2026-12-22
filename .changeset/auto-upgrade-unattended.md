---
'@shopify/cli-kit': patch
'@shopify/cli': patch
---

Auto-upgrade, update notices and notifications, except blocking ones, are skipped without an interactive terminal, and in CI systems that don't set `CI`, such as Jenkins and Azure Pipelines
