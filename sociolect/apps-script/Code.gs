/**
 * 사회 방언 통역기 · 사전 시트와 제안 접수
 *
 * 구글 시트에 붙여도(시트의 확장 프로그램 → Apps Script) 되고,
 * script.google.com에서 따로 만든 프로젝트여도 됩니다. 따로 만든 경우 setup이 '사회 방언 사전' 시트를 새로 만들어요.
 *  - 통역기가 GET으로 부르면 '사전' 탭을 CSV로 돌려줍니다.
 *  - 통역기에서 보낸 제안(POST)은 '제안' 탭에 '대기'로 쌓습니다.
 *  - '제안' 탭에서 상태를 '승인'으로 바꾸면 그 제안이 바로 '사전' 탭에 들어갑니다.
 *  - 검토 페이지(sociolect/admin.html)에서 관리 키로 들어가 제안을 고치고 승인·반려할 수 있습니다.
 *    관리 키는 setup이나 showAdminKey를 실행하면 실행 로그에 나옵니다.
 *
 * 처음 한 번: 위 함수 목록에서 setup 을 골라 실행하고 권한을 허용하세요.
 *            실행 로그에 나오는 시트 주소로 들어가면 사전과 제안을 볼 수 있어요.
 * 그다음: 배포 → 새 배포 → 유형 '웹 앱', 실행 '나', 액세스 '모든 사용자' → 나온 주소(…/exec)를 통역기에 넣습니다.
 * 스크립트를 고친 뒤에는 배포 → 배포 관리 → 수정(연필) → 버전 '새 버전'으로 다시 배포해야 반영됩니다.
 */

const DICT = '사전';
const SUG = '제안';
const HELP = '설명';
const DICT_URL = 'https://raw.githubusercontent.com/gim305429/-/main/sociolect/dictionary.csv';

/* 통역기의 dictionary.csv와 같은 열. 순서와 이름이 같아야 통역기가 읽습니다 */
const COLS = ['말투', '말', '바꿔 쓸 말', '뜻', '확인 상태', '출처', '찾을 말→바꿀 말', '표준어에서 바꿀 말', '순화어·쉬운 말', '유형', '원어·유래', '예문', '주의', '분류', '쓰임', '자동 감지'];
const SUG_COLS = ['시각', '종류', '말투', '말', '바꿔 쓸 말', '뜻', '예문', '메모', '별명', '상태'];
const GROUPS = ['10대', '2030', '4050', '6070', '판교 IT', '건설 현장', '군대', '게이머', '방송·기자', '공문서', '요식업', '의료계', '임원·상사', '신입·막내', '갑(발주처)', '을(협력사)'];
const STATES = ['대기', '승인', '반려', '반영됨'];
const CHECKS = ['자료 그대로', '공식 순화어', '공식(보도 기준)', '공식 권고', '연구 자료', '참고 자료', '참고', '확인 필요', '사용자 제안'];
const KINDS = ['어휘', '표기', '화용', '문체', '높임'];
const WEIGHTS = ['뚜렷함', '보통', '흔한 말', '사전에만'];

/* 제안 한 칸에 적을 수 있는 길이, 한 기기가 10분에 보낼 수 있는 수, 하루에 받는 수 */
const LIMIT = { word: 40, meaning: 300, alt: 80, example: 200, memo: 300, nick: 20 };
const PER_DEVICE = 5;
const DAILY_MAX = 300;
const CACHE_SEC = 600;

/* 이 스크립트가 쓰는 시트: 시트에 붙어 있으면 그 시트, 따로 만든 프로젝트면 setup이 만든 시트 */
function book() {
  const active = SpreadsheetApp.getActive();
  if (active) return active;
  const id = PropertiesService.getScriptProperties().getProperty('BOOK_ID');
  if (id) { try { return SpreadsheetApp.openById(id); } catch (err) {} }
  return null;
}

/* ---------- 처음 설정 ---------- */
function setup() {
  const notes = [];
  let ss = book();
  if (!ss) {
    ss = SpreadsheetApp.create('사회 방언 사전');
    PropertiesService.getScriptProperties().setProperty('BOOK_ID', ss.getId());
    notes.push('시트 \'사회 방언 사전\'을 새로 만들었어요.');
  }

  // 사전 탭: 비어 있으면 깃허브의 dictionary.csv를 가져와 채움(이미 있으면 건드리지 않음)
  let dict = ss.getSheetByName(DICT);
  if (!dict) dict = ss.insertSheet(DICT, 0);
  if (dict.getLastRow() < 2) {
    let rows = null;
    try {
      const res = UrlFetchApp.fetch(DICT_URL, { muteHttpExceptions: true });
      if (res.getResponseCode() === 200) {
        const parsed = Utilities.parseCsv(res.getContentText('UTF-8').replace(/^﻿/, ''));
        if (parsed.length > 1 && parsed[0].join('|') === COLS.join('|')) rows = parsed;
      }
    } catch (err) {}
    if (rows) {
      dict.clear();
      dict.getRange(1, 1, rows.length, COLS.length).setValues(rows.map(r => COLS.map((_, i) => toCell(r[i] || ''))));
      notes.push(`사전 ${rows.length - 1}개를 가져왔어요.`);
    } else {
      dict.getRange(1, 1, 1, COLS.length).setValues([COLS]);
      notes.push('깃허브에서 사전을 가져오지 못했어요. dictionary.csv를 파일 → 가져오기로 \'사전\' 탭에 넣어 주세요(첫 줄은 열 이름).');
    }
  } else {
    notes.push('사전 탭에 이미 내용이 있어서 그대로 두었어요.');
  }
  dressDict(dict);

  // 제안 탭
  let sug = ss.getSheetByName(SUG);
  if (!sug) sug = ss.insertSheet(SUG);
  if (sug.getLastRow() < 1) sug.getRange(1, 1, 1, SUG_COLS.length).setValues([SUG_COLS]);
  dressSug(sug);

  // 설명 탭
  let help = ss.getSheetByName(HELP);
  if (!help) help = ss.insertSheet(HELP);
  writeHelp(help);

  // 처음 생긴 빈 시트 지우기
  ss.getSheets().forEach(sh => {
    if ([DICT, SUG, HELP].indexOf(sh.getName()) < 0 && sh.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(sh);
  });

  // 시트를 고치면 바로 반영되게: '사전'을 고치면 캐시를 비우고, '제안'에서 '승인'을 고르면 사전에 넣음
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'whenEdited') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('whenEdited').forSpreadsheet(ss).onEdit().create();

  clearCache();
  onOpen();
  say(notes.concat('제안 탭과 설명 탭을 준비했어요.', '시트 주소: ' + ss.getUrl(), '검토 페이지 관리 키: ' + adminKey(), '이제 배포 → 새 배포 → 웹 앱으로 배포하세요. 이미 배포했다면 배포 관리 → 수정 → 버전 \'새 버전\'으로 다시 배포하세요.').join('\n'));
}

/* ---------- 검토 페이지 관리 키 ----------
   검토 페이지는 이 키가 있어야 제안을 보고 승인할 수 있어요. 키는 스크립트 속성에만 저장됨 */
function adminKey() {
  const props = PropertiesService.getScriptProperties();
  let key = props.getProperty('ADMIN_KEY');
  if (!key) {
    const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
    const bytes = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
    let s = '';
    for (let i = 0; i < 12; i++) s += abc[parseInt(bytes.substr(i * 2, 2), 16) % abc.length];
    key = s.slice(0, 4) + '-' + s.slice(4, 8) + '-' + s.slice(8, 12);
    props.setProperty('ADMIN_KEY', key);
  }
  return key;
}
/* 실행 로그에 관리 키 보여 주기 */
function showAdminKey() { say('검토 페이지 관리 키: ' + adminKey()); }
/* 키가 새어 나갔을 때: 새 키로 바꾸기(예전 키는 더 못 씀) */
function newAdminKey() { PropertiesService.getScriptProperties().deleteProperty('ADMIN_KEY'); showAdminKey(); }

/* ---------- 메뉴 ---------- */
/* 시트를 열 때 메뉴를 붙임. 편집기에서 직접 실행하면 시트 화면이 없어서 메뉴를 붙일 수 없으니 그냥 넘어감 */
function onOpen() {
  try {
    SpreadsheetApp.getUi().createMenu('사회 방언 사전')
      .addItem('승인한 제안 사전에 넣기', 'applyApproved')
      .addItem('고친 사전 바로 보이게 하기', 'clearCache')
      .addSeparator()
      .addItem('처음 설정 다시 하기', 'setup')
      .addToUi();
  } catch (err) {
    console.log('onOpen은 시트를 열 때 저절로 실행돼요. 처음 설정은 함수 목록에서 setup을 골라 실행하세요.');
  }
}

/* 시트를 고칠 때(setup이 걸어 둔 트리거로 실행)
   '사전' 탭: 통역기가 바로 새 사전을 받도록 캐시를 비움
   '제안' 탭: 상태 칸에 '승인'을 고르면 승인한 제안을 사전에 넣음 */
function whenEdited(e) {
  if (!e || !e.range) return;
  const sh = e.range.getSheet(), name = sh.getName();
  if (name === DICT) { clearCache(); return; }
  if (name !== SUG) return;
  const col = SUG_COLS.indexOf('상태') + 1, r = e.range;
  if (r.getRow() < 2 || col < r.getColumn() || col > r.getLastColumn()) return;
  const vals = sh.getRange(r.getRow(), col, r.getNumRows(), 1).getDisplayValues();
  if (vals.some(v => String(v[0]).trim() === '승인')) applyApproved();
}

function dressDict(sh) {
  sh.setFrozenRows(1);
  sh.getRange(1, 1, 1, COLS.length).setFontWeight('bold').setBackground('#e8eefc');
  const n = Math.max(sh.getMaxRows() - 1, 1);
  const list = (col, values) => sh.getRange(2, COLS.indexOf(col) + 1, n, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(values, true).setAllowInvalid(true).build());
  list('말투', GROUPS);
  list('확인 상태', CHECKS);
  list('유형', KINDS);
  list('자동 감지', WEIGHTS);
  sh.setColumnWidth(1, 90); sh.setColumnWidth(2, 140); sh.setColumnWidth(3, 160); sh.setColumnWidth(4, 320);
}

function dressSug(sh) {
  sh.setFrozenRows(1);
  sh.getRange(1, 1, 1, SUG_COLS.length).setFontWeight('bold').setBackground('#fdeccf');
  const n = Math.max(sh.getMaxRows() - 1, 1);
  const stateCol = SUG_COLS.indexOf('상태') + 1;
  sh.getRange(2, stateCol, n, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(STATES, true).setAllowInvalid(false).build());
  sh.getRange(2, SUG_COLS.indexOf('종류') + 1, n, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(['새 말', '고침'], true).setAllowInvalid(true).build());
  sh.getRange(2, SUG_COLS.indexOf('말투') + 1, n, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(GROUPS, true).setAllowInvalid(true).build());
  const r = sh.getRange(2, stateCol, n, 1);
  const color = (text, bg) => SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(text).setBackground(bg).setRanges([r]).build();
  sh.setConditionalFormatRules([color('대기', '#fff3c4'), color('승인', '#cdeccf'), color('반려', '#f4d3d3'), color('반영됨', '#e3e3e3')]);
  sh.getRange(2, 1, n, 1).setNumberFormat('yyyy-mm-dd hh:mm');
  sh.setColumnWidth(1, 130); sh.setColumnWidth(4, 130); sh.setColumnWidth(6, 280); sh.setColumnWidth(8, 220);
}

function writeHelp(sh) {
  const lines = [
    ['사회 방언 통역기 사전', ''],
    ['이 시트가 통역기의 사전이에요', '깃허브 버전 통역기는 열 때마다 이 시트의 \'사전\' 탭을 읽어요. 고친 내용은 바로(늦어도 10분 안에) 보여요. 열 이름과 순서는 바꾸지 마세요.'],
    ['제안이 들어오면', '\'제안\' 탭에 상태 \'대기\'로 쌓여요. 읽어 보고 상태를 \'승인\' 또는 \'반려\'로 바꾸세요.'],
    ['사전에 넣기', '상태를 \'승인\'으로 바꾸면 그 줄이 바로 사전에 들어가고 상태가 \'반영됨\'으로 바뀌어요. 칸을 다듬을 거면 승인하기 전에 고치세요. 시트 메뉴가 보이면 \'사회 방언 사전 → 승인한 제안 사전에 넣기\'로도 할 수 있어요.'],
    ['검토 페이지', '태블릿·휴대폰에서는 https://gim305429.github.io/-/sociolect/admin.html 에서 관리 키를 넣고 제안을 고치고 승인·반려할 수 있어요. 관리 키는 Apps Script에서 showAdminKey를 실행하면 실행 로그에 나와요.'],
    ['이미 있는 말이면', '같은 말투에 같은 말이 사전에 있으면 새 줄을 만들지 않고 그 줄을 고쳐요. 제안에서 비어 있는 칸은 건드리지 않고, 출처에 제안자를 덧붙여요.'],
    ['새로 들어가는 말', '확인 상태는 \'사용자 제안\', 자동 감지는 \'보통\'으로 들어가요. 밥, 체크처럼 일상에서도 흔한 말이면 자동 감지를 \'흔한 말\'로 바꿔 주세요. 그래야 엉뚱한 문장을 그 말투로 착각하지 않아요.'],
    ['메모 칸', '제안자가 적은 고칠 점이나 출처예요. 사전에는 들어가지 않으니 필요하면 직접 옮겨 적으세요.'],
    ['받는 양', `한 기기는 10분에 ${PER_DEVICE}개, 전체는 하루 ${DAILY_MAX}개까지 받아요. 같은 말투·말·뜻의 제안이 최근에 있으면 다시 쌓지 않아요.`],
    ['공유', '시트 자체는 \'제한됨\'으로 두세요(제안자 별명이 들어 있어요). 통역기는 웹 앱 주소로만 사전을 읽고 제안을 보내요.'],
    ['스크립트를 고쳤다면', '배포 → 배포 관리 → 수정(연필) → 버전 \'새 버전\' → 배포. 그래야 웹 앱 주소는 그대로이고 내용만 바뀌어요.'],
    ['', ''],
    ['사전 열', '설명'],
    ['말투', '통역기의 말투 이름 그대로(10대, 판교 IT, 군대 …)'],
    ['말', '그 말투에서 쓰는 표현'],
    ['바꿔 쓸 말', '표준어로 통역할 때 그 자리에 넣는 짧은 말. 비우면 뜻만 보여 주고 바꾸지 않아요'],
    ['뜻', '사전 화면에 보이는 풀이'],
    ['확인 상태', '자료 그대로, 공식 순화어, 확인 필요, 사용자 제안 등'],
    ['출처', '어디서 온 말인지'],
    ['찾을 말→바꿀 말', '문장에서 찾을 표기와 바꿀 말. 여러 개는 ; 로 나눔. \'(바꾸지 않음)\'은 찾기만 하고 바꾸지 않음, \'말(찾기만)\'은 그 표기를 찾기만 함. 비우면 말→바꿔 쓸 말'],
    ['표준어에서 바꿀 말', '표준어 문장을 이 말투로 바꿀 때 찾을 표준어. 여러 개는 ; 로 나눔'],
    ['순화어·쉬운 말', '권장하는 다듬은 말'],
    ['유형', '어휘, 표기, 화용, 문체, 높임'],
    ['원어·유래', '원래 말이나 유래'],
    ['예문', '이 말이 들어간 예문'],
    ['주의', '쓸 때 조심할 점(통역 결과에 주의로 보임)'],
    ['분류', '말투 안의 작은 분류'],
    ['쓰임', '어디서 어떻게 쓰는지'],
    ['자동 감지', '뚜렷함(그 말투에서만 씀), 보통, 흔한 말(그 말투의 다른 표현이 함께 있을 때만 바꿈), 사전에만(통역에서 찾지 않음)']
  ];
  sh.clear();
  sh.getRange(1, 1, lines.length, 2).setValues(lines).setWrap(true).setVerticalAlignment('top');
  sh.getRange(1, 1).setFontSize(16).setFontWeight('bold');
  const head = lines.findIndex(l => l[0] === '사전 열') + 1;
  if (head > 0) sh.getRange(head, 1, 1, 2).setFontWeight('bold').setBackground('#e8eefc');
  sh.setColumnWidth(1, 170); sh.setColumnWidth(2, 640);
}

/* ---------- 통역기가 사전을 읽을 때(GET) ---------- */
function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) || 'csv';
  if (action === 'ping') {
    const ss = book(), sh = ss && ss.getSheetByName(DICT);
    return json({ ok: true, rows: sh ? Math.max(sh.getLastRow() - 1, 0) : 0, time: new Date().toISOString() });
  }
  return ContentService.createTextOutput(dictCSV()).setMimeType(ContentService.MimeType.TEXT);
}

/* '사전' 탭을 통역기의 CSV 형식으로. 열은 이름으로 찾아서 COLS 순서로 냄 */
function dictCSV() {
  const cache = CacheService.getScriptCache();
  const n = +(cache.get('csv:n') || 0);
  if (n) {
    const keys = [];
    for (let i = 0; i < n; i++) keys.push('csv:' + i);
    const got = cache.getAll(keys);
    if (keys.every(k => got[k] != null)) return keys.map(k => got[k]).join('');
  }
  const ss = book(), sh = ss && ss.getSheetByName(DICT);
  const vals = sh ? sh.getDataRange().getDisplayValues() : [COLS];
  const head = vals[0].map(x => String(x).trim());
  const at = COLS.map(c => head.indexOf(c));
  const q = v => /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  const body = vals.slice(1)
    .filter(r => String(r[at[0]] || '').trim() && String(r[at[1]] || '').trim())
    .map(r => at.map(i => q(i < 0 ? '' : String(r[i]).replace(/\r?\n/g, ' '))).join(','));
  const text = [COLS.join(',')].concat(body).join('\n') + '\n';
  // 캐시 한 칸은 100KB까지라 2만 자씩 나눠 담음
  try {
    const parts = {};
    let k = 0;
    for (let i = 0; i < text.length; i += 20000) parts['csv:' + (k++)] = text.slice(i, i + 20000);
    parts['csv:n'] = String(k);
    cache.putAll(parts, CACHE_SEC);
  } catch (err) {}
  return text;
}

function clearCache() {
  const cache = CacheService.getScriptCache();
  const keys = ['csv:n'];
  for (let i = 0; i < 60; i++) keys.push('csv:' + i);
  cache.removeAll(keys);
}

/* ---------- 통역기에서 제안을 보낼 때(POST) ----------
   통역기는 머리글 없이 JSON 글자를 본문으로 보냄(브라우저의 사전 확인 요청을 피하려고) */
function doPost(e) {
  let d;
  try { d = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { return json({ ok: false, error: 'bad_input' }); }
  if (!d || typeof d !== 'object') return json({ ok: false, error: 'bad_input' });
  if (d.admin) return json(admin(d));
  if (d.hp) return json({ ok: true }); // 사람 눈에 안 보이는 칸을 채운 건 자동 프로그램

  const s = k => clean(d[k]);
  const v = { kind: s('kind'), group: s('group'), word: s('word'), meaning: s('meaning'), alt: s('alt'), example: s('example'), memo: s('memo'), nick: s('nick'), cid: s('cid').slice(0, 64) };
  if (v.kind !== '새 말' && v.kind !== '고침') return json({ ok: false, error: 'bad_input' });
  if (GROUPS.indexOf(v.group) < 0) return json({ ok: false, error: 'bad_group' });
  if (!v.word || !v.meaning) return json({ ok: false, error: 'bad_input' });
  for (const k in LIMIT) if (v[k].length > LIMIT[k]) return json({ ok: false, error: 'too_long' });

  const cache = CacheService.getScriptCache();
  const rk = 'rl:' + (v.cid || 'none');
  const sent = +(cache.get(rk) || 0);
  if (sent >= PER_DEVICE) return json({ ok: false, error: 'too_many' });

  if (!book()) return json({ ok: false, error: 'no_sheet' });
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return json({ ok: false, error: 'busy' });
  try {
    const props = PropertiesService.getScriptProperties();
    const day = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
    const today = props.getProperty('day') === day ? +(props.getProperty('dayN') || 0) : 0;
    if (today >= DAILY_MAX) return json({ ok: false, error: 'full' });

    const sh = sugSheet();
    const last = sh.getLastRow();
    if (last > 1) {
      const n = Math.min(300, last - 1);
      const rows = sh.getRange(last - n + 1, 1, n, 6).getDisplayValues();
      if (rows.some(r => r[1] === v.kind && r[2] === v.group && r[3] === v.word && r[5] === v.meaning)) return json({ ok: true, dup: true });
    }
    sh.appendRow([new Date()].concat([v.kind, v.group, v.word, v.alt, v.meaning, v.example, v.memo, v.nick, '대기'].map(toCell)));
    props.setProperties({ day: day, dayN: String(today + 1) });
    cache.put(rk, String(sent + 1), 600);
  } finally {
    lock.releaseLock();
  }
  return json({ ok: true });
}

/* ---------- 승인한 제안을 사전에 넣기 ---------- */
/* 시트 메뉴와 시트에서 '승인'을 골랐을 때 */
function applyApproved() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  let r;
  try { r = applyCore({}); } finally { lock.releaseLock(); }
  if (r.error) { say(r.error); return; }
  say(`새로 넣은 말 ${r.added}개, 고친 말 ${r.fixed}개를 사전에 반영했어요.` + (r.skipped ? ` 말투나 말이 비어 있어 건너뛴 제안 ${r.skipped}개는 '승인'으로 남겨 두었어요.` : ''));
}

/* '승인' 상태인 제안을 사전에 넣고 '반영됨'으로 바꿈. opts.row: 이 줄만(시트 줄 번호), opts.weight: 새 말의 자동 감지 값
   잠금은 부르는 쪽에서 잡음 */
function applyCore(opts) {
  opts = opts || {};
  const ss = book();
  if (!ss) return { error: '시트가 아직 없어요. 먼저 setup을 실행하세요.' };
  const sug = sugSheet();
  const dict = ss.getSheetByName(DICT);
  if (!dict) return { error: '\'사전\' 탭이 없어요. 먼저 setup을 실행하세요.' };
  let added = 0, fixed = 0, skipped = 0;
  const sv = sug.getDataRange().getValues();
  const H = sv[0].map(x => String(x).trim());
  const c = name => H.indexOf(name);
  const dv = dict.getDataRange().getValues();
  const DH = dv[0].map(x => String(x).trim());
  const dc = name => DH.indexOf(name);
  if (COLS.some(x => dc(x) < 0)) return { error: '\'사전\' 탭의 열 이름이 바뀌었어요. 첫 줄을 원래대로 돌려 주세요.' };
  const tz = Session.getScriptTimeZone();
  const idx = {};
  for (let i = 1; i < dv.length; i++) idx[String(dv[i][dc('말투')]).trim() + '|' + String(dv[i][dc('말')]).trim()] = i;

  for (let i = 1; i < sv.length; i++) {
    if (opts.row && i + 1 !== opts.row) continue;
    const r = sv[i];
    if (String(r[c('상태')]).trim() !== '승인') continue;
    const get = name => String(r[c(name)] == null ? '' : r[c(name)]).trim();
    const g = get('말투'), w = get('말');
    if (GROUPS.indexOf(g) < 0 || !w) { skipped++; continue; }
    const when = Utilities.formatDate(r[c('시각')] instanceof Date ? r[c('시각')] : new Date(), tz, 'yyyy-MM-dd');
    const tag = `사용자 제안(${get('별명') || '익명'}, ${when})`;
    const at = idx[g + '|' + w];
    if (at) {
      const row = dv[at].slice();
      if (get('바꿔 쓸 말')) row[dc('바꿔 쓸 말')] = get('바꿔 쓸 말');
      if (get('뜻')) row[dc('뜻')] = get('뜻');
      if (get('예문')) row[dc('예문')] = get('예문');
      if (opts.weight && WEIGHTS.indexOf(opts.weight) >= 0) row[dc('자동 감지')] = opts.weight;
      const ref = String(row[dc('출처')] || '').trim();
      row[dc('출처')] = (ref ? ref + '; ' : '') + (get('종류') === '고침' ? '고침 ' : '') + tag;
      dict.getRange(at + 1, 1, 1, row.length).setValues([row.map(toCell)]);
      dv[at] = row;
      fixed++;
    } else {
      const row = DH.map(() => '');
      row[dc('말투')] = g;
      row[dc('말')] = w;
      row[dc('바꿔 쓸 말')] = get('바꿔 쓸 말');
      row[dc('뜻')] = get('뜻');
      row[dc('확인 상태')] = '사용자 제안';
      row[dc('출처')] = tag;
      row[dc('유형')] = '어휘';
      row[dc('예문')] = get('예문');
      row[dc('자동 감지')] = opts.weight && WEIGHTS.indexOf(opts.weight) >= 0 ? opts.weight : '보통';
      dict.appendRow(row.map(toCell));
      dv.push(row);
      idx[g + '|' + w] = dv.length - 1;
      added++;
    }
    sug.getRange(i + 1, c('상태') + 1).setValue('반영됨');
  }
  clearCache();
  return { added: added, fixed: fixed, skipped: skipped };
}

/* ---------- 검토 페이지(admin.html)에서 오는 요청 ----------
   { admin:'list', key }                       제안 목록과 사전에 이미 있는 같은 말
   { admin:'decide', key, row, stamp, state, edits:{group,word,meaning,alt,example}, weight }
        state: '승인'(바로 사전에 넣음) · '반려' · '대기'(되돌리기) */
function admin(d) {
  const cache = CacheService.getScriptCache();
  const fails = +(cache.get('adminFail') || 0);
  if (fails >= 10) return { ok: false, error: 'locked' };
  if (String(d.key || '') !== adminKey()) {
    cache.put('adminFail', String(fails + 1), 600);
    return { ok: false, error: 'bad_key' };
  }
  const ss = book();
  if (!ss) return { ok: false, error: 'no_sheet' };
  if (d.admin === 'list') return adminList(ss);
  if (d.admin === 'decide') {
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(20000)) return { ok: false, error: 'busy' };
    try { return adminDecide(ss, d); } finally { lock.releaseLock(); }
  }
  return { ok: false, error: 'bad_input' };
}

function stampOf(v) { return v instanceof Date ? v.toISOString() : String(v); }

function adminList(ss) {
  const sug = sugSheet();
  const sv = sug.getDataRange().getValues();
  const H = sv[0].map(x => String(x).trim());
  const c = name => H.indexOf(name);
  const dict = ss.getSheetByName(DICT);
  const dv = dict ? dict.getDataRange().getDisplayValues() : [COLS];
  const DH = dv[0].map(x => String(x).trim());
  const dc = name => DH.indexOf(name);
  const idx = {};
  for (let i = 1; i < dv.length; i++) idx[String(dv[i][dc('말투')]).trim() + '|' + String(dv[i][dc('말')]).trim()] = dv[i];
  const items = [];
  const from = Math.max(1, sv.length - 500);
  for (let i = from; i < sv.length; i++) {
    const r = sv[i];
    const get = name => c(name) < 0 || r[c(name)] == null ? '' : String(r[c(name)]).trim();
    if (!get('말')) continue;
    const ex = idx[get('말투') + '|' + get('말')];
    items.push({
      row: i + 1, stamp: stampOf(r[c('시각')]),
      time: r[c('시각')] instanceof Date ? Utilities.formatDate(r[c('시각')], Session.getScriptTimeZone(), 'M월 d일 HH:mm') : get('시각'),
      kind: get('종류'), group: get('말투'), word: get('말'), alt: get('바꿔 쓸 말'), meaning: get('뜻'),
      example: get('예문'), memo: get('메모'), nick: get('별명'), state: get('상태') || '대기',
      existing: ex ? { alt: ex[dc('바꿔 쓸 말')], meaning: ex[dc('뜻')], example: ex[dc('예문')], weight: ex[dc('자동 감지')], check: ex[dc('확인 상태')] } : null
    });
  }
  items.reverse();
  return { ok: true, items: items, sheetUrl: ss.getUrl(), groups: GROUPS, weights: WEIGHTS };
}

function adminDecide(ss, d) {
  const sug = sugSheet();
  const row = Math.floor(+d.row);
  if (!(row >= 2 && row <= sug.getLastRow())) return { ok: false, error: 'gone' };
  const H = sug.getRange(1, 1, 1, sug.getLastColumn()).getValues()[0].map(x => String(x).trim());
  const c = name => H.indexOf(name);
  const cur = sug.getRange(row, 1, 1, H.length).getValues()[0];
  // 그사이 줄이 지워지거나 밀렸으면 다른 제안을 건드리지 않게 막음
  if (stampOf(cur[c('시각')]) !== String(d.stamp)) return { ok: false, error: 'gone' };
  const state = String(d.state || '');
  if (['승인', '반려', '대기'].indexOf(state) < 0) return { ok: false, error: 'bad_input' };
  if (String(cur[c('상태')]).trim() === '반영됨') return { ok: false, error: 'done' };

  // 검토하면서 고친 칸을 제안 줄에 먼저 적어 둠(기록이 최종 내용과 같도록)
  const e = d.edits || {};
  const put = (name, key, max) => {
    if (e[key] === undefined) return null;
    const v = clean(e[key]).slice(0, max);
    sug.getRange(row, c(name) + 1).setValue(toCell(v));
    return v;
  };
  if (e.group !== undefined && GROUPS.indexOf(clean(e.group)) < 0) return { ok: false, error: 'bad_group' };
  put('말투', 'group', 40);
  const w = put('말', 'word', LIMIT.word);
  const m = put('뜻', 'meaning', LIMIT.meaning);
  put('바꿔 쓸 말', 'alt', LIMIT.alt);
  put('예문', 'example', LIMIT.example);
  if (state === '승인' && (w === '' || m === '')) return { ok: false, error: 'bad_input' };

  sug.getRange(row, c('상태') + 1).setValue(state);
  if (state !== '승인') return { ok: true, state: state };
  const r = applyCore({ row: row, weight: String(d.weight || '') });
  if (r.error) return { ok: false, error: 'apply', msg: r.error };
  if (r.skipped) return { ok: false, error: 'bad_input' };
  return { ok: true, state: '반영됨', added: r.added, fixed: r.fixed };
}

/* ---------- 도움 함수 ---------- */
function sugSheet() {
  const ss = book();
  let sh = ss.getSheetByName(SUG);
  if (!sh) { sh = ss.insertSheet(SUG); sh.getRange(1, 1, 1, SUG_COLS.length).setValues([SUG_COLS]); dressSug(sh); }
  return sh;
}

/* 한 줄 글자로 다듬기: 제어 문자를 빼고 줄바꿈은 띄어쓰기로 */
function clean(x) {
  return String(x == null ? '' : x).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\s*[\r\n]+\s*/g, ' ').trim();
}

/* 시트가 수식·숫자·날짜로 읽을 만한 글자(-다나까, 2030, 86, =…)는 앞에 ' 를 붙여 글자 그대로 둠 */
function toCell(x) {
  if (typeof x !== 'string') return x;
  return /^\s*([=+\-@]|[\d.,]+%?\s*$|\d{1,4}[\/.\-]\d{1,2}([\/.\-]\d{1,4})?\s*$|\d+:\d+\s*$|(true|false)\s*$)/i.test(x) ? "'" + x : x;
}

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function say(msg) {
  console.log(msg);
  try { SpreadsheetApp.getUi().alert(msg); return; } catch (err) {}
  try { book().toast(msg, '사회 방언 사전', 10); } catch (err) {}
}
