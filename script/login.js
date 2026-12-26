// LOGIN (Supabase Auth) - students and educators, plus one-time upgrade for old accounts
import { supabase, SUPABASE_URL } from './supabase.js';

const $ = (id) => document.getElementById(id);
const identifierInput = $('username');
const passwordInput = $('password');
const loginButton = $('login-button');
const errorMessage = $('error-message');
const resendConfirmationButton = $('resend-confirmation');
const forgotPasswordLink = $('forgot-password-link');
const loginParams = new URLSearchParams(window.location.search);
const studentReturnPages = new Set(['dashboard.html','progress.html','result.html','quiz.html','join-quiz.html','leaderboard.html','lessons.html','learn.html','championship.html','chat.html','chat-rooms.html','novel.html','select-subjects.html','tutor.html','upgrade.html','payment-result.html','educators.html']);
function redirectAfterLogin(accountType) {
    const fallback = accountType === 'educator' ? 'educator-dashboard.html' : 'dashboard.html';
    const raw = loginParams.get('next');
    if (!raw) return window.location.replace(fallback);
    let target;
    try { target = new URL(raw, window.location.origin); } catch { return window.location.replace(fallback); }
    if (target.origin !== window.location.origin || target.pathname.includes('\\\\')) return window.location.replace(fallback);
    const rawPage = target.pathname.split('/').filter(Boolean).pop() || fallback;
    const page = rawPage.includes('.') ? rawPage : `${rawPage}.html`;
    const allowed = accountType === 'educator' ? new Set(['educator-dashboard.html','create-quiz.html']) : studentReturnPages;
    if (!allowed.has(page)) return window.location.replace(fallback);
    window.location.replace(`${page}${target.search}${target.hash}`);
}
if (loginParams.get('verified') === '1') {
    errorMessage.style.color = '#167a5b';
    errorMessage.textContent = 'Email verified. You can now log in to PrepPilot.';
}
const upgradePanel = $('upgrade-panel');
const upgradeButton = $('upgrade-button');

const LOGIN_FIELD_IDS = ['username', 'password'];
const UPGRADE_FIELD_IDS = ['upgrade-email', 'upgrade-phone'];

function clearAllFieldErrors(ids) {
    ids.forEach((id) => {
        const errEl = $(id + '-error');
        const inputEl = $(id);
        if (errEl) { errEl.textContent = ''; errEl.classList.remove('visible'); }
        if (inputEl) inputEl.classList.remove('has-error');
    });
}

// Only for things like "please fill this in" — never for "wrong credentials",
// which stays a general message on purpose (not hinting which part is wrong).
function fieldFail(fieldId, msg) {
    clearAllFieldErrors(LOGIN_FIELD_IDS);
    clearAllFieldErrors(UPGRADE_FIELD_IDS);
    errorMessage.textContent = '';
    const errEl = $(fieldId + '-error');
    const inputEl = $(fieldId);
    if (errEl) { errEl.textContent = msg; errEl.classList.add('visible'); }
    if (inputEl) { inputEl.classList.add('has-error'); inputEl.focus(); }
    resetLoginButton();
}

let pendingLegacy = null; // { username, password }
async function establishProtectedPageSession() {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) throw new Error('Please sign in again to open your account.');
    const response = await fetch('/api/session', { method: 'POST', headers: {
        Authorization: `Bearer ${session.access_token}`,
        'X-PrepPilot-Supabase-URL': SUPABASE_URL
    } });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
        if (result.code === 'SUPABASE_URL_MISMATCH' || result.code === 'SUPABASE_ANON_KEY_REJECTED' || response.status === 503) throw new Error(result.message || 'Cloudflare Pages cannot validate the Supabase settings. Check its SUPABASE_URL and SUPABASE_ANON_KEY.');
        if (response.status === 401) throw new Error(result.message || 'Supabase sign-in succeeded, but Cloudflare rejected the session. Confirm the Pages SUPABASE_URL points to the same project as this website.');
        throw new Error(result.message || `Cloudflare session check failed (HTTP ${response.status}).`);
    }
}

// Old versions saved plain-text passwords on the device - remove them
localStorage.removeItem('studentAccounts');

function resetLoginButton() {
    loginButton.disabled = false;
    loginButton.textContent = 'Login';
}
function fail(msg) {
    clearAllFieldErrors(LOGIN_FIELD_IDS);
    clearAllFieldErrors(UPGRADE_FIELD_IDS);
    errorMessage.textContent = msg;
    if (resendConfirmationButton) resendConfirmationButton.hidden = true;
    resetLoginButton();
}

// Already signed in? Go straight in. Old-style sessions (no real login) are cleared.
(async function autoLogin() {
    const { data } = await supabase.auth.getSession();
    if (data.session) {
        try { await finishLogin(); } catch (e) { console.error('Existing Supabase session hand-off failed:', e); errorMessage.textContent = e.message || 'Could not restore your sign-in session. Please log in again.'; }
    } else {
        localStorage.removeItem('loggedInStudent');
        localStorage.removeItem('loggedInEducator');
    }
})();

function setupPasswordToggle(inputId, buttonId) {
    const input = $(inputId), btn = $(buttonId);
    if (!input || !btn) return;
    btn.addEventListener('click', () => {
        const hidden = input.type === 'password';
        input.type = hidden ? 'text' : 'password';
        btn.textContent = hidden ? '🙈' : '👁️';
    });
}
setupPasswordToggle('password', 'toggle-password');

if (forgotPasswordLink) {
    forgotPasswordLink.addEventListener('click', async (event) => {
        event.preventDefault();
        let email = identifierInput.value.trim().toLowerCase();
        if (!email) {
            fieldFail('username', 'Enter your email or username first so we know where to send the reset link.');
            return;
        }
        forgotPasswordLink.setAttribute('aria-disabled', 'true');
        forgotPasswordLink.textContent = 'Sending reset link…';
        try {
            if (!email.includes('@')) {
                const { data, error } = await supabase.rpc('login_email_for', { p_username: email });
                if (error) throw error;
                email = data;
            }
            if (!email) throw new Error('We could not find an email for that username. Enter your email address instead.');
            const redirectTo = new URL('reset-password.html', window.location.href).href;
            const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
            if (error) throw error;
            errorMessage.textContent = 'If that account can receive password resets, a link has been sent. Check your inbox and spam folder.';
            errorMessage.style.color = '#167a5b';
        } catch (err) {
            console.error('Password reset request failed:', err);
            errorMessage.textContent = err.message || 'Could not send the reset link. Please try again.';
            errorMessage.style.color = '';
        } finally {
            forgotPasswordLink.removeAttribute('aria-disabled');
            forgotPasswordLink.textContent = 'Forgot password?';
        }
    });
}

// After a successful sign-in: find the profile, save session info, redirect
async function finishLogin() {
    await establishProtectedPageSession();
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) throw new Error('Supabase Auth did not return a valid user after sign-in. Please try again.');

    const { data: student, error: studentError } = await supabase.from('students').select('id,name,username,category,auth_id,email,plan,plan_expires_at').eq('auth_id', user.id).maybeSingle();
    if (studentError) throw new Error('You are signed in, but PrepPilot could not read your student profile. Check Supabase table access and Row Level Security for this account.');
    if (student) {
        localStorage.setItem('loggedInStudent', JSON.stringify({
            id: student.id,
            name: student.name || student.username,
            username: student.username,
            category: student.category || '',
            email: student.email || '',
            plan: student.plan || 'free',
            planExpiresAt: student.plan_expires_at || null
        }));
        localStorage.removeItem('loggedInEducator');
        redirectAfterLogin('student');
        return;
    }

    const { data: educator, error: educatorError } = await supabase.from('educators').select('*').eq('auth_id', user.id).maybeSingle();
    if (educatorError) throw new Error('You are signed in, but PrepPilot could not read your educator profile. Check Supabase table access and Row Level Security for this account.');
    if (educator) {
        localStorage.setItem('loggedInEducator', JSON.stringify({
            id: educator.id,
            name: educator.full_name,
            email: educator.email,
            plan: educator.plan || 'free',
            planExpiresAt: educator.plan_expires_at || null
        }));
        localStorage.removeItem('loggedInStudent');
        redirectAfterLogin('educator');
        return;
    }

    await supabase.auth.signOut();
    throw new Error('No profile found for this account.');
}

loginButton.addEventListener('click', async () => {
    const identifier = identifierInput.value.trim();
    const password = passwordInput.value;
    errorMessage.textContent = '';

    if (!identifier) return fieldFail('username', 'Please enter your username or email.');
    if (!password) return fieldFail('password', 'Please enter your password.');

    loginButton.disabled = true;
    loginButton.textContent = '⏳ Logging in...';

    try {
        let email = identifier.toLowerCase();

        if (!identifier.includes('@')) {
            // Old account that has not been upgraded yet?
            const { data: isLegacy, error: legacyErr } = await supabase.rpc('legacy_check', {
                p_username: identifier, p_password: password
            });
            if (legacyErr) throw legacyErr;
            if (isLegacy) {
                pendingLegacy = { username: identifier, password };
                upgradePanel.style.display = 'block';
                loginButton.style.display = 'none';
                errorMessage.textContent = '';
                return;
            }

            const { data: foundEmail, error: emailErr } = await supabase.rpc('login_email_for', { p_username: identifier });
            if (emailErr) throw emailErr;
            if (!foundEmail) return fail('Incorrect username or password.');
            email = foundEmail;
        }

        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
            if (error.code === 'email_not_confirmed' || /email not confirmed/i.test(error.message || '')) {
                fail('Please verify your email first. Open the confirmation link we sent, then try logging in again.');
                if (resendConfirmationButton) resendConfirmationButton.hidden = false;
                return;
            }
            return fail('Incorrect username/email or password.');
        }

        await finishLogin();
    } catch (err) {
        console.error('Login flow failed:', err);
        const networkFailure = err?.name === 'TypeError' || /failed to fetch|network error|load failed/i.test(err?.message || '');
        fail(networkFailure
            ? 'Could not reach Supabase Auth. Check your connection and the deployed Supabase project URL/key; if the service is reachable, inspect the browser Network panel for the failed request.'
            : (err?.message || 'Login could not be completed. Please try again.'));
    }
});

// One-time upgrade for accounts created before email logins existed
upgradeButton.addEventListener('click', async () => {
    const email = $('upgrade-email').value.trim().toLowerCase();
    const phone = $('upgrade-phone').value.trim();
    errorMessage.textContent = '';

    clearAllFieldErrors(UPGRADE_FIELD_IDS);
    if (!email) return fieldFail('upgrade-email', 'Please enter your email.');
    if (!/^\S+@\S+\.\S+$/.test(email)) return fieldFail('upgrade-email', 'Please enter a valid email address.');
    if (!phone) return fieldFail('upgrade-phone', 'Please enter your phone number.');
    if (!/^[0-9+\s-]{10,15}$/.test(phone)) return fieldFail('upgrade-phone', 'Please enter a valid phone number.');
    if (!pendingLegacy) return;

    upgradeButton.disabled = true;
    upgradeButton.textContent = 'Upgrading...';

    try {
        const { data: auth, error: signUpErr } = await supabase.auth.signUp({ email, password: pendingLegacy.password });
        if (signUpErr) throw signUpErr;
        if (!auth.session) throw new Error('Email confirmation is switched on in Supabase. Ask the site owner to turn it off.');

        const { error: claimErr } = await supabase.rpc('claim_legacy_student', {
            p_username: pendingLegacy.username,
            p_password: pendingLegacy.password,
            p_email: email,
            p_phone: phone
        });
        if (claimErr) throw claimErr;

        await finishLogin();
    } catch (err) {
        console.error('Upgrade error:', err);
        const m = (err.message || '').toLowerCase();
        if (m.includes('already registered')) {
            const errEl = $('upgrade-email-error');
            if (errEl) { errEl.textContent = 'That email is already used by another account.'; errEl.classList.add('visible'); }
            $('upgrade-email').classList.add('has-error');
        } else {
            errorMessage.textContent = err.message || 'Upgrade failed. Please try again.';
        }
        upgradeButton.disabled = false;
        upgradeButton.textContent = 'Upgrade my account';
    }
});

if (resendConfirmationButton) {
    resendConfirmationButton.addEventListener('click', async () => {
        let email = identifierInput.value.trim().toLowerCase();
        if (!email) {
            errorMessage.textContent = 'Enter your email or username above first.';
            return;
        }
        resendConfirmationButton.disabled = true;
        resendConfirmationButton.textContent = 'Sending…';
        try {
            if (!email.includes('@')) {
                const { data, error } = await supabase.rpc('login_email_for', { p_username: email });
                if (error) throw error;
                email = data;
            }
            if (!email) throw new Error('We could not find an email for that username. Enter your email address instead.');
            const { error } = await supabase.auth.resend({
                type: 'signup',
                email,
                options: { emailRedirectTo: new URL('login.html?verified=1', window.location.href).href }
            });
            if (error) throw error;
            errorMessage.textContent = 'Verification email sent. Check your inbox and spam folder.';
            resendConfirmationButton.hidden = true;
        } catch (err) {
            errorMessage.textContent = err.message || 'Could not resend the email. Please try again.';
            resendConfirmationButton.disabled = false;
            resendConfirmationButton.textContent = 'Resend verification email';
        }
    });
}

$('create-account-button').addEventListener('click', () => {
    const next = loginParams.get('next');
    window.location.href = next ? `register.html?next=${encodeURIComponent(next)}` : 'register.html';
});
