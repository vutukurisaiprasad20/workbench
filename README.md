# ACMEI Workbench 8872 — Raven overlay

The current local 8872 Raven source, separated from the 8893 pilot. Included files are exact copies of the running-build source folder, not from Workbench Next.

## Local operation

This is the Raven overlay, not a standalone or deployable mirror. Use the approved Workbench handoff locally for the underlying app, matching package manifest, private workspace data, and optional voice runtime. The server is loopback-only and normally uses port 8872. From the approved Workbench workspace, the existing local launcher points at Raven-8872/server.py. Preserve the established app workspace and restore flow. Never place API keys in files or Git.

Includes the native Raven assistant, task and proposal support, technical pages, usage metering, what-if review, and speech integration. Provider activation is local configuration. No 8893 engineering-library data or review UI was merged.

Company seed records embedded in the base app, financial/reporting inputs, proposals, references, backup archives, models, runtimes, and credentials are deliberately not copied to this repository snapshot. This repo is not a replacement for the full private backup.
