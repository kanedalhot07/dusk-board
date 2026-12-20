import { useCallback, useEffect, useRef, useState } from 'react';

function explain(err) {
  if (!window.isSecureContext) {
    return 'The camera only works over HTTPS. Open the https:// address, or deploy the app, then try again.';
  }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return 'This browser cannot open the camera. Try Chrome or Safari.';
  }
  switch (err && err.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Camera access was blocked. Allow the camera for this site in the browser settings, then tap Start camera again.';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'No camera was found on this device.';
    case 'NotReadableError':
    case 'AbortError':
      return 'The camera is busy in another app. Close it and try again.';
    default:
      return 'The camera could not start' + (err && err.message ? `: ${err.message}` : '');
  }
}

/** Opens the camera into videoRef and keeps it open until stop() or unmount. */
export function useCamera(videoRef) {
  const streamRef = useRef(null);
  const [facing, setFacing] = useState('environment');
  const [error, setError] = useState(null);
  const [live, setLive] = useState(false);

  const stop = useCallback(() => {
    if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setLive(false);
  }, []);

  const start = useCallback(async (mode = facing) => {
    setError(null);
    try {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw new Error('insecure');
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: mode }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      streamRef.current = stream;
      const v = videoRef.current;
      if (v) {
        v.srcObject = stream;
        v.setAttribute('playsinline', '');
        v.muted = true;
        await v.play().catch(() => {});
      }
      setLive(true);
      return true;
    } catch (e) {
      setError(explain(e));
      setLive(false);
      return false;
    }
  }, [facing, videoRef]);

  const flip = useCallback(() => {
    const next = facing === 'environment' ? 'user' : 'environment';
    setFacing(next);
    if (streamRef.current) start(next);
  }, [facing, start]);

  useEffect(() => stop, [stop]);

  return { start, stop, flip, facing, error, live, clearError: () => setError(null) };
}
