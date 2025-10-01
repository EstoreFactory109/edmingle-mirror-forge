
import { ZoomService } from "@/services/zoom/zoom.service";

const zoomService = new ZoomService();

async function testZoomService() {
  const result = await zoomService.getAccessToken();
  const accessToken = result?.data?.access_token;

  if(accessToken){
    const result = await zoomService.createZoomMeeting(accessToken, "2025-01-01 10:00:00", 60, "Test Meeting");
    console.log("Zoom meeting start url:", result?.data?.start_url);
    console.log("Zoom meeting join url:", result?.data?.join_url);
  }
  
}

testZoomService();