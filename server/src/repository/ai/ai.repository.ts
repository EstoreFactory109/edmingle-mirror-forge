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
}

export default new AIRepository();
