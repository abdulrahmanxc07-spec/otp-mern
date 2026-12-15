import { useEffect, useRef, useState } from "react";

const OTP_LENGTH = 6;
const RESEND_SECONDS = 120; // 2 minutes

async function post(url, body) {
  let res;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Cannot reach the server. Make sure it is running on port 5000.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw Object.assign(
      new Error(data.message || `Server error (${res.status}). Check the server terminal.`),
      { data }
    );
  }
  return data;
}

export default function App() {
  const [step, setStep] = useState("email"); // email | otp | done
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState(Array(OTP_LENGTH).fill(""));
  const [loading, setLoading] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [toast, setToast] = useState(null); // { type: 'success' | 'error', text }
  const inputs = useRef([]);

  // Toast auto-hide
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  // Resend countdown
  useEffect(() => {
    if (seconds <= 0) return;
    const t = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [seconds]);

  const notify = (type, text) => setToast({ type, text });

  const sendOtp = async (isResend = false) => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return notify("error", "Enter a valid email address.");
    setLoading(true);
    try {
      const data = await post("/api/auth/send-otp", { email });
      notify("success", isResend ? "New code sent." : data.message);
      setSeconds(data.retryAfter || RESEND_SECONDS);
      setOtp(Array(OTP_LENGTH).fill(""));
      setStep("otp");
      setTimeout(() => inputs.current[0]?.focus(), 50);
    } catch (err) {
      if (err.data?.retryAfter) setSeconds(err.data.retryAfter);
      notify("error", err.message);
    } finally {
      setLoading(false);
    }
  };

  const verifyOtp = async () => {
    const code = otp.join("");
    if (code.length < OTP_LENGTH) return notify("error", "Enter all 6 digits.");
    setLoading(true);
    try {
      await post("/api/auth/verify-otp", { email, otp: code });
      notify("success", "Email verified.");
      setStep("done");
    } catch (err) {
      notify("error", err.message);
      setOtp(Array(OTP_LENGTH).fill(""));
      inputs.current[0]?.focus();
    } finally {
      setLoading(false);
    }
  };

  // ---- OTP box behaviour ----
  const onChange = (i, v) => {
    const digit = v.replace(/\D/g, "").slice(-1);
    const next = [...otp];
    next[i] = digit;
    setOtp(next);
    if (digit && i < OTP_LENGTH - 1) inputs.current[i + 1]?.focus();
  };

  const onKeyDown = (i, e) => {
    if (e.key === "Backspace" && !otp[i] && i > 0) inputs.current[i - 1]?.focus();
    if (e.key === "ArrowLeft" && i > 0) inputs.current[i - 1]?.focus();
    if (e.key === "ArrowRight" && i < OTP_LENGTH - 1) inputs.current[i + 1]?.focus();
    if (e.key === "Enter") verifyOtp();
  };

  const onPaste = (e) => {
    const text = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, OTP_LENGTH);
    if (!text) return;
    e.preventDefault();
    const next = Array(OTP_LENGTH).fill("");
    text.split("").forEach((c, i) => (next[i] = c));
    setOtp(next);
    inputs.current[Math.min(text.length, OTP_LENGTH - 1)]?.focus();
  };

  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");

  return (
    <main className="page">
      {toast && (
        <div className={`toast ${toast.type}`} role="status" aria-live="polite">
          {toast.text}
        </div>
      )}

      <section className="card">
        {step === "email" && (
          <>
            <h1>Sign in with email</h1>
            <p className="sub">We'll send a 6-digit code to confirm it's you.</p>
            <label htmlFor="email">Email address</label>
            <input
              id="email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && sendOtp()}
              autoFocus
            />
            <button className="primary" onClick={() => sendOtp()} disabled={loading}>
              {loading ? "Sending code…" : "Send code"}
            </button>
          </>
        )}

        {step === "otp" && (
          <>
            <h1>Enter your code</h1>
            <p className="sub">
              We sent a 6-digit code to <strong>{email}</strong>.{" "}
              <button className="link" onClick={() => { setStep("email"); setSeconds(0); }}>
                Change email
              </button>
            </p>

            <div className="otp-row" onPaste={onPaste}>
              {otp.map((d, i) => (
                <input
                  key={i}
                  ref={(el) => (inputs.current[i] = el)}
                  className="otp-box"
                  inputMode="numeric"
                  autoComplete={i === 0 ? "one-time-code" : "off"}
                  maxLength={1}
                  value={d}
                  onChange={(e) => onChange(i, e.target.value)}
                  onKeyDown={(e) => onKeyDown(i, e)}
                  onFocus={(e) => e.target.select()}
                  aria-label={`Digit ${i + 1}`}
                />
              ))}
            </div>

            <div className="verify-row">
              <button className="primary" onClick={verifyOtp} disabled={loading}>
                {loading ? "Verifying…" : "Submit code"}
              </button>

              {seconds > 0 ? (
                <div className="timer" aria-live="off" title="You can request a new code when this reaches 00:00">
                  <span className="timer-label">Resend in</span>
                  <b>{mm}:{ss}</b>
                </div>
              ) : (
                <button className="resend-btn" onClick={() => sendOtp(true)} disabled={loading}>
                  Resend code
                </button>
              )}
            </div>
          </>
        )}

        {step === "done" && (
          <div className="done">
            <div className="check">✓</div>
            <h1>You're verified</h1>
            <p className="sub">{email} is confirmed.</p>
          </div>
        )}
      </section>
    </main>
  );
}
