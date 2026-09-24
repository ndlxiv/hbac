/**
 * Web entry points — doGet and the doPost JSON API gateway.
 *
 * doPost dispatches generically from ACTION_SPECS (98_actions.generated.js), which is generated from shared/contract. Adding an endpoint means editing the contract, not this file.
 */

// ============================================
// CORE: DO GET (WEB APP)
// ============================================
function doGet(e) {
  return HtmlService.createTemplateFromFile('index')
    .evaluate()
    .setTitle('HBAC Finance Hub')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no');
}


/**
 * JSON API gateway.
 *
 * Dispatch and auth are both driven by ACTION_SPECS, which is generated from
 * shared/contract/src/actions.ts. That removes the old hand-maintained
 * switch — 128 lines that had to be kept in step with the frontend's `api`
 * object by hand — and, more importantly, makes the auth level a property of
 * the contract rather than something each handler has to remember to check.
 *
 * Handlers still call requireSession_/requireAdminToken_ themselves. That
 * duplication is deliberate: they are also reachable from the Sheet menu and
 * from triggers, which do not come through here.
 */
function doPost(e) {
  var action;
  try {
    var postData = JSON.parse(e.postData.contents);
    action = postData.action;
    var args = postData.args || [];

    var spec = Object.prototype.hasOwnProperty.call(ACTION_SPECS, action) ? ACTION_SPECS[action] : null;
    if (!spec) throw new Error('Hành động không hợp lệ: ' + action);

    // Arity check before auth: a malformed call must not reach a handler that
    // would read undefined as "no credential supplied".
    if (args.length > spec.argc) throw new Error('Sai số tham số cho: ' + action);

    enforceAuth_(spec, args);

    var fn = this[action];
    if (typeof fn !== 'function') throw new Error('Hành động chưa được cài đặt: ' + action);
    var result = fn.apply(null, args);

    return ContentService.createTextOutput(JSON.stringify({ success: true, data: result }))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    // Only messages from errors we threw on purpose reach the client. Runtime
    // faults (TypeError, Apps Script service errors) return a generic message
    // and are logged server-side, so internals never leak to the browser.
    var msg = (err && err.message) ? String(err.message) : String(err);
    if (!(err instanceof Error) || err.name !== 'Error') {
      try { logEvent('ERROR', 'UNHANDLED', (action || '?') + ': ' + msg, 'System'); } catch (e2) {}
      msg = 'Đã xảy ra lỗi, vui lòng thử lại.';
    }
    return ContentService.createTextOutput(JSON.stringify({ success: false, error: msg }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * Applies the auth level declared in the contract.
 *
 * tokenArg says where the token actually sits, because the positions are
 * inconsistent by history: most endpoints take it first, the older admin
 * endpoints take it last, and createBill carries it inside the payload.
 */
function enforceAuth_(spec, args) {
  if (spec.auth === 'public') return;

  var token = spec.tokenArg === 'payload:token'
    ? (args[0] && args[0].token)
    : args[spec.tokenArg];

  if (spec.auth === 'admin') requireAdminToken_(token);
  else requireSession_(token);
}
