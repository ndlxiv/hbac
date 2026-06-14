# Member Management (Tier 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move member administration into the app — admin can add members (system-generated stable `MemberID`), soft-delete (deactivate/reactivate) instead of deleting rows, and edit name/email — eliminating the manual-sheet-edit class of bugs that corrupted `MemberID` references.

**Architecture:** New admin-only backend endpoints (`addMember`, `setMemberActive`, `updateMemberInfo`) operate on the `Data` sheet; a new `Status` column (col 9) marks active/inactive; new `MemberID`s come from a monotonic `NEXT_MEMBER_ID` counter in `SystemConfig` (never reused). Inactive members are blocked from login, hidden from bill creation, but still resolvable for historical bills/dashboard. Frontend gets an add/deactivate/edit UI in Settings and filters bill-creation to active members.

**Tech Stack:** Google Apps Script (`Code.gs`) backend (Sheet-as-DB), single-file React (`index.html`, Babel-in-browser). Tests run through the local GAS-mock harness (`test/harness.js` + `test/backend.test.js`) with `node`; the harness is **gitignored**, so commits contain only `Code.gs`/`index.html`. GAS runtime itself can't run locally — final verification is a deploy smoke test.

**Branch:** Do all work on a new branch `feat/member-management-tier2` off `main`.

---

## File Structure

- **Modify `Code.gs`** (single backend file — repo convention):
  - `CONFIG.COLS.DATA` → add `STATUS: 9`
  - `SHEET_HEADERS.Data` → add `'Status'`
  - `ensureDataSchema_()` → ensure Status column/header/default + seed `NEXT_MEMBER_ID`
  - new `nextMemberId_()`, `addMember()`, `setMemberActive()`, `updateMemberInfo()`, `isValidEmail_()`
  - `getAllMembers()` → expose `active` (never read PasswordHash)
  - `getMemberAuthByEmail_()`, `login()`, `requestPasswordCode()` → block inactive
  - `createBillFromFormImproved()` → reject inactive payer/members
  - `doPost()` → 3 new cases
- **Modify `index.html`** (single frontend file — repo convention):
  - `api` object → 3 new methods; `CODE_MESSAGES.ACCOUNT_INACTIVE`
  - `SettingsTab` → add-member form, activate/deactivate, edit name/email
  - `CreateBill` → filter to active members
- **Modify `test/harness.js`** (gitignored): seed `Status` column + `NEXT_MEMBER_ID`
- **Modify `test/backend.test.js`** (gitignored): new scenarios

---

## Task 0: Branch

- [ ] **Step 1: Create the feature branch**

Run:
```bash
git checkout main && git checkout -b feat/member-management-tier2
```
Expected: `Switched to a new branch 'feat/member-management-tier2'`

---

## Task 1: Schema constants + `ensureDataSchema_` + `NEXT_MEMBER_ID` seed + `nextMemberId_()`

**Files:**
- Modify: `Code.gs` (CONFIG.COLS.DATA, SHEET_HEADERS.Data, ensureDataSchema_, add nextMemberId_)
- Modify: `test/harness.js` (seed Status + headers)
- Test: `test/backend.test.js`

- [ ] **Step 1: Update the harness seed to include the `Status` column**

In `test/harness.js`, in `SHEET_HEADERS.Data` add `'Status'`:
```js
Data: ['MemberID', 'FullName', 'Email', 'BankCode', 'BankNumber', 'BankOwner', 'Role', 'PasswordHash', 'Status'],
```
And in `defaultSeed()` give each Data row a 9th value `'active'`:
```js
Data: [
  SHEET_HEADERS.Data.slice(),
  ['m-admin', 'Admin', 'admin@hbac.test', '970423', '0001', 'ADMIN ACCT', 'admin', '', 'active'],
  ['m1', 'Alice', 'alice@test', '970423', '1111', 'ALICE', 'member', '', 'active'],
  ['m2', 'Bob', 'bob@test', '970436', '2222', 'BOB', 'member', '', 'active'],
  ['m3', 'Charlie', 'charlie@test', '970407', '3333', 'CHARLIE', 'member', '', 'active']
],
```
Also seed the counter in the `SystemConfig` block: add row `['NEXT_MEMBER_ID', '', '', '']` (empty → lazy-init).

- [ ] **Step 2: Write the failing test**

Append to `test/backend.test.js` (before the final RESULT block):
```js
section('MEMBER MGMT: nextMemberId_ counter');
{
  const be = makeBackend(); const F = be.ctx;
  const a = F.nextMemberId_();
  const b = F.nextMemberId_();
  check('nextMemberId_ returns a value not colliding with existing ids', a !== 'm1' && a !== 'm2');
  check('nextMemberId_ is monotonic (b > a numerically)', Number(b) === Number(a) + 1, a + '->' + b);
}
```

- [ ] **Step 3: Run test to verify it fails**

Run: `node test/backend.test.js`
Expected: FAIL — `F.nextMemberId_ is not a function`

- [ ] **Step 4: Implement schema + counter in `Code.gs`**

In `CONFIG.COLS.DATA` add `STATUS: 9`:
```js
DATA: { MEMBER_ID: 1, FULLNAME: 2, EMAIL: 3, BANK_CODE: 4, BANK_NUMBER: 5, BANK_OWNER: 6, ROLE: 7, PASSWORD_HASH: 8, STATUS: 9 },
```
In `SHEET_HEADERS.Data` add `'Status'`:
```js
Data: ['MemberID', 'FullName', 'Email', 'BankCode', 'BankNumber', 'BankOwner', 'Role', 'PasswordHash', 'Status'],
```
In `ensureDataSchema_()`, change the column guard from `PASSWORD_HASH` to `STATUS`, add the Status header + default, and seed the counter. Replace the body so it reads:
```js
function ensureDataSchema_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(CONFIG.SHEET.DATA);
  if (!sheet) throw new Error('Không tìm thấy sheet "Data".');

  if (sheet.getMaxColumns() < CONFIG.COLS.DATA.STATUS) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), CONFIG.COLS.DATA.STATUS - sheet.getMaxColumns());
  }
  if (!sheet.getRange(1, CONFIG.COLS.DATA.ROLE).getValue()) sheet.getRange(1, CONFIG.COLS.DATA.ROLE).setValue('Role');
  if (!sheet.getRange(1, CONFIG.COLS.DATA.PASSWORD_HASH).getValue()) sheet.getRange(1, CONFIG.COLS.DATA.PASSWORD_HASH).setValue('PasswordHash');
  if (!sheet.getRange(1, CONFIG.COLS.DATA.STATUS).getValue()) sheet.getRange(1, CONFIG.COLS.DATA.STATUS).setValue('Status');

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return;
  // Default blank roles to 'member' AND blank Status to 'active', batched.
  const range = sheet.getRange(2, CONFIG.COLS.DATA.ROLE, lastRow - 1, CONFIG.COLS.DATA.STATUS - CONFIG.COLS.DATA.ROLE + 1);
  const vals = range.getValues(); // columns Role..Status
  let changed = false;
  for (let i = 0; i < vals.length; i++) {
    if (String(vals[i][0]).trim() === '') { vals[i][0] = CONFIG.VALUES.ROLE_MEMBER; changed = true; }            // Role
    const sIdx = CONFIG.COLS.DATA.STATUS - CONFIG.COLS.DATA.ROLE;
    if (String(vals[i][sIdx]).trim() === '') { vals[i][sIdx] = 'active'; changed = true; }                       // Status
  }
  if (changed) range.setValues(vals);

  // Seed the never-reuse member-id counter if absent (= max numeric id + 1).
  if (String(getConfigValue('NEXT_MEMBER_ID', '')).trim() === '') {
    let max = 0;
    getAllMembers().forEach(m => { const n = Number(m.memberId); if (!isNaN(n) && n > max) max = n; });
    setConfigValue_('NEXT_MEMBER_ID', String(max + 1));
  }
}
```

Add the helper near the other member helpers (e.g. right after `getMemberById`):
```js
// Monotonic, never-reused member id from a SystemConfig counter. The collision guard makes
// it correct even if the counter is stale (e.g. seeded data); caller should hold the lock.
function nextMemberId_() {
  const existing = new Set(getAllMembers().map(m => String(m.memberId)));
  let next = Number(getConfigValue('NEXT_MEMBER_ID', 0));
  if (!next || next < 1) {
    let max = 0;
    existing.forEach(id => { const n = Number(id); if (!isNaN(n) && n > max) max = n; });
    next = max + 1;
  }
  while (existing.has(String(next))) next++;            // never hand out an id already in use
  setConfigValue_('NEXT_MEMBER_ID', String(next + 1));
  return String(next);
}

function isValidEmail_(s) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s || '').trim()); }
```

- [ ] **Step 5: Run test to verify it passes**

Run: `node test/backend.test.js`
Expected: the new `nextMemberId_` checks PASS; existing 65 still pass.

- [ ] **Step 6: Commit (Code.gs only — test/ is gitignored)**

```bash
git add Code.gs
git commit -m "feat(member): add Status column schema + NEXT_MEMBER_ID counter + nextMemberId_()

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

## Task 2: `getAllMembers()` exposes `active` (never reads PasswordHash)

**Files:**
- Modify: `Code.gs:884-899` (`getAllMembers`)
- Test: `test/backend.test.js`

- [ ] **Step 1: Write the failing test**

```js
section('MEMBER MGMT: getAllMembers active flag + no password leak');
{
  const be = makeBackend(); const F = be.ctx;
  be.sheet('Data')._data.find(r => r[0] === 'm2')[8] = 'inactive'; // col 9 = Status
  F.invalidateCache_();
  const ms = F.getAllMembers();
  const m1 = ms.find(m => m.memberId === 'm1');
  const m2 = ms.find(m => m.memberId === 'm2');
  check('active member has active=true', m1.active === true);
  check('inactive member has active=false', m2.active === false);
  check('member object never includes passwordHash', ms.every(m => !('passwordHash' in m)));
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node test/backend.test.js`
Expected: FAIL — `m1.active === true` fails (active is undefined).

- [ ] **Step 3: Implement — read Status without touching col 8**

Replace `getAllMembers()` body:
```js
function getAllMembers() {
  if (_cache.members) return _cache.members;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(CONFIG.SHEET.DATA);
  if (!sheet || sheet.getLastRow() < 2) { _cache.members = []; return _cache.members; }
  const lastRow = sheet.getLastRow();
  // Read cols 1..7 (incl Role) and, SEPARATELY, the Status column — NEVER read col 8 (PASSWORD_HASH).
  const base = sheet.getRange(2, 1, lastRow - 1, Math.min(7, sheet.getLastColumn())).getValues();
  const hasStatus = sheet.getLastColumn() >= CONFIG.COLS.DATA.STATUS;
  const statusCol = hasStatus ? sheet.getRange(2, CONFIG.COLS.DATA.STATUS, lastRow - 1, 1).getValues() : null;
  _cache.members = base
    .map((r, i) => ({ r: r, status: statusCol ? statusCol[i][0] : '' }))
    .filter(x => x.r[0])
    .map(x => ({
      memberId: String(x.r[0]), fullName: String(x.r[1]), email: String(x.r[2]),
      bankCode: String(x.r[3]), bankNumber: String(x.r[4]), bankOwner: String(x.r[5]),
      role: normalizeRole_(x.r[6]),
      active: String(x.status).trim().toLowerCase() !== 'inactive'
    }));
  return _cache.members;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node test/backend.test.js`
Expected: PASS (and existing tests still pass).

- [ ] **Step 5: Commit**

```bash
git add Code.gs
git commit -m "feat(member): getAllMembers exposes active flag (still never reads PasswordHash)"
```

---

## Task 3: `addMember(token, info)` (admin)

**Files:**
- Modify: `Code.gs` (add `addMember` near `setMemberRole`)
- Test: `test/backend.test.js`

- [ ] **Step 1: Write the failing test**

```js
section('MEMBER MGMT: addMember');
{
  const be = makeBackend(); const F = be.ctx; const adminTok = be.token('m-admin','admin');
  const r = F.addMember(adminTok, { fullName: 'Dave', email: 'dave@test', bankCode: '970423', bankNumber: '5555', bankOwner: 'DAVE' });
  check('addMember returns new member with stable id', r && r.memberId && r.fullName === 'Dave');
  const row = be.rows('Data').find(d => String(d[0]) === String(r.memberId));
  check('row appended with status active + empty password', row && row[8] === 'active' && row[7] === '');
  check('new member resolvable + active', F.getAllMembers().find(m => m.memberId === r.memberId).active === true);
  let threw = false; try { F.addMember(adminTok, { fullName: 'Dup', email: 'DAVE@test', bankCode:'', bankNumber:'', bankOwner:'' }); } catch(e){ threw = /email/i.test(e.message); }
  check('duplicate email (case-insensitive) rejected', threw);
  let threw2 = false; try { F.addMember(be.token('m1','member'), { fullName:'X', email:'x@test' }); } catch(e){ threw2 = /FORBIDDEN/.test(e.message); }
  check('non-admin addMember rejected', threw2);
}
```

- [ ] **Step 2: Run to verify it fails**

Run: `node test/backend.test.js` → FAIL (`F.addMember is not a function`).

- [ ] **Step 3: Implement**

Add near `setMemberRole`:
```js
function addMember(token, info) {
  requireAdminToken_(token);
  info = info || {};
  const fullName = String(info.fullName == null ? '' : info.fullName).trim();
  const email = String(info.email == null ? '' : info.email).trim();
  if (!fullName) throw new Error('Thiếu họ tên.');
  if (!isValidEmail_(email)) throw new Error('Email không hợp lệ.');
  const norm = normalizeEmail_(email);
  if (getAllMembers().some(m => normalizeEmail_(m.email) === norm)) throw new Error('Email đã được dùng bởi thành viên khác.');

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  let id;
  try {
    id = nextMemberId_();
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEET.DATA);
    sheet.appendRow([id, fullName, email,
      String(info.bankCode || ''), String(info.bankNumber || ''), String(info.bankOwner || ''),
      CONFIG.VALUES.ROLE_MEMBER, '', 'active']);
  } finally {
    lock.releaseLock();
  }
  invalidateCache_('members');
  logEvent('INFO', 'ADD_MEMBER', id + ' / ' + email, 'Admin (Web)');
  return { memberId: id, fullName: fullName, email: email, role: CONFIG.VALUES.ROLE_MEMBER, active: true };
}
```

- [ ] **Step 4: Run to verify it passes** — `node test/backend.test.js` → PASS.

- [ ] **Step 5: Commit**

```bash
git add Code.gs
git commit -m "feat(member): addMember endpoint (admin, counter id, unique email)"
```

---

## Task 4: `setMemberActive(token, memberId, active)` (admin, soft-delete)

**Files:**
- Modify: `Code.gs` (add `setMemberActive` near `setMemberRole`)
- Test: `test/backend.test.js`

- [ ] **Step 1: Write the failing test**

```js
section('MEMBER MGMT: setMemberActive (soft-delete)');
{
  const be = makeBackend(); const F = be.ctx; const adminTok = be.token('m-admin','admin');
  F.setMemberActive(adminTok, 'm2', false);
  check('deactivate sets active=false', F.getMemberById('m2').active === false);
  F.setMemberActive(adminTok, 'm2', true);
  check('reactivate sets active=true', F.getMemberById('m2').active === true);
  let threw = false; try { F.setMemberActive(adminTok, 'm-admin', false); } catch(e){ threw = /chính mình|self/i.test(e.message); }
  check('cannot deactivate own account', threw);
}
```

- [ ] **Step 2: Run to verify it fails** → FAIL (`setMemberActive is not a function`).

- [ ] **Step 3: Implement**

```js
function setMemberActive(token, memberId, active) {
  const s = requireAdminToken_(token);
  const makeActive = (active === true || active === 'true');
  if (!makeActive && String(s.memberId) === String(memberId)) throw new Error('Không thể tự ngừng tài khoản của chính mình.');
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(CONFIG.SHEET.DATA);
  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(memberId)) {
      sheet.getRange(i + 1, CONFIG.COLS.DATA.STATUS).setValue(makeActive ? 'active' : 'inactive');
      invalidateCache_('members');
      logEvent('INFO', makeActive ? 'MEMBER_ACTIVATE' : 'MEMBER_DEACTIVATE', String(memberId), 'Admin (Web)');
      return { success: true, memberId: String(memberId), active: makeActive };
    }
  }
  throw new Error('Không tìm thấy thành viên.');
}
```

- [ ] **Step 4: Run to verify it passes** → PASS.

- [ ] **Step 5: Commit**

```bash
git add Code.gs
git commit -m "feat(member): setMemberActive soft-delete (no self-deactivate)"
```

---

## Task 5: `updateMemberInfo(token, memberId, fullName, email)` (admin)

**Files:**
- Modify: `Code.gs` (add near `setMemberRole`)
- Test: `test/backend.test.js`

- [ ] **Step 1: Write the failing test**

```js
section('MEMBER MGMT: updateMemberInfo');
{
  const be = makeBackend(); const F = be.ctx; const adminTok = be.token('m-admin','admin');
  F.updateMemberInfo(adminTok, 'm2', 'Bobby', 'bobby@test');
  const m2 = F.getMemberById('m2');
  check('name + email updated, id unchanged', m2.fullName === 'Bobby' && m2.email === 'bobby@test' && m2.memberId === 'm2');
  let threw = false; try { F.updateMemberInfo(adminTok, 'm2', 'Bobby', 'alice@test'); } catch(e){ threw = /email/i.test(e.message); }
  check('email collision with another member rejected', threw);
}
```

- [ ] **Step 2: Run to verify it fails** → FAIL.

- [ ] **Step 3: Implement**

```js
function updateMemberInfo(token, memberId, fullName, email) {
  requireAdminToken_(token);
  fullName = String(fullName == null ? '' : fullName).trim();
  email = String(email == null ? '' : email).trim();
  if (!fullName) throw new Error('Thiếu họ tên.');
  if (!isValidEmail_(email)) throw new Error('Email không hợp lệ.');
  const norm = normalizeEmail_(email);
  if (getAllMembers().some(m => String(m.memberId) !== String(memberId) && normalizeEmail_(m.email) === norm))
    throw new Error('Email đã được dùng bởi thành viên khác.');
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(CONFIG.SHEET.DATA);
  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(memberId)) {
      sheet.getRange(i + 1, CONFIG.COLS.DATA.FULLNAME).setValue(fullName);
      sheet.getRange(i + 1, CONFIG.COLS.DATA.EMAIL).setValue(email);
      invalidateCache_('members');
      logEvent('INFO', 'UPDATE_MEMBER', String(memberId) + ' / ' + email, 'Admin (Web)');
      return { success: true };
    }
  }
  throw new Error('Không tìm thấy thành viên.');
}
```

- [ ] **Step 4: Run to verify it passes** → PASS.

- [ ] **Step 5: Commit**

```bash
git add Code.gs
git commit -m "feat(member): updateMemberInfo (name/email, unique email)"
```

---

## Task 6: Block inactive login + password-reset

**Files:**
- Modify: `Code.gs` (`getMemberAuthByEmail_`, `login`, `requestPasswordCode`)
- Test: `test/backend.test.js`

- [ ] **Step 1: Write the failing test**

```js
section('MEMBER MGMT: inactive cannot log in');
{
  const be = makeBackend(); const F = be.ctx;
  // give m1 a password, then deactivate
  const row = be.sheet('Data')._data.find(r => r[0] === 'm1'); row[7] = F.hashPassword_('pw123456');
  F.setMemberActive(be.token('m-admin','admin'), 'm1', false);
  let threw = false; try { F.login('alice@test', 'pw123456'); } catch(e){ threw = /ACCOUNT_INACTIVE/.test(e.message); }
  check('inactive login throws ACCOUNT_INACTIVE', threw);
  let threw2 = false; try { F.requestPasswordCode('alice@test'); } catch(e){ threw2 = /ACCOUNT_INACTIVE/.test(e.message); }
  check('inactive password-reset blocked', threw2);
}
```

- [ ] **Step 2: Run to verify it fails** → FAIL (login succeeds / wrong error).

- [ ] **Step 3: Implement**

In `getMemberAuthByEmail_`, widen the read to include Status and return `active`. Change the width line and the returned object:
```js
  const width = Math.min(CONFIG.COLS.DATA.STATUS, sheet.getLastColumn());
```
and add to the returned object (after `role`):
```js
        active: width >= CONFIG.COLS.DATA.STATUS ? String(rows[i][CONFIG.COLS.DATA.STATUS - 1]).trim().toLowerCase() !== 'inactive' : true,
```
In `login(email, password)`, after the member is fetched and BEFORE/after password check (place right after the `if (!member) ...` not-found throw):
```js
  if (member.active === false) throw new Error('ACCOUNT_INACTIVE: tài khoản đã ngừng hoạt động.');
```
In `requestPasswordCode(email)`, after resolving `member` (the existing `getMemberAuthByEmail_(norm)` result) and before sending the code, add:
```js
  if (member && member.active === false) throw new Error('ACCOUNT_INACTIVE: tài khoản đã ngừng hoạt động.');
```
(Keep the existing silent behavior for "email not found" — only add the inactive guard when a member is found.)

- [ ] **Step 4: Run to verify it passes** → PASS.

- [ ] **Step 5: Commit**

```bash
git add Code.gs
git commit -m "feat(member): block login + password-reset for inactive members"
```

---

## Task 7: `createBillFromFormImproved` rejects inactive payer/members

**Files:**
- Modify: `Code.gs` (validation block in `createBillFromFormImproved`)
- Test: `test/backend.test.js`

- [ ] **Step 1: Write the failing test**

```js
section('MEMBER MGMT: cannot put inactive members on a new bill');
{
  const be = makeBackend(); const F = be.ctx; const adminTok = be.token('m-admin','admin');
  F.setMemberActive(adminTok, 'm2', false);
  const base = { token: adminTok, paidByMemberId: 'm1', splitType: 1, totalAmount: 200000, description: 'X', date: '2026-06-10' };
  let t1=false; try { F.createBillFromFormImproved(Object.assign({}, base, { selectedMembers:['m1','m2'] })); } catch(e){ t1=/ngừng hoạt động/.test(e.message); }
  check('inactive selected member rejected', t1);
  let t2=false; try { F.createBillFromFormImproved(Object.assign({}, base, { paidByMemberId:'m2', selectedMembers:['m1','m3'] })); } catch(e){ t2=/ngừng hoạt động/.test(e.message); }
  check('inactive payer rejected', t2);
}
```

- [ ] **Step 2: Run to verify it fails** → FAIL (bill created with inactive member).

- [ ] **Step 3: Implement**

In `createBillFromFormImproved`, in the validation block (right after the `unknownIds` check), add:
```js
    const inactiveIds = memberIds.filter(id => { const m = memberMap.get(id); return m && m.active === false; });
    if (inactiveIds.length) throw new Error('Thành viên đã ngừng hoạt động, không thể thêm vào bill: ' + inactiveIds.join(', '));
    if (payer.active === false) throw new Error('Người trả (payer) đã ngừng hoạt động, không thể tạo bill.');
```
(`memberMap` and `payer` already exist above in the function; `memberMap.get(id)` returns the member object which now carries `active`.)

- [ ] **Step 4: Run to verify it passes** → PASS.

- [ ] **Step 5: Commit**

```bash
git add Code.gs
git commit -m "feat(member): reject inactive payer/members when creating a bill"
```

---

## Task 8: `doPost` dispatch for the 3 new actions

**Files:**
- Modify: `Code.gs` (`doPost` switch)
- Test: `test/backend.test.js`

- [ ] **Step 1: Write the failing test**

```js
section('MEMBER MGMT: doPost dispatch');
{
  const be = makeBackend(); const F = be.ctx; const adminTok = be.token('m-admin','admin');
  const call = (a, args) => JSON.parse(F.doPost({ postData: { contents: JSON.stringify({ action: a, args: args }) } }).getContent());
  const r = call('addMember', [adminTok, { fullName:'Eve', email:'eve@test' }]);
  check('doPost addMember success', r.success === true && r.data.fullName === 'Eve');
  const r2 = call('setMemberActive', [adminTok, r.data.memberId, false]);
  check('doPost setMemberActive success', r2.success === true && r2.data.active === false);
  const r3 = call('updateMemberInfo', [adminTok, r.data.memberId, 'Eve2', 'eve2@test']);
  check('doPost updateMemberInfo success', r3.success === true);
}
```

- [ ] **Step 2: Run to verify it fails** → FAIL (unknown action / success false).

- [ ] **Step 3: Implement** — add to the `doPost` switch (next to `setMemberRole`):
```js
      case 'addMember':
        result = addMember(args[0], args[1]);
        break;
      case 'setMemberActive':
        result = setMemberActive(args[0], args[1], args[2]);
        break;
      case 'updateMemberInfo':
        result = updateMemberInfo(args[0], args[1], args[2], args[3]);
        break;
```

- [ ] **Step 4: Run to verify it passes** → PASS. Then run the full suite once: `node test/backend.test.js` → all green.

- [ ] **Step 5: Commit**

```bash
git add Code.gs
git commit -m "feat(member): wire addMember/setMemberActive/updateMemberInfo into doPost"
```

---

## Task 9: Frontend `api` methods + `ACCOUNT_INACTIVE` message

**Files:**
- Modify: `index.html` (api object ~line 155; CODE_MESSAGES ~line 327)
- Verify: JSX transform

- [ ] **Step 1: Add api methods** — after `setMemberRole` in the `api` object:
```js
      addMember: (token, info) => run('addMember', token, info),
      setMemberActive: (token, memberId, active) => run('setMemberActive', token, memberId, active),
      updateMemberInfo: (token, memberId, fullName, email) => run('updateMemberInfo', token, memberId, fullName, email),
```

- [ ] **Step 2: Add the friendly error message** — in `CODE_MESSAGES`:
```js
      ACCOUNT_INACTIVE: 'Tài khoản đã ngừng hoạt động, vui lòng liên hệ admin.',
```

- [ ] **Step 3: Verify JSX still transforms (no blank page)**

Run:
```bash
node /tmp/babelcheck/check.js "C:/Users/ndl/OneDrive/Máy tính/split.ver1/index.html"
```
Expected: `JSX transform OK — no syntax errors.`

- [ ] **Step 4: Commit**

```bash
git add index.html
git commit -m "feat(member): frontend api methods + ACCOUNT_INACTIVE message"
```

---

## Task 10: Settings UI — add member, activate/deactivate, edit name/email

**Files:**
- Modify: `index.html` (`SettingsTab` — handlers near `handleSetRole`/`handleInvite` ~line 1380; member table ~line 1477-1530)
- Verify: JSX transform + render

- [ ] **Step 0: Wire an App-level data refetch and pass it to `SettingsTab`**

In `App()`, add a reload callback (member changes must refresh `appData` so both `SettingsTab` and `CreateBill` see the new/active list):
```js
const reloadData = useCallback(() => { if (auth.token) api.getData().then(d => setAppData(d)).catch(() => {}); }, [auth.token]);
```
In `renderContent`, pass it to SettingsTab:
```jsx
case Tab.SETTINGS: return <SettingsTab initialSettings={settingsData} members={membersData} banks={banksData} onMembersChanged={reloadData} />;
```
And add `onMembersChanged` to the `SettingsTab({ ... })` destructured props.

- [ ] **Step 1: Add state + handlers in `SettingsTab`** (near the other member handlers):
```js
      const [addBusy, setAddBusy] = useState(false);
      const [activeBusyId, setActiveBusyId] = useState(null);
      const [newMember, setNewMember] = useState({ fullName: '', email: '', bankCode: '', bankNumber: '', bankOwner: '' });

      const handleAddMember = async () => {
        if (!newMember.fullName.trim() || !isEmail(newMember.email)) return toast.error('Nhập họ tên và email hợp lệ');
        setAddBusy(true);
        try {
          await api.addMember(token, newMember);
          toast.success('Đã thêm thành viên');
          setNewMember({ fullName: '', email: '', bankCode: '', bankNumber: '', bankOwner: '' });
          if (typeof onMembersChanged === 'function') onMembersChanged();
        } catch (e) { if (!handleAuthError(e)) toast.error(friendlyError(e)); }
        finally { setAddBusy(false); }
      };

      const handleToggleActive = async (m) => {
        const makeInactive = m.active !== false;
        if (makeInactive && !(await confirm(`Ngừng hoạt động thành viên "${m.fullName}"? Họ sẽ không đăng nhập được và bị ẩn khỏi danh sách tạo bill, nhưng bill cũ vẫn giữ nguyên.`, { title: 'Ngừng hoạt động', danger: true, confirmText: 'Ngừng' }))) return;
        setActiveBusyId(m.memberId);
        try {
          await api.setMemberActive(token, m.memberId, !makeInactive);
          toast.success(makeInactive ? 'Đã ngừng hoạt động' : 'Đã kích hoạt lại');
          if (typeof onMembersChanged === 'function') onMembersChanged();
        } catch (e) { if (!handleAuthError(e)) toast.error(friendlyError(e)); }
        finally { setActiveBusyId(null); }
      };

      const handleEditMember = async (m) => {
        const fullName = (await confirm(`Sửa họ tên cho "${m.fullName}"`, { title: 'Sửa tên', withInput: true, inputLabel: 'Họ tên', inputPlaceholder: m.fullName, inputRequired: true }));
        if (fullName == null) return;
        const email = (await confirm(`Sửa email cho "${m.fullName}"`, { title: 'Sửa email', withInput: true, inputLabel: 'Email', inputPlaceholder: m.email, inputRequired: true }));
        if (email == null) return;
        try {
          await api.updateMemberInfo(token, m.memberId, fullName, email);
          toast.success('Đã cập nhật');
          if (typeof onMembersChanged === 'function') onMembersChanged();
        } catch (e) { if (!handleAuthError(e)) toast.error(friendlyError(e)); }
      };
```

> NOTE: `onMembersChanged` is the prop wired in Step 0; calling it re-fetches `getData` so `membersData` (and thus `CreateBill`'s active filter) updates.

- [ ] **Step 2: Add the "Add member" form + per-row actions in the member table**

In the "Thành viên & phân quyền" card, above the table add the form:
```jsx
<div className="mb-3 grid gap-2 rounded-xl bg-slate-50 p-3 dark:bg-navy-900 sm:grid-cols-2">
  <input value={newMember.fullName} onChange={e=>setNewMember({...newMember, fullName:e.target.value})} placeholder="Họ tên" className="rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-navy-600 dark:bg-navy-800" />
  <input value={newMember.email} onChange={e=>setNewMember({...newMember, email:e.target.value})} placeholder="Email" className="rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-navy-600 dark:bg-navy-800" />
  <select value={newMember.bankCode} onChange={e=>setNewMember({...newMember, bankCode:e.target.value})} className="rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-navy-600 dark:bg-navy-800">
    <option value="">-- Ngân hàng --</option>
    {banks.map(b => <option key={b.code} value={b.code}>{b.name}</option>)}
  </select>
  <input value={newMember.bankNumber} onChange={e=>setNewMember({...newMember, bankNumber:e.target.value})} placeholder="Số tài khoản" className="rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-navy-600 dark:bg-navy-800" />
  <input value={newMember.bankOwner} onChange={e=>setNewMember({...newMember, bankOwner:e.target.value})} placeholder="Chủ tài khoản" className="rounded-lg border border-slate-200 px-3 py-2 text-sm sm:col-span-2 dark:border-navy-600 dark:bg-navy-800" />
  <button onClick={handleAddMember} disabled={addBusy} className="flex items-center justify-center gap-2 rounded-lg bg-brand-600 py-2 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-60 sm:col-span-2">
    {addBusy ? <Loader2 size={16} className="animate-spin"/> : <User size={16}/>} Thêm thành viên
  </button>
</div>
```
In each member row's "Thao tác" cell (desktop ~1503 and mobile ~1526), add next to the invite button:
```jsx
<button onClick={() => handleEditMember(m)} title="Sửa tên/email" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-navy-700"><FileText size={14}/></button>
<button onClick={() => handleToggleActive(m)} disabled={activeBusyId === m.memberId} title={m.active === false ? 'Kích hoạt lại' : 'Ngừng hoạt động'} className={`rounded-lg p-2 ${m.active === false ? 'text-emerald-600 hover:bg-emerald-50' : 'text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10'}`}>
  {activeBusyId === m.memberId ? <Loader2 size={14} className="animate-spin"/> : (m.active === false ? <CheckCircle size={14}/> : <XCircle size={14}/>)}
</button>
```
And show an inactive badge near the member name when `m.active === false`:
```jsx
{m.active === false && <span className="ml-2 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-500 dark:bg-navy-700">Ngừng</span>}
```

- [ ] **Step 3: Verify JSX transforms**

Run: `node /tmp/babelcheck/check.js "C:/Users/ndl/OneDrive/Máy tính/split.ver1/index.html"`
Expected: OK.

- [ ] **Step 4: Visual check via the local FE↔BE server (optional but recommended)**

Run `node test/local-server.js`, drive with Playwright: login admin → Cài đặt → add a member → see it in the list → deactivate → see "Ngừng" badge. Screenshot to `test/shots/`.

- [ ] **Step 5: Commit**

```bash
git add index.html
git commit -m "feat(member): Settings UI — add member, activate/deactivate, edit name/email"
```

---

## Task 11: `CreateBill` filters to active members

**Files:**
- Modify: `index.html` (`CreateBill` — where it derives the member list, ~line 562-595)
- Verify: JSX transform

- [ ] **Step 1: Filter the selectable members + payer to active**

In `CreateBill`, derive an active-only list and use it for the checkbox list and payer dropdown (replace uses of `members` in the selection UI with `activeMembers`):
```js
const activeMembers = useMemo(() => (members || []).filter(m => m.active !== false), [members]);
```
Use `activeMembers` for: the payer `<select>` options, the member checkbox list, and "select all". (Leave already-selected ids alone; new selections only from active.)

- [ ] **Step 2: Verify JSX transforms** — `node /tmp/babelcheck/check.js "..."` → OK.

- [ ] **Step 3: Commit**

```bash
git add index.html
git commit -m "feat(member): hide inactive members from bill creation"
```

---

## Task 12: Full verification + PR + deploy checklist

**Files:** none (verification)

- [ ] **Step 1: Run the full backend suite**

Run: `node test/backend.test.js`
Expected: all scenarios PASS (original 65 + Tier-2 additions).

- [ ] **Step 2: JSX transform + headless render**

Run the babel check and the Playwright smoke (`test/render.js`) — expect 0 console errors.

- [ ] **Step 3: Push branch + open PR (stacked on main)**

```bash
git push -u origin feat/member-management-tier2
gh pr create --base main --title "feat(member): in-app member management (Tier 2)" --body "Add/deactivate/edit members in-app; system-generated immutable MemberID (counter); inactive blocked from login + bill creation; soft-delete preserves historical bills. Prevents the manual-sheet-edit MemberID corruption."
```

- [ ] **Step 4: Deploy (manual — GAS can't deploy via CLI here)**

1. Paste latest `Code.gs` into Apps Script editor → Save.
2. Run `setupEverything` (menu 🔧 or editor) → confirms `Status` column + seeds `NEXT_MEMBER_ID`.
3. **Deploy → Manage deployments → Edit → New version** (keeps `/exec`).
4. `vercel --prod` for the frontend (from a `main` checkout after merge).

- [ ] **Step 5: Post-deploy smoke**

Login admin → Cài đặt → add a test member (gets a new id), deactivate it (disappears from Tạo bill select; login blocked), edit a name/email. Confirm dashboard/bills unaffected.

---

## Notes for the implementer
- **DRY:** `addMember`/`updateMemberInfo` share the email-validation pattern (`isValidEmail_` + `normalizeEmail_` uniqueness) — reuse, don't duplicate inline.
- **Immutability rule:** never write `MemberID` after creation; `updateMemberInfo` deliberately omits it.
- **Cache:** every writer calls `invalidateCache_('members')` so the same execution re-reads fresh.
- **Sync rule:** any new backend action must appear in BOTH `doPost` (Code.gs) and the `api` object (index.html).
