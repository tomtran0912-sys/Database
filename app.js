(function () {
  'use strict';

  var KEY = 'so-tay-quotes-v1';
  var SYNC_KEY = 'so-tay-sync-v1';
  var PROG_KEY = 'so-tay-progress-v1';
  var PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  // Thẻ khái niệm lấy từ Chương 4 của sổ tay Bonnár, dùng để gợi ý khi gõ thẻ.
  var CONCEPT_TAGS = [
    'bildung', 'material-formal-categorial', 'living-musicality', 'musical-reawakening',
    'intergenerational-transmission', 'internalisation', 'co-regulation', 'musical-mindfulness',
    'attunement', 'repetition-novelty'
  ];

  // ---------- Tiện ích ----------
  function $(s) { return document.querySelector(s); }

  function load(k, d) {
    try {
      var v = JSON.parse(localStorage.getItem(k));
      return v == null ? d : v;
    } catch (e) { return d; }
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function clean(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }

  function normTag(t) { return t.trim().replace(/^#/, '').toLowerCase().replace(/\s+/g, '-'); }

  function parseTags(s) {
    var out = [];
    s.split(',').map(normTag).forEach(function (t) {
      if (t && out.indexOf(t) < 0) out.push(t);
    });
    return out;
  }

  function uid() {
    var a = new Uint8Array(12);
    crypto.getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }

  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { t.classList.remove('show'); }, 2400);
  }

  function setStatus(msg, cls) {
    var s = $('#status');
    s.textContent = msg;
    s.className = 'status ' + (cls || '');
  }

  function isMobile() { return window.matchMedia('(max-width: 820px)').matches; }

  function switchTab(name) {
    document.querySelectorAll('.tab').forEach(function (b) {
      b.classList.toggle('active', b.dataset.tab === name);
    });
    document.querySelectorAll('.pane').forEach(function (p) {
      p.classList.toggle('active', p.dataset.pane === name);
    });
  }

  function download(name, text, type) {
    var url = URL.createObjectURL(new Blob([text], { type: type }));
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
  }

  // ---------- Dữ liệu ----------
  var quotes = load(KEY, []).map(function (q) {
    return Object.assign({ tags: [], pinned: false, deleted: false, created: 0, updated: 0 }, q);
  });
  var sync = load(SYNC_KEY, null);
  var client = null, syncing = false, syncTimer = null;

  var pdfDoc = null, fileMeta = null, progKey = '', pageNum = 1, scale = 1.25;
  var renderToken = 0, renderTask = null, pendingSel = '', pickDown = false, filterTag = '';

  function live() { return quotes.filter(function (q) { return !q.deleted; }); }

  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(quotes)); }
    catch (e) { toast('Bộ nhớ trình duyệt đã đầy. Hãy xuất JSON để sao lưu.'); }
  }

  // Lưu, vẽ lại và lên lịch đồng bộ
  function commit() {
    persist();
    render();
    scheduleSync();
  }

  function citeText(q) {
    var head = [q.author, q.year ? '(' + q.year + ')' : ''].filter(Boolean).join(' ');
    return [head, q.source, q.page ? 'tr. ' + q.page : ''].filter(Boolean).join(', ') || 'Chưa có nguồn';
  }

  // ---------- Form trích dẫn ----------
  function resetForm(keepSource) {
    $('#qId').value = '';
    ['#qText', '#qPage', '#qNote', '#qTags'].forEach(function (s) { $(s).value = ''; });
    if (!keepSource) {
      ['#qSource', '#qAuthor', '#qYear'].forEach(function (s) { $(s).value = ''; });
    }
    $('#qWarn').hidden = true;
  }

  function checkLength() {
    var n = clean($('#qText').value).split(' ').filter(Boolean).length;
    var w = $('#qWarn');
    w.hidden = n <= 40;
    w.textContent = 'Đoạn trích dài (' + n + ' từ). Chỉ giữ phần cần dùng, phần còn lại nên diễn đạt lại bằng lời của bạn.';
  }

  function cleanName(n) { return String(n || '').replace(/\.pdf$/i, '').replace(/_/g, ' ').trim(); }

  // Tự điền tên tài liệu, tác giả, năm từ metadata PDF (chỉ điền ô đang trống trừ khi force)
  function prefillSource(force) {
    if (!fileMeta) return;
    var pairs = [
      ['#qSource', fileMeta.title || cleanName(fileMeta.name)],
      ['#qAuthor', fileMeta.author],
      ['#qYear', fileMeta.year]
    ];
    pairs.forEach(function (p) {
      if (force || !$(p[0]).value) $(p[0]).value = p[1] || '';
    });
  }

  function fillFromSelection(text, page) {
    resetForm(true);
    $('#qText').value = text;
    $('#qPage').value = page;
    prefillSource(false);
    checkLength();
    if (isMobile()) switchTab('notes');
    $('#qText').focus();
  }

  function editQuote(x) {
    $('#qId').value = x.id;
    $('#qText').value = x.text;
    $('#qSource').value = x.source || '';
    $('#qAuthor').value = x.author || '';
    $('#qYear').value = x.year || '';
    $('#qPage').value = x.page || '';
    $('#qNote').value = x.note || '';
    $('#qTags').value = x.tags.join(', ');
    checkLength();
    switchTab('notes');
    $('#qText').focus();
  }

  $('#qText').addEventListener('input', checkLength);
  $('#qReset').addEventListener('click', function () { resetForm(false); checkLength(); });

  $('#qForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var text = clean($('#qText').value);
    if (!text) { toast('Cần có nội dung trích dẫn.'); return; }
    var id = $('#qId').value || uid();
    var page = $('#qPage').value.trim();
    var dup = live().find(function (q) { return q.id !== id && q.text === text && q.page === page; });
    if (dup && !confirm('Đã có trích dẫn trùng nội dung và trang. Vẫn lưu?')) return;

    var old = quotes.find(function (q) { return q.id === id; });
    var rec = Object.assign({}, old, {
      id: id,
      text: text,
      source: $('#qSource').value.trim(),
      author: $('#qAuthor').value.trim(),
      year: $('#qYear').value.trim(),
      page: page,
      note: $('#qNote').value.trim(),
      tags: parseTags($('#qTags').value),
      pinned: old ? !!old.pinned : false,
      deleted: false,
      created: old ? old.created : Date.now(),
      updated: Date.now()
    });
    if (old) Object.assign(old, rec); else quotes.push(rec);
    resetForm(true);
    checkLength();
    commit();
    toast('Đã lưu trích dẫn.');
  });

  // ---------- Danh sách, lọc, tìm kiếm ----------
  function cardHtml(x) {
    var tags = x.tags.length
      ? '<p class="tagline">' + x.tags.map(function (t) {
          return '<button type="button" class="tagbtn" data-tag="' + esc(t) + '">#' + esc(t) + '</button>';
        }).join('') + '</p>'
      : '';
    return '<li class="qcard" data-id="' + esc(x.id) + '">' +
      '<blockquote class="quote">' + esc(x.text) + '</blockquote>' +
      '<p class="cite">' + esc(citeText(x)) + (x.pinned ? ' · đã ghim' : '') + '</p>' +
      (x.note ? '<p class="qnote">' + esc(x.note) + '</p>' : '') +
      tags +
      '<div class="qrow">' +
        '<button type="button" data-act="copy">Chép trích dẫn</button>' +
        '<button type="button" data-act="pin" aria-pressed="' + (!!x.pinned) + '">' + (x.pinned ? 'Bỏ ghim' : 'Ghim') + '</button>' +
        '<button type="button" data-act="edit">Sửa</button>' +
        '<button type="button" data-act="del" class="danger-soft">Xóa</button>' +
      '</div></li>';
  }

  function renderTags(all) {
    var counts = {};
    all.forEach(function (x) {
      x.tags.forEach(function (t) { counts[t] = (counts[t] || 0) + 1; });
    });
    var names = Object.keys(counts).sort();
    $('#tagChips').innerHTML = names.map(function (t) {
      return '<button type="button" class="chip" aria-pressed="' + (filterTag === t) + '" data-tag="' + esc(t) + '">#' +
        esc(t) + ' ' + counts[t] + '</button>';
    }).join('');
    var options = CONCEPT_TAGS.concat(names).filter(function (t, i, arr) { return arr.indexOf(t) === i; }).sort();
    $('#tagList').innerHTML = options.map(function (t) { return '<option value="' + esc(t) + '"></option>'; }).join('');
  }

  function render() {
    var q = clean($('#search').value).toLowerCase();
    var pinnedOnly = $('#onlyPinned').checked;
    var all = live();
    var items = all
      .filter(function (x) { return !filterTag || x.tags.indexOf(filterTag) >= 0; })
      .filter(function (x) { return !pinnedOnly || x.pinned; })
      .filter(function (x) {
        if (!q) return true;
        return [x.text, x.author, x.source, x.note, x.tags.join(' ')].join(' ').toLowerCase().indexOf(q) >= 0;
      })
      .sort(function (a, b) {
        return ((b.pinned ? 1 : 0) - (a.pinned ? 1 : 0)) || (b.created - a.created);
      });
    $('#list').innerHTML = items.length
      ? items.map(cardHtml).join('')
      : '<li class="muted">Chưa có trích dẫn nào khớp.</li>';
    $('#count').textContent = items.length + ' trích dẫn' + (filterTag ? ' · thẻ #' + filterTag : '');
    renderTags(all);
  }

  function setTag(t) {
    filterTag = filterTag === t ? '' : t;
    render();
  }

  $('#list').addEventListener('click', function (e) {
    var tagBtn = e.target.closest('[data-tag]');
    if (tagBtn) { setTag(tagBtn.dataset.tag); return; }
    var btn = e.target.closest('[data-act]');
    if (!btn) return;
    var card = btn.closest('.qcard');
    var x = quotes.find(function (q) { return q.id === card.dataset.id; });
    if (!x) return;
    var act = btn.dataset.act;
    if (act === 'copy') copyQuote(x);
    if (act === 'pin') { x.pinned = !x.pinned; x.updated = Date.now(); commit(); }
    if (act === 'edit') editQuote(x);
    if (act === 'del' && confirm('Xóa trích dẫn này? Việc xóa cũng được đồng bộ.')) {
      x.deleted = true;
      x.updated = Date.now();
      commit();
    }
  });

  $('#tagChips').addEventListener('click', function (e) {
    var b = e.target.closest('[data-tag]');
    if (b) setTag(b.dataset.tag);
  });

  $('#search').addEventListener('input', render);
  $('#onlyPinned').addEventListener('change', render);

  function copyQuote(x) {
    var txt = '\u201C' + x.text + '\u201D \u2014 ' + citeText(x);
    if (!navigator.clipboard) { toast('Trình duyệt không hỗ trợ sao chép.'); return; }
    navigator.clipboard.writeText(txt).then(
      function () { toast('Đã chép trích dẫn kèm nguồn.'); },
      function () { toast('Trình duyệt chặn sao chép.'); }
    );
  }

  // ---------- Xuất và nhập ----------
  function stamp() { return new Date().toISOString().slice(0, 10); }

  $('#btnJson').addEventListener('click', function () {
    var body = JSON.stringify({ app: 'so-tay-trich-dan', version: 1, exported: new Date().toISOString(), quotes: live() }, null, 2);
    download('so-tay-' + stamp() + '.json', body, 'application/json');
  });

  $('#btnMd').addEventListener('click', function () {
    var parts = live().map(function (x) {
      var s = '> ' + x.text.replace(/\n/g, '\n> ') + '\n>\n> \u2014 ' + citeText(x) + '\n\n';
      if (x.note) s += 'Ghi chú: ' + x.note + '\n\n';
      if (x.tags.length) s += x.tags.map(function (t) { return '#' + t; }).join(' ') + '\n\n';
      return s;
    });
    download('so-tay-' + stamp() + '.md', '# Sổ tay trích dẫn\n\n' + parts.join('---\n\n'), 'text/markdown');
  });

  $('#btnImport').addEventListener('click', function () { $('#importFile').click(); });

  $('#importFile').addEventListener('change', async function (e) {
    var f = e.target.files[0];
    if (!f) return;
    try {
      var data = JSON.parse(await f.text());
      var incoming = Array.isArray(data) ? data : data.quotes;
      if (!Array.isArray(incoming)) throw new Error('format');
      var n = 0;
      incoming.forEach(function (r) {
        if (!r || !r.id || !r.text) return;
        var local = quotes.find(function (q) { return q.id === r.id; });
        if (!local) {
          quotes.push(Object.assign({ tags: [], pinned: false, deleted: false, created: Date.now(), updated: 0 }, r));
          n++;
        } else if ((r.updated || 0) > (local.updated || 0)) {
          Object.assign(local, r);
          n++;
        }
      });
      commit();
      toast('Đã nhập ' + n + ' trích dẫn mới hoặc được cập nhật.');
    } catch (err) {
      toast('File không hợp lệ. Hãy chọn file JSON đã xuất từ ứng dụng này.');
    }
    e.target.value = '';
  });

  // ---------- Đồng bộ Supabase ----------
  function cfg() { return sync && sync.url && sync.key && sync.hash ? sync : null; }

  async function codeHash(code) {
    var buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code));
    return Array.prototype.map.call(new Uint8Array(buf), function (b) {
      return b.toString(16).padStart(2, '0');
    }).join('');
  }

  function db() {
    var c = cfg();
    if (!c || !window.supabase) return null;
    if (!client || client.sig !== c.url + c.hash) {
      client = window.supabase.createClient(c.url, c.key, {
        global: { headers: { 'x-sync-code': c.hash } }
      });
      client.sig = c.url + c.hash;
    }
    return client;
  }

  function scheduleSync() {
    if (!cfg()) { setStatus('Đã lưu cục bộ'); return; }
    setStatus('Đã lưu cục bộ, chờ đồng bộ…', 'busy');
    clearTimeout(syncTimer);
    syncTimer = setTimeout(syncNow, 1500);
  }

  async function syncNow() {
    var c = cfg();
    if (!c) return;
    var sb = db();
    if (!sb) { setStatus('Không tải được Supabase. Kiểm tra mạng.', 'err'); return; }
    if (syncing) { clearTimeout(syncTimer); syncTimer = setTimeout(syncNow, 2000); return; }
    syncing = true;
    setStatus('Đang đồng bộ…', 'busy');
    try {
      // Kéo về: bản nào mới hơn (theo updated) thì thắng
      var pulled = await sb.from('quotes').select('id, payload').eq('sync_code', c.hash);
      if (pulled.error) throw pulled.error;
      (pulled.data || []).forEach(function (row) {
        var r = row.payload;
        if (!r || !r.id) return;
        var local = quotes.find(function (q) { return q.id === r.id; });
        if (!local) quotes.push(r);
        else if ((r.updated || 0) > (local.updated || 0)) Object.assign(local, r);
      });
      // Đẩy lên: gửi toàn bộ, kể cả bản xóa mềm
      var rows = quotes.map(function (q) {
        return {
          id: q.id,
          sync_code: c.hash,
          payload: q,
          updated_at: new Date(q.updated || Date.now()).toISOString()
        };
      });
      if (rows.length) {
        var pushed = await sb.from('quotes').upsert(rows, { onConflict: 'id' });
        if (pushed.error) throw pushed.error;
      }
      persist();
      render();
      setStatus('Đã đồng bộ đám mây', 'ok');
    } catch (err) {
      console.error(err);
      setStatus('Lỗi đồng bộ: ' + (err.message || 'không rõ nguyên nhân'), 'err');
    } finally {
      syncing = false;
    }
  }

  function genCode() {
    var a = new Uint8Array(18);
    crypto.getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return (b % 36).toString(36); }).join('');
  }

  var dlg = $('#syncDlg');

  $('#btnSync').addEventListener('click', function () {
    var c = sync || {};
    $('#sUrl').value = c.url || '';
    $('#sKey').value = c.key || '';
    $('#sCode').value = c.code || '';
    dlg.showModal();
  });

  $('#genCode').addEventListener('click', function () { $('#sCode').value = genCode(); });
  $('#sClose').addEventListener('click', function () { dlg.close(); });

  $('#sSave').addEventListener('click', async function () {
    if (!$('#syncForm').reportValidity()) return;
    var url = $('#sUrl').value.trim().replace(/\/+$/, '');
    var code = $('#sCode').value.trim();
    if (!/^https:\/\//.test(url)) { toast('URL phải bắt đầu bằng https://'); return; }
    if (!crypto.subtle) { toast('Đồng bộ cần mở trang qua https.'); return; }
    sync = { url: url, key: $('#sKey').value.trim(), code: code, hash: await codeHash(code) };
    localStorage.setItem(SYNC_KEY, JSON.stringify(sync));
    client = null;
    dlg.close();
    syncNow();
  });

  $('#sOff').addEventListener('click', function () {
    sync = null;
    localStorage.removeItem(SYNC_KEY);
    client = null;
    dlg.close();
    setStatus('Đã lưu cục bộ');
  });

  // ---------- Đọc PDF (chỉ trong bộ nhớ) ----------
  if (window.pdfjsLib) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
  }

  async function openPdf(file) {
    if (!window.pdfjsLib) { toast('Chưa tải được PDF.js. Kiểm tra kết nối mạng.'); return; }
    var isPdf = file && (file.type === 'application/pdf' || /\.pdf$/i.test(file.name));
    if (!isPdf) { toast('Chỉ nhận file PDF.'); return; }
    await clearPdf(true);
    try {
      var data = new Uint8Array(await file.arrayBuffer());
      pdfDoc = await pdfjsLib.getDocument({ data: data }).promise;
      var meta = await pdfDoc.getMetadata().catch(function () { return null; });
      var info = (meta && meta.info) || {};
      var year = ((info.CreationDate || '').match(/D:(\d{4})/) || [])[1] || '';
      fileMeta = { name: file.name, title: clean(info.Title), author: clean(info.Author), year: year };
      progKey = file.name + ':' + file.size;
      var prog = load(PROG_KEY, {});
      pageNum = Math.min(prog[progKey] || 1, pdfDoc.numPages);
      $('#pageCount').textContent = pdfDoc.numPages;
      $('#fileName').textContent = file.name;
      $('#drop').hidden = true;
      $('#viewer').hidden = false;
      prefillSource(false);
      await renderPage();
    } catch (err) {
      console.error(err);
      toast('Không đọc được file PDF này.');
      await clearPdf(true);
    }
  }

  async function renderPage() {
    if (!pdfDoc) return;
    var token = ++renderToken;
    var page = await pdfDoc.getPage(pageNum);
    var vp = page.getViewport({ scale: scale });
    var dpr = window.devicePixelRatio || 1;

    var canvas = $('#canvas');
    canvas.width = Math.floor(vp.width * dpr);
    canvas.height = Math.floor(vp.height * dpr);
    canvas.style.width = vp.width + 'px';
    canvas.style.height = vp.height + 'px';

    var wrap = $('#page');
    wrap.style.width = vp.width + 'px';
    wrap.style.height = vp.height + 'px';

    var tl = $('#textLayer');
    tl.innerHTML = '';
    tl.style.width = vp.width + 'px';
    tl.style.height = vp.height + 'px';

    $('#pageNo').value = pageNum;
    $('#pickBtn').hidden = true;
    pendingSel = '';

    if (renderTask) { try { renderTask.cancel(); } catch (e) { /* bỏ qua */ } }
    renderTask = page.render({ canvasContext: canvas.getContext('2d'), viewport: vp, transform: [dpr, 0, 0, dpr, 0, 0] });
    try { await renderTask.promise; }
    catch (e) { if (token !== renderToken) return; throw e; }
    if (token !== renderToken) return;

    var tc = await page.getTextContent();
    if (token !== renderToken) return;
    await pdfjsLib.renderTextLayer({ textContent: tc, container: tl, viewport: vp, textDivs: [] }).promise;

    if (progKey) {
      var p = load(PROG_KEY, {});
      p[progKey] = pageNum;
      localStorage.setItem(PROG_KEY, JSON.stringify(p));
    }
  }

  function goto(n) {
    if (!pdfDoc) return;
    pageNum = Math.max(1, Math.min(n, pdfDoc.numPages));
    renderPage();
  }

  async function clearPdf(silent) {
    renderToken++;
    try { if (pdfDoc) await pdfDoc.destroy(); } catch (e) { /* bỏ qua */ }
    pdfDoc = null;
    fileMeta = null;
    progKey = '';
    pendingSel = '';
    var c = $('#canvas');
    c.width = 0;
    c.height = 0;
    $('#textLayer').innerHTML = '';
    $('#pickBtn').hidden = true;
    $('#viewer').hidden = true;
    $('#drop').hidden = false;
    $('#pdfFile').value = '';
    if (!silent) toast('Đã xóa file PDF khỏi bộ nhớ. Các trích dẫn vẫn được giữ.');
  }

  $('#prev').addEventListener('click', function () { goto(pageNum - 1); });
  $('#next').addEventListener('click', function () { goto(pageNum + 1); });
  $('#pageNo').addEventListener('change', function (e) { goto(parseInt(e.target.value, 10) || 1); });
  $('#zoomIn').addEventListener('click', function () { scale = Math.min(3, scale + 0.25); renderPage(); });
  $('#zoomOut').addEventListener('click', function () { scale = Math.max(0.75, scale - 0.25); renderPage(); });
  $('#clearPdf').addEventListener('click', function () { clearPdf(false); });
  window.addEventListener('pagehide', function () { clearPdf(true); });

  $('#pdfFile').addEventListener('change', function (e) { openPdf(e.target.files[0]); });

  var drop = $('#drop');
  ['dragenter', 'dragover'].forEach(function (ev) {
    drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('over'); });
  });
  ['dragleave', 'drop'].forEach(function (ev) {
    drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('over'); });
  });
  drop.addEventListener('drop', function (e) { openPdf(e.dataTransfer.files[0]); });

  // Bắt đoạn bôi đen trong lớp văn bản
  document.addEventListener('selectionchange', function () {
    if (pickDown) return;
    var btn = $('#pickBtn');
    var sel = window.getSelection();
    var tl = $('#textLayer');
    if (!pdfDoc || !sel || sel.isCollapsed || !sel.anchorNode || !tl.contains(sel.anchorNode)) {
      btn.hidden = true;
      return;
    }
    var text = clean(sel.toString());
    if (!text) { btn.hidden = true; return; }
    pendingSel = text;
    var r = sel.getRangeAt(0).getBoundingClientRect();
    btn.style.left = Math.max(8, Math.min(r.left, window.innerWidth - 220)) + 'px';
    btn.style.top = Math.min(window.innerHeight - 50, r.bottom + 8) + 'px';
    btn.hidden = false;
  });

  var pick = $('#pickBtn');
  pick.addEventListener('pointerdown', function () { pickDown = true; });
  pick.addEventListener('pointerup', function () { setTimeout(function () { pickDown = false; }, 400); });
  pick.addEventListener('click', function () {
    if (!pendingSel) return;
    fillFromSelection(pendingSel, String(pageNum));
    pick.hidden = true;
    pickDown = false;
    pendingSel = '';
    var s = window.getSelection();
    if (s) s.removeAllRanges();
  });

  // ---------- Khởi tạo ----------
  window.addEventListener('online', function () { if (cfg()) syncNow(); });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && cfg()) syncNow();
  });

  function init() {
    resetForm(false);
    checkLength();
    render();
    var c = cfg();
    if (c) {
      setStatus('Đã lưu cục bộ · đang kết nối…', 'busy');
      syncNow();
    } else {
      setStatus('Đã lưu cục bộ');
    }
  }

  init();
})();
