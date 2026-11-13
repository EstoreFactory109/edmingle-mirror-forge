/**
 * Diagnostic for the Google Meet integration. Never prints secrets and never touches
 * the database.
 *
 *   (no args)             report which Meet env vars are set, create ONE test space as the
 *                         host account and print its link
 *   --info <space>        read a space back from Google and print the config it applied
 *   --recording <space>   look up the finished recording for a space, e.g. spaces/abc123
 *
 * Usage (from edmingle-mirror-forge/):
 *   pnpm exec cross-env DOTENV_CONFIG_PATH=server/.env tsx server/src/scripts/check-meet.ts
 *   pnpm exec cross-env DOTENV_CONFIG_PATH=server/.env tsx server/src/scripts/check-meet.ts --recording spaces/abc123
 */

import 'dotenv/config';
import { env } from '@/config/configurations';
import GoogleMeetService, { MeetRecordingNotReadyError } from '@/services/meet/meet.service';

/* eslint-disable no-console */
const set = (v: unknown) => (v ? 'set' : 'MISSING');

async function main() {
  console.log('Config (values are never printed):');
  console.log('  GOOGLE_MEET_OAUTH_CLIENT_ID     ', set(env.googleMeetOauthClientId));
  console.log('  GOOGLE_MEET_OAUTH_CLIENT_SECRET ', set(env.googleMeetOauthClientSecret));
  console.log('  GOOGLE_MEET_OAUTH_REFRESH_TOKEN ', set(env.googleMeetOauthRefreshToken));
  console.log('  GOOGLE_MEET_HOST_EMAIL          ', env.googleMeetHostEmail || 'MISSING');
  console.log('  service-account fallback        ', set(env.googleMeetServiceAccountEmail && env.googleMeetServiceAccountKey));
  console.log('  access type                     ', env.googleMeetAccessType);
  console.log('  MEETING_PROVIDER                ', env.meetingProvider);

  if (!GoogleMeetService.isConfigured()) {
    console.error('\nMeet is not configured yet, so nothing was called.');
    process.exitCode = 1;
    return;
  }

  const info = process.argv.indexOf('--info');
  if (info !== -1) {
    const name = process.argv[info + 1];
    if (!name) throw new Error('Pass a space name: --info spaces/abc123');
    const space = await GoogleMeetService.getSpace(name);
    console.log('\nSpace as Google stores it:');
    console.log(JSON.stringify({ name: space.name, meetingUri: space.meetingUri, config: space.config }, null, 2));
    return;
  }

  const i = process.argv.indexOf('--recording');
  if (i !== -1) {
    const space = process.argv[i + 1];
    if (!space) throw new Error('Pass a space name: --recording spaces/abc123');
    try {
      const rec = await GoogleMeetService.getRecording(space);
      console.log('\nRecording found:', rec.url, rec.recordedAt || '');
    } catch (e) {
      if (e instanceof MeetRecordingNotReadyError) console.log('\nNo finished recording yet (normal for a few minutes after the meeting ends).');
      else throw e;
    }
    return;
  }

  const space = await GoogleMeetService.createSpace();
  console.log('\nCreated a test space as', GoogleMeetService.hostFor());
  console.log('  name:', space.spaceName);
  console.log('  link:', space.meetingUri);
}

main().catch((err) => {
  console.error('\nFailed:', err?.response?.status || '', err?.response?.data ? JSON.stringify(err.response.data) : err.message);
  process.exitCode = 1;
});
