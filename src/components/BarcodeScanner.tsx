import { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import { Camera, CameraOff, Flashlight, FlashlightOff, RefreshCw, ShieldAlert } from 'lucide-react';

interface BarcodeScannerProps {
  onDetected: (code: string) => void;
  paused?: boolean;
  cooldownMs?: number;
  accentMode?: 'entrada' | 'venta';
}

type CameraStatus = 'starting' | 'active' | 'error';

export function BarcodeScanner({
  onDetected,
  paused = false,
  cooldownMs = 2000,
  accentMode = 'entrada',
}: BarcodeScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastScannedRef = useRef<Map<string, number>>(new Map());
  const pausedRef = useRef(paused);
  const onDetectedRef = useRef(onDetected);

  pausedRef.current = paused;
  onDetectedRef.current = onDetected;

  const [status, setStatus] = useState<CameraStatus>('starting');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [flashFeedback, setFlashFeedback] = useState(false);
  const [restartKey, setRestartKey] = useState(0);

  const stopCamera = useCallback(() => {
    try {
      controlsRef.current?.stop();
    } catch {
      // Ignorar errores al detener lector
    }
    controlsRef.current = null;

    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const startCamera = async () => {
      stopCamera();
      setStatus('starting');
      setErrorMessage(null);

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setStatus('error');
        setErrorMessage(
          window.isSecureContext
            ? 'Tu navegador no soporta acceso a la cámara. Usa el ingreso manual abajo.'
            : 'Para usar la cámara necesitas abrir la app en HTTPS (o localhost). Puedes usar el ingreso manual abajo.'
        );
        return;
      }

      try {
        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.CODE_39,
          BarcodeFormat.CODE_128,
          BarcodeFormat.CODE_93,
          BarcodeFormat.ITF,
          BarcodeFormat.CODABAR,
          BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8,
          BarcodeFormat.UPC_A,
          BarcodeFormat.UPC_E,
        ]);
        hints.set(DecodeHintType.TRY_HARDER, true);

        const reader = new BrowserMultiFormatReader(hints, {
          delayBetweenScanAttempts: 160,
          delayBetweenScanSuccess: 300,
        });

        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch {
          // Fallback si el dispositivo no tiene cámara trasera (ej. webcam de laptop)
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;

        // Verificar soporte de linterna / flash
        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
          const capabilities = videoTrack.getCapabilities() as MediaTrackCapabilities & {
            torch?: boolean;
          };
          setTorchSupported(Boolean(capabilities?.torch));
        }

        const videoEl = videoRef.current;
        if (!videoEl) return;

        const controls = await reader.decodeFromStream(stream, videoEl, (result) => {
          if (cancelled || pausedRef.current || !result) return;

          const code = result.getText().trim();
          if (!code) return;

          const now = Date.now();
          const lastTime = lastScannedRef.current.get(code) ?? 0;
          if (now - lastTime < cooldownMs) {
            return;
          }

          lastScannedRef.current.set(code, now);
          setFlashFeedback(true);
          window.setTimeout(() => setFlashFeedback(false), 320);
          onDetectedRef.current(code);
        });

        if (cancelled) {
          controls.stop();
          return;
        }

        controlsRef.current = controls;
        setStatus('active');
      } catch (err) {
        if (cancelled) return;
        setStatus('error');

        const errorName = (err as { name?: string })?.name ?? '';
        if (errorName === 'NotAllowedError' || errorName === 'PermissionDeniedError') {
          setErrorMessage(
            'Permiso de cámara bloqueado. Toca el candado en la barra de direcciones de tu navegador, habilita la cámara y presiona "Reintentar".'
          );
        } else if (errorName === 'NotFoundError' || errorName === 'DevicesNotFoundError') {
          setErrorMessage(
            'No se detectó ninguna cámara disponible en este dispositivo. Puedes escribir o pegar el código manualmente abajo.'
          );
        } else if (errorName === 'NotReadableError' || errorName === 'TrackStartError') {
          setErrorMessage(
            'La cámara está siendo usada por otra aplicación. Ciérrala y vuelve a intentar.'
          );
        } else {
          setErrorMessage(
            'No se pudo iniciar la cámara. Verifica los permisos o utiliza el campo manual de código de barras.'
          );
        }
      }
    };

    startCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [cooldownMs, restartKey, stopCamera]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported) return;
    const nextValue = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: nextValue } as MediaTrackConstraintSet],
      });
      setTorchOn(nextValue);
    } catch {
      setTorchSupported(false);
    }
  };

  const frameBorderColor =
    accentMode === 'entrada' ? 'border-teal-400' : 'border-coral-500';
  const beamColor =
    accentMode === 'entrada'
      ? 'bg-teal-400 shadow-[0_0_16px_rgba(45,212,191,0.95)]'
      : 'bg-coral-500 shadow-[0_0_16px_rgba(255,90,95,0.95)]';

  return (
    <div className="relative overflow-hidden rounded-3xl bg-slate-950 shadow-xl ring-1 ring-slate-900/10">
      <div className="relative aspect-[4/3] w-full max-h-[42dvh] min-h-[230px] overflow-hidden bg-slate-950">
        <video
          ref={videoRef}
          muted
          playsInline
          autoPlay
          className={`h-full w-full object-cover transition-opacity duration-300 ${
            status === 'active' ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {/* Destello verde/coral rápido al detectar lectura */}
        {flashFeedback && (
          <div className="pointer-events-none absolute inset-0 bg-teal-300/35 transition-opacity" />
        )}

        {/* Guía visual de enfoque para códigos EAN-13 / EAN-8 / UPC-A */}
        {status === 'active' && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-6">
            <div className="relative h-32 w-full max-w-[290px] rounded-2xl border-2 border-white/25 bg-slate-950/15 shadow-[0_0_0_9999px_rgba(2,6,23,0.42)]">
              <span className={`absolute -left-0.5 -top-0.5 h-6 w-6 rounded-tl-xl border-l-4 border-t-4 ${frameBorderColor}`} />
              <span className={`absolute -right-0.5 -top-0.5 h-6 w-6 rounded-tr-xl border-r-4 border-t-4 ${frameBorderColor}`} />
              <span className={`absolute -bottom-0.5 -left-0.5 h-6 w-6 rounded-bl-xl border-b-4 border-l-4 ${frameBorderColor}`} />
              <span className={`absolute -bottom-0.5 -right-0.5 h-6 w-6 rounded-br-xl border-b-4 border-r-4 ${frameBorderColor}`} />

              {!paused && (
                <div className="absolute inset-x-3 top-1/2 -translate-y-1/2">
                  <div className={`animate-scan-beam h-0.5 w-full rounded-full ${beamColor}`} />
                </div>
              )}
            </div>

            <span className="mt-3 rounded-full bg-slate-950/75 px-3 py-1 text-xs font-semibold text-white/90 backdrop-blur">
              {paused ? 'Escáner en pausa' : 'Apunta al código de barras (Betterware / EAN / UPC)'}
            </span>
          </div>
        )}

        {/* Botón de Linterna / Flash si el dispositivo lo soporta */}
        {status === 'active' && torchSupported && (
          <button
            type="button"
            onClick={toggleTorch}
            aria-label={torchOn ? 'Apagar linterna' : 'Encender linterna'}
            aria-pressed={torchOn}
            className={`absolute right-3 top-3 flex h-12 w-12 items-center justify-center rounded-2xl shadow-lg backdrop-blur transition active:scale-95 ${
              torchOn
                ? 'bg-amber-400 text-slate-950'
                : 'bg-slate-900/75 text-white hover:bg-slate-900'
            }`}
          >
            {torchOn ? <FlashlightOff className="h-5 w-5" /> : <Flashlight className="h-5 w-5" />}
          </button>
        )}

        {/* Estado: iniciando cámara */}
        {status === 'starting' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-white">
            <div className="flex h-14 w-14 animate-pulse items-center justify-center rounded-2xl bg-brand-500/20 text-brand-300">
              <Camera className="h-7 w-7" />
            </div>
            <p className="text-sm font-semibold text-slate-200">Encendiendo cámara trasera...</p>
          </div>
        )}

        {/* Estado: error de permisos o sin cámara */}
        {status === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-5 text-center text-white">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-500/20 text-red-300">
              {errorMessage?.includes('Permiso') ? (
                <ShieldAlert className="h-6 w-6" />
              ) : (
                <CameraOff className="h-6 w-6" />
              )}
            </div>
            <p className="max-w-xs text-xs font-medium leading-relaxed text-slate-200">
              {errorMessage}
            </p>
            <button
              type="button"
              onClick={() => setRestartKey((k) => k + 1)}
              className="mt-1 inline-flex min-h-11 items-center gap-2 rounded-2xl bg-brand-500 px-4 text-xs font-bold text-white shadow hover:bg-brand-600 active:scale-95"
            >
              <RefreshCw className="h-4 w-4" />
              Reintentar cámara
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
