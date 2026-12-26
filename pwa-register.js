(() => {
  // The previous Vercel hostname is kept alive during migration, but Cloudflare
  // Pages is canonical for every page and auth callback. Preserve safe local paths.
  if (location.hostname === 'yourquizapp.vercel.app') {
    const canonical = new URL(location.pathname + location.search + location.hash, 'https://prep-pilot-app.pages.dev');
    location.replace(canonical.href);
    return;
  }
  // The official PrepPilot SVG mark is also the fallback favicon across every route.
  if (!document.querySelector('link[rel="icon"]')) {
    const favicon = document.createElement('link'); favicon.rel = 'icon'; favicon.type = 'image/svg+xml'; favicon.href = '/icons/preppilot.svg'; document.head.append(favicon);
  }
  // Authenticated learning routes share a small app shell while retaining page-specific controls.
  if (document.body?.dataset.requireAccount) {
    if (!document.querySelector('link[data-pp-app-shell]')) {
      const stylesheet = document.createElement('link'); stylesheet.rel = 'stylesheet'; stylesheet.href = '/style/app-shell.css'; stylesheet.dataset.ppAppShell = 'true'; document.head.append(stylesheet);
    }
    const shellScript = document.createElement('script'); shellScript.src = '/script/app-shell.js'; shellScript.defer = true; document.body.append(shellScript);
  }
  const adminHtmlPaths = ['/admin.html','/admin-questions.html','/admin-bulk.html','/admin-championship.html','/admin-lessons.html','/admin-question-counts.html','/admin-question-review.html','/admin-reports.html','/add-question.html','/add-championship-question.html'];
  const adminPaths = new Set(adminHtmlPaths.flatMap(path => [path, path.replace(/\.html$/, '')]));
  if (adminPaths.has(location.pathname)) {
    document.body.classList.add('pp-admin-page');
    const stylesheet = document.createElement('link'); stylesheet.rel = 'stylesheet'; stylesheet.href = '/style/admin-shell.css'; document.head.append(stylesheet);
    const shellScript = document.createElement('script'); shellScript.type = 'module'; shellScript.src = '/script/admin-shell.js'; document.body.append(shellScript);
  }
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', async () => {
      try {
        const registration = await navigator.serviceWorker.register('/service-worker.js', { scope: '/', updateViaCache: 'none' });
        // Check the worker script on normal app loads; the old worker used a cache-first
        // strategy for unversioned CSS/JS and could preserve stale assets across releases.
        if (navigator.onLine) await registration.update();
      } catch (error) {
        console.warn('PrepPilot offline shell unavailable:', error);
      }
    });
  }
  // Small first-launch brand moment in installed mode; never blocks ordinary web navigation.
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
  if (standalone && !sessionStorage.getItem('ppSplashShown')) {
    sessionStorage.setItem('ppSplashShown', '1');
    const splash = document.createElement('div'); splash.setAttribute('role', 'status'); splash.setAttribute('aria-label', 'PrepPilot is ready');
    splash.innerHTML = '<div style="width:56px;height:56px;border-radius:18px;display:grid;place-items:center;background:linear-gradient(135deg,#4055df,#7650d8 70%,#18aa9a);color:#fff;font-size:30px;box-shadow:0 12px 26px #3e47a344">✦</div><strong style="font:800 20px system-ui;letter-spacing:-.4px">PrepPilot</strong><span style="font:12px system-ui;color:#65719a">Learn. Practise. Progress.</span>';
    Object.assign(splash.style, { position:'fixed', inset:'0', zIndex:'20000', display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', gap:'13px', background:'linear-gradient(145deg,#dfe7ff,#eee3ff 55%,#d7f1ec)', transition:'opacity .35s ease' });
    document.body.append(splash); requestAnimationFrame(() => setTimeout(() => { splash.style.opacity='0'; setTimeout(() => splash.remove(), 380); }, 420));
  }
  // Signal connectivity loss without suggesting that server-dependent features work offline.
  if (!navigator.onLine) showOffline();
  window.addEventListener('offline', showOffline);
  window.addEventListener('online', () => document.getElementById('pp-offline-status')?.remove());
  function showOffline() {
    if (!document.body || document.getElementById('pp-offline-status')) return;
    const note=document.createElement('div'); note.id='pp-offline-status'; note.setAttribute('role','status');
    note.textContent='You’re offline. Cached pages may be available; sign-in, AI tutoring and live updates need internet.';
    Object.assign(note.style,{position:'fixed',top:'8px',left:'50%',transform:'translateX(-50%)',zIndex:'15000',width:'min(94vw,700px)',padding:'11px 15px',borderRadius:'13px',background:'linear-gradient(110deg,#9d334a,#bb5e39)',color:'#fff',boxShadow:'0 8px 24px #5c203344',font:'650 12px/1.45 system-ui',textAlign:'center'});
    document.body.append(note);
  }
  let installPrompt;
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault(); installPrompt=event;
    if(document.getElementById('pp-install-app'))return;
    const button=document.createElement('button'); button.id='pp-install-app'; button.type='button'; button.textContent='＋ Install PrepPilot'; button.setAttribute('aria-label','Install PrepPilot app');
    Object.assign(button.style,{position:'fixed',zIndex:'9997',left:'max(16px, env(safe-area-inset-left))',bottom:'max(20px, env(safe-area-inset-bottom))',minHeight:'48px',padding:'12px 16px',border:'0',borderRadius:'999px',color:'#fff',background:'linear-gradient(110deg,#4055df,#7650d8)',font:'700 13px system-ui',boxShadow:'0 8px 22px #29378b40',cursor:'pointer'});
    button.addEventListener('click',async()=>{if(!installPrompt)return;installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;button.remove()});document.body.append(button);
  });
  window.addEventListener('appinstalled',()=>{document.getElementById('pp-install-app')?.remove();installPrompt=null});
  const ios=/iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  if(ios&&!standalone&&!document.getElementById('pp-ios-install-help')){
    const button=document.createElement('button');button.id='pp-ios-install-help';button.type='button';button.textContent='＋ Add to Home Screen';
    Object.assign(button.style,{position:'fixed',zIndex:'9997',left:'max(16px, env(safe-area-inset-left))',bottom:'max(20px, env(safe-area-inset-bottom))',minHeight:'48px',padding:'12px 16px',border:'1px solid #cbd4f2',borderRadius:'999px',color:'#34428e',background:'linear-gradient(120deg,#f3f0ff,#e7f8f3)',font:'700 13px system-ui',boxShadow:'0 8px 22px #29378b25',cursor:'pointer'});
    button.addEventListener('click',()=>{let dialog=document.getElementById('pp-ios-instructions');if(dialog){dialog.showModal();return}dialog=document.createElement('dialog');dialog.id='pp-ios-instructions';dialog.setAttribute('aria-labelledby','pp-ios-title');dialog.innerHTML='<form method="dialog" style="max-width:440px;padding:24px;border:0;border-radius:22px;background:linear-gradient(145deg,#f4f1ff,#e6f8f2);color:#202b57;font-family:system-ui"><button aria-label="Close instructions" style="float:right;border:0;background:transparent;font-size:24px;cursor:pointer">×</button><p style="color:#6354c9;font-weight:800;letter-spacing:.08em;font-size:11px">INSTALL PREPPILOT ON IPHONE</p><h2 id="pp-ios-title">Add PrepPilot to your Home Screen</h2><ol style="line-height:1.8;padding-left:22px"><li>Open this page in <strong>Safari</strong>.</li><li>Tap Safari’s <strong>Share</strong> button (the square with an upward arrow).</li><li>Choose <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.</li></ol><p style="font-size:12px;color:#66718e">This iPhone installation is provided by Safari. Live AI, account and sync features still require internet.</p><button style="padding:10px 16px;border:0;border-radius:11px;background:linear-gradient(110deg,#4055df,#7650d8);color:#fff;font-weight:750">Got it</button></form>';dialog.style.cssText='border:0;padding:0;border-radius:22px;box-shadow:0 24px 70px #1c285544;max-width:calc(100vw - 28px)';dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close()});document.body.append(dialog);dialog.showModal()});document.body.append(button);
  }
})();
