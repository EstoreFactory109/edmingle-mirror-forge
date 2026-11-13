/**
 * One-time helper: get the OAuth refresh token for the Google Meet host account.
 *
 * Run it, open the printed URL, sign in AS THE HOST ACCOUNT (support@estorefactory.com),
 * approve, and the refresh token is printed. Put it in the server env as
 * GOOGLE_MEET_OAUTH_REFRESH_TOKEN. Nothing is written to disk or to the database.
 *
 * Prerequisites (Google Cloud Console, project owned by the Workspace):
 *   - Google Meet REST API and Google Drive API enabled
 *   - OAuth consent screen with user type "Internal" (so the token does not expire
 *     after 7 days) and the three scopes below added
 *   - An OAuth client of type "Desktop app" (loopback redirects are allowed
 *     automatically; a "Web application" client would need
 *     http://localhost:53682 added as an authorized redirect URI)
 *
 * Usage (from repo root):
 *   GOOGLE_MEET_OAUTH_CLIENT_ID=... GOOGLE_MEET_OAUTH_CLIENT_SECRET=... \
 *     pnpm exec tsx server/src/scripts/get-meet-refresh-token.ts
 * (or keep both in server/.env and use cross-env DOTENV_CONFIG_PATH=server/.env)
 */

import 'dotenv/config';
import http from 'http';
import axios from 'axios';

const PORT = 53682;
const REDIRECT_URI = `http://localhost:${PORT}`;
const SCOPES = [
  'https://www.googleapis.com/auth/meetings.space.created',
  'https://www.googleapis.com/auth/meetings.space.readonly',
  'https://www.googleapis.com/auth/drive',
  'email', // only so we can print which account approved
];

const clientId = process.env.GOOGLE_MEET_OAUTH_CLIENT_ID;
const clientSecret = process.env.GOOGLE_MEET_OAUTH_CLIENT_SECRET;

// Plain console output on purpose: this prints a secret, so it must not go through the app logger.
/* eslint-disable no-console */
if (!clientId || !clientSecret) {
  console.error('Set GOOGLE_MEET_OAUTH_CLIENT_ID and GOOGLE_MEET_OAUTH_CLIENT_SECRET first.');
  process.exit(1);
}

const authUrl =
  'https://accounts.google.com/o/oauth2/v2/auth?' +
  new URLSearchParams({
    client_id: clientId,
    redirect_uri: REDIRECT_URI,
    response_type: 'code',
    scope: SCOPES.join(' '),
    access_type: 'offline', // required to receive a refresh token
    prompt: 'consent', // forces a refresh token even if consent was given before
  }).toString();

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', REDIRECT_URI);
  const error = url.searchParams.get('error');
  const code = url.searchParams.get('code');
  if (!error && !code) {
    res.writeHead(404).end();
    return;
  }

  try {
    if (error || !code) throw new Error(error || 'no code returned');

    const { data } = await axios.post(
      'https://oauth2.googleapis.com/token',
      new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: REDIRECT_URI,
        grant_type: 'authorization_code',
      }),
      { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, timeout: 15000 }
    );

    if (!data.refresh_token) {
      throw new Error('Google returned no refresh_token. Revoke the app at myaccount.google.com/permissions and run again.');
    }

    const info = await axios
      .get('https://oauth2.googleapis.com/tokeninfo', { params: { access_token: data.access_token }, timeout: 15000 })
      .then((r) => r.data)
      .catch(() => ({}));

    res.writeHead(200, { 'Content-Type': 'text/plain' }).end('Done. You can close this tab and go back to the terminal.');
    console.log('\nApproved by:', info.email || '(unknown — check manually)');
    console.log('Granted scopes:', info.scope || '(unknown)');
    console.log('\nSet this in the server env (keep it secret):');
    console.log(`GOOGLE_MEET_OAUTH_REFRESH_TOKEN=${data.refresh_token}`);
    console.log(`GOOGLE_MEET_HOST_EMAIL=${info.email || 'support@estorefactory.com'}\n`);
  } catch (err: any) {
    const msg = err?.response?.data ? JSON.stringify(err.response.data) : err.message;
    res.writeHead(500, { 'Content-Type': 'text/plain' }).end(`Failed: ${msg}`);
    console.error('Failed:', msg);
  } finally {
    server.close();
  }
});

server.listen(PORT, () => {
  console.log('1. Open this URL and sign in as the Meet host account (support@estorefactory.com):\n');
  console.log(authUrl);
  console.log(`\n2. Waiting for Google to redirect to ${REDIRECT_URI} ...`);
});
