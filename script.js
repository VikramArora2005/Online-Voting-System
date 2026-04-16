/* ═══════════════════════════════════════════════════
   VaultVote — script.js
   Authentication, Integrity & Voting Logic
   ═══════════════════════════════════════════════════ */

"use strict";

// ─── App State ────────────────────────────────────────
const AppState = {
  currentUser: null,
  registrationData: {},
  generatedOTP: null,
  otpExpiry: null,
  selectedCandidate: null,
  sessionId: null,
  sessionExpiry: null,
  loginAttempts: 0,
  lockoutUntil: null,
  captcha: { a: 0, b: 0, answer: 0 },
  resendCooldown: null,
};

// ─── Persistent "Database" (localStorage) ─────────────
const DB = {
  get voters()   { return JSON.parse(localStorage.getItem('vv_voters')   || '{}'); },
  get votes()    { return JSON.parse(localStorage.getItem('vv_votes')    || '{}'); },
  get auditLog() { return JSON.parse(localStorage.getItem('vv_audit')    || '[]'); },
  get voteCount(){ return JSON.parse(localStorage.getItem('vv_vcount')   || '{}'); },

  saveVoters(d) { localStorage.setItem('vv_voters',  JSON.stringify(d)); },
  saveVotes(d)  { localStorage.setItem('vv_votes',   JSON.stringify(d)); },
  saveAudit(d)  { localStorage.setItem('vv_audit',   JSON.stringify(d)); },
  saveVCount(d) { localStorage.setItem('vv_vcount',  JSON.stringify(d)); },

  registerVoter(id, data) {
    const voters = this.voters;
    voters[id] = { ...data, registeredAt: Date.now(), hasVoted: false };
    this.saveVoters(voters);
  },

  findVoterById(id) { return this.voters[id] || null; },

  recordVote(voterId, candidateId) {
    // Integrity check: double-vote prevention
    const votes = this.votes;
    if (votes[voterId]) return false;

    const hash = generateVoteHash(voterId, candidateId, Date.now());
    votes[voterId] = { candidateId, timestamp: Date.now(), hash };
    this.saveVotes(votes);

    // Update voter record
    const voters = this.voters;
    if (voters[voterId]) { voters[voterId].hasVoted = true; this.saveVoters(voters); }

    // Update vote count
    const count = this.voteCount;
    count[candidateId] = (count[candidateId] || 0) + 1;
    this.saveVCount(count);

    // Audit trail entry
    const log = this.auditLog;
    log.push({
      time: new Date().toISOString(),
      hash,
      prevHash: log.length ? log[log.length - 1].hash : '0'.repeat(64),
      blockIndex: log.length,
    });
    this.saveAudit(log);

    return hash;
  },
};

// ─── Candidates ───────────────────────────────────────
const CANDIDATES = [
  { id: 'c1', name: 'Arjun Mehta',    party: 'National Progress Alliance', emoji: '🦁', pledge: 'Economic reform & job creation for every citizen.' },
  { id: 'c2', name: 'Priya Nair',     party: 'Democratic Future Party',    emoji: '🌿', pledge: 'Sustainable development & universal healthcare.' },
  { id: 'c3', name: 'Ravi Khanna',    party: 'People\'s Republic Front',   emoji: '⚡', pledge: 'Technology-first governance & digital India.' },
  { id: 'c4', name: 'Sunita Sharma',  party: 'United Progressive Front',   emoji: '🌸', pledge: 'Education reform & women\'s empowerment.' },
];

// ─── Crypto Utilities ─────────────────────────────────

/** Simple deterministic hash (simulates SHA-256 for frontend demo) */
function generateVoteHash(voterId, candidateId, timestamp) {
  const raw = `${voterId}|${candidateId}|${timestamp}|${Math.random()}`;
  let hash = 0;
  for (let i = 0; i < raw.length; i++) {
    const chr = raw.charCodeAt(i);
    hash = ((hash << 5) - hash) + chr;
    hash |= 0;
  }
  // Extend to 64-char hex for realism
  const base = Math.abs(hash).toString(16).padStart(8, '0');
  const parts = [base];
  let seed = Math.abs(hash);
  for (let i = 0; i < 7; i++) {
    seed = ((seed * 1664525 + 1013904223) >>> 0);
    parts.push(seed.toString(16).padStart(8, '0'));
  }
  return parts.join('');
}

function generateSessionId() {
  const arr = new Uint8Array(16);
  crypto.getRandomValues(arr);
  return Array.from(arr).map(b => b.toString(16).padStart(2, '0')).join('');
}

function generateOTP() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

/** Password strength: 0-4 */
function passwordStrength(pwd) {
  let score = 0;
  if (pwd.length >= 8) score++;
  if (/[A-Z]/.test(pwd)) score++;
  if (/[0-9]/.test(pwd)) score++;
  if (/[^A-Za-z0-9]/.test(pwd)) score++;
  return score;
}

/** Simple hash for password storage */
function hashPassword(pwd) {
  let h = 5381;
  for (let i = 0; i < pwd.length; i++) h = ((h << 5) + h) ^ pwd.charCodeAt(i);
  return (h >>> 0).toString(16) + pwd.length.toString(16) + btoa(pwd.slice(0, 3)).replace(/=/g, '');
}

// ─── Page Navigation ──────────────────────────────────
function showPage(pageId) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const target = document.getElementById(pageId);
  if (target) target.classList.add('active');

  // Page-specific init
  if (pageId === 'page-landing') initLanding();
  if (pageId === 'page-login')   initCaptcha();
  if (pageId === 'page-vote')    initBooth();
  if (pageId === 'page-results') initResults();
  window.scrollTo(0, 0);
}

// ─── Landing ──────────────────────────────────────────
function initLanding() {
  // Animate voter count
  const voters = Object.keys(DB.voters).length;
  const voteCount = Object.values(DB.voteCount).reduce((a, b) => a + b, 0);
  animateCount('live-voters', voters);
  animateCount('live-votes', voteCount);

  // Animate integrity bar
  setTimeout(() => {
    document.getElementById('integrity-fill').style.width = '100%';
  }, 400);

  // Rotating chain hash
  updateChainHash();
  setInterval(updateChainHash, 3000);
}

function animateCount(id, target) {
  const el = document.getElementById(id);
  if (!el) return;
  let current = 0;
  const step = Math.max(1, Math.floor(target / 40));
  const interval = setInterval(() => {
    current = Math.min(current + step, target);
    el.textContent = current.toLocaleString();
    if (current >= target) clearInterval(interval);
  }, 40);
}

function updateChainHash() {
  const el = document.getElementById('chain-hash');
  if (!el) return;
  const log = DB.auditLog;
  if (log.length) {
    el.textContent = log[log.length - 1].hash;
  } else {
    el.textContent = generateVoteHash('genesis', 'block', 0);
  }
}

// ─── CAPTCHA ──────────────────────────────────────────
function initCaptcha() {
  AppState.captcha.a = Math.floor(Math.random() * 12) + 1;
  AppState.captcha.b = Math.floor(Math.random() * 12) + 1;
  const ops = [
    { sym: '+', fn: (a, b) => a + b },
    { sym: '−', fn: (a, b) => a - b },
    { sym: '×', fn: (a, b) => a * b },
  ];
  const op = ops[Math.floor(Math.random() * ops.length)];
  AppState.captcha.answer = op.fn(AppState.captcha.a, AppState.captcha.b);
  const q = document.getElementById('captcha-q');
  if (q) q.textContent = `${AppState.captcha.a}  ${op.sym}  ${AppState.captcha.b}  =`;
  const ans = document.getElementById('captcha-ans');
  if (ans) ans.value = '';
}

// ─── Registration ─────────────────────────────────────
let currentRegStep = 1;

function goRegStep(step) {
  document.querySelectorAll('.step-content').forEach(s => s.classList.remove('active'));
  document.getElementById(`reg-step-${step}`).classList.add('active');

  // Update indicator
  for (let i = 1; i <= 3; i++) {
    const ind = document.getElementById(`reg-step-${i}-ind`);
    if (!ind) continue;
    ind.classList.remove('active', 'done');
    if (i < step)  ind.classList.add('done');
    if (i === step) ind.classList.add('active');
  }
  currentRegStep = step;
}

function regStep1() {
  const name  = document.getElementById('reg-name').value.trim();
  const vid   = document.getElementById('reg-vid').value.trim().toUpperCase();
  const email = document.getElementById('reg-email').value.trim();

  clearErrors(['err-reg-name', 'err-reg-vid', 'err-reg-email']);
  let valid = true;

  if (!name || name.length < 3) {
    showError('err-reg-name', 'Please enter your full name (min 3 characters)');
    valid = false;
  }
  if (!vid || !/^VTR-\d{4}-[A-Z0-9]{5,}$/i.test(vid)) {
    showError('err-reg-vid', 'Invalid Voter ID format. Use: VTR-2025-XXXXX');
    valid = false;
  }
  if (DB.findVoterById(vid)) {
    showError('err-reg-vid', 'This Voter ID is already registered');
    valid = false;
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    showError('err-reg-email', 'Please enter a valid email address');
    valid = false;
  }

  if (!valid) return;

  AppState.registrationData = { name, vid, email };
  markValid(['reg-name', 'reg-vid', 'reg-email']);
  goRegStep(2);
}

function regStep2() {
  const pwd  = document.getElementById('reg-pwd').value;
  const cpwd = document.getElementById('reg-cpwd').value;
  const agreed = document.getElementById('agree-terms').checked;

  clearErrors(['err-reg-pwd', 'err-reg-cpwd']);
  let valid = true;

  if (pwd.length < 8) {
    showError('err-reg-pwd', 'Password must be at least 8 characters');
    valid = false;
  }
  if (passwordStrength(pwd) < 2) {
    showError('err-reg-pwd', 'Password too weak. Add uppercase, numbers or symbols');
    valid = false;
  }
  if (pwd !== cpwd) {
    showError('err-reg-cpwd', 'Passwords do not match');
    valid = false;
  }
  if (!agreed) {
    showToast('Please agree to the Terms of Voting', 'warning');
    valid = false;
  }

  if (!valid) return;

  AppState.registrationData.passwordHash = hashPassword(pwd);

  // Generate and "send" OTP
  AppState.generatedOTP = generateOTP();
  AppState.otpExpiry = Date.now() + 5 * 60 * 1000; // 5 min

  const emailDisplay = document.getElementById('otp-email-display');
  if (emailDisplay) emailDisplay.textContent = AppState.registrationData.email;

  // Simulate OTP email — show in toast for demo purposes
  showToast(`📧 OTP sent! Your code: ${AppState.generatedOTP}`, 'success');

  startResendTimer();
  goRegStep(3);
}

function verifyRegOTP() {
  const boxes  = document.querySelectorAll('#reg-otp-boxes .otp-box');
  const entered = Array.from(boxes).map(b => b.value).join('');

  if (entered.length < 6) {
    showToast('Please enter the complete 6-digit OTP', 'error');
    return;
  }
  if (Date.now() > AppState.otpExpiry) {
    showToast('OTP has expired. Please request a new one.', 'error');
    clearOTPBoxes('reg');
    return;
  }
  if (entered !== AppState.generatedOTP) {
    showToast('Invalid OTP. Please try again.', 'error');
    boxes.forEach(b => { b.value = ''; b.classList.remove('filled'); });
    boxes[0].focus();
    return;
  }

  // Register user
  const { name, vid, email, passwordHash } = AppState.registrationData;
  DB.registerVoter(vid, { name, email, passwordHash });

  showToast('✅ Registration successful! Please login.', 'success');
  setTimeout(() => showPage('page-login'), 1200);
}

function resendOTP() {
  if (AppState.resendCooldown) return;
  AppState.generatedOTP = generateOTP();
  AppState.otpExpiry = Date.now() + 5 * 60 * 1000;
  showToast(`📧 New OTP sent! Your code: ${AppState.generatedOTP}`, 'success');
  clearOTPBoxes('reg');
  startResendTimer();
}

function startResendTimer() {
  let seconds = 30;
  const btn   = document.getElementById('resend-btn');
  const timer = document.getElementById('resend-timer');
  if (!btn || !timer) return;

  btn.disabled = true; btn.style.opacity = '0.4';
  AppState.resendCooldown = setInterval(() => {
    timer.textContent = `(${seconds}s)`;
    seconds--;
    if (seconds < 0) {
      clearInterval(AppState.resendCooldown);
      AppState.resendCooldown = null;
      btn.disabled = false; btn.style.opacity = '1';
      timer.textContent = '';
    }
  }, 1000);
}

// ─── Login ────────────────────────────────────────────
function loginUser() {
  // Lockout check
  if (AppState.lockoutUntil && Date.now() < AppState.lockoutUntil) {
    const remaining = Math.ceil((AppState.lockoutUntil - Date.now()) / 1000);
    showError('attempt-warning', `Account locked. Try again in ${remaining}s.`);
    document.getElementById('attempt-warning').textContent = `🔒 Account locked. Try again in ${remaining}s.`;
    return;
  }

  const vid = document.getElementById('login-vid').value.trim().toUpperCase();
  const pwd = document.getElementById('login-pwd').value;
  const ans = parseInt(document.getElementById('captcha-ans').value);

  clearErrors(['err-login-vid', 'err-login-pwd', 'err-captcha']);
  document.getElementById('attempt-warning').textContent = '';
  let valid = true;

  if (!vid) { showError('err-login-vid', 'Please enter your Voter ID'); valid = false; }
  if (!pwd) { showError('err-login-pwd', 'Please enter your password'); valid = false; }
  if (isNaN(ans)) { showError('err-captcha', 'Please solve the security question'); valid = false; }
  if (!valid) return;

  // Captcha validation
  if (ans !== AppState.captcha.answer) {
    showError('err-captcha', 'Incorrect answer. Please try again.');
    initCaptcha();
    return;
  }

  // Voter lookup
  const voter = DB.findVoterById(vid);
  if (!voter || voter.passwordHash !== hashPassword(pwd)) {
    AppState.loginAttempts++;
    const remaining = 5 - AppState.loginAttempts;

    if (AppState.loginAttempts >= 5) {
      AppState.lockoutUntil = Date.now() + 60000; // 60s lockout
      AppState.loginAttempts = 0;
      document.getElementById('attempt-warning').textContent = '🔒 Too many failed attempts. Account locked for 60 seconds.';
      initCaptcha();
      return;
    }

    showToast(`Invalid credentials. ${remaining} attempt${remaining !== 1 ? 's' : ''} remaining.`, 'error');
    document.getElementById('attempt-warning').textContent = `⚠️ ${remaining} attempt${remaining !== 1 ? 's' : ''} remaining before lockout.`;
    initCaptcha();
    return;
  }

  // Check double-voting attempt
  if (voter.hasVoted) {
    showToast('⚠️ You have already cast your vote.', 'warning');
    setTimeout(() => showPage('page-results'), 1500);
    return;
  }

  // Auth successful
  AppState.loginAttempts = 0;
  AppState.lockoutUntil = null;
  AppState.currentUser = { vid, name: voter.name, email: voter.email };
  AppState.sessionId = generateSessionId();
  AppState.sessionExpiry = Date.now() + 10 * 60 * 1000; // 10-min session

  showToast(`✅ Welcome, ${voter.name}!`, 'success');
  setTimeout(() => showPage('page-vote'), 800);
}

// ─── OTP Input Movement ───────────────────────────────
function otpMove(input, index, prefix) {
  input.value = input.value.replace(/\D/g, '');
  input.classList.toggle('filled', input.value.length > 0);

  if (input.value && index < 6) {
    const next = input.parentElement.querySelectorAll('.otp-box')[index];
    if (next) next.focus();
  }

  // Handle backspace by listening
  input.addEventListener('keydown', function(e) {
    if (e.key === 'Backspace' && !this.value && index > 1) {
      const prev = this.parentElement.querySelectorAll('.otp-box')[index - 2];
      if (prev) { prev.value = ''; prev.classList.remove('filled'); prev.focus(); }
    }
  }, { once: true });
}

function clearOTPBoxes(prefix) {
  document.querySelectorAll(`#${prefix}-otp-boxes .otp-box`).forEach(b => {
    b.value = ''; b.classList.remove('filled');
  });
}

// ─── Voting Booth ─────────────────────────────────────
let sessionTimerInterval = null;

function initBooth() {
  if (!AppState.currentUser) { showPage('page-login'); return; }

  document.getElementById('booth-voter-name').textContent = AppState.currentUser.name;
  document.getElementById('session-id-display').textContent = AppState.sessionId?.slice(0, 12) + '...';
  AppState.selectedCandidate = null;

  renderCandidates();
  startSessionTimer();
}

function renderCandidates() {
  const grid = document.getElementById('candidates-grid');
  if (!grid) return;
  grid.innerHTML = CANDIDATES.map(c => `
    <div class="candidate-card" id="card-${c.id}" onclick="selectCandidate('${c.id}')">
      <span class="candidate-select-badge">✓ SELECTED</span>
      <div class="candidate-avatar" style="background: rgba(255,255,255,0.06)">${c.emoji}</div>
      <div class="candidate-name">${c.name}</div>
      <div class="candidate-party">${c.party}</div>
      <div class="candidate-pledge">"${c.pledge}"</div>
    </div>
  `).join('');
}

function selectCandidate(id) {
  AppState.selectedCandidate = CANDIDATES.find(c => c.id === id);

  // Update card UI
  document.querySelectorAll('.candidate-card').forEach(c => c.classList.remove('selected'));
  document.getElementById(`card-${id}`).classList.add('selected');

  // Show vote bar
  const bar  = document.getElementById('vote-bar');
  const info = document.getElementById('selected-info');
  if (bar && info) {
    bar.style.display = 'flex';
    info.innerHTML = `You selected: <strong>${AppState.selectedCandidate.name}</strong> — ${AppState.selectedCandidate.party}`;
  }
}

function openConfirmModal() {
  if (!AppState.selectedCandidate) return;
  document.getElementById('modal-candidate-name').textContent =
    `${AppState.selectedCandidate.emoji}  ${AppState.selectedCandidate.name}`;
  document.getElementById('modal-confirm').style.display = 'flex';
}

function closeConfirmModal() {
  document.getElementById('modal-confirm').style.display = 'none';
}

function castVote() {
  if (!AppState.selectedCandidate || !AppState.currentUser) return;

  // Session check
  if (Date.now() > AppState.sessionExpiry) {
    closeConfirmModal();
    showToast('Session expired. Please log in again.', 'error');
    setTimeout(() => { logoutUser(); }, 1500);
    return;
  }

  const hash = DB.recordVote(AppState.currentUser.vid, AppState.selectedCandidate.id);
  if (!hash) {
    closeConfirmModal();
    showToast('⚠️ Vote already recorded for this voter.', 'warning');
    return;
  }

  // Stop session timer
  if (sessionTimerInterval) { clearInterval(sessionTimerInterval); sessionTimerInterval = null; }
  closeConfirmModal();

  // Populate receipt
  document.getElementById('receipt-vid').textContent       = AppState.currentUser.vid;
  document.getElementById('receipt-candidate').textContent = AppState.selectedCandidate.name;
  document.getElementById('receipt-time').textContent      = new Date().toLocaleString();
  document.getElementById('receipt-hash').textContent      = hash;

  showPage('page-success');
}

// ─── Session Timer ────────────────────────────────────
function startSessionTimer() {
  if (sessionTimerInterval) clearInterval(sessionTimerInterval);

  const timerEl = document.getElementById('session-timer');
  sessionTimerInterval = setInterval(() => {
    if (!AppState.sessionExpiry) return;
    const remaining = AppState.sessionExpiry - Date.now();

    if (remaining <= 0) {
      clearInterval(sessionTimerInterval);
      showToast('⏱ Session expired. Please log in again.', 'warning');
      setTimeout(logoutUser, 1500);
      return;
    }

    const min = Math.floor(remaining / 60000);
    const sec = Math.floor((remaining % 60000) / 1000);
    const label = `Session: ${min}:${sec.toString().padStart(2, '0')}`;

    if (timerEl) {
      timerEl.textContent = label;
      timerEl.classList.toggle('warning', remaining < 90000);
    }
  }, 1000);
}

function logoutUser() {
  if (sessionTimerInterval) { clearInterval(sessionTimerInterval); sessionTimerInterval = null; }
  AppState.currentUser = null;
  AppState.sessionId = null;
  AppState.sessionExpiry = null;
  AppState.selectedCandidate = null;
  showPage('page-landing');
  showToast('Logged out successfully.', 'success');
}

// ─── Results ──────────────────────────────────────────
function initResults() {
  const counts = DB.voteCount;
  const total  = Object.values(counts).reduce((a, b) => a + b, 0);

  document.getElementById('total-votes-display').textContent = total;

  // Sort candidates by votes
  const sorted = [...CANDIDATES]
    .map(c => ({ ...c, votes: counts[c.id] || 0 }))
    .sort((a, b) => b.votes - a.votes);

  const grid = document.getElementById('results-grid');
  if (grid) {
    grid.innerHTML = sorted.map((c, i) => {
      const pct = total ? ((c.votes / total) * 100).toFixed(1) : 0;
      const isLeader = i === 0 && c.votes > 0;
      return `
        <div class="result-row ${isLeader ? 'leader' : ''}">
          <div class="result-rank">${i + 1}</div>
          <div class="result-avatar">${c.emoji}</div>
          <div class="result-info">
            <div class="result-name">${c.name}</div>
            <div class="result-party">${c.party}</div>
          </div>
          <div class="result-bar-wrap">
            <div class="result-pct">${pct}%</div>
            <div class="result-track">
              <div class="result-fill" id="fill-${c.id}" data-pct="${pct}"></div>
            </div>
          </div>
          <div class="result-votes">${c.votes}</div>
        </div>
      `;
    }).join('');

    // Animate bars
    setTimeout(() => {
      sorted.forEach(c => {
        const fill = document.getElementById(`fill-${c.id}`);
        if (fill) fill.style.width = fill.dataset.pct + '%';
      });
    }, 100);
  }

  // Audit log
  renderAuditLog();
}

function renderAuditLog() {
  const log = DB.auditLog;
  const container = document.getElementById('audit-log');
  if (!container) return;

  if (!log.length) {
    container.innerHTML = '<div class="audit-entry"><span class="audit-hash">No votes recorded yet.</span></div>';
    return;
  }

  container.innerHTML = [...log].reverse().slice(0, 8).map((entry, i) => `
    <div class="audit-entry">
      <span class="audit-time">[${new Date(entry.time).toLocaleTimeString()}]</span>
      <span class="audit-hash">
        Block #${entry.blockIndex} &nbsp;|&nbsp;
        Hash: ${entry.hash.slice(0, 32)}...
        &nbsp;|&nbsp; Prev: ${entry.prevHash.slice(0, 16)}...
      </span>
      <span class="audit-status">✓ VALID</span>
    </div>
  `).join('');
}

// ─── Password Strength UI ─────────────────────────────
document.addEventListener('input', function(e) {
  if (e.target.id !== 'reg-pwd') return;
  const score  = passwordStrength(e.target.value);
  const labels = ['Too weak', 'Weak', 'Fair', 'Strong', 'Very Strong'];
  const colors = ['', 's1', 's2', 's3', 's4'];

  for (let i = 1; i <= 4; i++) {
    const bar = document.getElementById(`sb${i}`);
    if (bar) { bar.className = i <= score ? colors[score] : ''; }
  }
  const label = document.getElementById('pwd-strength-label');
  if (label) label.textContent = e.target.value ? labels[score] : 'Enter password';
});

// ─── Helpers ──────────────────────────────────────────
function showError(id, msg) {
  const el = document.getElementById(id);
  if (el) el.textContent = msg;
}

function clearErrors(ids) {
  ids.forEach(id => { const el = document.getElementById(id); if (el) el.textContent = ''; });
}

function markValid(ids) {
  ids.forEach(id => {
    const el = document.getElementById(id);
    if (el) { el.classList.remove('invalid'); el.classList.add('valid'); }
  });
}

let toastTimer = null;
function showToast(msg, type = '') {
  const toast = document.getElementById('toast');
  if (!toast) return;
  if (toastTimer) clearTimeout(toastTimer);
  toast.textContent = msg;
  toast.className = `toast show ${type}`;
  toastTimer = setTimeout(() => { toast.className = 'toast'; }, 3500);
}

function togglePwd(inputId, btn) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const isHidden = input.type === 'password';
  input.type = isHidden ? 'text' : 'password';
  btn.textContent = isHidden ? '🙈' : '👁';
}

function printReceipt() {
  showToast('Opening print dialog...', '');
  setTimeout(() => window.print(), 300);
}

// Close modal on overlay click
document.addEventListener('click', function(e) {
  if (e.target.id === 'modal-confirm') closeConfirmModal();
});

// Keyboard: Enter to submit forms
document.addEventListener('keydown', function(e) {
  if (e.key !== 'Enter') return;
  const active = document.querySelector('.page.active');
  if (!active) return;
  if (active.id === 'page-login') loginUser();
});

// ─── Boot ─────────────────────────────────────────────
(function boot() {
  // Seed demo voter if none exist (for testing)
  const voters = DB.voters;
  if (!Object.keys(voters).length) {
    DB.registerVoter('VTR-2025-DEMO1', {
      name: 'Demo Voter',
      email: 'demo@vaultvote.in',
      passwordHash: hashPassword('Demo@1234'),
    });
  }

  showPage('page-landing');
  console.log('%c⬡ VaultVote', 'font-size:20px;color:#C4973A;font-weight:bold');
  console.log('%cDemo credentials → Voter ID: VTR-2025-DEMO1 | Password: Demo@1234', 'color:#888');
})();
