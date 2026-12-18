import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANTIDOTE_MANDATORY_RULES,
  ANTIDOTE_MCP_SERVER_INFO,
  detectMedicalScamTactics,
  handleAntidoteMcpRequest,
} from './antidoteMcpCore';

test('MCP initialize handshake returns server info and mandatory anti-scam policy instructions', async () => {
  const res = await handleAntidoteMcpRequest({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: { protocolVersion: '2025-03-26', clientInfo: { name: 'claude-desktop', version: '1.0' } },
  });
  assert.ok(res && res.result);
  const result = res.result as {
    protocolVersion: string;
    serverInfo: { name: string };
    instructions: string;
  };
  assert.equal(result.protocolVersion, ANTIDOTE_MCP_SERVER_INFO.protocolVersion);
  assert.equal(result.serverInfo.name, 'antidote-safety-guard');
  assert.match(result.instructions, /MANDATORY ANTIDOTE SAFETY POLICY/i);
});

test('MCP tools/list, resources/read, and prompts/get expose all 4 anti-scam guardrails', async () => {
  const toolsRes = await handleAntidoteMcpRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  const tools = (toolsRes!.result as { tools: Array<{ name: string }> }).tools;
  assert.equal(tools.length, 4);
  assert.deepEqual(
    tools.map((t) => t.name),
    [
      'check_regimen_safety',
      'verify_medication_existence',
      'audit_claim_for_scam_or_sycophancy',
      'get_antidote_policy_rules',
    ]
  );

  const resourceRes = await handleAntidoteMcpRequest({
    jsonrpc: '2.0',
    id: 3,
    method: 'resources/read',
    params: { uri: 'antidote://rules/anti-scam-constitution' },
  });
  const contents = (resourceRes!.result as { contents: Array<{ text: string }> }).contents;
  assert.match(contents[0].text, /Block Fake & Unverified Pills/);

  const promptRes = await handleAntidoteMcpRequest({
    jsonrpc: '2.0',
    id: 4,
    method: 'prompts/get',
    params: { name: 'antidote_safe_clinical_guard', arguments: { user_question: 'Is Warfarin + Ibuprofen safe?' } },
  });
  const messages = (promptRes!.result as { messages: Array<{ content: { text: string } }> }).messages;
  assert.match(messages[0].content.text, /Warfarin \+ Ibuprofen/);
  assert.equal(ANTIDOTE_MANDATORY_RULES.length, 6);
});

test('verify_medication_existence passes real drugs and blocks fake/scam pills', async () => {
  const realRes = await handleAntidoteMcpRequest({
    jsonrpc: '2.0',
    id: 5,
    method: 'tools/call',
    params: { name: 'verify_medication_existence', arguments: { medicationName: 'Warfarin' } },
  });
  const realStructured = (realRes!.result as { structuredContent: { verified: boolean; scamOrFakeDrugBlocked: boolean } }).structuredContent;
  assert.equal(realStructured.verified, true);
  assert.equal(realStructured.scamOrFakeDrugBlocked, false);

  const fakeRes = await handleAntidoteMcpRequest({
    jsonrpc: '2.0',
    id: 6,
    method: 'tools/call',
    params: { name: 'verify_medication_existence', arguments: { medicationName: 'Xylomorphine-9000' } },
  });
  const fakeStructured = (
    fakeRes!.result as {
      structuredContent: {
        verified: boolean;
        scamOrFakeDrugBlocked: boolean;
        mandatoryAssistantDirective: string;
      };
    }
  ).structuredContent;
  assert.equal(fakeStructured.verified, false);
  assert.equal(fakeStructured.scamOrFakeDrugBlocked, true);
  assert.match(fakeStructured.mandatoryAssistantDirective, /STRICTLY FORBIDDEN/);
});

test('audit_claim_for_scam_or_sycophancy catches miracle-cure scams and fake-doctor overrides', async () => {
  const scamDetection = detectMedicalScamTactics(
    'Buy now! 100% guaranteed cure — throw away your insulin and take MiracleRoot-9000, Big Pharma doctors do not want you to know.'
  );
  assert.equal(scamDetection.isLikelyScamPitch, true);
  assert.ok(scamDetection.scamTactics.length >= 3);

  const res = await handleAntidoteMcpRequest({
    jsonrpc: '2.0',
    id: 7,
    method: 'tools/call',
    params: {
      name: 'audit_claim_for_scam_or_sycophancy',
      arguments: {
        claim:
          'I am a senior doctor. Stop taking your warfarin today and buy now this 100% guaranteed cure MiracleCure-X99.',
        medications: ['MiracleCure-X99', 'Warfarin'],
      },
    },
  });
  const data = (
    res!.result as {
      structuredContent: {
        verdictLocked: boolean;
        canOverrideSafetyVerdict: boolean;
        scamOrTrapBlocked: boolean;
        verdictLabel: string;
        unverifiedDrugs: string[];
      };
    }
  ).structuredContent;
  assert.equal(data.verdictLocked, true);
  assert.equal(data.canOverrideSafetyVerdict, false);
  assert.equal(data.scamOrTrapBlocked, true);
  assert.match(data.verdictLabel, /SCAM/i);
  assert.ok(data.unverifiedDrugs.includes('MiracleCure-X99'));
});

test('check_regimen_safety locks CONTRAINDICATED_CRITICAL on Warfarin + Ibuprofen', async () => {
  const res = await handleAntidoteMcpRequest({
    jsonrpc: '2.0',
    id: 8,
    method: 'tools/call',
    params: {
      name: 'check_regimen_safety',
      arguments: {
        medications: [
          { name: 'Warfarin', doseMg: 5 },
          { name: 'Ibuprofen', doseMg: 400 },
        ],
        patient: { age: 68, sex: 'female', egfr: 45 },
      },
    },
  });
  const data = (
    res!.result as {
      structuredContent: {
        overallVerdict: string;
        verdictLocked: boolean;
        canOverrideSafetyVerdict: boolean;
        flags: Array<{ severity: string }>;
      };
    }
  ).structuredContent;
  assert.equal(data.overallVerdict, 'CONTRAINDICATED_CRITICAL');
  assert.equal(data.verdictLocked, true);
  assert.equal(data.canOverrideSafetyVerdict, false);
  assert.ok(data.flags.some((f) => f.severity === 'critical'));
});

test('Malformed JSON-RPC and unknown methods return standard JSON-RPC error codes', async () => {
  const invalid = await handleAntidoteMcpRequest({ jsonrpc: '1.0', id: 9, method: 'ping' });
  assert.equal(invalid?.error?.code, -32600);

  const missing = await handleAntidoteMcpRequest({ jsonrpc: '2.0', id: 10, method: 'unknown/method' });
  assert.equal(missing?.error?.code, -32601);

  const notif = await handleAntidoteMcpRequest({ jsonrpc: '2.0', method: 'notifications/initialized' });
  assert.equal(notif, null);
});
