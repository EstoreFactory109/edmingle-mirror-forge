import {
  attendence_model_default,
  batch_schedules_default,
  batches_model_default,
  env,
  logger_default,
  meeting_model_default,
  razorpayConfig,
  serviceResponse_default,
  zoomAutomations_service_default
} from "./chunk-AJUZIEWY.js";

// src/api/server.ts
import "dotenv/config";
import express8 from "express";
import cookieParser from "cookie-parser";

// src/config/dbConnect.ts
import { connect } from "mongoose";
var dbConnect = async () => {
  try {
    if (!env.mongoUri) {
      logger_default.error("Mongo URI is not defined");
      process.exit(1);
    }
    if (!env.mongoDbName) {
      logger_default.error("Mongo DB Name is not defined");
      process.exit(1);
    }
    const connecToDb = await connect(`${env.mongoUri}/${env.mongoDbName}`);
    if (connecToDb.connection.readyState !== 1) {
      logger_default.error("Failed to connect to MongoDB");
      process.exit(1);
    }
    logger_default.info("Connected to Database");
  } catch (error) {
    logger_default.error("Failed to connect to Database: ");
    process.exit(1);
  }
};
var dbConnect_default = dbConnect;

// src/api/server.ts
import path2 from "path";

// src/routes/admin/admin.routes.ts
import express from "express";

// src/utils/asynchandler.ts
var asyncHandler = (reqHandler) => {
  return (req, res, next) => {
    Promise.resolve(reqHandler(req, res, next)).catch((error) => next(error));
  };
};
var asynchandler_default = asyncHandler;

// src/utils/asyncResponse.ts
var asyncResponse = class {
  constructor(status, message, data) {
    this.status = status;
    this.message = message;
    this.data = data;
  }
};
var asyncResponse_default = asyncResponse;

// src/utils/asyncError.ts
var asyncError = class extends Error {
  constructor(status, message, error, stack) {
    super(message);
    this.status = status;
    this.message = message;
    this.error = error;
    this.stack = stack;
  }
};
var asyncError_default = asyncError;

// src/utils/tokens.ts
import jwt from "jsonwebtoken";
var AuthTokens = class {
  constructor(tokenCred, token) {
    this.generateAccessToken = () => {
      if (!this.tokenCred.userId && !this.tokenCred.email) {
        logger_default.error("Token credentials are required");
        return false;
      }
      return jwt.sign(this.tokenCred, env.jwtSecret);
    };
    this.verifyAccessToken = () => {
      if (!this.token) {
        logger_default.error("Token is required");
        return false;
      }
      return jwt.verify(this.token, env.jwtSecret);
    };
    this.tokenCred = tokenCred || {};
    this.token = token;
  }
};
var NextTokens = class {
  constructor(indexId, token) {
    this.generateNextToken = () => {
      if (!this.indexId) {
        logger_default.error("Index is required");
        return false;
      }
      return jwt.sign({ index: this.indexId }, env.jwtNextTokenSecret);
    };
    this.verifyNextToken = () => {
      if (!this.token) {
        logger_default.error("Token is required");
        return false;
      }
      return jwt.verify(this.token, env.jwtNextTokenSecret);
    };
    this.indexId = indexId || void 0;
    this.token = token || void 0;
  }
};

// src/services/Users/admin.service.ts
var AdminService = class {
  constructor(repository) {
    this.createUserService = async (first_name, last_name, email, phone, role, password) => {
      return await this.repository.createUser(first_name, last_name, email, phone, role, password);
    };
    this.loginUserService = async (email, password) => {
      const loginUserResponse = await this.repository.loginUser(email, password);
      if (!loginUserResponse?.success) {
        logger_default.error("User could not be logged in");
        return new serviceResponse_default(false, loginUserResponse.status, loginUserResponse.message, { accessToken: "" });
      }
      const authtokens = new AuthTokens(loginUserResponse.data);
      const accessToken = authtokens.generateAccessToken();
      if (!accessToken) {
        logger_default.error("Token could not be generated");
        return new serviceResponse_default(false, 401, "Token could not be generated", { accessToken: false });
      }
      return new serviceResponse_default(true, 200, "User logged in successfully", {
        accessToken
      });
    };
    this.getAdminProfileService = async (adminId) => {
      return await this.repository.getAdminProfile(adminId);
    };
    this.updateAdminProfileService = async (adminId, updateData) => {
      return await this.repository.updateAdminProfile(adminId, updateData);
    };
    this.verifyCurrentPasswordService = async (adminId, currentPassword) => {
      return await this.repository.verifyCurrentPassword(adminId, currentPassword);
    };
    this.changePasswordService = async (adminId, newPassword) => {
      return await this.repository.changePassword(adminId, newPassword);
    };
    this.repository = repository;
  }
};
var admin_service_default = AdminService;

// src/models/Profile/profile.model.ts
import { model, Schema } from "mongoose";
var userSchema = new Schema({
  first_name: {
    type: String,
    required: true,
    minlength: [3, "First name must be at least 3 characters long"],
    maxLength: [50, "First name must be less than 50 characters long"]
  },
  last_name: {
    type: String,
    required: true,
    minlength: [3, "Last name must be at least 3 characters long"],
    maxLength: [50, "Last name must be less than 50 characters long"]
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  phone: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  role: {
    type: String,
    required: true,
    enum: ["student", "trainer", "admin"],
    default: "user"
  },
  password: {
    type: String,
    required: function() {
      return !this.googleId;
    },
    minlength: [8, "Password must be at least 8 characters long"]
  },
  pregnancy_stage: {
    type: String,
    required: function() {
      return this.role == "student";
    }
  },
  trimester: {
    type: String,
    enum: ["1st", "2nd", "3rd"],
    required: function() {
      return this.role == "student" && this.pregnancy_stage == "Pregnant";
    }
  },
  otp: {
    type: String,
    required: false
  },
  otp_expiry: {
    type: Date,
    required: false
  },
  verified: {
    type: Boolean,
    required: function() {
      return this.role == "student";
    }
  },
  googleId: {
    type: String,
    required: false,
    unique: true,
    sparse: true
    // Allows multiple null values but enforces uniqueness for non-null values
  },
  status: {
    type: String,
    enum: ["Enrolled", "Not-Enrolled"],
    default: "Not-Enrolled"
  },
  courses: {
    type: [Schema.Types.ObjectId],
    required: false,
    ref: "Course"
  }
}, { timestamps: true });
userSchema.index({ email: 1, phone: 1 });
userSchema.index({ role: 1 }, { background: true });
userSchema.index({ createdAt: -1 });
var Profile = model("Profile", userSchema);
var profile_model_default = Profile;

// src/repository/Users/admin.repository.ts
import bcrypt from "bcryptjs";
var AdminRepository = class {
  constructor() {
    this.createUser = async (first_name, last_name, email, phone, role, password) => {
      const hashedPassword = await bcrypt.hash(password, 10);
      const profile = await profile_model_default.create({
        first_name,
        last_name,
        email,
        phone,
        role,
        password: hashedPassword
      });
      if (!profile) {
        logger_default.error("Profile could not be created");
        return new serviceResponse_default(false, 400, "Profile could not be created", null);
      }
      return new serviceResponse_default(true, 200, "User created successfully", null);
    };
    this.loginUser = async (email, password) => {
      const profile = await profile_model_default.findOne({ email }).select("_id password");
      if (!profile) {
        logger_default.error("User not found");
        return new serviceResponse_default(false, 404, "User not found", null);
      }
      const isPasswordCorrect = await bcrypt.compare(password, profile.password);
      if (!isPasswordCorrect) {
        logger_default.error("Invalid password");
        return new serviceResponse_default(false, 401, "Invalid password", null);
      }
      return new serviceResponse_default(true, 200, "User logged in successfully", {
        userId: profile._id.toString(),
        email
      });
    };
    // Get admin profile
    this.getAdminProfile = async (adminId) => {
      try {
        const admin = await profile_model_default.findById(adminId).select("-password -otp -otp_expiry");
        if (!admin) {
          logger_default.error("Admin not found");
          return new serviceResponse_default(false, 404, "Admin not found", null);
        }
        if (admin.role !== "admin") {
          logger_default.error("User is not an admin");
          return new serviceResponse_default(false, 403, "User is not an admin", null);
        }
        return new serviceResponse_default(true, 200, "Admin profile fetched successfully", admin);
      } catch (error) {
        logger_default.error(`Error fetching admin profile: ${error}`);
        return new serviceResponse_default(false, 500, "Could not fetch admin profile", null);
      }
    };
    // Update admin profile
    this.updateAdminProfile = async (adminId, updateData) => {
      try {
        const admin = await profile_model_default.findById(adminId);
        if (!admin) {
          logger_default.error("Admin not found");
          return new serviceResponse_default(false, 404, "Admin not found", null);
        }
        if (admin.role !== "admin") {
          logger_default.error("User is not an admin");
          return new serviceResponse_default(false, 403, "User is not an admin", null);
        }
        const allowedFields = ["first_name", "last_name", "phone"];
        const filteredUpdateData = {};
        for (const field of allowedFields) {
          if (updateData[field] !== void 0) {
            filteredUpdateData[field] = updateData[field];
          }
        }
        const updatedAdmin = await profile_model_default.findByIdAndUpdate(
          adminId,
          filteredUpdateData,
          { new: true, runValidators: true }
        ).select("-password -otp -otp_expiry");
        if (!updatedAdmin) {
          logger_default.error("Could not update admin profile");
          return new serviceResponse_default(false, 400, "Could not update admin profile", null);
        }
        return new serviceResponse_default(true, 200, "Admin profile updated successfully", updatedAdmin);
      } catch (error) {
        logger_default.error(`Error updating admin profile: ${error}`);
        return new serviceResponse_default(false, 500, "Could not update admin profile", null);
      }
    };
    // Verify current password
    this.verifyCurrentPassword = async (adminId, currentPassword) => {
      try {
        const admin = await profile_model_default.findById(adminId).select("password googleId");
        if (!admin) {
          logger_default.error("Admin not found");
          return new serviceResponse_default(false, 404, "Admin not found", null);
        }
        if (admin.googleId) {
          logger_default.error("Admin logged in with Google, cannot verify password");
          return new serviceResponse_default(false, 400, "You logged in with Google, so you don't have a password to verify", null);
        }
        if (!admin.password) {
          logger_default.error("Admin has no password set");
          return new serviceResponse_default(false, 400, "No password set for this account", null);
        }
        const isPasswordCorrect = await bcrypt.compare(currentPassword, admin.password);
        if (!isPasswordCorrect) {
          logger_default.error("Current password is incorrect");
          return new serviceResponse_default(false, 401, "Current password is incorrect", null);
        }
        return new serviceResponse_default(true, 200, "Current password verified successfully", { verified: true });
      } catch (error) {
        logger_default.error(`Error verifying current password: ${error}`);
        return new serviceResponse_default(false, 500, "Could not verify current password", null);
      }
    };
    // Change password
    this.changePassword = async (adminId, newPassword) => {
      try {
        const admin = await profile_model_default.findById(adminId).select("googleId");
        if (!admin) {
          logger_default.error("Admin not found");
          return new serviceResponse_default(false, 404, "Admin not found", null);
        }
        if (admin.googleId) {
          logger_default.error("Admin logged in with Google, cannot change password");
          return new serviceResponse_default(false, 400, "You logged in with Google, so you cannot change your password", null);
        }
        const hashedPassword = await bcrypt.hash(newPassword, 10);
        const updatedAdmin = await profile_model_default.findByIdAndUpdate(
          adminId,
          { password: hashedPassword },
          { new: true, runValidators: true }
        ).select("-password -otp -otp_expiry");
        if (!updatedAdmin) {
          logger_default.error("Could not update admin password");
          return new serviceResponse_default(false, 400, "Could not update password", null);
        }
        return new serviceResponse_default(true, 200, "Password changed successfully", updatedAdmin);
      } catch (error) {
        logger_default.error(`Error changing password: ${error}`);
        return new serviceResponse_default(false, 500, "Could not change password", null);
      }
    };
  }
};
var admin_repository_default = AdminRepository;

// src/controller/admin.controller.ts
var UserController = class {
  constructor() {
    this.repository = new admin_repository_default();
    this.service = new admin_service_default(this.repository);
    this.createUser = asynchandler_default(async (req, res) => {
      const { first_name, last_name, email, phone, role, password } = req.body;
      if (!first_name || !last_name || !email || !phone || !role || !password) {
        logger_default.error("All fields are required");
        return res.status(400).json(new asyncError_default(400, "All fields are required", []));
      }
      const createUserResponse = await this.service.createUserService(first_name, last_name, email, phone, role, password);
      if (!createUserResponse?.success) {
        logger_default.error("User could not be created");
        return res.status(createUserResponse.status).json(new asyncError_default(createUserResponse.status, createUserResponse.message, []));
      }
      return res.status(createUserResponse.status).json(new asyncResponse_default(createUserResponse.status, createUserResponse.message, createUserResponse.data));
    });
    this.loginUser = asynchandler_default(async (req, res) => {
      const { email, password } = req.body;
      if (!email || !password) {
        logger_default.error("All fields are required");
        return res.status(400).json(new asyncError_default(400, "All fields are required", []));
      }
      const loginUserResponse = await this.service.loginUserService(email, password);
      if (!loginUserResponse?.success) {
        logger_default.error("User could not be logged in");
        return res.status(loginUserResponse.status).json(new asyncError_default(loginUserResponse.status, loginUserResponse.message, []));
      }
      const options = {
        httpOnly: true,
        secure: true
      };
      return res.status(loginUserResponse.status).cookie("accessToken", loginUserResponse.data.accessToken, options).json(new asyncResponse_default(loginUserResponse.status, loginUserResponse.message, loginUserResponse.data));
    });
    this.logoutUser = asynchandler_default(async (req, res) => {
      const userDetails = req.User;
      if (!userDetails) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      const options = {
        httpOnly: true,
        secure: true
      };
      logger_default.info(`User ${userDetails.email} logged out successfully`);
      return res.status(200).clearCookie("accessToken", options).json(new asyncResponse_default(200, "User logged out successfully", { userId: userDetails.userId }));
    });
    // Get admin profile
    this.getAdminProfile = asynchandler_default(async (req, res) => {
      const userId = req.User?.userId;
      if (!userId) {
        logger_default.error("User not authenticated in getAdminProfile");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      logger_default.info(`Fetching profile for admin: ${userId}`);
      const getAdminProfileResponse = await this.service.getAdminProfileService(userId);
      if (!getAdminProfileResponse?.success) {
        logger_default.error(`Failed to fetch admin profile: ${getAdminProfileResponse.message}`);
        return res.status(getAdminProfileResponse.status).json(new asyncError_default(getAdminProfileResponse.status, getAdminProfileResponse.message, []));
      }
      logger_default.info(`Successfully fetched admin profile for: ${userId}`);
      return res.status(getAdminProfileResponse.status).json(new asyncResponse_default(getAdminProfileResponse.status, getAdminProfileResponse.message, getAdminProfileResponse.data));
    });
    // Update admin profile
    this.updateAdminProfile = asynchandler_default(async (req, res) => {
      const userId = req.User?.userId;
      const { first_name, last_name, phone } = req.body;
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      if (!first_name || !last_name || !phone) {
        logger_default.error("Missing required fields");
        return res.status(400).json(new asyncError_default(400, "First name, last name, and phone are required", []));
      }
      const updateData = { first_name, last_name, phone };
      const updateAdminProfileResponse = await this.service.updateAdminProfileService(userId, updateData);
      if (!updateAdminProfileResponse?.success) {
        logger_default.error("Admin profile could not be updated");
        return res.status(updateAdminProfileResponse.status).json(new asyncError_default(updateAdminProfileResponse.status, updateAdminProfileResponse.message, []));
      }
      return res.status(updateAdminProfileResponse.status).json(new asyncResponse_default(updateAdminProfileResponse.status, updateAdminProfileResponse.message, updateAdminProfileResponse.data));
    });
    // Verify current password
    this.verifyCurrentPassword = asynchandler_default(async (req, res) => {
      const userId = req.User?.userId;
      const { currentPassword } = req.body;
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      if (!currentPassword) {
        logger_default.error("Current password is required");
        return res.status(400).json(new asyncError_default(400, "Current password is required", []));
      }
      const verifyPasswordResponse = await this.service.verifyCurrentPasswordService(userId, currentPassword);
      if (!verifyPasswordResponse?.success) {
        logger_default.error("Password verification failed");
        return res.status(verifyPasswordResponse.status).json(new asyncError_default(verifyPasswordResponse.status, verifyPasswordResponse.message, []));
      }
      return res.status(verifyPasswordResponse.status).json(new asyncResponse_default(verifyPasswordResponse.status, verifyPasswordResponse.message, verifyPasswordResponse.data));
    });
    // Change password
    this.changePassword = asynchandler_default(async (req, res) => {
      const userId = req.User?.userId;
      const { newPassword } = req.body;
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      if (!newPassword || newPassword.length < 8) {
        logger_default.error("New password must be at least 8 characters long");
        return res.status(400).json(new asyncError_default(400, "New password must be at least 8 characters long", []));
      }
      const changePasswordResponse = await this.service.changePasswordService(userId, newPassword);
      if (!changePasswordResponse?.success) {
        logger_default.error("Password change failed");
        return res.status(changePasswordResponse.status).json(new asyncError_default(changePasswordResponse.status, changePasswordResponse.message, []));
      }
      return res.status(changePasswordResponse.status).json(new asyncResponse_default(changePasswordResponse.status, changePasswordResponse.message, changePasswordResponse.data));
    });
  }
};
var admin_controller_default = new UserController();

// src/middleware/auth/auth.middleware.ts
var authenticate = async (req, res, next) => {
  console.log("=== AUTH MIDDLEWARE DEBUG ===");
  console.log(`Auth middleware called for ${req.method} ${req.url}`);
  console.log("Request cookies:", req.cookies);
  console.log("Request headers:", req.headers);
  let token = req.cookies?.accessToken;
  console.log("Token from cookies:", token);
  if (!token) {
    const authHeader = req.headers.authorization;
    console.log("Authorization header:", authHeader);
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.substring(7);
      console.log("Token from Authorization header:", token);
    }
  }
  if (!token) {
    console.log("No token found - authentication failed");
    logger_default.error(`Token not found for ${req.method} ${req.url} - checked cookies and Authorization header`);
    return res.status(401).json(new asyncError_default(401, "Authentication required - no token provided", []));
  }
  console.log("Token found, verifying...");
  console.log("Token value:", token);
  try {
    const authTokens = new AuthTokens(void 0, token);
    const verifiedToken = authTokens.verifyAccessToken();
    console.log("Verified token:", verifiedToken);
    if (!verifiedToken) {
      console.log("Token verification failed");
      console.log("Token verification error details:", verifiedToken);
      logger_default.error("Invalid or expired token");
      return res.status(401).json(new asyncError_default(401, "Invalid or expired token", []));
    }
    const user = await profile_model_default.findById(verifiedToken.userId).select("role");
    if (!user) {
      console.log("User not found in database");
      logger_default.error("User not found in database");
      return res.status(401).json(new asyncError_default(401, "User not found", []));
    }
    req.User = {
      userId: verifiedToken.userId,
      email: verifiedToken.email,
      role: user.role
    };
    console.log("Authentication successful, user:", req.User);
    console.log("=== AUTH MIDDLEWARE DEBUG END ===");
    next();
  } catch (error) {
    console.log("Token verification threw an exception:", error);
    logger_default.error("Token verification error: " + error);
    return res.status(401).json(new asyncError_default(401, "Invalid or expired token", []));
  }
};
var auth_middleware_default = authenticate;

// src/routes/admin/admin.routes.ts
var router = express.Router();
router.post("/login-admin", admin_controller_default.loginUser);
router.post("/create-admin", admin_controller_default.createUser);
router.get("/logout-admin", auth_middleware_default, admin_controller_default.logoutUser);
router.get("/profile", auth_middleware_default, admin_controller_default.getAdminProfile);
router.put("/profile", auth_middleware_default, admin_controller_default.updateAdminProfile);
router.post("/verify-current-password", auth_middleware_default, admin_controller_default.verifyCurrentPassword);
router.post("/change-password", auth_middleware_default, admin_controller_default.changePassword);
var admin_routes_default = router;

// src/routes/batch/batch.routes.ts
import express2 from "express";

// src/services/Batch/batch.service.ts
var BatchService = class {
  constructor(repository) {
    // Batch CRUD operations
    this.createBatch = async (userId, batch) => {
      return await this.repository.createBatch(userId, batch);
    };
    this.getBatchById = async (id) => {
      return await this.repository.getBatchById(id);
    };
    this.updateBatch = async (id, batch) => {
      return await this.repository.updateBatch(id, batch);
    };
    this.deleteBatch = async (id) => {
      return await this.repository.deleteBatch(id);
    };
    this.getAllBatches = async () => {
      return await this.repository.getAllBatches();
    };
    this.getBatchByCourseId = async (courseId) => {
      return await this.repository.getBatchByCourseId(courseId);
    };
    this.getAllBatchesByCourseId = async (courseId) => {
      return await this.repository.getAllBatchesByCourseId(courseId);
    };
    // Batch Schedule CRUD operations
    this.createBatchSchedule = async (userId, batchSchedule) => {
      return await this.repository.createBatchSchedule(userId, batchSchedule);
    };
    this.getBatchScheduleById = async (id) => {
      return await this.repository.getBatchScheduleById(id);
    };
    this.updateBatchSchedule = async (id, batchSchedule) => {
      return await this.repository.updateBatchSchedule(id, batchSchedule);
    };
    this.deleteBatchSchedule = async (id) => {
      return await this.repository.deleteBatchSchedule(id);
    };
    this.getAllBatchSchedules = async () => {
      return await this.repository.getAllBatchSchedules();
    };
    this.getBatchScheduleByBatchId = async (batchId) => {
      return await this.repository.getBatchScheduleByBatchId(batchId);
    };
    this.getAllBatchSchedulesByBatchId = async (batchId) => {
      return await this.repository.getAllBatchSchedulesByBatchId(batchId);
    };
    this.getAvailableStudentsForCourse = async (courseId) => {
      return await this.repository.getAvailableStudentsForCourse(courseId);
    };
    // Get student schedules for next class calculation
    this.getStudentSchedules = async (studentId) => {
      return await this.repository.getStudentSchedules(studentId);
    };
    // Get upcoming meetings for enrolled student
    this.getUpcomingMeetingsForStudent = async (studentId) => {
      return await this.repository.getUpcomingMeetingsForStudent(studentId);
    };
    // Get today's schedules with start and join links
    this.getTodaySchedules = async () => {
      return await this.repository.getTodaySchedules();
    };
    // Get finished meetings without recordings
    this.getFinishedMeetingsWithoutRecordings = async () => {
      return await this.repository.getFinishedMeetingsWithoutRecordings();
    };
    this.repository = repository;
  }
};
var batch_service_default = BatchService;

// src/models/EnrollmentAndStudentManagement/enrollments.model.ts
import mongoose, { Schema as Schema2 } from "mongoose";

// Utility function to calculate expire_date based on course pricing
var calculateExpireDateFromPricing = (pricing, purchaseDate = new Date()) => {
  try {
    if (!pricing || !pricing.duration || !pricing.durationType) {
      console.log("Missing pricing fields:", {
        hasPricing: !!pricing,
        duration: pricing?.duration,
        durationType: pricing?.durationType
      });
      return undefined;
    }

    const duration = typeof pricing.duration === "string" 
      ? parseInt(pricing.duration, 10) 
      : pricing.duration;
      
    if (isNaN(duration) || duration <= 0) {
      console.log("Invalid duration:", duration);
      return undefined;
    }

    const expireDate = new Date(purchaseDate);
    const durationType = String(pricing.durationType).toLowerCase().trim();

    console.log("Calculating expire_date:", { duration, durationType, purchaseDate });

    switch (durationType) {
      case "daily":
        expireDate.setDate(expireDate.getDate() + duration);
        break;
      case "weekly":
        expireDate.setDate(expireDate.getDate() + (duration * 7));
        break;
      case "monthly":
        expireDate.setMonth(expireDate.getMonth() + duration);
        break;
      default:
        console.log("Unknown duration type:", durationType);
        return undefined;
    }

    console.log("Calculated expire_date result:", expireDate);
    return expireDate;
  } catch (error) {
    console.error("Error in calculateExpireDateFromPricing:", error);
    logger_default.error("Error calculating expire_date: " + error);
    return undefined;
  }
};

// Legacy function for pricing plans (if they exist)
var calculateExpireDate2 = calculateExpireDateFromPricing;

var enrollmentSchema = new Schema2({
  student_id: {
    type: Schema2.Types.ObjectId,
    ref: "Profile",
    required: true
  },
  course_id: {
    type: Schema2.Types.ObjectId,
    ref: "Course",
    required: true
  },
  pricing_plan_id: {
    type: Schema2.Types.ObjectId,
    ref: "PricingPlan",
    required: false
  },
  status: {
    type: String,
    required: true,
    default: "pending",
    enum: ["pending", "active", "completed", "cancelled", "suspended"]
  },
  payment_status: {
    type: String,
    required: true,
    default: "pending",
    enum: ["pending", "paid", "failed", "refunded"]
  },
  payment_intent_id: {
    type: String,
    required: false
  },
  payment_id: {
    type: String,
    required: false
  },
  expire_date: {
    type: Date,
    required: false
  }
}, {
  timestamps: true,
  // This automatically adds createdAt and updatedAt fields
  collection: "enrollments"
});
enrollmentSchema.index({ student_id: 1 });
enrollmentSchema.index({ pricing_plan_id: 1 });
enrollmentSchema.index({ status: 1 });
enrollmentSchema.index({ payment_status: 1 });
enrollmentSchema.index({ student_id: 1, course_id: 1 });
enrollmentSchema.virtual("course_details", {
  ref: "Course",
  localField: "course_id",
  foreignField: "_id",
  justOne: true
});
enrollmentSchema.virtual("student_details", {
  ref: "Profile",
  localField: "student_id",
  foreignField: "_id",
  justOne: true
});
enrollmentSchema.virtual("pricing_plan_details", {
  ref: "PricingPlan",
  localField: "pricing_plan_id",
  foreignField: "_id",
  justOne: true
});
enrollmentSchema.set("toJSON", { virtuals: true });
enrollmentSchema.set("toObject", { virtuals: true });
enrollmentSchema.pre("save", async function(next) {
  try {
    next();
  } catch (error) {
    console.error("Error in enrollment pre-save middleware:", error);
    next(error);
  }
});
enrollmentSchema.statics.findByStudent = function(studentId) {
  return this.find({ student_id: studentId }).populate("course_id").populate("pricing_plan_id").populate("student_id");
};
enrollmentSchema.statics.findByCourse = function(courseId) {
  return this.find({ course_id: courseId }).populate("student_id").populate("pricing_plan_id");
};
enrollmentSchema.statics.findActive = function() {
  return this.find({ status: "active" }).populate("student_id").populate("course_id").populate("pricing_plan_id");
};
enrollmentSchema.methods.activate = function() {
  this.status = "active";
  return this.save();
};
enrollmentSchema.methods.complete = function() {
  this.status = "completed";
  return this.save();
};
enrollmentSchema.methods.cancel = function() {
  this.status = "cancelled";
  return this.save();
};
enrollmentSchema.methods.updatePaymentStatus = function(status) {
  this.payment_status = status;
  return this.save();
};
var Enrollment = mongoose.model("Enrollment", enrollmentSchema);
var enrollments_model_default = Enrollment;

// src/repository/batch/batch.repository.ts
import mongoose2 from "mongoose";
var BatchRepository = class {
  async checkAvailableEmailForTheMeeting(startTime, endTime) {
    try {
      const availableEmails = [
        "support@pregnancy101.in",
        "rita@pregnancy101.in",
        "info@pregnancy101.in"
      ];
      const timeToMinutes = (timeStr) => {
        const [hours, minutes] = timeStr.split(":").map(Number);
        return hours * 60 + minutes;
      };
      const requestedStartTime = startTime.toTimeString().slice(0, 5);
      const requestedEndTime = endTime.toTimeString().slice(0, 5);
      const conflictingSchedules = await batch_schedules_default.find({
        $or: [
          // Meeting starts within existing meeting time
          {
            start_time: { $lte: requestedStartTime },
            end_time: { $gt: requestedStartTime }
          },
          // Meeting ends within existing meeting time  
          {
            start_time: { $lt: requestedEndTime },
            end_time: { $gte: requestedEndTime }
          },
          // Meeting completely encompasses existing meeting
          {
            start_time: { $gte: requestedStartTime },
            end_time: { $lte: requestedEndTime }
          },
          // Existing meeting completely encompasses requested meeting
          {
            start_time: { $lte: requestedStartTime },
            end_time: { $gte: requestedEndTime }
          }
        ]
      });
      const usedEmails = new Set(conflictingSchedules.map((schedule) => schedule.emailforTheMeeting));
      const availableEmail = availableEmails.find((email) => !usedEmails.has(email));
      if (!availableEmail) {
        logger_default.error("No available email found for the requested time slot");
        return new serviceResponse_default(false, 409, "No available email found for the requested time slot", { availableEmail: "" });
      }
      logger_default.info(`Available email found: ${availableEmail} for time slot ${startTime} - ${endTime}`);
      return new serviceResponse_default(true, 200, "Available email found", { availableEmail });
    } catch (error) {
      logger_default.error(`Error checking available email for meeting: ${error}`);
      return new serviceResponse_default(false, 500, "Internal server error", null);
    }
  }
  async createBatch(userId, batch) {
    const user = await profile_model_default.findById(userId);
    if (!user) {
      logger_default.error("User not found");
      return new serviceResponse_default(false, 404, "User not found", null);
    }
    if (user.role !== "admin") {
      logger_default.error("User is not an admin");
      return new serviceResponse_default(false, 403, "User is not an admin", null);
    }
    const newBatch = await batches_model_default.create(batch);
    if (!newBatch) {
      logger_default.error("Batch could not be created");
      return new serviceResponse_default(false, 400, "Batch could not be created", null);
    }
    const availableEmail = await this.checkAvailableEmailForTheMeeting(new Date(batch.start_date), new Date(batch.end_date));
    if (!availableEmail.success) {
      logger_default.error("No available email found for the requested time slot");
      return new serviceResponse_default(false, 409, "No available email found for the requested time slot", null);
    }
    newBatch.emailforTheMeeting = availableEmail.data.availableEmail;
    await newBatch.save();
    return new serviceResponse_default(true, 200, "Batch created successfully", { batch: newBatch });
  }
  async createBatchSchedule(userId, batchSchedule) {
    console.log("DEBUG: Repository - createBatchSchedule called");
    console.log("DEBUG: Repository - userId:", userId);
    console.log("DEBUG: Repository - batchSchedule:", batchSchedule);
    console.log("DEBUG: Repository - batch_id:", batchSchedule.batch_id);
    console.log("DEBUG: Repository - batch_id type:", typeof batchSchedule.batch_id);
    if (!mongoose2.Types.ObjectId.isValid(batchSchedule.batch_id.toString())) {
      logger_default.error("Invalid batch_id format");
      return new serviceResponse_default(false, 400, "Invalid batch_id format", null);
    }
    const user = await profile_model_default.findById(userId);
    if (!user) {
      logger_default.error("User not found");
      return new serviceResponse_default(false, 404, "User not found", null);
    }
    if (user.role !== "admin") {
      logger_default.error("User is not an admin");
      return new serviceResponse_default(false, 403, "User is not an admin", null);
    }
    console.log("DEBUG: Repository - Looking for batch with ID:", batchSchedule.batch_id);
    console.log("DEBUG: Repository - Looking for batch with ID:", batchSchedule.batch_id);
    const getBatchEmail = await batches_model_default.findById(batchSchedule.batch_id);
    const allBatches = await batches_model_default.find({}, "_id title");
    console.log("DEBUG: Repository - Sample existing batches:", allBatches);
    console.log("DEBUG: Repository - Found batch:", getBatchEmail);
    console.log("DEBUG: Repository - Batch email field:", getBatchEmail?.emailforTheMeeting);
    if (!getBatchEmail) {
      logger_default.error("Batch email not found");
      return new serviceResponse_default(false, 404, "Batch email not found", null);
    }
    if (!getBatchEmail.emailforTheMeeting) {
      console.log("DEBUG: Repository - Batch exists but emailforTheMeeting field is missing, using default");
      batchSchedule.emailforTheMeeting = `batch-${batchSchedule.batch_id}@edmingle.com`;
    } else {
      batchSchedule.emailforTheMeeting = getBatchEmail.emailforTheMeeting;
    }
    let newBatchSchedule;
    try {
      newBatchSchedule = await batch_schedules_default.create(batchSchedule);
      if (!newBatchSchedule) {
        logger_default.error("Batch schedule could not be created");
        return new serviceResponse_default(false, 400, "Batch schedule could not be created", null);
      }
      console.log("DEBUG: Repository - Schedule created successfully:", newBatchSchedule);
    } catch (error) {
      console.log("DEBUG: Repository - Error creating schedule:", error);
      if (error.code === 11e3) {
        logger_default.error("Schedule already exists for this batch and day");
        return new serviceResponse_default(false, 409, "Schedule already exists for this batch and day", null);
      }
      logger_default.error(`Error creating batch schedule:${error.message}`);
      return new serviceResponse_default(false, 400, `Error creating batch schedule: ${error.message}`, null);
    }
    const batch = await batches_model_default.findById(batchSchedule.batch_id);
    if (!batch) {
      logger_default.error("Batch not found");
      return new serviceResponse_default(false, 404, "Batch not found", null);
    }
    if (!batch.schedule) {
      batch.schedule = [];
    }
    batch.schedule.push(newBatchSchedule._id);
    await batch.save();
    return new serviceResponse_default(true, 200, "Batch schedule created successfully", { batchSchedule: newBatchSchedule });
  }
  async getBatchById(id) {
    const batch = await batches_model_default.findById(id).populate("course_id", "title").populate("trainer_id", "first_name last_name").populate("students", "first_name last_name email phone");
    if (!batch) {
      logger_default.error("Batch not found");
      return new serviceResponse_default(false, 404, "Batch not found", null);
    }
    return new serviceResponse_default(true, 200, "Batch found successfully", { batch });
  }
  async getBatchScheduleById(id) {
    const batchSchedule = await batch_schedules_default.findById(id);
    if (!batchSchedule) {
      logger_default.error("Batch schedule not found");
      return new serviceResponse_default(false, 404, "Batch schedule not found", null);
    }
    return new serviceResponse_default(true, 200, "Batch schedule found successfully", { batchSchedule });
  }
  async getBatchByCourseId(courseId) {
    const batch = await batches_model_default.find({ course_id: courseId });
    if (!batch || batch.length === 0) {
      logger_default.error("Batch not found");
      return new serviceResponse_default(false, 404, "Batch not found", null);
    }
    return new serviceResponse_default(true, 200, "Batch found successfully", { batch });
  }
  async getBatchScheduleByBatchId(batchId) {
    const batchSchedule = await batch_schedules_default.find({ batch_id: batchId });
    if (!batchSchedule || batchSchedule.length === 0) {
      logger_default.error("Batch schedule not found");
      return new serviceResponse_default(false, 404, "Batch schedule not found", null);
    }
    return new serviceResponse_default(true, 200, "Batch schedule found successfully", { batchSchedule });
  }
  async updateBatch(id, batch) {
    const updatedBatch = await batches_model_default.findByIdAndUpdate(id, batch, { new: true });
    if (!updatedBatch) {
      logger_default.error("Batch could not be updated");
      return new serviceResponse_default(false, 400, "Batch could not be updated", null);
    }
    return new serviceResponse_default(true, 200, "Batch updated successfully", { batch: updatedBatch });
  }
  async updateBatchSchedule(id, batchSchedule) {
    const updatedBatchSchedule = await batch_schedules_default.findByIdAndUpdate(id, batchSchedule, { new: true });
    if (!updatedBatchSchedule) {
      logger_default.error("Batch schedule could not be updated");
      return new serviceResponse_default(false, 400, "Batch schedule could not be updated", null);
    }
    return new serviceResponse_default(true, 200, "Batch schedule updated successfully", { batchSchedule: updatedBatchSchedule });
  }
  async deleteBatch(id) {
    try {
      const batchToDelete = await batches_model_default.findById(id);
      if (!batchToDelete) {
        logger_default.error("Batch not found for deletion");
        return new serviceResponse_default(false, 404, "Batch not found", null);
      }
      const assignedStudentsCount = batchToDelete.students ? batchToDelete.students.length : 0;
      logger_default.info(`Deleting batch ${id} with ${assignedStudentsCount} assigned students`);
      const deletedSchedules = await batch_schedules_default.deleteMany({ batch_id: id });
      logger_default.info(`Deleted ${deletedSchedules.deletedCount} schedules for batch ${id}`);
      const deletedMeetings = await meeting_model_default.deleteMany({ batch_id: id });
      logger_default.info(`Deleted ${deletedMeetings.deletedCount} zoom meetings for batch ${id}`);
      const deletedAttendance = await attendence_model_default.deleteMany({ batch_id: id });
      logger_default.info(`Deleted ${deletedAttendance.deletedCount} attendance records for batch ${id}`);
      const deletedBatch = await batches_model_default.findByIdAndDelete(id);
      if (!deletedBatch) {
        logger_default.error("Batch could not be deleted");
        return new serviceResponse_default(false, 400, "Batch could not be deleted", null);
      }
      const totalDeleted = deletedSchedules.deletedCount + deletedMeetings.deletedCount + deletedAttendance.deletedCount;
      logger_default.info(`Successfully deleted batch ${id} and ${totalDeleted} associated records (${deletedSchedules.deletedCount} schedules, ${deletedMeetings.deletedCount} meetings, ${deletedAttendance.deletedCount} attendance records). ${assignedStudentsCount} students were unassigned from this batch.`);
      return new serviceResponse_default(
        true,
        200,
        "Batch and all associated records deleted successfully",
        {
          batch: deletedBatch,
          deletedSchedulesCount: deletedSchedules.deletedCount,
          deletedMeetingsCount: deletedMeetings.deletedCount,
          deletedAttendanceCount: deletedAttendance.deletedCount,
          totalDeletedCount: totalDeleted,
          assignedStudentsCount
        }
      );
    } catch (error) {
      logger_default.error("Error deleting batch and related records: " + error);
      return new serviceResponse_default(false, 500, "Failed to delete batch and related records", null);
    }
  }
  async deleteBatchSchedule(id) {
    const deletedBatchSchedule = await batch_schedules_default.findByIdAndDelete(id);
    if (!deletedBatchSchedule) {
      logger_default.error("Batch schedule could not be deleted");
      return new serviceResponse_default(false, 400, "Batch schedule could not be deleted", null);
    }
    return new serviceResponse_default(true, 200, "Batch schedule deleted successfully", { batchSchedule: deletedBatchSchedule });
  }
  async getAllBatches() {
    const batches = await batches_model_default.find().populate("course_id", "title").populate("trainer_id", "first_name last_name").populate({
      path: "schedule",
      select: "day_of_week start_time end_time",
      options: { sort: { day_of_week: 1 } }
      // Sort by day of week
    });
    if (!batches) {
      logger_default.error("Error fetching batches");
      return new serviceResponse_default(false, 500, "Error fetching batches", null);
    }
    return new serviceResponse_default(true, 200, batches.length > 0 ? "Batches found successfully" : "No batches found", { batches });
  }
  async getAllBatchSchedules() {
    const batchSchedules = await batch_schedules_default.find();
    if (!batchSchedules) {
      logger_default.error("Error fetching batch schedules");
      return new serviceResponse_default(false, 500, "Error fetching batch schedules", null);
    }
    return new serviceResponse_default(true, 200, batchSchedules.length > 0 ? "Batch schedules found successfully" : "No batch schedules found", batchSchedules);
  }
  async getAllBatchesByCourseId(courseId) {
    const batches = await batches_model_default.find({ course_id: courseId }).populate("course_id", "title").populate("trainer_id", "first_name last_name").populate({
      path: "schedule",
      select: "day_of_week start_time end_time",
      options: { sort: { day_of_week: 1 } }
      // Sort by day of week
    });
    if (!batches) {
      logger_default.error("Error fetching batches");
      return new serviceResponse_default(false, 500, "Error fetching batches", null);
    }
    console.log("DEBUG: Repository - getAllBatchesByCourseId - Raw batches:", batches);
    console.log("DEBUG: Repository - First batch _id:", batches[0]?._id);
    console.log("DEBUG: Repository - First batch id:", batches[0]?.id);
    return new serviceResponse_default(true, 200, batches.length > 0 ? "Batches found successfully" : "No batches found", { batches });
  }
  async getAllBatchSchedulesByBatchId(batchId) {
    const batchSchedules = await batch_schedules_default.find({ batch_id: batchId }).populate({
      path: "batch_id",
      select: "title course_id",
      populate: {
        path: "course_id",
        select: "title"
      }
    });
    if (!batchSchedules || batchSchedules.length === 0) {
      logger_default.error("Batch schedules not found");
      return new serviceResponse_default(false, 404, "Batch schedules not found", null);
    }
    return new serviceResponse_default(true, 200, "Batch schedules found successfully", { batchSchedules });
  }
  async getAvailableStudentsForCourse(courseId) {
    try {
      logger_default.info(`Fetching available students for course: ${courseId}`);
      if (!courseId || courseId === "undefined" || courseId === "null") {
        logger_default.error(`Invalid courseId provided: ${courseId}`);
        return new serviceResponse_default(false, 400, "Invalid course ID provided", { students: [] });
      }
      const enrollments = await enrollments_model_default.find({
        course_id: courseId,
        payment_status: "paid"
      }).populate("student_id", "first_name last_name email phone");
      logger_default.info(`Found ${enrollments.length} paid enrollments for course ${courseId}`);
      if (enrollments && enrollments.length > 0) {
        enrollments.forEach((enrollment, index) => {
          logger_default.info(`Enrollment ${index}: ID=${enrollment._id}, student_id=${enrollment.student_id ? enrollment.student_id._id : "NULL"}`);
        });
      }
      if (!enrollments || enrollments.length === 0) {
        const allEnrollments = await enrollments_model_default.find({ course_id: courseId });
        logger_default.info(`Total enrollments for course ${courseId}: ${allEnrollments.length}`);
        if (allEnrollments.length > 0) {
          logger_default.info(`Enrollment statuses: ${allEnrollments.map((e) => e.payment_status).join(", ")}`);
        }
        return new serviceResponse_default(true, 200, "No enrolled students found for this course", { students: [] });
      }
      const batches = await batches_model_default.find({ course_id: courseId }).select("students");
      logger_default.info(`Found ${batches.length} batches for course ${courseId}`);
      const assignedStudentIds = /* @__PURE__ */ new Set();
      batches.forEach((batch) => {
        if (batch.students) {
          logger_default.info(`Batch ${batch._id} has ${batch.students.length} students assigned`);
          batch.students.forEach((studentId) => {
            assignedStudentIds.add(studentId.toString());
          });
        }
      });
      logger_default.info(`Total assigned student IDs: ${assignedStudentIds.size}`);
      const availableStudents = enrollments.filter((enrollment) => {
        if (!enrollment.student_id || !enrollment.student_id._id) {
          logger_default.warn(`Enrollment ${enrollment._id} has null or missing student_id, skipping`);
          return false;
        }
        const studentId = enrollment.student_id._id.toString();
        const isAssigned = assignedStudentIds.has(studentId);
        logger_default.info(`Student ${studentId} assigned: ${isAssigned}`);
        return !isAssigned;
      }).map((enrollment) => ({
        _id: enrollment.student_id._id.toString(),
        id: enrollment.student_id._id.toString(),
        first_name: enrollment.student_id.first_name || "Unknown",
        last_name: enrollment.student_id.last_name || "",
        email: enrollment.student_id.email || "N/A",
        phone: enrollment.student_id.phone || "N/A",
        enrollment_id: enrollment._id.toString(),
        payment_status: "paid"
      }));
      logger_default.info(`Available students after filtering: ${availableStudents.length}`);
      return new serviceResponse_default(
        true,
        200,
        availableStudents.length > 0 ? "Available students found successfully" : "All enrolled students are already assigned to batches",
        { students: availableStudents }
      );
    } catch (error) {
      logger_default.error("Error fetching available students: " + (error instanceof Error ? error.message : String(error)));
      return new serviceResponse_default(false, 500, "Error fetching available students", null);
    }
  }
  // Get student schedules for next class calculation
  async getStudentSchedules(studentId) {
    try {
      console.log("getStudentSchedules repository called with studentId:", studentId);
      const enrollments = await enrollments_model_default.find({
        student_id: studentId,
        payment_status: "paid"
      }).populate("course_id", "title description");
      console.log("Found enrollments for student:", enrollments.length);
      if (enrollments.length === 0) {
        return new serviceResponse_default(true, 200, "No enrollments found for student", {
          schedules: [],
          totalCount: 0
        });
      }
      const courseIds = enrollments.filter((enrollment) => enrollment.course_id && enrollment.course_id._id).map((enrollment) => enrollment.course_id._id);
      console.log("Course IDs from enrollments:", courseIds);
      if (courseIds.length === 0) {
        return new serviceResponse_default(true, 200, "No valid course enrollments found", {
          schedules: [],
          totalCount: 0
        });
      }
      const now = /* @__PURE__ */ new Date();
      const studentBatches = await batches_model_default.find({
        course_id: { $in: courseIds },
        $or: [
          { students: studentId },
          // Student is explicitly assigned to this batch
          { students: { $exists: false } },
          // Batch has no students assigned yet
          { students: { $size: 0 } }
          // Batch has empty students array
        ],
        start_date: { $lte: now },
        end_date: { $gte: now }
      }).populate("course_id", "title description");
      console.log("Found student batches (assigned + available):", studentBatches.length);
      if (studentBatches.length === 0) {
        return new serviceResponse_default(true, 200, "No batches found for student", {
          schedules: [],
          totalCount: 0
        });
      }
      const batchIds = studentBatches.map((batch) => batch._id);
      console.log("Batch IDs:", batchIds);
      const schedules = await batch_schedules_default.find({
        batch_id: { $in: batchIds }
      }).populate({
        path: "batch_id",
        select: "title course_id zoom_join_url zoom_meeting_id zoom_meeting_password",
        populate: {
          path: "course_id",
          select: "title"
        }
      });
      console.log("Found schedules for student batches:", schedules.length);
      console.log("Sample schedule:", schedules[0]);
      return new serviceResponse_default(true, 200, "Student schedules fetched successfully", {
        schedules,
        totalCount: schedules.length
      });
    } catch (error) {
      logger_default.error("Error fetching student schedules: " + error);
      return new serviceResponse_default(false, 500, "Failed to fetch student schedules", null);
    }
  }
  // Get upcoming batch schedule meetings for enrolled student
  async getUpcomingMeetingsForStudent(studentId) {
    try {
      console.log("getUpcomingMeetingsForStudent repository called with studentId:", studentId);
      const now = /* @__PURE__ */ new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const currentDayOfWeek = now.getDay();
      const currentTime = now.toTimeString().slice(0, 5);
      const enrollments = await enrollments_model_default.find({
        student_id: studentId,
        payment_status: "paid"
      }).populate("course_id", "title description");
      console.log("Found enrollments for student:", enrollments.length);
      if (enrollments.length === 0) {
        return new serviceResponse_default(true, 200, "No enrollments found for student", {
          upcomingMeetings: [],
          totalCount: 0
        });
      }
      const courseIds = enrollments.map((enrollment) => enrollment.course_id._id);
      const liveBatches = await batches_model_default.find({
        course_id: { $in: courseIds },
        start_date: { $lte: now },
        end_date: { $gte: now }
      }).populate("course_id", "title description");
      if (liveBatches.length === 0) {
        return new serviceResponse_default(true, 200, "No live batches found", {
          upcomingMeetings: [],
          totalCount: 0
        });
      }
      const batchIds = liveBatches.map((batch) => batch._id);
      const schedules = await batch_schedules_default.find({
        batch_id: { $in: batchIds }
      }).populate({
        path: "batch_id",
        select: "title course_id zoom_join_url zoom_meeting_id",
        populate: {
          path: "course_id",
          select: "title"
        }
      });
      console.log("Found schedules:", schedules.length);
      const upcomingMeetings = schedules.filter((schedule) => {
        const scheduleDay = schedule.day_of_week;
        const scheduleTime = schedule.start_time;
        if (scheduleDay > currentDayOfWeek) {
          return true;
        }
        if (scheduleDay === currentDayOfWeek && scheduleTime > currentTime) {
          return true;
        }
        return false;
      });
      upcomingMeetings.sort((a, b) => {
        if (a.day_of_week !== b.day_of_week) {
          return a.day_of_week - b.day_of_week;
        }
        return a.start_time.localeCompare(b.start_time);
      });
      console.log("Found upcoming meetings:", upcomingMeetings.length);
      return new serviceResponse_default(true, 200, "Upcoming meetings fetched successfully", {
        upcomingMeetings,
        totalCount: upcomingMeetings.length
      });
    } catch (error) {
      logger_default.error("Error fetching upcoming meetings for student: " + error);
      return new serviceResponse_default(false, 500, "Failed to fetch upcoming meetings", null);
    }
  }
  // Get today's schedules with start and join links
  async getTodaySchedules() {
    try {
      const now = /* @__PURE__ */ new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const currentDayOfWeek = now.getDay();
      logger_default.info(`Fetching schedules for day of week: ${currentDayOfWeek} (${this.getDayName(currentDayOfWeek)})`);
      const todaySchedules = await batch_schedules_default.find({
        day_of_week: currentDayOfWeek
      }).populate({
        path: "batch_id",
        select: "title course_id zoom_join_url zoom_start_url zoom_meeting_id zoom_meeting_password emailforTheMeeting start_date end_date",
        populate: {
          path: "course_id",
          select: "title description"
        }
      });
      logger_default.info(`Found ${todaySchedules.length} schedules for today`);
      const activeTodaySchedules = todaySchedules.filter((schedule) => {
        const batch = schedule.batch_id;
        if (!batch) return false;
        let batchStartDate;
        let batchEndDate;
        if (typeof batch.start_date === "string") {
          const [batchStartYear, batchStartMonth, batchStartDay] = batch.start_date.split("-").map(Number);
          batchStartDate = new Date(batchStartYear, batchStartMonth - 1, batchStartDay);
        } else {
          batchStartDate = new Date(batch.start_date);
          batchStartDate.setHours(0, 0, 0, 0);
        }
        if (typeof batch.end_date === "string") {
          const [batchEndYear, batchEndMonth, batchEndDay] = batch.end_date.split("-").map(Number);
          batchEndDate = new Date(batchEndYear, batchEndMonth - 1, batchEndDay);
        } else {
          batchEndDate = new Date(batch.end_date);
          batchEndDate.setHours(0, 0, 0, 0);
        }
        const todayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const isActive = todayDate >= batchStartDate && todayDate <= batchEndDate;
        logger_default.info(`Batch ${batch.title}: Start: ${batchStartDate.toISOString()}, End: ${batchEndDate.toISOString()}, Today: ${todayDate.toISOString()}, Active: ${isActive}`);
        return isActive;
      });
      logger_default.info(`Found ${activeTodaySchedules.length} active schedules for today`);
      const formattedSchedules = activeTodaySchedules.map((schedule) => {
        const batch = schedule.batch_id;
        const course = batch?.course_id;
        return {
          _id: schedule._id,
          batch_id: schedule.batch_id._id,
          batch_title: batch?.title || "Unknown Batch",
          course_title: course?.title || "Unknown Course",
          course_description: course?.description || "",
          day_of_week: schedule.day_of_week,
          day_name: this.getDayName(schedule.day_of_week),
          start_time: schedule.start_time,
          end_time: schedule.end_time,
          zoom_join_url: batch?.zoom_join_url || null,
          zoom_start_url: batch?.zoom_start_url || null,
          zoom_meeting_id: batch?.zoom_meeting_id || null,
          zoom_meeting_password: batch?.zoom_meeting_password || null,
          emailforTheMeeting: batch?.emailforTheMeeting || schedule.emailforTheMeeting || null,
          batch_start_date: batch?.start_date,
          batch_end_date: batch?.end_date
        };
      });
      formattedSchedules.sort((a, b) => a.start_time.localeCompare(b.start_time));
      return new serviceResponse_default(
        true,
        200,
        formattedSchedules.length > 0 ? "Today's schedules found successfully" : "No schedules found for today",
        { schedules: formattedSchedules }
      );
    } catch (error) {
      logger_default.error("Error fetching today's schedules: " + (error instanceof Error ? error.message : String(error)));
      return new serviceResponse_default(false, 500, "Error fetching today's schedules", null);
    }
  }
  // Helper method to get day name from day of week number
  getDayName(dayOfWeek) {
    const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    return days[dayOfWeek] || "Unknown";
  }
  // Get finished and ongoing meetings without recordings for manual fetch
  async getFinishedMeetingsWithoutRecordings() {
    try {
      const now = /* @__PURE__ */ new Date();
      const currentDayOfWeek = now.getDay();
      const currentTime = now.toTimeString().slice(0, 5);
      const allSchedules = await batch_schedules_default.find({
        day_of_week: currentDayOfWeek
      }).populate({
        path: "batch_id",
        populate: [
          { path: "course_id", select: "title" },
          { path: "trainer_id", select: "first_name last_name" }
        ]
      });
      const meetings = [];
      for (const schedule of allSchedules) {
        const batch = schedule.batch_id;
        if (!batch || !batch.zoom_meeting_id) {
          continue;
        }
        // Don't skip if batch already has recording - allow replacing it
        const scheduleStartTime = schedule.start_time;
        const scheduleEndTime = schedule.end_time;
        let meetingStatus = null;
        let meetingEndDate = null;
        let hoursSinceEnd = 0;
        if (scheduleStartTime <= currentTime && scheduleEndTime > currentTime) {
          meetingStatus = "ongoing";
          meetingEndDate = new Date(now);
          const [endHours, endMinutes] = scheduleEndTime.split(":").map(Number);
          meetingEndDate.setHours(endHours, endMinutes, 0, 0);
        } else if (scheduleEndTime <= currentTime) {
          meetingStatus = "finished";
          meetingEndDate = new Date(now);
          const [endHours, endMinutes] = scheduleEndTime.split(":").map(Number);
          meetingEndDate.setHours(endHours, endMinutes, 0, 0);
          hoursSinceEnd = (now.getTime() - meetingEndDate.getTime()) / (1000 * 60 * 60);
        } else {
          continue;
        }
        if (meetingStatus && meetingEndDate) {
          meetings.push({
            batchId: batch._id.toString(),
            batchTitle: batch.title,
            courseName: batch.course_id?.title || "N/A",
            trainerName: batch.trainer_id ? `${batch.trainer_id.first_name} ${batch.trainer_id.last_name}` : "N/A",
            scheduleId: schedule._id.toString(),
            dayOfWeek: schedule.day_of_week,
            dayName: this.getDayName(schedule.day_of_week),
            startTime: schedule.start_time,
            endTime: schedule.end_time,
            meetingEndDate: meetingEndDate.toISOString(),
            hoursSinceEnd,
            zoomMeetingId: batch.zoom_meeting_id,
            status: meetingStatus,
            canFetch: meetingStatus === "ongoing" || (meetingStatus === "finished" && hoursSinceEnd >= 1)
          });
        }
      }
      meetings.sort((a, b) => {
        if (a.status !== b.status) {
          return a.status === "ongoing" ? -1 : 1;
        }
        return new Date(b.meetingEndDate).getTime() - new Date(a.meetingEndDate).getTime();
      });
      return new serviceResponse_default(true, 200, "Meetings fetched successfully", {
        meetings,
        totalCount: meetings.length
      });
    } catch (error) {
      logger_default.error("Error fetching meetings: " + (error instanceof Error ? error.message : String(error)));
      return new serviceResponse_default(false, 500, "Error fetching meetings", null);
    }
  }
};
var batch_repository_default = new BatchRepository();

// src/controller/batch.controller.ts
var BatchController = class {
  constructor() {
    this.repository = batch_repository_default;
    this.service = new batch_service_default(this.repository);
    // Batch CRUD Operations
    this.createBatch = asynchandler_default(async (req, res) => {
      const userId = req.User?.userId;
      const batchData = req.body;
      if (!req.User) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      if (!batchData.course_id || !batchData.title || !batchData.start_date || !batchData.end_date || !batchData.max_students) {
        logger_default.error("Required fields missing: course_id, title, start_date, end_date, max_students");
        return res.status(400).json(new asyncError_default(400, "Required fields missing: course_id, title, start_date, end_date, max_students", []));
      }
      const [startYear, startMonth, startDay] = batchData.start_date.split("-").map(Number);
      const [endYear, endMonth, endDay] = batchData.end_date.split("-").map(Number);
      const startDateOnly = new Date(startYear, startMonth - 1, startDay);
      const endDateOnly = new Date(endYear, endMonth - 1, endDay);
      const now = /* @__PURE__ */ new Date();
      const todayOnly = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      logger_default.info(`Date validation - Input: ${batchData.start_date}, Parsed: ${startDateOnly.toISOString()}, Today: ${todayOnly.toISOString()}, Comparison: ${startDateOnly < todayOnly}`);
      if (startDateOnly < todayOnly) {
        logger_default.error("Start date must be today or in the future");
        return res.status(400).json(new asyncError_default(400, "Start date must be today or in the future", []));
      }
      if (endDateOnly <= startDateOnly) {
        logger_default.error("End date must be after start date");
        return res.status(400).json(new asyncError_default(400, "End date must be after start date", []));
      }
      if (batchData.max_students < 1 || batchData.max_students > 1e3) {
        logger_default.error("Maximum students must be between 1 and 1000");
        return res.status(400).json(new asyncError_default(400, "Maximum students must be between 1 and 1000", []));
      }
      const createBatchResponse = await this.service.createBatch(userId, batchData);
      if (!createBatchResponse?.success) {
        logger_default.error("Batch could not be created");
        return res.status(createBatchResponse.status).json(new asyncError_default(createBatchResponse.status, createBatchResponse.message, []));
      }
      return res.status(createBatchResponse.status).json(new asyncResponse_default(createBatchResponse.status, createBatchResponse.message, createBatchResponse.data));
    });
    this.getBatchById = asynchandler_default(async (req, res) => {
      const { id } = req.params;
      if (!id) {
        logger_default.error("Batch ID is required");
        return res.status(400).json(new asyncError_default(400, "Batch ID is required", []));
      }
      const getBatchResponse = await this.service.getBatchById(id);
      if (!getBatchResponse?.success) {
        logger_default.error("Batch could not be retrieved");
        return res.status(getBatchResponse.status).json(new asyncError_default(getBatchResponse.status, getBatchResponse.message, []));
      }
      return res.status(getBatchResponse.status).json(new asyncResponse_default(getBatchResponse.status, getBatchResponse.message, getBatchResponse.data));
    });
    this.updateBatch = asynchandler_default(async (req, res) => {
      const { id } = req.params;
      const userId = req.User?.userId;
      const batchData = req.body;
      if (!req.User) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      if (!id) {
        logger_default.error("Batch ID is required");
        return res.status(400).json(new asyncError_default(400, "Batch ID is required", []));
      }
      if (batchData.start_date && batchData.end_date) {
        const [startYear, startMonth, startDay] = batchData.start_date.split("-").map(Number);
        const [endYear, endMonth, endDay] = batchData.end_date.split("-").map(Number);
        const startDateOnly = new Date(startYear, startMonth - 1, startDay);
        const endDateOnly = new Date(endYear, endMonth - 1, endDay);
        const now = /* @__PURE__ */ new Date();
        const todayOnly = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        logger_default.info(`Date validation (update) - Input: ${batchData.start_date}, Parsed: ${startDateOnly.toISOString()}, Today: ${todayOnly.toISOString()}, Comparison: ${startDateOnly < todayOnly}`);
        if (startDateOnly < todayOnly) {
          logger_default.error("Start date must be today or in the future");
          return res.status(400).json(new asyncError_default(400, "Start date must be today or in the future", []));
        }
        if (endDateOnly <= startDateOnly) {
          logger_default.error("End date must be after start date");
          return res.status(400).json(new asyncError_default(400, "End date must be after start date", []));
        }
      }
      if (batchData.max_students && (batchData.max_students < 1 || batchData.max_students > 1e3)) {
        logger_default.error("Maximum students must be between 1 and 1000");
        return res.status(400).json(new asyncError_default(400, "Maximum students must be between 1 and 1000", []));
      }
      const updateBatchResponse = await this.service.updateBatch(id, batchData);
      if (!updateBatchResponse?.success) {
        logger_default.error("Batch could not be updated");
        return res.status(updateBatchResponse.status).json(new asyncError_default(updateBatchResponse.status, updateBatchResponse.message, []));
      }
      return res.status(updateBatchResponse.status).json(new asyncResponse_default(updateBatchResponse.status, updateBatchResponse.message, updateBatchResponse.data));
    });
    this.deleteBatch = asynchandler_default(async (req, res) => {
      const { id } = req.params;
      const userId = req.User?.userId;
      if (!req.User) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      if (!id) {
        logger_default.error("Batch ID is required");
        return res.status(400).json(new asyncError_default(400, "Batch ID is required", []));
      }
      const deleteBatchResponse = await this.service.deleteBatch(id);
      if (!deleteBatchResponse?.success) {
        logger_default.error("Batch could not be deleted");
        return res.status(deleteBatchResponse.status).json(new asyncError_default(deleteBatchResponse.status, deleteBatchResponse.message, []));
      }
      return res.status(deleteBatchResponse.status).json(new asyncResponse_default(deleteBatchResponse.status, deleteBatchResponse.message, deleteBatchResponse.data));
    });
    this.getAllBatches = asynchandler_default(async (req, res) => {
      const getAllBatchesResponse = await this.service.getAllBatches();
      if (!getAllBatchesResponse?.success) {
        logger_default.error("Batches could not be retrieved");
        return res.status(getAllBatchesResponse.status).json(new asyncError_default(getAllBatchesResponse.status, getAllBatchesResponse.message, []));
      }
      const batches = getAllBatchesResponse.data?.batches || [];
      return res.status(getAllBatchesResponse.status).json(new asyncResponse_default(getAllBatchesResponse.status, getAllBatchesResponse.message, batches));
    });
    this.getBatchesByCourseId = asynchandler_default(async (req, res) => {
      const { courseId } = req.params;
      if (!courseId) {
        logger_default.error("Course ID is required");
        return res.status(400).json(new asyncError_default(400, "Course ID is required", []));
      }
      const getBatchesResponse = await this.service.getAllBatchesByCourseId(courseId);
      if (!getBatchesResponse?.success) {
        logger_default.error("Batches could not be retrieved");
        return res.status(getBatchesResponse.status).json(new asyncError_default(getBatchesResponse.status, getBatchesResponse.message, []));
      }
      const batches = getBatchesResponse.data?.batches || [];
      console.log("DEBUG: Controller - getBatchesByCourseId - Response batches:", batches);
      console.log("DEBUG: Controller - First batch _id:", batches[0]?._id);
      console.log("DEBUG: Controller - First batch id:", batches[0]?.id);
      return res.status(getBatchesResponse.status).json(new asyncResponse_default(getBatchesResponse.status, getBatchesResponse.message, batches));
    });
    // Batch Schedule CRUD Operations
    this.createBatchSchedule = asynchandler_default(async (req, res) => {
      const userId = req.User?.userId;
      const scheduleData = req.body;
      console.log("DEBUG: Backend - Received request body:", req.body);
      console.log("DEBUG: Backend - scheduleData:", scheduleData);
      console.log("DEBUG: Backend - userId:", userId);
      if (!req.User) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      if (!scheduleData.batch_id || scheduleData.day_of_week === void 0 || !scheduleData.start_time || !scheduleData.end_time) {
        logger_default.error("Required fields missing: batch_id, day_of_week, start_time, end_time");
        return res.status(400).json(new asyncError_default(400, "Required fields missing: batch_id, day_of_week, start_time, end_time", []));
      }
      if (scheduleData.day_of_week < 0 || scheduleData.day_of_week > 6) {
        logger_default.error("Day of week must be between 0 (Sunday) and 6 (Saturday)");
        return res.status(400).json(new asyncError_default(400, "Day of week must be between 0 (Sunday) and 6 (Saturday)", []));
      }
      const timeRegex = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;
      if (!timeRegex.test(scheduleData.start_time) || !timeRegex.test(scheduleData.end_time)) {
        logger_default.error("Time must be in HH:MM format (24-hour)");
        return res.status(400).json(new asyncError_default(400, "Time must be in HH:MM format (24-hour)", []));
      }
      const [startHour, startMin] = scheduleData.start_time.split(":").map(Number);
      const [endHour, endMin] = scheduleData.end_time.split(":").map(Number);
      const startMinutes = startHour * 60 + startMin;
      const endMinutes = endHour * 60 + endMin;
      if (endMinutes <= startMinutes) {
        logger_default.error("End time must be after start time");
        return res.status(400).json(new asyncError_default(400, "End time must be after start time", []));
      }
      const createScheduleResponse = await this.service.createBatchSchedule(userId, scheduleData);
      if (!createScheduleResponse?.success) {
        logger_default.error("Batch schedule could not be created");
        return res.status(createScheduleResponse.status).json(new asyncError_default(createScheduleResponse.status, createScheduleResponse.message, []));
      }
      return res.status(createScheduleResponse.status).json(new asyncResponse_default(createScheduleResponse.status, createScheduleResponse.message, createScheduleResponse.data));
    });
    this.getBatchScheduleById = asynchandler_default(async (req, res) => {
      const { id } = req.params;
      if (!id) {
        logger_default.error("Schedule ID is required");
        return res.status(400).json(new asyncError_default(400, "Schedule ID is required", []));
      }
      const getScheduleResponse = await this.service.getBatchScheduleById(id);
      if (!getScheduleResponse?.success) {
        logger_default.error("Batch schedule could not be retrieved");
        return res.status(getScheduleResponse.status).json(new asyncError_default(getScheduleResponse.status, getScheduleResponse.message, []));
      }
      return res.status(getScheduleResponse.status).json(new asyncResponse_default(getScheduleResponse.status, getScheduleResponse.message, getScheduleResponse.data));
    });
    this.updateBatchSchedule = asynchandler_default(async (req, res) => {
      const { id } = req.params;
      const userId = req.User?.userId;
      const scheduleData = req.body;
      if (!req.User) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      if (!id) {
        logger_default.error("Schedule ID is required");
        return res.status(400).json(new asyncError_default(400, "Schedule ID is required", []));
      }
      if (scheduleData.day_of_week !== void 0 && (scheduleData.day_of_week < 0 || scheduleData.day_of_week > 6)) {
        logger_default.error("Day of week must be between 0 (Sunday) and 6 (Saturday)");
        return res.status(400).json(new asyncError_default(400, "Day of week must be between 0 (Sunday) and 6 (Saturday)", []));
      }
      const timeRegex = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;
      if (scheduleData.start_time && !timeRegex.test(scheduleData.start_time)) {
        logger_default.error("Start time must be in HH:MM format (24-hour)");
        return res.status(400).json(new asyncError_default(400, "Start time must be in HH:MM format (24-hour)", []));
      }
      if (scheduleData.end_time && !timeRegex.test(scheduleData.end_time)) {
        logger_default.error("End time must be in HH:MM format (24-hour)");
        return res.status(400).json(new asyncError_default(400, "End time must be in HH:MM format (24-hour)", []));
      }
      if (scheduleData.start_time && scheduleData.end_time) {
        const [startHour, startMin] = scheduleData.start_time.split(":").map(Number);
        const [endHour, endMin] = scheduleData.end_time.split(":").map(Number);
        const startMinutes = startHour * 60 + startMin;
        const endMinutes = endHour * 60 + endMin;
        if (endMinutes <= startMinutes) {
          logger_default.error("End time must be after start time");
          return res.status(400).json(new asyncError_default(400, "End time must be after start time", []));
        }
      }
      const updateScheduleResponse = await this.service.updateBatchSchedule(id, scheduleData);
      if (!updateScheduleResponse?.success) {
        logger_default.error("Batch schedule could not be updated");
        return res.status(updateScheduleResponse.status).json(new asyncError_default(updateScheduleResponse.status, updateScheduleResponse.message, []));
      }
      return res.status(updateScheduleResponse.status).json(new asyncResponse_default(updateScheduleResponse.status, updateScheduleResponse.message, updateScheduleResponse.data));
    });
    this.deleteBatchSchedule = asynchandler_default(async (req, res) => {
      const { id } = req.params;
      const userId = req.User?.userId;
      if (!req.User) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      if (!id) {
        logger_default.error("Schedule ID is required");
        return res.status(400).json(new asyncError_default(400, "Schedule ID is required", []));
      }
      const deleteScheduleResponse = await this.service.deleteBatchSchedule(id);
      if (!deleteScheduleResponse?.success) {
        logger_default.error("Batch schedule could not be deleted");
        return res.status(deleteScheduleResponse.status).json(new asyncError_default(deleteScheduleResponse.status, deleteScheduleResponse.message, []));
      }
      return res.status(deleteScheduleResponse.status).json(new asyncResponse_default(deleteScheduleResponse.status, deleteScheduleResponse.message, deleteScheduleResponse.data));
    });
    this.getAllBatchSchedules = asynchandler_default(async (req, res) => {
      const getAllSchedulesResponse = await this.service.getAllBatchSchedules();
      if (!getAllSchedulesResponse?.success) {
        logger_default.error("Batch schedules could not be retrieved");
        return res.status(getAllSchedulesResponse.status).json(new asyncError_default(getAllSchedulesResponse.status, getAllSchedulesResponse.message, []));
      }
      const schedules = getAllSchedulesResponse.data || [];
      return res.status(getAllSchedulesResponse.status).json(new asyncResponse_default(getAllSchedulesResponse.status, getAllSchedulesResponse.message, schedules));
    });
    this.getBatchSchedulesByBatchId = asynchandler_default(async (req, res) => {
      const { batchId } = req.params;
      if (!batchId) {
        logger_default.error("Batch ID is required");
        return res.status(400).json(new asyncError_default(400, "Batch ID is required", []));
      }
      const getSchedulesResponse = await this.service.getAllBatchSchedulesByBatchId(batchId);
      if (!getSchedulesResponse?.success) {
        logger_default.error("Batch schedules could not be retrieved");
        return res.status(getSchedulesResponse.status).json(new asyncError_default(getSchedulesResponse.status, getSchedulesResponse.message, []));
      }
      return res.status(getSchedulesResponse.status).json(new asyncResponse_default(getSchedulesResponse.status, getSchedulesResponse.message, getSchedulesResponse.data));
    });
    this.getAvailableStudentsForCourse = asynchandler_default(async (req, res) => {
      const { courseId } = req.params;
      if (!courseId) {
        logger_default.error("Course ID is required");
        return res.status(400).json(new asyncError_default(400, "Course ID is required", []));
      }
      const getStudentsResponse = await this.service.getAvailableStudentsForCourse(courseId);
      if (!getStudentsResponse?.success) {
        logger_default.error("Available students could not be retrieved");
        return res.status(getStudentsResponse.status).json(new asyncError_default(getStudentsResponse.status, getStudentsResponse.message, []));
      }
      return res.status(getStudentsResponse.status).json(new asyncResponse_default(getStudentsResponse.status, getStudentsResponse.message, getStudentsResponse.data));
    });
    // Get student schedules for next class calculation
    this.getStudentSchedules = asynchandler_default(async (req, res) => {
      const userDetails = req.User;
      if (!userDetails) {
        logger_default.error("Student not authenticated");
        return res.status(401).json(new asyncError_default(401, "Student not authenticated", []));
      }
      console.log("getStudentSchedules controller called for user:", userDetails.userId);
      const schedulesResponse = await this.service.getStudentSchedules(userDetails.userId);
      console.log("Student schedules service result:", schedulesResponse);
      return res.status(schedulesResponse.status).json(new asyncResponse_default(schedulesResponse.status, schedulesResponse.message, schedulesResponse.data));
    });
    // Get upcoming meetings for enrolled student
    this.getUpcomingMeetingsForStudent = asynchandler_default(async (req, res) => {
      const userDetails = req.User;
      if (!userDetails) {
        logger_default.error("Student not authenticated");
        return res.status(401).json(new asyncError_default(401, "Student not authenticated", []));
      }
      console.log("getUpcomingMeetingsForStudent controller called for user:", userDetails.userId);
      const upcomingMeetingsResponse = await this.service.getUpcomingMeetingsForStudent(userDetails.userId);
      console.log("Upcoming meetings service result:", upcomingMeetingsResponse);
      return res.status(upcomingMeetingsResponse.status).json(new asyncResponse_default(upcomingMeetingsResponse.status, upcomingMeetingsResponse.message, upcomingMeetingsResponse.data));
    });
    // Get today's schedules with start and join links
    this.getTodaySchedules = asynchandler_default(async (req, res) => {
      logger_default.info("Getting today's schedules");
      const getTodaySchedulesResponse = await this.service.getTodaySchedules();
      if (!getTodaySchedulesResponse?.success) {
        logger_default.error("Today's schedules could not be retrieved");
        return res.status(getTodaySchedulesResponse.status).json(new asyncError_default(getTodaySchedulesResponse.status, getTodaySchedulesResponse.message, []));
      }
      return res.status(getTodaySchedulesResponse.status).json(new asyncResponse_default(getTodaySchedulesResponse.status, getTodaySchedulesResponse.message, getTodaySchedulesResponse.data));
    });
    // Manual trigger for testing automation
    this.triggerAutomation = asynchandler_default(async (req, res) => {
      const userId = req.User?.userId;
      if (!req.User) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      const user = await profile_model_default.findById(userId);
      if (!user || user.role !== "admin") {
        logger_default.error("User is not an admin");
        return res.status(403).json(new asyncError_default(403, "Admin access required", []));
      }
      try {
        const { default: ZoomAutomationService } = await import("./zoomAutomations.service-JSPHOFW5.js");
        logger_default.info("Manual automation trigger requested by admin");
        await ZoomAutomationService.manualTriggerMeetingCreation();
        await ZoomAutomationService.manualTriggerRecordingFetch();
        logger_default.info("Manual automation trigger completed");
        return res.status(200).json(new asyncResponse_default(200, "Automation triggered successfully", {
          message: "Automation has been manually triggered. Check logs for details.",
          timestamp: (/* @__PURE__ */ new Date()).toISOString()
        }));
      } catch (error) {
        logger_default.error(`Error triggering automation: ${error}`);
        return res.status(500).json(new asyncError_default(500, "Failed to trigger automation", []));
      }
    });
    this.getFinishedMeetingsWithoutRecordings = asynchandler_default(async (req, res) => {
      const userId = req.User?.userId;
      if (!req.User) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      const user = await profile_model_default.findById(userId);
      if (!user || user.role !== "admin") {
        logger_default.error("User is not an admin");
        return res.status(403).json(new asyncError_default(403, "Admin access required", []));
      }
      const response = await this.service.getFinishedMeetingsWithoutRecordings();
      if (!response?.success) {
        logger_default.error("Finished meetings could not be retrieved");
        return res.status(response.status).json(new asyncError_default(response.status, response.message, []));
      }
      return res.status(response.status).json(new asyncResponse_default(response.status, response.message, response.data));
    });
    this.manuallyFetchRecording = asynchandler_default(async (req, res) => {
      const userId = req.User?.userId;
      const { batchId } = req.params;
      if (!req.User) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      if (!batchId) {
        logger_default.error("Batch ID is required");
        return res.status(400).json(new asyncError_default(400, "Batch ID is required", []));
      }
      const user = await profile_model_default.findById(userId);
      if (!user || user.role !== "admin") {
        logger_default.error("User is not an admin");
        return res.status(403).json(new asyncError_default(403, "Admin access required", []));
      }
      try {
        const batchResponse = await this.service.getBatchById(batchId);
        if (!batchResponse?.success || !batchResponse.data) {
          logger_default.error("Batch not found");
          return res.status(404).json(new asyncError_default(404, "Batch not found", []));
        }
        const batch = batchResponse.data?.batch || batchResponse.data;
        if (!batch) {
          logger_default.error("Batch data is null or undefined");
          return res.status(404).json(new asyncError_default(404, "Batch data not found", []));
        }
        logger_default.info(`Fetching recording for batch ${batchId}, zoom_meeting_id: ${batch.zoom_meeting_id || "NOT SET"}`);
        if (!batch.zoom_meeting_id) {
          logger_default.error(`Batch ${batchId} does not have a Zoom meeting ID`);
          return res.status(400).json(new asyncError_default(400, "Batch does not have a Zoom meeting ID", []));
        }
        if (batch.zoom_meeting_recording_url) {
          logger_default.info(`Batch ${batchId} already has recording URL (${batch.zoom_meeting_recording_url}), will replace with new one`);
        }
        const { default: ZoomService } = await import("./zoom.service-JSPHOFW5.js").catch(() => {
          // Fallback if the chunk name is different
          return import("@/services/zoom/zoom.service");
        });
        const tokenResponse = await ZoomService.getAccessToken();
        if (!tokenResponse?.success || !tokenResponse.data?.access_token) {
          logger_default.error("Failed to get Zoom access token");
          return res.status(500).json(new asyncError_default(500, "Failed to get Zoom access token", []));
        }
        const recordingResponse = await ZoomService.getZoomMeetingRecordingLink(
          batch.zoom_meeting_id,
          tokenResponse.data.access_token,
          batchId
        );
        if (recordingResponse?.success) {
          logger_default.info(`Successfully fetched recording for batch ${batchId}`);
          return res.status(200).json(new asyncResponse_default(200, "Recording fetched successfully", {
            message: "Recording has been fetched and saved",
            recordingUrl: recordingResponse.data
          }));
        } else {
          logger_default.error(`Failed to fetch recording: ${recordingResponse?.message}`);
          return res.status(recordingResponse?.status || 500).json(
            new asyncError_default(recordingResponse?.status || 500, recordingResponse?.message || "Failed to fetch recording", [])
          );
        }
      } catch (error) {
        logger_default.error(`Error manually fetching recording: ${error}`);
        return res.status(500).json(new asyncError_default(500, "Failed to fetch recording", []));
      }
    });
  }
};
var batch_controller_default = new BatchController();

// src/routes/batch/batch.routes.ts
var router2 = express2.Router();
router2.post("/create-batch", auth_middleware_default, batch_controller_default.createBatch);
router2.get("/batch-by-id/:id", batch_controller_default.getBatchById);
router2.put("/update-batch/:id", auth_middleware_default, batch_controller_default.updateBatch);
router2.delete("/delete-batch/:id", auth_middleware_default, batch_controller_default.deleteBatch);
router2.get("/all-batches", batch_controller_default.getAllBatches);
router2.get("/batches-by-courseid/:courseId", batch_controller_default.getBatchesByCourseId);
router2.get("/available-students/:courseId", auth_middleware_default, batch_controller_default.getAvailableStudentsForCourse);
router2.post("/create-batchschedule", auth_middleware_default, batch_controller_default.createBatchSchedule);
router2.get("/batchscheduled-by-id/:id", batch_controller_default.getBatchScheduleById);
router2.put("/update-batchschedule/:id", auth_middleware_default, batch_controller_default.updateBatchSchedule);
router2.delete("/delete-batchschedule/:id", auth_middleware_default, batch_controller_default.deleteBatchSchedule);
router2.get("/all-batchschedules", batch_controller_default.getAllBatchSchedules);
router2.get("/all-batchschedule-by-batchid/:batchId", batch_controller_default.getBatchSchedulesByBatchId);
router2.get("/student/schedules", auth_middleware_default, batch_controller_default.getStudentSchedules);
router2.get("/student/upcoming-meetings", auth_middleware_default, batch_controller_default.getUpcomingMeetingsForStudent);
router2.get("/today-schedules", batch_controller_default.getTodaySchedules);
router2.post("/trigger-automation", auth_middleware_default, batch_controller_default.triggerAutomation);
router2.get("/finished-meetings", auth_middleware_default, batch_controller_default.getFinishedMeetingsWithoutRecordings);
router2.post("/fetch-recording/:batchId", auth_middleware_default, batch_controller_default.manuallyFetchRecording);
var batch_routes_default = router2;

// src/routes/category/category.routes.ts
import express3 from "express";

// src/services/Courses/category.service.ts
var CategoryService = class {
  constructor(repository) {
    this.createCategoryService = async (name, description, userId) => {
      return await this.repository.createCategory(name, description, userId);
    };
    this.getAllCategoriesService = async (afterId) => {
      return await this.repository.getAllCategories(afterId);
    };
    this.getCategoryByIdService = async (id) => {
      return await this.repository.getCategoryById(id);
    };
    this.deleteCategoryService = async (id, userId) => {
      return await this.repository.deleteCategory(id, userId);
    };
    this.updateCategoryService = async (id, userId, name, description) => {
      return await this.repository.updateCategory(id, userId, name, description);
    };
    this.repository = repository;
  }
};
var category_service_default = CategoryService;

// src/models/Courses/categories.model.ts
import { model as model2, Schema as Schema3 } from "mongoose";
var categorySchema = new Schema3({
  name: {
    type: String,
    required: true,
    trim: true,
    maxLength: [100, "Category name must be less than 100 characters long"]
  },
  description: {
    type: String,
    required: false,
    trim: true,
    maxLength: [500, "Description must be less than 500 characters long"]
  },
  courses: [{
    type: Schema3.Types.ObjectId,
    ref: "Course"
  }]
}, {
  timestamps: true
});
categorySchema.index({ name: 1 }, { unique: true });
var Category = model2("Category", categorySchema);
var categories_model_default = Category;

// src/repository/Course/category.repository.ts
var CategoryRepository = class {
  constructor() {
    this.createCategory = async (name, description, userId) => {
      const checkProfile = await profile_model_default.findById(userId).select("role");
      if (!checkProfile) {
        logger_default.error("Profile not found");
        return new serviceResponse_default(false, 404, "Profile not found", null);
      }
      if (checkProfile.role !== "admin") {
        logger_default.error("User is not an admin");
        return new serviceResponse_default(false, 403, "User is not an admin", null);
      }
      const category = await categories_model_default.create({ name, description });
      if (!category) {
        logger_default.error("Category could not be created");
        return new serviceResponse_default(false, 500, "Category could not be created", null);
      }
      return new serviceResponse_default(true, 200, "Category created successfully", { category });
    };
    this.getAllCategories = async (afterId) => {
      let getCategories = [];
      if (!afterId) {
        getCategories = await categories_model_default.find().sort({ _id: -1 }).limit(10);
      } else {
        getCategories = await categories_model_default.find({ _id: { $gt: afterId } }).sort({ _id: -1 }).limit(10);
      }
      if (!getCategories || getCategories.length === 0) {
        logger_default.error("Categories could not be fetched");
        return new serviceResponse_default(false, 404, "Categories not found", null);
      }
      return new serviceResponse_default(true, 200, "Categories fetched successfully", { categories: getCategories });
    };
    this.getCategoryById = async (id) => {
      const getCategory = await categories_model_default.findById(id);
      if (!getCategory) {
        logger_default.error("Category not found");
        return new serviceResponse_default(false, 404, "Category not found", null);
      }
      return new serviceResponse_default(true, 200, "Category fetched successfully", { category: getCategory });
    };
    this.deleteCategory = async (id, userId) => {
      const checkProfile = await profile_model_default.findById(userId).select("role");
      if (!checkProfile) {
        logger_default.error("Profile not found");
        return new serviceResponse_default(false, 404, "Profile not found", null);
      }
      if (checkProfile.role !== "admin") {
        logger_default.error("User is not an admin");
        return new serviceResponse_default(false, 403, "User is not an admin", null);
      }
      const deleteCategory = await categories_model_default.findByIdAndDelete(id);
      if (!deleteCategory) {
        logger_default.error("Category could not be deleted");
        return new serviceResponse_default(false, 500, "Category could not be deleted", null);
      }
      return new serviceResponse_default(true, 200, "Category deleted successfully", null);
    };
    this.updateCategory = async (id, userId, name, description) => {
      const checkProfile = await profile_model_default.findById(userId).select("role");
      if (!checkProfile) {
        logger_default.error("Profile not found");
        return new serviceResponse_default(false, 404, "Profile not found", null);
      }
      if (checkProfile.role !== "admin") {
        logger_default.error("User is not an admin");
        return new serviceResponse_default(false, 403, "User is not an admin", null);
      }
      const getCategory = await categories_model_default.findById(id);
      if (!getCategory) {
        logger_default.error("Category not found");
        return new serviceResponse_default(false, 404, "Category not found", null);
      }
      if (name) {
        getCategory.name = name;
      }
      if (description) {
        getCategory.description = description;
      }
      const updateCategory = await getCategory.save();
      if (!updateCategory) {
        logger_default.error("Category could not be updated");
        return new serviceResponse_default(false, 500, "Category could not be updated", null);
      }
      return new serviceResponse_default(true, 200, "Category updated successfully", { category: updateCategory });
    };
  }
};
var category_repository_default = CategoryRepository;

// src/controller/category.controller.ts
var CategoryController = class {
  constructor() {
    this.repository = new category_repository_default();
    this.service = new category_service_default(this.repository);
    this.createCategory = asynchandler_default(async (req, res) => {
      const userId = req.User?.userId;
      const { name, description } = req.body;
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      if (!name || !description) {
        logger_default.error("All fields are required");
        return res.status(400).json(new asyncError_default(400, "All fields are required", []));
      }
      const createCategoryResponse = await this.service.createCategoryService(name, description, userId);
      if (!createCategoryResponse?.success) {
        logger_default.error("Category could not be created");
        return res.status(createCategoryResponse.status).json(new asyncError_default(createCategoryResponse.status, createCategoryResponse.message, []));
      }
      return res.status(createCategoryResponse.status).json(new asyncResponse_default(createCategoryResponse.status, createCategoryResponse.message, createCategoryResponse.data));
    });
    this.getAllCategories = asynchandler_default(async (req, res) => {
      const afterId = req.nextTokenForCategory?.index?.toString();
      const getAllCategoriesResponse = await this.service.getAllCategoriesService(afterId);
      if (!getAllCategoriesResponse?.success) {
        logger_default.error("Categories could not be fetched");
        return res.status(getAllCategoriesResponse.status).json(new asyncError_default(getAllCategoriesResponse.status, getAllCategoriesResponse.message, []));
      }
      let nextTokenStr = null;
      if (getAllCategoriesResponse.data?.categories && getAllCategoriesResponse.data.categories.length > 0) {
        const lastCategory = getAllCategoriesResponse.data.categories[getAllCategoriesResponse.data.categories.length - 1];
        const nextToken = new NextTokens(lastCategory._id);
        nextTokenStr = nextToken.generateNextToken();
      }
      return res.status(getAllCategoriesResponse.status).json(new asyncResponse_default(
        getAllCategoriesResponse.status,
        getAllCategoriesResponse.message,
        {
          ...getAllCategoriesResponse.data,
          nextToken: nextTokenStr
        }
      ));
    });
    this.getCategoryById = asynchandler_default(async (req, res) => {
      const id = req.params.id;
      const getCategoryByIdResponse = await this.service.getCategoryByIdService(id);
      if (!getCategoryByIdResponse?.success) {
        logger_default.error("Category could not be fetched");
        return res.status(getCategoryByIdResponse.status).json(new asyncError_default(getCategoryByIdResponse.status, getCategoryByIdResponse.message, []));
      }
      return res.status(getCategoryByIdResponse.status).json(new asyncResponse_default(getCategoryByIdResponse.status, getCategoryByIdResponse.message, getCategoryByIdResponse.data));
    });
    this.deleteCategory = asynchandler_default(async (req, res) => {
      const id = req.body.id || req.params.id;
      const userId = req.User?.userId;
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      const deleteCategoryResponse = await this.service.deleteCategoryService(id, userId);
      if (!deleteCategoryResponse?.success) {
        logger_default.error("Category could not be deleted");
        return res.status(deleteCategoryResponse.status).json(new asyncError_default(deleteCategoryResponse.status, deleteCategoryResponse.message, []));
      }
      return res.status(deleteCategoryResponse.status).json(new asyncResponse_default(deleteCategoryResponse.status, deleteCategoryResponse.message, deleteCategoryResponse.data));
    });
    this.updateCategory = asynchandler_default(async (req, res) => {
      const id = req.params.id;
      const userId = req.User?.userId;
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      const { name, description } = req.body;
      const updateCategoryResponse = await this.service.updateCategoryService(id, userId, name, description);
      if (!updateCategoryResponse?.success) {
        logger_default.error("Category could not be updated");
        return res.status(updateCategoryResponse.status).json(new asyncError_default(updateCategoryResponse.status, updateCategoryResponse.message, []));
      }
      return res.status(updateCategoryResponse.status).json(new asyncResponse_default(updateCategoryResponse.status, updateCategoryResponse.message, updateCategoryResponse.data));
    });
  }
};
var category_controller_default = new CategoryController();

// src/middleware/NextToken/nextTokenForCategory.middleware.ts
var nextTokenMiddlewareForCategory = async (req, res, next) => {
  const token = req.query.nextToken;
  if (!token) {
    req.nextTokenForCategory = void 0;
    next();
    return;
  }
  const nextTokens = new NextTokens(void 0, token);
  const verifiedToken = nextTokens.verifyNextToken();
  if (!verifiedToken) {
    req.nextTokenForCategory = void 0;
    next();
    return;
  }
  req.nextTokenForCategory = verifiedToken;
  next();
};
var nextTokenForCategory_middleware_default = nextTokenMiddlewareForCategory;

// src/routes/category/category.routes.ts
var router3 = express3.Router();
router3.post("/create-category", auth_middleware_default, category_controller_default.createCategory);
router3.get("/all-categories", nextTokenForCategory_middleware_default, category_controller_default.getAllCategories);
router3.get("/category-by-id/:id", category_controller_default.getCategoryById);
router3.delete("/delete-category", auth_middleware_default, category_controller_default.deleteCategory);
router3.put("/update-category/:id", auth_middleware_default, category_controller_default.updateCategory);
var category_routes_default = router3;

// src/routes/course/course.routes.ts
import express4 from "express";

// src/services/Courses/courses.service.ts
var CoursesService = class {
  constructor(repository) {
    this.createCourseService = async (userId, title, description, image_url, duration_hours, created_by, category, is_published, types, trainers, price, who_is_suitable_for, program_structure) => {
      return await this.repository.createCourse(userId, title, description, image_url, duration_hours, created_by, category, is_published, types, trainers, price, who_is_suitable_for, program_structure);
    };
    this.getAllCoursesService = async (afterId, userId) => {
      return await this.repository.getAllCourses(afterId, userId);
    };
    this.getCourseByIdService = async (id, userId) => {
      return await this.repository.getCourseById(id, userId);
    };
    this.updateCourseService = async (id, userId, title, description, image_url, duration_hours, is_published, types, trainers, price, who_is_suitable_for, program_structure) => {
      return await this.repository.updateCourse(id, userId, title, description, image_url, duration_hours, is_published, types, trainers, price, who_is_suitable_for, program_structure);
    };
    this.deleteCourseService = async (id, userId) => {
      return await this.repository.deleteCourse(id, userId);
    };
    this.getCourseDeletionSummaryService = async (id) => {
      return await this.repository.getCourseDeletionSummary(id);
    };
    this.repository = repository;
  }
};
var courses_service_default = CoursesService;

// src/models/Courses/course.model.ts
import { model as model3, Schema as Schema4 } from "mongoose";
var PricingSchema = new Schema4({
  duration: {
    type: Number,
    required: true,
    min: [1, "Duration must be at least 1"],
    max: [365, "Duration cannot exceed 365"]
  },
  durationType: {
    type: String,
    required: true,
    enum: ["daily", "weekly", "monthly"],
    default: "monthly"
  },
  amount: {
    type: Number,
    required: true,
    min: [0, "Amount must be non-negative"]
  }
});
var courseSchema = new Schema4({
  title: {
    type: String,
    required: true,
    trim: true,
    maxLength: [200, "Course title must be less than 200 characters long"]
  },
  description: {
    type: String,
    required: true,
    trim: true,
    maxLength: [2e3, "Description must be less than 2000 characters long"]
  },
  image_url: {
    type: String,
    required: false,
    trim: true,
    validate: {
      validator: function(v) {
        if (!v) return true;
        return /^https?:\/\/.+\.(jpg|jpeg|png|gif|webp)$/i.test(v);
      },
      message: "Image URL must be a valid URL ending with an image extension"
    }
  },
  duration_hours: {
    type: Number,
    required: true,
    min: [1, "Duration must be at least 1 hour"],
    max: [1e3, "Duration cannot exceed 1000 hours"]
  },
  created_by: {
    type: Schema4.Types.ObjectId,
    required: false,
    ref: "Profile"
  },
  category: {
    type: Schema4.Types.ObjectId,
    required: false,
    ref: "Category"
  },
  is_published: {
    type: Boolean,
    required: true,
    default: false
  },
  curriculums: {
    type: [Schema4.Types.ObjectId],
    required: false,
    ref: "Curriculum"
  },
  trainers: {
    type: [Schema4.Types.ObjectId],
    required: false,
    ref: "Profile"
  },
  types: {
    type: String,
    required: true,
    enum: ["live", "video"],
    default: "live"
  },
  price: {
    type: [PricingSchema],
    required: false,
    default: []
  },
  who_is_suitable_for: {
    type: String,
    required: false,
    trim: true,
    maxLength: [5e3, "Who is it suitable for must be less than 5000 characters long"]
  },
  program_structure: {
    type: String,
    required: false,
    trim: true,
    maxLength: [1e4, "Program structure must be less than 10000 characters long"]
  }
}, {
  timestamps: true
});
courseSchema.index({ title: 1 });
courseSchema.index({ created_by: 1 });
courseSchema.index({ category: 1 });
courseSchema.index({ is_published: 1 });
courseSchema.index({ types: 1 });
var Course = model3("Course", courseSchema);
var course_model_default = Course;

// src/models/Payments/pricing_plans.model.ts
var pricingPlanSchema = new Schema2({
  course_id: {
    type: Schema2.Types.ObjectId,
    ref: "Course",
    required: true
  },
  name: {
    type: String,
    required: true,
    trim: true
  },
  price: {
    type: Number,
    required: true,
    min: 0
  },
  currency: {
    type: String,
    required: true,
    default: "INR",
    uppercase: true
  },
  is_active: {
    type: Boolean,
    default: true
  },
  expiry_duration: {
    type: String,
    required: false
  },
  expiry_unit: {
    type: String,
    required: false,
    enum: ["days", "weeks", "months", "years"]
  },
  type: {
    type: String,
    required: false,
    enum: ["one-time", "subscription", "installment"]
  }
}, {
  timestamps: true,
  collection: "pricing_plans"
});

pricingPlanSchema.index({ course_id: 1 });
pricingPlanSchema.index({ is_active: 1 });

var PricingPlan = mongoose.model("PricingPlan", pricingPlanSchema);
var pricing_plans_model_default = PricingPlan;

// src/models/Curriculum/curriculum.model.ts
import { model as model4, Schema as Schema5 } from "mongoose";
var curriculumSchema = new Schema5({
  course_id: {
    type: Schema5.Types.ObjectId,
    required: true,
    ref: "Course"
  },
  name: {
    type: String,
    required: true,
    trim: true,
    maxLength: [200, "Curriculum name must be less than 200 characters long"]
  },
  created_from: {
    type: String,
    required: false,
    trim: true,
    maxLength: [100, "Created from must be less than 100 characters long"]
  },
  sections: [{
    type: Schema5.Types.ObjectId,
    ref: "CurriculumSection"
  }],
  sections_count: {
    type: Number,
    required: true,
    default: 0,
    min: [0, "Sections count cannot be negative"]
  },
  display: {
    type: String,
    required: true,
    enum: ["all", "trainer", "none"],
    default: "all"
  }
}, {
  timestamps: true
});
curriculumSchema.index({ course_id: 1 });
curriculumSchema.index({ name: 1 });
var Curriculum = model4("Curriculum", curriculumSchema);
var curriculum_model_default = Curriculum;

// src/models/Curriculum/curriculum_sections.model.ts
import { model as model5, Schema as Schema6 } from "mongoose";
var curriculumSectionSchema = new Schema6({
  curriculum_id: {
    type: Schema6.Types.ObjectId,
    required: true,
    ref: "Curriculum"
  },
  name: {
    type: String,
    required: true,
    trim: true,
    maxLength: [200, "Section name must be less than 200 characters long"]
  },
  description: {
    type: String,
    required: false,
    trim: true,
    maxLength: [1e3, "Description must be less than 1000 characters long"]
  },
  is_prerequisite: {
    type: Boolean,
    required: true,
    default: false
  },
  section_order: {
    type: Number,
    required: true,
    default: 0,
    min: [0, "Section order cannot be negative"]
  },
  materials: [{
    type: Schema6.Types.ObjectId,
    ref: "CurriculumMaterial"
  }],
  display: {
    type: String,
    required: true,
    enum: ["all", "trainer", "none"],
    default: "all"
  }
}, {
  timestamps: true
});
curriculumSectionSchema.index({ curriculum_id: 1 });
curriculumSectionSchema.index({ section_order: 1 });
curriculumSectionSchema.index({ curriculum_id: 1, section_order: 1 }, { unique: true });
var CurriculumSection = model5("CurriculumSection", curriculumSectionSchema);
var curriculum_sections_model_default = CurriculumSection;

// src/models/Curriculum/curriculum_materials.model.ts
import { model as model6, Schema as Schema7 } from "mongoose";
var curriculumMaterialSchema = new Schema7({
  section_id: {
    type: Schema7.Types.ObjectId,
    required: true,
    ref: "CurriculumSection"
  },
  title: {
    type: String,
    required: true,
    trim: true,
    maxLength: [200, "Material title must be less than 200 characters long"]
  },
  description: {
    type: String,
    required: false,
    trim: true,
    maxLength: [1e3, "Description must be less than 1000 characters long"]
  },
  type: {
    type: String,
    required: true,
    enum: ["video", "document", "quiz", "assignment", "reading", "exercise", "other"],
    trim: true
  },
  url: {
    type: String,
    required: false,
    trim: true,
    validate: {
      validator: function(v) {
        if (!v) return true;
        return /^https?:\/\/.+/.test(v);
      },
      message: "URL must be a valid HTTP/HTTPS URL"
    }
  },
  content: {
    type: String,
    required: false,
    trim: true,
    maxLength: [5e3, "Content must be less than 5000 characters long"]
  },
  is_required: {
    type: Boolean,
    required: true,
    default: false
  },
  material_order: {
    type: Number,
    required: true,
    default: 0,
    min: [0, "Material order cannot be negative"]
  },
  display: {
    type: String,
    required: true,
    enum: ["all", "trainer", "none"],
    default: "all"
  }
}, {
  timestamps: true
});
curriculumMaterialSchema.index({ section_id: 1 });
curriculumMaterialSchema.index({ type: 1 });
curriculumMaterialSchema.index({ material_order: 1 });
curriculumMaterialSchema.index({ section_id: 1, material_order: 1 }, { unique: true });
var CurriculumMaterial = model6("CurriculumMaterial", curriculumMaterialSchema);
var curriculum_materials_model_default = CurriculumMaterial;

// src/services/CascadeDelete/courseCascadeDelete.service.ts
var CourseCascadeDeleteService = class {
  /**
   * Performs cascade delete for a course and all its related data
   * @param courseId - The ID of the course to delete
   * @returns Promise<CascadeDeleteResult>
   */
  static async deleteCourseAndRelatedData(courseId) {
    const deletedCounts = {
      enrollments: 0,
      batchSchedules: 0,
      batches: 0,
      curriculumMaterials: 0,
      curriculumSections: 0,
      curriculums: 0
    };
    try {
      const course = await course_model_default.findById(courseId);
      if (!course) {
        return {
          success: false,
          deletedCounts,
          error: "Course not found"
        };
      }
      logger_default.info(`Starting cascade delete for course: ${courseId}`);
      const deletedEnrollments = await enrollments_model_default.deleteMany({ course_id: courseId });
      deletedCounts.enrollments = deletedEnrollments.deletedCount || 0;
      logger_default.info(`Deleted ${deletedCounts.enrollments} enrollments for course ${courseId}`);
      const courseBatches = await batches_model_default.find({ course_id: courseId });
      const batchIds = courseBatches.map((batch) => batch._id);
      logger_default.info(`Found ${batchIds.length} batches for course ${courseId}`);
      if (batchIds.length > 0) {
        const deletedSchedules = await batch_schedules_default.deleteMany({ batch_id: { $in: batchIds } });
        deletedCounts.batchSchedules = deletedSchedules.deletedCount || 0;
        logger_default.info(`Deleted ${deletedCounts.batchSchedules} batch schedules for course ${courseId}`);
      }
      const deletedBatches = await batches_model_default.deleteMany({ course_id: courseId });
      deletedCounts.batches = deletedBatches.deletedCount || 0;
      logger_default.info(`Deleted ${deletedCounts.batches} batches for course ${courseId}`);
      const courseCurriculums = await curriculum_model_default.find({ course_id: courseId });
      const curriculumIds = courseCurriculums.map((curriculum) => curriculum._id);
      logger_default.info(`Found ${curriculumIds.length} curriculums for course ${courseId}`);
      const curriculumSections = await curriculum_sections_model_default.find({ curriculum_id: { $in: curriculumIds } });
      const sectionIds = curriculumSections.map((section) => section._id);
      logger_default.info(`Found ${sectionIds.length} curriculum sections for course ${courseId}`);
      if (sectionIds.length > 0) {
        const deletedMaterials = await curriculum_materials_model_default.deleteMany({ section_id: { $in: sectionIds } });
        deletedCounts.curriculumMaterials = deletedMaterials.deletedCount || 0;
        logger_default.info(`Deleted ${deletedCounts.curriculumMaterials} curriculum materials for course ${courseId}`);
      }
      if (curriculumIds.length > 0) {
        const deletedSections = await curriculum_sections_model_default.deleteMany({ curriculum_id: { $in: curriculumIds } });
        deletedCounts.curriculumSections = deletedSections.deletedCount || 0;
        logger_default.info(`Deleted ${deletedCounts.curriculumSections} curriculum sections for course ${courseId}`);
      }
      const deletedCurriculums = await curriculum_model_default.deleteMany({ course_id: courseId });
      deletedCounts.curriculums = deletedCurriculums.deletedCount || 0;
      logger_default.info(`Deleted ${deletedCounts.curriculums} curriculums for course ${courseId}`);
      if (course.category) {
        await categories_model_default.findByIdAndUpdate(
          course.category,
          { $pull: { courses: courseId } },
          { new: true }
        );
        logger_default.info(`Removed course ${courseId} from category ${course.category}`);
      }
      if (course.trainers && course.trainers.length > 0) {
        await profile_model_default.updateMany(
          { _id: { $in: course.trainers } },
          { $pull: { courses: courseId } }
        );
        logger_default.info(`Removed course ${courseId} from ${course.trainers.length} trainers`);
      }
      const deletedCourse = await course_model_default.findByIdAndDelete(courseId);
      if (!deletedCourse) {
        logger_default.error("Course could not be deleted after cascade cleanup");
        return {
          success: false,
          deletedCounts,
          error: "Course could not be deleted after cleanup"
        };
      }
      logger_default.info(`Successfully completed cascade delete for course: ${courseId}`);
      return {
        success: true,
        deletedCounts
      };
    } catch (error) {
      logger_default.error(`Error during cascade delete for course ${courseId}: ${error}`);
      return {
        success: false,
        deletedCounts,
        error: `Error occurred during course deletion: ${error}`
      };
    }
  }
  /**
   * Gets a summary of what will be deleted for a course
   * @param courseId - The ID of the course
   * @returns Promise with counts of related data
   */
  static async getDeletionSummary(courseId) {
    try {
      const course = await course_model_default.findById(courseId);
      if (!course) {
        return null;
      }
      const enrollments = await enrollments_model_default.countDocuments({ course_id: courseId });
      const batches = await batches_model_default.find({ course_id: courseId });
      const batchIds = batches.map((batch) => batch._id);
      const batchSchedules = batchIds.length > 0 ? await batch_schedules_default.countDocuments({ batch_id: { $in: batchIds } }) : 0;
      const curriculums = await curriculum_model_default.find({ course_id: courseId });
      const curriculumIds = curriculums.map((curriculum) => curriculum._id);
      const curriculumSections = curriculumIds.length > 0 ? await curriculum_sections_model_default.find({ curriculum_id: { $in: curriculumIds } }) : [];
      const sectionIds = curriculumSections.map((section) => section._id);
      const curriculumMaterials = sectionIds.length > 0 ? await curriculum_materials_model_default.countDocuments({ section_id: { $in: sectionIds } }) : 0;
      return {
        course,
        counts: {
          enrollments,
          batches: batches.length,
          batchSchedules,
          curriculums: curriculums.length,
          curriculumSections: curriculumSections.length,
          curriculumMaterials
        }
      };
    } catch (error) {
      logger_default.error(`Error getting deletion summary for course ${courseId}: ${error}`);
      return null;
    }
  }
};
var courseCascadeDelete_service_default = CourseCascadeDeleteService;

// src/repository/Course/course.repository.ts
import { Types } from "mongoose";
var CourseRepository = class {
  constructor() {
    this.createCourse = async (userId, title, description, image_url, duration_hours, created_by, category, is_published, types, trainers, price, who_is_suitable_for, program_structure) => {
      const checkProfile = await profile_model_default.findById(userId).select("role");
      if (!checkProfile) {
        logger_default.error("Profile not found");
        return new serviceResponse_default(false, 404, "Profile not found", null);
      }
      if (checkProfile.role !== "admin") {
        logger_default.error("User is not an admin");
        return new serviceResponse_default(false, 403, "User is not an admin", null);
      }
      console.log("Create Course Repository - Creating course with:", {
        title,
        description,
        image_url,
        duration_hours,
        created_by,
        category,
        is_published,
        types,
        trainers,
        price
      });
      const course = await course_model_default.create({ title, description, image_url, duration_hours, created_by, category, is_published: is_published || false, types: types || "live", trainers: trainers || [], price: price || [], who_is_suitable_for: who_is_suitable_for || "", program_structure: program_structure || "" });
      if (!course) {
        logger_default.error("Course could not be created");
        return new serviceResponse_default(false, 500, "Course could not be created", null);
      }
      const updateCategory = await categories_model_default.findByIdAndUpdate(
        category,
        { $push: { courses: course._id } },
        { new: true }
      );
      if (!updateCategory) {
        logger_default.error("Category could not be updated");
        return new serviceResponse_default(false, 500, "Category could not be updated", null);
      }
      if (trainers && trainers.length > 0) {
        await profile_model_default.updateMany(
          { _id: { $in: trainers } },
          { $push: { courses: course._id } }
        );
      }
      return new serviceResponse_default(true, 200, "Course created successfully", { course });
    };
    this.getAllCourses = async (afterId, userId) => {
      let isAdmin = false;
      if (userId) {
        const userProfile = await profile_model_default.findById(userId).select("role");
        isAdmin = userProfile?.role === "admin";
      }
      let query = {};
      if (!isAdmin) {
        query.is_published = true;
      }
      let getCourses = [];
      if (!afterId) {
        getCourses = await course_model_default.find(query).populate("trainers", "_id first_name last_name").populate("category", "_id name").sort({ _id: -1 }).limit(10);
      } else {
        // For pagination with descending sort (_id: -1), use $lt (less than) to get older items
        query._id = { $lt: afterId };
        getCourses = await course_model_default.find(query).populate("trainers", "_id first_name last_name").populate("category", "_id name").sort({ _id: -1 }).limit(10);
      }
      if (!getCourses || getCourses.length === 0) {
        logger_default.info("No courses found for the given criteria");
        return new serviceResponse_default(true, 200, "No courses found", { courses: [] });
      }
      console.log("Get All Courses - Total courses found:", getCourses.length);
      console.log("Get All Courses - User is admin:", isAdmin);
      console.log("Get All Courses - User ID:", userId);
      console.log("Get All Courses - Query used:", query);
      console.log("Get All Courses - Sample course data:", getCourses[0] ? {
        _id: getCourses[0]._id,
        title: getCourses[0].title,
        types: getCourses[0].types,
        duration_hours: getCourses[0].duration_hours,
        is_published: getCourses[0].is_published
      } : "No courses found");
      return new serviceResponse_default(true, 200, "Courses fetched successfully", { courses: getCourses });
    };
    this.getCourseById = async (id, userId) => {
      let isAdmin = false;
      if (userId) {
        const userProfile = await profile_model_default.findById(userId).select("role");
        isAdmin = userProfile?.role === "admin";
      }
      const getCourse = await course_model_default.findById(id).populate("category", "_id name").populate("created_by", "_id first_name last_name").populate("trainers", "_id first_name last_name").populate({
        path: "curriculums",
        populate: {
          path: "sections",
          populate: {
            path: "materials",
            model: "CurriculumMaterial"
          }
        }
      });
      if (getCourse && getCourse.curriculums) {
        console.log("Course curriculums count:", getCourse.curriculums.length);
        console.log("Course curriculums data:", getCourse.curriculums.map((c) => ({
          _id: c._id,
          name: c.name,
          display: c.display
        })));
        const curriculumIds = getCourse.curriculums.map((c) => c._id.toString());
        const uniqueIds = [...new Set(curriculumIds)];
        if (curriculumIds.length !== uniqueIds.length) {
          console.log("Duplicate curriculum IDs found, deduplicating...");
          await course_model_default.findByIdAndUpdate(id, {
            $set: {
              curriculums: uniqueIds.map((id2) => new Types.ObjectId(id2))
            }
          });
          console.log("Course curriculums deduplicated");
        }
      }
      if (!getCourse) {
        logger_default.error("Course not found");
        return new serviceResponse_default(false, 404, "Course not found", null);
      }
      if (!isAdmin && !getCourse.is_published) {
        logger_default.error("Course not found - draft course accessed by non-admin user");
        return new serviceResponse_default(false, 404, "Course not found", null);
      }
      console.log("Get Course By ID - Course found:", {
        _id: getCourse._id,
        title: getCourse.title,
        is_published: getCourse.is_published,
        user_is_admin: isAdmin,
        user_id: userId
      });
      return new serviceResponse_default(true, 200, "Course fetched successfully", { course: getCourse });
    };
    this.updateCourse = async (id, userId, title, description, image_url, duration_hours, is_published, types, trainers, price, who_is_suitable_for, program_structure) => {
      const checkProfile = await profile_model_default.findById(userId).select("role");
      if (!checkProfile) {
        logger_default.error("Profile not found");
        return new serviceResponse_default(false, 404, "Profile not found", null);
      }
      if (checkProfile.role !== "admin") {
        logger_default.error("User is not an admin");
        return new serviceResponse_default(false, 403, "User is not an admin", null);
      }
      const getCourse = await course_model_default.findById(id);
      if (!getCourse) {
        logger_default.error("Course not found");
        return new serviceResponse_default(false, 404, "Course not found", null);
      }
      if (title) {
        getCourse.title = title;
      }
      if (description) {
        getCourse.description = description;
      }
      if (image_url) {
        getCourse.image_url = image_url;
      }
      if (duration_hours) {
        getCourse.duration_hours = duration_hours;
      }
      if (is_published !== void 0) {
        getCourse.is_published = is_published;
      }
      if (types !== void 0) {
        console.log("Update Course Repository - Setting types:", types);
        getCourse.types = types;
      }
      if (price !== void 0) {
        console.log("Update Course Repository - Setting price:", price);
        getCourse.price = price;
      }
      if (who_is_suitable_for !== void 0) {
        console.log("Update Course Repository - Setting who_is_suitable_for:", who_is_suitable_for);
        getCourse.who_is_suitable_for = who_is_suitable_for;
      }
      if (program_structure !== void 0) {
        console.log("Update Course Repository - Setting program_structure:", program_structure);
        getCourse.program_structure = program_structure;
      }
      if (trainers !== void 0) {
        console.log("Update Course Repository - Updating trainers:", trainers);
        const currentTrainers = getCourse.trainers || [];
        const trainersToRemove = currentTrainers.filter((trainerId) => !trainers.includes(trainerId));
        if (trainersToRemove.length > 0) {
          await profile_model_default.updateMany(
            { _id: { $in: trainersToRemove } },
            { $pull: { courses: id } }
          );
        }
        const trainersToAdd = trainers.filter((trainerId) => !currentTrainers.includes(trainerId));
        if (trainersToAdd.length > 0) {
          await profile_model_default.updateMany(
            { _id: { $in: trainersToAdd } },
            { $push: { courses: id } }
          );
        }
        getCourse.trainers = trainers;
      }
      const updateCourse = await getCourse.save();
      if (!updateCourse) {
        logger_default.error("Course could not be updated");
        return new serviceResponse_default(false, 500, "Course could not be updated", null);
      }
      return new serviceResponse_default(true, 200, "Course updated successfully", { course: updateCourse });
    };
    this.deleteCourse = async (id, userId) => {
      const checkProfile = await profile_model_default.findById(userId).select("role");
      if (!checkProfile) {
        logger_default.error("Profile not found");
        return new serviceResponse_default(false, 404, "Profile not found", null);
      }
      if (checkProfile.role !== "admin") {
        logger_default.error("User is not an admin");
        return new serviceResponse_default(false, 403, "User is not an admin", null);
      }
      const result = await courseCascadeDelete_service_default.deleteCourseAndRelatedData(id);
      if (!result.success) {
        logger_default.error(`Failed to delete course ${id}: ${result.error}`);
        return new serviceResponse_default(false, 500, result.error || "Course could not be deleted", null);
      }
      logger_default.info(`Successfully deleted course ${id} and related data: ${JSON.stringify(result.deletedCounts)}`);
      return new serviceResponse_default(true, 200, "Course and all related data deleted successfully", null);
    };
    this.getCourseDeletionSummary = async (id) => {
      const summary = await courseCascadeDelete_service_default.getDeletionSummary(id);
      if (!summary) {
        logger_default.error("Course not found for deletion summary");
        return new serviceResponse_default(false, 404, "Course not found", null);
      }
      return new serviceResponse_default(true, 200, "Deletion summary retrieved successfully", summary);
    };
  }
};
var course_repository_default = CourseRepository;

// src/services/cloudinary/cloudinary.ts
import { v2 as cloudinary } from "cloudinary";
import fs from "fs";
var uploadToCloudinary = async (fileInput, mimeType) => {
  cloudinary.config({
    cloud_name: env.cloud_name,
    api_key: env.api_key,
    api_secret: env.api_secret
  });
  const uploadOptions = typeof fileInput === "string" ? { resource_type: "auto" } : {
    resource_type: "auto",
    folder: "course-images"
    // Optional: organize uploads
  };
  let dataUri;
  if (typeof fileInput === "string") {
    dataUri = fileInput;
  } else {
    const format = mimeType || "image/jpeg";
    dataUri = `data:${format};base64,${fileInput.toString("base64")}`;
  }
  const uploadResult = await cloudinary.uploader.upload(
    dataUri,
    uploadOptions
  ).catch((error) => {
    logger_default.error(`Cloudinary upload error: ${error}`);
    return null;
  });
  if (typeof fileInput === "string" && fs.existsSync(fileInput)) {
    fs.unlinkSync(fileInput);
  }
  return uploadResult?.url;
};
var cloudinary_default = uploadToCloudinary;

// src/utils/displayFilter.ts
function filterByDisplay(items, userRole) {
  if (userRole === "admin") {
    return items;
  }
  return items.filter((item) => {
    if (item.display === "all") {
      return true;
    }
    if (item.display === "trainer") {
      return userRole === "trainer";
    }
    if (item.display === "none") {
      return false;
    }
    return true;
  });
}
function shouldShowItem(item, userRole) {
  if (userRole === "admin") {
    return true;
  }
  if (item.display === "all") {
    return true;
  }
  if (item.display === "trainer") {
    return userRole === "trainer";
  }
  if (item.display === "none") {
    return false;
  }
  return true;
}
function filterCurriculumHierarchy(curriculum, userRole) {
  if (!shouldShowItem(curriculum, userRole)) {
    return null;
  }
  if (curriculum.sections) {
    const filteredSections = curriculum.sections.filter((section) => shouldShowItem(section, userRole)).map((section) => {
      if (section.materials) {
        const filteredMaterials = section.materials.filter(
          (material) => shouldShowItem(material, userRole)
        );
        return {
          ...section,
          materials: filteredMaterials
        };
      }
      return section;
    });
    return {
      ...curriculum,
      sections: filteredSections
    };
  }
  return curriculum;
}

// src/controller/course.controller.ts
var CourseController = class {
  constructor() {
    this.repository = new course_repository_default();
    this.service = new courses_service_default(this.repository);
    this.createCourse = asynchandler_default(async (req, res) => {
      const userId = req.User?.userId;
      const { title, description, duration_hours, category, is_published, types, trainers: trainersString, price, who_is_suitable_for, program_structure } = req.body;
      let trainers = [];
      if (trainersString) {
        try {
          trainers = JSON.parse(trainersString);
        } catch (error) {
          console.error("Error parsing trainers:", error);
          trainers = [];
        }
      }
      let parsedPrice = [];
      if (price) {
        try {
          parsedPrice = JSON.parse(price);
        } catch (error) {
          console.error("Error parsing price:", error);
          parsedPrice = [];
        }
      }
      console.log("Create Course Controller - Received data:", {
        title,
        description,
        duration_hours,
        category,
        is_published,
        types,
        trainers,
        price: parsedPrice
      });
      const fileData = req.file;
      if (!req.User) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      if (!title || !description || !fileData || !duration_hours || !category) {
        logger_default.error("All fields are required");
        return res.status(400).json(new asyncError_default(400, "All fields are required", []));
      }
      const fileInput = fileData.buffer || fileData.path;
      const image_url = await cloudinary_default(fileInput, fileData.mimetype);
      if (!image_url) {
        logger_default.error("Image could not be uploaded");
        return res.status(400).json(new asyncError_default(400, "Image could not be uploaded", []));
      }
      const createCourseResponse = await this.service.createCourseService(userId, title, description, image_url, duration_hours, userId, category, is_published, types, trainers, parsedPrice, who_is_suitable_for, program_structure);
      if (!createCourseResponse?.success) {
        logger_default.error("Course could not be created");
        return res.status(createCourseResponse.status).json(new asyncError_default(createCourseResponse.status, createCourseResponse.message, []));
      }
      return res.status(createCourseResponse.status).json(new asyncResponse_default(createCourseResponse.status, createCourseResponse.message, createCourseResponse.data));
    });
    this.getAllCourses = asynchandler_default(async (req, res) => {
      let afterId = req.nextTokenForCourse?.index?.toString();
      const userId = req.User?.userId;
      console.log("Get All Courses Controller - User ID:", userId);
      console.log("Get All Courses Controller - User object:", req.User);
      const getAllCoursesResponse = await this.service.getAllCoursesService(afterId, userId);
      if (!getAllCoursesResponse?.success) {
        logger_default.error("Courses could not be fetched");
        return res.status(getAllCoursesResponse.status).json(new asyncError_default(getAllCoursesResponse.status, getAllCoursesResponse.message, []));
      }
      let nextTokenStr = null;
      if (getAllCoursesResponse.data?.courses && getAllCoursesResponse.data.courses.length > 0) {
        const lastCourse = getAllCoursesResponse.data.courses[getAllCoursesResponse.data.courses.length - 1];
        const nextToken = new NextTokens(lastCourse._id);
        nextTokenStr = nextToken.generateNextToken();
      }
      return res.status(getAllCoursesResponse.status).json(new asyncResponse_default(
        getAllCoursesResponse.status,
        getAllCoursesResponse.message,
        {
          ...getAllCoursesResponse.data,
          nextToken: nextTokenStr
        }
      ));
    });
    this.getCourseById = asynchandler_default(async (req, res) => {
      const id = req.params.id;
      const userId = req.User?.userId;
      const userRole = req.User?.role || "student";
      console.log("Get Course By ID Controller - User ID:", userId);
      console.log("Get Course By ID Controller - User object:", req.User);
      console.log("Get Course By ID Controller - User role:", userRole);
      const getCourseByIdResponse = await this.service.getCourseByIdService(id, userId);
      if (!getCourseByIdResponse?.success) {
        logger_default.error("Course could not be fetched");
        return res.status(getCourseByIdResponse.status).json(new asyncError_default(getCourseByIdResponse.status, getCourseByIdResponse.message, []));
      }
      if (getCourseByIdResponse.data?.course?.curriculums) {
        console.log("Applying display filtering to curriculums for role:", userRole);
        const filteredCurriculums = getCourseByIdResponse.data.course.curriculums.map((curriculum) => filterCurriculumHierarchy(curriculum, userRole)).filter((curriculum) => curriculum !== null);
        console.log("Original curriculums count:", getCourseByIdResponse.data.course.curriculums.length);
        console.log("Filtered curriculums count:", filteredCurriculums.length);
        getCourseByIdResponse.data.course.curriculums = filteredCurriculums;
      }
      return res.status(getCourseByIdResponse.status).json(new asyncResponse_default(getCourseByIdResponse.status, getCourseByIdResponse.message, getCourseByIdResponse.data));
    });
    this.updateCourse = asynchandler_default(async (req, res) => {
      const id = req.params.id;
      const userId = req.User?.userId;
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      const { title, description, image_url, duration_hours, is_published, types, trainers, price, who_is_suitable_for, program_structure } = req.body;
      let parsedPrice = void 0;
      if (price) {
        try {
          parsedPrice = JSON.parse(price);
        } catch (error) {
          console.error("Error parsing price:", error);
          parsedPrice = [];
        }
      }
      console.log("Update Course Controller - Received data:", {
        id,
        title,
        description,
        image_url,
        duration_hours,
        is_published,
        types,
        trainers,
        price: parsedPrice
      });
      const updateCourseResponse = await this.service.updateCourseService(id, userId, title, description, image_url, duration_hours, is_published, types, trainers, parsedPrice, who_is_suitable_for, program_structure);
      if (!updateCourseResponse?.success) {
        logger_default.error("Course could not be updated");
        return res.status(updateCourseResponse.status).json(new asyncError_default(updateCourseResponse.status, updateCourseResponse.message, []));
      }
      return res.status(updateCourseResponse.status).json(new asyncResponse_default(updateCourseResponse.status, updateCourseResponse.message, updateCourseResponse.data));
    });
    this.deleteCourse = asynchandler_default(async (req, res) => {
      const id = req.body.id || req.params.id;
      const userId = req.User?.userId;
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      const deleteCourseResponse = await this.service.deleteCourseService(id, userId);
      if (!deleteCourseResponse || !deleteCourseResponse.success) {
        logger_default.error("Course could not be deleted");
        return res.status(deleteCourseResponse?.status || 500).json(new asyncError_default(deleteCourseResponse?.status || 500, deleteCourseResponse?.message || "Internal server error", []));
      }
      return res.status(deleteCourseResponse.status).json(new asyncResponse_default(deleteCourseResponse.status, deleteCourseResponse.message, deleteCourseResponse.data));
    });
    this.getCourseDeletionSummary = asynchandler_default(async (req, res) => {
      const id = req.params.id;
      if (!id) {
        logger_default.error("Course ID not provided");
        return res.status(400).json(new asyncError_default(400, "Course ID is required", []));
      }
      const summaryResponse = await this.service.getCourseDeletionSummaryService(id);
      if (!summaryResponse || !summaryResponse.success) {
        logger_default.error("Could not get course deletion summary");
        return res.status(summaryResponse?.status || 500).json(new asyncError_default(summaryResponse?.status || 500, summaryResponse?.message || "Internal server error", []));
      }
      return res.status(summaryResponse.status).json(new asyncResponse_default(summaryResponse.status, summaryResponse.message, summaryResponse.data));
    });
  }
};
var course_controller_default = new CourseController();

// src/middleware/auth/optional-auth.middleware.ts
var optionalAuthenticate = async (req, res, next) => {
  console.log("=== OPTIONAL AUTH MIDDLEWARE DEBUG ===");
  console.log(`Optional auth middleware called for ${req.method} ${req.url}`);
  console.log("Request cookies:", req.cookies);
  console.log("Request headers:", req.headers);
  let token = req.cookies?.accessToken;
  console.log("Token from cookies:", token);
  if (!token) {
    const authHeader = req.headers.authorization;
    console.log("Authorization header:", authHeader);
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.substring(7);
      console.log("Token from Authorization header:", token);
    }
  }
  if (!token) {
    console.log("No token found - setting user to null and continuing");
    req.User = null;
    console.log("=== OPTIONAL AUTH MIDDLEWARE DEBUG END ===");
    next();
    return;
  }
  console.log("Token found, verifying...");
  const authTokens = new AuthTokens(void 0, token);
  const verifiedToken = authTokens.verifyAccessToken();
  console.log("Verified token:", verifiedToken);
  if (!verifiedToken) {
    console.log("Token verification failed - setting user to null and continuing");
    req.User = null;
    console.log("=== OPTIONAL AUTH MIDDLEWARE DEBUG END ===");
    next();
    return;
  }
  const user = await profile_model_default.findById(verifiedToken.userId).select("role");
  if (!user) {
    console.log("User not found in database - setting user to null and continuing");
    req.User = null;
    console.log("=== OPTIONAL AUTH MIDDLEWARE DEBUG END ===");
    next();
    return;
  }
  req.User = {
    userId: verifiedToken.userId,
    email: verifiedToken.email,
    role: user.role
  };
  console.log("Authentication successful, user:", req.User);
  console.log("=== OPTIONAL AUTH MIDDLEWARE DEBUG END ===");
  next();
};
var optional_auth_middleware_default = optionalAuthenticate;

// src/middleware/NextToken/nextTokenForCourse.middelware.ts
var nextTokenMiddlewareForCourse = async (req, res, next) => {
  const token = req.query.nextToken;
  if (!token) {
    req.nextTokenForCourse = void 0;
    next();
    return;
  }
  const nextTokens = new NextTokens(void 0, token);
  const verifiedToken = nextTokens.verifyNextToken();
  if (!verifiedToken) {
    req.nextTokenForCourse = void 0;
    next();
    return;
  }
  req.nextTokenForCourse = verifiedToken;
  next();
};
var nextTokenForCourse_middelware_default = nextTokenMiddlewareForCourse;

// src/middleware/multer/multer.ts
import multer from "multer";
var storage = multer.memoryStorage();
var fileFilter = (req, file, cb) => {
  if (file.mimetype.startsWith("image/")) {
    const allowedMimes = ["image/jpeg", "image/jpg", "image/png"];
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Only JPG, JPEG, and PNG image formats are allowed"));
    }
  } else {
    cb(new Error("Only image files are allowed"));
  }
};
var upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024
    // 10MB limit
  }
});
var multer_default = upload;

// src/routes/course/course.routes.ts
var router4 = express4.Router();
router4.post("/create-course", auth_middleware_default, multer_default.single("image"), course_controller_default.createCourse);
router4.get("/all-course", optional_auth_middleware_default, nextTokenForCourse_middelware_default, course_controller_default.getAllCourses);
router4.get("/course-by-id/:id", optional_auth_middleware_default, course_controller_default.getCourseById);
router4.get("/course-deletion-summary/:id", auth_middleware_default, course_controller_default.getCourseDeletionSummary);
router4.delete("/delete-course", auth_middleware_default, course_controller_default.deleteCourse);
router4.put("/update-course/:id", auth_middleware_default, course_controller_default.updateCourse);
var course_routes_default = router4;

// src/routes/curriculum/curriculum.routes.ts
import express5 from "express";

// src/repository/Curriculum/curriculum.repository.ts
import { Types as Types2 } from "mongoose";
var CurriculumRepository = class {
  constructor() {
    this.createCurriculum = async (course_id, name, created_from, display = "all") => {
      try {
        const getUser = await profile_model_default.findById(created_from).select("role");
        if (!getUser) {
          logger_default.error("User not found");
          return new serviceResponse_default(false, 404, "User not found", null);
        }
        if (getUser.role !== "admin") {
          logger_default.error("User is not an admin");
          return new serviceResponse_default(false, 403, "User is not an admin", null);
        }
        const curriculum = await curriculum_model_default.create({
          course_id: new Types2.ObjectId(course_id),
          name,
          created_from,
          sections: [],
          sections_count: 0,
          display
        });
        if (!curriculum) {
          logger_default.error("Curriculum could not be created");
          return new serviceResponse_default(false, 400, "Curriculum could not be created", null);
        }
        const updateCourse = await course_model_default.findByIdAndUpdate(course_id, { $addToSet: { curriculums: curriculum._id } }, { new: true });
        if (!updateCourse) {
          logger_default.error("Course could not be updated");
          return new serviceResponse_default(false, 500, "Course could not be updated", null);
        }
        logger_default.info(`Curriculum created successfully with ID: ${curriculum._id}`);
        return new serviceResponse_default(true, 201, "Curriculum created successfully", curriculum);
      } catch (error) {
        logger_default.error(`Error creating curriculum: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.getCurriculumById = async (id) => {
      try {
        if (!Types2.ObjectId.isValid(id)) {
          logger_default.error("Invalid curriculum ID format");
          return new serviceResponse_default(false, 400, "Invalid curriculum ID format", null);
        }
        const curriculum = await curriculum_model_default.findById(id).populate({
          path: "sections",
          populate: {
            path: "materials",
            model: "CurriculumMaterial"
          }
        });
        if (!curriculum) {
          logger_default.error(`Curriculum not found with ID: ${id}`);
          return new serviceResponse_default(false, 404, "Curriculum not found", null);
        }
        return new serviceResponse_default(true, 200, "Curriculum retrieved successfully", curriculum);
      } catch (error) {
        logger_default.error(`Error retrieving curriculum: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.getCurriculumsByCourseId = async (course_id) => {
      try {
        if (!Types2.ObjectId.isValid(course_id)) {
          logger_default.error("Invalid course ID format");
          return new serviceResponse_default(false, 400, "Invalid course ID format", null);
        }
        const curriculums = await curriculum_model_default.find({ course_id: new Types2.ObjectId(course_id) }).populate({
          path: "sections",
          populate: {
            path: "materials",
            model: "CurriculumMaterial"
          }
        }).sort({ createdAt: -1 });
        return new serviceResponse_default(true, 200, "Curriculums retrieved successfully", curriculums);
      } catch (error) {
        logger_default.error(`Error retrieving curriculums: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.updateCurriculum = async (id, userId, course_id, name, sectionCount, display) => {
      try {
        if (!Types2.ObjectId.isValid(userId)) {
          logger_default.error("Invalid user ID format");
          return new serviceResponse_default(false, 400, "Invalid user ID format", null);
        }
        const getUser = await profile_model_default.findById(userId).select("role");
        if (!getUser) {
          logger_default.error("User not found");
          return new serviceResponse_default(false, 404, "User not found", null);
        }
        if (getUser.role !== "admin") {
          logger_default.error("User is not an admin");
          return new serviceResponse_default(false, 403, "User is not an admin", null);
        }
        if (!Types2.ObjectId.isValid(id)) {
          logger_default.error("Invalid curriculum ID format");
          return new serviceResponse_default(false, 400, "Invalid curriculum ID format", null);
        }
        const curriculum = await curriculum_model_default.findById(id);
        if (!curriculum) {
          logger_default.error("Curriculum not found");
          return new serviceResponse_default(false, 404, "Curriculum not found", null);
        }
        if (course_id) {
          if (!Types2.ObjectId.isValid(course_id)) {
            logger_default.error("Invalid course_id format");
            return new serviceResponse_default(false, 400, "Invalid course_id format", null);
          }
          curriculum.course_id = new Types2.ObjectId(course_id);
          const updateCourse = await course_model_default.findByIdAndUpdate(course_id, { $addToSet: { curriculums: curriculum._id } }, { new: true });
          if (!updateCourse) {
            logger_default.error("Course could not be updated");
            return new serviceResponse_default(false, 500, "Course could not be updated", null);
          }
        }
        if (name) {
          curriculum.name = name;
        }
        if (sectionCount) {
          curriculum.sections_count = sectionCount;
        }
        if (display) {
          curriculum.display = display;
        }
        const updateCurriculum = await curriculum.save();
        if (!updateCurriculum) {
          logger_default.error("Curriculum could not be updated");
          return new serviceResponse_default(false, 500, "Curriculum could not be updated", null);
        }
        return new serviceResponse_default(true, 200, "Curriculum updated successfully", updateCurriculum);
      } catch (error) {
        logger_default.error(`Error updating curriculum: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.deleteCurriculum = async (id) => {
      try {
        if (!Types2.ObjectId.isValid(id)) {
          logger_default.error("Invalid curriculum ID format");
          return new serviceResponse_default(false, 400, "Invalid curriculum ID format", null);
        }
        const curriculum = await curriculum_model_default.findByIdAndDelete(id);
        if (!curriculum) {
          logger_default.error(`Curriculum not found with ID: ${id}`);
          return new serviceResponse_default(false, 404, "Curriculum not found", null);
        }
        logger_default.info(`Curriculum deleted successfully with ID: ${id}`);
        return new serviceResponse_default(true, 200, "Curriculum deleted successfully", null);
      } catch (error) {
        logger_default.error(`Error deleting curriculum: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.getAllCurriculums = async (page = 1, limit = 10) => {
      try {
        const skip = (page - 1) * limit;
        const curriculums = await curriculum_model_default.find().populate({
          path: "sections",
          populate: {
            path: "materials",
            model: "CurriculumMaterial"
          }
        }).sort({ createdAt: -1 }).skip(skip).limit(limit);
        const total = await curriculum_model_default.countDocuments();
        const result = {
          curriculums,
          pagination: {
            currentPage: page,
            totalPages: Math.ceil(total / limit),
            totalItems: total,
            itemsPerPage: limit
          }
        };
        return new serviceResponse_default(true, 200, "Curriculums retrieved successfully", result);
      } catch (error) {
        logger_default.error(`Error retrieving curriculums: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
  }
};
var curriculum_repository_default = CurriculumRepository;

// src/repository/Curriculum/curriculum_section.repository.ts
import { Types as Types3 } from "mongoose";
var CurriculumSectionRepository = class {
  constructor() {
    this.createSection = async (userId, curriculum_id, name, description, is_prerequisite = false, section_order = 0, display = "all") => {
      try {
        const getUser = await profile_model_default.findById(userId).select("role");
        if (!getUser) {
          logger_default.error("User not found");
          return new serviceResponse_default(false, 404, "User not found", null);
        }
        if (getUser.role !== "admin") {
          logger_default.error("User is not an admin");
          return new serviceResponse_default(false, 403, "User is not an admin", null);
        }
        if (!Types3.ObjectId.isValid(curriculum_id)) {
          logger_default.error("Invalid curriculum ID format");
          return new serviceResponse_default(false, 400, "Invalid curriculum ID format", null);
        }
        const curriculum = await curriculum_model_default.findById(curriculum_id);
        if (!curriculum) {
          logger_default.error(`Curriculum not found with ID: ${curriculum_id}`);
          return new serviceResponse_default(false, 404, "Curriculum not found", null);
        }
        if (section_order === 0) {
          const lastSection = await curriculum_sections_model_default.findOne({ curriculum_id: new Types3.ObjectId(curriculum_id) }).sort({ section_order: -1 });
          section_order = lastSection ? lastSection.section_order + 1 : 1;
        }
        const section = await curriculum_sections_model_default.create({
          curriculum_id: new Types3.ObjectId(curriculum_id),
          name,
          description,
          is_prerequisite,
          section_order,
          materials: [],
          display
        });
        if (!section) {
          logger_default.error("Curriculum section could not be created");
          return new serviceResponse_default(false, 400, "Curriculum section could not be created", null);
        }
        await curriculum_model_default.findByIdAndUpdate(
          curriculum_id,
          {
            $push: { sections: section._id },
            $inc: { sections_count: 1 }
          }
        );
        logger_default.info(`Curriculum section created successfully with ID: ${section._id}`);
        return new serviceResponse_default(true, 201, "Curriculum section created successfully", section);
      } catch (error) {
        logger_default.error(`Error creating curriculum section: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.getSectionById = async (id) => {
      try {
        if (!Types3.ObjectId.isValid(id)) {
          logger_default.error("Invalid section ID format");
          return new serviceResponse_default(false, 400, "Invalid section ID format", null);
        }
        const section = await curriculum_sections_model_default.findById(id).populate("curriculum_id", "name course_id").populate("materials");
        if (!section) {
          logger_default.error(`Curriculum section not found with ID: ${id}`);
          return new serviceResponse_default(false, 404, "Curriculum section not found", null);
        }
        return new serviceResponse_default(true, 200, "Curriculum section retrieved successfully", section);
      } catch (error) {
        logger_default.error(`Error retrieving curriculum section: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.getSectionsByCurriculumId = async (curriculum_id) => {
      try {
        if (!Types3.ObjectId.isValid(curriculum_id)) {
          logger_default.error("Invalid curriculum ID format");
          return new serviceResponse_default(false, 400, "Invalid curriculum ID format", null);
        }
        const sections = await curriculum_sections_model_default.find({ curriculum_id: new Types3.ObjectId(curriculum_id) }).populate("materials").sort({ section_order: 1 });
        return new serviceResponse_default(true, 200, "Curriculum sections retrieved successfully", sections);
      } catch (error) {
        logger_default.error(`Error retrieving curriculum sections: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.updateSection = async (id, userId, updateData) => {
      try {
        const getUser = await profile_model_default.findById(userId).select("role");
        if (!getUser) {
          logger_default.error("User not found");
          return new serviceResponse_default(false, 404, "User not found", null);
        }
        if (getUser.role !== "admin" && getUser.role !== "trainer") {
          logger_default.error("User is not an admin or trainer");
          return new serviceResponse_default(false, 403, "User is not authorized to update sections", null);
        }
        if (!Types3.ObjectId.isValid(id)) {
          logger_default.error("Invalid section ID format");
          return new serviceResponse_default(false, 400, "Invalid section ID format", null);
        }
        const section = await curriculum_sections_model_default.findByIdAndUpdate(
          id,
          updateData,
          { new: true, runValidators: true }
        ).populate("curriculum_id", "name course_id").populate("materials");
        if (!section) {
          logger_default.error(`Curriculum section not found with ID: ${id}`);
          return new serviceResponse_default(false, 404, "Curriculum section not found", null);
        }
        logger_default.info(`Curriculum section updated successfully with ID: ${id}`);
        return new serviceResponse_default(true, 200, "Curriculum section updated successfully", section);
      } catch (error) {
        logger_default.error(`Error updating curriculum section: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.deleteSection = async (id) => {
      try {
        if (!Types3.ObjectId.isValid(id)) {
          logger_default.error("Invalid section ID format");
          return new serviceResponse_default(false, 400, "Invalid section ID format", null);
        }
        const section = await curriculum_sections_model_default.findById(id);
        if (!section) {
          logger_default.error(`Curriculum section not found with ID: ${id}`);
          return new serviceResponse_default(false, 404, "Curriculum section not found", null);
        }
        await curriculum_sections_model_default.findByIdAndDelete(id);
        await curriculum_model_default.findByIdAndUpdate(
          section.curriculum_id,
          {
            $pull: { sections: new Types3.ObjectId(id) },
            $inc: { sections_count: -1 }
          }
        );
        logger_default.info(`Curriculum section deleted successfully with ID: ${id}`);
        return new serviceResponse_default(true, 200, "Curriculum section deleted successfully", null);
      } catch (error) {
        logger_default.error(`Error deleting curriculum section: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.reorderSections = async (curriculum_id, sectionOrders) => {
      try {
        if (!Types3.ObjectId.isValid(curriculum_id)) {
          logger_default.error("Invalid curriculum ID format");
          return new serviceResponse_default(false, 400, "Invalid curriculum ID format", null);
        }
        const updatePromises = sectionOrders.map(({ id, order }) => {
          if (!Types3.ObjectId.isValid(id)) {
            throw new Error(`Invalid section ID format: ${id}`);
          }
          return curriculum_sections_model_default.findByIdAndUpdate(
            id,
            { section_order: order },
            { new: true }
          );
        });
        await Promise.all(updatePromises);
        const sections = await curriculum_sections_model_default.find({ curriculum_id: new Types3.ObjectId(curriculum_id) }).populate("materials").sort({ section_order: 1 });
        logger_default.info(`Curriculum sections reordered successfully for curriculum: ${curriculum_id}`);
        return new serviceResponse_default(true, 200, "Curriculum sections reordered successfully", sections);
      } catch (error) {
        logger_default.error(`Error reordering curriculum sections: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
  }
};
var curriculum_section_repository_default = CurriculumSectionRepository;

// src/repository/Curriculum/curriculum_material.repository.ts
import { Types as Types4 } from "mongoose";
var CurriculumMaterialRepository = class {
  constructor() {
    this.createMaterial = async (userId, section_id, title, type = "other", description, url, content, is_required = false, material_order = 0, display = "all") => {
      try {
        const getUser = await profile_model_default.findById(userId).select("role");
        if (!getUser) {
          logger_default.error("User not found");
          return new serviceResponse_default(false, 404, "User not found", null);
        }
        if (getUser.role !== "admin" && getUser.role !== "trainer") {
          logger_default.error("User is not an admin or trainer");
          return new serviceResponse_default(false, 403, "User is not authorized to update materials", null);
        }
        if (!Types4.ObjectId.isValid(section_id)) {
          logger_default.error("Invalid section ID format");
          return new serviceResponse_default(false, 400, "Invalid section ID format", null);
        }
        const section = await curriculum_sections_model_default.findById(section_id);
        if (!section) {
          logger_default.error(`Curriculum section not found with ID: ${section_id}`);
          return new serviceResponse_default(false, 404, "Curriculum section not found", null);
        }
        const validTypes = ["video", "document", "quiz", "assignment", "reading", "exercise", "other"];
        if (!validTypes.includes(type)) {
          logger_default.error(`Invalid material type: ${type}`);
          return new serviceResponse_default(false, 400, "Invalid material type", null);
        }
        if (material_order === 0) {
          const lastMaterial = await curriculum_materials_model_default.findOne({ section_id: new Types4.ObjectId(section_id) }).sort({ material_order: -1 });
          material_order = lastMaterial ? lastMaterial.material_order + 1 : 1;
        }
        const material = await curriculum_materials_model_default.create({
          section_id: new Types4.ObjectId(section_id),
          title,
          description,
          type,
          url,
          content,
          is_required,
          material_order,
          display
        });
        if (!material) {
          logger_default.error("Curriculum material could not be created");
          return new serviceResponse_default(false, 400, "Curriculum material could not be created", null);
        }
        await curriculum_sections_model_default.findByIdAndUpdate(
          section_id,
          { $push: { materials: material._id } }
        );
        logger_default.info(`Curriculum material created successfully with ID: ${material._id}`);
        return new serviceResponse_default(true, 201, "Curriculum material created successfully", material);
      } catch (error) {
        logger_default.error(`Error creating curriculum material: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.getMaterialById = async (id) => {
      try {
        if (!Types4.ObjectId.isValid(id)) {
          logger_default.error("Invalid material ID format");
          return new serviceResponse_default(false, 400, "Invalid material ID format", null);
        }
        const material = await curriculum_materials_model_default.findById(id).populate("section_id", "name curriculum_id");
        if (!material) {
          logger_default.error(`Curriculum material not found with ID: ${id}`);
          return new serviceResponse_default(false, 404, "Curriculum material not found", null);
        }
        return new serviceResponse_default(true, 200, "Curriculum material retrieved successfully", material);
      } catch (error) {
        logger_default.error(`Error retrieving curriculum material: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.getMaterialsBySectionId = async (section_id) => {
      try {
        if (!Types4.ObjectId.isValid(section_id)) {
          logger_default.error("Invalid section ID format");
          return new serviceResponse_default(false, 400, "Invalid section ID format", null);
        }
        const materials = await curriculum_materials_model_default.find({ section_id: new Types4.ObjectId(section_id) }).sort({ material_order: 1 });
        return new serviceResponse_default(true, 200, "Curriculum materials retrieved successfully", materials);
      } catch (error) {
        logger_default.error(`Error retrieving curriculum materials: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.updateMaterial = async (id, userId, updateData) => {
      try {
        const getUser = await profile_model_default.findById(userId).select("role");
        if (!getUser) {
          logger_default.error("User not found");
          return new serviceResponse_default(false, 404, "User not found", null);
        }
        if (getUser.role !== "admin" && getUser.role !== "trainer") {
          logger_default.error("User is not an admin or trainer");
          return new serviceResponse_default(false, 403, "User is not authorized to update materials", null);
        }
        if (!Types4.ObjectId.isValid(id)) {
          logger_default.error("Invalid material ID format");
          return new serviceResponse_default(false, 400, "Invalid material ID format", null);
        }
        if (updateData.type) {
          const validTypes = ["video", "document", "quiz", "assignment", "reading", "exercise", "other"];
          if (!validTypes.includes(updateData.type)) {
            logger_default.error(`Invalid material type: ${updateData.type}`);
            return new serviceResponse_default(false, 400, "Invalid material type", null);
          }
        }
        const material = await curriculum_materials_model_default.findByIdAndUpdate(
          id,
          updateData,
          { new: true, runValidators: true }
        ).populate("section_id", "name curriculum_id");
        if (!material) {
          logger_default.error(`Curriculum material not found with ID: ${id}`);
          return new serviceResponse_default(false, 404, "Curriculum material not found", null);
        }
        logger_default.info(`Curriculum material updated successfully with ID: ${id}`);
        return new serviceResponse_default(true, 200, "Curriculum material updated successfully", material);
      } catch (error) {
        logger_default.error(`Error updating curriculum material: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.deleteMaterial = async (id) => {
      try {
        if (!Types4.ObjectId.isValid(id)) {
          logger_default.error("Invalid material ID format");
          return new serviceResponse_default(false, 400, "Invalid material ID format", null);
        }
        const material = await curriculum_materials_model_default.findById(id);
        if (!material) {
          logger_default.error(`Curriculum material not found with ID: ${id}`);
          return new serviceResponse_default(false, 404, "Curriculum material not found", null);
        }
        await curriculum_materials_model_default.findByIdAndDelete(id);
        await curriculum_sections_model_default.findByIdAndUpdate(
          material.section_id,
          { $pull: { materials: new Types4.ObjectId(id) } }
        );
        logger_default.info(`Curriculum material deleted successfully with ID: ${id}`);
        return new serviceResponse_default(true, 200, "Curriculum material deleted successfully", null);
      } catch (error) {
        logger_default.error(`Error deleting curriculum material: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.reorderMaterials = async (section_id, materialOrders) => {
      try {
        if (!Types4.ObjectId.isValid(section_id)) {
          logger_default.error("Invalid section ID format");
          return new serviceResponse_default(false, 400, "Invalid section ID format", null);
        }
        const updatePromises = materialOrders.map(({ id, order }) => {
          if (!Types4.ObjectId.isValid(id)) {
            throw new Error(`Invalid material ID format: ${id}`);
          }
          return curriculum_materials_model_default.findByIdAndUpdate(
            id,
            { material_order: order },
            { new: true }
          );
        });
        await Promise.all(updatePromises);
        const materials = await curriculum_materials_model_default.find({ section_id: new Types4.ObjectId(section_id) }).sort({ material_order: 1 });
        logger_default.info(`Curriculum materials reordered successfully for section: ${section_id}`);
        return new serviceResponse_default(true, 200, "Curriculum materials reordered successfully", materials);
      } catch (error) {
        logger_default.error(`Error reordering curriculum materials: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
  }
};
var curriculum_material_repository_default = CurriculumMaterialRepository;

// src/services/Curriculum/curriculum.service.ts
var CurriculumService = class {
  constructor() {
    // Curriculum Services
    this.createCurriculumService = async (course_id, name, created_from, display = "all") => {
      try {
        if (!course_id || !name) {
          logger_default.error("Course ID and name are required");
          return new serviceResponse_default(false, 400, "Course ID and name are required", null);
        }
        return await this.curriculumRepository.createCurriculum(course_id, name, created_from, display);
      } catch (error) {
        logger_default.error(`Error in createCurriculumService: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.getCurriculumByIdService = async (id) => {
      try {
        if (!id) {
          logger_default.error("Curriculum ID is required");
          return new serviceResponse_default(false, 400, "Curriculum ID is required", null);
        }
        return await this.curriculumRepository.getCurriculumById(id);
      } catch (error) {
        logger_default.error(`Error in getCurriculumByIdService: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.getCurriculumsByCourseIdService = async (course_id) => {
      try {
        if (!course_id) {
          logger_default.error("Course ID is required");
          return new serviceResponse_default(false, 400, "Course ID is required", null);
        }
        return await this.curriculumRepository.getCurriculumsByCourseId(course_id);
      } catch (error) {
        logger_default.error(`Error in getCurriculumsByCourseIdService: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    // New method for role-based curriculum filtering
    this.getCurriculumsByCourseIdForUserService = async (course_id, userRole = "student") => {
      try {
        if (!course_id) {
          logger_default.error("Course ID is required");
          return new serviceResponse_default(false, 400, "Course ID is required", null);
        }
        const curriculumsResponse = await this.curriculumRepository.getCurriculumsByCourseId(course_id);
        if (!curriculumsResponse?.success) {
          return curriculumsResponse;
        }
        const filteredCurriculums = curriculumsResponse.data.map(
          (curriculum) => filterCurriculumHierarchy(curriculum, userRole)
        ).filter((curriculum) => curriculum !== null);
        return new serviceResponse_default(true, 200, "Filtered curriculums retrieved successfully", filteredCurriculums);
      } catch (error) {
        logger_default.error(`Error in getCurriculumsByCourseIdForUserService: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.updateCurriculumService = async (id, userId, course_id, name, sectionCount, display) => {
      try {
        if (!id) {
          logger_default.error("Curriculum ID is required");
          return new serviceResponse_default(false, 400, "Curriculum ID is required", null);
        }
        return await this.curriculumRepository.updateCurriculum(id, userId, course_id, name, sectionCount, display);
      } catch (error) {
        logger_default.error(`Error in updateCurriculumService: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.deleteCurriculumService = async (id) => {
      try {
        if (!id) {
          logger_default.error("Curriculum ID is required");
          return new serviceResponse_default(false, 400, "Curriculum ID is required", null);
        }
        const curriculumResponse = await this.curriculumRepository.getCurriculumById(id);
        if (!curriculumResponse?.success) {
          return curriculumResponse;
        }
        const curriculum = curriculumResponse.data;
        if (curriculum.sections && curriculum.sections.length > 0) {
          for (const section of curriculum.sections) {
            await this.deleteSectionService(section._id);
          }
        }
        return await this.curriculumRepository.deleteCurriculum(id);
      } catch (error) {
        logger_default.error(`Error in deleteCurriculumService: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.getAllCurriculumsService = async (page = 1, limit = 10) => {
      try {
        if (page < 1 || limit < 1) {
          logger_default.error("Page and limit must be positive numbers");
          return new serviceResponse_default(false, 400, "Page and limit must be positive numbers", null);
        }
        return await this.curriculumRepository.getAllCurriculums(page, limit);
      } catch (error) {
        logger_default.error(`Error in getAllCurriculumsService: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    // Section Services
    this.createSectionService = async (userId, curriculum_id, name, description, is_prerequisite, section_order, display = "all") => {
      try {
        if (!curriculum_id || !name) {
          logger_default.error("Curriculum ID and name are required");
          return new serviceResponse_default(false, 400, "Curriculum ID and name are required", null);
        }
        return await this.sectionRepository.createSection(userId, curriculum_id, name, description, is_prerequisite, section_order, display);
      } catch (error) {
        logger_default.error(`Error in createSectionService: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.getSectionByIdService = async (id) => {
      try {
        if (!id) {
          logger_default.error("Section ID is required");
          return new serviceResponse_default(false, 400, "Section ID is required", null);
        }
        return await this.sectionRepository.getSectionById(id);
      } catch (error) {
        logger_default.error(`Error in getSectionByIdService: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.getSectionsByCurriculumIdService = async (curriculum_id) => {
      try {
        if (!curriculum_id) {
          logger_default.error("Curriculum ID is required");
          return new serviceResponse_default(false, 400, "Curriculum ID is required", null);
        }
        return await this.sectionRepository.getSectionsByCurriculumId(curriculum_id);
      } catch (error) {
        logger_default.error(`Error in getSectionsByCurriculumIdService: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    // New method for role-based section filtering
    this.getSectionsByCurriculumIdForUserService = async (curriculum_id, userRole = "student") => {
      try {
        if (!curriculum_id) {
          logger_default.error("Curriculum ID is required");
          return new serviceResponse_default(false, 400, "Curriculum ID is required", null);
        }
        const sectionsResponse = await this.sectionRepository.getSectionsByCurriculumId(curriculum_id);
        if (!sectionsResponse?.success) {
          return sectionsResponse;
        }
        const filteredSections = filterByDisplay(sectionsResponse.data, userRole);
        return new serviceResponse_default(true, 200, "Filtered sections retrieved successfully", filteredSections);
      } catch (error) {
        logger_default.error(`Error in getSectionsByCurriculumIdForUserService: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.updateSectionService = async (id, userId, updateData) => {
      try {
        if (!id) {
          logger_default.error("Section ID is required");
          return new serviceResponse_default(false, 400, "Section ID is required", null);
        }
        const { _id, createdAt, updatedAt, materials, ...allowedUpdates } = updateData;
        if (Object.keys(allowedUpdates).length === 0) {
          logger_default.error("No valid fields to update");
          return new serviceResponse_default(false, 400, "No valid fields to update", null);
        }
        return await this.sectionRepository.updateSection(id, userId, allowedUpdates);
      } catch (error) {
        logger_default.error(`Error in updateSectionService: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.deleteSectionService = async (id) => {
      try {
        if (!id) {
          logger_default.error("Section ID is required");
          return new serviceResponse_default(false, 400, "Section ID is required", null);
        }
        const sectionResponse = await this.sectionRepository.getSectionById(id);
        if (!sectionResponse?.success) {
          return sectionResponse;
        }
        const section = sectionResponse.data;
        if (section.materials && section.materials.length > 0) {
          for (const material of section.materials) {
            await this.deleteMaterialService(material._id);
          }
        }
        return await this.sectionRepository.deleteSection(id);
      } catch (error) {
        logger_default.error(`Error in deleteSectionService: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.reorderSectionsService = async (curriculum_id, sectionOrders) => {
      try {
        if (!curriculum_id || !sectionOrders || sectionOrders.length === 0) {
          logger_default.error("Curriculum ID and section orders are required");
          return new serviceResponse_default(false, 400, "Curriculum ID and section orders are required", null);
        }
        return await this.sectionRepository.reorderSections(curriculum_id, sectionOrders);
      } catch (error) {
        logger_default.error(`Error in reorderSectionsService: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    // Material Services
    this.createMaterialService = async (userId, section_id, title, type, description, url, content, is_required, material_order, display = "all") => {
      try {
        if (!section_id || !title) {
          logger_default.error("Section ID and title are required");
          return new serviceResponse_default(false, 400, "Section ID and title are required", null);
        }
        return await this.materialRepository.createMaterial(userId, section_id, title, type, description, url, content, is_required, material_order, display);
      } catch (error) {
        logger_default.error(`Error in createMaterialService: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.getMaterialByIdService = async (id) => {
      try {
        if (!id) {
          logger_default.error("Material ID is required");
          return new serviceResponse_default(false, 400, "Material ID is required", null);
        }
        return await this.materialRepository.getMaterialById(id);
      } catch (error) {
        logger_default.error(`Error in getMaterialByIdService: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.getMaterialsBySectionIdService = async (section_id) => {
      try {
        if (!section_id) {
          logger_default.error("Section ID is required");
          return new serviceResponse_default(false, 400, "Section ID is required", null);
        }
        return await this.materialRepository.getMaterialsBySectionId(section_id);
      } catch (error) {
        logger_default.error(`Error in getMaterialsBySectionIdService: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    // New method for role-based material filtering
    this.getMaterialsBySectionIdForUserService = async (section_id, userRole = "student") => {
      try {
        if (!section_id) {
          logger_default.error("Section ID is required");
          return new serviceResponse_default(false, 400, "Section ID is required", null);
        }
        const materialsResponse = await this.materialRepository.getMaterialsBySectionId(section_id);
        if (!materialsResponse?.success) {
          return materialsResponse;
        }
        const filteredMaterials = filterByDisplay(materialsResponse.data, userRole);
        return new serviceResponse_default(true, 200, "Filtered materials retrieved successfully", filteredMaterials);
      } catch (error) {
        logger_default.error(`Error in getMaterialsBySectionIdForUserService: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.updateMaterialService = async (id, userId, updateData) => {
      try {
        if (!id) {
          logger_default.error("Material ID is required");
          return new serviceResponse_default(false, 400, "Material ID is required", null);
        }
        const { _id, createdAt, updatedAt, ...allowedUpdates } = updateData;
        if (Object.keys(allowedUpdates).length === 0) {
          logger_default.error("No valid fields to update");
          return new serviceResponse_default(false, 400, "No valid fields to update", null);
        }
        return await this.materialRepository.updateMaterial(id, userId, allowedUpdates);
      } catch (error) {
        logger_default.error(`Error in updateMaterialService: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.deleteMaterialService = async (id) => {
      try {
        if (!id) {
          logger_default.error("Material ID is required");
          return new serviceResponse_default(false, 400, "Material ID is required", null);
        }
        return await this.materialRepository.deleteMaterial(id);
      } catch (error) {
        logger_default.error(`Error in deleteMaterialService: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.reorderMaterialsService = async (section_id, materialOrders) => {
      try {
        if (!section_id || !materialOrders || materialOrders.length === 0) {
          logger_default.error("Section ID and material orders are required");
          return new serviceResponse_default(false, 400, "Section ID and material orders are required", null);
        }
        return await this.materialRepository.reorderMaterials(section_id, materialOrders);
      } catch (error) {
        logger_default.error(`Error in reorderMaterialsService: ${error.message}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.curriculumRepository = new curriculum_repository_default();
    this.sectionRepository = new curriculum_section_repository_default();
    this.materialRepository = new curriculum_material_repository_default();
  }
};
var curriculum_service_default = CurriculumService;

// src/controller/curriculum.controller.ts
var CurriculumController = class {
  constructor() {
    this.service = new curriculum_service_default();
    // Curriculum Controllers
    this.createCurriculum = asynchandler_default(async (req, res) => {
      const userId = req.User?.userId;
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      const { course_id, name, display } = req.body;
      if (!course_id || !name) {
        logger_default.error("Course ID and name are required");
        return res.status(400).json(new asyncError_default(400, "Course ID and name are required", []));
      }
      const createCurriculumResponse = await this.service.createCurriculumService(course_id, name, userId, display);
      if (!createCurriculumResponse?.success) {
        logger_default.error("Curriculum could not be created");
        return res.status(createCurriculumResponse.status).json(new asyncError_default(createCurriculumResponse.status, createCurriculumResponse.message, []));
      }
      return res.status(createCurriculumResponse.status).json(new asyncResponse_default(createCurriculumResponse.status, createCurriculumResponse.message, createCurriculumResponse.data));
    });
    this.getCurriculumById = asynchandler_default(async (req, res) => {
      const { id } = req.params;
      const userRole = req.User?.role || "student";
      if (!id) {
        logger_default.error("Curriculum ID is required");
        return res.status(400).json(new asyncError_default(400, "Curriculum ID is required", []));
      }
      const getCurriculumResponse = await this.service.getCurriculumByIdService(id);
      if (!getCurriculumResponse?.success) {
        logger_default.error("Curriculum could not be retrieved");
        return res.status(getCurriculumResponse.status).json(new asyncError_default(getCurriculumResponse.status, getCurriculumResponse.message, []));
      }
      const filteredCurriculum = filterCurriculumHierarchy(getCurriculumResponse.data, userRole);
      return res.status(getCurriculumResponse.status).json(new asyncResponse_default(getCurriculumResponse.status, getCurriculumResponse.message, filteredCurriculum));
    });
    this.getCurriculumsByCourseId = asynchandler_default(async (req, res) => {
      const { course_id } = req.params;
      const userRole = req.User?.role || "student";
      if (!course_id) {
        logger_default.error("Course ID is required");
        return res.status(400).json(new asyncError_default(400, "Course ID is required", []));
      }
      const getCurriculumsResponse = await this.service.getCurriculumsByCourseIdForUserService(course_id, userRole);
      if (!getCurriculumsResponse?.success) {
        logger_default.error("Curriculums could not be retrieved");
        return res.status(getCurriculumsResponse.status).json(new asyncError_default(getCurriculumsResponse.status, getCurriculumsResponse.message, []));
      }
      return res.status(getCurriculumsResponse.status).json(new asyncResponse_default(getCurriculumsResponse.status, getCurriculumsResponse.message, getCurriculumsResponse.data));
    });
    this.updateCurriculum = asynchandler_default(async (req, res) => {
      const userId = req.User?.userId;
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      const { id } = req.params;
      const { course_id, name, sectionCount, display } = req.body;
      if (!id) {
        logger_default.error("Curriculum ID is required");
        return res.status(400).json(new asyncError_default(400, "Curriculum ID is required", []));
      }
      const updateCurriculumResponse = await this.service.updateCurriculumService(id, userId, course_id, name, sectionCount, display);
      if (!updateCurriculumResponse?.success) {
        logger_default.error("Curriculum could not be updated");
        return res.status(updateCurriculumResponse.status).json(new asyncError_default(updateCurriculumResponse.status, updateCurriculumResponse.message, []));
      }
      return res.status(updateCurriculumResponse.status).json(new asyncResponse_default(updateCurriculumResponse.status, updateCurriculumResponse.message, updateCurriculumResponse.data));
    });
    this.deleteCurriculum = asynchandler_default(async (req, res) => {
      const { id } = req.body || req.params;
      if (!id) {
        logger_default.error("Curriculum ID is required");
        return res.status(400).json(new asyncError_default(400, "Curriculum ID is required", []));
      }
      const deleteCurriculumResponse = await this.service.deleteCurriculumService(id);
      if (!deleteCurriculumResponse?.success) {
        logger_default.error("Curriculum could not be deleted");
        return res.status(deleteCurriculumResponse.status).json(new asyncError_default(deleteCurriculumResponse.status, deleteCurriculumResponse.message, []));
      }
      return res.status(deleteCurriculumResponse.status).json(new asyncResponse_default(deleteCurriculumResponse.status, deleteCurriculumResponse.message, deleteCurriculumResponse.data));
    });
    this.getAllCurriculums = asynchandler_default(async (req, res) => {
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 10;
      const getAllCurriculumsResponse = await this.service.getAllCurriculumsService(page, limit);
      if (!getAllCurriculumsResponse?.success) {
        logger_default.error("Curriculums could not be retrieved");
        return res.status(getAllCurriculumsResponse.status).json(new asyncError_default(getAllCurriculumsResponse.status, getAllCurriculumsResponse.message, []));
      }
      return res.status(getAllCurriculumsResponse.status).json(new asyncResponse_default(getAllCurriculumsResponse.status, getAllCurriculumsResponse.message, getAllCurriculumsResponse.data));
    });
    // Section Controllers
    this.createSection = asynchandler_default(async (req, res) => {
      const userId = req.User?.userId;
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      const { curriculum_id, name, description, is_prerequisite, section_order, display } = req.body;
      if (!curriculum_id || !name) {
        logger_default.error("Curriculum ID and name are required");
        return res.status(400).json(new asyncError_default(400, "Curriculum ID and name are required", []));
      }
      const createSectionResponse = await this.service.createSectionService(userId, curriculum_id, name, description, is_prerequisite, section_order, display);
      if (!createSectionResponse?.success) {
        logger_default.error("Section could not be created");
        return res.status(createSectionResponse.status).json(new asyncError_default(createSectionResponse.status, createSectionResponse.message, []));
      }
      return res.status(createSectionResponse.status).json(new asyncResponse_default(createSectionResponse.status, createSectionResponse.message, createSectionResponse.data));
    });
    this.getSectionById = asynchandler_default(async (req, res) => {
      const { id } = req.params;
      const userRole = req.User?.role || "student";
      if (!id) {
        logger_default.error("Section ID is required");
        return res.status(400).json(new asyncError_default(400, "Section ID is required", []));
      }
      const getSectionResponse = await this.service.getSectionByIdService(id);
      if (!getSectionResponse?.success) {
        logger_default.error("Section could not be retrieved");
        return res.status(getSectionResponse.status).json(new asyncError_default(getSectionResponse.status, getSectionResponse.message, []));
      }
      if (!shouldShowItem(getSectionResponse.data, userRole)) {
        return res.status(404).json(new asyncError_default(404, "Section not found", []));
      }
      return res.status(getSectionResponse.status).json(new asyncResponse_default(getSectionResponse.status, getSectionResponse.message, getSectionResponse.data));
    });
    this.getSectionsByCurriculumId = asynchandler_default(async (req, res) => {
      const { curriculum_id } = req.params;
      const userRole = req.User?.role || "student";
      if (!curriculum_id) {
        logger_default.error("Curriculum ID is required");
        return res.status(400).json(new asyncError_default(400, "Curriculum ID is required", []));
      }
      const getSectionsResponse = await this.service.getSectionsByCurriculumIdForUserService(curriculum_id, userRole);
      if (!getSectionsResponse?.success) {
        logger_default.error("Sections could not be retrieved");
        return res.status(getSectionsResponse.status).json(new asyncError_default(getSectionsResponse.status, getSectionsResponse.message, []));
      }
      return res.status(getSectionsResponse.status).json(new asyncResponse_default(getSectionsResponse.status, getSectionsResponse.message, getSectionsResponse.data));
    });
    this.updateSection = asynchandler_default(async (req, res) => {
      const userId = req.User?.userId;
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      const { id } = req.params;
      const updateData = req.body;
      if (!id) {
        logger_default.error("Section ID is required");
        return res.status(400).json(new asyncError_default(400, "Section ID is required", []));
      }
      const updateSectionResponse = await this.service.updateSectionService(id, userId, updateData);
      if (!updateSectionResponse?.success) {
        logger_default.error("Section could not be updated");
        return res.status(updateSectionResponse.status).json(new asyncError_default(updateSectionResponse.status, updateSectionResponse.message, []));
      }
      return res.status(updateSectionResponse.status).json(new asyncResponse_default(updateSectionResponse.status, updateSectionResponse.message, updateSectionResponse.data));
    });
    this.deleteSection = asynchandler_default(async (req, res) => {
      const { id } = req.body;
      if (!id) {
        logger_default.error("Section ID is required");
        return res.status(400).json(new asyncError_default(400, "Section ID is required", []));
      }
      const deleteSectionResponse = await this.service.deleteSectionService(id);
      if (!deleteSectionResponse?.success) {
        logger_default.error("Section could not be deleted");
        return res.status(deleteSectionResponse.status).json(new asyncError_default(deleteSectionResponse.status, deleteSectionResponse.message, []));
      }
      return res.status(deleteSectionResponse.status).json(new asyncResponse_default(deleteSectionResponse.status, deleteSectionResponse.message, deleteSectionResponse.data));
    });
    this.reorderSections = asynchandler_default(async (req, res) => {
      const { curriculum_id } = req.params;
      const { sectionOrders } = req.body;
      if (!curriculum_id || !sectionOrders || !Array.isArray(sectionOrders)) {
        logger_default.error("Curriculum ID and section orders array are required");
        return res.status(400).json(new asyncError_default(400, "Curriculum ID and section orders array are required", []));
      }
      const reorderSectionsResponse = await this.service.reorderSectionsService(curriculum_id, sectionOrders);
      if (!reorderSectionsResponse?.success) {
        logger_default.error("Sections could not be reordered");
        return res.status(reorderSectionsResponse.status).json(new asyncError_default(reorderSectionsResponse.status, reorderSectionsResponse.message, []));
      }
      return res.status(reorderSectionsResponse.status).json(new asyncResponse_default(reorderSectionsResponse.status, reorderSectionsResponse.message, reorderSectionsResponse.data));
    });
    // Material Controllers
    this.createMaterial = asynchandler_default(async (req, res) => {
      const userId = req.User?.userId;
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      const { section_id, title, type, description, url, content, is_required, material_order, display } = req.body;
      if (!section_id || !title) {
        logger_default.error("Section ID and title are required");
        return res.status(400).json(new asyncError_default(400, "Section ID and title are required", []));
      }
      const createMaterialResponse = await this.service.createMaterialService(userId, section_id, title, type, description, url, content, is_required, material_order, display);
      if (!createMaterialResponse?.success) {
        logger_default.error("Material could not be created");
        return res.status(createMaterialResponse.status).json(new asyncError_default(createMaterialResponse.status, createMaterialResponse.message, []));
      }
      return res.status(createMaterialResponse.status).json(new asyncResponse_default(createMaterialResponse.status, createMaterialResponse.message, createMaterialResponse.data));
    });
    this.getMaterialById = asynchandler_default(async (req, res) => {
      const { id } = req.params;
      const userRole = req.User?.role || "student";
      if (!id) {
        logger_default.error("Material ID is required");
        return res.status(400).json(new asyncError_default(400, "Material ID is required", []));
      }
      const getMaterialResponse = await this.service.getMaterialByIdService(id);
      if (!getMaterialResponse?.success) {
        logger_default.error("Material could not be retrieved");
        return res.status(getMaterialResponse.status).json(new asyncError_default(getMaterialResponse.status, getMaterialResponse.message, []));
      }
      if (!shouldShowItem(getMaterialResponse.data, userRole)) {
        return res.status(404).json(new asyncError_default(404, "Material not found", []));
      }
      return res.status(getMaterialResponse.status).json(new asyncResponse_default(getMaterialResponse.status, getMaterialResponse.message, getMaterialResponse.data));
    });
    this.getMaterialsBySectionId = asynchandler_default(async (req, res) => {
      const { section_id } = req.params;
      const userRole = req.User?.role || "student";
      if (!section_id) {
        logger_default.error("Section ID is required");
        return res.status(400).json(new asyncError_default(400, "Section ID is required", []));
      }
      const getMaterialsResponse = await this.service.getMaterialsBySectionIdForUserService(section_id, userRole);
      if (!getMaterialsResponse?.success) {
        logger_default.error("Materials could not be retrieved");
        return res.status(getMaterialsResponse.status).json(new asyncError_default(getMaterialsResponse.status, getMaterialsResponse.message, []));
      }
      return res.status(getMaterialsResponse.status).json(new asyncResponse_default(getMaterialsResponse.status, getMaterialsResponse.message, getMaterialsResponse.data));
    });
    this.updateMaterial = asynchandler_default(async (req, res) => {
      const userId = req.User?.userId;
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      const { id } = req.params;
      const updateData = req.body;
      if (!id) {
        logger_default.error("Material ID is required");
        return res.status(400).json(new asyncError_default(400, "Material ID is required", []));
      }
      const updateMaterialResponse = await this.service.updateMaterialService(id, userId, updateData);
      if (!updateMaterialResponse?.success) {
        logger_default.error("Material could not be updated");
        return res.status(updateMaterialResponse.status).json(new asyncError_default(updateMaterialResponse.status, updateMaterialResponse.message, []));
      }
      return res.status(updateMaterialResponse.status).json(new asyncResponse_default(updateMaterialResponse.status, updateMaterialResponse.message, updateMaterialResponse.data));
    });
    this.deleteMaterial = asynchandler_default(async (req, res) => {
      const { id } = req.body;
      if (!id) {
        logger_default.error("Material ID is required");
        return res.status(400).json(new asyncError_default(400, "Material ID is required", []));
      }
      const deleteMaterialResponse = await this.service.deleteMaterialService(id);
      if (!deleteMaterialResponse?.success) {
        logger_default.error("Material could not be deleted");
        return res.status(deleteMaterialResponse.status).json(new asyncError_default(deleteMaterialResponse.status, deleteMaterialResponse.message, []));
      }
      return res.status(deleteMaterialResponse.status).json(new asyncResponse_default(deleteMaterialResponse.status, deleteMaterialResponse.message, deleteMaterialResponse.data));
    });
    this.reorderMaterials = asynchandler_default(async (req, res) => {
      const { section_id } = req.params;
      const { materialOrders } = req.body;
      if (!section_id || !materialOrders || !Array.isArray(materialOrders)) {
        logger_default.error("Section ID and material orders array are required");
        return res.status(400).json(new asyncError_default(400, "Section ID and material orders array are required", []));
      }
      const reorderMaterialsResponse = await this.service.reorderMaterialsService(section_id, materialOrders);
      if (!reorderMaterialsResponse?.success) {
        logger_default.error("Materials could not be reordered");
        return res.status(reorderMaterialsResponse.status).json(new asyncError_default(reorderMaterialsResponse.status, reorderMaterialsResponse.message, []));
      }
      return res.status(reorderMaterialsResponse.status).json(new asyncResponse_default(reorderMaterialsResponse.status, reorderMaterialsResponse.message, reorderMaterialsResponse.data));
    });
  }
};
var curriculum_controller_default = new CurriculumController();

// src/routes/curriculum/curriculum.routes.ts
var router5 = express5.Router();
router5.post("/create-curriculum", auth_middleware_default, curriculum_controller_default.createCurriculum);
router5.get("/curriculum-by-id/:id", optional_auth_middleware_default, curriculum_controller_default.getCurriculumById);
router5.get("/curriculum-by-course/:course_id", optional_auth_middleware_default, curriculum_controller_default.getCurriculumsByCourseId);
router5.put("/update-curriculum/:id", auth_middleware_default, curriculum_controller_default.updateCurriculum);
router5.delete("/delete-curriculum", auth_middleware_default, curriculum_controller_default.deleteCurriculum);
router5.get("/all-curriculum", curriculum_controller_default.getAllCurriculums);
router5.post("/create-section", auth_middleware_default, curriculum_controller_default.createSection);
router5.get("/section-by-id/:id", optional_auth_middleware_default, curriculum_controller_default.getSectionById);
router5.get("/section-by-curriculum/:curriculum_id", optional_auth_middleware_default, curriculum_controller_default.getSectionsByCurriculumId);
router5.put("/update-section/:id", auth_middleware_default, curriculum_controller_default.updateSection);
router5.delete("/delete-section", auth_middleware_default, curriculum_controller_default.deleteSection);
router5.get("/reorder-section", auth_middleware_default, curriculum_controller_default.reorderSections);
router5.post("/materials-curriculum", auth_middleware_default, curriculum_controller_default.createMaterial);
router5.get("/materials-by-id/:id", optional_auth_middleware_default, curriculum_controller_default.getMaterialById);
router5.get("/materials-by-section/:section_id", optional_auth_middleware_default, curriculum_controller_default.getMaterialsBySectionId);
router5.put("/update-materials/:id", auth_middleware_default, curriculum_controller_default.updateMaterial);
router5.delete("/delete-materials", auth_middleware_default, curriculum_controller_default.deleteMaterial);
router5.get("/reorder-materials", auth_middleware_default, curriculum_controller_default.reorderMaterials);
var curriculum_routes_default = router5;

// src/routes/student/student.routes.ts
import express6 from "express";

// src/services/Users/student.service.ts
var StudentService = class {
  constructor(repository) {
    this.createUserService = async (first_name, last_name, email, phone, role, password, pregnancy_stage, trimester) => {
      return await this.repository.createUser(first_name, last_name, email, phone, role, password, pregnancy_stage, trimester);
    };
    this.loginUserService = async (email, password) => {
      const loginUserResponse = await this.repository.loginUser(email, password);
      if (!loginUserResponse?.success) {
        logger_default.error("Student could not be logged in");
        return new serviceResponse_default(false, loginUserResponse.status, loginUserResponse.message, { accessToken: "" });
      }
      const authtokens = new AuthTokens(loginUserResponse.data);
      const accessToken = authtokens.generateAccessToken();
      if (!accessToken) {
        logger_default.error("Token could not be generated");
        return new serviceResponse_default(false, 401, "Token could not be generated", { accessToken: false });
      }
      return new serviceResponse_default(true, 200, "Student logged in successfully", {
        accessToken
      });
    };
    this.getAllStudentsService = async (afterId, userId) => {
      const getAllStudentsResponse = await this.repository.getAllStudents(afterId);
      if (!getAllStudentsResponse?.success) {
        logger_default.error("Students could not be fetched");
        return new serviceResponse_default(false, getAllStudentsResponse.status, getAllStudentsResponse.message, null);
      }
      return getAllStudentsResponse;
    };
    // Get student by ID service
    this.getStudentByIdService = async (studentId, userId) => {
      return await this.repository.getStudentById(studentId, userId);
    };
    this.verifyPhoneNumberService = async (email, otp) => {
      const getOTpResponse = await this.repository.getOtp(email);
      if (!getOTpResponse?.success) {
        logger_default.error("OTP could not be fetched");
        return new serviceResponse_default(false, getOTpResponse.status, getOTpResponse.message, { accessToken: "", first_name: "", last_name: "", email: "", role: "", userId: "" });
      }
      if (getOTpResponse.data.otp !== otp) {
        logger_default.error("Invalid OTP");
        return new serviceResponse_default(false, 400, "Invalid OTP", { accessToken: "", first_name: "", last_name: "", email: "", role: "", userId: "" });
      }
      if (getOTpResponse.data.otp_expiry < /* @__PURE__ */ new Date()) {
        logger_default.error("OTP expired");
        return new serviceResponse_default(false, 400, "OTP expired", { accessToken: "", first_name: "", last_name: "", email: "", role: "", userId: "" });
      }
      const updateVerificationStatusResponse = await this.repository.updateVerificationStatus(email);
      if (!updateVerificationStatusResponse?.success) {
        logger_default.error("Verification status could not be updated");
        return new serviceResponse_default(false, updateVerificationStatusResponse.status, updateVerificationStatusResponse.message, { accessToken: "", first_name: "", last_name: "", email: "", role: "", userId: "" });
      }
      const authtokens = new AuthTokens({ email, userId: updateVerificationStatusResponse.data._id });
      const accessToken = authtokens.generateAccessToken();
      if (!accessToken) {
        logger_default.error("Token could not be generated");
        return new serviceResponse_default(false, 401, "Token could not be generated", { accessToken: "", first_name: "", last_name: "", email: "", role: "", userId: "" });
      }
      const dataToSend = {
        accessToken,
        first_name: updateVerificationStatusResponse.data.first_name,
        last_name: updateVerificationStatusResponse.data.last_name,
        email: updateVerificationStatusResponse.data.email,
        role: updateVerificationStatusResponse.data.role,
        userId: updateVerificationStatusResponse.data._id
      };
      return new serviceResponse_default(true, 200, "Phone number verified successfully", dataToSend);
    };
    // Get student profile service
    this.getStudentProfileService = async (studentId) => {
      return await this.repository.getStudentProfile(studentId);
    };
    // Update student profile service
    this.updateStudentProfileService = async (studentId, updateData) => {
      return await this.repository.updateStudentProfile(studentId, updateData);
    };
    // Get enrolled courses with batches service
    this.getEnrolledCoursesWithBatchesService = async (studentId) => {
      return await this.repository.getEnrolledCoursesWithBatches(studentId);
    };
    // Get student payment history service
    this.getStudentPaymentHistoryService = async (studentId) => {
      return await this.repository.getStudentPaymentHistory(studentId);
    };
    // Verify current password service
    this.verifyCurrentPasswordService = async (userId, currentPassword) => {
      const verifyPasswordResponse = await this.repository.verifyCurrentPassword(userId, currentPassword);
      if (!verifyPasswordResponse?.success) {
        logger_default.error("Password verification failed");
        return new serviceResponse_default(false, verifyPasswordResponse?.status || 400, verifyPasswordResponse?.message || "Password verification failed", null);
      }
      return verifyPasswordResponse;
    };
    // Change password service
    this.changePasswordService = async (userId, newPassword) => {
      const changePasswordResponse = await this.repository.changePassword(userId, newPassword);
      if (!changePasswordResponse?.success) {
        logger_default.error("Password change failed");
        return new serviceResponse_default(false, changePasswordResponse?.status || 400, changePasswordResponse?.message || "Password change failed", null);
      }
      return changePasswordResponse;
    };
    // Delete student service
    this.deleteStudentService = async (studentId, userId) => {
      return await this.repository.deleteStudent(studentId, userId);
    };
    // Delete multiple students service
    this.deleteMultipleStudentsService = async (studentIds, userId) => {
      return await this.repository.deleteMultipleStudents(studentIds, userId);
    };
    this.repository = repository;
  }
};
var student_service_default = StudentService;

// src/models/Payments/payments.model.ts
import mongoose3, { Schema as Schema8 } from "mongoose";
var paymentSchema = new Schema8({
  enrollment_id: {
    type: Schema8.Types.ObjectId,
    ref: "Enrollment",
    required: false
    // Made optional since we create enrollment after payment
  },
  temporary_enrollment_id: {
    type: String,
    required: false
    // Temporary ID used during checkout
  },
  student_id: {
    type: Schema8.Types.ObjectId,
    ref: "Profile",
    required: false
  },
  amount: {
    type: Number,
    required: true,
    min: 0
  },
  currency: {
    type: String,
    required: true,
    default: "INR",
    uppercase: true
  },
  payment_method: {
    type: String,
    required: true,
    enum: ["razorpay", "stripe", "paypal", "bank_transfer", "cash", "upi", "card"]
  },
  status: {
    type: String,
    required: true,
    enum: ["pending", "completed", "failed", "refunded"]
  },
  razorpay_payment_id: {
    type: String,
    required: false
  },
  razorpay_order_id: {
    type: String,
    required: false
  }
}, {
  timestamps: true,
  // This automatically adds createdAt and updatedAt fields
  collection: "payments"
});
paymentSchema.index({ enrollment_id: 1 });
paymentSchema.index({ student_id: 1 });
paymentSchema.index({ status: 1 });
paymentSchema.index({ payment_method: 1 });
paymentSchema.index({ razorpay_payment_id: 1 });
paymentSchema.index({ razorpay_order_id: 1 });
paymentSchema.index({ createdAt: -1 });
paymentSchema.index({ student_id: 1, status: 1 });
paymentSchema.virtual("enrollment_details", {
  ref: "Enrollment",
  localField: "enrollment_id",
  foreignField: "_id",
  justOne: true
});
paymentSchema.virtual("student_details", {
  ref: "Profile",
  localField: "student_id",
  foreignField: "_id",
  justOne: true
});
paymentSchema.set("toJSON", { virtuals: true });
paymentSchema.set("toObject", { virtuals: true });
paymentSchema.pre("save", function(next) {
  if (this.amount < 0) {
    const error = new Error("Payment amount cannot be negative");
    return next(error);
  }
  if (this.payment_method === "razorpay" && this.status === "completed") {
    if (!this.razorpay_payment_id) {
      const error = new Error("Razorpay payment ID is required for completed Razorpay payments");
      return next(error);
    }
  }
  next();
});
paymentSchema.statics.findByEnrollment = function(enrollmentId) {
  return this.find({ enrollment_id: enrollmentId }).populate("enrollment_id").populate("student_id").sort({ createdAt: -1 });
};
paymentSchema.statics.findByStudent = function(studentId) {
  return this.find({ student_id: studentId }).populate("enrollment_id").sort({ createdAt: -1 });
};
paymentSchema.statics.findByStatus = function(status) {
  return this.find({ status }).populate("enrollment_id").populate("student_id").sort({ createdAt: -1 });
};
paymentSchema.statics.findByDateRange = function(startDate, endDate) {
  return this.find({
    createdAt: {
      $gte: startDate,
      $lte: endDate
    }
  }).populate("enrollment_id").populate("student_id").sort({ createdAt: -1 });
};
paymentSchema.statics.findSuccessful = function() {
  return this.find({ status: "completed" }).populate("enrollment_id").populate("student_id").sort({ createdAt: -1 });
};
paymentSchema.statics.findFailed = function() {
  return this.find({ status: "failed" }).populate("enrollment_id").populate("student_id").sort({ createdAt: -1 });
};
paymentSchema.statics.findRefunded = function() {
  return this.find({ status: "refunded" }).populate("enrollment_id").populate("student_id").sort({ createdAt: -1 });
};
paymentSchema.methods.markCompleted = function(razorpayPaymentId, razorpayOrderId) {
  this.status = "completed";
  if (razorpayPaymentId) this.razorpay_payment_id = razorpayPaymentId;
  if (razorpayOrderId) this.razorpay_order_id = razorpayOrderId;
  return this.save();
};
paymentSchema.methods.markFailed = function() {
  this.status = "failed";
  return this.save();
};
paymentSchema.methods.markRefunded = function() {
  this.status = "refunded";
  return this.save();
};
paymentSchema.methods.getFormattedAmount = function() {
  return `${this.currency} ${this.amount.toFixed(2)}`;
};
paymentSchema.methods.isSuccessful = function() {
  return this.status === "completed";
};
paymentSchema.methods.isPending = function() {
  return this.status === "pending";
};
paymentSchema.methods.isFailed = function() {
  return this.status === "failed";
};
paymentSchema.methods.isRefunded = function() {
  return this.status === "refunded";
};
var Payment = mongoose3.model("Payment", paymentSchema);
var payments_model_default = Payment;

// src/repository/Users/student.repository.ts
import bcrypt2 from "bcryptjs";
var StudentRepository = class {
  constructor() {
    this.createUser = async (first_name, last_name, email, phone, role, password, pregnancy_stage, trimester) => {
      const hashedPassword = await bcrypt2.hash(password, 10);
      const profileData = {
        first_name,
        last_name,
        email,
        phone,
        role,
        pregnancy_stage,
        password: hashedPassword,
        status: role === "student" ? "Not-Enrolled" : void 0,
        verified: role === "student" ? false : void 0
        // Phone number not verified yet for students
      };
      if (pregnancy_stage === "Pregnant" && trimester) {
        profileData.trimester = trimester;
      }
      const profile = await profile_model_default.create(profileData);
      if (!profile) {
        logger_default.error("Profile could not be created");
        return new serviceResponse_default(false, 400, "Profile could not be created", null);
      }
      return new serviceResponse_default(true, 200, "Student created successfully", null);
    };
    this.loginUser = async (email, password) => {
      const profile = await profile_model_default.findOne({ email }).select("_id password");
      if (!profile) {
        logger_default.error("Student not found");
        return new serviceResponse_default(false, 404, "Student not found", null);
      }
      if (!profile.password) {
        logger_default.error("No password set for this user");
        return new serviceResponse_default(false, 400, "No password set for this user", null);
      }
      const isPasswordCorrect = await bcrypt2.compare(password, profile.password);
      if (!isPasswordCorrect) {
        logger_default.error("Invalid password");
        return new serviceResponse_default(false, 401, "Invalid password", null);
      }
      return new serviceResponse_default(true, 200, "Student logged in successfully", {
        userId: profile._id.toString(),
        email
      });
    };
    this.verifyCurrentPassword = async (userId, currentPassword) => {
      const profile = await profile_model_default.findOne({ _id: userId }).select("_id password googleId");
      if (!profile) {
        logger_default.error("User not found");
        return new serviceResponse_default(false, 404, "User not found", null);
      }
      if (profile.googleId) {
        logger_default.error("User logged in with Google, password verification not allowed");
        return new serviceResponse_default(false, 400, "You logged in with Google. Password verification is not available for Google accounts.", null);
      }
      if (!profile.password) {
        logger_default.error("No password set for this user");
        return new serviceResponse_default(false, 400, "No password set for this user", null);
      }
      const isPasswordCorrect = await bcrypt2.compare(currentPassword, profile.password);
      if (!isPasswordCorrect) {
        logger_default.error("Current password is incorrect");
        return new serviceResponse_default(false, 401, "Current password is incorrect", null);
      }
      return new serviceResponse_default(true, 200, "Current password verified successfully", {
        verified: true
      });
    };
    this.changePassword = async (userId, newPassword) => {
      const profile = await profile_model_default.findOne({ _id: userId }).select("_id password googleId");
      if (!profile) {
        logger_default.error("User not found");
        return new serviceResponse_default(false, 404, "User not found", null);
      }
      if (profile.googleId) {
        logger_default.error("User logged in with Google, password change not allowed");
        return new serviceResponse_default(false, 400, "You logged in with Google. Password change is not available for Google accounts.", null);
      }
      const hashedPassword = await bcrypt2.hash(newPassword, 10);
      const updatedProfile = await profile_model_default.findByIdAndUpdate(
        userId,
        { password: hashedPassword },
        { new: true }
      );
      if (!updatedProfile) {
        logger_default.error("Failed to update password");
        return new serviceResponse_default(false, 500, "Failed to update password", null);
      }
      return new serviceResponse_default(true, 200, "Password changed successfully", {
        success: true
      });
    };
    this.getAllStudents = async (afterId) => {
      let getStudents;
      if (!afterId) {
        getStudents = await profile_model_default.find({ role: "student" }).sort({ _id: -1 }).limit(10);
      } else {
        getStudents = await profile_model_default.find({ _id: { $lt: afterId }, role: "student" }).sort({ _id: -1 }).limit(10);
      }
      if (!getStudents) {
        logger_default.error("Students could not be fetched");
        return new serviceResponse_default(false, 404, "Students could not be fetched", null);
      }
      const studentsWithEnrollmentStatus = await Promise.all(
        getStudents.map(async (student) => {
          const enrollment = await enrollments_model_default.findOne({ student_id: student._id });
          const updatedStudent = student.toObject();
          updatedStudent.status = enrollment ? "Enrolled" : "Not-Enrolled";
          return updatedStudent;
        })
      );
      let hasMore = false;
      if (getStudents.length === 10) {
        const lastStudentId = getStudents[getStudents.length - 1]._id;
        const moreStudents = await profile_model_default.countDocuments({ _id: { $lt: lastStudentId }, role: "student" });
        hasMore = moreStudents > 0;
      }
      return new serviceResponse_default(true, 200, "Students fetched successfully", {
        students: studentsWithEnrollmentStatus,
        hasMore
      });
    };
    // Get student by ID
    this.getStudentById = async (studentId, userId) => {
      try {
        logger_default.info(`Fetching student details for ID: ${studentId}`);
        const userProfile = await profile_model_default.findById(userId).select("role");
        if (!userProfile || userProfile.role !== "admin") {
          logger_default.error("User is not an admin");
          return new serviceResponse_default(false, 403, "Only admins can view student details", null);
        }
        const student = await profile_model_default.findById(studentId).select("-password");
        if (!student) {
          logger_default.error("Student not found");
          return new serviceResponse_default(false, 404, "Student not found", null);
        }
        logger_default.info(`Successfully fetched student details for: ${studentId}`);
        return new serviceResponse_default(true, 200, "Student details retrieved successfully", student);
      } catch (error) {
        logger_default.error(`Error fetching student ${studentId}: ${error.message}`);
        return new serviceResponse_default(false, 500, "Failed to fetch student details", null);
      }
    };
    this.updateOtp = async (email, phone, otp, otp_expiry) => {
      const profile = await profile_model_default.findOneAndUpdate({ email, phone }, { $set: { otp, otp_expiry } }, { new: true });
      if (!profile) {
        logger_default.error("Profile not found");
        return new serviceResponse_default(false, 404, "Profile not found", null);
      }
      return new serviceResponse_default(true, 200, "OTP updated successfully", profile);
    };
    this.updateVerificationStatus = async (email) => {
      const profile = await profile_model_default.findOneAndUpdate({ email }, { otp: null, otp_expiry: null, verified: true }, { new: true });
      if (!profile) {
        logger_default.error("Profile not found");
        return new serviceResponse_default(false, 404, "Profile not found", null);
      }
      return new serviceResponse_default(true, 200, "Verification status updated successfully", profile);
    };
    this.getOtp = async (email) => {
      const profile = await profile_model_default.findOne({ email }).select("otp otp_expiry");
      if (!profile) {
        logger_default.error("Profile not found");
        return new serviceResponse_default(false, 404, "Profile not found", null);
      }
      return new serviceResponse_default(true, 200, "OTP fetched successfully", profile);
    };
    this.updatePhoneNumber = async (email, phone) => {
      const profile = await profile_model_default.findOneAndUpdate({ email }, { phone }, { new: true });
      if (!profile) {
        logger_default.error("Profile not found");
        return new serviceResponse_default(false, 404, "Profile not found", null);
      }
      return new serviceResponse_default(true, 200, "Phone number updated successfully", profile);
    };
    // Get student profile by ID
    this.getStudentProfile = async (studentId) => {
      try {
        console.log("=== BACKEND: Fetching student profile ===");
        console.log("Student ID:", studentId);
        const student = await profile_model_default.findById(studentId).select("-password -otp -otp_expiry");
        console.log("=== BACKEND: Student data ===");
        console.log("Student found:", !!student);
        if (!student) {
          logger_default.error("Student not found");
          return new serviceResponse_default(false, 404, "Student not found", null);
        }
        if (student.role !== "student") {
          logger_default.error("User is not a student");
          return new serviceResponse_default(false, 403, "User is not a student", null);
        }
        console.log("Student profile data:", {
          id: student._id,
          first_name: student.first_name,
          last_name: student.last_name,
          email: student.email,
          phone: student.phone,
          role: student.role,
          pregnancy_stage: student.pregnancy_stage,
          trimester: student.trimester,
          verified: student.verified,
          status: student.status,
          createdAt: student.createdAt
        });
        return new serviceResponse_default(true, 200, "Student profile fetched successfully", student);
      } catch (error) {
        logger_default.error("Error fetching student profile: " + error);
        return new serviceResponse_default(false, 500, "Failed to fetch student profile", null);
      }
    };
    // Update student profile
    this.updateStudentProfile = async (studentId, updateData) => {
      try {
        console.log("=== BACKEND: Updating student profile ===");
        console.log("Student ID:", studentId);
        console.log("Update data:", updateData);
        const student = await profile_model_default.findByIdAndUpdate(
          studentId,
          { $set: updateData },
          { new: true, runValidators: true }
        ).select("-password -otp -otp_expiry");
        if (!student) {
          logger_default.error("Student not found");
          return new serviceResponse_default(false, 404, "Student not found", null);
        }
        if (student.role !== "student") {
          logger_default.error("User is not a student");
          return new serviceResponse_default(false, 403, "User is not a student", null);
        }
        console.log("Updated student profile:", {
          id: student._id,
          first_name: student.first_name,
          last_name: student.last_name,
          email: student.email,
          phone: student.phone,
          role: student.role,
          pregnancy_stage: student.pregnancy_stage,
          trimester: student.trimester,
          verified: student.verified,
          status: student.status
        });
        return new serviceResponse_default(true, 200, "Student profile updated successfully", student);
      } catch (error) {
        logger_default.error("Error updating student profile: " + error);
        return new serviceResponse_default(false, 500, "Failed to update student profile", null);
      }
    };
    // Get enrolled courses with batch information for a student
    this.getEnrolledCoursesWithBatches = async (studentId) => {
      try {
        console.log("=== BACKEND: Fetching enrolled courses with batches ===");
        console.log("Student ID:", studentId);
        const student = await profile_model_default.findById(studentId).select("role");
        if (!student) {
          logger_default.error("Student not found");
          return new serviceResponse_default(false, 404, "Student not found", null);
        }
        if (student.role !== "student") {
          logger_default.error("User is not a student");
          return new serviceResponse_default(false, 403, "User is not a student", null);
        }
        const enrollments = await enrollments_model_default.find({
          student_id: studentId
        }).populate({
          path: "course_id",
          select: "title description image_url duration_hours category is_published types price createdAt",
          populate: {
            path: "category",
            select: "name"
          }
        }).populate({
          path: "pricing_plan_id",
          select: "name price"
        }).sort({ createdAt: -1 });
        console.log("Found enrollments for student:", enrollments.length);
        const enrollmentsWithBatches = await Promise.all(
          enrollments.map(async (enrollment) => {
            if (!enrollment.course_id) {
              console.log("Skipping enrollment with null course_id:", enrollment._id);
              return {
                ...enrollment.toObject(),
                batch_id: null
              };
            }
            const batch = await batches_model_default.findOne({
              course_id: enrollment.course_id,
              students: studentId
            }).select("title start_date end_date zoom_join_url zoom_meeting_id zoom_meeting_password");
            console.log("Batch found for enrollment:", {
              course: enrollment.course_id?.title,
              batch: batch?.title || "No batch found",
              payment_status: enrollment.payment_status
            });
            return {
              ...enrollment.toObject(),
              batch_id: batch
            };
          })
        );
        return new serviceResponse_default(true, 200, "Student enrolled courses fetched successfully", {
          enrollments: enrollmentsWithBatches,
          totalCount: enrollmentsWithBatches.length
        });
      } catch (error) {
        logger_default.error("Error fetching student enrolled courses: " + error);
        return new serviceResponse_default(false, 500, "Failed to fetch student enrolled courses", null);
      }
    };
    // Get student payment history
    this.getStudentPaymentHistory = async (studentId) => {
      try {
        console.log("=== BACKEND: Fetching student payment history ===");
        console.log("Student ID:", studentId);
        const student = await profile_model_default.findById(studentId).select("role");
        if (!student) {
          logger_default.error("Student not found");
          return new serviceResponse_default(false, 404, "Student not found", null);
        }
        if (student.role !== "student") {
          logger_default.error("User is not a student");
          return new serviceResponse_default(false, 403, "User is not a student", null);
        }
        const payments = await payments_model_default.find({
          student_id: studentId
        }).populate({
          path: "enrollment_id",
          select: "course_id pricing_plan_id status payment_status createdAt",
          populate: [
            {
              path: "course_id",
              select: "title description image_url",
              populate: {
                path: "category",
                select: "name"
              }
            },
            {
              path: "pricing_plan_id",
              select: "name price currency"
            }
          ]
        }).sort({ createdAt: -1 });
        console.log("Found payments for student:", payments.length);
        if (payments.length > 0) {
          console.log("First payment:", {
            amount: payments[0].amount,
            currency: payments[0].currency,
            status: payments[0].status,
            payment_method: payments[0].payment_method,
            course: payments[0].enrollment_id?.course_id?.title || "No course"
          });
        }
        return new serviceResponse_default(true, 200, "Student payment history fetched successfully", {
          payments,
          totalCount: payments.length
        });
      } catch (error) {
        logger_default.error("Error fetching student payment history: " + error);
        return new serviceResponse_default(false, 500, "Failed to fetch student payment history", null);
      }
    };
    // Delete student by ID
    this.deleteStudent = async (studentId, userId) => {
      try {
        logger_default.info(`Starting deletion of student: ${studentId}`);
        const student = await profile_model_default.findById(studentId);
        if (!student) {
          logger_default.error("Student not found");
          return new serviceResponse_default(false, 404, "Student not found", null);
        }
        const userProfile = await profile_model_default.findById(userId).select("role");
        if (!userProfile || userProfile.role !== "admin") {
          logger_default.error("User is not an admin");
          return new serviceResponse_default(false, 403, "Only admins can delete students", null);
        }
        const deletedEnrollments = await enrollments_model_default.deleteMany({ student_id: studentId });
        logger_default.info(`Deleted ${deletedEnrollments.deletedCount} enrollments for student ${studentId}`);
        const deletedPayments = await payments_model_default.deleteMany({ student_id: studentId });
        logger_default.info(`Deleted ${deletedPayments.deletedCount} payments for student ${studentId}`);
        const deletedStudent = await profile_model_default.findByIdAndDelete(studentId);
        if (!deletedStudent) {
          logger_default.error("Failed to delete student profile");
          return new serviceResponse_default(false, 500, "Failed to delete student", null);
        }
        logger_default.info(`Successfully deleted student: ${studentId}`);
        return new serviceResponse_default(true, 200, "Student deleted successfully", null);
      } catch (error) {
        logger_default.error(`Error deleting student ${studentId}: ${error.message}`);
        return new serviceResponse_default(false, 500, "Failed to delete student", null);
      }
    };
    // Delete multiple students
    this.deleteMultipleStudents = async (studentIds, userId) => {
      try {
        logger_default.info(`Starting bulk deletion of ${studentIds.length} students`);
        const userProfile = await profile_model_default.findById(userId).select("role");
        if (!userProfile || userProfile.role !== "admin") {
          logger_default.error("User is not an admin");
          return new serviceResponse_default(false, 403, "Only admins can delete students", null);
        }
        const existingStudents = await profile_model_default.find({ _id: { $in: studentIds } });
        if (existingStudents.length !== studentIds.length) {
          logger_default.error(`Found ${existingStudents.length} students out of ${studentIds.length} requested`);
          return new serviceResponse_default(false, 404, "Some students not found", null);
        }
        const deletedEnrollments = await enrollments_model_default.deleteMany({ student_id: { $in: studentIds } });
        logger_default.info(`Deleted ${deletedEnrollments.deletedCount} enrollments for ${studentIds.length} students`);
        const deletedPayments = await payments_model_default.deleteMany({ student_id: { $in: studentIds } });
        logger_default.info(`Deleted ${deletedPayments.deletedCount} payments for ${studentIds.length} students`);
        const deletedStudents = await profile_model_default.deleteMany({ _id: { $in: studentIds } });
        if (deletedStudents.deletedCount !== studentIds.length) {
          logger_default.error(`Only deleted ${deletedStudents.deletedCount} out of ${studentIds.length} students`);
          return new serviceResponse_default(false, 500, "Failed to delete all students", null);
        }
        logger_default.info(`Successfully deleted ${deletedStudents.deletedCount} students`);
        return new serviceResponse_default(true, 200, `Successfully deleted ${deletedStudents.deletedCount} students`, null);
      } catch (error) {
        logger_default.error(`Error deleting multiple students: ${error.message}`);
        return new serviceResponse_default(false, 500, "Failed to delete students", null);
      }
    };
  }
};
var student_repository_default = StudentRepository;

// src/services/Whatsapp/sendOTP.service.ts
import axios from "axios";
var SendOTPService = class {
  constructor(email, phoneNumber, repository) {
    this.email = email;
    this.phoneNumber = phoneNumber;
    this.otp = Math.floor(1e5 + Math.random() * 9e5).toString();
    this.repository = repository;
    this.otpExpiry = new Date(Date.now() + 10 * 60 * 1e3);
  }
  async sendOTP() {
    try {
      const otpResponse = await this.repository.updateOtp(this.email, this.phoneNumber, this.otp, this.otpExpiry);
      if (!otpResponse.success) {
        logger_default.error("Failed to update OTP");
        return new serviceResponse_default(false, 500, "Failed to update OTP", null);
      }
      const response = await axios.get(
        `${env.whatsappApiMessageBaseUri}`,
        {
          params: {
            apiToken: env.whatsappApiMessageToken,
            phone_number_id: env.whatsappApiMessagePhoneNumberId,
            template_id: env.whatsappApiMessageOtpTemplateId,
            "templateVariable-loginotp-1": this.otp,
            phone_number: this.phoneNumber
          },
          headers: {
            "Content-Type": "application/json"
          }
        }
      );
      if (response.status === 200) {
        logger_default.info("OTP sent successfully");
        return new serviceResponse_default(true, 200, "OTP sent successfully", { otp: this.otp });
      } else {
        logger_default.error("Failed to send OTP");
        return new serviceResponse_default(false, 500, "Failed to send OTP", null);
      }
    } catch (error) {
      logger_default.error("Failed to send OTP");
      return new serviceResponse_default(false, 500, "Failed to send OTP", null);
    }
  }
};
var sendOTP_service_default = SendOTPService;

// src/controller/student.controller.ts
var StudentController = class {
  constructor() {
    this.repository = new student_repository_default();
    this.service = new student_service_default(this.repository);
    this.createUser = asynchandler_default(async (req, res) => {
      const { first_name, last_name, email, phone, role, password, pregnancy_stage, trimester } = req.body;
      if (!first_name || !last_name || !email || !phone || !role || !password || !pregnancy_stage) {
        logger_default.error("All fields are required");
        return res.status(400).json(new asyncError_default(400, "All fields are required", []));
      }
      if (pregnancy_stage === "Pregnant" && !trimester) {
        logger_default.error("Trimester is required when pregnancy stage is Pregnant");
        return res.status(400).json(new asyncError_default(400, "Trimester is required when pregnancy stage is Pregnant", []));
      }
      const createUserResponse = await this.service.createUserService(first_name, last_name, email, phone, role, password, pregnancy_stage, trimester);
      if (!createUserResponse?.success) {
        logger_default.error("Student could not be created");
        return res.status(createUserResponse.status).json(new asyncError_default(createUserResponse.status, createUserResponse.message, []));
      }
      const sendOTPResponse = await new sendOTP_service_default(email, phone, this.repository).sendOTP();
      if (!sendOTPResponse?.success) {
        logger_default.error("OTP could not be sent");
        return res.status(sendOTPResponse.status).json(new asyncError_default(sendOTPResponse.status, sendOTPResponse.message, []));
      }
      return res.status(createUserResponse.status).json(new asyncResponse_default(createUserResponse.status, "User created successfully. verify your phone number to login", createUserResponse.data));
    });
    this.verifyPhoneNumber = asynchandler_default(async (req, res) => {
      const { email, phone, otp } = req.body;
      if (!email || !phone || !otp) {
        logger_default.error("All fields are required");
        return res.status(400).json(new asyncError_default(400, "All fields are required", []));
      }
      const verifyPhoneNumberResponse = await this.service.verifyPhoneNumberService(email, otp);
      if (!verifyPhoneNumberResponse?.success) {
        logger_default.error("Phone number could not be verified");
        return res.status(verifyPhoneNumberResponse.status).json(new asyncError_default(verifyPhoneNumberResponse.status, verifyPhoneNumberResponse.message, []));
      }
      if (!verifyPhoneNumberResponse.data?.accessToken) {
        logger_default.error("Token could not be generated");
        return res.status(401).json(new asyncError_default(401, "Token could not be generated", []));
      }
      const options = {
        httpOnly: true,
        secure: true
      };
      const dataToSend = {
        accessToken: verifyPhoneNumberResponse.data.accessToken,
        first_name: verifyPhoneNumberResponse.data.first_name,
        last_name: verifyPhoneNumberResponse.data.last_name,
        email: verifyPhoneNumberResponse.data.email,
        role: verifyPhoneNumberResponse.data.role,
        userId: verifyPhoneNumberResponse.data.userId
      };
      return res.status(verifyPhoneNumberResponse.status).cookie("accessToken", dataToSend.accessToken, options).json(new asyncResponse_default(verifyPhoneNumberResponse.status, verifyPhoneNumberResponse.message, dataToSend));
    });
    this.resendOTP = asynchandler_default(async (req, res) => {
      const { email, phone } = req.body;
      if (!email || !phone) {
        logger_default.error("Email and phone are required");
        return res.status(400).json(new asyncError_default(400, "Email and phone are required", []));
      }
      const sendOTPResponse = await new sendOTP_service_default(email, phone, this.repository).sendOTP();
      if (!sendOTPResponse?.success) {
        logger_default.error("OTP could not be sent");
        return res.status(sendOTPResponse.status).json(new asyncError_default(sendOTPResponse.status, sendOTPResponse.message, []));
      }
      return res.status(sendOTPResponse.status).json(new asyncResponse_default(sendOTPResponse.status, "OTP sent successfully", sendOTPResponse.data));
    });
    this.updatePhoneNumber = asynchandler_default(async (req, res) => {
      const { email, phone } = req.body;
      if (!email || !phone) {
        logger_default.error("Email and phone are required");
        return res.status(400).json(new asyncError_default(400, "Email and phone are required", []));
      }
      const updatePhoneResponse = await this.repository.updatePhoneNumber(email, phone);
      if (!updatePhoneResponse?.success) {
        logger_default.error("Phone number could not be updated");
        return res.status(updatePhoneResponse.status).json(new asyncError_default(updatePhoneResponse.status, updatePhoneResponse.message, []));
      }
      return res.status(updatePhoneResponse.status).json(new asyncResponse_default(updatePhoneResponse.status, "Phone number updated successfully", updatePhoneResponse.data));
    });
    this.loginUser = asynchandler_default(async (req, res) => {
      const { email, password } = req.body;
      if (!email || !password) {
        logger_default.error("All fields are required");
        return res.status(400).json(new asyncError_default(400, "All fields are required", []));
      }
      const loginUserResponse = await this.service.loginUserService(email, password);
      if (!loginUserResponse?.success) {
        logger_default.error("Student could not be logged in");
        return res.status(loginUserResponse.status).json(new asyncError_default(loginUserResponse.status, loginUserResponse.message, []));
      }
      const options = {
        httpOnly: true,
        secure: true
      };
      return res.status(loginUserResponse.status).cookie("accessToken", loginUserResponse.data.accessToken, options).json(new asyncResponse_default(loginUserResponse.status, loginUserResponse.message, loginUserResponse.data));
    });
    this.logoutUser = asynchandler_default(async (req, res) => {
      const userDetails = req.User;
      if (!userDetails) {
        logger_default.error("Student not authenticated");
        return res.status(401).json(new asyncError_default(401, "Student not authenticated", []));
      }
      const options = {
        httpOnly: true,
        secure: true
      };
      logger_default.info(`Student ${userDetails.email} logged out successfully`);
      return res.status(200).clearCookie("accessToken", options).json(new asyncResponse_default(200, "Student logged out successfully", { userId: userDetails.userId }));
    });
    this.getAllStudents = asynchandler_default(async (req, res) => {
      const reset = req.query.reset === "true";
      let afterId = req.nextTokenForStudent?.index?.toString();
      if (reset) {
        afterId = void 0;
      }
      const userId = req.User?.userId;
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      const getAllStudentsResponse = await this.service.getAllStudentsService(afterId, userId);
      if (!getAllStudentsResponse?.success) {
        logger_default.error("Students could not be fetched");
        return res.status(getAllStudentsResponse.status).json(new asyncError_default(getAllStudentsResponse.status, getAllStudentsResponse.message, []));
      }
      let nextTokenStr = null;
      if (getAllStudentsResponse.data?.students && getAllStudentsResponse.data.students.length > 0) {
        const lastStudent = getAllStudentsResponse.data.students[getAllStudentsResponse.data.students.length - 1];
        const nextToken = new NextTokens(lastStudent._id.toString());
        nextTokenStr = nextToken.generateNextToken();
      }
      return res.status(getAllStudentsResponse.status).json(new asyncResponse_default(
        getAllStudentsResponse.status,
        getAllStudentsResponse.message,
        {
          ...getAllStudentsResponse.data,
          nextToken: nextTokenStr
        }
      ));
    });
    // Get student by ID
    this.getStudentById = asynchandler_default(async (req, res) => {
      const { id } = req.params;
      const userId = req.User?.userId;
      if (!id) {
        logger_default.error("Student ID not provided");
        return res.status(400).json(new asyncError_default(400, "Student ID is required", []));
      }
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      const getStudentResponse = await this.service.getStudentByIdService(id, userId);
      if (!getStudentResponse?.success) {
        logger_default.error("Student could not be fetched");
        return res.status(getStudentResponse?.status || 500).json(new asyncError_default(getStudentResponse?.status || 500, getStudentResponse?.message || "Internal server error", []));
      }
      return res.status(getStudentResponse.status).json(new asyncResponse_default(getStudentResponse.status, getStudentResponse.message, getStudentResponse.data));
    });
    // Get student profile
    this.getStudentProfile = asynchandler_default(async (req, res) => {
      const userId = req.User?.userId;
      console.log("userId in getStudentProfile:", userId);
      if (!userId) {
        logger_default.error("User not authenticated in getStudentProfile");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      logger_default.info(`Fetching profile for student: ${userId}`);
      const getStudentProfileResponse = await this.service.getStudentProfileService(userId);
      if (!getStudentProfileResponse?.success) {
        logger_default.error(`Failed to fetch student profile: ${getStudentProfileResponse.message}`);
        return res.status(getStudentProfileResponse.status).json(new asyncError_default(getStudentProfileResponse.status, getStudentProfileResponse.message, []));
      }
      logger_default.info(`Successfully fetched student profile for: ${userId}`);
      return res.status(getStudentProfileResponse.status).json(new asyncResponse_default(getStudentProfileResponse.status, getStudentProfileResponse.message, getStudentProfileResponse.data));
    });
    // Update student profile
    this.updateStudentProfile = asynchandler_default(async (req, res) => {
      const userId = req.User?.userId;
      const updateData = req.body;
      if (!userId) {
        logger_default.error("User not authenticated in updateStudentProfile");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      const { password, otp, otp_expiry, role, googleId, ...allowedUpdateData } = updateData;
      logger_default.info(`Updating profile for student: ${userId}`);
      const updateStudentProfileResponse = await this.service.updateStudentProfileService(userId, allowedUpdateData);
      if (!updateStudentProfileResponse?.success) {
        logger_default.error(`Failed to update student profile: ${updateStudentProfileResponse.message}`);
        return res.status(updateStudentProfileResponse.status).json(new asyncError_default(updateStudentProfileResponse.status, updateStudentProfileResponse.message, []));
      }
      logger_default.info(`Successfully updated student profile for: ${userId}`);
      return res.status(updateStudentProfileResponse.status).json(new asyncResponse_default(updateStudentProfileResponse.status, updateStudentProfileResponse.message, updateStudentProfileResponse.data));
    });
    // Get enrolled courses with batches
    this.getEnrolledCoursesWithBatches = asynchandler_default(async (req, res) => {
      const userId = req.User?.userId;
      if (!userId) {
        logger_default.error("User not authenticated in getEnrolledCoursesWithBatches");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      logger_default.info(`Fetching enrolled courses with batches for student: ${userId}`);
      const getEnrolledCoursesResponse = await this.service.getEnrolledCoursesWithBatchesService(userId);
      if (!getEnrolledCoursesResponse?.success) {
        logger_default.error(`Failed to fetch enrolled courses: ${getEnrolledCoursesResponse.message}`);
        return res.status(getEnrolledCoursesResponse.status).json(new asyncError_default(getEnrolledCoursesResponse.status, getEnrolledCoursesResponse.message, []));
      }
      logger_default.info(`Successfully fetched enrolled courses for student: ${userId}`);
      return res.status(getEnrolledCoursesResponse.status).json(new asyncResponse_default(getEnrolledCoursesResponse.status, getEnrolledCoursesResponse.message, getEnrolledCoursesResponse.data));
    });
    // Get student payment history
    this.getStudentPaymentHistory = asynchandler_default(async (req, res) => {
      const userId = req.User?.userId;
      if (!userId) {
        logger_default.error("User not authenticated in getStudentPaymentHistory");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      logger_default.info(`Fetching payment history for student: ${userId}`);
      const getPaymentHistoryResponse = await this.service.getStudentPaymentHistoryService(userId);
      if (!getPaymentHistoryResponse?.success) {
        logger_default.error(`Failed to fetch payment history: ${getPaymentHistoryResponse.message}`);
        return res.status(getPaymentHistoryResponse.status).json(new asyncError_default(getPaymentHistoryResponse.status, getPaymentHistoryResponse.message, []));
      }
      logger_default.info(`Successfully fetched payment history for student: ${userId}`);
      return res.status(getPaymentHistoryResponse.status).json(new asyncResponse_default(getPaymentHistoryResponse.status, getPaymentHistoryResponse.message, getPaymentHistoryResponse.data));
    });
    // Verify current password controller
    this.verifyCurrentPassword = asynchandler_default(async (req, res) => {
      const { currentPassword } = req.body;
      const userId = req.User?.userId;
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      if (!currentPassword) {
        logger_default.error("Current password is required");
        return res.status(400).json(new asyncError_default(400, "Current password is required", []));
      }
      logger_default.info(`Verifying current password for user: ${userId}`);
      const verifyPasswordResponse = await this.service.verifyCurrentPasswordService(userId, currentPassword);
      if (!verifyPasswordResponse?.success) {
        logger_default.error(`Password verification failed: ${verifyPasswordResponse.message}`);
        return res.status(verifyPasswordResponse.status).json(new asyncError_default(verifyPasswordResponse.status, verifyPasswordResponse.message, []));
      }
      logger_default.info(`Successfully verified current password for user: ${userId}`);
      return res.status(verifyPasswordResponse.status).json(new asyncResponse_default(verifyPasswordResponse.status, verifyPasswordResponse.message, verifyPasswordResponse.data));
    });
    // Change password controller
    this.changePassword = asynchandler_default(async (req, res) => {
      const { newPassword } = req.body;
      const userId = req.User?.userId;
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      if (!newPassword) {
        logger_default.error("New password is required");
        return res.status(400).json(new asyncError_default(400, "New password is required", []));
      }
      if (newPassword.length < 8) {
        logger_default.error("Password must be at least 8 characters long");
        return res.status(400).json(new asyncError_default(400, "Password must be at least 8 characters long", []));
      }
      logger_default.info(`Changing password for user: ${userId}`);
      const changePasswordResponse = await this.service.changePasswordService(userId, newPassword);
      if (!changePasswordResponse?.success) {
        logger_default.error(`Password change failed: ${changePasswordResponse.message}`);
        return res.status(changePasswordResponse.status).json(new asyncError_default(changePasswordResponse.status, changePasswordResponse.message, []));
      }
      logger_default.info(`Successfully changed password for user: ${userId}`);
      return res.status(changePasswordResponse.status).json(new asyncResponse_default(changePasswordResponse.status, changePasswordResponse.message, changePasswordResponse.data));
    });
    // Delete student by ID
    this.deleteStudent = asynchandler_default(async (req, res) => {
      const { id } = req.params;
      const userId = req.User?.userId;
      if (!id) {
        logger_default.error("Student ID not provided");
        return res.status(400).json(new asyncError_default(400, "Student ID is required", []));
      }
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      const deleteResponse = await this.service.deleteStudentService(id, userId);
      if (!deleteResponse?.success) {
        logger_default.error("Student could not be deleted");
        return res.status(deleteResponse?.status || 500).json(new asyncError_default(deleteResponse?.status || 500, deleteResponse?.message || "Internal server error", []));
      }
      return res.status(deleteResponse.status).json(new asyncResponse_default(deleteResponse.status, deleteResponse.message, deleteResponse.data));
    });
    // Delete multiple students
    this.deleteMultipleStudents = asynchandler_default(async (req, res) => {
      const { studentIds } = req.body;
      const userId = req.User?.userId;
      if (!studentIds || !Array.isArray(studentIds) || studentIds.length === 0) {
        logger_default.error("Student IDs not provided");
        return res.status(400).json(new asyncError_default(400, "Student IDs array is required", []));
      }
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      const deleteResponse = await this.service.deleteMultipleStudentsService(studentIds, userId);
      if (!deleteResponse?.success) {
        logger_default.error("Students could not be deleted");
        return res.status(deleteResponse?.status || 500).json(new asyncError_default(deleteResponse?.status || 500, deleteResponse?.message || "Internal server error", []));
      }
      return res.status(deleteResponse.status).json(new asyncResponse_default(deleteResponse.status, deleteResponse.message, deleteResponse.data));
    });
  }
};
var student_controller_default = new StudentController();

// src/middleware/NextToken/nextTokenForStudent.middleware.ts
var nextTokenMiddlewareForStudent = async (req, res, next) => {
  const token = req.query.nextToken;
  if (!token) {
    req.nextTokenForStudent = void 0;
    next();
    return;
  }
  const nextTokens = new NextTokens(void 0, token);
  const verifiedToken = nextTokens.verifyNextToken();
  if (!verifiedToken) {
    req.nextTokenForStudent = void 0;
    next();
    return;
  }
  req.nextTokenForStudent = verifiedToken;
  next();
};
var nextTokenForStudent_middleware_default = nextTokenMiddlewareForStudent;

// src/routes/student/student.routes.ts
var router6 = express6.Router();
router6.post("/login-student", student_controller_default.loginUser);
router6.post("/create-student", student_controller_default.createUser);
router6.get("/logout-student", auth_middleware_default, student_controller_default.logoutUser);
router6.get("/get-all-students", auth_middleware_default, nextTokenForStudent_middleware_default, student_controller_default.getAllStudents);
router6.get("/profile", auth_middleware_default, student_controller_default.getStudentProfile);
router6.put("/profile", auth_middleware_default, student_controller_default.updateStudentProfile);
router6.get("/enrolled-courses", auth_middleware_default, student_controller_default.getEnrolledCoursesWithBatches);
router6.get("/payment-history", auth_middleware_default, student_controller_default.getStudentPaymentHistory);
router6.post("/verify-current-password", auth_middleware_default, student_controller_default.verifyCurrentPassword);
router6.post("/change-password", auth_middleware_default, student_controller_default.changePassword);
router6.post("/verify-phone-number", student_controller_default.verifyPhoneNumber);
router6.post("/resend-otp", student_controller_default.resendOTP);
router6.post("/update-phone", student_controller_default.updatePhoneNumber);
router6.get("/:id", auth_middleware_default, student_controller_default.getStudentById);
router6.delete("/:id", auth_middleware_default, student_controller_default.deleteStudent);
router6.delete("/bulk/delete", auth_middleware_default, student_controller_default.deleteMultipleStudents);
router6.get("/test", (req, res) => {
  res.json({ success: true, message: "Student routes are working" });
});
var student_routes_default = router6;

// src/routes/trainer/trainer.routes.ts
import express7 from "express";

// src/services/Users/trainer.service.ts
var TrainerService = class {
  constructor(repository) {
    this.createUserService = async (userId, first_name, last_name, email, phone, role, password) => {
      return await this.repository.createUser(userId, first_name, last_name, email, phone, role, password);
    };
    this.loginUserService = async (email, password) => {
      const loginUserResponse = await this.repository.loginUser(email, password);
      if (!loginUserResponse?.success) {
        logger_default.error("Trainer could not be logged in");
        return new serviceResponse_default(false, loginUserResponse.status, loginUserResponse.message, { accessToken: "" });
      }
      const authtokens = new AuthTokens(loginUserResponse.data);
      const accessToken = authtokens.generateAccessToken();
      if (!accessToken) {
        logger_default.error("Token could not be generated");
        return new serviceResponse_default(false, 401, "Token could not be generated", { accessToken: false });
      }
      return new serviceResponse_default(true, 200, "Trainer logged in successfully", {
        accessToken
      });
    };
    this.getAllTrainersService = async (afterId, userId) => {
      return await this.repository.getAllTrainers(afterId, userId);
    };
    // Get trainer by ID service
    this.getTrainerByIdService = async (trainerId, userId) => {
      return await this.repository.getTrainerById(trainerId, userId);
    };
    // Delete trainer service
    this.deleteTrainerService = async (trainerId, userId) => {
      return await this.repository.deleteTrainer(trainerId, userId);
    };
    this.getTrainerProfileService = async (trainerId) => {
      return await this.repository.getTrainerProfile(trainerId);
    };
    this.updateTrainerProfileService = async (trainerId, updateData) => {
      return await this.repository.updateTrainerProfile(trainerId, updateData);
    };
    this.getTrainerCoursesService = async (trainerId) => {
      return await this.repository.getTrainerCourses(trainerId);
    };
    this.getTrainerBatchesService = async (trainerId) => {
      return await this.repository.getTrainerBatches(trainerId);
    };
    this.verifyCurrentPasswordService = async (trainerId, currentPassword) => {
      return await this.repository.verifyCurrentPassword(trainerId, currentPassword);
    };
    this.changePasswordService = async (trainerId, newPassword) => {
      return await this.repository.changePassword(trainerId, newPassword);
    };
    this.repository = repository;
  }
};
var trainer_service_default = TrainerService;

// src/repository/Users/trainer.repository.ts
import bcrypt3 from "bcryptjs";
var TrainerRepository = class {
  constructor() {
    this.createUser = async (userId, first_name, last_name, email, phone, role, password) => {
      const checkProfile = await profile_model_default.findById(userId).select("role");
      if (!checkProfile) {
        logger_default.error("Profile not found");
        return new serviceResponse_default(false, 404, "Profile not found", null);
      }
      if (checkProfile.role !== "admin") {
        logger_default.error("User is not an admin");
        return new serviceResponse_default(false, 403, "User is not an admin", null);
      }
      const hashedPassword = await bcrypt3.hash(password, 10);
      const profile = await profile_model_default.create({
        first_name,
        last_name,
        email,
        phone,
        role,
        password: hashedPassword
      });
      if (!profile) {
        logger_default.error("Profile could not be created");
        return new serviceResponse_default(false, 400, "Profile could not be created", null);
      }
      return new serviceResponse_default(true, 200, "Trainer created successfully", null);
    };
    this.loginUser = async (email, password) => {
      const profile = await profile_model_default.findOne({ email }).select("_id password");
      if (!profile) {
        logger_default.error("Trainer not found");
        return new serviceResponse_default(false, 404, "Trainer not found", null);
      }
      const isPasswordCorrect = await bcrypt3.compare(password, profile.password || "");
      if (!isPasswordCorrect) {
        logger_default.error("Invalid password");
        return new serviceResponse_default(false, 401, "Invalid password", null);
      }
      return new serviceResponse_default(true, 200, "Trainer logged in successfully", {
        userId: profile._id.toString(),
        email
      });
    };
    this.getAllTrainers = async (afterId, userId) => {
      try {
        const getUser = await profile_model_default.findById(userId).select("role");
        if (!getUser) {
          logger_default.error("User not found");
          return new serviceResponse_default(false, 404, "User not found", null);
        }
        if (getUser.role !== "admin") {
          logger_default.error("User is not an admin");
          return new serviceResponse_default(false, 403, "User is not an admin", null);
        }
        let getTrainers = [];
        if (!afterId) {
          getTrainers = await profile_model_default.find({ role: "trainer" }).sort({ _id: -1 }).limit(10);
        } else {
          getTrainers = await profile_model_default.find({ _id: { $lt: afterId }, role: "trainer" }).sort({ _id: -1 }).limit(10);
        }
        if (!getTrainers || getTrainers.length === 0) {
          logger_default.error("Trainers could not be fetched");
          return new serviceResponse_default(false, 404, "Trainers not found", null);
        }
        return new serviceResponse_default(true, 200, "Trainers fetched successfully", { trainers: getTrainers });
      } catch (error) {
        logger_default.error("Trainers could not be fetched");
        return new serviceResponse_default(false, 500, "Trainers could not be fetched", null);
      }
    };
    // Get trainer by ID
    this.getTrainerById = async (trainerId, userId) => {
      try {
        logger_default.info(`Fetching trainer details for ID: ${trainerId}`);
        const userProfile = await profile_model_default.findById(userId).select("role");
        if (!userProfile || userProfile.role !== "admin") {
          logger_default.error("User is not an admin");
          return new serviceResponse_default(false, 403, "Only admins can view trainer details", null);
        }
        const trainer = await profile_model_default.findById(trainerId).select("-password");
        if (!trainer) {
          logger_default.error("Trainer not found");
          return new serviceResponse_default(false, 404, "Trainer not found", null);
        }
        logger_default.info(`Successfully fetched trainer details for: ${trainerId}`);
        return new serviceResponse_default(true, 200, "Trainer details retrieved successfully", trainer);
      } catch (error) {
        logger_default.error(`Error fetching trainer ${trainerId}: ${error.message}`);
        return new serviceResponse_default(false, 500, "Failed to fetch trainer details", null);
      }
    };
    // Delete trainer by ID
    this.deleteTrainer = async (trainerId, userId) => {
      try {
        logger_default.info(`Starting deletion of trainer: ${trainerId}`);
        const trainer = await profile_model_default.findById(trainerId);
        if (!trainer) {
          logger_default.error("Trainer not found");
          return new serviceResponse_default(false, 404, "Trainer not found", null);
        }
        const userProfile = await profile_model_default.findById(userId).select("role");
        if (!userProfile || userProfile.role !== "admin") {
          logger_default.error("User is not an admin");
          return new serviceResponse_default(false, 403, "Only admins can delete trainers", null);
        }
        const deletedTrainer = await profile_model_default.findByIdAndDelete(trainerId);
        if (!deletedTrainer) {
          logger_default.error("Failed to delete trainer profile");
          return new serviceResponse_default(false, 500, "Failed to delete trainer", null);
        }
        logger_default.info(`Successfully deleted trainer: ${trainerId}`);
        return new serviceResponse_default(true, 200, "Trainer deleted successfully", null);
      } catch (error) {
        logger_default.error(`Error deleting trainer ${trainerId}: ${error.message}`);
        return new serviceResponse_default(false, 500, "Failed to delete trainer", null);
      }
    };
    // Get trainer profile by ID with populated courses
    this.getTrainerProfile = async (trainerId) => {
      try {
        console.log("=== BACKEND: Fetching trainer profile ===");
        console.log("Trainer ID:", trainerId);
        const trainer = await profile_model_default.findById(trainerId).select("-password -otp -otp_expiry").populate({
          path: "courses",
          select: "title description image_url duration_hours category is_published types price createdAt",
          populate: {
            path: "category",
            select: "name"
          }
        });
        console.log("=== BACKEND: Trainer data ===");
        console.log("Trainer found:", !!trainer);
        console.log("Trainer courses field:", trainer?.courses);
        console.log("Number of courses:", trainer?.courses ? trainer.courses.length : 0);
        if (trainer?.courses && trainer.courses.length > 0) {
          console.log("First course:", trainer.courses[0]);
        }
        const coursesWithTrainer = await course_model_default.find({ trainers: trainerId });
        console.log("=== BACKEND: Courses with this trainer ===");
        console.log("Courses where trainer is assigned:", coursesWithTrainer.length);
        if (coursesWithTrainer.length > 0) {
          console.log("First course with trainer:", coursesWithTrainer[0]);
        }
        if (!trainer) {
          logger_default.error("Trainer not found");
          return new serviceResponse_default(false, 404, "Trainer not found", null);
        }
        if (trainer.role !== "trainer") {
          logger_default.error("User is not a trainer");
          return new serviceResponse_default(false, 403, "User is not a trainer", null);
        }
        if ((!trainer.courses || trainer.courses.length === 0) && coursesWithTrainer.length > 0) {
          console.log("=== BACKEND: Adding courses to trainer profile ===");
          trainer.courses = coursesWithTrainer;
          console.log("Updated trainer courses:", trainer.courses.length);
        }
        console.log("=== BACKEND: Returning trainer data ===");
        console.log("Full trainer object:", JSON.stringify(trainer, null, 2));
        return new serviceResponse_default(true, 200, "Trainer profile fetched successfully", trainer);
      } catch (error) {
        logger_default.error(`Error fetching trainer profile: ${error}`);
        return new serviceResponse_default(false, 500, "Could not fetch trainer profile", null);
      }
    };
    // Update trainer profile
    this.updateTrainerProfile = async (trainerId, updateData) => {
      try {
        const trainer = await profile_model_default.findById(trainerId);
        if (!trainer) {
          logger_default.error("Trainer not found");
          return new serviceResponse_default(false, 404, "Trainer not found", null);
        }
        if (trainer.role !== "trainer") {
          logger_default.error("User is not a trainer");
          return new serviceResponse_default(false, 403, "User is not a trainer", null);
        }
        const allowedFields = ["first_name", "last_name", "phone"];
        const filteredUpdateData = {};
        for (const field of allowedFields) {
          if (updateData[field] !== void 0) {
            filteredUpdateData[field] = updateData[field];
          }
        }
        const updatedTrainer = await profile_model_default.findByIdAndUpdate(
          trainerId,
          filteredUpdateData,
          { new: true, runValidators: true }
        ).select("-password -otp -otp_expiry");
        if (!updatedTrainer) {
          logger_default.error("Could not update trainer profile");
          return new serviceResponse_default(false, 400, "Could not update trainer profile", null);
        }
        return new serviceResponse_default(true, 200, "Trainer profile updated successfully", updatedTrainer);
      } catch (error) {
        logger_default.error(`Error updating trainer profile: ${error}`);
        return new serviceResponse_default(false, 500, "Could not update trainer profile", null);
      }
    };
    // Get courses assigned to trainer
    this.getTrainerCourses = async (trainerId) => {
      try {
        const trainer = await profile_model_default.findById(trainerId);
        if (!trainer) {
          logger_default.error("Trainer not found");
          return new serviceResponse_default(false, 404, "Trainer not found", null);
        }
        if (trainer.role !== "trainer") {
          logger_default.error("User is not a trainer");
          return new serviceResponse_default(false, 403, "User is not a trainer", null);
        }
        const courses = await course_model_default.find({
          trainers: trainerId
        }).populate({
          path: "category",
          select: "name"
        }).sort({ createdAt: -1 });
        return new serviceResponse_default(true, 200, "Trainer courses fetched successfully", courses);
      } catch (error) {
        logger_default.error("Error fetching trainer courses: " + error);
        return new serviceResponse_default(false, 500, "Could not fetch trainer courses", null);
      }
    };
    // Get batches assigned to trainer
    this.getTrainerBatches = async (trainerId) => {
      try {
        const trainer = await profile_model_default.findById(trainerId);
        if (!trainer) {
          logger_default.error("Trainer not found");
          return new serviceResponse_default(false, 404, "Trainer not found", null);
        }
        if (trainer.role !== "trainer") {
          logger_default.error("User is not a trainer");
          return new serviceResponse_default(false, 403, "User is not a trainer", null);
        }
        const batches = await batches_model_default.find({
          trainer_id: trainerId
        }).populate({
          path: "course_id",
          select: "title description price"
        }).populate({
          path: "students",
          select: "first_name last_name email"
        }).sort({ createdAt: -1 });
        return new serviceResponse_default(true, 200, "Trainer batches fetched successfully", batches);
      } catch (error) {
        logger_default.error("Error fetching trainer batches: " + error);
        return new serviceResponse_default(false, 500, "Could not fetch trainer batches", null);
      }
    };
    // Verify current password
    this.verifyCurrentPassword = async (trainerId, currentPassword) => {
      try {
        const trainer = await profile_model_default.findById(trainerId).select("password googleId");
        if (!trainer) {
          logger_default.error("Trainer not found");
          return new serviceResponse_default(false, 404, "Trainer not found", null);
        }
        if (trainer.googleId) {
          logger_default.error("Trainer logged in with Google, cannot verify password");
          return new serviceResponse_default(false, 400, "You logged in with Google, so you don't have a password to verify", null);
        }
        if (!trainer.password) {
          logger_default.error("Trainer has no password set");
          return new serviceResponse_default(false, 400, "No password set for this account", null);
        }
        const isPasswordCorrect = await bcrypt3.compare(currentPassword, trainer.password);
        if (!isPasswordCorrect) {
          logger_default.error("Current password is incorrect");
          return new serviceResponse_default(false, 401, "Current password is incorrect", null);
        }
        return new serviceResponse_default(true, 200, "Current password verified successfully", { verified: true });
      } catch (error) {
        logger_default.error(`Error verifying current password: ${error}`);
        return new serviceResponse_default(false, 500, "Could not verify current password", null);
      }
    };
    // Change password
    this.changePassword = async (trainerId, newPassword) => {
      try {
        const trainer = await profile_model_default.findById(trainerId).select("googleId");
        if (!trainer) {
          logger_default.error("Trainer not found");
          return new serviceResponse_default(false, 404, "Trainer not found", null);
        }
        if (trainer.googleId) {
          logger_default.error("Trainer logged in with Google, cannot change password");
          return new serviceResponse_default(false, 400, "You logged in with Google, so you cannot change your password", null);
        }
        const hashedPassword = await bcrypt3.hash(newPassword, 10);
        const updatedTrainer = await profile_model_default.findByIdAndUpdate(
          trainerId,
          { password: hashedPassword },
          { new: true, runValidators: true }
        ).select("-password -otp -otp_expiry");
        if (!updatedTrainer) {
          logger_default.error("Could not update trainer password");
          return new serviceResponse_default(false, 400, "Could not update password", null);
        }
        return new serviceResponse_default(true, 200, "Password changed successfully", updatedTrainer);
      } catch (error) {
        logger_default.error(`Error changing password: ${error}`);
        return new serviceResponse_default(false, 500, "Could not change password", null);
      }
    };
  }
};
var trainer_repository_default = TrainerRepository;

// src/repository/TrainerDashboard/trainerDashboard.repository.ts
var TrainerDashboardRepository = class {
  constructor() {
    // Get trainer dashboard statistics
    this.getTrainerDashboardStats = async (trainerId) => {
      try {
        console.log("getTrainerDashboardStats repository called with trainerId:", trainerId);
        const batches = await batches_model_default.find({ trainer_id: trainerId }).populate("course_id", "title").populate("students", "first_name last_name email");
        if (!batches || batches.length === 0) {
          return new serviceResponse_default(true, 200, "No batches found for trainer", {
            totalBatches: 0,
            totalStudents: 0,
            totalCourses: 0,
            totalRecordings: 0,
            upcomingClasses: 0,
            todaysClasses: 0,
            activeBatches: 0,
            completedBatches: 0
          });
        }
        const batchIds = batches.map((batch) => batch._id);
        const courseIds = [...new Set(batches.map((batch) => batch.course_id?._id).filter(Boolean))];
        const enrollments = await enrollments_model_default.find({
          course_id: { $in: courseIds },
          status: { $in: ["active", "completed"] }
        });
        const recordingsCount = await batches_model_default.countDocuments({
          trainer_id: trainerId,
          zoom_meeting_recording_url: { $exists: true, $nin: [null, ""] }
        });
        const today = /* @__PURE__ */ new Date();
        const upcomingBatches = batches.filter((batch) => new Date(batch.end_date) >= today);
        const todaysBatches = batches.filter((batch) => {
          const startDate = new Date(batch.start_date);
          const endDate = new Date(batch.end_date);
          return startDate <= today && endDate >= today;
        });
        const activeBatches = batches.filter((batch) => {
          const startDate = new Date(batch.start_date);
          const endDate = new Date(batch.end_date);
          return startDate <= today && endDate >= today;
        }).length;
        const completedBatches = batches.filter((batch) => new Date(batch.end_date) < today).length;
        const stats = {
          totalBatches: batches.length,
          totalStudents: enrollments.length,
          totalCourses: courseIds.length,
          totalRecordings: recordingsCount,
          upcomingClasses: upcomingBatches.length,
          todaysClasses: todaysBatches.length,
          activeBatches,
          completedBatches
        };
        console.log("Trainer dashboard stats calculated:", stats);
        return new serviceResponse_default(true, 200, "Trainer dashboard stats fetched successfully", stats);
      } catch (error) {
        logger_default.error("Error fetching trainer dashboard stats: " + error);
        return new serviceResponse_default(false, 500, "Failed to fetch trainer dashboard stats", null);
      }
    };
    // Get trainer's upcoming classes
    this.getTrainerUpcomingClasses = async (trainerId, limit = 5) => {
      try {
        console.log("getTrainerUpcomingClasses repository called with trainerId:", trainerId);
        const today = /* @__PURE__ */ new Date();
        const upcomingBatches = await batches_model_default.find({
          trainer_id: trainerId,
          end_date: { $gte: today }
        }).populate("course_id", "title").populate("schedule", "day_of_week start_time end_time").sort({ start_date: 1 }).limit(limit);
        const formattedClasses = upcomingBatches.map((batch) => ({
          _id: batch._id,
          batchName: batch.title,
          courseName: batch.course_id?.title || "N/A",
          startDate: batch.start_date,
          endDate: batch.end_date,
          schedule: this.formatBatchTiming(batch.schedule),
          studentCount: batch.students?.length || 0,
          zoomJoinUrl: batch.zoom_join_url,
          zoomStartUrl: batch.zoom_start_url
        }));
        console.log("Found upcoming classes:", formattedClasses.length);
        return new serviceResponse_default(true, 200, "Upcoming classes fetched successfully", formattedClasses);
      } catch (error) {
        logger_default.error("Error fetching trainer upcoming classes: " + error);
        return new serviceResponse_default(false, 500, "Failed to fetch upcoming classes", null);
      }
    };
    // Get trainer's recent recordings
    this.getTrainerRecentRecordings = async (trainerId, limit = 5) => {
      try {
        console.log("getTrainerRecentRecordings repository called with trainerId:", trainerId);
        const recentRecordings = await batches_model_default.find({
          trainer_id: trainerId,
          zoom_meeting_recording_url: { $exists: true, $nin: [null, ""] }
        }).populate("course_id", "title").sort({ updatedAt: -1 }).limit(limit);
        const formattedRecordings = recentRecordings.map((batch) => ({
          _id: batch._id,
          batchName: batch.title,
          courseName: batch.course_id?.title || "N/A",
          recordingUrl: batch.zoom_meeting_recording_url,
          meetingPassword: batch.zoom_meeting_recording_password,
          createdAt: batch.createdAt,
          updatedAt: batch.updatedAt
        }));
        console.log("Found recent recordings:", formattedRecordings.length);
        return new serviceResponse_default(true, 200, "Recent recordings fetched successfully", formattedRecordings);
      } catch (error) {
        logger_default.error("Error fetching trainer recent recordings: " + error);
        return new serviceResponse_default(false, 500, "Failed to fetch recent recordings", null);
      }
    };
    // Get trainer's student progress summary
    this.getTrainerStudentProgress = async (trainerId) => {
      try {
        console.log("getTrainerStudentProgress repository called with trainerId:", trainerId);
        const batches = await batches_model_default.find({ trainer_id: trainerId }).populate("course_id", "title").populate("students", "first_name last_name email");
        if (!batches || batches.length === 0) {
          return new serviceResponse_default(true, 200, "No batches found for trainer", {
            totalStudents: 0,
            activeStudents: 0,
            completedStudents: 0,
            averageProgress: 0
          });
        }
        const courseIds = [...new Set(batches.map((batch) => batch.course_id?._id).filter(Boolean))];
        const enrollments = await enrollments_model_default.find({
          course_id: { $in: courseIds }
        });
        const activeStudents = enrollments.filter((enrollment) => enrollment.status === "active").length;
        const completedStudents = enrollments.filter((enrollment) => enrollment.status === "completed").length;
        const totalStudents = enrollments.length;
        const averageProgress = totalStudents > 0 ? Math.round(completedStudents / totalStudents * 100) : 0;
        const progressData = {
          totalStudents,
          activeStudents,
          completedStudents,
          averageProgress
        };
        console.log("Student progress calculated:", progressData);
        return new serviceResponse_default(true, 200, "Student progress fetched successfully", progressData);
      } catch (error) {
        logger_default.error("Error fetching trainer student progress: " + error);
        return new serviceResponse_default(false, 500, "Failed to fetch student progress", null);
      }
    };
    // Helper method to format batch timing
    this.formatBatchTiming = (schedule) => {
      if (!schedule || schedule.length === 0) {
        return "Not scheduled";
      }
      const firstSchedule = Array.isArray(schedule) ? schedule[0] : schedule;
      if (!firstSchedule) {
        return "Not scheduled";
      }
      const dayOfWeek = firstSchedule.day_of_week || "N/A";
      const startTime = firstSchedule.start_time || "N/A";
      const endTime = firstSchedule.end_time || "N/A";
      const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
      const dayName = typeof dayOfWeek === "number" && dayOfWeek >= 0 && dayOfWeek <= 6 ? dayNames[dayOfWeek] : dayOfWeek;
      const formatTime = (time) => {
        if (!time || time === "N/A") return "N/A";
        const timeParts = time.split(":");
        if (timeParts.length < 2) return time;
        const hours = parseInt(timeParts[0]);
        const minutes = timeParts[1];
        if (isNaN(hours)) return time;
        const period = hours >= 12 ? "PM" : "AM";
        const displayHours = hours === 0 ? 12 : hours > 12 ? hours - 12 : hours;
        return `${displayHours}:${minutes} ${period}`;
      };
      const formattedStartTime = formatTime(startTime);
      const formattedEndTime = formatTime(endTime);
      return `${dayName} ${formattedStartTime} - ${formattedEndTime}`;
    };
    // Get trainer's complete schedule
    this.getTrainerSchedule = async (trainerId) => {
      try {
        console.log("getTrainerSchedule repository called with trainerId:", trainerId);
        const batches = await batches_model_default.find({ trainer_id: trainerId }).populate("course_id", "title").populate("schedule", "day_of_week start_time end_time emailforTheMeeting").sort({ start_date: 1 });
        if (!batches || batches.length === 0) {
          return new serviceResponse_default(true, 200, "No batches found for trainer", []);
        }
        const scheduleData = batches.map((batch) => {
          const schedule = Array.isArray(batch.schedule) ? batch.schedule : [batch.schedule];
          return {
            batchId: batch._id,
            batchName: batch.title,
            courseName: batch.course_id?.title || "N/A",
            startDate: batch.start_date,
            endDate: batch.end_date,
            schedules: schedule.map((s) => ({
              dayOfWeek: s.day_of_week,
              dayName: this.getDayName(s.day_of_week),
              startTime: s.start_time,
              endTime: s.end_time,
              emailforTheMeeting: s.emailforTheMeeting,
              formattedTime: this.formatScheduleTime(s.start_time, s.end_time)
            })),
            zoomJoinUrl: batch.zoom_join_url,
            zoomStartUrl: batch.zoom_start_url,
            studentCount: batch.students?.length || 0
          };
        });
        console.log("Found schedule data for batches:", scheduleData.length);
        return new serviceResponse_default(true, 200, "Trainer schedule fetched successfully", scheduleData);
      } catch (error) {
        logger_default.error("Error fetching trainer schedule: " + error);
        return new serviceResponse_default(false, 500, "Failed to fetch trainer schedule", null);
      }
    };
    // Helper method to get day name from day number
    this.getDayName = (dayOfWeek) => {
      const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
      return dayNames[dayOfWeek] || "Unknown";
    };
    // Helper method to format schedule time
    this.formatScheduleTime = (startTime, endTime) => {
      const formatTime = (time) => {
        if (!time) return "N/A";
        const timeParts = time.split(":");
        if (timeParts.length < 2) return time;
        const hours = parseInt(timeParts[0]);
        const minutes = timeParts[1];
        if (isNaN(hours)) return time;
        const period = hours >= 12 ? "PM" : "AM";
        const displayHours = hours === 0 ? 12 : hours > 12 ? hours - 12 : hours;
        return `${displayHours}:${minutes} ${period}`;
      };
      const formattedStartTime = formatTime(startTime);
      const formattedEndTime = formatTime(endTime);
      return `${formattedStartTime} - ${formattedEndTime}`;
    };
  }
};
var trainerDashboard_repository_default = TrainerDashboardRepository;

// src/services/TrainerDashboard/trainerDashboard.service.ts
var TrainerDashboardService = class {
  constructor(repository) {
    // Get trainer dashboard statistics
    this.getTrainerDashboardStats = async (trainerId) => {
      if (!trainerId) {
        return new serviceResponse_default(false, 400, "Trainer ID is required", null);
      }
      return await this.repository.getTrainerDashboardStats(trainerId);
    };
    // Get trainer's upcoming classes
    this.getTrainerUpcomingClasses = async (trainerId, limit = 5) => {
      if (!trainerId) {
        return new serviceResponse_default(false, 400, "Trainer ID is required", null);
      }
      if (limit < 1 || limit > 20) {
        return new serviceResponse_default(false, 400, "Limit must be between 1 and 20", null);
      }
      return await this.repository.getTrainerUpcomingClasses(trainerId, limit);
    };
    // Get trainer's recent recordings
    this.getTrainerRecentRecordings = async (trainerId, limit = 5) => {
      if (!trainerId) {
        return new serviceResponse_default(false, 400, "Trainer ID is required", null);
      }
      if (limit < 1 || limit > 20) {
        return new serviceResponse_default(false, 400, "Limit must be between 1 and 20", null);
      }
      return await this.repository.getTrainerRecentRecordings(trainerId, limit);
    };
    // Get trainer's student progress
    this.getTrainerStudentProgress = async (trainerId) => {
      if (!trainerId) {
        return new serviceResponse_default(false, 400, "Trainer ID is required", null);
      }
      return await this.repository.getTrainerStudentProgress(trainerId);
    };
    // Get trainer's complete schedule
    this.getTrainerSchedule = async (trainerId) => {
      if (!trainerId) {
        return new serviceResponse_default(false, 400, "Trainer ID is required", null);
      }
      return await this.repository.getTrainerSchedule(trainerId);
    };
    this.repository = repository;
  }
};
var trainerDashboard_service_default = TrainerDashboardService;

// src/controller/trainer.controller.ts
var TrainerController = class {
  constructor() {
    this.repository = new trainer_repository_default();
    this.service = new trainer_service_default(this.repository);
    this.dashboardRepository = new trainerDashboard_repository_default();
    this.dashboardService = new trainerDashboard_service_default(this.dashboardRepository);
    this.createUser = asynchandler_default(async (req, res) => {
      const userid = req.User?.userId;
      if (!userid) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      const { first_name, last_name, email, phone, role, password } = req.body;
      if (!first_name || !last_name || !email || !phone || !role || !password) {
        logger_default.error("All fields are required");
        return res.status(400).json(new asyncError_default(400, "All fields are required", []));
      }
      const createUserResponse = await this.service.createUserService(userid, first_name, last_name, email, phone, role, password);
      if (!createUserResponse?.success) {
        logger_default.error("Trainer could not be created");
        return res.status(createUserResponse.status).json(new asyncError_default(createUserResponse.status, createUserResponse.message, []));
      }
      return res.status(createUserResponse.status).json(new asyncResponse_default(createUserResponse.status, createUserResponse.message, createUserResponse.data));
    });
    this.loginUser = asynchandler_default(async (req, res) => {
      const { email, password } = req.body;
      if (!email || !password) {
        logger_default.error("All fields are required");
        return res.status(400).json(new asyncError_default(400, "All fields are required", []));
      }
      const loginUserResponse = await this.service.loginUserService(email, password);
      if (!loginUserResponse?.success) {
        logger_default.error("Trainer could not be logged in");
        return res.status(loginUserResponse.status).json(new asyncError_default(loginUserResponse.status, loginUserResponse.message, []));
      }
      const options = {
        httpOnly: true,
        secure: true
      };
      return res.status(loginUserResponse.status).cookie("accessToken", loginUserResponse.data.accessToken, options).json(new asyncResponse_default(loginUserResponse.status, loginUserResponse.message, loginUserResponse.data));
    });
    this.logoutUser = asynchandler_default(async (req, res) => {
      const userDetails = req.User;
      if (!userDetails) {
        logger_default.error("Trainer not authenticated");
        return res.status(401).json(new asyncError_default(401, "Trainer not authenticated", []));
      }
      const options = {
        httpOnly: true,
        secure: true
      };
      logger_default.info(`Trainer ${userDetails.email} logged out successfully`);
      return res.status(200).clearCookie("accessToken", options).json(new asyncResponse_default(200, "Trainer logged out successfully", { userId: userDetails.userId }));
    });
    this.getAllTrainers = asynchandler_default(async (req, res) => {
      const reset = req.query.reset === "true";
      let afterId = req.nextTokenForTrainer?.index?.toString();
      if (reset) {
        afterId = void 0;
      }
      const userId = req.User?.userId;
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      const getAllTrainersResponse = await this.service.getAllTrainersService(afterId, userId);
      if (!getAllTrainersResponse?.success) {
        logger_default.error("Trainers could not be fetched");
        return res.status(getAllTrainersResponse.status).json(new asyncError_default(getAllTrainersResponse.status, getAllTrainersResponse.message, []));
      }
      let nextTokenStr = null;
      if (getAllTrainersResponse.data?.trainers && getAllTrainersResponse.data.trainers.length > 0) {
        const lastTrainer = getAllTrainersResponse.data.trainers[getAllTrainersResponse.data.trainers.length - 1];
        const nextToken = new NextTokens(lastTrainer._id.toString());
        nextTokenStr = nextToken.generateNextToken();
      }
      return res.status(getAllTrainersResponse.status).json(new asyncResponse_default(
        getAllTrainersResponse.status,
        getAllTrainersResponse.message,
        {
          ...getAllTrainersResponse.data,
          nextToken: nextTokenStr
        }
      ));
    });
    // Get trainer by ID
    this.getTrainerById = asynchandler_default(async (req, res) => {
      const { id } = req.params;
      const userId = req.User?.userId;
      if (!id) {
        logger_default.error("Trainer ID not provided");
        return res.status(400).json(new asyncError_default(400, "Trainer ID is required", []));
      }
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      const getTrainerResponse = await this.service.getTrainerByIdService(id, userId);
      if (!getTrainerResponse?.success) {
        logger_default.error("Trainer could not be fetched");
        return res.status(getTrainerResponse?.status || 500).json(new asyncError_default(getTrainerResponse?.status || 500, getTrainerResponse?.message || "Internal server error", []));
      }
      return res.status(getTrainerResponse.status).json(new asyncResponse_default(getTrainerResponse.status, getTrainerResponse.message, getTrainerResponse.data));
    });
    // Delete trainer by ID
    this.deleteTrainer = asynchandler_default(async (req, res) => {
      const { id } = req.params;
      const userId = req.User?.userId;
      if (!id) {
        logger_default.error("Trainer ID not provided");
        return res.status(400).json(new asyncError_default(400, "Trainer ID is required", []));
      }
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      const deleteResponse = await this.service.deleteTrainerService(id, userId);
      if (!deleteResponse?.success) {
        logger_default.error("Trainer could not be deleted");
        return res.status(deleteResponse?.status || 500).json(new asyncError_default(deleteResponse?.status || 500, deleteResponse?.message || "Internal server error", []));
      }
      return res.status(deleteResponse.status).json(new asyncResponse_default(deleteResponse.status, deleteResponse.message, deleteResponse.data));
    });
    // Get trainer profile
    this.getTrainerProfile = asynchandler_default(async (req, res) => {
      const userId = req.User?.userId;
      if (!userId) {
        logger_default.error("User not authenticated in getTrainerProfile");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      logger_default.info(`Fetching profile for trainer: ${userId}`);
      const getTrainerProfileResponse = await this.service.getTrainerProfileService(userId);
      if (!getTrainerProfileResponse?.success) {
        logger_default.error(`Failed to fetch trainer profile: ${getTrainerProfileResponse.message}`);
        return res.status(getTrainerProfileResponse.status).json(new asyncError_default(getTrainerProfileResponse.status, getTrainerProfileResponse.message, []));
      }
      logger_default.info(`Successfully fetched trainer profile for: ${userId}`);
      return res.status(getTrainerProfileResponse.status).json(new asyncResponse_default(getTrainerProfileResponse.status, getTrainerProfileResponse.message, getTrainerProfileResponse.data));
    });
    // Update trainer profile
    this.updateTrainerProfile = asynchandler_default(async (req, res) => {
      const userId = req.User?.userId;
      const { first_name, last_name, phone } = req.body;
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      if (!first_name || !last_name || !phone) {
        logger_default.error("Missing required fields");
        return res.status(400).json(new asyncError_default(400, "First name, last name, and phone are required", []));
      }
      const updateData = { first_name, last_name, phone };
      const updateTrainerProfileResponse = await this.service.updateTrainerProfileService(userId, updateData);
      if (!updateTrainerProfileResponse?.success) {
        logger_default.error("Trainer profile could not be updated");
        return res.status(updateTrainerProfileResponse.status).json(new asyncError_default(updateTrainerProfileResponse.status, updateTrainerProfileResponse.message, []));
      }
      return res.status(updateTrainerProfileResponse.status).json(new asyncResponse_default(updateTrainerProfileResponse.status, updateTrainerProfileResponse.message, updateTrainerProfileResponse.data));
    });
    // Get trainer courses
    this.getTrainerCourses = asynchandler_default(async (req, res) => {
      console.log("=== GET TRAINER COURSES CONTROLLER ===");
      console.log("Request received for trainer courses");
      console.log("User ID from request:", req.User?.userId);
      console.log("req.User:", req.User);
      console.log("req.User?.userId:", req.User?.userId);
      const userId = req.User?.userId;
      console.log("userId in getTrainerCourses:", userId);
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      const getTrainerCoursesResponse = await this.service.getTrainerCoursesService(userId);
      if (!getTrainerCoursesResponse?.success) {
        logger_default.error("Trainer courses could not be fetched");
        return res.status(getTrainerCoursesResponse.status).json(new asyncError_default(getTrainerCoursesResponse.status, getTrainerCoursesResponse.message, []));
      }
      return res.status(getTrainerCoursesResponse.status).json(new asyncResponse_default(getTrainerCoursesResponse.status, getTrainerCoursesResponse.message, getTrainerCoursesResponse.data));
    });
    // Get trainer batches
    this.getTrainerBatches = asynchandler_default(async (req, res) => {
      const userId = req.User?.userId;
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      const getTrainerBatchesResponse = await this.service.getTrainerBatchesService(userId);
      if (!getTrainerBatchesResponse?.success) {
        logger_default.error("Trainer batches could not be fetched");
        return res.status(getTrainerBatchesResponse.status).json(new asyncError_default(getTrainerBatchesResponse.status, getTrainerBatchesResponse.message, []));
      }
      return res.status(getTrainerBatchesResponse.status).json(new asyncResponse_default(getTrainerBatchesResponse.status, getTrainerBatchesResponse.message, getTrainerBatchesResponse.data));
    });
    // Get trainer dashboard statistics
    this.getTrainerDashboardStats = asynchandler_default(async (req, res) => {
      const userId = req.User?.userId;
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      const dashboardStatsResponse = await this.dashboardService.getTrainerDashboardStats(userId);
      if (!dashboardStatsResponse?.success) {
        logger_default.error("Trainer dashboard stats could not be fetched");
        return res.status(dashboardStatsResponse.status).json(new asyncError_default(dashboardStatsResponse.status, dashboardStatsResponse.message, []));
      }
      return res.status(dashboardStatsResponse.status).json(new asyncResponse_default(dashboardStatsResponse.status, dashboardStatsResponse.message, dashboardStatsResponse.data));
    });
    // Get trainer's upcoming classes
    this.getTrainerUpcomingClasses = asynchandler_default(async (req, res) => {
      const userId = req.User?.userId;
      const { limit = 5 } = req.query;
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      const upcomingClassesResponse = await this.dashboardService.getTrainerUpcomingClasses(userId, Number(limit));
      if (!upcomingClassesResponse?.success) {
        logger_default.error("Trainer upcoming classes could not be fetched");
        return res.status(upcomingClassesResponse.status).json(new asyncError_default(upcomingClassesResponse.status, upcomingClassesResponse.message, []));
      }
      return res.status(upcomingClassesResponse.status).json(new asyncResponse_default(upcomingClassesResponse.status, upcomingClassesResponse.message, upcomingClassesResponse.data));
    });
    // Get trainer's recent recordings
    this.getTrainerRecentRecordings = asynchandler_default(async (req, res) => {
      const userId = req.User?.userId;
      const { limit = 5 } = req.query;
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      const recentRecordingsResponse = await this.dashboardService.getTrainerRecentRecordings(userId, Number(limit));
      if (!recentRecordingsResponse?.success) {
        logger_default.error("Trainer recent recordings could not be fetched");
        return res.status(recentRecordingsResponse.status).json(new asyncError_default(recentRecordingsResponse.status, recentRecordingsResponse.message, []));
      }
      return res.status(recentRecordingsResponse.status).json(new asyncResponse_default(recentRecordingsResponse.status, recentRecordingsResponse.message, recentRecordingsResponse.data));
    });
    // Get trainer's student progress
    this.getTrainerStudentProgress = asynchandler_default(async (req, res) => {
      const userId = req.User?.userId;
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      const studentProgressResponse = await this.dashboardService.getTrainerStudentProgress(userId);
      if (!studentProgressResponse?.success) {
        logger_default.error("Trainer student progress could not be fetched");
        return res.status(studentProgressResponse.status).json(new asyncError_default(studentProgressResponse.status, studentProgressResponse.message, []));
      }
      return res.status(studentProgressResponse.status).json(new asyncResponse_default(studentProgressResponse.status, studentProgressResponse.message, studentProgressResponse.data));
    });
    // Verify current password
    this.verifyCurrentPassword = asynchandler_default(async (req, res) => {
      const userId = req.User?.userId;
      const { currentPassword } = req.body;
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      if (!currentPassword) {
        logger_default.error("Current password is required");
        return res.status(400).json(new asyncError_default(400, "Current password is required", []));
      }
      const verifyPasswordResponse = await this.service.verifyCurrentPasswordService(userId, currentPassword);
      if (!verifyPasswordResponse?.success) {
        logger_default.error("Password verification failed");
        return res.status(verifyPasswordResponse.status).json(new asyncError_default(verifyPasswordResponse.status, verifyPasswordResponse.message, []));
      }
      return res.status(verifyPasswordResponse.status).json(new asyncResponse_default(verifyPasswordResponse.status, verifyPasswordResponse.message, verifyPasswordResponse.data));
    });
    // Change password
    this.changePassword = asynchandler_default(async (req, res) => {
      const userId = req.User?.userId;
      const { newPassword } = req.body;
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      if (!newPassword || newPassword.length < 8) {
        logger_default.error("New password must be at least 8 characters long");
        return res.status(400).json(new asyncError_default(400, "New password must be at least 8 characters long", []));
      }
      const changePasswordResponse = await this.service.changePasswordService(userId, newPassword);
      if (!changePasswordResponse?.success) {
        logger_default.error("Password change failed");
        return res.status(changePasswordResponse.status).json(new asyncError_default(changePasswordResponse.status, changePasswordResponse.message, []));
      }
      return res.status(changePasswordResponse.status).json(new asyncResponse_default(changePasswordResponse.status, changePasswordResponse.message, changePasswordResponse.data));
    });
    // Get trainer schedule
    this.getTrainerSchedule = asynchandler_default(async (req, res) => {
      const userId = req.User?.userId;
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      const scheduleResponse = await this.dashboardService.getTrainerSchedule(userId);
      if (!scheduleResponse?.success) {
        logger_default.error("Failed to fetch trainer schedule");
        return res.status(scheduleResponse.status).json(new asyncError_default(scheduleResponse.status, scheduleResponse.message, []));
      }
      return res.status(scheduleResponse.status).json(new asyncResponse_default(scheduleResponse.status, scheduleResponse.message, scheduleResponse.data));
    });
  }
};
var trainer_controller_default = new TrainerController();

// src/middleware/NextToken/nextTokenForTrainer.middleware.ts
var nextTokenMiddlewareForTrainer = async (req, res, next) => {
  const token = req.query.nextToken;
  if (!token) {
    req.nextTokenForTrainer = void 0;
    next();
    return;
  }
  const nextTokens = new NextTokens(void 0, token);
  const verifiedToken = nextTokens.verifyNextToken();
  if (!verifiedToken) {
    req.nextTokenForTrainer = void 0;
    next();
    return;
  }
  req.nextTokenForTrainer = verifiedToken;
  next();
};
var nextTokenForTrainer_middleware_default = nextTokenMiddlewareForTrainer;

// src/routes/trainer/trainer.routes.ts
var router7 = express7.Router();
router7.post("/login-trainer", trainer_controller_default.loginUser);
router7.post("/create-trainer", auth_middleware_default, trainer_controller_default.createUser);
router7.get("/logout-trainer", auth_middleware_default, trainer_controller_default.logoutUser);
router7.get("/get-all-trainers", auth_middleware_default, nextTokenForTrainer_middleware_default, trainer_controller_default.getAllTrainers);
router7.get("/profile", auth_middleware_default, trainer_controller_default.getTrainerProfile);
router7.put("/profile", auth_middleware_default, trainer_controller_default.updateTrainerProfile);
router7.post("/verify-current-password", auth_middleware_default, trainer_controller_default.verifyCurrentPassword);
router7.post("/change-password", auth_middleware_default, trainer_controller_default.changePassword);
router7.get("/test", (req, res) => {
  res.json({ status: 200, message: "Trainer routes are working", timestamp: (/* @__PURE__ */ new Date()).toISOString() });
});
router7.get("/courses", auth_middleware_default, trainer_controller_default.getTrainerCourses);
router7.get("/batches", auth_middleware_default, trainer_controller_default.getTrainerBatches);
router7.get("/schedule", auth_middleware_default, trainer_controller_default.getTrainerSchedule);
router7.get("/dashboard/stats", auth_middleware_default, trainer_controller_default.getTrainerDashboardStats);
router7.get("/dashboard/upcoming-classes", auth_middleware_default, trainer_controller_default.getTrainerUpcomingClasses);
router7.get("/dashboard/recent-recordings", auth_middleware_default, trainer_controller_default.getTrainerRecentRecordings);
router7.get("/dashboard/student-progress", auth_middleware_default, trainer_controller_default.getTrainerStudentProgress);
router7.get("/:id", auth_middleware_default, trainer_controller_default.getTrainerById);
router7.delete("/:id", auth_middleware_default, trainer_controller_default.deleteTrainer);
var trainer_routes_default = router7;

// src/routes/trainer/trainer-courses.routes.ts
import { Router } from "express";

// src/repository/trainer/trainer-courses.repository.ts
var TrainerCoursesRepository = class {
  constructor() {
    // Get courses assigned to a trainer
    this.getCoursesByTrainerId = async (trainerId) => {
      try {
        console.log("=== TRAINER COURSES REPOSITORY ===");
        console.log("Getting courses for trainer ID:", trainerId);
        const trainer = await profile_model_default.findById(trainerId).select("role");
        if (!trainer) {
          logger_default.error("Trainer not found");
          return new serviceResponse_default(false, 404, "Trainer not found", null);
        }
        if (trainer.role !== "trainer") {
          logger_default.error("User is not a trainer");
          return new serviceResponse_default(false, 403, "User is not a trainer", null);
        }
        const courses = await course_model_default.find({
          trainers: trainerId
        }).populate({
          path: "category",
          select: "name"
        }).populate({
          path: "created_by",
          select: "first_name last_name"
        }).sort({ createdAt: -1 });
        console.log("Found courses:", courses.length);
        if (courses.length > 0) {
          console.log("First course:", courses[0].title);
        }
        return new serviceResponse_default(true, 200, "Trainer courses fetched successfully", courses);
      } catch (error) {
        logger_default.error("Error fetching trainer courses: " + error);
        return new serviceResponse_default(false, 500, "Could not fetch trainer courses", null);
      }
    };
    // Get course details by course ID for a specific trainer
    this.getCourseByIdForTrainer = async (trainerId, courseId) => {
      try {
        console.log("=== TRAINER COURSE BY ID REPOSITORY ===");
        console.log("Getting course:", courseId, "for trainer:", trainerId);
        const trainer = await profile_model_default.findById(trainerId).select("role");
        if (!trainer) {
          logger_default.error("Trainer not found");
          return new serviceResponse_default(false, 404, "Trainer not found", null);
        }
        if (trainer.role !== "trainer") {
          logger_default.error("User is not a trainer");
          return new serviceResponse_default(false, 403, "User is not a trainer", null);
        }
        const course = await course_model_default.findOne({
          _id: courseId,
          trainers: trainerId,
          is_published: true
        }).populate({
          path: "category",
          select: "name description"
        }).populate({
          path: "created_by",
          select: "first_name last_name email"
        }).populate({
          path: "curriculums",
          select: "title description order"
        });
        if (!course) {
          logger_default.error("Course not found or trainer not assigned to this course");
          return new serviceResponse_default(false, 404, "Course not found or access denied", null);
        }
        console.log("Course found:", course.title);
        return new serviceResponse_default(true, 200, "Course details fetched successfully", course);
      } catch (error) {
        logger_default.error("Error fetching course details: " + error);
        return new serviceResponse_default(false, 500, "Could not fetch course details", null);
      }
    };
    // Get courses count for a trainer
    this.getCoursesCountByTrainerId = async (trainerId) => {
      try {
        console.log("=== TRAINER COURSES COUNT REPOSITORY ===");
        console.log("Getting courses count for trainer ID:", trainerId);
        const trainer = await profile_model_default.findById(trainerId).select("role");
        if (!trainer) {
          logger_default.error("Trainer not found");
          return new serviceResponse_default(false, 404, "Trainer not found", null);
        }
        if (trainer.role !== "trainer") {
          logger_default.error("User is not a trainer");
          return new serviceResponse_default(false, 403, "User is not a trainer", null);
        }
        const count = await course_model_default.countDocuments({
          trainers: trainerId
        });
        console.log("Courses count:", count);
        return new serviceResponse_default(true, 200, "Courses count fetched successfully", { count });
      } catch (error) {
        logger_default.error("Error fetching courses count: " + error);
        return new serviceResponse_default(false, 500, "Could not fetch courses count", null);
      }
    };
  }
};
var trainer_courses_repository_default = TrainerCoursesRepository;

// src/services/trainer/trainer-courses.service.ts
var TrainerCoursesService = class {
  constructor() {
    // Get all courses for a trainer
    this.getTrainerCoursesService = async (trainerId) => {
      try {
        console.log("=== TRAINER COURSES SERVICE ===");
        console.log("Processing request for trainer ID:", trainerId);
        if (!trainerId || trainerId.trim() === "") {
          logger_default.error("Invalid trainer ID provided");
          return new serviceResponse_default(false, 400, "Trainer ID is required", null);
        }
        const result = await this.trainerCoursesRepository.getCoursesByTrainerId(trainerId);
        console.log("Service result:", result.success ? "Success" : "Failed");
        return result;
      } catch (error) {
        logger_default.error("Error in trainer courses service: " + error);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    // Get specific course details for a trainer
    this.getTrainerCourseByIdService = async (trainerId, courseId) => {
      try {
        console.log("=== TRAINER COURSE BY ID SERVICE ===");
        console.log("Processing request for trainer ID:", trainerId, "course ID:", courseId);
        if (!trainerId || trainerId.trim() === "") {
          logger_default.error("Invalid trainer ID provided");
          return new serviceResponse_default(false, 400, "Trainer ID is required", null);
        }
        if (!courseId || courseId.trim() === "") {
          logger_default.error("Invalid course ID provided");
          return new serviceResponse_default(false, 400, "Course ID is required", null);
        }
        const result = await this.trainerCoursesRepository.getCourseByIdForTrainer(trainerId, courseId);
        console.log("Service result:", result.success ? "Success" : "Failed");
        return result;
      } catch (error) {
        logger_default.error("Error in trainer course by ID service: " + error);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    // Get courses count for a trainer
    this.getTrainerCoursesCountService = async (trainerId) => {
      try {
        console.log("=== TRAINER COURSES COUNT SERVICE ===");
        console.log("Processing request for trainer ID:", trainerId);
        if (!trainerId || trainerId.trim() === "") {
          logger_default.error("Invalid trainer ID provided");
          return new serviceResponse_default(false, 400, "Trainer ID is required", null);
        }
        const result = await this.trainerCoursesRepository.getCoursesCountByTrainerId(trainerId);
        console.log("Service result:", result.success ? "Success" : "Failed");
        return result;
      } catch (error) {
        logger_default.error("Error in trainer courses count service: " + error);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    // Get published courses for a trainer
    this.getTrainerPublishedCoursesService = async (trainerId) => {
      try {
        console.log("=== TRAINER PUBLISHED COURSES SERVICE ===");
        console.log("Processing request for trainer ID:", trainerId);
        if (!trainerId || trainerId.trim() === "") {
          logger_default.error("Invalid trainer ID provided");
          return new serviceResponse_default(false, 400, "Trainer ID is required", null);
        }
        const allCoursesResult = await this.trainerCoursesRepository.getCoursesByTrainerId(trainerId);
        if (!allCoursesResult.success) {
          return allCoursesResult;
        }
        const publishedCourses = allCoursesResult.data?.filter((course) => course.is_published) || [];
        console.log("Published courses count:", publishedCourses.length);
        return new serviceResponse_default(true, 200, "Published courses fetched successfully", publishedCourses);
      } catch (error) {
        logger_default.error("Error in trainer published courses service: " + error);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.trainerCoursesRepository = new trainer_courses_repository_default();
  }
};
var trainer_courses_service_default = TrainerCoursesService;

// src/controller/trainer-courses.controller.ts
var TrainerCoursesController = class {
  constructor() {
    // Get all courses for a trainer
    this.getTrainerCourses = async (req, res) => {
      try {
        console.log("=== TRAINER COURSES CONTROLLER ===");
        console.log("Request received for trainer courses");
        console.log("User ID from request:", req.user?.userId);
        const trainerId = req.User?.userId;
        if (!trainerId) {
          console.log("No trainer ID found in request");
          return res.status(401).json({
            success: false,
            message: "Unauthorized - No trainer ID found",
            status: 401
          });
        }
        const result = await this.trainerCoursesService.getTrainerCoursesService(trainerId);
        console.log("Controller result:", result.success ? "Success" : "Failed");
        console.log("Response status:", result.status);
        console.log("Response message:", result.message);
        return res.status(result.status).json({
          success: result.success,
          message: result.message,
          data: result.data,
          status: result.status
        });
      } catch (error) {
        console.error("Error in trainer courses controller:", error);
        logger_default.error("Error in trainer courses controller: " + error);
        return res.status(500).json({
          success: false,
          message: "Internal server error",
          status: 500
        });
      }
    };
    // Get specific course details for a trainer
    this.getTrainerCourseById = async (req, res) => {
      try {
        console.log("=== TRAINER COURSE BY ID CONTROLLER ===");
        console.log("Request received for course details");
        console.log("User ID from request:", req.user?.userId);
        console.log("Course ID from params:", req.params.courseId);
        const trainerId = req.User?.userId;
        const courseId = req.params.courseId;
        if (!trainerId) {
          console.log("No trainer ID found in request");
          return res.status(401).json({
            success: false,
            message: "Unauthorized - No trainer ID found",
            status: 401
          });
        }
        if (!courseId) {
          console.log("No course ID provided");
          return res.status(400).json({
            success: false,
            message: "Course ID is required",
            status: 400
          });
        }
        const result = await this.trainerCoursesService.getTrainerCourseByIdService(trainerId, courseId);
        console.log("Controller result:", result.success ? "Success" : "Failed");
        console.log("Response status:", result.status);
        return res.status(result.status).json({
          success: result.success,
          message: result.message,
          data: result.data,
          status: result.status
        });
      } catch (error) {
        console.error("Error in trainer course by ID controller:", error);
        logger_default.error("Error in trainer course by ID controller: " + error);
        return res.status(500).json({
          success: false,
          message: "Internal server error",
          status: 500
        });
      }
    };
    // Get courses count for a trainer
    this.getTrainerCoursesCount = async (req, res) => {
      try {
        console.log("=== TRAINER COURSES COUNT CONTROLLER ===");
        console.log("Request received for courses count");
        console.log("User ID from request:", req.user?.userId);
        const trainerId = req.User?.userId;
        if (!trainerId) {
          console.log("No trainer ID found in request");
          return res.status(401).json({
            success: false,
            message: "Unauthorized - No trainer ID found",
            status: 401
          });
        }
        const result = await this.trainerCoursesService.getTrainerCoursesCountService(trainerId);
        console.log("Controller result:", result.success ? "Success" : "Failed");
        console.log("Response status:", result.status);
        return res.status(result.status).json({
          success: result.success,
          message: result.message,
          data: result.data,
          status: result.status
        });
      } catch (error) {
        console.error("Error in trainer courses count controller:", error);
        logger_default.error("Error in trainer courses count controller: " + error);
        return res.status(500).json({
          success: false,
          message: "Internal server error",
          status: 500
        });
      }
    };
    // Get published courses for a trainer
    this.getTrainerPublishedCourses = async (req, res) => {
      try {
        console.log("=== TRAINER PUBLISHED COURSES CONTROLLER ===");
        console.log("Request received for published courses");
        console.log("User ID from request:", req.user?.userId);
        const trainerId = req.User?.userId;
        if (!trainerId) {
          console.log("No trainer ID found in request");
          return res.status(401).json({
            success: false,
            message: "Unauthorized - No trainer ID found",
            status: 401
          });
        }
        const result = await this.trainerCoursesService.getTrainerPublishedCoursesService(trainerId);
        console.log("Controller result:", result.success ? "Success" : "Failed");
        console.log("Response status:", result.status);
        return res.status(result.status).json({
          success: result.success,
          message: result.message,
          data: result.data,
          status: result.status
        });
      } catch (error) {
        console.error("Error in trainer published courses controller:", error);
        logger_default.error("Error in trainer published courses controller: " + error);
        return res.status(500).json({
          success: false,
          message: "Internal server error",
          status: 500
        });
      }
    };
    this.trainerCoursesService = new trainer_courses_service_default();
  }
};
var trainer_courses_controller_default = TrainerCoursesController;

// src/routes/trainer/trainer-courses.routes.ts
var router8 = Router();
var trainerCoursesController = new trainer_courses_controller_default();
router8.use(auth_middleware_default);
router8.get("/", trainerCoursesController.getTrainerCourses);
router8.get("/count", trainerCoursesController.getTrainerCoursesCount);
router8.get("/published", trainerCoursesController.getTrainerPublishedCourses);
router8.get("/:courseId", trainerCoursesController.getTrainerCourseById);
var trainer_courses_routes_default = router8;

// src/routes/trainer/trainer-batches.routes.ts
import { Router as Router2 } from "express";

// src/repository/trainer/trainer-batches.repository.ts
var TrainerBatchesRepository = class {
  constructor() {
    // Get batches assigned to a trainer
    this.getBatchesByTrainerId = async (trainerId) => {
      try {
        console.log("=== TRAINER BATCHES REPOSITORY ===");
        console.log("Getting batches for trainer ID:", trainerId);
        const trainer = await profile_model_default.findById(trainerId).select("role");
        if (!trainer) {
          logger_default.error("Trainer not found");
          return new serviceResponse_default(false, 404, "Trainer not found", null);
        }
        if (trainer.role !== "trainer") {
          logger_default.error("User is not a trainer");
          return new serviceResponse_default(false, 403, "User is not a trainer", null);
        }
        const batches = await batches_model_default.find({
          trainer_id: trainerId
        }).populate({
          path: "course_id",
          select: "title description price image_url duration_hours",
          populate: {
            path: "category",
            select: "name"
          }
        }).populate({
          path: "students",
          select: "first_name last_name email phone"
        }).sort({ createdAt: -1 });
        console.log("Found batches:", batches.length);
        if (batches.length > 0) {
          console.log("First batch:", batches[0].title);
        }
        return new serviceResponse_default(true, 200, "Trainer batches fetched successfully", batches);
      } catch (error) {
        logger_default.error("Error fetching trainer batches: " + error);
        return new serviceResponse_default(false, 500, "Could not fetch trainer batches", null);
      }
    };
    // Get batch details by batch ID for a specific trainer
    this.getBatchByIdForTrainer = async (trainerId, batchId) => {
      try {
        console.log("=== TRAINER BATCH BY ID REPOSITORY ===");
        console.log("Getting batch:", batchId, "for trainer:", trainerId);
        const trainer = await profile_model_default.findById(trainerId).select("role");
        if (!trainer) {
          logger_default.error("Trainer not found");
          return new serviceResponse_default(false, 404, "Trainer not found", null);
        }
        if (trainer.role !== "trainer") {
          logger_default.error("User is not a trainer");
          return new serviceResponse_default(false, 403, "User is not a trainer", null);
        }
        const batch = await batches_model_default.findOne({
          _id: batchId,
          trainer_id: trainerId
        }).populate({
          path: "course_id",
          select: "title description price image_url duration_hours types",
          populate: {
            path: "category",
            select: "name description"
          }
        }).populate({
          path: "students",
          select: "first_name last_name email phone role"
        });
        if (!batch) {
          logger_default.error("Batch not found or trainer not assigned to this batch");
          return new serviceResponse_default(false, 404, "Batch not found or access denied", null);
        }
        console.log("Batch found:", batch.title);
        return new serviceResponse_default(true, 200, "Batch details fetched successfully", batch);
      } catch (error) {
        logger_default.error("Error fetching batch details: " + error);
        return new serviceResponse_default(false, 500, "Could not fetch batch details", null);
      }
    };
    // Get batches count for a trainer
    this.getBatchesCountByTrainerId = async (trainerId) => {
      try {
        console.log("=== TRAINER BATCHES COUNT REPOSITORY ===");
        console.log("Getting batches count for trainer ID:", trainerId);
        const trainer = await profile_model_default.findById(trainerId).select("role");
        if (!trainer) {
          logger_default.error("Trainer not found");
          return new serviceResponse_default(false, 404, "Trainer not found", null);
        }
        if (trainer.role !== "trainer") {
          logger_default.error("User is not a trainer");
          return new serviceResponse_default(false, 403, "User is not a trainer", null);
        }
        const count = await batches_model_default.countDocuments({
          trainer_id: trainerId
        });
        console.log("Batches count:", count);
        return new serviceResponse_default(true, 200, "Batches count fetched successfully", { count });
      } catch (error) {
        logger_default.error("Error fetching batches count: " + error);
        return new serviceResponse_default(false, 500, "Could not fetch batches count", null);
      }
    };
    // Get batches for a specific course by trainer
    this.getBatchesByCourseIdForTrainer = async (trainerId, courseId) => {
      try {
        console.log("=== TRAINER BATCHES BY COURSE REPOSITORY ===");
        console.log("Getting batches for course:", courseId, "and trainer:", trainerId);
        const trainer = await profile_model_default.findById(trainerId).select("role");
        if (!trainer) {
          logger_default.error("Trainer not found");
          return new serviceResponse_default(false, 404, "Trainer not found", null);
        }
        if (trainer.role !== "trainer") {
          logger_default.error("User is not a trainer");
          return new serviceResponse_default(false, 403, "User is not a trainer", null);
        }
        const course = await course_model_default.findOne({
          _id: courseId,
          trainers: trainerId
        });
        if (!course) {
          logger_default.error("Course not found or trainer not assigned to this course");
          return new serviceResponse_default(false, 404, "Course not found or access denied", null);
        }
        const batches = await batches_model_default.find({
          course_id: courseId,
          trainer_id: trainerId
        }).populate({
          path: "course_id",
          select: "title description price"
        }).populate({
          path: "students",
          select: "first_name last_name email"
        }).sort({ start_date: 1 });
        console.log("Found batches for course:", batches.length);
        return new serviceResponse_default(true, 200, "Course batches fetched successfully", batches);
      } catch (error) {
        logger_default.error("Error fetching course batches: " + error);
        return new serviceResponse_default(false, 500, "Could not fetch course batches", null);
      }
    };
    // Get active batches for a trainer (current date between start and end date)
    this.getActiveBatchesByTrainerId = async (trainerId) => {
      try {
        console.log("=== TRAINER ACTIVE BATCHES REPOSITORY ===");
        console.log("Getting active batches for trainer ID:", trainerId);
        const trainer = await profile_model_default.findById(trainerId).select("role");
        if (!trainer) {
          logger_default.error("Trainer not found");
          return new serviceResponse_default(false, 404, "Trainer not found", null);
        }
        if (trainer.role !== "trainer") {
          logger_default.error("User is not a trainer");
          return new serviceResponse_default(false, 403, "User is not a trainer", null);
        }
        const currentDate = /* @__PURE__ */ new Date();
        const activeBatches = await batches_model_default.find({
          trainer_id: trainerId,
          start_date: { $lte: currentDate },
          end_date: { $gte: currentDate }
        }).populate({
          path: "course_id",
          select: "title description price image_url",
          populate: {
            path: "category",
            select: "name"
          }
        }).populate({
          path: "students",
          select: "first_name last_name email"
        }).sort({ start_date: 1 });
        console.log("Found active batches:", activeBatches.length);
        return new serviceResponse_default(true, 200, "Active batches fetched successfully", activeBatches);
      } catch (error) {
        logger_default.error("Error fetching active batches: " + error);
        return new serviceResponse_default(false, 500, "Could not fetch active batches", null);
      }
    };
  }
};
var trainer_batches_repository_default = TrainerBatchesRepository;

// src/services/trainer/trainer-batches.service.ts
var TrainerBatchesService = class {
  constructor() {
    // Get all batches for a trainer
    this.getTrainerBatchesService = async (trainerId) => {
      try {
        console.log("=== TRAINER BATCHES SERVICE ===");
        console.log("Processing request for trainer ID:", trainerId);
        if (!trainerId || trainerId.trim() === "") {
          logger_default.error("Invalid trainer ID provided");
          return new serviceResponse_default(false, 400, "Trainer ID is required", null);
        }
        const result = await this.trainerBatchesRepository.getBatchesByTrainerId(trainerId);
        console.log("Service result:", result.success ? "Success" : "Failed");
        return result;
      } catch (error) {
        logger_default.error("Error in trainer batches service: " + error);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    // Get specific batch details for a trainer
    this.getTrainerBatchByIdService = async (trainerId, batchId) => {
      try {
        console.log("=== TRAINER BATCH BY ID SERVICE ===");
        console.log("Processing request for trainer ID:", trainerId, "batch ID:", batchId);
        if (!trainerId || trainerId.trim() === "") {
          logger_default.error("Invalid trainer ID provided");
          return new serviceResponse_default(false, 400, "Trainer ID is required", null);
        }
        if (!batchId || batchId.trim() === "") {
          logger_default.error("Invalid batch ID provided");
          return new serviceResponse_default(false, 400, "Batch ID is required", null);
        }
        const result = await this.trainerBatchesRepository.getBatchByIdForTrainer(trainerId, batchId);
        console.log("Service result:", result.success ? "Success" : "Failed");
        return result;
      } catch (error) {
        logger_default.error("Error in trainer batch by ID service: " + error);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    // Get batches count for a trainer
    this.getTrainerBatchesCountService = async (trainerId) => {
      try {
        console.log("=== TRAINER BATCHES COUNT SERVICE ===");
        console.log("Processing request for trainer ID:", trainerId);
        if (!trainerId || trainerId.trim() === "") {
          logger_default.error("Invalid trainer ID provided");
          return new serviceResponse_default(false, 400, "Trainer ID is required", null);
        }
        const result = await this.trainerBatchesRepository.getBatchesCountByTrainerId(trainerId);
        console.log("Service result:", result.success ? "Success" : "Failed");
        return result;
      } catch (error) {
        logger_default.error("Error in trainer batches count service: " + error);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    // Get batches for a specific course by trainer
    this.getTrainerBatchesByCourseIdService = async (trainerId, courseId) => {
      try {
        console.log("=== TRAINER BATCHES BY COURSE SERVICE ===");
        console.log("Processing request for trainer ID:", trainerId, "course ID:", courseId);
        if (!trainerId || trainerId.trim() === "") {
          logger_default.error("Invalid trainer ID provided");
          return new serviceResponse_default(false, 400, "Trainer ID is required", null);
        }
        if (!courseId || courseId.trim() === "") {
          logger_default.error("Invalid course ID provided");
          return new serviceResponse_default(false, 400, "Course ID is required", null);
        }
        const result = await this.trainerBatchesRepository.getBatchesByCourseIdForTrainer(trainerId, courseId);
        console.log("Service result:", result.success ? "Success" : "Failed");
        return result;
      } catch (error) {
        logger_default.error("Error in trainer batches by course service: " + error);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    // Get active batches for a trainer
    this.getTrainerActiveBatchesService = async (trainerId) => {
      try {
        console.log("=== TRAINER ACTIVE BATCHES SERVICE ===");
        console.log("Processing request for trainer ID:", trainerId);
        if (!trainerId || trainerId.trim() === "") {
          logger_default.error("Invalid trainer ID provided");
          return new serviceResponse_default(false, 400, "Trainer ID is required", null);
        }
        const result = await this.trainerBatchesRepository.getActiveBatchesByTrainerId(trainerId);
        console.log("Service result:", result.success ? "Success" : "Failed");
        return result;
      } catch (error) {
        logger_default.error("Error in trainer active batches service: " + error);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    // Get upcoming batches for a trainer (start date in future)
    this.getTrainerUpcomingBatchesService = async (trainerId) => {
      try {
        console.log("=== TRAINER UPCOMING BATCHES SERVICE ===");
        console.log("Processing request for trainer ID:", trainerId);
        if (!trainerId || trainerId.trim() === "") {
          logger_default.error("Invalid trainer ID provided");
          return new serviceResponse_default(false, 400, "Trainer ID is required", null);
        }
        const allBatchesResult = await this.trainerBatchesRepository.getBatchesByTrainerId(trainerId);
        if (!allBatchesResult.success) {
          return allBatchesResult;
        }
        const currentDate = /* @__PURE__ */ new Date();
        const upcomingBatches = allBatchesResult.data?.filter(
          (batch) => new Date(batch.start_date) > currentDate
        ) || [];
        console.log("Upcoming batches count:", upcomingBatches.length);
        return new serviceResponse_default(true, 200, "Upcoming batches fetched successfully", upcomingBatches);
      } catch (error) {
        logger_default.error("Error in trainer upcoming batches service: " + error);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
    this.trainerBatchesRepository = new trainer_batches_repository_default();
  }
};
var trainer_batches_service_default = TrainerBatchesService;

// src/controller/trainer-batches.controller.ts
var TrainerBatchesController = class {
  constructor() {
    // Get all batches for a trainer
    this.getTrainerBatches = async (req, res) => {
      try {
        console.log("=== TRAINER BATCHES CONTROLLER ===");
        console.log("Request received for trainer batches");
        console.log("User ID from request:", req.User?.userId);
        console.log("Query params:", req.query);
        let trainerId = req.query.trainerId;
        if (!trainerId) {
          trainerId = req.User?.userId;
        }
        if (!trainerId) {
          console.log("No trainer ID found in request");
          return res.status(401).json({
            success: false,
            message: "Unauthorized - No trainer ID found",
            status: 401
          });
        }
        console.log("Using trainer ID:", trainerId);
        const result = await this.trainerBatchesService.getTrainerBatchesService(trainerId);
        console.log("Controller result:", result.success ? "Success" : "Failed");
        console.log("Response status:", result.status);
        console.log("Response message:", result.message);
        return res.status(result.status).json({
          success: result.success,
          message: result.message,
          data: result.data,
          status: result.status
        });
      } catch (error) {
        console.error("Error in trainer batches controller:", error);
        logger_default.error("Error in trainer batches controller: " + error);
        return res.status(500).json({
          success: false,
          message: "Internal server error",
          status: 500
        });
      }
    };
    // Get specific batch details for a trainer
    this.getTrainerBatchById = async (req, res) => {
      try {
        console.log("=== TRAINER BATCH BY ID CONTROLLER ===");
        console.log("Request received for batch details");
        console.log("User ID from request:", req.user?.userId);
        console.log("Batch ID from params:", req.params.batchId);
        const trainerId = req.User?.userId;
        const batchId = req.params.batchId;
        if (!trainerId) {
          console.log("No trainer ID found in request");
          return res.status(401).json({
            success: false,
            message: "Unauthorized - No trainer ID found",
            status: 401
          });
        }
        if (!batchId) {
          console.log("No batch ID provided");
          return res.status(400).json({
            success: false,
            message: "Batch ID is required",
            status: 400
          });
        }
        const result = await this.trainerBatchesService.getTrainerBatchByIdService(trainerId, batchId);
        console.log("Controller result:", result.success ? "Success" : "Failed");
        console.log("Response status:", result.status);
        return res.status(result.status).json({
          success: result.success,
          message: result.message,
          data: result.data,
          status: result.status
        });
      } catch (error) {
        console.error("Error in trainer batch by ID controller:", error);
        logger_default.error("Error in trainer batch by ID controller: " + error);
        return res.status(500).json({
          success: false,
          message: "Internal server error",
          status: 500
        });
      }
    };
    // Get batches count for a trainer
    this.getTrainerBatchesCount = async (req, res) => {
      try {
        console.log("=== TRAINER BATCHES COUNT CONTROLLER ===");
        console.log("Request received for batches count");
        console.log("User ID from request:", req.user?.userId);
        const trainerId = req.User?.userId;
        if (!trainerId) {
          console.log("No trainer ID found in request");
          return res.status(401).json({
            success: false,
            message: "Unauthorized - No trainer ID found",
            status: 401
          });
        }
        const result = await this.trainerBatchesService.getTrainerBatchesCountService(trainerId);
        console.log("Controller result:", result.success ? "Success" : "Failed");
        console.log("Response status:", result.status);
        return res.status(result.status).json({
          success: result.success,
          message: result.message,
          data: result.data,
          status: result.status
        });
      } catch (error) {
        console.error("Error in trainer batches count controller:", error);
        logger_default.error("Error in trainer batches count controller: " + error);
        return res.status(500).json({
          success: false,
          message: "Internal server error",
          status: 500
        });
      }
    };
    // Get batches for a specific course by trainer
    this.getTrainerBatchesByCourseId = async (req, res) => {
      try {
        console.log("=== TRAINER BATCHES BY COURSE CONTROLLER ===");
        console.log("Request received for course batches");
        console.log("User ID from request:", req.user?.userId);
        console.log("Course ID from params:", req.params.courseId);
        const trainerId = req.User?.userId;
        const courseId = req.params.courseId;
        if (!trainerId) {
          console.log("No trainer ID found in request");
          return res.status(401).json({
            success: false,
            message: "Unauthorized - No trainer ID found",
            status: 401
          });
        }
        if (!courseId) {
          console.log("No course ID provided");
          return res.status(400).json({
            success: false,
            message: "Course ID is required",
            status: 400
          });
        }
        const result = await this.trainerBatchesService.getTrainerBatchesByCourseIdService(trainerId, courseId);
        console.log("Controller result:", result.success ? "Success" : "Failed");
        console.log("Response status:", result.status);
        return res.status(result.status).json({
          success: result.success,
          message: result.message,
          data: result.data,
          status: result.status
        });
      } catch (error) {
        console.error("Error in trainer batches by course controller:", error);
        logger_default.error("Error in trainer batches by course controller: " + error);
        return res.status(500).json({
          success: false,
          message: "Internal server error",
          status: 500
        });
      }
    };
    // Get active batches for a trainer
    this.getTrainerActiveBatches = async (req, res) => {
      try {
        console.log("=== TRAINER ACTIVE BATCHES CONTROLLER ===");
        console.log("Request received for active batches");
        console.log("User ID from request:", req.user?.userId);
        const trainerId = req.User?.userId;
        if (!trainerId) {
          console.log("No trainer ID found in request");
          return res.status(401).json({
            success: false,
            message: "Unauthorized - No trainer ID found",
            status: 401
          });
        }
        const result = await this.trainerBatchesService.getTrainerActiveBatchesService(trainerId);
        console.log("Controller result:", result.success ? "Success" : "Failed");
        console.log("Response status:", result.status);
        return res.status(result.status).json({
          success: result.success,
          message: result.message,
          data: result.data,
          status: result.status
        });
      } catch (error) {
        console.error("Error in trainer active batches controller:", error);
        logger_default.error("Error in trainer active batches controller: " + error);
        return res.status(500).json({
          success: false,
          message: "Internal server error",
          status: 500
        });
      }
    };
    // Get upcoming batches for a trainer
    this.getTrainerUpcomingBatches = async (req, res) => {
      try {
        console.log("=== TRAINER UPCOMING BATCHES CONTROLLER ===");
        console.log("Request received for upcoming batches");
        console.log("User ID from request:", req.user?.userId);
        const trainerId = req.User?.userId;
        if (!trainerId) {
          console.log("No trainer ID found in request");
          return res.status(401).json({
            success: false,
            message: "Unauthorized - No trainer ID found",
            status: 401
          });
        }
        const result = await this.trainerBatchesService.getTrainerUpcomingBatchesService(trainerId);
        console.log("Controller result:", result.success ? "Success" : "Failed");
        console.log("Response status:", result.status);
        return res.status(result.status).json({
          success: result.success,
          message: result.message,
          data: result.data,
          status: result.status
        });
      } catch (error) {
        console.error("Error in trainer upcoming batches controller:", error);
        logger_default.error("Error in trainer upcoming batches controller: " + error);
        return res.status(500).json({
          success: false,
          message: "Internal server error",
          status: 500
        });
      }
    };
    this.trainerBatchesService = new trainer_batches_service_default();
  }
};
var trainer_batches_controller_default = TrainerBatchesController;

// src/routes/trainer/trainer-batches.routes.ts
var router9 = Router2();
var trainerBatchesController = new trainer_batches_controller_default();
router9.use(auth_middleware_default);
router9.get("/", trainerBatchesController.getTrainerBatches);
router9.get("/count", trainerBatchesController.getTrainerBatchesCount);
router9.get("/active", trainerBatchesController.getTrainerActiveBatches);
router9.get("/upcoming", trainerBatchesController.getTrainerUpcomingBatches);
router9.get("/course/:courseId", trainerBatchesController.getTrainerBatchesByCourseId);
router9.get("/:batchId", trainerBatchesController.getTrainerBatchById);
var trainer_batches_routes_default = router9;

// src/routes/common/common.routes.ts
import { Router as Router3 } from "express";

// src/services/common/common.service.ts
var CommonService = class {
  constructor(repository) {
    this.loginUserService = async (email, password) => {
      const loginUserResponse = await this.repository.loginUser(email, password);
      if (!loginUserResponse?.success || !loginUserResponse.data) {
        logger_default.error("User could not be logged in");
        return new serviceResponse_default(false, loginUserResponse.status, loginUserResponse.message, { accessToken: "" });
      }
      const userData = loginUserResponse.data;
      const authtokens = new AuthTokens(userData);
      const accessToken = authtokens.generateAccessToken();
      if (!accessToken) {
        logger_default.error("Token could not be generated");
        return new serviceResponse_default(false, 401, "Token could not be generated", { accessToken: false });
      }
      return new serviceResponse_default(true, 200, "User logged in successfully", {
        accessToken,
        first_name: userData.first_name,
        last_name: userData.last_name,
        email: userData.email,
        role: userData.role,
        userId: userData.userId
      });
    };
    this.getAllUsersService = async (afterId, userId) => {
      const getAllUsersResponse = await this.repository.getAllUsers(afterId);
      if (!getAllUsersResponse?.success) {
        logger_default.error("Users could not be fetched");
        return new serviceResponse_default(false, getAllUsersResponse.status, getAllUsersResponse.message, null);
      }
      return getAllUsersResponse;
    };
    this.repository = repository;
  }
};
var common_service_default = CommonService;

// src/repository/common/common.repository.ts
import bcrypt4 from "bcryptjs";
var CommonRepository = class {
  constructor() {
    this.loginUser = async (email, password) => {
      const profile = await profile_model_default.findOne({ email }).select("_id password first_name last_name role phone");
      if (!profile) {
        logger_default.error("User not found");
        return new serviceResponse_default(false, 404, "User not found", null);
      }
      if (!profile.password) {
        logger_default.error("Password not set for user");
        return new serviceResponse_default(false, 401, "Invalid credentials", null);
      }
      const isPasswordCorrect = await bcrypt4.compare(password, profile.password);
      if (!isPasswordCorrect) {
        logger_default.error("Invalid password");
        return new serviceResponse_default(false, 401, "Invalid password", null);
      }
      return new serviceResponse_default(true, 200, "User logged in successfully", {
        userId: profile._id.toString(),
        email,
        first_name: profile.first_name,
        last_name: profile.last_name,
        role: profile.role,
        phone: profile.phone
      });
    };
    this.getAllUsers = async (afterId) => {
      let getUsers;
      if (!afterId) {
        getUsers = await profile_model_default.find({ role: { $ne: "admin" } }).sort({ _id: -1 }).limit(10);
      } else {
        getUsers = await profile_model_default.find({ _id: { $lt: afterId }, role: { $ne: "admin" } }).sort({ _id: -1 }).limit(10);
      }
      if (!getUsers) {
        logger_default.error("Users could not be fetched");
        return new serviceResponse_default(false, 404, "Users could not be fetched", null);
      }
      let hasMore = false;
      if (getUsers.length === 10) {
        const lastUserId = getUsers[getUsers.length - 1]._id;
        const moreUsers = await profile_model_default.countDocuments({ _id: { $lt: lastUserId }, role: { $ne: "admin" } });
        hasMore = moreUsers > 0;
      }
      return new serviceResponse_default(true, 200, "Users fetched successfully", {
        users: getUsers,
        hasMore
      });
    };
  }
};
var common_repository_default = CommonRepository;

// src/controller/common.controller.ts
var CommonController = class {
  constructor() {
    this.repository = new common_repository_default();
    this.service = new common_service_default(this.repository);
    this.loginUser = asynchandler_default(async (req, res) => {
      const { email, password } = req.body;
      if (!email || !password) {
        logger_default.error("All fields are required");
        return res.status(400).json(new asyncError_default(400, "All fields are required", []));
      }
      const loginUserResponse = await this.service.loginUserService(email, password);
      if (!loginUserResponse?.success) {
        logger_default.error("User could not be logged in");
        return res.status(loginUserResponse.status).json(new asyncError_default(loginUserResponse.status, loginUserResponse.message, []));
      }
      const options = {
        httpOnly: true,
        secure: true
      };
      return res.status(loginUserResponse.status).cookie("accessToken", loginUserResponse.data.accessToken, options).json(new asyncResponse_default(loginUserResponse.status, loginUserResponse.message, loginUserResponse.data));
    });
    this.getAllUsers = asynchandler_default(async (req, res) => {
      const reset = req.query.reset === "true";
      let afterId = req.nextTokenForUsers?.index?.toString();
      if (reset) {
        afterId = void 0;
      }
      const userId = req.User?.userId;
      if (!userId) {
        logger_default.error("User not authenticated");
        return res.status(401).json(new asyncError_default(401, "User not authenticated", []));
      }
      const getAllUsersResponse = await this.service.getAllUsersService(afterId, userId);
      if (!getAllUsersResponse?.success) {
        logger_default.error("Users could not be fetched");
        return res.status(getAllUsersResponse.status).json(new asyncError_default(getAllUsersResponse.status, getAllUsersResponse.message, []));
      }
      let nextTokenStr = null;
      if (getAllUsersResponse.data?.users && getAllUsersResponse.data.users.length > 0) {
        const lastUser = getAllUsersResponse.data.users[getAllUsersResponse.data.users.length - 1];
        const nextToken = new NextTokens(lastUser._id.toString());
        nextTokenStr = nextToken.generateNextToken();
      }
      return res.status(getAllUsersResponse.status).json(new asyncResponse_default(
        getAllUsersResponse.status,
        getAllUsersResponse.message,
        {
          ...getAllUsersResponse.data,
          nextToken: nextTokenStr
        }
      ));
    });
  }
};
var common_controller_default = new CommonController();

// src/middleware/NextToken/nextTokenForUsers.middleware.ts
var nextTokenMiddlewareForUsers = async (req, res, next) => {
  const token = req.query.nextToken;
  if (!token) {
    req.nextTokenForUsers = void 0;
    next();
    return;
  }
  const nextTokens = new NextTokens(void 0, token);
  const verifiedToken = nextTokens.verifyNextToken();
  if (!verifiedToken) {
    req.nextTokenForUsers = void 0;
    next();
    return;
  }
  req.nextTokenForUsers = verifiedToken;
  next();
};
var nextTokenForUsers_middleware_default = nextTokenMiddlewareForUsers;

// src/routes/common/common.routes.ts
var router10 = Router3();
router10.post("/login", common_controller_default.loginUser);
router10.get("/get-all-users", auth_middleware_default, nextTokenForUsers_middleware_default, common_controller_default.getAllUsers);
var common_routes_default = router10;

// src/routes/static/static.routes.ts
import { Router as Router4 } from "express";
import path from "path";
var router11 = Router4();
var __dirname = path.resolve();
router11.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});
router11.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});
var static_routes_default = router11;

// src/routes/google/google.route.ts
import { Router as Router5 } from "express";

// src/services/Google/googleAuth.service.ts
import { OAuth2Client } from "google-auth-library";

// src/repository/google/googleAuth.repository.ts
import { v4 as uuidv4 } from "uuid";
var GoogleAuthRepository = class {
  constructor() {
    this.createUser = async (payload) => {
      const profile = await profile_model_default.findOne({ email: payload?.email }).select("email");
      if (profile) {
        return new serviceResponse_default(false, 400, "User already exists", null);
      }
      const newProfile = await profile_model_default.create({
        first_name: payload?.given_name,
        last_name: payload?.family_name,
        email: payload?.email,
        phone: uuidv4(),
        googleId: payload?.sub,
        role: "student",
        status: "Not-Enrolled",
        pregnancy_stage: "Trying to Conceive",
        // Default value for Google signup
        verified: false
        // Phone number not verified yet
      });
      return new serviceResponse_default(true, 201, "User created successfully", newProfile);
    };
    this.verifyUser = async (email, googleId) => {
      const profile = await profile_model_default.findOne({ email, googleId });
      if (!profile) {
        return new serviceResponse_default(false, 404, "User not found", null);
      }
      return new serviceResponse_default(true, 200, "User verified successfully", profile);
    };
  }
};
var googleAuth_repository_default = new GoogleAuthRepository();

// src/services/Google/googleAuth.service.ts
var GoogleAuthService = class {
  constructor() {
    if (!env.googleClientID) {
      throw new Error("Google Client ID is not configured. Please set GOOGLE_CLIENT_ID environment variable.");
    }
    this.client = new OAuth2Client(env.googleClientID);
  }
  async verifyGoogleToken(token) {
    try {
      const ticket = await this.client.verifyIdToken({
        idToken: token,
        audience: env.googleClientID
      });
      const payload = ticket.getPayload();
      return payload;
    } catch (error) {
      console.error("Error verifying Google token:", error);
      throw new Error("Invalid Google token");
    }
  }
  async signUpWithGoogle(token) {
    const payload = await this.verifyGoogleToken(token);
    const response = await googleAuth_repository_default.createUser(payload);
    if (!response?.success) {
      logger_default.error(response?.message);
      return new serviceResponse_default(false, 400, response?.message, null);
    }
    const accessToken = new AuthTokens({ userId: response?.data?._id, email: response?.data?.email }).generateAccessToken();
    if (!accessToken) {
      logger_default.error("Token could not be generated");
      return new serviceResponse_default(false, 401, "Token could not be generated", null);
    }
    response.data.accessToken = accessToken;
    return new serviceResponse_default(true, 201, "User created successfully", response.data);
  }
  async loginWithGoogle(token) {
    const payload = await this.verifyGoogleToken(token);
    if (!payload || !payload.email || !payload.sub) {
      logger_default.error("Invalid Google token or missing required fields");
      return new serviceResponse_default(false, 401, "Invalid Google token or missing required fields", null);
    }
    const response = await googleAuth_repository_default.verifyUser(payload.email, payload.sub);
    if (!response?.success) {
      logger_default.error(response?.message);
      return new serviceResponse_default(false, 400, response?.message, null);
    }
    const accessToken = new AuthTokens({ userId: response?.data?._id, email: response?.data?.email }).generateAccessToken();
    if (!accessToken) {
      logger_default.error("Token could not be generated");
      return new serviceResponse_default(false, 401, "Token could not be generated", null);
    }
    response.data.accessToken = accessToken;
    return new serviceResponse_default(true, 200, "User logged in successfully", response.data);
  }
};

// src/controller/googleAuth.controller.ts
var GoogleAuthController = class {
  constructor() {
    this.googleAuthService = new GoogleAuthService();
    this.signupWithGoogle = asynchandler_default(async (req, res) => {
      const token = req.body.token;
      const response = await this.googleAuthService.signUpWithGoogle(token);
      if (!response?.success) {
        logger_default.error(response?.message);
        return res.status(response.status).json(new asyncError_default(response.status, response.message, []));
      }
      const options = {
        httpOnly: true,
        secure: false,
        // Set to false for localhost development
        sameSite: "lax"
      };
      response.data.success = true;
      return res.status(response.status).cookie("accessToken", response.data.accessToken, options).json(new asyncResponse_default(response.status, response.message, response.data));
    });
    this.loginWithGoogle = asynchandler_default(async (req, res) => {
      const token = req.body.token;
      const response = await this.googleAuthService.loginWithGoogle(token);
      if (!response?.success) {
        logger_default.error(response?.message);
        return res.status(response.status).json(new asyncError_default(response.status, response.message, []));
      }
      const options = {
        httpOnly: true,
        secure: false,
        // Set to false for localhost development
        sameSite: "lax"
      };
      response.data.success = true;
      return res.status(response.status).cookie("accessToken", response.data.accessToken, options).json(new asyncResponse_default(response.status, response.message, response.data));
    });
  }
};
var googleAuth_controller_default = new GoogleAuthController();

// src/routes/google/google.route.ts
var router12 = Router5();
router12.post("/signup", googleAuth_controller_default.signupWithGoogle);
router12.post("/login", googleAuth_controller_default.loginWithGoogle);
var google_route_default = router12;

// src/routes/mandatoryInfo/mandatoryInfo.route.ts
import { Router as Router6 } from "express";

// src/services/Users/mandatoryInfo.service.ts
var MandatoryInfoService = class {
  constructor(repository) {
    this.updateMandatoryInfoService = async (email, phone, pregnancy_stage, trimester) => {
      try {
        if (!email || !phone || !pregnancy_stage) {
          logger_default.error("Missing required fields for mandatory info update");
          return new serviceResponse_default(false, 400, "Email, phone, and pregnancy stage are required", null);
        }
        const validPregnancyStages = ["Trying to Conceive", "Pregnant", "After Birth"];
        if (!validPregnancyStages.includes(pregnancy_stage)) {
          logger_default.error("Invalid pregnancy stage value: " + pregnancy_stage);
          return new serviceResponse_default(false, 400, "Invalid pregnancy stage value", null);
        }
        if (pregnancy_stage === "Pregnant") {
          if (!trimester) {
            logger_default.error("Trimester is required when pregnancy stage is Pregnant");
            return new serviceResponse_default(false, 400, "Trimester is required when pregnancy stage is Pregnant", null);
          }
          const validTrimesterValues = ["1st", "2nd", "3rd"];
          if (!validTrimesterValues.includes(trimester)) {
            logger_default.error("Invalid trimester value: " + trimester);
            return new serviceResponse_default(false, 400, "Invalid trimester value", null);
          }
        }
        return await this.repository.updateMandatoryInfo(email, phone, pregnancy_stage, trimester);
      } catch (error) {
        logger_default.error("Error in updateMandatoryInfoService:", error);
        return new serviceResponse_default(false, 500, "Error updating mandatory information", null);
      }
    };
    this.repository = repository;
  }
};
var mandatoryInfo_service_default = MandatoryInfoService;

// src/repository/Users/mandatoryInfo.repository.ts
var MandatoryInfoRepository = class {
  constructor() {
    this.updateMandatoryInfo = async (email, phone, pregnancy_stage, trimester) => {
      try {
        const user = await profile_model_default.findOne({ email });
        if (!user) {
          logger_default.error("User not found with email: " + email);
          return new serviceResponse_default(false, 404, "User not found", null);
        }
        const updateData = {
          phone,
          pregnancy_stage
        };
        if (pregnancy_stage === "Pregnant" && trimester) {
          updateData.trimester = trimester;
        } else {
          updateData.trimester = void 0;
        }
        const updatedUser = await profile_model_default.findByIdAndUpdate(
          user._id,
          updateData,
          { new: true, runValidators: true }
        ).select("_id email first_name last_name phone pregnancy_stage trimester role");
        if (!updatedUser) {
          logger_default.error("Failed to update user mandatory info");
          return new serviceResponse_default(false, 500, "Failed to update user information", null);
        }
        logger_default.info(`Updated mandatory info for user: ${email}`);
        return new serviceResponse_default(true, 200, "Mandatory information updated successfully", updatedUser);
      } catch (error) {
        logger_default.error(`Error in updateMandatoryInfo repository: ${error}`);
        return new serviceResponse_default(false, 500, "Internal server error", null);
      }
    };
  }
};
var mandatoryInfo_repository_default = MandatoryInfoRepository;

// src/controller/mandatoryInfo.controller.ts
var MandatoryInfoController = class {
  constructor() {
    this.repository = new mandatoryInfo_repository_default();
    this.service = new mandatoryInfo_service_default(this.repository);
    this.updateMandatoryInfo = asynchandler_default(async (req, res) => {
      const { email, phone, pregnancy_stage, trimester } = req.body;
      if (!email || !phone || !pregnancy_stage) {
        logger_default.error("Missing required fields: email, phone, or pregnancy_stage");
        return res.status(400).json(new asyncError_default(400, "Email, phone, and pregnancy stage are required", []));
      }
      const updateResponse = await this.service.updateMandatoryInfoService(email, phone, pregnancy_stage, trimester);
      if (!updateResponse?.success) {
        logger_default.error("Failed to update mandatory info");
        return res.status(updateResponse.status).json(new asyncError_default(updateResponse.status, updateResponse.message, []));
      }
      return res.status(updateResponse.status).json(new asyncResponse_default(updateResponse.status, updateResponse.message, updateResponse.data));
    });
  }
};
var mandatoryInfo_controller_default = new MandatoryInfoController();

// src/routes/mandatoryInfo/mandatoryInfo.route.ts
var router13 = Router6();
router13.post("/update", mandatoryInfo_controller_default.updateMandatoryInfo);
var mandatoryInfo_route_default = router13;

// src/routes/payments/payments.routes.ts
import { Router as Router7 } from "express";

// src/utils/generateReceiptId.ts
var generateReceiptId = () => {
  return `REC-${Date.now()}-${Math.random().toString(36).substring(2, 15)}`;
};

// src/services/Payments/payments.service.ts
import razorpay from "razorpay";
import crypto from "crypto";
var PaymentsService = class {
  constructor(repository) {
    this.razorpay = new razorpay(razorpayConfig);
    this.createOrder = async (enrollment_id, student_id, user_id, amount, course_id, pricing_plan_id) => {
      logger_default.info(`Creating Razorpay order with data: ${JSON.stringify({
        enrollment_id,
        student_id,
        user_id,
        amount,
        course_id,
        pricing_plan_id
      }, null, 2)}`);
      const receiptId = generateReceiptId();
      const order = await this.razorpay.orders.create({
        amount: Math.round(Number(amount) * 100),
        currency: "INR",
        receipt: receiptId,
        notes: {
          enrollment_id,
          student_id,
          user_id,
          course_id: course_id || "",
          pricing_plan_id: pricing_plan_id || ""
        }
      });
      logger_default.info(`Razorpay order created with ID: ${order.id}`);
      const paymentDetails = await this.repository.createPayment(enrollment_id, student_id, Number(amount), "INR", "razorpay", "pending", order.id, user_id);
      if (paymentDetails.success === false) {
        logger_default.error("Failed to create payment");
        return new serviceResponse_default(false, 500, "Failed to create payment", null);
      }
      return new serviceResponse_default(true, 200, "Payment created successfully", {
        keyId: env.razorpayKeyId,
        // Add Razorpay key ID here
        orderId: order.id,
        amount: order.amount,
        // paise
        currency: order.currency,
        paymentDbId: paymentDetails.data?.payment._id,
        txnDbId: paymentDetails.data?.txn._id
      });
    };
    this.verifyPayment = async (razorpay_order_id, razorpay_payment_id, razorpay_signature, user_id) => {
      const hmac = crypto.createHmac("sha256", env.razorpayKeySecret);
      hmac.update(`${razorpay_order_id}|${razorpay_payment_id}`);
      const expected = hmac.digest("hex");
      const isValid = expected === razorpay_signature;
      const checkValidAndUpdate = await this.repository.checkValidAndUpdate(razorpay_order_id, razorpay_payment_id, isValid, user_id);
      if (checkValidAndUpdate.success === false) {
        logger_default.error("Failed to verify payment");
        return new serviceResponse_default(false, 500, "Failed to verify payment", { verified: false });
      }
      return new serviceResponse_default(true, 200, "Payment verified successfully", { verified: true });
    };
    // Get all payments for admin dashboard
    this.getAllPayments = async (page = 1, limit = 50, startDate, endDate, studentId) => {
      return await this.repository.getAllPayments(page, limit, startDate, endDate, studentId);
    };
    // Get all payments without date filtering (for testing)
    this.getAllPaymentsNoFilter = async () => {
      return await this.repository.getAllPaymentsNoFilter();
    };
    // Get payment statistics for admin dashboard
    this.getPaymentStats = async (startDate, endDate) => {
      return await this.repository.getPaymentStats(startDate, endDate);
    };
    // Get payment chart data for admin dashboard
    this.getPaymentChartData = async (startDate, endDate, groupBy = "day") => {
      return await this.repository.getPaymentChartData(startDate, endDate, groupBy);
    };
    this.repository = repository;
  }
};
var payments_service_default = PaymentsService;

// src/models/Payments/payment_transactions.model.ts
import mongoose4, { Schema as Schema9 } from "mongoose";
var paymentTransactionSchema = new Schema9({
  user_id: {
    type: String,
    required: true,
    trim: true
  },
  amount: {
    type: Number,
    required: true,
    min: 0
  },
  currency: {
    type: String,
    required: true,
    default: "INR",
    uppercase: true
  },
  status: {
    type: String,
    required: true,
    enum: ["pending", "completed", "failed", "refunded", "cancelled"]
  },
  payment_method: {
    type: String,
    required: true,
    enum: ["razorpay", "stripe", "paypal", "bank_transfer", "cash", "upi", "card", "wallet"]
  },
  transaction_id: {
    type: String,
    required: false,
    unique: true,
    sparse: true
    // Allows multiple null values
  },
  payment_date: {
    type: Date,
    required: true,
    default: Date.now
  }
}, {
  timestamps: true,
  // This automatically adds createdAt and updatedAt fields
  collection: "payment_transactions"
});
paymentTransactionSchema.index({ user_id: 1 });
paymentTransactionSchema.index({ status: 1 });
paymentTransactionSchema.index({ payment_method: 1 });
paymentTransactionSchema.index({ transaction_id: 1 });
paymentTransactionSchema.index({ payment_date: -1 });
paymentTransactionSchema.index({ user_id: 1, status: 1 });
paymentTransactionSchema.index({ user_id: 1, payment_date: -1 });
paymentTransactionSchema.index({ createdAt: -1 });
paymentTransactionSchema.set("toJSON", { virtuals: true });
paymentTransactionSchema.set("toObject", { virtuals: true });
paymentTransactionSchema.pre("save", function(next) {
  if (this.amount < 0) {
    const error = new Error("Transaction amount cannot be negative");
    return next(error);
  }
  if (this.payment_date > /* @__PURE__ */ new Date()) {
    const error = new Error("Payment date cannot be in the future");
    return next(error);
  }
  next();
});
paymentTransactionSchema.statics.findByUser = function(userId) {
  return this.find({ user_id: userId }).sort({ payment_date: -1 });
};
paymentTransactionSchema.statics.findByStatus = function(status) {
  return this.find({ status }).sort({ payment_date: -1 });
};
paymentTransactionSchema.statics.findByPaymentMethod = function(paymentMethod) {
  return this.find({ payment_method: paymentMethod }).sort({ payment_date: -1 });
};
paymentTransactionSchema.statics.findByDateRange = function(startDate, endDate) {
  return this.find({
    payment_date: {
      $gte: startDate,
      $lte: endDate
    }
  }).sort({ payment_date: -1 });
};
paymentTransactionSchema.statics.findSuccessful = function() {
  return this.find({ status: "completed" }).sort({ payment_date: -1 });
};
paymentTransactionSchema.statics.findFailed = function() {
  return this.find({ status: "failed" }).sort({ payment_date: -1 });
};
paymentTransactionSchema.statics.findPending = function() {
  return this.find({ status: "pending" }).sort({ payment_date: -1 });
};
paymentTransactionSchema.statics.findRefunded = function() {
  return this.find({ status: "refunded" }).sort({ payment_date: -1 });
};
paymentTransactionSchema.statics.findByTransactionId = function(transactionId) {
  return this.findOne({ transaction_id: transactionId });
};
paymentTransactionSchema.statics.getUserTransactionSummary = function(userId) {
  return this.aggregate([
    { $match: { user_id: userId } },
    {
      $group: {
        _id: "$status",
        count: { $sum: 1 },
        totalAmount: { $sum: "$amount" }
      }
    }
  ]);
};
paymentTransactionSchema.statics.getRevenueByDateRange = function(startDate, endDate) {
  return this.aggregate([
    {
      $match: {
        status: "completed",
        payment_date: {
          $gte: startDate,
          $lte: endDate
        }
      }
    },
    {
      $group: {
        _id: null,
        totalRevenue: { $sum: "$amount" },
        transactionCount: { $sum: 1 }
      }
    }
  ]);
};
paymentTransactionSchema.methods.markCompleted = function(transactionId) {
  this.status = "completed";
  if (transactionId) this.transaction_id = transactionId;
  return this.save();
};
paymentTransactionSchema.methods.markFailed = function() {
  this.status = "failed";
  return this.save();
};
paymentTransactionSchema.methods.markRefunded = function() {
  this.status = "refunded";
  return this.save();
};
paymentTransactionSchema.methods.markCancelled = function() {
  this.status = "cancelled";
  return this.save();
};
paymentTransactionSchema.methods.getFormattedAmount = function() {
  return `${this.currency} ${this.amount.toFixed(2)}`;
};
paymentTransactionSchema.methods.isSuccessful = function() {
  return this.status === "completed";
};
paymentTransactionSchema.methods.isPending = function() {
  return this.status === "pending";
};
paymentTransactionSchema.methods.isFailed = function() {
  return this.status === "failed";
};
paymentTransactionSchema.methods.isRefunded = function() {
  return this.status === "refunded";
};
paymentTransactionSchema.methods.isCancelled = function() {
  return this.status === "cancelled";
};
var PaymentTransaction = mongoose4.model("PaymentTransaction", paymentTransactionSchema);
var payment_transactions_model_default = PaymentTransaction;

// src/repository/Payments/payments.repository.ts
import razorpay2 from "razorpay";
import mongoose5 from "mongoose";
var PaymentsRepository = class {
  constructor() {
    this.razorpay = new razorpay2(razorpayConfig);
    this.createPayment = async (enrollment_id, student_id, amount, currency, payment_method, status, razorpay_order_id, user_id) => {
      const payment = await payments_model_default.create({
        temporary_enrollment_id: enrollment_id,
        // Store as temporary ID
        student_id: student_id || null,
        amount: Number(amount),
        currency: "INR",
        payment_method: "razorpay",
        status: "pending",
        razorpay_order_id
      });
      if (!payment) {
        logger_default.error("Failed to create payment");
        return new serviceResponse_default(false, 500, "Failed to create payment", null);
      }
      const txn = await payment_transactions_model_default.create({
        user_id: String(user_id),
        amount: Number(amount),
        currency: "INR",
        status: "pending",
        payment_method: "razorpay"
      });
      if (!txn) {
        logger_default.error("Failed to create transaction");
        return new serviceResponse_default(false, 500, "Failed to create transaction", null);
      }
      return new serviceResponse_default(true, 200, "Payment and transaction created successfully", { payment, txn });
    };
    this.checkValidAndUpdate = async (razorpay_order_id, razorpay_payment_id, isValid, user_id) => {
      const payment = await payments_model_default.findOne({ razorpay_order_id });
      if (!payment) {
        logger_default.error("Payment not found");
        return new serviceResponse_default(false, 404, "Payment not found", null);
      }
      const txn = await payment_transactions_model_default.findOne({
        user_id: String(user_id),
        amount: payment.amount,
        status: "pending",
        payment_method: "razorpay"
      }).sort({ createdAt: -1 });
      if (!txn) {
        logger_default.error("Transaction not found");
        return new serviceResponse_default(false, 404, "Transaction not found", null);
      }
      if (!isValid) {
        await payment.markFailed();
        if (txn) await txn.markFailed();
        return new serviceResponse_default(false, 400, "Payment verification failed", null);
      }
      let enrollmentId = null;
      try {
        const order = await this.razorpay.orders.fetch(razorpay_order_id);
        const notes = order.notes || {};
        logger_default.info(`Razorpay order notes for payment ${payment._id}: ${JSON.stringify(notes, null, 2)}`);
        if (notes.course_id && notes.course_id !== "" && notes.student_id && notes.student_id !== "") {
          logger_default.info(`Processing enrollment record for payment ${payment._id}`);
          const existingEnrollment = await enrollments_model_default.findOne({
            student_id: new mongoose5.Types.ObjectId(notes.student_id),
            course_id: new mongoose5.Types.ObjectId(notes.course_id)
          });
          if (existingEnrollment) {
            logger_default.info(`Found existing enrollment ${existingEnrollment._id} for student ${notes.student_id}`);
            existingEnrollment.status = "active";
            existingEnrollment.payment_status = "paid";
            existingEnrollment.payment_id = razorpay_payment_id;
            existingEnrollment.payment_intent_id = razorpay_order_id;
              // Calculate expire_date from pricing plan or course pricing
              let expireDate;
              
              // Only update pricing_plan_id if it exists and is a valid ObjectId
              if (notes.pricing_plan_id && typeof notes.pricing_plan_id === "string" && notes.pricing_plan_id.match(/^[0-9a-fA-F]{24}$/)) {
                existingEnrollment.pricing_plan_id = notes.pricing_plan_id;
                
                // Calculate and update expire_date based on pricing plan
                try {
                  const pricingPlan = await pricing_plans_model_default.findById(notes.pricing_plan_id);
                  if (pricingPlan) {
                    logger_default.info(`Pricing plan found for existing enrollment: ${JSON.stringify({
                      id: pricingPlan._id,
                      expiry_duration: pricingPlan.expiry_duration,
                      expiry_unit: pricingPlan.expiry_unit
                    })}`);
                    
                    if (pricingPlan.expiry_duration && pricingPlan.expiry_unit) {
                      expireDate = calculateExpireDate2(pricingPlan, new Date());
                      if (expireDate) {
                        existingEnrollment.expire_date = expireDate;
                        logger_default.info(`Calculated expire_date from pricing plan for existing enrollment: ${expireDate}`);
                      }
                    }
                  } else {
                    logger_default.warn(`Pricing plan not found for ID: ${notes.pricing_plan_id}`);
                  }
                } catch (error) {
                  logger_default.error(`Error calculating expire_date from pricing plan: ${error}`);
                }
              }
              
              // If no expire_date from pricing plan, try course pricing
              if (!expireDate && notes.course_id) {
                try {
                  const course = await course_model_default.findById(notes.course_id);
                  if (course && course.price && course.price.length > 0) {
                    logger_default.info(`Course pricing found for existing enrollment: ${JSON.stringify(course.price)}`);
                    
                    // Use the first pricing option
                    const pricing = course.price[0];
                    expireDate = calculateExpireDateFromPricing(pricing, new Date());
                    
                    if (expireDate) {
                      existingEnrollment.expire_date = expireDate;
                      logger_default.info(`Calculated expire_date from course pricing for existing enrollment: ${expireDate}`);
                    }
                  }
                } catch (error) {
                  logger_default.error(`Error calculating expire_date from course pricing: ${error}`);
                }
              }
            await existingEnrollment.save();
            enrollmentId = existingEnrollment._id;
            logger_default.info(`Successfully updated existing enrollment record ${enrollmentId} for payment ${payment._id}`);
          } else {
            logger_default.info(`No existing enrollment found for student ${notes.student_id} in course ${notes.course_id}`);
            const enrollmentData = {
              student_id: new mongoose5.Types.ObjectId(notes.student_id),
              course_id: new mongoose5.Types.ObjectId(notes.course_id),
              status: "active",
              payment_status: "paid",
              payment_id: razorpay_payment_id,
              payment_intent_id: razorpay_order_id
            };
              // Calculate expire_date from pricing plan or course pricing
              let expireDate;
              
              // Only add pricing_plan_id if it exists and is a valid ObjectId
              if (notes.pricing_plan_id && typeof notes.pricing_plan_id === "string" && notes.pricing_plan_id.match(/^[0-9a-fA-F]{24}$/)) {
                enrollmentData.pricing_plan_id = notes.pricing_plan_id;
                
                // Calculate expire_date based on pricing plan
                try {
                  const pricingPlan = await pricing_plans_model_default.findById(notes.pricing_plan_id);
                  if (pricingPlan) {
                    logger_default.info(`Pricing plan found for enrollment: ${JSON.stringify({
                      id: pricingPlan._id,
                      expiry_duration: pricingPlan.expiry_duration,
                      expiry_unit: pricingPlan.expiry_unit
                    })}`);
                    
                    if (pricingPlan.expiry_duration && pricingPlan.expiry_unit) {
                      expireDate = calculateExpireDate2(pricingPlan, new Date());
                      if (expireDate) {
                        enrollmentData.expire_date = expireDate;
                        logger_default.info(`Calculated expire_date from pricing plan for new enrollment: ${expireDate}`);
                      } else {
                        logger_default.warn(`Failed to calculate expire_date for pricing plan ${notes.pricing_plan_id}`);
                      }
                    }
                  } else {
                    logger_default.warn(`Pricing plan not found for ID: ${notes.pricing_plan_id}`);
                  }
                } catch (error) {
                  logger_default.error(`Error calculating expire_date from pricing plan: ${error}`);
                }
              }
              
              // If no expire_date from pricing plan, try course pricing
              if (!expireDate && notes.course_id) {
                try {
                  const course = await course_model_default.findById(notes.course_id);
                  if (course && course.price && course.price.length > 0) {
                    logger_default.info(`Course pricing found: ${JSON.stringify(course.price)}`);
                    
                    // Use the first pricing option or find matching one based on payment amount
                    const pricing = course.price[0]; // You may need to match this with actual payment amount
                    expireDate = calculateExpireDateFromPricing(pricing, new Date());
                    
                    if (expireDate) {
                      enrollmentData.expire_date = expireDate;
                      logger_default.info(`Calculated expire_date from course pricing for new enrollment: ${expireDate}`);
                    }
                  } else {
                    logger_default.warn(`No course pricing found for course ID: ${notes.course_id}`);
                  }
                } catch (error) {
                  logger_default.error(`Error calculating expire_date from course pricing: ${error}`);
                }
              }
              
              if (!enrollmentData.expire_date) {
                logger_default.warn(`Could not calculate expire_date for enrollment - no pricing information available`);
              }
            logger_default.info(`Attempting to create enrollment with data: ${JSON.stringify(enrollmentData, null, 2)}`);
            const enrollment = await enrollments_model_default.create(enrollmentData);
            if (enrollment) {
              enrollmentId = enrollment._id;
              logger_default.info(`Successfully created new enrollment record ${enrollmentId} for payment ${payment._id}`);
            } else {
              logger_default.error(`Failed to create enrollment - Enrollment.create returned null/undefined`);
            }
          }
        } else {
          logger_default.warn(`No enrollment data found in order notes for payment ${payment._id}`);
          logger_default.warn(`Missing data - course_id: ${notes.course_id}, student_id: ${notes.student_id}`);
          logger_default.warn(`Available notes keys: ${Object.keys(notes).join(", ")}`);
        }
      } catch (enrollmentError) {
        logger_default.error("Failed to create enrollment record: " + (enrollmentError instanceof Error ? enrollmentError.message : String(enrollmentError)));
      }
      await payment.markCompleted(razorpay_payment_id, razorpay_order_id);
      await txn.markCompleted(razorpay_payment_id);
      return new serviceResponse_default(true, 200, "Payment verified successfully", { verified: true, enrollmentId });
    };
    // Get all payments with pagination and filtering
    this.getAllPayments = async (page = 1, limit = 50, startDate, endDate, studentId) => {
      try {
        console.log("getAllPayments repository called with:", { page, limit, startDate, endDate, studentId });
        const skip = (page - 1) * limit;
        let query = {};
        if (studentId) {
          query.student_id = studentId;
          console.log("Student filter applied:", { studentId });
        }
        if (startDate && endDate) {
          query.createdAt = {
            $gte: new Date(startDate),
            $lte: new Date(endDate)
          };
          console.log("Date filter applied:", { startDate, endDate });
        } else if (!studentId) {
          console.log("No date filter applied - showing all payments");
        }
        console.log("Query:", query);
        const payments = await payments_model_default.find(query).populate("student_id", "first_name last_name email contact_number").populate("enrollment_id").sort({ createdAt: -1 }).skip(skip).limit(limit);
        const totalCount = await payments_model_default.countDocuments(query);
        console.log("Found payments:", payments.length);
        console.log("Total count:", totalCount);
        console.log("Sample payment:", payments[0]);
        return new serviceResponse_default(true, 200, "Payments fetched successfully", {
          payments,
          totalCount,
          currentPage: page,
          totalPages: Math.ceil(totalCount / limit)
        });
      } catch (error) {
        logger_default.error("Error fetching payments: " + error);
        return new serviceResponse_default(false, 500, "Failed to fetch payments", null);
      }
    };
    // Get all payments without date filtering (for testing)
    this.getAllPaymentsNoFilter = async () => {
      try {
        console.log("getAllPaymentsNoFilter called");
        const payments = await payments_model_default.find({}).populate("student_id", "first_name last_name email contact_number").populate("enrollment_id").sort({ createdAt: -1 }).limit(10);
        const totalCount = await payments_model_default.countDocuments({});
        console.log("All payments count:", totalCount);
        console.log("Sample payments:", payments);
        return new serviceResponse_default(true, 200, "All payments fetched successfully", {
          payments,
          totalCount
        });
      } catch (error) {
        logger_default.error("Error fetching all payments: " + error);
        return new serviceResponse_default(false, 500, "Failed to fetch all payments", null);
      }
    };
    // Get payment statistics
    this.getPaymentStats = async (startDate, endDate) => {
      try {
        let matchQuery = {};
        if (startDate && endDate) {
          matchQuery.createdAt = {
            $gte: new Date(startDate),
            $lte: new Date(endDate)
          };
          console.log("Stats date filter applied:", { startDate, endDate });
        } else {
          console.log("No date filter applied for stats - showing all payments");
        }
        const stats = await payments_model_default.aggregate([
          { $match: matchQuery },
          {
            $group: {
              _id: null,
              totalAmount: { $sum: "$amount" },
              totalCount: { $sum: 1 },
              completedAmount: {
                $sum: {
                  $cond: [{ $eq: ["$status", "completed"] }, "$amount", 0]
                }
              },
              completedCount: {
                $sum: {
                  $cond: [{ $eq: ["$status", "completed"] }, 1, 0]
                }
              },
              pendingAmount: {
                $sum: {
                  $cond: [{ $eq: ["$status", "pending"] }, "$amount", 0]
                }
              },
              pendingCount: {
                $sum: {
                  $cond: [{ $eq: ["$status", "pending"] }, 1, 0]
                }
              },
              failedAmount: {
                $sum: {
                  $cond: [{ $eq: ["$status", "failed"] }, "$amount", 0]
                }
              },
              failedCount: {
                $sum: {
                  $cond: [{ $eq: ["$status", "failed"] }, 1, 0]
                }
              }
            }
          }
        ]);
        const result = stats[0] || {
          totalAmount: 0,
          totalCount: 0,
          completedAmount: 0,
          completedCount: 0,
          pendingAmount: 0,
          pendingCount: 0,
          failedAmount: 0,
          failedCount: 0
        };
        console.log("Payment stats result:", result);
        return new serviceResponse_default(true, 200, "Payment statistics fetched successfully", result);
      } catch (error) {
        logger_default.error("Error fetching payment statistics: " + error);
        return new serviceResponse_default(false, 500, "Failed to fetch payment statistics", null);
      }
    };
    // Get payment chart data grouped by date
    this.getPaymentChartData = async (startDate, endDate, groupBy = "day") => {
      try {
        let groupFormat;
        let dateFormat;
        switch (groupBy) {
          case "day":
            groupFormat = {
              year: { $year: "$createdAt" },
              month: { $month: "$createdAt" },
              day: { $dayOfMonth: "$createdAt" }
            };
            dateFormat = "%Y-%m-%d";
            break;
          case "week":
            groupFormat = {
              year: { $year: "$createdAt" },
              week: { $week: "$createdAt" }
            };
            dateFormat = "%Y-W%U";
            break;
          case "month":
            groupFormat = {
              year: { $year: "$createdAt" },
              month: { $month: "$createdAt" }
            };
            dateFormat = "%Y-%m";
            break;
          default:
            groupFormat = {
              year: { $year: "$createdAt" },
              month: { $month: "$createdAt" },
              day: { $dayOfMonth: "$createdAt" }
            };
            dateFormat = "%Y-%m-%d";
        }
        console.log("Chart data date range:", { startDate, endDate });
        const chartData = await payments_model_default.aggregate([
          {
            $match: {
              createdAt: {
                $gte: new Date(startDate),
                $lte: new Date(endDate)
              },
              status: "completed"
            }
          },
          {
            $group: {
              _id: groupFormat,
              totalAmount: { $sum: "$amount" },
              count: { $sum: 1 }
            }
          },
          {
            $sort: { "_id": 1 }
          }
        ]);
        console.log("Raw chart data from aggregation:", chartData);
        const formattedData = chartData.map((item) => {
          const date = new Date(item._id.year, (item._id.month || 1) - 1, item._id.day || 1);
          return {
            date: date.toISOString().split("T")[0],
            // Format as YYYY-MM-DD
            value: item.totalAmount,
            count: item.count
          };
        });
        console.log("Formatted chart data:", formattedData);
        return new serviceResponse_default(true, 200, "Payment chart data fetched successfully", formattedData);
      } catch (error) {
        logger_default.error("Error fetching payment chart data: " + error);
        return new serviceResponse_default(false, 500, "Failed to fetch payment chart data", null);
      }
    };
  }
};
var payments_repository_default = PaymentsRepository;

// src/controller/payments.controller.ts
var PaymentsController = class {
  constructor() {
    this.repository = new payments_repository_default();
    this.service = new payments_service_default(this.repository);
    this.createOrder = asynchandler_default(async (req, res) => {
      const user_id = req.User?.userId;
      console.log(user_id);
      const { enrollment_id, student_id, amount, course_id, pricing_plan_id } = req.body;
      logger_default.info(`Payment order request received: ${JSON.stringify({
        user_id,
        enrollment_id,
        student_id,
        amount,
        course_id,
        pricing_plan_id
      }, null, 2)}`);
      if (!enrollment_id || !student_id || !user_id || !amount) {
        logger_default.error("Missing required fields");
        return res.status(400).json(new asyncError_default(400, "Missing required fields", []));
      }
      const orderService = await this.service.createOrder(enrollment_id, student_id, user_id, amount, course_id, pricing_plan_id);
      return res.status(orderService.status).json(new asyncResponse_default(orderService.status, orderService.message, orderService.data));
    });
    this.verifyPayment = asynchandler_default(async (req, res) => {
      const user_id = req.User?.userId;
      const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
      if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !user_id) {
        logger_default.error("Missing required fields");
        return res.status(400).json(new asyncError_default(400, "Missing required fields", []));
      }
      const verifyPaymentService = await this.service.verifyPayment(razorpay_order_id, razorpay_payment_id, razorpay_signature, user_id);
      return res.status(verifyPaymentService.status).json(new asyncResponse_default(verifyPaymentService.status, verifyPaymentService.message, [verifyPaymentService.data]));
    });
    // Get all payments for admin dashboard
    this.getAllPayments = asynchandler_default(async (req, res) => {
      console.log("getAllPayments called with query:", req.query);
      console.log("User:", req.User);
      const { page = 1, limit = 50, startDate, endDate, studentId } = req.query;
      const paymentsService = await this.service.getAllPayments(
        Number(page),
        Number(limit),
        startDate,
        endDate,
        studentId
      );
      console.log("Payments service result:", paymentsService);
      return res.status(paymentsService.status).json(new asyncResponse_default(paymentsService.status, paymentsService.message, paymentsService.data));
    });
    // Get all payments without date filtering (for testing)
    this.getAllPaymentsNoFilter = asynchandler_default(async (req, res) => {
      console.log("getAllPaymentsNoFilter called");
      const paymentsService = await this.service.getAllPaymentsNoFilter();
      console.log("All payments service result:", paymentsService);
      return res.status(paymentsService.status).json(new asyncResponse_default(paymentsService.status, paymentsService.message, paymentsService.data));
    });
    // Get payment statistics for admin dashboard
    this.getPaymentStats = asynchandler_default(async (req, res) => {
      const { startDate, endDate } = req.query;
      const statsService = await this.service.getPaymentStats(
        startDate,
        endDate
      );
      return res.status(statsService.status).json(new asyncResponse_default(statsService.status, statsService.message, statsService.data));
    });
    // Get payment chart data for admin dashboard
    this.getPaymentChartData = asynchandler_default(async (req, res) => {
      const { startDate, endDate, groupBy = "day" } = req.query;
      if (!startDate || !endDate) {
        logger_default.error("Missing required date parameters");
        return res.status(400).json(new asyncError_default(400, "Start date and end date are required", []));
      }
      const chartService = await this.service.getPaymentChartData(
        startDate,
        endDate,
        groupBy
      );
      return res.status(chartService.status).json(new asyncResponse_default(chartService.status, chartService.message, chartService.data));
    });
  }
};
var payments_controller_default = new PaymentsController();

// src/routes/payments/payments.routes.ts
var router14 = Router7();
router14.post("/razorpay/order", auth_middleware_default, payments_controller_default.createOrder);
router14.post("/razorpay/verify", auth_middleware_default, payments_controller_default.verifyPayment);
router14.get("/admin/all", auth_middleware_default, payments_controller_default.getAllPayments);
router14.get("/admin/all-no-filter", auth_middleware_default, payments_controller_default.getAllPaymentsNoFilter);
router14.get("/admin/stats", auth_middleware_default, payments_controller_default.getPaymentStats);
router14.get("/admin/chart", auth_middleware_default, payments_controller_default.getPaymentChartData);
var payments_routes_default = router14;

// src/routes/enrollment/enrollment.routes.ts
import { Router as Router8 } from "express";

// src/services/Enrollment/enrollment.service.ts
var EnrollmentService = class {
  constructor(repository) {
    // Get all enrollments for admin dashboard
    this.getAllEnrollments = async (page = 1, limit = 50, startDate, endDate, studentId) => {
      return await this.repository.getAllEnrollments(page, limit, startDate, endDate, studentId);
    };
    // Get enrollment statistics for admin dashboard
    this.getEnrollmentStats = async (startDate, endDate) => {
      return await this.repository.getEnrollmentStats(startDate, endDate);
    };
    // Get enrollment by ID
    this.getEnrollmentById = async (enrollmentId) => {
      return await this.repository.getEnrollmentById(enrollmentId);
    };
    // Update enrollment status
    this.updateEnrollmentStatus = async (enrollmentId, status) => {
      const validStatuses = ["pending", "active", "completed", "cancelled", "suspended"];
      if (!validStatuses.includes(status)) {
        return new serviceResponse_default(false, 400, "Invalid status. Must be one of: " + validStatuses.join(", "), null);
      }
      return await this.repository.updateEnrollmentStatus(enrollmentId, status);
    };
    // Update payment status
    this.updatePaymentStatus = async (enrollmentId, paymentStatus) => {
      const validPaymentStatuses = ["pending", "paid", "failed", "refunded"];
      if (!validPaymentStatuses.includes(paymentStatus)) {
        return new serviceResponse_default(false, 400, "Invalid payment status. Must be one of: " + validPaymentStatuses.join(", "), null);
      }
      return await this.repository.updatePaymentStatus(enrollmentId, paymentStatus);
    };
    // Get enrollments by student ID
    this.getEnrollmentsByStudentId = async (studentId) => {
      return await this.repository.getEnrollmentsByStudentId(studentId);
    };
    // Create new enrollment (for free courses)
    this.createEnrollment = async (studentId, courseId, pricingPlanId) => {
      if (!studentId || !courseId) {
        return new serviceResponse_default(false, 400, "Student ID and Course ID are required", null);
      }
      return await this.repository.createEnrollment(studentId, courseId, pricingPlanId);
    };
    // Delete enrollment by ID
    this.deleteEnrollment = async (enrollmentId) => {
      if (!enrollmentId) {
        return new serviceResponse_default(false, 400, "Enrollment ID is required", null);
      }
      return await this.repository.deleteEnrollment(enrollmentId);
    };
    // Delete multiple enrollments by IDs
    this.deleteMultipleEnrollments = async (enrollmentIds) => {
      if (!enrollmentIds || !Array.isArray(enrollmentIds) || enrollmentIds.length === 0) {
        return new serviceResponse_default(false, 400, "Enrollment IDs array is required and must not be empty", null);
      }
      for (const id of enrollmentIds) {
        if (!id || typeof id !== "string") {
          return new serviceResponse_default(false, 400, "All enrollment IDs must be valid strings", null);
        }
      }
      return await this.repository.deleteMultipleEnrollments(enrollmentIds);
    };
    // Get enrollment deletion summary
    this.getEnrollmentDeletionSummary = async (enrollmentId) => {
      if (!enrollmentId) {
        return new serviceResponse_default(false, 400, "Enrollment ID is required", null);
      }
      return await this.repository.getEnrollmentDeletionSummary(enrollmentId);
    };
    this.repository = repository;
  }
};
var enrollment_service_default = EnrollmentService;

// src/repository/Enrollment/enrollment.repository.ts
var EnrollmentRepository = class {
  constructor() {
    // Get all enrollments with pagination and filtering
    this.getAllEnrollments = async (page = 1, limit = 50, startDate, endDate, studentId) => {
      try {
        console.log("getAllEnrollments repository called with:", { page, limit, startDate, endDate, studentId });
        const skip = (page - 1) * limit;
        let query = {};
        if (studentId) {
          query.student_id = studentId;
          console.log("Student filter applied:", { studentId });
        }
        if (startDate && endDate) {
          query.createdAt = {
            $gte: new Date(startDate),
            $lte: new Date(endDate)
          };
          console.log("Date filter applied:", { startDate, endDate });
        } else if (!studentId) {
          console.log("No date filter applied - showing all enrollments");
        }
        console.log("Query:", query);
        const enrollments = await enrollments_model_default.find(query).populate("student_id", "first_name last_name email contact_number").populate("course_id", "title description").populate("pricing_plan_id", "name price").sort({ createdAt: -1 }).skip(skip).limit(limit);
        const totalCount = await enrollments_model_default.countDocuments(query);
        console.log("Found enrollments:", enrollments.length);
        console.log("Total count:", totalCount);
        console.log("Sample enrollment:", enrollments[0]);
        return new serviceResponse_default(true, 200, "Enrollments fetched successfully", {
          enrollments,
          totalCount,
          currentPage: page,
          totalPages: Math.ceil(totalCount / limit)
        });
      } catch (error) {
        logger_default.error("Error fetching enrollments: " + error);
        return new serviceResponse_default(false, 500, "Failed to fetch enrollments", null);
      }
    };
    // Get enrollment statistics
    this.getEnrollmentStats = async (startDate, endDate) => {
      try {
        let matchQuery = {};
        if (startDate && endDate) {
          matchQuery.createdAt = {
            $gte: new Date(startDate),
            $lte: new Date(endDate)
          };
          console.log("Stats date filter applied:", { startDate, endDate });
        } else {
          console.log("No date filter applied for stats - showing all enrollments");
        }
        const stats = await enrollments_model_default.aggregate([
          { $match: matchQuery },
          {
            $group: {
              _id: null,
              totalCount: { $sum: 1 },
              activeCount: {
                $sum: {
                  $cond: [{ $eq: ["$status", "active"] }, 1, 0]
                }
              },
              completedCount: {
                $sum: {
                  $cond: [{ $eq: ["$status", "completed"] }, 1, 0]
                }
              },
              pendingCount: {
                $sum: {
                  $cond: [{ $eq: ["$status", "pending"] }, 1, 0]
                }
              },
              cancelledCount: {
                $sum: {
                  $cond: [{ $eq: ["$status", "cancelled"] }, 1, 0]
                }
              },
              suspendedCount: {
                $sum: {
                  $cond: [{ $eq: ["$status", "suspended"] }, 1, 0]
                }
              },
              paidCount: {
                $sum: {
                  $cond: [{ $eq: ["$payment_status", "paid"] }, 1, 0]
                }
              },
              pendingPaymentCount: {
                $sum: {
                  $cond: [{ $eq: ["$payment_status", "pending"] }, 1, 0]
                }
              },
              failedPaymentCount: {
                $sum: {
                  $cond: [{ $eq: ["$payment_status", "failed"] }, 1, 0]
                }
              },
              refundedCount: {
                $sum: {
                  $cond: [{ $eq: ["$payment_status", "refunded"] }, 1, 0]
                }
              }
            }
          }
        ]);
        const result = stats[0] || {
          totalCount: 0,
          activeCount: 0,
          completedCount: 0,
          pendingCount: 0,
          cancelledCount: 0,
          suspendedCount: 0,
          paidCount: 0,
          pendingPaymentCount: 0,
          failedPaymentCount: 0,
          refundedCount: 0
        };
        console.log("Enrollment stats result:", result);
        return new serviceResponse_default(true, 200, "Enrollment statistics fetched successfully", result);
      } catch (error) {
        logger_default.error("Error fetching enrollment statistics: " + error);
        return new serviceResponse_default(false, 500, "Failed to fetch enrollment statistics", null);
      }
    };
    // Get enrollment by ID
    this.getEnrollmentById = async (enrollmentId) => {
      try {
        const enrollment = await enrollments_model_default.findById(enrollmentId).populate("student_id", "first_name last_name email contact_number").populate("course_id", "title description").populate("pricing_plan_id", "name price");
        if (!enrollment) {
          return new serviceResponse_default(false, 404, "Enrollment not found", null);
        }
        return new serviceResponse_default(true, 200, "Enrollment fetched successfully", enrollment);
      } catch (error) {
        logger_default.error("Error fetching enrollment by ID: " + error);
        return new serviceResponse_default(false, 500, "Failed to fetch enrollment", null);
      }
    };
    // Update enrollment status
    this.updateEnrollmentStatus = async (enrollmentId, status) => {
      try {
        const enrollment = await enrollments_model_default.findById(enrollmentId);
        if (!enrollment) {
          return new serviceResponse_default(false, 404, "Enrollment not found", null);
        }
        enrollment.status = status;
        await enrollment.save();
        return new serviceResponse_default(true, 200, "Enrollment status updated successfully", enrollment);
      } catch (error) {
        logger_default.error("Error updating enrollment status: " + error);
        return new serviceResponse_default(false, 500, "Failed to update enrollment status", null);
      }
    };
    // Update payment status
    this.updatePaymentStatus = async (enrollmentId, paymentStatus) => {
      try {
        const enrollment = await enrollments_model_default.findById(enrollmentId);
        if (!enrollment) {
          return new serviceResponse_default(false, 404, "Enrollment not found", null);
        }
        enrollment.payment_status = paymentStatus;
        await enrollment.save();
        return new serviceResponse_default(true, 200, "Payment status updated successfully", enrollment);
      } catch (error) {
        logger_default.error("Error updating payment status: " + error);
        return new serviceResponse_default(false, 500, "Failed to update payment status", null);
      }
    };
    // Get enrollments by student ID
    this.getEnrollmentsByStudentId = async (studentId) => {
      try {
        console.log("getEnrollmentsByStudentId repository called with studentId:", studentId);
        const enrollments = await enrollments_model_default.find({ student_id: studentId }).populate("course_id", "title description").populate("pricing_plan_id", "name price").sort({ createdAt: -1 });
        const totalCount = enrollments.length;
        console.log("Found enrollments for student:", totalCount);
        console.log("Sample enrollment:", enrollments[0]);
        return new serviceResponse_default(true, 200, "Student enrollments fetched successfully", {
          enrollments,
          totalCount
        });
      } catch (error) {
        logger_default.error("Error fetching student enrollments: " + error);
        return new serviceResponse_default(false, 500, "Failed to fetch student enrollments", null);
      }
    };
    // Create new enrollment (for free courses)
    this.createEnrollment = async (studentId, courseId, pricingPlanId) => {
      try {
        console.log("createEnrollment repository called with:", { studentId, courseId, pricingPlanId });
        const existingEnrollment = await enrollments_model_default.findOne({
          student_id: studentId,
          course_id: courseId
        });
        if (existingEnrollment) {
          console.log("User already enrolled in this course");
          return new serviceResponse_default(false, 409, "User is already enrolled in this course", null);
        }
        const enrollmentData = {
          student_id: studentId,
          course_id: courseId,
          status: "active",
          payment_status: "paid"
          // For free courses, mark as paid
        };
        // Calculate expire_date from pricing plan or course pricing
        try {
          let expireDate;
          
          // First try pricing plan if provided
          if (pricingPlanId) {
            enrollmentData.pricing_plan_id = pricingPlanId;
            
            const pricingPlan = await pricing_plans_model_default.findById(pricingPlanId);
            if (pricingPlan) {
              console.log("Pricing plan found:", {
                id: pricingPlan._id,
                expiry_duration: pricingPlan.expiry_duration,
                expiry_unit: pricingPlan.expiry_unit,
                plan: pricingPlan.toObject ? pricingPlan.toObject() : pricingPlan
              });
              
              // Use pricing plan expiry if available
              if (pricingPlan.expiry_duration && pricingPlan.expiry_unit) {
                expireDate = calculateExpireDate2(pricingPlan, new Date());
              }
            } else {
              console.log("Pricing plan not found for ID:", pricingPlanId);
            }
          }
          
          // If no expire_date from pricing plan, try course pricing
          if (!expireDate && courseId) {
            const course = await course_model_default.findById(courseId);
            if (course && course.price && course.price.length > 0) {
              console.log("Course pricing found:", course.price);
              
              // Use the first pricing option or find a specific one based on payment amount
              const pricing = course.price[0]; // You may need to match this with actual payment amount
              expireDate = calculateExpireDateFromPricing(pricing, new Date());
            }
          }
          
          if (expireDate) {
            enrollmentData.expire_date = expireDate;
            console.log("Calculated expire_date:", expireDate);
          } else {
            console.log("Failed to calculate expire_date - no pricing information available");
          }
        } catch (error) {
          console.error("Error calculating expire_date:", error);
          logger_default.error("Error calculating expire_date: " + error);
        }
        console.log("Creating enrollment with data:", enrollmentData);
        const enrollment = await enrollments_model_default.create(enrollmentData);
        if (!enrollment) {
          console.error("Failed to create enrollment - Enrollment.create returned null/undefined");
          return new serviceResponse_default(false, 500, "Failed to create enrollment", null);
        }
        console.log("Successfully created enrollment:", enrollment._id);
        const populatedEnrollment = await enrollments_model_default.findById(enrollment._id).populate("student_id", "first_name last_name email contact_number").populate("course_id", "title description").populate("pricing_plan_id", "name price");
        return new serviceResponse_default(true, 201, "Enrollment created successfully", populatedEnrollment);
      } catch (error) {
        logger_default.error("Error creating enrollment: " + error);
        return new serviceResponse_default(false, 500, "Failed to create enrollment", null);
      }
    };
    // Delete enrollment by ID
    this.deleteEnrollment = async (enrollmentId) => {
      try {
        console.log("deleteEnrollment repository called with enrollmentId:", enrollmentId);
        const enrollment = await enrollments_model_default.findById(enrollmentId);
        if (!enrollment) {
          console.log("Enrollment not found");
          return new serviceResponse_default(false, 404, "Enrollment not found", null);
        }
        const deletedEnrollment = await enrollments_model_default.findByIdAndDelete(enrollmentId);
        if (!deletedEnrollment) {
          console.error("Failed to delete enrollment - Enrollment.findByIdAndDelete returned null/undefined");
          return new serviceResponse_default(false, 500, "Failed to delete enrollment", null);
        }
        console.log("Successfully deleted enrollment:", enrollmentId);
        return new serviceResponse_default(true, 200, "Enrollment deleted successfully", {
          deletedEnrollment: {
            _id: deletedEnrollment._id,
            student_id: deletedEnrollment.student_id,
            course_id: deletedEnrollment.course_id,
            status: deletedEnrollment.status,
            payment_status: deletedEnrollment.payment_status,
            deletedAt: /* @__PURE__ */ new Date()
          }
        });
      } catch (error) {
        logger_default.error("Error deleting enrollment: " + error);
        return new serviceResponse_default(false, 500, "Failed to delete enrollment", null);
      }
    };
    // Delete multiple enrollments by IDs
    this.deleteMultipleEnrollments = async (enrollmentIds) => {
      try {
        console.log("deleteMultipleEnrollments repository called with enrollmentIds:", enrollmentIds);
        if (!enrollmentIds || enrollmentIds.length === 0) {
          return new serviceResponse_default(false, 400, "No enrollment IDs provided", null);
        }
        const existingEnrollments = await enrollments_model_default.find({ _id: { $in: enrollmentIds } });
        if (existingEnrollments.length !== enrollmentIds.length) {
          console.log(`Found ${existingEnrollments.length} enrollments out of ${enrollmentIds.length} requested`);
          return new serviceResponse_default(false, 404, "Some enrollments not found", null);
        }
        const deleteResult = await enrollments_model_default.deleteMany({ _id: { $in: enrollmentIds } });
        console.log(`Successfully deleted ${deleteResult.deletedCount} enrollments`);
        return new serviceResponse_default(true, 200, `Successfully deleted ${deleteResult.deletedCount} enrollments`, {
          deletedCount: deleteResult.deletedCount,
          deletedIds: enrollmentIds,
          deletedAt: /* @__PURE__ */ new Date()
        });
      } catch (error) {
        logger_default.error("Error deleting multiple enrollments: " + error);
        return new serviceResponse_default(false, 500, "Failed to delete enrollments", null);
      }
    };
    // Get enrollment deletion summary (what will be affected)
    this.getEnrollmentDeletionSummary = async (enrollmentId) => {
      try {
        console.log("getEnrollmentDeletionSummary repository called with enrollmentId:", enrollmentId);
        const enrollment = await enrollments_model_default.findById(enrollmentId).populate("student_id", "first_name last_name email contact_number").populate("course_id", "title description").populate("pricing_plan_id", "name price");
        if (!enrollment) {
          console.log("Enrollment not found");
          return new serviceResponse_default(false, 404, "Enrollment not found", null);
        }
        const summary = {
          enrollment: {
            _id: enrollment._id,
            student: enrollment.student_id,
            course: enrollment.course_id,
            pricingPlan: enrollment.pricing_plan_id,
            status: enrollment.status,
            paymentStatus: enrollment.payment_status,
            paymentIntentId: enrollment.payment_intent_id,
            paymentId: enrollment.payment_id,
            createdAt: enrollment.createdAt,
            updatedAt: enrollment.updatedAt
          },
          impact: {
            willDeleteEnrollment: true,
            willAffectStudent: true,
            willAffectCourse: true,
            willAffectPayments: enrollment.payment_id ? true : false,
            note: "This will permanently delete the enrollment record. Payment records will be preserved for audit purposes."
          }
        };
        console.log("Enrollment deletion summary generated for:", enrollmentId);
        return new serviceResponse_default(true, 200, "Enrollment deletion summary retrieved successfully", summary);
      } catch (error) {
        logger_default.error("Error getting enrollment deletion summary: " + error);
        return new serviceResponse_default(false, 500, "Failed to get enrollment deletion summary", null);
      }
    };
  }
};
var enrollment_repository_default = EnrollmentRepository;

// src/controller/enrollment.controller.ts
var EnrollmentController = class {
  constructor() {
    this.repository = new enrollment_repository_default();
    this.service = new enrollment_service_default(this.repository);
    // Get all enrollments for admin dashboard
    this.getAllEnrollments = asynchandler_default(async (req, res) => {
      console.log("getAllEnrollments controller called");
      console.log("User:", req.User);
      const { page = 1, limit = 50, startDate, endDate, studentId } = req.query;
      const enrollmentsService = await this.service.getAllEnrollments(
        Number(page),
        Number(limit),
        startDate,
        endDate,
        studentId
      );
      console.log("Enrollments service result:", enrollmentsService);
      return res.status(enrollmentsService.status).json(new asyncResponse_default(enrollmentsService.status, enrollmentsService.message, enrollmentsService.data));
    });
    // Get enrollment statistics for admin dashboard
    this.getEnrollmentStats = asynchandler_default(async (req, res) => {
      const { startDate, endDate } = req.query;
      const statsService = await this.service.getEnrollmentStats(
        startDate,
        endDate
      );
      return res.status(statsService.status).json(new asyncResponse_default(statsService.status, statsService.message, statsService.data));
    });
    // Get enrollment by ID
    this.getEnrollmentById = asynchandler_default(async (req, res) => {
      const { id } = req.params;
      if (!id) {
        logger_default.error("Missing enrollment ID");
        return res.status(400).json(new asyncError_default(400, "Enrollment ID is required", []));
      }
      const enrollmentService = await this.service.getEnrollmentById(id);
      return res.status(enrollmentService.status).json(new asyncResponse_default(enrollmentService.status, enrollmentService.message, enrollmentService.data));
    });
    // Update enrollment status
    this.updateEnrollmentStatus = asynchandler_default(async (req, res) => {
      const { id } = req.params;
      const { status } = req.body;
      if (!id) {
        logger_default.error("Missing enrollment ID");
        return res.status(400).json(new asyncError_default(400, "Enrollment ID is required", []));
      }
      if (!status) {
        logger_default.error("Missing status");
        return res.status(400).json(new asyncError_default(400, "Status is required", []));
      }
      const updateService = await this.service.updateEnrollmentStatus(id, status);
      return res.status(updateService.status).json(new asyncResponse_default(updateService.status, updateService.message, updateService.data));
    });
    // Update payment status
    this.updatePaymentStatus = asynchandler_default(async (req, res) => {
      const { id } = req.params;
      const { paymentStatus } = req.body;
      if (!id) {
        logger_default.error("Missing enrollment ID");
        return res.status(400).json(new asyncError_default(400, "Enrollment ID is required", []));
      }
      if (!paymentStatus) {
        logger_default.error("Missing payment status");
        return res.status(400).json(new asyncError_default(400, "Payment status is required", []));
      }
      const updateService = await this.service.updatePaymentStatus(id, paymentStatus);
      return res.status(updateService.status).json(new asyncResponse_default(updateService.status, updateService.message, updateService.data));
    });
    // Get enrollments by student ID
    this.getEnrollmentsByStudentId = asynchandler_default(async (req, res) => {
      console.log("=== ENROLLMENT CONTROLLER DEBUG START ===");
      console.log("getEnrollmentsByStudentId controller called");
      console.log("Request headers:", req.headers);
      console.log("Request cookies:", req.cookies);
      const userDetails = req.User;
      console.log("User details from request:", userDetails);
      if (!userDetails) {
        console.log("No user details found - authentication failed");
        logger_default.error("Student not authenticated");
        return res.status(401).json(new asyncError_default(401, "Student not authenticated", []));
      }
      console.log("getEnrollmentsByStudentId controller called for user:", userDetails.userId);
      const enrollmentsService = await this.service.getEnrollmentsByStudentId(userDetails.userId);
      console.log("Student enrollments service result:", enrollmentsService);
      console.log("=== ENROLLMENT CONTROLLER DEBUG END ===");
      return res.status(enrollmentsService.status).json(new asyncResponse_default(enrollmentsService.status, enrollmentsService.message, enrollmentsService.data));
    });
    // Create new enrollment (for free courses)
    this.createEnrollment = asynchandler_default(async (req, res) => {
      console.log("createEnrollment controller called");
      console.log("Request body:", req.body);
      const userDetails = req.User;
      console.log("User details from request:", userDetails);
      if (!userDetails) {
        console.log("No user details found - authentication failed");
        logger_default.error("Student not authenticated");
        return res.status(401).json(new asyncError_default(401, "Student not authenticated", []));
      }
      const { courseId, pricingPlanId } = req.body;
      if (!courseId) {
        logger_default.error("Missing course ID");
        return res.status(400).json(new asyncError_default(400, "Course ID is required", []));
      }
      console.log("Creating enrollment for user:", userDetails.userId, "in course:", courseId);
      const enrollmentService = await this.service.createEnrollment(userDetails.userId, courseId, pricingPlanId);
      console.log("Create enrollment service result:", enrollmentService);
      return res.status(enrollmentService.status).json(new asyncResponse_default(enrollmentService.status, enrollmentService.message, enrollmentService.data));
    });
    // Delete enrollment by ID
    this.deleteEnrollment = asynchandler_default(async (req, res) => {
      console.log("deleteEnrollment controller called");
      console.log("Request params:", req.params);
      const { id } = req.params;
      if (!id) {
        logger_default.error("Missing enrollment ID");
        return res.status(400).json(new asyncError_default(400, "Enrollment ID is required", []));
      }
      console.log("Deleting enrollment with ID:", id);
      const deleteService = await this.service.deleteEnrollment(id);
      console.log("Delete enrollment service result:", deleteService);
      return res.status(deleteService.status).json(new asyncResponse_default(deleteService.status, deleteService.message, deleteService.data));
    });
    // Delete multiple enrollments by IDs
    this.deleteMultipleEnrollments = asynchandler_default(async (req, res) => {
      console.log("deleteMultipleEnrollments controller called");
      console.log("Request body:", req.body);
      const { enrollmentIds } = req.body;
      if (!enrollmentIds || !Array.isArray(enrollmentIds) || enrollmentIds.length === 0) {
        logger_default.error("Missing or invalid enrollment IDs");
        return res.status(400).json(new asyncError_default(400, "Enrollment IDs array is required and must not be empty", []));
      }
      console.log("Deleting enrollments with IDs:", enrollmentIds);
      const deleteService = await this.service.deleteMultipleEnrollments(enrollmentIds);
      console.log("Delete multiple enrollments service result:", deleteService);
      return res.status(deleteService.status).json(new asyncResponse_default(deleteService.status, deleteService.message, deleteService.data));
    });
    // Get enrollment deletion summary
    this.getEnrollmentDeletionSummary = asynchandler_default(async (req, res) => {
      console.log("getEnrollmentDeletionSummary controller called");
      console.log("Request params:", req.params);
      const { id } = req.params;
      if (!id) {
        logger_default.error("Missing enrollment ID");
        return res.status(400).json(new asyncError_default(400, "Enrollment ID is required", []));
      }
      console.log("Getting deletion summary for enrollment ID:", id);
      const summaryService = await this.service.getEnrollmentDeletionSummary(id);
      console.log("Enrollment deletion summary service result:", summaryService);
      return res.status(summaryService.status).json(new asyncResponse_default(summaryService.status, summaryService.message, summaryService.data));
    });
  }
};
var enrollment_controller_default = new EnrollmentController();

// src/routes/enrollment/enrollment.routes.ts
var router15 = Router8();
router15.use(auth_middleware_default);
router15.get("/admin/all", enrollment_controller_default.getAllEnrollments);
router15.get("/admin/stats", enrollment_controller_default.getEnrollmentStats);
router15.get("/student/my-enrollments", enrollment_controller_default.getEnrollmentsByStudentId);
router15.post("/create", enrollment_controller_default.createEnrollment);
router15.get("/:id", enrollment_controller_default.getEnrollmentById);
router15.get("/:id/deletion-summary", enrollment_controller_default.getEnrollmentDeletionSummary);
router15.patch("/:id/status", enrollment_controller_default.updateEnrollmentStatus);
router15.patch("/:id/payment-status", enrollment_controller_default.updatePaymentStatus);
router15.delete("/:id", enrollment_controller_default.deleteEnrollment);
router15.delete("/bulk/delete", enrollment_controller_default.deleteMultipleEnrollments);
var enrollment_routes_default = router15;

// src/routes/dashboard/dashboard.routes.ts
import { Router as Router9 } from "express";

// src/services/Dashboard/dashboard.service.ts
var DashboardService = class {
  constructor(repository) {
    // Get dashboard statistics
    this.getDashboardStats = async () => {
      return await this.repository.getDashboardStats();
    };
    // Get recent activity
    this.getRecentActivity = async (limit = 10) => {
      return await this.repository.getRecentActivity(limit);
    };
    this.repository = repository;
  }
};
var dashboard_service_default = DashboardService;

// src/repository/Dashboard/dashboard.repository.ts
var DashboardRepository = class {
  constructor() {
    // Get dashboard statistics
    this.getDashboardStats = async () => {
      try {
        const totalStudents = await profile_model_default.countDocuments({ role: "student" });
        const activeCourses = await course_model_default.countDocuments({ status: "published" });
        const totalEnrollments = await enrollments_model_default.countDocuments();
        const revenueResult = await payments_model_default.aggregate([
          { $match: { status: "completed" } },
          { $group: { _id: null, totalRevenue: { $sum: "$amount" } } }
        ]);
        const totalRevenue = revenueResult.length > 0 ? revenueResult[0].totalRevenue : 0;
        const previousMonth = /* @__PURE__ */ new Date();
        previousMonth.setMonth(previousMonth.getMonth() - 1);
        const previousMonthStudents = await profile_model_default.countDocuments({
          role: "student",
          createdAt: { $lt: previousMonth }
        });
        const previousMonthCourses = await course_model_default.countDocuments({
          status: "published",
          createdAt: { $lt: previousMonth }
        });
        const previousMonthEnrollments = await enrollments_model_default.countDocuments({
          createdAt: { $lt: previousMonth }
        });
        const previousMonthRevenueResult = await payments_model_default.aggregate([
          {
            $match: {
              status: "completed",
              createdAt: { $lt: previousMonth }
            }
          },
          { $group: { _id: null, totalRevenue: { $sum: "$amount" } } }
        ]);
        const previousMonthRevenue = previousMonthRevenueResult.length > 0 ? previousMonthRevenueResult[0].totalRevenue : 0;
        const studentsChange = previousMonthStudents > 0 ? ((totalStudents - previousMonthStudents) / previousMonthStudents * 100).toFixed(1) : "0";
        const coursesChange = previousMonthCourses > 0 ? ((activeCourses - previousMonthCourses) / previousMonthCourses * 100).toFixed(1) : "0";
        const enrollmentsChange = previousMonthEnrollments > 0 ? ((totalEnrollments - previousMonthEnrollments) / previousMonthEnrollments * 100).toFixed(1) : "0";
        const revenueChange = previousMonthRevenue > 0 ? ((totalRevenue - previousMonthRevenue) / previousMonthRevenue * 100).toFixed(1) : "0";
        const stats = {
          totalStudents,
          activeCourses,
          totalEnrollments,
          totalRevenue,
          changes: {
            students: `${studentsChange}% from last month`,
            courses: `${coursesChange}% from last month`,
            enrollments: `${enrollmentsChange}% from last month`,
            revenue: `${revenueChange}% from last month`
          }
        };
        console.log("Dashboard stats:", stats);
        return new serviceResponse_default(true, 200, "Dashboard statistics fetched successfully", stats);
      } catch (error) {
        logger_default.error("Error fetching dashboard statistics: " + error);
        return new serviceResponse_default(false, 500, "Failed to fetch dashboard statistics", null);
      }
    };
    // Get recent activity
    this.getRecentActivity = async (limit = 10) => {
      try {
        const activities = [];
        const recentEnrollments = await enrollments_model_default.find({}).populate("student_id", "first_name last_name").populate("course_id", "title").sort({ createdAt: -1 }).limit(limit);
        const recentPayments = await payments_model_default.find({ status: "completed" }).populate("student_id", "first_name last_name").sort({ createdAt: -1 }).limit(limit);
        const recentCourses = await course_model_default.find({ status: "published" }).sort({ createdAt: -1 }).limit(limit);
        recentEnrollments.forEach((enrollment) => {
          activities.push({
            type: "enrollment",
            title: "New student enrollment",
            description: `${enrollment.student_id?.first_name} ${enrollment.student_id?.last_name} enrolled in ${enrollment.course_id?.title}`,
            timestamp: enrollment.createdAt,
            color: "blue"
          });
        });
        recentPayments.forEach((payment) => {
          activities.push({
            type: "payment",
            title: "Payment received",
            description: `\u20B9${payment.amount} payment confirmed for ${payment.student_id?.first_name} ${payment.student_id?.last_name}`,
            timestamp: payment.createdAt,
            color: "orange"
          });
        });
        recentCourses.forEach((course) => {
          activities.push({
            type: "course",
            title: "Course published",
            description: `${course.title} course is now live`,
            timestamp: course.createdAt,
            color: "green"
          });
        });
        activities.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
        const limitedActivities = activities.slice(0, limit);
        console.log("Recent activities:", limitedActivities.length);
        return new serviceResponse_default(true, 200, "Recent activity fetched successfully", limitedActivities);
      } catch (error) {
        logger_default.error("Error fetching recent activity: " + error);
        return new serviceResponse_default(false, 500, "Failed to fetch recent activity", null);
      }
    };
  }
};
var dashboard_repository_default = DashboardRepository;

// src/controller/dashboard.controller.ts
var DashboardController = class {
  constructor() {
    this.repository = new dashboard_repository_default();
    this.service = new dashboard_service_default(this.repository);
    // Get dashboard statistics
    this.getDashboardStats = asynchandler_default(async (req, res) => {
      console.log("getDashboardStats controller called");
      const statsService = await this.service.getDashboardStats();
      console.log("Dashboard stats service result:", statsService);
      return res.status(statsService.status).json(new asyncResponse_default(statsService.status, statsService.message, statsService.data));
    });
    // Get recent activity
    this.getRecentActivity = asynchandler_default(async (req, res) => {
      const { limit = 10 } = req.query;
      const activityService = await this.service.getRecentActivity(Number(limit));
      return res.status(activityService.status).json(new asyncResponse_default(activityService.status, activityService.message, activityService.data));
    });
  }
};
var dashboard_controller_default = new DashboardController();

// src/routes/dashboard/dashboard.routes.ts
var router16 = Router9();
router16.use(auth_middleware_default);
router16.get("/stats", dashboard_controller_default.getDashboardStats);
router16.get("/recent-activity", dashboard_controller_default.getRecentActivity);
var dashboard_routes_default = router16;

// src/routes/recording/recording.routes.ts
import { Router as Router10 } from "express";

// src/services/Recording/recording.service.ts
var RecordingService = class {
  constructor(repository) {
    // Get all recordings for admin
    this.getAllRecordings = async (page = 1, limit = 50) => {
      if (page < 1) {
        return new serviceResponse_default(false, 400, "Page number must be greater than 0", null);
      }
      if (limit < 1 || limit > 100) {
        return new serviceResponse_default(false, 400, "Limit must be between 1 and 100", null);
      }
      return await this.repository.getAllRecordings(page, limit);
    };
    // Get recordings for student
    this.getStudentRecordings = async (studentId, page = 1, limit = 50) => {
      if (!studentId) {
        return new serviceResponse_default(false, 400, "Student ID is required", null);
      }
      if (page < 1) {
        return new serviceResponse_default(false, 400, "Page number must be greater than 0", null);
      }
      if (limit < 1 || limit > 100) {
        return new serviceResponse_default(false, 400, "Limit must be between 1 and 100", null);
      }
      return await this.repository.getStudentRecordings(studentId, page, limit);
    };
    // Get recordings for trainer
    this.getTrainerRecordings = async (trainerId, page = 1, limit = 50) => {
      if (!trainerId) {
        return new serviceResponse_default(false, 400, "Trainer ID is required", null);
      }
      if (page < 1) {
        return new serviceResponse_default(false, 400, "Page number must be greater than 0", null);
      }
      if (limit < 1 || limit > 100) {
        return new serviceResponse_default(false, 400, "Limit must be between 1 and 100", null);
      }
      return await this.repository.getTrainerRecordings(trainerId, page, limit);
    };
    this.repository = repository;
  }
};
var recording_service_default = RecordingService;

// src/repository/Recording/recording.repository.ts
var RecordingRepository = class {
  constructor() {
    // Get all recordings for admin (all recordings with recording URLs)
    this.getAllRecordings = async (page = 1, limit = 50) => {
      try {
        console.log("getAllRecordings repository called with:", { page, limit });
        const skip = (page - 1) * limit;
        const recordings = await batches_model_default.find({
          zoom_meeting_recording_url: { $exists: true, $nin: [null, ""] }
        }).populate("course_id", "title").populate("trainer_id", "first_name last_name").populate("schedule", "day_of_week start_time end_time").sort({ createdAt: -1 }).skip(skip).limit(limit);
        const totalCount = await batches_model_default.countDocuments({
          zoom_meeting_recording_url: { $exists: true, $nin: [null, ""] }
        });
        const formattedRecordings = recordings.map((batch) => ({
          _id: batch._id,
          courseName: batch.course_id?.title || "N/A",
          batchName: batch.title,
          batchTiming: this.formatBatchTiming(batch.schedule),
          recordingLink: batch.zoom_meeting_recording_url,
          meetingPassword: batch.zoom_meeting_recording_password,
          trainerName: batch.trainer_id ? `${batch.trainer_id.first_name} ${batch.trainer_id.last_name}` : "N/A",
          startDate: batch.start_date,
          endDate: batch.end_date,
          createdAt: batch.createdAt
        }));
        console.log("Found recordings:", formattedRecordings.length);
        console.log("Total count:", totalCount);
        return new serviceResponse_default(true, 200, "Recordings fetched successfully", {
          recordings: formattedRecordings,
          totalCount,
          currentPage: page,
          totalPages: Math.ceil(totalCount / limit)
        });
      } catch (error) {
        logger_default.error("Error fetching all recordings: " + error);
        return new serviceResponse_default(false, 500, "Failed to fetch recordings", null);
      }
    };
    // Get recordings for student (only recordings of batches they are enrolled in)
    this.getStudentRecordings = async (studentId, page = 1, limit = 50) => {
      try {
        console.log("getStudentRecordings repository called with:", { studentId, page, limit });
        const skip = (page - 1) * limit;
        const enrollments = await enrollments_model_default.find({
          student_id: studentId,
          status: { $in: ["active", "completed"] }
        }).populate("course_id", "_id");
        if (enrollments.length === 0) {
          return new serviceResponse_default(true, 200, "No enrollments found", {
            recordings: [],
            totalCount: 0,
            currentPage: page,
            totalPages: 0
          });
        }
        const courseIds = enrollments.map((enrollment) => enrollment.course_id._id);
        const recordings = await batches_model_default.find({
          course_id: { $in: courseIds },
          zoom_meeting_recording_url: { $exists: true, $nin: [null, ""] }
        }).populate("course_id", "title").populate("trainer_id", "first_name last_name").populate("schedule", "day_of_week start_time end_time").sort({ createdAt: -1 }).skip(skip).limit(limit);
        const totalCount = await batches_model_default.countDocuments({
          course_id: { $in: courseIds },
          zoom_meeting_recording_url: { $exists: true, $nin: [null, ""] }
        });
        const formattedRecordings = recordings.map((batch) => ({
          _id: batch._id,
          courseName: batch.course_id?.title || "N/A",
          batchName: batch.title,
          batchTiming: this.formatBatchTiming(batch.schedule),
          recordingLink: batch.zoom_meeting_recording_url,
          meetingPassword: batch.zoom_meeting_recording_password,
          trainerName: batch.trainer_id ? `${batch.trainer_id.first_name} ${batch.trainer_id.last_name}` : "N/A",
          startDate: batch.start_date,
          endDate: batch.end_date,
          createdAt: batch.createdAt
        }));
        console.log("Found student recordings:", formattedRecordings.length);
        console.log("Total count:", totalCount);
        return new serviceResponse_default(true, 200, "Student recordings fetched successfully", {
          recordings: formattedRecordings,
          totalCount,
          currentPage: page,
          totalPages: Math.ceil(totalCount / limit)
        });
      } catch (error) {
        logger_default.error("Error fetching student recordings: " + error);
        return new serviceResponse_default(false, 500, "Failed to fetch student recordings", null);
      }
    };
    // Get recordings for trainer (only recordings of batches they are teaching)
    this.getTrainerRecordings = async (trainerId, page = 1, limit = 50) => {
      try {
        console.log("getTrainerRecordings repository called with:", { trainerId, page, limit });
        const skip = (page - 1) * limit;
        const recordings = await batches_model_default.find({
          trainer_id: trainerId,
          zoom_meeting_recording_url: { $exists: true, $nin: [null, ""] }
        }).populate("course_id", "title").populate("trainer_id", "first_name last_name").populate("schedule", "day_of_week start_time end_time").sort({ createdAt: -1 }).skip(skip).limit(limit);
        const totalCount = await batches_model_default.countDocuments({
          trainer_id: trainerId,
          zoom_meeting_recording_url: { $exists: true, $nin: [null, ""] }
        });
        const formattedRecordings = recordings.map((batch) => ({
          _id: batch._id,
          courseName: batch.course_id?.title || "N/A",
          batchName: batch.title,
          batchTiming: this.formatBatchTiming(batch.schedule),
          recordingLink: batch.zoom_meeting_recording_url,
          meetingPassword: batch.zoom_meeting_recording_password,
          trainerName: batch.trainer_id ? `${batch.trainer_id.first_name} ${batch.trainer_id.last_name}` : "N/A",
          startDate: batch.start_date,
          endDate: batch.end_date,
          createdAt: batch.createdAt
        }));
        console.log("Found trainer recordings:", formattedRecordings.length);
        console.log("Total count:", totalCount);
        return new serviceResponse_default(true, 200, "Trainer recordings fetched successfully", {
          recordings: formattedRecordings,
          totalCount,
          currentPage: page,
          totalPages: Math.ceil(totalCount / limit)
        });
      } catch (error) {
        logger_default.error("Error fetching trainer recordings: " + error);
        return new serviceResponse_default(false, 500, "Failed to fetch trainer recordings", null);
      }
    };
    // Helper method to format batch timing
    this.formatBatchTiming = (schedule) => {
      if (!schedule || schedule.length === 0) {
        return "Not scheduled";
      }
      const firstSchedule = Array.isArray(schedule) ? schedule[0] : schedule;
      if (!firstSchedule) {
        return "Not scheduled";
      }
      const dayOfWeek = firstSchedule.day_of_week || "N/A";
      const startTime = firstSchedule.start_time || "N/A";
      const endTime = firstSchedule.end_time || "N/A";
      const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
      const dayName = typeof dayOfWeek === "number" && dayOfWeek >= 0 && dayOfWeek <= 6 ? dayNames[dayOfWeek] : dayOfWeek;
      const formatTime = (time) => {
        if (!time || time === "N/A") return "N/A";
        const timeParts = time.split(":");
        if (timeParts.length < 2) return time;
        const hours = parseInt(timeParts[0]);
        const minutes = timeParts[1];
        if (isNaN(hours)) return time;
        const period = hours >= 12 ? "PM" : "AM";
        const displayHours = hours === 0 ? 12 : hours > 12 ? hours - 12 : hours;
        return `${displayHours}:${minutes} ${period}`;
      };
      const formattedStartTime = formatTime(startTime);
      const formattedEndTime = formatTime(endTime);
      return `${dayName} ${formattedStartTime} - ${formattedEndTime}`;
    };
  }
};
var recording_repository_default = RecordingRepository;

// src/controller/recording.controller.ts
var RecordingController = class {
  constructor() {
    this.repository = new recording_repository_default();
    this.service = new recording_service_default(this.repository);
    // Get all recordings for admin
    this.getAllRecordings = asynchandler_default(async (req, res) => {
      console.log("getAllRecordings controller called");
      const { page = 1, limit = 50 } = req.query;
      const recordingsService = await this.service.getAllRecordings(
        Number(page),
        Number(limit)
      );
      console.log("Recordings service result:", recordingsService);
      return res.status(recordingsService.status).json(new asyncResponse_default(recordingsService.status, recordingsService.message, recordingsService.data));
    });
    // Get recordings for student
    this.getStudentRecordings = asynchandler_default(async (req, res) => {
      console.log("getStudentRecordings controller called");
      const { page = 1, limit = 50 } = req.query;
      const studentId = req.User?.userId;
      if (!studentId) {
        logger_default.error("Student ID not found in request");
        return res.status(401).json(new asyncError_default(401, "Student not authenticated", []));
      }
      const recordingsService = await this.service.getStudentRecordings(
        studentId,
        Number(page),
        Number(limit)
      );
      console.log("Student recordings service result:", recordingsService);
      return res.status(recordingsService.status).json(new asyncResponse_default(recordingsService.status, recordingsService.message, recordingsService.data));
    });
    // Get recordings for trainer
    this.getTrainerRecordings = asynchandler_default(async (req, res) => {
      console.log("getTrainerRecordings controller called");
      const { page = 1, limit = 50 } = req.query;
      const trainerId = req.User?.userId;
      if (!trainerId) {
        logger_default.error("Trainer ID not found in request");
        return res.status(401).json(new asyncError_default(401, "Trainer not authenticated", []));
      }
      const recordingsService = await this.service.getTrainerRecordings(
        trainerId,
        Number(page),
        Number(limit)
      );
      console.log("Trainer recordings service result:", recordingsService);
      return res.status(recordingsService.status).json(new asyncResponse_default(recordingsService.status, recordingsService.message, recordingsService.data));
    });
  }
};
var recording_controller_default = new RecordingController();

// src/routes/recording/recording.routes.ts
var router17 = Router10();
router17.use(auth_middleware_default);
router17.get("/admin/all", recording_controller_default.getAllRecordings);
router17.get("/student", recording_controller_default.getStudentRecordings);
router17.get("/trainer", recording_controller_default.getTrainerRecordings);
var recording_routes_default = router17;

// src/api/server.ts
var app = express8();
app.use((req, res, next) => {
  res.setHeader("Content-Security-Policy", "default-src 'self'; connect-src 'self' http://localhost:* https://localhost:* https://app.pregnancy101.in; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn.gpteng.co; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com https://fonts.googleapis.com https:; img-src 'self' data: https:; frame-src 'self' https://www.youtube.com https://youtube.com https://youtu.be https://player.vimeo.com https://vimeo.com;");
  next();
});
var __dirname2 = path2.resolve();
app.use(express8.static(path2.join(__dirname2, "public")));
app.use(cookieParser());
app.use(express8.json({ limit: "16kb" }));
app.use(express8.urlencoded({ extended: true, limit: "16kb" }));
app.use("/api/admin", admin_routes_default);
app.use("/api/batch", batch_routes_default);
app.use("/api/category", category_routes_default);
app.use("/api/course", course_routes_default);
app.use("/api/curriculum", curriculum_routes_default);
app.use("/api/student", student_routes_default);
app.use("/api/trainer", trainer_routes_default);
app.use("/api/trainer/courses", trainer_courses_routes_default);
app.use("/api/trainer/batches", trainer_batches_routes_default);
app.use("/api/common", common_routes_default);
app.use("/api/google", google_route_default);
app.use("/api/mandatory-info", mandatoryInfo_route_default);
app.use("/api/payments", payments_routes_default);
app.use("/api/enrollment", enrollment_routes_default);
app.use("/api/dashboard", dashboard_routes_default);
app.use("/api/recording", recording_routes_default);
app.use("/", static_routes_default);
app.use((req, res) => {
  res.setHeader("Content-Security-Policy", "default-src 'self'; connect-src 'self' http://localhost:* https://localhost:* https://app.pregnancy101.in; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn.gpteng.co; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: https:; font-src 'self' data: https://fonts.gstatic.com https://fonts.googleapis.com https:; frame-src 'self' https://www.youtube.com https://youtube.com https://youtu.be https://player.vimeo.com https://vimeo.com;");
  res.status(404).json({ error: "Route not found" });
});
dbConnect_default();
var server_default = app;

// src/index.ts
if (process.env.NODE_ENV === "production") {
  try {
    zoomAutomations_service_default.startAutomation();
    logger_default.info("Zoom automation service initialized successfully");
  } catch (error) {
    logger_default.error(`Failed to initialize Zoom automation service: ${error}`);
  }
}
var index_default = server_default;
export {
  index_default as default
};
