/**
 * Security utilities for BlinkBudget
 */

// Elements whose entire subtree must never contribute text content —
// <script>alert(1)</script>Hello would otherwise sanitize to 'alert(1)Hello'.
const BLOCKED_ELEMENTS = 'script,style,iframe,object,embed,svg,math';

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/**
 * Sanitizes input by stripping HTML tags, executable/hidden subtrees, and
 * control characters.
 * @param {string} input - The raw string input.
 * @param {number} maxLength - Maximum allowed length.
 * @returns {string} The sanitized string.
 */
export const sanitizeInput = (input, maxLength = 255) => {
  if (typeof input !== 'string') return input;

  // 1. Strip HTML via DOMParser (safer than innerHTML)
  try {
    const parser = new window.DOMParser();
    const doc = parser.parseFromString(input, 'text/html');
    doc.querySelectorAll(BLOCKED_ELEMENTS).forEach(el => el.remove());
    const sanitized = (doc.documentElement.textContent || '').replace(
      CONTROL_CHARS,
      ''
    );

    // 2. Enforce length limit
    return sanitized.length > maxLength
      ? sanitized.substring(0, maxLength)
      : sanitized;
  } catch {
    // Fallback for environments without DOMParser: remove blocked elements
    // (paired and self-closing) before stripping remaining tags.
    const withoutBlocked = input
      .replace(
        new RegExp(
          `<(${BLOCKED_ELEMENTS.replace(/,/g, '|')})\\b[^>]*>[\\s\\S]*?<\\/\\1\\s*>`,
          'gi'
        ),
        ''
      )
      .replace(
        new RegExp(
          `<(${BLOCKED_ELEMENTS.replace(/,/g, '|')})\\b[^>]*\\/?>`,
          'gi'
        ),
        ''
      );
    const sanitized = withoutBlocked
      .replace(/<[^>]*>?/gm, '')
      .replace(CONTROL_CHARS, '');
    return sanitized.length > maxLength
      ? sanitized.substring(0, maxLength)
      : sanitized;
  }
};

/**
 * Validates password strength.
 * Requirements: Min 8 characters, at least one letter and one number.
 * @param {string} password
 * @returns {{isValid: boolean, message: string}}
 */
export const validatePasswordStrength = password => {
  if (!password || password.length < 8) {
    return {
      isValid: false,
      message: 'Password must be at least 8 characters long.',
    };
  }

  const hasLetter = /[a-zA-Z]/.test(password);
  const hasNumber = /[0-9]/.test(password);

  if (!hasLetter || !hasNumber) {
    return {
      isValid: false,
      message: 'Password must contain at least one letter and one number.',
    };
  }

  return { isValid: true, message: '' };
};
/**
 * Safely parses JSON while preventing prototype pollution.
 * @param {string} jsonString - The JSON string to parse.
 * @returns {any} The parsed object or null if parsing fails.
 */
export const safeJsonParse = jsonString => {
  if (typeof jsonString !== 'string') return null;

  try {
    const parsed = JSON.parse(jsonString);

    // Recursively sanitize the parsed object to prevent prototype pollution
    const sanitize = obj => {
      if (obj === null || typeof obj !== 'object') return obj;

      if (Array.isArray(obj)) {
        return obj.map(sanitize);
      }

      const sanitized = {};
      // Object.keys only yields own enumerable properties — inherited
      // prototype members can never leak into the result.
      for (const key of Object.keys(obj)) {
        // Skip dangerous prototype properties
        if (
          key === '__proto__' ||
          key === 'constructor' ||
          key === 'prototype'
        ) {
          continue;
        }
        sanitized[key] = sanitize(obj[key]);
      }
      return sanitized;
    };

    return sanitize(parsed);
  } catch (error) {
    console.error('[Security] Failed to parse JSON:', error);
    return null;
  }
};

/**
 * True only for the JSON `null` literal with optional surrounding JSON
 * whitespace (space, tab, CR, LF). JS trim() also strips NBSP and other
 * Unicode whitespace that JSON.parse rejects, so it cannot be used here.
 * @param {string} value - The raw string to check.
 * @returns {boolean}
 */
export const isJsonNullLiteral = value =>
  typeof value === 'string' &&
  value.replace(/^[\t\n\r ]+|[\t\n\r ]+$/g, '') === 'null';

/**
 * Escapes HTML special characters to prevent XSS attacks.
 * Escapes both text-node and quoted-attribute contexts (& < > " ').
 * @param {string} text - The text to escape.
 * @returns {string} The escaped HTML-safe string.
 */
export const escapeHtml = text => {
  if (typeof text !== 'string') return text;

  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

// Strict color shapes: hex, numeric functional notation, a CSS var()
// reference, or a plain CSS named color. Anything containing ; { } url(
// expression( or other CSS syntax fails all of these and falls back.
const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
// The character class already includes \s, so no separate \s* quantifiers —
// their ambiguity caused quadratic backtracking on whitespace-heavy input.
const FUNCTIONAL_COLOR_RE =
  /^(?:rgb|rgba|hsl|hsla)\([0-9a-zA-Z.,%\s()/+-]*\)$/i;
const CSS_VAR_COLOR_RE = /^var\(--[a-zA-Z0-9_-]+\)$/;
const NAMED_COLOR_RE = /^[a-zA-Z]+$/;

/**
 * Validates a CSS color value before it reaches inline styles or SVG
 * attributes. Rejects CSS breakout payloads (e.g. `red; background:url(...)`).
 * @param {*} value - Candidate color value.
 * @param {string} [fallback=''] - Value returned when `value` is unsafe.
 * @returns {string} A safe color string or the fallback.
 */
export const sanitizeColor = (value, fallback = '') => {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (
    HEX_COLOR_RE.test(trimmed) ||
    FUNCTIONAL_COLOR_RE.test(trimmed) ||
    CSS_VAR_COLOR_RE.test(trimmed) ||
    NAMED_COLOR_RE.test(trimmed)
  ) {
    return trimmed;
  }
  return fallback;
};

/**
 * Validates a URL before it reaches href/src/location sinks.
 * Allows http(s) absolute URLs and relative references; rejects
 * javascript:, vbscript:, data:, and other schemes — including ones
 * smuggled past the scheme check with embedded whitespace/control chars.
 * @param {*} url - Candidate URL.
 * @returns {string} The URL when safe, otherwise an empty string.
 */
export const sanitizeSafeUrl = url => {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';

  // Detect the scheme on a whitespace-stripped copy so `java\tscript:`
  // can't slip through as a "relative" URL.
  // eslint-disable-next-line no-control-regex
  const compact = trimmed.replace(/[\u0000-\u0020]/g, '');
  const schemeMatch = compact.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):/);
  if (schemeMatch) {
    const protocol = schemeMatch[1].toLowerCase();
    return protocol === 'https' || protocol === 'http' ? trimmed : '';
  }

  // No scheme: relative path, anchor, or query — safe in href/src.
  return trimmed;
};

// Spreadsheet formula triggers per OWASP CSV-injection guidance.
// A leading '-' only counts when the cell is not a plain number
// (so exported negative amounts stay numeric in Excel/Sheets, while
// '-2+3+cmd' style payloads are still neutralized).
// LF is included alongside tab/CR: some spreadsheet importers strip all
// leading control whitespace before formula detection.
const CSV_FORMULA_RE = /^[\t\r\n ]*[=+@]|^[\t\r\n]/;
const CSV_DASH_RE = /^\s*-/;
const CSV_PLAIN_NUMBER_RE = /^\s*-?\d*\.?\d+\s*$/;

/**
 * Neutralizes spreadsheet formula injection in a CSV cell value.
 * Cells beginning with =, +, @, tab, CR — or a non-numeric '-' — are
 * prefixed with a single quote so spreadsheet apps treat them as text.
 * @param {*} value - Raw cell value.
 * @returns {string} The (possibly neutralized) string form.
 */
export const safeCsvCell = value => {
  const cell = String(value ?? '');
  const isFormula =
    CSV_FORMULA_RE.test(cell) ||
    (CSV_DASH_RE.test(cell) && !CSV_PLAIN_NUMBER_RE.test(cell));
  return isFormula ? `'${cell}` : cell;
};

/**
 * Validates email format.
 * @param {string} email
 * @returns {boolean}
 */
export const validateEmail = email => {
  if (!email) return false;
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};
