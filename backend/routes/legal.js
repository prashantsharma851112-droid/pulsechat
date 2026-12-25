const express = require('express');
const router = express.Router();

const sharedStyles = `
  :root {
    --bg: #090d16;
    --card-bg: #111827;
    --accent: #6366f1;
    --text: #e2e8f0;
    --muted: #94a3b8;
    --border: rgba(255,255,255,0.1);
  }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    background-color: var(--bg);
    color: var(--text);
    line-height: 1.65;
    margin: 0;
    padding: 24px 16px;
  }
  .container {
    max-width: 840px;
    margin: 0 auto;
    background: var(--card-bg);
    padding: 32px 28px;
    border-radius: 20px;
    border: 1px solid var(--border);
    box-shadow: 0 10px 40px rgba(0,0,0,0.5);
  }
  h1 { color: #fff; margin-top: 0; font-size: 1.85rem; font-weight: 800; border-bottom: 2px solid var(--accent); padding-bottom: 12px; }
  h2 { color: #818cf8; margin-top: 28px; font-size: 1.22rem; font-weight: 700; }
  p, li { color: var(--muted); font-size: 0.95rem; }
  ul { padding-left: 20px; }
  li { margin-bottom: 8px; }
  a { color: #38bdf8; text-decoration: none; }
  a:hover { text-decoration: underline; }
  code { background: rgba(255,255,255,0.07); padding: 2px 6px; border-radius: 6px; color: #e2e8f0; }
  .badge {
    display: inline-block;
    background: rgba(99, 102, 241, 0.16);
    color: #a5b4fc;
    padding: 4px 12px;
    border-radius: 12px;
    font-size: 0.8rem;
    font-weight: 700;
    margin-bottom: 16px;
  }
  .nav { display: flex; gap: 12px; flex-wrap: wrap; margin-bottom: 18px; font-size: 0.86rem; }
  .nav a { background: rgba(255,255,255,0.05); padding: 6px 12px; border-radius: 10px; border: 1px solid var(--border); color: #cbd5e1; }
  .footer {
    margin-top: 36px;
    padding-top: 20px;
    border-top: 1px solid var(--border);
    font-size: 0.85rem;
    color: #64748b;
    text-align: center;
  }
`;

const privacyHtml = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Privacy Policy — PulseChat</title>
  <style>${sharedStyles}</style>
</head>
<body>
  <div class="container">
    <div class="nav">
      <a href="/privacy">Privacy Policy</a>
      <a href="/terms">Terms of Service</a>
      <a href="/delete-account">Delete Account</a>
    </div>
    <div class="badge">Google Play Store & DPDP Compliant</div>
    <h1>Privacy Policy for PulseChat</h1>
    <p><strong>Effective Date:</strong> December 26, 2026 • <strong>Package:</strong> <code>com.pulsechat.app</code></p>
    <p>Welcome to <strong>PulseChat</strong> ("we", "our", or "us"), owned and operated by <strong>Prashant Kumar</strong>. PulseChat is a private communication and shared entertainment space for couples and close friends — featuring private E2EE chats, Watch Party theater, synced music listening, 24-hour Vibes stories, and original mini-games.</p>

    <h2>1. Information We Collect</h2>
    <ul>
      <li><strong>Account & Profile Data:</strong> Display name, unique <code>@username</code>, email address, bcrypt-hashed password (never stored in plain text), and optional avatar or Vibe Aura mood status.</li>
      <li><strong>Guest Pass Sessions:</strong> Users joining Watch Party or Couple Game invite links via Guest Pass provide only a temporary display nickname. Guest sessions expire automatically within 24 hours.</li>
      <li><strong>Communications & Encryption:</strong> Private messages and attachments use client-side End-to-End Encryption (Olm/Megolm & AES-GCM) where keys reside on user devices. Queued undelivered ciphertexts expire cleanly within 24 hours to 7 days. Ephemeral "Stealth Dust" messages self-destruct after viewing.</li>
      <li><strong>Media & Local Files Permission:</strong> Photos, videos, voice notes, and phone audio (MP3) files selected by you remain on-device unless you explicitly upload a chat attachment or attach audio to a 24-hour Vibe story. Watch Party local gallery movies stream directly between room peers and are not uploaded to central servers.</li>
      <li><strong>Games & Rewards Activity:</strong> In-app scores and levels for original PulseChat games (Arrow Puzzle, Pulse Runner 3D, Gem Rush Pop, and Couple Hub games), daily streaks, and Pulse Sparks balances.</li>
      <li><strong>Device & Notification Tokens:</strong> Web Push (VAPID) subscriptions, device identifiers for E2EE key verification, and minimal crash diagnostics.</li>
    </ul>

    <h2>2. How We Use Your Information</h2>
    <ul>
      <li>Deliver real-time messaging, voice/video calls, Watch Party room sync, and 24-hour Stories.</li>
      <li>Verify account identity (Email OTP / Google Sign-In), prevent spam, and protect E2EE device sessions.</li>
      <li>Process optional Pulse VIP Pro memberships and Sparks purchases without storing raw bank or card credentials.</li>
      <li>Send opt-in push notifications for incoming calls and messages (which can be disabled or replied to directly).</li>
    </ul>

    <h2>3. Third-Party Services & Music Sources</h2>
    <ul>
      <li><strong>Cloud Infrastructure:</strong> MongoDB Atlas (database), Render/Vercel (hosting), and Cloudflare R2 / Cloudinary CDN (explicitly uploaded media).</li>
      <li><strong>Legal Audio & Video Integrations:</strong> Audius Open Artist API, Official YouTube Embedded Player (<code>youtube-nocookie.com</code>), Apple iTunes 30-second Previews, and user-selected local audio files.</li>
      <li><strong>Google Services:</strong> Google Sign-In (optional OAuth authentication) and Google Play In-App Billing / Razorpay / Cashfree for optional purchases, plus optional rewarded ads via Google AdMob for non-VIP users.</li>
    </ul>

    <h2>4. Account Deletion & Data Retention</h2>
    <p>You can permanently delete your account and personal data at any time:</p>
    <ul>
      <li><strong>Inside the App:</strong> Open <em>Settings &rarr; Account &rarr; Delete Account</em>, select a reason, and type <code>DELETE</code>.</li>
      <li><strong>On the Web (Outside the App):</strong> Visit <a href="/delete-account">/delete-account</a> to permanently erase your profile, sent messages, friend requests, Vibe stories, E2EE device keys, and game scores.</li>
      <li><strong>Retention Exceptions:</strong> Statutory billing transaction records, if any, may be retained as required under applicable Indian financial laws.</li>
    </ul>

    <h2>5. Children's Privacy</h2>
    <p>PulseChat is strictly intended for users aged <strong>13 years and older</strong> (or the applicable age of digital consent in your region). We do not knowingly collect personal data from children under 13.</p>

    <h2>6. Contact & Grievance Officer</h2>
    <p>
      <strong>Developer / Owner:</strong> Prashant Kumar<br>
      <strong>Support Email:</strong> <a href="mailto:prashantsharma851112@gmail.com">prashantsharma851112@gmail.com</a><br>
      <strong>App ID:</strong> <code>com.pulsechat.app</code>
    </p>

    <div class="footer">
      &copy; 2026 PulseChat. All rights reserved.
    </div>
  </div>
</body>
</html>
`;

const termsHtml = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Terms of Service — PulseChat</title>
  <style>${sharedStyles}</style>
</head>
<body>
  <div class="container">
    <div class="nav">
      <a href="/privacy">Privacy Policy</a>
      <a href="/terms">Terms of Service</a>
      <a href="/delete-account">Delete Account</a>
    </div>
    <div class="badge">Legal Terms</div>
    <h1>Terms of Service for PulseChat</h1>
    <p><strong>Effective Date:</strong> December 26, 2026 • <strong>Owner:</strong> Prashant Kumar</p>
    <p>By accessing or using <strong>PulseChat</strong> (Web & Android <code>com.pulsechat.app</code>), you agree to these Terms of Service. If you do not agree, please discontinue use and optionally delete your account via <a href="/delete-account">/delete-account</a>.</p>

    <h2>1. Eligibility & Account Conduct</h2>
    <ul>
      <li>You must be at least 13 years old to register or join Guest Pass sessions.</li>
      <li>You are responsible for safeguarding your account credentials, App Lock PIN, and E2EE backup passphrases.</li>
      <li>You must not send harassment, threats, spam, malware, or unlawful/infringing content across chats, Watch Party rooms, or Stories.</li>
    </ul>

    <h2>2. User Content & Third-Party Links</h2>
    <p>When using Watch Party, Pulse Music, or Stories with links or local files, you confirm you have the right to play or share that content privately with your invited friends. Watch Party synchronizes playback state and uses official YouTube embeds or peer-local files.</p>

    <h2>3. Virtual Items, Pulse Sparks & VIP Pro</h2>
    <p>Pulse VIP Pro unlocks premium personalization, themes, and ad-free perks. Pulse Sparks are virtual in-app points with no cash or fiat redemption value outside PulseChat.</p>

    <h2>4. Termination & Support</h2>
    <p>Accounts violating safety guidelines may be suspended or removed. For legal, copyright (DMCA), or billing inquiries, email <a href="mailto:prashantsharma851112@gmail.com">prashantsharma851112@gmail.com</a>.</p>

    <div class="footer">
      &copy; 2026 PulseChat. All rights reserved.
    </div>
  </div>
</body>
</html>
`;

const deleteAccountHtml = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Delete Account & Data — PulseChat</title>
  <style>
    ${sharedStyles}
    input, select {
      width: 100%;
      box-sizing: border-box;
      padding: 11px 13px;
      border-radius: 10px;
      border: 1px solid var(--border);
      background: #090d16;
      color: #fff;
      font-size: 0.94rem;
      margin-top: 6px;
      margin-bottom: 14px;
    }
    label { font-size: 0.86rem; font-weight: 600; color: #cbd5e1; display: block; }
    .btn {
      width: 100%;
      padding: 12px;
      border: none;
      border-radius: 12px;
      background: #ef4444;
      color: #fff;
      font-weight: 700;
      font-size: 0.96rem;
      cursor: pointer;
    }
    .btn:disabled { opacity: 0.6; cursor: not-allowed; }
    .msg { padding: 12px; border-radius: 10px; margin-top: 14px; font-size: 0.9rem; display: none; }
    .msg.ok { display: block; background: rgba(16,185,129,0.15); border: 1px solid rgba(16,185,129,0.4); color: #6ee7b7; }
    .msg.err { display: block; background: rgba(239,68,68,0.15); border: 1px solid rgba(239,68,68,0.4); color: #fca5a5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="nav">
      <a href="/privacy">Privacy Policy</a>
      <a href="/terms">Terms of Service</a>
      <a href="/delete-account">Delete Account</a>
    </div>
    <div class="badge" style="background: rgba(239,68,68,0.16); color: #fca5a5;">Account & Data Deletion Portal</div>
    <h1>Permanently Delete PulseChat Account</h1>
    <p>In compliance with Google Play Developer Policy, you can permanently erase your PulseChat account even if you have uninstalled the mobile app.</p>

    <h2>What Gets Deleted Immediately</h2>
    <ul>
      <li>Profile account (<code>@username</code>, email, avatar, bio, Vibe Aura, and Music Note)</li>
      <li>All server-stored sent messages, friend requests, group memberships, and 24-hour Vibes</li>
      <li>In-app Game Scores and End-to-End Encryption device keys / prekeys</li>
    </ul>

    <h2>Verify & Delete Account Now</h2>
    <form id="delForm">
      <label for="identifier">Registered Email or @Username</label>
      <input id="identifier" type="text" required placeholder="you@example.com or username" />

      <label for="password">Account Password</label>
      <input id="password" type="password" required placeholder="Enter your password" />

      <label for="reason">Reason for leaving</label>
      <select id="reason" required>
        <option value="Not using the app anymore">Not using the app anymore</option>
        <option value="Privacy & security concerns">Privacy & security concerns</option>
        <option value="Switching to another account">Switching to another account</option>
        <option value="Other reason">Other reason</option>
      </select>

      <label for="confirmation">Type DELETE to confirm permanent closure</label>
      <input id="confirmation" type="text" required placeholder="DELETE" />

      <button id="submitBtn" class="btn" type="submit">Permanently Delete My Account</button>
    </form>
    <div id="statusMsg" class="msg"></div>

    <p style="margin-top: 20px; font-size: 0.88rem;">
      Signed up only with Google Sign-In and forgot your password? Open <strong>Settings &rarr; Account &rarr; Delete Account</strong> inside PulseChat, or email <a href="mailto:prashantsharma851112@gmail.com">prashantsharma851112@gmail.com</a> from your registered email with subject <em>"Delete My PulseChat Account"</em> (processed within 24–48 hours).
    </p>
  </div>
  <script>
    const form = document.getElementById('delForm');
    const msg = document.getElementById('statusMsg');
    const btn = document.getElementById('submitBtn');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      msg.className = 'msg';
      msg.textContent = '';
      btn.disabled = true;
      btn.textContent = 'Deleting...';
      try {
        const res = await fetch('/api/users/delete-account-web', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            identifier: document.getElementById('identifier').value,
            password: document.getElementById('password').value,
            reason: document.getElementById('reason').value,
            confirmation: document.getElementById('confirmation').value
          })
        });
        const data = await res.json();
        if (res.ok && data.success) {
          msg.className = 'msg ok';
          msg.textContent = data.message || 'Your account has been permanently deleted.';
          form.reset();
        } else {
          msg.className = 'msg err';
          msg.textContent = data.error || 'Unable to delete account.';
        }
      } catch (err) {
        msg.className = 'msg err';
        msg.textContent = 'Network error. Please try again.';
      } finally {
        btn.disabled = false;
        btn.textContent = 'Permanently Delete My Account';
      }
    });
  </script>
</body>
</html>
`;

router.get('/privacy', (req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(privacyHtml);
});

router.get('/terms', (req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(termsHtml);
});

router.get('/delete-account', (req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(deleteAccountHtml);
});

module.exports = router;
