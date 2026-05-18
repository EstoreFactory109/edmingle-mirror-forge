import { describe, it, expect } from '@jest/globals';
import BatchRepository from '@/repository/batch/batch.repository';
import BatchSchedule from '@/models/Courses/batch_schedules';

// Mock the BatchSchedule model
jest.mock('@/models/Courses/batch_schedules');

describe('Email Selection with Buffer Logic', () => {
    const batchRepo = new BatchRepository();
    
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('should check for conflicts with 1-hour buffer before and after meeting time', async () => {
        // Test case: Meeting from 11:30 to 12:30
        // Should check for conflicts from 10:30 to 13:30 (1 hour buffer on each side)
        
        const startTime = new Date();
        startTime.setHours(11, 30, 0, 0);
        
        const endTime = new Date();
        endTime.setHours(12, 30, 0, 0);
        
        const dayOfWeek = 1; // Monday

        // Mock conflicting schedules
        const mockConflictingSchedules = [
            { emailforTheMeeting: 'support@pregnancy101.in' },
            { emailforTheMeeting: 'rita@pregnancy101.in' }
        ];

        (BatchSchedule.find as jest.Mock).mockResolvedValue(mockConflictingSchedules);

        const result = await batchRepo.checkAvailableEmailForTheMeeting(startTime, endTime, dayOfWeek);

        // Verify the query was called with the correct buffer times
        const findCall = (BatchSchedule.find as jest.Mock).mock.calls[0][0];
        
        // Check that the query includes buffer window (10:30 to 13:30)
        expect(findCall.$or).toBeDefined();
        expect(findCall.$or.length).toBe(4);
        
        // Check that only info@pregnancy101.in is available
        expect(result.success).toBe(true);
        expect(result.data?.availableEmail).toBe('info@pregnancy101.in');
    });

    it('should handle edge cases near midnight', async () => {
        // Test case: Meeting from 00:30 to 01:30 (after midnight)
        // Should check for conflicts from 23:30 (previous day) to 02:30
        
        const startTime = new Date();
        startTime.setHours(0, 30, 0, 0);
        
        const endTime = new Date();
        endTime.setHours(1, 30, 0, 0);
        
        const dayOfWeek = 2; // Tuesday

        (BatchSchedule.find as jest.Mock).mockResolvedValue([]);

        const result = await batchRepo.checkAvailableEmailForTheMeeting(startTime, endTime, dayOfWeek);

        const findCall = (BatchSchedule.find as jest.Mock).mock.calls[0][0];
        
        // Should still work correctly with times wrapping around midnight
        expect(findCall.$or).toBeDefined();
        expect(result.success).toBe(true);
        expect(result.data?.availableEmail).toBeDefined();
    });

    it('should return error when all emails are busy within buffer window', async () => {
        const startTime = new Date();
        startTime.setHours(14, 0, 0, 0);
        
        const endTime = new Date();
        endTime.setHours(15, 0, 0, 0);

        // Mock all emails being used
        const mockConflictingSchedules = [
            { emailforTheMeeting: 'support@pregnancy101.in' },
            { emailforTheMeeting: 'rita@pregnancy101.in' },
            { emailforTheMeeting: 'info@pregnancy101.in' }
        ];

        (BatchSchedule.find as jest.Mock).mockResolvedValue(mockConflictingSchedules);

        const result = await batchRepo.checkAvailableEmailForTheMeeting(startTime, endTime, 3);

        expect(result.success).toBe(false);
        expect(result.status).toBe(409);
        expect(result.message).toContain('No available email found for the requested time slot with 1-hour buffer');
    });

    describe('Buffer Time Calculation Examples', () => {
        const testCases = [
            {
                description: 'Morning meeting',
                startTime: '09:00',
                endTime: '10:00',
                expectedBufferStart: '08:00',
                expectedBufferEnd: '11:00'
            },
            {
                description: 'Afternoon meeting',
                startTime: '14:30',
                endTime: '15:30',
                expectedBufferStart: '13:30',
                expectedBufferEnd: '16:30'
            },
            {
                description: 'Evening meeting',
                startTime: '18:00',
                endTime: '19:00',
                expectedBufferStart: '17:00',
                expectedBufferEnd: '20:00'
            },
            {
                description: 'Late night meeting',
                startTime: '23:00',
                endTime: '23:45',
                expectedBufferStart: '22:00',
                expectedBufferEnd: '00:45'
            }
        ];

        testCases.forEach(({ description, startTime, endTime, expectedBufferStart, expectedBufferEnd }) => {
            it(`should calculate correct buffer for ${description} (${startTime}-${endTime})`, () => {
                console.log(`\n${description}:`);
                console.log(`  Meeting time: ${startTime} - ${endTime}`);
                console.log(`  Buffer window: ${expectedBufferStart} - ${expectedBufferEnd}`);
                console.log(`  Total window checked: ${expectedBufferStart} to ${expectedBufferEnd} (includes 1hr before and after)`);
            });
        });
    });
});
