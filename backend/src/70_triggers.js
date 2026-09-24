/**
 * Scheduled triggers — daily overdue reminders and the approval digest.
 *
 * Trigger state is mirrored into SystemConfig so getSettings() never has to call the slow ScriptApp.getProjectTriggers() on every page load.
 */

// ============================================
// TRIGGERS
// ============================================

function setupDailyReminderTrigger() {
  removeDailyReminderTrigger();
  ScriptApp.newTrigger('sendRemindersForOverdueBills')
    .timeBased().everyDays(1).atHour(Number(getConfigValue('AUTO_REMINDER_TIME', 9))).create();
}

function removeDailyReminderTrigger() {
  const triggers = ScriptApp.getProjectTriggers();
  triggers.forEach(t => {
    if(t.getHandlerFunction() === 'sendRemindersForOverdueBills') ScriptApp.deleteTrigger(t);
  });
}

// Daily 8pm (ADMIN_REPORT_TIME) digest: email each bill owner (PaidBy) the list of
// payment confirmations still awaiting THEIR approval. NOTE: this is a trigger handler,
// so its name must NOT end in '_' (Apps Script can't invoke private functions).
function sendPendingApprovalDigest() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const billSheet = ss.getSheetByName(CONFIG.SHEET.BILL);
  const splitSheet = ss.getSheetByName(CONFIG.SHEET.SPLIT);
  if (!billSheet || !splitSheet) {
    logEvent('INFO', 'APPROVAL_DIGEST', 'Skipped: missing Bill/SplitDetail sheet.', 'System');
    return 0;
  }

  const clubName = getConfigValue('CLUB_NAME', 'HBAC');
  const webAppUrl = getConfigValue('PUBLIC_APP_URL', CONFIG.DEFAULT_CONFIG.PUBLIC_APP_URL);
  const memberMap = getMemberMap_();

  // billId -> { desc, payerId, status }
  const billInfo = new Map();
  billSheet.getDataRange().getValues().slice(1).forEach(r => {
    billInfo.set(String(r[0]), { desc: r[1], payerId: String(r[3]), status: r[CONFIG.COLS.BILL.STATUS - 1] });
  });

  // Group PENDING splits by the owner who must approve them (skip rejected bills).
  const byOwner = new Map(); // payerId -> [{desc, memberName, amount}]
  splitSheet.getDataRange().getValues().slice(1).forEach(r => {
    if (r[CONFIG.COLS.SPLIT.PAID_STATUS - 1] !== CONFIG.VALUES.PAID_STATUS_PENDING) return;
    const info = billInfo.get(String(r[0]));
    if (!info || info.status !== CONFIG.VALUES.BILL_STATUS_OPEN) return; // only live bills (excl. pending-approval/rejected/done)
    (byOwner.get(info.payerId) || byOwner.set(info.payerId, []).get(info.payerId)).push({
      desc: info.desc, memberName: getMemberName_(memberMap, r[1]), amount: Number(r[2])
    });
  });

  let quota = remainingMailQuota_();
  let sent = 0;
  byOwner.forEach((items, ownerId) => {
    const owner = memberMap.get(String(ownerId));
    if (!owner || !owner.email || !items.length) return;
    if (quota <= 0) return;
    try {
      sendApprovalDigestEmail_(owner, items, clubName, webAppUrl);
      quota--;
      sent++;
    } catch (e) {
      logEvent('ERROR', 'APPROVAL_DIGEST', `Failed for ${owner.email}: ${e.message}`, 'System');
    }
  });
  logEvent('INFO', 'APPROVAL_DIGEST', `Sent ${sent} digest email(s) for pending approvals.`, 'System');
  return sent;
}

function sendApprovalDigestEmail_(owner, items, clubName, webAppUrl) {
  const rows = items.map(it => `
    <tr>
      <td style="padding: 12px 15px; border-bottom: 1px solid #e2e8f0; font-size: 14px;">${escapeHtml_(it.memberName)}</td>
      <td style="padding: 12px 15px; border-bottom: 1px solid #e2e8f0; font-size: 14px; color: #64748b;">${escapeHtml_(it.desc)}</td>
      <td style="padding: 12px 15px; border-bottom: 1px solid #e2e8f0; font-weight: bold; text-align: right; color: #0284c7;">${Number(it.amount).toLocaleString()} đ</td>
    </tr>`).join('');
  sendMailObj_({
    to: owner.email,
    name: clubName + " Finance",
    subject: `[${clubName}] ${items.length} khoản thanh toán chờ bạn duyệt`,
    htmlBody: `
      <div style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #333; line-height: 1.6; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden;">
        <div style="background-color: #0ea5e9; padding: 20px; text-align: center;">
          <h2 style="color: white; margin: 0; font-size: 20px;">THANH TOÁN CHỜ DUYỆT</h2>
        </div>
        <div style="padding: 30px;">
          <p style="margin-top: 0;">Chào <strong>${owner.fullName}</strong>,</p>
          <p>Có <strong>${items.length}</strong> khoản thành viên đã báo chuyển khoản và đang chờ bạn xác nhận cho các bill bạn là người trả hộ:</p>
          <table style="width: 100%; border-collapse: collapse; margin: 20px 0; background-color: #f8fafc; border-radius: 8px; border: 1px solid #e2e8f0;">
            <tr>
              <td style="padding: 12px 15px; border-bottom: 2px solid #e2e8f0; font-size: 12px; color: #64748b; text-transform: uppercase;">Người nộp</td>
              <td style="padding: 12px 15px; border-bottom: 2px solid #e2e8f0; font-size: 12px; color: #64748b; text-transform: uppercase;">Nội dung</td>
              <td style="padding: 12px 15px; border-bottom: 2px solid #e2e8f0; font-size: 12px; color: #64748b; text-transform: uppercase; text-align: right;">Số tiền</td>
            </tr>
            ${rows}
          </table>
          <div style="text-align: center;">
            <a href="${webAppUrl}#/approvals" style="background-color: #0284c7; color: white; padding: 12px 25px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">Vào web để duyệt</a>
          </div>
        </div>
        <div style="background-color: #f9fafb; padding: 15px; text-align: center; font-size: 12px; color: #9ca3af; border-top: 1px solid #e5e7eb;">
          <p style="margin: 0;">Email này được gửi tự động lúc cuối ngày.</p>
        </div>
      </div>
    `
  });
}

function setupDailyReportTrigger() {
  removeDailyReportTrigger();
  ScriptApp.newTrigger('sendPendingApprovalDigest')
    .timeBased().everyDays(1).atHour(Number(getConfigValue('ADMIN_REPORT_TIME', 20))).create();
}

function removeDailyReportTrigger() {
  ScriptApp.getProjectTriggers().forEach(t => {
    if (t.getHandlerFunction() === 'sendPendingApprovalDigest') ScriptApp.deleteTrigger(t);
  });
}

