import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_SOURCE = 'https://github.com/gabriellongshaw/arcade-platform.git';

const semver = tag => (/^v(\d+)\.(\d+)\.(\d+)$/.test(tag || '') ? tag.slice(1).split('.').map(Number) : null);

export function pickRelease(ref, tags) {
  const releases = tags.filter(semver).sort((a, b) => {
    const [x, y] = [semver(a), semver(b)];
    return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
  });
  if (ref === 'latest') return releases[releases.length - 1] || null;
  const range = /^v?(\d+)(?:\.(\d+))?$/.exec(ref || '');
  if (!range) return null;
  const matches = releases.filter(t => {
    const v = semver(t);
    return v[0] === Number(range[1]) && (range[2] === undefined || v[1] === Number(range[2]));
  });
  return matches[matches.length - 1] || null;
}

const withToken = (source, token) => (token && /^https:\/\/github\.com\//.test(source) ? source.replace('https://', `https://x-access-token:${token}@`) : source);

function main() {
  const root = resolve('.');
  const args = process.argv.slice(2);
  const flag = name => args.includes(name);
  const value = name => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
  const read = file => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null);

  const settings = read(join(root, 'platform.json')) || {};
  const lock = read(join(root, 'platform.lock.json'));
  const deploy = flag('--deploy') || Boolean(process.env.VERCEL || process.env.CI);
  const source = value('--source') || settings.source || (lock && lock.platform && lock.platform.source) || DEFAULT_SOURCE;
  const wanted = flag('--latest') ? 'latest' : value('--ref') || settings.ref || 'latest';
  const kind = settings.kind === 'site' ? 'site' : 'game';

  if (flag('--if-missing') && lock && !flag('--from')) process.exit(0);

  const run = (cmd, argv, opts = {}) => spawnSync(cmd, argv, { encoding: 'utf8', stdio: opts.stdio || 'pipe', ...opts });
  let dir = value('--from');
  let temp = null;
  let ref = wanted;

  if (!dir) {
    const url = withToken(source, process.env.PLATFORM_TOKEN);
    const fail = message => {
      if (!deploy && lock) {
        console.warn(`${message}\nUsing the platform files already here (${lock.platform && lock.platform.version}).`);
        process.exit(0);
      }
      console.error(message);
      process.exit(1);
    };
    const listing = run('git', ['ls-remote', '--tags', '--refs', url]);
    if (listing.status !== 0) fail(`Could not reach the platform at ${source}.`);
    const tags = (listing.stdout || '').split('\n').map(l => l.split('refs/tags/')[1]).filter(Boolean);
    const release = pickRelease(wanted, tags);
    if (/^(latest|v?\d+(\.\d+)?)$/.test(wanted) && !release) fail(`The platform has no release matching "${wanted}".`);
    ref = release || wanted;
    temp = mkdtempSync(join(tmpdir(), 'platform-'));
    const clone = run('git', ['clone', '--quiet', '--depth', '1', '--branch', ref, url, temp]);
    if (clone.status !== 0) {
      rmSync(temp, { recursive: true, force: true });
      fail(`Could not fetch platform ${ref} from ${source}.\n${(clone.stderr || '').replace(/x-access-token:[^@]+@/g, '')}`);
    }
    dir = temp;
  }

  const tool = join(resolve(dir), kind === 'site' ? 'tools/sync-site.mjs' : 'tools/sync.mjs');
  const forward = ['--deploy', '--check', '--force', '--untrack'].filter(flag);
  if (deploy && !forward.includes('--deploy')) forward.push('--deploy');
  const result = spawnSync(process.execPath, [tool, root, '--ref', ref, '--source', source, ...forward], { stdio: 'inherit' });
  if (temp) rmSync(temp, { recursive: true, force: true });
  process.exit(result.status === null ? 1 : result.status);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();