import { describe, test, expect, beforeEach, vi } from 'vitest';

/**
 * GoogleMeetService: space creation (with the auto-recording fallback) and
 * recording lookup. HTTP and Google auth are mocked — no network.
 */

const jwtCtor = vi.hoisted(() => vi.fn());
const oauthCtor = vi.hoisted(() => vi.fn());
const oauthCreds = vi.hoisted(() => vi.fn());
vi.mock('google-auth-library', () => ({
    JWT: class {
        constructor(opts: any) { jwtCtor(opts); }
        async getAccessToken() { return { token: 'tok' }; }
    },
    OAuth2Client: class {
        constructor(id: string, secret: string) { oauthCtor(id, secret); }
        setCredentials(c: any) { oauthCreds(c); }
        async getAccessToken() { return { token: 'oauth-tok' }; }
    },
}));

const http = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn() }));
vi.mock('axios', () => ({ default: http }));

vi.mock('@/utils/logger', () => ({
    default: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const envMock = vi.hoisted(() => ({
    googleMeetServiceAccountEmail: 'sa@proj.iam.gserviceaccount.com' as string | undefined,
    googleMeetServiceAccountKey: 'line1\\nline2' as string | undefined,
    googleMeetAccessType: 'OPEN',
    googleMeetHostEmail: undefined as string | undefined,
    googleMeetOauthClientId: undefined as string | undefined,
    googleMeetOauthClientSecret: undefined as string | undefined,
    googleMeetOauthRefreshToken: undefined as string | undefined,
}));
vi.mock('@/config/configurations', () => ({ env: envMock }));

import { GoogleMeetService, MeetRecordingNotReadyError } from '@/services/meet/meet.service';

const SPACE = { name: 'spaces/abc', meetingUri: 'https://meet.google.com/abc-mnop-xyz', meetingCode: 'abc-mnop-xyz' };

describe('GoogleMeetService.createSpace', () => {
    let svc: GoogleMeetService;
    beforeEach(() => {
        vi.clearAllMocks();
        envMock.googleMeetAccessType = 'OPEN';
        envMock.googleMeetServiceAccountEmail = 'sa@proj.iam.gserviceaccount.com';
        envMock.googleMeetServiceAccountKey = 'line1\\nline2';
        envMock.googleMeetHostEmail = undefined;
        envMock.googleMeetOauthClientId = envMock.googleMeetOauthClientSecret = envMock.googleMeetOauthRefreshToken = undefined;
        svc = new GoogleMeetService();
    });

    test('creates a space as the host with auto-recording requested', async () => {
        http.post.mockResolvedValueOnce({ data: SPACE });

        const space = await svc.createSpace('support@pregnancy101.in');

        expect(space).toEqual({ spaceName: 'spaces/abc', meetingUri: SPACE.meetingUri, meetingCode: 'abc-mnop-xyz' });
        const [url, body, opts] = http.post.mock.calls[0];
        expect(url).toBe('https://meet.googleapis.com/v2/spaces');
        expect(body.config.accessType).toBe('OPEN');
        expect(body.config.artifactConfig.recordingConfig.autoRecordingGeneration).toBe('ON');
        expect(opts.headers.Authorization).toBe('Bearer tok');
        // The host account is impersonated, and the PEM's escaped newlines are expanded.
        expect(jwtCtor).toHaveBeenCalledWith(expect.objectContaining({ subject: 'support@pregnancy101.in', key: 'line1\nline2' }));
    });

    test('reuses one auth client per host', async () => {
        http.post.mockResolvedValue({ data: SPACE });
        await svc.createSpace('support@pregnancy101.in');
        await svc.createSpace('support@pregnancy101.in');
        await svc.createSpace('rita@pregnancy101.in');
        expect(jwtCtor).toHaveBeenCalledTimes(2);
    });

    test('unknown access type falls back to OPEN, TRUSTED is honoured', async () => {
        http.post.mockResolvedValue({ data: SPACE });
        envMock.googleMeetAccessType = 'WHATEVER';
        await svc.createSpace('a@x.in');
        expect(http.post.mock.calls[0][1].config.accessType).toBe('OPEN');
        envMock.googleMeetAccessType = 'TRUSTED';
        await svc.createSpace('b@x.in');
        expect(http.post.mock.calls[1][1].config.accessType).toBe('TRUSTED');
    });

    test('retries without auto-recording when that config is rejected', async () => {
        http.post
            .mockRejectedValueOnce({ response: { status: 400, data: { error: { message: 'Unknown field artifactConfig' } } } })
            .mockResolvedValueOnce({ data: SPACE });

        const space = await svc.createSpace('support@pregnancy101.in');

        expect(space.spaceName).toBe('spaces/abc');
        expect(http.post).toHaveBeenCalledTimes(2);
        expect(http.post.mock.calls[1][1].config.artifactConfig).toBeUndefined();
    });

    test('retries without auto-recording when the account is not allowed to use it (403 FEATURE_UNAVAILABLE_TO_USER)', async () => {
        http.post
            .mockRejectedValueOnce({ response: { status: 403, data: { error: { status: 'PERMISSION_DENIED', details: [{ reason: 'FEATURE_UNAVAILABLE_TO_USER' }], message: 'updateAutoRecordingGeneration is not available to the user.' } } } })
            .mockResolvedValueOnce({ data: SPACE });

        const space = await svc.createSpace('support@pregnancy101.in');

        expect(space.meetingUri).toBe(SPACE.meetingUri);
        expect(http.post).toHaveBeenCalledTimes(2);
        expect(http.post.mock.calls[1][1].config.artifactConfig).toBeUndefined();
    });

    test('other API errors are not swallowed', async () => {
        http.post.mockRejectedValueOnce({ response: { status: 403, data: { error: 'delegation not authorized' } } });
        await expect(svc.createSpace('support@pregnancy101.in')).rejects.toBeTruthy();
        expect(http.post).toHaveBeenCalledTimes(1);
    });

    test('a 400 unrelated to recording is not retried', async () => {
        http.post.mockRejectedValueOnce({ response: { status: 400, data: { error: 'bad accessType' } } });
        await expect(svc.createSpace('support@pregnancy101.in')).rejects.toBeTruthy();
        expect(http.post).toHaveBeenCalledTimes(1);
    });

    test('throws when Google returns no meeting URI', async () => {
        http.post.mockResolvedValueOnce({ data: { name: 'spaces/abc' } });
        await expect(svc.createSpace('support@pregnancy101.in')).rejects.toThrow(/meetingUri/);
    });

    test('isConfigured is false without credentials, and createSpace refuses', async () => {
        const saved = envMock.googleMeetServiceAccountKey;
        (envMock as any).googleMeetServiceAccountKey = undefined;
        expect(svc.isConfigured()).toBe(false);
        await expect(svc.createSpace('support@pregnancy101.in')).rejects.toThrow(/not configured/);
        envMock.googleMeetServiceAccountKey = saved;
    });
});

describe('GoogleMeetService with the OAuth refresh-token mode (single Workspace host)', () => {
    let svc: GoogleMeetService;
    beforeEach(() => {
        vi.clearAllMocks();
        envMock.googleMeetServiceAccountEmail = undefined;
        envMock.googleMeetServiceAccountKey = undefined;
        envMock.googleMeetOauthClientId = 'cid';
        envMock.googleMeetOauthClientSecret = 'csecret';
        envMock.googleMeetOauthRefreshToken = 'rtoken';
        envMock.googleMeetHostEmail = 'support@estorefactory.com';
        svc = new GoogleMeetService();
    });

    test('is configured by the OAuth vars alone and authenticates with the refresh token', async () => {
        expect(svc.isConfigured()).toBe(true);
        http.post.mockResolvedValueOnce({ data: SPACE });

        await svc.createSpace('rita@pregnancy101.in');

        expect(oauthCtor).toHaveBeenCalledWith('cid', 'csecret');
        expect(oauthCreds).toHaveBeenCalledWith({ refresh_token: 'rtoken' });
        expect(jwtCtor).not.toHaveBeenCalled();
        expect(http.post.mock.calls[0][2].headers.Authorization).toBe('Bearer oauth-tok');
    });

    test('the configured host replaces the per-class pregnancy101.in email', () => {
        expect(svc.hostFor('rita@pregnancy101.in')).toBe('support@estorefactory.com');
        expect(svc.hostFor(undefined)).toBe('support@estorefactory.com');
    });

    test('one auth client is shared across different requested hosts', async () => {
        http.post.mockResolvedValue({ data: SPACE });
        await svc.createSpace('a@pregnancy101.in');
        await svc.createSpace('b@pregnancy101.in');
        expect(oauthCtor).toHaveBeenCalledTimes(1);
    });

    test('without a configured host the requested one is used, and with neither it errors', () => {
        envMock.googleMeetHostEmail = undefined;
        expect(svc.hostFor('x@y.in')).toBe('x@y.in');
        expect(() => svc.hostFor(undefined)).toThrow(/GOOGLE_MEET_HOST_EMAIL/);
    });

    test('recording lookups use the same host', async () => {
        http.get
            .mockResolvedValueOnce({ data: { conferenceRecords: [{ name: 'conferenceRecords/c1' }] } })
            .mockResolvedValueOnce({ data: { recordings: [{ state: 'FILE_GENERATED', driveDestination: { file: 'F', exportUri: 'https://drive.google.com/file/d/F/view' } }] } });
        http.post.mockResolvedValueOnce({ data: {} });
        const rec = await svc.getRecording('spaces/abc', 'rita@pregnancy101.in');
        expect(rec.url).toBe('https://drive.google.com/file/d/F/view');
        expect(http.get.mock.calls[0][1].headers.Authorization).toBe('Bearer oauth-tok');
    });
});

describe('GoogleMeetService.getRecording', () => {
    let svc: GoogleMeetService;
    beforeEach(() => {
        vi.clearAllMocks();
        envMock.googleMeetServiceAccountEmail = 'sa@proj.iam.gserviceaccount.com';
        envMock.googleMeetServiceAccountKey = 'line1\\nline2';
        envMock.googleMeetHostEmail = undefined;
        envMock.googleMeetOauthClientId = envMock.googleMeetOauthClientSecret = envMock.googleMeetOauthRefreshToken = undefined;
        svc = new GoogleMeetService();
    });

    test('returns the Drive link of the newest finished recording and makes it link-viewable', async () => {
        http.get
            .mockResolvedValueOnce({ data: { conferenceRecords: [
                { name: 'conferenceRecords/old', startTime: '2026-11-13T04:00:00Z' },
                { name: 'conferenceRecords/new', startTime: '2026-11-14T04:30:00Z' },
            ] } })
            .mockResolvedValueOnce({ data: { recordings: [
                { state: 'STARTED' },
                { state: 'FILE_GENERATED', endTime: '2026-11-14T05:30:00Z', driveDestination: { file: 'files/FILE1', exportUri: 'https://drive.google.com/file/d/FILE1/view' } },
            ] } });
        http.post.mockResolvedValueOnce({ data: {} });

        const rec = await svc.getRecording('spaces/abc', 'support@pregnancy101.in');

        expect(rec.url).toBe('https://drive.google.com/file/d/FILE1/view');
        expect(rec.recordedAt).toBe('2026-11-14T05:30:00Z');
        // Newest conference was queried first.
        expect(http.get.mock.calls[1][0]).toContain('conferenceRecords/new/recordings');
        // Filtered to this space.
        expect(http.get.mock.calls[0][1].params.filter).toBe('space.name = "spaces/abc"');
        const [permUrl, permBody] = http.post.mock.calls[0];
        expect(permUrl).toBe('https://www.googleapis.com/drive/v3/files/FILE1/permissions');
        expect(permBody).toMatchObject({ role: 'reader', type: 'anyone' });
    });

    test('not ready when the space has no conference records', async () => {
        http.get.mockResolvedValueOnce({ data: {} });
        await expect(svc.getRecording('spaces/abc', 'a@x.in')).rejects.toBeInstanceOf(MeetRecordingNotReadyError);
    });

    test('not ready while the recording file is still being generated', async () => {
        http.get
            .mockResolvedValueOnce({ data: { conferenceRecords: [{ name: 'conferenceRecords/c1', startTime: '2026-11-14T04:30:00Z' }] } })
            .mockResolvedValueOnce({ data: { recordings: [{ state: 'ENDED' }] } });
        await expect(svc.getRecording('spaces/abc', 'a@x.in')).rejects.toBeInstanceOf(MeetRecordingNotReadyError);
        expect(http.post).not.toHaveBeenCalled();
    });

    test('falls through to an older conference when the newest has no finished recording', async () => {
        http.get
            .mockResolvedValueOnce({ data: { conferenceRecords: [
                { name: 'conferenceRecords/a', startTime: '2026-11-14T04:00:00Z' },
                { name: 'conferenceRecords/b', startTime: '2026-11-14T09:00:00Z' },
            ] } })
            .mockResolvedValueOnce({ data: { recordings: [] } }) // b: nothing
            .mockResolvedValueOnce({ data: { recordings: [{ state: 'FILE_GENERATED', driveDestination: { file: 'FILE2' } }] } }); // a
        http.post.mockResolvedValueOnce({ data: {} });

        const rec = await svc.getRecording('spaces/abc', 'a@x.in');
        expect(rec.url).toBe('https://drive.google.com/file/d/FILE2/view'); // built when exportUri is absent
    });

    test('a failed link-share does not lose the recording', async () => {
        http.get
            .mockResolvedValueOnce({ data: { conferenceRecords: [{ name: 'conferenceRecords/c1' }] } })
            .mockResolvedValueOnce({ data: { recordings: [{ state: 'FILE_GENERATED', driveDestination: { file: 'FILE3', exportUri: 'https://drive.google.com/file/d/FILE3/view' } }] } });
        http.post.mockRejectedValueOnce({ response: { status: 403, data: { error: 'sharing disabled by policy' } } });

        const rec = await svc.getRecording('spaces/abc', 'a@x.in');
        expect(rec.url).toBe('https://drive.google.com/file/d/FILE3/view');
    });
});
