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
    if (two === '&&' || two === '||' || two === '==' || two === '!=') {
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
    if ('()[],.'.includes(ch)) {
      tokens.push({ type: ch, value: ch });
      i += 1;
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

function resolvePath(parts, context) {
  const [root, ...rest] = parts;
  if (!(root in context)) {
    throw new RuleEvalError(`Missing root identifier: ${root}`);
  }
  let current = context[root];
  for (const part of rest) {
    if (
      current === null ||
      current === undefined ||
      typeof current !== 'object'
    ) {
      throw new RuleEvalError(
        `Cannot read property '${part}' on ${String(current)}`
      );
    }
    if (!(part in current)) {
      throw new RuleEvalError(`Missing property '${part}'`);
    }
    current = current[part];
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

    const parts = [token.value];
    while (peek()?.type === '.') {
      consume();
      const next = consume();
      if (!next || next.type !== 'ident') {
        throw new Error(`Expected property name in condition: ${condition}`);
      }
      parts.push(next.value);
    }
    return () => resolvePath(parts, context);
  }

  function parseEquality() {
    const left = parsePrimary();
    const op = peek();
    if (op && (op.type === '==' || op.type === '!=')) {
      consume();
      const right = parsePrimary();
      return () => {
        const l = left();
        const r = right();
        return op.type === '==' ? l === r : l !== r;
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

  function parseAnd() {
    let left = parseIn();
    while (peek()?.type === '&&') {
      consume();
      const right = parseIn();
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
const missingUserIdDoc = { data: { amount: 10 } };

describe('Firestore security rules (firestore.rules)', () => {
  const rulesByPath = parseRulesByPath(rulesSource);
  const functions = parseFunctions(rulesSource);

  for (const collection of ownedCollections) {
    const matchPath = `${DATABASE_ROOT}/${collection}/{${collection.slice(0, -1)}Id}`;

    describe(collection, () => {
      const rules = rulesByPath[matchPath];

      it('declares explicit rules for create, read, update, and delete', () => {
        expect(rules).toBeDefined();
        expect(getVerbConditions(rules, 'create').length).toBeGreaterThan(0);
        expect(getVerbConditions(rules, 'read').length).toBeGreaterThan(0);
        expect(getVerbConditions(rules, 'update').length).toBeGreaterThan(0);
        expect(getVerbConditions(rules, 'delete').length).toBeGreaterThan(0);
      });

      for (const verb of ['read', 'delete']) {
        it(`${verb} allows the owner when request.resource is null`, () => {
          expect(
            isAllowed(rules, verb, {
              resource: ownedDoc,
              request: { auth: ownerAuth, resource: null },
            })
          ).toBe(true);
        });

        it(`${verb} denies another user, unauthenticated, missing doc, or missing userId`, () => {
          expect(
            isAllowed(rules, verb, {
              resource: ownedDoc,
              request: { auth: otherAuth, resource: null },
            })
          ).toBe(false);
          expect(
            isAllowed(rules, verb, {
              resource: ownedDoc,
              request: { auth: null, resource: null },
            })
          ).toBe(false);
          expect(
            isAllowed(rules, verb, {
              resource: null,
              request: { auth: ownerAuth, resource: null },
            })
          ).toBe(false);
          expect(
            isAllowed(rules, verb, {
              resource: missingUserIdDoc,
              request: { auth: ownerAuth, resource: null },
            })
          ).toBe(false);
        });
      }

      it('create requires auth and matching request.resource.data.userId', () => {
        expect(
          isAllowed(rules, 'create', {
            resource: null,
            request: {
              auth: ownerAuth,
              resource: { data: { userId: 'owner-user' } },
            },
          })
        ).toBe(true);
        expect(
          isAllowed(rules, 'create', {
            resource: null,
            request: {
              auth: ownerAuth,
              resource: { data: { userId: 'other-user' } },
            },
          })
        ).toBe(false);
        expect(
          isAllowed(rules, 'create', {
            resource: null,
            request: { auth: ownerAuth, resource: { data: {} } },
          })
        ).toBe(false);
        expect(
          isAllowed(rules, 'create', {
            resource: null,
            request: {
              auth: null,
              resource: { data: { userId: 'owner-user' } },
            },
          })
        ).toBe(false);
      });

      it('update keeps ownership and forbids changing or removing userId', () => {
        expect(
          isAllowed(rules, 'update', {
            resource: ownedDoc,
            request: {
              auth: ownerAuth,
              resource: { data: { userId: 'owner-user' } },
            },
          })
        ).toBe(true);
        expect(
          isAllowed(rules, 'update', {
            resource: ownedDoc,
            request: {
              auth: otherAuth,
              resource: { data: { userId: 'owner-user' } },
            },
          })
        ).toBe(false);
        expect(
          isAllowed(rules, 'update', {
            resource: ownedDoc,
            request: {
              auth: ownerAuth,
              resource: { data: { userId: 'other-user' } },
            },
          })
        ).toBe(false);
        expect(
          isAllowed(rules, 'update', {
            resource: ownedDoc,
            request: { auth: ownerAuth, resource: { data: {} } },
          })
        ).toBe(false);
        expect(
          isAllowed(rules, 'update', {
            resource: ownedDoc,
            request: {
              auth: null,
              resource: { data: { userId: 'owner-user' } },
            },
          })
        ).toBe(false);
      });
    });
  }

  describe('user-scoped and default-deny rules', () => {
    const expectUserScoped = (rules, verbs) => {
      expect(rules).toBeDefined();
      for (const verb of verbs) {
        const ctx = auth => ({
          userId: 'owner-user',
          resource: null,
          request: { auth, resource: null },
        });
        expect(isAllowed(rules, verb, ctx(ownerAuth), functions)).toBe(true);
        expect(isAllowed(rules, verb, ctx(otherAuth), functions)).toBe(false);
        expect(isAllowed(rules, verb, ctx(null), functions)).toBe(false);
      }
    };

    it('users/{userId} profile doc allows only the matching user', () => {
      const rules = rulesByPath[`${DATABASE_ROOT}/users/{userId}`];
      expectUserScoped(rules, ['read', 'create', 'update', 'delete']);
    });

    it('users/{userId}/{collectionId}/{docId} scopes access to allowlisted collections', () => {
      const rules =
        rulesByPath[`${DATABASE_ROOT}/users/{userId}/{collectionId}/{docId}`];
      expect(rules).toBeDefined();

      const subCtx = (auth, collectionId) => ({
        userId: 'owner-user',
        collectionId,
        docId: 'data',
        resource: null,
        request: { auth, resource: null },
      });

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

      // backups/daily_backup is allowlisted too.
      for (const verb of ['read', 'create', 'update', 'delete']) {
        expect(
          isAllowed(rules, verb, subCtx(ownerAuth, 'backups'), functions)
        ).toBe(true);
      }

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

    it('settings/{userId} is not overwritten by the default-deny rule', () => {
      expectUserScoped(rulesByPath[`${DATABASE_ROOT}/settings/{userId}`], [
        'read',
        'write',
      ]);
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
