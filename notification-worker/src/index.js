const DEFAULT_TZ = 'Africa/Lagos';
const DAY_MS = 86_400_000;

function safeTimeZone(value) {
  try { new Intl.DateTimeFormat('en', { timeZone: value || DEFAULT_TZ }).format(new Date()); return value || DEFAULT_TZ; }
  catch { return DEFAULT_TZ; }
}
function localParts(date, timezone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTimeZone(timezone), year: 'numeric', month: '2-digit', day: '2-digit',
    weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  const weekday = ({ Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 })[values.weekday] || 1;
  return { date: `${values.year}-${values.month}-${values.day}`, weekday, time: `${values.hour}:${values.minute}` };
}
function timeString(value, fallback = '18:00') { return String(value || fallback).slice(0, 5); }
function withinQuietHours(nowTime, start, end) {
  if (!start || !end) return false;
  const current = timeString(nowTime, '00:00');
  const from = timeString(start, '00:00'); const to = timeString(end, '00:00');
  return from <= to ? current >= from && current < to : current >= from || current < to;
}
function activePremium(student, now) {
  if (student?.plan !== 'premium') return false;
  return !student.plan_expires_at || new Date(student.plan_expires_at) > now;
}
function eventEligible(student, quiz, now) {
  return quiz.eligible_plan === 'premium' ? activePremium(student, now) : !activePremium(student, now);
}
function notification(studentId, category, title, body, href, dedupeKey, metadata = {}) {
  return { student_id: studentId, category, title, body, href, dedupe_key: dedupeKey, metadata };
}

// Pure decision layer. Uses existing solo_attempts, championship rows and registrations.
export function generateNotifications({ now = new Date(), students = [], preferences = [], attempts = [], championships = [], registrations = [] }) {
  const prefs = new Map(preferences.map(row => [String(row.student_id), row]));
  const activity = new Map();
  for (const attempt of attempts) {
    const key = String(attempt.student_id);
    if (!activity.has(key)) activity.set(key, new Set());
    activity.get(key).add(attempt.completed_at);
  }
  const registered = new Set(registrations.map(row => `${row.quiz_id}:${row.student_id}`));
  const registrationsByStudent = new Map();
  for (const row of registrations) {
    const key = String(row.student_id);
    if (!registrationsByStudent.has(key)) registrationsByStudent.set(key, []);
    registrationsByStudent.get(key).push(row);
  }
  const out = [];
  const dayStart = new Date(now.getTime() - 9 * DAY_MS);
  for (const student of students) {
    const id = String(student.id);
    const pref = prefs.get(id) || {};
    if (pref.in_app_enabled === false) continue;
    const tz = safeTimeZone(pref.timezone);
    const local = localParts(now, tz);
    const selectedDays = Array.isArray(pref.study_days) ? pref.study_days.map(Number) : [1,2,3,4,5,6,7];
    const todayAttempts = [];
    const datedAttempts = new Map();
    for (const iso of activity.get(id) || []) {
      const date = new Date(iso);
      if (!Number.isFinite(date.getTime()) || date < dayStart) continue;
      const day = localParts(date, tz).date;
      datedAttempts.set(day, (datedAttempts.get(day) || 0) + 1);
      if (day === local.date) todayAttempts.push(date);
    }
    const preferred = timeString(pref.preferred_time);
    const quiet = withinQuietHours(local.time, pref.quiet_start, pref.quiet_end);
    const afterReminderTime = local.time >= preferred;
    const dailyKey = `routine:${local.date}`;
    const yesterdayDate = new Date(Date.UTC(Number(local.date.slice(0,4)), Number(local.date.slice(5,7))-1, Number(local.date.slice(8,10))-1));
    const yesterday = `${yesterdayDate.getUTCFullYear()}-${String(yesterdayDate.getUTCMonth()+1).padStart(2,'0')}-${String(yesterdayDate.getUTCDate()).padStart(2,'0')}`;
    const eligibleStudyDay = selectedDays.includes(local.weekday);

    // At most one daily nudge. A streak-at-risk message takes priority over a generic practice reminder.
    if (!quiet && afterReminderTime && eligibleStudyDay && todayAttempts.length === 0) {
      if (pref.streak_enabled !== false && (datedAttempts.get(yesterday) || 0) > 0) {
        out.push(notification(id, 'streak', 'Keep your study streak going', 'You studied yesterday. A short practice today can keep your streak active.', '/progress.html', dailyKey, { local_date: local.date }));
      } else if (pref.study_enabled !== false) {
        out.push(notification(id, 'study_reminder', 'A little practice goes a long way', 'You have not completed a solo practice session today. Choose a subject and fit in a short study session when you are ready.', '/select-subjects.html', dailyKey, { local_date: local.date }));
      }
    }

    // A weekly recap is based on real completed solo attempts, not sample activity.
    if (!quiet && afterReminderTime && local.weekday === 1 && pref.weekly_summary_enabled !== false) {
      const weekStart = new Date(Date.UTC(Number(local.date.slice(0,4)), Number(local.date.slice(5,7))-1, Number(local.date.slice(8,10))));
      weekStart.setUTCDate(weekStart.getUTCDate() - 7);
      const start = `${weekStart.getUTCFullYear()}-${String(weekStart.getUTCMonth()+1).padStart(2,'0')}-${String(weekStart.getUTCDate()).padStart(2,'0')}`;
      let sessions = 0;
      for (const [date, n] of datedAttempts) if (date >= start && date < local.date) sessions += n;
      if (sessions > 0) {
        out.push(notification(id, 'weekly_summary', 'Your study week at a glance', `You completed ${sessions} solo practice session${sessions === 1 ? '' : 's'} last week. Open Progress to review your real results and streak.`, '/progress.html', `weekly:${local.date}`, { week_start: start, sessions }));
      }
    }

    if (pref.championship_enabled === false) continue;
    for (const quiz of championships) {
      if (!quiz.is_championship || !['scheduled','started','ended'].includes(quiz.status) || !eventEligible(student, quiz, now)) continue;
      const key = `${quiz.id}:${student.id}`;
      const isRegistered = registered.has(key);
      const startAt = quiz.scheduled_at ? new Date(quiz.scheduled_at) : null;
      const openAt = quiz.registration_opens_at ? new Date(quiz.registration_opens_at) : null;
      const closeAt = quiz.registration_closes_at ? new Date(quiz.registration_closes_at) : null;
      const champHref = `/championship.html?id=${encodeURIComponent(quiz.id)}`;
      const recentCreated = quiz.created_at && (now - new Date(quiz.created_at)) <= 14 * DAY_MS;
      if (quiz.status === 'scheduled' && startAt && startAt > now && recentCreated) {
        out.push(notification(id, 'announcement', 'A new Championship is coming up', `${quiz.title} is scheduled. Check the event page for eligibility, timing, instructions and the cash-prize details published by PrepPilot.`, champHref, `champ:${quiz.id}:announced`));
      }
      // The current app has paused paid/free-entry registration; only the existing Premium RPC flow is live.
      const registrationSupported = quiz.eligible_plan === 'premium';
      if (quiz.status === 'scheduled' && registrationSupported && !isRegistered && closeAt && closeAt > now && (!openAt || openAt <= now)) {
        if (openAt && now >= openAt) {
          out.push(notification(id, 'championship_update', 'Championship registration is open', `Registration is open for ${quiz.title}. Review the official details and eligibility before registering.`, champHref, `champ:${quiz.id}:registration-open`));
        }
        if (closeAt - now <= DAY_MS) {
          out.push(notification(id, 'championship_reminder', 'Registration closes soon', `Registration for ${quiz.title} closes within 24 hours. Check the event page for the exact deadline.`, champHref, `champ:${quiz.id}:closes-soon`));
        }
      }
      if (quiz.status === 'scheduled' && isRegistered && startAt && startAt > now && startAt - now <= DAY_MS) {
        out.push(notification(id, 'championship_update', 'Your Championship is approaching', `${quiz.title} starts within 24 hours. Review the event page for the time and instructions.`, champHref, `champ:${quiz.id}:approaching`));
      }
      if (quiz.status === 'started' && isRegistered) {
        out.push(notification(id, 'championship_update', 'Your Championship is live', `${quiz.title} has started. Open the event page to join.`, champHref, `champ:${quiz.id}:started`));
      }
      if (quiz.status === 'ended' && isRegistered) {
        out.push(notification(id, 'championship_update', 'Championship results are available', `Results for ${quiz.title} are available. Open the leaderboard to review your result and compare scores.`, `/leaderboard.html`, `champ:${quiz.id}:results`));
      }
    }

    // Confirm only registrations created within the last day, avoiding a first-run flood for historic rows.
    for (const reg of registrationsByStudent.get(id) || []) {
      if (!reg.registered_at) continue;
      const registeredAt = new Date(reg.registered_at);
      if (registeredAt <= now && now - registeredAt <= DAY_MS) {
        const quiz = championships.find(item => String(item.id) === String(reg.quiz_id));
        if (quiz) out.push(notification(id, 'registration_confirmed', 'Championship registration confirmed', `You are registered for ${quiz.title}. Keep the event date and instructions handy.`, `/championship.html?id=${encodeURIComponent(quiz.id)}`, `champ:${quiz.id}:registered:${id}`));
      }
    }
  }
  return out;
}

async function restGet(env, table, params) {
  const url = new URL(`/rest/v1/${table}`, env.SUPABASE_URL);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const response = await fetch(url, { headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` } });
  if (!response.ok) throw new Error(`Supabase read failed for ${table} (${response.status}).`);
  return response.json();
}
async function restAll(env, table, params, pageSize = 1000) {
  const rows = [];
  for (let start = 0; start < 100_000; start += pageSize) {
    const page = await restGet(env, table, { ...params, order: params.order || 'id.asc', limit: String(pageSize), offset: String(start) });
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
  throw new Error(`Safety page limit exceeded for ${table}.`);
}
async function insertNotifications(env, rows) {
  if (!rows.length) return 0;
  let inserted = 0;
  for (let start = 0; start < rows.length; start += 500) {
    const url = new URL('/rest/v1/student_notifications', env.SUPABASE_URL);
    url.searchParams.set('on_conflict', 'student_id,dedupe_key');
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        apikey: env.SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=ignore-duplicates,return=representation'
      },
      body: JSON.stringify(rows.slice(start, start + 500))
    });
    if (!response.ok) throw new Error(`Supabase notification insert failed (${response.status}).`);
    const created = await response.json().catch(() => []);
    inserted += Array.isArray(created) ? created.length : 0;
  }
  return inserted;
}

export async function runNotificationCycle(env, now = new Date()) {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) throw new Error('Notification Worker is missing required Supabase bindings.');
  const since = new Date(now.getTime() - 9 * DAY_MS).toISOString();
  const [students, preferences, attempts, championships, registrations] = await Promise.all([
    restAll(env, 'students', { select: 'id,plan,plan_expires_at' }),
    restAll(env, 'notification_preferences', { select: 'student_id,in_app_enabled,championship_enabled,study_enabled,streak_enabled,weekly_summary_enabled,preferred_time,study_days,quiet_start,quiet_end,timezone', order: 'student_id.asc' }),
    restAll(env, 'solo_attempts', { select: 'student_id,completed_at', completed_at: `gte.${since}`, order: 'completed_at.asc' }),
    restAll(env, 'quizzes', { select: 'id,title,status,is_championship,eligible_plan,scheduled_at,registration_opens_at,registration_closes_at,created_at', is_championship: 'eq.true', status: 'in.(scheduled,started,ended)', order: 'scheduled_at.asc' }),
    restAll(env, 'championship_registrations', { select: 'quiz_id,student_id,registered_at', order: 'registered_at.asc' })
  ]);
  const rows = generateNotifications({ now, students, preferences, attempts, championships, registrations });
  const inserted = await insertNotifications(env, rows);
  return { candidates: rows.length, inserted };
}

export default {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(runNotificationCycle(env).then(result => console.log(`Notification cycle complete: ${result.inserted} new in-app notifications.`)).catch(error => console.error('Notification cycle failed:', error.message)));
  }
};
