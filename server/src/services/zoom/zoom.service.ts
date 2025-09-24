import 'dotenv/config'
import { env } from "@/config/configurations";
import axios from "axios";
import serviceResponse from "@/utils/serviceResponse";

export class ZoomService {


  async getAccessToken() {
    try {
      const response = await axios.post(
        `${env.zoomAuthUri}?grant_type=client_credentials`,
        {}, // empty body
        {
          headers: {
            "Content-Type": "application/x-www-form-urlencoded"
          },
          auth: {
            username: env.zoomClientId as string,
            password: env.zoomClientSecret as string
          }
        }
      );

      return new serviceResponse<{access_token:string}>(true, 200, "Access token fetched successfully", {access_token:response.data.access_token});
      return response.data.access_token;
    } catch (err: any) {
      console.error("Error fetching token:", err.response?.data || err.message);
    }
  }


}
