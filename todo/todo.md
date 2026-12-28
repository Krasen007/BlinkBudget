# BlinkBudget To-Do List

[ ] release TWA (Trusted Web Activity) as windows store app...
Lightweight distribution methods that leverage the existing web app without adding heavy framework dependencies.

[ ] Implement ability to disable the Currency sign in the app... src/utils/constants.js:14 — hardcoded €; and give option to change to other symbol like $

[] Cognitive load / complexity cost. Repo rule: files under 500 lines. Violations: DashboardView.js 1609, ReportsView.js 1622, TimePeriodSelector.js 1205, ChartRenderer.js 1125, CustomCategoryManager.js 1029. ReportsView + TimePeriodSelector alone are ~2,800 lines for "beautiful reports" — the guide's calibration question ("right amount?") applies hard here.
