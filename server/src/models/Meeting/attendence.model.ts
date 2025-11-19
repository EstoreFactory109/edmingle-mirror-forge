import { IAttendance, IAttendanceParent } from "@/Types/Models.Types";
import { model, Schema } from "mongoose";

const attendanceSchema: Schema<IAttendance> = new Schema({
    user_id:{
        type: String,
        required: true,
    },
    name:{
        type: String,
        required: true,
    },
    user_email:{
        type: String,
        required: true,
    },
    date:{
        type: Date,
        required: true,
    },
    user_type:{
        type: String,
        enum: ['student', 'trainer', 'admin'],
        required: true,
    },
    schedule_id:{
        type: Schema.Types.ObjectId,
        required: false,
    },
});

const attendanceParentSchema: Schema<IAttendanceParent> = new Schema({
    batch_id:{
        type: Schema.Types.ObjectId,
            required: true,
            ref: "Batch",
        },
    attendance_date:{
        type: Date,
        required: true,
    },
    attendance:{
        type: [attendanceSchema],
        required: true
    },
});

export default model<IAttendanceParent>("Attendance", attendanceParentSchema);