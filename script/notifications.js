import { supabase } from './supabase.js';

const student = (() => { try { return JSON.parse(localStorage.getItem('loggedInStudent') || 'null'); } catch { return null; } })();
if (!student?.id) throw new Error('Notification centre requires a signed-in student profile.');

const bell = document.getElementById('pp-notification-bell');
const count = document.getElementById('pp-notification-count');
if (!bell || !count) throw new Error('Notification centre controls are missing from the dashboard.');

const categories = {
  announcement: 'PrepPilot announcement',
  championship_reminder: 'Championship reminder',
  championship_update: 'Championship update',
  registration_confirmed: 'Registration confirmed',
  study_reminder: 'Study reminder',
  streak: 'Study streak',
  weekly_summary: 'Weekly progress',
  achievement: 'Achievement'
};

const inbox = document.createElement('dialog');
inbox.className = 'pp-notification-dialog';
inbox.setAttribute('aria-labelledby', 'pp-notification-title');
inbox.innerHTML = `<header class="pp-notification-heading"><div><p class="pp-notification-kicker">YOUR UPDATES</p><h2 id="pp-notification-title">Notifications</h2></div><button class="pp-icon-close" type="button" aria-label="Close notifications">×</button></header><div class="pp-notification-actions"><button type="button" class="pp-mark-all">Mark all read</button><button type="button" class="pp-open-preferences"><i data-lucide="settings-2"></i> Preferences</button></div><div class="pp-notification-list" aria-live="polite"><p class="pp-notification-loading">Loading your updates…</p></div>`;
document.body.append(inbox);

const preferences = document.createElement('dialog');
preferences.className = 'pp-notification-dialog pp-preferences-dialog';
preferences.setAttribute('aria-labelledby', 'pp-preferences-title');
preferences.innerHTML = `<header class="pp-notification-heading"><div><p class="pp-notification-kicker">MAKE IT YOURS</p><h2 id="pp-preferences-title">Notification preferences</h2></div><button class="pp-icon-close" type="button" aria-label="Close preferences">×</button></header><form class="pp-preferences-form"><fieldset><legend>What you’d like to hear about</legend><label class="pp-setting-row"><span><b>Championships</b><small>Announcements, registration and event updates</small></span><input name="championship_enabled" type="checkbox"></label><label class="pp-setting-row"><span><b>Study reminders</b><small>Practice activity and helpful study nudges</small></span><input name="study_enabled" type="checkbox"></label><label class="pp-setting-row"><span><b>Study streak</b><small>Encouragement based on your current activity</small></span><input name="streak_enabled" type="checkbox"></label><label class="pp-setting-row"><span><b>Weekly progress</b><small>A summary of your real completed activity</small></span><input name="weekly_summary_enabled" type="checkbox"></label></fieldset><fieldset><legend>When to remind you</legend><label class="pp-form-field">Preferred time<input name="preferred_time" type="time"></label><div class="pp-form-field"><span>Study days</span><div class="pp-days">${[['M',1],['T',2],['W',3],['T',4],['F',5],['S',6],['S',7]].map(([label, day]) => `<label><input type="checkbox" name="study_days" value="${day}"><span>${label}</span></label>`).join('')}</div><small>Choose at least one day.</small></div><div class="pp-form-grid"><label class="pp-form-field">Quiet hours start<input name="quiet_start" type="time"></label><label class="pp-form-field">Quiet hours end<input name="quiet_end" type="time"></label></div><label class="pp-form-field">Time zone<input name="timezone" maxlength="80" autocomplete="off"></label></fieldset><fieldset><legend>On this device</legend><label class="pp-setting-row"><span><b>In-app notifications</b><small>Show updates in your PrepPilot notification centre</small></span><input name="in_app_enabled" type="checkbox"></label><label class="pp-setting-row pp-push-setting"><span><b>Push notifications</b><small>Delivery setup is being added; enabling this preference alone does not subscribe the device.</small></span><input name="push_enabled" type="checkbox" disabled aria-describedby="pp-push-note"></label><p id="pp-push-note" class="pp-push-note">Push requires a secure device subscription and server-side delivery configuration.</p></fieldset><p class="pp-preferences-status" role="status" aria-live="polite"></p><button class="pp-save-preferences" type="submit">Save preferences</button></form>`;
document.body.append(preferences);

const form = preferences.querySelector('form');
const status = preferences.querySelector('.pp-preferences-status');
let cachedInbox = [];

function safeHref(value) {
  try {
    const url = new URL(value || '/dashboard.html', location.origin);
    return url.origin === location.origin && url.pathname.startsWith('/') ? url.pathname + url.search + url.hash : '/dashboard.html';
  } catch { return '/dashboard.html'; }
}
function refreshIcons() { if (window.lucide) window.lucide.createIcons(); }
function updateBadge(rows) {
  const unread = rows.filter(row => !row.read_at).length;
  count.hidden = unread === 0;
  count.textContent = unread > 9 ? '9+' : String(unread);
  bell.setAttribute('aria-label', unread ? `Open notifications, ${unread} unread` : 'Open notifications');
}
function buildNotification(row) {
  const item = document.createElement('article');
  item.className = `pp-notification-item${row.read_at ? '' : ' is-unread'}`;
  const text = document.createElement('div');
  const label = document.createElement('p'); label.className = 'pp-notification-category'; label.textContent = categories[row.category] || 'PrepPilot update';
  const title = document.createElement('h3'); title.textContent = row.title;
  const body = document.createElement('p'); body.className = 'pp-notification-body'; body.textContent = row.body;
  const time = document.createElement('time'); time.dateTime = row.created_at; time.textContent = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(row.created_at));
  text.append(label, title, body, time); item.append(text);
  if (!row.read_at) {
    const read = document.createElement('button'); read.type = 'button'; read.className = 'pp-mark-one'; read.textContent = 'Mark read';
    read.addEventListener('click', async () => {
      read.disabled = true;
      const { error } = await supabase.from('student_notifications').update({ read_at: new Date().toISOString() }).eq('id', row.id);
      if (error) { read.disabled = false; showStatus(inbox, 'Could not update this notification. Please retry.', true); return; }
      await loadInbox();
    });
    item.append(read);
  }
  const link = safeHref(row.href);
  if (link !== '/dashboard.html' || row.href === '/dashboard.html') {
    const open = document.createElement('a'); open.className = 'pp-notification-open'; open.href = link; open.textContent = 'Open';
    open.addEventListener('click', async () => {
      if (!row.read_at) await supabase.from('student_notifications').update({ read_at: new Date().toISOString() }).eq('id', row.id);
    });
    item.append(open);
  }
  return item;
}
function showStatus(dialog, message, isError = false) {
  let note = dialog.querySelector('.pp-live-status');
  if (!note) { note = document.createElement('p'); note.className = 'pp-live-status'; note.setAttribute('role', 'status'); dialog.append(note); }
  note.textContent = message; note.classList.toggle('is-error', isError);
}
async function loadInbox() {
  const list = inbox.querySelector('.pp-notification-list');
  list.replaceChildren(Object.assign(document.createElement('p'), { className: 'pp-notification-loading', textContent: 'Loading your updates…' }));
  const { data, error } = await supabase.from('student_notifications').select('id,category,title,body,href,created_at,read_at,expires_at').eq('student_id', student.id).order('created_at', { ascending: false }).limit(50);
  if (error) {
    list.replaceChildren(Object.assign(document.createElement('p'), { className: 'pp-notification-empty', textContent: 'Notifications are temporarily unavailable. Please try again later.' }));
    updateBadge(cachedInbox); return;
  }
  const now = Date.now();
  cachedInbox = (data || []).filter(row => !row.expires_at || new Date(row.expires_at).getTime() > now);
  updateBadge(cachedInbox);
  if (!cachedInbox.length) {
    list.replaceChildren(Object.assign(document.createElement('div'), { className: 'pp-notification-empty', textContent: 'You’re all caught up. New study and Championship updates will appear here.' }));
    return;
  }
  list.replaceChildren(...cachedInbox.map(buildNotification));
}
function defaultPreferences() {
  return { in_app_enabled: true, push_enabled: false, championship_enabled: true, study_enabled: true, streak_enabled: true, weekly_summary_enabled: true, preferred_time: '18:00', study_days: [1,2,3,4,5,6,7], quiet_start: '', quiet_end: '', timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Lagos' };
}
function setFormValues(values) {
  for (const key of ['in_app_enabled','push_enabled','championship_enabled','study_enabled','streak_enabled','weekly_summary_enabled']) form.elements.namedItem(key).checked = Boolean(values[key]);
  form.elements.namedItem('preferred_time').value = String(values.preferred_time || '18:00').slice(0, 5);
  form.elements.namedItem('quiet_start').value = values.quiet_start ? String(values.quiet_start).slice(0,5) : '';
  form.elements.namedItem('quiet_end').value = values.quiet_end ? String(values.quiet_end).slice(0,5) : '';
  form.elements.namedItem('timezone').value = values.timezone || 'Africa/Lagos';
  const days = new Set((values.study_days || [1,2,3,4,5,6,7]).map(Number));
  form.querySelectorAll('input[name="study_days"]').forEach(input => { input.checked = days.has(Number(input.value)); });
}
async function loadPreferences() {
  status.textContent = 'Loading preferences…'; status.classList.remove('is-error');
  const { data, error } = await supabase.from('notification_preferences').select('in_app_enabled,push_enabled,championship_enabled,study_enabled,streak_enabled,weekly_summary_enabled,preferred_time,study_days,quiet_start,quiet_end,timezone').eq('student_id', student.id).maybeSingle();
  if (error) { status.textContent = 'Could not load saved preferences.'; status.classList.add('is-error'); return; }
  setFormValues(data || defaultPreferences()); status.textContent = '';
}

bell.addEventListener('click', async () => { bell.setAttribute('aria-expanded', 'true'); inbox.showModal(); await loadInbox(); });
inbox.querySelector('.pp-icon-close').addEventListener('click', () => inbox.close());
inbox.addEventListener('close', () => bell.setAttribute('aria-expanded', 'false'));
inbox.querySelector('.pp-mark-all').addEventListener('click', async event => {
  const button = event.currentTarget;
  button.disabled = true;
  const { error } = await supabase.from('student_notifications').update({ read_at: new Date().toISOString() }).eq('student_id', student.id).is('read_at', null);
  button.disabled = false;
  if (error) showStatus(inbox, 'Could not mark notifications as read.', true); else await loadInbox();
});
inbox.querySelector('.pp-open-preferences').addEventListener('click', async () => { inbox.close(); preferences.showModal(); await loadPreferences(); });
preferences.querySelector('.pp-icon-close').addEventListener('click', () => preferences.close());
form.addEventListener('submit', async event => {
  event.preventDefault(); status.textContent = ''; status.classList.remove('is-error');
  const days = [...form.querySelectorAll('input[name="study_days"]:checked')].map(input => Number(input.value)).sort((a,b)=>a-b);
  if (!days.length) { status.textContent = 'Choose at least one study day.'; status.classList.add('is-error'); return; }
  const values = {
    student_id: student.id,
    in_app_enabled: form.elements.namedItem('in_app_enabled').checked,
    push_enabled: false, // disabled until the browser subscription and server delivery are configured
    championship_enabled: form.elements.namedItem('championship_enabled').checked,
    study_enabled: form.elements.namedItem('study_enabled').checked,
    streak_enabled: form.elements.namedItem('streak_enabled').checked,
    weekly_summary_enabled: form.elements.namedItem('weekly_summary_enabled').checked,
    preferred_time: form.elements.namedItem('preferred_time').value || '18:00',
    study_days: days,
    quiet_start: form.elements.namedItem('quiet_start').value || null,
    quiet_end: form.elements.namedItem('quiet_end').value || null,
    timezone: form.elements.namedItem('timezone').value.trim() || 'Africa/Lagos',
    updated_at: new Date().toISOString()
  };
  const save = form.querySelector('.pp-save-preferences'); save.disabled = true; save.textContent = 'Saving…';
  const { error } = await supabase.from('notification_preferences').upsert(values, { onConflict: 'student_id' });
  save.disabled = false; save.textContent = 'Save preferences';
  if (error) { status.textContent = 'Could not save preferences. Please retry.'; status.classList.add('is-error'); return; }
  status.textContent = 'Preferences saved.';
});

refreshIcons(inbox);
