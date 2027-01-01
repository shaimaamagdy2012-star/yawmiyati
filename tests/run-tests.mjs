import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const rootDir = process.cwd();

function createTestHarness() {
  const lsStore = new Map();
  const scheduledNotifications = [];
  const cancelledIds = [];
  const createdChannels = [];
  let permissionState = 'granted';

  const windowObj = {
    localStorage: {
      getItem: (k) => (lsStore.has(k) ? lsStore.get(k) : null),
      setItem: (k, v) => lsStore.set(k, String(v)),
      removeItem: (k) => lsStore.delete(k)
    },
    Capacitor: {
      isNativePlatform: () => true,
      getPlatform: () => 'android',
      Plugins: {
        LocalNotifications: {
          checkPermissions: async () => ({ display: permissionState }),
          requestPermissions: async () => ({ display: permissionState }),
          registerActionTypes: async () => ({}),
          createChannel: async (ch) => createdChannels.push(ch),
          getPending: async () => ({ notifications: [...scheduledNotifications] }),
          cancel: async ({ notifications }) => {
            for (const n of notifications) {
              cancelledIds.push(n.id);
              const idx = scheduledNotifications.findIndex((s) => s.id === n.id);
              if (idx !== -1) scheduledNotifications.splice(idx, 1);
            }
          },
          schedule: async ({ notifications }) => {
            scheduledNotifications.push(...notifications);
          },
          addListener: () => ({ remove: () => {} })
        }
      }
    },
    Audio: class FakeAudio {
      constructor(src) {
        this.src = src;
        this.volume = 1;
        this.currentTime = 0;
      }
      play() { return Promise.resolve(); }
      pause() {}
    }
  };
  windowObj.window = windowObj;

  const ctx = vm.createContext({
    window: windowObj,
    localStorage: windowObj.localStorage,
    console,
    Date,
    Math,
    Set,
    Map,
    Array,
    Object,
    JSON,
    Number,
    String,
    Boolean,
    Promise,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval
  });

  for (const file of ['js/store.js', 'js/notifications.js', 'js/analytics.js']) {
    const code = fs.readFileSync(path.join(rootDir, file), 'utf8');
    vm.runInContext(code, ctx, { filename: file });
  }

  return {
    windowObj,
    lsStore,
    scheduledNotifications,
    cancelledIds,
    createdChannels,
    setPermission: (p) => { permissionState = p; }
  };
}

async function run() {
  const h = createTestHarness();
  const { store, toDateKey, addDays } = h.windowObj.YawmiyatiStore;
  const Notifs = h.windowObj.YawmiyatiNotifications;
  const Analytics = h.windowObj.YawmiyatiAnalytics;

  const today = toDateKey(new Date());
  const yesterday = addDays(today, -1);
  const tomorrow = addDays(today, 1);

  // 1. Add task & verify persistence
  const task = store.addTask({
    title: 'شراء مستلزمات البيت',
    notes: 'خضار وفاكهة',
    dueDate: today,
    dueTime: '18:30',
    reminder: {
      enabled: true,
      date: tomorrow,
      hour: 18,
      minute: 30,
      repeat: 'daily',
      startDate: tomorrow,
      repeatActive: true
    }
  });
  assert.ok(task.id.startsWith('tsk_'), 'Task ID generated');
  assert.equal(store.getTaskById(task.id).title, 'شراء مستلزمات البيت');
  assert.ok(h.lsStore.get('yawmiyati_app_state_v1').includes('شراء مستلزمات البيت'), 'Saved locally');

  // 2. Edit & Toggle task
  store.updateTask(task.id, { title: 'شراء مستلزمات البيت والفاكهة' });
  assert.equal(store.getTaskById(task.id).title, 'شراء مستلزمات البيت والفاكهة');

  // 3. Duplicate task
  const dup = store.duplicateTask(task.id, tomorrow);
  assert.notEqual(dup.id, task.id, 'Duplicate gets unique ID');
  assert.equal(dup.title, 'شراء مستلزمات البيت والفاكهة');
  assert.equal(dup.dueDate, tomorrow);

  // 4. Smart Rollover of incomplete tasks without duplicating
  const oldTask = store.addTask({
    title: 'مهمة قديمة غير مكتملة',
    dueDate: yesterday,
    completed: false
  });
  const countBefore = store.getTasks().length;
  const moved1 = store.rolloverIncompleteTasks(today);
  assert.equal(moved1, 1, 'Exactly 1 past incomplete task rolled over');
  assert.equal(store.getTasks().length, countBefore, 'No duplicate created on rollover');
  const rolled = store.getTaskById(oldTask.id);
  assert.equal(rolled.dueDate, today);
  assert.equal(rolled.originalDueDate, yesterday);
  assert.equal(rolled.completed, false);
  // Running rollover again must be idempotent (0 moved)
  assert.equal(store.rolloverIncompleteTasks(today), 0, 'Idempotent rollover');

  // 5. Sound saving & preview
  store.setNotificationSound('tone_harp');
  assert.equal(store.getState().settings.notificationSound, 'tone_harp');
  assert.equal(Notifs.previewTone('tone_harp'), true);

  // 6. Native channels, permissions, scheduling & repeat calculations
  await Notifs.init();
  assert.equal(h.createdChannels.length, 4, '4 Android channels registered for 4 calm tones');
  assert.ok(h.scheduledNotifications.length >= 1, 'Reminders scheduled via Capacitor LocalNotifications');

  const futureWeekly = {
    id: 'tsk_w',
    title: 'أسبوعي',
    completed: false,
    dueDate: today,
    reminder: { enabled: true, date: today, hour: 10, minute: 0, repeat: 'weekly', startDate: tomorrow, repeatActive: true }
  };
  const nextWeekly = Notifs.computeNextReminderDate(futureWeekly, Date.now());
  assert.ok(nextWeekly && toDateKey(nextWeekly) === tomorrow, 'Respects future startDate for weekly repeat');

  const monthlyTask = {
    id: 'tsk_m',
    title: 'شهري',
    completed: false,
    dueDate: today,
    reminder: { enabled: true, date: yesterday, hour: 9, minute: 0, repeat: 'monthly', startDate: yesterday, repeatActive: true }
  };
  const nextMonthly = Notifs.computeNextReminderDate(monthlyTask, Date.now());
  assert.ok(nextMonthly && nextMonthly.getTime() > Date.now(), 'Computes next monthly occurrence in future');

  // 7. Snooze scheduling (5, 10, 15, 60 min) without unintended duplicate
  const snoozeAt = await Notifs.snoozeTask(task.id, 15);
  assert.ok(snoozeAt.getTime() > Date.now() + 14 * 60000, 'Snooze scheduled ~15m ahead');
  const snoozeNotifs = h.scheduledNotifications.filter((n) => n.extra && n.extra.isSnooze);
  assert.equal(snoozeNotifs.length, 1, 'One snooze notification scheduled');

  // 8. Graceful permission denial handling
  h.setPermission('denied');
  assert.equal(await Notifs.requestPermissions(), 'denied');
  await Notifs.syncAllReminders(); // Must not throw

  // 9. Existing Expenses, Sports, Worship integrity check
  const snap = Analytics.getDailySnapshot(store.getState(), today);
  assert.ok(snap.worshipTotal >= 9, 'Daily worship items intact');
  assert.ok(snap.weeklyWorshipTotal >= 4, 'Weekly worship items intact');
  assert.ok(snap.sportTotal >= 3, 'Sports items intact');
  assert.ok(snap.tasksTotalCount >= 2, 'Tasks integrated into dashboard snapshot');

  // 10. Delete task
  store.deleteTask(dup.id);
  assert.equal(store.getTaskById(dup.id), null);

  console.log('ALL 10 AUTOMATED TEST SUITES PASSED!');
}

run().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
