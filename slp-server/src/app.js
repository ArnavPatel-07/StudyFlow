const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const mongoose = require('mongoose');
require('dotenv').config();

const { isOriginAllowed } = require('./config/cors');
const { isConfigured: aiConfigured, model: aiModel } = require('./config/ai');
const limits = require('./middleware/rateLimit');

const app = express();
app.set('trust proxy', 1); // behind Render/Vercel proxies: use the real client IP for rate limits

app.use(helmet());
app.use(compression());
app.use(cors({
  origin: (origin, cb) => cb(null, isOriginAllowed(origin)),
  credentials: true,
  exposedHeaders: ['X-Total-Count'],
}));
app.use(express.json({ limit: '1mb' }));

app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date(),
    version: '2.0.0',
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    ai: aiConfigured() ? { provider: 'huggingface', model: aiModel() } : { provider: 'fallback (set HF_TOKEN)' },
  });
});

app.use('/api/v1', limits.api);
app.use('/api/v1/auth', limits.auth, require('./modules/auth/routes'));
app.use('/api/v1/notes', require('./modules/notes/routes'));
app.use('/api/v1/tasks', require('./modules/tasks/routes'));
app.use('/api/v1/analytics', require('./modules/analytics/routes'));
app.use('/api/v1/ai', require('./modules/ai/routes'));
app.use('/api/v1/revision', require('./modules/revision/routes'));
app.use('/api/v1/activity', require('./modules/activity/routes'));
app.use('/api/v1/groups', require('./modules/groups/routes'));
app.use('/api/v1/notifications', require('./modules/notifications/routes'));
app.use('/api/v1/admin', require('./modules/admin/routes'));

app.use((req, res) => {
  res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: `Route ${req.method} ${req.path} not found` } });
});

// Central error handler: every thrown HttpError / validation / cast error ends up here
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  let status = err.status || err.statusCode || 500;
  let message = err.message || 'Internal server error';
  let code = err.code && typeof err.code === 'string' ? err.code : 'SERVER_ERROR';

  if (err.name === 'CastError') { status = 400; message = 'Invalid id'; code = 'BAD_ID'; }
  else if (err.name === 'ValidationError') { status = 400; message = Object.values(err.errors).map((e) => e.message).join(', '); code = 'VALIDATION'; }
  else if (err.code === 11000) { status = 409; message = 'That value already exists'; code = 'DUPLICATE'; }
  else if (err.type === 'entity.parse.failed') { status = 400; message = 'Invalid JSON body'; code = 'BAD_JSON'; }
  else if (err.type === 'entity.too.large') { status = 413; message = 'Request body too large'; code = 'TOO_LARGE'; }

  if (status >= 500) console.error('[error]', req.method, req.originalUrl, err);
  res.status(status).json({ success: false, error: { code, message: status >= 500 && process.env.NODE_ENV === 'production' ? 'Internal server error' : message } });
});

module.exports = app;
