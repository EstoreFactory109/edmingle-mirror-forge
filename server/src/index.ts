import app from "@/api/server"
import logger from "@/utils/logger"
import {env} from "@/config/configurations"

const port = env.port || 4000;

app.listen(port,()=>{
    logger.info(`Server is running or port: ${port}`)
})