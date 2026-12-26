/** @vitest-environment jsdom */
/* eslint-disable no-script-url */
import { describe, it, expect } from 'vitest';
import {
  sanitizeInput,
  escapeHtml,
  safeJsonParse,
  sanitizeColor,
  sanitizeSafeUrl,
  safeCsvCell,
} from '../../src/utils/security-utils.js';

/**
 * XSS regression suite (Phase 5, Tier 1).
 *
 * Covers the utility-layer guarantees every rendered/imported field relies
 * on: attribute-safe escaping, executable-subtree stripping, color/URL
 * allowlists, CSV formula neutralization, and prototype-pollution-safe
 * parsing. Component-level render matrices are tracked as Tier 2.
 */

const XSS_PAYLOADS = [
  '<script>alert(1)</script>',
  '<img src=x onerror=alert(1)>',
  '<svg onload=alert(1)>',
  '<iframe src="https://evil.example"></iframe>',
  '<object data="x"></object>',
  '<embed src="x">',
  '<math><mtext><script>alert(1)</script></mtext></math>',
  '<style>body{display:none}</style>Visible',
  'javascript:alert(1)',
  'data:text/html,<script>alert(1)</script>',
  'vbscript:msgbox(1)',
];

describe('escapeHtml', () => {
  it('escapes characters that break out of quoted attributes', () => {
    expect(escapeHtml('" onmouseover="alert(1)')).toBe(
      '&quot; onmouseover=&quot;alert(1)'
    );
    expect(escapeHtml("' onclick='alert(1)")).toBe(
      '&#39; onclick=&#39;alert(1)'
    );
  });

  it('escapes text-node metacharacters', () => {
    expect(escapeHtml('<b>bold</b> & "quotes" \'apos\'')).toBe(
      '&lt;b&gt;bold&lt;/b&gt; &amp; &quot;quotes&quot; &#39;apos&#39;'
    );
  });

  it('produces output with no executable markup for every payload', () => {
    XSS_PAYLOADS.forEach(payload => {
      const escaped = escapeHtml(payload);
      // Escaped output must contain no live tag openers at all — any
      // remaining text (incl. 'onerror=') is inert character data.
      expect(escaped).not.toContain('<');
      expect(escaped).not.toContain('>');
    });
  });

  it('is safe when interpolated into a quoted HTML attribute', () => {
    const hostile = 'x" autofocus onfocus="alert(1)';
    const attr = `title="${escapeHtml(hostile)}"`;
    const div = document.createElement('div');
    div.innerHTML = `<span ${attr}>t</span>`;
    const span = div.querySelector('span');
    // The payload must remain inside the title attribute value.
    expect(span.getAttribute('title')).toBe(hostile);
    expect(span.hasAttribute('autofocus')).toBe(false);
    expect(span.hasAttribute('onfocus')).toBe(false);
  });

  it('passes through non-string input unchanged', () => {
    expect(escapeHtml(null)).toBe(null);
    expect(escapeHtml(42)).toBe(42);
  });
});

describe('sanitizeInput', () => {
  it('removes script/style/iframe/svg/math subtrees including their body text', () => {
    expect(sanitizeInput('<script>alert("XSS")</script>Hello')).toBe('Hello');
    expect(sanitizeInput('<style>body{color:red}</style>Text')).toBe('Text');
    expect(sanitizeInput('<svg onload=alert(1)><text>x</text></svg>Ok')).toBe(
      'Ok'
    );
    expect(
      sanitizeInput('<iframe src="https://evil.example">fallback</iframe>Hi')
    ).toBe('Hi');
  });

  it('preserves legitimate text including entities and unicode', () => {
    expect(sanitizeInput('A & B <coupon>')).toBe('A & B ');
    expect(sanitizeInput('Café — naïve Übergröß')).toBe(
      'Café — naïve Übergröß'
    );
    expect(sanitizeInput('Продукты и обед')).toBe('Продукты и обед');
  });

  it('strips remaining tags and control characters', () => {
    expect(sanitizeInput('a\x00b\x07c')).toBe('abc');
    expect(sanitizeInput('<b>not bold</b>')).toBe('not bold');
  });

  it('enforces the length limit after sanitizing', () => {
    expect(sanitizeInput('x'.repeat(500), 100)).toHaveLength(100);
    expect(sanitizeInput(`<script>${'y'.repeat(500)}</script>`, 50)).toBe('');
  });

  it('passes through non-string input unchanged', () => {
    expect(sanitizeInput(null)).toBe(null);
    expect(sanitizeInput(123)).toBe(123);
  });
});

describe('sanitizeColor', () => {
  it('accepts standard CSS color forms', () => {
    const valid = [
      '#fff',
      '#22C55E',
      '#ff000080',
      '#a1b2c3d4',
      'rgb(255, 0, 0)',
      'rgba(0, 0, 0, 0.5)',
      'hsl(240, 5%, 45%)',
      'hsla(120, 50%, 50%, 0.3)',
      'var(--color-primary)',
      'var(--tag-color)',
      'red',
      'rebeccapurple',
    ];
    valid.forEach(color => {
      expect(sanitizeColor(color, 'FALLBACK')).toBe(color.trim());
    });
  });

  it('rejects CSS breakout and scriptable payloads', () => {
    const invalid = [
      'red; background:url(javascript:alert(1))',
      'red;position:fixed;inset:0',
      'url(https://evil.example/x)',
      'expression(alert(1))',
      'javascript:alert(1)',
      '#zzz',
      'rgb(1,2,3);color:blue',
      'var(--x);background:url(//evil)',
      '',
      null,
      undefined,
      42,
      {},
    ];
    invalid.forEach(color => {
      expect(sanitizeColor(color, 'FALLBACK')).toBe('FALLBACK');
    });
  });

  it('defaults the fallback to an empty string', () => {
    expect(sanitizeColor('not-a-color')).toBe('');
    expect(sanitizeColor(undefined)).toBe('');
  });
});

describe('sanitizeSafeUrl', () => {
  it('allows https, http, and relative URLs', () => {
    const allowed = [
      'https://blinkbudget.netlify.app',
      'https://example.com/path?q=1#frag',
      'http://localhost:3000/x',
      '/dashboard',
      './relative/path',
      '../up/one',
      '#section',
      '?query=1',
      'reports/weekly',
    ];
    allowed.forEach(url => {
      expect(sanitizeSafeUrl(url)).toBe(url);
    });
  });

  it('rejects scriptable and non-web schemes', () => {
    const blocked = [
      'javascript:alert(1)',
      'JaVaScRiPt:alert(1)',
      'vbscript:msgbox(1)',
      'data:text/html,<script>alert(1)</script>',
      'data:image/png;base64,AAAA',
      'file:///etc/passwd',
      'ftp://evil.example/x',
      'blob:https://evil.example/uuid',
    ];
    blocked.forEach(url => {
      expect(sanitizeSafeUrl(url)).toBe('');
    });
  });

  it('rejects schemes smuggled with whitespace or control characters', () => {
    expect(sanitizeSafeUrl('java\tscript:alert(1)')).toBe('');
    expect(sanitizeSafeUrl('java\nscript:alert(1)')).toBe('');
    expect(sanitizeSafeUrl(' javascript:alert(1)')).toBe('');
  });

  it('handles empty and non-string input', () => {
    expect(sanitizeSafeUrl('')).toBe('');
    expect(sanitizeSafeUrl('   ')).toBe('');
    expect(sanitizeSafeUrl(null)).toBe('');
    expect(sanitizeSafeUrl(123)).toBe('');
  });
});

describe('safeCsvCell', () => {
  it('neutralizes spreadsheet formula prefixes', () => {
    const formulas = [
      "=CMD|'/C calc'!A0",
      '+1+1',
      '@SUM(A1:A9)',
      '-2+3+cmd',
      '\t=1+1',
      '\r=1+1',
      '\n=1+1',
      ' =1+1',
    ];
    formulas.forEach(formula => {
      expect(safeCsvCell(formula).startsWith("'")).toBe(true);
    });
  });

  it('preserves plain numbers including negatives', () => {
    expect(safeCsvCell('-42.50')).toBe('-42.50');
    expect(safeCsvCell('0')).toBe('0');
    expect(safeCsvCell(3.14)).toBe('3.14');
    expect(safeCsvCell(null)).toBe('');
    expect(safeCsvCell(undefined)).toBe('');
  });

  it('preserves ordinary text', () => {
    expect(safeCsvCell('Lunch at café')).toBe('Lunch at café');
    expect(safeCsvCell('A & B')).toBe('A & B');
    expect(safeCsvCell('Refund (in-store)')).toBe('Refund (in-store)');
  });
});

describe('safeJsonParse', () => {
  it('strips prototype-pollution keys at every depth', () => {
    const payload = JSON.stringify({
      safe: 'value',
      __proto__: { isAdmin: true },
      nested: {
        constructor: { prototype: { polluted: true } },
        arr: [{ __proto__: { deep: true } }, 'ok'],
      },
    });
    const result = safeJsonParse(payload);

    expect(result.safe).toBe('value');
    expect(Object.prototype.isAdmin).toBeUndefined();
    expect(Object.prototype.polluted).toBeUndefined();
    expect(Object.hasOwn(result, '__proto__')).toBe(false);
    expect(Object.hasOwn(result.nested, 'constructor')).toBe(false);
    expect(Object.hasOwn(result.nested.arr[0], '__proto__')).toBe(false);
    expect(result.nested.arr[1]).toBe('ok');
  });

  it('does not pollute when parsing a crafted __proto__ assignment', () => {
    const result = safeJsonParse('{"__proto__":{"polluted":"yes"},"a":1}');
    expect(result.a).toBe(1);
    expect({}.polluted).toBeUndefined();
    expect(Object.prototype.polluted).toBeUndefined();
  });

  it('returns null for malformed JSON and non-strings', () => {
    expect(safeJsonParse('{"incomplete": json')).toBeNull();
    expect(safeJsonParse('')).toBeNull();
    expect(safeJsonParse(null)).toBeNull();
    expect(safeJsonParse(undefined)).toBeNull();
    expect(safeJsonParse(42)).toBeNull();
  });

  it('parses valid JSON including primitives and arrays', () => {
    expect(safeJsonParse('{"a":1}')).toEqual({ a: 1 });
    expect(safeJsonParse('[1,2,3]')).toEqual([1, 2, 3]);
    expect(safeJsonParse('"text"')).toBe('text');
    expect(safeJsonParse('42')).toBe(42);
  });
});

describe('payload corpus end-to-end', () => {
  const MARKUP_PAYLOADS = [
    '<script>alert(1)</script>',
    '<img src=x onerror=alert(1)>',
    '<svg onload=alert(1)>',
    '<iframe src="https://evil.example"></iframe>',
    '<object data="x"></object>',
    '<embed src="x">',
    '<math><mtext><script>alert(1)</script></mtext></math>',
    '<style>body{display:none}</style>Visible',
  ];
  const URL_PAYLOADS = [
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
  ];

  it('escaped + sanitized markup output contains no executable tags', () => {
    const combined = [
      ...MARKUP_PAYLOADS,
      'normal note with & and "quotes"',
      'Café müller — Übergrößenträger',
    ];
    combined.forEach(payload => {
      const escaped = escapeHtml(payload);
      const sanitized = sanitizeInput(payload);
      const blob = `${escaped}|${sanitized}`;
      expect(blob).not.toMatch(/<script/i);
      expect(blob).not.toMatch(/<img/i);
      expect(blob).not.toMatch(/<svg/i);
      expect(blob).not.toMatch(/<iframe/i);
      expect(blob).not.toMatch(/<object/i);
      expect(blob).not.toMatch(/<embed/i);
      expect(blob).not.toMatch(/<math/i);
      expect(blob).not.toMatch(/<style/i);
    });
  });

  it('URL payloads are rejected by sanitizeSafeUrl', () => {
    URL_PAYLOADS.forEach(payload => {
      expect(sanitizeSafeUrl(payload)).toBe('');
    });
  });
});
