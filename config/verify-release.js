/**
 * Release Verification Script
 *
 * Post-build security gate run in CI right after `yarn run build`.
 * Fails the build if the production bundle or deploy config regresses on
 * the security invariants enforced by the hardening plan:
 *
 *   - no sourcemaps shipped in dist/
 *   - service worker never caches Firebase/API endpoints, CDN scripts,
 *     or the no-store recovery pages
 *   - zero references to removed telemetry analytics
 *     (googletagmanager.com, google-analytics.com, gtag,
 *     VITE_FIREBASE_MEASUREMENT_ID, firebase/analytics)
 *   - no wildcard proxy targets or Node/Yarn version drift in netlify.toml
 *   - no inline event handlers or inline <script> in index.html
 *
 * On success, writes dist-manifest-sha256.txt (SHA-256 of every shipped
 * file plus an overall digest) as a release checksum artifact.
 *
 * Usage: node scripts/verify-release.js   (requires `yarn run build` first)
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.join(__dirname, '..');

const DIST_DIR = path.join(projectRoot, 'dist');
const MANIFEST_PATH = path.join(projectRoot, 'dist-manifest-sha256.txt');

// Extensions whose contents are text and safe to scan for banned strings.
// Binary assets (png/ico/woff2) are excluded — compressed bytes could
// coincidentally contain an ASCII needle and produce false positives.
const TEXT_EXTENSIONS = new Set([
  '.js',
  '.mjs',
  '.css',
  '.html',
  '.json',
  '.webmanifest',
  '.txt',
  '.xml',
  '.svg',
]);

const TELEMETRY_PATTERNS = [
  /googletagmanager\.com/i,
  /google-analytics\.com/i,
  /\bgtag\b/,
  /VITE_FIREBASE_MEASUREMENT_ID/,
  /firebase\/analytics/,
];

// @firebase/app legitimately embeds an allowlist of script URLs Firebase is
// permitted to load (including the gtag.js URL) and component-name constants
// like '@firebase/analytics' for its provider registry. That vendor chunk
// (assets/firebase-*.js) can only contain Firebase SDK code — application
// code never lands there — so it is exempt from the generic telemetry scan.
// Instead it gets a stricter check below for real analytics implementation
// markers, which would prove @firebase/analytics actually got bundled.
const FIREBASE_CHUNK_PATTERN = /^dist\/assets\/firebase[.-][^/]*\.js$/;
const FIREBASE_ANALYTICS_IMPL_PATTERNS = [
  /google-analytics\.com\/g\/collect/i,
  /app_measurement/,
  /dataLayer/,
  /gtag\s*\(/,
  /window\.gtag/,
];

const SW_BANNED_PATTERNS = [
  /firebaseio\.com/i,
  /firestore\.googleapis\.com/i,
  /identitytoolkit/i,
  /cdn\.jsdelivr\.net/i,
  /recovery\.(html|js|css)/,
];

const failures = [];
const fail = message => {
  failures.push(message);
  console.error(`❌ ${message}`);
};

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      yield* walk(full);
    } else {
      yield full;
    }
  }
}

function readTextSafe(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

function checkDist() {
  if (!fs.existsSync(DIST_DIR)) {
    fail('dist/ does not exist — run `yarn run build` first.');
    return [];
  }

  const files = [...walk(DIST_DIR)];
  const manifestLines = [];
  const overallHash = crypto.createHash('sha256');

  for (const file of files) {
    const rel = path.relative(projectRoot, file).split(path.sep).join('/');
    const content = fs.readFileSync(file);
    const digest = crypto.createHash('sha256').update(content).digest('hex');
    manifestLines.push(`${digest}  ${rel}`);
    overallHash.update(rel).update('\0').update(content).update('\0');

    if (file.endsWith('.map')) {
      fail(`Sourcemap shipped in dist: ${rel}`);
      continue;
    }

    if (!TEXT_EXTENSIONS.has(path.extname(file).toLowerCase())) {
      continue;
    }

    const text = content.toString('utf8');

    if (FIREBASE_CHUNK_PATTERN.test(rel)) {
      for (const pattern of FIREBASE_ANALYTICS_IMPL_PATTERNS) {
        if (pattern.test(text)) {
          fail(
            `Firebase analytics implementation bundled (${pattern}) in ${rel}`
          );
        }
      }
    } else {
      for (const pattern of TELEMETRY_PATTERNS) {
        if (pattern.test(text)) {
          fail(`Telemetry reference (${pattern}) found in ${rel}`);
        }
      }
    }

    if (path.basename(file) === 'sw.js') {
      // Workbox serializes RegExp urlPatterns/denylists with escaped dots
      // (e.g. `firestore\.googleapis\.com`), which the plain-hostname
      // patterns below would not match. Normalize `\.` -> `.` first so a
      // banned endpoint written as a regex matcher is still rejected,
      // while literal hostnames (e.g. fonts.googleapis.com) keep passing.
      let normalized = text.replace(/\\\./g, '.');
      // NavigationRoute denylist entries are exclusion matchers, not cache
      // targets — a denylisted URL is precisely what the SW must NOT serve
      // (e.g. /recovery.html). Strip them before scanning or the
      // recovery-page guardrail false-positives on its own denylist.
      // Handles one level of nested [...] char classes inside the regexes.
      normalized = normalized.replace(
        /denylist:\[(?:\\.|[^\][\\]|\[[^\]]*\])*\]/g,
        'denylist:[]'
      );
      for (const pattern of SW_BANNED_PATTERNS) {
        if (pattern.test(normalized)) {
          fail(`Service worker caches/precaches banned target (${pattern})`);
        }
      }
    }
  }

  manifestLines.push(`${overallHash.digest('hex')}  dist-manifest-overall`);
  manifestLines.sort();
  return manifestLines;
}

function checkNetlifyToml() {
  const file = path.join(projectRoot, 'netlify.toml');
  const text = readTextSafe(file);
  if (text === null) {
    fail('netlify.toml not found.');
    return;
  }

  if (/https:\/\/:splat/.test(text)) {
    fail('netlify.toml contains a wildcard proxy target (https://:splat).');
  }

  for (const pattern of TELEMETRY_PATTERNS) {
    if (pattern.test(text)) {
      fail(`Telemetry reference (${pattern}) found in netlify.toml`);
    }
  }

  // Node/Yarn version parity across netlify.toml, .nvmrc, package.json,
  // and ci.yml — drift here has broken deploys before.
  const pkg = JSON.parse(readTextSafe(path.join(projectRoot, 'package.json')));
  const nvmrc = readTextSafe(path.join(projectRoot, '.nvmrc'))?.trim();
  const ci = readTextSafe(
    path.join(projectRoot, '.github', 'workflows', 'ci.yml')
  );

  const nodeMatch = text.match(/NODE_VERSION\s*=\s*"([^"]+)"/);
  const yarnMatch = text.match(/YARN_VERSION\s*=\s*"([^"]+)"/);

  if (!nodeMatch) {
    fail('netlify.toml is missing NODE_VERSION.');
  } else {
    const major = nodeMatch[1].split('.')[0];
    if (nvmrc && nvmrc !== nodeMatch[1] && nvmrc !== major) {
      fail(
        `.nvmrc (${nvmrc}) does not match netlify.toml NODE_VERSION (${nodeMatch[1]}).`
      );
    }
    const enginesMajor = (pkg.engines?.node || '').match(/(\d+)/)?.[1];
    if (enginesMajor && enginesMajor !== major) {
      fail(
        `package.json engines.node (${pkg.engines.node}) major does not match netlify.toml NODE_VERSION (${nodeMatch[1]}).`
      );
    }
    if (ci) {
      const ciVersions = [...ci.matchAll(/node-version:\s*([^\s]+)/g)].map(
        m => m[1]
      );
      for (const v of new Set(ciVersions)) {
        if (v !== nodeMatch[1] && v !== major) {
          fail(
            `ci.yml node-version (${v}) does not match netlify.toml NODE_VERSION (${nodeMatch[1]}).`
          );
        }
      }
    }
  }

  if (!yarnMatch) {
    fail('netlify.toml is missing YARN_VERSION.');
  } else {
    const pkgManagerMatch = (pkg.packageManager || '').match(/^yarn@(.+)$/);
    if (!pkgManagerMatch) {
      fail('package.json packageManager is not pinned to yarn.');
    } else if (pkgManagerMatch[1] !== yarnMatch[1]) {
      fail(
        `package.json packageManager yarn@${pkgManagerMatch[1]} does not match netlify.toml YARN_VERSION (${yarnMatch[1]}).`
      );
    }
  }
}

function checkIndexHtml() {
  const file = path.join(projectRoot, 'index.html');
  const text = readTextSafe(file);
  if (text === null) {
    fail('index.html not found.');
    return;
  }

  // Inline event handlers: <tag onload=..., onclick=..., etc.
  const inlineHandler = text.match(/<[^>]+\son[a-z]+\s*=/i);
  if (inlineHandler) {
    fail(
      `index.html contains an inline event handler: ${inlineHandler[0].slice(0, 80)}`
    );
  }

  // Inline <script> without a src attribute.
  const scriptTags = text.match(/<script\b[^>]*>/gi) || [];
  for (const tag of scriptTags) {
    if (!/\bsrc\s*=/i.test(tag)) {
      fail(`index.html contains an inline <script> tag: ${tag}`);
    }
  }
}

function main() {
  console.log('🔍 Running release verification...\n');

  checkNetlifyToml();
  checkIndexHtml();
  const manifestLines = checkDist();

  if (failures.length > 0) {
    console.error(
      `\n❌ Release verification failed (${failures.length} issue(s)).`
    );
    process.exit(1);
  }

  fs.writeFileSync(MANIFEST_PATH, `${manifestLines.join('\n')}\n`);
  console.log(
    `✅ Release verification passed. Wrote ${path.relative(projectRoot, MANIFEST_PATH)} (${manifestLines.length - 1} files hashed).`
  );
}

main();
