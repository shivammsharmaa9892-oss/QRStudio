import { useEffect, useRef, useState } from 'react';
import { Camera, Square } from 'lucide-react';
import { decodeQrFromImageData } from '../utils/qr';

interface CameraScannerProps {
  onDetected: (data: string) => void;
  onError: (message: string) => void;
}

export function CameraScanner({ onDetected, onError }: CameraScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const activeRef = useRef(false);

  const [isScanning, setIsScanning] = useState(false);

  const stopCamera = () => {
    activeRef.current = false;
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsScanning(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const scanFrame = () => {
    if (!activeRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
      const width = video.videoWidth;
      const height = video.videoHeight;
      if (width > 0 && height > 0) {
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(video, 0, 0, width, height);
          const imageData = ctx.getImageData(0, 0, width, height);
          const decoded = decodeQrFromImageData(imageData);
          if (decoded) {
            stopCamera();
            onDetected(decoded);
            return;
          }
        }
      }
    }
    rafRef.current = window.requestAnimationFrame(scanFrame);
  };

  useEffect(() => {
    if (!isScanning) return;
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video || !stream) return;

    let cancelled = false;
    video.srcObject = stream;
    video
      .play()
      .then(() => {
        if (!cancelled && activeRef.current) {
          rafRef.current = window.requestAnimationFrame(scanFrame);
        }
      })
      .catch(() => {
        if (!cancelled) {
          stopCamera();
          onError('Could not start the camera preview. Try uploading a QR image instead.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isScanning]);

  const startCamera = async () => {
    onError('');
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      onError(
        'Camera scanning is not available in this browser. Upload a QR image or paste the text instead.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      activeRef.current = true;
      setIsScanning(true);
    } catch {
      stopCamera();
      onError(
        'Could not access the camera. Allow camera permission or upload a QR image instead.'
      );
    }
  };

  return (
    <div>
      {isScanning ? (
        <div className="space-y-3">
          <div className="relative overflow-hidden rounded-xl border border-[#3b82f6]/60 bg-black">
            <video
              ref={videoRef}
              playsInline
              muted
              className="aspect-video w-full object-cover"
              aria-label="Live camera QR scanner feed"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
            >
              <span className="h-36 w-36 rounded-2xl border-2 border-[#3b82f6]/90" />
            </div>
          </div>
          <canvas ref={canvasRef} className="hidden" />
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-[#a1a1aa]">
              Point your camera at a QR code…
            </span>
            <button
              type="button"
              onClick={stopCamera}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#32323a] bg-[#121216] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:border-[#3b82f6]"
            >
              <Square className="h-3 w-3 fill-current" aria-hidden="true" />
              <span>Stop camera</span>
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={startCamera}
          className="flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#32323a] bg-[#121216] px-4 text-xs font-semibold text-white transition-colors hover:border-[#3b82f6]"
        >
          <Camera className="h-3.5 w-3.5 text-[#60a5fa]" aria-hidden="true" />
          <span>Scan with camera</span>
        </button>
      )}
    </div>
  );
}
