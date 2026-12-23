import { assert, test } from 'orca/testing'
import { analyzeDiagnostics, parseProjects, parseWorkspaces, parseHosts, parseEnvironments, parseRemoteRepos, parseRemoteWorktrees } from './diagnose'

const projects = parseProjects({
  projects: [
    { id: 'github:a/b', name: 'repo', kind: 'git', hostId: 'runtime:wsl-direct', path: '/home/u/repo' },
    { id: 'github:a/b', name: 'repo', kind: 'git', hostId: 'runtime:relayed-wsl', path: '/home/u/repo' },
    { id: 'github:c/d', name: 'other', kind: 'git', hostId: 'runtime:pc', path: 'C:/work/other' }
  ],
  truncated: false
})

const workspaces = parseWorkspaces({
  workspaces: [
    { id: 'a::w1', kind: 'worktree', name: 'fix', projectId: 'github:a/b', path: '/home/u/repo-worktrees/fix', branch: 'fix', hostId: 'runtime:wsl-direct' },
    { id: 'b::w1', kind: 'worktree', name: 'fix', projectId: 'github:a/b', path: '/home/u/repo-worktrees/fix', branch: 'fix', hostId: 'runtime:relayed-wsl' },
    { id: 'c::w2', kind: 'worktree', name: 'main', projectId: 'github:a/b', path: 'C:/work/repo', branch: 'main', hostId: 'runtime:pc' }
  ],
  truncated: false
})

const hosts = parseHosts({ hosts: [{ kind: 'environment', id: 'wsl-direct', name: 'WSL' }, { kind: 'wsl', id: 'relayed', name: 'Ubuntu on PC' }] })
const environments = parseEnvironments({ environments: [{ id: 'wsl:ubuntu', name: 'Ubuntu (WSL)', orcadDeployment: { kind: 'wsl' } }] })

test('parsers keep hostId and protocol fields', () => {
  assert.equal(projects.entries.length, 3)
  assert.equal(projects.entries[0].hostId, 'runtime:wsl-direct')
  assert.equal(workspaces.entries[0].projectId, 'github:a/b')
  assert.equal(hosts.entries[1].name, 'Ubuntu on PC')
  assert.equal((environments.entries[0].orcadDeployment as { kind: string }).kind, 'wsl')
})

test('analyzeDiagnostics finds cross-host duplicate projects and workspaces', () => {
  const snapshot = analyzeDiagnostics({
    at: 1,
    platform: 'darwin',
    projects: { ok: true, ...projects },
    workspaces: { ok: true, ...workspaces },
    hosts: { ok: true, entries: hosts.entries },
    environments: { ok: true, entries: environments.entries }
  })
  assert.equal(snapshot.duplicates.projectsById.length, 1)
  assert.equal(snapshot.duplicates.projectsById[0].hostCount, 2)
  assert.equal(snapshot.duplicates.projectsByPath.length, 1)
  assert.equal(snapshot.duplicates.workspacesByPath.length, 1)
  assert.equal(snapshot.duplicates.workspacesByPath[0].hostCount, 2)
  assert.equal(snapshot.summary.crossHostProjectGroups, 2)
  assert.equal(snapshot.summary.crossHostWorkspaceGroups, 2)
})

test('no duplicate groups when every project and workspace is on one host', () => {
  const single = parseProjects({
    projects: [
      { id: 'github:a/b', name: 'repo', hostId: 'runtime:wsl-direct', path: '/home/u/repo' },
      { id: 'github:c/d', name: 'other', hostId: 'runtime:pc', path: 'C:/work/other' }
    ]
  })
  const singleWs = parseWorkspaces({
    workspaces: [
      { id: 'a', name: 'fix', projectId: 'github:a/b', path: '/home/u/repo-wt', hostId: 'runtime:wsl-direct' },
      { id: 'b', name: 'fix', projectId: 'github:c/d', path: 'C:/work/other-wt', hostId: 'runtime:pc' }
    ]
  })
  const snapshot = analyzeDiagnostics({
    at: 1,
    platform: 'win32',
    projects: { ok: true, ...single },
    workspaces: { ok: true, ...singleWs },
    hosts: { ok: true, entries: [] },
    environments: { ok: true, entries: [] }
  })
  assert.equal(snapshot.duplicates.projectsById.length, 0)
  assert.equal(snapshot.duplicates.projectsByPath.length, 0)
  assert.equal(snapshot.duplicates.workspacesByPath.length, 0)
  assert.equal(snapshot.duplicates.workspacesByProject.length, 0)
})

test('snapshot contains only JSON values (no undefined fields)', () => {
  const snapshot = analyzeDiagnostics({
    at: 1,
    platform: 'darwin',
    projects: { ok: true, ...projects },
    workspaces: { ok: true, ...workspaces },
    hosts: { ok: true, entries: hosts.entries },
    environments: { ok: true, entries: environments.entries }
  })
  function check(value: unknown, path: string): void {
    if (value === undefined) throw new Error(`undefined at ${path}`)
    if (typeof value === 'number' && !Number.isFinite(value)) throw new Error(`non-finite at ${path}`)
    if (Array.isArray(value)) value.forEach((item, index) => check(item, `${path}[${index}]`))
    else if (value && typeof value === 'object') {
      for (const [key, item] of Object.entries(value)) check(item, `${path}.${key}`)
    }
  }
  check(snapshot, 'snapshot')
  assert.deepEqual(JSON.parse(JSON.stringify(snapshot)), snapshot)
})

test('remote probes find duplicate WSL repo/worktree paths across direct and relayed hosts', () => {
  const directRepos = parseRemoteRepos({ repos: [{ id: 'r1', path: '/home/u/repo', displayName: 'repo' }] })
  const directWt = parseRemoteWorktrees({
    worktrees: [{ id: 'w1', path: '/home/u/repo-wt', displayName: 'fix', repoId: 'r1', branch: 'fix' }]
  })
  const snapshot = analyzeDiagnostics({
    at: 1,
    platform: 'darwin',
    projects: { ok: true, entries: [] },
    workspaces: { ok: true, entries: [] },
    hosts: { ok: true, entries: [] },
    environments: { ok: true, entries: [] },
    remote: [
      {
        id: 'direct-wsl',
        name: 'WSL',
        kind: 'environment',
        selector: 'direct-wsl',
        repos: { ok: true, ...directRepos },
        worktrees: { ok: true, ...directWt }
      },
      {
        id: 'relayed-wsl:win:ubuntu',
        name: 'Ubuntu on win',
        kind: 'wsl',
        selector: 'relayed-wsl:win:ubuntu',
        repos: { ok: true, ...directRepos },
        worktrees: { ok: true, ...directWt }
      }
    ]
  })
  assert.equal(snapshot.summary.remoteHostCount, 2)
  assert.equal(snapshot.summary.remoteRepoCount, 2)
  assert.equal(snapshot.summary.remoteWorktreeCount, 2)
  assert.equal(snapshot.duplicates.remoteReposByPath.length, 1)
  assert.equal(snapshot.duplicates.remoteReposByPath[0].hostCount, 2)
  assert.equal(snapshot.duplicates.remoteWorktreesByPath.length, 1)
  assert.equal(snapshot.duplicates.remoteWorktreesByPath[0].hostCount, 2)
  assert.equal(snapshot.summary.crossHostRemoteRepoGroups, 1)
  assert.equal(snapshot.summary.crossHostRemoteWorktreeGroups, 1)
})

test('remote repos parse hidden state', () => {
  const parsed = parseRemoteRepos({
    repos: [
      { id: 'r1', path: '/home/u/a', displayName: 'a', hiddenAt: 123 },
      { id: 'r2', path: '/home/u/b', displayName: 'b' }
    ]
  })
  assert.equal(parsed.entries[0].hidden, true)
  assert.equal(parsed.entries[1].hidden, undefined)
})
