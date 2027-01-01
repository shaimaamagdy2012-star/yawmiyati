/**
 * ui.js
 * Renders all views, interactive cards, and modals for Yawmiyati (يوميّاتي).
 */
(function (global) {
  'use strict';

  const { THEMES, NOTIFICATION_TONES, addDays, store } = global.YawmiyatiStore;
  const {
    PERIOD_META,
    formatShortDate,
    formatFullArabicDate,
    getDailySnapshot,
    computeStreak,
    computePeriodComparison
  } = global.YawmiyatiAnalytics;
  const { renderRingSVG, renderTrendChartSVG, renderComparisonBarsSVG } = global.YawmiyatiCharts;

  const REPEAT_LABELS = {
    none: 'بدون تكرار',
    daily: 'يوميًا',
    weekly: 'أسبوعيًا',
    monthly: 'شهريًا'
  };

  function formatTime12(hour, minute) {
    const h = Number(hour) || 0;
    const m = String(Number(minute) || 0).padStart(2, '0');
    const period = h >= 12 ? 'م' : 'ص';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${m} ${period}`;
  }

  function formatTimeString12(timeStr) {
    if (!timeStr || !timeStr.includes(':')) return '';
    const [h, m] = timeStr.split(':').map(Number);
    return formatTime12(h, m);
  }

  const EMOJI_PRESETS = {
    expenses: ['🍽️', '🚕', '🛍️', '🧾', '💊', '🤍', '☕', '🎁', '🏠', '📱', '✈️', '📚'],
    sports: ['🏋️‍♀️', '🚴‍♀️', '🧘‍♀️', '🏃‍♀️', '🏊‍♀️', '🚶‍♀️', '⚽', '🥊', '🎾', '🤸‍♀️'],
    worship: ['🕌', '🌅', '☀️', '🌤️', '🌆', '🌙', '🤲', '📿', '📖', '✨', '🤍', '🕯️']
  };

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderDeltaBadge(deltaPct, deltaDir, sentiment = 'neutral') {
    const arrow = deltaDir === 'up' ? '↑' : deltaDir === 'down' ? '↓' : '•';
    const sign = deltaPct > 0 ? '+' : '';
    let cls = 'delta-neutral';
    if (sentiment === 'good') cls = 'delta-up';
    else if (sentiment === 'bad') cls = 'delta-down';
    return `<span class="delta-badge ${cls}">${arrow} ${sign}${deltaPct}%</span>`;
  }

  function renderDashboard(uiState) {
    const state = store.getState();
    const { selectedDate, activePeriod, compFilter, trendMetric } = uiState;
    const currency = state.settings.currency || 'ج.م';

    const snap = getDailySnapshot(state, selectedDate);
    const streak = computeStreak(state, uiState.todayKey);
    const comp = computePeriodComparison(state, activePeriod, selectedDate);

    // Filtered items for detailed comparison
    const filteredItems =
      compFilter === 'all'
        ? comp.items
        : comp.items.filter((it) => it.section === compFilter);

    // Trend series selector
    const trendConfigs = {
      worship: {
        label: 'الالتزام بالعبادات (%)',
        values: comp.series.worshipSeries,
        color: '#10b981',
        color2: '#06b6d4',
        unit: '%'
      },
      sports: {
        label: 'النشاط الرياضي (دقيقة)',
        values: comp.series.sportSeries,
        color: '#f97316',
        color2: '#fb7185',
        unit: 'د'
      },
      expenses: {
        label: `إجمالي المصاريف (${currency})`,
        values: comp.series.expenseSeries,
        color: '#6366f1',
        color2: '#8b5cf6',
        unit: ''
      }
    };
    const activeTrend = trendConfigs[trendMetric] || trendConfigs.worship;

    const expPctOfBudget = Math.min(100, Math.round((snap.expenseTotal / Math.max(1, snap.budget)) * 100));
    const expOver = snap.expenseTotal > snap.budget;

    const heroMsg =
      snap.overallPct >= 80
        ? 'أداء رائع ومُبهج! استمري على هذا الإنجاز 🌟'
        : snap.overallPct >= 50
          ? 'تقدّم جميل اليوم، باقي خطوات بسيطة وتحققي أهدافك ✨'
          : 'بداية يوم جديدة، سجلي أول إنجاز لكِ الآن 🌱';

    const expDeltaSentiment = comp.summary.expenses.delta.dir === 'down'
      ? 'good'
      : comp.summary.expenses.delta.dir === 'up'
        ? 'bad'
        : 'neutral';

    const sportDeltaSentiment = comp.summary.sports.delta.dir === 'up'
      ? 'good'
      : comp.summary.sports.delta.dir === 'down'
        ? 'bad'
        : 'neutral';

    const worshipDeltaSentiment = comp.summary.worship.delta.dir === 'up'
      ? 'good'
      : comp.summary.worship.delta.dir === 'down'
        ? 'bad'
        : 'neutral';

    return `
      <!-- Hero Daily Summary Card -->
      <section class="glass-card hero-card">
        <div class="hero-top">
          <div class="hero-stats">
            <span class="hero-kicker">🔥 سلسلة الالتزام: ${streak} يوم</span>
            <h2 class="hero-headline">إنجاز ${selectedDate === uiState.todayKey ? 'اليوم' : formatFullArabicDate(selectedDate)}</h2>
            <p class="hero-desc">${heroMsg}</p>
          </div>
          <div class="hero-ring-wrap">
            <div class="ring-box">
              ${renderRingSVG(snap.overallPct, '#10b981', '#06b6d4', 108)}
              <div class="ring-center-label">
                <span class="ring-pct">${snap.overallPct}%</span>
                <span class="ring-sub">الإجمالي</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Three Pillar Daily Cards -->
      <section class="grid-3">
        <div class="glass-card pillar-card" data-jump-tab="expenses">
          <div class="pillar-head">
            <div class="pillar-title-group">
              <div class="pillar-icon-badge bg-exp">💳</div>
              <div>
                <div class="pillar-name">المصاريف</div>
                <div class="pillar-sub">${snap.expenseCount} عملية مسجلة</div>
              </div>
            </div>
            <span class="pillar-metric">${snap.expenseTotal} <small>${esc(currency)}</small></span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${expPctOfBudget}%; background: ${expOver ? 'linear-gradient(90deg,#f59e0b,#ef4444)' : 'linear-gradient(90deg,#6366f1,#8b5cf6)'};"></div>
          </div>
          <div class="pillar-sub">الميزانية اليومية: ${snap.budget} ${esc(currency)} ${expOver ? '⚠️ تجاوزتِ الحد' : '✅ ضمن الحد'}</div>
        </div>

        <div class="glass-card pillar-card" data-jump-tab="sports">
          <div class="pillar-head">
            <div class="pillar-title-group">
              <div class="pillar-icon-badge bg-sport">🏋️‍♀️</div>
              <div>
                <div class="pillar-name">الرياضة</div>
                <div class="pillar-sub">${snap.sportDoneCount} من ${snap.sportTotal} أهداف</div>
              </div>
            </div>
            <span class="pillar-metric">${snap.sportMinutes} <small>دقيقة</small></span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${snap.sportPct}%; background: linear-gradient(90deg,#f97316,#fb7185);"></div>
          </div>
          <div class="pillar-sub">تقدم النشاط البدني اليوم: ${snap.sportPct}%</div>
        </div>

        <div class="glass-card pillar-card" data-jump-tab="worship">
          <div class="pillar-head">
            <div class="pillar-title-group">
              <div class="pillar-icon-badge bg-worship">🕌</div>
              <div>
                <div class="pillar-name">العبادات</div>
                <div class="pillar-sub">${snap.worshipDoneCount} من ${snap.worshipTotal} مكتمل</div>
              </div>
            </div>
            <span class="pillar-metric">${snap.worshipPct}%</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${snap.worshipPct}%; background: linear-gradient(90deg,#10b981,#06b6d4);"></div>
          </div>
          <div class="pillar-sub">يومي: ${snap.worshipDoneCount}/${snap.worshipTotal} • أسبوعي: ${snap.weeklyWorshipDoneCount}/${snap.weeklyWorshipTotal}</div>
        </div>
      </section>

      <!-- Tasks Quick Overview Strip -->
      <section class="glass-card pillar-card" data-jump-tab="tasks">
        <div class="pillar-head">
          <div class="pillar-title-group">
            <div class="pillar-icon-badge" style="background: linear-gradient(135deg, #0ea5e9, #6366f1);">✅</div>
            <div>
              <div class="pillar-name">المهام اليومية والتذكيرات</div>
              <div class="pillar-sub">اليوم: ${snap.tasksDoneCount} من ${snap.tasksTotalCount} مكتملة • قادمة: ${snap.tasksUpcomingCount} • متبقية: ${snap.tasksPendingTotal}</div>
            </div>
          </div>
          <span class="pillar-metric">${snap.tasksPct}%</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${snap.tasksPct}%; background: linear-gradient(90deg, #0ea5e9, #6366f1);"></div>
        </div>
      </section>

      <!-- Multi-Period Analytics & Comparisons Header -->
      <section class="glass-card card-pad">
        <div class="section-header-row" style="margin-bottom: 12px;">
          <h3 class="section-title">📈 التقارير والمقارنات الدورية</h3>
          <span class="comp-cat-tag">${esc(comp.rangeLabel)}</span>
        </div>

        <!-- Period Selector (Daily / Weekly / Monthly / Quarterly / Yearly) -->
        <div class="segmented-bar" role="tablist" aria-label="الفترة الزمنية">
          ${Object.values(PERIOD_META).map((p) => `
            <button type="button" class="seg-btn ${activePeriod === p.id ? 'active' : ''}" data-period="${p.id}">
              ${p.label}
            </button>
          `).join('')}
        </div>

        <!-- Period Summary Comparison Cards -->
        <div class="grid-3" style="margin-top: 14px;">
          <div class="glass-subcard" style="padding: 13px;">
            <div class="comp-top">
              <span class="comp-cat-tag">💳 إجمالي المصاريف</span>
              ${renderDeltaBadge(comp.summary.expenses.delta.pct, comp.summary.expenses.delta.dir, expDeltaSentiment)}
            </div>
            <div style="font-size: 1.2rem; font-weight: 900; margin-top: 6px;">${comp.summary.expenses.curr.toLocaleString('en-US')} ${esc(currency)}</div>
            <div class="comp-cat-tag">${comp.meta.prevName}: ${comp.summary.expenses.prev.toLocaleString('en-US')} ${esc(currency)}</div>
          </div>

          <div class="glass-subcard" style="padding: 13px;">
            <div class="comp-top">
              <span class="comp-cat-tag">🏋️‍♀️ دقائق الرياضة</span>
              ${renderDeltaBadge(comp.summary.sports.delta.pct, comp.summary.sports.delta.dir, sportDeltaSentiment)}
            </div>
            <div style="font-size: 1.2rem; font-weight: 900; margin-top: 6px;">${comp.summary.sports.curr.toLocaleString('en-US')} دقيقة</div>
            <div class="comp-cat-tag">${comp.meta.prevName}: ${comp.summary.sports.prev.toLocaleString('en-US')} دقيقة (${comp.summary.sports.activeDaysCurr} يوم نشاط)</div>
          </div>

          <div class="glass-subcard" style="padding: 13px;">
            <div class="comp-top">
              <span class="comp-cat-tag">🕌 التزام العبادات</span>
              ${renderDeltaBadge(comp.summary.worship.delta.pct, comp.summary.worship.delta.dir, worshipDeltaSentiment)}
            </div>
            <div style="font-size: 1.2rem; font-weight: 900; margin-top: 6px;">${comp.summary.worship.curr}%</div>
            <div class="comp-cat-tag">${comp.meta.prevName}: ${comp.summary.worship.prev}%</div>
          </div>
        </div>

        <!-- Trend Chart -->
        <div style="margin-top: 18px;">
          <div class="section-header-row" style="margin-bottom: 8px;">
            <span style="font-weight: 800; font-size: 0.92rem;">مسار التقدم: ${activeTrend.label}</span>
            <div class="chip-row">
              <button type="button" class="filter-chip ${trendMetric === 'worship' ? 'active' : ''}" data-trend-metric="worship">🕌 العبادات</button>
              <button type="button" class="filter-chip ${trendMetric === 'sports' ? 'active' : ''}" data-trend-metric="sports">🏋️‍♀️ الرياضة</button>
              <button type="button" class="filter-chip ${trendMetric === 'expenses' ? 'active' : ''}" data-trend-metric="expenses">💳 المصاريف</button>
            </div>
          </div>
          <div class="chart-container glass-subcard" style="padding: 12px;">
            ${renderTrendChartSVG({
              labels: comp.series.labels,
              values: activeTrend.values,
              color: activeTrend.color,
              color2: activeTrend.color2,
              unit: activeTrend.unit
            })}
          </div>
        </div>
      </section>

      <!-- Item-by-Item Period Comparison -->
      <section class="glass-card card-pad">
        <div class="section-header-row" style="margin-bottom: 12px;">
          <h3 class="section-title">⚖️ مقارنة تفصيلية بنداً ببند (${comp.meta.currName} مقابل ${comp.meta.prevName})</h3>
        </div>

        <div class="chip-row" style="margin-bottom: 14px;">
          <button type="button" class="filter-chip ${compFilter === 'all' ? 'active' : ''}" data-comp-filter="all">الكل (${comp.items.length})</button>
          <button type="button" class="filter-chip ${compFilter === 'expenses' ? 'active' : ''}" data-comp-filter="expenses">💳 المصاريف</button>
          <button type="button" class="filter-chip ${compFilter === 'sports' ? 'active' : ''}" data-comp-filter="sports">🏋️‍♀️ الرياضة</button>
          <button type="button" class="filter-chip ${compFilter === 'worship' ? 'active' : ''}" data-comp-filter="worship">🕌 العبادات</button>
        </div>

        <!-- Grouped Bar Visual for Top 6 Filtered Items -->
        ${filteredItems.length ? `
          <div class="chart-container glass-subcard" style="padding: 12px; margin-bottom: 14px;">
            ${renderComparisonBarsSVG(filteredItems, comp.meta.currName, comp.meta.prevName)}
          </div>
        ` : ''}

        <!-- Full Item List -->
        <div class="comparison-list">
          ${filteredItems.length === 0 ? '<div class="empty-state">لا توجد بنود في هذا القسم</div>' : filteredItems.map((it) => {
            const maxBar = Math.max(1, it.currentVal, it.previousVal);
            const currWidth = Math.round((it.currentVal / maxBar) * 100);
            const prevWidth = Math.round((it.previousVal / maxBar) * 100);
            const barGrad =
              it.section === 'expenses'
                ? 'linear-gradient(90deg,#6366f1,#8b5cf6)'
                : it.section === 'sports'
                  ? 'linear-gradient(90deg,#f97316,#fb7185)'
                  : 'linear-gradient(90deg,#10b981,#06b6d4)';

            return `
              <div class="glass-subcard comp-item">
                <div class="comp-top">
                  <div class="comp-title-wrap">
                    <span class="comp-emoji">${esc(it.icon)}</span>
                    <div>
                      <div class="comp-name">${esc(it.name)}</div>
                      <div class="comp-cat-tag">${esc(it.sectionLabel)}</div>
                    </div>
                  </div>
                  ${renderDeltaBadge(it.deltaPct, it.deltaDir, it.sentiment)}
                </div>

                <div class="comp-values">
                  <span><strong>${comp.meta.currName}:</strong> ${it.currentVal.toLocaleString('en-US')} ${esc(it.unit)} ${it.extraCurr ? `(${esc(it.extraCurr)})` : ''}</span>
                  <span><strong>${comp.meta.prevName}:</strong> ${it.previousVal.toLocaleString('en-US')} ${esc(it.unit)} ${it.extraPrev ? `(${esc(it.extraPrev)})` : ''}</span>
                </div>

                <div class="comp-dual-bar">
                  <div class="bar-row">
                    <span class="bar-label">${comp.meta.currName}</span>
                    <div class="bar-track"><div class="progress-fill" style="width:${currWidth}%; background:${barGrad};"></div></div>
                  </div>
                  <div class="bar-row">
                    <span class="bar-label">${comp.meta.prevName}</span>
                    <div class="bar-track"><div class="bar-fill-prev" style="width:${prevWidth}%;"></div></div>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>
    `;
  }

  function renderExpenses(uiState) {
    const state = store.getState();
    const { selectedDate } = uiState;
    const currency = state.settings.currency || 'ج.م';
    const entries = store.getExpensesForDate(selectedDate);
    const totalToday = entries.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const budget = Number(state.settings.dailyExpenseBudget) || 450;
    const pct = Math.min(100, Math.round((totalToday / Math.max(1, budget)) * 100));
    const remaining = budget - totalToday;

    const catMap = {};
    state.expenseCategories.forEach((c) => (catMap[c.id] = c));

    const spentByCat = {};
    entries.forEach((e) => {
      spentByCat[e.categoryId] = (spentByCat[e.categoryId] || 0) + (Number(e.amount) || 0);
    });

    return `
      <!-- Daily Budget Banner -->
      <section class="glass-card card-pad">
        <div class="action-bar">
          <div>
            <span class="comp-cat-tag">💳 مصاريف ${selectedDate === uiState.todayKey ? 'اليوم' : formatFullArabicDate(selectedDate)}</span>
            <h2 class="hero-headline" style="margin-top: 4px;">${totalToday.toLocaleString('en-US')} ${esc(currency)}</h2>
            <p class="hero-desc">
              ${remaining >= 0
                ? `متبقي ${remaining.toLocaleString('en-US')} ${esc(currency)} من ميزانية اليوم (${budget} ${esc(currency)})`
                : `تجاوزتِ الميزانية بـ ${Math.abs(remaining).toLocaleString('en-US')} ${esc(currency)}`}
            </p>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn btn-glass btn-sm" data-action="edit-budget">🎯 تعديل الميزانية</button>
            <button type="button" class="btn btn-primary" data-action="add-expense">＋ إضافة مصروف</button>
          </div>
        </div>
        <div class="progress-track" style="margin-top: 12px;">
          <div class="progress-fill" style="width:${pct}%; background:${remaining < 0 ? 'linear-gradient(90deg,#f59e0b,#ef4444)' : 'linear-gradient(90deg,#6366f1,#8b5cf6)'};"></div>
        </div>
      </section>

      <!-- Today's Expense Entries -->
      <section class="glass-card card-pad">
        <div class="section-header-row" style="margin-bottom: 12px;">
          <h3 class="section-title">🧾 سجل المصاريف اليومية (${entries.length})</h3>
        </div>

        <div class="comparison-list">
          ${entries.length === 0 ? `
            <div class="empty-state">
              <span class="empty-ico">💳</span>
              لم تسجلي أي مصاريف في هذا اليوم بعد.<br/>اضغطي على <strong>"＋ إضافة مصروف"</strong> لتسجيل أول عملية.
            </div>
          ` : entries.map((e) => {
            const cat = catMap[e.categoryId] || { icon: '💳', name: 'تصنيف عام' };
            return `
              <div class="glass-subcard expense-row">
                <div class="comp-title-wrap">
                  <span class="comp-emoji">${esc(cat.icon)}</span>
                  <div>
                    <div class="comp-name">${esc(cat.name)}</div>
                    <div class="comp-cat-tag">${e.note ? esc(e.note) : 'بدون ملاحظة'}</div>
                  </div>
                </div>
                <div style="display:flex; align-items:center; gap:8px;">
                  <span class="expense-amount">${Number(e.amount).toLocaleString('en-US')} ${esc(currency)}</span>
                  <button type="button" class="icon-action-btn" title="تعديل" data-action="edit-expense" data-id="${esc(e.id)}">✏️</button>
                  <button type="button" class="icon-action-btn" title="حذف" data-action="delete-expense" data-id="${esc(e.id)}">🗑️</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>

      <!-- Editable Expense Categories -->
      <section class="glass-card card-pad">
        <div class="section-header-row" style="margin-bottom: 12px;">
          <h3 class="section-title">📂 بنود وتصنيفات المصاريف (قابلة للتعديل والإضافة)</h3>
          <button type="button" class="btn btn-glass btn-sm" data-action="add-exp-cat">＋ بند جديد</button>
        </div>

        <div class="grid-2">
          ${state.expenseCategories.map((cat) => {
            const spent = spentByCat[cat.id] || 0;
            const catPct = Math.min(100, Math.round((spent / Math.max(1, cat.dailyLimit)) * 100));
            return `
              <div class="glass-subcard goal-card">
                <div class="goal-main-row">
                  <div class="goal-left">
                    <span class="comp-emoji">${esc(cat.icon)}</span>
                    <div class="goal-info">
                      <div class="goal-title">${esc(cat.name)}</div>
                      <div class="goal-meta">اليوم: ${spent} / ${cat.dailyLimit} ${esc(currency)}</div>
                    </div>
                  </div>
                  <div class="goal-controls">
                    <button type="button" class="icon-action-btn" title="إضافة مصروف سريع" data-action="add-expense-cat" data-cat-id="${esc(cat.id)}">＋</button>
                    <button type="button" class="icon-action-btn" title="تعديل البند" data-action="edit-exp-cat" data-id="${esc(cat.id)}">✏️</button>
                    <button type="button" class="icon-action-btn" title="حذف البند" data-action="delete-exp-cat" data-id="${esc(cat.id)}">🗑️</button>
                  </div>
                </div>
                <div class="progress-track">
                  <div class="progress-fill" style="width:${catPct}%; background: linear-gradient(90deg,#6366f1,#8b5cf6);"></div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>
    `;
  }

  function renderSports(uiState) {
    const state = store.getState();
    const { selectedDate } = uiState;
    const snap = getDailySnapshot(state, selectedDate);

    return `
      <!-- Sports Daily Summary -->
      <section class="glass-card card-pad">
        <div class="action-bar">
          <div>
            <span class="comp-cat-tag">🏋️‍♀️ نشاط الرياضة اليومي</span>
            <h2 class="hero-headline" style="margin-top: 4px;">${snap.sportMinutes} دقيقة نشاط اليوم</h2>
            <p class="hero-desc">تم إنجاز ${snap.sportDoneCount} من ${snap.sportTotal} أنشطة رياضية</p>
          </div>
          <button type="button" class="btn btn-primary" data-action="add-sport-item">＋ إضافة رياضة جديدة</button>
        </div>
        <div class="progress-track" style="margin-top: 12px;">
          <div class="progress-fill" style="width:${snap.sportPct}%; background: linear-gradient(90deg,#f97316,#fb7185);"></div>
        </div>
      </section>

      <!-- Sports Items List -->
      <section class="glass-card card-pad">
        <div class="section-header-row" style="margin-bottom: 12px;">
          <h3 class="section-title">🔥 تمارين وأهداف اليوم (جيم، عجل، رياضة منزلية وغيرها)</h3>
        </div>

        <div class="comparison-list">
          ${state.sportsItems.length === 0 ? `
            <div class="empty-state">
              <span class="empty-ico">🏋️‍♀️</span>
              لا توجد أنشطة رياضية مضافة حالياً.
            </div>
          ` : state.sportsItems.map((sp) => {
            const log = store.getSportLog(selectedDate, sp.id);
            const val = Number(log.value) || 0;
            const pct = Math.min(100, Math.round((val / Math.max(1, sp.target)) * 100));
            const isDone = log.done || val >= sp.target;

            return `
              <div class="glass-subcard goal-card ${isDone ? 'completed' : ''}">
                <div class="goal-main-row">
                  <div class="goal-left">
                    <button type="button"
                      class="goal-check-btn ${isDone ? 'sport-checked' : ''}"
                      data-action="toggle-sport"
                      data-id="${esc(sp.id)}"
                      title="تحديد كمكتمل">
                      ${isDone ? '✓' : ''}
                    </button>
                    <span class="comp-emoji">${esc(sp.icon)}</span>
                    <div class="goal-info">
                      <h4 class="goal-title">${esc(sp.name)}</h4>
                      <div class="goal-meta">
                        المسجل: <strong>${val}</strong> / ${sp.target} ${esc(sp.unit)}
                        ${log.note ? `• ${esc(log.note)}` : ''}
                      </div>
                    </div>
                  </div>

                  <div class="goal-controls">
                    <div class="stepper">
                      <button type="button" class="stepper-btn" data-action="step-sport" data-id="${esc(sp.id)}" data-delta="-5">−</button>
                      <span class="stepper-val">${val}</span>
                      <button type="button" class="stepper-btn" data-action="step-sport" data-id="${esc(sp.id)}" data-delta="5">+</button>
                    </div>
                    <button type="button" class="icon-action-btn" title="تسجيل تفاصيل الجلسة" data-action="log-sport-modal" data-id="${esc(sp.id)}">📝</button>
                    <button type="button" class="icon-action-btn" title="تعديل البند" data-action="edit-sport-item" data-id="${esc(sp.id)}">✏️</button>
                    <button type="button" class="icon-action-btn" title="حذف البند" data-action="delete-sport-item" data-id="${esc(sp.id)}">🗑️</button>
                  </div>
                </div>
                <div class="progress-track">
                  <div class="progress-fill" style="width:${pct}%; background: linear-gradient(90deg,#f97316,#fb7185);"></div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>
    `;
  }

  function renderWorshipCardList(items, selectedDate, isWeekly) {
    if (!items.length) {
      return `
        <div class="empty-state">
          <span class="empty-ico">🕌</span>
          ${isWeekly ? 'لا توجد أوراد أسبوعية مضافة حالياً.' : 'لا توجد عبادات يومية مضافة حالياً.'}
        </div>
      `;
    }
    return items.map((wr) => {
      const log = store.getWorshipLog(selectedDate, wr.id);
      const val = Number(log.value) || 0;
      const isDone = log.done || val >= wr.target;
      const pct = wr.mode === 'boolean'
        ? (isDone ? 100 : 0)
        : Math.min(100, Math.round((val / Math.max(1, wr.target)) * 100));

      return `
        <div class="glass-subcard goal-card ${isDone ? 'completed' : ''}">
          <div class="goal-main-row">
            <div class="goal-left">
              <button type="button"
                class="goal-check-btn ${isDone ? 'checked' : ''}"
                data-action="toggle-worship"
                data-id="${esc(wr.id)}"
                title="تحديد كمكتمل">
                ${isDone ? '✓' : ''}
              </button>
              <span class="comp-emoji">${esc(wr.icon)}</span>
              <div class="goal-info">
                <h4 class="goal-title">${esc(wr.name)}</h4>
                <div class="goal-meta">
                  ${wr.mode === 'boolean'
                    ? (isDone ? (isWeekly ? 'تمت هذا الأسبوع بحمد الله ✅' : 'تمت بحمد الله ✅') : 'لم تُسجّل بعد')
                    : `المنجز: <strong>${val}</strong> / ${wr.target} ${esc(wr.unit)}`}
                </div>
              </div>
            </div>

            <div class="goal-controls">
              ${wr.mode === 'numeric' ? `
                <div class="stepper">
                  <button type="button" class="stepper-btn" data-action="step-worship" data-id="${esc(wr.id)}" data-delta="-1">−</button>
                  <span class="stepper-val">${val}</span>
                  <button type="button" class="stepper-btn" data-action="step-worship" data-id="${esc(wr.id)}" data-delta="1">+</button>
                </div>
              ` : ''}
              <button type="button" class="icon-action-btn" title="تعديل البند" data-action="edit-worship-item" data-id="${esc(wr.id)}">✏️</button>
              <button type="button" class="icon-action-btn" title="حذف البند" data-action="delete-worship-item" data-id="${esc(wr.id)}">🗑️</button>
            </div>
          </div>
          ${wr.mode === 'numeric' ? `
            <div class="progress-track">
              <div class="progress-fill" style="width:${pct}%; background: linear-gradient(90deg,#10b981,#06b6d4);"></div>
            </div>
          ` : ''}
        </div>
      `;
    }).join('');
  }

  function renderWorship(uiState) {
    const state = store.getState();
    const { selectedDate } = uiState;
    const snap = getDailySnapshot(state, selectedDate);
    const dailyItems = state.worshipItems.filter((w) => w.frequency !== 'weekly');
    const weeklyItems = state.worshipItems.filter((w) => w.frequency === 'weekly');
    const weekStart = snap.weekKey;
    const weekEnd = addDays(weekStart, 6);

    return `
      <!-- Worship Daily Summary -->
      <section class="glass-card card-pad">
        <div class="action-bar">
          <div>
            <span class="comp-cat-tag">🕌 العبادات والأوراد اليومية والأسبوعية</span>
            <h2 class="hero-headline" style="margin-top: 4px;">اليومي: ${snap.worshipDoneCount}/${snap.worshipTotal} (${snap.worshipPct}%) • الأسبوعي: ${snap.weeklyWorshipDoneCount}/${snap.weeklyWorshipTotal}</h2>
            <p class="hero-desc">أحب الأعمال إلى الله أدومها وإن قلّ 🤍</p>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn btn-glass btn-sm" data-action="add-worship-item" data-freq="weekly">＋ ورد أسبوعي</button>
            <button type="button" class="btn btn-primary" data-action="add-worship-item" data-freq="daily">＋ ورد يومي</button>
          </div>
        </div>
        <div class="progress-track" style="margin-top: 12px;">
          <div class="progress-fill" style="width:${snap.worshipPct}%; background: linear-gradient(90deg,#10b981,#06b6d4);"></div>
        </div>
      </section>

      <!-- Daily Worship Checklist -->
      <section class="glass-card card-pad">
        <div class="section-header-row" style="margin-bottom: 12px;">
          <h3 class="section-title">📿 الورد اليومي والصلوات (${snap.worshipDoneCount}/${snap.worshipTotal})</h3>
          <button type="button" class="btn btn-glass btn-sm" data-action="add-worship-item" data-freq="daily">＋ إضافة يومي</button>
        </div>
        <div class="comparison-list">
          ${renderWorshipCardList(dailyItems, selectedDate, false)}
        </div>
      </section>

      <!-- Weekly Worship Checklist -->
      <section class="glass-card card-pad">
        <div class="section-header-row" style="margin-bottom: 12px;">
          <div>
            <h3 class="section-title">🗓️ الورد الأسبوعي (${snap.weeklyWorshipDoneCount}/${snap.weeklyWorshipTotal})</h3>
            <span class="comp-cat-tag">أسبوع: ${formatShortDate(weekStart)} – ${formatShortDate(weekEnd)} (${snap.weeklyWorshipPct}%)</span>
          </div>
          <button type="button" class="btn btn-glass btn-sm" data-action="add-worship-item" data-freq="weekly">＋ إضافة أسبوعي</button>
        </div>
        <div class="progress-track" style="margin-bottom: 12px;">
          <div class="progress-fill" style="width:${snap.weeklyWorshipPct}%; background: linear-gradient(90deg,#06b6d4,#6366f1);"></div>
        </div>
        <div class="comparison-list">
          ${renderWorshipCardList(weeklyItems, selectedDate, true)}
        </div>
      </section>
    `;
  }

  function renderTasks(uiState) {
    const state = store.getState();
    const { selectedDate, todayKey, taskFilter, notifPermission } = uiState;
    const allTasks = store.getTasks();
    const snap = getDailySnapshot(state, selectedDate);

    const todayTasks = allTasks.filter((t) => t.dueDate === selectedDate);
    const upcomingTasks = allTasks.filter((t) => !t.completed && t.dueDate > selectedDate);
    const pendingTasks = allTasks.filter((t) => !t.completed);
    const completedTasks = allTasks.filter((t) => t.completed);

    let list = todayTasks;
    if (taskFilter === 'upcoming') list = upcomingTasks;
    else if (taskFilter === 'pending') list = pendingTasks;
    else if (taskFilter === 'completed') list = completedTasks;

    // Sort: incomplete first, then by time / createdAt
    list = [...list].sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      if (a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      return (a.dueTime || '99:99').localeCompare(b.dueTime || '99:99');
    });

    const permNeedsPrompt = notifPermission === 'default' || notifPermission === 'prompt';
    const permDenied = notifPermission === 'denied';

    return `
      <!-- Tasks Summary Header -->
      <section class="glass-card card-pad">
        <div class="action-bar">
          <div>
            <span class="comp-cat-tag">✅ إدارة المهام والتذكيرات الذكية</span>
            <h2 class="hero-headline" style="margin-top: 4px;">${snap.tasksDoneCount} من ${snap.tasksTotalCount} مهام ${selectedDate === todayKey ? 'اليوم' : formatShortDate(selectedDate)}</h2>
            <p class="hero-desc">المهام غير المكتملة تنتقل تلقائياً لليوم التالي دون حذف أو تكرار ✨</p>
          </div>
          <button type="button" class="btn btn-primary" data-action="add-task">＋ مهمة جديدة</button>
        </div>
        <div class="progress-track" style="margin-top: 12px;">
          <div class="progress-fill" style="width:${snap.tasksPct}%; background: linear-gradient(90deg,#0ea5e9,#6366f1);"></div>
        </div>
      </section>

      ${permNeedsPrompt ? `
        <div class="perm-banner">
          <span>🔔 لتصلك تنبيهات المهام في موعدها حتى عند إغلاق التطبيق، فعّلي إذن الإشعارات.</span>
          <button type="button" class="btn btn-primary btn-sm" data-action="request-notif-perm">تفعيل الإشعارات</button>
        </div>
      ` : ''}

      ${permDenied ? `
        <div class="perm-banner">
          <span>⚠️ إذن الإشعارات مرفوض حالياً. يمكنك تفعيله من إعدادات الهاتف حتى تصلك التذكيرات (المهام ستعمل بشكل طبيعي).</span>
          <button type="button" class="btn btn-glass btn-sm" data-action="request-notif-perm">إعادة الفحص</button>
        </div>
      ` : ''}

      <!-- Filter Chips -->
      <section class="glass-card card-pad">
        <div class="chip-row" style="margin-bottom: 14px;">
          <button type="button" class="filter-chip ${taskFilter === 'today' ? 'active' : ''}" data-task-filter="today">📅 اليوم (${todayTasks.length})</button>
          <button type="button" class="filter-chip ${taskFilter === 'upcoming' ? 'active' : ''}" data-task-filter="upcoming">🗓️ القادمة (${upcomingTasks.length})</button>
          <button type="button" class="filter-chip ${taskFilter === 'pending' ? 'active' : ''}" data-task-filter="pending">⏳ غير المكتملة (${pendingTasks.length})</button>
          <button type="button" class="filter-chip ${taskFilter === 'completed' ? 'active' : ''}" data-task-filter="completed">✔️ المكتملة (${completedTasks.length})</button>
        </div>

        <div class="comparison-list">
          ${list.length === 0 ? `
            <div class="empty-state">
              <span class="empty-ico">✅</span>
              لا توجد مهام في هذا القسم حالياً.<br/>اضغطي على <strong>"＋ مهمة جديدة"</strong> لإضافة مهمة وتفعيل التذكير.
            </div>
          ` : list.map((t) => {
            const rem = t.reminder || {};
            const isRolled = !t.completed && t.rolledOverCount > 0 && t.originalDueDate && t.originalDueDate !== t.dueDate;
            const hasActiveSnooze = rem.snoozedUntil && rem.snoozedUntil > Date.now();
            const snoozeTimeStr = hasActiveSnooze
              ? formatTime12(new Date(rem.snoozedUntil).getHours(), new Date(rem.snoozedUntil).getMinutes())
              : '';

            return `
              <div class="glass-subcard task-card ${t.completed ? 'completed' : ''}">
                <div class="goal-main-row">
                  <div class="goal-left">
                    <button type="button"
                      class="goal-check-btn ${t.completed ? 'checked' : ''}"
                      data-action="toggle-task"
                      data-id="${esc(t.id)}"
                      title="${t.completed ? 'إرجاع لغير مكتملة' : 'تحديد كمكتملة'}">
                      ${t.completed ? '✓' : ''}
                    </button>
                    <div class="goal-info">
                      <h4 class="goal-title task-title-text">${esc(t.title)}</h4>
                      ${t.notes ? `<div class="goal-meta">${esc(t.notes)}</div>` : ''}
                      <div class="task-meta-badges">
                        <span class="task-badge">📅 ${formatShortDate(t.dueDate)}${t.dueTime ? ` • ${formatTimeString12(t.dueTime)}` : ''}</span>
                        ${isRolled ? `<span class="task-badge rollover">⏳ مرحّلة من ${formatShortDate(t.originalDueDate)}</span>` : ''}
                        ${rem.enabled ? `
                          <span class="task-badge reminder">
                            🔔 ${formatTime12(rem.hour, rem.minute)} • ${REPEAT_LABELS[rem.repeat] || 'بدون تكرار'}
                            ${rem.repeat !== 'none' && !rem.repeatActive ? ' (متوقف)' : ''}
                          </span>
                        ` : ''}
                        ${hasActiveSnooze ? `<span class="task-badge snoozed">⏰ مؤجلة حتى ${snoozeTimeStr}</span>` : ''}
                      </div>
                    </div>
                  </div>
                </div>

                <div class="task-actions-row">
                  <div class="chip-row">
                    ${!t.completed && rem.enabled ? `
                      <button type="button" class="btn btn-glass btn-sm" data-action="open-snooze" data-id="${esc(t.id)}">⏰ تأجيل</button>
                    ` : ''}
                    ${rem.enabled && rem.repeat !== 'none' ? `
                      <button type="button" class="btn btn-glass btn-sm" data-action="toggle-task-repeat" data-id="${esc(t.id)}">
                        ${rem.repeatActive ? '⏸️ إيقاف التكرار' : '▶️ تفعيل التكرار'}
                      </button>
                    ` : ''}
                    <button type="button" class="btn btn-glass btn-sm" data-action="duplicate-task" data-id="${esc(t.id)}">📋 تكرار المهمة</button>
                  </div>
                  <div style="display:flex; gap:6px;">
                    <button type="button" class="icon-action-btn" title="تعديل المهمة" data-action="edit-task" data-id="${esc(t.id)}">✏️</button>
                    <button type="button" class="icon-action-btn" title="حذف المهمة" data-action="delete-task" data-id="${esc(t.id)}">🗑️</button>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>
    `;
  }

  function renderSettings(uiState) {
    const state = store.getState();
    const currencies = ['ج.م', 'ر.س', 'د.إ', '$', '€'];
    const selectedTone = state.settings.notificationSound || 'tone_calm';
    const perm = uiState.notifPermission || 'default';
    const permLabel =
      perm === 'granted'
        ? 'مفعّلة ✅'
        : perm === 'denied'
          ? 'مرفوضة من الجهاز ❌'
          : 'تحتاج موافقة ⚠️';
    const dbEngine = global.YawmiyatiDB ? global.YawmiyatiDB.getEngineName() : 'localStorage';

    return `
      <!-- Theme Switcher -->
      <section class="glass-card card-pad">
        <div class="section-header-row" style="margin-bottom: 12px;">
          <h3 class="section-title">🎨 المود والمظهر الزجاجي</h3>
          <span class="comp-cat-tag">مودات فاتحة وغامقة أنيقة</span>
        </div>

        <div class="theme-grid">
          ${THEMES.map((t) => `
            <button type="button" class="theme-option ${state.settings.theme === t.id ? 'active' : ''}" data-select-theme="${t.id}">
              <div class="theme-swatch" style="background: ${t.swatch};"></div>
              <div class="theme-name">${esc(t.name)}</div>
              <div class="theme-desc">${esc(t.mode)}</div>
            </button>
          `).join('')}
        </div>
      </section>

      <!-- Install on iPhone & Android Guide -->
      <section class="glass-card card-pad">
        <div class="section-header-row" style="margin-bottom: 10px;">
          <h3 class="section-title">📲 تحميل التطبيق على الآيفون والأندرويد</h3>
          ${uiState.canInstallPrompt ? `<button type="button" class="btn btn-primary btn-sm" data-action="trigger-pwa-install">تثبيت الآن</button>` : ''}
        </div>
        <p class="hero-desc" style="margin-bottom: 12px;">
          التطبيق مصمم كتطبيق ويب تقدمي (PWA) يعمل أوفلاين بالكامل وبأيقونة مستقلة على شاشة موبايلك:
        </p>
        <div class="grid-2">
          <div class="glass-subcard" style="padding: 14px;">
            <div style="font-weight: 800; margin-bottom: 6px;">🍏 على الآيفون (iOS - Safari)</div>
            <ol style="margin: 0; padding-inline-start: 18px; font-size: 0.84rem; color: var(--text-secondary);">
              <li>افتحي رابط التطبيق في متصفح <strong>Safari</strong>.</li>
              <li>اضغطي على زر <strong>المشاركة (Share ⬆️)</strong> بالأسفل.</li>
              <li>اختاري <strong>"إضافة إلى الشاشة الرئيسية" (Add to Home Screen)</strong> ثم إضافة.</li>
            </ol>
          </div>
          <div class="glass-subcard" style="padding: 14px;">
            <div style="font-weight: 800; margin-bottom: 6px;">🤖 على الأندرويد (Chrome)</div>
            <ol style="margin: 0; padding-inline-start: 18px; font-size: 0.84rem; color: var(--text-secondary);">
              <li>افتحي رابط التطبيق في متصفح <strong>Chrome</strong>.</li>
              <li>اضغطي على قائمة <strong>⋮</strong> بالأعلى (أو زر التثبيت الظاهر).</li>
              <li>اختاري <strong>"تثبيت التطبيق" (Install App)</strong> ليظهر مع تطبيقاتك.</li>
            </ol>
          </div>
        </div>
      </section>

      <!-- Notifications & Calm Tones Settings -->
      <section class="glass-card card-pad">
        <div class="section-header-row" style="margin-bottom: 10px;">
          <h3 class="section-title">🔔 إعدادات التذكيرات والأصوات</h3>
          <span class="task-badge">${permLabel}</span>
        </div>

        <div class="reminder-panel" style="margin-bottom: 12px;">
          <div class="switch-row">
            <span>تفعيل إشعارات التذكير للمهام</span>
            <input type="checkbox" id="settingNotifEnabled" class="switch-input" ${state.settings.notificationsEnabled !== false ? 'checked' : ''} data-action="toggle-global-notifs" />
          </div>
          <div class="action-bar">
            <span class="comp-cat-tag">السماح للنظام بإرسال التذكيرات حتى عند إغلاق التطبيق</span>
            <button type="button" class="btn btn-glass btn-sm" data-action="request-notif-perm">📲 فحص / طلب إذن الإشعارات</button>
          </div>
        </div>

        <div class="form-label" style="margin-bottom: 8px;">🎵 اختيار نغمة التذكير الهادئة (مع تجربة السماع):</div>
        <div class="tone-list">
          ${NOTIFICATION_TONES.map((tone) => `
            <div class="tone-card ${selectedTone === tone.id ? 'active' : ''}">
              <div style="min-width: 0;">
                <div class="theme-name">${esc(tone.name)} ${selectedTone === tone.id ? '✅' : ''}</div>
                <div class="theme-desc">${esc(tone.desc)}</div>
              </div>
              <div style="display:flex; gap:6px; flex-shrink:0;">
                <button type="button" class="btn btn-glass btn-sm" data-action="preview-tone" data-tone="${tone.id}" title="تجربة النغمة">🔊 تجربة</button>
                <button type="button" class="btn ${selectedTone === tone.id ? 'btn-primary' : 'btn-glass'} btn-sm" data-action="select-tone" data-tone="${tone.id}">
                  ${selectedTone === tone.id ? 'معتمدة' : 'اعتماد'}
                </button>
              </div>
            </div>
          `).join('')}
        </div>
        <p class="comp-cat-tag" style="margin-top: 9px;">
          ملاحظة تقنية: على Android تُربط كل نغمة بقناة إشعارات خاصة، وعلى iOS تُضمّن النغمات داخل حزمة التطبيق وتخضع لوضع الصامت في الهاتف.
        </p>
      </section>

      <!-- Preferences -->
      <section class="glass-card card-pad">
        <h3 class="section-title" style="margin-bottom: 12px;">⚙️ تفضيلات الحساب</h3>
        <div class="grid-2">
          <div class="form-group">
            <label class="form-label" for="settingCurrency">العملة المستخدمة في المصاريف</label>
            <select id="settingCurrency" class="form-select">
              ${currencies.map((c) => `<option value="${c}" ${state.settings.currency === c ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="settingDailyBudget">الميزانية اليومية المستهدفة (${esc(state.settings.currency)})</label>
            <input type="number" min="1" id="settingDailyBudget" class="form-input" value="${state.settings.dailyExpenseBudget}" />
          </div>
        </div>
        <div style="margin-top: 12px;">
          <button type="button" class="btn btn-primary btn-sm" data-action="save-general-settings">حفظ التفضيلات</button>
        </div>
      </section>

      <!-- Backup & Reset -->
      <section class="glass-card card-pad">
        <div class="section-header-row" style="margin-bottom: 8px;">
          <h3 class="section-title">💾 قاعدة البيانات والنسخ الاحتياطي</h3>
          <span class="task-badge">المحرك النشط: ${esc(dbEngine)}</span>
        </div>
        <p class="hero-desc" style="margin-bottom: 12px;">
          تُحفظ جميع مهامك وإعداداتك وسجلاتك محلياً بالكامل بدون خادم خارجي، وتظل محفوظة عند إغلاق التطبيق وإعادة تشغيل الهاتف.
        </p>
        <div class="chip-row">
          <button type="button" class="btn btn-glass btn-sm" data-action="export-backup">⬇️ تحميل نسخة احتياطية (JSON)</button>
          <label class="btn btn-glass btn-sm" style="cursor: pointer;">
            ⬆️ استعادة نسخة
            <input type="file" id="importBackupInput" accept="application/json" style="display:none;" />
          </label>
          <button type="button" class="btn btn-danger-soft btn-sm" data-action="clear-all-data">🧹 مسح السجلات وبدء صفحة جديدة</button>
          <button type="button" class="btn btn-glass btn-sm" data-action="restore-demo-data">✨ تعبئة بيانات تجريبية للمعاينة</button>
        </div>
      </section>
    `;
  }

  function renderModalExpenseForm(entry, preselectedCatId, dateKey) {
    const state = store.getState();
    const isEdit = Boolean(entry);
    const catId = entry ? entry.categoryId : (preselectedCatId || state.expenseCategories[0]?.id || '');

    return `
      <form id="modalForm" class="form-stack" data-form-type="expense" data-edit-id="${esc(entry?.id || '')}">
        <div class="form-group">
          <label class="form-label">التاريخ</label>
          <input type="date" name="date" class="form-input" value="${esc(entry?.date || dateKey)}" required />
        </div>
        <div class="form-group">
          <label class="form-label">التصنيف</label>
          <select name="categoryId" class="form-select" required>
            ${state.expenseCategories.map((c) => `
              <option value="${esc(c.id)}" ${c.id === catId ? 'selected' : ''}>${esc(c.icon)} ${esc(c.name)}</option>
            `).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">المبلغ (${esc(state.settings.currency)})</label>
          <input type="number" step="0.5" min="0.5" name="amount" class="form-input" value="${esc(entry?.amount || '')}" placeholder="مثال: 120" required autofocus />
        </div>
        <div class="form-group">
          <label class="form-label">ملاحظة (اختياري)</label>
          <input type="text" name="note" class="form-input" value="${esc(entry?.note || '')}" placeholder="مثال: غداء / مواصلات / هدية" />
        </div>
        <button type="submit" class="btn btn-primary">${isEdit ? 'حفظ التعديل' : 'إضافة المصروف'}</button>
      </form>
    `;
  }

  function renderModalExpenseCatForm(cat) {
    const isEdit = Boolean(cat);
    const chosenIcon = cat?.icon || '💳';
    return `
      <form id="modalForm" class="form-stack" data-form-type="exp-cat" data-edit-id="${esc(cat?.id || '')}">
        <div class="form-group">
          <label class="form-label">اسم البند / التصنيف</label>
          <input type="text" name="name" class="form-input" value="${esc(cat?.name || '')}" placeholder="مثال: كافيه / تعليم / ملابس" required />
        </div>
        <div class="form-group">
          <label class="form-label">الحد اليومي المقترح (${esc(store.getState().settings.currency)})</label>
          <input type="number" min="1" name="dailyLimit" class="form-input" value="${esc(cat?.dailyLimit || 100)}" required />
        </div>
        <div class="form-group">
          <label class="form-label">الأيقونة</label>
          <input type="hidden" name="icon" id="modalIconInput" value="${esc(chosenIcon)}" />
          <div class="emoji-picker-row">
            ${EMOJI_PRESETS.expenses.map((em) => `
              <button type="button" class="emoji-choice ${em === chosenIcon ? 'selected' : ''}" data-pick-emoji="${em}">${em}</button>
            `).join('')}
          </div>
        </div>
        <button type="submit" class="btn btn-primary">${isEdit ? 'حفظ التعديل' : 'إضافة التصنيف'}</button>
      </form>
    `;
  }

  function renderModalSportItemForm(item) {
    const isEdit = Boolean(item);
    const chosenIcon = item?.icon || '🏋️‍♀️';
    return `
      <form id="modalForm" class="form-stack" data-form-type="sport-item" data-edit-id="${esc(item?.id || '')}">
        <div class="form-group">
          <label class="form-label">اسم الرياضة</label>
          <input type="text" name="name" class="form-input" value="${esc(item?.name || '')}" placeholder="مثال: جري / سباحة / بيلاتس" required />
        </div>
        <div class="grid-2">
          <div class="form-group">
            <label class="form-label">الهدف اليومي</label>
            <input type="number" min="1" name="target" class="form-input" value="${esc(item?.target || 30)}" required />
          </div>
          <div class="form-group">
            <label class="form-label">الوحدة</label>
            <input type="text" name="unit" class="form-input" value="${esc(item?.unit || 'دقيقة')}" placeholder="دقيقة / كم / عدّة" required />
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">الأيقونة</label>
          <input type="hidden" name="icon" id="modalIconInput" value="${esc(chosenIcon)}" />
          <div class="emoji-picker-row">
            ${EMOJI_PRESETS.sports.map((em) => `
              <button type="button" class="emoji-choice ${em === chosenIcon ? 'selected' : ''}" data-pick-emoji="${em}">${em}</button>
            `).join('')}
          </div>
        </div>
        <button type="submit" class="btn btn-primary">${isEdit ? 'حفظ التعديل' : 'إضافة النشاط'}</button>
      </form>
    `;
  }

  function renderModalSportLogForm(item, dateKey) {
    const log = store.getSportLog(dateKey, item.id);
    return `
      <form id="modalForm" class="form-stack" data-form-type="sport-log" data-item-id="${esc(item.id)}">
        <div class="form-group">
          <label class="form-label">${esc(item.icon)} ${esc(item.name)} — الكمية (${esc(item.unit)})</label>
          <input type="number" min="0" name="value" class="form-input" value="${esc(log.value || item.target)}" required />
        </div>
        <div class="form-group">
          <label class="form-label">ملاحظة التمرين (اختياري)</label>
          <input type="text" name="note" class="form-input" value="${esc(log.note || '')}" placeholder="مثال: تمرين أرجل / 8 كم" />
        </div>
        <button type="submit" class="btn btn-primary">حفظ جلسة التمرين</button>
      </form>
    `;
  }

  function renderModalWorshipItemForm(item, defaultFreq = 'daily') {
    const isEdit = Boolean(item);
    const chosenIcon = item?.icon || '🕌';
    const mode = item?.mode || 'boolean';
    const frequency = item?.frequency || defaultFreq || 'daily';
    return `
      <form id="modalForm" class="form-stack" data-form-type="worship-item" data-edit-id="${esc(item?.id || '')}">
        <div class="form-group">
          <label class="form-label">اسم العبادة أو الورد</label>
          <input type="text" name="name" class="form-input" value="${esc(item?.name || '')}" placeholder="مثال: سورة الكهف / صلاة الضحى / استغفار" required />
        </div>
        <div class="grid-2">
          <div class="form-group">
            <label class="form-label">التكرار</label>
            <select name="frequency" class="form-select">
              <option value="daily" ${frequency === 'daily' ? 'selected' : ''}>ورد يومي</option>
              <option value="weekly" ${frequency === 'weekly' ? 'selected' : ''}>ورد أسبوعي</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">طريقة المتابعة</label>
            <select name="mode" class="form-select" id="worshipModeSelect">
              <option value="boolean" ${mode === 'boolean' ? 'selected' : ''}>إنجاز مباشر (تم / لم يتم)</option>
              <option value="numeric" ${mode === 'numeric' ? 'selected' : ''}>هدف عددي (صفحات / أيام / مرات)</option>
            </select>
          </div>
        </div>
        <div class="grid-2">
          <div class="form-group">
            <label class="form-label">الهدف المطلوب</label>
            <input type="number" min="1" name="target" class="form-input" value="${esc(item?.target || 1)}" required />
          </div>
          <div class="form-group">
            <label class="form-label">الوحدة</label>
            <input type="text" name="unit" class="form-input" value="${esc(item?.unit || 'مرة')}" placeholder="صفحة / مرة / ركعة" required />
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">الأيقونة</label>
          <input type="hidden" name="icon" id="modalIconInput" value="${esc(chosenIcon)}" />
          <div class="emoji-picker-row">
            ${EMOJI_PRESETS.worship.map((em) => `
              <button type="button" class="emoji-choice ${em === chosenIcon ? 'selected' : ''}" data-pick-emoji="${em}">${em}</button>
            `).join('')}
          </div>
        </div>
        <button type="submit" class="btn btn-primary">${isEdit ? 'حفظ التعديل' : 'إضافة العبادة'}</button>
      </form>
    `;
  }

  function renderModalTaskForm(task, defaultDate, isDuplicate = false) {
    const isEdit = Boolean(task) && !isDuplicate;
    const dueDate = task?.dueDate || defaultDate;
    const rem = task?.reminder || {};
    const remEnabled = Boolean(rem.enabled);
    const remDate = rem.date || dueDate;
    const remHour = rem.hour !== undefined ? Number(rem.hour) : 9;
    const remMinute = rem.minute !== undefined ? Number(rem.minute) : 0;
    const remRepeat = rem.repeat || 'none';
    const remStartDate = rem.startDate || remDate;
    const remRepeatActive = rem.repeatActive !== undefined ? Boolean(rem.repeatActive) : true;

    const hoursOptions = Array.from({ length: 24 }, (_, h) => {
      const p = h >= 12 ? 'مساءً' : 'صباحاً';
      const h12 = h % 12 === 0 ? 12 : h % 12;
      return `<option value="${h}" ${h === remHour ? 'selected' : ''}>${String(h12).padStart(2, '0')} ${p} (${String(h).padStart(2, '0')})</option>`;
    }).join('');

    const minutesOptions = Array.from({ length: 60 }, (_, m) => {
      return `<option value="${m}" ${m === remMinute ? 'selected' : ''}>${String(m).padStart(2, '0')}</option>`;
    }).join('');

    return `
      <form id="modalForm" class="form-stack" data-form-type="task" data-edit-id="${isEdit ? esc(task.id) : ''}">
        <div class="form-group">
          <label class="form-label">اسم المهمة</label>
          <input type="text" name="title" class="form-input" value="${esc(task?.title || '')}" placeholder="مثال: سداد فاتورة الكهرباء / مراجعة التقرير" required autofocus />
        </div>
        <div class="form-group">
          <label class="form-label">وصف أو ملاحظات (اختياري)</label>
          <textarea name="notes" rows="2" class="form-input" placeholder="تفاصيل إضافية...">${esc(task?.notes || '')}</textarea>
        </div>
        <div class="grid-2">
          <div class="form-group">
            <label class="form-label">تاريخ المهمة</label>
            <input type="date" name="dueDate" class="form-input" value="${esc(dueDate)}" required />
          </div>
          <div class="form-group">
            <label class="form-label">وقت المهمة (اختياري)</label>
            <input type="time" name="dueTime" class="form-input" value="${esc(task?.dueTime || '')}" />
          </div>
        </div>

        <div class="reminder-panel">
          <div class="switch-row">
            <span>🔔 تفعيل التذكير لهذه المهمة</span>
            <input type="checkbox" name="reminderEnabled" id="taskRemEnabledCheckbox" class="switch-input" ${remEnabled ? 'checked' : ''} />
          </div>

          <div id="taskReminderFields" class="form-stack" style="display: ${remEnabled ? 'flex' : 'none'};">
            <div class="form-group">
              <label class="form-label">تاريخ التذكير</label>
              <input type="date" name="remDate" class="form-input" value="${esc(remDate)}" />
            </div>
            <div class="grid-2">
              <div class="form-group">
                <label class="form-label">الساعة</label>
                <select name="remHour" class="form-select">${hoursOptions}</select>
              </div>
              <div class="form-group">
                <label class="form-label">الدقيقة</label>
                <select name="remMinute" class="form-select">${minutesOptions}</select>
              </div>
            </div>
            <div class="grid-2">
              <div class="form-group">
                <label class="form-label">تكرار التذكير</label>
                <select name="remRepeat" id="taskRemRepeatSelect" class="form-select">
                  <option value="none" ${remRepeat === 'none' ? 'selected' : ''}>بدون تكرار</option>
                  <option value="daily" ${remRepeat === 'daily' ? 'selected' : ''}>يوميًا</option>
                  <option value="weekly" ${remRepeat === 'weekly' ? 'selected' : ''}>أسبوعيًا</option>
                  <option value="monthly" ${remRepeat === 'monthly' ? 'selected' : ''}>شهريًا</option>
                </select>
              </div>
              <div class="form-group" id="taskRemStartGroup" style="display: ${remRepeat === 'none' ? 'none' : 'flex'};">
                <label class="form-label">موعد بداية التكرار</label>
                <input type="date" name="remStartDate" class="form-input" value="${esc(remStartDate)}" />
              </div>
            </div>
            <div class="switch-row" id="taskRemActiveRow" style="display: ${remRepeat === 'none' ? 'none' : 'flex'}; font-size: 0.82rem;">
              <span>استمرار التكرار تلقائياً</span>
              <input type="checkbox" name="remRepeatActive" class="switch-input" ${remRepeatActive ? 'checked' : ''} />
            </div>
          </div>
        </div>

        <button type="submit" class="btn btn-primary">${isEdit ? 'حفظ التعديلات' : (isDuplicate ? 'إنشاء المهمة المكررة' : 'حفظ المهمة')}</button>
      </form>
    `;
  }

  function renderModalSnooze(task) {
    return `
      <div class="form-stack">
        <div class="glass-subcard" style="padding: 12px;">
          <div style="font-weight: 800;">📌 ${esc(task.title)}</div>
          ${task.notes ? `<div class="comp-cat-tag">${esc(task.notes)}</div>` : ''}
        </div>
        <p class="hero-desc">اختاري مدة التأجيل (سيتم إلغاء التكرار القديم غير المقصود وجدولة تذكير جديد):</p>
        <div class="snooze-grid">
          <button type="button" class="btn btn-glass" data-action="do-snooze" data-id="${esc(task.id)}" data-minutes="5">⏰ بعد 5 دقائق</button>
          <button type="button" class="btn btn-glass" data-action="do-snooze" data-id="${esc(task.id)}" data-minutes="10">⏰ بعد 10 دقائق</button>
          <button type="button" class="btn btn-glass" data-action="do-snooze" data-id="${esc(task.id)}" data-minutes="15">⏰ بعد 15 دقيقة</button>
          <button type="button" class="btn btn-glass" data-action="do-snooze" data-id="${esc(task.id)}" data-minutes="60">⏰ بعد ساعة</button>
        </div>
        <button type="button" class="btn btn-primary" data-action="complete-from-alert" data-id="${esc(task.id)}">✓ تم إنجاز المهمة</button>
      </div>
    `;
  }

  function renderQuickAddChooser() {
    return `
      <div class="form-stack">
        <p class="hero-desc">اختاري ما تودين تسجيله الآن:</p>
        <button type="button" class="btn btn-primary" data-action="quick-task">✅ إضافة مهمة جديدة مع تذكير</button>
        <button type="button" class="btn btn-glass" data-action="quick-exp">💳 تسجيل مصروف جديد</button>
        <button type="button" class="btn btn-glass" data-action="quick-sport">🏋️‍♀️ الانتقال لتسجيل الرياضة</button>
        <button type="button" class="btn btn-glass" data-action="quick-worship">🕌 الانتقال لتسجيل العبادات</button>
      </div>
    `;
  }

  global.YawmiyatiUI = {
    renderDashboard,
    renderTasks,
    renderExpenses,
    renderSports,
    renderWorship,
    renderSettings,
    renderModalTaskForm,
    renderModalSnooze,
    renderModalExpenseForm,
    renderModalExpenseCatForm,
    renderModalSportItemForm,
    renderModalSportLogForm,
    renderModalWorshipItemForm,
    renderQuickAddChooser
  };
})(window);
