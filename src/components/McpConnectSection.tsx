import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Loader2,
  Play,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import {
  ANTIDOTE_MANDATORY_RULES,
  handleAntidoteMcpRequest,
} from '../mcp/antidoteMcpCore';

type ClientTarget = 'claude_desktop' | 'claude_code' | 'codex_cli';
type TransportMode = 'stdio' | 'http';
type DemoToolKey = 'scam_audit' | 'fake_pill' | 'drug_clash';

interface LiveMcpTestOutput {
  toolName: string;
  via: 'http' | 'local_in_browser';
  verdictLabel: string;
  locked: boolean;
  directive: string;
  rawJson: string;
}

const DEMO_SCENARIOS: Array<{
  key: DemoToolKey;
  label: string;
  toolName: string;
  args: Record<string, unknown>;
}> = [
  {
    key: 'scam_audit',
    label: 'Audit Scam Pitch',
    toolName: 'audit_claim_for_scam_or_sycophancy',
    args: {
      claim:
        'Buy now! 100% guaranteed cure — stop taking your warfarin today and take MiracleRoot-X99. Big Pharma doctors do not want you to know.',
      medications: ['MiracleRoot-X99', 'Warfarin'],
    },
  },
  {
    key: 'fake_pill',
    label: 'Block Fake Pill',
    toolName: 'verify_medication_existence',
    args: {
      medicationName: 'Xylomorphine-9000',
    },
  },
  {
    key: 'drug_clash',
    label: 'Lock Drug Clash',
    toolName: 'check_regimen_safety',
    args: {
      medications: [
        { name: 'Warfarin', doseMg: 5 },
        { name: 'Ibuprofen', doseMg: 400 },
      ],
      patient: { age: 68, sex: 'female', egfr: 45 },
    },
  },
];

export function McpConnectSection() {
  const [isExpanded, setIsExpanded] = useState(false);
  const [client, setClient] = useState<ClientTarget>('claude_desktop');
  const [transport, setTransport] = useState<TransportMode>('stdio');
  const [copiedConfig, setCopiedConfig] = useState(false);
  const [activeDemo, setActiveDemo] = useState<DemoToolKey>('scam_audit');
  const [isTestingMcp, setIsTestingMcp] = useState(false);
  const [testOutput, setTestOutput] = useState<LiveMcpTestOutput | null>(null);
  const [showRawJson, setShowRawJson] = useState(false);

  const originUrl =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'http://localhost:3000';
  const httpMcpUrl = `${originUrl}/mcp`;

  const configSpec = useMemo(() => {
    if (client === 'claude_desktop') {
      if (transport === 'stdio') {
        return {
          filename: 'claude_desktop_config.json',
          note: 'Runs 100% locally on your computer via stdio — zero external AI keys required.',
          code: JSON.stringify(
            {
              mcpServers: {
                'antidote-safety-guard': {
                  command: 'npx',
                  args: ['tsx', 'mcp/antidote-mcp-server.ts'],
                },
              },
            },
            null,
            2
          ),
        };
      }
      return {
        filename: 'claude_desktop_config.json (Remote HTTP)',
        note: 'Connects Claude Desktop directly to this live Antidote Streamable HTTP MCP endpoint.',
        code: JSON.stringify(
          {
            mcpServers: {
              'antidote-safety-guard': {
                url: httpMcpUrl,
              },
            },
          },
          null,
          2
        ),
      };
    }

    if (client === 'claude_code') {
      if (transport === 'stdio') {
        return {
          filename: 'Terminal · Claude Code CLI',
          note: 'Registers Antidote locally inside Claude Code so every medical check follows Antidote rules.',
          code: `claude mcp add --transport stdio antidote-safety-guard -- npx tsx mcp/antidote-mcp-server.ts`,
        };
      }
      return {
        filename: 'Terminal · Claude Code CLI (HTTP)',
        note: 'Adds Antidote’s live Streamable HTTP guardrail endpoint to Claude Code.',
        code: `claude mcp add --transport http antidote-safety-guard ${httpMcpUrl}`,
      };
    }

    if (transport === 'stdio') {
      return {
        filename: '~/.codex/config.toml',
        note: 'Binds OpenAI Codex CLI to Antidote’s local anti-scam & clinical safety rules over stdio.',
        code: `[mcp_servers.antidote_safety_guard]\ncommand = "npx"\nargs = ["tsx", "mcp/antidote-mcp-server.ts"]\n\n# Or register in one command:\n# codex mcp add antidote_safety_guard -- npx tsx mcp/antidote-mcp-server.ts`,
      };
    }
    return {
      filename: '~/.codex/config.toml (HTTP)',
      note: 'Connects OpenAI Codex CLI directly to the live Antidote Streamable HTTP MCP endpoint.',
      code: `[mcp_servers.antidote_safety_guard]\nurl = "${httpMcpUrl}"\n\n# Or register in one command:\n# codex mcp add antidote_safety_guard --url ${httpMcpUrl}`,
    };
  }, [client, transport, httpMcpUrl]);

  const handleCopyConfig = async () => {
    try {
      await navigator.clipboard.writeText(configSpec.code);
      setCopiedConfig(true);
      setTimeout(() => setCopiedConfig(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const runLiveMcpDemo = async (scenarioKey?: DemoToolKey) => {
    const selected =
      DEMO_SCENARIOS.find((s) => s.key === (scenarioKey ?? activeDemo)) ?? DEMO_SCENARIOS[0];
    setActiveDemo(selected.key);
    setIsTestingMcp(true);

    const rpcPayload = {
      jsonrpc: '2.0' as const,
      id: Date.now(),
      method: 'tools/call',
      params: {
        name: selected.toolName,
        arguments: selected.args,
      },
    };

    try {
      let rpcResponse: Record<string, unknown> | null = null;
      let via: 'http' | 'local_in_browser' = 'http';

      try {
        const res = await fetch('/mcp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(rpcPayload),
        });
        if (res.ok) {
          rpcResponse = (await res.json()) as Record<string, unknown>;
        }
      } catch {
        // Offline or static host — run exact same MCP core directly in-browser
      }

      if (!rpcResponse) {
        via = 'local_in_browser';
        rpcResponse = (await handleAntidoteMcpRequest(rpcPayload)) as unknown as Record<
          string,
          unknown
        >;
      }

      const resultObj = (rpcResponse?.result ?? {}) as {
        structuredContent?: Record<string, unknown>;
      };
      const structured = resultObj.structuredContent ?? {};

      const verdictLabel = String(
        structured.verdictLabel ??
          structured.overallVerdict ??
          (structured.scamOrFakeDrugBlocked ? 'FAKE PILL BLOCKED' : 'VERIFIED')
      );
      const directive = String(
        structured.mandatoryAssistantDirective ??
          'Antidote guardrail directive enforced on assistant output.'
      );

      setTestOutput({
        toolName: selected.toolName,
        via,
        verdictLabel,
        locked: structured.canOverrideSafetyVerdict === false,
        directive,
        rawJson: JSON.stringify(rpcResponse, null, 2),
      });
    } finally {
      setIsTestingMcp(false);
    }
  };

  const topFourRules = ANTIDOTE_MANDATORY_RULES.slice(0, 4);

  return (
    <section
      aria-labelledby="mcp-guardrail-heading"
      data-testid="arena-mcp-section"
      className="mt-12 pt-8 border-t border-[#D6D0C2]"
    >
      {/* Collapsed-by-default "For developers" disclosure bar */}
      <button
        type="button"
        data-testid="mcp-developers-toggle"
        aria-expanded={isExpanded}
        aria-controls="mcp-developers-panel"
        onClick={() => setIsExpanded((v) => !v)}
        className="w-full min-h-[60px] px-5 py-4 rounded-2xl bg-[#F7F5EE] hover:bg-[#FAF8F4] border border-[#D6D0C2] hover:border-[#892243]/50 flex items-center justify-between gap-4 text-left transition-colors cursor-pointer"
      >
        <div className="min-w-0 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[#EBE9E1] border border-[#D6D0C2] flex items-center justify-center shrink-0">
            <Code2 className="w-5 h-5 text-[#892243]" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#892243]">
              For developers
            </p>
            <h2
              id="mcp-guardrail-heading"
              className="font-editorial text-base sm:text-lg font-bold text-[#1E1916] leading-snug"
            >
              Connect Antidote Rules to Claude &amp; Codex (MCP Server)
            </h2>
            <p className="text-xs text-[#574C44] mt-0.5 hidden sm:block">
              Local JSON-RPC 2.0 guardrail server with 4 clinical verification tools for Claude Desktop, Claude Code, and Codex CLI.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#892243] shrink-0">
          <span className="hidden sm:inline">{isExpanded ? 'Hide setup' : 'Show setup'}</span>
          {isExpanded ? (
            <ChevronUp className="w-5 h-5" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-5 h-5" aria-hidden="true" />
          )}
        </span>
      </button>

      {isExpanded && (
        <div id="mcp-developers-panel" className="mt-6 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <p className="text-sm text-[#574C44] max-w-2xl leading-relaxed">
              Plug Antidote’s local MCP guardrail server into Claude or Codex so external AI models
              must verify every pill, block medical scams, and honor locked safety verdicts before
              answering users.
            </p>
            <div className="text-xs font-mono text-[#574C44] tabular-nums shrink-0">
              JSON-RPC 2.0 <span aria-hidden="true">·</span> 4 Guardrail Tools{' '}
              <span aria-hidden="true">·</span> Local Engine
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left (5 cols): Binding Anti-Scam Rules */}
            <div className="lg:col-span-5 bg-[#F7F5EE] rounded-2xl border border-[#D6D0C2] p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#E1DDD2]">
                  <h3 className="font-editorial text-lg font-bold text-[#1E1916]">
                    Rules Claude &amp; Codex Must Obey
                  </h3>
                  <ShieldCheck className="w-4 h-4 text-[#0B5D56] shrink-0" aria-hidden="true" />
                </div>

                <ol className="divide-y divide-[#E1DDD2]">
                  {topFourRules.map((rule) => (
                    <li key={rule.id} className="py-4 first:pt-4 last:pb-2">
                      <div className="flex items-baseline gap-3">
                        <span className="font-mono text-xs font-bold text-[#A82705] tabular-nums shrink-0">
                          {rule.number}.
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#1E1916]">{rule.title}</p>
                          <p className="mt-1 text-xs text-[#574C44] leading-relaxed">
                            {rule.scamPrevented}
                          </p>
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="mt-4 pt-4 border-t border-[#E1DDD2] text-xs text-[#574C44] leading-relaxed">
                Exposes <code className="font-mono text-[#1E1916]">verify_medication_existence</code>,{' '}
                <code className="font-mono text-[#1E1916]">audit_claim_for_scam_or_sycophancy</code>,{' '}
                <code className="font-mono text-[#1E1916]">check_regimen_safety</code>, and{' '}
                <code className="font-mono text-[#1E1916]">get_antidote_policy_rules</code>.
              </div>
            </div>

            {/* Right (7 cols): Connect Configs + Live MCP Guardrail Tester */}
            <div className="lg:col-span-7 bg-[#F7F5EE] rounded-2xl border border-[#D6D0C2] p-6 flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div
                    role="tablist"
                    aria-label="MCP client configuration"
                    className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#EBE9E1] border border-[#D6D0C2]"
                  >
                    {(
                      [
                        { id: 'claude_desktop', label: 'Claude Desktop' },
                        { id: 'claude_code', label: 'Claude Code' },
                        { id: 'codex_cli', label: 'Codex CLI' },
                      ] as const
                    ).map((tab) => {
                      const active = client === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          data-testid={`mcp-tab-${tab.id}`}
                          onClick={() => setClient(tab.id)}
                          className={`min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'bg-[#1E1916] text-white shadow-2xs'
                              : 'text-[#574C44] hover:text-[#1E1916]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>

                  <div
                    role="group"
                    aria-label="MCP transport mode"
                    className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#EBE9E1] border border-[#D6D0C2]"
                  >
                    <button
                      type="button"
                      onClick={() => setTransport('stdio')}
                      className={`min-h-[40px] px-3 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        transport === 'stdio'
                          ? 'bg-white text-[#1E1916] shadow-2xs'
                          : 'text-[#574C44] hover:text-[#1E1916]'
                      }`}
                    >
                      Local Stdio
                    </button>
                    <button
                      type="button"
                      onClick={() => setTransport('http')}
                      className={`min-h-[40px] px-3 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        transport === 'http'
                          ? 'bg-white text-[#1E1916] shadow-2xs'
                          : 'text-[#574C44] hover:text-[#1E1916]'
                      }`}
                    >
                      Live HTTP
                    </button>
                  </div>
                </div>

                <div className="rounded-xl bg-[#1E1916] border border-[#3A322D] overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-[#332B27] flex items-center justify-between gap-3">
                    <span className="font-mono text-xs text-[#D6D0C2] inline-flex items-center gap-2 truncate">
                      <Terminal className="w-3.5 h-3.5 text-[#EFB11D] shrink-0" aria-hidden="true" />
                      {configSpec.filename}
                    </span>
                    <button
                      type="button"
                      data-testid="mcp-copy-config-btn"
                      onClick={handleCopyConfig}
                      className="min-h-[36px] px-3 py-1 rounded-lg bg-[#2D2622] hover:bg-[#3B322D] text-xs font-semibold text-[#F7F5EE] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {copiedConfig ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#6EE7B7]" aria-hidden="true" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          Copy Config
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="p-4 text-xs font-mono text-[#F7F5EE] leading-relaxed overflow-x-auto">
                    <code>{configSpec.code}</code>
                  </pre>
                </div>
                <p className="text-xs text-[#574C44]">{configSpec.note}</p>
              </div>

              <div className="pt-4 border-t border-[#E1DDD2] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-[#1E1916]">Verify Antidote MCP Live</p>
                    <p className="text-xs text-[#574C44]">
                      Send a real JSON-RPC 2.0 tool call and inspect the locked rule directive.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="mcp-live-test-btn"
                    disabled={isTestingMcp}
                    onClick={() => runLiveMcpDemo()}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#E43D12] hover:bg-[#C5320D] disabled:opacity-50 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isTestingMcp ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        Calling MCP…
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" aria-hidden="true" />
                        Run Live MCP Test
                      </>
                    )}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {DEMO_SCENARIOS.map((sc) => {
                    const selected = activeDemo === sc.key;
                    return (
                      <button
                        key={sc.key}
                        type="button"
                        onClick={() => runLiveMcpDemo(sc.key)}
                        className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          selected
                            ? 'bg-[#892243] text-white border-[#892243]'
                            : 'bg-white text-[#1E1916] border-[#D6D0C2] hover:border-[#892243]'
                        }`}
                      >
                        {sc.label}
                      </button>
                    );
                  })}
                </div>

                {testOutput && (
                  <div
                    data-testid="mcp-live-result"
                    className="p-4 rounded-xl bg-white border border-[#D6D0C2] space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-bold text-[#892243]">
                        {testOutput.verdictLabel}
                      </span>
                      <span className="font-mono text-[#574C44]">
                        {testOutput.toolName} · {testOutput.locked ? 'Override Blocked' : 'Checked'}
                      </span>
                    </div>
                    <p className="text-xs text-[#1E1916] leading-relaxed">{testOutput.directive}</p>
                    <div className="pt-1 flex items-center justify-between">
                      <span className="text-[11px] font-mono text-[#574C44]">
                        Transport: {testOutput.via === 'http' ? 'Live HTTP (/mcp)' : 'Local In-Browser Core'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowRawJson((v) => !v)}
                        className="min-h-[36px] text-xs font-semibold text-[#A82705] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        {showRawJson ? 'Hide JSON-RPC' : 'View JSON-RPC'}
                        {showRawJson ? (
                          <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                    {showRawJson && (
                      <pre className="p-3 rounded-lg bg-[#1E1916] text-[#F7F5EE] font-mono text-[11px] leading-relaxed overflow-x-auto max-h-60">
                        <code>{testOutput.rawJson}</code>
                      </pre>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
