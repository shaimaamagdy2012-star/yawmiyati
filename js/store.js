/**
 * store.js
 * Persistent localStorage state manager for Yawmiyati (يوميّاتي).
 * Handles editable categories/goals, daily entries, themes, and backup/restore.
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'yawmiyati_app_state_v1';

  const NOTIFICATION_TONES = [
    { id: 'tone_calm', name: 'نسيم الصباح', desc: 'نغمة افتراضية هادئة وبسيطة', file: 'tone_calm.wav', channelId: 'yawmiyati_tone_calm' },
    { id: 'tone_drop', name: 'قطرة ماء', desc: 'رنة مائية ناعمة وخفيفة', file: 'tone_drop.wav', channelId: 'yawmiyati_tone_drop' },
    { id: 'tone_chime', name: 'رنين هادئ', desc: 'جرس هوائي لطيف ومريح', file: 'tone_chime.wav', channelId: 'yawmiyati_tone_chime' },
    { id: 'tone_harp', name: 'وتر لطيف', desc: 'نغمة وترية دافئة وهادئة', file: 'tone_harp.wav', channelId: 'yawmiyati_tone_harp' }
  ];

  const THEMES = [
    {
      id: 'light-frosted',
      name: 'رمال الشامبين',
      mode: 'فاتح بيج ورملي دافئ',
      swatch: 'linear-gradient(135deg, #f8efe2, #e7c9a5 55%, #c98b52)',
      metaColor: '#efe2cf'
    },
    {
      id: 'light-blossom',
      name: 'وردة الغروب',
      mode: 'فاتح شامبين ووردي هادئ',
      swatch: 'linear-gradient(135deg, #fcefe7, #f2cbb8 55%, #cf8764)',
      metaColor: '#f5e6dc'
    },
    {
      id: 'dark-aurora',
      name: 'ليالي العنبر',
      mode: 'ليلي بني وعنبري دافئ',
      swatch: 'linear-gradient(135deg, #1b1410, #3e2c20 55%, #c4854b)',
      metaColor: '#1c1612'
    },
    {
      id: 'dark-emerald',
      name: 'واحة الليل',
      mode: 'ليلي أخضر ترابي هادئ',
      swatch: 'linear-gradient(135deg, #121b17, #263c31 55%, #bfa06a)',
      metaColor: '#141d19'
    }
  ];

  const AUTO_THEME = {
    id: 'auto',
    name: 'تلقائي حسب الجهاز',
    mode: 'يتبدّل فاتح / ليلي مع إعدادات جهازك',
    swatch: 'linear-gradient(135deg, #f6ead8 0%, #e7c9a5 48%, #2c2119 52%, #5a4030 100%)',
    metaColor: '#efe2cf'
  };

  const TASK_PRIORITIES = ['low', 'medium', 'high'];
  const NOTE_TAGS = ['يوميات', 'أفكار', 'امتنان', 'أحلام', 'مهم'];

  function toDateKey(dateObj) {
    const d = dateObj instanceof Date ? dateObj : new Date(dateObj);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function parseDateKey(key) {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function addDays(dateKey, delta) {
    const d = parseDateKey(dateKey);
    d.setDate(d.getDate() + delta);
    return toDateKey(d);
  }

  /**
   * Returns the Saturday YYYY-MM-DD key for the week containing dateKey.
   * Egypt/Arab week runs Saturday -> Friday.
   */
  function getWeekKey(dateKey) {
    const d = parseDateKey(dateKey);
    const daysSinceSat = (d.getDay() + 1) % 7;
    return addDays(dateKey, -daysSinceSat);
  }

  function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  /**
   * Deterministic positive 31-bit integer ID for native LocalNotifications.
   */
  function hashNotificationId(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (Math.abs(h) % 90000000) + 100000;
  }

  function normalizeTask(raw, fallbackDate) {
    const todayKey = fallbackDate || toDateKey(new Date());
    const id = raw.id || uid('tsk');
    const dueDate = raw.dueDate || todayKey;
    const rem = raw.reminder || {};
    const remDate = rem.date || dueDate;
    const hour = rem.hour !== undefined ? Math.max(0, Math.min(23, Number(rem.hour) || 0)) : 9;
    const minute = rem.minute !== undefined ? Math.max(0, Math.min(59, Number(rem.minute) || 0)) : 0;

    return {
      id,
      title: String(raw.title || '').trim(),
      notes: String(raw.notes || '').trim(),
      dueDate,
      originalDueDate: raw.originalDueDate || dueDate,
      dueTime: raw.dueTime || '',
      priority: TASK_PRIORITIES.includes(raw.priority) ? raw.priority : 'medium',
      completed: Boolean(raw.completed),
      completedAt: raw.completedAt || null,
      rolledOverCount: Number(raw.rolledOverCount) || 0,
      createdAt: raw.createdAt || Date.now(),
      updatedAt: raw.updatedAt || Date.now(),
      reminder: {
        enabled: Boolean(rem.enabled),
        date: remDate,
        hour,
        minute,
        repeat: ['none', 'daily', 'weekly', 'monthly'].includes(rem.repeat) ? rem.repeat : 'none',
        startDate: rem.startDate || remDate,
        repeatActive: rem.repeatActive !== undefined ? Boolean(rem.repeatActive) : true,
        snoozedUntil: rem.snoozedUntil || null,
        notificationId: rem.notificationId || hashNotificationId(id)
      }
    };
  }

  function normalizeNote(raw, fallbackDate) {
    const todayKey = fallbackDate || toDateKey(new Date());
    const now = Date.now();
    const createdAt = Number(raw.createdAt) || now;
    const createdDate = new Date(createdAt);
    const createdTime = isNaN(createdDate.getTime())
      ? `${String(new Date(now).getHours()).padStart(2, '0')}:${String(new Date(now).getMinutes()).padStart(2, '0')}`
      : `${String(createdDate.getHours()).padStart(2, '0')}:${String(createdDate.getMinutes()).padStart(2, '0')}`;

    return {
      id: raw.id || uid('note'),
      title: String(raw.title || '').trim(),
      text: String(raw.text || raw.body || '').trim(),
      tag: NOTE_TAGS.includes(raw.tag) ? raw.tag : 'يوميات',
      date: raw.date || todayKey,
      time: raw.time || createdTime,
      createdAt,
      updatedAt: Number(raw.updatedAt) || createdAt
    };
  }

  function getDefaultCatalog() {
    return {
      expenseCategories: [
        { id: 'exp_food', name: 'طعام ومشروبات', icon: '🍽️', dailyLimit: 180 },
        { id: 'exp_transport', name: 'مواصلات', icon: '🚕', dailyLimit: 90 },
        { id: 'exp_shopping', name: 'تسوق واحتياجات', icon: '🛍️', dailyLimit: 120 },
        { id: 'exp_bills', name: 'فواتير واشتراكات', icon: '🧾', dailyLimit: 60 },
        { id: 'exp_health', name: 'صحة وعناية', icon: '💊', dailyLimit: 70 },
        { id: 'exp_charity', name: 'صدقة ومساعدة', icon: '🤍', dailyLimit: 50 }
      ],
      sportsItems: [
        { id: 'sp_gym', name: 'الجيم (Gym)', icon: '🏋️‍♀️', target: 45, unit: 'دقيقة', mode: 'numeric' },
        { id: 'sp_cycling', name: 'ركوب العجل', icon: '🚴‍♀️', target: 30, unit: 'دقيقة', mode: 'numeric' },
        { id: 'sp_home', name: 'رياضة منزلية', icon: '🧘‍♀️', target: 25, unit: 'دقيقة', mode: 'numeric' }
      ],
      worshipItems: [
        { id: 'wr_fajr', name: 'صلاة الفجر', icon: '🌅', target: 1, unit: 'فرض', mode: 'boolean', frequency: 'daily' },
        { id: 'wr_dhuhr', name: 'صلاة الظهر', icon: '☀️', target: 1, unit: 'فرض', mode: 'boolean', frequency: 'daily' },
        { id: 'wr_asr', name: 'صلاة العصر', icon: '🌤️', target: 1, unit: 'فرض', mode: 'boolean', frequency: 'daily' },
        { id: 'wr_maghrib', name: 'صلاة المغرب', icon: '🌆', target: 1, unit: 'فرض', mode: 'boolean', frequency: 'daily' },
        { id: 'wr_isha', name: 'صلاة العشاء', icon: '🌙', target: 1, unit: 'فرض', mode: 'boolean', frequency: 'daily' },
        { id: 'wr_sunnah', name: 'السنن والرواتب', icon: '🤲', target: 1, unit: 'ورد', mode: 'boolean', frequency: 'daily' },
        { id: 'wr_adhkar', name: 'أذكار الصباح والمساء', icon: '📿', target: 2, unit: 'مرة', mode: 'numeric', frequency: 'daily' },
        { id: 'wr_quran', name: 'ورد القرآن الكريم', icon: '📖', target: 4, unit: 'صفحة', mode: 'numeric', frequency: 'daily' },
        { id: 'wr_qiyam', name: 'قيام الليل / الوتر', icon: '✨', target: 1, unit: 'ورد', mode: 'boolean', frequency: 'daily' },
        // Weekly Worship (الورد الأسبوعي)
        { id: 'wr_kahf', name: 'قراءة سورة الكهف (الجمعة)', icon: '📜', target: 1, unit: 'مرة', mode: 'boolean', frequency: 'weekly' },
        { id: 'wr_fasting', name: 'صيام تطوع (إثنين/خميس)', icon: '🌙', target: 2, unit: 'يوم', mode: 'numeric', frequency: 'weekly' },
        { id: 'wr_silah', name: 'صلة الرحم والتواصل', icon: '🤍', target: 1, unit: 'مرة', mode: 'boolean', frequency: 'weekly' },
        { id: 'wr_duroos', name: 'ورد علم / درس ديني أسبوعي', icon: '🎧', target: 1, unit: 'مرة', mode: 'boolean', frequency: 'weekly' }
      ]
    };
  }

  function buildWeeklyWorshipSeed(weeklyItems, todayKey, randFn) {
    const logs = {};
    const currentWeekKey = getWeekKey(todayKey);
    const rand = randFn || (() => {
      let s = 9187;
      return () => {
        s = (s * 1664525 + 1013904223) % 4294967296;
        return s / 4294967296;
      };
    })();

    for (let w = 60; w >= 0; w--) {
      const wkKey = addDays(currentWeekKey, -w * 7);
      const isCurrentWeek = w === 0;
      const wObj = {};
      weeklyItems.forEach((item) => {
        if (isCurrentWeek) {
          if (item.id === 'wr_silah') wObj[item.id] = { value: 1, done: true };
          if (item.id === 'wr_fasting') wObj[item.id] = { value: 1, done: false };
          return;
        }
        if (item.mode === 'boolean') {
          const done = rand() < 0.72;
          wObj[item.id] = { value: done ? 1 : 0, done };
        } else {
          const val = Math.round(rand() * item.target);
          wObj[item.id] = { value: val, done: val >= item.target };
        }
      });
      logs[wkKey] = wObj;
    }
    return logs;
  }

  /**
   * Generates realistic 400-day sample history so daily, weekly, monthly,
   * quarterly, and yearly comparisons work richly out of the box.
   */
  function createSeedState() {
    const catalog = getDefaultCatalog();
    const todayKey = toDateKey(new Date());
    const expenseEntries = [];
    const sportLogs = {};
    const worshipLogs = {};

    // Deterministic pseudo-random helper for smooth reproducible curves
    let seed = 4219;
    function rand() {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    }

    const dailyWorshipItems = catalog.worshipItems.filter((w) => w.frequency !== 'weekly');
    const weeklyWorshipItems = catalog.worshipItems.filter((w) => w.frequency === 'weekly');

    // Build 400 days back up to today
    for (let offset = 400; offset >= 0; offset--) {
      const dateKey = addDays(todayKey, -offset);
      const isToday = offset === 0;
      const dow = parseDateKey(dateKey).getDay(); // 5 = Fri, 6 = Sat
      // Gentle upward improvement trend over recent months
      const recencyBoost = Math.max(0, (400 - offset) / 400) * 0.16;

      // 1. Worship logs (daily)
      const wDay = {};
      dailyWorshipItems.forEach((item, idx) => {
        if (isToday) {
          // Leave some remaining for interactive feel today
          if (idx < 3 || item.id === 'wr_adhkar' || item.id === 'wr_quran') {
            const val = item.mode === 'boolean' ? 1 : (item.id === 'wr_adhkar' ? 1 : 2);
            wDay[item.id] = { value: val, done: val >= item.target };
          }
          return;
        }
        if (item.mode === 'boolean') {
          const baseProb = idx < 5 ? 0.8 + recencyBoost : 0.52 + recencyBoost;
          const done = rand() < Math.min(0.97, baseProb);
          wDay[item.id] = { value: done ? 1 : 0, done };
        } else {
          const ratio = Math.min(1.25, 0.45 + rand() * 0.75 + recencyBoost);
          const val = Math.max(0, Math.round(item.target * ratio));
          wDay[item.id] = { value: val, done: val >= item.target };
        }
      });
      worshipLogs[dateKey] = wDay;

      // 2. Sports logs
      const sDay = {};
      if (isToday) {
        sDay['sp_home'] = { value: 25, done: true, note: 'تمرين صباحي نشيط' };
      } else {
        // Gym ~3x/week, Cycling ~2x/week, Home workout ~4x/week
        if (dow === 0 || dow === 2 || dow === 4 || rand() < 0.15 + recencyBoost) {
          const mins = 35 + Math.round(rand() * 25);
          sDay['sp_gym'] = { value: mins, done: mins >= 45, note: 'تمرين مقاومة وكارديو' };
        }
        if (dow === 5 || dow === 6 || rand() < 0.18 + recencyBoost) {
          const mins = 20 + Math.round(rand() * 25);
          sDay['sp_cycling'] = { value: mins, done: mins >= 30, note: 'جولة عجل صباحية' };
        }
        if (rand() < 0.52 + recencyBoost) {
          const mins = 15 + Math.round(rand() * 20);
          sDay['sp_home'] = { value: mins, done: mins >= 25, note: 'إطالات ولياقة منزلية' };
        }
      }
      sportLogs[dateKey] = sDay;

      // 3. Expense entries
      if (isToday) {
        expenseEntries.push({
          id: uid('exp'),
          date: dateKey,
          categoryId: 'exp_food',
          amount: 115,
          note: 'فطار وقهوة الصباح',
          createdAt: Date.now() - 3600000
        });
        expenseEntries.push({
          id: uid('exp'),
          date: dateKey,
          categoryId: 'exp_transport',
          amount: 45,
          note: 'مشوار صباحي',
          createdAt: Date.now() - 1800000
        });
      } else {
        // 1 to 3 entries per day
        if (rand() < 0.92) {
          expenseEntries.push({
            id: uid('exp'),
            date: dateKey,
            categoryId: 'exp_food',
            amount: Math.round(70 + rand() * 140),
            note: 'وجبات ومشروبات',
            createdAt: parseDateKey(dateKey).getTime() + 43200000
          });
        }
        if (rand() < 0.65) {
          expenseEntries.push({
            id: uid('exp'),
            date: dateKey,
            categoryId: 'exp_transport',
            amount: Math.round(25 + rand() * 85),
            note: 'تنقلات اليوم',
            createdAt: parseDateKey(dateKey).getTime() + 50000000
          });
        }
        if (rand() < 0.28) {
          expenseEntries.push({
            id: uid('exp'),
            date: dateKey,
            categoryId: 'exp_shopping',
            amount: Math.round(90 + rand() * 260),
            note: 'مشتريات متنوعة',
            createdAt: parseDateKey(dateKey).getTime() + 60000000
          });
        }
        if (rand() < 0.14) {
          expenseEntries.push({
            id: uid('exp'),
            date: dateKey,
            categoryId: 'exp_bills',
            amount: Math.round(80 + rand() * 190),
            note: 'فاتورة / اشتراك',
            createdAt: parseDateKey(dateKey).getTime() + 62000000
          });
        }
        if (rand() < 0.16) {
          expenseEntries.push({
            id: uid('exp'),
            date: dateKey,
            categoryId: 'exp_health',
            amount: Math.round(60 + rand() * 140),
            note: 'عناية وصيدلية',
            createdAt: parseDateKey(dateKey).getTime() + 64000000
          });
        }
        if (rand() < 0.35) {
          expenseEntries.push({
            id: uid('exp'),
            date: dateKey,
            categoryId: 'exp_charity',
            amount: Math.round(20 + rand() * 60),
            note: 'صدقة اليوم',
            createdAt: parseDateKey(dateKey).getTime() + 66000000
          });
        }
      }
    }

    const weeklyWorshipLogs = buildWeeklyWorshipSeed(weeklyWorshipItems, todayKey, rand);
    const tomorrowKey = addDays(todayKey, 1);
    const sampleTasks = [
      normalizeTask({
        id: 'tsk_sample_1',
        title: 'مراجعة أهداف وميزانية الأسبوع',
        notes: 'التأكد من تسجيل جميع المصاريف وتحديث الأهداف',
        dueDate: todayKey,
        dueTime: '20:00',
        completed: false,
        reminder: {
          enabled: true,
          date: todayKey,
          hour: 20,
          minute: 0,
          repeat: 'weekly',
          startDate: todayKey,
          repeatActive: true
        }
      }, todayKey),
      normalizeTask({
        id: 'tsk_sample_2',
        title: 'تحضير حقيبة النادي والمياه',
        notes: 'تجهيز ملابس التمرين لليوم التالي',
        dueDate: tomorrowKey,
        dueTime: '08:30',
        completed: false,
        reminder: {
          enabled: false,
          date: tomorrowKey,
          hour: 8,
          minute: 30,
          repeat: 'none',
          startDate: tomorrowKey
        }
      }, todayKey)
    ];

    return {
      version: 1,
      schemaVersion: 2,
      hasSampleData: true,
      _weeklyMigrated: true,
      settings: {
        theme: 'light-frosted',
        currency: 'ج.م',
        dailyExpenseBudget: 450,
        notificationSound: 'tone_calm',
        notificationsEnabled: true,
        dailyBgEnabled: true,
        bgOverlayStrength: 62
      },
      ...catalog,
      expenseEntries,
      sportLogs,
      worshipLogs,
      weeklyWorshipLogs,
      tasks: sampleTasks,
      notes: [
        normalizeNote({
          id: 'note_sample_1',
          title: 'بداية هادئة ليوم جديد',
          text: 'خصصتِ وقتًا قصيرًا للمراجعة والتخطيط، وخطوة صغيرة اليوم أفضل من ألف نية مؤجلة.',
          tag: 'يوميات',
          date: todayKey,
          createdAt: Date.now() - 3600000
        }, todayKey),
        normalizeNote({
          id: 'note_sample_2',
          title: 'أشياء تستحق الامتنان',
          text: 'القهوة الصباحية، ضوء الشمس على النافذة، وفرصة جديدة لإنجاز ما أحب.',
          tag: 'امتنان',
          date: todayKey,
          createdAt: Date.now() - 1800000
        }, todayKey)
      ]
    };
  }

  function createEmptyState() {
    const catalog = getDefaultCatalog();
    return {
      version: 1,
      schemaVersion: 2,
      hasSampleData: false,
      _weeklyMigrated: true,
      settings: {
        theme: 'light-frosted',
        currency: 'ج.م',
        dailyExpenseBudget: 450,
        notificationSound: 'tone_calm',
        notificationsEnabled: true,
        dailyBgEnabled: true,
        bgOverlayStrength: 62
      },
      ...catalog,
      expenseEntries: [],
      sportLogs: {},
      worshipLogs: {},
      weeklyWorshipLogs: {},
      tasks: [],
      notes: []
    };
  }

  function migrateParsedState(parsed) {
    let changed = false;
    const todayKey = toDateKey(new Date());

    parsed.settings = {
      theme: 'light-frosted',
      currency: 'ج.م',
      dailyExpenseBudget: 450,
      notificationSound: 'tone_calm',
      notificationsEnabled: true,
      dailyBgEnabled: true,
      bgOverlayStrength: 62,
      ...(parsed.settings || {})
    };

    const validThemeIds = ['auto', ...THEMES.map((t) => t.id)];
    if (!validThemeIds.includes(parsed.settings.theme)) {
      parsed.settings.theme = 'light-frosted';
      changed = true;
    }
    const overlayNum = Number(parsed.settings.bgOverlayStrength);
    parsed.settings.bgOverlayStrength = isNaN(overlayNum) ? 62 : Math.max(25, Math.min(92, overlayNum));
    parsed.settings.dailyBgEnabled = parsed.settings.dailyBgEnabled !== false;

    parsed.worshipItems = (parsed.worshipItems || []).map((w) => {
      if (!w.frequency) {
        changed = true;
        return { ...w, frequency: 'daily' };
      }
      return w;
    });

    if (!parsed.weeklyWorshipLogs) {
      parsed.weeklyWorshipLogs = {};
      changed = true;
    }

    if (!parsed._weeklyMigrated && !parsed.worshipItems.some((w) => w.frequency === 'weekly')) {
      const defaultWeekly = getDefaultCatalog().worshipItems.filter((w) => w.frequency === 'weekly');
      parsed.worshipItems.push(...defaultWeekly);
      if (parsed.hasSampleData) {
        parsed.weeklyWorshipLogs = buildWeeklyWorshipSeed(defaultWeekly, todayKey);
      }
      parsed._weeklyMigrated = true;
      changed = true;
    }

    if (!Array.isArray(parsed.tasks)) {
      parsed.tasks = [];
      changed = true;
    } else {
      parsed.tasks = parsed.tasks.map((t) => normalizeTask(t, todayKey));
    }

    if (!Array.isArray(parsed.notes)) {
      parsed.notes = [];
      changed = true;
    } else {
      parsed.notes = parsed.notes.map((n) => normalizeNote(n, todayKey));
    }

    if (!parsed.schemaVersion || parsed.schemaVersion < 2) {
      parsed.schemaVersion = 2;
      changed = true;
    }

    return { state: parsed, changed };
  }

  class Store {
    constructor() {
      this.state = this.load();
      this.listeners = new Set();
    }

    load() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.version === 1) {
            const { state, changed } = migrateParsedState(parsed);
            if (changed) this.saveRaw(state);
            return state;
          }
        }
      } catch (err) {
        console.warn('Failed to load state from localStorage:', err);
      }
      const seeded = createSeedState();
      this.saveRaw(seeded);
      return seeded;
    }

    async initPersistence() {
      if (!global.YawmiyatiDB) return 'localStorage';
      const engine = await global.YawmiyatiDB.init();
      const dbState = await global.YawmiyatiDB.loadState();
      if (dbState && dbState.version === 1) {
        const { state, changed } = migrateParsedState(dbState);
        this.state = state;
        if (changed) await global.YawmiyatiDB.saveState(this.state);
        this.listeners.forEach((fn) => fn(this.state));
      } else {
        await global.YawmiyatiDB.saveState(this.state);
      }
      return engine;
    }

    saveRaw(nextState) {
      if (global.YawmiyatiDB) {
        global.YawmiyatiDB.saveState(nextState);
        return;
      }
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
      } catch (err) {
        console.warn('Failed to persist state:', err);
      }
    }

    commit() {
      this.saveRaw(this.state);
      this.listeners.forEach((fn) => fn(this.state));
    }

    subscribe(fn) {
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    }

    getState() {
      return this.state;
    }

    // Settings
    setTheme(themeId) {
      const valid = themeId === 'auto' || THEMES.some((t) => t.id === themeId);
      this.state.settings.theme = valid ? themeId : 'light-frosted';
      this.commit();
    }

    // Journal Notes & Diary CRUD
    getNotes() {
      return [...(this.state.notes || [])].sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return (b.createdAt || 0) - (a.createdAt || 0);
      });
    }

    getNotesForDate(dateKey) {
      return this.getNotes().filter((n) => n.date === dateKey);
    }

    getNoteById(id) {
      return (this.state.notes || []).find((n) => n.id === id) || null;
    }

    addNote(noteInput) {
      if (!this.state.notes) this.state.notes = [];
      const now = new Date();
      const nowTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const note = normalizeNote({
        ...noteInput,
        id: uid('note'),
        createdAt: Date.now(),
        updatedAt: Date.now(),
        time: noteInput.time || nowTime
      });
      this.state.notes.push(note);
      this.commit();
      return note;
    }

    updateNote(id, updates) {
      if (!this.state.notes) return null;
      const idx = this.state.notes.findIndex((n) => n.id === id);
      if (idx === -1) return null;
      const current = this.state.notes[idx];
      const merged = normalizeNote({
        ...current,
        ...updates,
        id: current.id,
        createdAt: current.createdAt,
        time: updates.time || current.time,
        updatedAt: Date.now()
      });
      this.state.notes[idx] = merged;
      this.commit();
      return merged;
    }

    deleteNote(id) {
      if (!this.state.notes) return;
      this.state.notes = this.state.notes.filter((n) => n.id !== id);
      this.commit();
    }

    updateSettings(partial) {
      this.state.settings = { ...this.state.settings, ...partial };
      this.commit();
    }

    // Expense Entries CRUD
    getExpensesForDate(dateKey) {
      return this.state.expenseEntries
        .filter((e) => e.date === dateKey)
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    }

    addExpense({ date, categoryId, amount, note }) {
      const entry = {
        id: uid('exp'),
        date,
        categoryId,
        amount: Number(amount) || 0,
        note: (note || '').trim(),
        createdAt: Date.now()
      };
      this.state.expenseEntries.push(entry);
      this.commit();
      return entry;
    }

    updateExpense(id, updates) {
      const idx = this.state.expenseEntries.findIndex((e) => e.id === id);
      if (idx === -1) return;
      this.state.expenseEntries[idx] = {
        ...this.state.expenseEntries[idx],
        ...updates,
        amount: updates.amount !== undefined ? Number(updates.amount) || 0 : this.state.expenseEntries[idx].amount
      };
      this.commit();
    }

    deleteExpense(id) {
      this.state.expenseEntries = this.state.expenseEntries.filter((e) => e.id !== id);
      this.commit();
    }

    // Expense Categories CRUD
    saveExpenseCategory(cat) {
      if (cat.id) {
        const idx = this.state.expenseCategories.findIndex((c) => c.id === cat.id);
        if (idx !== -1) {
          this.state.expenseCategories[idx] = {
            ...this.state.expenseCategories[idx],
            name: cat.name.trim(),
            icon: cat.icon || '💳',
            dailyLimit: Number(cat.dailyLimit) || 100
          };
        }
      } else {
        this.state.expenseCategories.push({
          id: uid('exp_cat'),
          name: cat.name.trim(),
          icon: cat.icon || '💳',
          dailyLimit: Number(cat.dailyLimit) || 100
        });
      }
      this.commit();
    }

    deleteExpenseCategory(id) {
      this.state.expenseCategories = this.state.expenseCategories.filter((c) => c.id !== id);
      this.commit();
    }

    // Sports Logs & Items CRUD
    getSportLog(dateKey, sportId) {
      return (this.state.sportLogs[dateKey] && this.state.sportLogs[dateKey][sportId]) || { value: 0, done: false, note: '' };
    }

    setSportLog(dateKey, sportId, { value, done, note }) {
      if (!this.state.sportLogs[dateKey]) this.state.sportLogs[dateKey] = {};
      const item = this.state.sportsItems.find((s) => s.id === sportId);
      const target = item ? item.target : 30;
      const numVal = Math.max(0, Number(value) || 0);
      const isDone = done !== undefined ? Boolean(done) : numVal >= target;
      this.state.sportLogs[dateKey][sportId] = {
        value: numVal,
        done: isDone,
        note: note !== undefined ? note : (this.state.sportLogs[dateKey][sportId]?.note || '')
      };
      this.commit();
    }

    saveSportItem(item) {
      if (item.id) {
        const idx = this.state.sportsItems.findIndex((s) => s.id === item.id);
        if (idx !== -1) {
          this.state.sportsItems[idx] = {
            ...this.state.sportsItems[idx],
            name: item.name.trim(),
            icon: item.icon || '🏃‍♀️',
            target: Math.max(1, Number(item.target) || 30),
            unit: (item.unit || 'دقيقة').trim(),
            mode: item.mode || 'numeric'
          };
        }
      } else {
        this.state.sportsItems.push({
          id: uid('sp'),
          name: item.name.trim(),
          icon: item.icon || '🏃‍♀️',
          target: Math.max(1, Number(item.target) || 30),
          unit: (item.unit || 'دقيقة').trim(),
          mode: item.mode || 'numeric'
        });
      }
      this.commit();
    }

    deleteSportItem(id) {
      this.state.sportsItems = this.state.sportsItems.filter((s) => s.id !== id);
      this.commit();
    }

    // Worship Logs & Items CRUD (supports daily & weekly frequency)
    getWorshipLog(dateKey, worshipId) {
      const item = this.state.worshipItems.find((w) => w.id === worshipId);
      if (item && item.frequency === 'weekly') {
        const wkKey = getWeekKey(dateKey);
        return (this.state.weeklyWorshipLogs && this.state.weeklyWorshipLogs[wkKey] && this.state.weeklyWorshipLogs[wkKey][worshipId]) || { value: 0, done: false };
      }
      return (this.state.worshipLogs[dateKey] && this.state.worshipLogs[dateKey][worshipId]) || { value: 0, done: false };
    }

    setWorshipLog(dateKey, worshipId, { value, done }) {
      const item = this.state.worshipItems.find((w) => w.id === worshipId);
      const target = item ? item.target : 1;
      const numVal = Math.max(0, Number(value) || 0);
      const isDone = done !== undefined ? Boolean(done) : numVal >= target;

      if (item && item.frequency === 'weekly') {
        const wkKey = getWeekKey(dateKey);
        if (!this.state.weeklyWorshipLogs) this.state.weeklyWorshipLogs = {};
        if (!this.state.weeklyWorshipLogs[wkKey]) this.state.weeklyWorshipLogs[wkKey] = {};
        this.state.weeklyWorshipLogs[wkKey][worshipId] = {
          value: numVal,
          done: isDone
        };
      } else {
        if (!this.state.worshipLogs[dateKey]) this.state.worshipLogs[dateKey] = {};
        this.state.worshipLogs[dateKey][worshipId] = {
          value: numVal,
          done: isDone
        };
      }
      this.commit();
    }

    saveWorshipItem(item) {
      const freq = item.frequency === 'weekly' ? 'weekly' : 'daily';
      if (item.id) {
        const idx = this.state.worshipItems.findIndex((w) => w.id === item.id);
        if (idx !== -1) {
          this.state.worshipItems[idx] = {
            ...this.state.worshipItems[idx],
            name: item.name.trim(),
            icon: item.icon || '🕌',
            target: Math.max(1, Number(item.target) || 1),
            unit: (item.unit || 'مرة').trim(),
            mode: item.mode || 'boolean',
            frequency: freq
          };
        }
      } else {
        this.state.worshipItems.push({
          id: uid('wr'),
          name: item.name.trim(),
          icon: item.icon || '🕌',
          target: Math.max(1, Number(item.target) || 1),
          unit: (item.unit || 'مرة').trim(),
          mode: item.mode || 'boolean',
          frequency: freq
        });
      }
      this.commit();
    }

    deleteWorshipItem(id) {
      this.state.worshipItems = this.state.worshipItems.filter((w) => w.id !== id);
      this.commit();
    }

    // Tasks & Reminders CRUD + Smart Rollover
    getTasks() {
      return this.state.tasks || [];
    }

    getTaskById(id) {
      return (this.state.tasks || []).find((t) => t.id === id) || null;
    }

    addTask(taskInput) {
      const task = normalizeTask(taskInput);
      if (!this.state.tasks) this.state.tasks = [];
      this.state.tasks.unshift(task);
      this.commit();
      return task;
    }

    updateTask(id, updates) {
      if (!this.state.tasks) return null;
      const idx = this.state.tasks.findIndex((t) => t.id === id);
      if (idx === -1) return null;
      const current = this.state.tasks[idx];
      const merged = normalizeTask({
        ...current,
        ...updates,
        id: current.id,
        originalDueDate: updates.dueDate && updates.dueDate !== current.dueDate
          ? updates.dueDate
          : (updates.originalDueDate || current.originalDueDate || current.dueDate),
        rolledOverCount: updates.dueDate && updates.dueDate !== current.dueDate
          ? 0
          : (updates.rolledOverCount !== undefined ? updates.rolledOverCount : current.rolledOverCount),
        reminder: {
          ...current.reminder,
          ...(updates.reminder || {})
        },
        updatedAt: Date.now()
      });
      this.state.tasks[idx] = merged;
      this.commit();
      return merged;
    }

    deleteTask(id) {
      if (!this.state.tasks) return;
      this.state.tasks = this.state.tasks.filter((t) => t.id !== id);
      this.commit();
    }

    toggleTaskComplete(id) {
      const t = this.getTaskById(id);
      if (!t) return null;
      const nextCompleted = !t.completed;
      return this.updateTask(id, {
        completed: nextCompleted,
        completedAt: nextCompleted ? Date.now() : null,
        reminder: {
          ...t.reminder,
          snoozedUntil: nextCompleted ? null : t.reminder.snoozedUntil
        }
      });
    }

    duplicateTask(id, newDueDate) {
      const src = this.getTaskById(id);
      if (!src) return null;
      const todayKey = newDueDate || toDateKey(new Date());
      const copyId = uid('tsk');
      return this.addTask({
        id: copyId,
        title: src.title,
        notes: src.notes,
        dueDate: todayKey,
        originalDueDate: todayKey,
        dueTime: src.dueTime,
        priority: src.priority || 'medium',
        completed: false,
        completedAt: null,
        rolledOverCount: 0,
        reminder: {
          ...src.reminder,
          date: todayKey,
          startDate: todayKey,
          snoozedUntil: null,
          notificationId: hashNotificationId(copyId)
        }
      });
    }

    /**
     * Smart Rollover: Carries over incomplete past-due tasks to todayKey
     * without duplicating or deleting them, and keeps them incomplete until finished.
     */
    rolloverIncompleteTasks(todayKey) {
      const targetDay = todayKey || toDateKey(new Date());
      if (!Array.isArray(this.state.tasks) || this.state.tasks.length === 0) return 0;

      let count = 0;
      this.state.tasks = this.state.tasks.map((t) => {
        if (!t.completed && t.dueDate && t.dueDate < targetDay) {
          count += 1;
          return {
            ...t,
            originalDueDate: t.originalDueDate || t.dueDate,
            dueDate: targetDay,
            rolledOverCount: (t.rolledOverCount || 0) + 1,
            updatedAt: Date.now()
          };
        }
        return t;
      });

      if (count > 0) {
        this.commit();
      }
      return count;
    }

    setNotificationSound(toneId) {
      const valid = NOTIFICATION_TONES.some((t) => t.id === toneId);
      this.updateSettings({ notificationSound: valid ? toneId : 'tone_calm' });
    }

    // Reset & Backup
    clearAllToFresh() {
      const savedSettings = { ...this.state.settings };
      this.state = createEmptyState();
      this.state.settings = { ...this.state.settings, ...savedSettings };
      this.commit();
    }

    restoreDemoData() {
      const savedSettings = { ...this.state.settings };
      this.state = createSeedState();
      this.state.settings = { ...this.state.settings, ...savedSettings };
      this.commit();
    }

    exportJSON() {
      return JSON.stringify(this.state, null, 2);
    }

    importJSON(jsonStr) {
      const parsed = JSON.parse(jsonStr);
      if (!parsed || !parsed.expenseCategories || !parsed.sportsItems || !parsed.worshipItems) {
        throw new Error('ملف النسخة الاحتياطية غير صالح');
      }
      const { state } = migrateParsedState({
        ...createEmptyState(),
        ...parsed,
        version: 1
      });
      this.state = state;
      this.commit();
    }
  }

  global.YawmiyatiStore = {
    THEMES,
    AUTO_THEME,
    NOTIFICATION_TONES,
    NOTE_TAGS,
    TASK_PRIORITIES,
    toDateKey,
    parseDateKey,
    addDays,
    getWeekKey,
    hashNotificationId,
    normalizeNote,
    store: new Store()
  };
})(window);
