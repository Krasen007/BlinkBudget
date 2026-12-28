import { defineConfig } from 'vite';

import { VitePWA } from 'vite-plugin-pwa';
import fs from 'fs';
import postcssImport from 'postcss-import';
import postcssNested from 'postcss-nested';
import postcssCustomMedia from 'postcss-custom-media';
import postcssPresetEnv from 'postcss-preset-env';
import postcssCalc from 'postcss-calc';
import postcssSorting from 'postcss-sorting';
import postcssColorFunctionalNotation from 'postcss-color-functional-notation';
import autoprefixer from 'autoprefixer';
import purgecss from '@fullhuman/postcss-purgecss';
import cssnano from 'cssnano';
import cssnanoPresetDefault from 'cssnano/presets/default';

const packageJson = JSON.parse(fs.readFileSync('./package.json', 'utf-8'));

// This workspace is reached through a symlink (C:\Users\krase\repos → F:\AI\repos).
// Vitest's native module evaluator converts rooted module ids (e.g. /tests/setup.js)
// to file URLs against the process CWD; when CWD is on C: but the project realpaths
// to F:, those ids resolve to a nonexistent C:\... location and every suite fails
// with "Cannot find module '/tests/setup.js'". Aligning the process CWD with the
// physical project location keeps CWD, root and module ids consistent. It is a
// no-op on machines where the workspace is not a symlink.
// process.chdir() is not supported in vitest worker threads; guard it so
// the config still loads when imported by tests running in workers.
try {
  process.chdir(fs.realpathSync(process.cwd()));
} catch {
  // no-op in workers
}

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(packageJson.version),
  },
  root: '.',
  plugins: [
    VitePWA({
      // 'prompt' keeps the existing onNeedRefresh() confirmation dialog
      // authoritative: a new service worker waits until the user chooses
      // "Update Now", so updates never swap chunks mid-auth or mid-sync.
      registerType: 'prompt',
      strategies: 'generateSW',
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg}'],
        // Do NOT precache the legal policy pages or the recovery page for
        // offline use. They are reference/emergency documents served with
        // Cache-Control: no-store and must always load fresh — precaching
        // them would contradict that header and could serve a stale copy.
        globIgnores: [
          '**/privacy-policy.html',
          '**/terms-of-service.html',
          '**/recovery.html',
          '**/recovery.js',
          '**/recovery.css',
          // Do NOT precache screenshots — they are large image assets only
          // needed for store listings, not for offline app functionality.
          // Excluding them keeps the precache lean and removes bandwidth
          // competition on first TWA start.
          '**/screenshots/*.png',
          'screenshot-*.png',
        ],
        cleanupOutdatedCaches: true,
        // With registerType 'prompt' the new worker must wait for the user's
        // confirmation, so skipWaiting/clientsClaim stay off.
        clientsClaim: false,
        skipWaiting: false,
        navigateFallback: 'offline.html',
        navigateFallbackAllowlist: [/^(?!\/__).*/],
        navigateFallbackDenylist: [
          /^\/recovery\.html(?:\?.*)?$/,
          /^\/privacy-policy\.html(?:\?.*)?$/,
          /^\/terms-of-service\.html(?:\?.*)?$/,
          /^\/api\//,
        ],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'google-fonts-stylesheets',
              cacheableResponse: {
                statuses: [200],
              },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-webfonts',
              cacheableResponse: {
                statuses: [200],
              },
              expiration: {
                maxAgeSeconds: 60 * 60 * 24 * 365,
                maxEntries: 10,
              },
            },
          },
        ],
      },
      includeAssets: ['favicon.png', 'favicon.ico', 'offline.html'],
      manifest: false,
    }),
  ],
  build: {
    outDir: 'dist',
    minify: 'oxc',
    cssCodeSplit: true,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'firebase',
              test: /[\\/]node_modules[\\/](@?firebase)[\\/]/,
            },
            { name: 'charts', test: /[\\/]node_modules[\\/]chart\.js[\\/]/ },
            { name: 'vendor', test: /[\\/]node_modules[\\/]/ },
          ],
        },
        assetFileNames: assetInfo => {
          if (
            assetInfo.names &&
            assetInfo.names.original &&
            assetInfo.names.original.endsWith('.css')
          ) {
            return 'assets/style.[hash].css';
          }
          return 'assets/[name].[hash].[ext]';
        },
        chunkFileNames: 'assets/[name].[hash].js',
      },
      treeshake: true,
    },
    sourcemap: false,
    chunkSizeWarningLimit: 1000,
  },
  resolve: {
    alias: {},
    dedupe: ['firebase', 'chart.js'],
  },
  optimizeDeps: {
    include: ['chart.js'],
  },
  server: {
    port: 3000,
    host: true,
  },
  preview: {
    host: true,
    port: 4173,
  },
  css: {
    minify: 'lightningcss',
    postcss: {
      plugins: [
        postcssImport,
        postcssNested,
        postcssCustomMedia,
        postcssPresetEnv({
          stage: 3,
          features: {
            'nesting-rules': false,
            'custom-media-queries': false,
            'custom-properties': true,
            'color-function': true,
            clamp: true,
          },
        }),
        postcssCalc({ preserve: false }),
        postcssColorFunctionalNotation(),
        ...(process.env.NODE_ENV !== 'production'
          ? [
              postcssSorting({
                'properties-order': [
                  'position',
                  'display',
                  'box-sizing',
                  'flex',
                  'grid',
                  'width',
                  'height',
                  'margin',
                  'padding',
                  'border',
                  'background',
                  'color',
                  'font',
                  'text',
                  'transition',
                  'transform',
                  'animation',
                  'other',
                ],
                'unspecified-properties-position': 'bottom',
              }),
            ]
          : []),
        autoprefixer({
          overrideBrowserslist: [
            '> 1%',
            'last 2 versions',
            'not dead',
            'not ie 11',
          ],
        }),
        ...(process.env.NODE_ENV === 'production'
          ? [
              purgecss({
                content: ['./index.html', './src/**/*.js', './src/**/*.html'],
                defaultExtractor: content =>
                  content.match(/[\w-/:]+(?<!:)/g) || [],
                safelist: {
                  // Class/selector safelist (unchanged, now under `standard`).
                  standard: [
                    /^(flex|grid|hidden|block|inline|absolute|relative|fixed|sticky)/,
                    /^(active|disabled|loading|error|success|warning|info)/,
                    /^mobile-/,
                    /^toast-/,
                    /^(fade|slide|bounce|pulse|spin)/,
                    /:hover/,
                    /:focus/,
                    /:active/,
                    /^(sm|md|lg|xl):/,
                    /^(checked|invalid|valid)/,
                    // Direction/variant modifiers built via template literals
                    // (e.g. `period-arrow--${direction}`) never appear as
                    // literal class names in the scanned JS.
                    /^period-arrow--/,
                  ],
                  // Semantic token families referenced from JS inline styles.
                  // Keeps declared tokens alive through the purge so a JS-only
                  // `var(--color-x)` reference can never silently resolve to
                  // nothing in production (see todo/ai-slop-report.md). ~1 KB.
                  variables: [
                    /^--(color|font|spacing|radius|shadow|z-index)/,
                    // Tokens referenced only from JS inline styles — no
                    // surviving CSS rule keeps them alive, so they must be
                    // safelisted explicitly or var() resolves to nothing.
                    /^--(border-width|duration|ease|line-height|transition)/,
                  ],
                  // JS-driven animations: `spin`/`float` are applied from JS
                  // inline styles, so no surviving CSS rule references them
                  // and the purge drops the keyframes (`float` was missing
                  // from production until this entry). `standard` above does
                  // not cover keyframe names — this list does.
                  keyframes: [/^(spin|float)$/],
                },
                variables: true,
                keyframes: true,
                fontFace: true,
              }),
              cssnano({
                preset: cssnanoPresetDefault,
                options: {
                  merge: { rules: false },
                },
              }),
            ]
          : []),
      ],
      map: process.env.NODE_ENV !== 'production' ? { inline: true } : false,
    },
  },
  dev: {
    sourcemap: {
      css: true,
    },
  },
  test: {
    // Run vitest at the workspace's physical location. This workspace is
    // reached through a symlink (C:\Users\krase\repos → F:\AI\repos); without
    // this, setup files realpath to F:\ while the root stays on C:\, producing
    // /@fs/F:/... module ids that the vitest module runner cannot load.
    root: fs.realpathSync(process.cwd()),
    environment: 'jsdom',
    pool: 'forks',
    isolate: false,
    globals: true,
    watch: false,
    setupFiles: ['./tests/setup.js'],
    include: ['tests/**/*.test.js'],
    exclude: ['tests/**/*.skip.test.js'],
    testTimeout: 10000,
    hookTimeout: 10000,
  },
});
