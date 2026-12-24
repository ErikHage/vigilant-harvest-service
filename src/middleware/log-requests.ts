import { Request, Response, NextFunction } from 'express';

import { getLogger } from '../logging';
import environment from '../util/environment';

const logger = getLogger('log-requests');

/**
 * In dev, each request and what it carries, at debug. Never live, whatever LOG_LEVEL is: a body can
 * hold anything the user typed.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export default (request: Request, response: Response, next: NextFunction) => {
  if (environment.isDev()) {
    logger.debug(
      { query: request.query, params: request.params, body: request.body, },
      `Request: ${request.method} ${request.baseUrl}${request.path}`
    );
  }

  next();
};
