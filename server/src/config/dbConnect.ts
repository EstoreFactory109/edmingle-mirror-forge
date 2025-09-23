import {connect} from "mongoose";
import {env} from "@/config/configurations";
import logger from "@/utils/logger";

const dbConnect = async () => {
    try {
        if(!env.mongoUri){
            logger.error("Mongo URI is not defined");
            process.exit(1);
        }

        if(!env.mongoDbName){
            logger.error("Mongo DB Name is not defined");
            process.exit(1);
        }

        const connecToDb = await connect(`${env.mongoUri}/${env.mongoDbName}`)

        if(connecToDb.connection.readyState!==1){
            logger.error("Failed to connect to MongoDB");
            process.exit(1);
        }

        logger.info("Connected to Database");
    } catch (error) {
        logger.error("Failed to connect to Database: ");
        process.exit(1);
    }
}

export default dbConnect;