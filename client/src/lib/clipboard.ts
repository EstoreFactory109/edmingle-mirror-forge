/**
 * Copy text to the clipboard, with a fallback.
 *
 * The fallback is not paranoia: `navigator.clipboard` needs a secure context,
 * so it is unavailable on plain-HTTP dev origins and inside some in-app
 * browsers (WhatsApp's, notably — which is exactly where someone pasting a
 * funnel link is likely to be).
 *
 * There was no shared helper for this; the pattern was inlined in four separate
 * admin files.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
    if (!text) return false;

    if (navigator?.clipboard?.writeText) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch {
            // Permission denied or insecure context — fall through.
        }
    }

    try {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        // Keep it off-screen and non-focusable-looking so the page does not jump.
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.top = '-1000px';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(textarea);
        return ok;
    } catch {
        return false;
    }
}
