import { describe, it, expect, vi } from 'vitest';

/**
 * Choosing which funnel link a stranger receives.
 *
 * The rule these exist to protect: if no course is mentioned anywhere, the
 * English funnel is sent. The two real funnels differ only by LANGUAGE, and a
 * form submission saying "First Trimester" is evidence for neither — but a
 * model handed a two-item list will still pick one, and attach a
 * confident-looking number to it.
 *
 * So the tests assert more than the returned slug: they assert the model is
 * never CALLED for such an email. The guard is what enforces the rule; the
 * prompt only asks nicely. HTTP is spied on rather than reaching OpenAI,
 * because a test that calls the API tests the network, not this code.
 */

const postSpy = vi.hoisted(() => vi.fn());
vi.mock('axios', () => ({ default: { post: postSpy }, post: postSpy }));

vi.mock('@/config/configurations', () => ({
    env: {
        // A key IS present, so nothing but our own guard can stop the model
        // being called — which is the point of the tests below.
        openaiApiKey: 'sk-test',
        gmailLeadDefaultFunnelSlug: 'prenatal-onwards-program',
        gmailLeadAiModel: 'gpt-4o-mini',
        gmailLeadAiMinConfidence: 0.6
    }
}));

import { resolveFunnel, resolveFunnelDeterministic } from '@/services/Gmail/funnelResolver';

const ENGLISH = { slug: 'prenatal-onwards-program', title: 'P101 Prenatal Onwards Care - English' };
const MARATHI = { slug: 'test-2', title: 'P101 Prenatal Onwards Care - Marathi' };
const BOTH = [ENGLISH, MARATHI];

describe('when the email names the funnel outright', () => {
    it('matches an explicit slug', () => {
        const choice = resolveFunnelDeterministic('Interested in prenatal-onwards-program please', BOTH);

        expect(choice).toEqual({ slug: ENGLISH.slug, reason: 'explicit_slug' });
    });

    it('matches on the part of the course name that actually differs', () => {
        // "P101", "Prenatal", "Care" appear in BOTH titles and identify
        // nothing; only "Marathi" / "English" carry information.
        expect(resolveFunnelDeterministic('I want the Marathi classes', BOTH))
            .toEqual({ slug: MARATHI.slug, reason: 'course_name' });
        expect(resolveFunnelDeterministic('English batch please', BOTH))
            .toEqual({ slug: ENGLISH.slug, reason: 'course_name' });
    });

    it('is not fooled by the words the funnels share', () => {
        // "Prenatal Care" matches both titles equally. Matching on it would
        // silently return whichever happened to be listed first.
        const choice = resolveFunnelDeterministic('I am looking for prenatal care', BOTH);

        expect(choice).toBeNull();
    });
});

describe('when the email is written in Devanagari', () => {
    it('picks the Marathi funnel — that is reading the text, not interpreting it', () => {
        const choice = resolveFunnelDeterministic('नमस्कार, मला माहिती हवी आहे', BOTH);

        expect(choice).toEqual({ slug: MARATHI.slug, reason: 'script' });
    });

    it('but only if such a funnel exists', () => {
        expect(resolveFunnelDeterministic('नमस्कार', [ENGLISH])).toEqual({ slug: ENGLISH.slug, reason: 'only_one' });
    });
});

describe('with a single funnel there is nothing to decide', () => {
    it('uses it whatever the content says', () => {
        expect(resolveFunnelDeterministic('anything at all', [ENGLISH]))
            .toEqual({ slug: ENGLISH.slug, reason: 'only_one' });
    });
});

describe('when the email contains NO signal — the case that matters', () => {
    const NO_SIGNAL = `You've just received a new submission.
Name: Priyanshi
Whatsapp Number: 9074253011
Email: radheyadav47861@gmail.com
Location: First Trimester (1-12 weeks)`;

    it('the deterministic pass correctly finds nothing', () => {
        expect(resolveFunnelDeterministic(NO_SIGNAL, BOTH)).toBeNull();
    });

    it('falls back to the configured default rather than guessing', async () => {
        const choice = await resolveFunnel(NO_SIGNAL, BOTH);

        expect(choice).toEqual({ slug: 'prenatal-onwards-program', reason: 'default' });
    });

    it('a pregnancy stage is not evidence for a language', async () => {
        // The only distinguishing field in the real email is the stage, and it
        // says nothing about English vs Marathi. If this ever starts returning
        // 'ai', the prompt has drifted into guessing.
        for (const stage of ['First Trimester (1-12 weeks)', 'Third Trimester', '20 weeks pregnant']) {
            const choice = await resolveFunnel(`Name: X\nLocation: ${stage}`, BOTH);
            expect(choice?.reason).toBe('default');
        }
    });

    it('never returns a funnel that was not offered', async () => {
        const choice = await resolveFunnel(NO_SIGNAL, BOTH);

        expect(BOTH.map((c) => c.slug)).toContain(choice?.slug);
    });
});

describe('with nothing published there is nothing to send', () => {
    it('returns null rather than inventing a link', async () => {
        expect(await resolveFunnel('Name: X', [])).toBeNull();
        expect(resolveFunnelDeterministic('Name: X', [])).toBeNull();
    });
});


describe('no course mentioned anywhere -> English, without asking the model', () => {
    const FORM_ONLY = `Framer Logo
You've just received a new submission.
Name: Priyanshi
Whatsapp Number: 9074253011
Email: radheyadav47861@gmail.com
Location: First Trimester (1-12 weeks)
my-checkbox: value`;

    it('sends the English default', async () => {
        postSpy.mockClear();

        const choice = await resolveFunnel(FORM_ONLY, BOTH);

        expect(choice).toEqual({ slug: 'prenatal-onwards-program', reason: 'default' });
    });

    it('does not call the model at all', async () => {
        // The guard, not the prompt, is what enforces the rule. A model handed
        // a two-item list will pick one and attach a confident number to it.
        postSpy.mockClear();

        await resolveFunnel(FORM_ONLY, BOTH);

        expect(postSpy).not.toHaveBeenCalled();
    });

    it('holds for any pregnancy stage or location', async () => {
        for (const line of ['First Trimester (1-12 weeks)', 'Third Trimester', 'Mumbai', '20 weeks']) {
            postSpy.mockClear();
            const choice = await resolveFunnel(`Name: X\nPhone: 9074253011\nLocation: ${line}`, BOTH);
            expect(choice?.slug).toBe('prenatal-onwards-program');
            expect(postSpy).not.toHaveBeenCalled();
        }
    });

    it('but DOES consult the model once the email talks about the programme', async () => {
        // "prenatal" is shared by both titles so it identifies nothing on its
        // own — but it means the enquiry is about the course, which is when
        // disambiguation is worth a call.
        postSpy.mockClear();
        postSpy.mockRejectedValue(new Error('offline'));

        const choice = await resolveFunnel('Do you run prenatal sessions in the evening?', BOTH);

        expect(postSpy).toHaveBeenCalled();
        // ...and a failing model still lands on the English default.
        expect(choice).toEqual({ slug: 'prenatal-onwards-program', reason: 'default' });
    });
});

describe('the default cannot silently become the wrong language', () => {
    it('uses an English funnel when the configured slug is not published', async () => {
        postSpy.mockClear();
        const renamed = [{ slug: 'renamed-english', title: 'P101 Prenatal Onwards Care - English' }, MARATHI];

        const choice = await resolveFunnel('Name: X', renamed);

        // Without this, falling through to "first candidate" could route every
        // unidentified lead to Marathi indefinitely.
        expect(choice).toEqual({ slug: 'renamed-english', reason: 'default' });
    });

    it('prefers English even when Marathi is listed first', async () => {
        postSpy.mockClear();
        const marathiFirst = [MARATHI, { slug: 'other-english', title: 'P101 Prenatal Onwards Care - English' }];

        const choice = await resolveFunnel('Name: X', marathiFirst);

        expect(choice?.slug).toBe('other-english');
    });
});
