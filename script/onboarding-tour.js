const student = (() => { try { return JSON.parse(localStorage.getItem('loggedInStudent') || 'null'); } catch { return null; } })();
if (!student?.id) {
  // Educators use a separate workspace; this tour is for student accounts.
} else {
  const storageKey = `pp_onboarding_v1_${student.id}`;
  const premiumActive = student.plan === 'premium' && (!student.planExpiresAt || new Date(student.planExpiresAt) > new Date());
  const steps = [
    { selector: '.dashboard-header', title: 'Welcome to PrepPilot', body: 'Your dashboard brings together your study momentum and the next useful step. This short tour shows you where to begin.' },
    { selector: '#start-quiz-button', title: 'Start Quiz', body: 'Choose your subjects and practise with a focused quiz. Your completed solo sessions feed your existing progress history.' },
    { selector: '#results-button', title: 'View Results', body: 'Open your most recent saved quiz result. For long-term trends, subject accuracy, and your study streak, use My Progress.' },
    { selector: '#progress-button', title: 'My Progress and study streak', body: 'Review your results, subject accuracy, and streak. The streak uses the same completed practice activity as your Progress page.' },
    { selector: '#join-quiz-button', title: 'Join Quiz', body: 'Use Join Quiz when a teacher, friend, or host shares a quiz code with you. Enter the code to join their live quiz room.' },
    { selector: '#create-quiz-button', title: 'Create Quiz', body: 'Create Quiz lets you set up your own quiz room and invite other students to join with its quiz code.' },
    { selector: '#leaderboard-button', title: 'Leaderboard', body: 'The Leaderboard compares submitted scores from shared quizzes and Championships so you can see how your results rank.' },
    ...(premiumActive ? [{ selector: '#group-chat-button', title: 'Group Chat', body: 'Join the study chat rooms to discuss learning with other students. Group Chat is a Premium feature.' }] : []),
    { selector: '#novel-button', title: 'UTME Novel Study', body: 'Open the Novel Study tools and chapter practice when you want a reading-focused session.' },
    { selector: '.pp-assistant-launcher', title: 'Pilot AI Tutor', body: 'Use the small floating Pilot AI Tutor / Ask PrepPilot button beside the install shortcut to open the assistant. There is no extra AI Tutor tile on your dashboard.' },

    { selector: '#upgrade-button', title: 'Premium', body: 'See the current Premium features and plan details. Payment and activation continue through the existing verified flow.' },
    { selector: '.dashboard-event-stack', title: 'Championships', body: 'When a Championship is scheduled for your eligibility, its announcement appears here. Open it to review dates, registration, instructions, and the published cash-prize information.', optional: true },
    { selector: '#pp-notification-bell', title: 'Notification Centre', body: 'Open your updates, mark them as read, and manage Championship, study, streak, reminder-time, study-day, and quiet-hour preferences.' },
    { selector: '#quick-access-title', title: 'You’re ready', body: 'You can revisit this tour any time with “Take a quick tour”. Choose one helpful next step and keep building your study rhythm.' }
  ];

  let current = 0;
  let backdrop, card, highlight;
  const replayButton = document.getElementById('pp-tour-replay');
  replayButton?.addEventListener('click', () => showTour());

  function clearHighlight() {
    highlight?.classList.remove('pp-tour-target-highlight');
    highlight = null;
  }
  function closeTour(status) {
    clearHighlight();
    backdrop?.remove(); card?.remove();
    backdrop = card = null;
    if (status) localStorage.setItem(storageKey, status);
  }
  function showTour() {
    if (backdrop) return;
    current = 0;
    backdrop = document.createElement('div');
    backdrop.className = 'pp-tour-backdrop';
    backdrop.setAttribute('aria-hidden', 'true');
    card = document.createElement('section');
    card.className = 'pp-tour-card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-labelledby', 'pp-tour-title');
    card.innerHTML = `<div class="pp-tour-top"><span class="pp-tour-step"></span><button class="pp-tour-skip" type="button">Skip tour</button></div><div class="pp-tour-meter"><span></span></div><h2 id="pp-tour-title"></h2><p class="pp-tour-copy"></p><div class="pp-tour-controls"><button class="pp-tour-back" type="button">Back</button><button class="pp-tour-next" type="button">Next</button></div>`;
    document.body.append(backdrop, card);
    card.querySelector('.pp-tour-skip').addEventListener('click', () => closeTour('dismissed'));
    card.querySelector('.pp-tour-back').addEventListener('click', () => render(current - 1));
    card.querySelector('.pp-tour-next').addEventListener('click', () => current === steps.length - 1 ? closeTour('completed') : render(current + 1));
    render(0);
    card.querySelector('.pp-tour-next').focus();
  }
  function onKeydown(event) {
    if (event.key === 'Escape' && backdrop) closeTour('dismissed');
    if (event.key === 'ArrowRight' && backdrop) card.querySelector('.pp-tour-next')?.click();
    if (event.key === 'ArrowLeft' && backdrop) card.querySelector('.pp-tour-back')?.click();
  }
  document.addEventListener('keydown', onKeydown);
  function render(index, targetRetries = 0) {
    clearHighlight();
    current = Math.max(0, Math.min(index, steps.length - 1));
    const step = steps[current];
    const target = step.title === 'Championships'
      ? document.querySelector('#champ-banner-premium:not([style*="display: none"]), #champ-banner-free:not([style*="display: none"])') || document.querySelector('.dashboard-hero-copy')
      : document.querySelector(step.selector);
    if (!target && step.selector === '.pp-assistant-launcher' && targetRetries < 15) {
      setTimeout(() => { if (backdrop && current === index) render(index, targetRetries + 1); }, 120);
    }
    if (target && target.getClientRects().length && getComputedStyle(target).display !== 'none') {
      highlight = target;
      target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      target.classList.add('pp-tour-target-highlight');
    }
    card.querySelector('.pp-tour-step').textContent = `STEP ${current + 1} OF ${steps.length}`;
    card.querySelector('#pp-tour-title').textContent = step.title;
    card.querySelector('.pp-tour-copy').textContent = step.body;
    card.querySelector('.pp-tour-meter span').style.width = `${((current + 1) / steps.length) * 100}%`;
    const back = card.querySelector('.pp-tour-back');
    back.disabled = current === 0;
    card.querySelector('.pp-tour-next').textContent = current === steps.length - 1 ? 'Finish' : 'Next';
    card.style.top = '';
    card.style.bottom = 'max(22px, env(safe-area-inset-bottom))';
    if (target) {
      const rect = target.getBoundingClientRect();
      if (rect.bottom > window.innerHeight * 0.58) {
        card.style.bottom = '';
        card.style.top = 'max(22px, env(safe-area-inset-top))';
      }
    }
  }

  if (!localStorage.getItem(storageKey)) {
    window.addEventListener('load', () => setTimeout(() => showTour(), 650), { once: true });
  }
}
