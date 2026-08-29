
module.exports = {
  apps: [
    {
      name:          'spa-api',
      script:        './server.js',
      instances:     'max',          // Cluster mode — one per CPU
      exec_mode:     'cluster',
      max_memory_restart: '512M',
      env: {
        NODE_ENV: 'development',
        PORT:     3000,
      },
      env_production: {
        NODE_ENV: 'production',
        PORT:     3000,
      },
      error_file:   './logs/spa-api-error.log',
      out_file:     './logs/spa-api-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      restart_delay:  3000,
      max_restarts:   10,
      watch:          false,
    },

    {
      name:     'store-proxy',
      script:   './store-proxy.js',
      instances: 1,             // Single instance — not clustered (single port)
      exec_mode: 'fork',
      max_memory_restart: '256M',
      env: {
        NODE_ENV: 'development',
      },
      env_production: {
        NODE_ENV: 'production',
      },
      error_file:      './logs/store-proxy-error.log',
      out_file:        './logs/store-proxy-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      restart_delay:   3000,
      max_restarts:    10,
      watch:           false,
    },

    {
      name:     'store-sync-worker',
      script:   './workers/storeSyncWorker.js',
      instances: 1,
      exec_mode: 'fork',
      max_memory_restart: '256M',
      env: {
        NODE_ENV: 'development',
      },
      env_production: {
        NODE_ENV: 'production',
      },
      error_file:      './logs/worker-error.log',
      out_file:        './logs/worker-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      restart_delay:   5000,
      max_restarts:    10,
      watch:           false,
    },

    {
      name:     'notification-worker',
      script:   './workers/notificationWorker.js',
      instances: 2,
      exec_mode: 'cluster',
      max_memory_restart: '256M',
      env: { NODE_ENV: 'development' },
      env_production: { NODE_ENV: 'production' },
      error_file:      './logs/notification-worker-error.log',
      out_file:        './logs/notification-worker-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      restart_delay:   5000,
      max_restarts:    10,
      watch:           false,
    },

    {
      name:     'reminder-worker',
      script:   './workers/reminderWorker.js',
      instances: 1,
      exec_mode: 'fork',
      max_memory_restart: '128M',
      env: { NODE_ENV: 'development' },
      env_production: { NODE_ENV: 'production' },
      error_file:      './logs/reminder-worker-error.log',
      out_file:        './logs/reminder-worker-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      restart_delay:   5000,
      max_restarts:    10,
      watch:           false,
    },
  ],
};
