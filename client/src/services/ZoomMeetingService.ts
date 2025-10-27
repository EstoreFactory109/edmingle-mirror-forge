
import { ZoomApiService, ZoomMeetingDetails, ZoomMeeting } from './zoom/ZoomApiService';
import { ZoomMeetingManager } from './zoom/ZoomMeetingManager';
import { ZoomMeetingQuery } from './zoom/ZoomMeetingQuery';
import { ZoomRecordingService } from './zoom/ZoomRecordingService';

// Re-export types for backward compatibility
export type { ZoomMeetingDetails, ZoomMeeting };

// Updated interface to match what's being used in other components
interface CreateRecurringMeetingParams {
  batchId: string;
  courseId?: string;
  title: string;
  startDate: string;
  schedule: {
    days: number[];
    endDate: string;
  };
  duration: number;
  setupZoom?: boolean;
}

export class ZoomMeetingService {
  // Meeting creation methods
  static async createRecurringMeeting(params: CreateRecurringMeetingParams) {
    return ZoomMeetingManager.createRecurringMeeting(params);
  }

  static async createRecurringMeetings(
    batchId: string,
    topic: string,
    schedule: { days: number[]; endDate: string },
    startTime: string,
    duration: number
  ): Promise<boolean> {
    return ZoomMeetingManager.createRecurringMeetings(batchId, topic, schedule, startTime, duration);
  }

  // Meeting query methods
  static async getBatchMeetings(batchId: string): Promise<ZoomMeetingDetails[]> {
    return ZoomMeetingQuery.getBatchMeetings(batchId);
  }

  static async getMeetingsByBatchId(batchId: string): Promise<ZoomMeetingDetails[]> {
    return ZoomMeetingQuery.getMeetingsByBatchId(batchId);
  }

  static async getMeetingsByCourseId(courseId: string): Promise<ZoomMeetingDetails[]> {
    return ZoomMeetingQuery.getMeetingsByCourseId(courseId);
  }

  static async deleteMeeting(meetingId: string): Promise<boolean> {
    return ZoomMeetingQuery.deleteMeeting(meetingId);
  }

  // API utility methods
  static async testZoomConnection(): Promise<{ success: boolean, message: string }> {
    return ZoomApiService.testZoomConnection();
  }

  static parseScheduleString(scheduleStr: string): { days: number[]; times?: { start: string; end: string } } {
    return ZoomApiService.parseScheduleString(scheduleStr);
  }

  static formatZoomDate(date: Date | string): string {
    return ZoomApiService.formatZoomDate(date);
  }

  // Recording methods
  static async getRecordings(params?: { 
    meetingId?: string; 
    from?: string; 
    to?: string; 
  }): Promise<{ success: boolean; recordings?: any; error?: string }> {
    return ZoomRecordingService.getRecordings(params);
  }

  static async getMeetingRecordings(meetingId: string): Promise<{ success: boolean; recordings?: any; error?: string }> {
    return ZoomRecordingService.getMeetingRecordings(meetingId);
  }

  static async syncAllRecordings(): Promise<{ success: boolean; syncedCount?: number; error?: string }> {
    return ZoomRecordingService.syncAllRecordings();
  }

  static async getStoredRecordings(filters?: {
    courseId?: string;
    batchId?: string;
    batchIds?: string[];
    limit?: number;
    offset?: number;
  }): Promise<any[]> {
    return ZoomRecordingService.getStoredRecordings(filters);
  }
}
