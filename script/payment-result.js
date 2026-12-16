import { supabase } from './supabase.js';

const title = document.getElementById('result-title');
const message = document.getElementById('result-message');
const retry = document.getElementById('retry');
const callbackParams = new URLSearchParams(location.search);
const transactionId = callbackParams.get('transaction_id');
const txRef = callbackParams.get('tx_ref');

async function confirmPayment() {
  if (!transactionId || !txRef) {
    title.textContent = 'No payment reference found';
    message.textContent = 'Open the payment page again from your PrepPilot account if you intended to upgrade.';
    retry.hidden = true;
    return;
  }
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    title.textContent = 'Sign in to confirm your payment';
    message.textContent = 'Your checkout return was received. Sign in with the account that started the payment, then return here to verify it.';
    retry.hidden = false;
    retry.textContent = 'I’m signed in — check again';
    return;
  }
  retry.hidden = true;
  title.textContent = 'Checking your payment';
  message.textContent = 'We’re confirming the transaction directly with Monnify.';
  try {
    const response = await fetch('/api/payments/flutterwave/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ transactionId, txRef })
    });
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.message || 'We could not confirm this payment yet.');
    title.textContent = 'Premium is active';
    message.textContent = 'Payment confirmed. Your account is now updated.';
  } catch (error) {
    title.textContent = 'Payment not confirmed yet';
    message.textContent = error.message || 'If you just paid, wait a moment and check again.';
    retry.hidden = false;
    retry.textContent = 'Check payment again';
  }
}
retry.addEventListener('click', confirmPayment);
confirmPayment();
