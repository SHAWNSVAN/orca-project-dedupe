export type SourceResult<T> = {
  ok: boolean
  entries: T[]
  truncated?: boolean
  error?: string
}

export interface ProjectEntry {
  id: string
  name: string
  kind?: string
  hostId: string | null
  path: string
  hidden?: boolean
}

export interface WorkspaceEntry {
  id: string
  kind?: string
  name: string
  project?: string | null
  projectId?: string | null
  path: string
  branch?: string | null
  hostId: string | null
}

export interface HostEntry {
  kind?: string
  id: string
  name: string
  platform?: string
  selector?: string
  server?: string
  state?: string
}

export interface EnvironmentEntry {
  id: string
  name: string
  source?: string
  orcadDeployment?: unknown
}

export interface RemoteRepoEntry {
  id: string
  name: string
  path: string
  kind?: string
  hidden?: boolean
}

export interface RemoteWorktreeEntry {
  id: string
  name: string
  path: string
  repoId: string | null
  branch: string | null
  projectId: string | null
}

export interface RemoteHostDiagnostics {
  id: string
  name: string
  kind: string
  selector: string
  repos: SourceResult<RemoteRepoEntry>
  worktrees: SourceResult<RemoteWorktreeEntry>
}

export interface DuplicateGroup {
  key: string
  hostCount: number
  entries: Array<Record<string, unknown>>
}

export interface DiagnoseSnapshot {
  at: number
  platform: string
  projects: SourceResult<ProjectEntry>
  workspaces: SourceResult<WorkspaceEntry>
  hosts: SourceResult<HostEntry>
  environments: SourceResult<EnvironmentEntry>
  remote: RemoteHostDiagnostics[]
  duplicates: {
    projectsById: DuplicateGroup[]
    projectsByPath: DuplicateGroup[]
    workspacesByPath: DuplicateGroup[]
    workspacesByProject: DuplicateGroup[]
    remoteReposByPath: DuplicateGroup[]
    remoteWorktreesByPath: DuplicateGroup[]
  }
  summary: {
    projectCount: number
    workspaceCount: number
    hostCount: number
    environmentCount: number
    remoteHostCount: number
    remoteRepoCount: number
    remoteWorktreeCount: number
    crossHostProjectGroups: number
    crossHostWorkspaceGroups: number
    crossHostRemoteRepoGroups: number
    crossHostRemoteWorktreeGroups: number
  }
}

type Obj = Record<string, unknown>

function obj(value: unknown): Obj | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Obj) : null
}

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value ? value : fallback
}

function bool(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined
}

function listOf(raw: unknown, key: string): unknown[] {
  if (Array.isArray(raw)) return raw
  const o = obj(raw)
  return o && Array.isArray(o[key]) ? (o[key] as unknown[]) : []
}

function truncatedOf(raw: unknown): boolean {
  const o = obj(raw)
  return o?.truncated === true
}

export function parseProjects(raw: unknown): { entries: ProjectEntry[]; truncated: boolean } {
  const entries: ProjectEntry[] = []
  for (const item of listOf(raw, 'projects')) {
    const o = obj(item)
    if (!o) continue
    const id = str(o.id)
    if (!id) continue
    const hidden = bool(o.hidden)
    const kind = str(o.kind)
    entries.push({
      id,
      name: str(o.name, id),
      ...(kind ? { kind } : {}),
      hostId: typeof o.hostId === 'string' ? o.hostId : null,
      path: str(o.path),
      ...(hidden !== undefined ? { hidden } : {})
    })
  }
  return { entries, truncated: truncatedOf(raw) }
}

export function parseWorkspaces(raw: unknown): { entries: WorkspaceEntry[]; truncated: boolean } {
  const entries: WorkspaceEntry[] = []
  for (const item of listOf(raw, 'workspaces')) {
    const o = obj(item)
    if (!o) continue
    const id = str(o.id)
    if (!id) continue
    const kind = str(o.kind)
    entries.push({
      id,
      ...(kind ? { kind } : {}),
      name: str(o.name, id),
      project: typeof o.project === 'string' ? o.project : null,
      projectId: typeof o.projectId === 'string' ? o.projectId : null,
      path: str(o.path),
      branch: typeof o.branch === 'string' ? o.branch : null,
      hostId: typeof o.hostId === 'string' ? o.hostId : null
    })
  }
  return { entries, truncated: truncatedOf(raw) }
}

export function parseHosts(raw: unknown): { entries: HostEntry[] } {
  const entries: HostEntry[] = []
  for (const item of listOf(raw, 'hosts')) {
    const o = obj(item)
    if (!o) continue
    const id = str(o.id)
    if (!id) continue
    const kind = str(o.kind)
    const platform = str(o.platform)
    const selector = str(o.selector)
    const server = str(o.server)
    const state = str(o.state)
    entries.push({
      ...(kind ? { kind } : {}),
      id,
      name: str(o.name, id),
      ...(platform ? { platform } : {}),
      ...(selector ? { selector } : {}),
      ...(server ? { server } : {}),
      ...(state ? { state } : {})
    })
  }
  return { entries }
}

export function parseRemoteRepos(raw: unknown): { entries: RemoteRepoEntry[]; truncated: boolean } {
  const entries: RemoteRepoEntry[] = []
  for (const item of listOf(raw, 'repos')) {
    const o = obj(item)
    if (!o) continue
    const id = str(o.id)
    if (!id) continue
    const kind = str(o.kind)
    const hidden = bool(o.hidden) ?? (o.hiddenAt !== undefined && o.hiddenAt !== null ? true : undefined)
    entries.push({
      id,
      name: str(o.displayName, str(o.name, id)),
      path: str(o.path),
      ...(kind ? { kind } : {}),
      ...(hidden !== undefined ? { hidden } : {})
    })
  }
  return { entries, truncated: truncatedOf(raw) }
}

export function parseRemoteWorktrees(raw: unknown): { entries: RemoteWorktreeEntry[]; truncated: boolean } {
  const entries: RemoteWorktreeEntry[] = []
  for (const item of listOf(raw, 'worktrees')) {
    const o = obj(item)
    if (!o) continue
    const id = str(o.id)
    if (!id) continue
    entries.push({
      id,
      name: str(o.displayName, str(o.name, id)),
      path: str(o.path),
      repoId: typeof o.repoId === 'string' ? o.repoId : null,
      branch: typeof o.branch === 'string' ? o.branch : null,
      projectId: typeof o.projectId === 'string' ? o.projectId : null
    })
  }
  return { entries, truncated: truncatedOf(raw) }
}

export function parseEnvironments(raw: unknown): { entries: EnvironmentEntry[] } {
  const entries: EnvironmentEntry[] = []
  for (const item of listOf(raw, 'environments')) {
    const o = obj(item)
    if (!o) continue
    const id = str(o.id)
    if (!id) continue
    const source = str(o.source)
    entries.push({
      id,
      name: str(o.name, id),
      ...(source ? { source } : {}),
      ...(o.orcadDeployment !== undefined ? { orcadDeployment: o.orcadDeployment } : {})
    })
  }
  return { entries }
}

function normalizePath(path: string): string {
  const slashed = path.replace(/\\/g, '/').replace(/\/+$/, '')
  return slashed || path
}

function groupDuplicates<T>(
  entries: readonly T[],
  keyOf: (entry: T) => string | null,
  map: (entry: T) => Record<string, unknown>
): DuplicateGroup[] {
  const groups = new Map<string, T[]>()
  for (const entry of entries) {
    const key = keyOf(entry)
    if (!key) continue
    const bucket = groups.get(key)
    if (bucket) bucket.push(entry)
    else groups.set(key, [entry])
  }
  const out: DuplicateGroup[] = []
  for (const [key, bucket] of groups) {
    if (bucket.length < 2) continue
    const hostIds = new Set(bucket.map((entry) => (entry as { hostId?: string | null }).hostId ?? ''))
    out.push({ key, hostCount: hostIds.size, entries: bucket.map(map) })
  }
  return out.sort((a, b) => a.key.localeCompare(b.key))
}

export function analyzeDiagnostics(input: {
  at: number
  platform: string
  projects: SourceResult<ProjectEntry>
  workspaces: SourceResult<WorkspaceEntry>
  hosts: SourceResult<HostEntry>
  environments: SourceResult<EnvironmentEntry>
  remote?: RemoteHostDiagnostics[]
}): DiagnoseSnapshot {
  const projectMap = (p: ProjectEntry): Record<string, unknown> => ({
    id: p.id,
    name: p.name,
    ...(p.kind !== undefined ? { kind: p.kind } : {}),
    hostId: p.hostId,
    path: p.path,
    ...(p.hidden !== undefined ? { hidden: p.hidden } : {})
  })
  const workspaceMap = (w: WorkspaceEntry): Record<string, unknown> => ({
    id: w.id,
    name: w.name,
    ...(w.kind !== undefined ? { kind: w.kind } : {}),
    projectId: w.projectId ?? null,
    hostId: w.hostId,
    path: w.path,
    branch: w.branch ?? null
  })
  const projectsById = groupDuplicates(input.projects.entries, (p) => (p.id ? `id:${p.id}` : null), projectMap)
  const projectsByPath = groupDuplicates(
    input.projects.entries,
    (p) => (p.path ? `path:${normalizePath(p.path)}` : null),
    projectMap
  )
  const workspacesByPath = groupDuplicates(
    input.workspaces.entries,
    (w) => (w.path ? `path:${normalizePath(w.path)}` : null),
    workspaceMap
  )
  const workspacesByProject = groupDuplicates(
    input.workspaces.entries,
    (w) => {
      const project = w.projectId || w.project || ''
      return project ? `project:${project}` : null
    },
    workspaceMap
  )
  const remote = input.remote ?? []
  const remoteRepoRows = remote.flatMap((host) =>
    host.repos.ok
      ? host.repos.entries.map((entry) => ({ ...entry, hostId: host.id, hostName: host.name }))
      : []
  )
  const remoteWorktreeRows = remote.flatMap((host) =>
    host.worktrees.ok
      ? host.worktrees.entries.map((entry) => ({ ...entry, hostId: host.id, hostName: host.name }))
      : []
  )
  const remoteReposByPath = groupDuplicates(
    remoteRepoRows,
    (repo) => (repo.path ? `path:${normalizePath(repo.path)}` : null),
    (repo) => ({
      hostId: repo.hostId,
      hostName: repo.hostName,
      id: repo.id,
      name: repo.name,
      path: repo.path,
      ...(repo.hidden !== undefined ? { hidden: repo.hidden } : {})
    })
  )
  const remoteWorktreesByPath = groupDuplicates(
    remoteWorktreeRows,
    (worktree) => (worktree.path ? `path:${normalizePath(worktree.path)}` : null),
    (worktree) => ({
      hostId: worktree.hostId,
      hostName: worktree.hostName,
      id: worktree.id,
      name: worktree.name,
      path: worktree.path,
      repoId: worktree.repoId,
      branch: worktree.branch
    })
  )
  const crossHostKeys = (groups: DuplicateGroup[]) =>
    new Set(groups.filter((group) => group.hostCount > 1).map((group) => group.key)).size
  const crossHostProjects = new Set(
    [...projectsById, ...projectsByPath].filter((group) => group.hostCount > 1).map((group) => group.key)
  ).size
  const crossHostWorkspaces = new Set(
    [...workspacesByPath, ...workspacesByProject].filter((group) => group.hostCount > 1).map((group) => group.key)
  ).size
  return {
    at: input.at,
    platform: input.platform,
    projects: input.projects,
    workspaces: input.workspaces,
    hosts: input.hosts,
    environments: input.environments,
    remote,
    duplicates: {
      projectsById,
      projectsByPath,
      workspacesByPath,
      workspacesByProject,
      remoteReposByPath,
      remoteWorktreesByPath
    },
    summary: {
      projectCount: input.projects.entries.length,
      workspaceCount: input.workspaces.entries.length,
      hostCount: input.hosts.entries.length,
      environmentCount: input.environments.entries.length,
      remoteHostCount: remote.length,
      remoteRepoCount: remoteRepoRows.length,
      remoteWorktreeCount: remoteWorktreeRows.length,
      crossHostProjectGroups: crossHostProjects,
      crossHostWorkspaceGroups: crossHostWorkspaces,
      crossHostRemoteRepoGroups: remoteReposByPath.filter((group) => group.hostCount > 1).length,
      crossHostRemoteWorktreeGroups: remoteWorktreesByPath.filter((group) => group.hostCount > 1).length
    }
  }
}
