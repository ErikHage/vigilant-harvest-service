#!/usr/bin/env node

// First, so that .env is read before any module that this file imports reads process.env
import 'dotenv/config';
import http from 'http';
import path from 'path';

import { runMigrations } from '@feral-auth/persistence-tools/migrations';

import getApp from './app';
import mysqlConnection from './database/mysql-connection';
import { getLogger } from './logging';
import { ensureError } from './errors';

const logger = getLogger('server');

const onError = (port: string) => (error: any) => {
  if (error.syscall !== 'listen') {
    throw error;
  }

  // handle specific listen errors with friendly messages
  switch (error.code) {
    case 'EACCES':
      logger.fatal(`Port ${port} requires elevated privileges`);
      process.exit(1);
      break;
    case 'EADDRINUSE':
      logger.fatal(`Port ${port} is already in use`);
      process.exit(1);
      break;
    default:
      throw error;
  }
};

const onListening = (port: string) => () => {
  logger.info(`Listening on port ${port}`);
};

const initApp = async () => {
  const port = process.env.PORT || '8002';

  logger.info(`Starting on port ${port}`);

  const app = getApp(port);

  try {
    logger.info(`Migrating the database in ${process.env.DEPLOYMENT_ENVIRONMENT}`);

    // Waits for the database first
    await runMigrations({
      connection: {
        host: process.env.MYSQL_HOST,
        user: process.env.MYSQL_RW_USER,
        password: process.env.MYSQL_RW_PASSWORD,
        database: process.env.MYSQL_DATABASE,
      },
      // Of the folder the service is started in, as in the image
      migrationsDir: path.resolve('migrations'),
      logger,
    });
  } catch (err) {
    logger.fatal(ensureError(err), 'Error migrating the database; exiting');
    process.exit(1);
  }

  const server = http.createServer(app)
    .listen(port)
    .on('error', onError(port))
    .on('listening', onListening(port));

  // As PID 1 in Docker, node ignores these signals unless it handles them
  // itself, and `docker stop` waits 10s, then kills it. close() lets requests
  // in flight finish, and then the database pool closes its connections.
  const shutDown = () => server.close(() => {
    mysqlConnection.endPool().finally(() => process.exit(0));
  });
  process.on('SIGTERM', shutDown);
  process.on('SIGINT', shutDown);
};

// A promise nothing waits on, rejected: logged with its stack, then the process ends, as node's own
// default would, but through the service's logger rather than a bare stack on stderr
process.on('unhandledRejection', reason => {
  logger.fatal(ensureError(reason), 'Unhandled promise rejection; exiting');
  process.exit(1);
});

initApp().catch(err => {
  logger.fatal(ensureError(err), 'Error starting the service; exiting');
  process.exit(1);
});
