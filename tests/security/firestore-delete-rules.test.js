import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..'
);
const rulesSource = fs.readFileSync(
  path.join(repoRoot, 'firestore.rules'),
  'utf8'
);

const ownedCollections = [
  'transactions',
  'accounts',
  'investments',
  'goals',
  'budgets',
];

const DATABASE_ROOT = '/databases/{database}/documents';

class RuleEvalError extends Error {}

function stripComments(source) {
  return source.replace(/\/\/[^\n]*/g, '');
}

function normalizeMatchPath(rawPath) {
  return rawPath.replace(/\/+$/, '') || '/';
}

// Brace-aware parser for `match <path> { ... }` blocks and
// `allow <verbs>: if <condition>;` statements. Multiple `allow` statements
// for the same verb are kept in an array so evaluation ORs them like
// Firestore Rules.
function parseRulesByPath(source) {
  const clean = stripComments(source);
  const rulesByPath = {};
  const stack = [];
  let cursor = 0;

  while (cursor < clean.length) {
    const slice = clean.slice(cursor);
    const atBoundary = cursor === 0 || !/[A-Za-z0-9_]/.test(clean[cursor - 1]);

    const matchHeader = atBoundary
      ? slice.match(/^\s*match\s+(\/(?:[^{}\s]|\{[^}]*\})+)\s*\{/)
      : null;
    if (matchHeader) {
      const parentMatch = [...stack]
        .reverse()
        .find(frame => frame.kind === 'match');
      const segment = normalizeMatchPath(matchHeader[1]);
      const fullPath = parentMatch ? `${parentMatch.path}${segment}` : segment;
      stack.push({ kind: 'match', path: fullPath });
      cursor += matchHeader[0].length;
      continue;
    }

    const allowStmt = atBoundary
      ? slice.match(/^\s*allow\s+([a-zA-Z,\s]+):\s*if\s*([^;]+);/)
      : null;
    if (allowStmt) {
      const currentMatch = [...stack]
        .reverse()
        .find(frame => frame.kind === 'match');
      if (currentMatch) {
        const verbs = allowStmt[1]
          .split(',')
          .map(verb => verb.trim())
          .filter(Boolean);
        const condition = allowStmt[2].replace(/\s+/g, ' ').trim();
        const entry = (rulesByPath[currentMatch.path] ||= {});
        for (const verb of verbs) {
          (entry[verb] ||= []).push(condition);
        }
      }
      cursor += allowStmt[0].length;
      continue;
    }

    const ch = clean[cursor];
    if (ch === '{') {
      stack.push({ kind: 'other' });
    } else if (ch === '}') {
      stack.pop();
    }
    cursor += 1;
  }

  return rulesByPath;
}

// Extract `function name(param, ...) { return <condition>; }` declarations.
// Bodies are brace-matched; only the leading `return`/trailing `;` are
// stripped — the body is evaluated by the same condition evaluator, so
// nested calls/`in` lists work inside helpers too.
function parseFunctions(source) {
  const clean = stripComments(source);
  const functions = {};
  const fnHeader = /function\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)\s*\{/g;
  let match;
  while ((match = fnHeader.exec(clean)) !== null) {
    const name = match[1];
    const params = match[2]
      .split(',')
      .map(param => param.trim())
      .filter(Boolean);
    let depth = 1;
    let i = fnHeader.lastIndex;
    const bodyStart = i;
    while (i < clean.length && depth > 0) {
      if (clean[i] === '{') depth += 1;
      else if (clean[i] === '}') depth -= 1;
      i += 1;
    }
    if (depth !== 0) {
      throw new Error(`Unbalanced braces in function ${name}`);
    }
    const body = clean
      .slice(bodyStart, i - 1)
      .trim()
      .replace(/^return\s+/, '')
      .replace(/;\s*$/, '');
    functions[name] = { params, body };
    fnHeader.lastIndex = i;
  }
  return functions;
}

function tokenizeCondition(condition) {
  const tokens = [];
  let i = 0;
  while (i < condition.length) {
    const ch = condition[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    const two = condition.slice(i, i + 2);
    if (['&&', '||', '==', '!=', '<=', '>='].includes(two)) {
      tokens.push({ type: two, value: two });
      i += 2;
      continue;
    }
    if (ch === "'" || ch === '"') {
      const quote = ch;
      let j = i + 1;
      let value = '';
      while (j < condition.length && condition[j] !== quote) {
        if (condition[j] === '\\') {
          j += 1;
          if (j >= condition.length) break;
        }
        value += condition[j];
        j += 1;
      }
      if (j >= condition.length) {
        throw new Error(`Unterminated string in condition: ${condition}`);
      }
      tokens.push({ type: 'string', value });
      i = j + 1;
      continue;
    }
    if ('()[],.!<>'.includes(ch)) {
      tokens.push({ type: ch, value: ch });
      i += 1;
      continue;
    }
    const number = condition.slice(i).match(/^\d+(?:\.\d+)?/);
    if (number) {
      tokens.push({ type: 'number', value: Number(number[0]) });
      i += number[0].length;
      continue;
    }
    const ident = condition.slice(i).match(/^[A-Za-z_][A-Za-z0-9_]*/);
    if (ident) {
      tokens.push({ type: 'ident', value: ident[0] });
      i += ident[0].length;
      continue;
    }
    throw new Error(
      `Unsupported token in rule condition: ${condition.slice(i)}`
    );
  }
  return tokens;
}

// Firestore `is` type checks. Timestamps are represented in fixtures as
// Date instances — the only rules use is `lastLogin is timestamp`.
function ruleValueType(value) {
  if (value instanceof Date) return 'timestamp';
  if (Array.isArray(value)) return 'list';
  if (value === null || value === undefined) return 'null';
  switch (typeof value) {
    case 'string':
      return 'string';
    case 'boolean':
      return 'bool';
    case 'number':
      return 'number';
    case 'object':
      return 'map';
    default:
      return typeof value;
  }
}

// Rule "methods" reachable from the helpers in firestore.rules:
// map.keys(), string/list.size(), string.matches(), and the hasAll/hasOnly
// set checks invoked on a keys() result.
function callRuleMethod(receiver, name, args) {
  switch (name) {
    case 'size':
      if (typeof receiver === 'string' || Array.isArray(receiver)) {
        return receiver.length;
      }
      break;
    case 'matches':
      if (typeof receiver === 'string' && typeof args[0] === 'string') {
        return new RegExp(args[0]).test(receiver);
      }
      break;
    case 'keys':
      if (
        receiver &&
        typeof receiver === 'object' &&
        !Array.isArray(receiver)
      ) {
        return { __ruleKeysTarget: receiver };
      }
      break;
    case 'hasAll':
    case 'hasOnly': {
      const map = receiver?.__ruleKeysTarget ?? receiver;
      const fields = args[0];
      if (map && typeof map === 'object' && Array.isArray(fields)) {
        return name === 'hasAll'
          ? fields.every(field => field in map)
          : Object.keys(map).every(key => fields.includes(key));
      }
      break;
    }
  }
  throw new RuleEvalError(`Unsupported rule method: ${name}`);
}

// Resolve a dotted/indexed/method path like request.resource.data,
// data.keys().hasAll(fields), or data[field]. Each segment is
// { name, args? } for property/method access or { index } for data[key].
function evaluatePath(segments, context) {
  const [root, ...rest] = segments;
  if (!(root.name in context)) {
    throw new RuleEvalError(`Missing root identifier: ${root.name}`);
  }
  let current = context[root.name];
  for (const segment of rest) {
    if (segment.index) {
      if (current === null || typeof current !== 'object') {
        throw new RuleEvalError(`Cannot index ${String(current)}`);
      }
      const key = segment.index();
      if (!(key in current)) {
        throw new RuleEvalError(`Missing index '${key}'`);
      }
      current = current[key];
      continue;
    }
    if (segment.args) {
      current = callRuleMethod(
        current,
        segment.name,
        segment.args.map(arg => arg())
      );
      continue;
    }
    if (
      current === null ||
      current === undefined ||
      (typeof current !== 'object' && typeof current !== 'function')
    ) {
      throw new RuleEvalError(
        `Cannot read property '${segment.name}' on ${String(current)}`
      );
    }
    if (!(segment.name in current)) {
      throw new RuleEvalError(`Missing property '${segment.name}'`);
    }
    current = current[segment.name];
  }
  return current;
}

// Evaluate a Firestore boolean condition without `new Function`. Syntax errors
// throw loudly so test bugs cannot masquerade as denials; runtime null or
// missing-field lookups return `false`, matching Firestore fail-closed rules.
// `functions` maps helper names to { params, body } parsed from the rules
// file; calls evaluate the body recursively with params bound in context.
function evaluateCondition(condition, context, functions = {}) {
  const tokens = tokenizeCondition(condition);
  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parsePrimary() {
    const token = consume();
    if (!token) {
      throw new Error(`Unexpected end of condition: ${condition}`);
    }
    if (token.type === '(') {
      const value = parseOr();
      const close = consume();
      if (!close || close.type !== ')') {
        throw new Error(`Expected ')' in condition: ${condition}`);
      }
      return value;
    }
    if (token.type === '[') {
      const elements = [];
      if (peek()?.type !== ']') {
        while (true) {
          elements.push(parsePrimary());
          if (peek()?.type === ',') {
            consume();
            continue;
          }
          break;
        }
      }
      const close = consume();
      if (!close || close.type !== ']') {
        throw new Error(`Expected ']' in condition: ${condition}`);
      }
      return () => elements.map(element => element());
    }
    if (token.type === 'string') return () => token.value;
    if (token.type === 'number') return () => token.value;
    if (token.type !== 'ident') {
      throw new Error(
        `Unexpected token '${token.value}' in condition: ${condition}`
      );
    }
    if (token.value === 'true') return () => true;
    if (token.value === 'false') return () => false;
    if (token.value === 'null') return () => null;

    // Function call: name(arg, ...) — args are primaries (paths/literals).
    if (peek()?.type === '(') {
      consume();
      const args = [];
      if (peek()?.type !== ')') {
        while (true) {
          args.push(parsePrimary());
          if (peek()?.type === ',') {
            consume();
            continue;
          }
          break;
        }
      }
      const close = consume();
      if (!close || close.type !== ')') {
        throw new Error(`Expected ')' after call args: ${condition}`);
      }
      return () => {
        const fn = functions[token.value];
        if (!fn) {
          throw new RuleEvalError(`Unknown rule function: ${token.value}`);
        }
        const argValues = args.map(arg => arg());
        const childContext = { ...context };
        fn.params.forEach((param, index) => {
          childContext[param] = argValues[index];
        });
        return evaluateCondition(fn.body, childContext, functions);
      };
    }

    // Dotted path with optional method calls and index access:
    // request.resource.data, data.keys().hasAll(fields), data[field].
    const segments = [{ name: token.value }];
    while (true) {
      if (peek()?.type === '.') {
        consume();
        const next = consume();
        if (!next || next.type !== 'ident') {
          throw new Error(`Expected property name in condition: ${condition}`);
        }
        const segment = { name: next.value };
        if (peek()?.type === '(') {
          consume();
          const args = [];
          if (peek()?.type !== ')') {
            while (true) {
              args.push(parsePrimary());
              if (peek()?.type === ',') {
                consume();
                continue;
              }
              break;
            }
          }
          const close = consume();
          if (!close || close.type !== ')') {
            throw new Error(`Expected ')' after call args: ${condition}`);
          }
          segment.args = args;
        }
        segments.push(segment);
        continue;
      }
      if (peek()?.type === '[') {
        consume();
        const index = parseOr();
        const close = consume();
        if (!close || close.type !== ']') {
          throw new Error(`Expected ']' in condition: ${condition}`);
        }
        segments.push({ index });
        continue;
      }
      break;
    }
    return () => evaluatePath(segments, context);
  }

  function parseUnary() {
    if (peek()?.type === '!') {
      consume();
      const operand = parseUnary();
      return () => !operand();
    }
    return parsePrimary();
  }

  function parseEquality() {
    const left = parseUnary();
    const op = peek();
    if (op && ['==', '!=', '<', '<=', '>', '>='].includes(op.type)) {
      consume();
      const right = parseUnary();
      return () => {
        const l = left();
        const r = right();
        const equal =
          l === r ||
          (l instanceof Date &&
            r instanceof Date &&
            l.getTime() === r.getTime());
        switch (op.type) {
          case '==':
            return equal;
          case '!=':
            return !equal;
          case '<':
            return l < r;
          case '<=':
            return l <= r;
          case '>':
            return l > r;
          case '>=':
            return l >= r;
          default:
            return false;
        }
      };
    }
    return left;
  }

  // Membership: `x in [a, b]` or `key in map` — binds looser than ==/!=,
  // tighter than &&/||, matching Firestore rules precedence closely enough
  // for the helpers used here.
  function parseIn() {
    let left = parseEquality();
    while (peek()?.type === 'ident' && peek().value === 'in') {
      consume();
      const right = parsePrimary();
      const prev = left;
      left = () => {
        const l = prev();
        const r = right();
        if (Array.isArray(r)) return r.includes(l);
        if (r && typeof r === 'object') return l in r;
        throw new RuleEvalError(`'in' right operand must be list or map`);
      };
    }
    return left;
  }

  // Type checks: `expr is string|bool|number|list|map|timestamp` — binds
  // like a comparison, tighter than &&/||.
  function parseTypeCheck() {
    let left = parseIn();
    while (peek()?.type === 'ident' && peek().value === 'is') {
      consume();
      const typeToken = consume();
      if (!typeToken || typeToken.type !== 'ident') {
        throw new Error(
          `Expected type name after 'is' in condition: ${condition}`
        );
      }
      const prev = left;
      const expected = typeToken.value;
      left = () => ruleValueType(prev()) === expected;
    }
    return left;
  }

  function parseAnd() {
    let left = parseTypeCheck();
    while (peek()?.type === '&&') {
      consume();
      const right = parseTypeCheck();
      const prev = left;
      left = () => Boolean(prev()) && Boolean(right());
    }
    return left;
  }

  function parseOr() {
    let left = parseAnd();
    while (peek()?.type === '||') {
      consume();
      const right = parseAnd();
      const prev = left;
      left = () => Boolean(prev()) || Boolean(right());
    }
    return left;
  }

  const evaluator = parseOr();
  if (pos !== tokens.length) {
    throw new Error(
      `Unexpected trailing token '${tokens[pos].value}' in condition: ${condition}`
    );
  }

  try {
    return Boolean(evaluator());
  } catch (error) {
    if (error instanceof RuleEvalError) {
      return false;
    }
    throw error;
  }
}

function getVerbConditions(rulesForPath, verb) {
  if (!rulesForPath) return [];
  const aliases = [verb];
  if (verb === 'get' || verb === 'list') aliases.push('read');
  if (verb === 'create' || verb === 'update' || verb === 'delete') {
    aliases.push('write');
  }
  return aliases.flatMap(name => rulesForPath[name] || []);
}

function isAllowed(rulesForPath, verb, context, functions = {}) {
  const verbConditions = getVerbConditions(rulesForPath, verb);
  return verbConditions.some(condition =>
    evaluateCondition(condition, context, functions)
  );
}

const ownerAuth = { uid: 'owner-user' };
const otherAuth = { uid: 'other-user' };
const ownedDoc = { data: { userId: 'owner-user', amount: 10 } };

describe('Firestore security rules (firestore.rules)', () => {
  const rulesByPath = parseRulesByPath(rulesSource);
  const functions = parseFunctions(rulesSource);

  // Legacy top-level collections were removed from firestore.rules — the
  // app only writes under users/{userId}/... now, so docs in these paths
  // must fall through to the default-deny catch-all.
  for (const collection of ownedCollections) {
    const matchPath = `${DATABASE_ROOT}/${collection}/{${collection.slice(0, -1)}Id}`;

    describe(`${collection} (legacy top-level)`, () => {
      it('has no explicit rules and is denied by the catch-all', () => {
        expect(rulesByPath[matchPath]).toBeUndefined();
        const catchAll = rulesByPath[`${DATABASE_ROOT}/{document=**}`];
        for (const verb of [
          'read',
          'get',
          'list',
          'create',
          'update',
          'delete',
          'write',
        ]) {
          expect(
            isAllowed(catchAll, verb, {
              resource: ownedDoc,
              request: { auth: ownerAuth, resource: ownedDoc },
            })
          ).toBe(false);
        }
      });
    });
  }

  describe('user-scoped and default-deny rules', () => {
    // Profile writes must satisfy isValidUserProfile: lastLogin is a
    // timestamp equal to request.time. Fixtures reuse one Date instance so
    // `==` holds; update cases also carry the existing resource doc.
    const requestTime = new Date('2026-01-02T03:04:05.000Z');
    const validProfile = { lastLogin: requestTime };

    const expectUserScoped = (rules, verbs, ctxFor) => {
      expect(rules).toBeDefined();
      for (const verb of verbs) {
        expect(isAllowed(rules, verb, ctxFor(ownerAuth, verb), functions)).toBe(
          true
        );
        expect(isAllowed(rules, verb, ctxFor(otherAuth, verb), functions)).toBe(
          false
        );
        expect(isAllowed(rules, verb, ctxFor(null, verb), functions)).toBe(
          false
        );
      }
    };

    const profileCtx = (auth, verb) => ({
      userId: 'owner-user',
      resource: verb === 'update' ? { data: { ...validProfile } } : null,
      request: {
        auth,
        time: requestTime,
        resource:
          verb === 'create' || verb === 'update'
            ? { data: { ...validProfile } }
            : null,
      },
    });

    it('users/{userId} profile doc allows only the matching user', () => {
      const rules = rulesByPath[`${DATABASE_ROOT}/users/{userId}`];
      expectUserScoped(
        rules,
        ['read', 'create', 'update', 'delete'],
        profileCtx
      );
    });

    it('users/{userId} profile doc rejects malformed payloads', () => {
      const rules = rulesByPath[`${DATABASE_ROOT}/users/{userId}`];
      const writeCtx = data => ({
        userId: 'owner-user',
        resource: null,
        request: { auth: ownerAuth, time: requestTime, resource: { data } },
      });
      // Missing required lastLogin.
      expect(isAllowed(rules, 'create', writeCtx({}), functions)).toBe(false);
      // lastLogin not equal to request.time.
      expect(
        isAllowed(
          rules,
          'create',
          writeCtx({ lastLogin: new Date('2020-01-01T00:00:00.000Z') }),
          functions
        )
      ).toBe(false);
      // Field outside the allowed schema.
      expect(
        isAllowed(
          rules,
          'create',
          writeCtx({ lastLogin: requestTime, isAdmin: true }),
          functions
        )
      ).toBe(false);
    });

    it('users/{userId}/{collectionId}/{docId} scopes access to allowlisted collections', () => {
      const rules =
        rulesByPath[`${DATABASE_ROOT}/users/{userId}/{collectionId}/{docId}`];
      expect(rules).toBeDefined();

      // Schema-valid payloads per doc shape so create/update reach the
      // validators instead of failing on missing request.resource.data.
      const docPayload = (collectionId, docId) => {
        if (collectionId === 'backups' && docId === 'daily_backup') {
          return {
            backupDate: '2026-01-01',
            dataAsOf: '2026-01-01',
            transactions: [],
            accounts: [],
            settings: {},
            goals: [],
            investments: [],
          };
        }
        if (collectionId === 'blink_settings') return {};
        return { items: [] };
      };

      const subCtx = (auth, collectionId, docId = 'data') => {
        const data = docPayload(collectionId, docId);
        return {
          userId: 'owner-user',
          collectionId,
          docId,
          resource: { data },
          request: { auth, resource: { data } },
        };
      };

      // Allowlisted collection: full CRUD for the owner only.
      for (const verb of ['read', 'create', 'update', 'delete']) {
        expect(
          isAllowed(
            rules,
            verb,
            subCtx(ownerAuth, 'blinkbudget_transactions'),
            functions
          )
        ).toBe(true);
        expect(
          isAllowed(
            rules,
            verb,
            subCtx(otherAuth, 'blinkbudget_transactions'),
            functions
          )
        ).toBe(false);
        expect(
          isAllowed(
            rules,
            verb,
            subCtx(null, 'blinkbudget_transactions'),
            functions
          )
        ).toBe(false);
      }

      // backups/daily_backup is allowlisted too — note the docId is part
      // of the allowlist, so subCtx must pass it explicitly.
      for (const verb of ['read', 'create', 'update', 'delete']) {
        expect(
          isAllowed(
            rules,
            verb,
            subCtx(ownerAuth, 'backups', 'daily_backup'),
            functions
          )
        ).toBe(true);
      }

      // backups/data is not the allowlisted doc — read stays denied even
      // for the owner.
      expect(
        isAllowed(
          rules,
          'read',
          subCtx(ownerAuth, 'backups', 'data'),
          functions
        )
      ).toBe(false);

      // Non-allowlisted subcollection: read/create/update denied even for
      // the owner; delete stays owner-wide so account deletion can wipe
      // stray docs written under older rules.
      for (const verb of ['read', 'create', 'update']) {
        expect(
          isAllowed(rules, verb, subCtx(ownerAuth, 'unknown'), functions)
        ).toBe(false);
      }
      expect(
        isAllowed(rules, 'delete', subCtx(ownerAuth, 'unknown'), functions)
      ).toBe(true);
      expect(
        isAllowed(rules, 'delete', subCtx(otherAuth, 'unknown'), functions)
      ).toBe(false);
      expect(
        isAllowed(rules, 'delete', subCtx(null, 'unknown'), functions)
      ).toBe(false);
    });

    it('blink_settings/data is not overwritten by the default-deny rule', () => {
      // Settings live at users/{userId}/blink_settings/data under the
      // {collectionId}/{docId} match — there is no top-level settings path.
      const rules =
        rulesByPath[`${DATABASE_ROOT}/users/{userId}/{collectionId}/{docId}`];
      const settingsCtx = auth => ({
        userId: 'owner-user',
        collectionId: 'blink_settings',
        docId: 'data',
        resource: { data: {} },
        request: { auth, resource: { data: {} } },
      });
      for (const verb of ['read', 'create', 'update', 'delete']) {
        expect(isAllowed(rules, verb, settingsCtx(ownerAuth), functions)).toBe(
          true
        );
        expect(isAllowed(rules, verb, settingsCtx(otherAuth), functions)).toBe(
          false
        );
        expect(isAllowed(rules, verb, settingsCtx(null), functions)).toBe(
          false
        );
      }
    });

    it('default catch-all denies read and write even when authenticated', () => {
      const rules = rulesByPath[`${DATABASE_ROOT}/{document=**}`];
      expect(rules).toBeDefined();
      expect(
        isAllowed(rules, 'read', {
          resource: ownedDoc,
          request: { auth: ownerAuth, resource: null },
        })
      ).toBe(false);
      expect(
        isAllowed(rules, 'write', {
          resource: ownedDoc,
          request: { auth: ownerAuth, resource: ownedDoc },
        })
      ).toBe(false);
    });
  });

  describe('rule parser semantics', () => {
    it('ORs multiple allow statements for the same verb instead of overwriting', () => {
      const sample = `
        rules_version = '2';
        service cloud.firestore {
          match /databases/{database}/documents {
            match /items/{itemId} {
              allow delete: if true;
              allow delete: if false;
            }
          }
        }
      `;
      const parsed = parseRulesByPath(sample);
      expect(
        isAllowed(parsed[`${DATABASE_ROOT}/items/{itemId}`], 'delete', {
          resource: null,
          request: { auth: null, resource: null },
        })
      ).toBe(true);
    });
  });
});
