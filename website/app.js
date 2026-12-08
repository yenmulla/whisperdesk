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

  // Mobile navigation drawer
  const mobileMenuBtn = document.getElementById('mobileMenuBtn');
  const mobileNav = document.getElementById('mobileNav');
  function setMobileMenu(open) {
    if (!mobileNav || !mobileMenuBtn) return;
    mobileNav.classList.toggle('open', open);
    mobileMenuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    mobileMenuBtn.textContent = open ? '×' : '☰';
  }
  mobileMenuBtn?.addEventListener('click', () => {
    const isOpen = mobileNav?.classList.contains('open');
    setMobileMenu(!isOpen);
  });
  mobileNav?.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => setMobileMenu(false));
  });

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

  // Paystack Managed Backend URL (deployed Cloudflare Worker)
  const API_BASE = window.WHISPERDESK_API_URL || 'https://whisperdesk-api.whisperdesk-api.workers.dev';

  // Referral attribution (?ref=CODE persisted in localStorage for 90 days)
  function getStoredReferralCode() {
    try {
      const raw = localStorage.getItem('wd-ref-code');
      if (!raw) return '';
      const parsed = JSON.parse(raw);
      if (parsed && parsed.code && (!parsed.expiresAt || parsed.expiresAt > Date.now())) {
        return String(parsed.code);
      }
    } catch {
      // ignore
    }
    return '';
  }

  const urlParamsForRef = new URLSearchParams(window.location.search);
  const incomingRef = (urlParamsForRef.get('ref') || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 20);
  if (incomingRef) {
    try {
      localStorage.setItem(
        'wd-ref-code',
        JSON.stringify({ code: incomingRef, expiresAt: Date.now() + 90 * 24 * 60 * 60 * 1000 })
      );
      if (API_BASE && !sessionStorage.getItem(`wd-ref-clicked-${incomingRef}`)) {
        sessionStorage.setItem(`wd-ref-clicked-${incomingRef}`, '1');
        fetch(`${API_BASE.replace(/\/+$/, '')}/api/referrals/click`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: incomingRef }),
        }).catch(() => {});
      }
    } catch {
      // ignore
    }
  }

  // Plan / Paystack Checkout Modal
  const modal = document.getElementById('planModal');
  const modalClose = document.getElementById('modalClose');
  const modalTitle = document.getElementById('modalTitle');
  const modalDesc = document.getElementById('modalDesc');
  const modalPlanName = document.getElementById('modalPlanName');
  const modalPlanPrice = document.getElementById('modalPlanPrice');
  const modalForm = document.getElementById('modalForm');
  const modalEmail = document.getElementById('modalEmail');
  const modalStatus = document.getElementById('modalStatus');
  let selectedPlanId = 'free';

  function openModal(plan, price, planId) {
    selectedPlanId = planId || 'free';
    if (modalTitle) {
      modalTitle.textContent = selectedPlanId === 'free' ? 'Start Free (5 min/day)' : 'Checkout with Paystack';
    }
    if (modalDesc) {
      modalDesc.textContent =
        selectedPlanId === 'free'
          ? 'Download WhisperDesk for Windows and enjoy 5 free minutes every single day — no card required.'
          : 'Enter your email to proceed to secure Paystack USD checkout. Your License Key will be shown immediately after payment.';
    }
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
      const planId = btn.getAttribute('data-plan-id') || 'free';
      if (planId === 'free') {
        const dl = document.getElementById('download');
        dl?.scrollIntoView({ behavior: 'smooth' });
        return;
      }
      openModal(plan, price, planId);
    });
  });

  modalClose?.addEventListener('click', closeModal);
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeModal();
      setMobileMenu(false);
    }
  });

  modalForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = modalEmail?.value?.trim();
    if (!email) return;

    if (!API_BASE) {
      if (modalStatus) {
        modalStatus.textContent =
          'Deploy backend/ to Cloudflare Workers and set API_BASE in website/app.js to enable live Paystack checkout.';
      }
      return;
    }

    if (modalStatus) modalStatus.textContent = 'Connecting to Paystack...';
    try {
      const res = await fetch(`${API_BASE.replace(/\/+$/, '')}/api/paystack/initialize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          plan: selectedPlanId,
          callbackUrl: window.location.origin + window.location.pathname,
          referralCode: getStoredReferralCode() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.authorization_url) {
        if (modalStatus) modalStatus.textContent = data.error || 'Could not start Paystack checkout.';
        return;
      }
      window.location.href = data.authorization_url;
    } catch {
      if (modalStatus) modalStatus.textContent = 'Network error connecting to Paystack backend.';
    }
  });

  // Handle Paystack redirect (?reference=...) and display provisioned License Key
  const params = new URLSearchParams(window.location.search);
  const reference = params.get('reference') || params.get('trxref');
  if (reference && API_BASE) {
    openModal('Verifying Payment...', 'Paystack USD', 'verify');
    if (modalStatus) modalStatus.textContent = 'Verifying your Paystack payment...';
    fetch(`${API_BASE.replace(/\/+$/, '')}/api/paystack/verify?reference=${encodeURIComponent(reference)}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.ok && data.licenseKey) {
          if (modalTitle) modalTitle.textContent = 'Payment Confirmed!';
          if (modalDesc) {
            modalDesc.textContent =
              'Copy your WhisperDesk Pro License Key below and paste it inside the desktop app (Settings → Subscription).';
          }
          if (modalPlanName) modalPlanName.textContent = data.planName || 'WhisperDesk Pro';
          if (modalPlanPrice) modalPlanPrice.textContent = data.licenseKey;
          if (modalStatus) {
            modalStatus.textContent = `✓ License Key: ${data.licenseKey} (copied or save this key!)`;
            navigator.clipboard?.writeText(data.licenseKey).catch(() => {});
          }
        } else if (modalStatus) {
          modalStatus.textContent = data.error || 'Could not verify payment reference.';
        }
      })
      .catch(() => {
        if (modalStatus) modalStatus.textContent = 'Network error verifying Paystack payment.';
      });
  }

  // Lightweight privacy-friendly website analytics (page views + download clicks)
  if (API_BASE) {
    const apiRoot = API_BASE.replace(/\/+$/, '');
    fetch(`${apiRoot}/api/analytics/web`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'page_view' }),
    }).catch(() => {});

    document.querySelectorAll('a[href*=".exe"]').forEach((link) => {
      link.addEventListener('click', () => {
        const payload = JSON.stringify({ event: 'download_click' });
        if (navigator.sendBeacon) {
          navigator.sendBeacon(`${apiRoot}/api/analytics/web`, new Blob([payload], { type: 'application/json' }));
        } else {
          fetch(`${apiRoot}/api/analytics/web`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: payload,
            keepalive: true,
          }).catch(() => {});
        }
      });
    });
  }

  // Referral Program (30% Forever) form & live stats
  const referralForm = document.getElementById('referralForm');
  const referralEmail = document.getElementById('referralEmail');
  const referralPayout = document.getElementById('referralPayout');
  const referralSubmitBtn = document.getElementById('referralSubmitBtn');
  const referralStatus = document.getElementById('referralStatus');
  const referralResult = document.getElementById('referralResult');
  const referralLinkOutput = document.getElementById('referralLinkOutput');
  const copyReferralBtn = document.getElementById('copyReferralBtn');
  const refStatClicks = document.getElementById('refStatClicks');
  const refStatReferrals = document.getElementById('refStatReferrals');
  const refStatEarned = document.getElementById('refStatEarned');
  const refStatPending = document.getElementById('refStatPending');

  function renderAffiliateData(data) {
    if (!data || !data.affiliate) return;
    const a = data.affiliate;
    if (referralLinkOutput) referralLinkOutput.value = data.referralUrl || '';
    if (refStatClicks) refStatClicks.textContent = String(a.clicks || 0);
    if (refStatReferrals) refStatReferrals.textContent = String(a.referrals || 0);
    if (refStatEarned) refStatEarned.textContent = `$${Number(a.earnedUsd || 0).toFixed(2).replace(/\.00$/, '')}`;
    if (refStatPending) refStatPending.textContent = `$${Number(a.pendingUsd || 0).toFixed(2).replace(/\.00$/, '')}`;
    if (referralResult) referralResult.style.display = 'block';
  }

  referralForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = referralEmail?.value?.trim();
    const payoutMethod = referralPayout?.value?.trim() || '';
    if (!email || !API_BASE) return;

    if (referralSubmitBtn) {
      referralSubmitBtn.disabled = true;
      referralSubmitBtn.textContent = 'Generating Link...';
    }
    if (referralStatus) referralStatus.textContent = '';

    try {
      const res = await fetch(`${API_BASE.replace(/\/+$/, '')}/api/referrals/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, payoutMethod }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        if (referralStatus) referralStatus.textContent = data.error || 'Could not create referral link.';
        return;
      }
      try {
        localStorage.setItem('wd-my-affiliate-email', email);
      } catch {
        // ignore
      }
      renderAffiliateData(data);
      if (referralStatus) {
        referralStatus.textContent = '✓ Your 30% lifetime referral link is ready! Share it anywhere.';
      }
    } catch {
      if (referralStatus) referralStatus.textContent = 'Network error. Please try again.';
    } finally {
      if (referralSubmitBtn) {
        referralSubmitBtn.disabled = false;
        referralSubmitBtn.textContent = 'Update / Refresh Stats';
      }
    }
  });

  copyReferralBtn?.addEventListener('click', () => {
    const val = referralLinkOutput?.value;
    if (!val) return;
    navigator.clipboard?.writeText(val).then(() => {
      copyReferralBtn.textContent = 'Copied!';
      setTimeout(() => {
        copyReferralBtn.textContent = 'Copy';
      }, 1800);
    }).catch(() => {});
  });

  // Auto-load saved affiliate stats if user already joined on this browser
  try {
    const savedAffEmail = localStorage.getItem('wd-my-affiliate-email');
    if (savedAffEmail && API_BASE && referralEmail) {
      referralEmail.value = savedAffEmail;
      fetch(`${API_BASE.replace(/\/+$/, '')}/api/referrals/stats?email=${encodeURIComponent(savedAffEmail)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.ok) renderAffiliateData(data);
        })
        .catch(() => {});
    }
  } catch {
    // ignore
  }
})();
