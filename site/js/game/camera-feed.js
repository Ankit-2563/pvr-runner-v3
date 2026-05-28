/**
 * Device camera behind the WebGL layer.
 * Requires HTTPS or localhost for getUserMedia.
 */

let cachedStream = null;
let useMirror = false;

async function acquireStream(statusEl) {
  if (cachedStream?.active) return cachedStream;

  if (!navigator.mediaDevices?.getUserMedia) {
    if (statusEl) {
      statusEl.textContent = 'Camera not supported in this browser.';
      statusEl.hidden = false;
    }
    return null;
  }

  const constraints = {
    audio: false,
    video: {
      facingMode: { ideal: 'environment' },
      width: { ideal: 1920 },
      height: { ideal: 1080 },
    },
  };

  try {
    cachedStream = await navigator.mediaDevices.getUserMedia(constraints);
    useMirror = false;
    return cachedStream;
  } catch {
    try {
      cachedStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      useMirror = true;
      return cachedStream;
    } catch (error) {
      console.warn('Camera access denied or unavailable', error);
      return null;
    }
  }
}

export async function startCameraFeed(videoEl, statusEl) {
  if (!videoEl) return null;

  const stream = await acquireStream(statusEl);
  if (!stream) return null;

  videoEl.srcObject = stream;
  videoEl.classList.toggle('gameplay-viewport__camera--mirror', useMirror);
  videoEl.classList.toggle('rules-screen__camera--mirror', useMirror);
  try {
    await videoEl.play();
  } catch (error) {
    console.warn('Camera video play failed', error);
  }
  return stream;
}

export function stopCameraFeed(videoEl) {
  const stream = videoEl?.srcObject || cachedStream;
  if (stream) {
    for (const track of stream.getTracks()) track.stop();
  }
  if (videoEl) videoEl.srcObject = null;
  cachedStream = null;
}
