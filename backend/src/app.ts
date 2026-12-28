import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyError } from 'fastify';
import { ZodError } from 'zod';
import type { Config } from './config.js';
import { AppError } from './lib/errors.js';
import { aiRoutes } from './routes/ai.js';
import { documentRoutes } from './routes/documents.js';
import { pairRoutes } from './routes/pair.js';
import { webRoutes } from './routes/web.js';

export async function buildApp(config: Config) {
  const app = Fastify({
    trustProxy: (_, hop) => hop < config.TRUST_PROXY,
    bodyLimit: 2_000_000,
    // Addresses visitors look up are private, so the query string stays out of the logs.
    logger:
      config.NODE_ENV === 'test'
        ? false
        : { serializers: { req: (r) => ({ method: r.method, path: r.url.split('?')[0] }) } },
  });
  await app.register(helmet, { crossOriginResourcePolicy: { policy: 'cross-origin' } });
  await app.register(cors, { origin: config.ALLOWED_ORIGINS, methods: ['GET', 'POST'] });
  await app.register(rateLimit, {
    max: config.RATE_LIMIT_PER_MINUTE,
    timeWindow: '1 minute',
    errorResponseBuilder: (_, c) =>
      new AppError(
        `You have made many requests in a short time. Try again in ${c.after}.`,
        429,
        'rate_limited',
      ),
  });
  await app.register(multipart, {
    limits: { fileSize: config.MAX_FILE_MB * 1_000_000, files: 1, fields: 10 },
  });

  app.setErrorHandler((err: FastifyError | AppError | ZodError, req, reply) => {
    if (err instanceof ZodError)
      return reply.code(400).send({ code: 'bad_request', message: err.issues[0].message });
    if (err instanceof AppError)
      return reply.code(err.statusCode).send({ code: err.code, message: err.message });
    if (err.code === 'FST_REQ_FILE_TOO_LARGE')
      return reply.code(413).send({
        code: 'too_large',
        message: `That file is too large. The limit is ${config.MAX_FILE_MB} MB.`,
      });
    if (err.statusCode && err.statusCode < 500)
      return reply
        .code(err.statusCode)
        .send({ code: 'bad_request', message: 'The request could not be read.' });
    req.log.error(err);
    return reply
      .code(500)
      .send({ code: 'server_error', message: 'Something went wrong on our side. Please try again.' });
  });
  app.setNotFoundHandler((_, reply) =>
    reply.code(404).send({ code: 'not_found', message: 'There is nothing at this address.' }),
  );

  app.get('/health', { config: { rateLimit: false } }, async () => ({
    ok: true,
    ai: !!config.ANTHROPIC_API_KEY,
  }));
  await app.register(documentRoutes, { config });
  await app.register(webRoutes, { config });
  await app.register(aiRoutes, { config });
  await app.register(pairRoutes, { config });
  return app;
}
