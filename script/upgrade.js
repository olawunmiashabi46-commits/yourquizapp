import { supabase } from './supabase.js';

const payButton = document.getElementById('monnify-pay');
const status = document.getElementById('payment-status');

payButton?.addEventListener('click', async () => {
  payButton.disabled = true;
  status.textContent = 'Opening secure checkout…';
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      window.location.href = 'login.html';
      return;
    }
    const response = await fetch('/api/payments/flutterwave/initiate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`
      },
      body: JSON.stringify({ planCode: 'student_premium' })
    });
    const result = await response.json();
    if (!response.ok || !result.success || !result.checkoutUrl) {
      throw new Error(result.message || 'Checkout is not available yet.');
    }
    window.location.assign(result.checkoutUrl);
  } catch (error) {
    status.textContent = error.message || 'Unable to open checkout. Please try again.';
    payButton.disabled = false;
  }
});
