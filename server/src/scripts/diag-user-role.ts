/**
 * READ-ONLY diagnostic: looks up a user's role by email, to check whether
 * an account that's expected to be admin is actually stored as such.
 * With no email arg, lists all admin accounts instead.
 * Performs NO writes.
 *
 * Usage:
 *   pnpm exec cross-env DOTENV_CONFIG_PATH=server/.env tsx server/src/scripts/diag-user-role.ts <email>
 *   pnpm exec cross-env DOTENV_CONFIG_PATH=server/.env tsx server/src/scripts/diag-user-role.ts
 */
import mongoose from "mongoose";
import { env } from "@/config/configurations";
import User from "@/models/Profile/profile.model";

async function main() {
    const email = process.argv[2];

    await mongoose.connect(`${env.mongoUri}/${env.mongoDbName}`);

    if (!email) {
        const admins = await User.find({ role: "admin" }).select("email role verified").lean();
        console.log(`\nAdmin accounts (${admins.length}):`);
        for (const a of admins) console.log(`- ${a.email} (verified=${a.verified})`);
        console.log();
    } else {
        const user = await User.findOne({ email }).select("email role verified").lean();
        if (!user) {
            console.log(`No user found with email: ${email}`);
        } else {
            console.log(user);
        }
    }

    await mongoose.disconnect();
    process.exit(0);
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
