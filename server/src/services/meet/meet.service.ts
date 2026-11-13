import { JWT, OAuth2Client } from "google-auth-library";
import axios from "axios";
import { env } from "@/config/configurations";
import logger from "@/utils/logger";

/**
 * Google Meet client (Meet REST API v2 + Drive for recording access).
 *
 * Raw HTTP on top of google-auth-library, matching the Gmail client's choice not
 * to pull in the full `googleapis` SDK.
 *
 * Two auth modes (OAuth wins when its refresh token is configured):
 *  - OAuth refresh token: ONE Workspace account (GOOGLE_MEET_HOST_EMAIL) approved
 *    access once; every space is owned by it and recordings land in its Drive.
 *  - Service account with domain-wide delegation: each call impersonates a
 *    Workspace user. A Workspace super-admin must authorize the service account's
 *    client id for the scopes below, and the impersonated user must be IN that
 *    Workspace domain.
 */

const MEET_API = "https://meet.googleapis.com/v2";
const DRIVE_API = "https://www.googleapis.com/drive/v3";

export const MEET_SCOPES = [
    "https://www.googleapis.com/auth/meetings.space.created",
    "https://www.googleapis.com/auth/meetings.space.readonly",
    // Needed only to make the recording file viewable by students (anyone-with-link).
    "https://www.googleapis.com/auth/drive",
];

export interface MeetSpace {
    /** Resource name, e.g. "spaces/abc123" — stored in `zoom_meeting_id`. */
    spaceName: string;
    /** Join link, e.g. "https://meet.google.com/abc-mnop-xyz". */
    meetingUri: string;
    meetingCode?: string;
}

export interface MeetRecording {
    url: string;
    recordedAt?: string;
}

/** Thrown when the recording is simply not ready yet — expected, retried by the cron. */
export class MeetRecordingNotReadyError extends Error {
    constructor(spaceName: string) {
        super(`No finished recording for ${spaceName} yet`);
        this.name = "MeetRecordingNotReadyError";
    }
}

export class GoogleMeetService {
    // Auth clients, keyed by effective host. In OAuth mode there is exactly one.
    // google-auth-library caches the access token and refreshes it before expiry.
    private clients = new Map<string, JWT | OAuth2Client>();

    private usesOAuth(): boolean {
        return !!(env.googleMeetOauthClientId && env.googleMeetOauthClientSecret && env.googleMeetOauthRefreshToken);
    }

    isConfigured(): boolean {
        if (this.usesOAuth()) return true;
        return !!(env.googleMeetServiceAccountEmail && env.googleMeetServiceAccountKey);
    }

    /**
     * Which account owns spaces and recordings. GOOGLE_MEET_HOST_EMAIL wins over the
     * per-class email, which for this system is a pregnancy101.in address that is
     * not a Workspace user and so cannot own a Meet space.
     */
    hostFor(requested?: string | null): string {
        const host = env.googleMeetHostEmail || requested;
        if (!host) throw new Error("No Meet host account: set GOOGLE_MEET_HOST_EMAIL");
        return host;
    }

    private clientFor(hostEmail: string): JWT | OAuth2Client {
        let client = this.clients.get(hostEmail);
        if (!client) {
            if (!this.isConfigured()) {
                throw new Error("Google Meet is not configured (set the GOOGLE_MEET_OAUTH_* vars, or GOOGLE_MEET_SERVICE_ACCOUNT_EMAIL / _KEY)");
            }
            if (this.usesOAuth()) {
                const oauth = new OAuth2Client(env.googleMeetOauthClientId, env.googleMeetOauthClientSecret);
                oauth.setCredentials({ refresh_token: env.googleMeetOauthRefreshToken });
                client = oauth;
            } else {
                client = new JWT({
                    email: env.googleMeetServiceAccountEmail,
                    key: String(env.googleMeetServiceAccountKey).replace(/\\n/g, "\n"),
                    scopes: MEET_SCOPES,
                    subject: hostEmail,
                });
            }
            this.clients.set(hostEmail, client);
        }
        return client;
    }

    private async authHeaders(hostEmail: string) {
        const { token } = await this.clientFor(hostEmail).getAccessToken();
        if (!token) throw new Error(`Google returned no access token for ${hostEmail}`);
        return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
    }

    private accessType(): "OPEN" | "TRUSTED" | "RESTRICTED" {
        const t = env.googleMeetAccessType;
        return t === "TRUSTED" || t === "RESTRICTED" ? t : "OPEN";
    }

    /**
     * Creates a meeting space owned by `hostEmail`, with auto-recording requested.
     *
     * A space is just a persistent meeting room + link (it has no start time), so
     * the scheduled time is only used by our own crons and reminders.
     */
    async createSpace(requestedHost?: string | null): Promise<MeetSpace> {
        const hostEmail = this.hostFor(requestedHost);
        const headers = await this.authHeaders(hostEmail);
        const base = { accessType: this.accessType() };
        const withRecording = {
            config: {
                ...base,
                artifactConfig: { recordingConfig: { autoRecordingGeneration: "ON" } },
            },
        };

        let data: any;
        try {
            ({ data } = await axios.post(`${MEET_API}/spaces`, withRecording, { headers, timeout: 20000 }));
        } catch (err: any) {
            // Auto-recording config is rejected on editions/accounts that don't support it.
            // The link is still useful, so create the space without it and say so loudly.
            // Google answers 400 for an unknown field and 403 FEATURE_UNAVAILABLE_TO_USER
            // when the account's edition/admin settings don't allow auto-recording.
            const status = err.response?.status;
            if ((status === 400 || status === 403) && /artifact|recording|FEATURE_UNAVAILABLE/i.test(JSON.stringify(err.response?.data))) {
                logger.warn(`Meet: auto-recording config rejected for ${hostEmail} (${JSON.stringify(err.response.data)}) — creating space WITHOUT auto-recording`);
                ({ data } = await axios.post(`${MEET_API}/spaces`, { config: base }, { headers, timeout: 20000 }));
            } else {
                throw err;
            }
        }

        if (!data?.name || !data?.meetingUri) {
            throw new Error(`Meet spaces.create returned no name/meetingUri: ${JSON.stringify(data)}`);
        }
        logger.info(`Meet space created ${data.name} for ${hostEmail}: ${data.meetingUri}`);
        return { spaceName: data.name, meetingUri: data.meetingUri, meetingCode: data.meetingCode };
    }

    /** Reads a space back from Google (used to confirm the config it actually applied). */
    async getSpace(spaceName: string, requestedHost?: string | null): Promise<any> {
        const headers = await this.authHeaders(this.hostFor(requestedHost));
        const { data } = await axios.get(`${MEET_API}/${spaceName}`, { headers, timeout: 20000 });
        return data;
    }

    /**
     * Finds the newest finished recording for a space and makes it viewable.
     * Throws MeetRecordingNotReadyError when there is nothing finished yet.
     */
    async getRecording(spaceName: string, requestedHost?: string | null): Promise<MeetRecording> {
        const hostEmail = this.hostFor(requestedHost);
        const headers = await this.authHeaders(hostEmail);

        const { data: records } = await axios.get(`${MEET_API}/conferenceRecords`, {
            headers,
            params: { filter: `space.name = "${spaceName}"` },
            timeout: 20000,
        });

        const conferences: any[] = records?.conferenceRecords || [];
        if (conferences.length === 0) throw new MeetRecordingNotReadyError(spaceName);

        // Newest conference first (startTime is RFC 3339, lexicographically sortable).
        conferences.sort((a, b) => String(b.startTime || "").localeCompare(String(a.startTime || "")));

        for (const conf of conferences) {
            const { data } = await axios.get(`${MEET_API}/${conf.name}/recordings`, { headers, timeout: 20000 });
            const ready = (data?.recordings || [])
                .filter((r: any) => r.state === "FILE_GENERATED" && r.driveDestination?.file)
                .sort((a: any, b: any) => String(b.endTime || "").localeCompare(String(a.endTime || "")));
            if (ready.length === 0) continue;

            const rec = ready[0];
            const fileId = String(rec.driveDestination.file).replace(/^files\//, "");
            const url: string = rec.driveDestination.exportUri || `https://drive.google.com/file/d/${fileId}/view`;
            await this.shareFile(fileId, hostEmail);
            return { url, recordedAt: rec.endTime || rec.startTime };
        }

        throw new MeetRecordingNotReadyError(spaceName);
    }

    /**
     * Anyone-with-the-link read access, replacing Zoom's recording passcode.
     * Failure is logged, not fatal: a Workspace policy may forbid external link
     * sharing, in which case students need Drive access granted another way.
     */
    private async shareFile(fileId: string, hostEmail: string): Promise<void> {
        try {
            const headers = await this.authHeaders(hostEmail);
            await axios.post(
                `${DRIVE_API}/files/${fileId}/permissions`,
                { role: "reader", type: "anyone", allowFileDiscovery: false },
                { headers, params: { supportsAllDrives: true }, timeout: 20000 }
            );
        } catch (err: any) {
            logger.warn(`Meet: could not make recording ${fileId} link-viewable: ${err.response?.data ? JSON.stringify(err.response.data) : err.message}`);
        }
    }
}

export default new GoogleMeetService();
