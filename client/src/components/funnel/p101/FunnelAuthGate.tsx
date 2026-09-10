import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import PhoneField from './PhoneField';
import { DEFAULT_COUNTRY_CODE, isValidNationalNumber } from '@/lib/countryCodes';

/**
 * Phone + OTP card, rendered inside the funnel's own shell.
 *
 * Deliberately not a redirect to /auth/login. Two reasons:
 *
 *   1. Dropping a warm visitor into the generic login form loses the sale — she
 *      arrived from an ad, not from a bookmark, and that page says nothing about
 *      the offer she was reading.
 *   2. The funnel's OTP must NOT route through /auth/otp-verification, which
 *      navigates with a `fromOTPVerification` flag that StudentLayout uses to
 *      force a redirect to the mandatory-info form. Mid-purchase, that is fatal.
 *
 * So the whole exchange happens here, against the OTP endpoints that already
 * exist, and the session is applied without navigating.
 */

export interface FunnelAuthGateProps {
    /** Prefilled when we already know the number (the returning-visitor case). */
    initialPhone?: string;
    /** Copy tailored to why the gate appeared. */
    heading: string;
    body: string;
    /** Called once the session is live. */
    onAuthenticated: () => void;
    onCancel?: () => void;
    cancelLabel?: string;
}

const RESEND_COOLDOWN_SECONDS = 30;

export default function FunnelAuthGate({
    initialPhone = '',
    heading,
    body,
    onAuthenticated,
    onCancel,
    cancelLabel = 'Go back',
}: FunnelAuthGateProps) {
    const { sendLoginOtp, verifyLoginOtp } = useAuth();
    const [mode, setMode] = useState<'phone' | 'otp'>(initialPhone ? 'otp' : 'phone');
    const [countryCode, setCountryCode] = useState(DEFAULT_COUNTRY_CODE.code);
    const [phone, setPhone] = useState(initialPhone.replace(/\D/g, '').slice(-10));
    const [otp, setOtp] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [cooldown, setCooldown] = useState(0);

    /**
     * Guards against re-sending if this component is ever remounted (or an
     * effect re-runs) for the same number. Sending an OTP costs money and burns
     * the recipient's rate-limit budget, so it must happen at most once per
     * number here.
     */
    const sentFor = useRef<string | null>(null);

    // Send immediately when we arrive already knowing the number, so a returning
    // visitor sees "enter the code" rather than re-typing what she just typed.
    useEffect(() => {
        if (!initialPhone) return;
        if (sentFor.current === initialPhone) return;
        sentFor.current = initialPhone;
        let cancelled = false;
        setBusy(true);
        sendLoginOtp(initialPhone)
            .then((ok) => {
                if (cancelled) return;
                if (!ok) setError('We could not send the code. Tap resend to try again.');
                else setCooldown(RESEND_COOLDOWN_SECONDS);
            })
            .finally(() => { if (!cancelled) setBusy(false); });
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [initialPhone]);

    useEffect(() => {
        if (cooldown <= 0) return;
        const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
        return () => clearTimeout(timer);
    }, [cooldown]);

    const phoneOk = isValidNationalNumber(countryCode, phone);

    const handleSend = async () => {
        if (!phoneOk || busy) return;
        setBusy(true);
        setError(null);
        // Concatenated with the dial code so it lands in findByPhone's stored
        // format exactly as registration wrote it — the manual-entry path has
        // no `initialPhone` to fall back on.
        const ok = await sendLoginOtp(`${countryCode}${phone}`);
        setBusy(false);
        if (ok) {
            setMode('otp');
            setCooldown(RESEND_COOLDOWN_SECONDS);
        } else {
            setError('We could not find that number, or the code could not be sent.');
        }
    };

    const handleVerify = async () => {
        if (otp.length < 4 || busy) return;
        setBusy(true);
        setError(null);
        // redirect: false — the session is applied but we stay in the funnel.
        const ok = await verifyLoginOtp(initialPhone || `${countryCode}${phone}`, otp, { redirect: false });
        setBusy(false);
        if (ok) onAuthenticated();
        else setError('That code was not right. Check it and try again.');
    };

    return (
        <div className="p101-app">
            <div className="p101-shell">
                <div className="p101-quiz-body">
                    <div>
                        <h1 className="p101-q-title">{heading}</h1>
                        <p className="p101-q-sub">{body}</p>
                    </div>

                    <div className="p101-form">
                        {mode === 'phone' ? (
                            <>
                                <PhoneField
                                    countryCode={countryCode}
                                    phone={phone}
                                    onCountryChange={(code, clamped) => { setCountryCode(code); setPhone(clamped); }}
                                    onPhoneChange={setPhone}
                                />
                                {error && <p className="p101-form-error" role="alert">{error}</p>}
                                <button
                                    type="button" className="p101-submit-btn"
                                    disabled={!phoneOk || busy}
                                    onClick={handleSend}
                                >
                                    {busy ? 'Sending…' : 'Send me a code'}
                                </button>
                            </>
                        ) : (
                            <>
                                <label>
                                    <span className="p101-field-label">6-digit code</span>
                                    <input
                                        type="text" inputMode="numeric" maxLength={6}
                                        autoComplete="one-time-code"
                                        className="p101-text-input"
                                        placeholder="123456"
                                        value={otp}
                                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                    />
                                </label>
                                <p className="p101-form-note">Sent on WhatsApp. It expires in ten minutes.</p>
                                {error && <p className="p101-form-error" role="alert">{error}</p>}
                                <button
                                    type="button" className="p101-submit-btn"
                                    disabled={otp.length < 4 || busy}
                                    onClick={handleVerify}
                                >
                                    {busy ? 'Checking…' : 'Verify and continue'}
                                </button>
                                <button
                                    type="button" className="p101-back-link-btn"
                                    disabled={cooldown > 0 || busy}
                                    onClick={handleSend}
                                >
                                    {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend the code'}
                                </button>
                            </>
                        )}

                        {onCancel && (
                            <button type="button" className="p101-back-link-btn" onClick={onCancel}>
                                {cancelLabel}
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
