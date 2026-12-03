// Publishing = build -> (optionally commit + push the source) -> force-push dist/ to the Pages branch.
// Authentication is whatever git is already configured with on THIS computer (credential manager, SSH key, gh login).
// Nothing is ever stored in the project or sent to the browser. An optional GITHUB_TOKEN env var is supported for HTTPS remotes.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildSite } from '../src/build.js';

const TOKEN = () => process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';

export const redact = (s) => {
  let out = String(s || '').replace(/(https?:\/\/)[^@/\s]+@/g, '$1***@');
  const t = TOKEN();
  if (t) out = out.split(t).join('***');
  return out;
};

function run(cmd, args, { cwd, extraArgs = [] } = {}) {
  return new Promise((resolve) => {
    execFile(cmd, [...extraArgs, ...args], { cwd, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' }, maxBuffer: 16 * 1024 * 1024, timeout: 180000 }, (err, stdout, stderr) => {
      resolve({ code: err ? (typeof err.code === 'number' ? err.code : 1) : 0, missing: err?.code === 'ENOENT', stdout: stdout || '', stderr: stderr || '' });
    });
  });
}
const git = (args, opts) => run('git', args, opts);

const authArgs = (remote) => {
  const t = TOKEN();
  if (!t || !/^https:\/\//.test(remote)) return [];
  const b64 = Buffer.from(`x-access-token:${t}`).toString('base64');
  return ['-c', `http.extraheader=AUTHORIZATION: basic ${b64}`];
};

export function pagesUrl(remote, cname) {
  if (cname) return `https://${cname}/`;
  const m = String(remote || '').match(/github\.com[:/]([^/]+)\/([^/]+?)(?:\.git)?\/?$/);
  if (!m) return '';
  return m[2].toLowerCase() === `${m[1].toLowerCase()}.github.io` ? `https://${m[1]}.github.io/` : `https://${m[1]}.github.io/${m[2]}/`;
}

export async function gitStatus(root, site) {
  const v = await git(['--version']);
  if (v.missing) return { git: false };
  const inside = await git(['rev-parse', '--is-inside-work-tree'], { cwd: root });
  if (inside.code !== 0 || inside.stdout.trim() !== 'true') return { git: true, repo: false };
  const remote = (await git(['remote', 'get-url', 'origin'], { cwd: root })).stdout.trim();
  const branch = (await git(['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: root })).stdout.trim();
  const dirty = (await git(['status', '--porcelain', '--', 'content'], { cwd: root })).stdout.split('\n').filter(Boolean).length;
  return { git: true, repo: true, remote: redact(remote), hasRemote: !!remote, branch, dirty, pagesUrl: pagesUrl(remote, site?.publish?.cname), pagesBranch: site?.publish?.branch || 'gh-pages', tokenEnv: !!TOKEN() };
}

let busy = false;

/** @returns {Promise<{ok:boolean, log:string[], url?:string, error?:string, needs?:string}>} */
export async function publish(root, { message, commitSource } = {}) {
  if (busy) return { ok: false, log: [], error: 'A publish is already running.' };
  busy = true;
  const log = [];
  const say = (m) => log.push(redact(m));
  let tmp = null;
  try {
    const built = buildSite({ root });
    say(`Built ${built.pages} pages.`);
    built.warnings.forEach((w) => say(`warning: ${w}`));
    const site = JSON.parse(fs.readFileSync(path.join(root, 'content/site.json'), 'utf8'));
    const pub = { branch: 'gh-pages', commitSource: true, ...(site.publish || {}) };
    if (commitSource === undefined) commitSource = pub.commitSource;

    const st = await gitStatus(root, site);
    if (!st.git) return { ok: false, log, needs: 'git', error: 'Git is not installed (or not on PATH). Install it from https://git-scm.com and try again.' };
    if (!st.repo) return { ok: false, log, needs: 'repo', error: 'This folder is not a git repository yet. Run "git init" here, create an empty GitHub repository, then "git remote add origin <its URL>".' };
    if (!st.hasRemote) return { ok: false, log, needs: 'remote', error: 'No "origin" remote is set. Create an empty GitHub repository, then run: git remote add origin <its URL>' };
    const remote = (await git(['remote', 'get-url', 'origin'], { cwd: root })).stdout.trim();
    const auth = authArgs(remote);

    // identity for commits (fall back if the user never configured git)
    const nm = (await git(['config', 'user.name'], { cwd: root })).stdout.trim() || 'Portfolio Studio';
    const em = (await git(['config', 'user.email'], { cwd: root })).stdout.trim() || 'portfolio-studio@users.noreply.github.com';
    const ident = ['-c', `user.name=${nm}`, '-c', `user.email=${em}`];

    if (commitSource) {
      await git(['add', '--', 'content'], { cwd: root });
      const changed = await git(['diff', '--cached', '--quiet', '--', 'content'], { cwd: root });
      if (changed.code === 1) {
        const c = await git(['commit', '-m', message || 'Update portfolio content', '--', 'content'], { cwd: root, extraArgs: ident });
        if (c.code !== 0) say(`warning: could not commit source: ${c.stderr || c.stdout}`);
        else {
          say('Committed content/ changes.');
          const p = await git(['push', 'origin', 'HEAD'], { cwd: root, extraArgs: auth });
          say(p.code === 0 ? 'Pushed source to origin.' : `warning: pushing source failed (the site deploy continues): ${p.stderr.trim().split('\n').slice(-2).join(' ')}`);
        }
      } else say('No source changes to commit.');
    }

    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pse-deploy-'));
    fs.cpSync(built.outDir, tmp, { recursive: true });
    const steps = [
      [['init', '-q']],
      [['checkout', '-q', '-b', pub.branch]],
      [['add', '-A']],
      [['commit', '-q', '-m', `Deploy ${new Date().toISOString()}`], ident],
    ];
    for (const [args, extra] of steps) {
      const r = await git(args, { cwd: tmp, extraArgs: extra || [] });
      if (r.code !== 0) throw new Error(`git ${args[0]} failed: ${r.stderr || r.stdout}`);
    }
    const push = await git(['push', '--force', remote, `HEAD:refs/heads/${pub.branch}`], { cwd: tmp, extraArgs: auth });
    if (push.code !== 0) {
      const err = redact(push.stderr || push.stdout);
      const hint = /denied|authentication|could not read|403|401/i.test(err) ? '\nGit could not authenticate. Sign in to GitHub on this computer (e.g. "gh auth login", or push once from a terminal so the credential manager remembers you).' : '';
      return { ok: false, log, error: `Deploy push failed:\n${err.trim()}${hint}` };
    }
    say(`Deployed to branch "${pub.branch}".`);
    return { ok: true, log, url: pagesUrl(remote, site.publish?.cname), branch: pub.branch };
  } catch (e) {
    return { ok: false, log, error: redact(e.message) };
  } finally {
    busy = false;
    if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
  }
}
