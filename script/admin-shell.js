import { supabase } from './supabase.js';

const links = [
  ['/admin.html', 'Overview'],
  ['/admin-questions.html', 'Question bank'],
  ['/admin-bulk.html', 'Bulk import'],
  ['/admin-question-review.html', 'Question review'],
  ['/admin-lessons.html', 'Lessons'],
  ['/admin-reports.html', 'Reports'],
  ['/admin-championship.html', 'Championship']
];
const nav = document.createElement('header');
nav.className = 'pp-admin-bar';
nav.innerHTML = `<a class="pp-admin-brand" href="/admin.html"><img src="/icons/preppilot.svg" width="38" height="38" alt=""><span><strong>PrepPilot</strong><small>Administration</small></span></a><button class="pp-admin-menu-toggle" type="button" aria-expanded="false" aria-controls="pp-admin-links">Menu</button><nav class="pp-admin-links" id="pp-admin-links" aria-label="Administration">${links.map(([href, label]) => `<a href="${href}"${location.pathname === href ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav><button class="pp-admin-signout" type="button">Sign out</button>`;
document.body.prepend(nav);

const menuButton = nav.querySelector('.pp-admin-menu-toggle');
menuButton?.addEventListener('click', () => {
  const open = nav.dataset.menuOpen !== 'true';
  nav.dataset.menuOpen = String(open);
  menuButton.setAttribute('aria-expanded', String(open));
});
nav.querySelector('.pp-admin-signout')?.addEventListener('click', async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  await fetch('/api/admin-login', { method: 'DELETE', credentials: 'same-origin' }).catch(() => {});
  await supabase.auth.signOut().catch(() => {});
  sessionStorage.removeItem('adminAuthenticated');
  sessionStorage.removeItem('adminSelectedSubject');
  sessionStorage.removeItem('adminChampionshipId');
  location.replace('/admin-login.html');
});
