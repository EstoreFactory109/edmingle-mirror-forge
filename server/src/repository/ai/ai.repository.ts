import Profile from "@/models/Profile/profile.model";
import serviceResponse from "@/utils/serviceResponse";
import logger from "@/utils/logger";

type StudentLookupResult = {
    studentId: string;
    first_name: string;
    last_name: string;
    email: string;
    phone: string;
};

class AIRepository {
    getStudentByPhone = async (phone: string) => {
        try {
            const student = await Profile.findOne({ phone, role: "student" })
                .select("_id first_name last_name email phone")
                .lean();

            if (!student) {
                return new serviceResponse<null>(false, 404, "No student found with this phone number.", null);
            }

            return new serviceResponse<StudentLookupResult>(true, 200, "Student found.", {
                studentId: student._id.toString(),
                first_name: student.first_name,
                last_name: student.last_name,
                email: student.email,
                phone: student.phone
            });
        } catch (error) {
            logger.error(`Error looking up student by phone: ${error}`);
            return new serviceResponse<null>(false, 500, "Failed to look up student.", null);
        }
    };

    // Flexible lookup tolerant of inconsistent storage formats in Profile.phone
    // (DB has 10-digit, 12-digit "91xxxxxxxxxx", and "+91-..." entries).
    // Strategy: try exact-match candidates first (indexed lookups), then a
    // last-resort regex on the last 10 digits.
    findStudentByAnyPhone = async (incomingPhone: string) => {
        try {
            const digitsOnly = incomingPhone.replace(/\D/g, '');
            const last10 = digitsOnly.slice(-10);
            if (last10.length !== 10) {
                return new serviceResponse<null>(false, 400, "Phone must contain at least 10 digits.", null);
            }

            const candidates = [
                last10,
                `91${last10}`,
                `+91${last10}`,
                `+91-${last10}`,
                `+91 ${last10}`,
                digitsOnly
            ];

            for (const candidate of candidates) {
                const found = await Profile.findOne({ phone: candidate, role: "student" })
                    .select("_id first_name last_name email phone")
                    .lean();
                if (found) {
                    return new serviceResponse<StudentLookupResult>(true, 200, "Student found.", {
                        studentId: found._id.toString(),
                        first_name: found.first_name,
                        last_name: found.last_name,
                        email: found.email,
                        phone: found.phone
                    });
                }
            }

            // Final fallback: regex anchored on the last 10 digits, ignoring non-digits.
            // This catches "+91 78745 16642" style entries that the candidates above don't.
            const regex = new RegExp(`${last10.split('').join('\\D*')}$`);
            const fallback = await Profile.findOne({ phone: { $regex: regex }, role: "student" })
                .select("_id first_name last_name email phone")
                .lean();
            if (fallback) {
                return new serviceResponse<StudentLookupResult>(true, 200, "Student found.", {
                    studentId: fallback._id.toString(),
                    first_name: fallback.first_name,
                    last_name: fallback.last_name,
                    email: fallback.email,
                    phone: fallback.phone
                });
            }

            return new serviceResponse<null>(false, 404, "No student found with this phone number.", null);
        } catch (error) {
            logger.error(`Error in findStudentByAnyPhone: ${error}`);
            return new serviceResponse<null>(false, 500, "Failed to look up student.", null);
        }
    };
}

export default new AIRepository();
