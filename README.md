# Project Dedupe Diagnostics

Read-only Orca plugin that exports project/workspace/host data to help diagnose duplicate entries in Orca's Projects sidebar.

## What it collects

- `orca.host.call('project.list')` — projects across every host Orca reaches (`id`, `name`, `hostId`, `path`, `hidden`)
- `orca.host.call('workspace.list')` — workspaces across every host (`id`, `name`, `projectId`, `hostId`, `path`, `branch`)
- `orca host list --include-wsl --json` and `orca environment list --json`

The **Project Dedupe Diagnostics** sidebar panel shows duplicate groups by project id/path and workspace path/project, raw lists, and a **Copy JSON** button for sending the snapshot back.

## Load

Dev-load this folder in Orca's plugin settings (or `orca plugin dev load <path>`), then open the **Project Dedupe Diagnostics** panel.


## Duplicate actions

On the **Duplicate remote repos by path** section, entries on a relayed WSL host (`relayed-wsl:...`) get a **Hide on this host** button (calls `orca repo hide --repo id:<id> --environment <selector> --json`). Hidden entries get **Unhide**. Use the single entry first as a trial to confirm whether the paired machine is affected; **Hide all relayed copies** batches the same operation. These actions change Orca's view state only; terminals, agents and scripts keep running.
