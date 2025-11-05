// src/services/BackgroundAutomation/zoomAutomations.service.ts
import "dotenv/config";
import cron from "node-cron";

// src/models/Courses/batch_schedules.ts
import { model, Schema } from "mongoose";
var batchScheduleSchema = new Schema({
  batch_id: {
    type: Schema.Types.ObjectId,
    required: true,
    ref: "Batch"
  },
  day_of_week: {
    type: Number,
    required: true,
    min: [0, "Day of week must be between 0 and 6"],
    max: [6, "Day of week must be between 0 and 6"],
    validate: {
      validator: function(v) {
        return Number.isInteger(v) && v >= 0 && v <= 6;
      },
      message: "Day of week must be an integer between 0 (Sunday) and 6 (Saturday)"
    }
  },
  start_time: {
    type: String,
    required: true,
    validate: {
      validator: function(v) {
        return /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/.test(v);
      },
      message: "Start time must be in HH:MM format (24-hour)"
    }
  },
  end_time: {
    type: String,
    required: true,
    validate: {
      validator: function(v) {
        if (!/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/.test(v)) {
          return false;
        }
        const startTime = this.start_time;
        if (startTime) {
          const [startHour, startMin] = startTime.split(":").map(Number);
          const [endHour, endMin] = v.split(":").map(Number);
          const startMinutes = startHour * 60 + startMin;
          const endMinutes = endHour * 60 + endMin;
          return endMinutes > startMinutes;
        }
        return true;
      },
      message: "End time must be in HH:MM format (24-hour) and after start time"
    }
  },
  emailforTheMeeting: {
    type: String,
    required: true
  }
}, {
  timestamps: { createdAt: true, updatedAt: false }
  // Only track creation time
});
batchScheduleSchema.index({ batch_id: 1, day_of_week: 1 }, { unique: true });
batchScheduleSchema.index({ batch_id: 1 });
batchScheduleSchema.index({ day_of_week: 1 });
var BatchSchedule = model("BatchSchedule", batchScheduleSchema);
var batch_schedules_default = BatchSchedule;

// src/services/zoom/zoom.service.ts
import "dotenv/config";

// src/config/configurations.ts
import "dotenv/config";
var env = {
  port: process.env.PORT,
  jwtSecret: process.env.JSON_WEB_TOKEN_SECRET,
  jwtNextTokenSecret: process.env.JSON_WEB_NEXTTOKEN_SECRET,
  mongoUri: process.env.MONGODB_URI,
  mongoDbName: process.env.DB_NAME,
  zoomAccountId: process.env.ZOOM_ACCOUNT_ID,
  zoomClientId: process.env.ZOOM_CLIENT_ID,
  zoomClientSecret: process.env.ZOOM_CLIENT_SECRET,
  zoomAuthUri: process.env.ZOOM_AUTH_URI,
  cloud_name: process.env.CLOUDINARY_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.API_SECRET,
  zoomBaseUri: process.env.ZOOM_BASE_URI,
  googleClientID: process.env.GOOGLE_CLIENT_ID,
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET,
  razorpayKeyId: process.env.RAZORPAY_KEY_ID,
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET,
  whatsappApiMessageBaseUri: process.env.WHATSAPP_MESSAGE_BASE_URI,
  whatsappApiMessageToken: process.env.WHATSAPP_MESSAGE_TOKEN,
  whatsappApiMessagePhoneNumberId: process.env.WHATSAPP_MESSAGE_PHONE_NUMBER_ID,
  whatsappApiMessageOtpTemplateId: process.env.WHATSAPP_MESSAGE_OTP_TEMPLATE_ID
};
var razorpayConfig = {
  key_id: env.razorpayKeyId,
  key_secret: env.razorpayKeySecret
};

// src/services/zoom/zoom.service.ts
import axios from "axios";

// src/utils/serviceResponse.ts
var serviceResponse = class {
  constructor(success, status, message, data) {
    this.success = success;
    this.status = status;
    this.message = message;
    this.data = data;
  }
};
var serviceResponse_default = serviceResponse;

// src/services/zoom/zoom.service.ts
import base64 from "base-64";

// src/utils/logger.ts
import chalk from "chalk";
var Logger = class {
  info(message) {
    console.info(chalk.green(`[INFO] ${message}`));
  }
  error(message) {
    console.error(chalk.red(`[ERROR] ${message}`));
  }
  warn(message) {
    console.warn(chalk.yellow(`[WARN] ${message}`));
  }
};
var logger_default = new Logger();

// src/models/Meeting/attendence.model.ts
import { model as model2, Schema as Schema2 } from "mongoose";
var attendanceSchema = new Schema2({
  user_id: {
    type: String,
    required: true
  },
  name: {
    type: String,
    required: true
  },
  user_email: {
    type: String,
    required: true
  },
  join_time: {
    type: Date,
    required: true
  },
  leave_time: {
    type: Date,
    required: true
  },
  duration: {
    type: Number,
    required: true
  },
  failover: {
    type: Boolean,
    required: true
  },
  status: {
    type: String,
    required: true
  }
});
var attendanceParentSchema = new Schema2({
  batch_id: {
    type: Schema2.Types.ObjectId,
    required: true,
    ref: "Batch"
  },
  attendance_date: {
    type: Date,
    required: true
  },
  attendance: {
    type: [attendanceSchema],
    required: true
  }
});
var attendence_model_default = model2("Attendance", attendanceParentSchema);

// src/models/Meeting/meeting.model.ts
import { model as model3, Schema as Schema3 } from "mongoose";
var zoomMeetingSchema = new Schema3({
  uuid: {
    type: String,
    required: true
  },
  batch_id: {
    type: Schema3.Types.ObjectId,
    required: true,
    ref: "Batch"
  },
  course_id: {
    type: Schema3.Types.ObjectId,
    required: true,
    ref: "Course"
  },
  host_id: {
    type: String,
    required: true
  },
  host_email: {
    type: String,
    required: true
  },
  meeting_id: {
    type: String,
    required: true
  },
  meeting_password: {
    type: String,
    required: true
  },
  meeting_url: {
    type: String,
    required: true
  },
  meeting_start_url: {
    type: String,
    required: true
  }
});
var meeting_model_default = model3("ZoomMeeting", zoomMeetingSchema);

// src/models/Courses/batches.model.ts
import { model as model4, Schema as Schema4 } from "mongoose";
var batchSchema = new Schema4({
  course_id: {
    type: Schema4.Types.ObjectId,
    required: true,
    ref: "Course"
  },
  title: {
    type: String,
    required: true,
    trim: true,
    maxLength: [200, "Batch title must be less than 200 characters long"]
  },
  start_date: {
    type: Date,
    required: true,
    validate: {
      validator: function(v) {
        if (this.isModified && !this.isModified("start_date")) {
          return true;
        }
        if (this._id && !this.isNew) {
          return true;
        }
        const now = /* @__PURE__ */ new Date();
        const startDateStr = v.toISOString().split("T")[0];
        const todayStr = now.toISOString().split("T")[0];
        return startDateStr >= todayStr;
      },
      message: "Start date must be today or in the future"
    }
  },
  end_date: {
    type: Date,
    required: true,
    validate: {
      validator: function(v) {
        return v > this.start_date;
      },
      message: "End date must be after start date"
    }
  },
  max_students: {
    type: Number,
    required: true,
    min: [1, "Maximum students must be at least 1"],
    max: [1e3, "Maximum students cannot exceed 1000"]
  },
  students: {
    type: [Schema4.Types.ObjectId],
    required: false,
    ref: "Profile"
  },
  trainer_id: {
    type: Schema4.Types.ObjectId,
    required: false,
    ref: "Profile"
  },
  schedule: {
    type: [Schema4.Types.ObjectId],
    required: false,
    ref: "BatchSchedule"
  },
  zoom_meeting_id: {
    type: String,
    required: false,
    trim: true
  },
  zoom_meeting_password: {
    type: String,
    required: false,
    trim: true
  },
  zoom_join_url: {
    type: String,
    required: false,
    trim: true,
    validate: {
      validator: function(v) {
        if (!v) return true;
        return /^https?:\/\/.+\.zoom\.us\/j\/.+$/i.test(v);
      },
      message: "Zoom join URL must be a valid Zoom meeting URL"
    }
  },
  zoom_start_url: {
    type: String,
    required: false,
    trim: true,
    validate: {
      validator: function(v) {
        if (!v) return true;
        return /^https?:\/\/.+\.zoom\.us\/s\/.+$/i.test(v);
      },
      message: "Zoom start URL must be a valid Zoom meeting start URL"
    }
  },
  zoom_meeting_recording_url: {
    type: String,
    required: false,
    trim: true
  },
  zoom_meeting_recording_password: {
    type: String,
    required: false,
    trim: true
  },
  emailforTheMeeting: {
    type: String,
    required: false,
    trim: true
  }
}, {
  timestamps: true
});
batchSchema.index({ course_id: 1 });
batchSchema.index({ trainer_id: 1 });
batchSchema.index({ start_date: 1 });
batchSchema.index({ end_date: 1 });
var Batch = model4("Batch", batchSchema);
var batches_model_default = Batch;

// src/repository/zoom/zoom.repository.ts
var ZoomRepository = class {
  async createZoomMeeting(batchId, zoomMeeting) {
    const newZoomMeeting = await meeting_model_default.create(zoomMeeting);
    if (!newZoomMeeting) {
      logger_default.error("Zoom meeting could not be created");
      return new serviceResponse_default(false, 400, "Zoom meeting could not be created", null);
    }
    const batch = await batches_model_default.findById(batchId);
    if (!batch) {
      logger_default.error("Batch not found");
      return new serviceResponse_default(false, 404, "Batch not found", null);
    }
    batch.zoom_meeting_id = newZoomMeeting.meeting_id;
    batch.zoom_meeting_password = newZoomMeeting.meeting_password;
    batch.zoom_join_url = newZoomMeeting.meeting_url;
    batch.zoom_start_url = newZoomMeeting.meeting_start_url;
    await batch.save();
    return new serviceResponse_default(true, 200, "Zoom meeting created successfully", { zoomMeeting: newZoomMeeting });
  }
  async getZoomMeeting(batchId) {
    const zoomMeeting = await meeting_model_default.findOne({ batch_id: batchId });
    if (!zoomMeeting) {
      logger_default.error("Zoom meeting not found");
      return new serviceResponse_default(false, 404, "Zoom meeting not found", null);
    }
    return new serviceResponse_default(true, 200, "Zoom meeting found successfully", { zoomMeeting });
  }
  async getAllMettingsData() {
    const startOfYesterday = /* @__PURE__ */ new Date();
    startOfYesterday.setHours(0, 0, 0, 0);
    startOfYesterday.setDate(startOfYesterday.getDate() - 1);
    const endOfYesterday = new Date(startOfYesterday);
    endOfYesterday.setHours(23, 59, 59, 999);
    const zoomMeetings = await meeting_model_default.find(
      {
        createdAt: {
          $gte: startOfYesterday,
          // 5th October 00:00:00
          $lte: endOfYesterday
          // 5th October 23:59:59
        }
      }
    );
    if (!zoomMeetings) {
      logger_default.error("Zoom meetings not found");
      return new serviceResponse_default(false, 404, "Zoom meetings not found", null);
    }
    return new serviceResponse_default(true, 200, "Zoom meetings found successfully", { zoomMeetings });
  }
  async updateZoomMeeting(batchId, zoomMeeting) {
    const updatedZoomMeeting = await meeting_model_default.findByIdAndUpdate(batchId, zoomMeeting, { new: true });
    if (!updatedZoomMeeting) {
      logger_default.error("Zoom meeting could not be updated");
      return new serviceResponse_default(false, 400, "Zoom meeting could not be updated", null);
    }
    const batch = await batches_model_default.findById(batchId);
    if (!batch) {
      logger_default.error("Batch not found");
      return new serviceResponse_default(false, 404, "Batch not found", null);
    }
    batch.zoom_meeting_id = updatedZoomMeeting.meeting_id;
    batch.zoom_meeting_password = updatedZoomMeeting.meeting_password;
    batch.zoom_join_url = updatedZoomMeeting.meeting_url;
    batch.zoom_start_url = updatedZoomMeeting.meeting_start_url;
    await batch.save();
    return new serviceResponse_default(true, 200, "Zoom meeting updated successfully", { zoomMeeting: updatedZoomMeeting });
  }
  async createAttendance(batch_id, attendance) {
    const newAttendance = {
      batch_id,
      attendance_date: /* @__PURE__ */ new Date(),
      attendance
    };
    const createdAttendance = await attendence_model_default.create(newAttendance);
    if (!createdAttendance) {
      logger_default.error("Attendance could not be created");
      return new serviceResponse_default(false, 400, "Attendance could not be created", null);
    }
    return new serviceResponse_default(true, 200, "Attendance created successfully", { attendance: createdAttendance });
  }
  async addMeetingRecordingUrl(batch_id, recording_url, recording_password) {
    logger_default.info(`Attempting to add recording URL to batch ${batch_id}: ${recording_url}`);
    const batch = await batches_model_default.findById(batch_id);
    if (!batch) {
      logger_default.error(`Batch not found with ID: ${batch_id}`);
      return new serviceResponse_default(false, 404, "Batch not found", null);
    }
    logger_default.info(`Found batch: ${batch._id}, current recording URL: ${batch.zoom_meeting_recording_url}`);
    batch.zoom_meeting_recording_url = recording_url;
    if (recording_password) {
      batch.zoom_meeting_recording_password = recording_password;
    }
    const savedBatch = await batch.save();
    logger_default.info(`Successfully saved batch ${batch_id} with recording URL: ${savedBatch.zoom_meeting_recording_url}`);
    return new serviceResponse_default(true, 200, "Meeting recording url added successfully", { batch: savedBatch });
  }
};
var zoom_repository_default = new ZoomRepository();

// src/services/zoom/zoom.service.ts
var _ZoomService = class _ZoomService {
  async getAccessToken() {
    try {
      const response = await axios.post(
        `${env.zoomAuthUri}?grant_type=account_credentials&account_id=${env.zoomAccountId}`,
        {},
        // empty body
        {
          headers: _ZoomService.createheader()
        }
      );
      return new serviceResponse_default(true, 200, "Access token fetched successfully", { access_token: response.data.access_token });
    } catch (err) {
      console.error("Error fetching token:", err.response?.data || err.message);
      return new serviceResponse_default(false, 500, "Failed to get Zoom access token", null);
    }
  }
  async createZoomMeeting(access_token, time, duration, title, batch_id, course_id, email) {
    try {
      const response = await axios.post(
        `${env.zoomBaseUri}/v2/users/${email}/meetings`,
        {
          topic: title,
          type: 2,
          start_time: time,
          duration,
          timezone: "Asia/Kolkata",
          settings: {
            allow_multiple_devices: true,
            encryption_type: "enhanced_encryption",
            focus_mode: true,
            join_before_host: false,
            mute_upon_entry: true,
            participant_video: true,
            private_meeting: true,
            waiting_room: false,
            watermark: false,
            continuous_meeting_chat: {
              enable: true
            },
            auto_recording: "cloud"
          }
        },
        {
          headers: {
            Authorization: `Bearer ${access_token}`,
            "Content-Type": "application/json"
          }
        }
      );
      const meetingData = {
        uuid: response.data.uuid,
        batch_id,
        // references batches.id
        course_id,
        // references courses.id
        host_id: response.data.host_id,
        host_email: response.data.host_email,
        meeting_id: response.data.id,
        meeting_password: response.data.password,
        meeting_url: response.data.join_url,
        meeting_start_url: response.data.start_url
      };
      const zoomMeeting = await zoom_repository_default.createZoomMeeting(batch_id, meetingData);
      if (!zoomMeeting?.success) {
        logger_default.error("Failed to create zoom meeting");
        return new serviceResponse_default(false, 400, "Failed to create zoom meeting", null);
      }
      return zoomMeeting;
    } catch (err) {
      logger_default.error(`Error creating zoom meeting: ${err.response?.data || err.message}`);
      return new serviceResponse_default(false, 500, "Error creating zoom meeting", null);
    }
  }
  async getAttendanceData(uuid, batch_id) {
    const BASE_URI = `${env.zoomBaseUri}/v2/meetings/${uuid}/participants`;
    let next_page_token = "";
    let allParticipantsAttendance = [];
    let page_number = 1;
    const LIMIT_PER_PAGE = 100;
    try {
      do {
        const uri = next_page_token ? `${BASE_URI}?page_size=${LIMIT_PER_PAGE}&next_page_token=${next_page_token}` : `${BASE_URI}?page_size=${LIMIT_PER_PAGE}`;
        const response = await axios.get(uri);
        if (!response.data) {
          logger_default.error("Failed to fetch attendance data");
          return new serviceResponse_default(false, 400, "Failed to fetch attendance data", null);
        }
        allParticipantsAttendance.push(...response.data.participants.map((participant) => ({
          user_id: participant.user_id,
          name: participant.name,
          user_email: participant.email,
          join_time: participant.join_time,
          leave_time: participant.leave_time,
          duration: participant.duration,
          failover: participant.failover,
          status: participant.status
        })));
        page_number++;
        next_page_token = response.data.next_page_token;
        const attendance = await zoom_repository_default.createAttendance(batch_id, allParticipantsAttendance);
        if (!attendance?.success) {
          logger_default.error("Failed to create attendance");
          return new serviceResponse_default(false, 400, "Failed to create attendance", null);
        }
        return attendance;
      } while (next_page_token);
    } catch (error) {
      const err = error;
      logger_default.error(`Error fetching attendance data: ${err.message}`);
      return new serviceResponse_default(false, 500, "Error fetching attendance data", null);
    }
  }
  async getZoomMeetingRecordingLink(meeting_id, access_token, batch_id) {
    try {
      logger_default.info(`Fetching recording for meeting ${meeting_id}, batch ${batch_id}`);
      const response = await axios.get(`${env.zoomBaseUri}/v2/meetings/${meeting_id}/recordings`, {
        headers: {
          Authorization: `Bearer ${access_token}`,
          "Content-Type": "application/json"
        }
      });
      logger_default.info(`Zoom API response for meeting ${meeting_id}:`, JSON.stringify(response.data, null, 2));
      if (!response.data || !response.data.recording_files || response.data.recording_files.length === 0) {
        logger_default.warn(`No recordings found for meeting ${meeting_id}`);
        return new serviceResponse_default(false, 404, "No recordings found for this meeting", null);
      }
      const shareUrl = response.data.share_url;
      const password = response.data.password || response.data.recording_play_passcode;
      if (!shareUrl) {
        logger_default.error(`Recording file found but no share_url for meeting ${meeting_id}`);
        return new serviceResponse_default(false, 400, "Recording file found but no share URL available", null);
      }
      logger_default.info(`Found recording URL for meeting ${meeting_id}: ${shareUrl}`);
      const addRecordingUrlToBatch = await zoom_repository_default.addMeetingRecordingUrl(
        batch_id,
        shareUrl,
        password
      );
      if (!addRecordingUrlToBatch?.success) {
        logger_default.error("Failed to add recording url to batch");
        return new serviceResponse_default(false, 400, "Failed to add recording url to batch", null);
      }
      logger_default.info(`Successfully added recording URL to batch ${batch_id}`);
      return addRecordingUrlToBatch;
    } catch (error) {
      logger_default.error(`Error fetching recording for meeting ${meeting_id}: ${error.message}`);
      if (error.response) {
        logger_default.error(`Zoom API error response: ${JSON.stringify(error.response.data)}`);
        if (error.response.status === 404) {
          return new serviceResponse_default(false, 404, "Meeting not found or no recordings available", null);
        } else if (error.response.status === 401) {
          return new serviceResponse_default(false, 401, "Invalid access token", null);
        } else if (error.response.status === 403) {
          return new serviceResponse_default(false, 403, "Insufficient permissions to access recordings", null);
        }
      }
      return new serviceResponse_default(false, 500, `Error fetching recording: ${error.message}`, null);
    }
  }
};
_ZoomService.createheader = () => {
  return {
    Authorization: `Basic ${base64.encode(
      `${env.zoomClientId}:${env.zoomClientSecret}`
    )}`,
    "Content-Type": "application/json"
  };
};
var ZoomService = _ZoomService;
var zoom_service_default = new ZoomService();

// src/config/automation.settings.ts
var automationSettings = {
  // Enable meeting creation automation - creates Zoom meetings 30 minutes before batch start
  enableMeetingCreation: true,
  // Enable recording fetch automation - fetches recordings 2 hours after batch ends
  enableRecordingFetch: true
};
var automation_settings_default = automationSettings;

// src/services/BackgroundAutomation/zoomAutomations.service.ts
var ZoomAutomationService = class _ZoomAutomationService {
  constructor() {
    this.isRunning = false;
  }
  static getInstance() {
    if (!_ZoomAutomationService.instance) {
      _ZoomAutomationService.instance = new _ZoomAutomationService();
    }
    return _ZoomAutomationService.instance;
  }
  /**
   * Start the automation service with cron jobs
   */
  startAutomation() {
    if (this.isRunning) {
      logger_default.warn("Zoom automation service is already running");
      return;
    }
    logger_default.info("Starting Zoom automation service...");
    if (automation_settings_default.enableMeetingCreation) {
      cron.schedule("*/15 * * * *", async () => {
        logger_default.info("Running scheduled meeting creation check...");
        await this.checkAndCreateUpcomingMeetings();
      });
      logger_default.info("Meeting creation automation enabled - runs every 15 minutes from 6AM to 11PM");
    } else {
      logger_default.info("Meeting creation automation disabled in settings");
    }
    if (automation_settings_default.enableRecordingFetch) {
      cron.schedule("*/30 * * * *", async () => {
        logger_default.info("Running scheduled recording fetch check...");
        await this.checkAndFetchRecordings();
      });
      logger_default.info("Recording fetch automation enabled - runs every 30 minutes from 10AM to 1AM");
    } else {
      logger_default.info("Recording fetch automation disabled in settings");
    }
    this.isRunning = true;
    logger_default.info("Zoom automation service started successfully");
  }
  /**
   * Stop the automation service
   */
  stopAutomation() {
    if (!this.isRunning) {
      logger_default.warn("Zoom automation service is not running");
      return;
    }
    cron.getTasks().forEach((task) => task.destroy());
    this.isRunning = false;
    logger_default.info("Zoom automation service stopped");
  }
  /**
   * Check for batches that need Zoom meetings created (30 minutes before start time)
   */
  async checkAndCreateUpcomingMeetings() {
    try {
      const now = /* @__PURE__ */ new Date();
      const currentHour = now.getHours();
      if (currentHour < 6 || currentHour >= 23) {
        logger_default.info("Meeting creation check skipped - outside allowed time window (6AM to 11PM)");
        return;
      }
      const thirtyMinutesFromNow = new Date(now.getTime() + 30 * 60 * 1e3);
      const currentDayOfWeek = now.getDay();
      const currentTime = now.toTimeString().slice(0, 5);
      const upcomingSchedules = await batch_schedules_default.find({
        day_of_week: currentDayOfWeek,
        $or: [
          // Schedules starting within next 30 minutes (normal case)
          {
            start_time: {
              $gte: currentTime,
              $lte: thirtyMinutesFromNow.toTimeString().slice(0, 5)
            }
          },
          // Schedules that should have been created but don't have Zoom meetings
          // This catches schedules that were missed due to timing issues
          // Look for schedules that started in the last 2 hours but don't have Zoom meetings
          {
            start_time: {
              $gte: new Date(now.getTime() - 2 * 60 * 60 * 1e3).toTimeString().slice(0, 5),
              // 2 hours ago
              $lte: currentTime
              // Up to current time
            },
            "batch_id.zoom_meeting_id": { $exists: false }
          }
        ]
      }).populate("batch_id");
      logger_default.info(`Found ${upcomingSchedules.length} upcoming batch schedules`);
      if (upcomingSchedules.length === 0) {
        logger_default.info("No upcoming schedules found - automation will not create any meetings");
        return;
      }
      for (const schedule of upcomingSchedules) {
        const batch = schedule.batch_id;
        logger_default.info(`Processing schedule for batch ${batch._id} (${batch.title})`);
        const batchStartDate = new Date(batch.start_date);
        const batchEndDate = new Date(batch.end_date);
        logger_default.info(`Batch ${batch._id} period: ${batchStartDate.toISOString()} to ${batchEndDate.toISOString()}, Current: ${now.toISOString()}`);
        if (now < batchStartDate || now > batchEndDate) {
          logger_default.info(`Batch ${batch._id} is not in active period, skipping...`);
          continue;
        }
        if (!batch.course_id) {
          logger_default.error(`Batch ${batch._id} has no course_id, skipping...`);
          continue;
        }
        if (!schedule.emailforTheMeeting) {
          logger_default.error(`Schedule ${schedule._id} has no emailforTheMeeting, skipping...`);
          continue;
        }
        if (batch.zoom_meeting_id) {
          logger_default.info(`Batch ${batch._id} already has a Zoom meeting (${batch.zoom_meeting_id}), but creating a new one as previous may have expired...`);
        } else {
          logger_default.info(`Creating new Zoom meeting for batch ${batch._id}...`);
        }
        await this.createMeetingForBatch(batch, schedule);
      }
    } catch (error) {
      logger_default.error(`Error in checkAndCreateUpcomingMeetings: ${error}`);
    }
  }
  /**
   * Check for completed meetings and fetch recordings (2 hours after end time)
   */
  async checkAndFetchRecordings() {
    try {
      const now = /* @__PURE__ */ new Date();
      const currentHour = now.getHours();
      if (!(currentHour >= 10 && currentHour <= 23 || currentHour >= 0 && currentHour <= 1)) {
        logger_default.info("Recording fetch check skipped - outside allowed time window (10AM to 1AM)");
        return;
      }
      const oneHourAgo = new Date(now.getTime() - 1 * 60 * 60 * 1e3);
      const fourHoursAgo = new Date(now.getTime() - 4 * 60 * 60 * 1e3);
      const currentDayOfWeek = now.getDay();
      const fourHoursAgoTime = fourHoursAgo.toTimeString().slice(0, 5);
      const oneHourAgoTime = oneHourAgo.toTimeString().slice(0, 5);
      logger_default.info(`Looking for batches that ended between ${fourHoursAgoTime} and ${oneHourAgoTime} on day ${currentDayOfWeek}`);
      const completedSchedules = await batch_schedules_default.find({
        day_of_week: currentDayOfWeek,
        end_time: {
          $gte: fourHoursAgoTime,
          $lte: oneHourAgoTime
        }
      }).populate("batch_id");
      logger_default.info(`Found ${completedSchedules.length} completed batch schedules in time window`);
      for (const schedule of completedSchedules) {
        const batch = schedule.batch_id;
        if (!batch.zoom_meeting_id) {
          logger_default.info(`Batch ${batch._id} has no Zoom meeting ID, skipping recording fetch`);
          continue;
        }
        // If batch already has recording URL, we'll replace it with the new one
        if (batch.zoom_meeting_recording_url) {
          logger_default.info(`Batch ${batch._id} already has recording URL, will replace with new one`);
        }
        const batchStartDate = new Date(batch.start_date);
        const batchEndDate = new Date(batch.end_date);
        if (now < batchStartDate || now > batchEndDate) {
          logger_default.info(`Batch ${batch._id} is not in active period, skipping recording fetch`);
          continue;
        }
        logger_default.info(`Processing batch ${batch._id} for recording fetch (ended at ${schedule.end_time})`);
        await this.fetchRecordingForBatch(batch);
      }
    } catch (error) {
      logger_default.error(`Error in checkAndFetchRecordings: ${error}`);
    }
  }
  /**
   * Create a Zoom meeting for a specific batch
   */
  async createMeetingForBatch(batch, schedule) {
    try {
      logger_default.info(`Creating Zoom meeting for batch ${batch._id} (${batch.title})`);
      if (!schedule.emailforTheMeeting) {
        logger_default.error(`No email for meeting found for batch ${batch._id}, schedule ${schedule._id}`);
        return;
      }
      if (!batch.course_id) {
        logger_default.error(`No course_id found for batch ${batch._id}`);
        return;
      }
      const tokenResponse = await zoom_service_default.getAccessToken();
      if (!tokenResponse?.success || !tokenResponse.data?.access_token) {
        logger_default.error(`Failed to get Zoom access token for batch ${batch._id}`);
        return;
      }
      logger_default.info(`Got Zoom access token for batch ${batch._id}`);
      const today = /* @__PURE__ */ new Date();
      const [startHour, startMin] = schedule.start_time.split(":").map(Number);
      const [endHour, endMin] = schedule.end_time.split(":").map(Number);
      const meetingStartTime = new Date(today);
      meetingStartTime.setHours(startHour, startMin, 0, 0);
      const duration = endHour * 60 + endMin - (startHour * 60 + startMin);
      logger_default.info(`Meeting details for batch ${batch._id}: Start=${meetingStartTime.toISOString()}, Duration=${duration}min, Email=${schedule.emailforTheMeeting}`);
      const meetingResponse = await zoom_service_default.createZoomMeeting(
        tokenResponse.data.access_token,
        meetingStartTime.toISOString(),
        duration,
        `${batch.title} - ${today.toDateString()}`,
        batch._id,
        batch.course_id,
        schedule.emailforTheMeeting
      );
      if (meetingResponse?.success) {
        logger_default.info(`Successfully created Zoom meeting for batch ${batch._id}`);
      } else {
        logger_default.error(`Failed to create Zoom meeting for batch ${batch._id}: ${meetingResponse?.message || "Unknown error"}`);
      }
    } catch (error) {
      logger_default.error(`Error creating meeting for batch ${batch._id}: ${error}`);
    }
  }
  /**
   * Fetch recording for a completed batch
   */
  async fetchRecordingForBatch(batch) {
    try {
      logger_default.info(`Fetching recording for batch ${batch._id} (meeting ID: ${batch.zoom_meeting_id})`);
      if (!batch.zoom_meeting_id) {
        logger_default.warn(`Batch ${batch._id} has no Zoom meeting ID, skipping recording fetch`);
        return;
      }
      const tokenResponse = await zoom_service_default.getAccessToken();
      if (!tokenResponse?.success || !tokenResponse.data?.access_token) {
        logger_default.error("Failed to get Zoom access token for recording fetch");
        return;
      }
      logger_default.info(`Got Zoom access token, fetching recording for meeting ${batch.zoom_meeting_id}`);
      const recordingResponse = await zoom_service_default.getZoomMeetingRecordingLink(
        batch.zoom_meeting_id,
        tokenResponse.data.access_token,
        batch._id.toString()
      );
      if (recordingResponse?.success) {
        logger_default.info(`Successfully fetched and stored recording for batch ${batch._id}`);
      } else {
        const errorMessage = recordingResponse?.message || "Unknown error";
        const errorCode = recordingResponse?.statusCode || "Unknown";
        if (errorCode === 404) {
          logger_default.warn(`No recording found for batch ${batch._id} (meeting ${batch.zoom_meeting_id}) - this is normal if the meeting hasn't been recorded yet`);
        } else if (errorCode === 401) {
          logger_default.error(`Authentication failed for batch ${batch._id}: ${errorMessage}`);
        } else if (errorCode === 403) {
          logger_default.error(`Permission denied for batch ${batch._id}: ${errorMessage}`);
        } else {
          logger_default.error(`Failed to fetch recording for batch ${batch._id}: ${errorMessage} (Code: ${errorCode})`);
        }
      }
    } catch (error) {
      logger_default.error(`Error fetching recording for batch ${batch._id}: ${error}`);
    }
  }
  /**
   * Manual trigger for testing purposes
   */
  async manualTriggerMeetingCreation() {
    logger_default.info("Manual trigger: Checking for upcoming meetings...");
    await this.checkAndCreateUpcomingMeetings();
  }
  /**
   * Manual trigger for testing purposes
   */
  async manualTriggerRecordingFetch() {
    logger_default.info("Manual trigger: Checking for completed meetings...");
    await this.checkAndFetchRecordings();
  }
  /**
   * Get the current status of the automation service
   */
  getStatus() {
    return {
      isRunning: this.isRunning,
      settings: automation_settings_default,
      cronJobs: {
        meetingCreation: {
          schedule: "*/15 * * * *",
          // Every 15 minutes
          timeWindow: "6AM to 11PM",
          enabled: automation_settings_default.enableMeetingCreation
        },
        recordingFetch: {
          schedule: "*/30 * * * *",
          // Every 30 minutes
          timeWindow: "10AM to 1AM",
          enabled: automation_settings_default.enableRecordingFetch
        }
      }
    };
  }
};
var zoomAutomations_service_default = ZoomAutomationService.getInstance();

export {
  env,
  razorpayConfig,
  logger_default,
  serviceResponse_default,
  batches_model_default,
  batch_schedules_default,
  meeting_model_default,
  attendence_model_default,
  ZoomAutomationService,
  zoomAutomations_service_default
};
