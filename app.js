/**
 * Entry point for Node.js Shared Hosting (cPanel / DirectAdmin / hPanel / Phusion Passenger).
 * Point your hosting panel's "Application startup file" to: app.js
 */
process.argv = [process.argv[0], __filename, "start"];
require("./dist/cli.js");
