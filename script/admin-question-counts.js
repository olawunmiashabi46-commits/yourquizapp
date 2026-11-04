import { supabase } from './supabase.js';

if (sessionStorage.getItem('adminAuthenticated') !== 'true') {
    window.location.href = 'admin-login.html';
}

const view = document.getElementById('view');
function el(tag, className, text) {
    const n = document.createElement(tag);
    if (className) n.className = className;
    if (text !== undefined) n.textContent = text;
    return n;
}

const LOW = 100;   // below this a subject is flagged as thin

async function load() {
    const counts = {};
    let total = 0;
    for (let from = 0; from < 50000; from += 1000) {
        const { data, error } = await supabase.from('questions').select('subject').range(from, from + 999);
        if (error) {
            view.innerHTML = '';
            view.appendChild(el('p', 'hint', 'Could not count the questions right now. Please try again.'));
            return;
        }
        (data || []).forEach((r) => {
            const name = (r.subject || '').trim() || 'No subject set';
            counts[name] = (counts[name] || 0) + 1;
            total++;
        });
        if (!data || data.length < 1000) break;
    }

    view.innerHTML = '';
    const rows = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    view.appendChild(el('div', 'section-title', total + ' questions added through the admin tools'));

    if (!rows.length) { view.appendChild(el('p', 'hint', 'No questions added yet.')); return; }

    const max = rows[0][1];
    rows.forEach(([name, n]) => {
        const card = el('div', 'card');
        const top = el('div', 'review-head');
        top.appendChild(el('div', 'card-name', name));
        top.appendChild(el('span', 'pill ' + (n < LOW ? 'pending' : 'approved'), n + (n < LOW ? ' (add more)' : '')));
        card.appendChild(top);
        const bar = el('div');
        bar.style.cssText = 'height:8px; border-radius:6px; background:#e2e8f0; margin-top:8px; overflow:hidden;';
        const fill = el('div');
        fill.style.cssText = 'height:100%; background:#2563eb; width:' + Math.max(3, Math.round((n / max) * 100)) + '%;';
        bar.appendChild(fill);
        card.appendChild(bar);
        view.appendChild(card);
    });

    view.appendChild(el('p', 'hint', 'These are the questions you added yourself or approved from educators. The questions already built into the app are not counted here.'));
}
load();
