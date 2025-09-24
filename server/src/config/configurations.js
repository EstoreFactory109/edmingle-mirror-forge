"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.env = void 0;
exports.env = {
    port: process.env.PORT,
    jwtSecret: process.env.JSON_WEB_TOKEN_SECRET,
    mongoUri: process.env.MONGDB_URI,
    mongoDbName: process.env.DB_NAME,
    zoomAccountId: process.env.ZOOM_ACCOUNT_ID,
    zoomClientId: process.env.ZOOM_CLIENT_ID,
    zoomClientSecret: process.env.ZOOM_CLIENT_SECRET,
    zoomAuthUri: process.env.ZOOM_AUTH_URI
};
