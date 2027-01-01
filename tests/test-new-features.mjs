import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const rootDir = process.cwd();

function createStoreContext(sharedLs = new Map()) {
  const windowObj = { localStorage: {
    getItem: (k) => (sharedLs.has(k) ? sharedLs.get(k) : null),
    setItem: (k, v) => sharedLs.set(k, String(v)),
    removeItem: (k) => sharedLs.delete(k)
  } };
  windowObj.window = windowObj;

  const ctx = vm.createContext({
    window: windowObj,
    localStorage: windowObj.localStorage,
    console,
    Date,
    Math,
    Intl,
    JSON,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Set,
    Map,
    Promise,
    setTimeout,
    clearTimeout
  });

  for (const file of ['js/store.js', 'js/notifications.js', 'js/analytics.js', 'js/charts.js', 'js/ui.js']) {
    const code = fs.readFileSync(path.join(rootDir, file), 'utf8');
    vm.runInContext(code, ctx, { filename: file });
  }

  return { windowObj, ls: sharedLs };
}

function createBackgroundsHarness(sharedLs = new Map(), { onLine = true, withCaches = false } = {}) {
  const images = [];
  const rootClasses = new Set();
  const rootStyleProps = new Map();

  const makeLayer = () => ({
    style: { backgroundImage: '' },
    classes: new Set(),
    classList: {
      add(c) { this._owner.classes.add(c); },
      remove(c) { this._owner.classes.delete(c); }
    },
    offsetWidth: 100
  });
  const layerA = makeLayer(); layerA.classList._owner = layerA;
  const layerB = makeLayer(); layerB.classList._owner = layerB;
  const layers = { bgLayerA: layerA, bgLayerB: layerB, bgScrim: { style: {} } };

  const windowObj = {
    localStorage: {
      getItem: (k) => (sharedLs.has(k) ? sharedLs.get(k) : null),
      setItem: (k, v) => sharedLs.set(k, String(v)),
      removeItem: (k) => sharedLs.delete(k)
    },
    addEventListener: () => {},
    navigator: { onLine }
  };
  windowObj.window = windowObj;

  const sandbox = {
    window: windowObj,
    navigator: windowObj.navigator,
    document: {
      documentElement: {
        style: { setProperty: (k, v) => rootStyleProps.set(k, v) },
        classList: {
          toggle: (c, force) => { if (force) rootClasses.add(c); else rootClasses.delete(c); },
          add: (c) => rootClasses.add(c),
          remove: (c) => rootClasses.delete(c),
          contains: (c) => rootClasses.has(c)
        }
      },
      getElementById: (id) => layers[id] || null
    },
    Image: class FakeImage {
      constructor() {
        this._src = '';
        images.push(this);
      }
      set src(val) { this._src = val; }
      get src() { return this._src; }
    },
    URL: { createObjectURL: () => 'blob:mock', revokeObjectURL: () => {} },
    setTimeout,
    clearTimeout,
    console,
    Math,
    Date,
    JSON,
    Number,
    String,
    Object,
    Array,
    Promise
  };

  if (withCaches) {
    const memCache = new Map();
    sandbox.caches = {
      open: async () => ({
        match: async (u) => memCache.get(String(u)) || undefined,
        put: async (u, r) => { memCache.set(String(u), r); },
        keys: async () => [...memCache.keys()].map((u) => ({ url: u })),
        delete: async (req) => memCache.delete(typeof req === 'string' ? req : req.url)
      })
    };
  }

  const ctx = vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(rootDir, 'js/backgrounds.js'), 'utf8'), ctx, { filename: 'js/backgrounds.js' });

  return {
    bg: windowObj.YawmiyatiBackgrounds,
    ls: sharedLs,
    images,
    layers,
    rootClasses,
    rootStyleProps
  };
}

async function flushMicrotasks() {
  await new Promise((r) => setTimeout(r, 5));
}

async function run() {
  // ==========================================================================
  // 1. Notes CRUD, ordering, filters & persistence
  // ==========================================================================
  {
    const { windowObj, ls } = createStoreContext();
    const { store, NOTE_TAGS, toDateKey, addDays } = windowObj.YawmiyatiStore;
    const baseDay = toDateKey(new Date());
    const dA = addDays(baseDay, 10);
    const dB = addDays(baseDay, 15);
    assert.ok(store.getNotes().length >= 2, 'Seed state includes starter diary notes');
    assert.ok(NOTE_TAGS.includes('يوميات') && NOTE_TAGS.includes('امتنان'));

    const initialCount = store.getNotes().length;
    const n1 = store.addNote({ title: '  يوم هادئ  ', text: '  شربت قهوتي على البلكونة ☕  ', tag: 'يوميات', date: dA });
    const n2 = store.addNote({ title: 'فكرة جديدة', text: 'عمل مشروع صغير', tag: 'أفكار', date: dB });
    const n3 = store.addNote({ title: '', text: 'شكرًا على نعمة الصحة', tag: 'امتنان', date: dA });

    assert.equal(n1.title, 'يوم هادئ', 'Title is trimmed');
    assert.equal(n1.text, 'شربت قهوتي على البلكونة ☕', 'Text is trimmed');
    assert.match(n1.time, /^\d{2}:\d{2}$/);
    assert.equal(store.getNotes().length, initialCount + 3);

    const allSorted = store.getNotes();
    assert.equal(allSorted[0].id, n2.id, 'Newest date note comes first');
    assert.equal(allSorted[1].id, n3.id, 'Same-date notes sorted by newest createdAt first');
    assert.equal(allSorted[2].id, n1.id);

    assert.equal(store.getNotesForDate(dA).length, 2);
    assert.equal(store.getNotesForDate(dA)[0].id, n3.id);
    assert.equal(store.getNoteById(n1.id).title, 'يوم هادئ');
    assert.equal(store.getNoteById('missing_id'), null);

    // Tag validation falls back to 'يوميات'
    const badTag = store.addNote({ text: 'بدون وسوم صالحة', tag: 'غير معروف', date: addDays(baseDay, 11) });
    assert.equal(badTag.tag, 'يوميات');

    // Update note
    const updated = store.updateNote(n1.id, { text: 'قهوة المساء على البلكونة', tag: 'أفكار' });
    assert.equal(updated.text, 'قهوة المساء على البلكونة');
    assert.equal(updated.tag, 'أفكار');
    assert.equal(updated.title, 'يوم هادئ', 'Unchanged fields merge cleanly');
    assert.equal(store.updateNote('nonexistent', { text: 'x' }), null);

    // Simulate full browser restart (fresh JS context sharing the same localStorage)
    const reloaded = createStoreContext(ls);
    const rStore = reloaded.windowObj.YawmiyatiStore.store;
    assert.equal(rStore.getNotes().length, initialCount + 4, 'Notes survive reload from localStorage');
    assert.equal(rStore.getNoteById(n1.id).text, 'قهوة المساء على البلكونة');

    // Export / Import round-trip
    const exported = rStore.exportJSON();
    const parsed = JSON.parse(exported);
    assert.ok(Array.isArray(parsed.notes) && parsed.notes.length === initialCount + 4);

    rStore.deleteNote(n2.id);
    assert.equal(rStore.getNoteById(n2.id), null);
    rStore.importJSON(exported);
    assert.equal(rStore.getNoteById(n2.id)?.text, 'عمل مشروع صغير', 'Imported backup restores deleted notes');

    // Import legacy backup without notes key
    const legacy = { ...JSON.parse(exported) };
    delete legacy.notes;
    legacy.settings = { ...legacy.settings, theme: 'dark-emerald' };
    rStore.importJSON(JSON.stringify(legacy));
    assert.deepEqual(Array.from(rStore.getNotes()), [], 'Legacy backup without notes gets empty notes array');
    assert.equal(rStore.getState().settings.theme, 'dark-emerald');

    // Legacy body field accepted by normalizeNote
    assert.equal(windowObj.YawmiyatiStore.normalizeNote({ body: 'نص قديم' }).text, 'نص قديم');

    // clearAllToFresh & restoreDemoData
    store.clearAllToFresh();
    assert.deepEqual(Array.from(store.getNotes()), [], 'Fresh page clears notes cleanly');
    store.restoreDemoData();
    assert.ok(store.getNotes().length >= 2, 'Restore demo restores sample diary notes');
  }
  console.log('✔ Suite 1: Notes CRUD, sorting, filtering & persistence passed');

  // ==========================================================================
  // 2. Task priorities + theme auto + migration of old states
  // ==========================================================================
  {
    const { windowObj, ls } = createStoreContext();
    const { store } = windowObj.YawmiyatiStore;

    const tDefault = store.addTask({ title: 'مهمة بدون أولوية', dueDate: '2027-01-05' });
    assert.equal(tDefault.priority, 'medium', 'Default priority is medium');

    const tHigh = store.addTask({ title: 'مهمة مهمة', dueDate: '2027-01-05', priority: 'high' });
    const tLow = store.addTask({ title: 'مهمة هادئة', dueDate: '2027-01-05', priority: 'low' });
    const tInvalid = store.addTask({ title: 'أولوية خاطئة', dueDate: '2027-01-05', priority: 'urgent' });
    assert.equal(tHigh.priority, 'high');
    assert.equal(tLow.priority, 'low');
    assert.equal(tInvalid.priority, 'medium', 'Invalid priority falls back to medium');

    store.updateTask(tHigh.id, { title: 'تعديل العنوان فقط' });
    assert.equal(store.getTaskById(tHigh.id).priority, 'high', 'Priority preserved on partial update');
    store.updateTask(tLow.id, { priority: 'high' });
    assert.equal(store.getTaskById(tLow.id).priority, 'high');

    const dup = store.duplicateTask(tLow.id, '2027-01-06');
    assert.equal(dup.priority, 'high', 'Duplicate preserves priority');

    store.setTheme('auto');
    assert.equal(store.getState().settings.theme, 'auto');
    store.setTheme('dark-aurora');
    assert.equal(store.getState().settings.theme, 'dark-aurora');

    // Reload preserves theme & task priorities
    const reloaded = createStoreContext(ls).windowObj.YawmiyatiStore.store;
    assert.equal(reloaded.getTaskById(tLow.id).priority, 'high');
    assert.equal(reloaded.getState().settings.theme, 'dark-aurora');

    // Legacy state migration: missing notes/priority + invalid theme + clamp overlay
    const legacyRaw = JSON.parse(ls.get('yawmiyati_app_state_v1'));
    delete legacyRaw.notes;
    delete legacyRaw.tasks[0].priority;
    legacyRaw.settings.theme = 'neon-cyber';
    legacyRaw.settings.bgOverlayStrength = 999;
    ls.set('yawmiyati_app_state_v1', JSON.stringify(legacyRaw));
    const migrated = createStoreContext(ls).windowObj.YawmiyatiStore.store;
    assert.ok(Array.isArray(migrated.getNotes()), 'Migration creates notes array');
    assert.equal(migrated.getTasks()[0].priority, 'medium', 'Migration adds default priority to old tasks');
    assert.equal(migrated.getState().settings.theme, 'light-frosted', 'Unknown theme falls back');
    assert.equal(migrated.getState().settings.bgOverlayStrength, 92, 'Overlay strength clamped to 92');

    migrated.setTheme('auto');
    const reAuto = createStoreContext(ls).windowObj.YawmiyatiStore.store;
    assert.equal(reAuto.getState().settings.theme, 'auto', 'Auto theme survives migration on reload');
  }
  console.log('✔ Suite 2: Task priorities, auto theme & state migration passed');

  // ==========================================================================
  // 3. Daily background stability, upgrade-once, offline fallback & cycling
  // ==========================================================================
  {
    const sharedLs = new Map();
    let settingsRef = { dailyBgEnabled: true, bgOverlayStrength: 62 };
    const h1 = createBackgroundsHarness(sharedLs, { onLine: true });
    h1.bg.init({ getSettings: () => settingsRef });
    assert.ok(h1.bg.isInitialized(), 'Background manager initialized');
    assert.ok(h1.layers.bgLayerA.style.backgroundImage.includes('./assets/backgrounds/bg-'), 'Local photo shown immediately on first paint');

    const storedDay1 = JSON.parse(sharedLs.get('yawmiyati_daily_bg_v1'));
    assert.ok(storedDay1.date, 'Daily entry has a date key');
    assert.equal(storedDay1.upgraded, false);

    // Remote image finishes loading -> upgraded once
    const remoteImgs1 = h1.images.filter((im) => im.src === storedDay1.remoteUrl);
    assert.ok(remoteImgs1.length >= 1, 'Remote HD preload started');
    remoteImgs1[0].onload();
    await flushMicrotasks();

    const afterUpgrade = JSON.parse(sharedLs.get('yawmiyati_daily_bg_v1'));
    assert.equal(afterUpgrade.upgraded, true);
    assert.equal(afterUpgrade.remoteUrl, storedDay1.remoteUrl, 'Remote URL never changes after upgrade');
    assert.equal(afterUpgrade.localUrl, storedDay1.localUrl);

    // Simulate browser refresh (brand new JS context + fresh DOM, same localStorage)
    const h2 = createBackgroundsHarness(sharedLs, { onLine: true });
    h2.bg.init({ getSettings: () => settingsRef });
    await flushMicrotasks();
    const storedAfterRefresh = JSON.parse(sharedLs.get('yawmiyati_daily_bg_v1'));
    assert.equal(storedAfterRefresh.date, storedDay1.date);
    assert.equal(storedAfterRefresh.remoteUrl, storedDay1.remoteUrl, 'Refresh shows exact same remote image URL');
    assert.equal(storedAfterRefresh.localUrl, storedDay1.localUrl, 'Refresh keeps same local fallback');
    assert.equal(storedAfterRefresh.upgraded, true, 'Refresh does not reset upgrade flag');

    // Repeated applyForDate calls on same day keep it fixed
    h2.bg.applyForDate(storedDay1.date);
    h2.bg.applyForDate(storedDay1.date);
    assert.equal(JSON.parse(sharedLs.get('yawmiyati_daily_bg_v1')).remoteUrl, storedDay1.remoteUrl);

    // Cycling changes photo but keeps same date & persists for the rest of the day
    const cycled = h2.bg.cycleTodayBackground();
    assert.equal(cycled.date, storedDay1.date);
    assert.ok(cycled.localUrl !== storedDay1.localUrl || cycled.remoteUrl !== storedDay1.remoteUrl, 'Cycle selects a different photo');
    const persistedCycle = JSON.parse(sharedLs.get('yawmiyati_daily_bg_v1'));
    assert.equal(persistedCycle.localUrl, cycled.localUrl);

    const h3 = createBackgroundsHarness(sharedLs, { onLine: false });
    h3.bg.init({ getSettings: () => settingsRef });
    await flushMicrotasks();
    assert.equal(JSON.parse(sharedLs.get('yawmiyati_daily_bg_v1')).localUrl, cycled.localUrl, 'Offline refresh keeps cycled choice');

    // Simulate next calendar day
    const tomorrow = '2099-05-20';
    h3.bg.applyForDate(tomorrow);
    const dayAfterEntry = JSON.parse(sharedLs.get('yawmiyati_daily_bg_v1'));
    assert.equal(dayAfterEntry.date, tomorrow, 'New day generates a new daily background entry');
    h3.bg.applyForDate(tomorrow);
    assert.equal(JSON.parse(sharedLs.get('yawmiyati_daily_bg_v1')).remoteUrl, dayAfterEntry.remoteUrl, 'New day entry is also stable on repeated calls');

    // Overlay strength mapping & clamping
    h3.bg.setOverlayStrength(25);
    assert.equal(Number(h3.rootStyleProps.get('--bg-scrim-opacity')), 0.45);
    h3.bg.setOverlayStrength(92);
    assert.equal(Number(h3.rootStyleProps.get('--bg-scrim-opacity')), 1);
    h3.bg.setOverlayStrength(-10);
    assert.equal(Number(h3.rootStyleProps.get('--bg-scrim-opacity')), 0.45);
    h3.bg.setOverlayStrength(500);
    assert.equal(Number(h3.rootStyleProps.get('--bg-scrim-opacity')), 1);

    // Enable / disable background visibility
    settingsRef = { ...settingsRef, dailyBgEnabled: false };
    h3.bg.applyVisibility();
    assert.ok(h3.rootClasses.has('bg-disabled'), 'bg-disabled class applied when disabled');
    settingsRef = { ...settingsRef, dailyBgEnabled: true };
    h3.bg.applyVisibility();
    assert.ok(!h3.rootClasses.has('bg-disabled'), 'bg-disabled removed when enabled again');

    // Remote failure keeps local background intact without throwing
    const failLs = new Map();
    const hf = createBackgroundsHarness(failLs, { onLine: true });
    hf.bg.init({ getSettings: () => settingsRef });
    for (const im of hf.images) {
      if (im.onerror) im.onerror();
    }
    assert.equal(hf.bg.getCurrentMeta().source, 'local', 'Falls back cleanly to local photo when remote fails');
  }
  console.log('✔ Suite 3: Daily background stability, offline fallback & controls passed');

  // ==========================================================================
  // 4. UI templates render cleanly & escape user HTML
  // ==========================================================================
  {
    const { windowObj } = createStoreContext();
    const UI = windowObj.YawmiyatiUI;
    const { store, toDateKey } = windowObj.YawmiyatiStore;
    const today = toDateKey(new Date());

    store.updateSettings({ theme: 'auto' });
    store.setTheme('auto');

    const baseUi = {
      todayKey: today,
      selectedDate: today,
      activePeriod: 'weekly',
      compFilter: 'all',
      trendMetric: 'worship',
      taskFilter: 'today',
      notesFilter: 'all',
      notesQuery: '',
      notifPermission: 'granted'
    };

    const dash = UI.renderDashboard(baseUi);
    for (const cls of ['dash-hero', 'bento-progress', 'bento-tasks-mini', 'bento-focus', 'bento-notes', 'bento-upcoming', 'quick-shortcuts', 'التقارير والمقارنات الدورية']) {
      assert.ok(dash.includes(cls), `Dashboard includes ${cls}`);
    }
    assert.ok(!dash.includes('NaN'), 'Dashboard contains no NaN');

    const note = store.addNote({ title: 'اختبار', text: '<img src=x onerror=alert(1)> سطر جديد', tag: 'مهم', date: today });
    const notesHtml = UI.renderNotes(baseUi);
    assert.ok(!notesHtml.includes('<img src=x'), 'Notes HTML escapes raw user HTML');
    assert.ok(notesHtml.includes('&lt;img src=x'), 'Notes HTML contains escaped user text');
    assert.ok(notesHtml.includes('noteComposerForm') && notesHtml.includes('notesSearchInput'));

    const noteModal = UI.renderModalNoteForm(note, today);
    assert.ok(noteModal.includes('data-form-type="note"') && noteModal.includes(note.id));
    assert.ok(!noteModal.includes('<img src=x'));

    const taskModal = UI.renderModalTaskForm(null, today, false);
    assert.ok(taskModal.includes('name="priority"') && taskModal.includes('priority-selector-row'));
    assert.ok(taskModal.includes('value="high"') && taskModal.includes('value="low"'));

    const tasksHtml = UI.renderTasks(baseUi);
    assert.ok(tasksHtml.includes('task-prio-badge') && tasksHtml.includes('priority-medium'));

    const settingsHtml = UI.renderSettings(baseUi);
    for (const id of ['data-select-theme="auto"', 'settingDailyBgEnabled', 'settingBgOverlay', 'bgOverlayValue']) {
      assert.ok(settingsHtml.includes(id), `Settings includes ${id}`);
    }

    for (const fn of ['renderExpenses', 'renderSports', 'renderWorship']) {
      const html = UI[fn](baseUi);
      assert.ok(html.length > 100 && !html.includes('NaN'), `${fn} renders without NaN`);
    }
    assert.ok(UI.renderQuickAddChooser().includes('data-action="quick-note"'));
  }
  console.log('✔ Suite 4: UI template rendering & XSS escaping passed');

  // ==========================================================================
  // 5. Service Worker precache integrity (no missing local files)
  // ==========================================================================
  {
    const swCode = fs.readFileSync(path.join(rootDir, 'sw.js'), 'utf8');
    assert.ok(swCode.includes("yawmiyati-daily-bg-v1"), 'SW activate preserves daily background cache');
    const listMatch = swCode.match(/const ASSETS_TO_CACHE = \[([\s\S]*?)\];/);
    assert.ok(listMatch, 'ASSETS_TO_CACHE list found');
    const urls = [...listMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
    assert.ok(urls.length >= 40, 'Precache covers fonts, backgrounds, css, js and sounds');
    for (const u of urls) {
      if (u === './') {
        assert.ok(fs.existsSync(path.join(rootDir, 'index.html')));
        continue;
      }
      const rel = u.replace(/^\.\//, '');
      assert.ok(fs.existsSync(path.join(rootDir, rel)), `Precached asset exists on disk: ${u}`);
    }

    // Every font in fonts.css and every local bg in backgrounds.js is precached
    const fontsCss = fs.readFileSync(path.join(rootDir, 'css/fonts.css'), 'utf8');
    for (const m of fontsCss.matchAll(/\.\.\/([^)]+\.woff2)/g)) {
      assert.ok(urls.includes(`./${m[1]}`), `Font precached: ${m[1]}`);
    }
    const bgJs = fs.readFileSync(path.join(rootDir, 'js/backgrounds.js'), 'utf8');
    for (const m of bgJs.matchAll(/'\.\/(assets\/backgrounds\/bg-\d+\.jpg)'/g)) {
      assert.ok(urls.includes(`./${m[1]}`), `Local background precached: ${m[1]}`);
    }

    // index.html loads local stylesheets & scripts
    const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
    for (const asset of ['./css/fonts.css', './css/styles.css', './css/warm-glass.css', './js/backgrounds.js', './js/ui.js', './js/app.js']) {
      assert.ok(indexHtml.includes(`"${asset}"`), `index.html references ${asset}`);
      assert.ok(urls.includes(asset), `${asset} is precached`);
    }
    assert.ok(!indexHtml.includes('fonts.googleapis.com'), 'No external Google Fonts dependency in index.html');
  }
  console.log('✔ Suite 5: Service Worker precache integrity passed');

  console.log('\nALL 5 NEW-FEATURE TEST SUITES PASSED!');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
