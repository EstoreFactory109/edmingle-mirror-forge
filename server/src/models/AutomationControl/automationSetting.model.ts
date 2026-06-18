import { Model, model, Schema } from "mongoose";

/**
 * Runtime on/off switches for the scheduled WhatsApp automations, controlled by
 * admins from the Automation Control Panel (Settings). One document per
 * automation key. When a key has no document, the automation is treated as
 * ENABLED — so existing behaviour is preserved and nothing breaks if the
 * collection is empty.
 *
 * This only governs the scheduled automations. On-demand triggers (signup /
 * forgot-password / login OTP) are intentionally NOT toggleable.
 */
export interface IAutomationSetting {
    key: string;
    enabled: boolean;
    updatedBy?: string | null;
    updatedAt?: Date;
    createdAt?: Date;
}

const automationSettingSchema: Schema<IAutomationSetting> = new Schema(
    {
        key: { type: String, required: true, unique: true, index: true },
        enabled: { type: Boolean, required: true, default: true },
        updatedBy: { type: String, default: null }
    },
    {
        timestamps: true
    }
);

const AutomationSetting: Model<IAutomationSetting> = model<IAutomationSetting>(
    "AutomationSetting",
    automationSettingSchema
);

export default AutomationSetting;
