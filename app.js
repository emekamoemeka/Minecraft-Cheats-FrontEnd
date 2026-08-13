const spinbotWrap = document.querySelector('.silhouette-wrap');
const boxWrap = document.querySelector('.box-image-wrap');
const boxCanvas = document.querySelector('#box-canvas');
const boxOverlay = document.querySelector('#box-overlay');
const startBoxCaptureButton = document.querySelector('#start-box-capture');
const boxCaptureStatus = document.querySelector('#box-capture-status');
const boxActionStatus = document.querySelector('#box-action-status');
const visionStatusElements = [...document.querySelectorAll('.vision-status')];
const BOX_CENTER_REGION_SCALE = 0.52;
const MACRO_READY_DELAY_MS = 3000;
const VISION_STATUS_IDLE_TEXT = 'disabled';
const visionActiveStatusTexts = visionStatusElements.map((element) => element.textContent.trim());

let flashTimeoutId;
let captureStream;
let captureVideo;
let drawFrameId;
let macroReadyTimeoutId;
let isVisionEnabled = true;

function setVisionStatusTexts(isHeld) {
  visionStatusElements.forEach((element, index) => {
    element.textContent = isHeld ? visionActiveStatusTexts[index] : VISION_STATUS_IDLE_TEXT;
  });

  document.body.classList.toggle('vision-disabled', !isHeld);
}

function setBoxStatus(message) {
  if (boxCaptureStatus) {
    boxCaptureStatus.textContent = message;
  }
}

function fitCanvasToWrap() {
  if (!boxWrap || !boxCanvas) {
    return;
  }

  const dpr = window.devicePixelRatio || 1;
  const rect = boxWrap.getBoundingClientRect();
  const nextWidth = Math.max(1, Math.floor(rect.width * dpr));
  const nextHeight = Math.max(1, Math.floor(rect.height * dpr));

  if (boxCanvas.width !== nextWidth || boxCanvas.height !== nextHeight) {
    boxCanvas.width = nextWidth;
    boxCanvas.height = nextHeight;
  }
}

function stopBoxCapture() {
  if (drawFrameId) {
    cancelAnimationFrame(drawFrameId);
    drawFrameId = undefined;
  }

  if (captureStream) {
    for (const track of captureStream.getTracks()) {
      track.stop();
    }
  }

  if (captureVideo) {
    captureVideo.pause();
    captureVideo.srcObject = null;
    captureVideo = undefined;
  }

  captureStream = undefined;

  if (boxCanvas) {
    boxCanvas.classList.remove('is-active');
  }

  if (boxWrap) {
    boxWrap.classList.remove('is-live');
  }

  if (boxOverlay) {
    boxOverlay.classList.remove('is-hidden');
  }

  setBoxStatus('Capture stopped. Start capture to resume.');
}

function drawCenterRegion() {
  if (!captureVideo || !boxCanvas) {
    return;
  }

  if (captureVideo.readyState < 2 || !captureVideo.videoWidth || !captureVideo.videoHeight) {
    drawFrameId = requestAnimationFrame(drawCenterRegion);
    return;
  }

  fitCanvasToWrap();

  const context = boxCanvas.getContext('2d');
  if (!context) {
    return;
  }

  const sourceWidth = captureVideo.videoWidth;
  const sourceHeight = captureVideo.videoHeight;
  const targetWidth = boxCanvas.width;
  const targetHeight = boxCanvas.height;

  const sourceAspect = sourceWidth / sourceHeight;
  const targetAspect = targetWidth / targetHeight;

  let cropWidth;
  let cropHeight;

  if (sourceAspect > targetAspect) {
    cropHeight = sourceHeight;
    cropWidth = Math.floor(cropHeight * targetAspect);
  } else {
    cropWidth = sourceWidth;
    cropHeight = Math.floor(cropWidth / targetAspect);
  }

  cropWidth = Math.max(1, Math.floor(cropWidth * BOX_CENTER_REGION_SCALE));
  cropHeight = Math.max(1, Math.floor(cropHeight * BOX_CENTER_REGION_SCALE));

  const sourceX = Math.floor((sourceWidth - cropWidth) / 2);
  const sourceY = Math.floor((sourceHeight - cropHeight) / 2);

  context.clearRect(0, 0, targetWidth, targetHeight);
  context.filter = 'contrast(1.2) saturate(0.28) brightness(0.9) hue-rotate(175deg)';
  context.drawImage(
    captureVideo,
    sourceX,
    sourceY,
    cropWidth,
    cropHeight,
    0,
    0,
    targetWidth,
    targetHeight
  );
  context.filter = 'none';

  context.globalCompositeOperation = 'source-over';
  context.fillStyle = 'rgba(85, 190, 255, 0.08)';
  context.fillRect(0, 0, targetWidth, targetHeight);

  drawFrameId = requestAnimationFrame(drawCenterRegion);
}

async function startBoxCapture() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
    setBoxStatus('Screen capture is not supported in this browser.');
    return;
  }

  try {
    setBoxStatus('Waiting for screen permission...');

    const stream = await navigator.mediaDevices.getDisplayMedia({
      audio: false,
      video: {
        frameRate: { ideal: 30, max: 60 }
      }
    });

    captureStream = stream;
    captureVideo = document.createElement('video');
    captureVideo.srcObject = stream;
    captureVideo.muted = true;
    captureVideo.playsInline = true;

    await captureVideo.play();

    if (boxCanvas) {
      boxCanvas.classList.add('is-active');
    }

    if (boxWrap) {
      boxWrap.classList.add('is-live');
    }

    if (boxOverlay) {
      boxOverlay.classList.add('is-hidden');
    }

    fitCanvasToWrap();
    drawCenterRegion();
    setBoxStatus('Live center region active.');

    const [videoTrack] = stream.getVideoTracks();
    if (videoTrack) {
      videoTrack.addEventListener('ended', stopBoxCapture, { once: true });
    }
  } catch (error) {
    setBoxStatus('Capture was canceled or blocked.');
  }
}

if (startBoxCaptureButton) {
  startBoxCaptureButton.addEventListener('click', () => {
    if (captureStream) {
      stopBoxCapture();
      return;
    }

    startBoxCapture();
  });
}

setVisionStatusTexts(isVisionEnabled);

window.addEventListener('resize', fitCanvasToWrap);

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();

  if (boxActionStatus) {
    if (key === 'i') {
      boxActionStatus.textContent = 'constructing box...';
    } else if (key === 'o') {
      boxActionStatus.textContent = 'constructing bridge...';
    } else if (key === 'p') {
      boxActionStatus.textContent = 'spam placing...';
    }

    if (key === 'i' || key === 'o' || key === 'p') {
      clearTimeout(macroReadyTimeoutId);
      macroReadyTimeoutId = setTimeout(() => {
        if (boxActionStatus) {
          boxActionStatus.textContent = 'macros ready';
        }
      }, MACRO_READY_DELAY_MS);
    }
  }

  if (event.repeat || key !== 'q' || !spinbotWrap) {
    return;
  }

  spinbotWrap.classList.add('is-red-flash');

  clearTimeout(flashTimeoutId);
  flashTimeoutId = setTimeout(() => {
    spinbotWrap.classList.remove('is-red-flash');
  }, 180);
});
