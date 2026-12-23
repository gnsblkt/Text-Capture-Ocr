import { OCR } from 'runonweb/ocr';
import './style.css';

const app = document.querySelector('#app');
app.innerHTML = `
  <header class="topbar">
    <a class="brand" href="#" aria-label="Text Capture OCR home"><span class="brand-mark">T</span><span>Text Capture <b>OCR</b></span></a>
    <div class="privacy"><span class="live-dot"></span> On-device processing</div>
  </header>
  <main>
    <section class="hero">
      <div class="eyebrow">IMAGE → TEXT WORKSPACE</div>
      <h1>Your images have <span>something to say.</span></h1>
      <p>Capture or upload. Extract text. Copy, edit and export — right in your browser.</p>
    </section>

    <section class="source-grid" aria-label="Choose an input method">
      <label class="source-card upload-card" for="fileInput">
        <span class="source-icon">↥</span><strong>Upload images</strong>
        <small>Choose multiple JPG, PNG or WEBP files</small>
        <span class="source-action">Browse files</span>
      </label>
      <button class="source-card" id="cameraBtn" type="button">
        <span class="source-icon">▣</span><strong>Use camera</strong>
        <small>Take a photo with your device camera</small>
        <span class="source-action">Open camera</span>
      </button>
      <button class="source-card" id="screenBtn" type="button">
        <span class="source-icon">▤</span><strong>Capture screen</strong>
        <small>Capture a tab, window or entire screen</small>
        <span class="source-action">Share screen</span>
      </button>
    </section>
    <input id="fileInput" type="file" accept="image/*" multiple hidden />

    <section class="workspace">
      <div class="section-head">
        <div><div class="eyebrow">YOUR WORKSPACE</div><h2>Extraction queue <span id="queueCount" class="count">0</span></h2></div>
        <button class="text-btn" id="clearBtn" type="button">Clear all</button>
      </div>
      <div id="emptyState" class="empty-state">
        <div class="empty-art">▧</div><strong>No images added yet</strong>
        <p>Upload images or capture from your camera or screen to begin.</p>
      </div>
      <div id="queue" class="queue"></div>
      <div class="run-row">
        <div class="engine-note"><span class="live-dot"></span><span id="engineStatus">OCR engine loads when you start</span></div>
        <button id="runBtn" class="primary-btn" type="button" disabled>Extract text <span>→</span></button>
      </div>
      <div id="progressWrap" class="progress-wrap" hidden><div class="progress-meta"><span id="progressLabel">Preparing OCR…</span><span id="progressPct">0%</span></div><div class="progress-track"><div id="progressBar"></div></div></div>
    </section>

    <section class="results" id="resultsSection" hidden>
      <div class="section-head"><div><div class="eyebrow">RECOGNIZED CONTENT</div><h2>Extracted text</h2></div><span id="resultMeta" class="result-meta"></span></div>
      <div class="result-toolbar">
        <span>Editable · compare with the original image</span>
        <div><button id="copyBtn" class="secondary-btn" type="button">Copy all</button><button id="downloadBtn" class="secondary-btn" type="button">Download .txt</button></div>
      </div>
      <textarea id="output" spellcheck="false" placeholder="Your extracted text will appear here…"></textarea>
      <p class="accuracy-note">Check the result against the source. OCR can misread small, blurry, rotated or handwritten text.</p>
    </section>
    <footer><span>TEXT CAPTURE OCR</span><span>Private by design · No account · No image upload</span></footer>
  </main>
  <div class="modal" id="cameraModal" hidden>
    <div class="modal-card"><div class="modal-head"><h3>Camera capture</h3><button id="closeCamera" aria-label="Close camera">×</button></div><video id="cameraVideo" autoplay playsinline></video><div class="modal-actions"><button id="takePhoto" class="primary-btn" type="button">Take photo</button></div><p id="cameraError" class="error"></p></div>
  </div>
`;

const $ = (id) => document.getElementById(id);
const queue = [];
let engine;
let cameraStream;
let busy = false;

function setStatus(message) { $('engineStatus').textContent = message; }
function updateQueue() {
  $('queueCount').textContent = queue.length;
  $('emptyState').hidden = queue.length > 0;
  $('runBtn').disabled = queue.length === 0 || busy;
  $('queue').innerHTML = queue.map((item, i) => `
    <article class="queue-item">
      <img src="${item.url}" alt="Queued image ${i + 1}" />
      <div class="queue-info"><strong>${escapeHtml(item.file.name)}</strong><small>${formatBytes(item.file.size)} · ${item.status}</small></div>
      <span class="item-state ${item.status === 'Done' ? 'done' : ''}">${item.status === 'Done' ? '✓' : item.status === 'Error' ? '!' : i + 1}</span>
      <button class="remove-btn" data-remove="${i}" aria-label="Remove ${escapeHtml(item.file.name)}" ${busy ? 'disabled' : ''}>×</button>
    </article>`).join('');
}
function escapeHtml(value) { return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function formatBytes(bytes) { return bytes < 1024 * 1024 ? (bytes / 1024).toFixed(0) + ' KB' : (bytes / 1024 / 1024).toFixed(1) + ' MB'; }
function addFiles(files) {
  const accepted = [...files].filter(file => file.type.startsWith('image/'));
  accepted.forEach(file => queue.push({ file, url: URL.createObjectURL(file), status: 'Ready', text: '' }));
  if (accepted.length !== files.length) setStatus('Some unsupported files were skipped. Choose image files.');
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
  queue.length = 0; updateQueue();
  $('resultsSection').hidden = true;
});
$('screenBtn').addEventListener('click', async () => {
  if (!navigator.mediaDevices?.getDisplayMedia) return setStatus('Screen capture is not supported in this browser. Try Chrome or Edge on HTTPS.');
  let stream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({ video: { cursor: 'always' }, audio: false });
    const video = document.createElement('video');
    video.srcObject = stream; video.muted = true; video.playsInline = true;
    await video.play();
    await new Promise(resolve => video.addEventListener('loadedmetadata', resolve, { once: true }));
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth; canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (blob) addFiles([new File([blob], `screen-capture-${Date.now()}.png`, { type: 'image/png' })]);
  } catch (error) { setStatus(error.name === 'NotAllowedError' ? 'Screen capture cancelled.' : 'Could not capture screen: ' + error.message); }
  finally { stream?.getTracks().forEach(track => track.stop()); }
});
$('cameraBtn').addEventListener('click', async () => {
  $('cameraModal').hidden = false; $('cameraError').textContent = '';
  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    $('cameraVideo').srcObject = cameraStream;
  } catch (error) { $('cameraError').textContent = 'Camera unavailable: ' + error.message; }
});
function closeCamera() { cameraStream?.getTracks().forEach(track => track.stop()); cameraStream = null; $('cameraVideo').srcObject = null; $('cameraModal').hidden = true; }
$('closeCamera').addEventListener('click', closeCamera);
$('cameraModal').addEventListener('click', e => { if (e.target.id === 'cameraModal') closeCamera(); });
$('takePhoto').addEventListener('click', () => {
  const video = $('cameraVideo');
  if (!video.videoWidth) return;
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth; canvas.height = video.videoHeight;
  canvas.getContext('2d').drawImage(video, 0, 0);
  canvas.toBlob(blob => {
    if (blob) addFiles([new File([blob], `camera-capture-${Date.now()}.jpg`, { type: 'image/jpeg' })]);
    closeCamera();
  }, 'image/jpeg', .94);
});

async function getEngine() {
  if (engine) return engine;
  setStatus('Loading compact PP-OCRv6 model…');
  engine = new OCR({ size: 'tiny', onProgress: info => {
    if (info.progress != null) setStatus(`Loading OCR model: ${Math.round(info.progress * 100)}%`);
    else if (info.status) setStatus('OCR: ' + info.status);
  }});
  await engine.load();
  setStatus('OCR engine ready · compact on-device model');
  return engine;
}
$('runBtn').addEventListener('click', async () => {
  if (busy || !queue.length) return;
  busy = true; updateQueue();
  $('progressWrap').hidden = false;
  $('resultsSection').hidden = false;
  $('output').value = '';
  const chunks = [];
  try {
    const ocr = await getEngine();
    for (let i = 0; i < queue.length; i++) {
      const item = queue[i];
      item.status = 'Processing';
      updateQueue();
      $('progressLabel').textContent = `Processing image ${i + 1} of ${queue.length}`;
      $('progressPct').textContent = Math.round(i / queue.length * 100) + '%';
      $('progressBar').style.width = (i / queue.length * 100) + '%';
      try {
        const result = await ocr.read(item.file);
        item.text = result.text || (result.lines || []).map(line => line.text).join('\n');
        item.status = 'Done';
        chunks.push(`--- ${item.file.name} ---\n${item.text}`);
      } catch (error) {
        item.status = 'Error';
        chunks.push(`--- ${item.file.name} ---\n[OCR failed: ${error.message}]`);
      }
      $('output').value = chunks.join('\n\n');
      $('resultMeta').textContent = `${i + 1}/${queue.length} images processed`;
      updateQueue();
    }
    $('progressLabel').textContent = 'All images processed';
    $('progressPct').textContent = '100%';
    $('progressBar').style.width = '100%';
    setStatus('Finished · review the text before use');
  } catch (error) {
    setStatus('OCR could not start: ' + error.message);
    $('progressLabel').textContent = 'Could not start OCR';
  } finally { busy = false; updateQueue(); }
});
$('copyBtn').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('output').value); $('copyBtn').textContent = 'Copied ✓'; setTimeout(() => $('copyBtn').textContent = 'Copy all', 1600); }
  catch { $('output').select(); document.execCommand('copy'); }
});
$('downloadBtn').addEventListener('click', () => {
  const blob = new Blob([$('output').value], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = 'text-capture-ocr.txt'; a.click();
  URL.revokeObjectURL(url);
});
