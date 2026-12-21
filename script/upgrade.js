import { supabase } from './supabase.js';

const payButton = document.getElementById('paystack-pay');
const status = document.getElementById('payment-status');
const historyBox = document.getElementById('payment-history');
const money = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 });

function displayHistory(rows) {
  historyBox.replaceChildren();
  if (!rows.length) {
    const empty = document.createElement('p'); empty.className = 'muted'; empty.textContent = 'No Paystack checkout attempts are recorded for this account yet.'; historyBox.append(empty); return;
  }
  const list = document.createElement('div'); list.className = 'payment-history-list';
  rows.forEach(item => {
    const row = document.createElement('article'); row.className = 'payment-history-row';
    const plan = document.createElement('strong'); plan.textContent = item.plan_code === 'educator_premium' ? 'Educator Premium' : 'Student Premium';
    const amount = document.createElement('strong'); amount.textContent = money.format(Number(item.amount_kobo || 0) / 100);
    const detail = document.createElement('small');
    const date = item.created_at ? new Date(item.created_at).toLocaleString() : 'Date unavailable';
    detail.textContent = `${date} · ${item.status} · Reference: ${item.reference}`;
    row.append(plan, amount, detail); list.append(row);
  });
  historyBox.append(list);
}

async function loadHistory() {
  if (!historyBox) return;
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) { historyBox.textContent = 'Sign in to view this account’s payment history.'; return; }
    const response = await fetch('/api/payments/paystack/history', { headers: { Authorization: `Bearer ${session.access_token}` } });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.message || 'Payment history is unavailable right now.');
    displayHistory(Array.isArray(result.transactions) ? result.transactions : []);
  } catch (error) {
    historyBox.textContent = error.message || 'Payment history is unavailable right now.';
  }
}

payButton?.addEventListener('click', async () => {
  payButton.disabled = true;
  status.textContent = 'Checking your account and preparing secure Paystack checkout…';
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) { window.location.href = 'login.html'; return; }
    const response = await fetch('/api/payments/paystack/initialize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ planCode: 'student_premium' })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.success || !result.checkoutUrl) throw new Error(result.message || 'Paystack checkout is unavailable right now.');
    status.textContent = result.mode === 'test' ? 'Opening Paystack Test Mode checkout…' : 'Opening secure Paystack checkout…';
    window.location.assign(result.checkoutUrl);
  } catch (error) {
    status.textContent = error.message || 'Unable to open Paystack checkout. Your account has not been upgraded.';
    payButton.disabled = false;
    loadHistory();
  }
});

loadHistory();
