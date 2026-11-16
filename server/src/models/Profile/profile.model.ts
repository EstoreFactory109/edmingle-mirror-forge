import {Model,model,Schema} from "mongoose"
import {IUser} from "@/Types/Models.Types"
import { addStudentToAllClasses } from "@/services/PermanentClass/permanentClassMembership.service"

const userSchema:Schema<IUser> = new Schema({
    first_name:{
        type:String,
        required:true,
        minlength:[2,"First name must be at least 2 characters long"],
        maxLength:[50,"First name must be less than 50 characters long"]
    },
    last_name:{
        // Required for every signup path EXCEPT the marketing funnel, which asks
        // for one name only. Conditional rather than simply optional so that
        // create-student and the admin AddUser form keep rejecting half-built
        // accounts: the only way to omit it is to stamp signup_source 'funnel'.
        type:String,
        required: function(this: IUser) {
            return this.signup_source !== "funnel";
        },
        minlength:[2,"Last name must be at least 2 characters long"],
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
    /**
     * A new number the user wants to move to, held until an OTP sent to THAT
     * number is verified.
     *
     * Deliberately not written straight into `phone`: the number is the login
     * identity, so assigning it before proving possession would let anyone
     * type a stranger's number and then take the account over via OTP login.
     * Cleared the moment it is either confirmed or superseded.
     */
    pending_phone:{
        type:String,
        default:null,
        trim:true
    },
    /**
     * She replied STOP to a WhatsApp from us. Blocks promotional follow-ups
     * (the funnel's offers and check-ins) but never class links, receipts or
     * OTPs — those are what she is paying for. Cleared by replying START.
     */
    whatsapp_marketing_opt_out_at:{
        type:Date,
        default:null
    },
    role:{
        type:String,
        required:true,
        enum:["student","trainer","admin"],
        default:"student"
    },
    password:{
        type:String,
        required: function(this: IUser) {
            // Google accounts have never had one, and funnel accounts are
            // passwordless by design (they authenticate by WhatsApp OTP).
            return !this.googleId && this.signup_source !== "funnel";
        },
        minlength:[8,"Password must be at least 8 characters long"],
    },
    /**
     * Where this account came from. Provenance rather than a `passwordless`
     * boolean: a flag would go stale the moment a funnel user sets a password
     * from their profile page, whereas history stays true. It is also what
     * authorises the relaxed validators above.
     */
    signup_source:{
        type:String,
        enum:["self","admin","google","funnel"],
        default:"self"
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
    /**
     * Which flow issued the current OTP.
     *
     * Login, signup-verification and forgot-password all write this single `otp`
     * field, so without a purpose a forgot-password code could be replayed at
     * verify-login-otp (and vice versa), and two concurrent flows silently
     * invalidate each other.
     */
    otp_purpose:{
        type:String,
        enum:["login","signup","forgot","claim_phone"],
        required:false
    },
    /**
     * Wrong-guess counter for the current OTP, with a lockout window.
     *
     * A 6-digit code with a 10-minute life and no attempt cap is ~10^6 guesses
     * — trivially scriptable, and for funnel accounts OTP is the ONLY way in.
     * IP rate limiting alone does not stop a distributed guesser, so the count
     * is kept per account.
     */
    otp_attempts:{
        type:Number,
        required:false,
        default:0
    },
    otp_locked_until:{
        type:Date,
        required:false
    },
    /**
     * Proof that a forgot-password OTP was actually verified.
     *
     * Stored as a hash and consumed on use, so it is single-use and useless if
     * the database leaks. Before this existed, POST /common/reset-password took
     * only {email, password} and required no proof of anything — knowing an
     * address was enough to take over the account.
     */
    reset_token_hash:{
        type:String,
        required:false
    },
    reset_token_expiry:{
        type:Date,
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