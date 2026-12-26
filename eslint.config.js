import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import unusedImports from 'eslint-plugin-unused-imports';

const localRules = {
  'no-empty-catch': {
    meta: {
      type: 'problem',
      docs: {
        description: 'disallow empty promise catch callbacks',
      },
      schema: [],
    },
    create(context) {
      return {
        CallExpression(node) {
          const callee = node.callee;
          const callback = node.arguments[0];

          if (
            callee.type !== 'MemberExpression' ||
            callee.computed ||
            callee.property.name !== 'catch' ||
            !callback ||
            !['ArrowFunctionExpression', 'FunctionExpression'].includes(
              callback.type
            ) ||
            callback.body.type !== 'BlockStatement' ||
            callback.body.body.length > 0
          ) {
            return;
          }

          context.report({
            node: callback,
            message:
              'Empty .catch() callbacks must handle or report the error.',
          });
        },
      };
    },
  },
  'no-raw-style-values': {
    meta: {
      type: 'suggestion',
      docs: {
        description:
          'disallow raw style values (hex, px, rgb/hsl, unitless z-index, named colors) in style assignments',
      },
      schema: [],
    },
    create(context) {
      const rawStyleValue =
        /-?\d+(?:\.\d+)?px\b|#[\da-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\s*\(/i;
      const unitlessNumber = /^-?\d+(?:\.\d+)?$/;
      const colorProperty =
        /color|background|border|outline|fill|stroke|caret/i;
      const zIndexProperty = /^z-?index$/i;
      const namedColors = new Set([
        'white',
        'black',
        'red',
        'green',
        'blue',
        'yellow',
        'gray',
        'grey',
        'orange',
        'purple',
        'pink',
        'brown',
        'cyan',
        'magenta',
        'silver',
        'gold',
        'navy',
        'teal',
        'olive',
        'maroon',
        'lime',
        'aqua',
        'fuchsia',
      ]);
      const cssDeclaration = /([a-zA-Z-]+)\s*:\s*([^;{}]+)/g;

      const isStyleObject = node =>
        node.type === 'MemberExpression' &&
        !node.computed &&
        node.property.name === 'style';

      const propertyName = node => {
        if (node.computed) {
          return node.property.type === 'Literal'
            ? String(node.property.value)
            : null;
        }
        return node.property.type === 'Identifier' ? node.property.name : null;
      };

      // Static text of a string literal or template literal, plus whether the
      // text is complete. Template expressions contribute their static text
      // when they are themselves literals; a dynamic expression contributes
      // nothing and marks the result incomplete, so property-aware checks
      // (unitless z-index, named colors) only run on fully-known values.
      const staticText = node => {
        if (node.type === 'Literal') {
          return typeof node.value === 'string' ||
            typeof node.value === 'number'
            ? { text: String(node.value), complete: true }
            : null;
        }
        if (node.type !== 'TemplateLiteral') {
          return null;
        }
        let text = '';
        let complete = true;
        node.quasis.forEach((quasi, index) => {
          text += quasi.value.cooked;
          const expression = node.expressions[index];
          if (!expression) return;
          const inner = staticText(expression);
          if (inner === null) {
            complete = false;
          } else {
            text += inner.text;
            if (!inner.complete) complete = false;
          }
        });
        return { text, complete };
      };

      const checkValue = (propName, valueNode) => {
        const result = staticText(valueNode);
        if (result === null) return;
        const { text, complete } = result;
        const trimmed = text.trim();
        if (
          rawStyleValue.test(text) ||
          (complete &&
            propName !== null &&
            ((zIndexProperty.test(propName) && unitlessNumber.test(trimmed)) ||
              (colorProperty.test(propName) &&
                namedColors.has(trimmed.toLowerCase()))))
        ) {
          context.report({
            node: valueNode,
            message:
              'Use a design token or CSS variable instead of a raw style value in .style assignments.',
          });
        }
      };

      // cssText holds a full declaration list, so property-aware checks run
      // per declaration. Dynamic template expressions split declarations
      // across quasis; each quasi is scanned independently, which still
      // catches every fully-static declaration. A quasi followed by an
      // expression is "open-ended": its trailing declaration may continue
      // inside the expression, so property-aware checks are skipped for a
      // declaration whose value reaches the end of that quasi.
      const checkCssText = node => {
        const pieces = [];
        const collect = current => {
          if (current.type === 'Literal' && typeof current.value === 'string') {
            pieces.push({ text: current.value, openEnded: false });
            return;
          }
          if (current.type !== 'TemplateLiteral') return;
          // Adjacent statically known fragments (quasis plus literal
          // expressions) are merged into one piece so declarations and
          // values split across them are still recognized. Unknown or
          // partially dynamic expressions flush the buffer as an
          // open-ended boundary.
          let buffer = '';
          const flush = openEnded => {
            if (buffer !== '') {
              pieces.push({ text: buffer, openEnded });
            }
            buffer = '';
          };
          current.quasis.forEach((quasi, index) => {
            buffer += quasi.value.cooked;
            const expression = current.expressions[index];
            if (!expression) return;
            const inner = staticText(expression);
            if (inner === null) {
              flush(true);
              return;
            }
            buffer += inner.text;
            if (!inner.complete) flush(true);
          });
          flush(false);
        };
        collect(node);
        if (pieces.length === 0) return;

        let reported = false;
        const report = target => {
          if (!reported) {
            reported = true;
            context.report({
              node: target,
              message:
                'Use a design token or CSS variable instead of a raw style value in .style assignments.',
            });
          }
        };

        for (const { text: piece, openEnded } of pieces) {
          if (rawStyleValue.test(piece)) {
            report(node);
            return;
          }
          cssDeclaration.lastIndex = 0;
          let match;
          while ((match = cssDeclaration.exec(piece)) !== null) {
            const [, prop, val] = match;
            const valueEndsPiece =
              piece.slice(match.index + match[0].length).trim() === '';
            if (openEnded && valueEndsPiece) continue;
            const trimmed = val.trim();
            if (
              (zIndexProperty.test(prop) && unitlessNumber.test(trimmed)) ||
              (colorProperty.test(prop) &&
                namedColors.has(trimmed.toLowerCase()))
            ) {
              report(node);
              return;
            }
          }
        }
      };

      return {
        AssignmentExpression(node) {
          const left = node.left;

          if (left.type !== 'MemberExpression' || !isStyleObject(left.object)) {
            return;
          }

          if (propertyName(left) === 'cssText') {
            checkCssText(node.right);
          } else {
            checkValue(propertyName(left), node.right);
          }
        },
        CallExpression(node) {
          const callee = node.callee;

          if (
            callee.type !== 'MemberExpression' ||
            callee.computed ||
            !isStyleObject(callee.object) ||
            callee.property.type !== 'Identifier'
          ) {
            // Object.assign(el.style, {...}) — callee.object is `Object`,
            // not `.style`, so handle it before bailing.
            if (
              callee.type === 'MemberExpression' &&
              !callee.computed &&
              callee.object.type === 'Identifier' &&
              callee.object.name === 'Object' &&
              callee.property.type === 'Identifier' &&
              callee.property.name === 'assign' &&
              node.arguments[0] &&
              isStyleObject(node.arguments[0]) &&
              node.arguments[1] &&
              node.arguments[1].type === 'ObjectExpression'
            ) {
              for (const prop of node.arguments[1].properties) {
                if (prop.type !== 'Property' || prop.computed) continue;
                const key =
                  prop.key.type === 'Identifier'
                    ? prop.key.name
                    : prop.key.type === 'Literal'
                      ? String(prop.key.value)
                      : null;
                if (key === 'cssText') {
                  checkCssText(prop.value);
                } else if (key !== null) {
                  checkValue(key, prop.value);
                }
              }
            }
            return;
          }

          if (callee.property.name === 'setProperty') {
            const propName =
              node.arguments[0] && node.arguments[0].type === 'Literal'
                ? String(node.arguments[0].value)
                : null;
            const valueNode = node.arguments[1];
            if (valueNode) {
              checkValue(propName, valueNode);
            }
          }
        },
      };
    },
  },
  'no-raw-json-parse': {
    meta: {
      type: 'problem',
      docs: {
        description:
          'disallow raw JSON.parse() — use safeJsonParse() so __proto__/constructor/prototype keys are stripped',
      },
      schema: [],
      messages: {
        rawJsonParse:
          'Use safeJsonParse() from src/utils/security-utils.js instead of raw JSON.parse().',
      },
    },
    create(context) {
      const memberPropName = node => {
        if (node.type !== 'MemberExpression') return null;
        if (!node.computed && node.property.type === 'Identifier') {
          return node.property.name;
        }
        if (node.computed && node.property.type === 'Literal') {
          return String(node.property.value);
        }
        return null;
      };

      return {
        CallExpression(node) {
          const callee = node.callee;
          if (
            callee.type === 'MemberExpression' &&
            callee.object.type === 'Identifier' &&
            callee.object.name === 'JSON' &&
            memberPropName(callee) === 'parse'
          ) {
            context.report({ node, messageId: 'rawJsonParse' });
          }
        },
      };
    },
  },
  'no-html-sinks': {
    meta: {
      type: 'problem',
      docs: {
        description:
          'disallow HTML injection sinks (innerHTML/outerHTML/insertAdjacentHTML/document.write)',
      },
      schema: [],
      messages: {
        htmlSink:
          'HTML sink — render via textContent or escapeHtml() instead. If this site is reviewed-safe static markup, disable this rule inline with a justification.',
      },
    },
    create(context) {
      const SINK_PROPS = new Set([
        'innerHTML',
        'outerHTML',
        'insertAdjacentHTML',
      ]);

      const memberPropName = node => {
        if (node.type !== 'MemberExpression') return null;
        if (!node.computed && node.property.type === 'Identifier') {
          return node.property.name;
        }
        if (node.computed && node.property.type === 'Literal') {
          return String(node.property.value);
        }
        return null;
      };

      const isDocument = node =>
        (node.type === 'Identifier' && node.name === 'document') ||
        (node.type === 'MemberExpression' &&
          memberPropName(node) === 'document');

      const isDocumentWrite = callee => {
        const prop = memberPropName(callee);
        return (
          (prop === 'write' || prop === 'writeln') && isDocument(callee.object)
        );
      };

      // `el.innerHTML = ''` only clears the subtree — it cannot inject markup.
      const isEmptyClear = node => node.type === 'Literal' && node.value === '';

      return {
        AssignmentExpression(node) {
          if (node.left.type !== 'MemberExpression') return;
          if (!SINK_PROPS.has(memberPropName(node.left))) return;
          if (isEmptyClear(node.right)) return;
          context.report({ node: node.left, messageId: 'htmlSink' });
        },
        CallExpression(node) {
          const callee = node.callee;
          if (callee.type !== 'MemberExpression') return;
          const prop = memberPropName(callee);
          if (SINK_PROPS.has(prop) || isDocumentWrite(callee)) {
            context.report({ node: callee, messageId: 'htmlSink' });
          }
        },
      };
    },
  },
};

export default [
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      'coverage/**',
      '.claude/**',
      '.gemini/**',
      '.opencode/**',
      '.planning/**',
    ],
  },
  js.configs.recommended,
  prettier,
  {
    plugins: {
      local: { rules: localRules },
      'unused-imports': unusedImports,
    },
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: {
        window: 'readonly',
        document: 'readonly',
        console: 'readonly',
        localStorage: 'readonly',
        sessionStorage: 'readonly',
        fetch: 'readonly',
        URL: 'readonly',
        URLSearchParams: 'readonly',
        FormData: 'readonly',
        navigator: 'readonly',
        location: 'readonly',
        history: 'readonly',
        alert: 'readonly',
        confirm: 'readonly',
        prompt: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
        requestAnimationFrame: 'readonly',
        crypto: 'readonly',
        performance: 'readonly',
        CustomEvent: 'readonly',
        Event: 'readonly',
        KeyboardEvent: 'readonly',
        TouchEvent: 'readonly',
        MutationObserver: 'readonly',
        AbortController: 'readonly',
        Headers: 'readonly',
        Request: 'readonly',
        Response: 'readonly',
        Blob: 'readonly',
        HTMLElement: 'readonly',
        getComputedStyle: 'readonly',
        indexedDB: 'readonly',
        IDBKeyRange: 'readonly',
        IDBDatabase: 'readonly',
        IDBObjectStore: 'readonly',
        IDBIndex: 'readonly',
        IDBCursor: 'readonly',
        IDBTransaction: 'readonly',
        IDBRequest: 'readonly',
        TextEncoder: 'readonly',
        TextDecoder: 'readonly',
        atob: 'readonly',
        btoa: 'readonly',
        DOMException: 'readonly',
        MessageChannel: 'readonly',
        Image: 'readonly',
        scheduler: 'readonly',
        PerformanceObserver: 'readonly',
        IntersectionObserver: 'readonly',
        Node: 'readonly',
      },
    },
    rules: {
      // Code quality
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'unused-imports/no-unused-imports': 'error',
      'no-empty': 'error',
      'local/no-empty-catch': 'error',
      'local/no-raw-style-values': 'warn',
      // Security guardrails: no raw JSON.parse (use safeJsonParse) and no
      // new HTML sinks — reviewed existing sites carry inline disables.
      'local/no-raw-json-parse': 'error',
      'local/no-html-sinks': 'error',
      // disabled for dev: 'no-console': 'warn',
      'no-debugger': 'error',
      'no-alert': 'warn',

      // Best practices for vanilla JS
      'prefer-const': 'error',
      'no-var': 'error',
      'prefer-arrow-callback': 'error',
      'prefer-template': 'error',

      // DOM manipulation best practices
      'no-implied-eval': 'error',
      'no-script-url': 'error',

      // Performance considerations
      'no-loop-func': 'error',
      'no-new-func': 'error',
    },
  },
  {
    // Reviewed safe-parse sites: the sanitizer itself, and the standalone
    // unbundled recovery page which ships its own inline proto-pollution
    // guard (public/recovery.js parseJsonSafe).
    files: ['src/utils/security-utils.js', 'public/recovery.js'],
    rules: {
      'local/no-raw-json-parse': 'off',
    },
  },
  {
    files: ['**/*.config.js', 'scripts/**/*.js', '**/*.cjs'],
    languageOptions: {
      globals: {
        process: 'readonly',
        Buffer: 'readonly',
        global: 'readonly',
        __dirname: 'readonly',
        __filename: 'readonly',
        module: 'readonly',
        require: 'readonly',
        exports: 'readonly',
      },
    },
    rules: {
      'no-console': 'off',
      // Build/config tooling is trusted Node code, not shipped app runtime.
      'local/no-raw-json-parse': 'off',
      'local/no-html-sinks': 'off',
    },
  },
  {
    files: ['**/*.test.js', 'tests/**/*.js'],
    languageOptions: {
      globals: {
        describe: 'readonly',
        it: 'readonly',
        test: 'readonly',
        expect: 'readonly',
        beforeEach: 'readonly',
        afterEach: 'readonly',
        beforeAll: 'readonly',
        afterAll: 'readonly',
        vi: 'readonly',
        global: 'readonly',
        process: 'readonly',
        CSS: 'readonly',
      },
    },
    rules: {
      'unused-imports/no-unused-imports': 'off',
      'no-empty': 'off',
      'local/no-empty-catch': 'off',
      'local/no-raw-style-values': 'off',
      // Tests legitimately parse fixtures and set innerHTML for DOM setup.
      'local/no-raw-json-parse': 'off',
      'local/no-html-sinks': 'off',
    },
  },
];
