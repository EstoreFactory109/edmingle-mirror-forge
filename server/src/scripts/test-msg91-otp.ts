/**
 * Manual test for MSG91 WhatsApp delivery.
 *
 * Sends a real WhatsApp message to the phone number you pass in, using the same
 * MSG91 sender the app uses. Does NOT touch the database.
 *
 * Usage (from project root):
 *   pnpm test:msg91 -- <phone> [type] [value]
 *
 *   type defaults to "otp". Supported types: otp | reminder | expiry | routine
 *
 * Examples:
 *   pnpm test:msg91 -- 919876543210                       # OTP, random code
 *   pnpm test:msg91 -- 919876543210 otp 123456            # OTP with a fixed code
 *   pnpm test:msg91 -- 919876543210 reminder https://zoom.us/j/123   # class reminder
 *   pnpm test:msg91 -- 919876543210 expiry https://pay.link/abc      # expiry/renewal reminder
 *   pnpm test:msg91 -- 919876543210 routine 14 Jane       # squats routine, EDD-14wk milestone
 */
import { env } from "@/config/configurations";
import { sendMsg91Otp, sendMsg91WaTemplate } from "@/services/Msg91/sendMsg91Otp.service";

// Squats routine line ({{2}}) per milestone (weeks before EDD).
const ROUTINE_LINES: Record<number, string> = {
    14: "Yeyy, now you will do 3 sets of squats, 20 counts each (bending at 60%).",
    12: "Yeyy, now you will increase to 3.5 sets of squats, 20 counts each (bending at 70%).",
    10: "Yeyy, now you will increase to 4 sets of squats, 20 counts each (bending at 80%).",
    8: "Yeyy, now you will increase to 4.5 sets of squats, 20 counts each (bending at 90%).",
    6: "Yeyy, now you will do 4 sets of full squats + 1 set of full squats with pauses, 19 counts each + 1 Malasan at the end of each set (100% bending).",
    4: "Yeyy, now you will do 2 sets of full squats + 3 sets of full squats with pauses, 19 counts each + 1 Malasan at the end of each set (100% bending).",
    2: "Yeyy, now you will do 5 sets of full squats with pauses, 19 counts each + 1 Malasan at the end of each set (100% bending)."
};

async function main() {
    // Ignore any stray "--" separator that pnpm/npm may forward to the script.
    const cliArgs = process.argv.slice(2).filter((a) => a !== "--");
    const phone = cliArgs[0];
    const type = (cliArgs[1] || "otp").toLowerCase();

    if (!phone) {
        console.error("❌ Please pass a phone number, e.g.  pnpm test:msg91 -- 919876543210 [otp|reminder|expiry] [value]");
        process.exit(1);
    }

    console.log("MSG91 WhatsApp test");
    console.log("  Auth key:          ", env.msg91AuthKey ? "loaded ✅" : "MISSING ❌");
    console.log("  Integrated number: ", env.msg91WaIntegratedNumber || "MISSING ❌");
    console.log("  Language:          ", env.msg91WaLang);
    console.log("  Type:              ", type);
    console.log("  Sending to:        ", phone);

    let result;
    if (type === "otp") {
        const otp = cliArgs[2] || Math.floor(100000 + Math.random() * 900000).toString();
        console.log("  Template:          ", env.msg91WaOtpTemplate || "MISSING ❌");
        console.log("  OTP:               ", otp);
        console.log("");
        result = await sendMsg91Otp(phone, otp, env.msg91WaOtpTemplate);
    } else if (type === "reminder") {
        const link = cliArgs[2] || "https://zoom.us/j/0000000000";
        console.log("  Template:          ", env.msg91WaReminderTemplate || "MISSING ❌");
        console.log("  Meeting link:      ", link);
        console.log("");
        result = await sendMsg91WaTemplate(phone, env.msg91WaReminderTemplate, { bodyValues: [link] });
    } else if (type === "expiry") {
        // expiry args: <phone> expiry <paymentLink> [courseName]
        const link = cliArgs[2] || "https://pay.example.com/renew";
        const courseName = cliArgs[3] || "Prenatal Care Essentials";
        console.log("  Template:          ", env.msg91WaExpiryTemplate || "MISSING ❌");
        console.log("  Course name {{1}}: ", courseName);
        console.log("  Payment link {{2}}:", link);
        console.log("");
        result = await sendMsg91WaTemplate(phone, env.msg91WaExpiryTemplate, { bodyValues: [courseName, link] });
    } else if (type === "routine") {
        // routine args: <phone> routine [milestoneWeeks] [name]
        const week = parseInt(cliArgs[2] || "14", 10);
        const name = cliArgs[3] || "Jane";
        const routineLine = ROUTINE_LINES[week];
        if (!routineLine) {
            console.error(`❌ No routine for EDD-${week}wk. Valid milestones: ${Object.keys(ROUTINE_LINES).join(", ")} weeks`);
            process.exit(1);
        }
        console.log("  Template:          ", env.msg91WaRoutineTemplate || "MISSING ❌");
        console.log("  Name {{1}}:        ", name);
        console.log(`  Routine {{2}} (EDD-${week}wk):`, routineLine);
        console.log("");
        result = await sendMsg91WaTemplate(phone, env.msg91WaRoutineTemplate, { bodyValues: [name, routineLine] });
    } else if (type === "postdue") {
        // postdue args: <phone> postdue [name] [courseId]
        const name = cliArgs[2] || "Jane";
        const courseId = cliArgs[3] || env.msg91WaPostDueCourseId;
        console.log("  Template:          ", env.msg91WaPostDueTemplate || "MISSING ❌");
        console.log("  Name {{1}}:        ", name);
        console.log("  Button course id:  ", courseId);
        console.log("");
        result = await sendMsg91WaTemplate(phone, env.msg91WaPostDueTemplate, { bodyValues: [name], buttonValue: courseId });
    } else {
        console.error(`❌ Unknown type "${type}". Use one of: otp | reminder | expiry | routine | postdue`);
        process.exit(1);
    }

    console.log("Result:", JSON.stringify(result, null, 2));
    process.exit(result.success ? 0 : 1);
}

main();
