# BlinkBudget To-Do List

[ ] release TWA (Trusted Web Activity) as windows store app...
Lightweight distribution methods that leverage the existing web app without adding heavy framework dependencies.

[ ] Implement ability to disable the Currency sign in the app... src/utils/constants.js:14 — hardcoded €; and give option to change to other symbol like $

core files
**Entry/presets:** `src/views/DashboardView.js`, `src/views/AddView.js`, `src/components/Button.js`, `src/components/QuickAmountPresets.js`, `src/core/amount-preset-service.js`, `src/utils/form-utils/amount-input.js`, `src/utils/form-utils/category-chips.js`, `src/utils/form-utils/type-toggle.js`, `src/core/click-tracking-service.js`, `src/utils/success-feedback.js`, `src/components/CategorySelector.js`, `src/components/CategoryCard.js`, `src/components/CategoryHistoryCard.js`

**Reports/analytics:** `src/views/ReportsView.js`, `src/core/chart-loader.js`, `src/core/chart-config.js`, `src/utils/reports-charts.js`, `src/utils/reports-utils.js`, `src/components/ChartRenderer.js`, `src/core/analytics/AnalyticsInstance.js`, `src/core/analytics/MetricsService.js`, `src/core/analytics/TrendService.js`, `src/core/analytics/ComparisonService.js`, `src/core/analytics/category-usage-service.js`, `src/core/insights-generator.js`, `src/core/backup-service.js`, `src/components/BackupRestoreSection.js`

**Reliability/sync:** `src/core/auth-service.js`, `src/core/firebase-config.js`, `src/core/storage.js`, `src/core/sync-service.js`, `src/core/transaction-service.js`, `src/core/settings-service.js`, `src/core/privacy-service.js`, `src/utils/security-utils.js`, `src/core/data-integrity-service.js`, `firestore.rules`

**Forecasting/planning:** `src/core/forecast-engine.js`, `src/core/analytics/PredictionService.js`, `src/core/Account/account-balance-predictor.js`, `src/core/financial-planning/PlanningDataManager.js`, `src/core/savings-goals-service.js`, `src/views/financial-planning/ForecastsSection.js`, `src/views/financial-planning/OverviewSection.js`, `src/views/financial-planning/GoalsSection.js`, `src/utils/financial-planning-charts.js`, `src/utils/financial-planning-helpers.js`

**Infra/UI:** `src/pwa.js`, `src/router/routes.js`, `src/router/guard.js`, `src/core/router.js`, `src/main.js`, `public/manifest.webmanifest`, `public/offline.html`, `public/offline.js`, `src/styles/*`, `vite.config.js`, `package.json`, `netlify.toml`
