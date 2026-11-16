import { Model, model, Schema } from "mongoose";

/**
 * Every WhatsApp reply MSG91 forwards to us.
 *
 * Kept (unlike WhatsappLog, which is wiped weekly) because the replies are
 * answers someone may need later: the demo-week check-in asks for 1, 2 or 3,
 * and a STOP has to be provable. `action` records what we did with it.
 */
export interface IWhatsappInbound {
    phone: string;
    text: string;
    action: "opt_out" | "opt_in" | "none";
    /** The provider's id for the message, when it sends one: a redelivery is recognised by it. */
    message_id?: string | null;
    raw?: unknown;
    createdAt?: Date;
}

const whatsappInboundSchema: Schema<IWhatsappInbound> = new Schema(
    {
        phone: { type: String, required: true, index: true },
        text: { type: String, default: "", maxLength: 2000 },
        action: { type: String, enum: ["opt_out", "opt_in", "none"], default: "none" },
        message_id: { type: String, default: undefined },
        raw: { type: Schema.Types.Mixed, default: null }
    },
    { timestamps: { createdAt: true, updatedAt: false }, collection: "whatsapp_inbound" }
);

whatsappInboundSchema.index({ createdAt: -1 });
whatsappInboundSchema.index({ phone: 1, createdAt: -1 });
// Unique where present: inserting the row IS the claim on a message, so a
// webhook MSG91 delivers twice is answered once.
whatsappInboundSchema.index({ message_id: 1 }, { unique: true, partialFilterExpression: { message_id: { $type: "string" } } });

const WhatsappInbound: Model<IWhatsappInbound> = model<IWhatsappInbound>("WhatsappInbound", whatsappInboundSchema);

export default WhatsappInbound;
