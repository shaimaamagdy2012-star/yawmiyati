/**
 * analytics.js
 * Computes daily snapshots, streak counts, time-series buckets, and
 * period-over-period comparisons across Daily, Weekly, Monthly, Quarterly, and Yearly views.
 */
(function (global) {
  'use strict';

  const { toDateKey, parseDateKey, addDays, getWeekKey } = global.YawmiyatiStore;

  const ARABIC_MONTHS = [
    'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
    'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
  ];

  const ARABIC_DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

  const PERIOD_META = {
    daily: { id: 'daily', label: 'يومي', currName: 'اليوم', prevName: 'أمس' },
    weekly: { id: 'weekly', label: 'أسبوعي', currName: 'هذا الأسبوع', prevName: 'الأسبوع الماضي' },
    monthly: { id: 'monthly', label: 'شهري', currName: 'هذا الشهر', prevName: 'الشهر الماضي' },
    quarterly: { id: 'quarterly', label: 'ربع سنوي', currName: 'هذا الربع', prevName: 'الربع السابق' },
    yearly: { id: 'yearly', label: 'سنوي', currName: 'هذه السنة', prevName: 'السنة الماضية' }
  };

  function formatShortDate(dateKey) {
    const d = parseDateKey(dateKey);
    return `${d.getDate()} ${ARABIC_MONTHS[d.getMonth()]}`;
  }

  function formatFullArabicDate(dateKey) {
    const d = parseDateKey(dateKey);
    return `${ARABIC_DAYS[d.getDay()]}، ${d.getDate()} ${ARABIC_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  }

  function enumerateDateKeys(startKey, endKey) {
    const keys = [];
    let cur = startKey;
    let guard = 0;
    while (cur <= endKey && guard < 800) {
      keys.push(cur);
      cur = addDays(cur, 1);
      guard++;
    }
    return keys;
  }

  /**
   * Returns fair matched date ranges for current vs previous period.
   */
  function getPeriodRanges(period, anchorDateKey) {
    const anchor = parseDateKey(anchorDateKey);

    if (period === 'daily') {
      const prevKey = addDays(anchorDateKey, -1);
      return {
        currentKeys: [anchorDateKey],
        previousKeys: [prevKey],
        rangeLabel: `${formatShortDate(anchorDateKey)} مقابل ${formatShortDate(prevKey)}`
      };
    }

    if (period === 'weekly') {
      // Rolling 7 days ending on anchor vs 7 days before that
      const currStart = addDays(anchorDateKey, -6);
      const prevEnd = addDays(currStart, -1);
      const prevStart = addDays(prevEnd, -6);
      return {
        currentKeys: enumerateDateKeys(currStart, anchorDateKey),
        previousKeys: enumerateDateKeys(prevStart, prevEnd),
        rangeLabel: `${formatShortDate(currStart)} - ${formatShortDate(anchorDateKey)}`
      };
    }

    if (period === 'monthly') {
      const currStartObj = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
      const currStartKey = toDateKey(currStartObj);
      const dayCount = anchor.getDate();

      const prevMonthEndObj = new Date(anchor.getFullYear(), anchor.getMonth(), 0);
      const prevMonthStartObj = new Date(prevMonthEndObj.getFullYear(), prevMonthEndObj.getMonth(), 1);
      const prevEndDay = Math.min(dayCount, prevMonthEndObj.getDate());
      const prevEndObj = new Date(prevMonthStartObj.getFullYear(), prevMonthStartObj.getMonth(), prevEndDay);

      return {
        currentKeys: enumerateDateKeys(currStartKey, anchorDateKey),
        previousKeys: enumerateDateKeys(toDateKey(prevMonthStartObj), toDateKey(prevEndObj)),
        rangeLabel: `${ARABIC_MONTHS[anchor.getMonth()]} (1-${dayCount}) مقابل ${ARABIC_MONTHS[prevMonthStartObj.getMonth()]}`
      };
    }

    if (period === 'quarterly') {
      const qIdx = Math.floor(anchor.getMonth() / 3);
      const currQStart = new Date(anchor.getFullYear(), qIdx * 3, 1);
      const currStartKey = toDateKey(currQStart);
      const currKeys = enumerateDateKeys(currStartKey, anchorDateKey);

      const prevQYear = qIdx === 0 ? anchor.getFullYear() - 1 : anchor.getFullYear();
      const prevQIdx = qIdx === 0 ? 3 : qIdx - 1;
      const prevQStart = new Date(prevQYear, prevQIdx * 3, 1);
      const prevQStartKey = toDateKey(prevQStart);
      const prevQEndKey = addDays(prevQStartKey, currKeys.length - 1);

      return {
        currentKeys: currKeys,
        previousKeys: enumerateDateKeys(prevQStartKey, prevQEndKey),
        rangeLabel: `الربع ${qIdx + 1} (${anchor.getFullYear()}) مقابل الربع ${prevQIdx + 1} (${prevQYear})`
      };
    }

    // Yearly
    const currYStart = new Date(anchor.getFullYear(), 0, 1);
    const currYKeys = enumerateDateKeys(toDateKey(currYStart), anchorDateKey);
    const prevYStart = new Date(anchor.getFullYear() - 1, 0, 1);
    const prevYStartKey = toDateKey(prevYStart);
    const prevYEndKey = addDays(prevYStartKey, currYKeys.length - 1);

    return {
      currentKeys: currYKeys,
      previousKeys: enumerateDateKeys(prevYStartKey, prevYEndKey),
      rangeLabel: `سنة ${anchor.getFullYear()} مقابل سنة ${anchor.getFullYear() - 1}`
    };
  }

  function getDailySnapshot(state, dateKey) {
    // 1. Worship (daily items & weekly items for the containing week)
    const dailyWorshipItems = state.worshipItems.filter((w) => w.frequency !== 'weekly');
    const weeklyWorshipItems = state.worshipItems.filter((w) => w.frequency === 'weekly');

    const worshipTotal = dailyWorshipItems.length;
    let worshipScoreSum = 0;
    let worshipDoneCount = 0;
    const dayWorship = state.worshipLogs[dateKey] || {};

    dailyWorshipItems.forEach((item) => {
      const log = dayWorship[item.id];
      if (!log) return;
      if (item.mode === 'boolean') {
        if (log.done || log.value >= 1) {
          worshipScoreSum += 1;
          worshipDoneCount += 1;
        }
      } else {
        const ratio = Math.min(1, (Number(log.value) || 0) / Math.max(1, item.target));
        worshipScoreSum += ratio;
        if (log.done || log.value >= item.target) worshipDoneCount += 1;
      }
    });
    const worshipPct = worshipTotal ? Math.round((worshipScoreSum / worshipTotal) * 100) : 0;

    // Weekly worship progress for the week containing dateKey
    const weekKey = getWeekKey(dateKey);
    const weekWorship = (state.weeklyWorshipLogs && state.weeklyWorshipLogs[weekKey]) || {};
    const weeklyWorshipTotal = weeklyWorshipItems.length;
    let weeklyWorshipDoneCount = 0;
    let weeklyWorshipScoreSum = 0;

    weeklyWorshipItems.forEach((item) => {
      const log = weekWorship[item.id];
      if (!log) return;
      if (item.mode === 'boolean') {
        if (log.done || log.value >= 1) {
          weeklyWorshipScoreSum += 1;
          weeklyWorshipDoneCount += 1;
        }
      } else {
        const ratio = Math.min(1, (Number(log.value) || 0) / Math.max(1, item.target));
        weeklyWorshipScoreSum += ratio;
        if (log.done || log.value >= item.target) weeklyWorshipDoneCount += 1;
      }
    });
    const weeklyWorshipPct = weeklyWorshipTotal ? Math.round((weeklyWorshipScoreSum / weeklyWorshipTotal) * 100) : 0;

    // 2. Sports
    const sportItems = state.sportsItems;
    const daySports = state.sportLogs[dateKey] || {};
    let sportMinutes = 0;
    let sportDoneCount = 0;
    let sportBestRatio = 0;

    sportItems.forEach((item) => {
      const log = daySports[item.id];
      if (!log) return;
      const val = Number(log.value) || 0;
      sportMinutes += val;
      const ratio = Math.min(1, val / Math.max(1, item.target));
      if (ratio > sportBestRatio) sportBestRatio = ratio;
      if (log.done || val >= item.target) sportDoneCount += 1;
    });
    // Completing at least 1 sport goal or total 30+ mins counts strongly toward daily sport target
    const sportPct = sportItems.length
      ? Math.round(Math.min(1, Math.max(sportBestRatio, sportDoneCount > 0 ? 1 : 0)) * 100)
      : 0;

    // 3. Expenses
    const dayExpenses = state.expenseEntries.filter((e) => e.date === dateKey);
    const expenseTotal = dayExpenses.reduce((acc, e) => acc + (Number(e.amount) || 0), 0);
    const budget = Math.max(1, Number(state.settings.dailyExpenseBudget) || 450);
    let expenseDisciplinePct = 100;
    if (expenseTotal > budget) {
      const overRatio = (expenseTotal - budget) / budget;
      expenseDisciplinePct = Math.max(15, Math.round(100 - overRatio * 75));
    }

    const overallPct = Math.round(worshipPct * 0.45 + sportPct * 0.3 + expenseDisciplinePct * 0.25);

    // 4. Tasks summary for dateKey & overall
    const allTasks = Array.isArray(state.tasks) ? state.tasks : [];
    const dayTasks = allTasks.filter((t) => t.dueDate === dateKey);
    const tasksDoneCount = dayTasks.filter((t) => t.completed).length;
    const tasksTotalCount = dayTasks.length;
    const tasksPct = tasksTotalCount ? Math.round((tasksDoneCount / tasksTotalCount) * 100) : 0;
    const tasksPendingTotal = allTasks.filter((t) => !t.completed).length;
    const tasksUpcomingCount = allTasks.filter((t) => !t.completed && t.dueDate > dateKey).length;

    return {
      dateKey,
      worshipPct,
      worshipDoneCount,
      worshipTotal,
      weeklyWorshipPct,
      weeklyWorshipDoneCount,
      weeklyWorshipTotal,
      weekKey,
      sportPct,
      sportMinutes,
      sportDoneCount,
      sportTotal: sportItems.length,
      expenseTotal,
      expenseCount: dayExpenses.length,
      budget,
      expenseDisciplinePct,
      tasksDoneCount,
      tasksTotalCount,
      tasksPct,
      tasksPendingTotal,
      tasksUpcomingCount,
      overallPct
    };
  }

  function computeStreak(state, todayKey) {
    let streak = 0;
    for (let i = 0; i < 365; i++) {
      const key = addDays(todayKey, -i);
      const snap = getDailySnapshot(state, key);
      if (snap.overallPct >= 55) {
        streak++;
      } else if (i === 0) {
        // Don't break streak if today is still in progress
        continue;
      } else {
        break;
      }
    }
    return streak;
  }

  function calcDelta(curr, prev) {
    if (prev === 0 && curr === 0) return { pct: 0, dir: 'neutral' };
    if (prev === 0) return { pct: 100, dir: 'up' };
    const pct = Math.round(((curr - prev) / prev) * 100);
    if (pct > 0) return { pct, dir: 'up' };
    if (pct < 0) return { pct, dir: 'down' };
    return { pct: 0, dir: 'neutral' };
  }

  function aggregateKeys(state, dateKeys) {
    const keySet = new Set(dateKeys);

    // Expenses by category
    const expByCat = {};
    state.expenseCategories.forEach((c) => (expByCat[c.id] = 0));
    let expTotal = 0;

    state.expenseEntries.forEach((e) => {
      if (!keySet.has(e.date)) return;
      const amt = Number(e.amount) || 0;
      expTotal += amt;
      expByCat[e.categoryId] = (expByCat[e.categoryId] || 0) + amt;
    });

    // Sports by item
    const sportByItem = {};
    state.sportsItems.forEach((s) => (sportByItem[s.id] = { totalVal: 0, sessions: 0 }));
    let sportTotalVal = 0;
    let sportActiveDays = 0;

    // Worship by item (daily items scored per day; weekly items scored per overlapping week)
    const dailyWorshipItems = state.worshipItems.filter((w) => w.frequency !== 'weekly');
    const weeklyWorshipItems = state.worshipItems.filter((w) => w.frequency === 'weekly');

    const worshipByItem = {};
    state.worshipItems.forEach((w) => (worshipByItem[w.id] = { totalVal: 0, doneDays: 0 }));
    let worshipScoreSum = 0;

    dateKeys.forEach((dk) => {
      const sDay = state.sportLogs[dk] || {};
      let hadSport = false;
      state.sportsItems.forEach((s) => {
        const log = sDay[s.id];
        if (log && (log.value > 0 || log.done)) {
          const val = Number(log.value) || (log.done ? s.target : 0);
          sportByItem[s.id].totalVal += val;
          sportByItem[s.id].sessions += 1;
          sportTotalVal += val;
          hadSport = true;
        }
      });
      if (hadSport) sportActiveDays++;

      const wDay = state.worshipLogs[dk] || {};
      let dayRatioSum = 0;
      dailyWorshipItems.forEach((w) => {
        const log = wDay[w.id];
        if (log) {
          const val = Number(log.value) || 0;
          worshipByItem[w.id].totalVal += val;
          if (log.done || val >= w.target) {
            worshipByItem[w.id].doneDays += 1;
          }
          if (w.mode === 'boolean') {
            dayRatioSum += log.done || val >= 1 ? 1 : 0;
          } else {
            dayRatioSum += Math.min(1, val / Math.max(1, w.target));
          }
        }
      });
      if (dailyWorshipItems.length > 0) {
        worshipScoreSum += (dayRatioSum / dailyWorshipItems.length) * 100;
      }
    });

    // Aggregate weekly worship items across unique weeks covered by dateKeys
    const weekSet = new Set(dateKeys.map((dk) => getWeekKey(dk)));
    weekSet.forEach((wk) => {
      const wWeek = (state.weeklyWorshipLogs && state.weeklyWorshipLogs[wk]) || {};
      weeklyWorshipItems.forEach((w) => {
        const log = wWeek[w.id];
        if (log) {
          const val = Number(log.value) || 0;
          worshipByItem[w.id].totalVal += val;
          if (log.done || val >= w.target) {
            worshipByItem[w.id].doneDays += 1;
          }
        }
      });
    });

    const worshipAvgPct = dateKeys.length ? Math.round(worshipScoreSum / dateKeys.length) : 0;

    return {
      days: dateKeys.length,
      expTotal,
      expByCat,
      sportTotalVal,
      sportActiveDays,
      sportByItem,
      worshipAvgPct,
      worshipByItem
    };
  }

  function buildTimeSeries(state, period, anchorDateKey) {
    const labels = [];
    const worshipSeries = [];
    const sportSeries = [];
    const expenseSeries = [];

    if (period === 'daily' || period === 'weekly') {
      // Last 7 days ending on anchorDateKey
      for (let i = 6; i >= 0; i--) {
        const dk = addDays(anchorDateKey, -i);
        const d = parseDateKey(dk);
        labels.push(ARABIC_DAYS[d.getDay()].replace('ال', ''));
        const snap = getDailySnapshot(state, dk);
        worshipSeries.push(snap.worshipPct);
        sportSeries.push(snap.sportMinutes);
        expenseSeries.push(snap.expenseTotal);
      }
    } else if (period === 'monthly') {
      // 4 weekly buckets in the last 28 days ending anchorDateKey
      for (let w = 3; w >= 0; w--) {
        const end = addDays(anchorDateKey, -w * 7);
        const start = addDays(end, -6);
        const keys = enumerateDateKeys(start, end);
        const agg = aggregateKeys(state, keys);
        labels.push(`أسبوع ${4 - w}`);
        worshipSeries.push(agg.worshipAvgPct);
        sportSeries.push(agg.sportTotalVal);
        expenseSeries.push(Math.round(agg.expTotal));
      }
    } else if (period === 'quarterly') {
      const anchor = parseDateKey(anchorDateKey);
      const qIdx = Math.floor(anchor.getMonth() / 3);
      for (let m = 0; m < 3; m++) {
        const monthIdx = qIdx * 3 + m;
        const mStart = new Date(anchor.getFullYear(), monthIdx, 1);
        const mEnd = new Date(anchor.getFullYear(), monthIdx + 1, 0);
        const endKey = toDateKey(mEnd) > anchorDateKey ? anchorDateKey : toDateKey(mEnd);
        const startKey = toDateKey(mStart);
        labels.push(ARABIC_MONTHS[monthIdx]);
        if (startKey > anchorDateKey) {
          worshipSeries.push(0);
          sportSeries.push(0);
          expenseSeries.push(0);
        } else {
          const agg = aggregateKeys(state, enumerateDateKeys(startKey, endKey));
          worshipSeries.push(agg.worshipAvgPct);
          sportSeries.push(agg.sportTotalVal);
          expenseSeries.push(Math.round(agg.expTotal));
        }
      }
    } else {
      // Yearly: 12 months of anchor year
      const year = parseDateKey(anchorDateKey).getFullYear();
      for (let m = 0; m < 12; m++) {
        const mStart = new Date(year, m, 1);
        const mEnd = new Date(year, m + 1, 0);
        const startKey = toDateKey(mStart);
        const endKey = toDateKey(mEnd) > anchorDateKey ? anchorDateKey : toDateKey(mEnd);
        labels.push(ARABIC_MONTHS[m].slice(0, 5));
        if (startKey > anchorDateKey) {
          worshipSeries.push(0);
          sportSeries.push(0);
          expenseSeries.push(0);
        } else {
          const agg = aggregateKeys(state, enumerateDateKeys(startKey, endKey));
          worshipSeries.push(agg.worshipAvgPct);
          sportSeries.push(agg.sportTotalVal);
          expenseSeries.push(Math.round(agg.expTotal));
        }
      }
    }

    return { labels, worshipSeries, sportSeries, expenseSeries };
  }

  /**
   * Computes complete period-over-period comparisons for every item across all 3 pillars.
   */
  function computePeriodComparison(state, period, anchorDateKey) {
    const meta = PERIOD_META[period] || PERIOD_META.weekly;
    const ranges = getPeriodRanges(period, anchorDateKey);
    const curr = aggregateKeys(state, ranges.currentKeys);
    const prev = aggregateKeys(state, ranges.previousKeys);
    const currency = state.settings.currency || 'ج.م';

    const items = [];

    // 1. Expense Categories
    state.expenseCategories.forEach((cat) => {
      const cVal = Math.round(curr.expByCat[cat.id] || 0);
      const pVal = Math.round(prev.expByCat[cat.id] || 0);
      const delta = calcDelta(cVal, pVal);
      // For expenses, lower spending is positive (except charity)
      const isCharity = cat.id === 'exp_charity' || cat.name.includes('صدقة');
      let sentiment = 'neutral';
      if (delta.dir !== 'neutral') {
        sentiment = isCharity
          ? (delta.dir === 'up' ? 'good' : 'bad')
          : (delta.dir === 'down' ? 'good' : 'bad');
      }
      items.push({
        id: cat.id,
        section: 'expenses',
        sectionLabel: 'المصاريف',
        name: cat.name,
        icon: cat.icon,
        unit: currency,
        currentVal: cVal,
        previousVal: pVal,
        deltaPct: delta.pct,
        deltaDir: delta.dir,
        sentiment
      });
    });

    // 2. Sports Items
    state.sportsItems.forEach((sp) => {
      const cObj = curr.sportByItem[sp.id] || { totalVal: 0, sessions: 0 };
      const pObj = prev.sportByItem[sp.id] || { totalVal: 0, sessions: 0 };
      const cVal = Math.round(cObj.totalVal);
      const pVal = Math.round(pObj.totalVal);
      const delta = calcDelta(cVal, pVal);
      items.push({
        id: sp.id,
        section: 'sports',
        sectionLabel: 'الرياضة',
        name: sp.name,
        icon: sp.icon,
        unit: sp.unit,
        extraCurr: `${cObj.sessions} حصة`,
        extraPrev: `${pObj.sessions} حصة`,
        currentVal: cVal,
        previousVal: pVal,
        deltaPct: delta.pct,
        deltaDir: delta.dir,
        sentiment: delta.dir === 'up' ? 'good' : (delta.dir === 'down' ? 'bad' : 'neutral')
      });
    });

    // 3. Worship Items (daily & weekly)
    state.worshipItems.forEach((wr) => {
      const isWeekly = wr.frequency === 'weekly';
      const cObj = curr.worshipByItem[wr.id] || { totalVal: 0, doneDays: 0 };
      const pObj = prev.worshipByItem[wr.id] || { totalVal: 0, doneDays: 0 };
      const cVal = wr.mode === 'boolean' ? cObj.doneDays : Math.round(cObj.totalVal);
      const pVal = wr.mode === 'boolean' ? pObj.doneDays : Math.round(pObj.totalVal);
      const delta = calcDelta(cVal, pVal);
      items.push({
        id: wr.id,
        section: 'worship',
        sectionLabel: isWeekly ? 'العبادات • ورد أسبوعي' : 'العبادات • ورد يومي',
        name: wr.name,
        icon: wr.icon,
        unit: wr.mode === 'boolean' ? (isWeekly ? 'أسبوع' : 'يوم') : wr.unit,
        currentVal: cVal,
        previousVal: pVal,
        deltaPct: delta.pct,
        deltaDir: delta.dir,
        sentiment: delta.dir === 'up' ? 'good' : (delta.dir === 'down' ? 'bad' : 'neutral')
      });
    });

    const summary = {
      expenses: {
        curr: Math.round(curr.expTotal),
        prev: Math.round(prev.expTotal),
        delta: calcDelta(curr.expTotal, prev.expTotal)
      },
      sports: {
        curr: Math.round(curr.sportTotalVal),
        prev: Math.round(prev.sportTotalVal),
        activeDaysCurr: curr.sportActiveDays,
        activeDaysPrev: prev.sportActiveDays,
        delta: calcDelta(curr.sportTotalVal, prev.sportTotalVal)
      },
      worship: {
        curr: curr.worshipAvgPct,
        prev: prev.worshipAvgPct,
        delta: calcDelta(curr.worshipAvgPct, prev.worshipAvgPct)
      }
    };

    const series = buildTimeSeries(state, period, anchorDateKey);

    return {
      meta,
      rangeLabel: ranges.rangeLabel,
      daysCount: curr.days,
      summary,
      items,
      series
    };
  }

  global.YawmiyatiAnalytics = {
    PERIOD_META,
    ARABIC_MONTHS,
    formatShortDate,
    formatFullArabicDate,
    getDailySnapshot,
    computeStreak,
    computePeriodComparison
  };
})(window);
