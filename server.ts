import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { CURATED_DRUG_DB } from './src/clinical/drugDatabase.ts';
import { createSlidingWindowRateLimiter } from './src/clinical/rateLimiter.ts';
import {
  ANTIDOTE_MANDATORY_RULES,
  ANTIDOTE_MCP_SERVER_INFO,
  handleAntidoteMcpRequest,
  MCP_TOOLS_CATALOG,
  type JsonRpcRequest,
} from './src/mcp/antidoteMcpCore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  const mcpLimiter = createSlidingWindowRateLimiter({
    windowMs: 60_000,
    maxRequests: 60,
  });

  const limitMcp = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const decision = mcpLimiter.check(`mcp:${ip}`);
    res.setHeader('X-RateLimit-Limit', String(decision.limit));
    res.setHeader('X-RateLimit-Remaining', String(decision.remaining));
    res.setHeader('X-RateLimit-Reset', String(decision.resetAfterSeconds));
    if (!decision.allowed) {
      res.setHeader('Retry-After', String(decision.resetAfterSeconds));
      res.status(429).json({
        jsonrpc: '2.0',
        id: null,
        error: {
          code: -32000,
          message: `Rate limit exceeded. Retry after ${decision.resetAfterSeconds}s.`,
        },
      });
      return;
    }
    next();
  };

  // Minimal health check (Antidote clinical AI runs 100% locally in-browser; Supabase auth plugs in client-side)
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      localOnlyMode: true,
      localEngineReady: true,
      mcpServerReady: true,
      supabaseConfigured: Boolean(
        process.env.VITE_SUPABASE_URL?.trim() && process.env.VITE_SUPABASE_ANON_KEY?.trim()
      ),
      curatedDrugCount: Object.keys(CURATED_DRUG_DB).length,
    });
  });

  // Antidote Anti-Scam & Clinical Safety MCP Server (Streamable HTTP JSON-RPC 2.0 for Claude & Codex)
  app.use('/mcp', express.json({ limit: '128kb' }));

  app.options('/mcp', (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, Mcp-Session-Id');
    res.status(204).end();
  });

  app.get('/mcp', limitMcp, (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.json({
      ...ANTIDOTE_MCP_SERVER_INFO,
      transport: ['streamable-http', 'stdio'],
      endpoint: '/mcp',
      enforcementMode: 'STRICT_ANTI_SCAM_AND_SAFETY_LOCK',
      tools: MCP_TOOLS_CATALOG.map((t) => ({ name: t.name, description: t.description })),
      mandatoryRulesCount: ANTIDOTE_MANDATORY_RULES.length,
    });
  });

  app.post('/mcp', limitMcp, async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, Mcp-Session-Id');
    try {
      const payload = req.body as JsonRpcRequest | JsonRpcRequest[];

      if (Array.isArray(payload)) {
        if (payload.length === 0 || payload.length > 10) {
          res.status(400).json({
            jsonrpc: '2.0',
            id: null,
            error: { code: -32600, message: 'Batch size must be between 1 and 10 requests.' },
          });
          return;
        }
        const responses = (
          await Promise.all(payload.map((item) => handleAntidoteMcpRequest(item)))
        ).filter((r): r is NonNullable<typeof r> => r !== null);
        if (responses.length === 0) {
          res.status(202).end();
          return;
        }
        res.json(responses);
        return;
      }

      const response = await handleAntidoteMcpRequest(payload);
      if (!response) {
        res.status(202).end();
        return;
      }
      res.json(response);
    } catch {
      res.status(400).json({
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: 'Parse error: invalid JSON-RPC payload.' },
      });
    }
  });

  // Mount Vite middleware in development, or static dist in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.send(`
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if ("document" in globalThis) {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
let lastInsertedStyle;
function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
function createHotContext() {
  const data = {};
  return {
    data,
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return pathname + "?" + queryToInject + (search ? "&" + search.slice(1) : "") + (hash || "");
}
class ErrorOverlay extends HTMLElement {}
export { ErrorOverlay, createHotContext, injectQuery, removeStyle, updateStyle };
`.trim());
    });

    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Antidote app & MCP guardrail server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
