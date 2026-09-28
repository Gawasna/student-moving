"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const config = {
    appId: 'com.studentmoving.app',
    appName: 'Student Moving',
    webDir: '../web/dist',
    server: {
        androidScheme: 'https',
        cleartext: true,
    },
    plugins: {
        SplashScreen: {
            launchShowDuration: 1500,
            backgroundColor: '#0f172a',
        },
    },
};
exports.default = config;
//# sourceMappingURL=capacitor.config.js.map