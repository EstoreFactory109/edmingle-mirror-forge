import { describe, it, expect } from 'vitest';
import { htmlToText, isSendable, normaliseIndianMobile, parseEmailLead } from '@/services/Gmail/emailLead';

/**
 * Parsing an enquiry email into a lead.
 *
 * The bias under test is: extract what is unambiguous, return null otherwise.
 * A lead we fail to parse costs one follow-up; a lead parsed WRONG sends one
 * stranger's name to another stranger's phone, which is the failure that
 * actually matters.
 */

// The real thing, pasted verbatim.
const FRAMER_EMAIL = `Framer Logo

You've just received a new submission.

Name: Priyanshi
Whatsapp Number: 9074253011
Email: radheyadav47861@gmail.com
Location: First Trimester (1-12 weeks)
my-checkbox: value`;

describe('the real Framer submission', () => {
    const lead = parseEmailLead({ text: FRAMER_EMAIL });

    it('pulls out the name, trimmed', () => {
        // Note the trailing space in the source line.
        expect(lead.name).toBe('Priyanshi');
    });

    it('pulls out the number in the form MSG91 wants', () => {
        expect(lead.phone).toBe('919074253011');
    });

    it('pulls out the email', () => {
        expect(lead.email).toBe('radheyadav47861@gmail.com');
    });

    it('keeps every other field for later diagnosis', () => {
        // "Location" is really the pregnancy stage — a mislabelled form field.
        // Keeping it verbatim means a future mapping does not need a re-parse.
        expect(lead.fields['location']).toBe('First Trimester (1-12 weeks)');
        expect(lead.fields['my-checkbox']).toBe('value');
    });

    it('is sendable', () => {
        expect(isSendable(lead)).toBe(true);
    });

    it('does not mistake the prose line for a field', () => {
        expect(lead.fields["you've just received a new submission."]).toBeUndefined();
    });
});

describe('other senders, since the source is not guaranteed to be Framer', () => {
    it('reads an HTML table email', () => {
        const html = `<html><body><table>
            <tr><td>Name</td><td>Anjali Sharma</td></tr>
            <tr><td>Mobile</td><td>+91 90742 53011</td></tr>
            <tr><td>Email</td><td>anjali@example.com</td></tr>
        </table></body></html>`;

        const lead = parseEmailLead({ html });

        expect(lead.name).toBe('Anjali Sharma');
        expect(lead.phone).toBe('919074253011');
        expect(lead.email).toBe('anjali@example.com');
    });

    it('accepts alternative labels', () => {
        const lead = parseEmailLead({ text: 'Full Name: Meera\nContact Number: 8888888888' });

        expect(lead.name).toBe('Meera');
        expect(lead.phone).toBe('918888888888');
    });

    it('prefers the plain-text part when both exist', () => {
        // The text part is what the sender meant to be read, and needs no
        // tag-stripping guesswork.
        const lead = parseEmailLead({
            text: 'Name: FromText\nPhone: 9074253011',
            html: '<p>Name: FromHtml</p><p>Phone: 8888888888</p>'
        });

        expect(lead.name).toBe('FromText');
    });

    it('takes the first copy when a reply quotes the block twice', () => {
        const lead = parseEmailLead({
            text: 'Name: Newest\nPhone: 9074253011\n\n> Name: Older\n> Phone: 8888888888'
        });

        expect(lead.name).toBe('Newest');
        expect(lead.phone).toBe('919074253011');
    });

    it('finds an address even when the label is unusual', () => {
        const lead = parseEmailLead({ text: 'Name: Sara\nPhone: 9074253011\nReach me at priya@example.com' });

        expect(lead.email).toBe('priya@example.com');
    });
});

describe('phone numbers — a wrong one messages the wrong person', () => {
    it('adds the country code to a bare mobile', () => {
        expect(normaliseIndianMobile('9074253011')).toBe('919074253011');
    });

    it('strips the trunk prefix from an 11-digit number', () => {
        // This exact shape has already cost us a delivery: a number stored as
        // 07569174995 went out unchanged and simply never arrived.
        expect(normaliseIndianMobile('07569174995')).toBe('917569174995');
    });

    it('leaves an already-prefixed number alone', () => {
        expect(normaliseIndianMobile('919074253011')).toBe('919074253011');
        expect(normaliseIndianMobile('+91 90742-53011')).toBe('919074253011');
        expect(normaliseIndianMobile('00919074253011')).toBe('919074253011');
    });

    it('refuses anything that is not recognisably a mobile', () => {
        expect(normaliseIndianMobile('12345')).toBeNull();          // too short
        expect(normaliseIndianMobile('1234567890')).toBeNull();     // Indian mobiles start 6-9
        expect(normaliseIndianMobile('5074253011')).toBeNull();
        expect(normaliseIndianMobile('not a number')).toBeNull();
        expect(normaliseIndianMobile('')).toBeNull();
        expect(normaliseIndianMobile(null)).toBeNull();
    });
});

describe('refuses to send rather than send something wrong', () => {
    it('no phone means not sendable', () => {
        const lead = parseEmailLead({ text: 'Name: Priya\nEmail: p@example.com' });

        expect(lead.phone).toBeNull();
        expect(isSendable(lead)).toBe(false);
    });

    it('no name means not sendable — the template opens "Hi {{1}}"', () => {
        const lead = parseEmailLead({ text: 'Whatsapp Number: 9074253011' });

        expect(isSendable(lead)).toBe(false);
    });

    it('an unparseable body yields nothing rather than guesses', () => {
        const lead = parseEmailLead({ text: 'Thanks for your interest! We will be in touch.' });

        expect(lead.name).toBeNull();
        expect(lead.phone).toBeNull();
        expect(isSendable(lead)).toBe(false);
    });

    it('a time of day is not a field', () => {
        const lead = parseEmailLead({ text: 'Name: Priya\nPhone: 9074253011\nCall at 14:30' });

        expect(lead.fields['14']).toBeUndefined();
        expect(lead.name).toBe('Priya');
    });
});

describe('html to text', () => {
    it('keeps one field per line', () => {
        const text = htmlToText('<div>Name: A</div><div>Phone: B</div>');

        expect(text.split('\n').length).toBeGreaterThanOrEqual(2);
    });

    it('drops script and style content', () => {
        const text = htmlToText('<style>.x{color:red}</style><script>var a=1</script><p>Name: A</p>');

        expect(text).not.toContain('color:red');
        expect(text).not.toContain('var a=1');
        expect(text).toContain('Name: A');
    });

    it('decodes the entities that show up in real mail', () => {
        expect(htmlToText('<p>Rita&nbsp;ma&#39;am &amp; team</p>')).toBe("Rita ma'am & team");
    });
});


/**
 * The Netlify contact form, pasted verbatim from a real submission.
 *
 * Its shape is fundamentally different from Framer's: the label sits on its own
 * line and the value is underneath. Before this was handled the label line had
 * an empty value and the value line had no colon, so both were discarded and
 * the email produced NOTHING — no name, no phone, nothing to send.
 */
const NETLIFY_EMAIL = `Source Page:
contact-us

Name:
Test new email

Country Code:
+91

Phone:
7047718419

Whatsapp:
+917047718419

Email:
ankanmandal2001@gmail.com

Stage:
Second trimester (weeks 14–27)

Captcha:
16

Consent:
yes`;

describe('the Netlify contact form (label above value)', () => {
    const lead = parseEmailLead({ text: NETLIFY_EMAIL });

    it('finds the name from the line below the label', () => {
        expect(lead.name).toBe('Test new email');
    });

    it('prefers the WhatsApp number and normalises it', () => {
        // Both Phone and Whatsapp are present; WhatsApp is the one we message.
        expect(lead.phone).toBe('917047718419');
    });

    it('finds the email', () => {
        expect(lead.email).toBe('ankanmandal2001@gmail.com');
    });

    it('is sendable', () => {
        expect(isSendable(lead)).toBe(true);
    });

    it('keeps the other fields for later use', () => {
        expect(lead.fields['stage']).toBe('Second trimester (weeks 14–27)');
        expect(lead.fields['source page']).toBe('contact-us');
        expect(lead.fields['consent']).toBe('yes');
        expect(lead.fields['country code']).toBe('+91');
    });

    it('does not let an empty field swallow the next one', () => {
        // A submitter who leaves Phone blank must not have the Email value
        // silently promoted into it.
        const lead2 = parseEmailLead({
            text: 'Name:\nPriya\n\nPhone:\n\nEmail:\nx@y.com'
        });
        expect(lead2.name).toBe('Priya');
        expect(lead2.phone).toBeNull();
        expect(lead2.email).toBe('x@y.com');
    });
});

describe('both layouts keep working side by side', () => {
    it('same-line format is unaffected by the multi-line support', () => {
        const lead = parseEmailLead({ text: FRAMER_EMAIL });
        expect(lead.name).toBe('Priyanshi');
        expect(lead.phone).toBe('919074253011');
    });

    it('a mixed email resolves both shapes', () => {
        const lead = parseEmailLead({ text: 'Name: Inline Person\nWhatsapp:\n9074253011' });
        expect(lead.name).toBe('Inline Person');
        expect(lead.phone).toBe('919074253011');
    });
});
