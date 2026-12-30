# BlinkBudget - Fast Expense Tracking

<img src="public/favicon.png" alt="Icon" width="256"/>

**Track your expenses in 3 clicks max.** BlinkBudget transforms expense tracking into a swift, almost unconscious habit with beautiful, actionable insights for smarter financial decisions.

## Quick Start

**Try it now — no install:** [blinkbudget.netlify.app](https://blinkbudget.netlify.app). Add it to your home screen as a PWA, or grab the Android APK (see below).

**Run from source:**

```bash
git clone https://github.com/Krasen007/BlinkBudget.git
cd BlinkBudget
yarn install
yarn run dev   # http://localhost:3000
```

**First result:** open the app, tap **Add**, enter an amount, pick a category — your first expense is logged in 3 clicks and stored locally, online or offline.

## Screenshots

### Desktop View

<img src="public/screenshot-desktop.png" alt="Desktop Screenshot" width="512"/>

### Mobile View

<img src="public/screenshot-mobile.png" alt="Mobile Screenshot"/>

### Financial Planning View

<img src="docs/financialplanning.png" alt="Financial Planning Screenshot" width="512"/>

## Key Features

### Lightning Fast Entry

- **3-click expense logging** - Amount -> Category -> Done | src/views/AddView.js:AddView() | src/components/TransactionForm.js:TransactionForm() | src/utils/form-utils/submission.js:handleFormSubmit()
- **Auto-submit on category selection** - No save buttons needed | src/utils/form-utils/category-chips.js:createCategorySelector() - onSubmit callback | src/utils/form-utils/submission.js:handleFormSubmit()
- **Mobile-optimized interface** focused on speed and simplicity. Bottom navigation loads instantly for returning users without waiting for cloud sign-in | src/core/mobile-utils.js:MobileUtils - mobile detection and optimization | src/components/TransactionForm.js:TransactionForm() - mobile-optimized class
- **Offline-capable** with localStorage and Service Worker persistence | src/pwa.js:registerSW() - Service Worker registration | src/core/transaction-service.js:localStorage operations
- **Local-first operation**: the app can run without cloud configuration using a `local-only` mode, keeping all data in localStorage for offline use and faster startup on mobile.
- **Ghost Transactions** - See historical transaction data when dates are modified. Ghost entries are only created for older edits, not immediate corrections | src/views/EditView.js:ghost transaction rendering | src/core/transaction-service.js:getTransactionsByDate()
- **Dynamic quick amount presets** - Buttons automatically update based on your most frequently used transaction amounts with usage counters and reset functionality. Can be shown or hidden from Settings → Advanced | src/components/QuickAmountPresets.js:QuickAmountPresets() | src/core/amount-preset-service.js:recordAmount() | src/core/amount-preset-service.js:getPresets()
- **Progressive Unlock System** - Advanced financial planning features unlock as you build your 3-click logging habit. Log 30+ transactions to unlock smart budget suggestions, goal insights, deep analytics, and portfolio sync. Log 90+ transactions for income/expense forecasting | src/components/ProgressiveEmptyState.js:ProgressiveEmptyState() | src/views/financial-planning/Section.js:progressive unlock integration

### Transaction Management

- **Multiple transaction types**: Support for Expenses, Income, Transfers, and Refunds, with enhanced validation and error reporting. Typing `-` in the amount field automatically switches to Refund | src/utils/form-utils/type-toggle.js:createTypeToggleGroup() | src/utils/form-utils/validation.js:validateAmount() | src/utils/form-utils/validation.js:validateCategory()
- **Undo for Deleted Transactions**: Accidentally deleted a transaction? An undo toast appears at the bottom of the screen, giving you a chance to restore it. Works for both single and bulk deletions | src/utils/transaction-undo.js:notifyTransactionDeleted() | src/utils/toast-notifications.js:showUndoToast() | src/views/EditView.js:delete with undo | src/views/dashboard/dashboard-selection.js:handleBulkDelete()
- **Spending spike insights**: Each purchase is now judged against its own category (mean + 1.5σ, minimum 5 expenses), so a €15.83 lunch isn't marked "unusually large" just because the month also has €1.65 bus tickets. Single-purchase categories no longer report "100.0% of category spending."
- **Category drill-downs**: Clicking a category opens a history strip showing 12-month spending trends. Tapping a month re-filters the transaction list using the same state as the Spent-card arrows. Account filter is honored while period filters are deliberately bypassed.
- **Save by re-tapping the type**: While editing, clicking the already-selected transaction type saves the transaction once its category (or transfer destination) is chosen, instead of doing nothing | src/components/TransactionForm.js:type toggle click handler | src/components/TransactionForm.js:submitEditForm

### Insights & Drill-downs

- **Sankey chart**: Responsive and consistent with other Insights charts. Nodes are keyboard-focusable, labeled with category and percentage, and tooltips appear positioned from their bounds.
- **Drill-down spending graph**: Month-by-month history strip appears when drilling into tags from Reports or account types from Explore Accounts.
- **Category reorder**: Custom category sorting now correctly syncs to the cloud. Sort order (0, 1, 2…) plus updatedAt are written on each category and sent to Firestore.
- **Dashboard performance**: Transaction bars are DOM buttons scaled by CSS custom properties instead of Chart.js canvas, so the dashboard loads instantly without waiting on the lazy chart chunk.
- **Data recovery**: Page to read BlinkBudget data from this browser's local storage without loading the app or connecting to Firebase
- **Optional transaction descriptions**: Add notes to transactions or leave them blank, as you prefer | src/components/TransactionForm.js:noteField creation | src/utils/form-utils/submission.js:prepareTransactionData()
- **Custom Category Management**: Create, edit, and manage your own expense categories for personalized tracking | src/components/CustomCategoryManager.js:CustomCategoryManager() | src/core/custom-category-service.js:CustomCategoryService
- **Category Reordering**: Organize your expense categories in a way that works best for you. Reordering now respects filtered views — arrow-move reorders only the currently visible categories and persists that order, including syncing your custom order to the cloud via Firestore. Previously it reordered across all categories (including hidden types), so moves inside a filtered view often had no visible effect | src/core/custom-category-service.js:reorder() | src/components/CustomCategoryManager.js:arrow-move handlers
- **Tags System**: Add custom tags to transactions for flexible organization and analysis beyond categories. Features a 3-state filter — tap once to include transactions with the tag, tap twice to exclude them (shows the tag crossed out), tap a third time to restore the default state. Tags are now supported on all transaction types including refunds | src/utils/form-utils/transaction-tags.js:createTransactionTagSelector() | src/utils/form-utils/transaction-tags.js:applyExpenseTagToTransactionData() | src/views/DashboardView.js:tag filtering
- **Tags while logging** - Pick a tag directly on the Add Transaction form, no need to open an existing transaction to tag it | src/components/TransactionForm.js:tag selector integration | src/utils/form-utils/transaction-tags.js:createTransactionTagSelector()
- **Tags work offline** - Transaction labels are resolved from local data, so they still render with no internet connection | src/utils/form-utils/transaction-tags.js:getTransactionTagName() | src/components/TransactionListItem.js:tag label rendering
- **Streamlined transaction indicators**: Simplified notifications and indicators for different transaction types:
  - **Refunds** are marked with an ↑ arrow to indicate money coming back | src/components/TransactionListItem.js:sign assignment for refund type
  - **Transfers** are marked with a ⇆ arrow to indicate money moving between accounts | src/components/TransactionListItem.js:sign assignment for transfer type
- **Refunds show up in Reports** - Refunds were always saved and counted correctly, but were then filtered out before the report charts were drawn, so refund-heavy months looked emptier than they really were | src/utils/reports-charts.js:category chart data | src/core/analytics/AnalyticsCache.js:invalidate()
- **Smart categorization**: Visual category chips for easy identification:
  - Food & Groceries, Dining & Coffee, Housing & Bills
  - Transportation, Leisure & Shopping, Personal Care
  - Plus your custom categories for complete control | src/utils/form-utils/category-chips.js:createCategoryChip() | src/core/custom-category-service.js:getAllCategoryNames()
- **Scrolling category chips** - Category chips live in a naturally scrolling grid with no pagination controls; Ctrl+wheel and trackpad pinch keep their native browser-zoom behavior | src/utils/form-utils/category-chips.js:createCategorySelector()
- **Multi-account support** (Checking, Savings, Credit Card, Cash) | src/core/Account/account-service.js:getAccounts() | src/components/TransactionForm.js:account selection
- **Account-to-account transfers** with automatic balance updates | src/utils/form-utils/category-chips.js:transfer account rendering | src/core/transaction-service.js:updateAccountBalances()
- **Data integrity validation** - Smart checks that recognize all transaction types while minimizing false warnings. Malformed amounts such as "1.2.3", "1,,25", and "12abc" are now rejected, while finite numeric inputs (including very small values like 0.0000001) are accepted | src/core/data-integrity-service.js:validateTransaction() | src/utils/form-utils/validation.js:validateAmount() | src/utils/form-utils/validation.js:parseAmount()
- **Filter transactions by category** tap on the name to show | src/components/TransactionListItem.js:onCategoryClick handler | src/views/DashboardView.js:category filtering
- **Date filtering functionality** tap on the name to show | src/components/TransactionListItem.js:onDateClick handler | src/views/DashboardView.js:date filtering
- **Integrated category filtering** between Reports and Dashboard views for consistent analysis across all sections | src/views/ReportsView.js:category filter sync | src/views/DashboardView.js:category filter sync
- **Smart time period navigation** with dynamic labels showing specific months and years | src/views/DashboardView.js:time navigation | src/utils/date-utils.js:date formatting
- **Quarter-based navigation** for reports — Quickly jump between Q1, Q2, Q3, and Q4 periods when viewing reports for faster period switching | src/components/TimePeriodSelector.js:handleQuarterNavigation | src/utils/reports-utils.js:quarter helpers
- **Day-level navigation for Today** - The Today period now carries the same `← →` arrows as This Month, Last Month, This Quarter and This Year, so you can step back to Yesterday and the days before it | src/components/TimePeriodSelector.js:TimePeriodSelector() | src/views/ReportsView.js:time period state
- **Year in Review (Wrapped)** - A slide-through recap of your year, launched from a "YYYY Wrapped" button at the bottom of Financial Planning → Insights: cover, money summary, top categories, biggest and lightest months, weekly spending rhythm, standout transactions, steady bills, budget/goal/investing summaries, and a closing look at your logging habits. Includes a year switcher, Previous/Next buttons, keyboard arrows, and swipe navigation; slides without data are skipped | src/components/wrapped/wrapped-banner.js:createWrappedBanner() | src/views/WrappedView.js:WrappedView() | src/utils/wrapped-metrics.js:getAvailableWrappedYears() | src/components/wrapped/wrapped-cards.js:buildWrappedSlides()
- **Honest category percentages** - When you hide categories in a report chart, the tooltip shows both the original share and the recalculated share, so the remaining numbers still make sense | src/utils/reports-charts.js:category chart tooltips
- **Transaction Split** - Hold transaction to split in two | src/core/transaction-service.js:split()
- **Duplicate transactions** - Long-press any transaction in the dashboard to duplicate it instantly | src/core/transaction-service.js:copy()
- **Enter to save in edit mode** - Pressing Enter while editing a transaction now automatically saves it, matching the behavior in reports | src/components/TransactionForm.js:TransactionForm | src/components/TransactionForm.js:Enter key handler
- **Bulk transaction editing** - Long-press to enter multi-select mode, select multiple transactions, and edit or delete them in bulk | src/views/DashboardView.js:multi-select | src/components/TransactionListItem.js:long-press selection
- **Change Date in bulk edit** - Reschedule multiple selected transactions at once from the bulk edit menu, with every updated transaction highlighted when you return to the dashboard | src/components/BulkEditDialog.js:BulkEditDialog() | src/utils/success-feedback.js:markTransactionForHighlight()
- **Multi-select visual feedback** - Clear selection indicators and count display when selecting transactions | src/views/DashboardView.js:selection mode | src/styles/main.css:bulk-actions styles

### Dashboard & Analytics

- **Real-time balance calculations** across all accounts. Dashboard label changes to "Total Filtered" when a filter is active so it's clear the number shown is not your full balance | src/core/Account/account-service.js:getAccounts() | src/views/DashboardView.js:balance display
- **Transaction history** with edit/delete capabilities | src/components/TransactionList.js:TransactionList() | src/views/DashboardView.js:transaction rendering
- **Visual feedback** for recently added transactions | src/utils/success-feedback.js:highlightTransactionSuccess() | src/components/TransactionListItem.js:highlight animation
- **Visual feedback for edited transactions** - Edited transactions briefly pulse green so you can instantly spot what just changed | src/utils/success-feedback.js:markTransactionForHighlight() | src/components/TransactionListItem.js:highlight animation
- **Enhanced data visualization** with consistent colors for transactions | src/utils/reports-charts.js:chart rendering | src/utils/constants.js:COLOR definitions
- **Seamless category filtering** between Reports and Dashboard views for consistent analysis | src/views/ReportsView.js:category filter state | src/views/DashboardView.js:category filter state
- **Category history strip** - Drilling into a category shows how it moved month by month over the last 12 months (or every month you have data for) right above the list, rendered with fast CSS bars instead of Chart.js so the dashboard loads instantly. Tapping a month filters the list to it
- **Explore Accounts** - Reports lists one card per account type (Cash, Checking Account, Savings, ...) with its spending for the selected period, so tapping a type opens the dashboard filtered to every transaction of those accounts | src/components/CategorySelector.js:Explore Accounts section | src/utils/account-breakdown-utils.js:buildAccountTypeBreakdown() | src/utils/account-filter-utils.js:buildAccountTypeFilter() | src/views/DashboardView.js:account type filtering

### Insights From Your Data

BlinkBudget turns your 3-click data into actionable insights using statistical heuristics:

#### **Spending Intelligence**

- **Category Usage Frequency Analysis** - Track how often you use each category | src/core/analytics/category-usage-service.js:getMostFrequentCategories() | src/core/analytics-engine.js:generateSpendingInsights()
- **Top Movers Analysis** - Discover your biggest spending changes month-over-month, shown as signed deltas (green for spending less, red for spending more) with a tooltip explaining exactly what changed | src/core/insights-generator.js:categoryMovers() | src/core/insights-generator.js:categoryExpenseTotals() | src/views/financial-planning/insights-movers-timeline.js:createTopMoversSection()
- **Historical Timeline Comparisons** - Compare current spending to previous periods | src/core/analytics/ComparisonService.js:comparePeriodsSpending() | src/core/analytics-engine.js:historical comparisons
- **Recurring & Subscriptions Detection** - BlinkBudget spots fixed-price, regular spending such as rent, subscriptions and memberships, then lists each one with its cadence, amount and next expected date, so nothing quietly drains your balance | src/core/recurring-detector.js:RecurringDetector:detectRecurring() | src/views/financial-planning/insights-recurring.js:createRecurringCard()
- **Key Takeaways** - The three most relevant insights for the month you are browsing, ranked by severity, so you get the point without reading every card | src/views/financial-planning/insights-takeaways.js:createTakeawaysSection() | src/core/insights-generator.js:insight generation

#### **Budget Optimization**

- **Smart Budget Recommendations** - Statistical suggestions based on your spending patterns | src/components/BudgetSuggestion.js:BudgetSuggestion() | src/core/analytics-engine.js:budget optimization
- **Category Optimization** - Recommendations to switch categories for better tracking | src/core/insights-generator.js:topMovers() | src/core/custom-category-service.js:category suggestions
- **Spending Reduction Suggestions** - Tailored advice to meet savings goals | src/core/analytics/TrendService.js:getTrendAnalysis() | src/core/savings-goals-service.js:goal tracking
- **Budget Health Monitoring** - Real-time status of all budget limits | src/core/budget-service.js:getByCategory() | src/core/insights-generator.js:budget status

#### **Anomaly Detection**

- **Unusual Spending Alerts** - Automatic detection of atypical transactions, judged per category so a €15 lunch isn't flagged just because the same month includes cheap bus tickets. Categories with a single purchase no longer report misleading "100% of category spending" messages | src/core/analytics/AnomalyService.js:detectAnomalies() | src/core/analytics/AnomalyService.js:AnomalyService.detectUnusualTransactions()
- **Large Transaction Warnings** - Notifications for purchases outside your normal range, using statistical detection (average plus 1.5x standard deviation) with a minimum of five expenses per category | src/core/analytics/AnomalyService.js:detectSpendingSpikes() | src/core/analytics-engine.js:transaction validation
- **Enhanced Anomaly Detection** - Improved AnomalyService with better spending pattern analysis and more accurate alerts | src/core/analytics/AnomalyService.js:enhanced detection logic
- **Unusual Spending Flags in Chart Tooltips** - Hovering a month or a day in the Trend and Timeline charts tells you how many outlier expenses that period contained, instead of a "percentage of total" that means nothing for a time series | src/core/analytics/AnomalyService.js:buildPeriodMarkers() | src/components/financial-planning/TrendBarChartCard.js:TrendBarChartCard() | src/components/financial-planning/TimelineYoYCard.js:TimelineYoYCard()
- **Dismissed alerts stay dismissed** - Dismissing an anomaly alert now persists across restarts and app updates, stored in localStorage instead of sessionStorage | src/views/dashboard/dashboard-anomalies.js:loadDismissedAnomalyIds() | src/views/dashboard/dashboard-anomalies.js:saveDismissedAnomalyId()

#### **Personal Finance Metrics**

- **Personal Inflation Rate** - Track how inflation affects your specific spending | src/components/InflationTrends.js:InflationTrends() | src/utils/inflation-chart-utils.js:calculatePersonalInflation()
- **Savings Rate Tracking** - Monitor your savings performance over time | src/core/savings-goals-service.js:calculateSingleGoalProgress() | src/core/analytics/MetricsService.js:savings calculations
- **Savings Rate on the Trend Chart** - An amber dashed line plots your savings rate on its own percentage axis, so you can see whether the money you actually keep grows month over month | src/components/financial-planning/TrendBarChartCard.js:aggregateTrendData() | src/components/financial-planning/TrendBarChartCard.js:TrendBarChartCard()

### Financial Planning & Insights

BlinkBudget includes a comprehensive financial planning suite with 6 specialized sections to help you take control of your financial future:

#### **Overview Section**

- **Net Worth Tracking** - Assets vs liabilities visualization | src/views/financial-planning/OverviewSection.js:netWorth calculation | src/core/analytics/MetricsService.js:net worth tracking
- **Net Balance Chart** - Planned visualization of net worth and net balance over time for clearer portfolio trends | src/views/financial-planning/InvestmentsSection.js:InvestmentsSection() | src/core/investment-tracker.js:portfolio management
- **Savings Rate Analysis** - Monthly and yearly savings performance | src/core/savings-goals-service.js:calculateSingleGoalProgress() | src/views/financial-planning/OverviewSection.js:savings display
- **Key Financial Metrics** - Income-to-expense ratio, average daily spending | src/core/analytics/MetricsService.js:calculateIncomeVsExpenses() | src/views/financial-planning/OverviewSection.js:metrics display
- **Honest emergency-fund metric** - The emergency-fund card is tied to tracked net balance but labeled as a proxy; it does not measure liquid savings | src/views/financial-planning/OverviewSection.js:createEmergencyFundCard() | src/views/financial-planning/OverviewSection.js:estimateEmergencyFundCoverage()
- **Honest goal progress** - Goal progress uses the manually maintained balance only, and the UI discloses that it is not account- or transaction-linked | src/views/financial-planning/GoalsSection.js:GoalsSection() | src/core/savings-goals-service.js:calculateSingleGoalProgress()

#### **Forecasts Section**

- **Income/Expense Predictions** - Forecasting based on historical patterns | src/views/financial-planning/ForecastsSection.js:ForecastsSection() | src/core/analytics/PredictionService.js:generatePredictions()
- **Account Balance Projections** - Future balances for all accounts up to 12 months | src/core/Account/account-balance-predictor.js:projectBalances() | src/views/financial-planning/ForecastsSection.js:balance projections
- **Cash Flow Analysis** - Predicted cash inflows and outflows | src/core/forecast-engine.js:generateIncomeForecasts() | src/views/financial-planning/ForecastsSection.js:cash flow display
- **Goal Connection** - Forecasts show whether your projected balance will reach an active savings goal by its target date | src/core/forecast-engine.js:\_generateGoalComparison() | src/views/financial-planning/ForecastsSection.js:goal connection card
- **Honest forecasts** - Statistical forecasts say they are not event-based cash projections or guarantees, and the forecast-income goal projection was removed. The projected balance now starts from the same calculation as net worth, range charts read the engine's real confidence intervals, and each forecast card notes that scheduled bills and paydays are not included | src/core/forecast-engine.js:generateIncomeForecasts() | src/views/financial-planning/ForecastsSection.js:ForecastsSection()

#### **Investments Section**

- **Grouped holdings with average cost** - Purchases of the same symbol are grouped into one holding showing total shares and average cost; lots are listed oldest-first, and editing a lot's date moves it to the correct position | src/views/financial-planning/InvestmentsSection.js:InvestmentsSection() | src/core/investment-tracker.js:getHoldingsGrouped()
- **Simple investment form** - The form asks only for symbol, shares, purchase price, and purchase date, with optional notes; the name and current-price fields were removed | src/views/financial-planning/InvestmentsSection.js:createInvestmentFormControls() | src/views/financial-planning/InvestmentsSection.js:createLotEditForm()
- **Per-holding Add and Delete** - Each holding has a small "Add" button that opens the form pre-filled with that symbol and focuses the Shares input, and a "Delete" button that removes every purchase for that symbol after confirmation | src/views/financial-planning/InvestmentsSection.js:refreshInvestmentsList() | src/core/investment-tracker.js:removeInvestmentById()
- **Total Portfolio Value** - Quick overview of your investment portfolio worth; Gain/Loss and Value displays were removed, so only Total remains | src/core/investment-tracker.js:calculatePortfolioValue() | src/views/financial-planning/InvestmentsSection.js:createInvestmentsList()
- **Full-precision shares and UTC dates** - Shares are stored and displayed at full precision instead of rounded to four decimals, and purchase dates are standardized on UTC calendar dates | src/views/financial-planning/InvestmentsSection.js:formatShares() | src/core/investment-tracker.js:getHoldingsGrouped()

#### **Goals Section**

- **Long-term Goal Planning** - Set and track financial objectives (retirement, house, etc.) | src/views/financial-planning/GoalsSection.js:GoalsSection() | src/core/goal-planner.js:planGoals()
- **Mobile Goal Setup** - Optimized mobile prompts for easy goal creation on your phone | src/core/mobile-utils.js:MobileUtils.isMobile() | src/views/financial-planning/GoalsSection.js:GoalsSection()
- **Savings Targets** - Monthly savings requirements to reach goals | src/core/goal-planner.js:calculateRequiredMonthlySavings() | src/views/financial-planning/GoalsSection.js:targets display
- **Progress Visualization** - Charts showing goal completion status | src/views/financial-planning/GoalsSection.js:progress charts | src/utils/financial-planning-charts.js:goal progress
- **Milestone Tracking** - Celebrate achievements along the journey | src/core/goal-planner.js:calculateGoalProgress() | src/views/financial-planning/GoalsSection.js:milestone display
- **Cancel Button** - Added a cancel button to prevent accidental goal modifications and improve user experience during goal creation and editing
- **Goal Cash Flow Insights** - After logging 30+ transactions, connect your spending patterns to long-term savings goals with personalized recommendations | src/views/financial-planning/GoalsSection.js:goal recommendations | src/core/savings-goals-service.js:getGoalRecommendations()
- **Goal form labels** - Goal create and edit forms switch the visible and accessible label between "Current balance" and "Amount paid", with stable validation-error IDs and synchronized aria-invalid states | src/views/financial-planning/goals-form.js:createGoalFormControls() | src/views/financial-planning/goals-list.js:createGoalsList()
- **Instant goal save** - Goal creation closes and clears the form immediately after saving; a shared post-save callback refreshes the list, summary, insights, and empty state so new goals show Edit/Delete controls | src/views/financial-planning/goals-form.js:createGoalFormControls() | src/views/financial-planning/GoalsSection.js:GoalsSection()
- **Inverted option persists** - The goal planner persists the inverted option through edits, so the flag survives updates | src/core/goal-planner.js:updateGoal()
- **Emergency-fund recommendations** - Recommendations recognize the generated "Build Emergency Fund" name and remain available when no matching goal exists; savings are no longer inferred from transaction categories | src/core/savings-goals-service.js:getGoalRecommendations()

#### **Insights Section**

- **Spending Pattern Analysis** - Identify trends and anomalies in your habits | src/views/financial-planning/InsightsSection.js:InsightsSection() | src/core/analytics/TrendService.js:spending patterns
- **Budget Recommendations** - Statistical suggestions for optimization | src/components/BudgetSuggestion.js:BudgetSuggestion() | src/views/financial-planning/InsightsSection.js:recommendations display
- **Personal Inflation Trends** - Track how inflation affects your personal finances | src/components/InflationTrends.js:InflationTrends() | src/views/financial-planning/InsightsSection.js:inflation trends
- **Unusual Spending Detection** - Automatic alerts for atypical transactions, with a configurable sensitivity (σ threshold) in Settings so ordinary purchases stop triggering warnings | src/core/analytics/AnomalyService.js:detectAnomalies() | src/components/AnomalyThresholdSection.js:AnomalyThresholdSection() | src/views/financial-planning/InsightsSection.js:anomaly alerts
- **Clearer Trend Chart** - Income (green) and expenses (red) are drawn as a single centered column per month or year instead of two side-by-side bars, which makes the net position obvious at a glance | src/components/financial-planning/TrendBarChartCard.js:TrendBarChartCard()
- **Year-over-Year Timeline** - A cumulative timeline card compares this year against the last, so you can see exactly where you stand relative to your own history. An "All year" toggle (month grain) overlays one cumulative line per month for a whole-year comparison at a glance | src/components/financial-planning/TimelineYoYCard.js:calculateYoYCumulative() | src/components/financial-planning/TimelineYoYCard.js:TimelineYoYCard()
- **One Clear Insights View** - The duplicated KPI summary bar and the Daily Expenses section that overlapped the Timeline card have been removed, and the Reports counterpart is now titled "Spending Insights" so no two screens share a name | src/views/financial-planning/InsightsSection.js:InsightsSection() | src/components/financial-planning/TrendBarChartCard.js:TrendBarChartCard()

#### **Budgets Section**

- **Category Budget Limits** - Set and monitor spending limits per category | src/core/budget-service.js:save() | src/views/financial-planning/BudgetsSection.js:BudgetsSection()
- **Budget Health Tracking** - Real-time status (on track, at risk, exceeded) | src/core/budget-service.js:getByCategory() | src/views/financial-planning/BudgetsSection.js:health status
- **Overspending Alerts** - Notifications when approaching limits | src/core/budget-service.js:getByCategory() | src/views/financial-planning/BudgetsSection.js:alerts
- **Budget Performance Reports** - Historical budget adherence analysis | src/core/budget-service.js:getAll() | src/views/financial-planning/BudgetsSection.js:performance reports
- **Automatic Budget Suggestions** - After logging 30+ transactions, BlinkBudget suggests category budgets based on your actual spending history. Accept, adjust, or dismiss each suggestion; dismissed suggestions persist across navigation and apply to the latest stored set even if storage fails | src/components/BudgetSuggestion.js:BudgetSuggestion() | src/core/budget-planner.js:suggestBudgets() | src/views/financial-planning/BudgetsSection.js:BudgetsSection() | src/utils/constants.js:STORAGE_KEYS
- **Budgets scale with the report period** - Monthly budgets automatically scale to the selected report period (×3 for a quarter, ×12 for a year), so category cards and the summary card always show realistic limits instead of comparing a whole period against a single month | src/core/budget-service.js:getByCategory() | src/views/financial-planning/BudgetsSection.js:BudgetsSection()

### User Experience & UI

- **Keyboard-aware UI** that adapts to virtual keyboard | src/core/mobile-utils.js:MobileUtils - keyboard detection | src/core/mobile-utils.js:handleViewportResize()
- **PWA support** - Installable as a standalone app with offline support and visual update notifications when new versions are available | src/pwa.js:registerSW() - Service Worker | src/pwa.js:showUpdateConfirmation() - update notifications
- **Android TWA support** - Trusted Web Activity for native Android app experience with Play Store deployment | src/pwa.js:TWA support configuration | public/.well-known/assetlinks.json - TWA verification
- **Keyboard shortcut (Escape key)** to exit Settings and return to dashboard | src/core/mobile-utils.js:handleKeyDown() - Escape key handling | src/views/SettingsView.js:keyboard navigation
- **Helpful tips on each section** | src/utils/tooltip-config.js:tooltip configuration
- **Password visibility toggle** - An eye icon in password fields lets you reveal or hide the text as you type | src/views/LoginView.js:eye button with toggle logic | src/views/LoginView.js:password visibility toggle
- **Top-tier Security** - Advanced XSS protection, strict URL validation, comprehensive privacy compliance, and regular security patches | src/utils/security-utils.js:safeJsonParse() | src/core/privacy-service.js:privacy controls
- **Functional component primitives** - A pure-factory Button component and DOM helpers for consistent UI behavior | src/components/Button.js:ButtonComponent | src/utils/dom-factory.js:createButton()
- **Enhanced color schemes** with improved text contrast for better readability — a --color-primary-text contrast token (primary-300) is applied to the active mobile nav, the landing hero tagline, the "Forgot Password?" link, and the settings issue link; danger buttons use dark-error styling | src/utils/constants.js:COLOR definitions | src/styles/base.css:color scheme variables
- **Accessibility associations** - Login/reset email and password inputs and the transaction note textarea have proper label/id associations; validation errors have stable IDs, descriptions, and synchronized aria-invalid states | src/views/LoginView.js:LoginView() | src/components/TransactionForm.js:TransactionForm()
- **Simplified landing page** - The landing page was reduced to four sections (hero, a tabbed screenshot preview, concrete capabilities, CTA/footer) with dead screenshot-wall CSS removed; the preview image and caption share a focusable tab panel with proper ARIA relationships | src/views/LandingView.js:LandingView()
- **Improved Reports navigation** with filter preservation and breadcrumb indicators for quick category return | src/views/ReportsView.js:navigation state | src/utils/navigation-helper.js:breadcrumb navigation

### Backup & Restore

- **Automatic daily backup** stored in Firebase, representing yesterday's state. Backup information shows the date only — no misleading time component | src/core/backup-service.js:createBackup() | src/core/sync-service.js:Firebase sync
- **Single backup** overwritten each day to keep storage simple. | src/core/backup-service.js:createBackup() | Firebase storage strategy
- **Restore from last backup** replaces current data with the backup (warning shown). | src/core/backup-service.js:restoreBackup() | src/components/BackupRestoreSection.js:restore confirmation
- **Offline safe**: backup skips when offline; restore requires internet. | src/core/backup-service.js:offline safety check | src/components/NetworkStatus.js:connection status
- **User feedback** via custom events showing start, success, and failure. | src/core/backup-service.js:backup event dispatch | src/utils/toast-notifications.js:backup feedback
- **Failures are logged** - A restore that fails server-side now writes the real error to the console alongside the alert, so nothing is lost once the dialog is dismissed | src/components/BackupRestoreSection.js:BackupRestoreSection() | src/core/backup-service.js:restoreBackup()

### Data Management & Sync

BlinkBudget provides robust data management with cloud synchronization and local-first storage:

#### **Cloud Synchronization**

- **Firebase Integration** - Real-time sync across all your devices | src/core/sync-service.js:SyncService | src/core/auth-service.js:Firebase auth
- **Automatic Conflict Resolution** - Smart merging when data changes on multiple devices | src/core/sync-service.js:mergeArraysById() | src/core/data-integrity-service.js:conflict resolution
- **Offline-First Architecture** - Works perfectly offline, syncs when connection restored | src/core/sync-service.js:pullFromCloud() | src/components/NetworkStatus.js:connection monitoring
- **Incremental Sync** - Only syncs changed data to minimize bandwidth usage | src/core/sync-service.js:pushToCloud() | src/core/transaction-service.js:change tracking
- **Stable category sync** - Category normalization replaces changed entries with shallow copies, preserving original local objects for merge comparison, so stale local sort orders are persisted correctly | src/core/sync-service.js:SyncService

#### **Data Export & Import**

- **JSON Export** - Complete data export in human-readable format | src/components/DataManagementSection.js:JSON export handler | src/core/backup-service.js:createEmergencyExport()
- **CSV Export** - Spreadsheet-compatible export for analysis | src/components/DataManagementSection.js:CSV export handler | src/core/backup-service.js:\_convertToCSV()
- **Selective Export** - Export specific date ranges or categories | src/components/DataManagementSection.js:date-range export handler | src/core/backup-service.js:createEmergencyExport()
- **Import Validation** - Safe import with data integrity checks | src/components/DataManagementSection.js:import handler | src/core/data-integrity-service.js:import validation
- **Honest Export Feedback** - If a backup could only be assembled partially, the dialog now reports "Export Partially Complete" and names the missing sections instead of claiming full success, so you never trust a file that quietly lost your budgets | src/components/DataManagementSection.js:DataManagementSection() | src/core/backup-service.js:createEmergencyExport()

#### **Account Management**

- **Account Deletion** - Complete account removal with data cleanup | src/core/Account/account-deletion-service.js:initiateAccountDeletion() | src/components/AccountDeletionSection.js:deletion UI
- **Data Portability** - Full control over your financial data | src/components/DataManagementSection.js:data portability handler | src/core/privacy-service.js:data export

### Security & Privacy

BlinkBudget employs enterprise-grade security measures to protect your sensitive financial data:

#### **Authentication & Access Control**

- **Firebase Authentication** - Secure sign-in with email/password providers, including browser popup flows for sign-in, sign-up, and password reset | src/core/auth-service.js:AuthService | Firebase auth configuration
- **Session Management** - Automatic session timeout and renewal | src/core/auth-service.js:init() | Firebase session handling
- **Multi-Device Security** - Secure sync across all your devices | src/core/sync-service.js:startRealtimeSync() | src/core/auth-service.js:multiDeviceAuth
- **Account Recovery** - Safe password reset and account recovery options | src/core/auth-service.js:resetPassword() | Firebase recovery flows
- **Guest access** - Signed-out visitors can use the dashboard and expense entry without signing in, while other protected routes remain guarded | src/views/LoginView.js:LoginView() | src/core/auth-service.js:startGuestSession() | src/router/guard.js:routeGuard()

#### **Data Protection**

- **Firestore Security Rules** - Server-side access controls with strict owner-scoped document access, an allowlist validator for settings writes, and delete rules that enforce ownership (covered by tests) | firestore.rules:security rules | Firebase security configuration
- **User Data Isolation** - Complete separation of user data with strict ownership verification | src/core/auth-service.js:getUserId() | firestore.rules:user data rules
- **Session Isolation** - Signing out or switching accounts fully tears down sync state, clears persisted analytics caches, and prevents pending backups or sync markers from leaking into the next session | src/core/session-reset.js:session reset | src/core/sync-service.js:stopAndReset() | src/core/backup-service.js:init()/teardown()
- **Encryption in Transit** - All data transmitted over HTTPS/TLS | Firebase HTTPS enforcement | SSL/TLS configuration
- **Input Sanitization** - Comprehensive XSS and injection protection: hardened HTML escaping, input sanitization that strips active content, validators for colors/URLs/CSV cells, and a safe JSON parser used at every parse site | src/utils/security-utils.js:escapeHtml() | src/utils/security-utils.js:sanitizeInput() | src/utils/security-utils.js:safeJsonParse() | src/utils/form-utils/validation.js:input sanitization

#### **Privacy Features**

- **Local-First Storage** - Primary data stored on your device | src/core/transaction-service.js:localStorage operations | src/core/Account/account-service.js:local storage
- **Minimal Data Collection** - Only essential data stored in the cloud | src/core/privacy-service.js:isDataMinimizationEnabled() | Firebase data minimization
- **No Third-Party Analytics** - Your data never shared with external services | src/core/privacy-service.js:getPrivacySettings() | Privacy policy enforcement
- **Transparent Data Usage** - Clear explanation of all data processing | src/core/privacy-service.js:getPrivacyDashboard() | Privacy documentation

#### **Security Best Practices**

- **Planned: Regular Security Audits** - Continuous monitoring and vulnerability assessment (securityAudits() function not yet implemented)
- **Dependency Updates** - Automated security patch management | Implemented (Yarn update workflow with automated dependency management)
- **Secure Coding Standards** - Input validation, output encoding, and secure defaults | src/utils/security-utils.js:secure coding | Development standards
- **Privacy by Design** - Privacy considerations built into every feature | src/core/privacy-service.js:sanitizeDataForStorage() | Feature development guidelines

### Performance & Progressive Web App

BlinkBudget delivers exceptional performance with modern web technologies:

#### **Performance Optimization**

- **Instant Loading** - Background data preloading and intelligent caching | src/views/dashboard/dashboard-preloads.js:scheduleDashboardPreloads() | src/core/analytics/AnalyticsCache.js:cache management
- **5-Minute Cache System** - Fresh data with instant app startup | src/core/analytics/AnalyticsCache.js:setToPersistentStorage() | Cache TTL management
- **Incremental Rendering** - Progressive content loading for smooth UX | src/views/dashboard/dashboard-preloads.js:scheduleDashboardPreloads() | src/components/TransactionList.js:progressive loading
- **Background Data Refresh** - Automatic updates without blocking the UI | src/core/sync-service.js:startRealtimeSync() | src/views/DashboardView.js:background refresh
- **Performance Monitoring** - Built-in performance tracking and optimization | src/core/analytics-engine.js:performance tracking | Performance metrics collection
- **No Leaked Charts** - Chart instances are destroyed when you switch financial-planning sections or leave the view, so long sessions no longer pile up dead charts in memory | src/components/NetBalanceChart.js:createNetBalanceChart() | src/views/FinancialPlanningView.js:renderSection
- **Visible Chart Failures** - If a chart cannot be constructed, you get a readable fallback message instead of a blank card, so a broken chart is never mistaken for "no data" | src/components/ChartRenderer.js:showChartFallback() | src/components/ChartRenderer.js:ChartRenderer
- **No Remounted Views** - Tab changes update the existing view instead of remounting it, avoiding redundant section renders and repeated planning-data loads; the router handles section changes, including browser back/forward | src/views/FinancialPlanningView.js:switchSection() | src/router/routes.js:loadCachedOrImport()

#### **Progressive Web App Features**

- **Offline-First Architecture** - Full functionality without internet connection | src/pwa.js:registerSW() | src/core/sync-service.js:offline operations
- **Service Worker** - Intelligent caching and background sync | src/pwa.js:registerSW() | Service Worker caching strategies
- **Stale-chunk recovery** - If a cached script fails to load after an update, reload attempts are capped and a readable error toast is shown instead of looping | src/pwa.js:vite:preloadError handler
- **App Installation** - Install as standalone app on desktop and mobile | src/pwa.js:PWA installation | manifest.webmanifest:PWA configuration
- **Push Notifications** - Update notifications and important alerts | src/pwa.js:update notifications | Push notification system
- **Background Sync** - Automatic data synchronization when connection restored | src/core/sync-service.js:pushToCloudSafe() | Service Worker sync API

#### **Mobile Optimization**

- **Touch-Friendly Interface** - 56px minimum touch targets | src/utils/constants.js:TOUCH_TARGETS | Mobile touch optimization
- **Responsive Design** - Optimized for all screen sizes | src/styles/main.css:responsive design | CSS media queries
- **Gesture Support** - Swipe, long-press, and touch interactions | src/core/mobile-utils.js:gesture support | Touch event handlers
- **Virtual Keyboard Adaptation** - UI adjusts for keyboard visibility | src/core/mobile-utils.js:keyboard adaptation | Viewport management
- **Android TWA Support** - Native Android app experience via Trusted Web Activity | src/pwa.js:TWA configuration | Android TWA deployment

#### **Caching Strategy**

- **Multi-Level Caching** - Browser, service worker, and application caching | src/core/analytics/AnalyticsCache.js:set() | Cache hierarchy
- **Smart Invalidation** - Cache updates only when data changes | src/core/analytics/AnalyticsCache.js:invalidate() | Cache invalidation logic
- **Compression Optimization** - Minified assets and gzip compression | vite.config.js:compression | Build optimization
- **Asset Optimization** - Image optimization and lazy loading | vite.config.js:asset optimization | Lazy loading strategies
- **Network-Aware Loading** - Adaptive loading based on connection quality | src/components/NetworkStatus.js:network awareness | Adaptive loading strategies

### Settings & Customization

- **General Settings section** - Unified Refresh App, Install App, and Logout actions | src/components/GeneralSection.js:GeneralSection() | src/views/SettingsView.js:settings management
- **Account management** - Add, edit, delete accounts | src/components/AccountSection.js:AccountSection() | src/core/Account/account-service.js:account operations
- **Date format preferences** (US, ISO, EU formats) applied consistently across transaction lists, CSV exports, goal dates, and filter summaries. A note in Settings explains that the date picker itself follows the browser/OS locale | src/core/settings-service.js:saveSetting() | src/utils/date-utils.js:date formatting
- **Data export/import** capabilities | src/components/DataManagementSection.js:DataManagementSection() | src/core/backup-service.js:createEmergencyExport()/restoreBackup()
- **Data Integrity Report** - A quick, readable summary of what the app found the last time it checked your stored data, so you can spot problems before they surprise you | src/components/IntegrityReport.js:IntegrityReport() | src/core/data-integrity-service.js:validateTransaction()
- **Editing an account preserves it** - Saving an account no longer resets its balance or its creation date; both are kept, covered by a regression test | src/components/AccountSection.js:AccountSection() | src/core/Account/account-service.js:updateAccount()
- **Recoverable account list** - If the account list fails to render you get an inline alert with a Retry button instead of a blank panel, and Retry only re-reads the list rather than re-saving your data | src/components/AccountSection.js:AccountSection()
- **Error messages always arrive** - If the modal bundle fails to load, a shared fallback still surfaces the message, so an error is never swallowed by a failed dialog import | src/utils/mobile-alert.js:loadMobileAlert() | src/components/AccountDeletionSection.js:AccountDeletionSection()
- **Transaction editing** with validation | src/views/EditView.js:EditView() | src/utils/form-utils/validation.js:edit validation
- **Simplified feedback system** - Direct GitHub issues link for bug reports and suggestions, grouped under Advanced settings; the "How to report issues" section is now collapsed with a shorter checklist and a single accessible "View existing issues" link | src/views/SettingsView.js:feedback system | GitHub integration

## Tech Stack

- **Frontend**: Vanilla JavaScript (ES6 Modules) + Vite
- **Styling**: Vanilla CSS with CSS Custom Properties
- **Storage**: Firebase (Sync) + localStorage for offline-capable data persistence
- **Testing**: Vitest with jsdom environment
- **Build**: Vite with PostCSS optimization and rolldown-vite for faster builds
- **Performance**: Built-in performance monitoring and optimization utilities
- **PWA**: vite-plugin-pwa for service worker and manifest management
- **Package Manager**: Yarn for improved dependency management
- **Android**: Trusted Web Activity (TWA) with Bubblewrap CLI for Play Store deployment

## App Downloads & Scripts

### Android App (Trusted Web Activity)

Download and install the [BlinkBudget APK](https://github.com/Krasen007/BlinkBudget/releases/download/v1.26/blinkbudget-signed.apk) directly on your Android device. The TWA automatically updates from the website, so you'll always have the latest version.

**Note**: You may need to enable "Install from Unknown Sources" in your Android settings. The app is signed and safe to install.

Running from source requires Node.js (v26 or higher) and Yarn (v4 or higher).

### Available Scripts

```bash
yarn run dev        # Start development server
yarn run build      # Build for production
yarn run preview    # Preview production build
yarn test           # Run unit tests
yarn run fix        # Run linting, formatting, and documentation validation
yarn run validate-docs    # Validate README references against codebase
yarn run validate-docs:stats    # Show documentation statistics
```

## Documentation Validation System

BlinkBudget includes an automated documentation validation system that prevents README drift as the codebase evolves.

### How It Works

When you run `yarn fix`, the system automatically:

1. **Scans README.md** for all file and method references
2. **Validates each reference** against the actual codebase
3. **Reports issues** with specific line numbers and suggestions

### Reference Format

References in README must follow this pattern:

```
| src/components/TransactionForm.js:TransactionForm() | src/utils/form-utils/submission.js:handleFormSubmit()
```

### What Happens When Code Changes

**Development Workflow:**

```bash
# Make code changes
yarn dev          # Test locally
yarn fix          # Includes documentation validation
```

**If validation fails:**

```
❌ INVALID: | src/core/missing-service.js:deprecatedMethod() (line 142)
   → File not found: src/core/missing-service.js

💡 Suggestions:
   1. Update README references to match current codebase
   2. Check for typos in file paths or method names
```

**Successful validation:**

```
🎉 All references are valid!
   Total references: 242
   Valid: 236
   Ignored: 6 (external services/configurations)
```

### Smart Filtering

The system automatically ignores:

- External services (Firebase, GitHub)
- Configuration files (package.json, vite.config.js)
- External processes (deployment, monitoring)
- Concepts and strategies

### CI/CD Integration

Add to your build pipeline:

```yaml
- name: Validate Documentation
  run: yarn validate-docs
```

This ensures README documentation stays perfectly synchronized with the actual implementation as the project evolves.

## Usage

### Adding a Transaction (3 clicks)

1. **Click** "Add Transaction" button
2. **Enter amount** and select account
3. **Click category** - Transaction automatically saves!

### Managing Accounts

- Go to Settings -> Account Management
- Add new accounts (Checking, Savings, Credit Card, Cash)
- Set default account for quick entry

### Transfers Between Accounts

- Select "Transfer" type in transaction form
- Choose source and destination accounts
- Amount is automatically debited/credited

## Architecture

### Component Structure

- **Functional Components** returning native HTMLElements
- **Props-based** configuration with closure-based state
- **Modular design** with single responsibility principle

### File Organization

```
src/
├── components/     # Reusable UI components
├── views/         # Main application screens
├── core/          # Router, storage, mobile utilities, auth
├── utils/         # Helper functions and constants
└── styles/        # CSS files with design tokens
```

### Key Components

- **TransactionForm** - Smart form with auto-submit
- **DashboardView** - Main screen with stats and transaction list
- **FinancialPlanningView** - Advanced financial planning and forecasting
- **GeneralSection** - Centralized settings for app maintenance and installation
- **MobileNavigation** - Bottom tab navigation for mobile

## Design System

### Colors & Theming

- **HSL color space** for consistent theming
- **CSS Custom Properties** for maintainable styles
- **Semantic color tokens** (primary, surface, error, success)

### Responsive Design

- **Mobile-first** approach with 768px breakpoint
- **Touch-friendly** 56px minimum touch targets
- **Adaptive layouts** for different screen sizes

## Testing

Comprehensive test suite covering:

- Component functionality
- Form validation and submission
- Mobile-specific features
- CSS architecture and optimization

```bash
yarn test           # Run all tests
yarn test -- --watch # Run tests in watch mode
```

## Production Build

Optimized production builds include:

- **CSS purging** to remove unused styles
- **Autoprefixer** for browser compatibility
- **CSS minification** with cssnano
- **Asset optimization** through Vite
- **PWA Service Worker** generation

## Contributing

This project follows strict coding standards:

- Vanilla JavaScript ES6+ modules
- Functional component patterns
- Semantic HTML with accessibility focus
- Performance-optimized implementations

## License

GPLv3 License

---

**BlinkBudget** - Making expense tracking effortless, all in 3 moves.

**Reminder:** This application leverages AI-assisted development. Most logic and UI components were generated through collaborative AI engineering.
