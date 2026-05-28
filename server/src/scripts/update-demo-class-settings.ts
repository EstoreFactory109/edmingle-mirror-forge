/**
 * Update the permanent Demo Class Zoom meeting to disable join_before_host.
 * This ensures students can only join after the admin starts the meeting.
 *
 * Usage:
 *   pnpm exec cross-env DOTENV_CONFIG_PATH=server/.env tsx server/src/scripts/update-demo-class-settings.ts
 */

import 'dotenv/config';
import { connect, disconnect } from 'mongoose';
import axios from 'axios';
import { env } from '@/config/configurations';
import ZoomService from '@/services/zoom/zoom.service';
import PermanentZoomMeeting from '@/models/Meeting/permanent_zoom_meeting.model';
import logger from '@/utils/logger';

async function updateDemoClassSettings(): Promise<void> {
    if (!env.mongoUri || !env.mongoDbName) {
        throw new Error('MONGODB_URI and DB_NAME must be set in server/.env');
    }

    await connect(`${env.mongoUri}/${env.mongoDbName}`);
    logger.info('Connected to MongoDB');

    const meeting = await PermanentZoomMeeting.findOne({ is_active: true, topic: 'Demo Class' });
    if (!meeting) {
        throw new Error('No active Demo Class meeting found in DB');
    }

    logger.info(`Found meeting: ${meeting.meeting_id}`);

    // Get Zoom access token
    const tokenResponse = await ZoomService.getAccessToken();
    if (!tokenResponse?.success || !tokenResponse.data?.access_token) {
        throw new Error('Failed to get Zoom access token');
    }

    // Update meeting settings on Zoom: enable waiting_room, disable join_before_host
    const response = await axios.patch(
        `${env.zoomBaseUri}/v2/meetings/${meeting.meeting_id}`,
        {
            settings: {
                join_before_host: false,
                waiting_room: true,
            },
        },
        {
            headers: {
                Authorization: `Bearer ${tokenResponse.data.access_token}`,
                "Content-Type": "application/json",
            },
        }
    );

    logger.info(`Zoom API response status: ${response.status} (204 = success)`);

    // Update our DB record
    meeting.settings.join_before_host = false;
    meeting.settings.waiting_room = true;
    await meeting.save();

    logger.info('Updated DB: join_before_host = false, waiting_room = true');
    logger.info('Done. Students will land in the waiting room until the host admits them.');
}

updateDemoClassSettings()
    .then(async () => {
        await disconnect();
        process.exit(0);
    })
    .catch(async (error) => {
        logger.error(`Failed: ${error}`);
        await disconnect().catch(() => undefined);
        process.exit(1);
    });
