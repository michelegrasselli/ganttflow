/* ============================================================
   GanttCT by MG — esportazione Excel (.xlsx) senza dipendenze
   Scrive a mano un file Office Open XML (archivio ZIP non
   compresso) con le attività del progetto. Le righe completate
   sono barrate e in grigio, come nel diagramma.
   ============================================================ */
window.GanttXLSX = (function () {
  'use strict';

  var LINK_LABEL = { FS: 'Inizia dopo', SS: 'Inizia con', FF: 'Finisce prima' };
  var DAY = 86400000;

  /* ----------------------------- utilità ----------------------------- */
  function pad2(n) { return String(n).padStart(2, '0'); }
  function todayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function isISO(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s); }
  /* Data ISO → numero seriale di Excel (giorni dal 30/12/1899). */
  function serial(iso) {
    var p = iso.split('-');
    return Math.round((Date.UTC(+p[0], +p[1] - 1, +p[2]) - Date.UTC(1899, 11, 30)) / DAY);
  }
  function fmtIt(iso) {
    var p = iso.split('-');
    return p[2] + '/' + p[1] + '/' + p[0];
  }
  function slug(s) {
    var out = String(s || 'progetto').normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase();
    return out || 'progetto';
  }
  function xml(s) {
    return String(s == null ? '' : s)
      .replace(/[^\x09\x0A\x0D\x20-퟿-�\uD800-􏰀-\uDFFF]/g, '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function hex(c) {
    return /^#[0-9a-fA-F]{6}$/.test(c || '') ? c.slice(1).toUpperCase() : '6366F1';
  }
  function colName(i) {
    var s = '';
    i++;
    while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); }
    return s;
  }
  function r1(v) { return Math.round((+v || 0) * 10) / 10; }
  /* Nome di foglio valido per Excel: max 31 caratteri, senza []:*?/\ e univoco. */
  function sheetName(name, used) {
    var base = String(name || 'Foglio').replace(/[\[\]:*?\/\\]/g, ' ').replace(/\s+/g, ' ').replace(/^'+|'+$/g, '').trim() || 'Foglio';
    base = base.slice(0, 31);
    var out = base, k = 2;
    while (used[out.toLowerCase()]) {
      var suf = ' (' + k++ + ')';
      out = base.slice(0, 31 - suf.length) + suf;
    }
    used[out.toLowerCase()] = true;
    return out;
  }

  /* ------------------------------ stili ------------------------------ */
  /* cellXfs fissi; dopo di essi un riempimento per ogni colore usato. */
  var XF = { title: 1, meta: 2, head: 3, text: 4, date: 5, int: 6, dec: 7, textDone: 8, dateDone: 9, intDone: 10, decDone: 11, yes: 12 };
  var XF_FIXED = 13;

  function stylesXml(colors) {
    var fills = '<fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FF1E293B"/><bgColor indexed="64"/></patternFill></fill>';
    colors.forEach(function (c) {
      fills += '<fill><patternFill patternType="solid"><fgColor rgb="FF' + c + '"/><bgColor indexed="64"/></patternFill></fill>';
    });
    var b = ' borderId="1" applyBorder="1"';
    var xfs = [
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
      '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>',
      '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>',
      '<xf numFmtId="0" fontId="3" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center"/></xf>',
      '<xf numFmtId="0" fontId="0" fillId="0" xfId="0"' + b + '/>',
      '<xf numFmtId="164" fontId="0" fillId="0" xfId="0" applyNumberFormat="1"' + b + '/>',
      '<xf numFmtId="1" fontId="0" fillId="0" xfId="0" applyNumberFormat="1"' + b + '/>',
      '<xf numFmtId="165" fontId="0" fillId="0" xfId="0" applyNumberFormat="1"' + b + '/>',
      '<xf numFmtId="0" fontId="4" fillId="0" xfId="0" applyFont="1"' + b + '/>',
      '<xf numFmtId="164" fontId="4" fillId="0" xfId="0" applyFont="1" applyNumberFormat="1"' + b + '/>',
      '<xf numFmtId="1" fontId="4" fillId="0" xfId="0" applyFont="1" applyNumberFormat="1"' + b + '/>',
      '<xf numFmtId="165" fontId="4" fillId="0" xfId="0" applyFont="1" applyNumberFormat="1"' + b + '/>',
      '<xf numFmtId="0" fontId="5" fillId="0" xfId="0" applyFont="1"' + b + '><alignment horizontal="center"/></xf>'
    ];
    colors.forEach(function (c, i) {
      xfs.push('<xf numFmtId="0" fontId="0" fillId="' + (3 + i) + '" xfId="0" applyFill="1"' + b + '/>');
    });
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="0.0"/></numFmts>' +
      '<fonts count="6">' +
      '<font><sz val="11"/><color rgb="FF0F172A"/><name val="Calibri"/><family val="2"/></font>' +
      '<font><b/><sz val="15"/><color rgb="FF0F172A"/><name val="Calibri"/><family val="2"/></font>' +
      '<font><sz val="10"/><color rgb="FF64748B"/><name val="Calibri"/><family val="2"/></font>' +
      '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>' +
      '<font><strike/><sz val="11"/><color rgb="FF94A3B8"/><name val="Calibri"/><family val="2"/></font>' +
      '<font><b/><sz val="11"/><color rgb="FF16A34A"/><name val="Calibri"/><family val="2"/></font>' +
      '</fonts>' +
      '<fills count="' + (3 + colors.length) + '">' + fills + '</fills>' +
      '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>' +
      '<border><left/><right/><top/><bottom style="thin"><color rgb="FFE2E8F0"/></bottom><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="' + xfs.length + '">' + xfs.join('') + '</cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      '</styleSheet>';
  }

  /* ------------------------------ fogli ------------------------------ */
  /* Una cella: stringa, numero, data ISO ({ date }) o colore ({ color }). */
  function Sheet(name) {
    this.name = name;
    this.rows = [];
    this.cols = [];
    this.headerRow = 0;
    this.lastCol = 0;
  }
  Sheet.prototype.add = function (cells, opts) {
    this.rows.push({ cells: cells, opts: opts || {} });
    if (cells.length > this.lastCol) this.lastCol = cells.length;
    return this.rows.length;
  };

  function cellXml(ref, v, kind, done, colorXf) {
    if (v === null || v === undefined || v === '') return '';
    if (kind === 'title') return '<c r="' + ref + '" s="' + XF.title + '" t="inlineStr"><is><t>' + xml(v) + '</t></is></c>';
    if (kind === 'meta') return '<c r="' + ref + '" s="' + XF.meta + '" t="inlineStr"><is><t xml:space="preserve">' + xml(v) + '</t></is></c>';
    if (kind === 'head') return '<c r="' + ref + '" s="' + XF.head + '" t="inlineStr"><is><t>' + xml(v) + '</t></is></c>';
    if (v && typeof v === 'object' && v.color) return '<c r="' + ref + '" s="' + colorXf(v.color) + '" t="inlineStr"><is><t>#' + v.color + '</t></is></c>';
    if (v && typeof v === 'object' && v.date) {
      if (!isISO(v.date)) return '';
      return '<c r="' + ref + '" s="' + (done ? XF.dateDone : XF.date) + '"><v>' + serial(v.date) + '</v></c>';
    }
    if (v && typeof v === 'object' && v.yes !== undefined) {
      if (!v.yes) return '<c r="' + ref + '" s="' + (done ? XF.textDone : XF.text) + '" t="inlineStr"><is><t>No</t></is></c>';
      return '<c r="' + ref + '" s="' + (v.mark ? XF.yes : (done ? XF.textDone : XF.text)) + '" t="inlineStr"><is><t>' + (v.mark ? '✓ Sì' : 'Sì') + '</t></is></c>';
    }
    if (v && typeof v === 'object' && v.dec !== undefined) {
      return '<c r="' + ref + '" s="' + (done ? XF.decDone : XF.dec) + '"><v>' + r1(v.dec) + '</v></c>';
    }
    if (typeof v === 'number') return '<c r="' + ref + '" s="' + (done ? XF.intDone : XF.int) + '"><v>' + v + '</v></c>';
    return '<c r="' + ref + '" s="' + (done ? XF.textDone : XF.text) + '" t="inlineStr"><is><t xml:space="preserve">' + xml(v) + '</t></is></c>';
  }

  function sheetXml(sh, colorXf) {
    var out = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">';
    out += '<sheetViews><sheetView workbookViewId="0"' + (sh.tabSelected ? ' tabSelected="1"' : '') + '>';
    if (sh.headerRow) {
      out += '<pane ySplit="' + sh.headerRow + '" topLeftCell="A' + (sh.headerRow + 1) + '" activePane="bottomLeft" state="frozen"/>' +
        '<selection pane="bottomLeft" activeCell="A' + (sh.headerRow + 1) + '" sqref="A' + (sh.headerRow + 1) + '"/>';
    }
    out += '</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>';
    if (sh.cols.length) {
      out += '<cols>' + sh.cols.map(function (w, i) {
        return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>';
      }).join('') + '</cols>';
    }
    out += '<sheetData>';
    sh.rows.forEach(function (row, ri) {
      var r = ri + 1;
      var o = row.opts;
      out += '<row r="' + r + '"' + (o.height ? ' ht="' + o.height + '" customHeight="1"' : '') + '>';
      row.cells.forEach(function (v, ci) {
        out += cellXml(colName(ci) + r, v, o.kind, o.done, colorXf);
      });
      out += '</row>';
    });
    out += '</sheetData>';
    if (sh.headerRow && sh.rows.length > sh.headerRow) {
      out += '<autoFilter ref="' + sh.filterRef() + '"/>';
    }
    out += '<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>' +
      '<pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/>' +
      '</worksheet>';
    return out;
  }
  Sheet.prototype.filterRef = function () {
    return 'A' + this.headerRow + ':' + colName(this.lastCol - 1) + this.rows.length;
  };

  /* ------------------------------ contenuto ------------------------------ */
  function ganttSheets(project) {
    var groups = [];
    var taskNo = 0, personNo = 0;
    function addList(list, kind) {
      (Array.isArray(list) ? list : []).forEach(function (g) {
        if (!g || typeof g !== 'object') return;
        var nodes = [g].concat(Array.isArray(g.slots) ? g.slots.filter(function (s) { return s && typeof s === 'object'; }) : []);
        groups.push({ g: g, kind: kind, no: kind === 'person' ? 'P' + (++personNo) : String(++taskNo), nodes: nodes });
      });
    }
    addList(project.tasks, 'task');
    addList(project.people, 'person');
    var nodeRef = {};
    groups.forEach(function (gr) {
      gr.nodes.forEach(function (n, i) {
        nodeRef[n.id] = gr.no + (gr.nodes.length > 1 ? ' (periodo ' + (i + 1) + ')' : '');
      });
    });
    var doneCount = groups.filter(function (gr) { return gr.g.done === true; }).length;

    var sh = new Sheet('Attività');
    sh.tabSelected = true;
    sh.cols = [7, 11, 36, 9, 9, 12, 12, 15, 18, 11, 7, 7, 7, 12, 11];
    sh.add([project.name || 'Progetto'], { kind: 'title', height: 22 });
    sh.add(['Diagramma di Gantt  ·  ' + taskNo + ' attività' +
      (personNo ? '  ·  ' + personNo + (personNo === 1 ? ' persona' : ' persone') : '') +
      '  ·  completate ' + doneCount + ' di ' + groups.length +
      '  ·  esportato il ' + fmtIt(todayISO()) + ' da GanttCT by MG'], { kind: 'meta' });
    sh.add([]);
    sh.add(['N.', 'Tipo', 'Nome', 'Periodo', 'Giorni', 'Inizio', 'Fine', 'Vincolo', 'Collegata a', 'Offset (gg)', 'Sab', 'Dom', 'Fest', 'Completata', 'Colore'], { kind: 'head', height: 20 });
    sh.headerRow = 4;
    groups.forEach(function (gr) {
      var g = gr.g;
      var done = g.done === true;
      gr.nodes.forEach(function (n, i) {
        var pred = n.predecessorId && nodeRef[n.predecessorId] ? nodeRef[n.predecessorId] : '';
        sh.add([
          gr.kind === 'person' ? gr.no : +gr.no,
          gr.kind === 'person' ? 'Persona' : 'Attività',
          g.name || '',
          (i + 1) + '/' + gr.nodes.length,
          parseInt(n.duration, 10) || null,
          { date: n.start },
          { date: n.end },
          pred ? (LINK_LABEL[n.link] || LINK_LABEL.FS) : '',
          /^\d+$/.test(pred) ? +pred : pred,
          pred ? (parseInt(n.lag, 10) || 0) : '',
          { yes: g.countSat === true },
          { yes: g.countSun === true },
          { yes: g.countHol === true },
          { yes: done, mark: true },
          { color: hex(g.color) }
        ], { done: done });
      });
    });
    var out = [sh];

    var hidden = Array.isArray(project.hiddenRanges) ? project.hiddenRanges : [];
    var custom = Array.isArray(project.customHolidays) ? project.customHolidays : [];
    if (hidden.length || custom.length) {
      var cal = new Sheet('Calendario');
      cal.cols = [20, 13, 13, 36];
      cal.add(['Calendario personalizzato'], { kind: 'title', height: 22 });
      cal.add(['Periodi nascosti dal diagramma e giorni rossi aggiunti al calendario'], { kind: 'meta' });
      cal.add([]);
      cal.add(['Tipo', 'Dal', 'Al', 'Nome'], { kind: 'head', height: 20 });
      cal.headerRow = 4;
      hidden.forEach(function (r) {
        if (r && isISO(r.start) && isISO(r.end)) cal.add(['Periodo nascosto', { date: r.start }, { date: r.end }, '']);
      });
      custom.forEach(function (d) {
        if (d && isISO(d.date)) cal.add(['Giorno rosso', { date: d.date }, { date: d.date }, d.name || '']);
      });
      out.push(cal);
    }
    return out;
  }

  function cycleSheets(project) {
    var list = Array.isArray(project.sheets) ? project.sheets : [];
    var names = {};
    list.forEach(function (s) { if (s) names[s.id] = s.name; });
    var used = {};
    var out = list.filter(Boolean).map(function (page, pi) {
      var tasks = Array.isArray(page.tasks) ? page.tasks.filter(function (t) { return t && typeof t === 'object'; }) : [];
      var pos = {};
      tasks.forEach(function (t, i) { pos[t.id] = i + 1; });
      var ct = 0;
      tasks.forEach(function (t) { if (+t.end > ct) ct = +t.end; });
      var doneCount = tasks.filter(function (t) { return t.done === true; }).length;
      var sh = new Sheet(sheetName(page.name || 'Pagina ' + (pi + 1), used));
      sh.tabSelected = pi === 0;
      sh.cols = [7, 36, 11, 11, 11, 15, 12, 11, 22, 12, 11];
      sh.add([(project.name || 'Stima tempo ciclo') + '  ·  ' + (page.name || 'Pagina ' + (pi + 1))], { kind: 'title', height: 22 });
      sh.add(['Stima tempo ciclo  ·  ' + tasks.length + ' attività  ·  tempo ciclo ' + r1(ct) + ' s' +
        '  ·  completate ' + doneCount + ' di ' + tasks.length +
        '  ·  esportato il ' + fmtIt(todayISO()) + ' da GanttCT by MG'], { kind: 'meta' });
      sh.add([]);
      sh.add(['N.', 'Nome', 'Durata (s)', 'Inizio (s)', 'Fine (s)', 'Vincolo', 'Collegata a', 'Offset (s)', 'Pagina importata', 'Completata', 'Colore'], { kind: 'head', height: 20 });
      sh.headerRow = 4;
      tasks.forEach(function (t, i) {
        var done = t.done === true;
        var p = t.predecessorId ? pos[t.predecessorId] : 0;
        sh.add([
          i + 1,
          t.name || '',
          { dec: t.duration },
          { dec: t.start },
          { dec: t.end },
          p ? (LINK_LABEL[t.link] || LINK_LABEL.FS) : '',
          p || '',
          p ? { dec: t.lag } : '',
          t.sourceSheetId && names[t.sourceSheetId] ? names[t.sourceSheetId] : '',
          { yes: done, mark: true },
          { color: hex(t.color) }
        ], { done: done });
      });
      return sh;
    });
    if (!out.length) {
      var empty = new Sheet('Tempo ciclo');
      empty.tabSelected = true;
      empty.add([project.name || 'Stima tempo ciclo'], { kind: 'title' });
      empty.add(['Nessuna pagina nel progetto'], { kind: 'meta' });
      out.push(empty);
    }
    return out;
  }

  /* ------------------------------ ZIP ------------------------------ */
  var CRC_TABLE = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(bytes) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  /* Archivio ZIP con file memorizzati senza compressione (metodo 0). */
  function zip(files) {
    var enc = new TextEncoder();
    var now = new Date();
    var dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    var dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    var chunks = [], central = [], offset = 0;
    function u16(v) { return [v & 255, (v >>> 8) & 255]; }
    function u32(v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; }
    files.forEach(function (f) {
      var name = enc.encode(f.name);
      var data = enc.encode(f.data);
      var crc = crc32(data);
      var common = [].concat(u16(20), u16(0x0800), u16(0), u16(dosTime), u16(dosDate),
        u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0));
      var local = new Uint8Array([].concat(u32(0x04034b50), common));
      chunks.push(local, name, data);
      central.push(new Uint8Array([].concat(u32(0x02014b50), u16(20), common,
        u16(0), u16(0), u16(0), u32(0), u32(offset))), name);
      offset += local.length + name.length + data.length;
    });
    var cdSize = 0;
    central.forEach(function (c) { cdSize += c.length; });
    var end = new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length),
      u32(cdSize), u32(offset), u16(0)));
    return new Blob(chunks.concat(central, [end]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  /* ------------------------------ cartella ------------------------------ */
  function build(project) {
    project = project || {};
    var sheets = project.type === 'cycle' ? cycleSheets(project) : ganttSheets(project);
    var colors = [], colorIdx = {};
    function colorXf(c) {
      if (colorIdx[c] === undefined) { colorIdx[c] = colors.length; colors.push(c); }
      return XF_FIXED + colorIdx[c];
    }
    var sheetFiles = sheets.map(function (sh, i) {
      return { name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: sheetXml(sh, colorXf) };
    });
    var title = project.name || 'Progetto';
    var created = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    var defined = sheets.map(function (sh, i) {
      if (!sh.headerRow || sh.rows.length <= sh.headerRow) return '';
      var ref = sh.filterRef().split(':').map(function (c) { return c.replace(/^([A-Z]+)(\d+)$/, '$$$1$$$2'); }).join(':');
      return '<definedName name="_xlnm._FilterDatabase" localSheetId="' + i + '" hidden="1">\'' +
        xml(sh.name.replace(/'/g, "''")) + '\'!' + ref + '</definedName>';
    }).join('');
    var files = [
      { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        sheets.map(function (sh, i) {
          return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
        }).join('') +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
        '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' +
        '</Types>' },
      { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
        '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>' +
        '</Relationships>' },
      { name: 'docProps/core.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
        '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ' +
        'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" ' +
        'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
        '<dc:title>' + xml(title) + '</dc:title><dc:creator>GanttCT by MG</dc:creator>' +
        '<dcterms:created xsi:type="dcterms:W3CDTF">' + created + '</dcterms:created>' +
        '<dcterms:modified xsi:type="dcterms:W3CDTF">' + created + '</dcterms:modified>' +
        '</cp:coreProperties>' },
      { name: 'docProps/app.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
        '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>GanttCT by MG</Application></Properties>' },
      { name: 'xl/workbook.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<bookViews><workbookView activeTab="0"/></bookViews><sheets>' +
        sheets.map(function (sh, i) {
          return '<sheet name="' + xml(sh.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>';
        }).join('') + '</sheets>' +
        (defined ? '<definedNames>' + defined + '</definedNames>' : '') +
        '</workbook>' },
      { name: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        sheets.map(function (sh, i) {
          return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>';
        }).join('') +
        '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
        '</Relationships>' }
    ];
    files = files.concat(sheetFiles);
    files.push({ name: 'xl/styles.xml', data: stylesXml(colors) });
    return zip(files);
  }

  function download(project) {
    var blob = build(project);
    var filename = slug(project && project.name) + (project && project.type === 'cycle' ? '-tempo-ciclo-' : '-') + todayISO() + '.xlsx';
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 2000);
    return filename;
  }

  return { build: build, download: download };
})();
