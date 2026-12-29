import React, { useState, useEffect } from 'react';
import { Shield, FileText, RefreshCw, Mail, DollarSign, ArrowLeft, CheckCircle, Trash2 } from 'lucide-react';
import { BACKEND_URL } from '../../utils/config';

export const LEGAL_TABS = [
  { id: 'privacy', label: 'Privacy Policy', icon: Shield },
  { id: 'terms', label: 'Terms of Service', icon: FileText },
  { id: 'delete', label: 'Delete Account', icon: Trash2 },
  { id: 'refund', label: 'Refund & Cancellation', icon: RefreshCw },
  { id: 'pricing', label: 'Pricing & Plans', icon: DollarSign },
  { id: 'contact', label: 'Contact Us', icon: Mail }
];

export default function LegalView({ initialTab = 'privacy', onClose, isStandalone = false }) {
  const [activeTab, setActiveTab] = useState(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  return (
    <div style={{
      minHeight: '100dvh',
      width: '100%',
      backgroundColor: '#0a0d14',
      color: '#f1f5f9',
      fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
      overflowY: 'auto',
      display: 'flex',
      flexDirection: 'column'
    }}>
      {/* Header Bar */}
      <header style={{
        position: 'sticky',
        top: 0,
        zIndex: 50,
        backgroundColor: 'rgba(15, 23, 42, 0.95)',
        backdropFilter: 'blur(12px)',
        borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
        padding: '12px 16px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '8px',
        maxWidth: '1100px',
        width: '100%',
        margin: '0 auto',
        boxSizing: 'border-box'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {onClose ? (
            <button
              onClick={onClose}
              style={{
                background: 'rgba(255, 255, 255, 0.08)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                color: '#fff',
                borderRadius: '10px',
                padding: '6px 12px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '0.82rem',
                fontWeight: 600
              }}
            >
              <ArrowLeft size={16} /> Back
            </button>
          ) : (
            <a
              href="/"
              style={{
                background: 'rgba(255, 255, 255, 0.08)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                color: '#fff',
                borderRadius: '10px',
                padding: '6px 12px',
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '0.82rem',
                fontWeight: 600
              }}
            >
              <ArrowLeft size={16} /> Home
            </a>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '1.15rem' }}>⚡</span>
            <span style={{ fontWeight: 800, fontSize: '1.05rem', letterSpacing: '-0.02em', background: 'linear-gradient(135deg, #6366f1, #ec4899)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              PulseChat
            </span>
            <span style={{ fontSize: '0.72rem', background: 'rgba(99, 102, 241, 0.15)', color: '#818cf8', padding: '2px 7px', borderRadius: '10px', fontWeight: 600 }}>
              Legal
            </span>
          </div>
        </div>

        {onClose && (
          <button
            onClick={onClose}
            style={{
              background: 'rgba(239, 68, 68, 0.15)',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              color: '#f87171',
              borderRadius: '8px',
              padding: '5px 12px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '0.8rem',
              fontWeight: 600
            }}
          >
            ✕ Close
          </button>
        )}
      </header>

      {/* Main Content Area */}
      <main style={{
        maxWidth: '1100px',
        width: '100%',
        margin: '0 auto',
        padding: '16px 12px 60px 12px',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        gap: '16px',
        flex: 1
      }}>
        {/* Navigation Tabs */}
        <div style={{
          display: 'flex',
          gap: '8px',
          overflowX: 'auto',
          paddingBottom: '8px',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          WebkitOverflowScrolling: 'touch',
          scrollbarWidth: 'none'
        }}>
          {LEGAL_TABS.map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id);
                  if (isStandalone) {
                    window.history.pushState(null, '', tab.id === 'delete' ? '/delete-account' : `/${tab.id}`);
                  }
                }}
                style={{
                  background: isActive ? 'linear-gradient(135deg, rgba(99, 102, 241, 0.3), rgba(236, 72, 153, 0.2))' : 'rgba(255, 255, 255, 0.04)',
                  border: isActive ? '1px solid #6366f1' : '1px solid rgba(255, 255, 255, 0.08)',
                  color: isActive ? '#fff' : '#94a3b8',
                  padding: '8px 14px',
                  borderRadius: '12px',
                  cursor: 'pointer',
                  fontWeight: isActive ? 700 : 500,
                  fontSize: '0.84rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  whiteSpace: 'nowrap',
                  transition: 'all 0.2s',
                  flexShrink: 0
                }}
              >
                <Icon size={15} color={isActive ? '#818cf8' : '#94a3b8'} />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Content Card */}
        <div style={{
          background: 'rgba(15, 23, 42, 0.75)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          borderRadius: '16px',
          padding: '20px 16px',
          lineHeight: '1.7',
          color: '#cbd5e1',
          boxSizing: 'border-box'
        }}>
          {activeTab === 'privacy' && <PrivacyContent />}
          {activeTab === 'terms' && <TermsContent />}
          {activeTab === 'delete' && <DeleteAccountContent />}
          {activeTab === 'refund' && <RefundContent />}
          {activeTab === 'pricing' && <PricingContent />}
          {activeTab === 'contact' && <ContactContent />}
        </div>
      </main>

      {/* Footer */}
      <footer style={{
        borderTop: '1px solid rgba(255, 255, 255, 0.08)',
        padding: '24px 20px',
        textAlign: 'center',
        fontSize: '0.8rem',
        color: '#64748b',
        backgroundColor: '#07090e'
      }}>
        <div style={{ marginBottom: '8px' }}>
          © {new Date().getFullYear()} PulseChat (<code>com.pulsechat.app</code>). Owned and operated by Prashant Kumar.
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', gap: '14px', flexWrap: 'wrap' }}>
          <button onClick={() => setActiveTab('privacy')} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: '0.78rem' }}>Privacy Policy</button>
          <span>•</span>
          <button onClick={() => setActiveTab('terms')} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: '0.78rem' }}>Terms of Service</button>
          <span>•</span>
          <button onClick={() => setActiveTab('delete')} style={{ background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer', fontSize: '0.78rem' }}>Delete Account</button>
          <span>•</span>
          <button onClick={() => setActiveTab('refund')} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: '0.78rem' }}>Refund & Cancellation</button>
          <span>•</span>
          <button onClick={() => setActiveTab('pricing')} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: '0.78rem' }}>Pricing & Plans</button>
          <span>•</span>
          <button onClick={() => setActiveTab('contact')} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: '0.78rem' }}>Contact Support</button>
        </div>
      </footer>
    </div>
  );
}

function SectionTitle({ children }) {
  return (
    <h2 style={{
      fontSize: '1.35rem',
      fontWeight: 700,
      color: '#f8fafc',
      marginTop: '28px',
      marginBottom: '12px',
      display: 'flex',
      alignItems: 'center',
      gap: '8px'
    }}>
      {children}
    </h2>
  );
}

function PrivacyContent() {
  return (
    <div>
      <h1 style={{ fontSize: '1.9rem', fontWeight: 800, color: '#fff', marginBottom: '8px' }}>
        Privacy Policy
      </h1>
      <p style={{ color: '#94a3b8', fontSize: '0.9rem', marginBottom: '24px' }}>
        Effective Date: December 26, 2026 • App ID: <code>com.pulsechat.app</code> • Web & Android
      </p>

      <p>
        Welcome to <strong>PulseChat</strong> ("we", "our", or "us"), owned and operated by <strong>Prashant Kumar</strong>. PulseChat is a private communication and shared entertainment space for couples and close friends — featuring private End-to-End Encrypted (E2EE) chats, Watch Party theater, synced music, 24-hour Vibes stories, and original mini-games.
      </p>

      <SectionTitle>1. Information We Collect</SectionTitle>
      <ul style={{ paddingLeft: '20px' }}>
        <li><strong>Account Information:</strong> Display name, unique <code>@username</code>, email address, bcrypt-hashed password, and optional profile avatar or Vibe Aura status.</li>
        <li><strong>Guest Pass Mode:</strong> Friends joining a Watch Party or Couple Game invite link via Guest Pass provide only a temporary display nickname. Guest sessions expire within 24 hours.</li>
        <li><strong>Encrypted Communications:</strong> Private messages and media use client-side End-to-End Encryption (Olm/Megolm & AES-GCM) alongside TLS/WSS transport security. Queued undelivered ciphertexts expire automatically within 24h to 7 days. Stealth Dust messages purge after viewing.</li>
        <li><strong>Camera, Mic & Local Files:</strong> Used strictly when you capture Snap Camera photos/AR filters, start calls, select local Watch Party videos (streamed peer-to-peer without central server upload), or attach local Phone MP3 audio to a 24h Story.</li>
        <li><strong>Game & Rewards Data:</strong> Scores, streaks, and Pulse Sparks balances across original in-app games (Arrow Puzzle, Pulse Runner 3D, Gem Rush Pop, and Couple Hub games).</li>
        <li><strong>Transaction Information:</strong> Payments for VIP Pro or Sparks are processed via Google Play Billing, Razorpay, or Cashfree. PulseChat never stores complete card or bank credentials.</li>
      </ul>

      <SectionTitle>2. How We Use Your Information</SectionTitle>
      <ul style={{ paddingLeft: '20px' }}>
        <li>Deliver real-time messaging, voice/video calls, Watch Party room sync, and 24-hour Vibes stories.</li>
        <li>Authenticate accounts (Email OTP / Google Sign-In), verify E2EE device keys, and prevent spam or abuse.</li>
        <li>Send opt-in push notifications for messages and incoming calls (with direct Notification Shade reply & mark-read actions).</li>
        <li>Deliver optional rewarded perks and respond to support tickets sent from Settings &rarr; App Info & Legal.</li>
      </ul>

      <SectionTitle>3. Third-Party Services & Music Providers</SectionTitle>
      <ul style={{ paddingLeft: '20px' }}>
        <li><strong>Infrastructure & Storage:</strong> MongoDB Atlas (database), Render/Vercel (app hosting), and Cloudflare R2 / Cloudinary (user-uploaded media).</li>
        <li><strong>Legal Music & Video Integrations:</strong> Audius Open Artist API, Official YouTube Embeds (<code>youtube-nocookie.com</code>), Apple iTunes 30-second Previews, and user-selected local audio files.</li>
        <li><strong>Google Services:</strong> Google Sign-In, Google Play In-App Billing, and optional Google AdMob ads for non-VIP users.</li>
      </ul>

      <SectionTitle>4. Security & Privacy Controls</SectionTitle>
      <p>
        We enforce TLS/HTTPS transport encryption, strict JWT authentication, rate-limiting, App Lock PIN protection, Unseen Mode (hide read receipts), and Stealth Mode (hide online status). Private 1-to-1 conversations remain confidential.
      </p>

      <SectionTitle>5. Account Deletion & Data Retention</SectionTitle>
      <p>
        You may permanently delete your account and personal data at any time from <strong>Settings &rarr; Account &rarr; Delete Account</strong> inside PulseChat, or via our public web deletion portal at <code>/delete-account</code> (or the <strong>Delete Account</strong> tab above), or by emailing <code>prashantsharma851112@gmail.com</code>.
      </p>
    </div>
  );
}

function TermsContent() {
  return (
    <div>
      <h1 style={{ fontSize: '1.9rem', fontWeight: 800, color: '#fff', marginBottom: '8px' }}>
        Terms and Conditions
      </h1>
      <p style={{ color: '#94a3b8', fontSize: '0.9rem', marginBottom: '24px' }}>
        Effective Date: December 26, 2026 • Platform: PulseChat (<code>com.pulsechat.app</code>)
      </p>

      <p>
        By accessing or using the PulseChat application, website, or Guest Pass rooms, you agree to these Terms and Conditions. If you disagree with any part, please discontinue use.
      </p>

      <SectionTitle>1. Eligibility & Account Responsibilities</SectionTitle>
      <p>
        You must be at least 13 years of age (or the minimum legal age in your jurisdiction) to register or join PulseChat rooms. You are responsible for safeguarding your password, App Lock PIN, and E2EE backup passphrase.
      </p>

      <SectionTitle>2. Acceptable Use Policy</SectionTitle>
      <p>You agree not to engage in any of the following prohibited behaviors:</p>
      <ul style={{ paddingLeft: '20px' }}>
        <li>Distributing illegal, harassing, defamatory, abusive, threatening, or sexually explicit content.</li>
        <li>Sending unsolicited bulk advertising, phishing links, or spam.</li>
        <li>Attempting to bypass security mechanisms, reverse engineer source code, or exploit API endpoints.</li>
        <li>Sharing copyrighted media publicly without permission or impersonating another person or brand.</li>
      </ul>

      <SectionTitle>3. Digital Goods, VIP & Sparks</SectionTitle>
      <ul style={{ paddingLeft: '20px' }}>
        <li><strong>VIP Subscriptions:</strong> Provide premium customization, themes, full live wallpapers, and an ad-free experience.</li>
        <li><strong>Pulse Sparks:</strong> Virtual in-app points used for in-game revives and interactive perks. Sparks have no cash value and cannot be exchanged for fiat currency.</li>
      </ul>

      <SectionTitle>4. Intellectual Property</SectionTitle>
      <p>
        All rights in PulseChat software, branding, original games (Arrow Puzzle, Pulse Runner 3D, Gem Rush Pop), and UI design belong to Prashant Kumar and respective open/licensed API providers.
      </p>

      <SectionTitle>5. Limitation of Liability & Governing Law</SectionTitle>
      <p>
        PulseChat is provided on an "AS IS" and "AS AVAILABLE" basis. These Terms are governed by the laws of India. Contact <code>prashantsharma851112@gmail.com</code> for legal or DMCA notices.
      </p>
    </div>
  );
}

function DeleteAccountContent() {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [reason, setReason] = useState('Not using the app anymore');
  const [confirmation, setConfirmation] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resultMsg, setResultMsg] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setResultMsg(null);
    if (!identifier.trim() || !password) {
      setResultMsg({ type: 'error', text: 'Please enter your registered email/username and password.' });
      return;
    }
    if (confirmation.trim().toUpperCase() !== 'DELETE') {
      setResultMsg({ type: 'error', text: 'Please type DELETE in capitals to confirm.' });
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`${BACKEND_URL}/api/users/delete-account-web`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
          reason,
          confirmation: confirmation.trim()
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setResultMsg({ type: 'success', text: data.message || 'Your PulseChat account has been permanently deleted.' });
        setIdentifier('');
        setPassword('');
        setConfirmation('');
      } else {
        setResultMsg({ type: 'error', text: data.error || 'Could not verify credentials or delete account.' });
      }
    } catch {
      setResultMsg({ type: 'error', text: 'Network error. Please try again or email prashantsharma851112@gmail.com.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <h1 style={{ fontSize: '1.9rem', fontWeight: 800, color: '#fff', marginBottom: '8px' }}>
        Delete Account & Personal Data
      </h1>
      <p style={{ color: '#94a3b8', fontSize: '0.9rem', marginBottom: '20px' }}>
        Google Play Data Deletion Portal • Package: <code>com.pulsechat.app</code>
      </p>

      <p>
        You can delete your account directly inside the PulseChat app (<strong>Settings &rarr; Account &rarr; Delete Account</strong>) or submit a verified permanent deletion request below even after uninstalling the app.
      </p>

      <SectionTitle>Data Deleted Immediately</SectionTitle>
      <ul style={{ paddingLeft: '20px' }}>
        <li>Profile identity (<code>@username</code>, email, display name, avatar, bio, Vibe Aura, Music Note)</li>
        <li>All server-stored sent messages, friend requests, group memberships, and 24-hour Vibes stories</li>
        <li>In-app Game Scores and End-to-End Encryption device keys / prekeys</li>
      </ul>

      <SectionTitle>Permanent Web Deletion Request</SectionTitle>
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxWidth: '460px' }}>
        <div>
          <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, marginBottom: '4px', color: '#e2e8f0' }}>
            Registered Email or @Username
          </label>
          <input
            type="text"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="you@example.com or @username"
            style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.14)', background: '#090d16', color: '#fff', boxSizing: 'border-box' }}
          />
        </div>
        <div>
          <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, marginBottom: '4px', color: '#e2e8f0' }}>
            Account Password
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter password"
            style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.14)', background: '#090d16', color: '#fff', boxSizing: 'border-box' }}
          />
        </div>
        <div>
          <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, marginBottom: '4px', color: '#e2e8f0' }}>
            Reason for Deletion
          </label>
          <select
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.14)', background: '#090d16', color: '#fff', boxSizing: 'border-box' }}
          >
            <option value="Not using the app anymore">Not using the app anymore</option>
            <option value="Privacy & security concerns">Privacy & security concerns</option>
            <option value="Switching to another account">Switching to another account</option>
            <option value="Other reason">Other reason</option>
          </select>
        </div>
        <div>
          <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, marginBottom: '4px', color: '#e2e8f0' }}>
            Type <strong style={{ color: '#ef4444' }}>DELETE</strong> to Confirm
          </label>
          <input
            type="text"
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
            placeholder="DELETE"
            style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid rgba(239,68,68,0.45)', background: '#090d16', color: '#fca5a5', fontWeight: 700, boxSizing: 'border-box' }}
          />
        </div>
        {resultMsg && (
          <div style={{
            padding: '10px 12px',
            borderRadius: '10px',
            fontSize: '0.86rem',
            fontWeight: 600,
            background: resultMsg.type === 'success' ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)',
            border: resultMsg.type === 'success' ? '1px solid rgba(16,185,129,0.4)' : '1px solid rgba(239,68,68,0.4)',
            color: resultMsg.type === 'success' ? '#6ee7b7' : '#fca5a5'
          }}>
            {resultMsg.text}
          </div>
        )}
        <button
          type="submit"
          disabled={submitting}
          style={{
            padding: '11px 16px',
            borderRadius: '10px',
            border: 'none',
            background: '#ef4444',
            color: '#fff',
            fontWeight: 800,
            cursor: submitting ? 'not-allowed' : 'pointer',
            opacity: submitting ? 0.65 : 1
          }}
        >
          {submitting ? 'Deleting Account...' : 'Permanently Delete My Account'}
        </button>
      </form>

      <p style={{ marginTop: '18px', fontSize: '0.86rem', color: '#94a3b8' }}>
        Note: If you registered exclusively with Google Sign-In without setting a password, sign in inside PulseChat (<strong>Settings &rarr; Account &rarr; Delete Account</strong>) or email <code>prashantsharma851112@gmail.com</code> from your registered email address (processed within 24–48 hours).
      </p>
    </div>
  );
}

function RefundContent() {
  return (
    <div>
      <h1 style={{ fontSize: '1.9rem', fontWeight: 800, color: '#fff', marginBottom: '8px' }}>
        Cancellation & Refund Policy
      </h1>
      <p style={{ color: '#94a3b8', fontSize: '0.9rem', marginBottom: '24px' }}>
        Clear, Fair & Transparent Digital Purchase Terms
      </p>

      <p>
        At PulseChat, we strive to ensure a seamless experience with our digital services. Because VIP memberships and Pulse Sparks are digital goods delivered instantly to your account, the following policy applies to all purchases:
      </p>

      <SectionTitle>1. Digital Delivery & Instant Access</SectionTitle>
      <p>
        Upon successful payment verification, your VIP status or purchased Sparks are credited to your account instantly (typically within 0 to 60 seconds).
      </p>

      <SectionTitle>2. Refund Eligibility</SectionTitle>
      <p>We provide full refunds under the following specific circumstances:</p>
      <ul style={{ paddingLeft: '20px' }}>
        <li>
          <strong>Technical Failure / Non-Delivery:</strong> If money was debited from your bank account or card, but your VIP status or Sparks were not credited within 2 hours of payment completion.
        </li>
        <li>
          <strong>Duplicate Charges:</strong> If you were accidentally charged more than once for the same transaction due to a network glitch.
        </li>
      </ul>

      <SectionTitle>3. Non-Refundable Scenarios</SectionTitle>
      <ul style={{ paddingLeft: '20px' }}>
        <li>Partially consumed VIP subscription periods.</li>
        <li>Sparks that have already been spent in games or features.</li>
        <li>Accounts terminated due to violations of our Acceptable Use Policy (e.g. harassment or spam).</li>
      </ul>

      <SectionTitle>4. How to Request a Refund</SectionTitle>
      <p>
        To request a refund, please contact our support team within <strong>48 hours</strong> of the transaction with:
      </p>
      <ul style={{ paddingLeft: '20px' }}>
        <li>Your Registered Email / Username</li>
        <li>Payment Transaction ID / Order ID (e.g., from Razorpay, Cashfree, or Google Play)</li>
        <li>Screenshot of the payment receipt</li>
      </ul>
      <p>
        Send your request to: <strong>prashantsharma851112@gmail.com</strong>. Eligible refunds will be processed within <strong>5 to 7 business days</strong> to the original payment method.
      </p>

      <SectionTitle>5. Subscription Cancellation</SectionTitle>
      <p>
        Our VIP plans are offered as one-time fixed-duration purchases (e.g. 30 Days or 365 Days) without unauthorized auto-debit. Your VIP privileges will simply expire at the end of the paid period unless you manually renew.
      </p>
    </div>
  );
}

function PricingContent() {
  return (
    <div>
      <h1 style={{ fontSize: '1.9rem', fontWeight: 800, color: '#fff', marginBottom: '8px' }}>
        Pricing & Plans
      </h1>
      <p style={{ color: '#94a3b8', fontSize: '0.9rem', marginBottom: '24px' }}>
        Simple, Transparent & Honest Pricing • All prices in Indian Rupee (INR ₹)
      </p>

      {/* Pricing Cards Grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
        gap: '20px',
        marginBottom: '32px'
      }}>
        {/* Free Plan */}
        <div style={{
          background: 'rgba(255, 255, 255, 0.03)',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          borderRadius: '16px',
          padding: '24px',
          display: 'flex',
          flexDirection: 'column'
        }}>
          <h3 style={{ margin: '0 0 8px 0', fontSize: '1.2rem', color: '#fff' }}>Standard Free</h3>
          <div style={{ fontSize: '2rem', fontWeight: 800, color: '#10b981', marginBottom: '14px' }}>
            ₹0 <span style={{ fontSize: '0.85rem', color: '#94a3b8', fontWeight: 400 }}>/ forever</span>
          </div>
          <ul style={{ paddingLeft: '18px', fontSize: '0.88rem', color: '#94a3b8', flex: 1, margin: 0 }}>
            <li>Unlimited 1-on-1 & Group Chats</li>
            <li>Voice & Video Calling</li>
            <li>100 Free Sparks (Daily Claim)</li>
            <li>Offline message queuing</li>
          </ul>
        </div>

        {/* VIP Monthly */}
        <div style={{
          background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.15), rgba(236, 72, 153, 0.15))',
          border: '1px solid rgba(99, 102, 241, 0.4)',
          borderRadius: '16px',
          padding: '24px',
          display: 'flex',
          flexDirection: 'column',
          position: 'relative'
        }}>
          <div style={{
            position: 'absolute',
            top: '-10px',
            right: '18px',
            background: 'linear-gradient(135deg, #6366f1, #ec4899)',
            color: '#fff',
            fontSize: '0.7rem',
            fontWeight: 800,
            padding: '3px 10px',
            borderRadius: '12px'
          }}>
            POPULAR
          </div>
          <h3 style={{ margin: '0 0 8px 0', fontSize: '1.2rem', color: '#fff' }}>VIP Monthly</h3>
          <div style={{ fontSize: '2rem', fontWeight: 800, color: '#fff', marginBottom: '14px' }}>
            ₹99 <span style={{ fontSize: '0.85rem', color: '#94a3b8', fontWeight: 400 }}>/ 30 days</span>
          </div>
          <ul style={{ paddingLeft: '18px', fontSize: '0.85rem', color: '#cbd5e1', flex: 1, margin: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <li>7-Day Free Trial included</li>
            <li>👑 Exclusive Glowing VIP Crown Badge</li>
            <li>✨ 3D Text & Dust-Dissolving Text Effects</li>
            <li>💥 3D Emoji Particle Bursts & Reactions</li>
            <li>🌌 All Live Animated Chat Wallpapers</li>
            <li>🎨 All 12 AMOLED Premium App Themes</li>
            <li>🎵 Chat Background Music Player</li>
            <li>🕵️ Offline Stealth Mode (Hide Online Indicator)</li>
            <li>🚀 500 MB High-Capacity Media Uploads</li>
            <li>🛡️ 100% Ad-Free Priority Experience</li>
            <li>⚡ 100 Free Daily Sparks Refill</li>
          </ul>
        </div>

        {/* VIP Annual */}
        <div style={{
          background: 'rgba(255, 255, 255, 0.03)',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          borderRadius: '16px',
          padding: '24px',
          display: 'flex',
          flexDirection: 'column'
        }}>
          <h3 style={{ margin: '0 0 8px 0', fontSize: '1.2rem', color: '#fff' }}>VIP Annual</h3>
          <div style={{ fontSize: '2rem', fontWeight: 800, color: '#f59e0b', marginBottom: '14px' }}>
            ₹999 <span style={{ fontSize: '0.85rem', color: '#94a3b8', fontWeight: 400 }}>/ 365 days</span>
          </div>
          <ul style={{ paddingLeft: '18px', fontSize: '0.85rem', color: '#cbd5e1', flex: 1, margin: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <li>Save over ₹189 compared to monthly</li>
            <li>All VIP Monthly features included for 365 Days</li>
            <li>Priority Customer Support (VIP SLA)</li>
            <li>Early access to future VIP beta features</li>
          </ul>
        </div>
      </div>

      <SectionTitle>Sparks Packages (In-Game Virtual Points)</SectionTitle>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.9rem' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
              <th style={{ padding: '12px 14px' }}>Item</th>
              <th style={{ padding: '12px 14px' }}>Sparks Amount</th>
              <th style={{ padding: '12px 14px' }}>Price (INR)</th>
              <th style={{ padding: '12px 14px' }}>Billing Type</th>
            </tr>
          </thead>
          <tbody>
            <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
              <td style={{ padding: '12px 14px' }}>Daily Sparks Refill</td>
              <td style={{ padding: '12px 14px' }}>100 Sparks</td>
              <td style={{ padding: '12px 14px', color: '#10b981', fontWeight: 700 }}>₹0 (Free)</td>
              <td style={{ padding: '12px 14px' }}>Every 24 Hours</td>
            </tr>
            <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
              <td style={{ padding: '12px 14px' }}>Sparks Starter Pack</td>
              <td style={{ padding: '12px 14px' }}>300 Sparks</td>
              <td style={{ padding: '12px 14px', color: '#fff', fontWeight: 700 }}>₹49</td>
              <td style={{ padding: '12px 14px' }}>One-Time Purchase</td>
            </tr>
            <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
              <td style={{ padding: '12px 14px' }}>Sparks Mega Pack</td>
              <td style={{ padding: '12px 14px' }}>1000 Sparks</td>
              <td style={{ padding: '12px 14px', color: '#fff', fontWeight: 700 }}>₹149</td>
              <td style={{ padding: '12px 14px' }}>One-Time Purchase</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ContactContent() {
  return (
    <div>
      <h1 style={{ fontSize: '1.9rem', fontWeight: 800, color: '#fff', marginBottom: '8px' }}>
        Contact Us
      </h1>
      <p style={{ color: '#94a3b8', fontSize: '0.9rem', marginBottom: '24px' }}>
        We are here to help. Reach out with questions, feedback, or support inquiries.
      </p>

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
        gap: '20px',
        marginBottom: '28px'
      }}>
        {/* Support Card */}
        <div style={{
          background: 'rgba(255, 255, 255, 0.03)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          borderRadius: '16px',
          padding: '24px'
        }}>
          <h3 style={{ margin: '0 0 10px 0', fontSize: '1.1rem', color: '#fff' }}>Customer Support</h3>
          <p style={{ fontSize: '0.88rem', color: '#94a3b8', margin: '0 0 12px 0' }}>
            For payment inquiries, VIP activation help, refund requests, or technical bug reports:
          </p>
          <div style={{ background: 'rgba(99, 102, 241, 0.1)', padding: '10px 14px', borderRadius: '10px', color: '#818cf8', fontWeight: 700, fontSize: '0.92rem' }}>
            prashantsharma851112@gmail.com
          </div>
        </div>

        {/* Operating Details */}
        <div style={{
          background: 'rgba(255, 255, 255, 0.03)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          borderRadius: '16px',
          padding: '24px'
        }}>
          <h3 style={{ margin: '0 0 10px 0', fontSize: '1.1rem', color: '#fff' }}>Business Details</h3>
          <p style={{ fontSize: '0.88rem', color: '#cbd5e1', margin: '0 0 6px 0' }}>
            <strong>Platform:</strong> PulseChat
          </p>
          <p style={{ fontSize: '0.88rem', color: '#cbd5e1', margin: '0 0 6px 0' }}>
            <strong>Owner / Operator:</strong> Prashant Kumar
          </p>
          <p style={{ fontSize: '0.88rem', color: '#cbd5e1', margin: '0 0 6px 0' }}>
            <strong>Operating Location:</strong> India
          </p>
          <p style={{ fontSize: '0.88rem', color: '#cbd5e1', margin: '0' }}>
            <strong>Working Hours:</strong> Mon - Sat: 10:00 AM - 7:00 PM IST
          </p>
        </div>
      </div>

      <div style={{
        background: 'rgba(16, 185, 129, 0.08)',
        border: '1px solid rgba(16, 185, 129, 0.2)',
        borderRadius: '14px',
        padding: '16px 20px',
        display: 'flex',
        alignItems: 'center',
        gap: '12px'
      }}>
        <CheckCircle size={22} color="#10b981" style={{ flexShrink: 0 }} />
        <span style={{ fontSize: '0.88rem', color: '#d1fae5' }}>
          Typical email response time is under <strong>24 hours</strong>. For payment issues, please include your Order ID or UPI UTR reference number for accelerated resolution.
        </span>
      </div>
    </div>
  );
}
