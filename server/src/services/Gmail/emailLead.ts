/**
 * Pulls a lead out of a notification email.
 *
 * The source is deliberately not assumed. Today it is a Framer form, tomorrow
 * it could be Typeform, a Wix form, or a person typing the details by hand —
 * so this parses the shape those all share (a block of `Label: value` lines)
 * rather than any one vendor's markup.
 *
 * Kept pure and separate from the Gmail plumbing so the formats we care about
 * can be pinned in tests without a mailbox, a token, or a network.
 *
 * The bias throughout is: extract what is unambiguous, return null for the
 * rest, and let the caller refuse to send. A lead we fail to parse costs one
 * follow-up; a lead parsed WRONG sends a stranger's name to someone else's
 * phone.
 */

export interface EmailLead {
    name: string | null;
    /** E.164-ish, digits only, country code included. Ready for MSG91. */
    phone: string | null;
    email: string | null;
    /** Every `Label: value` pair found, keys lowercased and squashed. */
    fields: Record<string, string>;
}

/** Labels that mean "this is the person's name", in the order we trust them. */
const NAME_KEYS = ['name', 'full name', 'fullname', 'your name', 'first name', 'nam'];

/** Labels that mean "this is a phone number we can WhatsApp". */
const PHONE_KEYS = [
    'whatsapp number', 'whatsapp no', 'whatsapp', 'whats app number', 'whatsapp phone',
    'phone number', 'phone', 'mobile number', 'mobile', 'contact number', 'contact', 'number'
];

const EMAIL_KEYS = ['email', 'email address', 'e-mail', 'mail'];

/**
 * HTML to text, well enough to find `Label: value` pairs.
 *
 * Not a general-purpose converter. Block-level tags and <br> become newlines so
 * a table-based email keeps one field per line — without that, every label and
 * value collapses onto a single line and the pairs become unrecoverable.
 */
export function htmlToText(html: string): string {
    return html
        .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|div|tr|li|h[1-6]|table|thead|tbody)>/gi, '\n')
        // A cell boundary is a field boundary in table-based emails, but the
        // label and its value are often in ADJACENT cells — so this separates
        // rather than breaks the line.
        .replace(/<\/t[dh]>/gi, ': ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&#39;|&apos;/gi, "'")
        .replace(/&quot;/gi, '"')
        .replace(/[ \t]+/g, ' ')
        .replace(/\n\s*\n+/g, '\n')
        .trim();
}

/** "  WhatsApp  Number " -> "whatsapp number" */
const normaliseKey = (raw: string): string =>
    raw.toLowerCase().replace(/[_*]+/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * An Indian mobile in the form MSG91 accepts, or null.
 *
 * The leading-zero case is here because it has already bitten us once: a
 * profile stored as `07569174995` went out unchanged and the message silently
 * never arrived. Eleven digits beginning 0 is how people write their own
 * number, not a country code.
 *
 * Anything that is not recognisably a mobile returns null rather than a guess —
 * a wrong number means a stranger receives the message.
 */
export function normaliseIndianMobile(raw: string | null | undefined): string | null {
    if (!raw) return null;
    const digits = String(raw).replace(/\D/g, '');
    if (!digits) return null;

    // 10 digits, starting 6-9: a bare Indian mobile.
    if (/^[6-9]\d{9}$/.test(digits)) return `91${digits}`;
    // 0XXXXXXXXXX: the same number written with a trunk prefix.
    if (/^0[6-9]\d{9}$/.test(digits)) return `91${digits.slice(1)}`;
    // Already carrying the country code.
    if (/^91[6-9]\d{9}$/.test(digits)) return digits;
    // 0091..., as some forms submit it.
    if (/^0091[6-9]\d{9}$/.test(digits)) return digits.slice(2);

    return null;
}

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;

/**
 * Parses the body of a notification email into a lead.
 *
 * `html` is used only when there is no plain-text part; when both exist the
 * text part is preferred, because it is what the sender actually intended to be
 * read and needs no tag-stripping guesswork.
 */
export function parseEmailLead(input: { text?: string | null; html?: string | null }): EmailLead {
    const body = (input.text && input.text.trim())
        ? input.text
        : htmlToText(input.html || '');

    const fields: Record<string, string> = {};
    const lines = body.split(/\r?\n/);

    /** A line that is only a label, e.g. "Name:" with the value below it. */
    const isBareLabel = (line: string) => /^[^:]{1,60}:\s*$/.test(line.trim());

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        // First colon only: "Location: First Trimester (1-12 weeks)" must keep
        // its parenthetical, and a value may legitimately contain a colon.
        const at = line.indexOf(':');
        if (at <= 0) continue;

        const key = normaliseKey(line.slice(0, at));
        // Trailing colons are stripped because converting </td> to ": " puts one
        // after the LAST cell of every table row, which would otherwise turn
        // "Anjali Sharma" into "Anjali Sharma:".
        let value = line.slice(at + 1).replace(/[:\s]+$/, '').trim();

        /**
         * Label on its own line, value underneath:
         *
         *     Name:
         *     Test new email
         *
         * Netlify sends this shape, and so do several other form tools. Without
         * this the label line has an empty value and the value line has no
         * colon, so BOTH are discarded and the email yields nothing at all.
         *
         * Scans forward past blank lines, and stops at the next bare label so a
         * field left empty by the submitter cannot absorb the following one's
         * value — "Phone:" with nothing after it must stay empty rather than
         * silently swallow the email address two lines down.
         */
        if (!value) {
            for (let j = i + 1; j < lines.length; j++) {
                const next = lines[j].trim();
                if (!next) continue;
                if (isBareLabel(next)) break;
                value = next.replace(/[:\s]+$/, '').trim();
                break;
            }
        }

        // A key with spaces either side of nothing is a false positive from
        // prose ("Note: see below" is fine; "12:30" is not a field).
        if (!key || !value || key.length > 60) continue;
        if (/^\d+$/.test(key)) continue;

        // First occurrence wins. Quoted reply chains repeat the block lower
        // down, and the top copy is the current submission.
        if (!(key in fields)) fields[key] = value;
    }

    const pick = (keys: string[]): string | null => {
        for (const k of keys) {
            if (fields[k]) return fields[k];
        }
        return null;
    };

    const rawPhone = pick(PHONE_KEYS);
    const rawEmail = pick(EMAIL_KEYS);

    return {
        name: pick(NAME_KEYS)?.trim() || null,
        phone: normaliseIndianMobile(rawPhone),
        // Fall back to the first address anywhere in the body: forms label the
        // email field inconsistently, and an address is self-identifying.
        email: (rawEmail && EMAIL_RE.exec(rawEmail)?.[0]) || EMAIL_RE.exec(body)?.[0] || null,
        fields
    };
}

/**
 * Whether we know enough to send.
 *
 * Name and phone both required: the template opens "Hi {{1}}", and MSG91
 * rejects an empty parameter outright, so a nameless lead cannot produce a
 * sendable message anyway.
 */
export function isSendable(lead: EmailLead): boolean {
    return Boolean(lead.name && lead.phone);
}

export default parseEmailLead;
