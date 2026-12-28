import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync, readdirSync } from 'fs';
import { join } from 'path';

// Every stylesheet under src/styles, so a guard added here covers files that
// are imported outside main.css (critical.css via index.html, hero.css via
// LandingView.js, integrity-report.css via IntegrityReport.js).
const collectStyleSheets = dir =>
  readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const entryPath = join(dir, entry.name);
    if (entry.isDirectory()) return collectStyleSheets(entryPath);
    return entry.name.endsWith('.css') ? [entryPath] : [];
  });

// Every file under a directory, recursively. Used to derive the corpus of class
// names that JS/HTML can actually reference.
const collectFiles = dir =>
  readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const entryPath = join(dir, entry.name);
    if (entry.isDirectory()) return collectFiles(entryPath);
    return [entryPath];
  });

// Normalise a keyframes body so two definitions compare by *meaning* rather than
// by formatting: whitespace collapsed, declarations reordered, and the `from` /
// `to` keywords canonicalised to their percentage equivalents. CSS defines
// `from` as `0%` and `to` as `100%`, so `@keyframes spin` written with keywords
// and written with percentages animate identically and must not read as a
// conflict.
const KEYWORD_OFFSETS = { from: '0%', to: '100%' };

const normaliseKeyframesBody = body =>
  body
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('}')
    .map(block => {
      const selector = (block.match(/^[^{]*/) || [''])[0]
        .trim()
        .split(',')
        .map(part => KEYWORD_OFFSETS[part.trim()] || part.trim())
        .sort()
        .join(',');
      const declarations = (block.match(/\{([\s\S]*)/)?.[1] || '')
        .split(';')
        .map(d => d.trim().replace(/\s+/g, ' '))
        .filter(Boolean)
        .sort()
        .join(';');
      return `${selector} => ${declarations}`;
    })
    .join(' | ');

describe('CSS Architecture Foundation', () => {
  const stylesDir = 'src/styles';

  it('should have all required directory structure', () => {
    const requiredDirs = ['components', 'utilities'];

    requiredDirs.forEach(dir => {
      expect(existsSync(join(stylesDir, dir))).toBe(true);
    });
  });

  it('should have core style files', () => {
    const coreFiles = ['tokens.css', 'base.css', 'mobile.css', 'main.css'];

    coreFiles.forEach(file => {
      expect(existsSync(join(stylesDir, file))).toBe(true);
    });
  });

  it('should have proper import structure in main.css', () => {
    const mainCss = readFileSync(join(stylesDir, 'main.css'), 'utf-8');

    // Check that imports are in correct order by verifying their positions
    const imports = [
      "@import './tokens.css'",
      "@import './base.css'",
      "@import './components/ui.css'",
      "@import './mobile.css'",
      "@import './utilities/view-styles.css'",
    ];

    let lastIndex = -1;
    imports.forEach(importStr => {
      const currentIndex = mainCss.indexOf(importStr);
      expect(currentIndex).toBeGreaterThan(-1);
      expect(currentIndex).toBeGreaterThan(lastIndex);
      lastIndex = currentIndex;
    });
  });

  /**
   * Regression guard for the critical.css/tokens.css token drift.
   *
   * critical.css is the only render-blocking stylesheet (index.html loads it
   * synchronously; main.css arrives via async preload), so it must declare the
   * same custom-property values tokens.css will later overwrite. When the two
   * disagreed (--container-max-width 480 vs 600px, --spacing-md 16 vs 12px,
   * --spacing-lg 24 vs 16px), every load painted with the critical values and
   * then reflowed when tokens.css arrived — a guaranteed layout shift.
   *
   * Comparison resolves single-token var() aliases (tokens.css defines
   * --color-primary as var(--color-primary-500)) and ignores whitespace, since
   * the two files format identical values differently. Color tokens that
   * legitimately differ textually are still compared after alias resolution.
   */
  it('keeps critical.css custom-property values identical to tokens.css', () => {
    const stripComments = css => css.replace(/\/\*[\s\S]*?\*\//g, '');
    const declarations = css => {
      const map = new Map();
      for (const match of stripComments(css).matchAll(
        /(--[a-z0-9-]+)\s*:\s*([^;]+);/g
      )) {
        map.set(match[1], match[2]);
      }
      return map;
    };
    const squash = value => value.replace(/\s+/g, '');
    const resolveAlias = (map, name, depth = 0) => {
      const raw = map.get(name);
      if (raw === undefined || depth > 5) return raw;
      const alias = raw.trim().match(/^var\(\s*(--[\w-]+)\s*\)$/);
      return alias ? resolveAlias(map, alias[1], depth + 1) : raw;
    };

    const critical = declarations(
      readFileSync(join(stylesDir, 'critical.css'), 'utf-8')
    );
    const tokens = declarations(
      readFileSync(join(stylesDir, 'tokens.css'), 'utf-8')
    );

    const mismatches = [];
    for (const name of critical.keys()) {
      const tokenValue = tokens.get(name);
      if (tokenValue === undefined) continue;
      const criticalValue = squash(resolveAlias(critical, name) ?? '');
      const expectedValue = squash(resolveAlias(tokens, name) ?? '');
      if (criticalValue !== expectedValue) {
        mismatches.push(
          `${name}: critical.css=${critical.get(name).trim()} tokens.css=${tokenValue.trim()}`
        );
      }
    }

    expect(mismatches).toEqual([]);
  });

  it('should have CSS custom properties defined in tokens', () => {
    const tokensCss = readFileSync(join(stylesDir, 'tokens.css'), 'utf-8');

    // Check for key CSS custom properties
    expect(tokensCss).toContain('--color-primary');
    expect(tokensCss).toContain('--color-background');
    expect(tokensCss).toContain('--font-body');
    expect(tokensCss).toContain('--font-size-base');
    expect(tokensCss).toContain('--spacing-lg');
  });

  /**
   * Regression guard for todo/ai-slop-report.md #4.1 (Round 2).
   *
   * `ui.css` and `mobile.css` both defined `@keyframes slideUp` with opposite
   * meanings. `main.css` imports mobile.css *after* ui.css, so the entrance
   * keyframes won the cascade, the exit keyframes were purged from the
   * production bundle, and the Settings advanced panel lost its close animation.
   *
   * Only *conflicting* definitions are rejected. Byte-identical repeats (`spin`
   * is defined in four files, `fadeIn` in two) are harmless duplication tracked
   * separately as findings #4.5/#4.6, so this guard stays green while that
   * cleanup is outstanding and still blocks the defect class that bites.
   */
  it('never defines the same @keyframes name twice with conflicting bodies', () => {
    const keyframesPattern =
      /@keyframes\s+([A-Za-z0-9_-]+)\s*\{([\s\S]*?)\n\}/g;
    const seen = new Map();
    const conflicts = [];

    for (const file of collectStyleSheets(stylesDir)) {
      const css = readFileSync(file, 'utf-8');
      let match;
      while ((match = keyframesPattern.exec(css)) !== null) {
        const [, name, rawBody] = match;
        const body = normaliseKeyframesBody(rawBody);
        const locations = seen.get(name) || new Map();

        for (const [otherBody, otherFiles] of locations) {
          if (otherBody !== body) {
            conflicts.push(
              `@keyframes ${name} conflicts: ${[...otherFiles, file].join(' vs ')}`
            );
          }
        }

        if (!locations.has(body)) locations.set(body, []);
        locations.get(body).push(file);
        seen.set(name, locations);
      }
    }

    expect(conflicts).toEqual([]);
  });

  /**
   * The other half of the #4.1 fix, and the half that carries the user-visible
   * symptom. `SettingsView` drops `--visible` — the only other rule that declares
   * `display: block` — in the same tick it starts the close. If the close rule
   * does not supply a display of its own, the panel falls straight back to the
   * base `.advanced-settings-section { display: none }` and the exit animation is
   * never observable, however correct the keyframes are.
   *
   * Paired with `tests/views/settings-advanced-toggle.test.js`, which proves the
   * JS actually parks the panel in the `--closing` state awaiting this rule.
   * Neither test alone can see the whole chain.
   */
  it('keeps the advanced-settings close state displayed so the exit animation runs', () => {
    const uiCss = readFileSync(join(stylesDir, 'components/ui.css'), 'utf-8');
    // Comments are stripped first: this rule's own comment explains the
    // `display: block` requirement, and matching against raw text would let the
    // prose satisfy an assertion about the declaration.
    const closingRule = uiCss
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .match(/\.advanced-settings-section--closing\s*\{([^}]*)\}/);

    expect(closingRule).not.toBeNull();
    expect(closingRule[1]).toMatch(/(^|;)\s*display:\s*block/);
  });

  /**
   * Regression guard for todo/ai-slop-report.md #7.1 (Round 2), re-scoped from
   * "consistency-only" to a real defect.
   *
   * `postcss-custom-media` only resolves the *parenthesised* reference form:
   *
   *   @media (--md) { ... }  ->  @media (min-width: 768px) { ... }   resolved
   *   @media --md   { ... }  ->  @media --md { ... }                 passed through
   *
   * The paren-less form is not a recognised custom-media reference, so it
   * survives into the production bundle as an invalid media query that browsers
   * discard. 22 such blocks were shipping dead: desktop `h1`/`h2` never scaled
   * up, the dashboard stat grid never went multi-column, and `.mobile-back-btn`
   * was never hidden on desktop.
   *
   * Every file here is individually valid CSS, so ESLint, Stylelint and the
   * rest of this suite stayed green throughout — only reading the concatenated
   * production stylesheet reveals it. That is why the assertion is on the
   * *source* form: the build's emitted text is minified and hashed, so pinning
   * a dist artefact here would break on every rebuild. A source-level ban is
   * the durable form of the same check.
   */
  it('never uses the paren-less custom media reference form', () => {
    // Matches `@media --md {`, but not `@media (--md) {`.
    const bareCustomMedia = /@media\s+--[\w-]+\s*\{/g;
    const offenders = [];

    for (const file of collectStyleSheets(stylesDir)) {
      const css = readFileSync(file, 'utf-8');
      let match;
      while ((match = bareCustomMedia.exec(css)) !== null) {
        const line = css.slice(0, match.index).split('\n').length;
        offenders.push(`${file}:${line} -> ${match[0].trim()}`);
      }
    }

    expect(offenders).toEqual([]);
  });

  /**
   * Regression guard for the #4.2 dead-selector purge.
   *
   * "No grep hits in any .js/.html" is NOT proof a selector is unused. This app
   * builds class names at runtime from template literals — `toast-${type}`,
   * `btn-${opts.size}`, `skeleton-${sectionName}` — so those selectors have no
   * literal reference anywhere and a naive scan reports them dead. Acting on that
   * scan would have deleted the background/colour rules behind every toast and
   * button variant.
   *
   * The purge therefore excluded every selector whose name could be produced by
   * an interpolation. This test makes that exclusion self-maintaining: it
   * derives the runtime-constructed prefixes from the JS under src/ and fails
   * if any stylesheet still defines a selector that has no literal reference
   * *and* cannot be produced by a template literal. That is the exact set a
   * future dead-CSS sweep would delete, so it is the set a human must look at.
   *
   * Related, and worth knowing when reading dist/: PurgeCSS drops many of these
   * selectors from the production bundle anyway, because no surviving CSS rule
   * or literal string references them. That is a pre-existing gap in the
   * safelist in vite.config.js, unchanged by this purge — verified by building
   * the pre-purge tree and getting the same counts.
   */
  it('only defines unreferenced selectors that a template literal can produce', () => {
    const jsFiles = collectFiles('src').filter(file => file.endsWith('.js'));
    const runtimePrefixes = new Set();

    for (const file of jsFiles) {
      const source = readFileSync(file, 'utf-8');
      // `prefix-${expr}` — only the literal head is knowable statically.
      for (const [, literal] of source.matchAll(/`([^`]*\$\{[^`]*`)/g)) {
        // A literal can hold several interpolations (`a-${x} b-${y}`); each
        // one contributes its own static head, e.g. `period-arrow--${dir}`.
        for (const match of literal.matchAll(
          /([A-Za-z][\w-]*[-_])(?=\$\{)/g
        )) {
          runtimePrefixes.add(match[1]);
        }
      }
      for (const [, prefix] of source.matchAll(
        /classList\.(?:add|remove|toggle)\(\s*'([a-z-]+[-_])/g
      )) {
        runtimePrefixes.add(prefix);
      }
    }

    expect(runtimePrefixes.size).toBeGreaterThan(0);

    // Every literal class name used anywhere outside CSS. Matching the token
    // itself (rather than trying to parse className/classList idioms) is
    // deliberately generous: a false "referenced" only weakens this guard,
    // while a false "unreferenced" would demand a baseline entry for a live
    // selector.
    const referenced = new Set();
    for (const file of [
      ...collectFiles('src'),
      ...collectFiles('tests'),
      'index.html',
    ]) {
      if (!/\.(js|html)$/.test(file)) continue;
      const source = readFileSync(file, 'utf-8');
      for (const token of source.match(/[A-Za-z][\w-]*/g) || []) {
        if (/^(?:[a-z][\w-]*)$/.test(token)) referenced.add(token);
      }
    }

    // Selectors defined in CSS that nothing references literally.
    const unreferenced = [];
    for (const file of collectStyleSheets(stylesDir)) {
      const css = readFileSync(file, 'utf-8').replace(/\/\*[\s\S]*?\*\//g, '');
      const defined = new Set();
      for (const block of css.match(/[^{}]+\{[^{}]*\}/g) || []) {
        const selector = block.slice(0, block.indexOf('{'));
        if (selector.trim().startsWith('@keyframes')) continue;
        for (const [, name] of selector.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) {
          defined.add(name);
        }
      }
      for (const name of defined) {
        if (!referenced.has(name)) unreferenced.push(name);
      }
    }

    // A selector with no literal reference is legitimate only if a template
    // literal can still produce it at runtime. Anything else is either a live
    // selector a purge nearly removed, or a genuinely dead rule — both need a
    // human to look, which is exactly what this assertion forces.
    const unexplained = unreferenced.filter(
      name => ![...runtimePrefixes].some(prefix => name.startsWith(prefix))
    );

    expect([...new Set(unexplained)].sort()).toEqual([]);
  });
});
