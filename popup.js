// ================================================================
// popup.js — Guardian Rabbit
// ================================================================

let pendingEnable = false;

document.addEventListener('DOMContentLoaded', async () => {
  setupTabs();
  await loadSites();
  await loadSchedules();
  await refreshStatus();

  // Main toggle
  document.getElementById('mainToggle').addEventListener('change', e => {
    const enable = e.target.checked;
    e.target.checked = !enable; // revert visually — background confirms
    pendingEnable = enable;
    doToggle(enable, false);
  });

  // Modal: stay blocked
  document.getElementById('btnStay').addEventListener('click', () => {
    closeModal();
    showToast('Good choice! Stay focused!');
  });

  // Modal: confirm unlock
  document.getElementById('btnConfirm').addEventListener('click', () => {
    closeModal();
    doToggle(pendingEnable, true);
  });
});

// ================================================================
// Toggle
// ================================================================
function doToggle(enable, force) {
  sendMsg({ type: 'TOGGLE_BLOCK', enable, force }, res => {
    if (!res) { showToast('❌ Extension error. Try reloading.'); return; }

    if (res.needsConfirmation) {
      showModal(res.attempts);
    } else {
      applyUI(res.isActive);
      showToast(res.isActive
        ? '🐰 Guardian Rabbit is now active!'
        : '🔓 Unblocked.');
    }
  });
}

function refreshStatus() {
  sendMsg({ type: 'GET_STATUS' }, res => {
    if (res) applyUI(res.isActive);
  });
}

function applyUI(isActive) {
  document.getElementById('mainToggle').checked = isActive;
  document.getElementById('statusBadge').textContent = isActive ? 'ACTIVE' : 'INACTIVE';
  document.getElementById('statusBadge').className   = 'status-badge ' + (isActive ? 'active' : 'inactive');
  document.getElementById('toggleSub').textContent   = isActive
    ? 'The guardian rabbit is blocking websites'
    : 'Enable to block websites.';
}

// ================================================================
// Modal
// ================================================================
function showModal(attempts) {
  const msgs = [
    "The rabbit will be sad if you abandon your good habits now...",
    "You've made it this far! Are you really sure? Your future self will thank you...",
    "The rabbit is very disappointed."
  ];
  document.getElementById('modalBody').textContent = msgs[Math.min(attempts - 1, 2)];
  for (let i = 1; i <= 3; i++) {
    document.getElementById('dot' + i).classList.toggle('filled', i <= attempts);
  }
  document.getElementById('modalOverlay').classList.add('show');
}

function closeModal() {
  document.getElementById('modalOverlay').classList.remove('show');
}

// ================================================================
// Sites
// ================================================================
async function loadSites() {
  const d = await chrome.storage.local.get('sites');
  renderSites(d.sites || []);
}

function renderSites(sites) {
  const list = document.getElementById('sitesList');
  if (!sites.length) {
    list.innerHTML = '<div class="empty-state">No sites added yet 🐇</div>';
    return;
  }
  list.innerHTML = sites.map((s, i) => `
    <div class="site-item">
      <span class="site-name">${s}</span>
      <button class="btn-remove" data-i="${i}">Remove</button>
    </div>`).join('');
  list.querySelectorAll('.btn-remove').forEach(btn =>
    btn.addEventListener('click', () => removeSite(+btn.dataset.i))
  );
}

document.getElementById('addSiteBtn').addEventListener('click', addSite);
document.getElementById('siteInput').addEventListener('keydown', e => {
  if (e.key === 'Enter') addSite();
});

async function addSite() {
  const input  = document.getElementById('siteInput');
  const value  = input.value.trim().toLowerCase()
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i,       '')
    .replace(/\/.*$/,         '');

  if (!value) return;

  const d     = await chrome.storage.local.get('sites');
  const sites = d.sites || [];
  if (sites.includes(value)) { showToast('⚠️ Site already in list!'); return; }

  sites.push(value);
  await chrome.storage.local.set({ sites });
  renderSites(sites);
  input.value = '';
  sendMsg({ type: 'UPDATE_RULES' });
  showToast('✅ Site added!');
}

async function removeSite(index) {
  const d     = await chrome.storage.local.get('sites');
  const sites = d.sites || [];
  sites.splice(index, 1);
  await chrome.storage.local.set({ sites });
  renderSites(sites);
  sendMsg({ type: 'UPDATE_RULES' });
  showToast('🗑️ Site removed');
}

// ================================================================
// Schedules
// ================================================================
async function loadSchedules() {
  const d = await chrome.storage.local.get('schedules');
  renderSchedules(d.schedules || []);
}

function renderSchedules(schedules) {
  const list     = document.getElementById('schedulesList');
  const dayNames = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

  if (!schedules.length) {
    list.innerHTML = '<div class="empty-state" style="padding:10px 0;">No schedules — blocks 24h when active 🕐</div>';
    return;
  }

  list.innerHTML = schedules.map((s, i) => {
    const days = s.days?.length
      ? s.days.sort().map(d => dayNames[d]).join(', ')
      : 'Every day';
    return `
      <div class="saved-schedule">
        <div>
          <div class="sched-time">${s.startTime} → ${s.endTime}</div>
          <div class="sched-days">${days}</div>
        </div>
        <div class="sched-toggle">
          <label class="toggle-switch" style="width:38px;height:22px;">
            <input type="checkbox" class="sched-enabled" data-i="${i}" ${s.enabled ? 'checked' : ''}>
            <span class="slider"></span>
          </label>
          <button class="btn-remove" data-i="${i}">✕</button>
        </div>
      </div>`;
  }).join('');

  list.querySelectorAll('.sched-enabled').forEach(cb =>
    cb.addEventListener('change', async () => {
      const d = await chrome.storage.local.get('schedules');
      d.schedules[+cb.dataset.i].enabled = cb.checked;
      await chrome.storage.local.set({ schedules: d.schedules });
      sendMsg({ type: 'CHECK_SCHEDULE' });
    })
  );
  list.querySelectorAll('.btn-remove').forEach(btn =>
    btn.addEventListener('click', () => removeSchedule(+btn.dataset.i))
  );
}

document.getElementById('addScheduleBtn').addEventListener('click', () => {
  document.getElementById('scheduleForm').style.display    = 'block';
  document.getElementById('addScheduleBtn').style.display  = 'none';
  document.querySelectorAll('.day-btn').forEach(b => {
    b.classList.toggle('selected', +b.dataset.day >= 1 && +b.dataset.day <= 5);
  });
});

document.getElementById('cancelSchedule').addEventListener('click', () => {
  document.getElementById('scheduleForm').style.display    = 'none';
  document.getElementById('addScheduleBtn').style.display  = 'block';
});

document.querySelectorAll('.day-btn').forEach(b =>
  b.addEventListener('click', () => b.classList.toggle('selected'))
);

document.getElementById('saveSchedule').addEventListener('click', async () => {
  const startTime = document.getElementById('startTime').value;
  const endTime   = document.getElementById('endTime').value;
  const days      = [...document.querySelectorAll('.day-btn.selected')].map(b => +b.dataset.day);

  if (!startTime || !endTime) { showToast('⚠️ Set the times!'); return; }

  const d         = await chrome.storage.local.get('schedules');
  const schedules = d.schedules || [];
  schedules.push({ startTime, endTime, days, enabled: true });
  await chrome.storage.local.set({ schedules });

  renderSchedules(schedules);
  document.getElementById('scheduleForm').style.display    = 'none';
  document.getElementById('addScheduleBtn').style.display  = 'block';
  document.getElementById('startTime').value = '09:00';
  document.getElementById('endTime').value   = '18:00';
  document.querySelectorAll('.day-btn').forEach(b => {
    b.classList.toggle('selected', +b.dataset.day >= 1 && +b.dataset.day <= 5);
  });

  sendMsg({ type: 'CHECK_SCHEDULE' });
  showToast('⏰ Schedule saved!');
});

async function removeSchedule(index) {
  const d         = await chrome.storage.local.get('schedules');
  const schedules = d.schedules || [];
  schedules.splice(index, 1);
  await chrome.storage.local.set({ schedules });
  renderSchedules(schedules);
  showToast('🗑️ Schedule removed');
}

// ================================================================
// Tabs
// ================================================================
function setupTabs() {
  document.querySelectorAll('.tab').forEach(tab =>
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById('tab-' + tab.dataset.tab).classList.add('active');
    })
  );
}

// ================================================================
// Toast
// ================================================================
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2200);
}

// ================================================================
// sendMsg — safe wrapper for chrome.runtime.sendMessage
// ================================================================
function sendMsg(msg, cb) {
  try {
    chrome.runtime.sendMessage(msg, res => {
      if (chrome.runtime.lastError) {
        // Service worker was asleep and didn't respond — ignore
        console.warn('[GR popup]', chrome.runtime.lastError.message);
        if (cb) cb(null);
        return;
      }
      if (cb) cb(res);
    });
  } catch (e) {
    console.error('[GR popup] sendMessage threw:', e);
    if (cb) cb(null);
  }
}