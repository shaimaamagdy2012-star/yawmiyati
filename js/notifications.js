/**
 * notifications.js
 * Real mobile Local Notifications, Sound Preview, Repeat Scheduling, and Snooze engine.
 * - Uses @capacitor/local-notifications on Android & iOS (works when app is closed / after reboot).
 * - Provides graceful Web Notification + foreground timer + HTML5 audio fallback in browsers.
 */
(function (global) {
  'use strict';

  const { NOTIFICATION_TONES, toDateKey, parseDateKey, store } = global.YawmiyatiStore;

  const ACTION_TYPE_ID = 'TASK_REMINDER_ACTIONS';
  const SNOOZE_ID_OFFSET = 100000000;
  const SNOOZE_MINUTES_MAP = {
    snooze_5: 5,
    snooze_10: 10,
    snooze_15: 15,
    snooze_60: 60
  };

  let initialized = false;
  let webInterval = null;
  let activeAudio = null;
  let firedWebKeys = new Set();
  let onForegroundAlertCallback = null;

  function getPlugin() {
    if (global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.LocalNotifications) {
      return global.Capacitor.Plugins.LocalNotifications;
    }
    return null;
  }

  function getPlatform() {
    if (global.Capacitor && typeof global.Capacitor.getPlatform === 'function') {
      return global.Capacitor.getPlatform();
    }
    return 'web';
  }

  function isNative() {
    return Boolean(
      global.Capacitor &&
      typeof global.Capacitor.isNativePlatform === 'function' &&
      global.Capacitor.isNativePlatform()
    );
  }

  function getToneMeta(toneId) {
    return NOTIFICATION_TONES.find((t) => t.id === toneId) || NOTIFICATION_TONES[0];
  }

  /**
   * Plays a calm preview of the selected notification tone in-app / browser.
   */
  function previewTone(toneId) {
    const tone = getToneMeta(toneId);
    try {
      if (activeAudio) {
        activeAudio.pause();
        activeAudio.currentTime = 0;
      }
      const AudioCtor = global.Audio || (typeof Audio !== 'undefined' ? Audio : null);
      if (!AudioCtor) return false;
      activeAudio = new AudioCtor(`./assets/sounds/${tone.file}`);
      activeAudio.volume = 0.85;
      const playPromise = activeAudio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch((err) => {
          console.warn('Audio preview blocked or failed:', err);
        });
      }
      return true;
    } catch (err) {
      console.warn('Preview tone error:', err);
      return false;
    }
  }

  async function checkPermissions() {
    const plugin = getPlugin();
    if (plugin && isNative()) {
      try {
        const res = await plugin.checkPermissions();
        return res.display || 'prompt';
      } catch (err) {
        console.warn('Native checkPermissions failed:', err);
        return 'denied';
      }
    }
    if ('Notification' in global) {
      return global.Notification.permission; // 'granted' | 'denied' | 'default'
    }
    return 'unsupported';
  }

  async function requestPermissions() {
    const plugin = getPlugin();
    if (plugin && isNative()) {
      try {
        const res = await plugin.requestPermissions();
        const status = res.display || 'denied';
        if (status === 'granted' && getPlatform() === 'android' && typeof plugin.checkExactNotificationSetting === 'function') {
          try {
            const exact = await plugin.checkExactNotificationSetting();
            if (exact && exact.exact_alarm !== 'granted' && typeof plugin.changeExactNotificationSetting === 'function') {
              // Helpful prompt on Android 12+ if exact alarms need user toggle
              console.info('Exact alarm setting status:', exact.exact_alarm);
            }
          } catch (_) {}
        }
        return status;
      } catch (err) {
        console.warn('Native requestPermissions failed:', err);
        return 'denied';
      }
    }
    if ('Notification' in global) {
      try {
        return await global.Notification.requestPermission();
      } catch (err) {
        console.warn('Web Notification requestPermission failed:', err);
        return 'denied';
      }
    }
    return 'unsupported';
  }

  async function setupChannelsAndActions() {
    const plugin = getPlugin();
    if (!plugin || !isNative()) return;

    const platform = getPlatform();
    try {
      await plugin.registerActionTypes({
        types: [
          {
            id: ACTION_TYPE_ID,
            actions: [
              { id: 'snooze_5', title: 'بعد 5 دقائق' },
              { id: 'snooze_10', title: 'بعد 10 دقائق' },
              { id: 'snooze_15', title: 'بعد 15 دقيقة' },
              { id: 'snooze_60', title: 'بعد ساعة' }
            ]
          }
        ]
      });
    } catch (err) {
      console.warn('registerActionTypes failed:', err);
    }

    if (platform === 'android' && typeof plugin.createChannel === 'function') {
      for (const tone of NOTIFICATION_TONES) {
        try {
          await plugin.createChannel({
            id: tone.channelId,
            name: `تذكيرات يوميّاتي - ${tone.name}`,
            description: tone.desc,
            importance: 4,
            visibility: 1,
            sound: tone.id, // Android res/raw/<name> without extension
            vibration: true
          });
        } catch (err) {
          console.warn('createChannel failed for', tone.id, err);
        }
      }
    }
  }

  /**
   * Computes the next scheduled Date object for a task reminder (used by UI & web scheduler).
   */
  function computeNextReminderDate(task, nowMs = Date.now()) {
    if (!task || task.completed || !task.reminder || !task.reminder.enabled) return null;
    const rem = task.reminder;

    if (rem.snoozedUntil && rem.snoozedUntil > nowMs) {
      return new Date(rem.snoozedUntil);
    }

    const baseDateStr = rem.repeat === 'none' ? rem.date : (rem.startDate || rem.date || task.dueDate);
    if (!baseDateStr) return null;
    const base = parseDateKey(baseDateStr);
    base.setHours(Number(rem.hour) || 0, Number(rem.minute) || 0, 0, 0);

    if (rem.repeat === 'none') {
      return base.getTime() > nowMs ? base : null;
    }

    if (!rem.repeatActive) return null;

    if (base.getTime() > nowMs) {
      return base;
    }

    const candidate = new Date(base.getTime());
    if (rem.repeat === 'daily') {
      while (candidate.getTime() <= nowMs) {
        candidate.setDate(candidate.getDate() + 1);
      }
      return candidate;
    }
    if (rem.repeat === 'weekly') {
      while (candidate.getTime() <= nowMs) {
        candidate.setDate(candidate.getDate() + 7);
      }
      return candidate;
    }
    if (rem.repeat === 'monthly') {
      const targetDay = base.getDate();
      while (candidate.getTime() <= nowMs) {
        candidate.setMonth(candidate.getMonth() + 1);
        const daysInMonth = new Date(candidate.getFullYear(), candidate.getMonth() + 1, 0).getDate();
        candidate.setDate(Math.min(targetDay, daysInMonth));
      }
      return candidate;
    }
    return null;
  }

  function buildCapacitorSchedule(task) {
    const rem = task.reminder;
    const todayKey = toDateKey(new Date());
    const startStr = rem.startDate || rem.date || task.dueDate;
    const startDateObj = parseDateKey(startStr);
    startDateObj.setHours(Number(rem.hour) || 0, Number(rem.minute) || 0, 0, 0);

    if (rem.repeat === 'none') {
      const targetObj = parseDateKey(rem.date || task.dueDate);
      targetObj.setHours(Number(rem.hour) || 0, Number(rem.minute) || 0, 0, 0);
      if (targetObj.getTime() <= Date.now()) return null;
      return {
        at: targetObj,
        allowWhileIdle: true
      };
    }

    if (!rem.repeatActive) return null;

    // If startDate is in the future, schedule exact start occurrence first so it never triggers early
    if (startStr > todayKey) {
      return {
        at: startDateObj,
        allowWhileIdle: true
      };
    }

    if (rem.repeat === 'daily') {
      return {
        on: { hour: Number(rem.hour) || 0, minute: Number(rem.minute) || 0 },
        every: 'day',
        allowWhileIdle: true
      };
    }

    if (rem.repeat === 'weekly') {
      // Capacitor weekday: 1 (Sunday) .. 7 (Saturday)
      const capWeekday = startDateObj.getDay() + 1;
      return {
        on: { weekday: capWeekday, hour: Number(rem.hour) || 0, minute: Number(rem.minute) || 0 },
        every: 'week',
        allowWhileIdle: true
      };
    }

    if (rem.repeat === 'monthly') {
      return {
        on: { day: startDateObj.getDate(), hour: Number(rem.hour) || 0, minute: Number(rem.minute) || 0 },
        every: 'month',
        allowWhileIdle: true
      };
    }

    return null;
  }

  /**
   * Synchronizes all task reminders with native LocalNotifications (respecting iOS 64-limit).
   */
  async function syncAllReminders() {
    const plugin = getPlugin();
    if (!plugin || !isNative()) return;

    const state = store.getState();
    const tone = getToneMeta(state.settings.notificationSound);
    const platform = getPlatform();
    const soundProp = platform === 'ios' ? tone.file : tone.id;

    try {
      const perm = await checkPermissions();
      if (perm !== 'granted') return;

      // Clear existing scheduled notifications managed by the app to prevent ghost duplicates
      const pending = await plugin.getPending();
      if (pending && Array.isArray(pending.notifications) && pending.notifications.length > 0) {
        await plugin.cancel({
          notifications: pending.notifications.map((n) => ({ id: n.id }))
        });
      }

      if (state.settings.notificationsEnabled === false) return;

      const toSchedule = [];
      const tasks = store.getTasks();

      for (const task of tasks) {
        if (task.completed || !task.reminder || !task.reminder.enabled) continue;
        const baseId = Number(task.reminder.notificationId);
        const snoozeId = baseId + SNOOZE_ID_OFFSET;

        // Schedule active snooze if still in the future
        if (task.reminder.snoozedUntil && task.reminder.snoozedUntil > Date.now()) {
          toSchedule.push({
            id: snoozeId,
            title: `⏰ تذكير مؤجل: ${task.title}`,
            body: task.notes || 'حان موعد مهمتك المؤجلة في يوميّاتي',
            schedule: { at: new Date(task.reminder.snoozedUntil), allowWhileIdle: true },
            sound: soundProp,
            channelId: tone.channelId,
            actionTypeId: ACTION_TYPE_ID,
            extra: { taskId: task.id, isSnooze: true }
          });
        }

        const scheduleObj = buildCapacitorSchedule(task);
        if (scheduleObj) {
          toSchedule.push({
            id: baseId,
            title: `📌 ${task.title}`,
            body: task.notes || 'تذكير مهمة من تطبيق يوميّاتي',
            schedule: scheduleObj,
            sound: soundProp,
            channelId: tone.channelId,
            actionTypeId: ACTION_TYPE_ID,
            extra: { taskId: task.id, isSnooze: false }
          });
        }
      }

      // iOS caps pending local notifications at 64
      const capped = platform === 'ios' ? toSchedule.slice(0, 60) : toSchedule;
      if (capped.length > 0) {
        await plugin.schedule({ notifications: capped });
      }
    } catch (err) {
      console.warn('syncAllReminders error:', err);
    }
  }

  /**
   * Snoozes a task reminder for `minutes` (5, 10, 15, 60) without unintended duplicates.
   */
  async function snoozeTask(taskId, minutes) {
    const task = store.getTaskById(taskId);
    if (!task) return null;

    const mins = Math.max(1, Number(minutes) || 5);
    const snoozeAt = new Date(Date.now() + mins * 60 * 1000);
    const updated = store.updateTask(taskId, {
      reminder: {
        ...task.reminder,
        enabled: true,
        snoozedUntil: snoozeAt.getTime()
      }
    });

    const plugin = getPlugin();
    if (plugin && isNative() && updated) {
      const state = store.getState();
      const tone = getToneMeta(state.settings.notificationSound);
      const platform = getPlatform();
      const baseId = Number(updated.reminder.notificationId);
      const snoozeId = baseId + SNOOZE_ID_OFFSET;

      try {
        // Cancel previous snooze AND non-repeating base notification to avoid unintended duplicates
        const cancelList = [{ id: snoozeId }];
        if (updated.reminder.repeat === 'none') {
          cancelList.push({ id: baseId });
        }
        await plugin.cancel({ notifications: cancelList });

        await plugin.schedule({
          notifications: [
            {
              id: snoozeId,
              title: `⏰ تذكير مؤجل: ${updated.title}`,
              body: updated.notes || 'حان موعد مهمتك المؤجلة في يوميّاتي',
              schedule: { at: snoozeAt, allowWhileIdle: true },
              sound: platform === 'ios' ? tone.file : tone.id,
              channelId: tone.channelId,
              actionTypeId: ACTION_TYPE_ID,
              extra: { taskId: updated.id, isSnooze: true }
            }
          ]
        });
      } catch (err) {
        console.warn('Native snooze schedule error:', err);
      }
    }

    return snoozeAt;
  }

  function checkWebReminders() {
    if (isNative()) return;
    const state = store.getState();
    if (state.settings.notificationsEnabled === false) return;

    const now = Date.now();
    const nowDate = new Date(now);
    const todayKey = toDateKey(nowDate);
    const curHour = nowDate.getHours();
    const curMinute = nowDate.getMinutes();

    for (const task of store.getTasks()) {
      if (task.completed || !task.reminder || !task.reminder.enabled) continue;
      const rem = task.reminder;

      // Check snooze first
      if (rem.snoozedUntil && now >= rem.snoozedUntil && now - rem.snoozedUntil < 60000) {
        const sKey = `snooze_${task.id}_${rem.snoozedUntil}`;
        if (!firedWebKeys.has(sKey)) {
          firedWebKeys.add(sKey);
          store.updateTask(task.id, { reminder: { ...rem, snoozedUntil: null } });
          triggerWebNotification(task, true);
        }
        continue;
      }

      // Check regular time match within current minute
      if (rem.hour !== curHour || rem.minute !== curMinute) continue;

      let matchesToday = false;
      if (rem.repeat === 'none') {
        matchesToday = rem.date === todayKey;
      } else if (rem.repeatActive) {
        const startStr = rem.startDate || rem.date || task.dueDate;
        if (todayKey >= startStr) {
          if (rem.repeat === 'daily') {
            matchesToday = true;
          } else if (rem.repeat === 'weekly') {
            matchesToday = parseDateKey(startStr).getDay() === nowDate.getDay();
          } else if (rem.repeat === 'monthly') {
            matchesToday = parseDateKey(startStr).getDate() === nowDate.getDate();
          }
        }
      }

      if (matchesToday) {
        const fKey = `${task.id}_${todayKey}_${curHour}_${curMinute}`;
        if (!firedWebKeys.has(fKey)) {
          firedWebKeys.add(fKey);
          triggerWebNotification(task, false);
        }
      }
    }
  }

  function triggerWebNotification(task, isSnooze) {
    const state = store.getState();
    previewTone(state.settings.notificationSound);

    if ('Notification' in global && global.Notification.permission === 'granted') {
      try {
        const notif = new global.Notification(
          isSnooze ? `⏰ تذكير مؤجل: ${task.title}` : `📌 ${task.title}`,
          {
            body: task.notes || 'حان موعد مهمتك في يوميّاتي',
            icon: './assets/icon-192.png'
          }
        );
        notif.onclick = () => {
          global.focus();
          if (onForegroundAlertCallback) onForegroundAlertCallback(task);
        };
      } catch (err) {
        console.warn('Web Notification show failed:', err);
      }
    }

    if (onForegroundAlertCallback) {
      onForegroundAlertCallback(task);
    }
  }

  async function init({ onForegroundAlert } = {}) {
    onForegroundAlertCallback = onForegroundAlert || null;
    if (initialized) return;
    initialized = true;

    const plugin = getPlugin();
    if (plugin && isNative()) {
      await setupChannelsAndActions();
      try {
        plugin.addListener('localNotificationActionPerformed', async (event) => {
          const actionId = event.actionId;
          const taskId = event.notification && event.notification.extra && event.notification.extra.taskId;
          if (!taskId) return;

          if (SNOOZE_MINUTES_MAP[actionId]) {
            await snoozeTask(taskId, SNOOZE_MINUTES_MAP[actionId]);
          } else {
            const task = store.getTaskById(taskId);
            if (task && onForegroundAlertCallback) {
              onForegroundAlertCallback(task);
            }
          }
        });
      } catch (err) {
        console.warn('addListener failed:', err);
      }
      await syncAllReminders();
    } else {
      webInterval = setInterval(checkWebReminders, 15000);
      setTimeout(checkWebReminders, 1500);
    }
  }

  global.YawmiyatiNotifications = {
    ACTION_TYPE_ID,
    SNOOZE_MINUTES_MAP,
    getToneMeta,
    previewTone,
    checkPermissions,
    requestPermissions,
    computeNextReminderDate,
    syncAllReminders,
    snoozeTask,
    init,
    isNative
  };
})(window);
