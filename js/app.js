/**
 * app.js
 * Main application controller for Yawmiyati (يوميّاتي).
 */
(function () {
  'use strict';

  const { THEMES, AUTO_THEME, toDateKey, addDays, store } = window.YawmiyatiStore;
  const { formatFullArabicDate } = window.YawmiyatiAnalytics;
  const Notifs = window.YawmiyatiNotifications;
  const UI = window.YawmiyatiUI;
  const Backgrounds = window.YawmiyatiBackgrounds || null;

  const TAB_ORDER = ['dashboard', 'tasks', 'notes', 'expenses', 'sports', 'worship', 'settings'];
  const themeMedia = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  let lastFocusedEl = null;

  const todayKey = toDateKey(new Date());
  const initialHashTab = (window.location.hash || '').replace('#', '');

  const uiState = {
    todayKey,
    selectedDate: todayKey,
    activeTab: TAB_ORDER.includes(initialHashTab) ? initialHashTab : 'dashboard',
    activePeriod: 'weekly',
    compFilter: 'all',
    trendMetric: 'worship',
    taskFilter: 'today',
    taskPriorityFilter: 'all',
    notesFilter: 'all',
    notesQuery: '',
    notifPermission: 'default',
    deferredInstallPrompt: null,
    canInstallPrompt: false
  };

  // DOM References
  const mainContent = document.getElementById('mainContent');
  const dateStrip = document.getElementById('dateStrip');
  const selectedDateBadge = document.getElementById('selectedDateBadge');
  const selectedDateText = document.getElementById('selectedDateText');
  const nativeDateInput = document.getElementById('nativeDateInput');
  const btnJumpToday = document.getElementById('btnJumpToday');
  const btnInstallHeader = document.getElementById('btnInstallHeader');
  const themeCycleIcon = document.getElementById('themeCycleIcon');
  const themeCycleLabel = document.getElementById('themeCycleLabel');
  const metaThemeColor = document.getElementById('metaThemeColor');

  const bottomNav = document.getElementById('bottomNav');
  const modalBackdrop = document.getElementById('modalBackdrop');
  const modalTitle = document.getElementById('modalTitle');
  const modalBody = document.getElementById('modalBody');
  const modalCloseBtn = document.getElementById('modalCloseBtn');
  const toastContainer = document.getElementById('toastContainer');

  function showToast(msg) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    toastContainer.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 2400);
  }

  function resolveEffectiveThemeId(themeId) {
    if (themeId === 'auto') {
      return themeMedia && themeMedia.matches ? 'dark-aurora' : 'light-frosted';
    }
    return THEMES.some((t) => t.id === themeId) ? themeId : THEMES[0].id;
  }

  function applyTheme(themeId) {
    const pref = themeId || 'light-frosted';
    const effectiveId = resolveEffectiveThemeId(pref);
    const theme = THEMES.find((t) => t.id === effectiveId) || THEMES[0];
    document.documentElement.setAttribute('data-theme', theme.id);
    document.documentElement.setAttribute('data-theme-pref', pref);
    if (metaThemeColor) metaThemeColor.setAttribute('content', theme.metaColor);

    const isDark = theme.id.startsWith('dark');
    let currentLabel = theme.name;
    if (pref === 'auto') {
      currentLabel = AUTO_THEME ? AUTO_THEME.name : 'تلقائي';
      if (themeCycleIcon) themeCycleIcon.textContent = '🌗';
    } else if (themeCycleIcon) {
      themeCycleIcon.textContent = isDark ? '🌙' : '☀️';
    }
    if (themeCycleLabel) themeCycleLabel.textContent = currentLabel;
    const themeBtn = document.getElementById('btnThemeCycle');
    if (themeBtn) {
      themeBtn.setAttribute('aria-label', currentLabel + ' — تغيير المظهر بين فاتح وليلي وتلقائي');
      themeBtn.setAttribute('title', currentLabel + ' — اضغطي للتبديل');
    }
  }

  function applyBackgroundSettings() {
    if (!Backgrounds) return;
    const s = store.getState().settings || {};
    Backgrounds.applyVisibility();
    Backgrounds.setOverlayStrength(s.bgOverlayStrength !== undefined ? s.bgOverlayStrength : 62);
  }

  function openModal(title, htmlContent) {
    if (!modalBackdrop.classList.contains('open')) {
      lastFocusedEl = document.activeElement;
    }
    modalTitle.textContent = title;
    modalBody.innerHTML = htmlContent;
    modalBackdrop.classList.add('open');
    modalBackdrop.setAttribute('aria-hidden', 'false');
    document.body.classList.add('modal-open');

    requestAnimationFrame(() => {
      if (!modalBackdrop.classList.contains('open')) return;
      const focusTarget = modalBody.querySelector(
        '[autofocus], input:not([type="hidden"]):not([type="radio"]):not([type="checkbox"]), textarea, select, button'
      );
      if (focusTarget) {
        try { focusTarget.focus({ preventScroll: true }); } catch (e) { focusTarget.focus(); }
      }
    });
  }

  function closeModal() {
    if (!modalBackdrop.classList.contains('open')) return;
    modalBackdrop.classList.remove('open');
    modalBackdrop.setAttribute('aria-hidden', 'true');
    modalBody.innerHTML = '';
    document.body.classList.remove('modal-open');
    if (lastFocusedEl && document.contains(lastFocusedEl)) {
      try { lastFocusedEl.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }
    lastFocusedEl = null;
  }

  function updateDateStrip() {
    const isSettings = uiState.activeTab === 'settings';
    dateStrip.style.display = isSettings ? 'none' : 'flex';
    nativeDateInput.value = uiState.selectedDate;
    selectedDateText.textContent = formatFullArabicDate(uiState.selectedDate);

    const yesterday = addDays(uiState.todayKey, -1);
    if (uiState.selectedDate === uiState.todayKey) {
      selectedDateBadge.textContent = 'اليوم';
      btnJumpToday.style.display = 'none';
    } else if (uiState.selectedDate === yesterday) {
      selectedDateBadge.textContent = 'أمس';
      btnJumpToday.style.display = 'inline-block';
    } else {
      selectedDateBadge.textContent = 'تاريخ مخصص';
      btnJumpToday.style.display = 'inline-block';
    }
  }

  function render() {
    const state = store.getState();
    applyTheme(state.settings.theme);
    updateDateStrip();

    // Update active nav item + floating glider position
    document.querySelectorAll('.nav-item').forEach((btn) => {
      const isActive = btn.dataset.tab === uiState.activeTab;
      btn.classList.toggle('active', isActive);
      if (isActive) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
    if (bottomNav) {
      const navIdx = Math.max(0, TAB_ORDER.indexOf(uiState.activeTab));
      bottomNav.style.setProperty('--active-nav-index', String(navIdx));
    }

    if (uiState.activeTab === 'dashboard') {
      mainContent.innerHTML = UI.renderDashboard(uiState);
    } else if (uiState.activeTab === 'tasks') {
      mainContent.innerHTML = UI.renderTasks(uiState);
    } else if (uiState.activeTab === 'notes') {
      mainContent.innerHTML = UI.renderNotes(uiState);
    } else if (uiState.activeTab === 'expenses') {
      mainContent.innerHTML = UI.renderExpenses(uiState);
    } else if (uiState.activeTab === 'sports') {
      mainContent.innerHTML = UI.renderSports(uiState);
    } else if (uiState.activeTab === 'worship') {
      mainContent.innerHTML = UI.renderWorship(uiState);
    } else if (uiState.activeTab === 'settings') {
      mainContent.innerHTML = UI.renderSettings(uiState);
    }
  }

  function setTab(tab, opts = {}) {
    if (!TAB_ORDER.includes(tab)) return;
    uiState.activeTab = tab;
    if (!opts.skipHash && window.history && window.history.replaceState) {
      try {
        const url = tab === 'dashboard' ? window.location.pathname + window.location.search : '#' + tab;
        window.history.replaceState(null, '', url);
      } catch (e) { /* ignore */ }
    }
    render();
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  }

  window.addEventListener('hashchange', () => {
    const h = (window.location.hash || '').replace('#', '');
    if (TAB_ORDER.includes(h) && h !== uiState.activeTab) setTab(h, { skipHash: true });
  });

  // Subscribe to store updates
  store.subscribe(() => {
    render();
  });

  // Live background caption sync without re-rendering (never steals input focus)
  if (Backgrounds) {
    Backgrounds.subscribe((meta) => {
      if (!meta) return;
      const labelText = meta.label || 'طبيعة هادئة';
      document.querySelectorAll('.photo-caption-label').forEach((el) => {
        el.textContent = '🖼️ خلفية اليوم: ' + labelText;
      });
      const previewCap = document.querySelector('.bg-preview-caption');
      if (previewCap) previewCap.textContent = 'صورة اليوم: ' + labelText;
      const previewBanner = document.querySelector('.bg-preview-banner');
      if (previewBanner && meta.localUrl) previewBanner.style.backgroundImage = `url("${meta.localUrl}")`;
    });
  }

  // Auto theme: follow system scheme changes when 'auto' is selected
  if (themeMedia) {
    const onSchemeChange = () => {
      if (store.getState().settings.theme === 'auto') applyTheme('auto');
    };
    if (themeMedia.addEventListener) themeMedia.addEventListener('change', onSchemeChange);
    else if (themeMedia.addListener) themeMedia.addListener(onSchemeChange);
  }

  // Bottom Navigation
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => setTab(btn.dataset.tab));
  });

  // Header Controls (smart cycle: light -> dark -> auto)
  document.getElementById('btnThemeCycle').addEventListener('click', () => {
    const curr = store.getState().settings.theme;
    const cycleOrder = ['light-frosted', 'dark-aurora', 'auto'];
    const idx = cycleOrder.indexOf(curr);
    const nextId = cycleOrder[(idx + 1) % cycleOrder.length];
    store.setTheme(nextId);
    const info = nextId === 'auto' ? AUTO_THEME : THEMES.find((t) => t.id === nextId);
    showToast(`تم التبديل إلى مود: ${info ? info.name : nextId} ✨`);
  });

  document.getElementById('btnQuickAdd').addEventListener('click', () => {
    if (uiState.activeTab === 'tasks') {
      openModal('إضافة مهمة جديدة', UI.renderModalTaskForm(null, uiState.selectedDate, false));
    } else if (uiState.activeTab === 'notes') {
      openModal('ملاحظة / يومية جديدة', UI.renderModalNoteForm(null, uiState.selectedDate));
    } else if (uiState.activeTab === 'expenses') {
      openModal('تسجيل مصروف جديد', UI.renderModalExpenseForm(null, null, uiState.selectedDate));
    } else if (uiState.activeTab === 'sports') {
      openModal('إضافة نشاط رياضي جديد', UI.renderModalSportItemForm(null));
    } else if (uiState.activeTab === 'worship') {
      openModal('إضافة عبادة / ورد جديد', UI.renderModalWorshipItemForm(null));
    } else {
      openModal('تسجيل سريع', UI.renderQuickAddChooser());
    }
  });

  // Date Controls
  document.getElementById('btnPrevDay').addEventListener('click', () => {
    uiState.selectedDate = addDays(uiState.selectedDate, -1);
    render();
  });

  document.getElementById('btnNextDay').addEventListener('click', () => {
    uiState.selectedDate = addDays(uiState.selectedDate, 1);
    render();
  });

  btnJumpToday.addEventListener('click', () => {
    uiState.selectedDate = uiState.todayKey;
    render();
  });

  nativeDateInput.addEventListener('change', (e) => {
    if (e.target.value) {
      uiState.selectedDate = e.target.value;
      render();
    }
  });

  // Modal Close
  modalCloseBtn.addEventListener('click', closeModal);
  modalBackdrop.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) closeModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modalBackdrop.classList.contains('open')) {
      e.preventDefault();
      closeModal();
    }
  });

  // Event Delegation inside Main Content & Modal
  document.addEventListener('click', (e) => {
    const target = e.target.closest('button, [data-jump-tab]');
    if (!target) return;

    // Jump to tab from dashboard pillar cards
    if (target.dataset.jumpTab) {
      setTab(target.dataset.jumpTab);
      return;
    }

    // Period switcher
    if (target.dataset.period) {
      uiState.activePeriod = target.dataset.period;
      render();
      return;
    }

    // Comparison filter
    if (target.dataset.compFilter) {
      uiState.compFilter = target.dataset.compFilter;
      render();
      return;
    }

    // Trend chart metric
    if (target.dataset.trendMetric) {
      uiState.trendMetric = target.dataset.trendMetric;
      render();
      return;
    }

    // Task filter tabs
    if (target.dataset.taskFilter) {
      uiState.taskFilter = target.dataset.taskFilter;
      render();
      return;
    }

    // Priority filter chips
    if (target.dataset.prioFilter) {
      uiState.taskPriorityFilter = target.dataset.prioFilter;
      render();
      return;
    }

    // Notes filter chips
    if (target.dataset.notesFilter) {
      uiState.notesFilter = target.dataset.notesFilter;
      render();
      return;
    }

    // Theme selection card
    if (target.dataset.selectTheme) {
      const selected = target.dataset.selectTheme;
      store.setTheme(selected);
      const t = selected === 'auto' ? AUTO_THEME : THEMES.find((x) => x.id === selected);
      showToast(`تم تفعيل مود ${t ? t.name : ''} ✨`);
      return;
    }

    // Emoji picker inside modal
    if (target.dataset.pickEmoji) {
      const emoji = target.dataset.pickEmoji;
      const input = document.getElementById('modalIconInput');
      if (input) input.value = emoji;
      document.querySelectorAll('.emoji-choice').forEach((btn) => {
        const isSel = btn.dataset.pickEmoji === emoji;
        btn.classList.toggle('selected', isSel);
        btn.setAttribute('aria-pressed', String(isSel));
      });
      return;
    }

    const action = target.dataset.action;
    if (!action) return;

    const state = store.getState();
    const id = target.dataset.id;

    switch (action) {
      case 'quick-task':
        openModal('إضافة مهمة جديدة', UI.renderModalTaskForm(null, uiState.selectedDate, false));
        break;
      case 'quick-note':
      case 'add-note':
        openModal('ملاحظة / يومية جديدة', UI.renderModalNoteForm(null, uiState.selectedDate));
        break;
      case 'edit-note': {
        const note = store.getNoteById(id);
        if (note) openModal('تعديل الملاحظة', UI.renderModalNoteForm(note, note.date));
        break;
      }
      case 'delete-note':
        if (confirm('هل تريدين حذف هذه الملاحظة من يومياتكِ؟')) {
          store.deleteNote(id);
          showToast('تم حذف الملاحظة');
        }
        break;
      case 'next-bg':
        if (Backgrounds) {
          Backgrounds.cycleTodayBackground();
          if (uiState.activeTab === 'dashboard' || uiState.activeTab === 'settings') render();
          showToast('تم تغيير صورة خلفية اليوم ✨');
        }
        break;
      case 'go-upcoming-tasks':
        uiState.taskFilter = 'upcoming';
        setTab('tasks');
        break;
      case 'quick-exp':
        openModal('تسجيل مصروف جديد', UI.renderModalExpenseForm(null, null, uiState.selectedDate));
        break;
      case 'quick-sport':
        closeModal();
        setTab('sports');
        break;
      case 'quick-worship':
        closeModal();
        setTab('worship');
        break;

      // Tasks & Reminders Actions
      case 'add-task':
        openModal('إضافة مهمة جديدة', UI.renderModalTaskForm(null, uiState.selectedDate, false));
        break;
      case 'edit-task': {
        const task = store.getTaskById(id);
        if (task) openModal('تعديل المهمة', UI.renderModalTaskForm(task, uiState.selectedDate, false));
        break;
      }
      case 'duplicate-task': {
        const task = store.getTaskById(id);
        if (task) {
          const dupDraft = {
            ...task,
            dueDate: uiState.todayKey,
            reminder: {
              ...task.reminder,
              date: uiState.todayKey,
              startDate: uiState.todayKey,
              snoozedUntil: null
            }
          };
          openModal('تكرار المهمة', UI.renderModalTaskForm(dupDraft, uiState.todayKey, true));
        }
        break;
      }
      case 'delete-task':
        if (confirm('هل تريدين حذف هذه المهمة وتذكيرها؟')) {
          store.deleteTask(id);
          if (Notifs) Notifs.syncAllReminders();
          showToast('تم حذف المهمة');
        }
        break;
      case 'toggle-task': {
        const updated = store.toggleTaskComplete(id);
        if (Notifs) Notifs.syncAllReminders();
        if (updated && updated.completed) showToast('أحسنتِ! تم إنجاز المهمة ✅');
        break;
      }
      case 'toggle-task-repeat': {
        const task = store.getTaskById(id);
        if (task && task.reminder) {
          const nextActive = !task.reminder.repeatActive;
          store.updateTask(id, { reminder: { ...task.reminder, repeatActive: nextActive } });
          if (Notifs) Notifs.syncAllReminders();
          showToast(nextActive ? 'تم تفعيل تكرار التذكير ▶️' : 'تم إيقاف التكرار مؤقتاً ⏸️');
        }
        break;
      }
      case 'open-snooze': {
        const task = store.getTaskById(id);
        if (task) openModal('تأجيل التذكير', UI.renderModalSnooze(task));
        break;
      }
      case 'do-snooze': {
        const mins = Number(target.dataset.minutes) || 5;
        if (Notifs) {
          Notifs.snoozeTask(id, mins).then(() => {
            closeModal();
            showToast(`تم تأجيل التذكير ${mins === 60 ? 'ساعة' : mins + ' دقائق'} ⏰`);
          });
        }
        break;
      }
      case 'complete-from-alert': {
        store.toggleTaskComplete(id);
        if (Notifs) Notifs.syncAllReminders();
        closeModal();
        showToast('تم إنجاز المهمة وإلغاء التنبيه ✅');
        break;
      }
      case 'request-notif-perm':
        if (Notifs) {
          Notifs.requestPermissions().then((perm) => {
            uiState.notifPermission = perm;
            if (perm === 'granted') {
              Notifs.syncAllReminders();
              showToast('تم تفعيل إذن الإشعارات بنجاح 🔔');
            } else {
              showToast('لم يتم منح إذن الإشعارات. يمكنك تفعيله من إعدادات الهاتف.');
            }
            render();
          });
        }
        break;
      case 'preview-tone':
        if (Notifs) {
          Notifs.previewTone(target.dataset.tone);
          showToast('جاري تشغيل النغمة 🔊');
        }
        break;
      case 'select-tone': {
        const toneId = target.dataset.tone;
        store.setNotificationSound(toneId);
        if (Notifs) {
          Notifs.previewTone(toneId);
          Notifs.syncAllReminders();
        }
        showToast('تم اعتماد نغمة التذكير وحفظها ✅');
        break;
      }

      // Expenses Actions
      case 'add-expense':
        openModal('تسجيل مصروف جديد', UI.renderModalExpenseForm(null, null, uiState.selectedDate));
        break;
      case 'add-expense-cat':
        openModal('تسجيل مصروف جديد', UI.renderModalExpenseForm(null, target.dataset.catId, uiState.selectedDate));
        break;
      case 'edit-expense': {
        const entry = state.expenseEntries.find((x) => x.id === id);
        if (entry) openModal('تعديل المصروف', UI.renderModalExpenseForm(entry, null, uiState.selectedDate));
        break;
      }
      case 'delete-expense':
        if (confirm('هل تريدين حذف هذا المصروف؟')) {
          store.deleteExpense(id);
          showToast('تم حذف المصروف');
        }
        break;
      case 'add-exp-cat':
        openModal('إضافة تصنيف مصاريف جديد', UI.renderModalExpenseCatForm(null));
        break;
      case 'edit-exp-cat': {
        const cat = state.expenseCategories.find((c) => c.id === id);
        if (cat) openModal('تعديل تصنيف المصاريف', UI.renderModalExpenseCatForm(cat));
        break;
      }
      case 'delete-exp-cat':
        if (confirm('هل تريدين حذف هذا التصنيف؟')) {
          store.deleteExpenseCategory(id);
          showToast('تم حذف التصنيف');
        }
        break;
      case 'edit-budget':
        openModal('تعديل الميزانية اليومية', `
          <form id="modalForm" class="form-stack" data-form-type="budget">
            <div class="form-group">
              <label class="form-label">الميزانية اليومية (${state.settings.currency})</label>
              <input type="number" min="1" name="dailyExpenseBudget" class="form-input" value="${state.settings.dailyExpenseBudget}" required />
            </div>
            <button type="submit" class="btn btn-primary">حفظ الميزانية</button>
          </form>
        `);
        break;

      // Sports Actions
      case 'toggle-sport': {
        const item = state.sportsItems.find((s) => s.id === id);
        if (!item) return;
        const log = store.getSportLog(uiState.selectedDate, id);
        const nextDone = !(log.done || log.value >= item.target);
        const nextVal = nextDone ? Math.max(log.value || 0, item.target) : 0;
        store.setSportLog(uiState.selectedDate, id, { value: nextVal, done: nextDone });
        if (nextDone) showToast(`عاش! تم إنجاز ${item.name} 💪`);
        break;
      }
      case 'step-sport': {
        const item = state.sportsItems.find((s) => s.id === id);
        if (!item) return;
        const delta = Number(target.dataset.delta) || 0;
        const log = store.getSportLog(uiState.selectedDate, id);
        const nextVal = Math.max(0, (Number(log.value) || 0) + delta);
        store.setSportLog(uiState.selectedDate, id, { value: nextVal, done: nextVal >= item.target });
        break;
      }
      case 'log-sport-modal': {
        const item = state.sportsItems.find((s) => s.id === id);
        if (item) openModal('تسجيل تفاصيل التمرين', UI.renderModalSportLogForm(item, uiState.selectedDate));
        break;
      }
      case 'add-sport-item':
        openModal('إضافة نشاط رياضي جديد', UI.renderModalSportItemForm(null));
        break;
      case 'edit-sport-item': {
        const item = state.sportsItems.find((s) => s.id === id);
        if (item) openModal('تعديل النشاط الرياضي', UI.renderModalSportItemForm(item));
        break;
      }
      case 'delete-sport-item':
        if (confirm('هل تريدين حذف هذا النشاط الرياضي؟')) {
          store.deleteSportItem(id);
          showToast('تم حذف النشاط');
        }
        break;

      // Worship Actions
      case 'toggle-worship': {
        const item = state.worshipItems.find((w) => w.id === id);
        if (!item) return;
        const log = store.getWorshipLog(uiState.selectedDate, id);
        const nextDone = !(log.done || log.value >= item.target);
        const nextVal = nextDone ? Math.max(log.value || 0, item.target) : 0;
        store.setWorshipLog(uiState.selectedDate, id, { value: nextVal, done: nextDone });
        if (nextDone) showToast(`تقبّل الله! تم تسجيل ${item.name} 🌿`);
        break;
      }
      case 'step-worship': {
        const item = state.worshipItems.find((w) => w.id === id);
        if (!item) return;
        const delta = Number(target.dataset.delta) || 0;
        const log = store.getWorshipLog(uiState.selectedDate, id);
        const nextVal = Math.max(0, (Number(log.value) || 0) + delta);
        store.setWorshipLog(uiState.selectedDate, id, { value: nextVal, done: nextVal >= item.target });
        break;
      }
      case 'add-worship-item': {
        const freq = target.dataset.freq === 'weekly' ? 'weekly' : 'daily';
        const title = freq === 'weekly' ? 'إضافة ورد أسبوعي جديد' : 'إضافة ورد يومي / عبادة جديدة';
        openModal(title, UI.renderModalWorshipItemForm(null, freq));
        break;
      }
      case 'edit-worship-item': {
        const item = state.worshipItems.find((w) => w.id === id);
        if (item) openModal('تعديل العبادة', UI.renderModalWorshipItemForm(item));
        break;
      }
      case 'delete-worship-item':
        if (confirm('هل تريدين حذف هذا البند؟')) {
          store.deleteWorshipItem(id);
          showToast('تم حذف العبادة');
        }
        break;

      // Settings & Backup
      case 'save-general-settings': {
        const currency = document.getElementById('settingCurrency')?.value || 'ج.م';
        const dailyExpenseBudget = Number(document.getElementById('settingDailyBudget')?.value) || 450;
        store.updateSettings({ currency, dailyExpenseBudget });
        showToast('تم حفظ التفضيلات بنجاح ✅');
        break;
      }
      case 'export-backup': {
        const json = store.exportJSON();
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `yawmiyati-backup-${uiState.todayKey}.json`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('تم تحميل النسخة الاحتياطية 💾');
        break;
      }
      case 'clear-all-data':
        if (confirm('سيتم مسح جميع السجلات اليومية والبدء بصفحة نظيفة مع الحفاظ على البنود الأساسية. هل أنتِ متأكدة؟')) {
          store.clearAllToFresh();
          showToast('تم مسح السجلات وبدء صفحة نظيفة 🌱');
        }
        break;
      case 'restore-demo-data':
        if (confirm('هل تريدين تعبئة بيانات تجريبية لآخر 400 يوم لمعاينة الداشبورد والمقارنات؟')) {
          store.restoreDemoData();
          showToast('تم تحميل البيانات التجريبية للمعاينة ✨');
        }
        break;
      case 'trigger-pwa-install':
        if (uiState.deferredInstallPrompt) {
          uiState.deferredInstallPrompt.prompt();
          uiState.deferredInstallPrompt.userChoice.then(() => {
            uiState.deferredInstallPrompt = null;
            uiState.canInstallPrompt = false;
            btnInstallHeader.style.display = 'none';
            render();
          });
        }
        break;
    }
  });

  // Form Submission inside Modal & Notes Composer
  document.addEventListener('submit', (e) => {
    if (e.target.id === 'noteComposerForm') {
      e.preventDefault();
      const fd = new FormData(e.target);
      const text = String(fd.get('text') || '').trim();
      if (!text) {
        showToast('اكتبي نص الملاحظة الأول 🌿');
        return;
      }
      store.addNote({
        title: String(fd.get('title') || '').trim(),
        text,
        tag: String(fd.get('tag') || 'يوميات'),
        date: String(fd.get('date') || uiState.selectedDate)
      });
      uiState.notesFilter = 'all';
      uiState.notesQuery = '';
      showToast('تم حفظ الملاحظة في يومياتكِ ✨');
      return;
    }

    if (e.target.id !== 'modalForm') return;
    e.preventDefault();

    const form = e.target;
    const type = form.dataset.formType;
    const editId = form.dataset.editId;
    const fd = new FormData(form);

    if (type === 'task') {
      const remEnabled = fd.get('reminderEnabled') === 'on';
      const dueDate = fd.get('dueDate') || uiState.selectedDate;
      const remRepeat = fd.get('remRepeat') || 'none';
      const remDate = fd.get('remDate') || dueDate;
      const payload = {
        title: fd.get('title'),
        notes: fd.get('notes'),
        dueDate,
        dueTime: fd.get('dueTime') || '',
        priority: fd.get('priority') || 'medium',
        reminder: {
          enabled: remEnabled,
          date: remDate,
          hour: Number(fd.get('remHour') || 9),
          minute: Number(fd.get('remMinute') || 0),
          repeat: remRepeat,
          startDate: fd.get('remStartDate') || remDate,
          repeatActive: fd.get('remRepeatActive') === 'on',
          snoozedUntil: null
        }
      };

      if (editId) {
        store.updateTask(editId, payload);
        showToast('تم تحديث المهمة والتذكير ✅');
      } else {
        store.addTask(payload);
        showToast(remEnabled ? 'تم حفظ المهمة وجدولة التذكير 🔔' : 'تمت إضافة المهمة ✅');
      }

      if (Notifs) {
        if (remEnabled && uiState.notifPermission !== 'granted') {
          Notifs.requestPermissions().then((perm) => {
            uiState.notifPermission = perm;
            Notifs.syncAllReminders();
            render();
          });
        } else {
          Notifs.syncAllReminders();
        }
      }
      closeModal();
    } else if (type === 'expense') {
      const payload = {
        date: fd.get('date'),
        categoryId: fd.get('categoryId'),
        amount: fd.get('amount'),
        note: fd.get('note')
      };
      if (editId) {
        store.updateExpense(editId, payload);
        showToast('تم تعديل المصروف ✅');
      } else {
        store.addExpense(payload);
        uiState.selectedDate = payload.date;
        showToast('تمت إضافة المصروف 💳');
      }
      closeModal();
    } else if (type === 'exp-cat') {
      store.saveExpenseCategory({
        id: editId || null,
        name: fd.get('name'),
        dailyLimit: fd.get('dailyLimit'),
        icon: fd.get('icon')
      });
      closeModal();
      showToast(editId ? 'تم تعديل التصنيف ✅' : 'تمت إضافة التصنيف ✨');
    } else if (type === 'sport-item') {
      store.saveSportItem({
        id: editId || null,
        name: fd.get('name'),
        target: fd.get('target'),
        unit: fd.get('unit'),
        icon: fd.get('icon'),
        mode: 'numeric'
      });
      closeModal();
      showToast(editId ? 'تم تعديل النشاط ✅' : 'تمت إضافة النشاط الرياضي 💪');
    } else if (type === 'sport-log') {
      const itemId = form.dataset.itemId;
      const item = store.getState().sportsItems.find((s) => s.id === itemId);
      const val = Number(fd.get('value')) || 0;
      store.setSportLog(uiState.selectedDate, itemId, {
        value: val,
        done: item ? val >= item.target : val > 0,
        note: fd.get('note')
      });
      closeModal();
      showToast('تم حفظ جلسة التمرين 🏋️‍♀️');
    } else if (type === 'worship-item') {
      store.saveWorshipItem({
        id: editId || null,
        name: fd.get('name'),
        frequency: fd.get('frequency') || 'daily',
        mode: fd.get('mode'),
        target: fd.get('target'),
        unit: fd.get('unit'),
        icon: fd.get('icon')
      });
      closeModal();
      showToast(editId ? 'تم تعديل العبادة ✅' : 'تمت إضافة العبادة 🕌');
    } else if (type === 'budget') {
      store.updateSettings({ dailyExpenseBudget: Number(fd.get('dailyExpenseBudget')) || 450 });
      closeModal();
      showToast('تم تحديث الميزانية اليومية 🎯');
    } else if (type === 'note') {
      const text = String(fd.get('text') || '').trim();
      if (!text) {
        showToast('اكتبي نص الملاحظة الأول 🌿');
        return;
      }
      const notePayload = {
        title: String(fd.get('title') || '').trim(),
        text,
        tag: String(fd.get('tag') || 'يوميات'),
        date: String(fd.get('date') || uiState.selectedDate)
      };
      if (editId) {
        store.updateNote(editId, notePayload);
        showToast('تم حفظ تعديلات الملاحظة ✅');
      } else {
        store.addNote(notePayload);
        showToast('تمت إضافة الملاحظة ليومياتكِ ✨');
      }
      closeModal();
    }
  });

  // Live text/range inputs that must NOT trigger full re-render (preserves focus)
  document.addEventListener('input', (e) => {
    if (e.target.id === 'notesSearchInput') {
      uiState.notesQuery = e.target.value;
      const box = document.getElementById('notesListContainer');
      if (box) box.innerHTML = UI.renderNotesList(uiState);
      return;
    }
    if (e.target.id === 'settingBgOverlay') {
      const val = Number(e.target.value) || 62;
      if (Backgrounds) Backgrounds.setOverlayStrength(val);
      const lbl = document.getElementById('bgOverlayValue');
      if (lbl) lbl.textContent = `${val}%`;
      return;
    }
  });

  // Dynamic UI change listeners (Backup import, task reminder toggles, global notif switch)
  document.addEventListener('change', (e) => {
    if (e.target.name === 'priority' && e.target.closest('.priority-selector-row')) {
      const row = e.target.closest('.priority-selector-row');
      row.querySelectorAll('.prio-radio-label').forEach((label) => {
        label.classList.remove('checked-high', 'checked-medium', 'checked-low');
      });
      const activeLabel = e.target.closest('.prio-radio-label');
      if (activeLabel) activeLabel.classList.add(`checked-${e.target.value}`);
      return;
    }
    if (e.target.id === 'settingBgOverlay') {
      store.updateSettings({ bgOverlayStrength: Number(e.target.value) || 62 });
      applyBackgroundSettings();
      return;
    }
    if (e.target.id === 'settingDailyBgEnabled') {
      store.updateSettings({ dailyBgEnabled: e.target.checked });
      applyBackgroundSettings();
      if (e.target.checked && Backgrounds) Backgrounds.applyForDate(uiState.todayKey);
      showToast(e.target.checked ? 'تم تفعيل خلفيات الطبيعة اليومية 🌄' : 'تم إخفاء صورة الخلفية — تم اعتماد التدرج الزجاجي الهادئ ✨');
      return;
    }
    if (e.target.id === 'taskRemEnabledCheckbox') {
      const box = document.getElementById('taskReminderFields');
      if (box) box.style.display = e.target.checked ? 'flex' : 'none';
      return;
    }
    if (e.target.id === 'taskRemRepeatSelect') {
      const show = e.target.value !== 'none';
      const sg = document.getElementById('taskRemStartGroup');
      const ar = document.getElementById('taskRemActiveRow');
      if (sg) sg.style.display = show ? 'flex' : 'none';
      if (ar) ar.style.display = show ? 'flex' : 'none';
      return;
    }
    if (e.target.id === 'settingNotifEnabled') {
      store.updateSettings({ notificationsEnabled: e.target.checked });
      if (Notifs) Notifs.syncAllReminders();
      showToast(e.target.checked ? 'تم تفعيل الإشعارات 🔔' : 'تم كتم إشعارات المهام 🔕');
      return;
    }
    if (e.target.id !== 'importBackupInput') return;
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        store.importJSON(reader.result);
        applyBackgroundSettings();
        if (Backgrounds && store.getState().settings.dailyBgEnabled !== false) {
          Backgrounds.applyForDate(uiState.todayKey);
        }
        if (Notifs) Notifs.syncAllReminders();
        showToast('تمت استعادة النسخة الاحتياطية بنجاح 🎉');
      } catch (err) {
        alert('تعذرت قراءة الملف: ' + err.message);
      }
    };
    reader.readAsText(file);
  });

  // PWA Install Prompt
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    uiState.deferredInstallPrompt = e;
    uiState.canInstallPrompt = true;
    if (btnInstallHeader) {
      btnInstallHeader.style.display = 'inline-flex';
      btnInstallHeader.onclick = () => {
        if (uiState.deferredInstallPrompt) {
          uiState.deferredInstallPrompt.prompt();
        }
      };
    }
    if (uiState.activeTab === 'settings') render();
  });

  // Register Service Worker (only on web/http, not capacitor://)
  if ('serviceWorker' in navigator && !window.Capacitor?.isNativePlatform?.()) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((err) => {
        console.warn('SW registration skipped/failed:', err);
      });
    });
  }

  // Smart Rollover check when returning to app or crossing midnight
  function checkDayRollover() {
    const nowKey = toDateKey(new Date());
    const dayChanged = nowKey !== uiState.todayKey;
    if (dayChanged) {
      uiState.todayKey = nowKey;
      uiState.selectedDate = nowKey;
      if (Backgrounds) Backgrounds.applyForDate(nowKey);
      applyBackgroundSettings();
    }
    const moved = store.rolloverIncompleteTasks(nowKey);
    if (moved > 0) {
      showToast(`تم ترحيل ${moved} مهام غير مكتملة لليوم تلقائياً ⏳`);
      if (Notifs) Notifs.syncAllReminders();
    } else if (dayChanged) {
      render();
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) checkDayRollover();
  });

  // Bootstrap Persistence, Rollover & Native Notifications
  async function bootstrap() {
    await store.initPersistence();
    if (Backgrounds) {
      Backgrounds.init({ getSettings: () => store.getState().settings });
      applyBackgroundSettings();
    }
    const rolled = store.rolloverIncompleteTasks(uiState.todayKey);
    if (Notifs) {
      uiState.notifPermission = await Notifs.checkPermissions();
      await Notifs.init({
        onForegroundAlert: (task) => {
          openModal('⏰ تذكير مهمة', UI.renderModalSnooze(task));
        }
      });
    }
    render();
    if (rolled > 0) {
      showToast(`تم ترحيل ${rolled} مهام غير مكتملة لليوم تلقائياً ⏳`);
    }
  }

  // Initial Render + Async Hydration
  render();
  bootstrap();
})();
