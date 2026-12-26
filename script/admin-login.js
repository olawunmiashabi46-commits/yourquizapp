import { supabase } from './supabase.js';

const form = document.getElementById('adminLoginForm');
const emailInput = document.getElementById('adminEmail');
const passwordInput = document.getElementById('adminPassword');
const adminKeyInput = document.getElementById('adminKey');
const togglePassword = document.getElementById('toggleAdminKey');
const message = document.getElementById('adminMessage');
const submit = form?.querySelector('button[type="submit"]');

togglePassword?.addEventListener('click', () => {
  const isHidden = adminKeyInput.type === 'password';
  adminKeyInput.type = isHidden ? 'text' : 'password';
  togglePassword.setAttribute('aria-label', isHidden ? 'Hide admin pass key' : 'Show admin pass key');
  togglePassword.innerHTML = isHidden ? '<i data-lucide="eye-off"></i>' : '<i data-lucide="eye"></i>';
  window.lucide?.createIcons();
});

form?.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (submit) submit.disabled = true;
  message.textContent = 'Verifying your administrator account…';
  message.setAttribute('role', 'status');
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: emailInput.value.trim(),
      password: passwordInput.value
    });
    if (error || !data?.session?.access_token) throw new Error('Could not sign in to that PrepPilot account. Check your email and password.');

    const response = await fetch('/api/admin-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session.access_token}` },
      body: JSON.stringify({ adminKey: adminKeyInput.value })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.success) {
      await supabase.auth.signOut().catch(() => {});
      throw new Error(result.message || 'This account is not authorized for administration.');
    }
    sessionStorage.removeItem('adminAuthenticated');
    sessionStorage.removeItem('adminSelectedSubject');
    sessionStorage.removeItem('adminChampionshipId');
    window.location.replace('/admin.html');
  } catch (error) {
    message.textContent = error.message || 'Unable to verify administrator access.';
    if (submit) submit.disabled = false;
  }
});
