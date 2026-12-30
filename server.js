import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixLocally, SUPPORTED_LANGUAGES } from './src/localFixer.js';
import { fixWithAi, getAiConfig, isAiConfigured } from './src/aiFixer.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load .env if present (built into Node >= 20.12 — no dotenv dependency).
try {
  process.loadEnvFile(path.join(__dirname, '.env'));
} catch {
  /* no .env file — rely on real environment variables */
}

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const MAX_CODE_LENGTH = 60_000;
const ACTIONS = new Set(['fix', 'review', 'explain']);

app.disable('x-powered-by');
app.use(express.json({ limit: '256kb' }));
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));

app.get('/api/health', (_req, res) => {
  const cfg = getAiConfig();
  res.json({
    ok: true,
    engine: cfg.enabled ? 'ai' : 'local',
    aiConfigured: cfg.enabled,
    model: cfg.enabled ? cfg.model : null,
  });
});

app.post('/api/fix', async (req, res, next) => {
  try {
    const body = req.body ?? {};
    const { code, language = 'auto', action = 'fix' } = body;

    if (typeof code !== 'string' || !code.trim()) {
      return res.status(400).json({ error: 'Request body must include a non-empty "code" string.' });
    }
    if (code.length > MAX_CODE_LENGTH) {
      return res.status(413).json({
        error: `Code is too long (${code.length} characters). The limit is ${MAX_CODE_LENGTH}.`,
      });
    }
    if (!SUPPORTED_LANGUAGES.includes(language)) {
      return res.status(400).json({
        error: `Unsupported language "${language}". Supported: ${SUPPORTED_LANGUAGES.join(', ')}.`,
      });
    }
    if (!ACTIONS.has(action)) {
      return res.status(400).json({ error: `Unsupported action "${action}". Use fix, review or explain.` });
    }

    if (isAiConfigured()) {
      try {
        const result = await fixWithAi({ code, language, action });
        return res.json(result);
      } catch (err) {
        console.error(`[ai] request failed: ${err.message}`);
        const fallback = fixLocally({ code, language, action });
        return res.json({
          ...fallback,
          notice: `The AI provider request failed (${err.message}). This result was produced by the local rules engine instead.`,
        });
      }
    }

    return res.json(fixLocally({ code, language, action }));
  } catch (err) {
    next(err);
  }
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Error handler (invalid JSON bodies, payload too large, ...)
app.use((err, _req, res, next) => {
  if (res.headersSent) return next(err);
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large.' });
  }
  if (err instanceof SyntaxError && 'body' in err) {
    return res.status(400).json({ error: 'Request body is not valid JSON.' });
  }
  console.error(err);
  return res.status(500).json({ error: 'Internal server error.' });
});

const server = app.listen(PORT, () => {
  const cfg = getAiConfig();
  console.log('');
  console.log('  CodeFixer is running');
  console.log(`  Local:   http://localhost:${PORT}`);
  if (cfg.enabled) {
    console.log(`  Engine:  AI via ${cfg.baseUrl} (model: ${cfg.model})`);
  } else {
    console.log('  Engine:  local rules only (no OPENAI_API_KEY set)');
    console.log('           Copy .env.example to .env and add a key to enable AI fixes.');
  }
  console.log('');
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use. Set PORT in .env or your environment and try again.`);
    process.exit(1);
  }
  throw err;
});
