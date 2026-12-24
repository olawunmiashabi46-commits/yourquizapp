(() => {
  const body = document.body;
  if (!body) return;
  const account = body.dataset.requireAccount;
  if (!account) return;
  const home = account === 'educator' ? '/educator-dashboard.html' : '/dashboard.html';
  const logoPath = '/icons/preppilot.svg';

  // Keep the existing page headers and navigation, but use the repository's official mark.
  document.querySelectorAll('.site-header .brand').forEach((brand) => {
    brand.href = home;
    const mark = brand.querySelector('.brand-icon');
    if (mark) {
      mark.replaceChildren();
      const image = document.createElement('img');
      image.src = logoPath;
      image.alt = '';
      image.width = 37;
      image.height = 37;
      image.decoding = 'async';
      mark.append(image);
      mark.setAttribute('aria-hidden', 'true');
    }
  });

  // Dashboard and Tutor already have their own branded headers. Swap only their glyph
  // for the real repository logo; do not add a second navigation bar.
  document.querySelectorAll('.dashboard-brandmark, .pp-tutor-brandmark').forEach((mark) => {
    mark.replaceChildren();
    const image = document.createElement('img');
    image.src = logoPath;
    image.alt = '';
    image.width = 32;
    image.height = 32;
    image.decoding = 'async';
    mark.append(image);
    mark.setAttribute('aria-hidden', 'true');
  });

  // Pages without a site-specific/app header get a light, shared app bar.
  const hasHeader = body.classList.contains('pp-tutor-page') || document.querySelector('.site-header, .dashboard-header, .pp-tutor-brand, [data-app-header]');
  if (!hasHeader) {
    const header = document.createElement('header');
    header.className = 'pp-appbar';
    header.innerHTML = `<a class="pp-appbar__brand" href="${home}" aria-label="PrepPilot dashboard"><img src="${logoPath}" width="38" height="38" alt=""><strong>PrepPilot</strong></a><a class="pp-appbar__home" href="${home}">${account === 'educator' ? 'Educator dashboard' : 'Student dashboard'}</a>`;
    body.prepend(header);
  }
})();
