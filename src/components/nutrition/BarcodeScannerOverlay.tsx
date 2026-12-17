'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CameraOff, Keyboard, ScanBarcode, X } from 'lucide-react';
import { normalizeBarcode } from '@/lib/barcodeLookup';

interface BarcodeScannerOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  onDetected: (barcode: string) => void;
}

function mapCameraError(err: unknown): string {
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return 'Camera access requires HTTPS. You can type the barcode number below instead.';
  }
  const name =
    err && typeof err === 'object' && 'name' in err
      ? String((err as { name?: unknown }).name)
      : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Camera permission was denied. Enable camera access in your browser settings, or enter the barcode manually below.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Your camera is currently in use by another app. Close the other app or enter the barcode manually below.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No rear camera was detected on this device. Enter the barcode manually below.';
  }
  if (name === 'OverconstrainedError') {
    return 'Could not open the rear camera with the requested settings. Enter the barcode manually below.';
  }
  return 'Could not start the camera scanner. Check lighting or enter the barcode manually below.';
}

export function BarcodeScannerOverlay({
  isOpen,
  onClose,
  onDetected,
}: BarcodeScannerOverlayProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const controlsRef = useRef<{ stop: () => void } | null>(null);
  const scanLockedRef = useRef(false);

  const [cameraStatus, setCameraStatus] = useState<'starting' | 'ready' | 'error'>(
    'starting'
  );
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);

  const stopCameraResources = useCallback(() => {
    try {
      controlsRef.current?.stop();
    } catch {
      // ignore stop errors
    }
    controlsRef.current = null;

    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }

    const video = videoRef.current;
    if (video) {
      try {
        video.pause();
        video.srcObject = null;
      } catch {
        // ignore
      }
    }
  }, []);

  const handleClose = useCallback(() => {
    scanLockedRef.current = true;
    stopCameraResources();
    onClose();
  }, [onClose, stopCameraResources]);

  useEffect(() => {
    if (!isOpen) {
      stopCameraResources();
      return;
    }

    let cancelled = false;
    scanLockedRef.current = false;

    const startScanner = async () => {
      setCameraStatus('starting');
      setCameraError(null);

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        if (!cancelled) {
          setCameraStatus('error');
          setCameraError(
            typeof window !== 'undefined' && !window.isSecureContext
              ? 'Camera access requires HTTPS. Enter the barcode manually below.'
              : 'Live camera scanning is not supported in this browser. Enter the barcode manually below.'
          );
        }
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;

        const videoEl = videoRef.current;
        if (!videoEl) {
          stopCameraResources();
          return;
        }

        videoEl.srcObject = stream;
        videoEl.setAttribute('playsinline', 'true');
        videoEl.muted = true;
        await videoEl.play().catch(() => {});

        const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] =
          await Promise.all([
            import('@zxing/browser'),
            import('@zxing/library'),
          ]);

        if (cancelled) {
          stopCameraResources();
          return;
        }

        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8,
          BarcodeFormat.UPC_A,
          BarcodeFormat.UPC_E,
        ]);
        hints.set(DecodeHintType.TRY_HARDER, true);

        const reader = new BrowserMultiFormatReader(hints, {
          delayBetweenScanAttempts: 180,
          delayBetweenScanSuccess: 500,
        });

        const controls = await reader.decodeFromStream(
          stream,
          videoEl,
          (result) => {
            if (!result || scanLockedRef.current || cancelled) return;
            const rawText = result.getText();
            const normalized = normalizeBarcode(rawText);
            if (!normalized) return;

            // Lock immediately to prevent duplicate rapid scans, stop all camera tracks, and emit once
            scanLockedRef.current = true;
            stopCameraResources();
            onDetected(normalized);
          }
        );

        if (cancelled) {
          controls.stop();
          stopCameraResources();
          return;
        }

        controlsRef.current = controls;
        setCameraStatus('ready');
      } catch (err) {
        stopCameraResources();
        if (!cancelled) {
          setCameraStatus('error');
          setCameraError(mapCameraError(err));
        }
      }
    };

    void startScanner();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        stopCameraResources();
      }
    };
    const handlePageHide = () => {
      stopCameraResources();
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      cancelled = true;
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
      stopCameraResources();
    };
  }, [handleClose, isOpen, onDetected, stopCameraResources]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeBarcode(manualCode);
    if (!normalized) {
      setManualError('Enter a valid 6–14 digit barcode (EAN-8, EAN-13, UPC-A, or UPC-E).');
      return;
    }
    setManualError(null);
    scanLockedRef.current = true;
    stopCameraResources();
    onDetected(normalized);
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Live Barcode Scanner"
      className="fixed inset-0 z-[70] bg-black/95 flex flex-col justify-between p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]"
    >
      {/* Top Header */}
      <div className="flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 text-white">
          <ScanBarcode className="w-5 h-5 text-accent" aria-hidden="true" />
          <div>
            <h2 className="text-[15px] font-semibold leading-tight">Scan Barcode</h2>
            <p className="text-[11px] text-white/70">
              EAN-13 · EAN-8 · UPC-A · UPC-E
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleClose}
          aria-label="Close barcode scanner"
          className="w-11 h-11 min-w-11 min-h-11 rounded-full bg-white/10 border border-white/20 text-white flex items-center justify-center hover:bg-white/20 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Live Camera Viewfinder */}
      <div className="flex-1 min-h-0 flex items-center justify-center my-4">
        <div className="relative w-full max-w-md aspect-[4/3] rounded-2xl overflow-hidden bg-zinc-950 border border-white/15 flex items-center justify-center">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className={`w-full h-full object-cover ${
              cameraStatus === 'error' ? 'hidden' : 'block'
            }`}
          />

          {cameraStatus !== 'error' && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
            >
              <div className="w-[78%] h-[42%] rounded-xl border-2 border-accent shadow-[0_0_0_9999px_rgba(0,0,0,0.45)] relative">
                <div className="absolute inset-x-3 top-1/2 h-0.5 bg-accent/80 -translate-y-1/2 animate-pulse" />
              </div>
            </div>
          )}

          {cameraStatus === 'starting' && (
            <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
              <span className="text-[13px] font-medium text-white/90">
                Starting rear camera…
              </span>
            </div>
          )}

          {cameraStatus === 'error' && (
            <div className="p-5 text-center space-y-2.5 max-w-xs">
              <div className="w-11 h-11 mx-auto rounded-full bg-white/10 flex items-center justify-center text-white/80">
                <CameraOff className="w-5 h-5" />
              </div>
              <p className="text-[13px] text-white/85 leading-relaxed">
                {cameraError}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Manual Barcode Fallback */}
      <form
        onSubmit={handleManualSubmit}
        className="w-full max-w-md mx-auto rounded-2xl bg-surface border border-line p-3 space-y-2 shrink-0"
      >
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted">
          <Keyboard className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
          <span>Poor lighting? Type barcode number instead</span>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="text"
            inputMode="numeric"
            value={manualCode}
            onChange={(e) => {
              setManualCode(e.target.value);
              if (manualError) setManualError(null);
            }}
            placeholder="e.g. 9300675024235"
            aria-label="Manual barcode number"
            className="flex-1 min-w-0 h-11 rounded-xl bg-control border border-line px-3 text-[13px] text-ink placeholder:text-muted/70 tabular-nums focus:outline-none focus:border-accent"
          />
          <button
            type="submit"
            disabled={!manualCode.trim()}
            className="h-11 px-4 rounded-xl bg-accent text-on-accent text-[13px] font-semibold shrink-0 disabled:opacity-50"
          >
            Look Up
          </button>
        </div>
        {manualError && (
          <p className="text-[11px] text-danger">{manualError}</p>
        )}
      </form>
    </div>
  );
}
