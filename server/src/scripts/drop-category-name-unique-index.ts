/**
 * One-time migration: drop the legacy UNIQUE index on categories.name.
 *
 * Category names are now allowed to be duplicate, but Mongo keeps enforcing the
 * old `name_1` unique index until it is explicitly dropped (changing the schema
 * alone does not remove an existing index). This drops it and recreates a plain
 * (non-unique) index on `name` for lookup performance. Idempotent & safe to
 * re-run.
 *
 * Usage:
 *   cross-env DOTENV_CONFIG_PATH=server/.env tsx server/src/scripts/drop-category-name-unique-index.ts
 */
import mongoose from "mongoose";
import { env } from "@/config/configurations";

async function main() {
    await mongoose.connect(`${env.mongoUri}/${env.mongoDbName}`);
    console.log(`Connected to ${env.mongoDbName}`);

    const coll = mongoose.connection.collection("categories");
    const indexes = await coll.indexes();
    console.log("Current indexes:", indexes.map((i: any) => ({ name: i.name, key: i.key, unique: !!i.unique })));

    const nameIdx = indexes.find((i: any) => i.name === "name_1");
    if (!nameIdx) {
        console.log("No `name_1` index present — nothing to drop.");
    } else if (!nameIdx.unique) {
        console.log("`name_1` already exists and is NOT unique — nothing to do.");
    } else {
        console.log("Dropping unique index `name_1` ...");
        await coll.dropIndex("name_1");
        console.log("Dropped. Recreating a non-unique index on { name: 1 } ...");
        await coll.createIndex({ name: 1 }); // non-unique
        console.log("Recreated non-unique `name_1`.");
    }

    const after = await coll.indexes();
    console.log("Indexes now:", after.map((i: any) => ({ name: i.name, key: i.key, unique: !!i.unique })));

    await mongoose.disconnect();
    console.log("Done.");
}

main().catch(async (e) => {
    console.error(e);
    try { await mongoose.disconnect(); } catch {}
    process.exit(1);
});
