/**
 * ระบบบัญชีแผนกวิชาโยธา - Google Apps Script Schema v2
 * การอัปเกรดแบบไม่ทำลายข้อมูล:
 * - คอลัมน์ A:F ของ Transactions ยังคงเป็นข้อมูลเดิม
 * - เพิ่มเฉพาะคอลัมน์ใหม่ทางขวา
 * - Config!A1 (งบประมาณเดิม) ยังคงใช้งานเหมือนเดิม
 * - สร้าง Budgets และ AuditLog เพิ่มโดยไม่แก้แถวรายการเดิม
 */

// Token เดิม ใช้ได้เฉพาะช่วงที่ยังไม่ได้สร้าง Token ใหม่ (ยังไม่ได้รัน setNewSecretToken)
// เมื่อสร้าง Token ใหม่แล้ว Token นี้จะใช้ไม่ได้อีก
const LEGACY_SECRET_TOKEN = 'civil_dept_secret_2024';
const SCHEMA_VERSION = 2;

/** Token จริงเก็บใน Script Properties (ไม่อยู่ในโค้ด) */
function getSecretToken_() {
  return PropertiesService.getScriptProperties().getProperty('SECRET_TOKEN') || LEGACY_SECRET_TOKEN;
}

function isAuthorized_(token) {
  const expected = getSecretToken_();
  const given = String(token || '');
  if (given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ given.charCodeAt(i);
  return diff === 0;
}

/**
 * รันฟังก์ชันนี้ 1 ครั้งจากหน้า Apps Script Editor (เลือกฟังก์ชัน > Run)
 * จะสร้าง Token ใหม่แบบสุ่ม เก็บใน Script Properties และแสดงใน Execution log
 * นำ Token ที่ได้ไปใส่ในหน้า "ตั้งค่าระบบ > Security Token" ของแอป แล้วส่งต่อมือถือด้วย QR Code
 */
function setNewSecretToken() {
  const token = 'cd_' + Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  PropertiesService.getScriptProperties().setProperty('SECRET_TOKEN', token);
  Logger.log('Token ใหม่ (คัดลอกไปใส่ในแอป): ' + token);
  return token;
}

/** ข้อมูลทั้งหมดสำหรับแอป (ใช้ทั้ง GET แบบเดิม และ POST action=getData แบบใหม่) */
function buildDataResponse_() {
  const sheets = ensureSheets_();
  return {
    status: 'success',
    schemaVersion: SCHEMA_VERSION,
    transactions: readTransactions_(sheets.transactions),
    budget: parseNumber_(sheets.config.getRange('A1').getValue()),
    openingBalance: parseNumber_(getConfigValue_(sheets.config, 'openingBalance')),
    defaultUser: String(getConfigValue_(sheets.config, 'defaultUser') || ''),
    budgetPlans: readObjects_(sheets.budgets, BUDGET_HEADERS),
    auditLogs: readObjects_(sheets.audit, AUDIT_HEADERS).slice(-200).reverse()
  };
}

const CORE_HEADERS = ['id','date','type','details','category','amount'];
const META_HEADERS = [
  'referenceNo','documentType','documentDate','counterparty','originalReference','fiscalYear','fundSource','project','status',
  'paymentMethod','accountName','bankReference','bankPostedDate','reconciliationStatus','statementBalance','reconciliationDifference','taxId','invoiceNo',
  'subtotal','vatAmount','withholdingTax','netAmount','createdBy','approvedBy','approvedAt','paidAt','attachmentUrl',
  'changeReason','notes','createdAt','updatedAt','updatedBy','reconciledAt'
];
const TRANSACTION_HEADERS = CORE_HEADERS.concat(META_HEADERS);
const BUDGET_HEADERS = ['id','fiscalYear','month','project','fundSource','category','initialBudget','addedBudget','transferredIn','reducedBudget','transferredOut','committed','createdAt','createdBy'];
const AUDIT_HEADERS = ['id','timestamp','action','transactionId','referenceNo','user','reason','snapshot'];

function doGet(e) {
  if (!e || !isAuthorized_(e.parameter.token)) return response_({ status: 'error', message: 'Unauthorized' });
  try {
    return response_(buildDataResponse_());
  } catch (err) {
    return response_({ status: 'error', message: String(err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const request = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!isAuthorized_(request.token)) return response_({ status: 'error', message: 'Unauthorized' });
    // อ่านข้อมูลผ่าน POST เพื่อไม่ให้ Token ไปอยู่ใน URL / log (ไม่ต้องล็อก เพราะไม่เขียนข้อมูล)
    if (String(request.action || '') === 'getData') return response_(buildDataResponse_());
    lock.waitLock(30000);
    const sheets = ensureSheets_();
    const action = String(request.action || '');

    if (action === 'addTransaction') {
      const t = validateTransaction_(request.transaction);
      if (findRowById_(sheets.transactions, t.id) > 0) throw new Error('Duplicate transaction id');
      sheets.transactions.appendRow(transactionRowForSheet_(sheets.transactions, t));
      appendAudit_(sheets.audit, 'เพิ่มรายการ', t, request.reason || t.changeReason || '', request.user || t.createdBy || '');
    } else if (action === 'editTransaction') {
      const incoming = validateTransaction_(request.transaction);
      const row = findRowById_(sheets.transactions, incoming.id);
      if (row < 2) throw new Error('Transaction not found');
      const previous = readTransactionAtRow_(sheets.transactions, row);
      const merged = Object.assign({}, previous, incoming, {
        createdAt: incoming.createdAt || previous.createdAt || new Date().toISOString(),
        createdBy: incoming.createdBy || previous.createdBy || '',
        updatedAt: new Date().toISOString()
      });
      const rowValues = transactionRowForSheet_(sheets.transactions, merged, row);
      sheets.transactions.getRange(row, 1, 1, rowValues.length).setValues([rowValues]);
      appendAudit_(sheets.audit, 'แก้ไขรายการ', merged, incoming.changeReason || '', incoming.updatedBy || incoming.createdBy || '');
    } else if (action === 'deleteTransaction') {
      const id = cleanText_(request.id, 100);
      const row = findRowById_(sheets.transactions, id);
      if (row < 2) throw new Error('Transaction not found');
      const previous = readTransactionAtRow_(sheets.transactions, row);
      sheets.transactions.deleteRow(row);
      appendAudit_(sheets.audit, 'ลบรายการ', previous, request.reason || '', request.user || '');
    } else if (action === 'saveBudget') {
      const budget = parseNumber_(request.budget);
      if (budget < 0 || budget > 999999999) throw new Error('Invalid budget');
      sheets.config.getRange('A1').setValue(budget);
      appendAudit_(sheets.audit, 'แก้ไขงบประมาณเดือนปัจจุบัน', null, String(budget), request.user || '');
    } else if (action === 'saveSystemConfig') {
      const opening = parseNumber_(request.openingBalance);
      if (Math.abs(opening) > 999999999) throw new Error('Invalid opening balance');
      setConfigValue_(sheets.config, 'openingBalance', opening);
      setConfigValue_(sheets.config, 'defaultUser', cleanText_(request.defaultUser, 100));
      appendAudit_(sheets.audit, 'แก้ไขการตั้งค่าระบบ', null, 'openingBalance/defaultUser', request.user || request.defaultUser || '');
    } else if (action === 'saveBudgetPlan') {
      const plan = validateBudgetPlan_(request.budgetPlan);
      upsertObject_(sheets.budgets, BUDGET_HEADERS, plan);
      appendAudit_(sheets.audit, 'เพิ่มหรือแก้ไขแผนงบประมาณ', null, [plan.project, plan.fundSource, plan.category].filter(Boolean).join(' / '), request.user || plan.createdBy || '');
    } else if (action === 'deleteBudgetPlan') {
      const id = cleanText_(request.id, 100);
      const row = findRowById_(sheets.budgets, id);
      if (row < 2) throw new Error('Budget plan not found');
      sheets.budgets.deleteRow(row);
      appendAudit_(sheets.audit, 'ลบแผนงบประมาณ', null, id, request.user || '');
    } else {
      throw new Error('Unknown action');
    }
    return response_({ status: 'success', schemaVersion: SCHEMA_VERSION });
  } catch (err) {
    return response_({ status: 'error', message: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

function ensureSheets_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const transactions = ss.getSheetByName('Transactions') || ss.insertSheet('Transactions');
  const config = ss.getSheetByName('Config') || ss.insertSheet('Config');
  const budgets = ss.getSheetByName('Budgets') || ss.insertSheet('Budgets');
  const audit = ss.getSheetByName('AuditLog') || ss.insertSheet('AuditLog');

  ensureTransactionHeaders_(transactions);
  ensureHeaders_(budgets, BUDGET_HEADERS);
  ensureHeaders_(audit, AUDIT_HEADERS);
  return { transactions, config, budgets, audit };
}

function ensureTransactionHeaders_(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, TRANSACTION_HEADERS.length).setValues([TRANSACTION_HEADERS]);
    sheet.setFrozenRows(1);
    return;
  }
  // A:F เป็นตำแหน่งข้อมูลเดิมเสมอ จึงไม่เขียนทับหัวตารางเดิม
  const lastColumn = Math.max(sheet.getLastColumn(), CORE_HEADERS.length);
  const headers = sheet.getRange(1, 1, 1, lastColumn).getValues()[0].map(String);
  META_HEADERS.forEach(header => {
    if (headers.indexOf(header) === -1) {
      const column = headers.length + 1;
      sheet.getRange(1, column).setValue(header);
      headers.push(header);
    }
  });
  sheet.setFrozenRows(1);
}

function ensureHeaders_(sheet, headers) {
  if (sheet.getLastRow() === 0) sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  else {
    const existing = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), headers.length)).getValues()[0].map(String);
    headers.forEach((header, i) => { if (!existing[i]) sheet.getRange(1, i + 1).setValue(header); });
  }
  sheet.setFrozenRows(1);
}

function readTransactions_(sheet) {
  if (sheet.getLastRow() < 2) return [];
  const width = Math.max(sheet.getLastColumn(), TRANSACTION_HEADERS.length);
  const values = sheet.getRange(1, 1, sheet.getLastRow(), width).getValues();
  const headers = values[0].map(String);
  return values.slice(1).filter(row => row.slice(0, 6).some(v => v !== '')).map(row => {
    const t = {};
    CORE_HEADERS.forEach((key, i) => { t[key] = row[i]; });
    META_HEADERS.forEach(key => { const i = headers.indexOf(key); t[key] = i >= 0 ? row[i] : ''; });
    t.id = String(t.id || '');
    t.date = dateString_(t.date);
    t.documentDate = dateString_(t.documentDate);
    t.bankPostedDate = dateString_(t.bankPostedDate);
    t.approvedAt = dateString_(t.approvedAt);
    t.paidAt = dateString_(t.paidAt);
    t.amount = parseNumber_(t.amount);
    ['subtotal','vatAmount','withholdingTax','netAmount','statementBalance','reconciliationDifference'].forEach(k => { t[k] = t[k] === '' ? '' : parseNumber_(t[k]); });
    return t;
  });
}

function readTransactionAtRow_(sheet, rowNumber) {
  const width = Math.max(sheet.getLastColumn(), TRANSACTION_HEADERS.length);
  const headers = sheet.getRange(1, 1, 1, width).getValues()[0].map(String);
  const row = sheet.getRange(rowNumber, 1, 1, width).getValues()[0];
  const t = {};
  CORE_HEADERS.forEach((key, i) => { t[key] = row[i]; });
  META_HEADERS.forEach(key => { const i = headers.indexOf(key); t[key] = i >= 0 ? row[i] : ''; });
  return t;
}

function transactionRow_(t) {
  return TRANSACTION_HEADERS.map(key => {
    if (['date','documentDate','bankPostedDate','approvedAt','paidAt'].indexOf(key) >= 0) return dateString_(t[key]);
    return t[key] === undefined || t[key] === null ? '' : t[key];
  });
}

function transactionRowForSheet_(sheet, t, existingRowNumber) {
  const width = Math.max(sheet.getLastColumn(), CORE_HEADERS.length + META_HEADERS.length);
  const headers = sheet.getRange(1, 1, 1, width).getValues()[0].map(String);
  const row = existingRowNumber ? sheet.getRange(existingRowNumber, 1, 1, width).getValues()[0] : new Array(width).fill('');
  CORE_HEADERS.forEach((key, i) => { row[i] = t[key] === undefined || t[key] === null ? '' : t[key]; });
  META_HEADERS.forEach(key => {
    const i = headers.indexOf(key);
    if (i >= 0) row[i] = ['documentDate','bankPostedDate','approvedAt','paidAt'].indexOf(key) >= 0 ? dateString_(t[key]) : (t[key] === undefined || t[key] === null ? '' : t[key]);
  });
  row[1] = dateString_(t.date);
  return row;
}

function validateTransaction_(input) {
  const t = Object.assign({}, input || {});
  t.id = cleanText_(t.id, 100);
  t.date = dateString_(t.date);
  t.type = String(t.type || '');
  t.details = cleanText_(t.details, 200);
  t.category = cleanText_(t.category, 100);
  t.amount = parseNumber_(t.amount);
  if (!t.id || !/^\d{4}-\d{2}-\d{2}$/.test(t.date)) throw new Error('Invalid id or date');
  if (['income','expense'].indexOf(t.type) === -1) throw new Error('Invalid transaction type');
  if (!t.details || !t.category || t.amount <= 0 || t.amount > 99999999) throw new Error('Invalid transaction data');
  META_HEADERS.forEach(key => {
    if (['subtotal','vatAmount','withholdingTax','netAmount','statementBalance','reconciliationDifference','fiscalYear'].indexOf(key) >= 0) t[key] = t[key] === '' || t[key] === undefined ? '' : parseNumber_(t[key]);
    else t[key] = cleanText_(t[key], key === 'attachmentUrl' ? 500 : 300);
  });
  return t;
}

function validateBudgetPlan_(input) {
  const p = Object.assign({}, input || {});
  p.id = cleanText_(p.id, 100);
  p.fiscalYear = parseInt(p.fiscalYear, 10);
  p.month = parseInt(p.month, 10) || 0;
  if (!p.id || p.fiscalYear < 2500 || p.fiscalYear > 2700 || p.month < 0 || p.month > 12) throw new Error('Invalid budget plan');
  ['project','fundSource','category','createdAt','createdBy'].forEach(k => { p[k] = cleanText_(p[k], 200); });
  ['initialBudget','addedBudget','transferredIn','reducedBudget','transferredOut','committed'].forEach(k => {
    p[k] = parseNumber_(p[k]); if (p[k] < 0 || p[k] > 999999999) throw new Error('Invalid budget amount');
  });
  return p;
}

function readObjects_(sheet, headers) {
  if (sheet.getLastRow() < 2) return [];
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, headers.length).getValues()
    .filter(row => row.some(v => v !== ''))
    .map(row => { const o = {}; headers.forEach((h, i) => { o[h] = row[i]; }); return o; });
}

function upsertObject_(sheet, headers, object) {
  const row = findRowById_(sheet, object.id);
  const values = headers.map(h => object[h] === undefined || object[h] === null ? '' : object[h]);
  if (row >= 2) sheet.getRange(row, 1, 1, headers.length).setValues([values]);
  else sheet.appendRow(values);
}

function findRowById_(sheet, id) {
  if (!id || sheet.getLastRow() < 2) return -1;
  const ids = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return i + 2;
  return -1;
}

function appendAudit_(sheet, action, transaction, reason, user) {
  const snapshot = transaction ? JSON.stringify(transaction) : '';
  sheet.appendRow([
    Utilities.getUuid(), new Date().toISOString(), action,
    transaction ? String(transaction.id || '') : '', transaction ? String(transaction.referenceNo || '') : '',
    cleanText_(user, 100), cleanText_(reason, 300), snapshot
  ]);
}

function getConfigValue_(sheet, key) {
  const last = sheet.getLastRow();
  if (last < 1) return '';
  const values = sheet.getRange(1, 3, last, 2).getValues();
  for (let i = 0; i < values.length; i++) if (String(values[i][0]) === key) return values[i][1];
  return '';
}

function setConfigValue_(sheet, key, value) {
  const last = Math.max(sheet.getLastRow(), 1);
  const values = sheet.getRange(1, 3, last, 2).getValues();
  for (let i = 0; i < values.length; i++) {
    if (String(values[i][0]) === key) { sheet.getRange(i + 1, 4).setValue(value); return; }
  }
  sheet.getRange(last + 1, 3, 1, 2).setValues([[key, value]]);
}

function dateString_(value) {
  if (!value) return '';
  if (Object.prototype.toString.call(value) === '[object Date]' && !isNaN(value.getTime())) return Utilities.formatDate(value, 'Asia/Bangkok', 'yyyy-MM-dd');
  const str = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const d = new Date(str);
  return isNaN(d.getTime()) ? '' : Utilities.formatDate(d, 'Asia/Bangkok', 'yyyy-MM-dd');
}

function parseNumber_(value) {
  const n = Number(value);
  return isFinite(n) ? n : 0;
}

function cleanText_(value, maxLength) {
  return String(value === undefined || value === null ? '' : value).trim().slice(0, maxLength || 300);
}

function response_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

/** ตั้ง Time-driven trigger ให้ทำงานรายสัปดาห์ */
function autoBackupData() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const stamp = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyyMMdd_HHmmss');
  ['Transactions','Config','Budgets','AuditLog'].forEach(sourceName => {
    const source = ss.getSheetByName(sourceName);
    if (!source) return;
    source.copyTo(ss).setName('Backup_' + sourceName + '_' + stamp);
    const backups = ss.getSheets().filter(s => s.getName().indexOf('Backup_' + sourceName + '_') === 0).sort((a,b) => a.getName().localeCompare(b.getName()));
    while (backups.length > 4) ss.deleteSheet(backups.shift());
  });
}
