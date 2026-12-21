import { supabase } from './supabase.js';

const form = document.getElementById('reset-form');
const passwordInput = document.getElementById('new-password');
const confirmInput = document.getElementById('confirm-password');
const status = document.getElementById('reset-status');
const submit = document.getElementById('save-password');

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  status.textContent = '';
  const password = passwordInput.value;
  if (password.length < 8) {
    status.textContent = 'Use at least eight characters.';
    passwordInput.focus();
    return;
  }
  if (password !== confirmInput.value) {
    status.textContent = 'The passwords do not match.';
    confirmInput.focus();
    return;
  }
  submit.disabled = true;
  submit.textContent = 'Saving…';
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error('This reset link is invalid or has expired. Request a new one from the login page.');
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
    await supabase.auth.signOut();
    await fetch('/api/session', { method: 'DELETE' }).catch(() => {});
    form.hidden = true;
    status.style.color = '#167a5b';
    status.textContent = 'Your password has been changed. You can now log in with your new password.';
  } catch (error) {
    status.style.color = '#a33b3b';
    status.textContent = error.message || 'Could not update your password. Request a fresh reset link and try again.';
    submit.disabled = false;
    submit.textContent = 'Save new password';
  }
});
