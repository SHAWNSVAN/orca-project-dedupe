import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { OrcaWorkerApi } from 'orca/worker'
import {
  analyzeDiagnostics,
  parseEnvironments,
  parseHosts,
  parseProjects,
  parseRemoteRepos,
  parseRemoteWorktrees,
  parseWorkspaces,
  type DiagnoseSnapshot,
  type HostEntry,
  type RemoteHostDiagnostics,
  type SourceResult
} from './diagnose'

const EXEC_TIMEOUT_MS = 15_000

function packagedCli(): string | null {
  const bundle = /^(.*?\.app)\//.exec(process.execPath)?.[1]
  const bin = join(dirname(process.execPath), 'resources', 'bin')
  const candidates =
    process.platform === 'win32'
      ? [join(bin, 'orca.exe')]
      : [...(bundle ? [join(bundle, 'Contents', 'Resources', 'bin', 'orca')] : []), join(bin, 'orca-ide'), join(bin, 'orca')]
  return candidates.find((path) => existsSync(path)) ?? null
}

const ORCA_CLI = process.env.ORCA_CLI_COMMAND || packagedCli() || (process.platform === 'linux' ? 'orca-ide' : 'orca')

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function run(file: string, args: readonly string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(file, args, { timeout: EXEC_TIMEOUT_MS, maxBuffer: 32 * 1024 * 1024, windowsHide: true }, (error, stdout, stderr) => {
      if (!error) return resolve(stdout)
      if (error.code === 'ENOENT') return reject(new Error(`${file} not found`))
      reject(new Error((stderr || error.message).trim().slice(0, 500)))
    })
  })
}

async function runCli(args: readonly string[]): Promise<unknown> {
  const output = JSON.parse(await run(ORCA_CLI, args)) as { ok?: boolean; result?: unknown; error?: { message?: string } & Obj }
  if (output.ok === false) throw new Error(output.error?.message || `${ORCA_CLI} ${args[0]} failed`)
  return output.result ?? output
}

type Obj = Record<string, unknown>

async function source<T>(
  call: () => Promise<unknown>,
  parse: (raw: unknown) => { entries: T[]; truncated?: boolean }
): Promise<SourceResult<T>> {
  try {
    const parsed = parse(await call())
    return { ok: true, entries: parsed.entries, ...(parsed.truncated !== undefined ? { truncated: parsed.truncated } : {}) }
  } catch (error) {
    return { ok: false, entries: [], error: message(error) }
  }
}

async function probeHost(host: HostEntry): Promise<RemoteHostDiagnostics> {
  const kind = host.kind ?? 'environment'
  const selectors = [...new Set([host.id, host.name].filter((value) => value.length > 0))]
  let lastError = 'probe failed'
  for (const selector of selectors) {
    const repos = await source(() => runCli(['repo', 'list', '--json', '--environment', selector]), parseRemoteRepos)
    const worktrees = await source(
      () => runCli(['worktree', 'list', '--limit', '10000', '--json', '--environment', selector]),
      parseRemoteWorktrees
    )
    if (repos.ok || worktrees.ok) {
      return { id: host.id, name: host.name, kind, selector, repos, worktrees }
    }
    lastError = repos.error ?? worktrees.error ?? lastError
  }
  const error = `probe failed for ${host.name}: ${lastError}`
  return {
    id: host.id,
    name: host.name,
    kind,
    selector: host.id,
    repos: { ok: false, entries: [], error },
    worktrees: { ok: false, entries: [], error }
  }
}

async function takeSnapshot(orca: OrcaWorkerApi): Promise<DiagnoseSnapshot> {
  const [projects, workspaces, hosts, environments] = await Promise.all([
    source(() => orca.host.call('project.list', {}), parseProjects),
    source(() => orca.host.call('workspace.list', { includeStatus: false }), parseWorkspaces),
    source(() => runCli(['host', 'list', '--include-wsl', '--json']), parseHosts),
    source(() => runCli(['environment', 'list', '--json']), parseEnvironments)
  ])
  const remote = hosts.ok
    ? await Promise.all(
        hosts.entries
          .filter((host) => host.kind === 'environment' || host.kind === 'wsl')
          .map((host) => probeHost(host))
      )
    : []
  const snapshot = analyzeDiagnostics({
    at: Date.now(),
    platform: process.platform,
    projects,
    workspaces,
    hosts,
    environments,
    remote
  })
  // Orca validates panel answers as strict JSON; drop any optional undefined fields.
  return JSON.parse(JSON.stringify(snapshot)) as DiagnoseSnapshot
}

function repoHiddenArgs(params: unknown): { environment: string; repoId: string; hidden: boolean } {
  const value = params && typeof params === 'object' ? (params as Record<string, unknown>) : {}
  const environment = typeof value.environment === 'string' ? value.environment : ''
  const repoId = typeof value.repoId === 'string' ? value.repoId : ''
  if (!environment || !/^[A-Za-z0-9_%:.\-]+$/.test(environment)) throw new Error('Invalid environment selector')
  if (!repoId || !/^[A-Za-z0-9_\-]+$/.test(repoId)) throw new Error('Invalid repo id')
  return { environment, repoId, hidden: value.hidden !== false }
}

export default function activate(orca: OrcaWorkerApi): void {
  orca.panels.handle('diagnose.snapshot', () => takeSnapshot(orca))
  orca.panels.handle('diagnose.setRepoHidden', async (params) => {
    const { environment, repoId, hidden } = repoHiddenArgs(params)
    const result = await runCli([
      'repo',
      hidden ? 'hide' : 'unhide',
      '--repo',
      `id:${repoId}`,
      '--environment',
      environment,
      '--json'
    ])
    orca.log(`repo ${hidden ? 'hide' : 'unhide'} ${repoId} on ${environment}`)
    return { ok: true, environment, repoId, hidden, result: result as Record<string, unknown> }
  })
  orca.commands.register('project-dedupe.refresh', async () => {
    const snapshot = await takeSnapshot(orca)
    orca.panels.post('diagnose.updated', snapshot as never)
    return `projects ${snapshot.summary.projectCount}, workspaces ${snapshot.summary.workspaceCount}, cross-host duplicates ${snapshot.summary.crossHostProjectGroups}/${snapshot.summary.crossHostWorkspaceGroups}`
  })
  orca.log(`project-dedupe diagnostic ready (${ORCA_CLI})`)
}

export function deactivate(): void {}
