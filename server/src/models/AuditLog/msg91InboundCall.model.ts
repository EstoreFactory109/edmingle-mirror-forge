import { Model, model, Schema } from "mongoose";

/**
 * One row per call MSG91 makes to the inbound webhook, kept for 7 days — the
 * only way to see, from the database, whether MSG91 is calling at all and in
 * what shape when nothing shows up in whatsapp_inbound.
 *
 * Field NAMES only, never values: no phone numbers or message text here.
 */
export interface IMsg91InboundCall {
    token_ok: boolean;
    content_type: string;
    body_type: string;
    keys: string[];
    parsed: boolean;
    createdAt?: Date;
}

const schema: Schema<IMsg91InboundCall> = new Schema(
    {
        token_ok: { type: Boolean, required: true },
        content_type: { type: String, default: "" },
        body_type: { type: String, default: "" },
        keys: { type: [String], default: [] },
        parsed: { type: Boolean, default: false }
    },
    { timestamps: { createdAt: true, updatedAt: false }, collection: "msg91_inbound_calls" }
);
schema.index({ createdAt: 1 }, { expireAfterSeconds: 7 * 24 * 60 * 60 });

const Msg91InboundCall: Model<IMsg91InboundCall> = model<IMsg91InboundCall>("Msg91InboundCall", schema);
export default Msg91InboundCall;
