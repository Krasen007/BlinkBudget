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

// Pull every `allow <verbs>: if <condition>;` out of the rules file and map
// it to the collection whose match block contains it. Conditions may span
// several lines; whitespace is normalised before evaluation.
function parseAllowConditions(source) {
  const byCollection = {};
  const allowRe = /allow\s+([a-zA-Z,\s]+):\s*if\s+([\s\S]*?);/g;
  const matchRe = /match\s+\/([a-zA-Z]+)\/\{[^}]*\}\s*\{/g;
  let match;
  while ((match = allowRe.exec(source)) !== null) {
    const verbs = match[1]
      .split(',')
      .map(verb => verb.trim())
      .filter(Boolean);
    const condition = match[2].replace(/\s+/g, ' ').trim();
    let collection = null;
    matchRe.lastIndex = 0;
    let block;
    while ((block = matchRe.exec(source.slice(0, match.index))) !== null) {
      collection = block[1];
    }
    if (!collection) continue;
    byCollection[collection] = byCollection[collection] || {};
    for (const verb of verbs) {
      byCollection[collection][verb] = condition;
    }
  }
  return byCollection;
}

// Evaluate a rules condition the way Firestore does: a condition that throws
// (e.g. `request.resource.data` when `request.resource` is null on delete)
// denies access.
function evaluateCondition(condition, resource, request) {
  try {
    // eslint-disable-next-line no-new-func
    const fn = new Function('resource', 'request', `return (${condition});`);
    return Boolean(fn(resource, request));
  } catch {
    return false;
  }
}

const ownerAuth = { uid: 'owner-user' };
const otherAuth = { uid: 'other-user' };
const ownedDoc = { data: { userId: 'owner-user', amount: 10 } };

describe('Firestore delete rules (firestore.rules)', () => {
  const conditions = parseAllowConditions(rulesSource);

  for (const collection of ownedCollections) {
    describe(collection, () => {
      const rules = conditions[collection] || {};

      it('has its own delete rule', () => {
        expect(rules.delete).toBeDefined();
      });

      it('allows the owner to delete their document', () => {
        expect(
          evaluateCondition(rules.delete, ownedDoc, {
            auth: ownerAuth,
            resource: null,
          })
        ).toBe(true);
      });

      it('denies delete by another authenticated user', () => {
        expect(
          evaluateCondition(rules.delete, ownedDoc, {
            auth: otherAuth,
            resource: null,
          })
        ).toBe(false);
      });

      it('denies delete when unauthenticated', () => {
        expect(
          evaluateCondition(rules.delete, ownedDoc, {
            auth: null,
            resource: null,
          })
        ).toBe(false);
      });

      it('update keeps ownership and forbids changing userId', () => {
        expect(
          evaluateCondition(rules.update, ownedDoc, {
            auth: ownerAuth,
            resource: { data: { userId: 'owner-user' } },
          })
        ).toBe(true);
        expect(
          evaluateCondition(rules.update, ownedDoc, {
            auth: otherAuth,
            resource: { data: { userId: 'owner-user' } },
          })
        ).toBe(false);
        expect(
          evaluateCondition(rules.update, ownedDoc, {
            auth: ownerAuth,
            resource: { data: { userId: 'other-user' } },
          })
        ).toBe(false);
      });
    });
  }
});
