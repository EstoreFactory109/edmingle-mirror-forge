/**
 * Manual test for the post-expiry renewal reminder WhatsApp template (MSG91).
 *
 * Sends a real WhatsApp message using the same MSG91 sender the automation uses.
 * Does NOT touch the database.
 *
 * Usage (from project root):
 *   pnpm exec cross-env DOTENV_CONFIG_PATH=server/.env tsx server/src/scripts/test-renewal-expired.ts <phone> [stage] [name]
 *
 *   stage defaults to "3d". Supported: 1d | 3d | 7d
 *
 * Example:
 *   ... test-renewal-expired.ts 7047718419 3d Asha
 */
import { env } from "@/config/configurations";
import { sendMsg91WaTemplate } from "@/services/Msg91/sendMsg91Otp.service";

const STAGE_LINES: Record<string, string> = {
    "1d": "Your Pregnancy101 course has expired — your access ended yesterday.",
    "3d": "Your Pregnancy101 course has expired — it's been 3 days since your access ended.",
    "7d": "Your Pregnancy101 course has expired — it's been a week since your access ended.",
};

async function main() {
    const cliArgs = process.argv.slice(2).filter((a) => a !== "--");
    const phone = cliArgs[0];
    const stage = (cliArgs[1] || "3d").toLowerCase();
    const name = cliArgs[2] || "there";

    if (!phone) {
        console.error("❌ Pass a phone number, e.g. ... test-renewal-expired.ts 7047718419 3d Asha");
        process.exit(1);
    }

    const line = STAGE_LINES[stage] || STAGE_LINES["3d"];
    const courseId = env.msg91WaPostDueCourseId; // a real course id for the renewal button

    console.log("=== Renewal-expired template test ===");
    console.log("Phone:        ", phone);
    console.log("Template:     ", env.msg91WaRenewalExpiredTemplate || "(MSG91_WA_RENEWAL_EXPIRED_TEMPLATE not set!)");
    console.log("Language:     ", env.msg91WaLang);
    console.log("Body {{1}}:   ", name);
    console.log("Body {{2}}:   ", line);
    console.log("Button {{1}}: ", courseId);
    console.log("Sending...\n");

    const result = await sendMsg91WaTemplate(phone, env.msg91WaRenewalExpiredTemplate, {
        bodyValues: [name, line],
        buttonValue: courseId,
    });

    console.log("\n=== Result ===");
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.success ? 0 : 1);
}

main().catch((err) => {
    console.error("Unexpected error:", err);
    process.exit(1);
});
