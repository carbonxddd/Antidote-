import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FlaskConical,
  Lock,
  ScanSearch,
  Upload,
  X,
} from 'lucide-react';
import type { SpatialDetection } from '../clinical/types';

interface SpatialXRayViewportProps {
  imageUrl: string | null;
  detections: SpatialDetection[];
  interactionArcs: Array<{ fromId: string; toId: string; label: string; severity: 'critical' | 'major' }>;
  isScanning: boolean;
  onUploadAndScan: (base64: string, mimeType: string, previewUrl: string) => Promise<void>;
  onRescanCurrentImage: () => Promise<void>;
}

/**
 * Generates a crisp, realistic local prescription bottle sample image on an HTML5 canvas
 * so users and judges can test 100% on-device OCR with zero network calls.
 */
function generateSampleBottleDataUrl(): { dataUrl: string; base64: string } | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 600;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Warm tabletop backdrop
  ctx.fillStyle = '#EBE9E1';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle shelf shadow
  ctx.fillStyle = '#DDD7C8';
  ctx.fillRect(0, 480, canvas.width, 120);

  const drawBottle = (x: number, title: string, dose: string, rxLine: string, accent: string) => {
    // Bottle cap
    ctx.fillStyle = '#F7F5EE';
    ctx.fillRect(x + 42, 62, 236, 54);
    ctx.strokeStyle = '#C9C1B2';
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 42, 62, 236, 54);

    // Amber pharmacy bottle body
    ctx.fillStyle = '#B45309';
    ctx.fillRect(x + 16, 116, 288, 396);
    ctx.fillStyle = '#92400E';
    ctx.fillRect(x + 258, 116, 46, 396);

    // Crisp white pharmacy label (high contrast for local Tesseract OCR)
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x + 30, 152, 260, 320);

    // Label top band
    ctx.fillStyle = accent;
    ctx.fillRect(x + 30, 152, 260, 38);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('SAMPLE RX LABEL', x + 46, 177);

    // Clear large drug name + dose for OCR accuracy
    ctx.fillStyle = '#111111';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(title, x + 46, 248);

    ctx.font = 'bold 30px monospace';
    ctx.fillText(dose, x + 46, 298);

    ctx.fillStyle = '#333333';
    ctx.font = '20px sans-serif';
    ctx.fillText(rxLine, x + 46, 356);
    ctx.fillText('TAKE BY MOUTH DAILY', x + 46, 392);
    ctx.fillText('QTY: 30 TABLETS', x + 46, 434);
  };

  drawBottle(96, 'WARFARIN', '5 MG', 'ANTICOAGULANT', '#892243');
  drawBottle(544, 'IBUPROFEN', '400 MG', 'NSAID PAIN RELIEF', '#C5320D');

  const dataUrl = canvas.toDataURL('image/png');
  const base64 = dataUrl.split(',')[1];
  if (!base64) return null;
  return { dataUrl, base64 };
}

export function SpatialXRayViewport({
  imageUrl,
  detections,
  interactionArcs,
  isScanning,
  onUploadAndScan,
  onRescanCurrentImage,
}: SpatialXRayViewportProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [imageLoadFailed, setImageLoadFailed] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const selectedDet = detections.find((d) => d.id === selectedId) ?? detections[0] ?? null;

  const processFile = (file: File) => {
    setImageLoadFailed(false);
    setCameraError(null);
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
      if (!match) {
        setCameraError('Please choose a JPEG, PNG, or WebP photo.');
        return;
      }
      await onUploadAndScan(match[2], match[1], dataUrl);
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    processFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const handleTrySampleBottle = async () => {
    const sample = generateSampleBottleDataUrl();
    if (!sample) return;
    setImageLoadFailed(false);
    setCameraError(null);
    await onUploadAndScan(sample.base64, 'image/png', sample.dataUrl);
  };

  const startCamera = async () => {
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError('Camera access unavailable in this browser. Upload a photo or try the sample bottle instead.');
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const captureCameraFrame = async () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 960;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    stopCamera();
    const base64 = dataUrl.split(',')[1];
    if (base64) {
      setImageLoadFailed(false);
      await onUploadAndScan(base64, 'image/jpeg', dataUrl);
    }
  };

  const getBoxCenter = (det: SpatialDetection) => {
    const [ymin, xmin, ymax, xmax] = det.box2d;
    return { x: (xmin + xmax) / 2, y: (ymin + ymax) / 2 };
  };

  const hasActiveVisual = cameraActive || (Boolean(imageUrl) && !imageLoadFailed);

  return (
    <div
      data-testid="spatial-xray-viewport"
      className="rounded-2xl border border-[#D6D0C2] overflow-hidden bg-white shadow-xs"
    >
      {/* Hidden file input shared by toolbar and drop zone */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileChange}
        className="hidden"
        aria-label="Upload prescription or lab report photo"
      />

      {/* Compact Top Toolbar */}
      <div className="px-4 py-3 bg-[#892243] text-white flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs">
          <Lock className="w-3.5 h-3.5 text-[#FFE08A] shrink-0" aria-hidden="true" />
          <span className="font-semibold">On-Device Bottle &amp; Lab Scanner</span>
          {detections.length > 0 && (
            <>
              <span aria-hidden="true" className="opacity-60">·</span>
              <span className="font-mono text-[#FFE08A]">{detections.length} mapped</span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasActiveVisual && (
            <>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-white/12 hover:bg-white/22 border border-white/20 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload Photo
              </button>
              <button
                type="button"
                onClick={cameraActive ? stopCamera : startCamera}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-white/12 hover:bg-white/22 border border-white/20 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {cameraActive ? <X className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
                {cameraActive ? 'Close Camera' : 'Camera'}
              </button>
            </>
          )}
          {imageUrl && !cameraActive && (
            <button
              type="button"
              disabled={isScanning}
              onClick={onRescanCurrentImage}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-[#E43D12] hover:bg-[#C5320D] disabled:opacity-50 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ScanSearch className="w-3.5 h-3.5" />
              {isScanning ? 'Scanning…' : 'Re-scan Locally'}
            </button>
          )}
        </div>
      </div>

      {/* 100% Local Privacy Notice */}
      <div
        data-testid="photo-privacy-notice"
        className="px-4 py-2 bg-[#FAF8F4] border-b border-[#E1DDD2] text-xs text-[#574C44]"
      >
        <strong className="text-[#1E1916]">100% Local On-Device OCR:</strong> Photos are read
        privately inside your browser and never uploaded to any server.
      </div>

      {cameraError && (
        <div
          role="alert"
          className="px-4 py-2.5 bg-[#FFF1EE] border-b border-[#E43D12]/35 text-[#A82705] text-xs font-medium flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{cameraError}</span>
        </div>
      )}

      {/* Viewport Stage — Crisp Interactive Empty Drop Zone when Idle, 4:3 Stage when Active */}
      {!hasActiveVisual ? (
        <div
          data-testid="scanner-empty-dropzone"
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingFile(true);
          }}
          onDragLeave={() => setIsDraggingFile(false)}
          onDrop={handleDrop}
          className={`p-6 sm:p-8 transition-colors ${
            isDraggingFile ? 'bg-[#FFF0F4]' : 'bg-[#FAF8F4]'
          }`}
        >
          <div
            className={`rounded-2xl border-2 border-dashed p-6 sm:p-8 flex flex-col items-center justify-center text-center transition-colors ${
              isDraggingFile
                ? 'border-[#892243] bg-white'
                : 'border-[#C9BFB0] bg-white/80'
            }`}
          >
            <div className="w-12 h-12 rounded-2xl bg-[#FFF0F4] border border-[#F3C6D3] text-[#892243] flex items-center justify-center mb-3">
              <ScanSearch className="w-6 h-6" aria-hidden="true" />
            </div>
            <h3 className="font-editorial text-lg font-bold text-[#1E1916]">
              Drop a pill bottle, prescription, or lab sheet
            </h3>
            <p className="text-xs sm:text-sm text-[#574C44] mt-1 max-w-md leading-relaxed">
              Supports JPEG, PNG, or WebP. Reads drug names, doses, and kidney lab values directly on your device.
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                data-testid="scanner-upload-btn"
                onClick={() => fileInputRef.current?.click()}
                disabled={isScanning}
                className="min-h-[44px] px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-xl bg-[#892243] hover:bg-[#701936] disabled:opacity-50 text-white inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                Upload Photo
              </button>
              <button
                type="button"
                data-testid="scanner-camera-btn"
                onClick={startCamera}
                disabled={isScanning}
                className="min-h-[44px] px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-xl bg-white hover:bg-[#F7F5EE] border border-[#D6D0C2] text-[#1E1916] inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Camera className="w-4 h-4 text-[#892243]" />
                Use Camera
              </button>
              <button
                type="button"
                data-testid="scanner-sample-bottle-btn"
                onClick={handleTrySampleBottle}
                disabled={isScanning}
                className="min-h-[44px] px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-xl bg-[#FFF0F4] hover:bg-[#FFE0E8] border border-[#A12C52]/35 text-[#892243] inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <FlaskConical className="w-4 h-4" />
                {isScanning ? 'Scanning sample…' : 'Try a sample bottle'}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="relative aspect-[16/10] sm:aspect-[4/3] w-full bg-[#1C1618] overflow-hidden">
          {cameraActive ? (
            <div className="relative w-full h-full">
              <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
              <div className="absolute bottom-4 inset-x-0 flex justify-center">
                <button
                  type="button"
                  onClick={captureCameraFrame}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#E43D12] hover:bg-[#C5320D] text-white text-sm font-semibold shadow-md cursor-pointer"
                >
                  Capture &amp; Scan Locally
                </button>
              </div>
            </div>
          ) : (
            <>
              <img
                src={imageUrl!}
                alt="Scanned medication bottles or clinical lab sheet"
                referrerPolicy="no-referrer"
                onError={() => setImageLoadFailed(true)}
                className="w-full h-full object-contain bg-[#1C1618]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#181110]/55 via-transparent to-[#181110]/15"
              />

              {/* Precision SVG Bounding Box & Interaction Arc Overlay */}
              <svg
                viewBox="0 0 1000 1000"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full"
                aria-label="Spatial medication and lab detection overlays"
              >
                {interactionArcs.map((arc, idx) => {
                  const fromDet = detections.find((d) => d.id === arc.fromId);
                  const toDet = detections.find((d) => d.id === arc.toId);
                  if (!fromDet || !toDet) return null;
                  const a = getBoxCenter(fromDet);
                  const b = getBoxCenter(toDet);
                  const midX = (a.x + b.x) / 2;
                  const curveOffset = idx % 2 === 0 ? -135 - idx * 35 : 145 + idx * 30;
                  const ctrlY = Math.max(70, Math.min(930, (a.y + b.y) / 2 + curveOffset));
                  const badgeY = Math.max(70, Math.min(930, 0.25 * a.y + 0.5 * ctrlY + 0.25 * b.y));
                  const stroke = arc.severity === 'critical' ? '#E43D12' : '#EFB11D';
                  return (
                    <g key={`${arc.fromId}-${arc.toId}-${idx}`}>
                      <path
                        d={`M ${a.x} ${a.y} Q ${midX} ${ctrlY} ${b.x} ${b.y}`}
                        fill="none"
                        stroke="#181110"
                        strokeOpacity="0.78"
                        strokeWidth="10"
                      />
                      <path
                        d={`M ${a.x} ${a.y} Q ${midX} ${ctrlY} ${b.x} ${b.y}`}
                        fill="none"
                        stroke={stroke}
                        strokeWidth="5"
                        strokeDasharray="16 10"
                      />
                      <circle
                        cx={midX}
                        cy={badgeY}
                        r="20"
                        fill="#892243"
                        stroke={stroke}
                        strokeWidth="4"
                      />
                      <text
                        x={midX}
                        y={badgeY + 7}
                        textAnchor="middle"
                        fill="#FFFFFF"
                        fontSize="22"
                        fontFamily="IBM Plex Mono, monospace"
                        fontWeight="700"
                      >
                        !
                      </text>
                    </g>
                  );
                })}

                {detections.map((det, idx) => {
                  const [ymin, xmin, ymax, xmax] = det.box2d;
                  const isSelected = selectedDet?.id === det.id;
                  const color =
                    det.riskLevel === 'critical'
                      ? '#FFA2B6'
                      : det.riskLevel === 'caution'
                      ? '#EFB11D'
                      : '#2DD4BF';
                  const boxW = Math.max(44, xmax - xmin);
                  const boxH = Math.max(44, ymax - ymin);
                  return (
                    <g
                      key={det.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`Inspect detected item ${idx + 1}: ${det.label}`}
                      onClick={() => setSelectedId(det.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedId(det.id);
                        }
                      }}
                      className="cursor-pointer outline-none"
                    >
                      <rect
                        x={xmin}
                        y={ymin}
                        width={boxW}
                        height={boxH}
                        rx="12"
                        fill={color}
                        fillOpacity={isSelected ? 0.22 : 0.08}
                        stroke={color}
                        strokeWidth={isSelected ? 6 : 3.5}
                      />
                      <rect
                        x={xmin + 8}
                        y={ymin + 8}
                        width="36"
                        height="36"
                        rx="8"
                        fill="#892243"
                        fillOpacity="0.95"
                        stroke={color}
                        strokeWidth="2.5"
                      />
                      <text
                        x={xmin + 26}
                        y={ymin + 33}
                        textAnchor="middle"
                        fill="#FFFFFF"
                        fontSize="22"
                        fontFamily="IBM Plex Mono, monospace"
                        fontWeight="700"
                      >
                        {idx + 1}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {isScanning && (
                <div className="absolute inset-0 bg-[#181110]/80 flex items-center justify-center">
                  <div className="text-center px-6">
                    <p className="font-mono text-sm font-semibold text-[#FFE08A]">
                      Scanning locally…
                    </p>
                    <p className="text-xs text-[#FFF0F5] mt-1">
                      Reading pills, doses, and lab values on your device
                    </p>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Interactive numbered item selector & interaction arc legend */}
      {(detections.length > 0 || interactionArcs.length > 0) && (
        <div className="px-4 py-3 border-t border-[#E1DDD2] bg-[#FAF8F4] space-y-2.5">
          {detections.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {detections.map((det, idx) => {
                const isSelected = selectedDet?.id === det.id;
                const dotColor =
                  det.riskLevel === 'critical'
                    ? 'bg-[#E43D12]'
                    : det.riskLevel === 'caution'
                    ? 'bg-[#D97706]'
                    : 'bg-[#0F766E]';
                return (
                  <button
                    key={det.id}
                    type="button"
                    onClick={() => setSelectedId(det.id)}
                    className={`min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-mono transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#892243] text-white border border-[#892243]'
                        : 'bg-white text-[#1E1916] border border-[#D6D0C2] hover:border-[#892243]'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full ${dotColor}`} aria-hidden="true" />
                    <span>{idx + 1}.</span>
                    <span>{det.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {interactionArcs.length > 0 && (
            <div className="space-y-1 pt-2 border-t border-[#E1DDD2]">
              {interactionArcs.map((arc, idx) => (
                <p
                  key={`${arc.fromId}-${arc.toId}-legend-${idx}`}
                  className={`text-xs font-mono font-semibold flex items-center gap-1.5 ${
                    arc.severity === 'critical' ? 'text-[#A82705]' : 'text-[#805300]'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{arc.label}</span>
                </p>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Selected hotspot clinical detail footer */}
      {selectedDet && (
        <div className="px-4 py-3 border-t border-[#E1DDD2] bg-white flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            {selectedDet.riskLevel === 'critical' ? (
              <AlertTriangle className="w-4 h-4 text-[#A82705] shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-[#0B5D56] shrink-0 mt-0.5" />
            )}
            <div>
              <p className="text-xs font-bold text-[#1E1916]">
                {selectedDet.label}
                <span className="font-mono font-normal text-[#574C44] ml-2">
                  · {selectedDet.category.replace('_', ' ')}
                </span>
              </p>
              <p className="text-xs text-[#574C44] mt-0.5">{selectedDet.detail}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
