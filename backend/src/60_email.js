/**
 * Email — templates and delivery.
 *
 * Every send goes through sendMail_() in 61_mail_transport.js, which routes to the SMTP service and falls back to MailApp. Do not call MailApp directly from here.
 */

// ============================================
// CORE LOGIC (EMAILS, SYNC)
// ============================================

// A split still "worth notifying/reminding": not yet PAID and not PENDING (the member
// already transferred and is awaiting the bill owner's approval). Shared by every
// email/reminder path so they never drift apart.
function isActionableUnpaid_(status) {
  return status !== CONFIG.VALUES.PAID_STATUS_PAID
      && status !== CONFIG.VALUES.PAID_STATUS_PENDING;
}

function sendEmailsForBill_(billId) {
  const debts = getDebtsForBill_(billId);
  const clubName = getConfigValue('CLUB_NAME', 'HBAC');
  const webAppUrl = getConfigValue('PUBLIC_APP_URL', CONFIG.DEFAULT_CONFIG.PUBLIC_APP_URL);

  debts.forEach(d => {
    if(isActionableUnpaid_(d.paidStatus) && d.email) {
       try {
         sendMailObj_({
          to: d.email,
          name: clubName + " Finance",
          subject: `[${clubName}] Thông báo chi phí mới #${billId}`,
          htmlBody: `
            <div style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #333; line-height: 1.6; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden;">
              <div style="background-color: #0ea5e9; padding: 20px; text-align: center;">
                <h2 style="color: white; margin: 0; font-size: 20px;">KHOẢN CHI MỚI</h2>
              </div>
              <div style="padding: 30px;">
                <p style="margin-top: 0;">Chào <strong>${escapeHtml_(d.name)}</strong>,</p>
                <p><strong>${clubName}</strong> vừa ghi nhận một khoản chi mới có sự tham gia của bạn. Dưới đây là thông tin chi tiết:</p>
                
                <table style="width: 100%; border-collapse: collapse; margin: 25px 0; background-color: #f8fafc; border-radius: 8px; border: 1px solid #e2e8f0;">
                  <tr>
                    <td style="padding: 15px; border-bottom: 1px solid #e2e8f0; color: #64748b; font-size: 14px;">Mã khoản chi</td>
                    <td style="padding: 15px; border-bottom: 1px solid #e2e8f0; font-weight: bold; text-align: right;">#${billId}</td>
                  </tr>
                  <tr>
                    <td style="padding: 15px; border-bottom: 1px solid #e2e8f0; color: #64748b; font-size: 14px;">Nội dung</td>
                    <td style="padding: 15px; border-bottom: 1px solid #e2e8f0; font-weight: bold; text-align: right;">${escapeHtml_(d.description)}</td>
                  </tr>
                  <tr>
                    <td style="padding: 15px; color: #64748b; font-size: 14px;">Số tiền</td>
                    <td style="padding: 15px; font-weight: bold; color: #0284c7; font-size: 18px; text-align: right;">${Number(d.amount).toLocaleString()} đ</td>
                  </tr>
                </table>

              <div style="text-align: center; margin-bottom: 25px;">
                   <p style="font-size: 13px; color: #6b7280; margin-bottom: 10px;">Quét mã VietQR để thanh toán:</p>
                   <img src="${escapeHtml_(d.qrUrl)}" alt="VietQR Payment" style="width: 200px; height: auto; border: 1px solid #e5e7eb; border-radius: 8px; padding: 5px;" />
                  

                <div style="text-align: center;">
                  <a href="${webAppUrl}#/portal?bill=${billId}" style="background-color: #0284c7; color: white; padding: 12px 25px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">Xác nhận thanh toán</a>
                </div>
              </div>
              <div style="background-color: #f9fafb; padding: 15px; text-align: center; font-size: 12px; color: #9ca3af; border-top: 1px solid #e5e7eb;">
                <p style="margin: 0;">Email này được gửi tự động.</p>
                <p style="margin: 5px 0 0 0;">Vui lòng xác nhận thanh toán trên web.</p>
              </div>
            </div>
          `
        });
       } catch (e) {
         logEvent('ERROR', 'SEND_EMAIL', `Failed for ${d.email}: ${e.message}`, 'System');
       }
    }
  });
  logEvent('INFO', 'SEND_EMAIL', `Emails for Bill ${billId} processed`, 'System');
}


function sendRemindersForOverdueBills() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const splitSheet = ss.getSheetByName(CONFIG.SHEET.SPLIT);
  const billSheet = ss.getSheetByName(CONFIG.SHEET.BILL);
  if (!splitSheet || !billSheet) {
    logEvent('INFO', 'REMINDER_RUN', 'Skipped: missing Bill/SplitDetail sheet.', 'System');
    return 0;
  }

  const splitData = splitSheet.getDataRange().getValues();
  const billData = billSheet.getDataRange().getValues();
  const clubName = getConfigValue('CLUB_NAME', 'HBAC');
  const webAppUrl = getConfigValue('PUBLIC_APP_URL', CONFIG.DEFAULT_CONFIG.PUBLIC_APP_URL);
  const threshold = Number(getConfigValue('REMINDER_DAYS_THRESHOLD', CONFIG.DEFAULT_CONFIG.REMINDER_DAYS_THRESHOLD));
  const maxR = Number(getConfigValue('MAX_REMINDERS', CONFIG.DEFAULT_CONFIG.MAX_REMINDERS));
  const now = new Date();
  const memberMap = getMemberMap_(); // O(1) lookup instead of .find() per split
  let quota = remainingMailQuota_(); // stop before silently failing on the daily cap

  const billsMap = new Map();
  billData.slice(1).forEach(r => billsMap.set(String(r[0]), { desc: r[1], date: new Date(r[5]), status: r[CONFIG.COLS.BILL.STATUS - 1] }));

  // Accumulate REMINDER_COUNT updates and flush in ONE setValues at the end.
  const countCol = splitData.slice(1).map(r => [Number(r[CONFIG.COLS.SPLIT.REMINDER_COUNT - 1]) || 0]);
  let count = 0, anyBump = false; const remindedBills = new Set();
  for (let i = 1; i < splitData.length; i++) {
    // Skip PAID and PENDING (already transferred, awaiting owner approval).
    if (!isActionableUnpaid_(splitData[i][5])) continue;

    const billInfo = billsMap.get(String(splitData[i][0]));
    if (!billInfo || isNaN(billInfo.date.getTime())) continue;
    // Only remind for live bills — never for pending-approval or rejected ones.
    if (billInfo.status !== CONFIG.VALUES.BILL_STATUS_OPEN) continue;

    const daysDiff = Math.floor((now - billInfo.date) / (1000 * 60 * 60 * 24));
    if (daysDiff <= threshold) continue;

    // Respect the configured reminder cap (0 = unlimited). Read the count BEFORE sending.
    const prevCount = Number(splitData[i][7]) || 0;
    if (maxR > 0 && prevCount >= maxR) continue;

    const member = memberMap.get(String(splitData[i][1]));
    if (!member || !member.email) continue;

    if (quota <= 0) {
      logEvent('WARNING', 'REMINDER_RUN', 'Hết quota gửi mail trong ngày — dừng sớm, còn khoản chưa nhắc.', 'System');
      break;
    }

    try {
      sendReminderEmail_({
        name: member.fullName,
        email: member.email,
        description: billInfo.desc,
        amount: Number(splitData[i][2]),
        qrUrl: splitData[i][3]
      }, splitData[i][0], clubName, webAppUrl);

      quota--;
      countCol[i - 1][0] = prevCount + 1;
      anyBump = true;
      count++;
      remindedBills.add(String(splitData[i][0]));
    } catch (e) {
      logEvent('ERROR', 'REMINDER_RUN', `Failed for ${member.email}: ${e.message}`, 'System');
    }
  }

  if (anyBump) splitSheet.getRange(2, CONFIG.COLS.SPLIT.REMINDER_COUNT, countCol.length, 1).setValues(countCol);
  // Mark each reminded bill's "Reminded" (REMINDER_SENT) column with the run time — previously
  // this column was written false at creation and never updated again.
  if (remindedBills.size) {
    const billRows = billData.slice(1);
    const sentCol = billRows.map(r => [r[CONFIG.COLS.BILL.REMINDER_SENT - 1]]);
    billRows.forEach((r, idx) => { if (remindedBills.has(String(r[0]))) sentCol[idx][0] = now; });
    billSheet.getRange(2, CONFIG.COLS.BILL.REMINDER_SENT, sentCol.length, 1).setValues(sentCol);
  }
  logEvent('INFO', 'REMINDER_RUN', `Auto-reminder executed. Sent ${count} reminder(s) for overdue bills.`, 'System');
  return count;
}

// Shared reminder-email template (used by both the manual "REMIND_UNPAID" action and the auto-reminder)
function sendReminderEmail_(d, billId, clubName, webAppUrl) {
  sendMailObj_({
    to: d.email,
    name: clubName + " Finance",
    subject: `[NHẮC NHỞ] Thông báo quá hạn #${billId} - ${clubName}`,
    htmlBody: `
      <div style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #333; line-height: 1.6; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden;">
        <div style="background-color: #ef4444; padding: 20px; text-align: center;">
          <h2 style="color: white; margin: 0; font-size: 20px;">THÔNG BÁO NHẮC NỢ</h2>
        </div>
        <div style="padding: 30px;">
          <p style="margin-top: 0;">Chào <strong>${escapeHtml_(d.name)}</strong>,</p>
          <p>Đây là thông báo nhắc nhở về khoản chi phí chưa được thanh toán tại <strong>${clubName}</strong>. Vui lòng kiểm tra và thanh toán sớm để tránh ảnh hưởng đến quỹ chung.</p>
          <table style="width: 100%; border-collapse: collapse; margin: 25px 0; background-color: #fff1f2; border-radius: 8px; border: 1px solid #fecdd3;">
            <tr>
              <td style="padding: 15px; border-bottom: 1px solid #fecdd3; color: #881337; font-size: 14px;">Mã khoản chi</td>
              <td style="padding: 15px; border-bottom: 1px solid #fecdd3; font-weight: bold; text-align: right;">#${billId}</td>
            </tr>
            <tr>
              <td style="padding: 15px; border-bottom: 1px solid #fecdd3; color: #881337; font-size: 14px;">Nội dung</td>
              <td style="padding: 15px; border-bottom: 1px solid #fecdd3; font-weight: bold; text-align: right;">${escapeHtml_(d.description)}</td>
            </tr>
            <tr>
              <td style="padding: 15px; color: #881337; font-size: 14px;">Số tiền cần thanh toán</td>
              <td style="padding: 15px; font-weight: bold; color: #e11d48; font-size: 18px; text-align: right;">${Number(d.amount).toLocaleString()} đ</td>
            </tr>
          </table>
          <div style="text-align: center; margin-bottom: 25px;">
            <p style="font-size: 13px; color: #6b7280; margin-bottom: 10px;">Quét mã VietQR để thanh toán nhanh:</p>
            <img src="${escapeHtml_(d.qrUrl)}" alt="VietQR Payment" style="width: 200px; height: auto; border: 1px solid #e5e7eb; border-radius: 8px; padding: 5px;" />
          </div>
          <div style="text-align: center;">
            <a href="${webAppUrl}#/portal?bill=${billId}" style="background-color: #ef4444; color: white; padding: 12px 25px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">Truy cập web để xác nhận</a>
          </div>
        </div>
        <div style="background-color: #f9fafb; padding: 15px; text-align: center; font-size: 12px; color: #9ca3af; border-top: 1px solid #e5e7eb;">
          <p style="margin: 0;">Email này được gửi tự động.</p>
          <p style="margin: 5px 0 0 0;">Vui lòng xác nhận thanh toán trên web nếu chưa xác nhận.</p>
        </div>
      </div>
    `
  });
}

// Notify the bill creator that their pending bill was rejected (with the admin's reason).
function sendRejectionEmail_(creator, billId, description, total, reason, clubName) {
  sendMailObj_({
    to: creator.email,
    name: clubName + " Finance",
    subject: `[${clubName}] Bill #${billId} đã bị từ chối`,
    htmlBody: `
      <div style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #333; line-height: 1.6; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden;">
        <div style="background-color: #ef4444; padding: 20px; text-align: center;">
          <h2 style="color: white; margin: 0; font-size: 20px;">BILL BỊ TỪ CHỐI</h2>
        </div>
        <div style="padding: 30px;">
          <p style="margin-top: 0;">Chào <strong>${escapeHtml_(creator.fullName)}</strong>,</p>
          <p>Khoản chi bạn tạo tại <strong>${clubName}</strong> đã <strong>không được duyệt</strong> và đã bị gỡ khỏi hệ thống. Chi tiết:</p>
          <table style="width: 100%; border-collapse: collapse; margin: 25px 0; background-color: #fff1f2; border-radius: 8px; border: 1px solid #fecdd3;">
            <tr>
              <td style="padding: 15px; border-bottom: 1px solid #fecdd3; color: #881337; font-size: 14px;">Mã khoản chi</td>
              <td style="padding: 15px; border-bottom: 1px solid #fecdd3; font-weight: bold; text-align: right;">#${billId}</td>
            </tr>
            <tr>
              <td style="padding: 15px; border-bottom: 1px solid #fecdd3; color: #881337; font-size: 14px;">Nội dung</td>
              <td style="padding: 15px; border-bottom: 1px solid #fecdd3; font-weight: bold; text-align: right;">${escapeHtml_(description)}</td>
            </tr>
            <tr>
              <td style="padding: 15px; border-bottom: 1px solid #fecdd3; color: #881337; font-size: 14px;">Số tiền</td>
              <td style="padding: 15px; border-bottom: 1px solid #fecdd3; font-weight: bold; text-align: right;">${Number(total).toLocaleString()} đ</td>
            </tr>
            <tr>
              <td style="padding: 15px; color: #881337; font-size: 14px;">Lý do từ chối</td>
              <td style="padding: 15px; font-weight: bold; color: #e11d48; text-align: right;">${reason || '(không ghi rõ)'}</td>
            </tr>
          </table>
          <p style="font-size: 13px; color: #6b7280;">Nếu bạn cho rằng đây là nhầm lẫn, vui lòng liên hệ ban quản trị hoặc tạo lại khoản chi.</p>
        </div>
        <div style="background-color: #f9fafb; padding: 15px; text-align: center; font-size: 12px; color: #9ca3af; border-top: 1px solid #e5e7eb;">
          <p style="margin: 0;">Email này được gửi tự động.</p>
        </div>
      </div>
    `
  });
}

function syncBillStatusIfDone_(billId) {
   // Check if all splits for this bill are PAID
   const ss = SpreadsheetApp.getActiveSpreadsheet();
   const splitSheet = ss.getSheetByName(CONFIG.SHEET.SPLIT);
   const billSheet = ss.getSheetByName(CONFIG.SHEET.BILL);
   
   const splits = splitSheet.getDataRange().getValues();
   let allPaid = true;
   let hasSplits = false;
   
   for(let i=1; i<splits.length; i++) {
     if(String(splits[i][0]) === String(billId)) {
       hasSplits = true;
       if(splits[i][5] !== CONFIG.VALUES.PAID_STATUS_PAID) {
         allPaid = false;
         break;
       }
     }
   }
   
   if(hasSplits && allPaid) {
     const bills = billSheet.getDataRange().getValues();
     for(let j=1; j<bills.length; j++) {
       if(String(bills[j][0]) === String(billId)) {
         billSheet.getRange(j+1, CONFIG.COLS.BILL.STATUS).setValue(CONFIG.VALUES.BILL_STATUS_DONE);
         break;
       }
     }
   }
}

// Remove every SplitDetail row for a bill (used when a pending bill is rejected, so its
// splits can never trigger reminders). Iterate bottom-up so deleteRow doesn't shift
// indexes out from under us.
function deleteSplitsForBill_(billId) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const splitSheet = ss.getSheetByName(CONFIG.SHEET.SPLIT);
  if (!splitSheet) return 0;
  const data = splitSheet.getDataRange().getValues();
  let removed = 0;
  for (let i = data.length - 1; i >= 1; i--) {
    if (String(data[i][0]) === String(billId)) { splitSheet.deleteRow(i + 1); removed++; }
  }
  return removed;
}

function getDebtsForBill_(billId) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const splitSheet = ss.getSheetByName(CONFIG.SHEET.SPLIT);
  const billSheet = ss.getSheetByName(CONFIG.SHEET.BILL);
  if (!splitSheet || !billSheet) return [];

  const sData = splitSheet.getDataRange().getValues();
  const bData = billSheet.getDataRange().getValues();

  const bill = bData.find(r => String(r[0]) === String(billId));
  if(!bill) return [];

  const results = [];
  const memberMap = getMemberMap_();

  for(let i=1; i<sData.length; i++) {
    if(String(sData[i][0]) === String(billId)) {
      const m = memberMap.get(String(sData[i][1]));
      if(m) {
        results.push({
          memberId: String(sData[i][1]),
          name: m.fullName, email: m.email,
          amount: sData[i][2], qrUrl: sData[i][3],
          transferContent: sData[i][4], paidStatus: sData[i][5],
          description: bill[1]
        });
      }
    }
  }
  return results;
}

