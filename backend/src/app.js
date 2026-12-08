'use strict';
const path = require('path');
const express = require('express');
const createContainer = require('./container');
const buildControllers = require('./controllers');
const buildRoutes = require('./routes');
const uploads = require('./middleware/uploads');
const errorHandler = require('./middleware/errorHandler');
const { NotFoundError } = require('./errors');

function createApp(cfg, overrides = {}) {
  const container = createContainer(cfg, overrides);
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.use('/api', buildRoutes(container, buildControllers(container), uploads(cfg.uploadDir)));
  app.use('/api', (req, res, next) => next(new NotFoundError('That API route does not exist.')));

  // Vehicle photos are public; CNIC photos are never served from a public folder.
  app.use('/uploads/vehicles', express.static(path.join(cfg.uploadDir, 'vehicles')));
  app.use(express.static(cfg.frontendDir));

  app.use(errorHandler);
  return { app, container };
}
module.exports = createApp;
