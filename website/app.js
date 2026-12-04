// WhisperDesk Website Interactions (Theme Toggle, Live Preview, FAQ, Plan Modal)

(function () {
  const root = document.documentElement;
  const themeToggle = document.getElementById('themeToggle');
  const themeIcon = document.getElementById('themeIcon');
  const themeLabel = document.getElementById('themeLabel');

  function applyTheme(mode) {
    const isDark = mode === 'dark';
    root.classList.toggle('dark', isDark);
    if (themeIcon) themeIcon.textContent = isDark ? '☀' : '☾';
    if (themeLabel) themeLabel.textContent = isDark ? 'Light' : 'Dark';
    try {
      localStorage.setItem('whisperdesk-site-theme', mode);
    } catch {
      // ignore storage errors
    }
  }

  // Initialize theme (defaults to crisp White & Black light mode)
  let savedTheme = 'light';
  try {
    savedTheme = localStorage.getItem('whisperdesk-site-theme') || 'light';
  } catch {
    savedTheme = 'light';
  }
  applyTheme(savedTheme);

  themeToggle?.addEventListener('click', () => {
    const next = root.classList.contains('dark') ? 'light' : 'dark';
    applyTheme(next);
  });

  // Footer year
  const yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  // Interactive Mockup: Visible ON/OFF switch
  const mockVisibleBtn = document.getElementById('mockVisibleBtn');
  const mockVisibleSwitch = document.getElementById('mockVisibleSwitch');
  let mockVisibleOn = false;
  mockVisibleBtn?.addEventListener('click', () => {
    mockVisibleOn = !mockVisibleOn;
    mockVisibleSwitch?.classList.toggle('on', mockVisibleOn);
  });

  // Interactive Mockup: Mode Switcher
  const MODE_DEMOS = {
    interview: {
      question: '“Tell me about a time you handled a production outage under tight pressure.”',
      bullets: [
        '<strong>Situation:</strong> During a peak traffic release, checkout API latency spiked 6× due to a connection pool bottleneck.',
        '<strong>Action:</strong> I rolled back the leaky query, enabled read-replica routing, and added circuit-breaker alerts within 14 minutes.',
        '<strong>Result:</strong> Restored 99.98% uptime and cut p95 latency by 42% permanently.',
      ],
    },
    coding: {
      question: '“How would you design an LRU Cache with O(1) get and put operations?”',
      bullets: [
        '<strong>Data Structures:</strong> Combine a HashMap (key → node) with a Doubly Linked List to maintain recency order.',
        '<strong>Complexity:</strong> Both <code>get</code> and <code>put</code> run in O(1) time and O(capacity) space.',
        '<strong>Edge Case:</strong> Evict the tail node before inserting when at capacity; move accessed keys straight to the head.',
      ],
    },
    meeting: {
      question: '“Can we summarize the launch blockers and who owns each item before Friday?”',
      bullets: [
        '<strong>Auth Migration:</strong> Backend team finalizing token rotation by Wednesday 5 PM.',
        '<strong>QA Sign-off:</strong> Mobile regression pass scheduled Thursday morning after staging deploy.',
        '<strong>Decision Needed:</strong> Confirm whether legacy webhook retries stay enabled for 30 days.',
      ],
    },
    sales: {
      question: '“Your pricing looks good, but our security team worries about data leaving our devices.”',
      bullets: [
        '<strong>Local-First:</strong> Audio recordings and session history stay stored locally on the user’s machine.',
        '<strong>Stealth Privacy:</strong> Native Windows capture exclusion ensures overlays never leak onto shared screens.',
        '<strong>Follow-up:</strong> “Would a 5-minute live security walkthrough with your IT lead help move this forward?”',
      ],
    },
  };

  const mockQuestion = document.getElementById('mockQuestion');
  const mockBullets = document.getElementById('mockBullets');
  document.querySelectorAll('.mock-mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.mock-mode-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const mode = btn.getAttribute('data-mode') || 'interview';
      const demo = MODE_DEMOS[mode] || MODE_DEMOS.interview;
      if (mockQuestion) mockQuestion.textContent = demo.question;
      if (mockBullets) {
        mockBullets.innerHTML = demo.bullets.map((b) => `<li>${b}</li>`).join('');
      }
    });
  });

  // FAQ Accordion
  document.querySelectorAll('.faq-trigger').forEach((trigger) => {
    trigger.addEventListener('click', () => {
      const item = trigger.closest('.faq-item');
      if (!item) return;
      item.classList.toggle('open');
    });
  });

  // Plan / Download Modal
  const modal = document.getElementById('planModal');
  const modalClose = document.getElementById('modalClose');
  const modalPlanName = document.getElementById('modalPlanName');
  const modalPlanPrice = document.getElementById('modalPlanPrice');
  const modalForm = document.getElementById('modalForm');
  const modalEmail = document.getElementById('modalEmail');
  const modalStatus = document.getElementById('modalStatus');

  function openModal(plan, price) {
    if (modalPlanName) modalPlanName.textContent = plan;
    if (modalPlanPrice) modalPlanPrice.textContent = price;
    if (modalStatus) modalStatus.textContent = '';
    if (modalEmail) modalEmail.value = '';
    modal?.classList.add('open');
    modalEmail?.focus();
  }

  function closeModal() {
    modal?.classList.remove('open');
  }

  document.querySelectorAll('[data-plan]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const plan = btn.getAttribute('data-plan') || 'Free Daily Access';
      const price = btn.getAttribute('data-price') || '$0 · 5 min/day';
      openModal(plan, price);
    });
  });

  modalClose?.addEventListener('click', closeModal);
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });

  modalForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const email = modalEmail?.value?.trim();
    if (!email) return;
    const plan = modalPlanName?.textContent || 'WhisperDesk';
    if (modalStatus) {
      modalStatus.textContent = `✓ Ready! Download & ${plan} instructions queued for ${email}.`;
    }
  });
})();
