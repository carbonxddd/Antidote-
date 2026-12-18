import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { buildDoctorReportPlainText, buildProfileBackupPayload, parseAndValidateProfileBackup } from './profileBackup';
import type { PatientProfile, RegimenMedication } from '../clinical/types';
import { stepSpring, stepSpinMomentum, computePointerRepulsion, stepTabletSequence, enforceTabletExclusion, computeRevolvingOrbitPoint, type TabletSequenceState } from './heroTabletPhysics';
import { DEFAULT_PATIENT_PROFILE } from '../clinical/presets';
import { buildSupabaseMetadataPayload, extractVaultFromSupabaseUser, validateAuthCredentials } from '../lib/supabaseClient';

describe("profile backup", () => {
  const SAMPLE_PROFILE: PatientProfile = {
    name: 'Elena Martinez',
    age: 67,
    sex: 'female',
    weightKg: 64,
    pregnancyStatus: 'none',
    egfr: 48,
    liverStatus: 'mild',
    conditions: ['Atrial Fibrillation', 'Chronic Kidney Disease'],
    allergies: ['Penicillin'],
    standingMeds: [{ id: 'm1', name: 'Warfarin', doseMg: 5, scheduleHours: [20] }],
    language: 'Spanish',
    lowLiteracyMode: true,
  };

  const SAMPLE_MEDS: RegimenMedication[] = [
    { id: 'm1', name: 'Warfarin', doseMg: 5, scheduleHours: [20] },
    { id: 'm2', name: 'Ibuprofen', doseMg: 400, scheduleHours: [8, 14] },
  ];

  test('round-trips a valid Antidote profile backup cleanly', () => {
    const payload = buildProfileBackupPayload(SAMPLE_PROFILE, SAMPLE_MEDS);
    assert.equal(payload.app, 'Antidote');
    assert.equal(payload.version, 1);

    const parsed = parseAndValidateProfileBackup(JSON.stringify(payload));
    assert.equal(parsed.ok, true);
    if (parsed.ok) {
      assert.equal(parsed.data.patientProfile.name, 'Elena Martinez');
      assert.equal(parsed.data.patientProfile.egfr, 48);
      assert.equal(parsed.data.patientProfile.language, 'Spanish');
      assert.equal(parsed.data.activeMeds.length, 2);
      assert.equal(parsed.data.activeMeds[1].doseMg, 400);
    }
  });

  test('clamps out-of-range numeric fields and enforces male pregnancyStatus=none', () => {
    const dirty = {
      app: 'Antidote',
      version: 1,
      patientProfile: {
        name: '  Sam\nTest  ',
        age: 999,
        sex: 'male',
        weightKg: 3,
        pregnancyStatus: 'trimester_2',
        egfr: -20,
        liverStatus: 'invalid_val',
        conditions: ['Asthma', 'asthma', ''],
        allergies: ['Sulfa'],
        standingMeds: [{ name: 'Metformin', doseMg: -5, scheduleHours: [8, 99, -1] }],
        language: 'Klingon',
        lowLiteracyMode: false,
      },
      activeMeds: [{ name: 'Aspirin', doseMg: 81, scheduleHours: [8] }],
    };

    const parsed = parseAndValidateProfileBackup(JSON.stringify(dirty));
    assert.equal(parsed.ok, true);
    if (parsed.ok) {
      assert.equal(parsed.data.patientProfile.name, 'Sam Test');
      assert.equal(parsed.data.patientProfile.age, 120);
      assert.equal(parsed.data.patientProfile.weightKg, 10);
      assert.equal(parsed.data.patientProfile.pregnancyStatus, 'none');
      assert.equal(parsed.data.patientProfile.egfr, 5);
      assert.equal(parsed.data.patientProfile.liverStatus, 'normal');
      assert.equal(parsed.data.patientProfile.language, 'English');
      assert.deepEqual(parsed.data.patientProfile.conditions, ['Asthma']);
      assert.equal(parsed.data.patientProfile.standingMeds[0].doseMg, 10);
      assert.deepEqual(parsed.data.patientProfile.standingMeds[0].scheduleHours, [8]);
    }
  });

  test('rejects invalid JSON, wrong app signature, and oversized payloads', () => {
    assert.equal(parseAndValidateProfileBackup('{bad json').ok, false);
    assert.equal(parseAndValidateProfileBackup(JSON.stringify({ app: 'Other', version: 1 })).ok, false);
    assert.equal(parseAndValidateProfileBackup('x'.repeat(260_000)).ok, false);
  });

  test('generates clean plain-text doctor report with patient context, meds, and disclaimer', () => {
    const txt = buildDoctorReportPlainText({
      generatedDate: 'Dec 15, 2026',
      isSample: false,
      verdict: 'CONTRAINDICATED_CRITICAL',
      patient: SAMPLE_PROFILE,
      medications: SAMPLE_MEDS,
      flags: [],
      questions: ['Should I stop Ibuprofen while taking Warfarin?'],
    });
    assert.match(txt, /ANTIDOTE — ONE-PAGE DOCTOR/);
    assert.match(txt, /DANGER — Clinician Review Required/);
    assert.match(txt, /Warfarin — 5 mg/);
    assert.match(txt, /Should I stop Ibuprofen/);
    assert.match(txt, /DISCLAIMER/);
  });
});

describe("hero tablet physics", () => {
  test('stepSpring opens smoothly toward target 1 and springs back to 0 with natural rebound', () => {
    let state = { value: 0, velocity: 0 };
    let peak = 0;

    for (let i = 0; i < 60; i++) {
      state = stepSpring(state, 1, 150, 14, 1 / 60);
      if (state.value > peak) peak = state.value;
    }

    assert.ok(state.value > 0.95 && state.value < 1.05, `Expected convergence near 1, got ${state.value}`);
    assert.ok(peak > 1.01, `Expected subtle elastic overshoot > 1.01, got ${peak}`);

    for (let i = 0; i < 80; i++) {
      state = stepSpring(state, 0, 165, 16, 1 / 60);
    }
    assert.ok(Math.abs(state.value) < 0.03, `Expected return near 0, got ${state.value}`);
  });

  test('stepSpinMomentum coasts rotation and decays angular velocity smoothly', () => {
    let spin = { rotX: 0, rotY: 0, velX: 1.5, velY: 6.0 };
    for (let i = 0; i < 40; i++) {
      spin = stepSpinMomentum(spin, 3.0, 1 / 60);
    }

    assert.ok(spin.rotY > 1.2, `Expected substantial yaw coast from drag momentum, got ${spin.rotY}`);
    assert.ok(Math.abs(spin.velY) < 1.5, `Expected angular velocity decay, got ${spin.velY}`);
    assert.ok(spin.rotX <= 1.18 && spin.rotX >= -1.18, `Expected clamped pitch, got ${spin.rotX}`);
  });

  test('computePointerRepulsion pushes pills away from pointer with smooth falloff', () => {
    const close = computePointerRepulsion(0.4, 0, 0, 0, true, 2.0, 1.0);
    const far = computePointerRepulsion(1.4, 0, 0, 0, true, 2.0, 1.0);
    const outOfRange = computePointerRepulsion(2.5, 0, 0, 0, true, 2.0, 1.0);
    const inactive = computePointerRepulsion(0.4, 0, 0, 0, false, 2.0, 1.0);

    assert.ok(close.dx > 0 && close.dx > far.dx, 'Closer pill should experience stronger outward repulsion');
    assert.equal(outOfRange.magnitude, 0);
    assert.equal(inactive.magnitude, 0);
  });

  test('stepTabletSequence waits for tiny meds to return completely inside before closing tablet halves', () => {
    let seq: TabletSequenceState = { phase: 'closed', splitTarget: 0, burstProgress: 0 };
    let spring = { value: 0, velocity: 0 };

    // 1. Click to open: halves split, then tiny meds launch to burstProgress = 1 (off-screen)
    for (let i = 0; i < 90; i++) {
      seq = stepTabletSequence(seq, true, spring.value, 1 / 60);
      spring = stepSpring(spring, seq.splitTarget, 150, 16, 1 / 60);
    }
    assert.equal(seq.phase, 'open');
    assert.equal(seq.burstProgress, 1);
    assert.ok(spring.value > 0.95, 'Tablet should be fully open');

    // 2. Click to close: halves MUST remain open (splitTarget === 1) while burstProgress > 0
    let sawRecallingWithOpenHalves = false;
    for (let i = 0; i < 20; i++) {
      seq = stepTabletSequence(seq, false, spring.value, 1 / 60);
      spring = stepSpring(spring, seq.splitTarget, 150, 16, 1 / 60);
      if (seq.phase === 'recalling') {
        assert.equal(seq.splitTarget, 1, 'Tablet halves must wait open while tiny meds return inside');
        assert.ok(spring.value > 0.9, 'Tablet halves must stay physically open during recall');
        sawRecallingWithOpenHalves = true;
      }
    }
    assert.ok(sawRecallingWithOpenHalves, 'Expected recalling phase while tiny meds fly back inside');

    // 3. Continue until tiny meds enter completely -> then halves close cleanly
    for (let i = 0; i < 90; i++) {
      seq = stepTabletSequence(seq, false, spring.value, 1 / 60);
      spring = stepSpring(spring, seq.splitTarget, 150, 16, 1 / 60);
    }
    assert.equal(seq.phase, 'closed');
    assert.equal(seq.burstProgress, 0);
    assert.equal(seq.splitTarget, 0);
    assert.ok(spring.value < 0.05, `Expected tablet halves closed after tiny meds returned, got ${spring.value}`);
  });

  test('enforceTabletExclusion prevents any ambient small pill from passing through the central tablet', () => {
    const inside = enforceTabletExclusion(0.25, 0.1, 0.15, 0.0, 1.5);
    const distInside = Math.hypot(inside.x, inside.y, inside.z);
    assert.ok(distInside >= 1.499, `Expected pill pushed outside exclusion radius 1.5, got ${distInside}`);

    const alreadyOutside = enforceTabletExclusion(2.2, 0.4, 0.3, 0.0, 1.5);
    assert.deepEqual(alreadyOutside, { x: 2.2, y: 0.4, z: 0.3 });
  });

  test('computeRevolvingOrbitPoint revolves cleanly in front and behind while never entering tablet volume', () => {
    const exclusionRadius = 1.46;
    let sawFront = false;
    let sawBack = false;

    for (let deg = 0; deg < 360; deg += 5) {
      const angle = (deg * Math.PI) / 180;
      // Simulate aggressive inward pointer push trying to force the pill into the tablet
      const pt = computeRevolvingOrbitPoint({
        orbitRadius: 1.62,
        angle,
        tiltX: 0.34,
        tiltZ: 0.24,
        tabletCenterY: 0.04,
        repelX: -Math.cos(angle) * 0.9,
        repelY: -Math.sin(angle) * 0.9,
        exclusionRadius,
      });

      const dist3D = Math.hypot(pt.x, pt.y - 0.04, pt.z);
      assert.ok(
        dist3D >= exclusionRadius - 0.001,
        `Revolving pill breached clearance at ${deg}deg: dist=${dist3D}`
      );
      if (pt.z > 0.8) sawFront = true;
      if (pt.z < -0.8) sawBack = true;
    }

    assert.ok(sawFront && sawBack, 'Expected revolving orbit to pass smoothly both in front and behind the tablet');
  });
});

describe("supabase auth helpers", () => {
  test('validateAuthCredentials enforces name on signup, valid email, and password length bounds', () => {
    assert.equal(
      validateAuthCredentials({ mode: 'signup', name: '', email: 'a@b.co', password: 'password123' }).ok,
      false
    );
    assert.equal(
      validateAuthCredentials({ mode: 'signup', name: 'Ava', email: 'not-an-email', password: 'password123' }).ok,
      false
    );
    assert.equal(
      validateAuthCredentials({ mode: 'signin', email: 'ava@example.com', password: '123' }).ok,
      false
    );
    assert.equal(
      validateAuthCredentials({ mode: 'signup', name: 'Ava', email: 'ava@example.com', password: 'strong-password' }).ok,
      true
    );
    assert.equal(
      validateAuthCredentials({ mode: 'signin', email: 'ava@example.com', password: 'strong-password' }).ok,
      true
    );
  });

  test('Supabase user metadata vault round-trips patientProfile and activeMeds safely', () => {
    const profile: PatientProfile = {
      ...DEFAULT_PATIENT_PROFILE,
      name: 'Samira',
      age: 54,
      sex: 'female',
      egfr: 62,
      conditions: ['Hypertension'],
      allergies: ['Penicillin'],
    };
    const meds: RegimenMedication[] = [
      { id: 'm1', name: 'Lisinopril', doseMg: 10, scheduleHours: [8] },
    ];

    const metadata = buildSupabaseMetadataPayload(profile, meds, 'Samira');
    const extracted = extractVaultFromSupabaseUser({
      email: 'samira@example.com',
      user_metadata: metadata,
    });

    assert.equal(extracted.fullName, 'Samira');
    assert.ok(extracted.vault);
    assert.equal(extracted.vault.patientProfile.age, 54);
    assert.equal(extracted.vault.patientProfile.egfr, 62);
    assert.deepEqual(extracted.vault.patientProfile.allergies, ['Penicillin']);
    assert.equal(extracted.vault.activeMeds.length, 1);
    assert.equal(extracted.vault.activeMeds[0].name, 'Lisinopril');
  });

  test('extractVaultFromSupabaseUser gracefully ignores malformed or untrusted metadata', () => {
    const extracted = extractVaultFromSupabaseUser({
      email: 'test@example.com',
      user_metadata: {
        full_name: 'Alex',
        antidote_vault_v1: { app: 'wrong-app', bad: true },
      },
    });
    assert.equal(extracted.fullName, 'Alex');
    assert.equal(extracted.vault, null);
  });
});
