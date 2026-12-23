# Project Dedupe Diagnostics

Read-only Orca plugin that exports project/workspace/host data to help diagnose duplicate entries in Orca's Projects sidebar.

## What it collects

- `orca.host.call('project.list')` — projects across every host Orca reaches (`id`, `name`, `hostId`, `path`, `hidden`)
- `orca.host.call('workspace.list')` — workspaces across every host (`id`, `name`, `projectId`, `hostId`, `path`, `branch`)
- `orca host list --include-wsl --json` and `orca environment list --json`

The **Project Dedupe Diagnostics** sidebar panel shows duplicate groups by project id/path and workspace path/project, raw lists, and a **Copy JSON** button for sending the snapshot back.

## Load

Dev-load this folder in Orca's plugin settings (or `orca plugin dev load <path>`), then open the **Project Dedupe Diagnostics** panel.
