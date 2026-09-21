/**
 * Public privacy policy.
 *
 * This page is not decoration: Google fetches it during OAuth verification and
 * checks that it actually describes the scopes the app requests. The Gmail
 * section below and the Limited Use paragraph are what make the `gmail.readonly`
 * request reviewable — an app asking for a restricted scope without disclosing
 * it here is rejected.
 *
 * Everything stated here is written from what the code genuinely does. If a
 * data flow changes, this page has to change with it; a policy that describes
 * the wrong system is worse than none, both for the reader and for review.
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

export default function PrivacyPolicy() {
    return (
        <main className="min-h-screen bg-white px-5 py-12">
            <div className="mx-auto w-full max-w-3xl">
                <h1 className="text-3xl font-bold tracking-tight text-slate-900">Privacy Policy</h1>
                <p className="mt-2 text-sm text-slate-500">Last updated: {UPDATED}</p>

                <p className="mt-6 text-[15px] leading-relaxed text-slate-700">
                    Pregnancy101 (&ldquo;we&rdquo;, &ldquo;us&rdquo;) runs live online prenatal classes and the
                    learning platform at app.pregnancy101.in. This policy explains what we collect, why,
                    who else sees it, and what you can ask us to do about it.
                </p>

                <Section title="Information we collect">
                    <p><strong>Details you give us.</strong> Your name, WhatsApp number and email address when
                    you register, book a class, or send us an enquiry.</p>
                    <p><strong>Health-related answers.</strong> Our intake questionnaire asks your week of
                    pregnancy or expected due date, whether this is your first baby, your main physical
                    concern, whether a doctor has restricted your exercise, and whether a partner will join.
                    We collect this only to place you in the right batch and tailor the sessions. We do not
                    use it for advertising and we do not sell it.</p>
                    <p><strong>Payment information.</strong> Payments and UPI Autopay mandates are handled by
                    Razorpay. Card numbers, UPI PINs and bank credentials are entered on Razorpay&rsquo;s systems
                    and never reach ours. We store the payment reference, amount, status and mandate state so
                    we can service your subscription.</p>
                    <p><strong>Usage information.</strong> Standard server logs, and Microsoft Clarity for
                    anonymised session analytics that help us find broken pages.</p>
                </Section>

                <Section title="How we use it">
                    <ul className="list-disc space-y-1.5 pl-5">
                        <li>To create your account and give you access to the classes you paid for</li>
                        <li>To send class reminders, joining links and course updates over WhatsApp</li>
                        <li>To take payment and manage renewals or cancellations</li>
                        <li>To reply when you contact us</li>
                        <li>To keep the service working and secure</li>
                    </ul>
                </Section>

                <Section title="Google account data">
                    <p>
                        Two separate things use Google, and only one of them touches Gmail.
                    </p>
                    <p>
                        <strong>Signing in with Google.</strong> If you sign in with Google we receive your
                        name, email address and profile picture, solely to create and identify your account.
                    </p>
                    <p>
                        <strong>Reading our own support inbox.</strong> Pregnancy101 staff may connect a
                        Pregnancy101-operated mailbox to this platform using the
                        {' '}<code className="rounded bg-slate-100 px-1.5 py-0.5 text-[13px]">gmail.readonly</code>{' '}
                        scope. This is an internal administrative feature. It is used only on mailboxes we
                        operate ourselves, and it is never used to read the Gmail account of a student,
                        customer or visitor.
                    </p>
                    <p>
                        Its single purpose is to notice enquiry notifications arriving from senders we have
                        explicitly configured, so that a person who contacts us receives a prompt reply. For
                        those messages we read the sender, subject and body, and store the contact details
                        they contain along with the message identifier. We do not read mail from other
                        senders beyond checking who it is from, and we do not copy, index or retain the
                        contents of unrelated messages.
                    </p>
                    <p>
                        The access is read-only. We cannot and do not send, modify, delete or archive email.
                        Access can be revoked at any time from
                        {' '}<a className="text-sky-700 underline" href="https://myaccount.google.com/permissions"
                            target="_blank" rel="noreferrer">Google Account permissions</a>, which
                        immediately stops this feature.
                    </p>
                    <p className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                        Pregnancy101&rsquo;s use and transfer of information received from Google APIs to any
                        other app will adhere to the{' '}
                        <a className="text-sky-700 underline"
                            href="https://developers.google.com/terms/api-services-user-data-policy"
                            target="_blank" rel="noreferrer">Google API Services User Data Policy</a>,
                        including the Limited Use requirements. We do not use Google user data for
                        advertising, we do not sell it, we do not transfer it to third parties except as
                        needed to provide this feature or where required by law, and we do not allow humans
                        to read it except with your explicit consent, for security purposes, to comply with
                        the law, or where the data has been aggregated and anonymised.
                    </p>
                </Section>

                <Section title="Who else processes your information">
                    <p>We share only what each provider needs to do its job:</p>
                    <ul className="list-disc space-y-1.5 pl-5">
                        <li><strong>Razorpay</strong> — payments and UPI Autopay mandates</li>
                        <li><strong>MSG91</strong> — delivering our WhatsApp messages</li>
                        <li><strong>Zoom</strong> — hosting the live classes</li>
                        <li><strong>Google</strong> — sign-in, and the internal mailbox feature above</li>
                        <li><strong>Cloudinary</strong> — storing course images and video</li>
                        <li><strong>Microsoft Clarity</strong> — anonymised usage analytics</li>
                        <li><strong>OpenAI</strong> — assistive features inside the platform</li>
                    </ul>
                    <p>We do not sell your personal information, and we do not share it with advertisers.</p>
                </Section>

                <Section title="How long we keep it">
                    <p>
                        We keep your account and course records for as long as your account exists and for as
                        long afterwards as tax and accounting rules require us to retain payment records.
                        Enquiry records created by the mailbox feature described above are deleted
                        automatically after one year. You can ask us to delete your account sooner.
                    </p>
                </Section>

                <Section title="Your choices">
                    <ul className="list-disc space-y-1.5 pl-5">
                        <li>Ask for a copy of the information we hold about you</li>
                        <li>Ask us to correct anything that is wrong</li>
                        <li>Ask us to delete your account and personal information</li>
                        <li>Stop WhatsApp messages by replying STOP, or by telling us</li>
                        <li>Cancel a subscription at any time from your UPI app or by contacting us</li>
                        <li>Revoke this platform&rsquo;s Google access from your Google Account permissions</li>
                    </ul>
                </Section>

                <Section title="Security">
                    <p>
                        Traffic is encrypted in transit. Access to production data is limited to staff who
                        need it. Payment credentials never reach our servers. No system is perfectly secure,
                        so if something goes wrong that affects you, we will tell you.
                    </p>
                </Section>

                <Section title="Children">
                    <p>
                        This service is intended for adults. We do not knowingly collect information from
                        children under 18.
                    </p>
                </Section>

                <Section title="Changes">
                    <p>
                        If we change how we handle your information we will update this page and the date at
                        the top. Significant changes will be notified to you directly.
                    </p>
                </Section>

                <Section title="Contact us">
                    <p>
                        Email <a className="text-sky-700 underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
                        {' '}or call <a className="text-sky-700 underline" href={`tel:${SUPPORT_PHONE.replace(/\s/g, '')}`}>{SUPPORT_PHONE}</a>.
                        We aim to respond within a few working days.
                    </p>
                </Section>

                <p className="mt-12 border-t border-slate-200 pt-6 text-sm text-slate-500">
                    Pregnancy101 &middot; app.pregnancy101.in
                </p>
            </div>
        </main>
    );
}
