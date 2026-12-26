import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (path) => readFileSync(resolve(root, path), 'utf8');
const json = (path) => JSON.parse(read(path));

const skillNames = [
  'add-analysis-feature',
  'add-backend-feature',
  'add-desktop-feature',
  'add-frontend-feature',
  'bugfix',
  'capture-refs',
  'deploy',
  'feature',
  'github',
  'orchestrate',
  'refactor-slice',
  'run-tests',
  'session-handover',
  'session-retro',
];
const implementationSkills = [
  'add-analysis-feature',
  'add-backend-feature',
  'add-desktop-feature',
  'add-frontend-feature',
  'bugfix',
  'feature',
  'refactor-slice',
];
const agentNames = [
  'ai-analysis-reviewer',
  'architect',
  'code-reviewer',
  'figma-designer',
  'public-researcher',
  'researcher',
  'riot-compliance-reviewer',
  'rust-reviewer',
  'security-reviewer',
  'session-analyst',
  'test-engineer',
  'ux-reviewer',
];
const ruleNames = [
  'analysis',
  'backend',
  'core',
  'css',
  'desktop',
  'design-acceptance',
  'frontend',
  'riot-compliance',
  'rust',
];
const orchestrationPath = '.devin/skills/orchestrate/SKILL.md';
const frontmatter = (path) => {
  const header = read(path).match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1];
  assert.ok(header, `Missing frontmatter: ${path}`);
  return header;
};
const listField = (header, field) =>
  (header.match(new RegExp(`^${field}:\\r?\\n((?:  - [^\\r\\n]+(?:\\r?\\n|$))+)`, 'm'))?.[1] ?? '')
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => line.trim().slice(2));

test('shared MCP servers use exact pinned versions and no credentials', () => {
  const config = json('.devin/mcp_config.json');
  assert.deepEqual(Object.keys(config), ['mcpServers']);
  assert.deepEqual(Object.keys(config.mcpServers).sort(), ['angular-cli', 'figma-mcp-bridge', 'github']);
  assert.deepEqual(config.mcpServers.github, { url: 'https://api.githubcopilot.com/mcp/' });
  assert.deepEqual(config.mcpServers['angular-cli'], { command: 'npx', args: ['-y', '@angular/cli@22.1.6', 'mcp'] });
  assert.deepEqual(config.mcpServers['figma-mcp-bridge'], {
    command: 'npx',
    args: ['-y', '@magic-spells/figma-mcp-bridge@0.4.0'],
  });
  assert.doesNotMatch(read('.devin/mcp_config.json'), /headers|Bearer|token|github_pat_/i);
});

test('pnpm keeps a 7-day minimum release age for dependency supply-chain safety', () => {
  assert.match(read('pnpm-workspace.yaml'), /^minimumReleaseAge: 10080$/m);
});

test('local agent configuration and personal data stay gitignored', () => {
  const ignore = read('.gitignore');
  for (const entry of [
    '.devin/mcp_config.local.json',
    '.devin/config.local.json',
    '.devin/telemetry/',
    '.figma-refs/',
    '*.rofl',
    '.env',
    'apps/web/public/config.local.json',
  ]) {
    assert.ok(ignore.split(/\r?\n/).includes(entry), entry);
  }
  // The web API token file must also stay out of Docker build contexts and
  // ng build artifacts — gitignore alone does not stop COPY/public globs.
  assert.ok(
    read('.dockerignore').split(/\r?\n/).includes('apps/web/public/config.local.json'),
    'apps/web/public/config.local.json missing from .dockerignore',
  );
  // The ignore must live in the production configuration: the shared options
  // block also applies to `ng serve`, which must still serve the overlay.
  const assets =
    json('apps/web/angular.json').projects.web.architect.build.configurations.production.assets;
  assert.ok(
    assets.some((a) => a.ignore?.includes('config.local.json')),
    'angular.json production assets must ignore config.local.json',
  );
  assert.ok(
    !json('apps/web/angular.json').projects.web.architect.build.options.assets.some((a) =>
      a.ignore?.includes('config.local.json'),
    ),
    'dev-server assets must keep serving config.local.json',
  );
});

test('project skills have discoverable names, descriptions, and explicit triggers', () => {
  const directories = readdirSync(resolve(root, '.devin/skills'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  for (const name of skillNames) {
    assert.ok(directories.includes(name), `Missing skill: ${name}`);
    const header = frontmatter(`.devin/skills/${name}/SKILL.md`);
    assert.equal(header.match(/^name: (.+)$/m)?.[1].trim(), name);
    assert.match(header, /^description: \S.+$/m);
    assert.deepEqual(
      listField(header, 'triggers'),
      ['deploy', 'session-handover', 'session-retro'].includes(name) ? ['user'] : ['user', 'model'],
      name,
    );
  }
});

test('no skill, rule, or profile references the source template project', () => {
  const paths = [
    'AGENTS.md',
    ...skillNames.map((name) => `.devin/skills/${name}/SKILL.md`),
    ...agentNames.map((name) => `.devin/agents/${name}.md`),
    ...ruleNames.map((name) => `.devin/rules/${name}.md`),
  ];
  for (const path of paths) assert.doesNotMatch(read(path), /MenuChooser|PrimeNG|NUnit|dotnet/i, path);
});

test('rules declare triggers and the compliance rule is always on', () => {
  for (const name of ruleNames) {
    const header = frontmatter(`.devin/rules/${name}.md`);
    assert.match(header, /^description: \S.+$/m, name);
    assert.match(header, /^trigger: (always_on|glob|manual)$/m, name);
  }
  assert.match(frontmatter('.devin/rules/core.md'), /^trigger: always_on$/m);
  assert.match(frontmatter('.devin/rules/riot-compliance.md'), /^trigger: always_on$/m);
  const compliance = read('.devin/rules/riot-compliance.md');
  for (const requirement of [
    'play first, analyze after',
    'hidden information',
    'input automation',
    'scouting',
    'riot-compliance-reviewer',
  ]) {
    assert.match(compliance, new RegExp(requirement, 'i'), requirement);
  }
});

test('core rules pin gate-status reporting, review freeze, and branch serialization', () => {
  const core = read('.devin/rules/core.md');
  for (const requirement of [
    'one line per required gate in the form `gates: <name> <verdict>`',
    'GATES OPEN — DO NOT MERGE',
    'user-accepted `ACCEPTED_RISK`',
    'worktree stays frozen',
    'no edits to files under review',
    'immutable patch file of the change-set',
    'Patch-file reviews impose no freeze',
    'Fixes for review findings land after the verdict',
    'One implementation branch at a time',
    'including fixes for review findings',
    'patch-file delivery',
  ]) {
    assert.ok(core.includes(requirement), `core.md: ${requirement}`);
  }
  const branching = read('docs/agent-branching.md');
  for (const requirement of [
    'one line per required gate in the form `gates: <name> <verdict>`',
    'GATES OPEN — DO NOT MERGE',
    'user-accepted `ACCEPTED_RISK`',
    'worktree stays frozen',
    'no edits to files under review',
    'immutable patch file of the change-set',
    'Patch-file reviews impose no freeze',
    'Fixes for review findings land after the verdict',
    'One implementation branch at a time',
    'including fixes for review findings',
    'patch-file delivery',
  ]) {
    assert.ok(branching.includes(requirement), `agent-branching.md: ${requirement}`);
  }
  assert.ok(read('AGENTS.md').includes('subject to the required gates'), 'AGENTS.md gate precondition');
  assert.ok(read('.devin/skills/github/SKILL.md').includes('subject to the required gates'), 'github skill gate precondition');
  assert.ok(read('.devin/skills/orchestrate/SKILL.md').includes('subject to the required gates'), 'orchestrate gate precondition');
});

test('core rules pin measure-before-randomness and branch-interlock docker discipline', () => {
  const core = read('.devin/rules/core.md');
  for (const requirement of [
    'Never diagnose a reproducible failure as randomness or flakiness',
    'never a diagnosis',
    'identify which branch last modified each runtime-critical file',
    'Branches interlock when',
    'required merge order in the completion summary',
  ]) {
    assert.ok(core.includes(requirement), `core.md: ${requirement}`);
  }
  const envWin = read('.devin/references/env-windows.md');
  for (const requirement of [
    'npx.cmd',
    'null-coalescing',
    'script file',
    'crashlooping container still prints',
    'shell_flavor: powershell',
    'sort.exe',
    'checked-out tree contains every runtime-critical piece',
  ]) {
    assert.ok(envWin.includes(requirement), `env-windows.md: ${requirement}`);
  }
});

test('legacy workflows link to their canonical skills', () => {
  for (const name of ['feature', 'bugfix', 'deploy']) {
    const path = `.devin/workflows/${name}.md`;
    const link = read(path).match(/\]\(([^)]+)\)/)?.[1];
    assert.equal(link, `../skills/${name}/SKILL.md`);
    assert.ok(existsSync(resolve(root, dirname(path), link)));
  }
});

test('root instructions reference the canonical verification skill and context files', () => {
  const agents = read('AGENTS.md');
  const path = agents.match(/`([^`]+\/run-tests\/SKILL\.md)`/)?.[1];
  assert.equal(path, '.devin/skills/run-tests/SKILL.md');
  assert.ok(existsSync(resolve(root, path)));
  for (const name of ruleNames) assert.ok(agents.includes(`.devin/rules/${name}.md`), name);
  assert.ok(read('.devin/skills/run-tests/SKILL.md').includes('node --test .devin/tests/config.test.mjs'));
});

test('run-tests skill lists the real workspace commands', () => {
  const skill = read('.devin/skills/run-tests/SKILL.md');
  const units = ['apps/api', 'apps/web', 'packages/analysis', 'packages/design-tokens', 'packages/ui'];
  for (const dir of units) {
    const manifest = json(`${dir}/package.json`);
    for (const script of ['test', 'build']) {
      assert.ok(manifest.scripts?.[script], `${dir} missing script: ${script}`);
      assert.ok(skill.includes(`pnpm -C ${dir} ${script}`), `run-tests missing: pnpm -C ${dir} ${script}`);
    }
  }
  for (const command of [
    'pnpm -r test',
    'pnpm -r build',
    'docker compose config --quiet',
    'docker compose -f docker-compose.backend.yml config --quiet',
    'node --test .devin/tests/config.test.mjs',
  ]) {
    assert.ok(skill.includes(command), `run-tests missing: ${command}`);
  }
});

test('specialist profiles have unique names, swe-2.1-max model, and least-privilege tools', () => {
  const files = readdirSync(resolve(root, '.devin/agents')).sort();
  assert.deepEqual(
    files,
    agentNames.map((name) => `${name}.md`),
  );
  for (const name of agentNames) {
    const path = `.devin/agents/${name}.md`;
    const header = frontmatter(path);
    assert.equal(header.match(/^name: (.+)$/m)?.[1], name);
    assert.match(header, /^description: \S.+$/m);
    const keys = [...header.matchAll(/^([A-Za-z][A-Za-z0-9-]*):/gm)].map((match) => match[1]);
    assert.deepEqual(keys, ['name', 'description', 'model', 'allowed-tools']);
    assert.equal(header.match(/^model: (.+)$/m)?.[1], 'swe-2.1-max', name);
    const tools = name === 'public-researcher' ? ['web_search', 'webfetch'] : ['read', 'grep', 'glob'];
    if (['architect', 'researcher', 'session-analyst'].includes(name)) tools.push('skill');
    if (name === 'test-engineer') tools.push('exec', 'get_output');
    if (name === 'figma-designer') tools.push('mcp_list_servers', 'mcp_list_tools', 'mcp_call_tool');
    assert.deepEqual(listField(header, 'allowed-tools'), tools, name);
    if (name === 'figma-designer') {
      const profile = read(path);
      assert.match(profile, /Use only the `figma-mcp-bridge` server/);
      assert.match(profile, /Do not edit application source or agent configuration/);
      assert.match(profile, /lacks visual reference evidence, report `BLOCKED`/);
      assert.ok(profile.includes('../references/figma-mcp-bridge.md'));
    } else assert.match(read(path), /Do not modify files\./, name);
    assert.match(read(path), /Do not delegate\./, name);
  }
});

test('orchestration and project skills remain inline', () => {
  for (const name of skillNames) {
    assert.doesNotMatch(frontmatter(`.devin/skills/${name}/SKILL.md`), /^(agent|subagent|model|max-nesting):/m, name);
  }
});

test('entry points use the canonical orchestration protocol without worker recursion', () => {
  for (const path of [
    'AGENTS.md',
    '.devin/rules/core.md',
    ...[...implementationSkills, 'deploy'].map((name) => `.devin/skills/${name}/SKILL.md`),
  ]) {
    assert.ok(read(path).includes(orchestrationPath), `Missing protocol reference: ${path}`);
  }
  for (const name of implementationSkills) {
    assert.match(read(`.devin/skills/${name}/SKILL.md`), /Standalone:|Root agent:/, name);
    assert.match(read(`.devin/skills/${name}/SKILL.md`), /Delegated:/, name);
  }
});

test('specialists and orchestration have resolvable local Markdown links', () => {
  const paths = [orchestrationPath, ...agentNames.map((name) => `.devin/agents/${name}.md`)];
  for (const path of paths) {
    const links = [...read(path).matchAll(/\]\(([^)]+)\)/g)].map((match) => match[1]);
    if (path === '.devin/agents/public-researcher.md')
      assert.equal(links.length, 0, 'Public researcher must not expose repository links');
    else assert.ok(links.length > 0, `Missing shared instructions: ${path}`);
    for (const link of links) {
      assert.doesNotMatch(link, /^(?:[a-z]+:|\/)/i, `Expected a local relative link: ${link}`);
      assert.ok(existsSync(resolve(root, dirname(path), link.split('#')[0])), `Broken link in ${path}: ${link}`);
    }
  }
  const protocol = read(orchestrationPath);
  for (const name of agentNames) assert.ok(protocol.includes(`../../agents/${name}.md`), name);
  for (const name of agentNames.filter((agent) => agent !== 'public-researcher')) {
    const profile = read(`.devin/agents/${name}.md`);
    assert.ok(profile.includes('../../AGENTS.md'), name);
    assert.ok(profile.includes('../skills/orchestrate/SKILL.md'), name);
  }
});

test('orchestration defines task, delegation, evidence, and gate contracts', () => {
  const protocol = read(orchestrationPath);
  for (const heading of [
    'Entry and scope',
    'Triage',
    'Specialists',
    'Delegation contract',
    'Scheduling and integration',
    'Independent verification',
    'Security gate',
    'Runtime fallback',
    'Result contract',
    'Acceptance scenarios',
  ])
    assert.ok(protocol.includes(`## ${heading}`), heading);
  for (const field of [
    'Task ID',
    'Acceptance criteria',
    'Scope and exclusions',
    'Ownership',
    'Dependencies',
    'Context',
    'Change-set ID',
    'Verification',
    'Status',
    'Evidence',
    'Findings',
    'Limitations',
  ])
    assert.ok(protocol.includes(`**${field}**`), field);
  for (const status of ['PASS', 'FAIL', 'BLOCKED', 'NOT_APPLICABLE', 'ACCEPTED_RISK'])
    assert.ok(protocol.includes(`\`${status}\``), status);
  for (const gate of ['Riot compliance gate', 'AI analysis gate', 'Rust gate', 'DESIGN_REVIEW'])
    assert.ok(protocol.includes(gate), gate);
});

test('protocol includes risk precedence, review independence, and stale-evidence safeguards', () => {
  const protocol = read(orchestrationPath);
  for (const requirement of [
    'Risk overrides size.',
    'Only the root agent spawns subagents.',
    'At most three subagents',
    'one writer per file',
    'staged, unstaged, and untracked',
    'fresh reviewer',
    'configuration-only',
    'CRITICAL/HIGH',
    'explicit user acceptance',
    'unavailable review is never a pass',
    'invalidate',
    'not a CI or branch-protection control',
    'Do not combine repository read tools and network tools',
  ])
    assert.ok(protocol.includes(requirement), requirement);
});

test('session branch rule keeps commits off Develop/master with safe branch creation', () => {
  const core = read('.devin/rules/core.md');
  for (const requirement of [
    '`<type>-<issue-number>-<kebab-slug>`',
    'conventional-commit type matching the issue',
    'driving GitHub issue',
    'PascalCase topic name',
    'before the first mutating change',
    'never stash, force, or clean',
    'workers never create or switch branches',
    'never directly on `Develop` or `master`',
    'git push -u origin',
    'pushes the whole branch once at task completion',
    'never push commits individually',
    'never merges',
    'task-level issue',
    'own session branch',
    'do not roll the next issue',
    'ancestors of `origin/Develop`',
    'merge resolutions',
  ])
    assert.ok(core.includes(requirement), `core.md: ${requirement}`);
  const agents = read('AGENTS.md');
  assert.ok(agents.includes('per-session topic branch'));
  assert.ok(agents.includes('`<type>-<issue-number>-<kebab-slug>`'));
  assert.ok(agents.includes('never commit directly to `Develop` or `master`'));
  assert.ok(agents.includes('ancestors of `origin/Develop`'), 'AGENTS.md post-merge check');
  assert.ok(read('.devin/skills/github/SKILL.md').includes('never per-commit'), 'github SKILL.md push boundary');
  assert.ok(
    read('.devin/skills/github/SKILL.md').includes('where conflicts are likely'),
    'github SKILL.md merge-conflict handoff',
  );
  const githubSkill = read('.devin/skills/github/SKILL.md');
  for (const requirement of ['label `story`', 'No epics under epics']) {
    assert.ok(githubSkill.includes(requirement), `github SKILL.md taxonomy: ${requirement}`);
  }
});

test('worktree re-checks and rule pins guard against mid-session drift and rule loss', () => {
  const core = read('.devin/rules/core.md');
  for (const requirement of [
    'after each user reply',
    'concurrent user git operations',
    '`.devin/tests/config.test.mjs` assertion in the same change',
  ])
    assert.ok(core.includes(requirement), `core.md: ${requirement}`);
});

test('commit freshness and complete-output verdict rules stay pinned', () => {
  const core = read('.devin/rules/core.md');
  for (const requirement of [
    'fresh, complete run of the applicable test suite',
    'exact tree being committed',
    'never report or commit on a `tail` excerpt',
  ])
    assert.ok(core.includes(requirement), `core.md: ${requirement}`);
  const skill = read('.devin/skills/run-tests/SKILL.md');
  for (const requirement of ['complete output only', 'overflow file', 'not a result'])
    assert.ok(skill.includes(requirement), `run-tests: ${requirement}`);
});

test('retrospective lessons stay pinned', () => {
  const agents = read('AGENTS.md');
  assert.ok(
    agents.includes('overrides any external or default commit template'),
    'AGENTS.md: trailer rule override',
  );
  const runTests = read('.devin/skills/run-tests/SKILL.md');
  assert.ok(runTests.includes('transpile without typechecking'), 'run-tests: build-before-commit rule');
  const backend = read('.devin/rules/backend.md');
  assert.ok(backend.includes('module-evaluation time'), 'backend.md: e2e env-ordering note');
  const github = read('.devin/skills/github/SKILL.md');
  assert.ok(github.includes('Bulk status updates'), 'github SKILL.md: bulk update note');
  const analyst = read('.devin/agents/session-analyst.md');
  for (const requirement of ['evidence-backed or speculative', 'Do not read secrets'])
    assert.ok(analyst.includes(requirement), `session-analyst: ${requirement}`);
  const hook = read('.devin/scripts/telemetry-hook.mjs');
  assert.ok(hook.includes('exit_code'), 'telemetry hook: exit-code failure capture');
});

test('telemetry hook records exit-code and error failures', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rifter-telemetry-'));
  mkdirSync(join(dir, '.devin'), { recursive: true });
  const run = (toolResponse) => {
    execFileSync(process.execPath, [resolve(root, '.devin/scripts/telemetry-hook.mjs')], {
      input: JSON.stringify({
        hook_event_name: 'PostToolUse',
        session_id: 'test',
        tool_name: 'exec',
        tool_response: toolResponse,
      }),
      env: { ...process.env, DEVIN_PROJECT_DIR: dir },
    });
    const lines = readFileSync(join(dir, '.devin/telemetry/tool-calls.jsonl'), 'utf8')
      .trim()
      .split('\n');
    return JSON.parse(lines.at(-1));
  };
  assert.equal(run({ success: true }).ok, true);
  assert.equal(run({ success: false }).ok, false);
  assert.equal(run({ error: 'boom' }).ok, false);
  const nonZero = run({ success: true, exit_code: 1 });
  assert.equal(nonZero.ok, false);
  assert.equal(nonZero.exit_code, 1);
  const camel = run({ exitCode: 2 });
  assert.equal(camel.ok, false);
  assert.equal(camel.exit_code, 2);
  const zero = run({ exit_code: 0 });
  assert.equal(zero.ok, true);
  assert.equal(zero.exit_code, 0);
});

test('session handover keeps the store read-only and handover files uncommitted', () => {
  const skill = read('.devin/skills/session-handover/SKILL.md');
  for (const requirement of ['session-handover.mjs', 'Never commit', 'read-only', 'main-chain'])
    assert.ok(skill.includes(requirement), `skill: ${requirement}`);
  const script = read('.devin/scripts/session-handover.mjs');
  assert.ok(script.includes('readOnly: true'), 'script opens the store read-only');
  const core = read('.devin/rules/core.md');
  assert.ok(core.includes('session-handover'), 'core.md references the handover skill');
  assert.ok(core.includes('Never commit handover files'), 'core.md: no-commit rule for handover files');
});

test('documentation rule pins living per-feature docs', () => {
  const core = read('.devin/rules/core.md');
  for (const requirement of ['docs/<feature-or-area>.md', 'business purpose', 'same change', 'review finding'])
    assert.ok(core.includes(requirement), `core.md: ${requirement}`);
  const agents = read('AGENTS.md');
  assert.ok(agents.includes('docs/<feature-or-area>.md'), 'AGENTS.md docs principle');
  for (const skill of ['feature', 'bugfix'])
    assert.ok(read(`.devin/skills/${skill}/SKILL.md`).includes('living doc'), `${skill} SKILL.md docs reminder`);
});

test('delegation hard gates persist in always-on rules and the protocol', () => {
  const core = read('.devin/rules/core.md');
  for (const requirement of [
    'Delegation gates',
    'figma-designer',
    'document-mutating `figma_*` tools',
    'never self-approved',
    'riot-compliance-reviewer',
    'ai-analysis-reviewer',
    'rust-reviewer',
    'first mutating tool call',
    'never guess tool names or argument shapes',
    'Patching a failed artifact does not make it compliant',
  ])
    assert.ok(core.includes(requirement), `core.md: ${requirement}`);
  const protocol = read(orchestrationPath);
  for (const requirement of ['### Hard gates', 'non-negotiable', 'written spec', 'debug-only']) {
    assert.ok(protocol.includes(requirement), `orchestrate: ${requirement}`);
  }
  assert.ok(core.includes('standard code review'), 'core.md: narrowed .devin/ gate exemption');
  assert.ok(protocol.includes('standard independent code review'), 'orchestrate: narrowed .devin/ gate exemption');
});

test('review profiles keep their independence and evidence requirements', () => {
  assert.match(read('.devin/agents/security-reviewer.md'), /CRITICAL \/ HIGH \/ MEDIUM \/ LOW/);
  assert.match(read('.devin/agents/code-reviewer.md'), /Do not approve your own implementation/);
  assert.match(read('.devin/agents/rust-reviewer.md'), /Do not approve your own implementation/);
  const compliance = read('.devin/agents/riot-compliance-reviewer.md');
  assert.match(compliance, /Review mode \(`DESIGN_REVIEW` or `FINAL_REVIEW`\)/);
  assert.match(compliance, /not legal advice/);
  assert.ok(compliance.includes('../references/riot-data-sources.md'));
  assert.match(read('.devin/agents/ai-analysis-reviewer.md'), /Do not run commands, call LLMs/);
  const tester = read('.devin/agents/test-engineer.md');
  assert.ok(tester.includes('../skills/run-tests/SKILL.md'));
  assert.match(tester, /shell access is not a read-only sandbox/);
  assert.match(read('.devin/agents/researcher.md'), /without network access/);
  const publicResearcher = read('.devin/agents/public-researcher.md');
  assert.match(publicResearcher, /Do not request or accept code/);
  assert.doesNotMatch(frontmatter('.devin/agents/researcher.md'), /web_search|webfetch/);
  assert.doesNotMatch(frontmatter('.devin/agents/public-researcher.md'), /\bread\b|grep|glob/);
});

test('specialist profiles use the structured result contract', () => {
  for (const name of agentNames) {
    const profile = read(`.devin/agents/${name}.md`);
    for (const heading of [
      'Task ID',
      'Change-set ID',
      'Status',
      'Evidence',
      'Findings',
      'Blocking',
      'Optional',
      'Limitations',
    ]) {
      assert.ok(profile.includes(`## ${heading}`) || profile.includes(`### ${heading}`), `${name}: ${heading}`);
    }
    for (const field of ['Classification', 'Evidence', 'Impact', 'Recommended action'])
      assert.ok(profile.includes(field), `${name}: ${field}`);
  }
});

test('deployment stays user-only with explicit approval', () => {
  const deploy = read('.devin/skills/deploy/SKILL.md');
  assert.match(deploy, /artifact or revision/);
  assert.match(deploy, /review evidence/);
  assert.match(deploy, /wait for explicit approval/);
});

test('figma bridge field notes stay pinned to the configured server version', () => {
  const version = json('.devin/mcp_config.json').mcpServers['figma-mcp-bridge'].args[1].split('@').pop();
  assert.ok(read('.devin/references/figma-mcp-bridge.md').includes(version));
  assert.ok(read(orchestrationPath).includes('references/figma-mcp-bridge.md'));
});

test('design acceptance gate keeps Figma order, node IDs, and user-only acceptance', () => {
  const rule = read('.devin/rules/design-acceptance.md');
  assert.match(frontmatter('.devin/rules/design-acceptance.md'), /^trigger: always_on$/m);
  for (const requirement of [
    '1:2',
    '0:1',
    'l34FZ4ZhQpkOc172pkcjfs',
    'Only the user accepts',
    'docs/design/acceptance.md',
    'Design system first',
    'Implementation last',
    'docs/design/components/<component>.md',
    'docs/design/component-usage-rules.template.md',
    'completed usage rules',
    'no template placeholders',
  ]) {
    assert.ok(rule.includes(requirement), requirement);
  }
  assert.ok(read('AGENTS.md').includes('.devin/rules/design-acceptance.md'));
  assert.ok(read('.devin/rules/core.md').includes('Agents never accept designs'));
  assert.ok(read('.devin/skills/orchestrate/SKILL.md').includes('Only the user accepts'));
  assert.ok(read('.devin/skills/add-frontend-feature/SKILL.md').includes('docs/design/acceptance.md'));
  assert.ok(
    read('.devin/skills/feature/SKILL.md').includes('docs/design/acceptance.md') ||
      read('.devin/skills/feature/SKILL.md').includes('design-acceptance.md'),
  );
  assert.match(read('.devin/agents/figma-designer.md'), /Never mark a design as accepted/);
});

test('frontend rules keep control rendering, panel styling, typography, and API boundaries explicit', () => {
  const frontend = read('.devin/rules/frontend.md');
  assert.match(frontend, /do not accept native controls or labels from views through `<ng-content>`/);
  assert.match(frontend, /pass data via `input\(\)` \/ `model\(\)`/);
  assert.match(frontend, /appearance and states belong exclusively to `packages\/ui`/);
  assert.match(frontend, /`rif-panel` owns a consistent header and surface.*project only the body/);
  assert.match(frontend, /Views do not inject `\*Api` services directly.*Use a facade/);

  const css = read('.devin/rules/css.md');
  assert.match(css, /token-based defaults for base HTML elements.*in global styles/);
  assert.match(css, /Do not override base element styles in a component or view/);
  assert.match(css, /Views do not override the appearance or states of design-system controls/);
});

test('design-system usage rules template and index stay present', () => {
  const template = read('docs/design/component-usage-rules.template.md');
  for (const section of [
    'Purpose',
    'When to use',
    'When not to use',
    'Anatomy',
    'Variants',
    'States',
    'Content rules',
    'Token usage',
    'Accessibility',
    'Examples',
    'Dependencies',
  ]) {
    assert.match(template, new RegExp(`^## ${section}$`, 'm'), `template section: ${section}`);
  }
  assert.ok(template.includes('Not applicable'), 'template keeps explicit not-applicable guidance');
  const designSystemDoc = read('docs/design-system.md');
  assert.ok(designSystemDoc.includes('docs/design/components/'), 'design-system doc links component rules');
  assert.ok(designSystemDoc.includes('no template placeholders'), 'design-system doc defines completion');
  const componentIndex = read('docs/design/components/README.md');
  assert.ok(componentIndex.includes('component-usage-rules.template.md'), 'component rules index links template');
  assert.match(componentIndex, /^## Index$/m, 'component rules index section');
  assert.ok(componentIndex.includes('must be linked in this index'), 'component rules index update requirement');
  assert.ok(designSystemDoc.includes('Rifter Color Semantic'), 'accepted token taxonomy documented');
  assert.ok(designSystemDoc.includes('packages/design-tokens/fixtures/figma-variable-inventory.json'), 'token inventory fixture documented');
  assert.ok(designSystemDoc.includes('packages/design-tokens/tokens.css'), 'generated CSS artifact documented');
  assert.ok(designSystemDoc.includes('packages/design-tokens/src/tokens.ts'), 'generated TypeScript artifact documented');
  assert.ok(designSystemDoc.includes('pnpm -C packages/design-tokens generate:check'), 'token drift check documented');
  const cssRule = read('.devin/rules/css.md');
  assert.ok(cssRule.includes('border-width/default` is intentionally `1px`'), 'hairline border exception documented');
  assert.ok(cssRule.includes('use it only for stroke width through the accepted/generated token'), 'hairline exception narrowed to token stroke width');
  assert.ok(cssRule.includes('live in `packages/design-tokens`'), 'design token package location pinned');

  const requiredSections = [
    'Metadata',
    'Purpose',
    'When to use',
    'When not to use',
    'Anatomy',
    'Variants',
    'States',
    'Content rules',
    'Token usage',
    'Accessibility',
    'Examples',
    'Dependencies',
    'Change log',
  ];
  const expectedComponents = {
    'button.md': ['Button', '24:492'],
    'badge.md': ['Badge', '24:520'],
    'navigation.md': ['Navigation', '24:536'],
    'table.md': ['Table', '24:968'],
    'input.md': ['Input', '28:2068'],
    'panel.md': ['Panel', '28:2085'],
    'spinner.md': ['Spinner', '28:2095'],
    'modal.md': ['Modal', '28:2274'],
    'toast.md': ['Toast', '28:2302'],
  };
  const generatedCss = read('packages/design-tokens/tokens.css');
  for (const [file, [component, nodeId]] of Object.entries(expectedComponents)) {
    assert.ok(componentIndex.includes(`[${file}](${file})`), `index links ${file}`);
    assert.ok(existsSync(resolve(root, 'docs/design/components', file)), `index target exists ${file}`);
    assert.ok(componentIndex.includes(component), `index names ${component}`);
    assert.ok(componentIndex.includes(`\`${nodeId}\``), `index records ${component} node`);
    const document = read(`docs/design/components/${file}`);
    for (const section of requiredSections) {
      assert.match(document, new RegExp(`^## ${section}$`, 'm'), `${file} section: ${section}`);
    }
    assert.ok(document.includes(`Component: \`${component}\``), `${file} metadata component`);
    assert.ok(document.includes(`Figma node: \`${nodeId}\``), `${file} metadata node`);
    assert.ok(document.includes('Status: `accepted`'), `${file} accepted status`);
    assert.ok(!/`?<[^`>\n]+>`?/.test(document), `${file} has no template placeholders`);
    for (const match of document.matchAll(/--rt-[a-z0-9*-]+/g)) {
      const token = match[0];
      assert.ok(!token.includes('*'), `${file} wildcard token ${token}`);
      assert.ok(generatedCss.includes(`${token}:`), `${file} unknown token ${token}`);
    }
  }
});

test('accepted token inventory fixture is curated and internally consistent', () => {
  const fixture = json('packages/design-tokens/fixtures/figma-variable-inventory.json');
  assert.deepEqual(Object.keys(fixture).sort(), ['collections', 'source', 'variables']);
  assert.equal(fixture.source.acceptedNodeId, '8:119');
  assert.equal(fixture.collections.length, 6);
  assert.equal(fixture.variables.length, 111);
  const expectedCounts = new Map([
    ['Rifter Color Primitives', 27],
    ['Rifter Color Semantic', 50],
    ['Rifter Typography', 17],
    ['Rifter Spacing', 11],
    ['Rifter Radii', 4],
    ['Rifter Borders', 2],
  ]);
  const collectionIds = new Map();
  const collectionModes = new Map();
  for (const collection of fixture.collections) {
    assert.deepEqual(Object.keys(collection).sort(), ['defaultModeId', 'id', 'key', 'modes', 'name']);
    assert.equal('remote' in collection, false);
    assert.equal('hiddenFromPublishing' in collection, false);
    collectionIds.set(collection.id, collection.name);
    const modeIds = collection.modes.map((mode) => mode.modeId);
    assert.ok(modeIds.includes(collection.defaultModeId), `${collection.name} default mode`);
    collectionModes.set(collection.id, modeIds);
  }
  assert.equal(fixture.collections.find((collection) => collection.name === 'Rifter Color Semantic')?.modes[0]?.name, 'Dark');
  const variableIds = new Set();
  for (const variable of fixture.variables) {
    assert.deepEqual(Object.keys(variable).sort(), ['collectionId', 'id', 'key', 'name', 'type', 'valuesByMode']);
    assert.equal('description' in variable, false);
    assert.equal('scopes' in variable, false);
    assert.equal('remote' in variable, false);
    assert.equal('hiddenFromPublishing' in variable, false);
    assert.equal(variableIds.has(variable.id), false, `duplicate variable id ${variable.id}`);
    assert.ok(collectionIds.has(variable.collectionId), `unknown collection for ${variable.name}`);
    assert.deepEqual(Object.keys(variable.valuesByMode).sort(), [...collectionModes.get(variable.collectionId)].sort(), `${variable.name} mode keys`);
    variableIds.add(variable.id);
  }
  for (const [name, expected] of expectedCounts) {
    const collection = fixture.collections.find((candidate) => candidate.name === name);
    assert.ok(collection, `missing collection ${name}`);
    assert.equal(
      fixture.variables.filter((variable) => variable.collectionId === collection.id).length,
      expected,
      `${name} count`,
    );
  }
  for (const variable of fixture.variables) {
    for (const value of Object.values(variable.valuesByMode)) {
      if (value && typeof value === 'object' && value.type === 'VARIABLE_ALIAS') {
        assert.ok(variableIds.has(value.id), `unresolved alias ${variable.name} -> ${value.id}`);
      }
    }
  }
  const borderWidth = fixture.variables.find((variable) => variable.name === 'border-width/default');
  assert.ok(borderWidth, 'missing border-width/default');
  assert.deepEqual(Object.values(borderWidth.valuesByMode), [1]);
});

test('telemetry hook is one cross-platform Node command that records metadata only', () => {
  const hooks = json('.devin/hooks.v1.json');
  const expected = 'node "${DEVIN_PROJECT_DIR:-.}/.devin/scripts/telemetry-hook.mjs" || true';
  for (const event of [
    'PreToolUse',
    'PostToolUse',
    'UserPromptSubmit',
    'SessionStart',
    'SessionEnd',
    'PostCompaction',
  ]) {
    assert.equal(hooks[event]?.[0]?.hooks?.[0]?.command, expected, event);
  }
  const script = read('.devin/scripts/telemetry-hook.mjs');
  assert.match(script, /never tool arguments, outputs, or prompt/);
  assert.doesNotMatch(script, /record\.(prompt|tool_input|output)\b/);
  assert.equal(existsSync(resolve(root, '.devin/scripts/telemetry-hook.py')), false);
});

test('CI builds the workspace before testing it', () => {
  const ci = read('.github/workflows/ci.yml');
  const buildAt = ci.indexOf('pnpm -r build');
  const testAt = ci.indexOf('pnpm -r test');
  assert.ok(buildAt > -1 && testAt > -1, 'both workspace steps exist');
  assert.ok(buildAt < testAt, 'workspace exports resolve to dist/, which only exists after build');
});

test('retrospective M2 process lessons stay pinned to their files', () => {
  const runTests = read('.devin/skills/run-tests/SKILL.md');
  for (const requirement of ['verify:ci', 'pipefail', 'stale `dist/`'])
    assert.ok(runTests.includes(requirement), `run-tests: ${requirement}`);
  const protocol = read(orchestrationPath);
  for (const requirement of [
    'Pre-gate self-check',
    'CS-<issue-or-topic>-<n>',
    '<issue-or-topic>-<role>-<n>',
    'not supplied by parent',
  ])
    assert.ok(protocol.includes(requirement), `orchestrate: ${requirement}`);
  const env = read('.devin/references/env-windows.md');
  for (const requirement of ['`nul`', '.pnpm/', 'batch the two calls'])
    assert.ok(env.includes(requirement), `env-windows: ${requirement}`);
  const core = read('.devin/rules/core.md');
  for (const requirement of ['ls docs/', 'more similar preferences are pending'])
    assert.ok(core.includes(requirement), `core.md: ${requirement}`);
  const backend = read('.devin/rules/backend.md');
  for (const requirement of ['terminable', '.d.ts'])
    assert.ok(backend.includes(requirement), `backend.md: ${requirement}`);
  const githubSkill = read('.devin/skills/github/SKILL.md');
  for (const requirement of ['--exit-status', 'job-tree'])
    assert.ok(githubSkill.includes(requirement), `github SKILL.md: ${requirement}`);
});

test('root manifest verify:ci mirrors the CI workflow steps in order', () => {
  const verify = json('package.json').scripts?.['verify:ci'];
  assert.ok(verify, 'verify:ci script exists');
  const ci = read('.github/workflows/ci.yml');
  for (const step of [
    'pnpm install --frozen-lockfile',
    'pnpm -r build',
    'pnpm -r test',
    'pnpm -C apps/api test:int',
    'node --test .devin/tests/config.test.mjs',
    'docker compose config --quiet',
    'docker compose -f docker-compose.backend.yml config --quiet',
    'pnpm lint',
    'pnpm format:check',
  ]) {
    assert.ok(ci.includes(step), `ci.yml: ${step}`);
    assert.ok(verify.includes(step), `verify:ci: ${step}`);
  }
  assert.ok(
    verify.indexOf('pnpm -r build') < verify.indexOf('pnpm -r test'),
    'verify:ci builds before testing, like CI',
  );
});

test('commit rules pin small single-scope commits', () => {
  assert.ok(
    read('AGENTS.md').includes('Commits are small and single-scope'),
    'AGENTS.md: small single-scope commit rule',
  );
});

test('frontend file-structure rule pins the feature-first layout', () => {
  const frontend = read('.devin/rules/frontend.md');
  for (const requirement of [
    '## File structure',
    'src/app/features/<feature>/',
    '`core` is not a feature',
    '`api/` — HTTP client services',
    '`models/` — interfaces and type aliases',
    '`consts/` — constants',
    '`services/` — injectable service classes',
    '`facades/` — orchestration facades',
    '`interceptors/` — HTTP interceptors',
    '`guards/` — route guards',
    '`routes/` — route definitions',
    'Interceptor, resolver, and guard files are pure',
    '`stores/` — state-only signal stores',
    '`resolvers/` — route resolvers',
    '`helpers/` — pure functions',
    '`views/` — the component',
    'plural folders',
    'helper functions move to `helpers/`',
    'full names (`httpClient`, not `http`)',
    'observables end to end',
    'preloaded in a resolver before render',
    'Spec files sit next to the file they test',
  ]) {
    assert.ok(frontend.includes(requirement), `frontend.md file-structure: ${requirement}`);
  }
  // Canonical agent instructions must not prescribe the pre-features root.
  assert.ok(!read('AGENTS.md').includes('under `src/app/<feature>/`'), 'AGENTS.md: stale feature root');
  assert.ok(
    !read('.devin/skills/add-frontend-feature/SKILL.md').includes('apps/web/src/app/<feature>/'),
    'add-frontend-feature: stale feature root',
  );
  assert.ok(read('AGENTS.md').includes('src/app/features/<feature>/'), 'AGENTS.md: new feature root');
  assert.ok(
    read('.devin/skills/add-frontend-feature/SKILL.md').includes('apps/web/src/app/features/<feature>/'),
    'add-frontend-feature: new feature root',
  );
});

test('docker web harness pins runtime config, migration, and profile wiring', () => {
  const script = read('apps/web/docker/40-write-config.sh');
  assert.ok(!script.includes('\u000d'), 'entrypoint script must stay LF-only');
  for (const requirement of ['json_escape', 'reject_control_chars', '/usr/share/nginx/html/config.json'])
    assert.ok(script.includes(requirement), `entrypoint: ${requirement}`);

  const dockerfile = read('apps/web/Dockerfile');
  assert.ok(
    dockerfile.includes('COPY apps/web/docker/40-write-config.sh /docker-entrypoint.d/40-write-config.sh'),
    'Dockerfile: entrypoint script copied into docker-entrypoint.d',
  );
  assert.ok(
    dockerfile.indexOf('COPY packages/analysis packages/analysis') < dockerfile.indexOf('COPY apps/web apps/web'),
    'Dockerfile: analysis sources copied before web sources',
  );
  assert.ok(
    dockerfile.indexOf('pnpm -C packages/analysis build') < dockerfile.indexOf('pnpm -C apps/web build'),
    'Dockerfile: analysis built before web',
  );

  const backend = read('docker-compose.backend.yml');
  for (const requirement of [
    'profiles: [web]',
    'API_AUTH_TOKEN: ${API_AUTH_TOKEN:-rifter-dev-token}',
    'command: pnpm -C apps/api db:migrate',
    'target: build',
    'condition: service_completed_successfully',
    "'127.0.0.1:4200:80'",
  ])
    assert.ok(backend.includes(requirement), `backend compose: ${requirement}`);

  const full = read('docker-compose.yml');
  for (const requirement of [
    'command: pnpm -C apps/api db:migrate',
    'condition: service_completed_successfully',
    'OLLAMA_BASE_URL: ${OLLAMA_BASE_URL:-http://host.docker.internal:11434}',
    'host.docker.internal:host-gateway',
  ])
    assert.ok(full.includes(requirement), `full compose: ${requirement}`);
  for (const requirement of [
    'OLLAMA_BASE_URL: ${OLLAMA_BASE_URL:-http://host.docker.internal:11434}',
    'host.docker.internal:host-gateway',
    'OLLAMA_MODEL: ${OLLAMA_MODEL:-}',
    'OLLAMA_FREE_VRAM_MB: ${OLLAMA_FREE_VRAM_MB:-}',
    'OLLAMA_THINK: ${OLLAMA_THINK:-}',
  ])
    assert.ok(backend.includes(requirement), `backend compose: ${requirement}`);
  for (const requirement of ['OLLAMA_MODEL: ${OLLAMA_MODEL:-}', 'OLLAMA_FREE_VRAM_MB: ${OLLAMA_FREE_VRAM_MB:-}', 'OLLAMA_THINK: ${OLLAMA_THINK:-}'])
    assert.ok(full.includes(requirement), `full compose: ${requirement}`);

  const nginx = read('apps/web/nginx.conf');
  assert.ok(nginx.includes('return 444'), 'nginx: foreign Host rejected');
  assert.ok(nginx.includes('localhost|127'), 'nginx: loopback host allowlist');

  // Exact escaping behavior, not just symbol presence: backslashes first,
  // then double quotes — reversing the order double-escapes.
  assert.ok(
    script.includes("sed 's/\\\\/\\\\\\\\/g; s/\"/\\\\\"/g'"),
    'entrypoint: exact sed escaping order',
  );
  assert.ok(nginx.includes("^(localhost|127\\.0\\.0\\.1)$"), 'nginx: exact host regex');

  assert.ok(
    full.includes('API_AUTH_TOKEN: ${API_AUTH_TOKEN:-rifter-dev-token}'),
    'full compose: web token wiring',
  );
});
