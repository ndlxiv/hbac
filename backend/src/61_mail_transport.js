/**
 * Mail transport — the single seam every outgoing email passes through.
 *
 * WHY THIS EXISTS: Apps Script cannot speak SMTP. The runtime offers
 * UrlFetchApp (HTTP only) and no raw sockets, so port 587/465 is unreachable
 * from here. Real SMTP therefore needs a Node process; that is the `mailer`
 * workspace, deployed as a Vercel function, and this file is how the backend
 * reaches it.
 *
 * Routing is decided by the MAIL_TRANSPORT key in the SystemConfig sheet:
 *
 *   'smtp'    → POST to the mailer service (signed), fall back to MailApp on failure
 *   'mailapp' → MailApp only (the original behaviour)
 *
 * Because it is a sheet value rather than code, switching back after an SMTP
 * incident takes effect immediately and needs no redeploy.
 *
 * Secrets live in PropertiesService, NOT in SystemConfig — that sheet is
 * readable by anyone who can open the spreadsheet.
 */

/** Shared secret + endpoint, from Script Properties. */
function mailerConfig_() {
  var props = PropertiesService.getScriptProperties();
  return {
    url: props.getProperty('MAILER_URL') || '',
    secret: props.getProperty('MAILER_SHARED_SECRET') || '',
  };
}

/**
 * HMAC-SHA256 over `timestamp.body`, hex.
 *
 * The timestamp is inside the signed payload so a captured request cannot be
 * replayed later — the mailer rejects anything older than its own window.
 */
function signMailRequest_(secret, timestamp, body) {
  var bytes = Utilities.computeHmacSha256Signature(timestamp + '.' + body, secret);
  return bytes
    .map(function (b) {
      var v = (b < 0 ? b + 256 : b).toString(16);
      return v.length === 1 ? '0' + v : v;
    })
    .join('');
}

/**
 * Sends one email.
 *
 * Returns { ok, via, error } rather than throwing, so a failed send to one
 * member never aborts a loop that still has others to notify — the old code
 * logged INFO "processed" even when sends had failed, which is what this
 * return value is meant to make visible.
 */
function sendMail_(to, subject, htmlBody, fromName) {
  var mode = String(getConfigValue('MAIL_TRANSPORT', CONFIG.DEFAULT_CONFIG.MAIL_TRANSPORT));

  if (mode === 'smtp') {
    try {
      sendViaMailer_(to, subject, htmlBody, fromName);
      return { ok: true, via: 'smtp' };
    } catch (e) {
      // SMTP is down or misconfigured: fall through to MailApp rather than
      // silently dropping a payment reminder.
      try { logEvent('WARN', 'MAIL_FALLBACK', to + ': ' + e.message, 'System'); } catch (e2) {}
    }
  }

  try {
    MailApp.sendEmail({ to: to, subject: subject, htmlBody: htmlBody, name: fromName || getConfigValue('CLUB_NAME', 'HBAC') });
    return { ok: true, via: 'mailapp' };
  } catch (e) {
    try { logEvent('ERROR', 'MAIL_SEND_FAILED', to + ': ' + e.message, 'System'); } catch (e2) {}
    return { ok: false, via: 'mailapp', error: e.message };
  }
}

function sendViaMailer_(to, subject, htmlBody, fromName) {
  var cfg = mailerConfig_();
  if (!cfg.url || !cfg.secret) throw new Error('MAILER_URL/MAILER_SHARED_SECRET chưa cấu hình');

  var timestamp = String(Date.now());
  var body = JSON.stringify({ to: to, subject: subject, html: htmlBody, fromName: fromName || getConfigValue('CLUB_NAME', 'HBAC') });
  var signature = signMailRequest_(cfg.secret, timestamp, body);

  var res = UrlFetchApp.fetch(cfg.url, {
    method: 'post',
    contentType: 'application/json',
    payload: body,
    headers: { 'X-HBAC-Timestamp': timestamp, 'X-HBAC-Signature': signature },
    muteHttpExceptions: true, // read the status ourselves so the message says what went wrong
  });

  var code = res.getResponseCode();
  if (code < 200 || code >= 300) {
    throw new Error('mailer HTTP ' + code + ': ' + String(res.getContentText()).slice(0, 200));
  }
}

/**
 * Remaining MailApp quota, used by the callers that batch.
 *
 * Under SMTP the Gmail cap no longer applies, so report a high number instead
 * of letting a caller stop early for a limit that is not in force. The mailer
 * enforces the provider's own limits on its side.
 */
function remainingMailQuota_() {
  if (String(getConfigValue('MAIL_TRANSPORT', CONFIG.DEFAULT_CONFIG.MAIL_TRANSPORT)) === 'smtp') {
    return Number.MAX_SAFE_INTEGER;
  }
  return MailApp.getRemainingDailyQuota();
}

/**
 * Object-form wrapper matching MailApp.sendEmail's signature.
 *
 * The call sites pass { to, name, subject, htmlBody } with large inline HTML
 * templates; keeping the same shape means routing them through the seam is a
 * one-word change at each site rather than a rewrite of the templates.
 */
function sendMailObj_(opts) {
  // opts.name is the sender display name the templates set (e.g. "HBAC Finance").
  return sendMail_(opts.to, opts.subject, opts.htmlBody, opts.name);
}
