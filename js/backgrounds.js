/**
 * backgrounds.js
 * Daily Nature Background Manager (Glossy Glassmorphism backdrop).
 * - Changes automatically once per day (keyed by local YYYY-MM-DD).
 * - Stays 100% fixed on refreshes during the same day (persisted in localStorage).
 * - Instant offline local photo shown immediately; upgrades smoothly (crossfade)
 *   to a high-resolution remote nature photo when online and caches it for offline use.
 * - Graceful warm gradient fallback + adjustable scrim overlay for text readability.
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'yawmiyati_daily_bg_v1';
  const HISTORY_KEY = 'yawmiyati_daily_bg_history_v1';
  const BG_CACHE_NAME = 'yawmiyati-daily-bg-v1';

  // 14 bundled high-quality nature photos (always available offline, precached by SW)
  const LOCAL_POOL = [
    { local: './assets/backgrounds/bg-01.jpg', label: 'كثبان الصحراء الذهبية', category: 'desert' },
    { local: './assets/backgrounds/bg-02.jpg', label: 'ضباب الجبال الهادئ', category: 'mountains' },
    { local: './assets/backgrounds/bg-03.jpg', label: 'شاطئ البحر الفيروزي', category: 'sea' },
    { local: './assets/backgrounds/bg-04.jpg', label: 'قمم الجبال الشامخة', category: 'mountains' },
    { local: './assets/backgrounds/bg-05.jpg', label: 'غروب البحيرة الساحر', category: 'sunset' },
    { local: './assets/backgrounds/bg-06.jpg', label: 'سحر الطبيعة الجبلية', category: 'mountains' },
    { local: './assets/backgrounds/bg-07.jpg', label: 'سحب الغروب الدرامية', category: 'sky' },
    { local: './assets/backgrounds/bg-08.jpg', label: 'شروق الصباح الدافئ', category: 'sunrise' },
    { local: './assets/backgrounds/bg-09.jpg', label: 'أشعة الشمس في الغابة', category: 'nature' },
    { local: './assets/backgrounds/bg-10.jpg', label: 'أمواج البحر الهادئة', category: 'sea' },
    { local: './assets/backgrounds/bg-11.jpg', label: 'رمال الغروب الدافئة', category: 'desert' },
    { local: './assets/backgrounds/bg-12.jpg', label: 'عمارة عصرية فاخرة', category: 'arch' },
    { local: './assets/backgrounds/bg-13.jpg', label: 'سماء الليل والجبال', category: 'night' },
    { local: './assets/backgrounds/bg-14.jpg', label: 'هدوء الشاطئ عند الغروب', category: 'beach' }
  ];

  // 31 curated remote Unsplash nature photos + 14 local -> over a month without repeating
  const REMOTE_CANDIDATES = [
    { id: 'photo-1509316785289-025f5b846b35', label: 'كثبان الصحراء الذهبية' },
    { id: 'photo-1470071459604-3b5ec3a7fe05', label: 'ضباب الجبال الهادئ' },
    { id: 'photo-1507525428034-b723cf961d3e', label: 'شاطئ البحر الفيروزي' },
    { id: 'photo-1464822759023-fed622ff2c3b', label: 'قمم الجبال الشامخة' },
    { id: 'photo-1500530855697-b586d89ba3ee', label: 'غروب البحيرة الساحر' },
    { id: 'photo-1493246507139-91e8fad9978e', label: 'سحر الطبيعة الجبلية' },
    { id: 'photo-1504608524841-42fe6f032b4b', label: 'سحب الغروب الدرامية' },
    { id: 'photo-1470252649378-9c29740c9fa8', label: 'شروق الصباح الدافئ' },
    { id: 'photo-1441974231531-c6227db76b6e', label: 'أشعة الشمس في الغابة' },
    { id: 'photo-1518837695005-2083093ee35b', label: 'أمواج البحر الهادئة' },
    { id: 'photo-1473580044384-7ba9967e16a0', label: 'رمال الغروب الدافئة' },
    { id: 'photo-1511818966892-d7d671e672a2', label: 'عمارة عصرية فاخرة' },
    { id: 'photo-1519681393784-d120267933ba', label: 'سماء الليل والجبال' },
    { id: 'photo-1516410529446-2c777cb7366d', label: 'هدوء الشاطئ عند الغروب' },
    { id: 'photo-1469474968028-56623f02e42e', label: 'وادي الجبال عند الشروق' },
    { id: 'photo-1447752875215-b2761acb3c5d', label: 'ممر الغابة الساحر' },
    { id: 'photo-1472214103451-9374bd1c798e', label: 'سهول خضراء وسماء واسعة' },
    { id: 'photo-1501854140801-50d01698950b', label: 'تلال طبيعية متموجة' },
    { id: 'photo-1433086966358-54859d0ed716', label: 'شلال وسط الطبيعة' },
    { id: 'photo-1501785888041-af3ef285b470', label: 'بحيرة جبلية صافية' },
    { id: 'photo-1518495973542-4542c06a5843', label: 'ضوء الشمس بين الأوراق' },
    { id: 'photo-1475924156734-496f6cac6ec1', label: 'غروب ذهبي فوق السهول' },
    { id: 'photo-1495954484750-af469f2f9be5', label: 'سماء المساء الناعمة' },
    { id: 'photo-1518241353330-0f7941c2d9b5', label: 'هدوء الغابة الضبابية' },
    { id: 'photo-1510414842594-a61c69b5ae57', label: 'مياه البحر الكريستالية' },
    { id: 'photo-1519046904884-53103b34b206', label: 'رمال الشاطئ الذهبية' },
    { id: 'photo-1520250497591-112f2f40a3f4', label: 'إطلالة بحرية ساحرة' },
    { id: 'photo-1548013146-72479768bada', label: 'عمارة تاريخية مهيبة' },
    { id: 'photo-1518005020951-eccb494ad742', label: 'خطوط معمارية عصرية' },
    { id: 'photo-1486406146926-c627a92ad1ab', label: 'عمارة وزجاج السماء' },
    { id: 'photo-1499346030926-9a72daac6c63', label: 'سحب قطنية في السماء' }
  ];

  const REMOTE_POOL = REMOTE_CANDIDATES.map((item, idx) => ({
    id: item.id,
    label: item.label,
    localIndex: idx % LOCAL_POOL.length,
    url: `https://images.unsplash.com/${item.id}?auto=format&fit=crop&w=1600&q=80`
  }));

  let layerA = null;
  let layerB = null;
  let scrimEl = null;
  let activeLayer = null;
  let currentMeta = null;
  let currentObjectUrl = null;
  let loadToken = 0;
  let initialized = false;
  let settingsGetter = () => ({});
  let listeners = [];

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h >>> 0);
  }

  function localTodayKey() {
    const d = new Date();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${m}-${day}`;
  }

  function readStorage(key, fallback) {
    try {
      const raw = global.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      global.localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      /* storage full or unavailable - non-fatal */
    }
  }

  function pickDailyCandidate(dateKey) {
    const h = hashString(`yawmiyati-bg:${dateKey}`);
    const remoteIdx = h % REMOTE_POOL.length;
    const localIdx = Math.floor(h / REMOTE_POOL.length) % LOCAL_POOL.length;
    return makeCandidateEntry(dateKey, remoteIdx, localIdx, null);
  }

  function makeCandidateEntry(dateKey, remoteIdx, localIdx, customLocalIdx) {
    const remote = REMOTE_POOL[((remoteIdx % REMOTE_POOL.length) + REMOTE_POOL.length) % REMOTE_POOL.length];
    const effLocalIdx = customLocalIdx !== null && customLocalIdx !== undefined
      ? customLocalIdx
      : (localIdx !== null && localIdx !== undefined ? localIdx : remote.localIndex);
    const local = LOCAL_POOL[effLocalIdx % LOCAL_POOL.length];

    return {
      date: dateKey,
      remoteId: remote.id,
      remoteIndex: ((remoteIdx % REMOTE_POOL.length) + REMOTE_POOL.length) % REMOTE_POOL.length,
      localIndex: effLocalIdx % LOCAL_POOL.length,
      localUrl: local.local,
      remoteUrl: remote.url,
      label: customLocalIdx !== null && customLocalIdx !== undefined ? local.label : remote.label,
      upgraded: false,
      manual: customLocalIdx !== null && customLocalIdx !== undefined
    };
  }

  function getTodayEntry(dateKey, createIfMissing = true) {
    const key = dateKey || localTodayKey();
    const saved = readStorage(STORAGE_KEY, null);

    if (saved && saved.date === key && saved.localUrl) {
      // Same day: return exact stored entry untouched so refresh never changes it
      return saved;
    }

    if (!createIfMissing) return saved || pickDailyCandidate(key);

    const history = readStorage(HISTORY_KEY, []);
    const recentIds = Array.isArray(history) ? history.slice(-24) : [];
    const h = hashString(`yawmiyati-bg:${key}`);
    let candidate = pickDailyCandidate(key);

    // Avoid repeating recent remote photos when an alternative exists
    let guard = 0;
    while (recentIds.includes(candidate.remoteId) && guard < REMOTE_POOL.length) {
      const nextIdx = (candidate.remoteIndex + 1) % REMOTE_POOL.length;
      candidate = makeCandidateEntry(key, nextIdx, (candidate.localIndex + 1) % LOCAL_POOL.length, null);
      guard++;
    }

    writeStorage(STORAGE_KEY, candidate);
    writeStorage(HISTORY_KEY, [...recentIds.slice(-40), candidate.remoteId]);
    return candidate;
  }

  function setOverlayStrength(strength) {
    const pct = Math.max(25, Math.min(92, Number(strength) || 62));
    // Map 25..92 -> scrim opacity 0.45..1.0
    const opacity = 0.45 + ((pct - 25) / 67) * 0.55;
    document.documentElement.style.setProperty('--bg-scrim-opacity', opacity.toFixed(3));
  }

  function isBgEnabled() {
    const s = settingsGetter() || {};
    return s.dailyBgEnabled !== false;
  }

  function applyVisibility() {
    const root = document.documentElement;
    root.classList.toggle('bg-disabled', !isBgEnabled());
  }

  function showImage(url, immediate = false, labelOverride) {
    if (!url || !layerA || !layerB) return;
    const nextLayer = activeLayer === layerA ? layerB : layerA;
    const prevLayer = activeLayer;

    if (immediate || !prevLayer) {
      nextLayer.style.backgroundImage = `url("${url}")`;
      nextLayer.classList.add('visible');
      if (prevLayer) prevLayer.classList.remove('visible');
      activeLayer = nextLayer;
      currentMeta = currentMeta || {};
      currentMeta.displayedUrl = url;
      if (labelOverride) currentMeta.label = labelOverride;
      notifyListeners();
      return;
    }

    // Preload before crossfading so there is never a blank flash
    const probe = new Image();
    probe.onload = () => {
      if (!layerA || !layerB) return;
      const target = activeLayer === layerA ? layerB : layerA;
      const old = activeLayer;
      target.style.backgroundImage = `url("${url}")`;
      // Force reflow so transition always runs smoothly
      void target.offsetWidth;
      target.classList.add('visible');
      if (old) old.classList.remove('visible');
      activeLayer = target;
      if (currentMeta) currentMeta.displayedUrl = url;
      if (labelOverride && currentMeta) currentMeta.label = labelOverride;
      notifyListeners();
    };
    probe.onerror = () => {
      // Keep existing background and fallback gradient intact
    };
    probe.src = url;
  }

  function notifyListeners() {
    const snapshot = getCurrentMeta();
    listeners.forEach((fn) => {
      try { fn(snapshot); } catch (e) { /* ignore */ }
    });
  }

  async function tryCacheRemote(entry) {
    if (!('caches' in global)) return false;
    try {
      const cache = await global.caches.open(BG_CACHE_NAME);
      const hit = await cache.match(entry.remoteUrl);
      if (hit) return true;
      const resp = await fetch(entry.remoteUrl, { mode: 'cors' });
      if (resp && resp.ok) {
        await cache.put(entry.remoteUrl, resp.clone());
        // Prune older cached backgrounds (keep last 5)
        const keys = await cache.keys();
        if (keys.length > 5) {
          for (const req of keys.slice(0, keys.length - 5)) {
            await cache.delete(req);
          }
        }
        return true;
      }
    } catch (e) {
      /* offline or cache quota error - local bundled photo is already visible */
    }
    return false;
  }

  async function getCachedObjectUrl(url) {
    if (!('caches' in global)) return null;
    try {
      const cache = await global.caches.open(BG_CACHE_NAME);
      const hit = await cache.match(url);
      if (!hit) return null;
      const blob = await hit.blob();
      return URL.createObjectURL(blob);
    } catch (e) {
      return null;
    }
  }

  function applyForDate(dateKey, opts = {}) {
    if (!layerA || !layerB) return;
    const key = dateKey || localTodayKey();
    const entry = getTodayEntry(key);
    const localLabel = LOCAL_POOL[entry.localIndex % LOCAL_POOL.length].label;
    const token = ++loadToken;

    currentMeta = {
      date: key,
      label: localLabel,
      localUrl: entry.localUrl,
      remoteUrl: entry.remoteUrl,
      source: 'local',
      displayedUrl: entry.localUrl
    };

    // 1. Show local bundled photo immediately (offline-first, zero flicker)
    if (!opts.keepCurrent) {
      showImage(entry.localUrl, !activeLayer, localLabel);
    }

    // 2. Resolve today's fixed photo deterministically:
    // If remote HD was already chosen for today, reload THAT exact URL (from Cache API
    // or browser HTTP cache) so refreshing never reverts to a different picture.
    if (entry.upgraded) {
      // Immediate local fallback underneath while cache/HTTP cache resolves
      showImage(entry.localUrl, true, localLabel);

      getCachedObjectUrl(entry.remoteUrl).then((objUrl) => {
        if (token !== loadToken) {
          if (objUrl) URL.revokeObjectURL(objUrl);
          return;
        }
        if (objUrl && currentMeta) {
          if (currentObjectUrl) {
            const old = currentObjectUrl;
            setTimeout(() => URL.revokeObjectURL(old), 1800);
          }
          currentObjectUrl = objUrl;
          currentMeta.source = 'cached';
          showImage(objUrl, false, entry.label);
        }
      });

      if (typeof navigator === 'undefined' || navigator.onLine !== false) {
        const img = new Image();
        img.onload = () => {
          if (token !== loadToken || !isBgEnabled() || !currentMeta) return;
          currentMeta.source = 'remote';
          showImage(entry.remoteUrl, false, entry.label);
        };
        img.src = entry.remoteUrl;
      }
      return;
    }

    // First load of the day: local photo is already on screen; upgrade once to remote HD
    if (!isBgEnabled()) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    const img = new Image();
    img.onload = () => {
      if (token !== loadToken || !isBgEnabled() || !currentMeta) return;
      entry.upgraded = true;
      entry.label = REMOTE_POOL[entry.remoteIndex].label;
      writeStorage(STORAGE_KEY, entry);
      currentMeta.source = 'remote';
      showImage(entry.remoteUrl, false, entry.label);
      tryCacheRemote(entry);
    };
    img.src = entry.remoteUrl;
  }

  function cycleTodayBackground() {
    const key = localTodayKey();
    const entry = getTodayEntry(key);
    // Advance both pools deterministically so each click gives a distinct new photo
    const nextRemoteIdx = (entry.remoteIndex + 1) % REMOTE_POOL.length;
    const nextLocalIdx = (entry.localIndex + 1) % LOCAL_POOL.length;
    const next = makeCandidateEntry(key, nextRemoteIdx, nextLocalIdx, nextLocalIdx);
    const localLabel = LOCAL_POOL[nextLocalIdx].label;
    // Allow HD remote upgrade for the newly selected photo when online
    next.upgraded = false;
    next.manual = true;
    next.label = REMOTE_POOL[nextRemoteIdx].label;
    writeStorage(STORAGE_KEY, next);

    // Show new local photo instantly
    ++loadToken;
    currentMeta = {
      date: key,
      label: localLabel,
      localUrl: next.localUrl,
      remoteUrl: next.remoteUrl,
      source: 'local',
      displayedUrl: next.localUrl
    };
    showImage(next.localUrl, false, localLabel);

    if (typeof navigator === 'undefined' || navigator.onLine !== false) {
      const token = loadToken;
      const img = new Image();
      img.onload = () => {
        if (token !== loadToken || !isBgEnabled() || !currentMeta) return;
        next.upgraded = true;
        writeStorage(STORAGE_KEY, next);
        currentMeta.source = 'remote';
        showImage(next.remoteUrl, false, next.label);
        tryCacheRemote(next);
      };
      img.src = next.remoteUrl;
    }

    notifyListeners();
    return next;
  }

  function init({ getSettings } = {}) {
    if (typeof getSettings === 'function') settingsGetter = getSettings;
    layerA = document.getElementById('bgLayerA');
    layerB = document.getElementById('bgLayerB');
    scrimEl = document.getElementById('bgScrim');
    if (!layerA || !layerB) return;

    const s = settingsGetter() || {};
    setOverlayStrength(s.bgOverlayStrength !== undefined ? s.bgOverlayStrength : 62);
    applyVisibility();
    applyForDate(localTodayKey(), { immediate: true });

    global.addEventListener('online', () => {
      // If today's photo is still the local fallback, try the HD remote now
      const entry = getTodayEntry(localTodayKey());
      if (!isBgEnabled()) return;
      if (entry.upgraded && currentMeta && currentMeta.source === 'local') {
        getCachedObjectUrl(entry.remoteUrl).then((u) => { if (u) showImage(u, false, entry.label); });
      } else if (!entry.upgraded) {
        applyForDate(localTodayKey());
      }
    });

    initialized = true;
  }

  function getCurrentMeta() {
    return currentMeta || getTodayEntry(localTodayKey());
  }

  global.YawmiyatiBackgrounds = {
    LOCAL_POOL,
    REMOTE_POOL,
    init,
    applyForDate,
    cycleTodayBackground,
    setOverlayStrength,
    applyVisibility,
    getCurrentMeta,
    isInitialized: () => initialized,
    subscribe: (fn) => {
      listeners.push(fn);
      return () => { listeners = listeners.filter((f) => f !== fn); };
    }
  };
})(window);
