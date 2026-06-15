# Desktop Full-Width Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cho 3 màn desktop (Cá nhân / Tạo bill / Thống kê) trải full-width và sắp xếp lại cho cân đối; mobile giữ nguyên; tuyệt đối không thay đổi phân quyền.

**Architecture:** Chỉ sửa `index.html` (React + Tailwind, JSX transform trong trình duyệt). Đổi width shell + viết lại phần `return()` của 3 component + 2 sửa nhỏ ở `App` (nav dot + gate fetch). Không đụng `Code.gs`, không thêm endpoint, không đổi dữ liệu/`api`.

**Tech Stack:** React 18 (ESM esm.sh), Tailwind Play CDN, lucide-react. Kiểm thử: Babel transform offline (bắt lỗi cú pháp) + Playwright (visual + role).

---

## Bất biến phải giữ (đọc trước khi code)

- **KHÔNG sửa:** `MEMBER_TABS`, `visibleNav`, `renderContent` (role guard redirect), bất kỳ `{isAdmin && …}`, `PasswordGate`.
- Thống kê (`Dashboard`) & Duyệt (`Approvals`) vẫn admin-only (chỉ admin render được) → hiển thị tên/nợ người khác trong Thống kê là hợp lệ.
- Mobile (≤ `md`) giữ nguyên bố cục hiện tại; chỉ thêm hành vi ở breakpoint `lg`/`xl`/`2xl`.
- Mọi surface phải có cả light + `dark:`. Dùng palette `brand`/`navy`. Loading per-action.

## File Structure

- **Modify:** `C:\Users\ndl\OneDrive\Máy tính\split.ver1\index.html`
  - `App` shell wrapper (1 dòng width) + `badgeFor` + `useEffect` getPendingCounts
  - `Dashboard` component — `return()` + thêm `maxDebt`
  - `CreateBill` component — `return()` (3 cột)
  - `Portal` component — bỏ owner-pending state/handler/JSX, `loadDebts`, hero banner, grid
- **Verify (local, gitignored):** `test/local-server.js`, Playwright, ảnh `test/shots/`

## Commit & verify convention (mỗi task)

- Sau khi sửa, **chạy Babel check** (Bước "verify") để chắc không blank page.
- Babel check (chạy ở thư mục dự án; cần `@babel/standalone` cài local — nếu repo đã có `test/babel-check.js` thì dùng nó):

```bash
node -e "const fs=require('fs'),B=require('@babel/standalone');const h=fs.readFileSync('index.html','utf8');const i=h.indexOf('<script type=\"text/babel\">');const j=h.indexOf('</script>',i);const code=h.slice(i+ '<script type=\"text/babel\">'.length, j);try{B.transform(code,{presets:['react'],parserOpts:{sourceType:'module'}});console.log('BABEL OK, length',code.length);}catch(e){console.error('SYNTAX ERROR:',e.message);process.exit(1);}"
```

Expected: `BABEL OK, length <n>` (không có `SYNTAX ERROR`).

---

## Task 1: App — width shell + bỏ chấm báo Cá nhân + gate fetch theo admin

**Files:**
- Modify: `index.html` (component `App`, ~dòng 2022-2075 và 2171)

- [ ] **Step 1: Nới width shell**

Tìm (dòng ~2171):

```jsx
              <div className="fade-in mx-auto w-full max-w-6xl px-4 py-4 md:px-8 md:py-6">
```

Đổi `max-w-6xl` → `max-w-screen-2xl` (1536px). Các màn không redesign (Duyệt/Cài đặt/Logs) vẫn tự căn giữa bằng `max-w-4xl/5xl` của riêng chúng nên không bị ảnh hưởng:

```jsx
              <div className="fade-in mx-auto w-full max-w-screen-2xl px-4 py-4 md:px-8 md:py-6">
```

- [ ] **Step 2: Bỏ chấm báo trên nav Cá nhân**

Tìm:

```jsx
      // Notification-dot count per nav tab: Cá nhân = khoản chờ chính mình duyệt (chủ bill);
      // Duyệt = bill chờ duyệt + mọi thanh toán chờ (admin).
      const badgeFor = (key) => {
        if (key === Tab.PORTAL) return pendingCounts.ownerPending || 0;
        if (key === Tab.APPROVALS) return (pendingCounts.pendingBills || 0) + (pendingCounts.adminPending || 0);
        return 0;
      };
```

Thay bằng (Cá nhân không còn duyệt thanh toán → bỏ dot):

```jsx
      // Notification-dot count per nav tab: chỉ Tab Duyệt (admin) — bill chờ duyệt + mọi thanh toán chờ.
      // Cá nhân không còn duyệt thanh toán (đã chuyển về Tab Duyệt) nên không có dot.
      const badgeFor = (key) => {
        if (key === Tab.APPROVALS) return (pendingCounts.pendingBills || 0) + (pendingCounts.adminPending || 0);
        return 0;
      };
```

- [ ] **Step 3: Chỉ fetch getPendingCounts khi là admin**

Tìm:

```jsx
      // Lightweight pending counts for the nav notification dot. Re-fetch on tab change so
      // the dot clears after the user approves/rejects on the Duyệt / Cá nhân screens.
      useEffect(() => {
        if (!auth.token) return;
        let cancelled = false;
        api.getPendingCounts(auth.token)
          .then(c => { if (!cancelled && c) setPendingCounts(c); })
          .catch(() => {});
        return () => { cancelled = true; };
      }, [auth.token, activeTab]);
```

Thay bằng (chỉ dot Duyệt dùng — đỡ call thừa cho thành viên, siết tách bạch role):

```jsx
      // Lightweight pending counts for the Duyệt nav dot (admin-only). Re-fetch on tab change so
      // the dot clears after the admin approves/rejects on the Duyệt screen.
      useEffect(() => {
        if (!auth.token || !auth.isAdmin) return;
        let cancelled = false;
        api.getPendingCounts(auth.token)
          .then(c => { if (!cancelled && c) setPendingCounts(c); })
          .catch(() => {});
        return () => { cancelled = true; };
      }, [auth.token, auth.isAdmin, activeTab]);
```

- [ ] **Step 4: Babel check** — chạy lệnh ở phần convention. Expected: `BABEL OK`.

- [ ] **Step 5: Commit**

```bash
git add index.html
git commit -m "feat(ui): nới shell desktop max-w-screen-2xl; bỏ dot nav Cá nhân; fetch pending chỉ cho admin"
```

---

## Task 2: Thống kê (Dashboard) — full-width, 4 thẻ, Top nợ biểu đồ thanh

**Files:**
- Modify: `index.html` (component `Dashboard`, ~dòng 1088-1187)

- [ ] **Step 1: Thêm `maxDebt` (để scale thanh)**

Tìm:

```jsx
      // Compute the "Top Nợ" list once per data change (was filtered twice each render).
      const topDebtors = useMemo(() => (data?.byMember || []).filter(m => m.totalDebt > 0), [data]);
```

Thêm ngay dưới:

```jsx
      // Mốc lớn nhất để scale chiều rộng thanh (>=1 tránh chia 0 khi rỗng).
      const maxDebt = useMemo(() => topDebtors.reduce((mx, m) => Math.max(mx, m.totalDebt), 1), [topDebtors]);
```

- [ ] **Step 2: Đổi container skeleton sang full-width**

Tìm `<div className="mx-auto max-w-5xl animate-pulse space-y-4">` (trong nhánh `if (loading)`), đổi thành:

```jsx
          <div className="w-full animate-pulse space-y-4">
```

- [ ] **Step 3: Viết lại `return()` chính**

Thay toàn bộ khối `return (` … `);` cuối hàm `Dashboard` (bắt đầu từ `<div className="mx-auto max-w-5xl space-y-5">`) bằng:

```jsx
      return (
        <div className="w-full space-y-5">
          <div className="mb-2 flex items-end justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-xl font-bold text-slate-800 dark:text-slate-100"><PieChart size={20} className="text-brand-600 dark:text-brand-400"/> Tổng quan</h2>
              <p className="text-xs text-slate-400 dark:text-slate-500">Số liệu tài chính quỹ</p>
            </div>
            <button onClick={loadData} disabled={loading} aria-label="Tải lại" className="rounded-full bg-white p-2 text-brand-600 shadow-sm transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-60 dark:bg-navy-800 dark:text-brand-400 dark:hover:bg-navy-700"><RefreshCw size={16} className={loading ? 'animate-spin' : ''} /></button>
          </div>

          {/* 4 thẻ số liệu — full-width 1 hàng trên desktop, 2x2 trên mobile */}
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Tổng nợ</p>
              <p className="mt-1 text-lg font-bold text-slate-800 dark:text-slate-100">{data.stats.totalDebt.toLocaleString()}</p>
            </div>
            <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800">
              <p className="text-[11px] font-bold uppercase tracking-wide text-rose-400">Quá hạn</p>
              <p className="mt-1 text-lg font-bold text-rose-500">{data.stats.overdueCount} khoản</p>
            </div>
            <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-4 dark:border-emerald-500/20 dark:bg-emerald-500/10">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-emerald-600 dark:text-emerald-400"><TrendingUp size={13}/> Đã thu (Tháng này)</p>
              <p className="mt-1 text-lg font-bold text-emerald-700 dark:text-emerald-300">{data.stats.paidAmount.toLocaleString()} đ</p>
            </div>
            <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800">
              <p className="text-[11px] font-bold uppercase tracking-wide text-brand-500 dark:text-brand-400">Người còn nợ</p>
              <p className="mt-1 text-lg font-bold text-slate-800 dark:text-slate-100">{topDebtors.length}</p>
            </div>
          </div>

          {/* Khu dưới: Top nợ (biểu đồ thanh, rộng) + Cần nhắc nhở (box cuộn) */}
          <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-7">
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">Top nợ</h3>
              <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800">
                {topDebtors.slice(0, 8).map(m => (
                  <div key={m.memberId} className="flex items-center gap-3">
                    <span className="w-24 shrink-0 truncate text-sm font-medium text-slate-700 dark:text-slate-200 sm:w-32">{m.memberName}</span>
                    <div className="h-3.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-navy-900">
                      <div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-brand-400" style={{ width: `${Math.max(4, Math.round(m.totalDebt / maxDebt * 100))}%` }}></div>
                    </div>
                    <span className="w-20 shrink-0 text-right text-sm font-bold text-slate-800 dark:text-slate-100 sm:w-24">{m.totalDebt.toLocaleString()}</span>
                  </div>
                ))}
                {topDebtors.length === 0 && (
                  <div className="py-6 text-center text-xs text-slate-400">Không có khoản nợ nào 🎉</div>
                )}
              </div>
            </div>

            <div className="lg:col-span-5">
              <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-400"><AlertTriangle size={14} className="text-rose-500"/> Cần nhắc nhở</h3>
              <div className="max-h-[440px] space-y-2 overflow-y-auto rounded-2xl border border-slate-100 bg-white p-2 shadow-sm dark:border-navy-700 dark:bg-navy-800">
                {data.overdueDebts.map((d, i) => (
                  <div key={`${d.billId}-${d.memberName}-${i}`} className="rounded-xl border border-rose-200 bg-rose-50 p-2.5 dark:border-rose-500/40 dark:bg-rose-500/15">
                    <div className="text-sm font-bold text-slate-700 dark:text-slate-200">{d.memberName || 'Unknown'}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">{d.description} • {d.amount.toLocaleString()} đ</div>
                    <div className="mt-0.5 flex items-center gap-1 text-xs font-bold text-rose-600 dark:text-rose-400"><AlertTriangle size={12} /> Quá hạn {d.daysOverdue} ngày</div>
                  </div>
                ))}
                {data.overdueDebts.length === 0 && (
                  <div className="py-6 text-center text-xs text-slate-400">Không có khoản quá hạn 🎉</div>
                )}
              </div>
            </div>
          </div>
        </div>
      );
```

- [ ] **Step 4: Babel check** — Expected: `BABEL OK`.

- [ ] **Step 5: Commit**

```bash
git add index.html
git commit -m "feat(ui): Thống kê full-width — 4 thẻ + Top nợ biểu đồ thanh"
```

---

## Task 3: Tạo bill (CreateBill) — full-width 3 cột + rail phải sticky

**Files:**
- Modify: `index.html` (component `CreateBill`, ~dòng 560-856)

- [ ] **Step 1: Viết lại toàn bộ khối `return()`**

Thay toàn bộ `return ( … );` cuối hàm `CreateBill` (bắt đầu `<div className="mx-auto max-w-4xl space-y-4">`, kết thúc trước `}` đóng hàm) bằng khối dưới. Lưu ý: gộp ô "Gửi email" (admin) vào **cột A**; chuyển preview + nút submit + "Bill bạn tạo" vào **cột C (rail)** nằm trong `<form>`:

```jsx
      return (
        <div className="w-full space-y-4">
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-800 dark:text-slate-100">
            <Calculator size={20} className="text-brand-600 dark:text-brand-400" /> Tạo khoản chi
          </h2>

          {!isAdmin && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
              <Clock size={16} className="mt-0.5 shrink-0" />
              <p>Bill bạn tạo sẽ ở trạng thái <strong>chờ admin duyệt</strong>. Sau khi được duyệt mới chia tiền & gửi thông báo cho mọi người.</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="grid gap-4 lg:grid-cols-3 lg:items-start">
            {/* --- Cột A: Thông tin bill --- */}
            <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800">
              <div>
                <label htmlFor="bill-desc" className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Nội dung chi</label>
                <input
                  id="bill-desc"
                  value={desc}
                  onChange={e => setDesc(e.target.value)}
                  className={`w-full rounded-xl bg-slate-50 p-3 text-sm font-medium outline-none transition-shadow focus:ring-2 focus:ring-brand-500/20 dark:bg-navy-900 dark:text-slate-100 ${submitted && !desc ? 'ring-2 ring-rose-400' : ''}`}
                  placeholder="VD: Tiền sân..."
                />
              </div>
              <div className="flex gap-3">
                <div className="w-2/3">
                  <label htmlFor="bill-amount" className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Số tiền</label>
                  <input
                    id="bill-amount"
                    type="number"
                    value={amount}
                    onChange={e => setAmount(e.target.value)}
                    className={`w-full rounded-xl bg-slate-50 p-3 text-sm font-bold text-brand-600 outline-none transition-shadow focus:ring-2 focus:ring-brand-500/20 dark:bg-navy-900 dark:text-brand-400 ${submitted && (!amount || Number(amount) <= 0) ? 'ring-2 ring-rose-400' : ''}`}
                    placeholder="0 đ"
                  />
                </div>
                <div className="w-1/3">
                  <label htmlFor="bill-date" className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Ngày</label>
                  <input
                    id="bill-date"
                    type="date"
                    value={date}
                    onChange={e => setDate(e.target.value)}
                    className="w-full rounded-xl bg-slate-50 p-3 text-sm text-slate-500 outline-none transition-shadow focus:ring-2 focus:ring-brand-500/20 dark:bg-navy-900 dark:text-slate-300"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="bill-payer" className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Người ứng tiền</label>
                <select
                  id="bill-payer"
                  value={payer}
                  onChange={e => setPayer(e.target.value)}
                  className={`w-full rounded-xl bg-slate-50 p-3 text-sm outline-none transition-shadow focus:ring-2 focus:ring-brand-500/20 dark:bg-navy-900 dark:text-slate-100 ${submitted && !payer ? 'ring-2 ring-rose-400' : ''}`}
                >
                  <option value="">-- Chọn người ứng tiền --</option>
                  {activeMembers.map(m => <option key={m.memberId} value={m.memberId}>{m.fullName}</option>)}
                </select>
              </div>
              {isAdmin && (
                <label className="flex cursor-pointer items-center rounded-xl bg-slate-50 p-3 dark:bg-navy-900">
                  <input
                    type="checkbox"
                    checked={sendEmail}
                    onChange={e => setSendEmail(e.target.checked)}
                    className="h-4 w-4 rounded text-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/60"
                  />
                  <span className="ml-3 flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-200"><Mail size={16} className="text-brand-500" /> Gửi email thông báo ngay</span>
                </label>
              )}
            </div>

            {/* --- Cột B: Thành viên & chia tiền --- */}
            <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-400">Thành viên ({selectedMembers.length})</span>
                <div className="flex rounded-lg bg-slate-100 p-1 text-[11px] font-bold dark:bg-navy-900">
                  <button type="button" onClick={() => setSplitMode(1)} className={`rounded-md px-3 py-1.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${splitMode === 1 ? 'bg-white text-brand-600 shadow-sm dark:bg-navy-700 dark:text-brand-400' : 'text-slate-400'}`}>Chia đều</button>
                  <button type="button" onClick={() => setSplitMode(2)} className={`rounded-md px-3 py-1.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${splitMode === 2 ? 'bg-white text-brand-600 shadow-sm dark:bg-navy-700 dark:text-brand-400' : 'text-slate-400'}`}>Tùy chỉnh</button>
                </div>
              </div>

              <div className="relative mb-2">
                <label htmlFor="member-search" className="sr-only">Tìm thành viên</label>
                <input
                  id="member-search"
                  type="text"
                  value={memberSearch}
                  onChange={e => setMemberSearch(e.target.value)}
                  placeholder="Tìm thành viên..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2 pl-8 text-xs outline-none focus:border-brand-500 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-100"
                />
                <Search size={14} className="absolute left-2.5 top-2.5 text-slate-400" />
              </div>

              <div
                onClick={selectAll}
                className="mb-1 flex cursor-pointer items-center rounded-lg p-2 hover:bg-slate-50 dark:hover:bg-navy-700"
              >
                <div className={`flex h-4 w-4 items-center justify-center rounded border ${filteredMembers.length > 0 && filteredMembers.every(m => selectedMembers.includes(m.memberId)) ? 'border-brand-600 bg-brand-600' : 'border-slate-300 dark:border-navy-600'}`}>
                   {filteredMembers.length > 0 && filteredMembers.every(m => selectedMembers.includes(m.memberId)) && <CheckCircle size={12} className="text-white" />}
                </div>
                <span className="ml-3 text-sm font-bold text-slate-700 dark:text-slate-200">Chọn tất cả {memberSearch ? '(đang lọc)' : ''}</span>
              </div>

              <div className="my-2 h-px bg-slate-100 dark:bg-navy-700"></div>

              {/* Box cao cố định — danh sách dài thì cuộn bên trong */}
              <div className="max-h-72 space-y-1 overflow-y-auto pr-1 lg:max-h-[460px]">
                {filteredMembers.map(m => (
                  <label key={m.memberId} className="flex cursor-pointer items-center justify-between rounded-lg p-2 hover:bg-slate-50 dark:hover:bg-navy-700">
                    <div className="flex flex-1 items-center">
                      <input
                        type="checkbox"
                        checked={selectedMembers.includes(m.memberId)}
                        onChange={() => toggleMember(m.memberId)}
                        className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                      />
                      <span className="ml-3 text-sm font-medium text-slate-700 dark:text-slate-200">{m.fullName}</span>
                    </div>
                    {splitMode === 2 && selectedMembers.includes(m.memberId) && (
                      <input
                        type="number"
                        placeholder="0"
                        value={customAmounts[m.memberId] || ''}
                        onChange={(e) => handleCustomAmount(m.memberId, e.target.value)}
                        className="ml-2 w-20 rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-right text-xs outline-none focus:border-brand-500 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-100 sm:w-24"
                        onClick={(e) => e.stopPropagation()}
                      />
                    )}
                  </label>
                ))}
                {filteredMembers.length === 0 && <p className="py-2 text-center text-xs text-slate-400">Không tìm thấy</p>}
              </div>
            </div>

            {/* --- Cột C: Rail tóm tắt + tạo + Bill bạn tạo (sticky desktop) --- */}
            <div className="space-y-4 lg:sticky lg:top-20">
              {selectedMembers.length > 0 && Number(amount) > 0 && (() => {
                const allocated = selectedMembers.reduce((s, id) => s + (Number(customAmounts[id]) || 0), 0);
                const target = Number(amount) || 0;
                const mismatch = splitMode === 2 && allocated !== target;
                return (
                  <div className={`rounded-2xl border p-4 ${mismatch ? 'border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/10' : 'border-brand-100 bg-brand-50 dark:border-brand-500/20 dark:bg-brand-500/10'}`}>
                    <div className="flex items-center justify-between">
                      <span className={`text-xs font-medium ${mismatch ? 'text-rose-700 dark:text-rose-300' : 'text-brand-700 dark:text-brand-300'}`}>
                        {splitMode === 1 ? 'Mỗi người trả:' : 'Đã chia:'}
                      </span>
                      <span className={`text-lg font-bold ${mismatch ? 'text-rose-700 dark:text-rose-300' : 'text-brand-700 dark:text-brand-300'}`}>
                        {splitMode === 1 ? `${calculatePreview().toLocaleString()} đ` : `${allocated.toLocaleString()} / ${target.toLocaleString()} đ`}
                      </span>
                    </div>
                    {mismatch && <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">Tổng chia chưa khớp số tiền bill (lệch {(allocated - target).toLocaleString()} đ).</p>}
                  </div>
                );
              })()}

              <button
                disabled={loading}
                type="submit"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 py-4 font-bold text-white shadow-lg shadow-brand-200 transition-all hover:bg-brand-700 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-70 dark:shadow-brand-900/50"
              >
                {loading && <Loader2 size={18} className="animate-spin" />}
                {loading ? 'Đang xử lý...' : 'Xác nhận tạo Bill'}
              </button>

              {createdBills.length > 0 && (
                <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800">
                  <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400"><FileText size={14} /> Bill bạn tạo</p>
                  <div className="max-h-[360px] space-y-2 overflow-y-auto pr-1">
                    {createdBills.map(b => {
                      const st = b.status === 'PENDING_APPROVAL' ? { t: 'Chờ duyệt', c: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' }
                        : b.status === 'REJECTED' ? { t: 'Đã từ chối', c: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300' }
                        : b.status === 'DONE' ? { t: 'Hoàn tất', c: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' }
                        : { t: 'Đã duyệt', c: 'bg-brand-100 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300' };
                      return (
                        <div key={b.billId} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 dark:bg-navy-900">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-700 dark:text-slate-100">#{b.billId} · {b.description}</p>
                            <p className="text-xs text-slate-400">{b.date} · {b.total.toLocaleString()} đ</p>
                          </div>
                          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${st.c}`}>{st.t}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </form>
        </div>
      );
```

- [ ] **Step 2: Babel check** — Expected: `BABEL OK`.

- [ ] **Step 3: Commit**

```bash
git add index.html
git commit -m "feat(ui): Tạo bill full-width 3 cột — rail phải sticky (preview/tạo/Bill bạn tạo)"
```

---

## Task 4: Cá nhân (Portal) — bỏ duyệt thanh toán, hero banner, lưới full-width

**Files:**
- Modify: `index.html` (component `Portal`, ~dòng 859-1085)

- [ ] **Step 1: Bỏ state owner-pending**

Tìm và **xoá** 2 dòng:

```jsx
      // Owner approvals + my created bills
      const [ownerPending, setOwnerPending] = useState([]);
      const [reviewingKey, setReviewingKey] = useState(null);
```

- [ ] **Step 2: `loadDebts` chỉ còn getMyDebts**

Tìm:

```jsx
      const loadDebts = useCallback(async () => {
        setLoading(true);
        try {
          const [data, pending] = await Promise.all([
            api.getMyDebts(token),
            api.getPendingPaymentsForOwner(token).catch(() => [])
          ]);
          setDebts(data);
          setOwnerPending(pending || []);
        } catch (e) {
          if (!handleAuthError(e)) toast.error('Lỗi tải dữ liệu: ' + friendlyError(e));
        } finally {
          setLoading(false);
        }
      }, [token]);
```

Thay bằng:

```jsx
      const loadDebts = useCallback(async () => {
        setLoading(true);
        try {
          const data = await api.getMyDebts(token);
          setDebts(data);
        } catch (e) {
          if (!handleAuthError(e)) toast.error('Lỗi tải dữ liệu: ' + friendlyError(e));
        } finally {
          setLoading(false);
        }
      }, [token]);
```

- [ ] **Step 3: Xoá handler `handleReview`**

Tìm và **xoá** toàn bộ:

```jsx
      const handleReview = async (billId, memberId, approve) => {
        const key = billId + ':' + memberId;
        setReviewingKey(key);
        try {
          await api.reviewPayment(token, billId, memberId, approve);
          toast.success(approve ? 'Đã duyệt thanh toán!' : 'Đã từ chối.');
          await loadDebts();
        } catch (e) {
          if (!handleAuthError(e)) toast.error('Lỗi: ' + friendlyError(e));
        } finally {
          setReviewingKey(null);
        }
      };
```

- [ ] **Step 4: Thêm đếm "Quá hạn" + hero banner ngang**

Tìm:

```jsx
      const rawThreshold = Number(settings?.configs?.find(c => c.key === 'REMINDER_DAYS_THRESHOLD')?.value);
      const overdueThreshold = Number.isFinite(rawThreshold) ? rawThreshold : 3;
```

Thêm ngay dưới:

```jsx
      const overdueCount = useMemo(() => (debts?.debts || []).filter(d => d.daysOverdue > overdueThreshold).length, [debts, overdueThreshold]);
```

Sau đó tìm khối `const hero = (` … `);` và thay bằng (banner ngang trên desktop, thêm ô "Quá hạn"):

```jsx
      const hero = (
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-navy-800 via-navy-700 to-brand-700 p-5 text-white shadow-lg sm:p-6 md:flex md:items-center md:justify-between md:gap-8">
          <div className="min-w-0">
            <p className="mb-1 text-xs font-medium text-brand-100">Xin chào,</p>
            <h2 className="break-words text-2xl font-bold">{member?.fullName}</h2>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {roleBadge}
              {member?.email && <span className="inline-flex items-center gap-1 text-xs text-brand-100/90"><Mail size={12} /> {member.email}</span>}
            </div>
          </div>
          <div className="mt-6 flex gap-6 md:mt-0 md:shrink-0">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-brand-200">Tổng nợ</p>
              <p className="text-xl font-bold">{(debts?.totalDebt || 0).toLocaleString()} đ</p>
            </div>
            <div className="w-px bg-white/20"></div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-brand-200">Chưa trả</p>
              <p className="text-xl font-bold">{debts?.debts?.length || 0}</p>
            </div>
            <div className="w-px bg-white/20"></div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-brand-200">Quá hạn</p>
              <p className="text-xl font-bold">{overdueCount}</p>
            </div>
          </div>
        </div>
      );
```

- [ ] **Step 5: Đổi container skeleton sang full-width**

Tìm `<div className="mx-auto max-w-4xl animate-pulse space-y-4">` (trong `if (loading)`), đổi thành:

```jsx
          <div className="w-full animate-pulse space-y-4">
```

- [ ] **Step 6: Viết lại `return()` chính — bỏ owner-pending, lưới full-width**

Thay toàn bộ khối `return (` … `);` cuối hàm (bắt đầu `<div className="mx-auto max-w-4xl space-y-4">`) bằng:

```jsx
      return (
        <div className="w-full space-y-4">
          {hero}

          <div className="flex gap-2 rounded-xl border border-slate-100 bg-white p-1 shadow-sm dark:border-navy-700 dark:bg-navy-800 sm:max-w-sm">
            <button onClick={() => setView('unpaid')} className={`flex-1 rounded-lg py-2 text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${view === 'unpaid' ? 'bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400' : 'text-slate-400'}`}>Chưa thanh toán</button>
            <button onClick={() => setView('history')} className={`flex-1 rounded-lg py-2 text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${view === 'history' ? 'bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400' : 'text-slate-400'}`}>Lịch sử</button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {listItems.map((item) => (
              <div key={item.billId} className={`relative rounded-2xl border-l-4 bg-white p-4 shadow-sm transition-shadow hover:shadow-md dark:bg-navy-800 ${item.daysOverdue > overdueThreshold && view === 'unpaid' ? 'border-rose-500' : 'border-brand-500'}`}>
                <div className="mb-2 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[11px] font-bold text-slate-400">#{item.billId}</span>
                    <p className="break-words text-sm font-semibold text-slate-800 dark:text-slate-100">{item.description}</p>
                  </div>
                  <span className={`shrink-0 font-bold ${item.daysOverdue > overdueThreshold && view === 'unpaid' ? 'text-rose-500' : 'text-brand-600 dark:text-brand-400'}`}>{item.amount.toLocaleString()} đ</span>
                </div>
                <div className="mb-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>{item.date} {view === 'unpaid' && item.daysOverdue > overdueThreshold && <span className="ml-1 rounded bg-rose-100 px-1.5 py-0.5 text-xs font-bold text-rose-600 dark:bg-rose-500/20 dark:text-rose-300">Quá hạn</span>}</span>
                  {view === 'history' && <span className="font-bold text-emerald-600 dark:text-emerald-400">Đã trả: {item.paidDate}</span>}
                </div>
                {view === 'unpaid' && (
                  <>
                    <div className="my-3 flex flex-col items-center gap-1 rounded-xl border border-slate-100 bg-white p-3 dark:border-navy-700 dark:bg-navy-900">
                      <img src={item.qrUrl} alt="VietQR" className="h-auto w-full max-w-[200px] rounded-lg bg-white object-contain p-1" />
                      <p className="text-[11px] text-slate-400">Quét QR bằng app ngân hàng để chuyển</p>
                    </div>
                    <div className="mb-2 mt-2 flex items-center justify-between gap-2 rounded-lg border-t border-slate-100 bg-slate-50 p-2 dark:border-navy-700 dark:bg-navy-900">
                      <span className="min-w-0 truncate font-mono text-xs text-slate-500 dark:text-slate-300">NDCK: <span className="select-all font-bold text-slate-700 dark:text-slate-100">{item.transferContent}</span></span>
                      <button onClick={() => copyText(item.transferContent)} title="Sao chép nội dung" className="flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-brand-600 transition-colors hover:bg-brand-50 dark:text-brand-400 dark:hover:bg-brand-500/15"><Copy size={13} /> Copy</button>
                    </div>
                    {item.pending ? (
                      <div className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-50 px-2 py-3 text-xs font-semibold text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
                        <Clock size={16} /> Chờ duyệt
                      </div>
                    ) : (
                      <button
                        disabled={confirmingId === item.billId}
                        onClick={() => handleConfirm(item.billId)}
                        className={`flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-2 text-sm font-bold transition-transform active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
                          confirmingId === item.billId
                          ? 'cursor-not-allowed bg-slate-100 text-slate-400 dark:bg-navy-700'
                          : 'bg-brand-600 text-white hover:bg-brand-700'
                        }`}
                      >
                        {confirmingId === item.billId ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle size={16} />}
                        {confirmingId === item.billId ? 'Đang xử lý...' : 'Xác nhận đã chuyển khoản'}
                      </button>
                    )}
                  </>
                )}
              </div>
            ))}
            {listItems.length === 0 && (
              <div className="col-span-full flex flex-col items-center gap-2 py-12 text-slate-400">
                <Inbox size={32} strokeWidth={1.5} />
                <p className="text-xs">{view === 'unpaid' ? 'Không có khoản nợ nào 🎉' : 'Chưa có lịch sử thanh toán'}</p>
              </div>
            )}
          </div>
        </div>
      );
```

- [ ] **Step 7: Babel check** — Expected: `BABEL OK`. (Nếu báo lỗi về `useMemo`/`confirm` không dùng — không sao, chỉ là không dùng; nếu báo *undefined* thì kiểm tra lại đã xoá đúng khối owner-pending JSX chưa.)

- [ ] **Step 8: Commit**

```bash
git add index.html
git commit -m "feat(ui): Cá nhân full-width — bỏ duyệt thanh toán, hero banner ngang, lưới tới 4 cột"
```

---

## Task 5: Kiểm chứng (Babel + Playwright role/responsive)

**Files:**
- Use (local, gitignored): `test/local-server.js`, Playwright; ảnh ra `test/shots/`

- [ ] **Step 1: Babel check tổng** — chạy lệnh ở phần convention. Expected: `BABEL OK`.

- [ ] **Step 2: Khởi động local server**

```bash
node test/local-server.js   # ví dụ port 8025; admin@hbac.test/admin123, m1=alice123
```

- [ ] **Step 3: Playwright — vai trò THÀNH VIÊN (m1)**

Đăng nhập m1. Assert:
- Sidebar/mobile nav **không** có "Thống kê", "Duyệt", "Logs" (chỉ Cá nhân, Tạo bill, Cài đặt).
- Cá nhân: **không** có chữ "Khoản chờ bạn duyệt"; hero có 3 ô (Tổng nợ/Chưa trả/Quá hạn); **không** có chấm đỏ trên nav Cá nhân.
- Tạo bill: thấy 3 cột (kiểm tra có "Bill bạn tạo" ở rail phải sau khi tạo); danh sách thành viên cuộn trong box.
- 0 console error.

- [ ] **Step 4: Playwright — vai trò ADMIN**

Đăng nhập admin. Assert:
- Thống kê: 4 thẻ (gồm "Người còn nợ"); khu "Top nợ" có thanh ngang; "Cần nhắc nhở" cuộn được; full-width.
- Tab Duyệt vẫn hiển thị "Thanh toán chờ duyệt" và duyệt được (smoke).
- Dot trên "Duyệt" còn hiển thị khi có khoản chờ.
- 0 console error.

- [ ] **Step 5: Ảnh chụp 390 / 820 / 1440 px × 2 theme** cho Cá nhân (cả 2 role), Tạo bill (cả 2 role), Thống kê (admin). Lưu `test/shots/`. Kiểm mắt: mobile 1 cột, desktop full-width cân đối.

- [ ] **Step 6: Kiểm diff chỉ ở index.html**

```bash
git status --short    # chỉ index.html (đã commit), docs/ (spec+plan)
```

---

## Self-review (đã chạy khi viết plan)

- **Spec coverage:** Thống kê (Task 2), Tạo bill (Task 3), Cá nhân (Task 4), width shell + dot + gate fetch (Task 1), phân quyền giữ nguyên (không task nào sửa guard), kiểm thử role + responsive (Task 5). ✅
- **Placeholder:** không có TBD/TODO; mọi bước có code/anchor thực. ✅
- **Type/inconsistency:** `maxDebt` định nghĩa ở Task 2 trước khi dùng; `overdueCount` định nghĩa ở Task 4 trước khi dùng trong `hero`; `badgeFor` bỏ nhánh PORTAL khớp việc Portal bỏ owner-pending. ✅
