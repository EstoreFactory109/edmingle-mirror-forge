import { describe, test, expect, beforeEach, vi } from 'vitest';

/**
 * MeetingProvider: creation follows MEETING_PROVIDER, recording fetch follows the
 * meeting id (so Zoom meetings created before the switch still get their recording).
 */

const envMock = vi.hoisted(() => ({ meetingProvider: 'zoom' as string }));
vi.mock('@/config/configurations', () => ({ env: envMock }));
vi.mock('@/utils/logger', () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

const zoom = vi.hoisted(() => ({
    getAccessToken: vi.fn(),
    createZoomMeeting: vi.fn(),
    createZoomMeetingForExtraClass: vi.fn(),
    getZoomMeetingRecordingLink: vi.fn(),
    getZoomMeetingRecordingLinkForExtraClass: vi.fn(),
}));
vi.mock('@/services/zoom/zoom.service', () => ({ default: zoom }));

const meet = vi.hoisted(() => {
    class MeetRecordingNotReadyError extends Error {}
    return { createSpace: vi.fn(), getRecording: vi.fn(), hostFor: vi.fn((h?: string) => h || ''), MeetRecordingNotReadyError };
});
vi.mock('@/services/meet/meet.service', () => ({
    default: { createSpace: meet.createSpace, getRecording: meet.getRecording, hostFor: meet.hostFor },
    MeetRecordingNotReadyError: meet.MeetRecordingNotReadyError,
}));

const zoomRepo = vi.hoisted(() => ({ createZoomMeeting: vi.fn(), addMeetingRecordingUrl: vi.fn() }));
vi.mock('@/repository/zoom/zoom.repository', () => ({ default: zoomRepo }));

const extraRepo = vi.hoisted(() => ({ updateZoomMeetingDetails: vi.fn(), addMeetingRecordingUrl: vi.fn() }));
vi.mock('@/repository/extraClass/extraClass.repository', () => ({ default: extraRepo }));

const meetingModel = vi.hoisted(() => ({ findOne: vi.fn() }));
vi.mock('@/models/Meeting/meeting.model', () => ({ default: meetingModel }));

import MeetingProvider from '@/services/meeting/meeting.provider';

const SPACE = { spaceName: 'spaces/abc', meetingUri: 'https://meet.google.com/abc-mnop-xyz' };
const ok = (data: any = null) => ({ success: true, status: 200, message: 'ok', data });

beforeEach(() => {
    vi.clearAllMocks();
    envMock.meetingProvider = 'zoom';
    zoom.getAccessToken.mockResolvedValue(ok({ access_token: 'zoom-token' }));
    meetingModel.findOne.mockReturnValue({ select: () => ({ lean: async () => ({ host_email: 'rita@pregnancy101.in' }) }) });
});

describe('createBatchMeeting', () => {
    const args = { startIso: '2026-11-14T04:30:00.000Z', durationMin: 60, title: 'Batch - Sat', batchId: 'b1' as any, courseId: 'c1' as any, hostEmail: 'support@pregnancy101.in' };

    test('zoom provider: unchanged Zoom path', async () => {
        zoom.createZoomMeeting.mockResolvedValueOnce(ok());
        await MeetingProvider.createBatchMeeting(args);
        expect(zoom.createZoomMeeting).toHaveBeenCalledWith('zoom-token', args.startIso, 60, 'Batch - Sat', 'b1', 'c1', 'support@pregnancy101.in');
        expect(meet.createSpace).not.toHaveBeenCalled();
    });

    test('meet provider: creates a space and stores the same URL as join and start', async () => {
        envMock.meetingProvider = 'meet';
        meet.createSpace.mockResolvedValueOnce(SPACE);
        zoomRepo.createZoomMeeting.mockResolvedValueOnce(ok());

        const res = await MeetingProvider.createBatchMeeting(args);

        expect(res.success).toBe(true);
        expect(zoom.getAccessToken).not.toHaveBeenCalled();
        expect(meet.createSpace).toHaveBeenCalledWith('support@pregnancy101.in');
        const [batchId, data] = zoomRepo.createZoomMeeting.mock.calls[0];
        expect(batchId).toBe('b1');
        expect(data).toMatchObject({
            meeting_id: 'spaces/abc',
            host_email: 'support@pregnancy101.in',
            meeting_url: SPACE.meetingUri,
            meeting_start_url: SPACE.meetingUri,
        });
        expect(data.meeting_password).toBeUndefined();
    });

    test('meet provider: an API failure becomes a failed response, not an exception', async () => {
        envMock.meetingProvider = 'meet';
        meet.createSpace.mockRejectedValueOnce(new Error('boom'));
        const res = await MeetingProvider.createBatchMeeting(args);
        expect(res.success).toBe(false);
        expect(zoomRepo.createZoomMeeting).not.toHaveBeenCalled();
    });

    test('an unknown provider value behaves as zoom', async () => {
        envMock.meetingProvider = 'teams';
        zoom.createZoomMeeting.mockResolvedValueOnce(ok());
        await MeetingProvider.createBatchMeeting(args);
        expect(zoom.createZoomMeeting).toHaveBeenCalled();
    });
});

describe('createExtraClassMeeting', () => {
    const args = { startIso: '2026-11-14T04:30:00.000Z', durationMin: 60, title: 'Extra', extraClassId: 'e1' as any, hostEmail: 'support@pregnancy101.in' };

    test('meet provider: saves the space on the extra class and returns the legacy shape', async () => {
        envMock.meetingProvider = 'meet';
        meet.createSpace.mockResolvedValueOnce(SPACE);
        extraRepo.updateZoomMeetingDetails.mockResolvedValueOnce(ok());

        const res: any = await MeetingProvider.createExtraClassMeeting(args);

        expect(extraRepo.updateZoomMeetingDetails).toHaveBeenCalledWith('e1', {
            zoom_meeting_id: 'spaces/abc',
            zoom_join_url: SPACE.meetingUri,
            zoom_start_url: SPACE.meetingUri,
        });
        expect(res.data).toEqual({ meeting_id: 'spaces/abc', password: '', join_url: SPACE.meetingUri, start_url: SPACE.meetingUri });
    });

    test('meet provider: fails cleanly when the extra class cannot be updated', async () => {
        envMock.meetingProvider = 'meet';
        meet.createSpace.mockResolvedValueOnce(SPACE);
        extraRepo.updateZoomMeetingDetails.mockResolvedValueOnce({ success: false, status: 404, message: 'nf', data: null });
        const res = await MeetingProvider.createExtraClassMeeting(args);
        expect(res.success).toBe(false);
    });

    test('zoom provider: unchanged Zoom path', async () => {
        zoom.createZoomMeetingForExtraClass.mockResolvedValueOnce(ok());
        await MeetingProvider.createExtraClassMeeting(args);
        expect(zoom.createZoomMeetingForExtraClass).toHaveBeenCalledWith('zoom-token', args.startIso, 60, 'Extra', 'e1', 'support@pregnancy101.in');
    });
});

describe('recording fetch dispatches on the meeting id, not the env', () => {
    test('numeric (Zoom) id still uses Zoom even after switching to meet', async () => {
        envMock.meetingProvider = 'meet';
        zoom.getZoomMeetingRecordingLink.mockResolvedValueOnce(ok());

        await MeetingProvider.fetchBatchRecording({ _id: 'b1', zoom_meeting_id: '86103283010' });

        expect(zoom.getZoomMeetingRecordingLink).toHaveBeenCalledWith('86103283010', 'zoom-token', 'b1');
        expect(meet.getRecording).not.toHaveBeenCalled();
    });

    test('spaces/ id uses Meet even if the env was rolled back to zoom', async () => {
        envMock.meetingProvider = 'zoom';
        meet.getRecording.mockResolvedValueOnce({ url: 'https://drive.google.com/file/d/F/view' });
        zoomRepo.addMeetingRecordingUrl.mockResolvedValueOnce(ok());

        const res = await MeetingProvider.fetchBatchRecording({ _id: 'b1', zoom_meeting_id: 'spaces/abc' });

        expect(res.success).toBe(true);
        expect(zoom.getAccessToken).not.toHaveBeenCalled();
        // Owner is looked up from the ZoomMeeting row, and no password is stored.
        expect(meet.getRecording).toHaveBeenCalledWith('spaces/abc', 'rita@pregnancy101.in'); // the service swaps in GOOGLE_MEET_HOST_EMAIL when set
        expect(zoomRepo.addMeetingRecordingUrl).toHaveBeenCalledWith('b1', 'https://drive.google.com/file/d/F/view');
    });

    test('batch Meet recording with no host anywhere fails with 400', async () => {
        meetingModel.findOne.mockReturnValue({ select: () => ({ lean: async () => null }) });
        meet.getRecording.mockRejectedValueOnce(new Error('No Meet host account: set GOOGLE_MEET_HOST_EMAIL'));
        const res = await MeetingProvider.fetchBatchRecording({ _id: 'b1', zoom_meeting_id: 'spaces/abc' });
        expect(res.success).toBe(false);
        expect(res.status).toBe(400);
    });

    test('batch Meet recording is still fetched when no ZoomMeeting row exists (host comes from config)', async () => {
        meetingModel.findOne.mockReturnValue({ select: () => ({ lean: async () => null }) });
        meet.getRecording.mockResolvedValueOnce({ url: 'https://drive.google.com/file/d/H/view' });
        zoomRepo.addMeetingRecordingUrl.mockResolvedValueOnce(ok());
        const res = await MeetingProvider.fetchBatchRecording({ _id: 'b1', zoom_meeting_id: 'spaces/abc' });
        expect(res.success).toBe(true);
        expect(meet.getRecording).toHaveBeenCalledWith('spaces/abc', undefined);
    });

    test('recording not ready maps to 404, which the cron treats as normal', async () => {
        meet.getRecording.mockRejectedValueOnce(new meet.MeetRecordingNotReadyError('not yet'));
        const res = await MeetingProvider.fetchBatchRecording({ _id: 'b1', zoom_meeting_id: 'spaces/abc' });
        expect(res.success).toBe(false);
        expect(res.status).toBe(404);
        expect(zoomRepo.addMeetingRecordingUrl).not.toHaveBeenCalled();
    });

    test('API permission errors keep their status', async () => {
        meet.getRecording.mockRejectedValueOnce({ response: { status: 403, data: { error: 'no' } }, message: 'forbidden' });
        const res = await MeetingProvider.fetchBatchRecording({ _id: 'b1', zoom_meeting_id: 'spaces/abc' });
        expect(res.status).toBe(403);
    });

    test('extra class: Meet recording uses emailForTheMeeting and the extra class repository', async () => {
        meet.getRecording.mockResolvedValueOnce({ url: 'https://drive.google.com/file/d/G/view' });
        extraRepo.addMeetingRecordingUrl.mockResolvedValueOnce(ok());

        const res = await MeetingProvider.fetchExtraClassRecording({ _id: 'e1', zoom_meeting_id: 'spaces/xyz', emailForTheMeeting: 'info@pregnancy101.in' });

        expect(res.success).toBe(true);
        expect(meet.getRecording).toHaveBeenCalledWith('spaces/xyz', 'info@pregnancy101.in');
        expect(extraRepo.addMeetingRecordingUrl).toHaveBeenCalledWith('e1', 'https://drive.google.com/file/d/G/view');
    });

    test('extra class: Meet recording without emailForTheMeeting still works (host comes from config)', async () => {
        meet.getRecording.mockResolvedValueOnce({ url: 'https://drive.google.com/file/d/I/view' });
        extraRepo.addMeetingRecordingUrl.mockResolvedValueOnce(ok());
        const res = await MeetingProvider.fetchExtraClassRecording({ _id: 'e1', zoom_meeting_id: 'spaces/xyz' });
        expect(res.success).toBe(true);
        expect(meet.getRecording).toHaveBeenCalledWith('spaces/xyz', undefined);
    });

    test('extra class: numeric id uses the Zoom path', async () => {
        zoom.getZoomMeetingRecordingLinkForExtraClass.mockResolvedValueOnce(ok());
        await MeetingProvider.fetchExtraClassRecording({ _id: 'e1', zoom_meeting_id: '123' });
        expect(zoom.getZoomMeetingRecordingLinkForExtraClass).toHaveBeenCalledWith('123', 'zoom-token', 'e1');
    });
});
