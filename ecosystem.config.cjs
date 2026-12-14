module.exports = {
  apps: [
    {
      name: "tg-online-notifier",
      script: "./dist/cli.js",
      args: "start",
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: "150M",
      env: {
        NODE_ENV: "production",
      },
    },
  ],
};
