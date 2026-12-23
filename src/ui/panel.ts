import type { DiagnoseSnapshot, DuplicateGroup } from '../diagnose'

const root = document.getElementById('app') as HTMLElement
let snapshot: DiagnoseSnapshot | null = null
let error: string | null = null
let notice: string | null = null

function escapeHtml(value: unknown): string {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function relayedDuplicateEntries(snapshot: DiagnoseSnapshot | null): Array<{ environment: string; repoId: string; hidden: boolean }> {
  if (!snapshot) return []
  const out: Array<{ environment: string; repoId: string; hidden: boolean }> = []
  for (const group of snapshot.duplicates.remoteReposByPath) {
    for (const entry of group.entries) {
      const hostId = typeof entry.hostId === 'string' ? entry.hostId : ''
      const repoId = typeof entry.id === 'string' ? entry.id : ''
      if (!hostId.startsWith('relayed-wsl:') || !repoId) continue
      out.push({ environment: hostId, repoId, hidden: entry.hidden === true })
    }
  }
  return out
}

function remoteRepoHtml(groups: DuplicateGroup[]): string {
  if (groups.length === 0) return '<p class="meta">none</p>'
  return `<ul>${groups
    .map((group) => {
      const entries = group.entries
        .map((entry) => {
          const hostId = typeof entry.hostId === 'string' ? entry.hostId : ''
          const hostName = typeof entry.hostName === 'string' ? entry.hostName : hostId
          const repoId = typeof entry.id === 'string' ? entry.id : ''
          const hidden = entry.hidden === true
          const action = hostId.startsWith('relayed-wsl:')
            ? ` <button data-action="${hidden ? 'unhide-repo' : 'hide-repo'}" data-environment="${escapeHtml(hostId)}" data-repo="${escapeHtml(repoId)}">${hidden ? 'Unhide' : 'Hide on this host'}</button>`
            : ''
          return `<code>${escapeHtml(hostId || '(no hostId)')}</code> · ${escapeHtml(hostName)} · ${escapeHtml(entry.name ?? '')} · ${escapeHtml(entry.path ?? '')}${hidden ? ' · hidden' : ''}${action}`
        })
        .join('<br>')
      return `<li><strong>${escapeHtml(group.key)}</strong> (${group.hostCount} hosts)<br>${entries}</li>`
    })
    .join('')}</ul>`
}

function groupHtml(groups: DuplicateGroup[]): string {
  if (groups.length === 0) return '<p class="meta">none</p>'
  return `<ul>${groups
    .slice(0, 60)
    .map((group) => {
      const entries = group.entries
        .map((entry) => {
          const host = entry.hostId ?? '(no hostId)'
          return `<code>${escapeHtml(host)}</code> · ${escapeHtml(entry.name ?? '')} · ${escapeHtml(entry.path ?? '')}${entry.branch ? ` · ${escapeHtml(entry.branch)}` : ''}${entry.hidden ? ' · hidden' : ''}`
        })
        .join('<br>')
      return `<li><strong>${escapeHtml(group.key)}</strong> (${group.hostCount} hosts)<br>${entries}</li>`
    })
    .join('')}</ul>`
}

function render(): void {
  const s = snapshot
  const summary = s
    ? `<p class="meta">platform ${escapeHtml(s.platform)} · projects ${s.summary.projectCount} · workspaces ${s.summary.workspaceCount} · hosts ${s.summary.hostCount} · envs ${s.summary.environmentCount} · remote hosts ${s.summary.remoteHostCount} · remote repos ${s.summary.remoteRepoCount} · remote worktrees ${s.summary.remoteWorktreeCount} · remote dup repos ${s.summary.crossHostRemoteRepoGroups} · remote dup worktrees ${s.summary.crossHostRemoteWorktreeGroups}</p>`
    : '<p class="meta">loading…</p>'
  const errors = s
    ? [s.projects, s.workspaces, s.hosts, s.environments]
        .filter((part) => !part.ok)
        .map((part) => `<div class="error">${escapeHtml(part.error ?? 'unknown error')}</div>`)
        .join('')
    : ''
  const relayed = relayedDuplicateEntries(s)
  const hideAll = relayed.filter((entry) => !entry.hidden).length
  const sections = s
    ? `<section><h2>Hosts (${s.hosts.entries.length})</h2><ul>${s.hosts.entries
        .map((host) => `<li>${escapeHtml(host.kind ?? '')} · <code>${escapeHtml(host.id)}</code> · ${escapeHtml(host.name)}${host.selector ? ` · ${escapeHtml(host.selector)}` : ''}${host.server ? ` · server ${escapeHtml(host.server)}` : ''}</li>`)
        .join('')}</ul></section>
      <section><h2>Environments (${s.environments.entries.length})</h2><ul>${s.environments.entries
        .map((env) => {
          const dep = env.orcadDeployment as Record<string, unknown> | undefined
          return `<li><code>${escapeHtml(env.id)}</code> · ${escapeHtml(env.name)}${dep && dep.kind ? ` · orcadDeployment.kind=${escapeHtml(dep.kind)}` : ''}${env.source ? ` · source=${escapeHtml(env.source)}` : ''}</li>`
        })
        .join('')}</ul></section>
      <section><h2>Duplicate projects by id (${s.duplicates.projectsById.length})</h2>${groupHtml(s.duplicates.projectsById)}</section>
      <section><h2>Duplicate projects by path (${s.duplicates.projectsByPath.length})</h2>${groupHtml(s.duplicates.projectsByPath)}</section>
      <section><h2>Duplicate workspaces by path (${s.duplicates.workspacesByPath.length})</h2>${groupHtml(s.duplicates.workspacesByPath)}</section>
      <section><h2>Duplicate workspaces by project (${s.duplicates.workspacesByProject.length})</h2>${groupHtml(s.duplicates.workspacesByProject)}</section>
      <section><h2>Remote hosts (${s.remote.length})</h2><ul>${s.remote
        .map((host) => {
          const errs = [host.repos, host.worktrees].filter((part) => !part.ok).map((part) => part.error ?? 'error')
          return `<li><code>${escapeHtml(host.kind)}</code> · ${escapeHtml(host.name)} · try <code>${escapeHtml(host.selector)}</code> · repos ${host.repos.ok ? host.repos.entries.length : 'error'} · worktrees ${host.worktrees.ok ? host.worktrees.entries.length : 'error'}${errs.length ? ` · <span class="error">${escapeHtml(errs.join('; '))}</span>` : ''}</li>`
        })
        .join('')}</ul></section>
      <section><h2>Duplicate remote repos by path (${s.duplicates.remoteReposByPath.length})</h2>${hideAll > 0 ? `<p><button data-action="hide-all-relayed">Hide all relayed copies (${hideAll})</button></p>` : ''}${remoteRepoHtml(s.duplicates.remoteReposByPath)}</section>
      <section><h2>Duplicate remote worktrees by path (${s.duplicates.remoteWorktreesByPath.length})</h2>${groupHtml(s.duplicates.remoteWorktreesByPath)}</section>
      <section><h2>Projects (${s.projects.entries.length})</h2><ul>${s.projects.entries
        .map((p) => `<li><code>${escapeHtml(p.hostId ?? '(none)')}</code> · ${escapeHtml(p.id)} · ${escapeHtml(p.name)}${p.hidden ? ' · hidden' : ''} · ${escapeHtml(p.path)}</li>`)
        .join('')}</ul></section>
      <section><h2>Workspaces (${s.workspaces.entries.length})</h2><ul>${s.workspaces.entries
        .map((w) => `<li><code>${escapeHtml(w.hostId ?? '(none)')}</code> · ${escapeHtml(w.name)} · ${escapeHtml(w.path)}${w.branch ? ` · ${escapeHtml(w.branch)}` : ''}${w.projectId ? ` · ${escapeHtml(w.projectId)}` : ''}</li>`)
        .join('')}</ul></section>
      <section><h2>Raw JSON</h2><pre id="raw">${escapeHtml(JSON.stringify(s, null, 2))}</pre></section>`
    : '<pre id="raw"></pre>'
  root.innerHTML = `<div class="head"><h1>Project Dedupe Diagnostics</h1><button data-action="refresh">Refresh</button><button data-action="copy">Copy JSON</button></div>${summary}${notice ? `<p class="meta">${escapeHtml(notice)}</p>` : ''}${error ? `<div class="error">${escapeHtml(error)}</div>` : ''}${errors}${sections}`
}

async function refresh(): Promise<void> {
  error = null
  notice = null
  render()
  try {
    snapshot = (await orca.plugin.request('diagnose.snapshot')) as unknown as DiagnoseSnapshot
  } catch (failure) {
    error = failure instanceof Error ? failure.message : String(failure)
  }
  render()
}

root.addEventListener('click', (event) => {
  const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-action]') : null
  if (!target) return
  if (target.dataset.action === 'refresh') {
    void refresh()
    return
  }
  if (target.dataset.action === 'hide-repo' || target.dataset.action === 'unhide-repo') {
    const environment = target.dataset.environment ?? ''
    const repoId = target.dataset.repo ?? ''
    const hidden = target.dataset.action === 'hide-repo'
    notice = null
    error = null
    orca.plugin
      .request('diagnose.setRepoHidden', { environment, repoId, hidden })
      .then(
        () => refresh(),
        (failure) => {
          error = `Repo hide failed: ${failure instanceof Error ? failure.message : String(failure)}`
          render()
        }
      )
    return
  }
  if (target.dataset.action === 'hide-all-relayed') {
    const entries = relayedDuplicateEntries(snapshot).filter((entry) => !entry.hidden)
    notice = null
    error = null
    void (async () => {
      try {
        for (const entry of entries) {
          await orca.plugin.request('diagnose.setRepoHidden', entry)
        }
        notice = `Hidden ${entries.length} relayed repo copies.`
        await refresh()
      } catch (failure) {
        error = `Bulk hide failed: ${failure instanceof Error ? failure.message : String(failure)}`
        render()
      }
    })()
    return
  }
  if (target.dataset.action === 'copy') {
    const text = JSON.stringify(snapshot, null, 2)
    copyText(text).then(
      () => {
        error = null
        notice = 'JSON copied.'
        render()
      },
      (failure) => {
        notice = null
        error = `Copy failed: ${failure instanceof Error ? failure.message : String(failure)}. Select the Raw JSON below and press ${navigator.platform.includes('Mac') ? 'Cmd' : 'Ctrl'}+C.`
        render()
      }
    )
  }
})

orca.plugin.on('diagnose.updated', (next) => {
  snapshot = next as unknown as DiagnoseSnapshot
  error = null
  render()
})

render()
void refresh()

function legacyCopy(text: string): void {
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.left = '-9999px'
  document.body.appendChild(area)
  area.focus()
  area.select()
  const ok = document.execCommand('copy')
  area.remove()
  if (!ok) throw new Error('clipboard unavailable')
}

function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text).catch(() => legacyCopy(text))
  }
  try {
    legacyCopy(text)
    return Promise.resolve()
  } catch (failure) {
    return Promise.reject(failure)
  }
}
