import { readFileSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { delimiter, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const { positionals: [mode], values } = parseArgs({ allowPositionals: true, options: {
  'profile-dir': { type: 'string' }, 'codex-home': { type: 'string' }, catalog: { type: 'string' },
} });
if (!['status', 'doctor'].includes(mode)) throw new Error('Choose status or doctor');
const root = fileURLToPath(new URL('../../', import.meta.url));
const json = path => JSON.parse(readFileSync(path, 'utf8'));
const reinstall = 'Reinstall pstack and start a new session.';
let bundle, catalog, effortFor, roles;
try {
  bundle = json(join(root, 'skills/status/bundle.json'));
  if (!['codex', 'dsh'].includes(bundle.host) || !Array.isArray(bundle.skills) || !bundle.skills.length) throw Error();
  ({ catalog, effortFor } = await import('../setup-pstack/scripts/routes.mjs'));
  if (bundle.host === 'codex') ({ ROLES: roles } = await import('../setup-pstack/scripts/roles.mjs'));
} catch {
  console.log(JSON.stringify({ result: 'FAIL', checks: [{ level: 'FAIL', code: 'bundle', action: reinstall }] }));
  process.exit(1);
}
const codex = bundle.host === 'codex';
const setup = codex ? '$pstack:setup-pstack' : '/pstack-setup-pstack';
const checks = [];
const report = { host: bundle.host, version: bundle.version, upstream: bundle.upstream,
  skills: 0, expectedSkills: bundle.skills.length, routes: [], checks };
function issue(level, code, subject, action) {
  checks.push({ level, code, subject, action });
}
try {
  const installer = codex ? 'install-roles.mjs' : 'setup.mjs';
  if (!statSync(join(root, 'skills/setup-pstack/scripts', installer)).isFile()) throw Error();
  const manifest = json(join(root, codex ? '.codex-plugin/plugin.json' : 'package.json'));
  if (manifest.version !== bundle.version || manifest.name !== (codex ? 'pstack' : '@maybemt/dsh-pstack')) throw Error();
} catch {
  issue('FAIL', 'manifest', bundle.host, reinstall);
}
for (const name of bundle.skills) {
  try {
    const text = readFileSync(join(root, 'skills', name, 'SKILL.md'), 'utf8');
    const front = /^---\r?\n([\s\S]*?)\r?\n---/u.exec(text)?.[1];
    if (front?.match(/^name:\s*(.+)$/m)?.[1].trim().replace(/^['"]|['"]$/g, '') !== name || !/^description:[ \t]*\S/m.test(front)) throw Error();
    report.skills++;
  } catch {
    issue('FAIL', 'skill', name, reinstall);
  }
}

// Parse only allowlisted TOML fields. Never return raw configuration or parser errors.
function codexRoutes(names) {
  const home = values['codex-home'] || process.env.CODEX_HOME || join(homedir(), '.codex');
  const parser = String.raw`
import json, pathlib, sys, tomllib
home = pathlib.Path(sys.argv[1])
def read(path, fields):
    try:
        with path.open('rb') as f:
            data = tomllib.load(f)
        if any(not isinstance(data[key], str) or not data[key].strip() for key in fields if key in data):
            return {'invalid': True}
        return {key: data[key] for key in fields if key in data}
    except FileNotFoundError:
        return None
    except (ValueError, OSError):
        return {'invalid': True}
config = read(home/'config.toml', ['model_provider', 'model_catalog_json'])
roles = {name: read(home/'agents'/(name+'.toml'), ['name', 'model', 'model_reasoning_effort']) for name in sys.argv[2:]}
print(json.dumps([config, roles]))
`;
  // macOS login shells may put the system Python 3.9 before a newer installation.
  const binary = process.platform === 'win32' ? 'python3.exe' : 'python3';
  const directories = new Set((process.env.PATH ?? '').split(delimiter).filter(isAbsolute));
  let parsed;
  for (const dir of directories) {
    const result = spawnSync(join(dir, binary), ['-I', '-S', '-B', '-c', parser, home, ...names], { encoding: 'utf8', timeout: 5000 });
    if (result.status === 0) {
      parsed = JSON.parse(result.stdout);
      break;
    }
  }
  if (!parsed) {
    issue('UNKNOWN', 'toml', 'roles', 'Use Python 3.11+ with tomllib to check Codex roles.');
    return;
  }
  const [config, roles] = parsed;
  if (config?.invalid) issue('FAIL', 'config', 'config.toml', 'Check TOML syntax and read permissions.');
  report.provider = config?.model_provider ?? 'unknown';
  report.expectedRoles = names.length;
  const missing = [];
  for (const [role, entry] of Object.entries(roles)) {
    if (!entry) missing.push(role);
    else if (entry.name !== role || !entry.model?.trim()) issue('FAIL', 'role', role, 'Check the role name, model and TOML syntax.');
    else report.routes.push({ role, model: entry.model, effort: entry.model_reasoning_effort ?? null });
  }
  report.configuredRoles = report.routes.length;
  report.missingRoles = missing;
  if (missing.length) issue('WARN', 'missing-roles', missing, 'Configure child roles with ' + setup);
  const path = config?.model_catalog_json;
  return path && resolve(home, path);
}

function dshRoute() {
  const dir = values['profile-dir'];
  if (!dir) return issue('UNKNOWN', 'profile', 'DSH', 'Load this skill from the active DSH profile.');
  try {
    if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) return issue('FAIL', 'profile', 'DSH', 'Check the active profile directory.');
    const path = join(dir, 'pstack-route.json');
    if (!statSync(path, { throwIfNoEntry: false })) {
      report.routing = 'inherited';
      return;
    }
    const { budget, route } = json(path);
    const { provider, model, reasoning_effort: effort } = route;
    if (typeof budget !== 'string' || ![provider, model].every(v => typeof v === 'string' && v.trim() === v && v)) throw Error();
    if (effort !== undefined && typeof effort !== 'string') throw Error();
    effortFor(budget, { slug: model, supported_reasoning_levels: effort === undefined ? [] : [effort] });
    report.budget = budget;
    report.provider = provider;
    report.routes.push({ role: 'subagent', model, effort: effort ?? null });
  } catch {
    issue('FAIL', 'route', 'pstack-route.json', 'Check profile permissions and rerun ' + setup);
  }
}

let configuredCatalog;
if (codex) {
  configuredCatalog = codexRoutes(Object.keys(roles));
} else dshRoute();

if (mode === 'doctor') {
  const path = values.catalog ?? configuredCatalog;
  if (path) {
    try {
      const models = catalog({ catalog: path });
      for (const route of report.routes) {
        const entry = models.find(m => m.slug === route.model && (codex || m.provider === report.provider));
        const levels = entry?.supported_reasoning_levels;
        if (!entry) issue('FAIL', 'unavailable-model', route.role, 'Choose an available model in ' + setup);
        else if (route.effort && !Array.isArray(levels)) issue('UNKNOWN', 'efforts', route.role, 'Check the provider effort list.');
        else if (route.effort && !levels.some(v => (v.effort ?? v) === route.effort)) issue('FAIL', 'unsupported-effort', route.role, 'Choose a supported budget in ' + setup);
      }
    } catch {
      issue('UNKNOWN', 'catalog', 'models', 'Check the catalog path, format and permissions.');
    }
  } else if (report.routes.length) issue('UNKNOWN', 'catalog', 'models', 'Verify against the active session model list.');
  const panel = report.routes.filter(r => ['pstack-feature', 'pstack-arena-astra', 'pstack-arena-terra'].includes(r.role));
  if (panel.length === 3 && new Set(panel.map(r => r.model)).size === 1) {
    issue('WARN', 'single-model-arena', 'Arena', 'Use distinct available models for independent model coverage.');
  }
}
report.result = ['FAIL', 'WARN', 'UNKNOWN'].find(level => checks.some(c => c.level === level)) ?? 'PASS';
if (mode === 'status') {
  report.issues = checks.length;
}
console.log(JSON.stringify(report, null, 2));
if (report.result === 'FAIL') process.exitCode = 1;
