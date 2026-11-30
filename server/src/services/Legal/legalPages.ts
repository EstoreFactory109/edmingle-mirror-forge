/**
 * The privacy policy and terms, as complete standalone HTML documents.
 *
 * Plain server-rendered strings rather than React pages because Google fetches
 * the privacy policy URL during OAuth verification without running JavaScript.
 * This is now the single source of truth for both documents — the React
 * versions were removed so the two cannot drift apart, which on a legal page
 * matters more than the small duplication cost of inline markup.
 *
 * Self-contained styling: no external CSS or fonts. Nothing here
 * can be broken by a bundle change, a CSP tweak, or a failed asset fetch, and
 * a crawler gets the full text on the first request.
 */

const UPDATED = "21 September 2026";
const SUPPORT_EMAIL = "info@pregnancy101.in";
const SUPPORT_PHONE = "+91 90881 01101";

const shell = (title: string, body: string) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${title} · Pregnancy101</title>
<meta name="description" content="${title} for Pregnancy101 — app.pregnancy101.in" />
<meta name="robots" content="index, follow" />
<!-- Google Tag Manager -->
<script>
  (function (w, d, s, l, i) {
    w[l] = w[l] || [];
    w[l].push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });
    var f = d.getElementsByTagName(s)[0], j = d.createElement(s), dl = l != 'dataLayer' ? '&l=' + l : '';
    j.async = true;
    j.src = 'https://www.googletagmanager.com/gtm.js?id=' + i + dl;
    f.parentNode.insertBefore(j, f);
  })(window, document, 'script', 'dataLayer', 'GTM-NT3Q632');
</script>
<!-- End Google Tag Manager -->
<!-- Google tag (gtag.js) -->
<script async src="https://www.googletagmanager.com/gtag/js?id=AW-11500261787"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag() { dataLayer.push(arguments); }
  gtag('js', new Date());
  gtag('config', 'AW-11500261787');
</script>
<style>
  :root { color-scheme: light; }
  body { margin:0; background:#fff; color:#334155;
         font:16px/1.65 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif; }
  .wrap { max-width:46rem; margin:0 auto; padding:3rem 1.25rem 4rem; }
  h1 { font-size:2rem; line-height:1.2; color:#0f172a; margin:0 0 .5rem; letter-spacing:-.02em; }
  h2 { font-size:1.2rem; color:#0f172a; margin:2.5rem 0 .75rem; }
  .updated { color:#64748b; font-size:.9rem; margin:0 0 2rem; }
  p, li { margin:0 0 .85rem; }
  ul { padding-left:1.25rem; }
  a { color:#0369a1; }
  code { background:#f1f5f9; padding:.1rem .35rem; border-radius:.25rem; font-size:.9em; }
  .box { border:1px solid #e2e8f0; background:#f8fafc; border-radius:.6rem; padding:1rem 1.15rem; }
  footer { margin-top:3rem; padding-top:1.5rem; border-top:1px solid #e2e8f0; color:#64748b; font-size:.9rem; }
</style>
</head>
<body>
<!-- Google Tag Manager (noscript) -->
<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-NT3Q632"
height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>
<!-- End Google Tag Manager (noscript) -->
<div class="wrap">${body}
<footer>Pregnancy101 · <a href="https://app.pregnancy101.in">app.pregnancy101.in</a>
 · <a href="/privacy">Privacy Policy</a> · <a href="/terms">Terms of Service</a></footer>
</div></body>
</html>`;

export function privacyHtml(): string {
    return shell("Privacy Policy", `
<h1>Privacy Policy</h1>
<p class="updated">Last updated: ${UPDATED}</p>

<p>Pregnancy101 (&ldquo;we&rdquo;, &ldquo;us&rdquo;) runs live online prenatal classes and the learning
platform at <a href="https://app.pregnancy101.in">app.pregnancy101.in</a>. This policy explains what we
collect, why, who else sees it, and what you can ask us to do about it.</p>

<h2>Information we collect</h2>
<p><strong>Details you give us.</strong> Your name, WhatsApp number and email address when you register,
book a class, or send us an enquiry.</p>
<p><strong>Health-related answers.</strong> Our intake questionnaire asks your week of pregnancy or expected
due date, whether this is your first baby, your main physical concern, whether a doctor has restricted your
exercise, and whether a partner will join. We collect this only to place you in the right batch and tailor
the sessions. We do not use it for advertising and we do not sell it.</p>
<p><strong>Payment information.</strong> Payments and UPI Autopay mandates are handled by Razorpay. Card
numbers, UPI PINs and bank credentials are entered on Razorpay&rsquo;s systems and never reach ours. We store
the payment reference, amount, status and mandate state so we can service your subscription.</p>
<p><strong>Usage information.</strong> Standard server logs, and Microsoft Clarity for anonymised session
analytics that help us find broken pages.</p>

<h2>How we use it</h2>
<ul>
<li>To create your account and give you access to the classes you paid for</li>
<li>To send class reminders, joining links and course updates over WhatsApp</li>
<li>To take payment and manage renewals or cancellations</li>
<li>To reply when you contact us</li>
<li>To keep the service working and secure</li>
</ul>

<h2>Google account data</h2>
<p>Two separate things use Google, and only one of them touches Gmail.</p>
<p><strong>Signing in with Google.</strong> If you sign in with Google we receive your name, email address
and profile picture, solely to create and identify your account.</p>
<p><strong>Reading our own support inbox.</strong> Pregnancy101 staff may connect a Pregnancy101-operated
mailbox to this platform using the <code>gmail.readonly</code> scope. This is an internal administrative
feature. It is used only on mailboxes we operate ourselves, and it is never used to read the Gmail account
of a student, customer or visitor.</p>
<p>Its single purpose is to notice enquiry notifications arriving from senders we have explicitly
configured, so that a person who contacts us receives a prompt reply. For those messages we read the sender,
subject and body, and store the contact details they contain along with the message identifier. We do not
read mail from other senders beyond checking who it is from, and we do not copy, index or retain the
contents of unrelated messages.</p>
<p>The access is read-only. We cannot and do not send, modify, delete or archive email. Access can be
revoked at any time from <a href="https://myaccount.google.com/permissions" rel="noopener">Google Account
permissions</a>, which immediately stops this feature.</p>
<p class="box">Pregnancy101&rsquo;s use and transfer of information received from Google APIs to any other app
will adhere to the <a href="https://developers.google.com/terms/api-services-user-data-policy"
rel="noopener">Google API Services User Data Policy</a>, including the Limited Use requirements. We do not
use Google user data for advertising, we do not sell it, we do not transfer it to third parties except as
needed to provide this feature or where required by law, and we do not allow humans to read it except with
your explicit consent, for security purposes, to comply with the law, or where the data has been aggregated
and anonymised.</p>

<h2>Who else processes your information</h2>
<p>We share only what each provider needs to do its job:</p>
<ul>
<li><strong>Razorpay</strong> &mdash; payments and UPI Autopay mandates</li>
<li><strong>MSG91</strong> &mdash; delivering our WhatsApp messages</li>
<li><strong>Google Meet</strong> (and Zoom, for classes scheduled before our move to Google Meet) &mdash; hosting the live classes</li>
<li><strong>Google</strong> &mdash; sign-in, and the internal mailbox feature above</li>
<li><strong>Cloudinary</strong> &mdash; storing course images and video</li>
<li><strong>Microsoft Clarity</strong> &mdash; anonymised usage analytics</li>
<li><strong>OpenAI</strong> &mdash; assistive features inside the platform</li>
</ul>
<p>We do not sell your personal information, and we do not share it with advertisers.</p>

<h2>How long we keep it</h2>
<p>We keep your account and course records for as long as your account exists and for as long afterwards as
tax and accounting rules require us to retain payment records. Enquiry records created by the mailbox
feature described above are deleted automatically after one year. You can ask us to delete your account
sooner.</p>

<h2>Your choices</h2>
<ul>
<li>Ask for a copy of the information we hold about you</li>
<li>Ask us to correct anything that is wrong</li>
<li>Ask us to delete your account and personal information</li>
<li>Stop WhatsApp messages by replying STOP, or by telling us</li>
<li>Cancel a subscription at any time from your UPI app or by contacting us</li>
<li>Revoke this platform&rsquo;s Google access from your Google Account permissions</li>
</ul>

<h2>Security</h2>
<p>Traffic is encrypted in transit. Access to production data is limited to staff who need it. Payment
credentials never reach our servers. No system is perfectly secure, so if something goes wrong that affects
you, we will tell you.</p>

<h2>Children</h2>
<p>This service is intended for adults. We do not knowingly collect information from children under 18.</p>

<h2>Changes</h2>
<p>If we change how we handle your information we will update this page and the date at the top.
Significant changes will be notified to you directly.</p>

<h2>Contact us</h2>
<p>Email <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> or call
<a href="tel:${SUPPORT_PHONE.replace(/\s/g, "")}">${SUPPORT_PHONE}</a>. We aim to respond within a few
working days.</p>
`);
}

export function termsHtml(): string {
    return shell("Terms of Service", `
<h1>Terms of Service</h1>
<p class="updated">Last updated: ${UPDATED}</p>

<p>These terms cover your use of Pregnancy101 at
<a href="https://app.pregnancy101.in">app.pregnancy101.in</a>. By creating an account or joining a class you
agree to them.</p>

<h2>What we provide</h2>
<p>Live online prenatal classes led by an instructor, together with recordings, guides and related material
inside the platform. Class timings, batches and content may change; we will tell you if a session you are
enrolled in moves.</p>

<h2>Your account</h2>
<p>Keep your login and the phone number on your account accurate &mdash; your class links and reminders are
sent there. Do not share your account or redistribute class links, recordings or materials. Links we send
are personal to you and may stop working if they are shared.</p>

<h2>Payments and subscriptions</h2>
<p>Where a course is offered as a first period followed by a weekly or monthly plan, the amount due today,
the recurring amount and how often it is debited are all shown on the checkout page before you pay, along with
the date of the first recurring debit. The plan continues until you cancel it.</p>
<p>The plan runs on a UPI Autopay mandate you approve in your own UPI app. We send a reminder before
each debit as a courtesy; the formal pre-debit notification comes from your bank or UPI provider.</p>
<p>The first-period amount buys that period outright and is not refunded. It is charged <strong>once per
course</strong>: if you cancel and later restart, you are not charged for it again.</p>

<h2>Cancelling</h2>
<p>You can cancel the mandate at any time from your UPI app, or by contacting us. You keep access for the
period you have already paid for. Cancelling stops future debits; it is not a refund of a period already
charged.</p>

<h2>Messages we send</h2>
<p>By giving us your WhatsApp number you agree to receive service messages &mdash; class reminders, joining
links, payment notices &mdash; and occasional messages about our courses. You can opt out of the latter at
any time by telling us.</p>

<h2>Health disclaimer</h2>
<p>Our classes are general prenatal exercise and education. They are <strong>not medical advice</strong> and
do not replace your doctor or midwife. Talk to your healthcare provider before starting any exercise
programme during pregnancy, and stop immediately and seek advice if you feel unwell. You take part at your
own risk, and you are responsible for telling us about restrictions your doctor has given you.</p>

<h2>Acceptable use</h2>
<p>Do not disrupt live sessions, record or redistribute them, harass other participants or staff, or attempt
to break, probe or overload the platform. We may suspend an account that does.</p>

<h2>Availability</h2>
<p>We aim to keep the platform and classes running reliably, but we do not guarantee uninterrupted service.
Live classes depend on third parties such as Google Meet and Zoom and on your own internet connection. If we cancel a
session outright, we will reschedule it or make it available as a recording.</p>

<h2>Changes to these terms</h2>
<p>We may update these terms. The date at the top shows when they last changed, and we will notify you
directly of significant changes.</p>

<h2>Contact us</h2>
<p>Email <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> or call
<a href="tel:${SUPPORT_PHONE.replace(/\s/g, "")}">${SUPPORT_PHONE}</a>.</p>
<p>See also our <a href="/privacy">Privacy Policy</a>.</p>
`);
}
