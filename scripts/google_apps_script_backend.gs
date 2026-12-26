/**
 * TOEIC Flashcard — Serverless Gmail Cloud Sync & Daily Study Reminder
 * Paste into https://script.google.com -> Deploy -> New deployment -> Web app
 * - Execute as: Me (your Gmail account)
 * - Who has access: Anyone (protected by your optional syncPasscode)
 */

var FOLDER_NAME = 'TOEIC_Flashcard_Sync';
var PROP_CONFIG_KEY = 'TOEIC_SYNC_META_V1';

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function getOrCreateSyncFolder_() {
  var folders = DriveApp.getFoldersByName(FOLDER_NAME);
  if (folders.hasNext()) {
    return folders.next();
  }
  return DriveApp.createFolder(FOLDER_NAME);
}

function sanitizeEmailKey_(email) {
  return String(email || 'default')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '_');
}

function readBackupFile_(email) {
  var folder = getOrCreateSyncFolder_();
  var fileName = 'progress_' + sanitizeEmailKey_(email) + '.json';
  var files = folder.getFilesByName(fileName);
  if (!files.hasNext()) {
    return null;
  }
  var content = files.next().getBlob().getDataAsString('UTF-8');
  return JSON.parse(content);
}

function writeBackupFile_(email, payload) {
  var folder = getOrCreateSyncFolder_();
  var fileName = 'progress_' + sanitizeEmailKey_(email) + '.json';
  var files = folder.getFilesByName(fileName);
  var text = JSON.stringify(payload, null, 2);
  if (files.hasNext()) {
    files.next().setContent(text);
  } else {
    folder.createFile(fileName, text, MimeType.PLAIN_TEXT);
  }
}

function configureDailyTrigger_(enabled, reminderTime, timezone) {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'sendDailyStudyReminder') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  if (!enabled) {
    return;
  }
  var parts = String(reminderTime || '20:00').split(':');
  var hour = Math.min(23, Math.max(0, parseInt(parts[0], 10) || 20));
  var minute = Math.min(59, Math.max(0, parseInt(parts[1], 10) || 0));
  var builder = ScriptApp.newTrigger('sendDailyStudyReminder')
    .timeBased()
    .atHour(hour)
    .nearMinute(minute)
    .everyDays(1);
  if (timezone) {
    builder.inTimezone(timezone);
  }
  builder.create();
}

function computeSrsStats_(payload) {
  var now = Date.now();
  var srs = (payload && payload.srs) || {};
  var ids = Object.keys(srs);
  var dueCount = 0;
  var levels = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

  for (var i = 0; i < ids.length; i++) {
    var item = srs[ids[i]];
    if (!item) continue;
    var lvl = Math.min(5, Math.max(1, Number(item.level || 1)));
    levels[lvl] = (levels[lvl] || 0) + 1;
    if (Number(item.nextReview || 0) <= now) {
      dueCount++;
    }
  }
  return {
    learnedCount: ids.length,
    dueCount: dueCount,
    levels: levels,
  };
}

function sendReminderEmailNow_(meta, payload, isTest) {
  var targetEmail = String(
    (meta && meta.email) || Session.getActiveUser().getEmail() || ''
  ).trim();
  if (!targetEmail) {
    throw new Error('Missing recipient Gmail address.');
  }
  var stats = computeSrsStats_(payload);
  var appUrl = (meta && meta.appUrl) || 'http://localhost:5173/';
  var subjectPrefix = isTest ? '[ Gửi thử ] ' : '';
  var subject =
    subjectPrefix +
    (stats.dueCount > 0
      ? 'TOEIC Flashcard: ' +
        stats.dueCount +
        ' từ đã đến Thời điểm vàng cần ôn hôm nay'
      : 'TOEIC Flashcard: Nhắc lịch luyện từ vựng TOEIC mỗi ngày');

  var htmlBody =
    '<div style="font-family:Inter,-apple-system,Segoe UI,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e5e5e5;border-radius:16px;color:#111111;background:#ffffff;">' +
    '<p style="margin:0 0 8px;font-size:12px;color:#666666;text-transform:uppercase;letter-spacing:0.06em;">TOEIC Flashcard · Active Recall</p>' +
    '<h2 style="margin:0 0 12px;font-size:22px;line-height:1.3;">' +
    (stats.dueCount > 0
      ? 'Bạn có ' + stats.dueCount + ' từ đang ở Thời điểm vàng'
      : 'Đến giờ ôn tập từ vựng TOEIC hôm nay') +
    '</h2>' +
    '<p style="margin:0 0 16px;font-size:14px;color:#666666;line-height:1.6;">' +
    'Tổng số từ trong sổ tay: <strong style="color:#111111;">' +
    stats.learnedCount +
    ' từ</strong> (Cấp 1: ' +
    stats.levels[1] +
    ' · Cấp 2: ' +
    stats.levels[2] +
    ' · Cấp 3: ' +
    stats.levels[3] +
    ' · Cấp 4: ' +
    stats.levels[4] +
    ' · Cấp 5: ' +
    stats.levels[5] +
    ').</p>' +
    '<a href="' +
    appUrl +
    '" style="display:inline-block;padding:12px 20px;background:#111111;color:#ffffff;text-decoration:none;border-radius:10px;font-size:14px;font-weight:600;">Mở thẻ ôn tập ngay</a>' +
    '</div>';

  MailApp.sendEmail({
    to: targetEmail,
    subject: subject,
    body:
      'TOEIC Flashcard — Từ đến hạn Thời điểm vàng: ' +
      stats.dueCount +
      ' / Tổng đã học: ' +
      stats.learnedCount +
      '. Mở học ngay: ' +
      appUrl,
    htmlBody: htmlBody,
  });
}

function sendDailyStudyReminder() {
  var rawMeta = PropertiesService.getScriptProperties().getProperty(
    PROP_CONFIG_KEY
  );
  if (!rawMeta) return;
  var meta = JSON.parse(rawMeta);
  if (!meta.reminderEnabled || !meta.email) return;
  var payload = readBackupFile_(meta.email) || {};
  sendReminderEmailNow_(meta, payload, false);
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var props = PropertiesService.getScriptProperties();
    var existingRaw = props.getProperty(PROP_CONFIG_KEY);
    var existingMeta = existingRaw ? JSON.parse(existingRaw) : {};

    if (
      existingMeta.passcode &&
      String(body.passcode || '') !== String(existingMeta.passcode)
    ) {
      return jsonResponse({
        ok: false,
        error: 'Sai mã bảo vệ (Passcode) đồng bộ.',
      });
    }

    var email = String(body.email || existingMeta.email || '').trim();
    if (!email) {
      return jsonResponse({ ok: false, error: 'Thiếu địa chỉ Gmail.' });
    }

    if (body.action === 'pull') {
      var saved = readBackupFile_(email);
      return jsonResponse({
        ok: true,
        hasData: Boolean(saved),
        payload: saved,
        serverTime: Date.now(),
      });
    }

    var nextMeta = {
      email: email,
      passcode:
        typeof body.passcode === 'string'
          ? body.passcode
          : existingMeta.passcode || '',
      appUrl: body.appUrl || existingMeta.appUrl || 'http://localhost:5173/',
      reminderEnabled: Boolean(body.reminderEnabled),
      reminderTime: body.reminderTime || existingMeta.reminderTime || '20:00',
      timezone: body.timezone || existingMeta.timezone || 'Asia/Ho_Chi_Minh',
      updatedAt: Date.now(),
    };
    props.setProperty(PROP_CONFIG_KEY, JSON.stringify(nextMeta));

    if (body.payload) {
      writeBackupFile_(email, body.payload);
    }

    configureDailyTrigger_(
      nextMeta.reminderEnabled,
      nextMeta.reminderTime,
      nextMeta.timezone
    );

    if (body.action === 'test_email') {
      var latestPayload = body.payload || readBackupFile_(email) || {};
      sendReminderEmailNow_(nextMeta, latestPayload, true);
      return jsonResponse({
        ok: true,
        message: 'Đã gửi email nhắc thử tới ' + email,
        serverTime: Date.now(),
      });
    }

    return jsonResponse({
      ok: true,
      message: 'Đã lưu tiến trình vào Google Drive & cập nhật lịch nhắc Gmail.',
      serverTime: Date.now(),
    });
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: String((err && err.message) || err),
    });
  }
}
