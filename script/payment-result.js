import { supabase } from './supabase.js';

const title = document.getElementById('result-title');
const message = document.getElementById('result-message');
const retry = document.getElementById('retry');
const referenceBox = document.getElementById('payment-reference');
const callbackParams = new URLSearchParams(location.search);
const paymentReference = callbackParams.get('reference') || callbackParams.get('trxref') || '';

async function confirmPayment() {
  if (!paymentReference) {
    title.textContent = 'No Paystack reference found';
    message.textContent = 'If you left checkout before it finished, no Premium access was activated. Return to the Premium page to try again.';
    retry.hidden = true;
    return;
  }
  referenceBox.hidden = false;
  referenceBox.textContent = `Payment reference: ${paymentReference}`;
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) {
    title.textContent = 'Sign in to verify your payment';
    message.textContent = 'We cannot activate Premium from the return page alone. Sign in to the same account that started checkout, then return here and check again.';
    retry.hidden = false;
    retry.textContent = 'Check again after signing in';
    return;
  }
  retry.hidden = true;
  title.textContent = 'Verifying with Paystack';
  message.textContent = 'The server is confirming the transaction, amount, currency, plan and account before changing access.';
  try {
    const response = await fetch('/api/payments/paystack/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ reference: paymentReference })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.message || 'We could not verify this payment yet.');
    if (result.success) {
      title.textContent = result.alreadyApplied ? 'Payment already confirmed' : 'Premium is active';
      message.textContent = 'Paystack confirmed the payment and PrepPilot updated your account. You can return to your dashboard.';
      sessionStorage.removeItem('planSyncDone');
      retry.hidden = true;
      return;
    }
    title.textContent = result.status === 'failed' ? 'Payment failed' : result.status === 'abandoned' || result.status === 'cancelled' ? 'Checkout not completed' : 'Payment is still pending';
    message.textContent = result.message || 'Paystack has not confirmed a successful payment. No Premium access was activated.';
    retry.hidden = false;
    retry.textContent = result.status === 'failed' || result.status === 'abandoned' || result.status === 'cancelled' ? 'Return to Premium options' : 'Check payment again';
    retry.onclick = () => { if (result.status === 'failed' || result.status === 'abandoned' || result.status === 'cancelled') location.href = 'upgrade.html'; else confirmPayment(); };
  } catch (error) {
    title.textContent = 'Payment not confirmed yet';
    message.textContent = error.message || 'If you just paid, wait a moment and check again. Premium remains unchanged until server verification succeeds.';
    retry.hidden = false;
    retry.textContent = 'Check payment again';
    retry.onclick = confirmPayment;
  }
}
retry.addEventListener('click', confirmPayment);
confirmPayment();
