/*
 * مقرأة دار السعادة — سيرفر الشيت (ملف واحد)
 *
 * الإعداد مرة واحدة بالترتيب:
 *   1) setup()      ينشئ الجداول والعناوين الناقصة، ومايمسّحش أي بيانات موجودة
 *   2) selfTest()   يعمل جداول تجربة باسم "اختبار ..." ويجرب كل حاجة، وبعدين يمسحها
 *   3) نشر Web app جديد (Execute as: Me، Who has access: Anyone)
 *
 * كل رد فيه الإصدار v. كل الطلبات بتعدي على جدول ROUTES تحت.
 * الكلمات السرية والأكواد والتوكنات ماتتسجلش في أي جدول ولا في الرد (غير التوكن نفسه عند الدخول).
 */

var VERSION = 'server-2026-12-31-1';

// ---------- إعدادات ----------
var TZ = 'Africa/Cairo';
var DBG = [];
var TESTING = false;                 // selfTest بيقلبها true وهو شغال بس
var TEST_PREFIX = 'اختبار ';         // كل جداول التجربة بتبدأ بيها
var TOKEN_HOURS = 12;
var MAX_TRIES = 5;
var LOCK_MINUTES = 15;
var SETUP_MINUTES = 30;
var MIN_PASS = 6;
var MAX_PASS = 200;
var SESSION_DAYS = [0, 3];           // الأحد والأربع
var SESSION_END = '20:00';
var ROLE_SUP = 'مسئول';
var ROLE_TEACHER = 'شيخ';
var STATUS_OK = 'مفعل';
var STATUS_BLOCKED = 'موقوف';
var ATT_CODES = ['ح', 'غ', 'ب'];
var ISO = /^\d{4}-\d{2}-\d{2}$/;

var DIGITS = ['١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩', '١٠'];
var GROUP_TABS = DIGITS.map(function (d) { return 'المجموعة ' + d; });

var TAB = {
  ALLOWED: 'المسموح لهم',
  ATT: 'حضور المنصة',
  REQ: 'طلبات الدخول',
  MSG: 'رسائل',
  HIST: 'سجل الطالب',
  LOG: 'سجل المنصة'
};

// ---------- العناوين ----------
var ALLOWED_HEAD = ['الاسم', 'الدور', 'المجموعة', 'الهاش', 'الملح', 'الحالة', 'تاريخ الإضافة', 'الإيميل', 'كود مؤقت'];
var REQ_HEAD = ['الاسم', 'المجموعة', 'الوقت', 'الإيميل', 'الهاش', 'الملح'];
var MSG_HEAD = ['الوقت', 'من', 'إلى', 'المجموعة', 'النص', 'الحالة'];
var LOG_HEAD = ['الوقت', 'الإجراء', 'من', 'النتيجة', 'الإصدار'];
var HIST_HEAD = ['التاريخ', 'الاسم', 'الأجزاء', 'سورة الحفظ', 'من آية', 'إلى آية', 'درجة الحفظ',
  'سورة المراجعة', 'من آية', 'إلى آية', 'درجة المراجعة', 'السلوك', 'الإجمالي', 'التقدير', 'ملاحظات',
  'من سورة(قديم)', 'إلى سورة(قديم)', 'الشيخ/المعلم', 'المجموعة', 'الوقت', 'الحضور'];
var GROUP_HEAD = ['م', 'الاسم', 'الأجزاء', 'السورة الحالية', 'الحفظ/10', 'الحضور/2', 'السلوك/10', 'الإجمالي', 'التقدير', 'ملاحظات']
  .concat(['', '', '', '', '', '', '', ''])
  .concat(['حفظ: السورة', 'حفظ: من آية', 'حفظ: إلى آية', 'مراجعة: السورة', 'مراجعة: من آية', 'مراجعة: إلى آية', 'المراجعة/10']);

// ---------- أماكن الأعمدة ----------
// جداول المجموعات: أماكن ثابتة زي التقرير (A..J و S..Y)
var GCOL = {
  num: 1, name: 2, parts: 3, surah: 4, hifz: 5, suluk: 7, total: 8, grade: 9, notes: 10,
  hSurah: 19, hFrom: 20, hTo: 21, mSurah: 22, mFrom: 23, mTo: 24, murajaa: 25
};
// سجل الطالب: أماكن ثابتة (فيه عناوين مكررة)
var HC = {
  date: 1, name: 2, parts: 3, hSurah: 4, hFrom: 5, hTo: 6, hifz: 7, mSurah: 8, mFrom: 9, mTo: 10,
  murajaa: 11, suluk: 12, total: 13, grade: 14, notes: 15, from: 16, to: 17, teacher: 18, tab: 19, ts: 20, att: 21
};
var AC = {name: 'الاسم', role: 'الدور', group: 'المجموعة', hash: 'الهاش', salt: 'الملح', status: 'الحالة',
  added: 'تاريخ الإضافة', email: 'الإيميل', code: 'كود مؤقت'};
var RC = {name: 'الاسم', group: 'المجموعة', when: 'الوقت', email: 'الإيميل', hash: 'الهاش', salt: 'الملح'};
var MC = {when: 'الوقت', from: 'من', to: 'إلى', group: 'المجموعة', text: 'النص', status: 'الحالة'};

// قواعد كتابة درجات الطالب في جدول المجموعة
var CELL_SPEC = {
  parts: ['text', 200], surah: ['text', 60], hSurah: ['text', 60], hFrom: ['text', 20], hTo: ['text', 20],
  mSurah: ['text', 60], mFrom: ['text', 20], mTo: ['text', 20],
  hifz: ['score'], murajaa: ['score'], suluk: ['score'], notes: ['text', 2000]
};

// ---------- أدوات عامة ----------
function SrvErr(code, extra) { this.code = code; this.extra = extra || {}; }
SrvErr.prototype = Object.create(Error.prototype);

function fail(code, extra) {
  var o = {ok: false, error: code};
  Object.keys(extra || {}).forEach(function (k) { o[k] = extra[k]; });
  return o;
}

function txtOf(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  if (v === null || v === undefined) return '';
  return String(v).trim();
}
function squash(v) { return txtOf(v).replace(/\s+/g, ' ').trim(); }
function normRole(v) { return squash(v).replace(/[ً-ْ]/g, '').replace(/[ؤئ]/g, 'و'); }
function numOf(v) {
  if (v === '' || v === null || v === undefined) return '';
  var n = Number(v);
  return isFinite(n) ? n : '';
}
function round1(n) { return Math.round(n * 10) / 10; }
function nowStr() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm'); }
function today() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }

function cleanName(v) {
  var s = squash(v);
  if (!s || s.length > 60) throw new SrvErr('bad_input', {field: 'name'});
  return s;
}
function isoIn(v) {
  var s = squash(v);
  if (!ISO.test(s)) throw new SrvErr('bad_input', {field: 'date'});
  return s;
}
function textIn(v, max) {
  var s = squash(v);
  if (s.length > max) throw new SrvErr('bad_input', {field: 'text'});
  return s;
}
function msgIn(v) {
  var s = txtOf(v).replace(/\r/g, '').trim();
  if (!s || s.length > 2000) throw new SrvErr('bad_input', {field: 'text'});
  return s;
}
function scoreIn(v) {
  if (v === '' || v === null || v === undefined) return '';
  var n = Number(v);
  if (!isFinite(n) || n < 0 || n > 10) throw new SrvErr('bad_input', {field: 'score'});
  return n;
}
function codeIn(v) {
  var s = squash(v);
  if (s === '') return '';
  if (ATT_CODES.indexOf(s) < 0) throw new SrvErr('bad_input', {field: 'code'});
  return s;
}
function passIn(v) {
  var s = String(v === null || v === undefined ? '' : v);
  if (s.length < MIN_PASS) throw new SrvErr('short');
  if (s.length > MAX_PASS) throw new SrvErr('bad_input', {field: 'pass'});
  return s;
}
function emailIn(v) {
  var s = squash(v);
  if (!s) return '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) || s.length > 120) throw new SrvErr('bad_input', {field: 'email'});
  return s;
}
function entryList(v) {
  if (!Array.isArray(v) || v.length < 1 || v.length > 60) throw new SrvErr('bad_input', {field: 'entries'});
  return v;
}
function validTab(tab) {
  var t = squash(tab);
  if (GROUP_TABS.indexOf(t) < 0) throw new SrvErr('bad_input', {field: 'tab'});
  return t;
}
function groupAccess(ctx, tab) {
  var t = validTab(tab);
  if (ctx.me.role !== 'sup' && ctx.me.tab !== t) throw new SrvErr('forbidden');
  return t;
}

function sha(text) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}
function newSalt() { return Utilities.getUuid().replace(/-/g, ''); }
function hashPass(salt, pass) { return sha(salt + '|' + pass); }
function readJson(raw) {
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}
function mailTo(to, subject, body) {
  if (!to) return false;
  try { MailApp.sendEmail(to, subject, body); return true; } catch (e) { return false; }
}

function gradeOf(t) {
  if (t === '' || t === null || t === undefined) return '';
  if (t >= 9) return 'ممتاز';
  if (t >= 8) return 'جيد جداً';
  if (t >= 6.5) return 'جيد';
  if (t >= 5) return 'مقبول';
  return 'يحتاج مراجعة';
}
function calcTotal(h, m, s) {
  var a = [h, m, s].filter(function (x) { return typeof x === 'number'; });
  if (!a.length) return '';
  return round1(a.reduce(function (p, c) { return p + c; }, 0) / a.length);
}

// ---------- الجداول ----------
function realTab(name) { return TESTING ? TEST_PREFIX + name : name; }
function hasTab(name) { return !!SpreadsheetApp.getActiveSpreadsheet().getSheetByName(realTab(name)); }
function sh(name) {
  var s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(realTab(name));
  if (!s) throw new SrvErr('setup_needed', {tab: name});
  return s;
}

// كتابة خلية: النص بيتكتب كنص (عشان الأكواد والتواريخ ماتتحولش)
function setCell(s, r, c, v) {
  var rg = s.getRange(r, c);
  if (typeof v === 'string' && v !== '') { rg.setNumberFormat('@'); rg.setValue(v); }
  else rg.setValue(v);
}
function same(a, b) {
  if (typeof b === 'number') return a !== '' && Number(a) === b;
  return squash(a) === squash(b === null || b === undefined ? '' : b);
}
function colsOf(s, map) {
  var lastCol = Math.max(1, s.getLastColumn());
  var head = s.getRange(1, 1, 1, lastCol).getValues()[0].map(squash);
  var out = {};
  Object.keys(map).forEach(function (k) {
    var i = head.indexOf(map[k]);
    if (i < 0) throw new SrvErr('setup_needed', {tab: s.getName()});
    out[k] = i + 1;
  });
  return out;
}
function rowsOf(s, cols) {
  var data = s.getDataRange().getValues();
  var out = [];
  for (var i = 1; i < data.length; i++) {
    var o = {_r: i + 1};
    Object.keys(cols).forEach(function (k) { o[k] = data[i][cols[k] - 1]; });
    out.push(o);
  }
  return out;
}
// يكتب قيم في صف ويقرأها تاني ويقارن. الاختلافات بترجع في mism
function putRow(s, row, cols, changes, mism, tag) {
  Object.keys(changes).forEach(function (k) {
    if (!cols[k]) throw new SrvErr('setup_needed', {tab: s.getName()});
    setCell(s, row, cols[k], changes[k]);
  });
  Object.keys(changes).forEach(function (k) {
    var got = s.getRange(row, cols[k]).getValue();
    if (!same(got, changes[k])) mism.push({tag: tag, field: k});
  });
}
function appendRecord(s, cols, obj) {
  var r = s.getLastRow() + 1;
  var mism = [];
  putRow(s, r, cols, obj, mism, 'add');
  if (mism.length) throw new SrvErr('save_failed');
  return r;
}
function removeRows(s, col, name) {
  var data = s.getDataRange().getValues();
  for (var i = data.length - 1; i >= 1; i--) {
    if (squash(data[i][col - 1]) === name) s.deleteRow(i + 1);
  }
}

// جدول المسموح لهم
function allowedTable() {
  var s = sh(TAB.ALLOWED);
  var cols = colsOf(s, AC);
  var rows = rowsOf(s, cols).map(function (r) { r.name = squash(r.name); return r; })
    .filter(function (r) { return r.name; });
  return {sh: s, cols: cols, rows: rows};
}
function pickRow(rows, name) {
  for (var i = 0; i < rows.length; i++) if (rows[i].name === name) return rows[i];
  return null;
}
function roleOf(rec) { return normRole(rec.role) === normRole(ROLE_SUP) ? 'sup' : 'teacher'; }
function isBlocked(rec) { return squash(rec.status).indexOf(STATUS_BLOCKED) >= 0; }
function teacherOf(tab) {
  var t = allowedTable();
  var r = t.rows.filter(function (x) { return squash(x.group) === tab && roleOf(x) === 'teacher'; })[0];
  return r ? r.name : '';
}

// ---------- شكل جدول المجموعة الحقيقي ----------
// صفوف ١-٣ عناوين، صف ٤ عناوين الأعمدة، وبعده الطلاب، وبعدهم عنوان كشف الحضور وجدوله
// (صفوفه معمولة بمعادلات بتشاور على صفوف الطلاب). الكود بيدوّر على الأماكن دي بدل ما يفترض.
var NUMLIKE = /^[0-9\u0660-\u0669]+$/;
function groupLayout(s) {
  var last = s.getLastRow();
  var data = last ? s.getRange(1, 1, last, 2).getValues() : [];
  var lay = {head: 0, end: 0, rows: [], blanks: [], lastStudent: 0, boundary: 0, matHead: 0, matLast: 0};
  for (var i = 0; i < Math.min(data.length, 15); i++) {
    if (squash(data[i][1]) === 'الاسم') { lay.head = i + 1; break; }
  }
  if (!lay.head) return lay;
  var end = data.length;
  for (var j = lay.head; j < data.length; j++) {
    var a = squash(data[j][0]), b = squash(data[j][1]);
    if (b === 'الاسم' || (!b && a && !NUMLIKE.test(a))) { lay.boundary = j + 1; end = j; break; }
  }
  lay.end = end;
  lay.lastStudent = lay.head;
  for (var k = lay.head; k < end; k++) {
    if (squash(data[k][1])) { lay.rows.push(k + 1); lay.lastStudent = k + 1; }
    else lay.blanks.push(k + 1);
  }
  if (lay.boundary) {
    for (var m = lay.boundary - 1; m < data.length; m++) {
      if (squash(data[m][1]) === 'الاسم') { lay.matHead = m + 1; break; }
    }
    if (lay.matHead) lay.matLast = Math.max(lay.matHead, last);
  }
  return lay;
}

// جدول المجموعة (الطلاب الحاليين)
function groupRecs(tab) {
  var s = sh(tab);
  var lay = groupLayout(s);
  if (!lay.head) throw new SrvErr('setup_needed', {tab: tab});
  if (!lay.rows.length) return [];
  var vals = s.getRange(1, 1, lay.end, GCOL.murajaa).getValues();
  return lay.rows.map(function (r) {
    var o = {_r: r};
    Object.keys(GCOL).forEach(function (k) { o[k] = vals[r - 1][GCOL[k] - 1]; });
    o.name = squash(o.name);
    return o;
  });
}

function matrixFormulas(s, r, row) {
  s.getRange(row, 1).setFormula('=$A' + r);
  s.getRange(row, 2).setFormula('=IF($B' + r + '="","",$B' + r + ')');
}
// يضيف سطر طالب جديد (ويطلع له سطر في جدول الحضور اللي تحته لو موجود). بيرجّع رقم الصف
function addStudentRow(s) {
  var lay = groupLayout(s);
  if (!lay.head) throw new SrvErr('setup_needed', {tab: s.getName()});
  if (lay.blanks.length) return lay.blanks[0];
  var r = lay.lastStudent + 1;
  if (!lay.boundary) return r;
  if (!lay.matHead) throw new SrvErr('layout_unexpected', {tab: s.getName()});
  var ncols = Math.max(s.getLastColumn(), 18);
  var prev = lay.matLast > lay.matHead ? lay.matLast : 0;
  if (prev && !/^=\$?A\$?\d+$/.test(s.getRange(prev, 1).getFormula())) {
    throw new SrvErr('layout_unexpected', {tab: s.getName()});
  }
  s.insertRowAfter(lay.lastStudent);
  var row = lay.matLast + 2;
  if (prev) {
    var src = s.getRange(prev + 1, 1, 1, ncols);
    var formulas = src.getFormulas()[0];
    src.copyTo(s.getRange(row, 1, 1, ncols));
    formulas.forEach(function (f, i) { if (!f) s.getRange(row, i + 1).clearContent(); });
  } else {
    ['O', 'P', 'Q'].forEach(function (col, i) {
      s.getRange(row, 15 + i).setFormula('=COUNTIF($C' + row + ':$M' + row + ',"' + ATT_CODES[i] + '")');
    });
  }
  matrixFormulas(s, r, row);
  return r;
}
// يشيل سطر طالب (وسطره في جدول الحضور الأول عشان المعادلات ماتبوظش)
function removeStudentRow(s, r) {
  var lay = groupLayout(s);
  if (lay.matHead && lay.matLast > lay.matHead) {
    var fs = s.getRange(lay.matHead + 1, 1, lay.matLast - lay.matHead, 1).getFormulas();
    var hit = -1;
    for (var i = 0; i < fs.length; i++) {
      if (fs[i][0].replace(/\$/g, '') === '=A' + r) { hit = i; break; }
    }
    if (hit < 0) throw new SrvErr('layout_unexpected', {tab: s.getName()});
    s.deleteRow(lay.matHead + 1 + hit);
  }
  s.deleteRow(r);
}
function setFormulas(s, r) {
  s.getRange(r, GCOL.total).setFormula('=IF(COUNT(E' + r + ',Y' + r + ',G' + r + ')=0,"",ROUND(AVERAGE(E' + r + ',Y' + r + ',G' + r + '),1))');
  s.getRange(r, GCOL.grade).setFormula('=IF(H' + r + '="","",IF(H' + r + '>=9,"ممتاز",IF(H' + r + '>=8,"جيد جداً",IF(H' + r + '>=6.5,"جيد",IF(H' + r + '>=5,"مقبول","يحتاج مراجعة")))))');
}

// جدول الحضور: A الاسم، B المجموعة، والأعمدة بعد كده تواريخ
function attTable() {
  var s = sh(TAB.ATT);
  var lastCol = Math.max(2, s.getLastColumn());
  var head = s.getRange(1, 1, 1, lastCol).getValues()[0];
  var dateCols = {};
  for (var c = 3; c <= lastCol; c++) {
    var iso = squash(head[c - 1]);
    if (ISO.test(iso)) dateCols[iso] = c;
  }
  var data = s.getDataRange().getValues();
  var rows = [];
  for (var i = 1; i < data.length; i++) {
    rows.push({_r: i + 1, name: squash(data[i][0]), group: squash(data[i][1]), raw: data[i]});
  }
  return {sh: s, dateCols: dateCols, rows: rows};
}
function attSet(tab, name, iso, code, mism) {
  var at = attTable();
  var s = at.sh;
  var row = at.rows.filter(function (x) { return x.name === name && x.group === tab; })[0];
  var r;
  if (row) r = row._r;
  else {
    r = s.getLastRow() + 1;
    setCell(s, r, 1, name);
    setCell(s, r, 2, tab);
  }
  var col = at.dateCols[iso];
  if (!col) {
    col = Math.max(s.getLastColumn(), 2) + 1;
    setCell(s, 1, col, iso);
  }
  setCell(s, r, col, code);
  if (!same(s.getRange(r, col).getValue(), code)) mism.push({name: name, field: 'att', tag: iso});
  return r;
}
function attCodeOf(tab, name, iso) {
  var at = attTable();
  var row = at.rows.filter(function (x) { return x.name === name && x.group === tab; })[0];
  var col = at.dateCols[iso];
  if (!row || !col) return '';
  return squash(row.raw[col - 1]);
}

// سجل الطالب
function histAll() {
  var s = sh(TAB.HIST);
  var data = s.getDataRange().getValues();
  var out = [];
  var textKeys = ['name', 'parts', 'hSurah', 'hFrom', 'hTo', 'mSurah', 'mFrom', 'mTo', 'grade', 'notes', 'from', 'to', 'teacher', 'tab', 'ts', 'att'];
  var numKeys = ['hifz', 'murajaa', 'suluk', 'total'];
  for (var i = 1; i < data.length; i++) {
    var row = data[i];
    var date = squash(row[HC.date - 1]);
    if (!ISO.test(date)) continue;
    var o = {date: date};
    textKeys.forEach(function (k) { o[k] = squash(row[HC[k] - 1]); });
    numKeys.forEach(function (k) { o[k] = numOf(row[HC[k] - 1]); });
    out.push(o);
  }
  return out;
}
function histAppend(o) {
  var s = sh(TAB.HIST);
  var r = s.getLastRow() + 1;
  var mism = [];
  Object.keys(HC).forEach(function (k) {
    if (o[k] !== undefined) setCell(s, r, HC[k], o[k]);
  });
  if (!same(s.getRange(r, HC.name).getValue(), o.name)) mism.push({name: o.name, field: 'history'});
  return mism;
}
function histRemove(tab, name, iso) {
  var s = sh(TAB.HIST);
  var data = s.getDataRange().getValues();
  for (var i = data.length - 1; i >= 1; i--) {
    if (squash(data[i][HC.date - 1]) === iso && squash(data[i][HC.name - 1]) === name && squash(data[i][HC.tab - 1]) === tab) {
      s.deleteRow(i + 1);
    }
  }
}

// رسائل
function msgAppend(from, to, group, text) {
  var s = sh(TAB.MSG);
  appendRecord(s, colsOf(s, MC), {when: nowStr(), from: from, to: to, group: group, text: text, status: 'جديد'});
}

// ---------- الدخول والجلسات ----------
function lockKey(name) { return 'lock:' + name; }
function issueToken(name) {
  var tok = Utilities.getUuid() + Utilities.getUuid().replace(/-/g, '');
  var props = PropertiesService.getScriptProperties();
  var all = props.getProperties();
  Object.keys(all).forEach(function (k) {
    if (k.indexOf('tok:') !== 0) return;
    var st = readJson(all[k]);
    if (!st || st.exp < Date.now()) props.deleteProperty(k);
  });
  props.setProperty('tok:' + sha(tok), JSON.stringify({name: name, exp: Date.now() + TOKEN_HOURS * 3600000}));
  return tok;
}
// من بيتصل بالتوكن: الدور والمجموعة بيتقروا من الشيت كل مرة
function who(token) {
  var tok = String(token || '');
  if (tok.length < 20) return null;
  var props = PropertiesService.getScriptProperties();
  var key = 'tok:' + sha(tok);
  var st = readJson(props.getProperty(key));
  if (!st) return null;
  if (st.exp < Date.now()) { props.deleteProperty(key); return null; }
  var rec = pickRow(allowedTable().rows, squash(st.name));
  if (!rec || isBlocked(rec)) return null;
  var role = roleOf(rec);
  return {name: rec.name, role: role, tab: role === 'sup' ? '' : squash(rec.group)};
}
function issueFor(name) {
  var rec = pickRow(allowedTable().rows, name);
  var role = roleOf(rec);
  return {token: issueToken(name), name: rec.name, role: role, tab: role === 'sup' ? '' : squash(rec.group)};
}
function dupOp(opId) {
  if (!opId) return false;
  return !!CacheService.getScriptCache().get('op:' + opId);
}
function markOp(opId) {
  if (opId) CacheService.getScriptCache().put('op:' + opId, '1', 21600);
}

// ---------- سجل التطبيق (من غير أي كلمة سر أو كود أو توكن) ----------
function audit(action, who, result) {
  try {
    var s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(realTab(TAB.LOG));
    if (!s) return;
    var r = s.getLastRow() + 1;
    setCell(s, r, 1, nowStr());
    setCell(s, r, 2, action);
    setCell(s, r, 3, who || '');
    setCell(s, r, 4, result);
    setCell(s, r, 5, VERSION);
  } catch (e) { /* السجل مايوقفش الشغل */ }
}

// ---------- الدوال (كل action) ----------
function ping() {
  var groups = GROUP_TABS.filter(hasTab).map(function (tab) {
    return {tab: tab, label: tab, teacher: teacherOf(tab), students: groupRecs(tab).length};
  });
  var owners = allowedTable().rows.filter(function (r) { return roleOf(r) === 'sup' && squash(r.hash); }).length;
  return {groups: groups, today: today(), ownerExists: owners > 0};
}

function meRoute(p, ctx) { return {name: ctx.me.name, role: ctx.me.role, tab: ctx.me.tab}; }

function logout(p) {
  var tok = String(p.token || '');
  if (tok) PropertiesService.getScriptProperties().deleteProperty('tok:' + sha(tok));
  return {};
}

function login(p) {
  var name = cleanName(p.name);
  var code = String(p.code === null || p.code === undefined ? '' : p.code);
  if (code.length > MAX_PASS) throw new SrvErr('bad_input', {field: 'code'});
  var rec = pickRow(allowedTable().rows, name);
  if (!rec) throw new SrvErr('not_allowed');
  if (isBlocked(rec)) throw new SrvErr('blocked');
  if (!squash(rec.hash)) throw new SrvErr('needs_setup');
  var props = PropertiesService.getScriptProperties();
  var key = lockKey(name);
  var st = readJson(props.getProperty(key)) || {n: 0, until: 0};
  if (st.until > Date.now()) throw new SrvErr('locked');
  if (hashPass(squash(rec.salt), code) === squash(rec.hash)) {
    props.deleteProperty(key);
    return issueFor(name);
  }
  var n = (st.n || 0) + 1;
  if (n >= MAX_TRIES) {
    props.setProperty(key, JSON.stringify({n: 0, until: Date.now() + LOCK_MINUTES * 60000}));
    throw new SrvErr('locked');
  }
  props.setProperty(key, JSON.stringify({n: n, until: 0}));
  throw new SrvErr('bad_code', {tries: n});
}

function requestAccess(p) {
  var name = cleanName(p.name);
  var tab = validTab(p.tab);
  var pass = passIn(p.pass);
  var email = emailIn(p.email);
  var s = sh(TAB.REQ);
  var cols = colsOf(s, RC);
  removeRows(s, cols.name, name);
  var salt = newSalt();
  appendRecord(s, cols, {name: name, group: tab, when: nowStr(), email: email, hash: hashPass(salt, pass), salt: salt});
  return {};
}

function startSetup(p) {
  var name = cleanName(p.name);
  var t = allowedTable();
  var rec = pickRow(t.rows, name);
  if (!rec) throw new SrvErr('not_allowed');
  if (squash(rec.hash)) throw new SrvErr('has_pass');
  var code = String(100000 + Math.floor(Math.random() * 900000));
  var mism = [];
  putRow(t.sh, rec._r, t.cols, {code: code}, mism, 'setup');
  if (mism.length) throw new SrvErr('save_failed');
  PropertiesService.getScriptProperties().setProperty('setup:' + name,
    JSON.stringify({exp: Date.now() + SETUP_MINUTES * 60000}));
  var sent = mailTo(squash(rec.email), 'كود دخول مقرأة دار السعادة',
    'كود الدخول المؤقت: ' + code + '\nصالح لمدة ' + SETUP_MINUTES + ' دقيقة.');
  return {emailed: sent};
}

function finishSetup(p) {
  var name = cleanName(p.name);
  var code = squash(p.code);
  var t = allowedTable();
  var rec = pickRow(t.rows, name);
  if (!rec) throw new SrvErr('not_allowed');
  if (squash(rec.hash)) throw new SrvErr('has_pass');
  var pass = passIn(p.pass);
  var props = PropertiesService.getScriptProperties();
  var st = readJson(props.getProperty('setup:' + name));
  if (!squash(rec.code) || !st) throw new SrvErr('no_code');
  if (st.exp < Date.now()) throw new SrvErr('expired');
  if (code !== squash(rec.code)) throw new SrvErr('bad_code');
  var salt = newSalt();
  var mism = [];
  putRow(t.sh, rec._r, t.cols, {salt: salt, hash: hashPass(salt, pass), code: '', status: STATUS_OK}, mism, 'setup');
  if (mism.length) throw new SrvErr('save_failed');
  props.deleteProperty('setup:' + name);
  return issueFor(name);
}

function firstOwner(p) {
  var name = cleanName(p.name);
  var t = allowedTable();
  if (t.rows.some(function (r) { return roleOf(r) === 'sup' && squash(r.hash); })) throw new SrvErr('already');
  var pass = passIn(p.pass);
  var salt = newSalt();
  var rec = pickRow(t.rows, name);
  var fields = {role: ROLE_SUP, hash: hashPass(salt, pass), salt: salt, status: STATUS_OK, code: ''};
  if (rec) {
    var mism = [];
    putRow(t.sh, rec._r, t.cols, fields, mism, 'owner');
    if (mism.length) throw new SrvErr('save_failed');
  } else {
    fields.name = name; fields.group = ''; fields.added = today(); fields.email = '';
    appendRecord(t.sh, t.cols, fields);
  }
  return issueFor(name);
}

function group(p, ctx) {
  var tab = groupAccess(ctx, p.tab);
  var students = groupRecs(tab).map(function (r) {
    return {
      name: r.name, parts: squash(r.parts), surah: squash(r.surah),
      hifz: numOf(r.hifz), murajaa: numOf(r.murajaa), suluk: numOf(r.suluk),
      total: numOf(r.total), grade: squash(r.grade), notes: squash(r.notes),
      hSurah: squash(r.hSurah), hFrom: squash(r.hFrom), hTo: squash(r.hTo),
      mSurah: squash(r.mSurah), mFrom: squash(r.mFrom), mTo: squash(r.mTo)
    };
  });
  var at = attTable();
  var dates = Object.keys(at.dateCols).sort();
  var attStudents = at.rows.filter(function (x) { return x.group === tab; }).map(function (x) {
    var codes = {};
    dates.forEach(function (iso) {
      var c = squash(x.raw[at.dateCols[iso] - 1]);
      if (c) codes[iso] = c;
    });
    return {name: x.name, codes: codes};
  });
  return {group: {
    tab: tab, label: tab, teacher: teacherOf(tab), today: today(),
    dates: dates.map(function (iso) { return {iso: iso}; }),
    students: students, attStudents: attStudents
  }};
}

function history(p, ctx) {
  var tab = groupAccess(ctx, p.tab);
  var name = cleanName(p.name);
  var rows = histAll().filter(function (h) { return h.tab === tab && h.name === name; })
    .sort(function (a, b) { return (b.date + b.ts) > (a.date + a.ts) ? 1 : -1; })
    .slice(0, 200)
    .map(function (h) {
      return {date: h.date, ts: h.ts, hSurah: h.hSurah, hFrom: h.hFrom, hTo: h.hTo,
        mSurah: h.mSurah, mFrom: h.mFrom, mTo: h.mTo, hifz: h.hifz, murajaa: h.murajaa,
        suluk: h.suluk, total: h.total, grade: h.grade, notes: h.notes, from: h.from, to: h.to,
        surah: h.hSurah, teacher: h.teacher};
    });
  return {rows: rows};
}

// كتابة درجات: بتتحقق من الكل قبل أي كتابة، وبعدين بتكتب وتقرا تاني وتقارن
function cellsFrom(obj) {
  var out = [];
  Object.keys(CELL_SPEC).forEach(function (k) {
    if (obj[k] === undefined) return;
    var spec = CELL_SPEC[k];
    var v = spec[0] === 'score' ? scoreIn(obj[k]) : textIn(obj[k], spec[1]);
    out.push({col: GCOL[k], key: k, v: v});
  });
  return out;
}
function writeCells(s, row, cells, name, mism) {
  cells.forEach(function (c) { setCell(s, row, c.col, c.v); });
  cells.forEach(function (c) {
    if (!same(s.getRange(row, c.col).getValue(), c.v)) mism.push({name: name, field: c.key});
  });
}
function rowByName(tab) {
  var map = {};
  groupRecs(tab).forEach(function (r) { map[r.name] = r._r; });
  return map;
}

function progress(p, ctx) {
  var tab = groupAccess(ctx, p.tab);
  var iso = isoIn(p.date);
  var entries = entryList(p.entries);
  if (dupOp(p.opId)) return {written: entries.length, duplicate: true, mismatches: []};
  var rows = rowByName(tab);
  // كل حاجة تتتحقق الأول
  var plan = entries.map(function (e) {
    var name = cleanName(e.name);
    if (!rows[name]) throw new SrvErr('not_in_group', {name: name});
    var cells = cellsFrom(e);
    var hifz = scoreIn(e.hifz), mur = scoreIn(e.murajaa), suluk = scoreIn(e.suluk);
    var total = calcTotal(hifz, mur, suluk);
    return {name: name, row: rows[name], cells: cells, hifz: hifz, murajaa: mur, suluk: suluk,
      total: total, src: e};
  });
  var s = sh(tab);
  var mism = [];
  var totals = [];
  plan.forEach(function (x) {
    writeCells(s, x.row, x.cells, x.name, mism);
    totals.push({name: x.name, total: numOf(s.getRange(x.row, GCOL.total).getValue()),
      grade: squash(s.getRange(x.row, GCOL.grade).getValue())});
    var hm = histAppend({
      date: iso, name: x.name, parts: squash(x.src.parts),
      hSurah: squash(x.src.hSurah), hFrom: squash(x.src.hFrom), hTo: squash(x.src.hTo),
      mSurah: squash(x.src.mSurah), mFrom: squash(x.src.mFrom), mTo: squash(x.src.mTo),
      hifz: x.hifz, murajaa: x.murajaa, suluk: x.suluk, total: x.total, grade: gradeOf(x.total),
      notes: squash(x.src.notes), from: '', to: '', teacher: ctx.me.name, tab: tab,
      ts: nowStr(), att: attCodeOf(tab, x.name, iso)
    });
    hm.forEach(function (m) { mism.push({name: x.name, field: m.field}); });
  });
  markOp(p.opId);
  return {written: plan.length, mismatches: mism, totals: totals};
}

function attendance(p, ctx) {
  var tab = groupAccess(ctx, p.tab);
  var iso = isoIn(p.date);
  var entries = entryList(p.entries);
  if (dupOp(p.opId)) return {written: entries.length, duplicate: true, mismatches: []};
  var members = rowByName(tab);
  var plan = entries.map(function (e) {
    var name = cleanName(e.name);
    if (!members[name]) throw new SrvErr('not_in_group', {name: name});
    return {name: name, code: codeIn(e.code)};
  });
  var mism = [];
  plan.forEach(function (x) { attSet(tab, x.name, iso, x.code, mism); });
  markOp(p.opId);
  return {written: plan.length, mismatches: mism};
}

function undoProgress(p, ctx) {
  var tab = groupAccess(ctx, p.tab);
  var entries = entryList(p.entries);
  var rows = rowByName(tab);
  var plan = entries.map(function (e) {
    var name = cleanName(e.name);
    if (!rows[name]) throw new SrvErr('not_in_group', {name: name});
    return {name: name, row: rows[name], cells: cellsFrom(e.prev || {})};
  });
  var s = sh(tab);
  var mism = [];
  plan.forEach(function (x) { writeCells(s, x.row, x.cells, x.name, mism); });
  return {written: plan.length, mismatches: mism};
}

function undoAttendance(p, ctx) {
  var tab = groupAccess(ctx, p.tab);
  var iso = isoIn(p.date);
  var entries = entryList(p.entries);
  var members = rowByName(tab);
  var plan = entries.map(function (e) {
    var name = cleanName(e.name);
    if (!members[name]) throw new SrvErr('not_in_group', {name: name});
    return {name: name, code: codeIn(e.prev)};
  });
  var mism = [];
  plan.forEach(function (x) { attSet(tab, x.name, iso, x.code, mism); });
  return {written: plan.length, mismatches: mism};
}

function clearDay(p, ctx) {
  var tab = groupAccess(ctx, p.tab);
  var iso = isoIn(p.date);
  var name = cleanName(p.name);
  var rows = rowByName(tab);
  if (!rows[name]) throw new SrvErr('not_in_group', {name: name});
  var s = sh(tab);
  var row = rows[name];
  var prev = {
    parts: squash(s.getRange(row, GCOL.parts).getValue()),
    hSurah: squash(s.getRange(row, GCOL.hSurah).getValue()),
    hFrom: squash(s.getRange(row, GCOL.hFrom).getValue()),
    hTo: squash(s.getRange(row, GCOL.hTo).getValue()),
    mSurah: squash(s.getRange(row, GCOL.mSurah).getValue()),
    mFrom: squash(s.getRange(row, GCOL.mFrom).getValue()),
    mTo: squash(s.getRange(row, GCOL.mTo).getValue()),
    hifz: numOf(s.getRange(row, GCOL.hifz).getValue()),
    murajaa: numOf(s.getRange(row, GCOL.murajaa).getValue()),
    suluk: numOf(s.getRange(row, GCOL.suluk).getValue()),
    total: numOf(s.getRange(row, GCOL.total).getValue()),
    grade: squash(s.getRange(row, GCOL.grade).getValue()),
    notes: squash(s.getRange(row, GCOL.notes).getValue())
  };
  var blank = {parts: '', hSurah: '', hFrom: '', hTo: '', mSurah: '', mFrom: '', mTo: '', hifz: '', murajaa: '', suluk: '', notes: ''};
  var mism = [];
  writeCells(s, row, cellsFrom(blank), name, mism);
  histRemove(tab, name, iso);
  var attPrev = '';
  if (p.alsoAtt) {
    attPrev = attCodeOf(tab, name, iso);
    attSet(tab, name, iso, '', mism);
  }
  return {prev: prev, attPrev: attPrev, mismatches: mism};
}

function addStudent(p, ctx) {
  var tab = groupAccess(ctx, p.tab);
  var name = cleanName(p.name);
  var s = sh(tab);
  var recs = groupRecs(tab);
  if (recs.some(function (r) { return r.name === name; })) throw new SrvErr('exists');
  var parts = textIn(p.parts, 200);
  var surah = textIn(p.surah, 60);
  var r = addStudentRow(s);
  setCell(s, r, GCOL.num, r - groupLayout(s).head);
  setCell(s, r, GCOL.name, name);
  setCell(s, r, GCOL.parts, parts);
  setCell(s, r, GCOL.surah, surah);
  setFormulas(s, r);
  var at = attTable();
  if (!at.rows.some(function (x) { return x.name === name && x.group === tab; })) {
    var ar = at.sh.getLastRow() + 1;
    setCell(at.sh, ar, 1, name);
    setCell(at.sh, ar, 2, tab);
  }
  return {name: name};
}

function note(p, ctx) {
  var tab = groupAccess(ctx, p.tab);
  var text = msgIn(p.text);
  msgAppend(ctx.me.name, 'المسئول', tab, text);
  allowedTable().rows.filter(function (r) { return roleOf(r) === 'sup' && squash(r.email); })
    .forEach(function (r) { mailTo(squash(r.email), 'ملاحظة من ' + ctx.me.name, text); });
  return {};
}

function stage(p, ctx) {
  var tab = groupAccess(ctx, p.tab);
  var name = cleanName(p.name);
  var st = textIn(p.stage, 200);
  var ex = textIn(p.examiner, 100);
  var dt = squash(p.date);
  if (dt && !ISO.test(dt)) throw new SrvErr('bad_input', {field: 'date'});
  var text = 'طلب تغيير مرحلة — ' + name + ' — المرحلة: ' + (st || '-') + ' — الممتحن: ' + (ex || '-') + ' — التاريخ: ' + (dt || '-');
  msgAppend(ctx.me.name, 'المسئول', tab, text);
  return {};
}

function teacherMsgs(p, ctx) {
  var who2 = cleanName(p['for']);
  if (ctx.me.role !== 'sup' && who2 !== ctx.me.name) throw new SrvErr('forbidden');
  var s = sh(TAB.MSG);
  var cols = colsOf(s, MC);
  var msgs = rowsOf(s, cols).filter(function (r) { return squash(r.to) === who2; })
    .sort(function (a, b) { return squash(a.when) < squash(b.when) ? 1 : -1; })
    .slice(0, 30)
    .map(function (r) { return {from: squash(r.from), ts: squash(r.when), text: txtOf(r.text)}; });
  return {messages: msgs};
}

function monthEval() {
  var month = today().slice(0, 7);
  var agg = {};
  histAll().filter(function (h) { return h.date.slice(0, 7) === month; }).forEach(function (h) {
    var key = h.tab + '|' + h.name;
    if (!agg[key]) agg[key] = {name: h.name, tab: h.tab, dates: {}, sum: 0, n: 0};
    agg[key].dates[h.date] = 1;
    if (typeof h.total === 'number') { agg[key].sum += h.total; agg[key].n++; }
  });
  var rows = Object.keys(agg).map(function (k) {
    var x = agg[k];
    return {name: x.name, tab: x.tab, sessions: Object.keys(x.dates).length, avgTotal: x.n ? round1(x.sum / x.n) : ''};
  }).filter(function (x) { return x.avgTotal !== ''; })
    .sort(function (a, b) { return b.avgTotal - a.avgTotal; });
  return {month: month, rows: rows};
}

function supOverview() {
  var month = today().slice(0, 7);
  var at = attTable();
  var groups = {};
  var ranking = [];
  var shortfall = [];
  GROUP_TABS.filter(hasTab).forEach(function (tab) {
    var list = groupRecs(tab).map(function (r) {
      var row = at.rows.filter(function (x) { return x.name === r.name && x.group === tab; })[0];
      var c = {name: r.name, total: numOf(r.total), grade: squash(r.grade), present: 0, absent: 0, excused: 0, monthAbsent: 0};
      if (row) {
        Object.keys(at.dateCols).forEach(function (iso) {
          var code = squash(row.raw[at.dateCols[iso] - 1]);
          if (code === 'ح') c.present++;
          else if (code === 'غ') { c.absent++; if (iso.slice(0, 7) === month) c.monthAbsent++; }
          else if (code === 'ب') c.excused++;
        });
      }
      return c;
    });
    var scored = list.filter(function (x) { return typeof x.total === 'number'; });
    var avg = scored.length ? round1(scored.reduce(function (p, x) { return p + x.total; }, 0) / scored.length) : '';
    var rk = scored.slice().sort(function (a, b) { return b.total - a.total; }).map(function (x, i) {
      return {rank: i + 1, name: x.name, tab: tab, total: x.total, grade: x.grade || gradeOf(x.total)};
    });
    var att = list.slice().sort(function (a, b) { return (b.present - a.present) || (a.absent - b.absent); })
      .map(function (x, i) { return {rank: i + 1, name: x.name, present: x.present, absent: x.absent, excused: x.excused}; });
    groups[tab] = {label: tab, teacher: teacherOf(tab), avg: avg, grade: gradeOf(avg), monthAvgBasis: '', ranking: rk, attRanking: att};
    ranking = ranking.concat(rk);
    list.forEach(function (x) {
      if (typeof x.total === 'number' && x.total < 5) {
        shortfall.push({name: x.name, tab: tab, severity: 4, why: 'درجته الحالية أقل من ٥', guide: 'اتكلم معاه وشوف السبب'});
      }
      if (x.monthAbsent >= 3) {
        shortfall.push({name: x.name, tab: tab, severity: 3, why: 'غاب ' + x.monthAbsent + ' مرات الشهر ده', guide: 'كلم ولي الأمر'});
      }
    });
  });
  ranking.sort(function (a, b) { return b.total - a.total; });
  ranking = ranking.map(function (x, i) { x.rank = i + 1; return x; });
  shortfall.sort(function (a, b) { return b.severity - a.severity; });
  return {month: month, sessionDays: SESSION_DAYS, sessionEnd: SESSION_END, shortfall: shortfall,
    top: ranking.slice(0, 10), ranking: ranking, groups: groups};
}

function supPending() {
  var s = sh(TAB.REQ);
  var rows = rowsOf(s, colsOf(s, RC));
  return {requests: rows.filter(function (r) { return squash(r.name); })
    .map(function (r) { return {name: squash(r.name), tab: squash(r.group), when: squash(r.when)}; })};
}

function supApprove(p) {
  var name = cleanName(p.name);
  var rs = sh(TAB.REQ);
  var rc = colsOf(rs, RC);
  var reqs = rowsOf(rs, rc).filter(function (r) { return squash(r.name) === name; });
  if (!reqs.length) throw new SrvErr('not_found');
  var rq = reqs[reqs.length - 1];
  var tab = validTab(squash(rq.group) || p.tab);
  var t = allowedTable();
  var rec = pickRow(t.rows, name);
  if (rec) {
    var ch = {group: tab, hash: squash(rq.hash), salt: squash(rq.salt), status: STATUS_OK};
    if (!squash(rec.role)) ch.role = ROLE_TEACHER;
    var mism = [];
    putRow(t.sh, rec._r, t.cols, ch, mism, 'approve');
    if (mism.length) throw new SrvErr('save_failed');
  } else {
    appendRecord(t.sh, t.cols, {name: name, role: ROLE_TEACHER, group: tab, hash: squash(rq.hash),
      salt: squash(rq.salt), status: STATUS_OK, added: today(), email: squash(rq.email), code: ''});
  }
  removeRows(rs, rc.name, name);
  return {};
}

function supReject(p) {
  var name = cleanName(p.name);
  var rs = sh(TAB.REQ);
  removeRows(rs, colsOf(rs, RC).name, name);
  return {};
}

function supPeople() {
  var people = allowedTable().rows.map(function (r) {
    return {name: r.name, role: squash(r.role), tab: squash(r.group), email: squash(r.email), status: squash(r.status)};
  });
  people.sort(function (a, b) {
    var sa = normRole(a.role) === normRole(ROLE_SUP) ? 0 : 1;
    var sb = normRole(b.role) === normRole(ROLE_SUP) ? 0 : 1;
    if (sa !== sb) return sa - sb;
    return a.name < b.name ? -1 : (a.name > b.name ? 1 : 0);
  });
  return {people: people};
}

function setRole(p) {
  var name = cleanName(p.name);
  var target = normRole(p.role) === normRole(ROLE_SUP) ? ROLE_SUP : ROLE_TEACHER;
  var t = allowedTable();
  var rec = pickRow(t.rows, name);
  if (!rec) throw new SrvErr('not_allowed');
  var supsWithPass = t.rows.filter(function (r) { return roleOf(r) === 'sup' && squash(r.hash); }).length;
  if (roleOf(rec) === 'sup' && target === ROLE_TEACHER && supsWithPass <= 1) throw new SrvErr('last_sup');
  var mism = [];
  putRow(t.sh, rec._r, t.cols, {role: target}, mism, 'role');
  if (mism.length) throw new SrvErr('save_failed');
  return {};
}

function setPassword(p) {
  var name = cleanName(p.name);
  var pass = passIn(p.pass);
  var t = allowedTable();
  var rec = pickRow(t.rows, name);
  if (!rec) throw new SrvErr('not_allowed');
  var salt = newSalt();
  var mism = [];
  putRow(t.sh, rec._r, t.cols, {salt: salt, hash: hashPass(salt, pass), code: ''}, mism, 'password');
  if (mism.length) throw new SrvErr('save_failed');
  PropertiesService.getScriptProperties().deleteProperty(lockKey(name));
  return {name: name};
}

function sendTeacherMsg(p, ctx) {
  var to = cleanName(p.to);
  var rec = pickRow(allowedTable().rows, to);
  if (!rec || roleOf(rec) === 'sup') throw new SrvErr('not_allowed');
  msgAppend(ctx.me.name, to, squash(rec.group), msgIn(p.text));
  return {};
}

function moveStudent(p) {
  var from = validTab(p.fromTab);
  var to = validTab(p.toTab);
  var name = cleanName(p.name);
  if (from === to) throw new SrvErr('bad_input', {field: 'tab'});
  var src = groupRecs(from).filter(function (r) { return r.name === name; })[0];
  if (!src) throw new SrvErr('not_found');
  var dst = sh(to);
  var dstRecs = groupRecs(to);
  if (dstRecs.some(function (r) { return r.name === name; })) throw new SrvErr('exists');
  var r = addStudentRow(dst);
  setCell(dst, r, GCOL.num, r - groupLayout(dst).head);
  setCell(dst, r, GCOL.name, name);
  ['parts', 'surah', 'hSurah', 'hFrom', 'hTo', 'mSurah', 'mFrom', 'mTo', 'hifz', 'murajaa', 'suluk', 'notes'].forEach(function (k) {
    var v = src[k] === undefined ? '' : src[k];
    setCell(dst, r, GCOL[k], v);
  });
  setFormulas(dst, r);
  var at = attTable();
  at.rows.filter(function (x) { return x.name === name && x.group === from; }).forEach(function (x) {
    setCell(at.sh, x._r, 2, to);
  });
  removeStudentRow(sh(from), src._r);
  return {};
}

// ---------- جدول الطلبات ----------
var ROUTES = {
  ping:           {fn: ping,            auth: 'none'},
  login:          {fn: login,           auth: 'none', write: true},
  requestAccess:  {fn: requestAccess,   auth: 'none', write: true},
  startSetup:     {fn: startSetup,      auth: 'none', write: true},
  finishSetup:    {fn: finishSetup,     auth: 'none', write: true},
  firstOwner:     {fn: firstOwner,      auth: 'none', write: true},
  logout:         {fn: logout,          auth: 'none', write: true},
  me:             {fn: meRoute,         auth: 'any'},
  group:          {fn: group,           auth: 'any'},
  history:        {fn: history,         auth: 'any'},
  teacherMsgs:    {fn: teacherMsgs,     auth: 'any'},
  progress:       {fn: progress,        auth: 'any', write: true},
  attendance:     {fn: attendance,      auth: 'any', write: true},
  undoProgress:   {fn: undoProgress,    auth: 'any', write: true},
  undoAttendance: {fn: undoAttendance,  auth: 'any', write: true},
  clearDay:       {fn: clearDay,        auth: 'any', write: true},
  addStudent:     {fn: addStudent,      auth: 'any', write: true},
  note:           {fn: note,            auth: 'any', write: true},
  stage:          {fn: stage,           auth: 'any', write: true},
  supPending:     {fn: supPending,      auth: 'sup'},
  supApprove:     {fn: supApprove,      auth: 'sup', write: true},
  supReject:      {fn: supReject,       auth: 'sup', write: true},
  supPeople:      {fn: supPeople,       auth: 'sup'},
  setRole:        {fn: setRole,         auth: 'sup', write: true},
  setPassword:    {fn: setPassword,     auth: 'sup', write: true},
  supOverview:    {fn: supOverview,     auth: 'sup'},
  monthEval:      {fn: monthEval,       auth: 'sup'},
  sendTeacherMsg: {fn: sendTeacherMsg,  auth: 'sup', write: true},
  moveStudent:    {fn: moveStudent,     auth: 'sup', write: true}
};

function dispatch(params) {
  var action = String(params.action || '');
  if (!Object.prototype.hasOwnProperty.call(ROUTES, action)) return fail('unknown_action');
  var route = ROUTES[action];
  var me = null, lock = null, out;
  try {
    if (route.auth !== 'none') {
      me = who(params.token);
      if (!me) throw new SrvErr('auth');
      if (route.auth === 'sup' && me.role !== 'sup') throw new SrvErr('forbidden');
    }
    if (route.write) { lock = LockService.getScriptLock(); lock.waitLock(20000); }
    out = route.fn(params, {me: me}) || {};
    if (route.write && out.mismatches && out.mismatches.length) throw new SrvErr('save_failed', {mismatches: out.mismatches.length});
    out.ok = true;
    if (route.write) audit(action, me ? me.name : squash(params.name).slice(0, 60), 'ok');
  } catch (err) {
    var code = (err instanceof SrvErr) ? err.code : 'server';
    if (code === 'server') Logger.log('server error in ' + action);
    if (route.write) audit(action, me ? me.name : '', code);
    out = fail(code, (err instanceof SrvErr) ? err.extra : {});
  } finally {
    if (lock) lock.releaseLock();
  }
  return out;
}

function handle(params) {
  var out;
  try { out = dispatch(params || {}); }
  catch (e) { out = {ok: false, error: 'server'}; }
  out.v = VERSION;
  return out;
}

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function doGet(e) { return out(handle((e && e.parameter) || {})); }
function doPost(e) {
  var body;
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); }
  catch (err) { return out(fail('bad_input')); }
  return out(handle(body));
}

// ---------- الإعداد ----------
function ensureTab(name, head, appendMissing) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var s = ss.getSheetByName(realTab(name));
  if (!s) {
    s = ss.insertSheet(realTab(name));
    head.forEach(function (h, i) { if (h) setCell(s, 1, i + 1, h); });
    return 'أنشأت: ' + name;
  }
  if (!appendMissing) return 'موجود، ماتغيرش: ' + name;
  var have = s.getRange(1, 1, 1, Math.max(1, s.getLastColumn())).getValues()[0].map(squash);
  var added = [];
  head.forEach(function (h) {
    if (have.indexOf(h) < 0) {
      setCell(s, 1, have.length + 1, h);
      have.push(h);
      added.push(h);
    }
  });
  return (added.length ? 'أضفت عناوين ناقصة في ' + name + ': ' + added.join('، ') : 'تمام: ' + name);
}

// جدول مجموعة جديد بنفس شكل الحقيقي. seeds = أسماء طلاب للتجربة، blanks = صفوف فاضية بعدهم
function ensureGroupTab(name, seeds, blanks) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ss.getSheetByName(realTab(name))) return 'موجود، ماتغيرش: ' + name;
  var s = ss.insertSheet(realTab(name));
  setCell(s, 1, 1, 'مقرأة دار السعادة');
  setCell(s, 2, 1, 'كشف متابعة الحفظ والدرجات والمواظبة');
  setCell(s, 3, 1, 'الشيخ / - | ' + name);
  GROUP_HEAD.forEach(function (h, i) { if (h) setCell(s, 4, i + 1, h); });
  seeds = seeds || [];
  blanks = blanks || 0;
  var n = seeds.length + blanks;
  seeds.forEach(function (nm, i) {
    var r = 5 + i;
    setCell(s, r, GCOL.num, i + 1);
    setCell(s, r, GCOL.name, nm);
    setFormulas(s, r);
  });
  var tr = 5 + n;
  setCell(s, tr, 1, 'كشف الحضور والغياب');
  setCell(s, tr + 1, 1, 'ح = حاضر، غ = غائب، ب = بعذر');
  var mh = tr + 2;
  ['م', 'الاسم'].forEach(function (h, i) { setCell(s, mh, i + 1, h); });
  setCell(s, mh, 15, 'حاضر'); setCell(s, mh, 16, 'غائب'); setCell(s, mh, 17, 'بعذر'); setCell(s, mh, 18, 'الحضور /٢');
  for (var i = 0; i < n; i++) {
    var row = mh + 1 + i, r2 = 5 + i;
    matrixFormulas(s, r2, row);
    ['O', 'P', 'Q'].forEach(function (col, k) {
      s.getRange(row, 15 + k).setFormula('=COUNTIF($C' + row + ':$M' + row + ',"' + ATT_CODES[k] + '")');
    });
    s.getRange(row, 18).setFormula('=IF(O' + row + '+P' + row + '+Q' + row + '=0,"",ROUND(2*O' + row + '/(O' + row + '+P' + row + '+Q' + row + '),1))');
  }
  return 'أنشأت: ' + name;
}

function setup() {
  var log = [];
  log.push(ensureTab(TAB.ALLOWED, ALLOWED_HEAD, true));
  GROUP_TABS.forEach(function (t, i) {
    var seeds = [], blanks = 0;
    if (TESTING && i === 0) seeds = ['اختبار أول', 'اختبار ثان'];
    if (TESTING && i === 1) { seeds = ['اختبار ثالث', 'اختبار رابع']; blanks = 1; }
    log.push(ensureGroupTab(t, seeds, blanks));
    if (hasTab(t) && !groupLayout(sh(t)).head) {
      log.push('تحذير: مش لاقي عمود "الاسم" في ' + t + '، راجع الشيت');
    }
  });
  log.push(ensureTab(TAB.ATT, ['الاسم', 'المجموعة'], true));
  log.push(ensureTab(TAB.REQ, REQ_HEAD, true));
  log.push(ensureTab(TAB.MSG, MSG_HEAD, true));
  log.push(ensureTab(TAB.HIST, HIST_HEAD, true));
  log.push(ensureTab(TAB.LOG, LOG_HEAD, true));
  var text = 'الإصدار ' + VERSION + '\n' + log.join('\n');
  Logger.log(text);
  return text;
}

// تنضيف عناوين زودتها النسخة القديمة من setup في جداولك الحقيقية (بيمسح العنوان بس، ولازم يكون الباقي فاضي)
function cleanStray() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var out = [];
  function clean(tab, heads, col) {
    var s = ss.getSheetByName(tab);
    if (!s) { out.push('مفيش ' + tab); return; }
    var got = s.getRange(1, col, 1, heads.length).getValues()[0].map(squash);
    if (JSON.stringify(got) !== JSON.stringify(heads)) { out.push(tab + ': العناوين مش زي المتوقع، ماتغيرش'); return; }
    var lr = s.getLastRow();
    var rest = lr > 1 ? s.getRange(2, col, lr - 1, heads.length).getValues() : [];
    var full = rest.some(function (row) { return row.some(function (v) { return squash(v) !== ''; }); });
    if (full) { out.push(tab + ': فيه بيانات تحت العناوين، ماتغيرش'); return; }
    s.getRange(1, col, 1, heads.length).clearContent();
    out.push(tab + ': مسحت العناوين الزيادة');
  }
  clean('الحضور والغياب', ['الاسم', 'المجموعة'], 25);
  clean('سجل التطبيق', ['الإجراء', 'من', 'النتيجة', 'الإصدار'], 6);
  var text = out.join('\n');
  Logger.log(text);
  return text;
}

function deleteTestTabs() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.getSheets().forEach(function (s) {
    if (s.getName().indexOf(TEST_PREFIX) === 0) ss.deleteSheet(s);
  });
}

function realSnapshot() {
  return SpreadsheetApp.getActiveSpreadsheet().getSheets()
    .filter(function (s) { return s.getName().indexOf(TEST_PREFIX) !== 0; })
    .map(function (s) { return s.getName() + '=' + JSON.stringify(s.getDataRange().getValues()); });
}

// ---------- التجربة الذاتية (جداول تجربة بس) ----------
function selfTest() {
  var lines = [];
  var bad = 0;
  function check(label, cond) {
    if (cond) lines.push('OK    ' + label);
    else { bad++; lines.push('FAIL  ' + label); }
  }
  var before = realSnapshot();
  TESTING = true;
  try {
    deleteTestTabs();
    setup();
    runChecks(check);
  } catch (err) {
    bad++;
    lines.push('FAIL  الاختبار وقع فجأة');
  } finally {
    deleteTestTabs();
    TESTING = false;
  }
  check('الجداول الحقيقية ماتغيّرتش', JSON.stringify(before) === JSON.stringify(realSnapshot()));
  var msg = (bad ? 'FAILED' : 'ALL PASSED') + ': ' + lines.length + ' checks, ' + bad + ' failed\n' + lines.join('\n') + (bad ? '\nDBG\n' + DBG.join('\n') : '');
  Logger.log(msg);
  return msg;
}

function runChecks(check) {
  var T = handle;
  var RUN = String(new Date().getTime());
  var P1 = 'pass-123456';
  var TEACH = 'teach-999';
  var TG = GROUP_TABS[0];
  var OTHER = GROUP_TABS[1];
  var DAY = '2026-12-30';
  var STU = 'اختبار طالب';
  var TNAME = 'اختبار شيخ';

  var r = T({action: 'ping'});
  check('ping يشتغل ويرجّع الإصدار', r.ok === true && r.v === VERSION);
  check('لسه مفيش مسئول', r.ownerExists === false);
  check('action مش معروف بيترفض', T({action: 'nope'}).error === 'unknown_action');
  check('طلب من غير توكن بيترفض', T({action: 'me'}).error === 'auth');

  var own = T({action: 'firstOwner', name: 'اختبار مسؤول', pass: P1});
  check('أول مسئول اتعمل', own.ok === true && !!own.token);
  check('firstOwner تاني بيترفض', T({action: 'firstOwner', name: 'اختبار تاني', pass: P1}).error === 'already');
  var S = own.token;
  check('المسئول دوره sup', T({action: 'me', token: S}).role === 'sup');

  var NEWT = 'اختبار جديد';
  var t0 = allowedTable();
  appendRecord(t0.sh, t0.cols, {name: NEWT, role: ROLE_TEACHER, group: TG, hash: '', salt: '',
    status: STATUS_OK, added: today(), email: '', code: ''});
  check('شيخ جديد لسه مش مفعل بيقول needs_setup', T({action: 'login', name: NEWT, code: 'x'}).error === 'needs_setup');
  check('بدء التفعيل بيشتغل', T({action: 'startSetup', name: NEWT}).ok === true);
  var cellCode = squash(allowedTable().rows.filter(function (x) { return x.name === NEWT; })[0].code);
  check('الكود المؤقت اتكتب في الشيت', /^\d{6}$/.test(cellCode));
  var wrongCode = cellCode === '111111' ? '222222' : '111111';
  check('كود التفعيل الغلط بيترفض', T({action: 'finishSetup', name: NEWT, code: wrongCode, pass: TEACH}).error === 'bad_code');
  var fs = T({action: 'finishSetup', name: NEWT, code: cellCode, pass: TEACH});
  check('التفعيل بالكود الصح بيدخل الشيخ', fs.ok === true && fs.role === 'teacher' && !!fs.token);
  check('الكود اتمسح بعد التفعيل', squash(allowedTable().rows.filter(function (x) { return x.name === NEWT; })[0].code) === '');
  check('الدخول بالكلمة الجديدة بعد التفعيل', T({action: 'login', name: NEWT, code: TEACH}).ok === true);

  var rq = T({action: 'requestAccess', name: TNAME, tab: TG, pass: 'abc'});
  check('كلمة سر قصيرة في الطلب بتترفض', rq.error === 'short');
  check('طلب دخول شيخ اتقبل', T({action: 'requestAccess', name: TNAME, tab: TG, pass: 'teach-000'}).ok === true);
  check('الطلب ظاهر للمسئول', T({action: 'supPending', token: S}).requests.some(function (q) { return q.name === TNAME; }));
  check('الموافقة على الطلب', T({action: 'supApprove', token: S, name: TNAME, tab: TG}).ok === true);
  check('الشيخ ظهر في قائمة الناس', T({action: 'supPeople', token: S}).people.some(function (q) { return q.name === TNAME && q.tab === TG; }));

  check('كلمة سر غلط بتقول bad_code وعدد المحاولات', (function () {
    var x = T({action: 'login', name: TNAME, code: 'wrong-1'});
    return x.error === 'bad_code' && x.tries === 1;
  })());
  for (var i = 0; i < 3; i++) T({action: 'login', name: TNAME, code: 'wrong-' + i});
  check('الخامسة الغلط بتقفل الحساب', T({action: 'login', name: TNAME, code: 'wrong-x'}).error === 'locked');
  check('الكلمة الصح وهو مقفول بتتقفل برضه', T({action: 'login', name: TNAME, code: 'teach-000'}).error === 'locked');
  check('كلمة سر جديدة قصيرة بتترفض', T({action: 'setPassword', token: S, name: TNAME, pass: '12'}).error === 'short');
  check('المسئول يعيّن كلمة سر الشيخ', T({action: 'setPassword', token: S, name: TNAME, pass: TEACH}).ok === true);

  var lg = T({action: 'login', name: TNAME, code: TEACH});
  check('الشيخ بيدخل بالكلمة الجديدة', lg.ok === true && lg.role === 'teacher' && lg.tab === TG);
  var TT = lg.token;
  check('الشيخ مايقدرش يعيّن كلمات السر', T({action: 'setPassword', token: TT, name: TNAME, pass: 'another-1'}).error === 'forbidden');
  check('الشيخ يشوف مجموعته', T({action: 'group', token: TT, tab: TG}).ok === true);
  check('الشيخ مايشوفش مجموعة تانية', T({action: 'group', token: TT, tab: OTHER}).error === 'forbidden');

  var sPre = sh(TG);
  var lp = groupLayout(sPre);
  var lay0 = lp;
  check('التجربة بتبني شكل المجموعة الحقيقي (٢ طالب وجدول حضور ٢)', lp.head === 4 && lp.rows.length === 2 && lp.matLast - lp.matHead === 2);
  setCell(sPre, lp.matHead + 1, 3, 'ح');
  check('علامة حضور مكتوبة باليد اتحسبت في العمود O', sPre.getRange(lp.matHead + 1, 15).getValue() === 1);
  check('إضافة طالب', T({action: 'addStudent', token: TT, tab: TG, name: STU, parts: 'جزء ١', surah: 'البقرة'}).ok === true);
  check('نفس الطالب مرتين بيترفض', T({action: 'addStudent', token: TT, tab: TG, name: STU, parts: '', surah: ''}).error === 'exists');
  check('الطالب ظاهر في المجموعة', T({action: 'group', token: TT, tab: TG}).group.students.some(function (x) { return x.name === STU; }));

  // ---- شكل الجدول الحقيقي: الطلاب فوق، جدول الحضور تحتهم ----
  var sTG = sh(TG);
  check('المجموعة مابتعرضش عناوين ولا سطور الحضور كأنها طلاب', T({action: 'group', token: TT, tab: TG}).group.students.length === 3);
  var lay1 = groupLayout(sTG);
  check('الطالب اتضاف تحت آخر طالب', lay1.rows.length === 3 && squash(sTG.getRange(lay1.rows[2], GCOL.name).getValue()) === STU);
  check('عنوان كشف الحضور لسه موجود ونزل سطر', squash(sTG.getRange(lay1.boundary, 1).getValue()) === 'كشف الحضور والغياب' && lay1.boundary === lay0.boundary + 1);
  check('جدول الحضور زاد سطر واحد بس', lay1.matLast - lay1.matHead === 3);
  check('سطر الحضور الجديد مربوط بالطالب', sTG.getRange(lay1.matLast, 1).getFormula() === '=$A' + lay1.rows[2] && squash(sTG.getRange(lay1.matLast, 2).getValue()) === STU && sTG.getRange(lay1.matLast, 3).getValue() === '');
  check('سطور الحضور القديمة ماتغيرتش', sTG.getRange(lay1.matHead + 1, 1).getFormula() === '=$A' + lay1.rows[0] && sTG.getRange(lay1.matHead + 2, 1).getFormula() === '=$A' + lay1.rows[1]);
  check('الطلاب القدام لسه في مكانهم', squash(sTG.getRange(lay1.rows[0], GCOL.name).getValue()) === 'اختبار أول' && squash(sTG.getRange(lay1.rows[1], GCOL.name).getValue()) === 'اختبار ثان');

  var prog = {action: 'progress', token: TT, opId: 't-op-1-' + RUN, tab: TG, date: DAY, entries: [{
    name: STU, parts: 'جزء ١', hSurah: 'البقرة', hFrom: '1', hTo: '5', mSurah: '', mFrom: '', mTo: '',
    hifz: 8, murajaa: 9, suluk: 10, notes: 'جيد', total: 9, grade: 'ممتاز'}]};
  var pr = T(prog);
  check('الدرجات اتحفظت واتقرت تاني من غير فروق', pr.ok === true && pr.written === 1 && pr.mismatches.length === 0);
  check('نفس الحفظ مرتين ماينكررش', T(prog).duplicate === true);
  check('درجة أكبر من ١٠ بتترفض', T({action: 'progress', token: TT, opId: 't-op-2-' + RUN, tab: TG, date: DAY,
    entries: [{name: STU, hifz: 11, murajaa: '', suluk: '', parts: '', hSurah: '', hFrom: '', hTo: '', mSurah: '', mFrom: '', mTo: '', notes: ''}]}).error === 'bad_input');
  check('تاريخ غلط بيترفض', T({action: 'progress', token: TT, opId: 't-op-3-' + RUN, tab: TG, date: '30/12/2026',
    entries: [{name: STU, hifz: '', murajaa: '', suluk: '', parts: '', hSurah: '', hFrom: '', hTo: '', mSurah: '', mFrom: '', mTo: '', notes: ''}]}).error === 'bad_input');
  check('طالب مش في المجموعة بيترفض', T({action: 'progress', token: TT, opId: 't-op-4-' + RUN, tab: TG, date: DAY,
    entries: [{name: 'اختبار غريب', hifz: 5, murajaa: '', suluk: '', parts: '', hSurah: '', hFrom: '', hTo: '', mSurah: '', mFrom: '', mTo: '', notes: ''}]}).error === 'not_in_group');

  var at1 = T({action: 'attendance', token: TT, opId: 't-att-1-' + RUN, tab: TG, date: DAY, entries: [{name: STU, code: 'ح'}]});
  check('الحضور اتحفظ', at1.ok === true && at1.written === 1 && at1.mismatches.length === 0);
  check('كود حضور غلط بيترفض', T({action: 'attendance', token: TT, opId: 't-att-2-' + RUN, tab: TG, date: DAY, entries: [{name: STU, code: 'س'}]}).error === 'bad_input');

  var hi = T({action: 'history', token: TT, tab: TG, name: STU});
  check('سجل الطالب فيه الحفظ', hi.ok === true && hi.rows.length >= 1 && hi.rows[0].hifz === 8 && hi.rows[0].total === 9);
  var gB = T({action: 'group', token: TT, tab: TG}).group;
  var st = gB.students.filter(function (x) { return x.name === STU; })[0] || {};
  DBG.push('hi=' + JSON.stringify(hi)); DBG.push('st=' + JSON.stringify(st)); DBG.push('att=' + JSON.stringify(gB.attStudents)); DBG.push('hist=' + JSON.stringify(histAll().map(function (h) { return [h.date, h.name, h.tab, h.hifz, h.total]; })));
  check('المجموعة بتعرض القيم المحفوظة', st.hifz === 8 && st.murajaa === 9 && st.notes === 'جيد');
  check('المجموعة بتعرض الحضور', gB.attStudents.some(function (a) { return a.name === STU && a.codes[DAY] === 'ح'; }));

  var un = T({action: 'undoProgress', token: TT, tab: TG, entries: [{name: STU, prev: {parts: '', surah: '', hifz: '', suluk: '', notes: '', murajaa: '', hSurah: '', hFrom: '', hTo: '', mSurah: '', mFrom: '', mTo: ''}}]});
  var after = T({action: 'group', token: TT, tab: TG}).group.students.filter(function (x) { return x.name === STU; })[0] || {};
  check('التراجع بيرجّع الخانات الفاضية', un.ok === true && after.hifz === '' && after.murajaa === '');

  var cd = T({action: 'clearDay', token: TT, tab: TG, date: DAY, name: STU, alsoAtt: true});
  DBG.push('cd=' + JSON.stringify(cd));
  check('مسح يوم الطالب بيرجع القيم القديمة والحضور', cd.ok === true && !!cd.prev && cd.attPrev === 'ح');

  check('نقل الطالب للمسئول بس', T({action: 'moveStudent', token: TT, fromTab: TG, toTab: OTHER, name: STU}).error === 'forbidden');
  check('المسئول ينقل الطالب', T({action: 'moveStudent', token: S, fromTab: TG, toTab: OTHER, name: STU}).ok === true);
  check('الطالب اتشال من المجموعة القديمة', !T({action: 'group', token: TT, tab: TG}).group.students.some(function (x) { return x.name === STU; }));
  var layTG = groupLayout(sh(TG));
  check('الطالب اتشال من الجدول وجدول الحضور بتاعه', layTG.rows.length === 2 && layTG.matLast - layTG.matHead === 2 && sh(TG).getRange(layTG.matHead + 1, 3).getValue() === 'ح');
  var sOT = sh(OTHER);
  var layOT = groupLayout(sOT);
  check('الطالب دخل الصف الفاضي في المجموعة التانية من غير ما الجدول يتحرك', layOT.rows.length === 3 && layOT.matLast - layOT.matHead === 3 && squash(sOT.getRange(7, GCOL.name).getValue()) === STU && layOT.boundary === 8);
  check('باقي طلاب المجموعة التانية في مكانهم', squash(sOT.getRange(5, GCOL.name).getValue()) === 'اختبار ثالث' && squash(sOT.getRange(6, GCOL.name).getValue()) === 'اختبار رابع');

  check('لوحة المسئول شغالة', T({action: 'supOverview', token: S}).ok === true);
  check('لوحة المسئول مش للشيخ', T({action: 'supOverview', token: TT}).error === 'forbidden');
  check('تقييم الشهر شغال', T({action: 'monthEval', token: S}).ok === true);
  check('المسئول بيبعت رسالة للشيخ', T({action: 'sendTeacherMsg', token: S, to: TNAME, text: 'رسالة تجربة'}).ok === true);
  var tm = T({action: 'teacherMsgs', token: TT, 'for': TNAME});
  check('الشيخ بيقرا الرسالة', tm.ok === true && tm.messages.some(function (m) { return m.text === 'رسالة تجربة'; }));
  check('الشيخ بيبعت ملاحظة للمسئول', T({action: 'note', token: TT, tab: TG, text: 'ملاحظة تجربة'}).ok === true);
  check('الخروج بيقفل الجلسة', T({action: 'logout', token: TT}).ok === true && T({action: 'me', token: TT}).error === 'auth');

  var stored = JSON.stringify([sh(TAB.ALLOWED).getDataRange().getValues(), sh(TAB.REQ).getDataRange().getValues(),
    sh(TAB.LOG).getDataRange().getValues(), sh(TAB.MSG).getDataRange().getValues()]);
  check('مفيش كلمة سر مكتوبة في أي جدول', stored.indexOf(TEACH) < 0 && stored.indexOf(P1) < 0 && stored.indexOf('teach-000') < 0);
  check('مفيش توكن مكتوب في أي جدول', stored.indexOf(TT) < 0 && stored.indexOf(S) < 0);
}
