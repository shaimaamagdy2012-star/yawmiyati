/**
 * ui.js
 * Renders all views, interactive cards, and modals for Yawmiyati (يوميّاتي).
 */
(function (global) {
  'use strict';

  const { THEMES, AUTO_THEME, NOTE_TAGS, NOTIFICATION_TONES, addDays, parseDateKey, store } = global.YawmiyatiStore;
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

  const PRIORITY_META = {
    high: { label: 'أولوية عالية', badge: 'مهمّة جدًا', cls: 'prio-high', rank: 0 },
    medium: { label: 'أولوية عادية', badge: 'عادية', cls: 'prio-medium', rank: 1 },
    low: { label: 'أولوية منخفضة', badge: 'هادئة', cls: 'prio-low', rank: 2 }
  };

  function prioInfo(p) {
    return PRIORITY_META[p] || PRIORITY_META.medium;
  }

  const ICONS = {
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m8.5 12.2 2.4 2.4 4.8-5"/></svg>',
    note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4.5A1.5 1.5 0 0 1 6.5 3h10A1.5 1.5 0 0 1 18 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 5 19.5z"/><path d="M8.5 7.5h7M8.5 11h7M8.5 14.5h4.5"/></svg>',
    wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="14" rx="3"/><path d="M16 6V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v1"/></svg>',
    pulse: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h4l2.5-6 4 12 2.5-6h5"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/><circle cx="12" cy="12" r="4"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>',
    cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="16" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/></svg>'
  };

  const TAG_CLASS_MAP = {
    'يوميات': '',
    'امتنان': 'note-tag-emtanan',
    'أفكار': 'note-tag-afkar',
    'أحلام': 'note-tag-ahlam',
    'مهم': 'note-tag-mohim'
  };

  function noteTagClass(tag) {
    return TAG_CLASS_MAP[tag] || '';
  }

  function getHijriDateText(dateKey) {
    try {
      const d = parseDateKey(dateKey);
      return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      }).format(d);
    } catch (e) {
      try {
        return new Intl.DateTimeFormat('ar-SA-u-ca-islamic', { day: 'numeric', month: 'long', year: 'numeric' }).format(parseDateKey(dateKey));
      } catch (err) {
        return '';
      }
    }
  }

  function getDayParts(dateKey) {
    const d = parseDateKey(dateKey);
    const months = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    const days = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    return {
      dayNum: d.getDate(),
      monthName: months[d.getMonth()],
      year: d.getFullYear(),
      weekday: days[d.getDay()]
    };
  }

  function getGreetingForNow() {
    const h = new Date().getHours();
    if (h >= 5 && h < 12) return { text: 'صباح النور والسكينة', emoji: '🌤️' };
    if (h >= 12 && h < 17) return { text: 'نهاركِ جميل ومشرق', emoji: '☀️' };
    if (h >= 17 && h < 21) return { text: 'مساء الهدوء والراحة', emoji: '🌅' };
    return { text: 'ليلة طيبة ودافئة', emoji: '🌙' };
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

    // Trend series selector (warm amber / burnt orange / bronze palette)
    const trendConfigs = {
      worship: {
        label: 'الالتزام بالعبادات (%)',
        values: comp.series.worshipSeries,
        color: '#7a7c50',
        color2: '#b5ad76',
        unit: '%'
      },
      sports: {
        label: 'النشاط الرياضي (دقيقة)',
        values: comp.series.sportSeries,
        color: '#b9562f',
        color2: '#e08b5f',
        unit: 'د'
      },
      expenses: {
        label: `إجمالي المصاريف (${currency})`,
        values: comp.series.expenseSeries,
        color: '#9c6432',
        color2: '#d6a368',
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
          ? 'تقدّم جميل، باقي خطوات بسيطة وتحققي أهدافكِ ✨'
          : 'بداية هادئة، سجلي أول إنجاز لكِ الآن 🌱';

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

    const dateParts = getDayParts(selectedDate);
    const hijriText = getHijriDateText(selectedDate);
    const greet = getGreetingForNow();
    const bgMeta = global.YawmiyatiBackgrounds ? global.YawmiyatiBackgrounds.getCurrentMeta() : null;

    const allTasks = store.getTasks();
    const prioRank = (t) => prioInfo(t.priority).rank;
    const sortByPrioAndTime = (a, b) => {
      if (prioRank(a) !== prioRank(b)) return prioRank(a) - prioRank(b);
      if (a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      return (a.dueTime || '99:99').localeCompare(b.dueTime || '99:99');
    };

    const dayTasksSorted = allTasks
      .filter((t) => t.dueDate === selectedDate)
      .sort((a, b) => (a.completed !== b.completed ? (a.completed ? 1 : -1) : sortByPrioAndTime(a, b)));

    const overdueOrTodayPending = allTasks
      .filter((t) => !t.completed && t.dueDate <= selectedDate)
      .sort(sortByPrioAndTime);
    const futurePending = allTasks
      .filter((t) => !t.completed && t.dueDate > selectedDate)
      .sort((a, b) => (a.dueDate !== b.dueDate ? a.dueDate.localeCompare(b.dueDate) : sortByPrioAndTime(a, b)));

    const focusTask = overdueOrTodayPending[0] || futurePending[0] || null;
    const focusIsToday = focusTask && focusTask.dueDate <= selectedDate;
    const upcomingList = futurePending.slice(0, 4);

    const allNotes = store.getNotes();
    const todayNotesCount = allNotes.filter((n) => n.date === uiState.todayKey).length;
    const recentNotes = allNotes.slice(0, 3);
    const tasksLeftToday = Math.max(0, snap.tasksTotalCount - snap.tasksDoneCount);

    return `
      <!-- Welcome & Big Date Header (Account icon / logo + daily nature caption) -->
      <section class="glass-card dash-hero">
        <div class="dash-hero-top">
          <div>
            <span class="greeting-chip">${greet.emoji} ${greet.text}</span>
            <div class="big-date-row">
              <span class="big-day-num">${dateParts.dayNum}</span>
              <div class="big-date-meta">
                <div class="big-month-name">${dateParts.monthName} ${dateParts.year}</div>
                <div class="big-weekday-line">
                  ${dateParts.weekday}${selectedDate === uiState.todayKey ? ' • يومكِ الحالي' : selectedDate === addDays(uiState.todayKey, -1) ? ' • أمس' : ''}
                </div>
              </div>
            </div>
            ${hijriText ? `<span class="hijri-chip">🌙 ${esc(hijriText)}</span>` : ''}
          </div>
          <div class="avatar-ring" title="يوميّاتي — مساحتكِ الشخصية">
            <div class="avatar-ring-inner">
              <img src="./assets/logo.png" alt="شعار يوميّاتي" onerror="this.src='./assets/logo.svg'" />
            </div>
          </div>
        </div>
        ${bgMeta && state.settings.dailyBgEnabled !== false ? `
          <div class="photo-caption-bar">
            <span class="photo-caption-label">🖼️ خلفية اليوم: ${esc(bgMeta.label || 'طبيعة هادئة')}</span>
            <button type="button" class="link-chip-btn" data-action="next-bg" title="تغيير خلفية اليوم لصورة أخرى">تغيير الصورة ✨</button>
          </div>
        ` : ''}
      </section>

      <!-- Quick Shortcuts (Add task / note / expense / sports) -->
      <section class="quick-shortcuts" aria-label="اختصارات سريعة">
        <button type="button" class="glass-card quick-shortcut-btn" data-action="quick-task" aria-label="إضافة مهمة جديدة">
          <span class="quick-shortcut-icon qs-task">${ICONS.check}</span>
          <span>مهمة جديدة</span>
        </button>
        <button type="button" class="glass-card quick-shortcut-btn" data-action="quick-note" aria-label="إضافة ملاحظة أو يومية جديدة">
          <span class="quick-shortcut-icon qs-note">${ICONS.note}</span>
          <span>ملاحظة</span>
        </button>
        <button type="button" class="glass-card quick-shortcut-btn" data-action="quick-exp" aria-label="تسجيل مصروف جديد">
          <span class="quick-shortcut-icon qs-exp">${ICONS.wallet}</span>
          <span>مصروف</span>
        </button>
        <button type="button" class="glass-card quick-shortcut-btn" data-action="quick-sport" aria-label="الانتقال لتسجيل الرياضة">
          <span class="quick-shortcut-icon qs-sport">${ICONS.pulse}</span>
          <span>الرياضة</span>
        </button>
      </section>

      <!-- Bento Grid: Varied glossy cards with glanceable info -->
      <section class="bento-grid" aria-label="ملخص اليوم">
        <!-- Daily Progress Ring -->
        <div class="glass-card bento-card bento-progress">
          <div class="bento-head">
            <h2 class="bento-title"><span class="bento-title-ico">${ICONS.spark}</span>تقدم اليوم</h2>
          </div>
          <div class="progress-card-body">
            <div class="ring-box-lg">
              ${renderRingSVG(snap.overallPct, '#b06a30', '#e6b87a', 112)}
              <div class="ring-center-label">
                <span class="ring-pct">${snap.overallPct}%</span>
                <span class="ring-sub">إنجاز</span>
              </div>
            </div>
            <span class="streak-pill">🔥 سلسلة ${streak} يوم</span>
            <p class="hero-desc" style="font-size: 0.77rem; margin: 0;">${heroMsg}</p>
          </div>
        </div>

        <!-- Daily Tasks Summary -->
        <div class="glass-card bento-card bento-tasks-mini">
          <div class="bento-head">
            <h2 class="bento-title"><span class="bento-title-ico">${ICONS.check}</span>المهام اليومية</h2>
            <button type="button" class="link-chip-btn" data-jump-tab="tasks" title="فتح قسم المهام">الكل ›</button>
          </div>
          <div class="mini-stats-row">
            <div class="mini-stat-box">
              <span class="mini-stat-num">${snap.tasksDoneCount}</span>
              <span class="mini-stat-lbl">مكتملة</span>
            </div>
            <div class="mini-stat-box">
              <span class="mini-stat-num">${tasksLeftToday}</span>
              <span class="mini-stat-lbl">متبقية</span>
            </div>
            <div class="mini-stat-box">
              <span class="mini-stat-num">${snap.tasksUpcomingCount}</span>
              <span class="mini-stat-lbl">قادمة</span>
            </div>
          </div>
          <div class="mini-list-stack">
            ${dayTasksSorted.length === 0 ? `
              <button type="button" class="mini-note-item" data-action="quick-task">
                <div class="mini-note-excerpt">لا توجد مهام لهذا اليوم — اضغطي لإضافة مهمة جديدة ✨</div>
              </button>
            ` : dayTasksSorted.slice(0, 3).map((t) => `
              <div class="mini-task-row">
                <button type="button" class="mini-check-btn ${t.completed ? 'checked' : ''}" data-action="toggle-task" data-id="${esc(t.id)}" aria-label="${t.completed ? 'إرجاع المهمة لغير مكتملة' : 'تحديد المهمة كمكتملة'}: ${esc(t.title)}" title="${t.completed ? 'إلغاء الإنجاز' : 'إنجاز المهمة'}">${t.completed ? '✓' : ''}</button>
                <span class="mini-task-title ${t.completed ? 'done' : ''}" title="${esc(t.title)}">${esc(t.title)}</span>
                ${t.priority === 'high' && !t.completed ? '<span class="prio-dot" style="background:#c45a32;" title="أولوية عالية"></span>' : ''}
              </div>
            `).join('')}
          </div>
        </div>

        <!-- Focus: Top Priority Task / Next Upcoming Event -->
        <div class="glass-card bento-card bento-focus">
          <div class="bento-head">
            <h2 class="bento-title">
              <span class="bento-title-ico">${ICONS.star}</span>
              ${focusTask ? (focusIsToday ? 'أهم مهمة الآن' : 'أقرب حدث / مهمة قادمة') : 'مساحة التركيز'}
            </h2>
            ${focusTask ? `<span class="task-prio-badge ${prioInfo(focusTask.priority).cls}"><span class="prio-dot"></span>${prioInfo(focusTask.priority).badge}</span>` : ''}
          </div>
          ${focusTask ? `
            <div class="focus-card-inner">
              <div class="focus-info">
                <h3 class="focus-task-title">${esc(focusTask.title)}</h3>
                <div class="task-meta-badges">
                  <span class="task-badge">
                    📅 ${focusIsToday && focusTask.dueDate < selectedDate ? 'مرحّلة من ' + formatShortDate(focusTask.dueDate) : formatShortDate(focusTask.dueDate)}
                    ${focusTask.dueTime ? ' • ' + formatTimeString12(focusTask.dueTime) : ''}
                  </span>
                  ${focusTask.reminder && focusTask.reminder.enabled ? `<span class="task-badge reminder">🔔 ${formatTime12(focusTask.reminder.hour, focusTask.reminder.minute)} • ${REPEAT_LABELS[focusTask.reminder.repeat] || 'بدون تكرار'}</span>` : ''}
                </div>
                ${focusTask.notes ? `<p class="hero-desc" style="margin-top: 6px;">${esc(focusTask.notes)}</p>` : ''}
              </div>
              <div class="focus-actions">
                <button type="button" class="btn btn-primary btn-sm" data-action="toggle-task" data-id="${esc(focusTask.id)}">✓ إنجاز المهمة</button>
                <button type="button" class="btn btn-glass btn-sm" data-action="edit-task" data-id="${esc(focusTask.id)}" title="تعديل المهمة: ${esc(focusTask.title)}">✏️ تعديل</button>
                ${focusTask.reminder && focusTask.reminder.enabled ? `<button type="button" class="btn btn-glass btn-sm" data-action="open-snooze" data-id="${esc(focusTask.id)}">⏰ تأجيل</button>` : ''}
              </div>
            </div>
          ` : `
            <div class="focus-card-inner">
              <div class="focus-info">
                <h3 class="focus-task-title" style="font-size: 1rem;">لا توجد مهام معلّقة — وقت مثالي للراحة أو تخطيط شيء جديد 🌿</h3>
                <p class="hero-desc">أضيفي مهمة صغيرة تفرحكِ أو سجلي خواطر يومكِ في اليوميات.</p>
              </div>
              <div class="focus-actions">
                <button type="button" class="btn btn-primary btn-sm" data-action="quick-task">＋ مهمة جديدة</button>
                <button type="button" class="btn btn-glass btn-sm" data-action="quick-note">＋ ملاحظة</button>
              </div>
            </div>
          `}
        </div>

        <!-- Notes & Diary Summary -->
        <div class="glass-card bento-card bento-notes">
          <div class="bento-head">
            <h2 class="bento-title"><span class="bento-title-ico">${ICONS.note}</span>اليوميات والملاحظات</h2>
            <div style="display:flex; gap:5px; flex-wrap:wrap;">
              <button type="button" class="link-chip-btn" data-action="quick-note" title="كتابة ملاحظة جديدة">＋ ملاحظة</button>
              <button type="button" class="link-chip-btn" data-jump-tab="notes" title="فتح قسم اليوميات">فتح اليوميات ›</button>
            </div>
          </div>
          <div class="chip-row" style="gap: 6px;">
            <span class="task-badge">📝 ${allNotes.length} ملاحظة محفوظة</span>
            <span class="task-badge reminder">☀️ ${todayNotesCount} لليوم</span>
          </div>
          <div class="mini-list-stack">
            ${recentNotes.length === 0 ? `
              <button type="button" class="mini-note-item" data-action="quick-note">
                <div class="mini-note-title">ابدئي صفحتكِ الأولى في اليوميات ✨</div>
                <div class="mini-note-excerpt">اكتبي خواطركِ، أفكاركِ أو أشياء صغيرة تستحق الامتنان — تُحفظ لكِ دائمًا.</div>
              </button>
            ` : recentNotes.map((n) => `
              <button type="button" class="mini-note-item" data-action="edit-note" data-id="${esc(n.id)}" title="فتح وتعديل الملاحظة: ${esc(n.title || 'بدون عنوان')}">
                <div class="mini-note-title">${n.tag ? `<span style="color: var(--primary-strong);">#${esc(n.tag)}</span> ` : ''}${esc(n.title || 'خاطرة من يومي')}</div>
                <div class="mini-note-excerpt">${esc(n.text)}</div>
              </button>
            `).join('')}
          </div>
        </div>

        <!-- Upcoming Tasks -->
        <div class="glass-card bento-card bento-upcoming">
          <div class="bento-head">
            <h2 class="bento-title"><span class="bento-title-ico">${ICONS.clock}</span>المهام القادمة</h2>
            <button type="button" class="link-chip-btn" data-action="go-upcoming-tasks" title="عرض كل المهام القادمة">عرض الكل ›</button>
          </div>
          <div class="mini-list-stack">
            ${upcomingList.length === 0 ? `
              <div class="mini-note-item" style="cursor: default;">
                <div class="mini-note-excerpt">لا توجد مهام مستقبلية مجدولة بعد. خططي لأيامكِ القادمة بكل سهولة 🗓️</div>
              </div>
            ` : upcomingList.map((t) => `
              <div class="upcoming-item">
                <button type="button" class="mini-task-title" style="text-align:right; padding:0;" data-action="edit-task" data-id="${esc(t.id)}" title="تعديل: ${esc(t.title)}">${esc(t.title)}</button>
                <span class="upcoming-date-chip">${formatShortDate(t.dueDate)}${t.dueTime ? ' • ' + formatTimeString12(t.dueTime) : ''}</span>
              </div>
            `).join('')}
          </div>
        </div>
      </section>

      <!-- Three Pillar Daily Cards (Expenses / Sports / Worship) -->
      <div class="section-header-row" style="padding-inline: 2px;">
        <h2 class="section-title">📊 تفاصيل ركائز يومكِ</h2>
        <span class="comp-cat-tag">${selectedDate === uiState.todayKey ? 'إحصائيات اليوم الحيّة' : 'إحصائيات ' + formatShortDate(selectedDate)}</span>
      </div>
      <section class="grid-3">
        <button type="button" class="glass-card pillar-card pillar-btn" data-jump-tab="expenses" title="فتح قسم المصاريف">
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
            <div class="progress-fill" style="width:${expPctOfBudget}%; background: ${expOver ? 'linear-gradient(90deg,#c3872c,#b9543e)' : 'linear-gradient(90deg,#9c6432,#d6a368)'};"></div>
          </div>
          <div class="pillar-sub">الميزانية اليومية: ${snap.budget} ${esc(currency)} ${expOver ? '⚠️ تجاوزتِ الحد' : '✅ ضمن الحد'}</div>
        </button>

        <button type="button" class="glass-card pillar-card pillar-btn" data-jump-tab="sports" title="فتح قسم الرياضة">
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
            <div class="progress-fill" style="width:${snap.sportPct}%; background: linear-gradient(90deg,#b9562f,#e08b5f);"></div>
          </div>
          <div class="pillar-sub">تقدم النشاط البدني: ${snap.sportPct}%</div>
        </button>

        <button type="button" class="glass-card pillar-card pillar-btn" data-jump-tab="worship" title="فتح قسم العبادات">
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
            <div class="progress-fill" style="width:${snap.worshipPct}%; background: linear-gradient(90deg,#7a7c50,#b5ad76);"></div>
          </div>
          <div class="pillar-sub">يومي: ${snap.worshipDoneCount}/${snap.worshipTotal} • أسبوعي: ${snap.weeklyWorshipDoneCount}/${snap.weeklyWorshipTotal}</div>
        </button>
      </section>

      <!-- Tasks Quick Overview Strip (kept from original dashboard) -->
      <button type="button" class="glass-card pillar-card pillar-btn" data-jump-tab="tasks" title="فتح المهام اليومية والتذكيرات">
        <div class="pillar-head">
          <div class="pillar-title-group">
            <div class="pillar-icon-badge" style="background: linear-gradient(135deg, #8f5d2c, #c58c4c);">✅</div>
            <div>
              <div class="pillar-name">المهام اليومية والتذكيرات</div>
              <div class="pillar-sub">اليوم: ${snap.tasksDoneCount} من ${snap.tasksTotalCount} مكتملة • قادمة: ${snap.tasksUpcomingCount} • متبقية إجمالًا: ${snap.tasksPendingTotal}</div>
            </div>
          </div>
          <span class="pillar-metric">${snap.tasksPct}%</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${snap.tasksPct}%; background: linear-gradient(90deg, #9c6432, #d6a368);"></div>
        </div>
      </button>

      <!-- Multi-Period Analytics & Comparisons Header -->
      <section class="glass-card card-pad">
        <div class="section-header-row" style="margin-bottom: 12px;">
          <h2 class="section-title">📈 التقارير والمقارنات الدورية</h2>
          <span class="comp-cat-tag">${esc(comp.rangeLabel)}</span>
        </div>

        <!-- Period Selector (Daily / Weekly / Monthly / Quarterly / Yearly) -->
        <div class="segmented-bar" role="group" aria-label="الفترة الزمنية">
          ${Object.values(PERIOD_META).map((p) => `
            <button type="button" class="seg-btn ${activePeriod === p.id ? 'active' : ''}" data-period="${p.id}" aria-pressed="${activePeriod === p.id}">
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
          <h2 class="section-title">⚖️ مقارنة تفصيلية بنداً ببند (${comp.meta.currName} مقابل ${comp.meta.prevName})</h2>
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
                ? 'linear-gradient(90deg,#9c6432,#d6a368)'
                : it.section === 'sports'
                  ? 'linear-gradient(90deg,#b9562f,#e08b5f)'
                  : 'linear-gradient(90deg,#7a7c50,#b5ad76)';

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
          <div class="progress-fill" style="width:${pct}%; background:${remaining < 0 ? 'linear-gradient(90deg,#c3872c,#b9543e)' : 'linear-gradient(90deg,#9c6432,#d6a368)'};"></div>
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
                  <button type="button" class="icon-action-btn" title="تعديل" aria-label="تعديل المصروف: ${esc(e.note || cat.name)}" data-action="edit-expense" data-id="${esc(e.id)}">✏️</button>
                  <button type="button" class="icon-action-btn" title="حذف" aria-label="حذف المصروف: ${esc(e.note || cat.name)}" data-action="delete-expense" data-id="${esc(e.id)}">🗑️</button>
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
                    <button type="button" class="icon-action-btn" title="إضافة مصروف سريع" aria-label="إضافة مصروف سريع في ${esc(cat.name)}" data-action="add-expense-cat" data-cat-id="${esc(cat.id)}">＋</button>
                    <button type="button" class="icon-action-btn" title="تعديل البند" aria-label="تعديل البند: ${esc(cat.name)}" data-action="edit-exp-cat" data-id="${esc(cat.id)}">✏️</button>
                    <button type="button" class="icon-action-btn" title="حذف البند" aria-label="حذف البند: ${esc(cat.name)}" data-action="delete-exp-cat" data-id="${esc(cat.id)}">🗑️</button>
                  </div>
                </div>
                <div class="progress-track">
                  <div class="progress-fill" style="width:${catPct}%; background: linear-gradient(90deg,#9c6432,#d6a368);"></div>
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
          <div class="progress-fill" style="width:${snap.sportPct}%; background: linear-gradient(90deg,#b9562f,#e08b5f);"></div>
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
                      title="تحديد كمكتمل"
                      aria-label="تحديد ${esc(sp.name)} كمكتمل">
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
                      <button type="button" class="stepper-btn" data-action="step-sport" data-id="${esc(sp.id)}" data-delta="-5" aria-label="إنقاص ${esc(sp.name)} 5">−</button>
                      <span class="stepper-val">${val}</span>
                      <button type="button" class="stepper-btn" data-action="step-sport" data-id="${esc(sp.id)}" data-delta="5" aria-label="زيادة ${esc(sp.name)} 5">+</button>
                    </div>
                    <button type="button" class="icon-action-btn" title="تسجيل تفاصيل الجلسة" aria-label="تسجيل تفاصيل جلسة ${esc(sp.name)}" data-action="log-sport-modal" data-id="${esc(sp.id)}">📝</button>
                    <button type="button" class="icon-action-btn" title="تعديل البند" aria-label="تعديل ${esc(sp.name)}" data-action="edit-sport-item" data-id="${esc(sp.id)}">✏️</button>
                    <button type="button" class="icon-action-btn" title="حذف البند" aria-label="حذف ${esc(sp.name)}" data-action="delete-sport-item" data-id="${esc(sp.id)}">🗑️</button>
                  </div>
                </div>
                <div class="progress-track">
                  <div class="progress-fill" style="width:${pct}%; background: linear-gradient(90deg,#b9562f,#e08b5f);"></div>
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
                title="تحديد كمكتمل"
                aria-label="تحديد ${esc(wr.name)} كمكتمل">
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
                  <button type="button" class="stepper-btn" data-action="step-worship" data-id="${esc(wr.id)}" data-delta="-1" aria-label="إنقاص ${esc(wr.name)}">−</button>
                  <span class="stepper-val">${val}</span>
                  <button type="button" class="stepper-btn" data-action="step-worship" data-id="${esc(wr.id)}" data-delta="1" aria-label="زيادة ${esc(wr.name)}">+</button>
                </div>
              ` : ''}
              <button type="button" class="icon-action-btn" title="تعديل البند" aria-label="تعديل ${esc(wr.name)}" data-action="edit-worship-item" data-id="${esc(wr.id)}">✏️</button>
              <button type="button" class="icon-action-btn" title="حذف البند" aria-label="حذف ${esc(wr.name)}" data-action="delete-worship-item" data-id="${esc(wr.id)}">🗑️</button>
            </div>
          </div>
          ${wr.mode === 'numeric' ? `
            <div class="progress-track">
              <div class="progress-fill" style="width:${pct}%; background: linear-gradient(90deg,#7a7c50,#b5ad76);"></div>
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
          <div class="progress-fill" style="width:${snap.worshipPct}%; background: linear-gradient(90deg,#7a7c50,#b5ad76);"></div>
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
          <div class="progress-fill" style="width:${snap.weeklyWorshipPct}%; background: linear-gradient(90deg,#8a8b58,#b9a26b);"></div>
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
    const priorityFilter = uiState.taskPriorityFilter || 'all';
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

    if (priorityFilter !== 'all') {
      list = list.filter((t) => (t.priority || 'medium') === priorityFilter);
    }

    // Sort: incomplete first, then priority (high -> medium -> low), then date / time
    list = [...list].sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      const prDiff = prioInfo(a.priority).rank - prioInfo(b.priority).rank;
      if (prDiff !== 0) return prDiff;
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
          <div class="progress-fill" style="width:${snap.tasksPct}%; background: linear-gradient(90deg,#9c6432,#d6a368);"></div>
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

      <!-- Filter Chips (Status + Priority) -->
      <section class="glass-card card-pad">
        <div class="chip-row" style="margin-bottom: 10px;">
          <button type="button" class="filter-chip ${taskFilter === 'today' ? 'active' : ''}" data-task-filter="today" aria-pressed="${taskFilter === 'today'}">📅 اليوم (${todayTasks.length})</button>
          <button type="button" class="filter-chip ${taskFilter === 'upcoming' ? 'active' : ''}" data-task-filter="upcoming" aria-pressed="${taskFilter === 'upcoming'}">🗓️ القادمة (${upcomingTasks.length})</button>
          <button type="button" class="filter-chip ${taskFilter === 'pending' ? 'active' : ''}" data-task-filter="pending" aria-pressed="${taskFilter === 'pending'}">⏳ غير المكتملة (${pendingTasks.length})</button>
          <button type="button" class="filter-chip ${taskFilter === 'completed' ? 'active' : ''}" data-task-filter="completed" aria-pressed="${taskFilter === 'completed'}">✔️ المكتملة (${completedTasks.length})</button>
        </div>
        <div class="chip-row" style="margin-bottom: 14px; gap: 6px;" role="group" aria-label="تصفية حسب الأولوية">
          <span class="comp-cat-tag" style="margin-inline-end: 2px;">الأولوية:</span>
          <button type="button" class="filter-chip ${priorityFilter === 'all' ? 'active' : ''}" data-prio-filter="all" aria-pressed="${priorityFilter === 'all'}">الكل</button>
          <button type="button" class="filter-chip ${priorityFilter === 'high' ? 'active' : ''}" data-prio-filter="high" aria-pressed="${priorityFilter === 'high'}">🔴 عالية</button>
          <button type="button" class="filter-chip ${priorityFilter === 'medium' ? 'active' : ''}" data-prio-filter="medium" aria-pressed="${priorityFilter === 'medium'}">🟡 عادية</button>
          <button type="button" class="filter-chip ${priorityFilter === 'low' ? 'active' : ''}" data-prio-filter="low" aria-pressed="${priorityFilter === 'low'}">⚪ منخفضة</button>
        </div>

        <div class="comparison-list">
          ${list.length === 0 ? `
            <div class="empty-state">
              <span class="empty-ico">✅</span>
              لا توجد مهام تطابق هذا التصفية حالياً.<br/>اضغطي على <strong>"＋ مهمة جديدة"</strong> لإضافة مهمة وتفعيل التذكير.
            </div>
          ` : list.map((t) => {
            const rem = t.reminder || {};
            const pr = prioInfo(t.priority);
            const isRolled = !t.completed && t.rolledOverCount > 0 && t.originalDueDate && t.originalDueDate !== t.dueDate;
            const hasActiveSnooze = rem.snoozedUntil && rem.snoozedUntil > Date.now();
            const snoozeTimeStr = hasActiveSnooze
              ? formatTime12(new Date(rem.snoozedUntil).getHours(), new Date(rem.snoozedUntil).getMinutes())
              : '';

            return `
              <div class="glass-card task-card priority-${esc(t.priority || 'medium')} ${t.completed ? 'completed' : ''}">
                <div class="goal-main-row">
                  <div class="goal-left">
                    <button type="button"
                      class="goal-check-btn ${t.completed ? 'checked' : ''}"
                      data-action="toggle-task"
                      data-id="${esc(t.id)}"
                      title="${t.completed ? 'إرجاع لغير مكتملة' : 'تحديد كمكتملة'}"
                      aria-label="${t.completed ? 'إرجاع لغير مكتملة' : 'تحديد كمكتملة'}: ${esc(t.title)}">
                      ${t.completed ? '✓' : ''}
                    </button>
                    <div class="goal-info">
                      <h3 class="goal-title task-title-text">${esc(t.title)}</h3>
                      ${t.notes ? `<div class="goal-meta">${esc(t.notes)}</div>` : ''}
                      <div class="task-meta-badges">
                        <span class="task-prio-badge ${pr.cls}"><span class="prio-dot"></span>${pr.label}</span>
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
                    <button type="button" class="btn btn-glass btn-sm" data-action="duplicate-task" data-id="${esc(t.id)}" title="نسخ المهمة ${esc(t.title)} كمهمة جديدة بتاريخ اليوم">📋 نسخ المهمة</button>
                  </div>
                  <div style="display:flex; gap:6px;">
                    <button type="button" class="icon-action-btn" title="تعديل المهمة" aria-label="تعديل المهمة: ${esc(t.title)}" data-action="edit-task" data-id="${esc(t.id)}">✏️</button>
                    <button type="button" class="icon-action-btn" title="حذف المهمة" aria-label="حذف المهمة: ${esc(t.title)}" data-action="delete-task" data-id="${esc(t.id)}">🗑️</button>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>
    `;
  }

  function renderNotes(uiState) {
    const allNotes = store.getNotes();
    const filterMode = uiState.notesFilter || 'all';
    const selectedCount = allNotes.filter((n) => n.date === uiState.selectedDate).length;

    return `
      <!-- Diary & Notes Intro -->
      <section class="glass-card card-pad note-composer">
        <div class="action-bar">
          <div>
            <span class="comp-cat-tag">📔 مساحتكِ الخاصة للكتابة والخواطر</span>
            <h2 class="hero-headline" style="margin-top: 4px;">اليوميات والملاحظات</h2>
            <p class="hero-desc">اكتبي تفاصيل يومكِ، أفكاركِ، أو لحظات الامتنان — كلها محفوظة لكِ على جهازكِ بخصوصية تامة 🤍</p>
          </div>
          <button type="button" class="btn btn-primary" data-action="add-note">＋ ملاحظة جديدة</button>
        </div>

        <form id="noteComposerForm" class="form-stack" style="margin-top: 14px;">
          <div class="grid-2" style="gap: 10px;">
            <div class="form-group">
              <label class="form-label" for="composerNoteTitle">العنوان (اختياري)</label>
              <input type="text" id="composerNoteTitle" name="title" class="form-input" placeholder="مثال: يوم جميل على البحر / فكرة مشروع" maxlength="120" />
            </div>
            <div class="form-group">
              <label class="form-label" for="composerNoteTag">التصنيف</label>
              <select id="composerNoteTag" name="tag" class="form-select">
                ${NOTE_TAGS.map((tg) => `<option value="${esc(tg)}">${esc(tg)}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="form-group">
            <label class="form-label" for="composerNoteDate">تاريخ اليومية</label>
            <input type="date" id="composerNoteDate" name="date" class="form-input" value="${esc(uiState.selectedDate)}" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="composerNoteText">اكتبي هنا…</label>
            <textarea id="composerNoteText" name="text" class="form-input note-textarea" rows="4" placeholder="أحاسيسكِ، خطواتكِ اليوم، حلم جديد، أو شيء يستحق التذكّر… ✨" required></textarea>
          </div>
          <div class="action-bar">
            <span class="comp-cat-tag">تُحفظ النصوص تلقائيًا في قاعدة بياناتكِ وتدخل في النسخ الاحتياطي</span>
            <button type="submit" class="btn btn-primary">حفظ في اليوميات ✨</button>
          </div>
        </form>
      </section>

      <!-- Notes Filter, Search & List -->
      <section class="glass-card card-pad">
        <div class="action-bar" style="margin-bottom: 12px;">
          <div class="chip-row" role="group" aria-label="تصفية الملاحظات">
            <button type="button" class="filter-chip ${filterMode === 'all' ? 'active' : ''}" data-notes-filter="all" aria-pressed="${filterMode === 'all'}">📚 الكل (${allNotes.length})</button>
            <button type="button" class="filter-chip ${filterMode === 'selected' ? 'active' : ''}" data-notes-filter="selected" aria-pressed="${filterMode === 'selected'}">📅 التاريخ المحدد (${selectedCount})</button>
          </div>
        </div>
        <div class="form-group" style="margin-bottom: 14px;">
          <label class="sr-only" for="notesSearchInput">البحث في الملاحظات واليوميات</label>
          <input type="search" id="notesSearchInput" class="form-input" value="${esc(uiState.notesQuery || '')}" placeholder="🔍 ابحثي في ملاحظاتكِ (بالعنوان أو النص أو التصنيف)…" autocomplete="off" />
        </div>
        <div id="notesListContainer">
          ${renderNotesList(uiState)}
        </div>
      </section>
    `;
  }

  function renderNotesList(uiState) {
    const filterMode = uiState.notesFilter || 'all';
    const query = String(uiState.notesQuery || '').trim().toLowerCase();

    let notes = store.getNotes();
    if (filterMode === 'selected') {
      notes = notes.filter((n) => n.date === uiState.selectedDate);
    }
    if (query) {
      notes = notes.filter((n) =>
        (n.title || '').toLowerCase().includes(query) ||
        (n.text || '').toLowerCase().includes(query) ||
        (n.tag || '').toLowerCase().includes(query)
      );
    }

    if (!notes.length) {
      const isFiltered = filterMode !== 'all' || Boolean(query);
      return `
        <div class="empty-state">
          <span class="empty-ico">📖</span>
          ${isFiltered ? 'لا توجد ملاحظات مطابقة للتصفية أو البحث الحالي.' : 'صفحاتكِ لسه فاضية… ابدئي بأول سطر يعبّر عن يومكِ ✨'}
        </div>
      `;
    }

    return `
      <div class="notes-grid">
        ${notes.map((n) => `
          <article class="glass-card note-card">
            <div class="note-card-head">
              <div style="min-width:0; flex:1;">
                <h3 class="note-title">${esc(n.title || 'خاطرة من يومي')}</h3>
                <div class="note-date-line" style="margin-top: 3px;">
                  ${formatFullArabicDate(n.date)}${n.time ? ` • ${esc(n.time)}` : ''}
                </div>
              </div>
              <span class="note-tag-pill ${noteTagClass(n.tag)}"># ${esc(n.tag || 'يوميات')}</span>
            </div>
            <p class="note-body">${esc(n.text)}</p>
            <div class="note-meta-row">
              <span class="note-date-line">${n.updatedAt && n.updatedAt > (n.createdAt || 0) + 60000 ? 'آخر تعديل: ' + new Date(n.updatedAt).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }) : 'محفوظة على جهازكِ 🔒'}</span>
              <div style="display:flex; gap:6px;">
                <button type="button" class="icon-action-btn" title="تعديل الملاحظة" aria-label="تعديل الملاحظة: ${esc(n.title || 'بدون عنوان')}" data-action="edit-note" data-id="${esc(n.id)}">✏️</button>
                <button type="button" class="icon-action-btn" title="حذف الملاحظة" aria-label="حذف الملاحظة: ${esc(n.title || 'بدون عنوان')}" data-action="delete-note" data-id="${esc(n.id)}">🗑️</button>
              </div>
            </div>
          </article>
        `).join('')}
      </div>
    `;
  }

  function renderModalNoteForm(note, defaultDate) {
    const isEdit = Boolean(note);
    const currentTag = note?.tag || 'يوميات';
    return `
      <form id="modalForm" class="form-stack" data-form-type="note" data-edit-id="${isEdit ? esc(note.id) : ''}">
        <div class="grid-2">
          <div class="form-group">
            <label class="form-label">عنوان الملاحظة (اختياري)</label>
            <input type="text" name="title" aria-label="عنوان الملاحظة" class="form-input" value="${esc(note?.title || '')}" placeholder="مثال: لحظات سعيدة اليوم" maxlength="120" autofocus />
          </div>
          <div class="form-group">
            <label class="form-label">التصنيف</label>
            <select name="tag" aria-label="تصنيف الملاحظة" class="form-select">
              ${NOTE_TAGS.map((tg) => `<option value="${esc(tg)}" ${tg === currentTag ? 'selected' : ''}>${esc(tg)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">تاريخ اليومية</label>
          <input type="date" name="date" aria-label="تاريخ اليومية" class="form-input" value="${esc(note?.date || defaultDate)}" required />
        </div>
        <div class="form-group">
          <label class="form-label">نص الملاحظة / اليومية</label>
          <textarea name="text" aria-label="نص الملاحظة" rows="8" class="form-input note-textarea" placeholder="اكتبي اللي في بالكِ بكل حرية…" required>${esc(note?.text || '')}</textarea>
        </div>
        <button type="submit" class="btn btn-primary">${isEdit ? 'حفظ التعديلات' : 'حفظ الملاحظة ✨'}</button>
      </form>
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
    const themeOptions = AUTO_THEME ? [AUTO_THEME, ...THEMES] : THEMES;
    const bgMeta = global.YawmiyatiBackgrounds ? global.YawmiyatiBackgrounds.getCurrentMeta() : null;
    const overlayStrength = Number(state.settings.bgOverlayStrength) || 62;
    const previewImg = bgMeta ? (bgMeta.localUrl || bgMeta.displayedUrl) : './assets/backgrounds/bg-05.jpg';

    return `
      <!-- Theme Switcher (Warm Glossy Themes + Auto) -->
      <section class="glass-card card-pad">
        <div class="section-header-row" style="margin-bottom: 12px;">
          <h2 class="section-title">🎨 المظهر الزجاجي (فاتح / ليلي / تلقائي)</h2>
          <span class="comp-cat-tag">ألوان دافئة مستوحاة من الشروق والغروب</span>
        </div>

        <div class="theme-grid">
          ${themeOptions.map((t) => `
            <button type="button" class="theme-option ${state.settings.theme === t.id ? 'active' : ''}" data-select-theme="${t.id}" aria-pressed="${state.settings.theme === t.id}">
              <div class="theme-swatch" style="background: ${t.swatch};"></div>
              <div class="theme-name">${esc(t.name)} ${state.settings.theme === t.id ? '✓' : ''}</div>
              <div class="theme-desc">${esc(t.mode)}</div>
            </button>
          `).join('')}
        </div>
      </section>

      <!-- Daily Nature Background Settings -->
      <section class="glass-card card-pad">
        <div class="section-header-row" style="margin-bottom: 12px;">
          <h2 class="section-title">🌄 خلفية اليوم الطبيعية</h2>
          <span class="task-badge reminder">تتغير تلقائيًا كل يوم</span>
        </div>
        <div class="bg-preview-banner" style="background-image: url('${esc(previewImg)}');">
          <span class="bg-preview-caption">صورة اليوم: ${esc(bgMeta?.label || 'طبيعة هادئة')}</span>
        </div>
        <div class="reminder-panel" style="margin-top: 12px;">
          <div class="switch-row">
            <span>عرض صور الطبيعة كخلفية للتطبيق</span>
            <input type="checkbox" id="settingDailyBgEnabled" class="switch-input" aria-label="عرض صور الطبيعة كخلفية للتطبيق" ${state.settings.dailyBgEnabled !== false ? 'checked' : ''} />
          </div>
          <div class="form-group">
            <label class="form-label" for="settingBgOverlay">وضوح الخلفية وشدة الطبقة الشفافة (<span id="bgOverlayValue">${overlayStrength}%</span>)</label>
            <input type="range" id="settingBgOverlay" class="warm-range" min="25" max="92" value="${overlayStrength}" aria-label="شدة الطبقة الشفافة فوق صورة الخلفية" />
            <span class="comp-cat-tag">يمين = طبقة أفتح وأوضح للصورة • يسار = طبقة أهدأ لراحة القراءة</span>
          </div>
          <div class="action-bar">
            <span class="comp-cat-tag">ثابتة طوال اليوم ولا تتغير عند تحديث الصفحة</span>
            <button type="button" class="btn btn-glass btn-sm" data-action="next-bg">🔄 تغيير صورة اليوم الآن</button>
          </div>
        </div>
      </section>

      <!-- Install on iPhone & Android Guide -->
      <section class="glass-card card-pad">
        <div class="section-header-row" style="margin-bottom: 10px;">
          <h2 class="section-title">📲 تحميل التطبيق على الآيفون والأندرويد</h2>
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
          <h2 class="section-title">🔔 إعدادات التذكيرات والأصوات</h2>
          <span class="task-badge">${permLabel}</span>
        </div>

        <div class="reminder-panel" style="margin-bottom: 12px;">
          <div class="switch-row">
            <span>تفعيل إشعارات التذكير للمهام</span>
            <input type="checkbox" id="settingNotifEnabled" class="switch-input" aria-label="تفعيل إشعارات التذكير للمهام" ${state.settings.notificationsEnabled !== false ? 'checked' : ''} data-action="toggle-global-notifs" />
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
                <button type="button" class="btn btn-glass btn-sm" data-action="preview-tone" data-tone="${tone.id}" title="تجربة نغمة ${esc(tone.name)}">🔊 تجربة</button>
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
        <h2 class="section-title" style="margin-bottom: 12px;">⚙️ تفضيلات الحساب</h2>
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
          <h2 class="section-title">💾 قاعدة البيانات والنسخ الاحتياطي</h2>
          <span class="task-badge">المحرك النشط: ${esc(dbEngine)}</span>
        </div>
        <p class="hero-desc" style="margin-bottom: 12px;">
          تُحفظ جميع مهامك وإعداداتك وسجلاتك محلياً بالكامل بدون خادم خارجي، وتظل محفوظة عند إغلاق التطبيق وإعادة تشغيل الهاتف.
        </p>
        <div class="chip-row">
          <button type="button" class="btn btn-glass btn-sm" data-action="export-backup">⬇️ تحميل نسخة احتياطية (JSON)</button>
          <label class="btn btn-glass btn-sm" style="cursor: pointer;">
            ⬆️ استعادة نسخة
            <input type="file" id="importBackupInput" accept="application/json" aria-label="استعادة نسخة احتياطية من ملف" style="display:none;" />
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
              <button type="button" class="emoji-choice ${em === chosenIcon ? 'selected' : ''}" data-pick-emoji="${em}" aria-label="اختيار الأيقونة ${em}" aria-pressed="${em === chosenIcon}">${em}</button>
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
              <button type="button" class="emoji-choice ${em === chosenIcon ? 'selected' : ''}" data-pick-emoji="${em}" aria-label="اختيار الأيقونة ${em}" aria-pressed="${em === chosenIcon}">${em}</button>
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
              <button type="button" class="emoji-choice ${em === chosenIcon ? 'selected' : ''}" data-pick-emoji="${em}" aria-label="اختيار الأيقونة ${em}" aria-pressed="${em === chosenIcon}">${em}</button>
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
    const priority = ['high', 'medium', 'low'].includes(task?.priority) ? task.priority : 'medium';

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

        <div class="form-group">
          <label class="form-label">أولوية المهمة</label>
          <div class="priority-selector-row" role="radiogroup" aria-label="أولوية المهمة">
            <label class="prio-radio-label ${priority === 'high' ? 'checked-high' : ''}">
              <input type="radio" name="priority" value="high" ${priority === 'high' ? 'checked' : ''} /> 🔴 عالية
            </label>
            <label class="prio-radio-label ${priority === 'medium' ? 'checked-medium' : ''}">
              <input type="radio" name="priority" value="medium" ${priority === 'medium' ? 'checked' : ''} /> 🟡 عادية
            </label>
            <label class="prio-radio-label ${priority === 'low' ? 'checked-low' : ''}">
              <input type="radio" name="priority" value="low" ${priority === 'low' ? 'checked' : ''} /> ⚪ منخفضة
            </label>
          </div>
        </div>

        <div class="reminder-panel">
          <div class="switch-row">
            <span>🔔 تفعيل التذكير لهذه المهمة</span>
            <input type="checkbox" name="reminderEnabled" id="taskRemEnabledCheckbox" class="switch-input" aria-label="تفعيل التذكير لهذه المهمة" ${remEnabled ? 'checked' : ''} />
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
              <input type="checkbox" name="remRepeatActive" class="switch-input" aria-label="استمرار التكرار تلقائياً" ${remRepeatActive ? 'checked' : ''} />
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
        <button type="button" class="btn btn-glass" data-action="quick-note">📔 كتابة ملاحظة / يومية جديدة</button>
        <button type="button" class="btn btn-glass" data-action="quick-exp">💳 تسجيل مصروف جديد</button>
        <button type="button" class="btn btn-glass" data-action="quick-sport">🏋️‍♀️ الانتقال لتسجيل الرياضة</button>
        <button type="button" class="btn btn-glass" data-action="quick-worship">🕌 الانتقال لتسجيل العبادات</button>
      </div>
    `;
  }

  global.YawmiyatiUI = {
    renderDashboard,
    renderTasks,
    renderNotes,
    renderNotesList,
    renderExpenses,
    renderSports,
    renderWorship,
    renderSettings,
    renderModalNoteForm,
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
