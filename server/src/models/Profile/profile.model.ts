import {Model,model,Schema} from "mongoose"
import {IUser} from "@/Types/Models.Types"
import { addStudentToAllClasses } from "@/services/PermanentClass/permanentClassMembership.service"

const userSchema:Schema<IUser> = new Schema({
    first_name:{
        type:String,
        required:true,
        minlength:[3,"First name must be at least 3 characters long"],
        maxLength:[50,"First name must be less than 50 characters long"]
    },
    last_name:{
        type:String,
        required:true,
        minlength:[3,"Last name must be at least 3 characters long"],
        maxLength:[50,"Last name must be less than 50 characters long"]
    },
    email:{
        type:String,
        required:true,
        unique:true,
        lowercase:true,
        trim:true
    },
    phone:{
        type:String,
        required:true,
        unique:true,
        trim:true
    },
    role:{
        type:String,
        required:true,
        enum:["student","trainer","admin"],
        default:"student"
    },
    password:{
        type:String,
        required: function() {
            return !this.googleId; // Password is required only if googleId is not present
        },
        minlength:[8,"Password must be at least 8 characters long"],
    },
    pregnancy_stage:{
        // Optional at signup — students complete this (and the other pregnancy /
        // contact details below) from their profile page after registering.
        type:String,
        required:false
    },
    trimester:{
        type:String,
        enum:["1st", "2nd", "3rd"],
        required:function(){
            return this.role=="student" && this.pregnancy_stage=="Pregnant";
        }
    },
    due_date:{
        // Expected delivery date for pregnant students. Optional at the schema
        // level so admin-created users and non-pregnant students are unaffected.
        type:Date,
        required:false
    },
    // Additional signup details. All optional at the schema level so existing
    // users, admin-created users, and non-student roles are unaffected; the
    // signup forms enforce which ones are mandatory in the UI.
    address:{
        type:String,
        required:false
    },
    pincode:{
        type:String,
        required:false
    },
    medical_conditions:{
        type:String,
        required:false
    },
    work_profession:{
        type:String,
        required:false
    },
    current_pregnancy_week:{
        type:Number,
        required:false
    },
    otp:{
        type:String,
        required:false
    },
    otp_expiry:{
        type:Date,
        required:false
    },
    verified:{
        type:Boolean,
        required: function(this: IUser): boolean {
            return this.role == "student";
        }
    },

    googleId:{
        type:String,
        required:false,
        unique:true,
        sparse:true // Allows multiple null values but enforces uniqueness for non-null values
    },
    status:{
        type:String,
        enum:["Enrolled","Not-Enrolled"],
        default:"Not-Enrolled"
    },
    courses:{
        type: [Schema.Types.ObjectId],
        required: false,
        ref: "Course"
    }
},{timestamps:true})

userSchema.index({ email: 1, phone: 1 });
userSchema.index({ role: 1 }, { background: true });
userSchema.index({ createdAt: -1 });

// Event trigger: when a student becomes VERIFIED (new verified student, or verification just
// flipped true), add them to permanent classes targeting all students. Covers save-based
// creates (admin/Google → verified at create) and the OTP-verify path (findOneAndUpdate).
userSchema.pre('save', function (this: any, next) {
    this.$locals.wasNew = this.isNew;
    this.$locals.verifiedTurnedTrue = !this.isNew && this.isModified('verified') && this.verified === true;
    next();
});
userSchema.post('save', function (doc: any) {
    if (!doc || doc.role !== 'student' || doc.verified !== true) return;
    if (doc.$locals?.wasNew || doc.$locals?.verifiedTurnedTrue) {
        addStudentToAllClasses(doc._id).catch(() => { /* logged inside */ });
    }
});
userSchema.pre('findOneAndUpdate', function (this: any) {
    const update = this.getUpdate() || {};
    const setVerified = update.verified === true || update.$set?.verified === true;
    this.setOptions({ _verifiedTurnedTrue: !!setVerified });
});
userSchema.post('findOneAndUpdate', function (this: any, doc: any) {
    if (!doc || doc.role !== 'student' || doc.verified !== true) return;
    if (this.getOptions?.()?._verifiedTurnedTrue) {
        addStudentToAllClasses(doc._id).catch(() => { /* logged inside */ });
    }
});

const Profile:Model<IUser>=model<IUser>("Profile",userSchema)

export default Profile;