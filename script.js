'use strict';

/* ================= KONFIGURATION ================= */
const CONFIG = {
  // Demo nur noch über  index.html?demo  erreichbar
  DEMO_MODE: new URLSearchParams(location.search).has('demo'),
  // Video-Quelle (läuft direkt im Browser, ideal für GitHub Pages):
  PROVIDER_URL: 'https://www.tikwm.com/api/',   // GET ?url=... (inoffizieller Drittanbieter!)
  // Optional: eigenes Backend statt Drittanbieter (leer lassen = nicht verwenden)
  API_RESOLVE: '',                               // POST {url} -> VideoData
  API_TRENDS:  ''                                // GET ?niche=... -> {hashtags:[],sounds:[[titel,artist]]}
};

/* VideoData-Schema, das dein Backend liefern muss:
{ videoUrl, title, author, hashtags:["#a"], sound:{title, artist}, duration } */

const DEMO_VIDEO = {
  videoUrl: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
  title: 'Sommer-Vibes im Garten 🌸',
  author: '@demo_creator',
  hashtags: ['#fyp', '#sommer', '#natur', '#blumen'],
  sound: { title: 'Original Sound', artist: 'demo_creator' }
};

const DEMO_TRENDS = {
  Viral:     { hashtags: ['#fyp', '#viral', '#foryou', '#trending', '#xyzbca'], sounds: [['Espresso', 'Sabrina Carpenter'], ['Not Like Us', 'Kendrick Lamar'], ['Beautiful Things', 'Benson Boone']] },
  Lifestyle: { hashtags: ['#dayinmylife', '#grwm', '#aesthetic', '#thatgirl', '#routine'], sounds: [['Good Luck, Babe!', 'Chappell Roan'], ['Birds of a Feather', 'Billie Eilish'], ['Apple', 'Charli xcx']] },
  Fitness:   { hashtags: ['#gymtok', '#workout', '#fitcheck', '#gains', '#legday'], sounds: [['Lose Control', 'Teddy Swims'], ['Houdini', 'Eminem'], ['Water', 'Tyla']] },
  Tech:      { hashtags: ['#techtok', '#ai', '#gadgets', '#appreview', '#lifehack'], sounds: [['Cruel Summer', 'Taylor Swift'], ['Lovin On Me', 'Jack Harlow'], ['Sunroof', 'Nicky Youre']] },
  Comedy:    { hashtags: ['#comedy', '#lustig', '#meme', '#relatable', '#pov'], sounds: [['Oh No', 'Kreepa'], ['Monkeys Spinning Monkeys', 'Kevin MacLeod'], ['Mia Khalifa', 'iLoveMakonnen']] }
};

/* ================= HELFER ================= */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const state = { data: null, tags: [], niche: null };
const TT_RE = /^https?:\/\/((www|m|vm|vt)\.)?tiktok\.com\/\S+/i;

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.id); toast.id = setTimeout(() => t.classList.remove('show'), 2400);
}
function setStatus(msg, type = '') { const s = $('#status'); s.textContent = msg; s.className = 'status ' + type; }
function normTag(t) { t = t.trim().replace(/\s+/g, ''); if (!t) return ''; return t.startsWith('#') ? t : '#' + t; }
function chip(text, onClick, cls = '') {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'chip ' + cls; b.textContent = text; b.onclick = onClick; return b;
}

/* ================= 1. LINK LADEN ================= */
function absUrl(u) { return u && u.startsWith('/') ? 'https://www.tikwm.com' + u : u; }

async function resolveVideo(url) {
  if (CONFIG.DEMO_MODE) { await new Promise(r => setTimeout(r, 900)); return structuredClone(DEMO_VIDEO); }
  if (CONFIG.API_RESOLVE) {
    const res = await fetch(CONFIG.API_RESOLVE, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url })
    });
    if (!res.ok) throw new Error('Server-Fehler (' + res.status + ')');
    return res.json();
  }
  const res = await fetch(CONFIG.PROVIDER_URL + '?url=' + encodeURIComponent(url) + '&hd=1');
  if (!res.ok) throw new Error('Dienst nicht erreichbar (' + res.status + ')');
  const j = await res.json();
  if (j.code !== 0 || !j.data) throw new Error(j.msg || 'Video nicht gefunden');
  const d = j.data, raw = d.title || '';
  const hashtags = [...new Set(raw.match(/#[\p{L}\p{N}_]+/gu) || [])];
  const mi = d.music_info || {};
  return {
    videoUrl: absUrl(d.hdplay || d.play),
    title: raw.replace(/#[\p{L}\p{N}_]+/gu, '').replace(/\s+/g, ' ').trim() || 'TikTok Video',
    author: '@' + ((d.author && d.author.unique_id) || 'unbekannt'),
    hashtags,
    sound: { title: mi.title || 'Original Sound', artist: mi.author || (d.author && d.author.nickname) || '' }
  };
}

async function loadLink() {
  const url = $('#urlInput').value.trim();
  if (!TT_RE.test(url)) { setStatus('Das sieht nicht nach einem gültigen TikTok-Link aus.', 'err'); return; }
  $('#loadBtn').disabled = true; setStatus('Video wird geladen…');
  try {
    state.data = await resolveVideo(url);
    renderResult(); setStatus('Video geladen ✓', 'ok');
  } catch (e) { setStatus('Laden fehlgeschlagen: ' + e.message, 'err'); }
  finally { $('#loadBtn').disabled = false; }
}

$('#loadBtn').onclick = loadLink;
$('#urlInput').addEventListener('keydown', e => e.key === 'Enter' && loadLink());
$('#urlInput').addEventListener('paste', () => setTimeout(() => { if (TT_RE.test($('#urlInput').value.trim())) loadLink(); }, 50));
$('#pasteBtn').onclick = async () => {
  try { $('#urlInput').value = (await navigator.clipboard.readText()).trim(); loadLink(); }
  catch { toast('Zugriff auf Zwischenablage nicht erlaubt – bitte manuell einfügen.'); }
};

/* ================= 2. ANZEIGE ================= */
function renderResult() {
  const d = state.data;
  state.tags = []; 
  $('#hero').classList.add('compact');
  $('#result').classList.remove('hidden');
  const v = $('#video'); v.src = d.videoUrl;
  v.onloadedmetadata = () => { $('#tStart').value = 0; $('#tEnd').value = v.duration.toFixed(1); updateTrimInfo(); };
  $('#vTitle').textContent = d.title; $('#vAuthor').textContent = d.author;
  $('#sTitle').textContent = d.sound.title; $('#sArtist').textContent = d.sound.artist;
  $('#caption').value = d.title;
  renderOrigTags(); renderNiches(); renderSelTags();
  $('#result').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function renderOrigTags() {
  const box = $('#origTags'); box.innerHTML = '';
  state.data.hashtags.forEach(t => box.append(chip(t, () => addTag(t), state.tags.includes(t) ? 'on' : '')));
}

/* ================= 3. TRENDS ================= */
function renderNiches() {
  const box = $('#niches'); box.innerHTML = '';
  Object.keys(DEMO_TRENDS).forEach(n => box.append(chip(n, () => selectNiche(n), 'niche' + (state.niche === n ? ' on' : ''))));
}
async function getTrends(niche) {
  if (CONFIG.API_TRENDS && !CONFIG.DEMO_MODE) {
    try { const r = await fetch(CONFIG.API_TRENDS + '?niche=' + encodeURIComponent(niche)); if (r.ok) return r.json(); } catch {}
  }
  return DEMO_TRENDS[niche];   // kuratierte Liste – in script.js selbst pflegbar
}
async function selectNiche(n) {
  state.niche = n; renderNiches();
  const t = await getTrends(n);
  const tb = $('#trendTags'); tb.innerHTML = '';
  t.hashtags.forEach(h => tb.append(chip(h, () => addTag(h))));
  const ul = $('#trendSounds'); ul.innerHTML = '';
  t.sounds.forEach(([title, artist]) => {
    const li = document.createElement('li');
    li.innerHTML = '<div><strong></strong><div class="muted"></div></div>';
    li.querySelector('strong').textContent = title; li.querySelector('.muted').textContent = artist;
    li.append(chip('Übernehmen', () => { $('#sTitle').textContent = title; $('#sArtist').textContent = artist; toast('Sound übernommen'); }));
    ul.append(li);
  });
}

/* ================= 4. BEARBEITEN ================= */
function addTag(t) {
  t = normTag(t); if (!t) return;
  if (!state.tags.includes(t)) state.tags.push(t);
  renderSelTags(); renderOrigTags();
}
function removeTag(t) { state.tags = state.tags.filter(x => x !== t); renderSelTags(); renderOrigTags(); }
function renderSelTags() {
  const box = $('#selTags'); box.innerHTML = '';
  state.tags.forEach(t => box.append(chip(t + ' ✕', () => removeTag(t), 'on')));
  updateFinal();
}
function finalText() { return ($('#caption').value.trim() + ' ' + state.tags.join(' ')).trim(); }
function updateFinal() { $('#finalText').value = finalText(); }
$('#caption').addEventListener('input', updateFinal);
$('#addTag').onclick = () => { addTag($('#ownTag').value); $('#ownTag').value = ''; };
$('#ownTag').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('#addTag').click(); } });
$('#copyBtn').onclick = async () => {
  try { await navigator.clipboard.writeText(finalText()); toast('Text kopiert ✓'); }
  catch { $('#finalText').select(); document.execCommand('copy'); toast('Text kopiert ✓'); }
};

function getTrim() {
  const v = $('#video'), dur = v.duration || 0;
  let s = Math.max(0, parseFloat($('#tStart').value) || 0);
  let e = parseFloat($('#tEnd').value) || dur;
  e = Math.min(e, dur || e);
  if (s >= e) s = Math.max(0, e - 0.5);
  return { start: s, end: e, dur };
}
function updateTrimInfo() { const t = getTrim(); $('#trimInfo').textContent = `Länge: ${(t.end - t.start).toFixed(1)} s`; }
$('#tStart').oninput = $('#tEnd').oninput = updateTrimInfo;
$('#previewBtn').onclick = () => {
  const v = $('#video'), t = getTrim();
  v.currentTime = t.start; v.play();
  const stop = () => { if (v.currentTime >= t.end) { v.pause(); v.removeEventListener('timeupdate', stop); } };
  v.addEventListener('timeupdate', stop);
  v.scrollIntoView({ behavior: 'smooth', block: 'center' });
};

/* Tabs */
$$('.tab').forEach(b => b.onclick = () => {
  $$('.tab').forEach(x => x.classList.toggle('active', x === b));
  $$('.panel').forEach(p => p.classList.toggle('hidden', p.id !== 'panel-' + b.dataset.tab));
});

/* ================= 5. SPEICHERN & POSTEN ================= */
async function fetchVideoBlob() {
  const r = await fetch(state.data.videoUrl);
  if (!r.ok) throw new Error('Download fehlgeschlagen');
  return r.blob();
}

/* Schnitt direkt im Browser: Ausschnitt wird in Echtzeit aufgenommen (WebM/MP4 je nach Browser) */
async function trimInBrowser(blob, t) {
  const v = document.createElement('video');
  v.src = URL.createObjectURL(blob); v.playsInline = true; v.muted = false;
  await new Promise((ok, no) => { v.onloadedmetadata = ok; v.onerror = no; });
  const stream = (v.captureStream || v.mozCaptureStream).call(v);
  const mime = ['video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m));
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined), chunks = [];
  rec.ondataavailable = e => e.data.size && chunks.push(e.data);
  const done = new Promise(res => rec.onstop = res);
  v.currentTime = t.start;
  await new Promise(r => v.onseeked = r);
  rec.start(); await v.play();
  await new Promise(res => v.ontimeupdate = () => v.currentTime >= t.end && res());
  v.pause(); rec.stop(); await done;
  URL.revokeObjectURL(v.src);
  return new Blob(chunks, { type: rec.mimeType });
}

$('#saveBtn').onclick = async () => {
  const btn = $('#saveBtn'); btn.disabled = true; btn.textContent = 'Wird vorbereitet…';
  try {
    let blob = await fetchVideoBlob();
    const t = getTrim();
    if (t.start >= 0.05 || Math.abs(t.end - t.dur) >= 0.2) {
      toast('Ausschnitt wird aufgenommen (' + (t.end - t.start).toFixed(0) + ' s)…');
      blob = await trimInBrowser(blob, t);
    }
    const ext = blob.type.includes('webm') ? 'webm' : 'mp4';
    const file = new File([blob], 'tiktok-video.' + ext, { type: blob.type || 'video/mp4' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file] });   // Mobil: „Video sichern“ → Galerie
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }
    toast('Gespeichert ✓');
  } catch (e) {
    if (e.name !== 'AbortError') {
      const a = document.createElement('a'); a.href = state.data.videoUrl; a.download = 'tiktok-video.mp4'; a.target = '_blank'; a.click();
      toast('Direkter Download gestartet (ohne Schnitt)');
    }
  } finally { btn.disabled = false; btn.textContent = 'In Galerie speichern'; }
};

/* Posten: ohne Server-Secrets nicht per API möglich → Caption kopieren + TikTok-Upload öffnen */
const dlg = $('#postDialog');
$('#postBtn').onclick = () => {
  $('#postCaption').value = finalText();
  $('#postMsg').textContent = 'Speichere das Video zuerst. Dann wird die Caption kopiert und TikTok zum Hochladen geöffnet.';
  $('#privacy').closest('label').classList.add('hidden');
  dlg.showModal();
};
$('#confirmPost').onclick = async () => {
  await navigator.clipboard.writeText($('#postCaption').value).catch(() => {});
  toast('Caption kopiert ✓');
  window.open('https://www.tiktok.com/upload', '_blank', 'noopener');
  dlg.close();
};

/* Init */
if (!CONFIG.DEMO_MODE) $('#modeBadge').style.display = 'none';
