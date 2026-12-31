import { createWorker } from 'tesseract.js';
import './style.css';

const app = document.querySelector('#app');
app.innerHTML = `
<header class="topbar">
  <a class="brand" href="./" aria-label="Text Capture OCR home"><span class="brand-mark">T</span><span>Text Capture <b>OCR</b></span></a>
  <div class="header-right"><span class="privacy"><i class="live-dot"></i> Private · on-device</span><button id="installBtn" class="install-btn" hidden>Install app</button></div>
</header>
<main>
  <section class="hero"><div class="eyebrow">YOUR UNIVERSAL TEXT SCANNER</div><h1>See text. <span>Capture it.</span> Copy it.</h1><p>Scan pages, photos and screens — with OCR running privately on your device.</p></section>

  <section class="quick-actions">
    <label class="action-card upload" for="fileInput"><span class="action-icon">↥</span><strong>Upload images</strong><small>Multiple images · JPG, PNG, WEBP</small><em>Choose files</em></label>
    <button class="action-card" id="cameraBtn"><span class="action-icon">⌗</span><strong>Camera capture</strong><small>Take a frame and extract copyable text</small><em>Open camera</em></button>
    <button class="action-card" id="screenBtn"><span class="action-icon">▤</span><strong>Live screen scan</strong><small>Scan a shared tab, window or display</small><em>Share and scan</em></button>
  </section>
  <input id="fileInput" type="file" accept="image/*" multiple hidden />
  <section class="paste-hint"><span>↳</span> You can also <b>paste an image</b> from your clipboard or drag files anywhere onto this page.</section>

  <section class="live-panel" id="livePanel" hidden>
    <div class="live-head"><div><div class="eyebrow">LIVE SCANNER</div><h2 id="liveTitle">Camera scanning</h2></div><span class="scanning-pill"><i></i> LIVE</span></div>
    <div class="live-layout"><div class="video-wrap"><video id="liveVideo" autoplay muted playsinline aria-label="Live camera or shared-screen preview"></video><img id="capturedPreview" alt="Captured frame preview" hidden /><div class="scan-frame" id="scanFrame"></div><div class="scan-message" id="scanMessage">Position text inside the frame</div></div>
    <div class="live-side"><div class="live-label">LATEST DETECTION</div><div id="liveDetected" class="live-detected">Waiting for text…</div><div id="liveConfidence" class="confidence"></div><p class="live-tip">Capture a frame, preview it, then tap Analyze text. The image stays in temporary memory and is never saved to your device.</p><div class="live-buttons capture-controls"><button id="captureNow" class="primary-btn">Capture photo</button><button id="analyzeNow" class="secondary-btn" disabled>Analyze text</button><button id="retakeNow" class="secondary-btn" hidden>Retake</button><button id="pauseLive" class="secondary-btn">Pause</button><button id="stopLive" class="danger-btn">Close</button></div></div></div>
  </section>

  <section class="workspace">
    <div class="section-head"><div><div class="eyebrow">BATCH WORKSPACE</div><h2>Images to process <span id="queueCount" class="count">0</span></h2></div><button id="clearBtn" class="text-btn">Clear all</button></div>
    <div id="dropZone" class="drop-zone"><div class="empty-art">▧</div><strong>Drop images here or paste from clipboard</strong><p>Process many images in one queue, one at a time to protect device memory.</p><label for="fileInput" class="browse-link">Browse images</label></div>
    <div id="queue" class="queue"></div>
    <div class="run-row"><div class="engine-note"><i class="live-dot"></i><span id="engineStatus" role="status" aria-live="polite" aria-atomic="true">Compact OCR model · loads on first scan</span></div><button id="engineTestBtn" class="secondary-btn" type="button">Test OCR engine</button><button id="runBtn" class="primary-btn" disabled>Extract text <span>→</span></button></div>
    <div id="progressWrap" class="progress-wrap" hidden><div class="progress-meta" role="status" aria-live="polite"><span id="progressLabel">Preparing OCR…</span><span id="progressPct">0%</span></div><div class="progress-track"><div id="progressBar" role="progressbar" aria-label="Image processing progress" aria-labelledby="progressLabel" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"></div></div></div>
  </section>

  <section class="results" id="resultsSection" hidden>
    <div class="section-head"><div><div class="eyebrow">RECOGNIZED CONTENT</div><h2>Extracted text</h2></div><span id="resultMeta" class="result-meta"></span></div>
    <div class="result-toolbar"><span>Editable text · original wording preserved</span><div><button id="copyBtn" class="secondary-btn">Copy all</button><button id="downloadBtn" class="secondary-btn">Download .txt</button></div></div>
    <textarea id="output" aria-label="Extracted text; editable" spellcheck="false" placeholder="Your extracted text appears here…"></textarea>
    <p class="accuracy-note">OCR can make mistakes. Review names, numbers, tables and low-quality scans against the original.</p>
  </section>
  <section class="offline-note"><span>◉</span><div><b>Works offline after setup</b><p>Open this app once while online and load the OCR model. The app shell and downloaded model can then be reused offline where browser storage permits.</p></div></section>
  <footer><span>TEXT CAPTURE OCR</span><span>Local-first · No account · No image uploads</span></footer>
</main>
<div id="toast" class="toast" role="status" aria-live="polite"></div>
`;

const $ = id => document.getElementById(id);
const queue = [];
let engine = null;
let enginePromise = null;
let liveStream = null;
let liveKind = '';
let liveActive = false;
let livePaused = false;
let liveBusy = false;
let liveFrame = 0;
let lastCandidate = '';
let stableCount = 0;
let lastAdded = new Set();
let capturedFrameFile = null;
let capturedPreviewUrl = null;
let busy = false;
let installPrompt = null;
let toastTimer;

function toast(message) {
  $('toast').textContent = message;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 2600);
}
function setStatus(message) { $('engineStatus').textContent = message; }
function escapeHtml(value) { return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function formatBytes(bytes) { return bytes < 1024 * 1024 ? Math.max(1, Math.round(bytes / 1024)) + ' KB' : (bytes / 1024 / 1024).toFixed(1) + ' MB'; }
function updateQueue() {
  $('queueCount').textContent = queue.length;
  $('dropZone').hidden = queue.length > 0;
  $('runBtn').disabled = queue.length === 0 || busy;
  $('queue').innerHTML = queue.map((item, i) => `<article class="queue-item"><img src="${item.url}" alt="Preview of ${escapeHtml(item.file.name)}"><div class="queue-info"><strong>${escapeHtml(item.file.name)}</strong><small>${formatBytes(item.file.size)} · ${item.status}</small></div><span class="item-state ${item.status === 'Done' ? 'done' : ''}">${item.status === 'Done' ? '✓' : item.status === 'Error' ? '!' : i+1}</span><button class="remove-btn" data-remove="${i}" aria-label="Remove image from queue" ${busy ? 'disabled' : ''}>×</button></article>`).join('');
}
function addFiles(files) {
  const list = [...files].filter(file => file && (file.type.startsWith('image/') || /\.(jpe?g|png|webp|bmp|gif|tiff?)$/i.test(file.name)));
  if (!list.length) return toast('Choose a supported image file.');
  const remaining = Math.max(0, 100 - queue.length);
  list.slice(0, remaining).forEach(file => queue.push({ file, url: URL.createObjectURL(file), status: 'Ready', text: '' }));
  if (list.length > remaining) toast('Queue limit is 100 images. Process this batch first.');
  else toast(`${Math.min(list.length, remaining)} image(s) added`);
  updateQueue();
}
$('fileInput').addEventListener('change', e => { addFiles(e.target.files); e.target.value = ''; });
$('queue').addEventListener('click', e => {
  const button = e.target.closest('[data-remove]');
  if (!button || busy) return;
  const index = Number(button.dataset.remove);
  URL.revokeObjectURL(queue[index].url);
  queue.splice(index, 1);
  updateQueue();
});
$('clearBtn').addEventListener('click', () => {
  if (busy) return;
  queue.forEach(item => URL.revokeObjectURL(item.url));
  queue.length = 0; updateQueue(); $('resultsSection').hidden = true;
});
const dropZone = $('dropZone');
['dragenter','dragover'].forEach(type => document.addEventListener(type, e => { e.preventDefault(); document.body.classList.add('dragging'); }));
['dragleave','drop'].forEach(type => document.addEventListener(type, e => { e.preventDefault(); if (type === 'drop') addFiles(e.dataTransfer.files); document.body.classList.remove('dragging'); }));
document.addEventListener('paste', e => {
  const files = [...(e.clipboardData?.items || [])].filter(item => item.type.startsWith('image/')).map(item => item.getAsFile()).filter(Boolean);
  if (files.length) { e.preventDefault(); addFiles(files.map((file, i) => new File([file], `pasted-image-${Date.now()}-${i+1}.png`, { type: file.type }))); }
});

async function getEngine() {
  // One persistent Tesseract worker is shared by uploads and live scanning.
  if (engine) return engine;
  if (!enginePromise) {
    enginePromise = (async () => {
      setStatus('Starting English OCR engine… first use downloads its language data');
      const worker = await createWorker('eng', 1, {
        logger: info => {
          const pct = Number.isFinite(info.progress) ? ` · ${Math.round(info.progress * 100)}%` : '';
          const labels = {
            'loading tesseract core': 'Loading OCR engine',
            'initializing tesseract': 'Initializing OCR',
            'loading language traineddata': 'Downloading English language data',
            'initializing api': 'Preparing English recognition',
            'recognizing text': 'Recognizing text'
          };
          const label = labels[info.status] || info.status || 'Preparing OCR';
          setStatus(label + pct);
        },
        errorHandler: error => setStatus('OCR worker error: ' + (error?.message || String(error))),
        cacheMethod: 'write'
      });
      engine = {
        read: async file => {
          const result = await worker.recognize(file);
          const data = result?.data || {};
          return { text: data.text || '', lines: data.lines || [] };
        },
        dispose: () => worker.terminate()
      };
      setStatus('English OCR ready · on-device recognition');
      return engine;
    })().catch(error => {
      enginePromise = null;
      setStatus('OCR initialization failed: ' + (error?.message || String(error)));
      throw error;
    });
  }
  return enginePromise;
}
function makeTextFile(blob, name = 'scan.png') { return new File([blob], name, { type: blob.type || 'image/png' }); }
async function runEngineSelfTest() {
  const button = $('engineTestBtn');
  button.disabled = true;
  try {
    setStatus('Running built-in OCR self-test…');
    const ocr = await getEngine();
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 260;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is unavailable in this browser.');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#111';
    ctx.font = 'bold 76px Arial, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('TEXT CAPTURE OCR TEST 12345', 36, 130);
    const result = await ocr.read(canvas);
    const detected = normalize(result.text || '');
    const passed = detected.includes('text capture') && detected.includes('12345');
    setStatus(passed ? 'Self-test passed · English OCR is working' : 'Self-test failed · OCR returned: ' + (result.text.trim() || 'empty text'));
    toast(passed ? 'OCR engine test passed' : 'OCR engine test failed — see status');
  } catch (error) {
    setStatus('Self-test error: ' + (error?.message || String(error)));
    toast('OCR engine test failed: ' + (error?.message || 'unknown error'));
  } finally {
    button.disabled = false;
  }
}
$('engineTestBtn').addEventListener('click', runEngineSelfTest);
async function resizeImageFile(file, maxSide = 1800) {
  const bitmap = await createImageBitmap(file);
  try {
    // Slightly enlarge phone screenshots with small text, while keeping memory use bounded.
    const scale = Math.min(1.35, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
    if (!ctx) throw new Error('Could not prepare this image on your device.');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    // Normalize dark-mode screenshots (light text on dark background) for OCR models
    // that perform better with the usual dark-text-on-light-paper polarity.
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const pixels = image.data;
    let brightness = 0;
    const sampleStep = 64;
    for (let i = 0; i < pixels.length; i += sampleStep) {
      brightness += (0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2]);
    }
    const sampleCount = Math.ceil(pixels.length / sampleStep);
    const invert = brightness / sampleCount < 118;
    for (let i = 0; i < pixels.length; i += 4) {
      let gray = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
      if (invert) gray = 255 - gray;
      gray = Math.max(0, Math.min(255, (gray - 128) * 1.18 + 128));
      pixels[i] = pixels[i + 1] = pixels[i + 2] = gray;
    }
    ctx.putImageData(image, 0, 0);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .9));
    if (!blob) throw new Error('Could not prepare this image for OCR.');
    return makeTextFile(blob, file.name.replace(/\\.[^.]+$/, '') + '.jpg');
  } finally { bitmap.close(); }
}
async function frameToFile(video) {
  const maxSide = 960;
  const scale = Math.min(1, maxSide / Math.max(video.videoWidth, video.videoHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
  canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .76));
  return blob ? makeTextFile(blob, 'live-frame.jpg') : null;
}
function normalize(text) { return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' '); }
function appendLiveText(text) {
  const clean = text.trim();
  const key = normalize(clean);
  if (!key || key.length < 2 || lastAdded.has(key)) return;
  lastAdded.add(key);
  $('output').value += ($('output').value ? '\n\n' : '') + clean;
  $('resultsSection').hidden = false;
  $('resultMeta').textContent = 'Live scan · ' + lastAdded.size + ' unique detection(s)';
}
async function liveTick() {
  if (!liveActive) return;
  liveFrame = requestAnimationFrame(liveTick);
  if (liveKind === 'camera' || livePaused || liveBusy || !liveStream || !engine || !liveVideoReady()) return;
  if (Date.now() - (liveTick.lastRun || 0) < 2800) return;
  liveTick.lastRun = Date.now();
  liveBusy = true;
  try {
    const file = await frameToFile($('liveVideo'));
    if (!file) return;
    const result = await engine.read(file);
    const text = result.text || (result.lines || []).map(line => line.text).join('\n');
    const key = normalize(text);
    $('liveDetected').textContent = text.trim() || 'No text detected — move closer or improve lighting.';
    const scores = (result.lines || []).map(line => line.score).filter(Number.isFinite);
    $('liveConfidence').textContent = scores.length ? `Average line confidence: ${Math.round(scores.reduce((a,b)=>a+b,0)/scores.length*100)}%` : '';
    if (key && key === lastCandidate) stableCount++;
    else { lastCandidate = key; stableCount = key ? 1 : 0; }
    if (stableCount >= 2 && text.trim()) appendLiveText(text);
  } catch (error) { setStatus('Live OCR error: ' + error.message); $('liveDetected').textContent = 'OCR error: ' + error.message; }
  finally { liveBusy = false; }
}
function liveVideoReady() { return $('liveVideo').readyState >= 2 && $('liveVideo').videoWidth > 0; }
async function capturePhoto() {
  if (!liveActive || liveKind !== 'camera' || !liveVideoReady()) return toast('Camera is not ready yet.');
  if (liveBusy) return toast('Please wait for the current operation to finish.');
  try {
    const frame = await frameToFile($('liveVideo'));
    if (!frame) throw new Error('Could not capture this frame.');
    capturedFrameFile = frame;
    if (capturedPreviewUrl) URL.revokeObjectURL(capturedPreviewUrl);
    capturedPreviewUrl = URL.createObjectURL(frame);
    $('capturedPreview').src = capturedPreviewUrl;
    $('capturedPreview').hidden = false;
    $('liveVideo').hidden = true;
    $('scanFrame').hidden = true;
    $('scanMessage').textContent = 'Photo captured · review before analysis';
    $('liveDetected').textContent = 'Photo ready. Tap Analyze text to extract copyable text.';
    $('captureNow').hidden = true;
    $('analyzeNow').disabled = false;
    $('analyzeNow').hidden = false;
    $('retakeNow').hidden = false;
    toast('Frame captured temporarily · not saved');
  } catch (error) { toast('Capture failed: ' + (error?.message || String(error))); }
}
async function analyzeCapturedPhoto() {
  if (!capturedFrameFile || liveBusy) return;
  const button = $('analyzeNow');
  button.disabled = true;
  button.textContent = 'Analyzing…';
  liveBusy = true;
  $('liveDetected').textContent = 'Preparing image and recognizing text…';
  try {
    const prepared = await resizeImageFile(capturedFrameFile, 1800);
    const ocr = await getEngine();
    const result = await ocr.read(prepared);
    const text = (result.text || (result.lines || []).map(line => line.text).join('\n') || '').trim();
    if (!text) {
      $('liveDetected').textContent = 'No readable text found. Retake closer to the text, keep the camera steady, and ensure good lighting.';
      $('liveConfidence').textContent = 'No text returned by OCR · try a closer, sharper photo';
      toast('No text detected. Try retaking the photo.');
      return;
    }
    $('liveDetected').textContent = text;
    $('liveConfidence').textContent = 'Analysis complete · captured image remains temporary';
    $('output').value += ($('output').value.trim() ? '\n\n' : '') + text;
    $('resultsSection').hidden = false;
    $('resultMeta').textContent = 'Camera photo · analyzed locally';
    $('resultsSection').scrollIntoView({ behavior: 'smooth', block: 'center' });
    $('output').focus({ preventScroll: true });
    toast('Text extracted · results added below');
  } catch (error) {
    setStatus('Capture OCR error: ' + (error?.message || String(error)));
    $('liveDetected').textContent = 'Analysis failed: ' + (error?.message || String(error));
    toast('Analysis failed: ' + (error?.message || 'unknown error'));
  } finally {
    liveBusy = false;
    button.disabled = false;
    button.textContent = 'Analyze text';
  }
}
function retakePhoto() {
  capturedFrameFile = null;
  if (capturedPreviewUrl) URL.revokeObjectURL(capturedPreviewUrl);
  capturedPreviewUrl = null;
  $('capturedPreview').removeAttribute('src');
  $('capturedPreview').hidden = true;
  $('liveVideo').hidden = false;
  $('scanFrame').hidden = false;
  $('captureNow').hidden = false;
  $('analyzeNow').hidden = true;
  $('analyzeNow').disabled = true;
  $('retakeNow').hidden = true;
  $('liveDetected').textContent = 'Camera ready. Position the text and capture a photo.';
  $('liveConfidence').textContent = '';
  $('scanMessage').textContent = 'Frame ready · capture when text is positioned';
}
$('captureNow').addEventListener('click', capturePhoto);
$('analyzeNow').addEventListener('click', analyzeCapturedPhoto);
$('retakeNow').addEventListener('click', retakePhoto);
async function startLive(stream, kind) {
  liveStream = stream; liveKind = kind; liveActive = true; livePaused = false; liveBusy = false;
  lastCandidate = ''; stableCount = 0; liveTick.lastRun = 0;
  $('liveVideo').srcObject = stream;
  if (kind === 'camera') {
    // Always begin a fresh camera session in capture mode, never stale Analyze mode.
    retakePhoto();
    $('captureNow').hidden = false;
    $('analyzeNow').hidden = true;
    $('analyzeNow').disabled = true;
    $('analyzeNow').textContent = 'Analyze text';
    $('retakeNow').hidden = true;
  }
  $('livePanel').hidden = false;
  $('liveTitle').textContent = kind === 'camera' ? 'Live camera scan' : 'Live screen scan';
  $('scanMessage').textContent = 'Loading OCR engine… keep the text in view';
  $('pauseLive').textContent = 'Pause scan';
  $('liveDetected').textContent = 'Preparing on-device scanner…';
  await $('liveVideo').play();
  await new Promise((resolve, reject) => {
    if (liveVideoReady()) return resolve();
    const video = $('liveVideo');
    const timer = setTimeout(() => reject(new Error('Camera video did not become ready. Please retry.')), 10000);
    video.addEventListener('loadeddata', () => { clearTimeout(timer); resolve(); }, { once: true });
  });
  await getEngine();
  $('scanMessage').textContent = kind === 'camera' ? 'Frame ready · capture when text is positioned' : 'Keep the text visible in the shared screen';
  $('liveDetected').textContent = kind === 'camera' ? 'Camera ready. Position the text and capture a photo.' : 'Detecting text…';
  cancelAnimationFrame(liveFrame);
  liveTick();
  $('livePanel').scrollIntoView({ behavior: 'smooth', block: 'center' });
}
async function stopLive() {
  liveActive = false;
  capturedFrameFile = null;
  if (capturedPreviewUrl) URL.revokeObjectURL(capturedPreviewUrl);
  capturedPreviewUrl = null;
  $('capturedPreview').removeAttribute('src');
  $('capturedPreview').hidden = true;
  $('liveVideo').hidden = false;
  $('scanFrame').hidden = false; livePaused = false;
  cancelAnimationFrame(liveFrame);
  liveStream?.getTracks().forEach(track => track.stop());
  liveStream = null;
  $('liveVideo').srcObject = null;
  $('livePanel').hidden = true;
  setStatus('Live scanner stopped · extracted text is preserved');
}
$('cameraBtn').addEventListener('click', async () => {
  if (!navigator.mediaDevices?.getUserMedia) return toast('Camera access is not supported here. Try a modern browser over HTTPS.');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 15, max: 20 } }, audio: false });
    try { await startLive(stream, 'camera'); }
    catch (error) {
      stream.getTracks().forEach(track => track.stop());
      $('livePanel').hidden = true;
      throw error;
    }
  } catch (error) {
    toast(error.name === 'NotAllowedError' ? 'Camera permission was denied. Allow camera access in browser settings.' : 'Camera unavailable: ' + error.message);
  }
});
$('screenBtn').addEventListener('click', async () => {
  if (!navigator.mediaDevices?.getDisplayMedia) return toast('Screen scanning is not supported in this browser. Use image upload or camera.');
  let stream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 5, max: 10 } }, audio: false });
    stream.getVideoTracks()[0].addEventListener('ended', () => { if (liveKind === 'screen') stopLive(); }, { once: true });
    await startLive(stream, 'screen');
  } catch (error) {
    stream?.getTracks().forEach(track => track.stop());
    $('livePanel').hidden = true;
    if (error.name === 'NotAllowedError') toast('Screen sharing was cancelled or not permitted.');
    else toast('Could not start screen scan: ' + error.message);
  }
});
$('pauseLive').addEventListener('click', () => {
  livePaused = !livePaused;
  $('pauseLive').textContent = livePaused ? 'Resume scan' : 'Pause scan';
  $('scanMessage').textContent = livePaused ? 'Scanning paused' : 'Scanning for text…';
});
$('stopLive').addEventListener('click', stopLive);

$('runBtn').addEventListener('click', async () => {
  if (busy || !queue.length) return;
  busy = true; updateQueue();
  $('progressWrap').hidden = false; $('resultsSection').hidden = false; $('output').value = '';
  const chunks = [];
  try {
    const ocr = await getEngine();
    for (let i = 0; i < queue.length; i++) {
      const item = queue[i]; item.status = 'Processing'; updateQueue();
      $('progressLabel').textContent = `Processing image ${i+1} of ${queue.length}`;
      $('progressPct').textContent = Math.round(i / queue.length * 100) + '%';
      $('progressBar').style.width = (i / queue.length * 100) + '%'; $('progressBar').setAttribute('aria-valuenow', String(Math.round(i / queue.length * 100)));
      try {
        const prepared = await resizeImageFile(item.file, 1600);
        const result = await ocr.read(prepared);
        item.text = (result.text || (result.lines || []).map(line => line.text).join('\n') || '').trim();
        item.status = item.text ? 'Done' : 'No text';
        chunks.push(`===== ${item.file.name} =====\n${item.text || '[No readable text detected. Try a sharper, brighter image with larger text.]'}`);
      } catch (error) { item.status = 'Error'; chunks.push(`===== ${item.file.name} =====\n[OCR failed: ${error.message}]`); }
      $('output').value = chunks.join('\n\n');
      $('resultMeta').textContent = `${i+1}/${queue.length} images processed`;
      updateQueue();
    }
    $('progressLabel').textContent = 'Batch complete'; $('progressPct').textContent = '100%'; $('progressBar').style.width = '100%'; $('progressBar').setAttribute('aria-valuenow', '100');
    setStatus('Batch complete · check extracted text against images');
  } catch (error) {
    setStatus('OCR could not start: ' + error.message);
    $('progressLabel').textContent = 'OCR could not start';
    toast('OCR engine could not load. Connect to internet for the first model download.');
  } finally { busy = false; updateQueue(); }
});
$('copyBtn').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('output').value); toast('Text copied to clipboard'); }
  catch { $('output').select(); document.execCommand('copy'); toast('Select and copy the text'); }
});
$('downloadBtn').addEventListener('click', () => {
  const blob = new Blob([$('output').value], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob); const a = document.createElement('a');
  a.href = url; a.download = 'text-capture-ocr.txt'; a.click(); URL.revokeObjectURL(url);
});
window.addEventListener('beforeunload', () => {
  queue.forEach(item => URL.revokeObjectURL(item.url));
  liveStream?.getTracks().forEach(track => track.stop());
});
window.addEventListener('online', () => toast('You are back online'));
window.addEventListener('offline', () => toast('Offline mode: cached app and model only'));

// PWA install prompt. Browser support and install criteria vary by platform.
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault(); installPrompt = event; $('installBtn').hidden = false;
});
$('installBtn').addEventListener('click', async () => {
  if (!installPrompt) return;
  installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null; $('installBtn').hidden = true;
});
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').catch(() => {}));
}
updateQueue();
