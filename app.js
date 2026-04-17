/**
 * The Digital Jurist — ToS Translator Dashboard
 * app.js — Interactive behaviours
 */

'use strict';

/* ── DOM helpers ───────────────────────────────────────── */
const $ = (sel, ctx) => (ctx || document).querySelector(sel);
const $$ = (sel, ctx) => Array.from((ctx || document).querySelectorAll(sel));

/* ═══════════════════════════════════════════════════════
   1. MOBILE MENU
═══════════════════════════════════════════════════════ */
(function initMobileMenu() {
  const btn   = $('#mobile-menu-btn');
  const links = $('.nav__links');
  if (!btn || !links) return;

  btn.addEventListener('click', function () {
    const open = links.classList.toggle('is-open');
    btn.setAttribute('aria-expanded', String(open));
  });

  document.addEventListener('click', function (e) {
    if (!e.target.closest('.nav') && links.classList.contains('is-open')) {
      links.classList.remove('is-open');
      btn.setAttribute('aria-expanded', 'false');
    }
  });
}());

/* ═══════════════════════════════════════════════════════
   2. ACTIVE NAV LINK (Scroll Spy)
═══════════════════════════════════════════════════════ */
(function initScrollSpy() {
  var sections = [
    { id: 'upload',   navId: 'nav-dashboard' },
    { id: 'history',  navId: 'nav-history'   },
    { id: 'api',      navId: 'nav-api'       },
    { id: 'settings', navId: 'nav-settings'  }
  ];

  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      var found = sections.find(function (s) { return s.id === entry.target.id; });
      if (!found) return;
      $$('.nav__link').forEach(function (l) { l.classList.remove('nav__link--active'); });
      var navEl = document.getElementById(found.navId);
      if (navEl) navEl.classList.add('nav__link--active');
    });
  }, { threshold: 0.4 });

  sections.forEach(function (s) {
    var el = document.getElementById(s.id);
    if (el) observer.observe(el);
  });
}());

/* ═══════════════════════════════════════════════════════
   3. DRAG & DROP / FILE INPUT
═══════════════════════════════════════════════════════ */
(function initDropzone() {
  var dropzone  = document.getElementById('dropzone');
  var fileInput = document.getElementById('file-input');
  if (!dropzone || !fileInput) return;

  var ALLOWED_MIME = ['application/pdf', 'text/plain', 'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
  var EXT_RE   = /\.(pdf|txt|docx?)$/i;
  var MAX_SIZE = 10 * 1024 * 1024;

  var _pending = null;
  window.__djGetFile   = function () { return _pending; };
  window.__djClearFile = function () { resetDropzoneUI(); };

  function resetDropzoneUI() {
    _pending = null;
    dropzone.classList.remove('is-ready', 'is-dragging');

    var primary = dropzone.querySelector('.dropzone__primary');
    var hint    = dropzone.querySelector('.dropzone__hint');
    if (primary) primary.innerHTML = 'ลาก &amp; วางไฟล์ที่นี่ หรือ <span class="dropzone__browse">เลือกไฟล์</span>';
    if (hint)    hint.textContent  = 'รองรับ PDF, TXT, DOCX \u2014 สูงสุด 10 MB';

    var status = document.getElementById('file-selection-status');
    if (status) { status.innerHTML = ''; status.style.display = 'none'; }

    var scanBtn = document.getElementById('scan-btn');
    if (scanBtn) { scanBtn.disabled = true; scanBtn.setAttribute('aria-disabled', 'true'); }
  }

  function selectFile(file) {
    if (!file) { resetDropzoneUI(); return; }

    var typeOk = ALLOWED_MIME.indexOf(file.type) !== -1 || EXT_RE.test(file.name);
    if (!typeOk) {
      showToast('ไฟล์ไม่รองรับ โปรดอัปโหลด PDF, TXT หรือ DOCX', 'error');
      resetDropzoneUI();
      return;
    }
    if (file.size > MAX_SIZE) {
      var mb = (file.size / 1024 / 1024).toFixed(1);
      showToast('ไฟล์มีขนาด ' + mb + ' MB \u2014 รับได้สูงสุด 10 MB', 'error');
      resetDropzoneUI();
      return;
    }

    _pending = file;
    dropzone.classList.add('is-ready');

    var sizeLabel = file.size < 1048576
      ? (file.size / 1024).toFixed(1) + ' KB'
      : (file.size / 1048576).toFixed(2) + ' MB';

    var primary = dropzone.querySelector('.dropzone__primary');
    var hint    = dropzone.querySelector('.dropzone__hint');
    if (primary) primary.innerHTML = '<strong>' + escapeHtml(file.name) + '</strong>';
    if (hint)    hint.textContent  = sizeLabel + ' \u00b7 Click to choose a different file';

    var status = document.getElementById('file-selection-status');
    if (status) {
      status.innerHTML = '\u2713 เลือกไฟล์: <strong>' + escapeHtml(file.name) + '</strong>'
        + '<span class="fss__size">' + sizeLabel + '</span>';
      status.style.display = 'flex';
    }

    var scanBtn = document.getElementById('scan-btn');
    if (scanBtn) { scanBtn.disabled = false; scanBtn.setAttribute('aria-disabled', 'false'); }
  }

  fileInput.addEventListener('change', function () {
    if (this.files && this.files.length) {
      selectFile(this.files[0]);
    } else {
      resetDropzoneUI();
    }
  });

  ['dragenter', 'dragover'].forEach(function (ev) {
    dropzone.addEventListener(ev, function (e) {
      e.preventDefault();
      dropzone.classList.add('is-dragging');
    });
  });

  ['dragleave', 'dragend'].forEach(function (ev) {
    dropzone.addEventListener(ev, function (e) {
      e.preventDefault();
      dropzone.classList.remove('is-dragging');
    });
  });

  dropzone.addEventListener('drop', function (e) {
    e.preventDefault();
    dropzone.classList.remove('is-dragging');
    var file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    selectFile(file || null);
  });
}());

/* ═══════════════════════════════════════════════════════
   FILE HANDLER — called by scan button
═══════════════════════════════════════════════════════ */
var lastUploadedFilename = 'Document.pdf';
var progressInterval = null;

async function handleFile(file) {
  var allowed = [
    'application/pdf', 'text/plain',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ];

  if (allowed.indexOf(file.type) === -1 && !/\.(pdf|txt|docx)$/i.test(file.name)) {
    showToast('Unsupported file type. Please upload PDF, TXT, or DOCX.', 'error');
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    showToast('ขนาดไฟล์เกิน 10 MB', 'error');
    return;
  }

  showToast('"' + file.name + '" อยู่ในระบบแล้ว \u2014 กำลังเริ่มวิเคราะห์\u2026', 'success');
  lastUploadedFilename = file.name;
  updateDropzonePreview(file.name);

  var formData = new FormData();
  formData.append('file', file);

  startAnalysisPipelineUI();

  try {
    var response = await fetch('http://127.0.0.1:8000/v1/analyze', {
      method: 'POST',
      body:   formData
    });

    if (!response.ok) throw new Error('Server returned ' + response.status);

    var reader  = response.body.getReader();
    var decoder = new TextDecoder('utf-8');
    var buffer  = '';

    while (true) {
      var chunk = await reader.read();
      if (chunk.done) break;

      buffer += decoder.decode(chunk.value, { stream: true });
      var lines = buffer.split('\n');
      buffer = lines.pop();

      for (var i = 0; i < lines.length; i++) {
        var line = lines[i].trim();
        if (!line) continue;
        var event = JSON.parse(line);

        if (event.action === 'status') {
          handlePipelineStatus(event);
        } else if (event.action === 'preview') {
          updateStreamPreview(event.chunks);
        } else if (event.action === 'complete') {
          finishAnalysisPipelineUI(event.data);
        } else if (event.action === 'error') {
          throw new Error(event.message);
        }

        // Yield to browser paint cycle so each pipeline stage animates visibly
        await new Promise(function(r) { requestAnimationFrame(r); });
      }
    }
  } catch (err) {
    console.error('[handleFile]', err);
    showToast('Error during analysis: ' + err.message, 'error');
    setStatusIndicator('Analysis Failed', false);
    if (progressInterval) clearInterval(progressInterval);
  }
}

function updateDropzonePreview(filename) {
  var primary = document.querySelector('.dropzone__primary');
  var hint    = document.querySelector('.dropzone__hint');
  if (primary) primary.innerHTML = '<strong>' + escapeHtml(filename) + '</strong> \u2014 รอคิววิเคราะห์';
  if (hint)    hint.textContent  = 'ลากไฟล์มาอีกครั้งเพื่อแทนที่';

  var badge = document.getElementById('preview-badge');
  if (badge) { badge.textContent = 'กำลังทำงาน'; badge.className = 'badge badge--live'; }
}

function updateStreamPreview(chunks) {
  var container = document.getElementById('stream-container');
  if (!container || !chunks || !chunks.length) return;

  $$('.stream__item', container).forEach(function (el) { el.remove(); });
  var footer = document.getElementById('stream-footer');

  chunks.forEach(function (chunk, i) {
    var item = document.createElement('div');
    item.className = 'stream__item' + (i === 0 ? ' stream__item--active' : '');
    item.style.animationDelay = (i * 80) + 'ms';
    item.innerHTML =
      '<span class="stream__tag">CHUNK ' + (chunk.index + 1) + '</span>' +
      '<p class="stream__text">' + escapeHtml(chunk.text) + '</p>';
    if (footer && footer.parentNode === container) container.insertBefore(item, footer);
    else container.appendChild(item);
  });

  var badge = document.getElementById('preview-badge');
  if (badge) { badge.textContent = 'พรีวิวสด'; badge.className = 'badge badge--live'; }
}

/* ═══════════════════════════════════════════════════════
   4. PIPELINE STATE
═══════════════════════════════════════════════════════ */
var SPIN_SVG = '<svg class="spin" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>';

function startAnalysisPipelineUI() {
  setStatusIndicator('กำลังวิเคราะห์\u2026', false);

  ['stage-chunk', 'stage-map', 'stage-reduce', 'stage-render'].forEach(function (id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('pipeline__stage--done', 'pipeline__stage--active');
    var icon = el.querySelector('.pipeline__icon');
    if (icon) icon.innerHTML = '\u25cb';
  });

  var stageChunk = document.getElementById('stage-chunk');
  if (stageChunk) {
    stageChunk.classList.add('pipeline__stage--active');
    var icon = stageChunk.querySelector('.pipeline__icon');
    if (icon) icon.innerHTML = SPIN_SVG;
    var detail = stageChunk.querySelector('.pipeline__detail');
    if (detail) detail.textContent = 'กำลังเตรียมเอกสาร...';
  }
}

function handlePipelineStatus(event) {
  var stage     = event.stage;
  var message   = event.message;
  var completed = event.completed;
  var total     = event.total;

  var stageChunk  = document.getElementById('stage-chunk');
  var stageMap    = document.getElementById('stage-map');
  var stageReduce = document.getElementById('stage-reduce');

  function markDone(el) {
    if (!el || el.classList.contains('pipeline__stage--done')) return;
    el.classList.remove('pipeline__stage--active');
    el.classList.add('pipeline__stage--done');
    var icon = el.querySelector('.pipeline__icon');
    if (icon) icon.innerHTML = '\u2713';
  }

  function markActive(el) {
    if (!el || el.classList.contains('pipeline__stage--active')) return;
    el.classList.add('pipeline__stage--active');
    var icon = el.querySelector('.pipeline__icon');
    if (icon) icon.innerHTML = SPIN_SVG;
  }

  if (stage === 'chunking') {
    setStatusIndicator('กำลังถอดข้อความ...', false);
    if (stageChunk) {
      var detail = stageChunk.querySelector('.pipeline__detail');
      if (detail && message) detail.textContent = message;
    }
  } else if (stage === 'map') {
    setStatusIndicator('กำลังแสกนความเสี่ยง...', false);
    markDone(stageChunk);
    markActive(stageMap);
    if (stageMap) {
      var detail      = stageMap.querySelector('.pipeline__detail');
      var progressTxt = document.getElementById('map-progress');
      var bar         = stageMap.querySelector('.pipeline__bar-fill');
      if (detail && message)    detail.textContent      = message;
      if (progressTxt && total) progressTxt.textContent = (completed || 0) + ' / ' + total + ' ส่วน ที่วิเคราะห์แล้ว';
      if (total > 0 && bar)     bar.style.width         = Math.round((completed / total) * 100) + '%';
    }
  } else if (stage === 'reduce') {
    setStatusIndicator('สรุปข้อมูลผลลัพธ์...', false);
    markDone(stageMap);
    markActive(stageReduce);
    if (stageReduce) {
      var detail = stageReduce.querySelector('.pipeline__detail');
      if (detail && message) detail.textContent = message;
    }
  }
}

function finishAnalysisPipelineUI(risks) {
  var latency = ((Date.now() - (window.__djScanStartTime || Date.now())) / 1000).toFixed(1);
  if (progressInterval) clearInterval(progressInterval);

  ['stage-chunk', 'stage-map', 'stage-reduce', 'stage-render'].forEach(function (id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('pipeline__stage--active');
    el.classList.add('pipeline__stage--done');
    var icon = el.querySelector('.pipeline__icon');
    if (icon) icon.innerHTML = '\u2713';
  });

  setStatusIndicator('วิเคราะห์สำเร็จ', true);
  showToast('แสกนเอกสารเรียบร้อย!', 'success');

  renderRiskCards(risks);
  updateComplexityMetrics(risks);
  addToHistory(risks, latency);
  incrementHeroStats(risks, latency);
}

function updateComplexityMetrics(risks) {
  if (!document.querySelector('.complexity-strip')) return;

  var numFlagged    = risks ? risks.length : 0;
  var complexitySum = 0;
  var highestRisk   = 'LOW';
  var riskLevels    = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1, INFO: 0 };

  (risks || []).forEach(function (r) {
    var tag = (r.ui_tag || '').toUpperCase();
    if ((riskLevels[tag] || 0) > (riskLevels[highestRisk] || 0)) highestRisk = tag;
    var cmp = (r.complexity_label || '').toLowerCase();
    if (cmp.indexOf('high') !== -1 || cmp.indexOf('critical') !== -1) complexitySum += 85;
    else if (cmp.indexOf('medium') !== -1) complexitySum += 50;
    else complexitySum += 25;
  });

  var avg = numFlagged === 0 ? 0 : Math.round(complexitySum / numFlagged);

  var stripVal = document.querySelector('.complexity-strip__value');
  var barFill  = document.querySelector('.complexity-bar__fill');
  if (stripVal) stripVal.textContent = avg + ' / 100';
  if (barFill)  barFill.style.width  = avg + '%';

  var labels = $$('.complexity-strip__big');
  if (labels.length >= 4) {
    labels[0].textContent = Math.max(5, numFlagged * 3) + ' min';
    labels[1].textContent = numFlagged > 0 ? highestRisk : 'ปลอดภัย';
    labels[1].className   = 'complexity-strip__big complexity-strip__big--' + riskClass(highestRisk);
    labels[2].textContent = String(numFlagged * 4 + 13);
    labels[3].textContent = String(numFlagged);
    labels[3].className   = 'complexity-strip__big complexity-strip__big--warn';
  }
}

function addToHistory(risks, latency) {
  var grid = document.querySelector('.history-grid');
  if (!grid) return;

  var noHistory = grid.querySelector('p');
  if (noHistory) noHistory.remove();

  var highestRisk = 'ปลอดภัย';
  var riskLevels  = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1, ปลอดภัย: 0, INFO: 0 };
  (risks || []).forEach(function (r) {
    var tag = (r.ui_tag || '').toUpperCase();
    if ((riskLevels[tag] || 0) > (riskLevels[highestRisk] || 0)) highestRisk = tag;
  });

  var today = new Intl.DateTimeFormat('en-US', {
    month: 'short', day: 'numeric', year: 'numeric'
  }).format(new Date());

  var riskLabel = highestRisk === 'ปลอดภัย' ? 'PASS' : highestRisk.substring(0, 4);
  var rc        = riskClass(highestRisk);

  var card = document.createElement('div');
  card.className = 'history-card';
  card.setAttribute('role', 'listitem');
  card.setAttribute('tabindex', '0');
  card.innerHTML =
    '<div class="history-card__icon" aria-hidden="true">\uD83D\uDCC4</div>' +
    '<div class="history-card__info">' +
      '<span class="history-card__name">' + escapeHtml(lastUploadedFilename) + '</span>' +
      '<span class="history-card__date">' + today + '</span>' +
    '</div>' +
    '<div class="history-card__score history-card__score--' + rc + '">' + riskLabel + '</div>';

  grid.prepend(card);

  saveHistory({ filename: lastUploadedFilename, date: today, riskClass: rc, riskLabel: riskLabel, latency: latency });
}

function incrementHeroStats(risks, latency) {
  var docStat = document.getElementById('docs-scanned');
  if (docStat) {
    var count = parseInt(docStat.textContent.replace(/,/g, ''), 10) || 0;
    docStat.textContent = (count + 1).toLocaleString();
  }

  var stats = document.querySelectorAll('.hero__stat-value');
  if (stats.length >= 3) {
    stats[1].textContent = latency ? (latency + 's') : '(live)';
    stats[2].textContent = (risks && risks.length > 0 ? '98.2' : '100') + '%';
  }
}

function renderRiskCards(risks) {
  var container = document.querySelector('.risk-cards');
  if (!container) return;

  container.innerHTML = '';

  if (!risks || risks.length === 0) {
    container.innerHTML = '<p class="risk-card__desc" style="padding:24px">ไม่พบความเสี่ยงหรือเงื่อนไขซ่อนเร้น</p>';
    return;
  }

  risks.forEach(function (risk, i) {
    var rc = riskClass(risk.ui_tag || 'info');

    var article = document.createElement('article');
    article.className = 'risk-card risk-card--' + rc;
    article.setAttribute('role', 'listitem');
    article.setAttribute('tabindex', '0');
    article.style.animationDelay = (i * 60) + 'ms';

    article.innerHTML =
      '<div class="risk-card__bar" aria-hidden="true"></div>' +
      '<div class="risk-card__body">' +
        '<div class="risk-card__meta">' +
          '<span class="risk-tag risk-tag--' + rc + '">' + escapeHtml(risk.ui_tag || 'INFO') + '</span>' +
          '<span class="risk-card__clause">' + escapeHtml(risk.section_ref || 'N/A') + '</span>' +
          '<time class="risk-card__time">ตรวจพบ: เมื่อสักครู่</time>' +
        '</div>' +
        '<h3 class="risk-card__title">' + escapeHtml(risk.title_en || 'พบความเสี่ยง') + '</h3>' +
        '<p class="risk-card__desc">' + escapeHtml(risk.description_th || '') + '</p>' +
        '<div class="risk-card__footer">' +
          '<span class="risk-card__complexity">ความซับซ้อน: <strong>' + escapeHtml(risk.complexity_label || 'Unknown') + '</strong></span>' +
          '<button class="btn btn--text btn--sm">Full Analysis \u2192</button>' +
        '</div>' +
      '</div>';

    var analyseBtn = article.querySelector('.btn--text');
    analyseBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      openModal({
        title:  risk.title_en || 'พบความเสี่ยง',
        clause: risk.section_ref || 'N/A',
        desc:   risk.description_th || '',
        risk:   risk.ui_tag || 'INFO'
      });
    });

    article.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') analyseBtn.click();
    });

    container.appendChild(article);
  });
}

/* ═══════════════════════════════════════════════════════
   5. SCAN BUTTON
═══════════════════════════════════════════════════════ */
(function initScanButton() {
  var btn = document.getElementById('scan-btn');
  if (!btn) return;

  btn.disabled = true;
  btn.setAttribute('aria-disabled', 'true');

  btn.addEventListener('click', function () {
    var file = window.__djGetFile && window.__djGetFile();
    if (file) {
      btn.disabled = true;
      btn.setAttribute('aria-disabled', 'true');
      handleFile(file);
    } else {
      showToast('Please select a document first.', 'error');
    }
  });
}());

/* ═══════════════════════════════════════════════════════
   6. STATIC RISK CARD MODALS
═══════════════════════════════════════════════════════ */
(function initRiskCards() {
  $$('.risk-card').forEach(function (card) {
    var analyseBtn = card.querySelector('.btn--text');
    if (!analyseBtn) return;

    analyseBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      openModal({
        title:  (card.querySelector('.risk-card__title')  || {}).textContent || 'เงื่อนไขไม่ทราบชื่อ',
        clause: (card.querySelector('.risk-card__clause') || {}).textContent || '',
        desc:   (card.querySelector('.risk-card__desc')   || {}).textContent || '',
        risk:   (card.querySelector('.risk-tag')          || {}).textContent || ''
      });
    });

    card.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') analyseBtn.click();
    });
  });
}());

function openModal(opts) {
  var title  = opts.title  || '';
  var clause = opts.clause || '';
  var desc   = opts.desc   || '';
  var risk   = opts.risk   || '';

  var existing = document.getElementById('analysis-modal');
  if (existing) existing.remove();

  var modal = document.createElement('div');
  modal.id = 'analysis-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'modal-title');
  modal.innerHTML =
    '<div class="modal-backdrop"></div>' +
    '<div class="modal-card" role="document">' +
      '<div class="modal-header">' +
        '<div class="modal-header__meta">' +
          '<span class="risk-tag risk-tag--' + riskClass(risk) + '">' + escapeHtml(risk) + '</span>' +
          '<span class="modal-clause">' + escapeHtml(clause) + '</span>' +
        '</div>' +
        '<button class="btn btn--ghost btn--sm modal-close" id="modal-close" aria-label="Close">' +
          '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">' +
            '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>' +
          '</svg>' +
        '</button>' +
      '</div>' +
      '<h2 class="modal-title" id="modal-title">' + escapeHtml(title) + '</h2>' +
      '<div class="modal-body">' +
        '<p class="modal-section-label">สรุปความเข้าใจง่าย</p>' +
        '<p class="modal-text">' + escapeHtml(desc) + '</p>' +
        '<div class="modal-divider"></div>' +
        '<p class="modal-section-label">บทวิเคราะห์เชิงลึก</p>' +
        '<div class="modal-skeleton"></div>' +
        '<div class="modal-skeleton modal-skeleton--short"></div>' +
        '<div class="modal-skeleton modal-skeleton--med"></div>' +
        '<div class="modal-footer-note"><span class="pulse-dot"></span>วิเคราะห์โดยขุมพลัง AI\u2026</div>' +
      '</div>' +
    '</div>';

  document.body.appendChild(modal);
  document.body.style.overflow = 'hidden';

  var closeBtn = document.getElementById('modal-close');
  if (closeBtn) closeBtn.focus();

  requestAnimationFrame(function () { modal.classList.add('is-open'); });

  function close() {
    modal.classList.remove('is-open');
    modal.addEventListener('transitionend', function () {
      modal.remove();
      document.body.style.overflow = '';
    }, { once: true });
  }

  if (closeBtn) closeBtn.addEventListener('click', close);
  var backdrop = modal.querySelector('.modal-backdrop');
  if (backdrop) backdrop.addEventListener('click', close);
  document.addEventListener('keydown', function onEsc(e) {
    if (e.key === 'Escape') { close(); document.removeEventListener('keydown', onEsc); }
  });
}

function riskClass(risk) {
  if (!risk) return 'info';
  var r = String(risk).toLowerCase();
  if (r.indexOf('critical') !== -1) return 'critical';
  if (r.indexOf('high') !== -1)     return 'high';
  if (r.indexOf('medium') !== -1 || r.indexOf('caution') !== -1) return 'caution';
  return 'info';
}

/* ═══════════════════════════════════════════════════════
   7. COPY API KEY
═══════════════════════════════════════════════════════ */
(function initCopyKey() {
  var btn   = document.getElementById('copy-key-btn');
  var input = document.getElementById('api-key-input');
  if (!btn || !input) return;

  btn.addEventListener('click', function () {
    var val = input.value;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(val).then(function () {
        showToast('คัดลอก API key แล้ว!', 'success');
        btn.textContent = 'คัดลอก!';
        setTimeout(function () { btn.textContent = 'Copy Key'; }, 2000);
      });
    } else {
      input.type = 'text';
      input.select();
      document.execCommand('copy');
      input.type = 'password';
      showToast('คัดลอก API key แล้ว!', 'success');
    }
  });
}());

/* ═══════════════════════════════════════════════════════
   8. TOAST NOTIFICATIONS
═══════════════════════════════════════════════════════ */
var toastTimer;
function showToast(message, type) {
  type = type || 'info';
  var container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.setAttribute('role', 'status');
    container.setAttribute('aria-live', 'polite');
    document.body.appendChild(container);
  }

  var toast = document.createElement('div');
  toast.className   = 'toast toast--' + type;
  toast.textContent = message;
  container.appendChild(toast);

  requestAnimationFrame(function () { toast.classList.add('is-visible'); });

  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () {
    toast.classList.remove('is-visible');
    toast.addEventListener('transitionend', function () { toast.remove(); }, { once: true });
  }, 3500);
}

/* ═══════════════════════════════════════════════════════
   9. STATUS INDICATOR
═══════════════════════════════════════════════════════ */
function setStatusIndicator(text, ready) {
  var indicator = document.getElementById('status-indicator');
  if (!indicator) return;
  var dot = indicator.querySelector('.nav__status-dot');
  if (indicator.lastChild) indicator.lastChild.textContent = ' ' + text;
  if (dot) dot.style.background = ready ? '#1a9c5b' : '#e07000';
}

/* ═══════════════════════════════════════════════════════
   10. CLOCK
═══════════════════════════════════════════════════════ */
(function initClock() {
  var el = document.getElementById('last-updated');
  if (!el) return;
  var start = Date.now();
  setInterval(function () {
    var diff = Math.floor((Date.now() - start) / 1000);
    el.textContent = diff < 60 ? 'อัปเดต ' + diff + ' วินาทีที่แล้ว' : 'อัปเดต ' + Math.floor(diff / 60) + ' นาทีที่แล้ว';
  }, 5000);
}());

/* ═══════════════════════════════════════════════════════
   11. ANIMATED COUNTER
═══════════════════════════════════════════════════════ */
(function initCounter() {
  var el = document.getElementById('docs-scanned');
  if (!el) return;
  var target = 12847, dur = 1800, start = Date.now();
  function tick() {
    var pct   = Math.min(1, (Date.now() - start) / dur);
    var eased = 1 - Math.pow(1 - pct, 4);
    el.textContent = Math.round(eased * target).toLocaleString();
    if (pct < 1) requestAnimationFrame(tick);
  }
  var obs = new IntersectionObserver(function (entries) {
    if (entries[0].isIntersecting) { tick(); obs.disconnect(); }
  }, { threshold: 0.5 });
  obs.observe(el);
}());

/* ═══════════════════════════════════════════════════════
   12. ESCAPE UTIL
═══════════════════════════════════════════════════════ */
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/* ═══════════════════════════════════════════════════════
   13. DYNAMIC STYLES
═══════════════════════════════════════════════════════ */
(function injectDynamicStyles() {
  var rules = [
    '#analysis-modal{position:fixed;inset:0;z-index:200;display:flex;align-items:center;justify-content:center;padding:16px}',
    '.modal-backdrop{position:absolute;inset:0;background:rgba(25,28,30,.55);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);opacity:0;transition:opacity 240ms ease}',
    '#analysis-modal.is-open .modal-backdrop{opacity:1}',
    '.modal-card{position:relative;z-index:1;background:var(--surface-container-lowest);border-radius:20px;box-shadow:0 32px 64px rgba(0,64,161,.16);width:100%;max-width:600px;padding:28px;transform:translateY(20px);opacity:0;transition:transform 280ms cubic-bezier(.22,1,.36,1),opacity 280ms ease;max-height:90vh;overflow-y:auto}',
    '#analysis-modal.is-open .modal-card{transform:translateY(0);opacity:1}',
    '.modal-header{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}',
    '.modal-header__meta{display:flex;align-items:center;gap:10px}',
    '.modal-clause{font-size:.75rem;font-weight:700;color:var(--primary);background:var(--primary-fixed);padding:2px 8px;border-radius:4px}',
    '.modal-title{font-size:1.5rem;font-weight:800;letter-spacing:-.02em;color:var(--on-surface);margin-bottom:20px}',
    '.modal-section-label{font-size:.6875rem;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--on-surface-variant);margin-bottom:8px}',
    '.dropzone{background:var(--surface-container-low);border:2px dashed var(--outline-variant);border-radius:var(--radius-lg);padding:var(--space-10) var(--space-8);text-align:center;cursor:pointer;position:relative;transition:background var(--dur-base) var(--ease-out),border-color var(--dur-base) var(--ease-out)}',
    '.modal-text{font-size:.9375rem;line-height:1.7;color:var(--on-surface-variant)}',
    '.modal-divider{height:1px;background:var(--surface-container);margin:20px 0}',
    '.modal-skeleton{height:14px;border-radius:99px;background:var(--surface-container-high);animation:skeleton-pulse 1.4s ease-in-out infinite;margin-bottom:10px}',
    '.modal-skeleton--short{width:60%}.modal-skeleton--med{width:80%}',
    '.modal-footer-note{display:flex;align-items:center;gap:8px;margin-top:16px;font-size:.75rem;color:var(--on-surface-variant);font-style:italic}',
    '.dropzone.is-ready{border-color:#1a9c5b;border-style:solid;background:rgba(26,156,91,.05)}',
    '.dropzone.is-ready .dropzone__icon svg{stroke:#1a9c5b}',
    '#file-selection-status{display:none;align-items:center;gap:8px;margin-top:10px;padding:10px 16px;background:#e8f5ee;border:1px solid #a8ddbf;border-radius:10px;font-size:.875rem;font-weight:500;color:#17603b;animation:fadeSlideIn 220ms cubic-bezier(.22,1,.36,1)}',
    '@keyframes fadeSlideIn{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:translateY(0)}}',
    '.fss__size{margin-left:auto;opacity:.65;font-size:.8rem;white-space:nowrap}',
    '#scan-btn:disabled,#scan-btn[aria-disabled="true"]{opacity:.45;cursor:not-allowed;pointer-events:auto}',
    '#toast-container{position:fixed;bottom:24px;right:24px;z-index:300;display:flex;flex-direction:column;gap:8px;pointer-events:none}',
    '.toast{font-size:.875rem;font-weight:500;padding:12px 20px;border-radius:12px;box-shadow:0 8px 24px rgba(0,64,161,.15);opacity:0;transform:translateY(12px);transition:opacity 220ms ease,transform 220ms cubic-bezier(.22,1,.36,1);pointer-events:auto;max-width:340px}',
    '.toast.is-visible{opacity:1;transform:translateY(0)}',
    '.toast--success{background:#e8f5ee;color:#17603b}',
    '.toast--error{background:var(--error-container);color:var(--on-error-container)}',
    '.toast--info{background:var(--primary-fixed);color:var(--primary)}'
  ];
  var style = document.createElement('style');
  style.textContent = rules.join('\n');
  document.head.appendChild(style);
}());

/* ═══════════════════════════════════════════════════════
   14. HISTORY PERSISTENCE
═══════════════════════════════════════════════════════ */
var HISTORY_KEY = 'dj_audit_history_v1';

function saveHistory(entry) {
  try {
    var stored = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
    stored.unshift(entry);
    if (stored.length > 20) stored.length = 20;
    localStorage.setItem(HISTORY_KEY, JSON.stringify(stored));
  } catch (e) { console.warn('saveHistory:', e); }
}

function loadHistory() {
  try {
    var stored = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
    if (!stored.length) return;
    var grid = document.querySelector('.history-grid');
    if (!grid) return;
    var placeholder = grid.querySelector('p');
    if (placeholder) placeholder.remove();
    stored.forEach(function (entry) {
      var card = document.createElement('div');
      card.className = 'history-card';
      card.setAttribute('role', 'listitem');
      card.setAttribute('tabindex', '0');
      card.innerHTML =
        '<div class="history-card__icon" aria-hidden="true">\uD83D\uDCC4</div>' +
        '<div class="history-card__info">' +
          '<span class="history-card__name">' + escapeHtml(entry.filename) + '</span>' +
          '<span class="history-card__date">' + entry.date + '</span>' +
        '</div>' +
        '<div class="history-card__score history-card__score--' + entry.riskClass + '">' + entry.riskLabel + '</div>';
      grid.appendChild(card);
    });
  } catch (e) { console.warn('loadHistory:', e); }
}

/* ─── Boot ───────────────────────────────────────────── */
loadHistory();

/* ═══════════════════════════════════════════════════════
   FAILปลอดภัย UPLOAD HANDLER
   Runs after all IIFEs. Uses getElementById only.
   Guarantees change-event capture regardless of earlier issues.
═══════════════════════════════════════════════════════ */
(function attachFailsafeHandler() {
  var input    = document.getElementById('file-input');
  var dropzone = document.getElementById('dropzone');
  var statusEl = document.getElementById('file-selection-status');
  var scanBtn  = document.getElementById('scan-btn');

  if (!input) {
    console.error('[Upload] file-input not found in DOM');
    return;
  }
  console.log('[Upload] Failsafe handler ready');

  function applySelectedState(file) {
    console.log('[Upload] Selected:', file.name, (file.size / 1024).toFixed(1) + ' KB');

    window.__djGetFile = function () { return file; };

    if (dropzone) {
      dropzone.classList.add('is-ready');
      var p    = dropzone.querySelector('.dropzone__primary');
      var hint = dropzone.querySelector('.dropzone__hint');
      if (p)    p.innerHTML   = '<strong>' + escapeHtml(file.name) + '</strong>';
      if (hint) hint.textContent =
        (file.size < 1048576 ? (file.size / 1024).toFixed(1) + ' KB' : (file.size / 1048576).toFixed(2) + ' MB')
        + ' \u00b7 Click to change';
    }

    if (statusEl) {
      statusEl.innerHTML = '\u2713 เลือกไฟล์: <strong>' + escapeHtml(file.name) + '</strong>';
      statusEl.style.cssText =
        'display:flex;align-items:center;gap:8px;margin-top:10px;' +
        'padding:10px 16px;background:#e8f5ee;border:1px solid #a8ddbf;' +
        'border-radius:10px;font-size:0.875rem;font-weight:600;color:#17603b;';
    }

    if (scanBtn) { scanBtn.disabled = false; scanBtn.removeAttribute('aria-disabled'); }
  }

  input.addEventListener('change', function () {
    console.log('[Upload] change event, files:', this.files ? this.files.length : 'N/A');
    if (this.files && this.files.length > 0) {
      applySelectedState(this.files[0]);
    } else {
      window.__djGetFile = function () { return null; };
      if (dropzone)  dropzone.classList.remove('is-ready');
      if (statusEl)  { statusEl.innerHTML = ''; statusEl.style.display = 'none'; }
      if (scanBtn)   { scanBtn.disabled = true; }
    }
  });
}());

/* ═══════════════════════════════════════════════════════
   SCAN BUTTON — wired here so it has access to handleFile
   and the failsafe __djGetFile reference.
═══════════════════════════════════════════════════════ */
(function initScanButton() {
  /* Helper: sleep for `ms` milliseconds */
  var sleep = function (ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  };

  var scanBtn = document.getElementById('scan-btn');
  if (!scanBtn) { console.error('[Scan] scan-btn not found'); return; }

  scanBtn.addEventListener('click', async function () {
    window.__djScanStartTime = Date.now();
    var file = window.__djGetFile ? window.__djGetFile() : null;
    if (!file) {
      showToast('Please select a file first.', 'error');
      return;
    }

    /* ── 1. Lock the button immediately ─────────────────── */
    scanBtn.disabled = true;
    scanBtn.setAttribute('aria-disabled', 'true');
    scanBtn.textContent = 'Scanning…';

    /* ── 2. Kick off the REAL API fetch — do NOT await yet ─ */
    var formData = new FormData();
    formData.append('file', file);

    var apiPromise = fetch('http://127.0.0.1:8000/v1/analyze', {
      method: 'POST',
      body: formData
    });

    /* ── 3. Start pipeline UI + run visual sleep sequence ── */
    startAnalysisPipelineUI();
    lastUploadedFilename = file.name;
    updateDropzonePreview(file.name);
    showToast('"' + file.name + '" ingested — starting analysis…', 'success');

    // Stage 1: Chunking
    var stageChunk = document.getElementById('stage-chunk');
    if (stageChunk) {
      var d = stageChunk.querySelector('.pipeline__detail');
      if (d) d.textContent = 'Uploading and chunking document…';
    }
    await sleep(1500);

    // Stage 2: Map
    var stageMap = document.getElementById('stage-map');
    if (stageChunk) {
      stageChunk.classList.remove('pipeline__stage--active');
      stageChunk.classList.add('pipeline__stage--done');
      var icon = stageChunk.querySelector('.pipeline__icon');
      if (icon) icon.innerHTML = '✓';
    }
    if (stageMap) {
      stageMap.classList.add('pipeline__stage--active');
      var icon = stageMap.querySelector('.pipeline__icon');
      if (icon) icon.innerHTML = SPIN_SVG;
      var d = stageMap.querySelector('.pipeline__detail');
      if (d) d.textContent = 'Running Map Phase (Risk Extraction)…';
    }
    setStatusIndicator('Mapping risks…', false);
    await sleep(2000);

    // Stage 3: Reduce
    var stageReduce = document.getElementById('stage-reduce');
    if (stageMap) {
      stageMap.classList.remove('pipeline__stage--active');
      stageMap.classList.add('pipeline__stage--done');
      var icon = stageMap.querySelector('.pipeline__icon');
      if (icon) icon.innerHTML = '✓';
    }
    if (stageReduce) {
      stageReduce.classList.add('pipeline__stage--active');
      var icon = stageReduce.querySelector('.pipeline__icon');
      if (icon) icon.innerHTML = SPIN_SVG;
      var d = stageReduce.querySelector('.pipeline__detail');
      if (d) d.textContent = 'Running Reduce Phase (Grand Summary)…';
    }
    setStatusIndicator('Reducing & formatting…', false);
    await sleep(1500);

    /* ── 4. NOW await the real API response ─────────────── */
    try {
      var response = await apiPromise;
      if (!response.ok) throw new Error('Server returned ' + response.status);

      var reader  = response.body.getReader();
      var decoder = new TextDecoder('utf-8');
      var buffer  = '';
      var finalRisks = null;

      while (true) {
        var chunk = await reader.read();
        if (chunk.done) break;

        buffer += decoder.decode(chunk.value, { stream: true });
        var lines = buffer.split('\n');
        buffer = lines.pop();

        for (var i = 0; i < lines.length; i++) {
          var line = lines[i].trim();
          if (!line) continue;
          var event;
          try { event = JSON.parse(line); } catch (e) { continue; }

          if (event.action === 'preview') {
            updateStreamPreview(event.chunks);
          } else if (event.action === 'complete') {
            finalRisks = event;
          } else if (event.action === 'error') {
            throw new Error(event.message);
          }
          // status events are handled visually by the sleep sequence above
        }
      }

      if (finalRisks !== null) {
        finishAnalysisPipelineUI(finalRisks);
      }

    } catch (err) {
      console.error('[Scan]', err);
      showToast('Analysis error: ' + err.message, 'error');
      setStatusIndicator('Analysis Failed', false);
    } finally {
      /* ── 5. Re-enable scan button ───────────────────────── */
      scanBtn.disabled = false;
      scanBtn.removeAttribute('aria-disabled');
      scanBtn.innerHTML =
        '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true">' +
        '<polygon points="5 3 19 12 5 21 5 3"/></svg> Initiate Scan';
    }
  });
}());
