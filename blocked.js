// ================================================================
// background.js — Guardian Rabbit Service Worker
// ================================================================

// ---------- install / update ----------
chrome.runtime.onInstalled.addListener(async () => {
  const d = await chrome.storage.local.get(['sites','schedules','isActive','unlockAttempts']);
  await chrome.storage.local.set({
    sites:          d.sites          ?? [],
    schedules:      d.schedules      ?? [],
    isActive:       d.isActive       ?? false,
    unlockAttempts: d.unlockAttempts ?? 0
  });
  // Create alarm only on install (avoid duplicates)
  chrome.alarms.create('tick', { periodInMinutes: 1 });
  await syncRules();
});

// ---------- alarm ----------
chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === 'tick') syncRules();
});

// ================================================================
// Message handler
// IMPORTANT: must return true synchronously to keep channel open
// ================================================================
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    try {
      switch (msg.type) {

        case 'GET_STATUS': {
          const d = await chrome.storage.local.get(['isActive','unlockAttempts']);
          sendResponse({
            ok:      true,
            isActive: d.isActive       ?? false,
            attempts: d.unlockAttempts ?? 0
          });
          break;
        }

        case 'TOGGLE_BLOCK': {
          const result = await handleToggle(msg.enable, msg.force ?? false);
          sendResponse(result);
          break;
        }

        case 'UPDATE_RULES':
        case 'CHECK_SCHEDULE': {
          await syncRules();
          sendResponse({ ok: true });
          break;
        }

        case 'URL_CHANGED': {
          const d2 = await chrome.storage.local.get(['isActive', 'sites']);
          if (!d2.isActive) { sendResponse({}); break; }
          const url  = new URL(msg.url);
          const host = url.hostname.replace(/^www\./, '');
          const isBlocked = (d2.sites || []).some(s => host === s || host.endsWith('.' + s));
          if (isBlocked) {
            sendResponse({ redirect: chrome.runtime.getURL('blocked.html') + '?site=' + encodeURIComponent(host) });
          } else {
            sendResponse({});
          }
          break;
        }

        default:
          sendResponse({ ok: false, error: 'unknown type' });
      }
    } catch (err) {
      console.error('[GR] handler error:', err);
      sendResponse({ ok: false, error: String(err) });
    }
  })();
  return true; // keep message channel open for async sendResponse
});

// ================================================================
// handleToggle
// ================================================================
async function handleToggle(enable, force) {
  const d         = await chrome.storage.local.get(['isActive','unlockAttempts','schedules']);
  const schedules = d.schedules ?? [];

  // --- ENABLE ---
  if (enable) {
    await chrome.storage.local.set({ isActive: true, unlockAttempts: 0 });
    await syncRules();
    return { ok: true, isActive: true };
  }

  // --- DISABLE ---
  // "inWindow" = true when: no schedules exist (always-on) OR inside a schedule window
  const inWindow = schedules.length === 0 ? true : inScheduleNow(schedules);

  if (inWindow && !force) {
    const attempts = (d.unlockAttempts ?? 0) + 1;
    await chrome.storage.local.set({ unlockAttempts: attempts });
    if (attempts <= 3) {
      return { ok: true, needsConfirmation: true, attempts };
    }
    // 3rd attempt: fall through and allow disable
  }

  await chrome.storage.local.set({ isActive: false, unlockAttempts: 0 });
  await syncRules();
  return { ok: true, isActive: false };
}

// ================================================================
// syncRules — rewrites declarativeNetRequest rules from scratch
// ================================================================
async function syncRules() {
  const d         = await chrome.storage.local.get(['sites','isActive','schedules']);
  const isActive  = d.isActive  ?? false;
  const sites     = d.sites     ?? [];
  const schedules = d.schedules ?? [];

  let shouldBlock = false;
  if (isActive) {
    shouldBlock = schedules.length === 0
      ? true                        // no schedules → block 24/7
      : inScheduleNow(schedules);   // respect schedule windows
  }

  // Remove all existing dynamic rules first
  const existing  = await chrome.declarativeNetRequest.getDynamicRules();
  const removeIds = existing.map(r => r.id);

  const addRules = [];
  if (shouldBlock) {
    sites.forEach((raw, i) => {
      const domain = raw
        .replace(/^https?:\/\//i, '')
        .replace(/^www\./i,       '')
        .replace(/\/.*$/,         '')
        .toLowerCase()
        .trim();
      if (!domain) return;

      addRules.push({
        id:       i + 1,
        priority: 1,
        action: {
          type: 'redirect',
          redirect: {
            url: chrome.runtime.getURL('blocked.html')
                 + '?site=' + encodeURIComponent(domain)
          }
        },
        condition: {
          urlFilter:     `||${domain}^`,
          resourceTypes: ['main_frame']
        }
      });
    });
  }

  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: removeIds,
    addRules
  });

  console.log(
    `[GR] syncRules | active=${isActive} shouldBlock=${shouldBlock} rules=${addRules.length}`
  );
}

// ================================================================
// inScheduleNow
// ================================================================
function inScheduleNow(schedules) {
  const now     = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const nowDay  = now.getDay();

  for (const s of schedules) {
    if (!s.enabled) continue;

    const [sh, sm] = s.startTime.split(':').map(Number);
    const [eh, em] = s.endTime.split(':').map(Number);
    const start    = sh * 60 + sm;
    const end      = eh * 60 + em;

    const dayOk = !s.days || s.days.length === 0 || s.days.includes(nowDay);
    if (!dayOk) continue;

    if (start <= end) {
      if (nowMins >= start && nowMins < end) return true;
    } else {
      // overnight e.g. 22:00 → 06:00
      if (nowMins >= start || nowMins < end) return true;
    }
  }
  return false;
}