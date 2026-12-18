#!/usr/bin/env node
/**
 * Antidote Local Stdio MCP Server for Claude Desktop & Codex CLI.
 * Runs 100% locally using Antidote's deterministic clinical & anti-scam engine.
 *
 * Usage:
 *   npx tsx mcp/antidote-mcp-server.ts
 */
import readline from 'readline';
import {
  handleAntidoteMcpRequest,
  type JsonRpcRequest,
} from '../src/mcp/antidoteMcpCore.ts';

const rl = readline.createInterface({
  input: process.stdin,
  terminal: false,
});

rl.on('line', async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;

  try {
    const parsed = JSON.parse(trimmed) as JsonRpcRequest;
    const response = await handleAntidoteMcpRequest(parsed);
    if (response) {
      process.stdout.write(`${JSON.stringify(response)}\n`);
    }
  } catch {
    process.stdout.write(
      `${JSON.stringify({
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: 'Parse error: invalid JSON-RPC payload.' },
      })}\n`
    );
  }
});
