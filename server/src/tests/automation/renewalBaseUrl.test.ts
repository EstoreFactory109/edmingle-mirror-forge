import { afterEach, describe, expect, test, vi } from 'vitest';

vi.mock('@/utils/logger', () => ({
    default: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import { resolveRenewalBaseUrl } from '@/services/BackgroundAutomation/enrollmentExpirationAutomation.service';

const originalEnv = { ...process.env };

afterEach(() => {
    process.env = { ...originalEnv };
});

describe('resolveRenewalBaseUrl', () => {
    test('does not allow localhost links in outbound renewal reminders', () => {
        process.env.CLIENT_BASE_URI = 'http://localhost:8080';
        delete process.env.FRONTEND_URL;
        delete process.env.CLIENT_URL;

        expect(resolveRenewalBaseUrl()).toBe('https://app.pregnancy101.in');
    });

    test('uses the configured production URL and removes trailing slashes', () => {
        process.env.CLIENT_BASE_URI = 'https://app.pregnancy101.in/';
        delete process.env.FRONTEND_URL;
        delete process.env.CLIENT_URL;

        expect(resolveRenewalBaseUrl()).toBe('https://app.pregnancy101.in');
    });

    test('falls back when the configured URL is invalid', () => {
        process.env.CLIENT_BASE_URI = 'not a url';
        delete process.env.FRONTEND_URL;
        delete process.env.CLIENT_URL;

        expect(resolveRenewalBaseUrl()).toBe('https://app.pregnancy101.in');
    });
});
