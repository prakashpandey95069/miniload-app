import express from 'express';
import jwt from 'jsonwebtoken';
import { executeMiniLoadGraphQL, GRAPHQL_SDL } from '../graphql/schema.js';
import { parseCookies, SESSION_COOKIE_NAME } from '../middlewares/authMiddleware.js';
import { findUserById } from '../models/userModel.js';

const router = express.Router();

const resolveOptionalUser = async (req) => {
  try {
    const authHeader = req.headers.authorization;
    let token = null;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    } else {
      token = parseCookies(req.headers.cookie || '')[SESSION_COOKIE_NAME] || null;
    }
    if (!token) return null;
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const dbUser = await findUserById(decoded.id);
    if (!dbUser) return null;
    if ((Number(dbUser.token_version) || 1) !== (Number(decoded.tv) || 1)) return null;
    return { id: dbUser.id, role: dbUser.role, name: dbUser.name };
  } catch {
    return null;
  }
};

router.get('/sdl', (req, res) => {
  res.type('text/plain; charset=utf-8').send(GRAPHQL_SDL.trim());
});

router.post('/', async (req, res) => {
  const start = performance.now();
  try {
    const { query, variables, operationName } = req.body || {};
    const user = await resolveOptionalUser(req);
    const result = await executeMiniLoadGraphQL({
      query,
      variables,
      operationName,
      user,
    });
    const executionTimeMs = Number((performance.now() - start).toFixed(2));
    res.setHeader('X-GraphQL-Execution-Ms', String(executionTimeMs));

    const io = req.app.get('io');
    if (io) {
      io.of('/system').emit('system:event', {
        type: 'graphql_query',
        summary: `GraphQL ${operationName || 'query'} completed in ${executionTimeMs}ms`,
        executionTimeMs,
        hasErrors: Boolean(result.errors?.length),
        timestamp: new Date().toISOString(),
      });
    }

    return res.status(result.errors && !result.data ? 400 : 200).json({
      ...result,
      extensions: {
        executionTimeMs,
        dataLoaderBatched: true,
        maxAllowedDepth: 5,
      },
    });
  } catch (error) {
    console.error('GraphQL route error:', error);
    return res.status(500).json({
      errors: [{ message: 'Internal GraphQL execution error' }],
    });
  }
});

export default router;
