/* PrepPilot AI Tutor React interface. The dedicated Tutor route is a full-page
   workspace; the same assistant launcher continues to link to it elsewhere. */
import { readTutorConversations, upsertTutorConversation } from './tutor-history.js';

(function () {
  'use strict';
  const mount = document.getElementById('pp-assistant-root');
  if (!mount || !window.React || !window.ReactDOM) return;
  const h = React.createElement;
  const fullPage = document.body.classList.contains('pp-tutor-page');
  const storedStudent = (() => { try { return JSON.parse(localStorage.getItem('loggedInStudent') || 'null'); } catch (_) { return null; } })();
  const studentKey = String(storedStudent?.id || storedStudent?.auth_id || storedStudent?.email || 'signed-in-student');
  const storageKey = `pp-tutor-history-v1:${studentKey}`;
  const visiblePremium = Boolean(storedStudent?.plan === 'premium' && (!storedStudent.planExpiresAt || Date.parse(storedStudent.planExpiresAt) > Date.now()));
  const assistantName = visiblePremium ? 'PrepPilot AI Tutor' : 'Ask PrepPilot';
  const welcome = visiblePremium ? 'Hello! I’m PrepPilot AI Tutor, your personal UTME learning companion. Ask about a subject, a difficult concept or a question you’re working through. I’ll teach it step by step.' : 'Hi! I’m Ask PrepPilot. I can help you find quizzes, results, lessons, progress, the UTME Novel, chat and other platform features. Academic tutoring is available with Premium.';
  const prompts = visiblePremium ? ['Solve 3x + 7 = 22 step by step', 'Teach me quadratic equations', 'Explain photosynthesis simply', 'Give me probability practice'] : ['How do I start a quiz?', 'Where can I find my results?', 'How do I check my progress?', 'How do I upgrade my account?'];
  const navigationHelp = [
    { match: /(novel|book|wounds)/i, text: 'Open the UTME Novel study workspace for your reading checklist, notes and revision quiz. The supplied project currently has no licensed novel PDF attached.', label: 'Open UTME Novel Study', href: 'novel.html' },
    { match: /(upgrade|premium|subscription|membership)/i, text: 'Visit the existing Upgrade page to review the available Premium plan and payment options.', label: 'Explore Premium', href: 'upgrade.html' },
    { match: /(join quiz|quiz code|room code)/i, text: 'Join a hosted session by opening Join Quiz and entering the room code from its host.', label: 'Join a quiz', href: 'join-quiz.html' },
    { match: /(create|host).*(quiz|room)/i, text: 'Create Quiz lets you set up a shared room and share its code with students.', label: 'Create a quiz room', href: 'create-quiz.html' },
    { match: /(start|begin).*(quiz|practice)|\bquiz\b/i, text: 'Choose Start Quiz from your dashboard, select subjects and begin a solo practice session. Use Join Quiz for a hosted room.', label: 'Start a quiz', href: 'select-subjects.html' },
    { match: /(progress|performance|analytics)/i, text: 'Your Progress page shows saved practice history and subject performance.', label: 'View my progress', href: 'progress.html' },
    { match: /(result|score)/i, text: 'Your latest completed practice result is available from the student dashboard.', label: 'Go to dashboard', href: 'dashboard.html' },
    { match: /(lesson|video)/i, text: 'Open Lessons from your student dashboard to browse available educator materials.', label: 'Browse lessons', href: 'learn.html' },
    { match: /(leaderboard|rank)/i, text: 'The leaderboard is available from the student dashboard.', label: 'Open leaderboard', href: 'leaderboard.html' },
    { match: /(chat|community)/i, text: 'Student group chat is a separate feature from this tutor and is opened from the student dashboard when enabled for your account.', label: 'Open chat rooms', href: 'chat-rooms.html' },
    { match: /(password|login|sign in)/i, text: 'Use “Forgot password?” on the login page to request a password reset email.', label: 'Go to login', href: 'login.html' }
  ];

  function readConversations() {
    try { return readTutorConversations(window.localStorage, storageKey); }
    catch (_) { return []; }
  }
  function newId() {
    return globalThis.crypto?.randomUUID ? crypto.randomUUID() : `chat-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
  function inlineFormat(text, keyPrefix) {
    const parts = String(text).split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
    return parts.map((part, index) => {
      if (part.startsWith('**') && part.endsWith('**')) return h('strong', { key: keyPrefix + index }, part.slice(2, -2));
      if (part.startsWith('`') && part.endsWith('`')) return h('code', { key: keyPrefix + index }, part.slice(1, -1));
      if (part.startsWith('*') && part.endsWith('*')) return h('em', { key: keyPrefix + index }, part.slice(1, -1));
      return part;
    });
  }
  function splitTableRow(line) { return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim()); }
  function FormattedReply({ text }) {
    const lines = String(text || '').split('\n');
    const blocks = [];
    const skipLines = new Set();
    let list = [];
    let ordered = false;
    let code = [];
    let inCode = false;
    function flushList() {
      if (!list.length) return;
      const Tag = ordered ? 'ol' : 'ul';
      blocks.push(h(Tag, { key: 'list' + blocks.length }, list.map((line, i) => h('li', { key: i }, inlineFormat(line, `li${i}`)))));
      list = []; ordered = false;
    }
    function flushCode() {
      if (!code.length) return;
      blocks.push(h('pre', { className: 'pp-tutor-code', key: 'pre' + blocks.length }, h('code', null, code.join('\n'))));
      code = [];
    }
    function isTableRule(line) { return /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line); }
    lines.forEach((line, index) => {
      if (skipLines.has(index)) return;
      if (line.trim().startsWith('```')) { flushList(); if (inCode) flushCode(); inCode = !inCode; return; }
      if (inCode) { code.push(line); return; }
      if (line.includes('|') && index + 1 < lines.length && isTableRule(lines[index + 1])) {
        flushList();
        const headers = splitTableRow(line);
        const rows = [];
        let rowIndex = index + 2;
        while (rowIndex < lines.length && lines[rowIndex].includes('|') && lines[rowIndex].trim()) {
          rows.push(splitTableRow(lines[rowIndex])); rowIndex++;
        }
        for (let consumed = index + 1; consumed < rowIndex; consumed++) skipLines.add(consumed);
        const headerCells = headers.map((cell, i) => h('th', { key: i, scope: 'col' }, inlineFormat(cell, `th${index}-${i}`)));
        const tableHead = h('thead', null, h('tr', null, headerCells));
        const bodyRows = rows.map((row, ri) => {
          const cells = headers.map((_, ci) => h('td', { key: ci }, inlineFormat(row[ci] || '', `td${index}-${ri}-${ci}`)));
          return h('tr', { key: ri }, cells);
        });
        const tableBody = h('tbody', null, bodyRows);
        blocks.push(h('div', { className: 'pp-tutor-table-scroll', key: `table${index}`, role: 'region', 'aria-label': 'Tutor response table', tabIndex: 0 }, h('table', null, tableHead, tableBody)));
        return;
      }
      const unordered = /^\s*[-*]\s+/.test(line), numbered = /^\s*\d+[.)]\s+/.test(line);
      if (unordered || numbered) { const nextOrdered = numbered; if (list.length && ordered !== nextOrdered) flushList(); ordered = nextOrdered; list.push(line.replace(/^\s*(?:[-*]|\d+[.)])\s+/, '')); return; }
      flushList();
      if (!line.trim()) return;
      const heading = /^(#{1,3})\s+(.+)$/.exec(line.trim());
      if (heading) { const Tag = 'h' + heading[1].length; blocks.push(h(Tag, { key: 'h' + index }, inlineFormat(heading[2], 'h' + index))); return; }
      const equation = /^(?:\$\$.*\$\$|\\\(.*\\\)|[A-Za-z0-9xπ√].*(?:=|→|\+|−|×|÷|²|³).*)$/.test(line.trim());
      blocks.push(h('p', { key: 'p' + index, className: equation ? 'pp-tutor-math-line' : '' }, inlineFormat(line, 'p' + index)));
    });
    flushList(); flushCode();
    return h('div', { className: 'pp-tutor-formatted' }, blocks);
  }

  function Tutor() {
    const [draft, setDraft] = React.useState('');
    const [messages, setMessages] = React.useState([{ role: 'assistant', content: welcome }]);
    const [busy, setBusy] = React.useState(false);
    const [notice, setNotice] = React.useState('');
    const [conversations, setConversations] = React.useState(readConversations);
    const conversationsRef = React.useRef(conversations);
    const [currentId, setCurrentId] = React.useState(null);
    const [sidebarOpen, setSidebarOpen] = React.useState(() => !window.matchMedia('(max-width: 760px)').matches);
    const listRef = React.useRef(null);
    const inputRef = React.useRef(null);

    React.useEffect(() => {
      if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
      if (!busy && inputRef.current) inputRef.current.focus();
    }, [messages, busy]);

    function saveConversation(id, nextMessages) {
      if (!id || !nextMessages.some((message) => message.role === 'user')) return;
      let result;
      try { result = upsertTutorConversation(window.localStorage, storageKey, conversationsRef.current, id, nextMessages); }
      catch (_) { result = { conversations: conversationsRef.current, saved: false }; }
      conversationsRef.current = result.conversations;
      if (!result.saved) setNotice('This browser could not save chat history. You can continue, but this conversation may not remain in the sidebar.');
      setConversations(result.conversations);
    }
    function localReply(text) { return navigationHelp.find((item) => item.match.test(text)); }
    function newConversation() {
      setCurrentId(null);
      setMessages([{ role: 'assistant', content: welcome }]);
      setNotice(''); setDraft('');
      if (window.matchMedia('(max-width: 760px)').matches) setSidebarOpen(false);
      inputRef.current?.focus();
    }
    function openConversation(chat) {
      setCurrentId(chat.id);
      setMessages(chat.messages.length ? chat.messages : [{ role: 'assistant', content: welcome }]);
      setNotice(''); setDraft('');
      if (window.matchMedia('(max-width: 760px)').matches) setSidebarOpen(false);
    }
    async function send(raw) {
      const text = String(raw || '').trim();
      if (!text || busy) return;
      const chatId = currentId || newId();
      setCurrentId(chatId);
      const history = [...messages, { role: 'user', content: text }];
      setMessages(history); setDraft(''); setNotice('');
      saveConversation(chatId, history);
      const local = localReply(text);
      if (local) {
        const updated = [...history, { role: 'assistant', content: local.text, label: local.label, href: local.href }];
        setMessages(updated); saveConversation(chatId, updated); return;
      }
      setBusy(true);
      try {
        const { supabase } = await import('./supabase.js');
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) {
          const updated = [...history, { role: 'assistant', content: 'Please sign in to your PrepPilot account to use the AI tutor. Your question has not been sent.', label: 'Go to login', href: 'login.html' }];
          setMessages(updated); saveConversation(chatId, updated); return;
        }
        const response = await fetch('/api/tutor', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
          body: JSON.stringify({ messages: history.slice(-14).map(({ role, content }) => ({ role, content })) })
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          if (response.status === 404) throw new Error('The AI tutor service is not deployed on this preview yet.');
          if (result.code === 'AI_QUOTA_EXCEEDED' || result.code === 'AI_RATE_LIMITED') throw new Error(result.error || 'The AI provider is temporarily rate-limited. Please retry later.');
          if (response.status === 403 && result.code === 'PREMIUM_REQUIRED') {
            const updated = [...history, { role: 'assistant', content: result.error || 'Academic tutoring is a Premium feature.', label: 'Explore Premium', href: result.upgradeUrl || 'upgrade.html' }];
            setMessages(updated); saveConversation(chatId, updated); return;
          }
          throw new Error(result.error || 'The tutor could not answer right now. Please try again.');
        }
        if (!result.reply || typeof result.reply !== 'string') throw new Error('The tutor returned an empty response. Please ask again.');
        const updated = [...history, { role: 'assistant', content: result.reply }];
        setMessages(updated); saveConversation(chatId, updated);
      } catch (error) {
        setNotice(error.message || 'The tutor is temporarily unavailable. Check your connection and try again.');
      } finally { setBusy(false); }
    }
    function submit(event) { event.preventDefault(); send(draft); }
    function keyDown(event) { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); send(draft); } }

    function renderMessages() {
      return h('div', { className: 'pp-assistant-messages', ref: listRef, 'aria-live': 'polite' },
        messages.map((message, index) => h('article', { key: `${currentId || 'new'}-${index}`, className: 'pp-assistant-message ' + (message.role === 'user' ? 'is-user' : 'is-guide') },
          message.role === 'assistant' ? h(FormattedReply, { text: message.content }) : h('p', null, message.content),
          message.href && h('a', { className: 'pp-assistant-action', href: message.href }, message.label + ' →')
        )),
        busy && h('div', { className: 'pp-assistant-message is-guide pp-assistant-typing', role: 'status', 'aria-label': 'Tutor is thinking' }, h('span'), h('span'), h('span'), h('em', null, 'Working through this…'))
      );
    }
    function renderPrompts() {
      if (messages.length !== 1) return null;
      return h('div', { className: fullPage ? 'pp-tutor-prompts' : 'pp-assistant-prompts' }, prompts.map((prompt) => h('button', { type: 'button', key: prompt, disabled: busy, onClick: () => send(prompt) }, prompt)));
    }
    function renderComposer(full = false) {
      return h(React.Fragment, null,
        notice && h('p', { className: 'pp-assistant-error', role: 'alert' }, notice),
        h('form', { className: 'pp-assistant-form', onSubmit: submit },
          h('label', { className: 'sr-only', htmlFor: 'pp-assistant-input' }, assistantName),
          h('textarea', { id: 'pp-assistant-input', ref: inputRef, value: draft, onChange: (event) => setDraft(event.target.value), onKeyDown: keyDown, placeholder: visiblePremium ? 'Ask a subject question…' : 'Ask how to use PrepPilot…', maxLength: 4000, rows: 1, autoComplete: 'off', disabled: busy }),
          h('button', { type: 'submit', 'aria-label': 'Send question', disabled: busy || !draft.trim() }, busy ? '…' : '↑')
        ),
        h('p', { className: 'pp-assistant-footnote' }, visiblePremium ? 'Gemini Free tier may use prompts to improve Google products · avoid names, contact details, and sensitive information' : 'Website-navigation guidance is answered locally · academic tutoring requires active Premium')
      );
    }

    if (fullPage) {
      const sortedHistory = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt);
      return h('div', { className: `pp-tutor-app${sidebarOpen ? ' is-sidebar-open' : ''}`, onKeyDown: (event) => { if (event.key === 'Escape') setSidebarOpen(false); } },
        h('button', { type: 'button', className: 'pp-tutor-scrim', onClick: () => setSidebarOpen(false), 'aria-label': 'Close navigation', tabIndex: sidebarOpen ? 0 : -1 }),
        h('aside', { className: 'pp-tutor-sidebar', 'aria-label': 'Tutor navigation', 'aria-hidden': !sidebarOpen },
          h('a', { className: 'pp-tutor-side-brand', href: 'dashboard.html', 'aria-label': 'PrepPilot dashboard' }, h('span', { className: 'pp-tutor-brandmark', 'aria-hidden': 'true' }, h('img', { src: '/icons/preppilot.svg', alt: '', width: 32, height: 32 })), h('span', null, h('strong', null, 'PrepPilot'), h('small', null, 'AI Tutor'))),
          h('button', { type: 'button', className: 'pp-tutor-new-chat', onClick: newConversation, disabled: busy }, h('span', { 'aria-hidden': 'true' }, '＋'), 'New chat'),
          h('div', { className: 'pp-tutor-history-label' }, 'RECENT CONVERSATIONS'),
          sortedHistory.length ? h('nav', { className: 'pp-tutor-history', 'aria-label': 'Previous conversations' }, sortedHistory.map((chat) => h('button', { type: 'button', key: chat.id, className: `pp-tutor-history-item${currentId === chat.id ? ' is-active' : ''}`, onClick: () => openConversation(chat), title: chat.title, disabled: busy },
            h('span', { className: 'pp-tutor-history-icon', 'aria-hidden': 'true' }, '◷'), h('span', { className: 'pp-tutor-history-copy' }, h('strong', null, chat.title), h('small', null, new Date(chat.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })))
          ))) : h('p', { className: 'pp-tutor-history-empty' }, 'Your saved chats will appear here after you ask a question.'),
          h('div', { className: 'pp-tutor-side-bottom' }, h('p', null, 'Conversation history is saved in this browser only.'), h('a', { href: 'dashboard.html', className: 'pp-tutor-dashboard-link' }, h('span', { 'aria-hidden': 'true' }, '←'), 'Back to dashboard'))
        ),
        h('main', { className: 'pp-tutor-workspace' },
          h('header', { className: 'pp-tutor-topbar' },
            h('button', { type: 'button', className: 'pp-tutor-menu-button', onClick: () => setSidebarOpen((open) => !open), 'aria-expanded': sidebarOpen, 'aria-label': sidebarOpen ? 'Collapse navigation' : 'Open navigation' }, h('span'), h('span'), h('span')),
            h('div', { className: 'pp-tutor-top-title' }, h('strong', null, 'PrepPilot AI Tutor'), h('small', null, visiblePremium ? 'Your personal UTME learning companion' : 'PrepPilot learning help')),
            h('button', { type: 'button', className: 'pp-tutor-top-new', onClick: newConversation, disabled: busy, 'aria-label': 'Start a new chat' }, h('span', { className: 'pp-tutor-top-new-icon', 'aria-hidden': 'true' }, '＋'), h('span', { className: 'pp-tutor-top-new-label' }, 'New chat'))
          ),
          h('div', { className: 'pp-tutor-subject-strip' }, 'Maths  ·  Sciences  ·  English  ·  Humanities  ·  UTME practice', visiblePremium && h('span', { className: 'pp-tutor-premium-chip' }, '✦ PREMIUM')),
          renderMessages(),
          renderPrompts(),
          h('div', { className: 'pp-tutor-composer-wrap' }, renderComposer(true))
        )
      );
    }

    return h(React.Fragment, null,
      h('a', { className: 'pp-assistant-launcher', href: 'tutor.html', 'aria-label': assistantName }, h('span', { 'aria-hidden': 'true' }, '✦'), h('span', { className: 'pp-assistant-launcher-label' }, assistantName))
    );
  }
  ReactDOM.createRoot(mount).render(h(Tutor));
})();
