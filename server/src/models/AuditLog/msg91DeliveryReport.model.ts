import { Model, model, Schema } from "mongoose";

/**
 * One row per delivery report MSG91 sends us, kept for 7 days.
 *
 * MSG91's docs disagree on the report's field names (reason / failureReason /
 * desc), so the parser reads several. These rows show what actually arrived:
 * the field names, what we understood, and whether it matched a send. The raw
 * body is stored with phone numbers masked to their last 4 digits.
 */
export interface IMsg91DeliveryReport {
    request_id: string | null;
    status: string | null;
    raw_status: string | null;
    failure_code: string | null;
    failure_reason: string | null;
    matched: boolean;
    keys: string[];
    raw: string;
    createdAt?: Date;
}

const schema: Schema<IMsg91DeliveryReport> = new Schema(
    {
        request_id: { type: String, default: null },
        status: { type: String, default: null },
        raw_status: { type: String, default: null },
        failure_code: { type: String, default: null },
        failure_reason: { type: String, default: null },
        matched: { type: Boolean, default: false },
        keys: { type: [String], default: [] },
        raw: { type: String, default: "" }
    },
    { timestamps: { createdAt: true, updatedAt: false }, collection: "msg91_delivery_reports" }
);
schema.index({ createdAt: 1 }, { expireAfterSeconds: 7 * 24 * 60 * 60 });

const Msg91DeliveryReport: Model<IMsg91DeliveryReport> = model<IMsg91DeliveryReport>("Msg91DeliveryReport", schema);
export default Msg91DeliveryReport;
