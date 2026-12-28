// Stop hook: type check + full tests before Claude may finish. Exit 2 = keep working.
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { stripVTControlCharacters } from 'node:util';

const CODE = ['claww app/app', 'claww app/supabase/functions', 'claww app/database'];
const LIMIT_MS = 150_000;
const say = (systemMessage) => console.log(JSON.stringify({ systemMessage }));

function run(label, app, args) {
  return new Promise((done) => {
    const child = spawn(process.execPath, args, { cwd: app });
    let out = '';
    let timedOut = false;
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    const timer = setTimeout(() => {
      timedOut = true;
      // Windows: child.kill() would leave vitest's workers running.
      if (process.platform === 'win32') spawn('taskkill', ['/T', '/F', '/PID', String(child.pid)]);
      else child.kill('SIGKILL');
    }, LIMIT_MS);
    child.on('error', (e) => (out += e.message));
    child.on('close', (code) => {
      clearTimeout(timer);
      done({ label: timedOut ? `${label} (timed out after ${LIMIT_MS / 1000} s)` : label, ok: code === 0 && !timedOut, out: stripVTControlCharacters(out).trim() });
    });
  });
}

async function main() {
  let input = {};
  try { input = JSON.parse(readFileSync(0, 'utf8')) ?? {}; } catch { /* bad or empty JSON */ }

  // A builder is still mid-edit: check when it is done.
  if (input.background_tasks?.some((t) => t.status === 'running' && ['subagent', 'workflow', 'teammate'].includes(t.type))) return;

  const git = (cwd, ...args) => execFileSync('git', args, { cwd, maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  const toplevel = (cwd) => git(cwd, 'rev-parse', '--show-toplevel').toString().trim();
  // cwd may be a worktree, so it comes first.
  let root;
  try { root = toplevel(input.cwd || process.env.CLAUDE_PROJECT_DIR); } catch { root = toplevel(process.env.CLAUDE_PROJECT_DIR); }
  const app = join(root, 'claww app', 'app');
  if (!existsSync(join(app, 'package.json'))) return;

  const hash = createHash('sha256');
  hash.update(git(root, 'ls-tree', 'HEAD', '--', ...CODE));
  hash.update(git(root, 'diff', 'HEAD', '--binary', '--', ...CODE));
  for (const file of git(root, 'ls-files', '--others', '--exclude-standard', '-z', '--', ...CODE).toString().split('\0').filter(Boolean)) {
    hash.update(file).update(readFileSync(join(root, file)));
  }
  const print = hash.digest('hex');
  const passed = resolve(root, git(root, 'rev-parse', '--git-path', 'claww-check-passed').toString().trim());
  if (existsSync(passed) && readFileSync(passed, 'utf8') === print) return;

  if (!existsSync(join(app, 'node_modules'))) return say(`CLAWW checks skipped: no node_modules. Run "npm ci" in "${app}".`);

  const results = await Promise.all([
    run('Type check', app, ['node_modules/typescript/bin/tsc', '--noEmit']),
    run('Tests', app, ['node_modules/vitest/vitest.mjs', 'run', '--maxWorkers=4', '--reporter=dot']),
  ]);
  const failed = results.filter((r) => !r.ok);
  if (!failed.length) return writeFileSync(passed, print);

  const room = Math.floor(6000 / failed.length);
  // tsc puts the first error at the top, vitest puts its failures at the bottom.
  const report = failed.map((r) => `${r.label} FAILED:\n${r.label.startsWith('Type') ? r.out.slice(0, room) : r.out.slice(-room)}`).join('\n\n');
  if (input.stop_hook_active) return say(`CLAWW checks still fail:\n${report}`);
  process.stderr.write(`${report}\n\nFix it. If this turn did not cause it, tell the owner instead of hiding it. Never weaken or skip a test to get past this.\n`);
  process.exitCode = 2;
}

// The hook's own crash must not trap Claude.
main().catch((e) => say(`CLAWW check hook could not run: ${e.message}`));
