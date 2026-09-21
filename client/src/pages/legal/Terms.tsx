/**
 * Public terms of service.
 *
 * Google's Branding form asks for this alongside the privacy policy, and a URL
 * that resolves to the app shell rather than a real page is treated as missing.
 *
 * Deliberately describes only what the platform actually does today — the ₹99
 * first period and the monthly UPI Autopay mandate are stated as the code
 * implements them, including that the trial week is charged once per course.
 */

const UPDATED = '21 September 2026';
const SUPPORT_EMAIL = 'info@pregnancy101.in';
const SUPPORT_PHONE = '+91 90881 01101';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <section className="mt-10">
            <h2 className="text-xl font-semibold text-slate-900">{title}</h2>
            <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-slate-700">{children}</div>
        </section>
    );
}

export default function Terms() {
    return (
        <main className="min-h-screen bg-white px-5 py-12">
            <div className="mx-auto w-full max-w-3xl">
                <h1 className="text-3xl font-bold tracking-tight text-slate-900">Terms of Service</h1>
                <p className="mt-2 text-sm text-slate-500">Last updated: {UPDATED}</p>

                <p className="mt-6 text-[15px] leading-relaxed text-slate-700">
                    These terms cover your use of Pregnancy101 at app.pregnancy101.in. By creating an
                    account or joining a class you agree to them.
                </p>

                <Section title="What we provide">
                    <p>
                        Live online prenatal classes led by an instructor, together with recordings, guides
                        and related material inside the platform. Class timings, batches and content may
                        change; we will tell you if a session you are enrolled in moves.
                    </p>
                </Section>

                <Section title="Your account">
                    <p>
                        Keep your login and the phone number on your account accurate — your class links and
                        reminders are sent there. Do not share your account or redistribute class links,
                        recordings or materials. Links we send are personal to you and may stop working if
                        they are shared.
                    </p>
                </Section>

                <Section title="Payments and subscriptions">
                    <p>
                        Where a course is offered as a first period followed by a monthly plan, the amount
                        due today and the monthly amount are both shown on the checkout page before you pay,
                        along with the date of the first monthly debit.
                    </p>
                    <p>
                        The monthly plan runs on a UPI Autopay mandate you approve in your own UPI app. We
                        send a reminder before each debit as a courtesy; the formal pre-debit notification
                        comes from your bank or UPI provider.
                    </p>
                    <p>
                        The first-period amount buys that period outright and is not refunded. It is charged
                        <strong> once per course</strong>: if you cancel and later restart, you are not charged
                        for it again.
                    </p>
                </Section>

                <Section title="Cancelling">
                    <p>
                        You can cancel the mandate at any time from your UPI app, or by contacting us. You
                        keep access for the period you have already paid for. Cancelling stops future
                        debits; it is not a refund of a period already charged.
                    </p>
                </Section>

                <Section title="Messages we send">
                    <p>
                        By giving us your WhatsApp number you agree to receive service messages — class
                        reminders, joining links, payment notices — and occasional messages about our
                        courses. You can opt out of the latter at any time by telling us.
                    </p>
                </Section>

                <Section title="Health disclaimer">
                    <p>
                        Our classes are general prenatal exercise and education. They are{' '}
                        <strong>not medical advice</strong> and do not replace your doctor or midwife. Talk to
                        your healthcare provider before starting any exercise programme during pregnancy, and
                        stop immediately and seek advice if you feel unwell. You take part at your own risk,
                        and you are responsible for telling us about restrictions your doctor has given you.
                    </p>
                </Section>

                <Section title="Acceptable use">
                    <p>
                        Do not disrupt live sessions, record or redistribute them, harass other participants
                        or staff, or attempt to break, probe or overload the platform. We may suspend an
                        account that does.
                    </p>
                </Section>

                <Section title="Availability">
                    <p>
                        We aim to keep the platform and classes running reliably, but we do not guarantee
                        uninterrupted service. Live classes depend on third parties such as Zoom and on your
                        own internet connection. If we cancel a session outright, we will reschedule it or
                        make it available as a recording.
                    </p>
                </Section>

                <Section title="Changes to these terms">
                    <p>
                        We may update these terms. The date at the top shows when they last changed, and we
                        will notify you directly of significant changes.
                    </p>
                </Section>

                <Section title="Contact us">
                    <p>
                        Email <a className="text-sky-700 underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
                        {' '}or call <a className="text-sky-700 underline" href={`tel:${SUPPORT_PHONE.replace(/\s/g, '')}`}>{SUPPORT_PHONE}</a>.
                    </p>
                    <p>
                        See also our <a className="text-sky-700 underline" href="/privacy">Privacy Policy</a>.
                    </p>
                </Section>

                <p className="mt-12 border-t border-slate-200 pt-6 text-sm text-slate-500">
                    Pregnancy101 &middot; app.pregnancy101.in
                </p>
            </div>
        </main>
    );
}
