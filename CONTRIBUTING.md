# Làm cùng repo HBAC

Dành cho người mới vào repo. Đọc hết một lần là đủ để chạy được app trên máy, sửa một màn hình và đưa
thay đổi lên staging.

## 1. Nhận quyền

| Cần | Ai cấp | Cách |
|---|---|---|
| Đọc và đẩy nhánh lên GitHub | chủ repo (`ndlxiv`) | Settings → Collaborators, hoặc `gh api -X PUT repos/ndlxiv/hbac/collaborators/<tên-github> -f permission=push` |
| Tài khoản trên staging (https://staging.hbac.io.vn) | quản trị viên trên staging | Cài đặt → Thành viên → thêm, rồi gửi link đặt mật khẩu |
| Cloudflare (deploy tay, xem log) | chỉ người được giao deploy | Không cần để code: CI deploy thay |

Không ai cần mật khẩu SMTP, khoá Google hay `AUTH_SECRET` để code: chạy ở máy dùng thư giả (`MAIL_PROVIDER = 'log'`).

## 2. Chạy trên máy

Cần Node 22 (`.nvmrc`) và Git. Windows, macOS, Linux đều được; repo luôn dùng LF (`.gitattributes`).

```bash
git clone https://github.com/ndlxiv/hbac && cd hbac
npm ci
npm run build -w @hbac/contract && npm run build -w @hbac/article   # các package khác đọc type từ đây

cp api/.dev.vars.example api/.dev.vars # điền AUTH_SECRET (>= 32 ký tự), giữ ENVIRONMENT=development
npm run db:migrate:local
npm run build                          # Worker phục vụ frontend/dist
npm run dev                            # http://localhost:8787, SPA và API cùng lúc

VITE_USE_MOCK=1 npm run dev:frontend   # chỉ giao diện, dữ liệu giả, không cần Worker
```

Tạo tài khoản đầu tiên ở máy: xem cách `e2e/server.mjs` tạo quản trị viên (một dòng `members` và vai trò hệ thống).

## 3. Trước khi sửa

- [AGENTS.md](AGENTS.md): kiến trúc, quy ước, vì sao mọi thứ như hiện tại. Mục "Precedence when sources disagree" nói nguồn nào thắng.
- Coding agent dùng ở repo này là Claude Code và Codex: cả hai đọc chung `AGENTS.md`, quy tắc ở `.agents/rules/`, skill ở `.agents/skills/`. Đừng tạo file hướng dẫn riêng cho một agent; sửa `AGENTS.md`.
- `.claude/skills` là symlink tới `.agents/skills`. Trên Windows, git mặc định không tạo symlink: clone bằng `git clone -c core.symlinks=true …` (cần Developer Mode hoặc quyền admin), nếu không Claude Code sẽ không thấy skill. Kiểm tra: `.claude/skills/modern-web-guidance/SKILL.md` phải mở được.
- [`.agents/rules/`](.agents/rules): đọc đúng file cho loại thay đổi. **Bất cứ gì xem được khi chưa đăng nhập: đọc `public-surface.md` trước.**
- [docs/decisions.md](docs/decisions.md): những gì đã chốt. Muốn đổi thì hỏi chủ repo, đừng sửa thầm.
- Việc lớn: ghi kế hoạch vào `implementation-plan.md` và chờ duyệt trước khi code.
- Sửa giao diện: skill `.agents/skills/modern-web-guidance` (Google Chrome, Apache-2.0) chỉ cách làm hiện đại cho dialog, form, bảng, hiệu năng. Agent tự đọc nó; người thì xem `guides/`.

## 4. Nhánh và cách lên

```
nhánh của bạn ──PR──► staging ──(tự deploy)──► staging.hbac.io.vn
                         │ thử xong
                         └──PR──► main ──(tự deploy)──► hbac.io.vn
```

1. Tạo nhánh từ `staging`: `feat/...`, `fix/...`, `chore/...`, `docs/...`.
2. Mở PR vào `staging`. CI chạy typecheck, test, build, ngân sách bundle và e2e. Chủ repo duyệt (CODEOWNERS).
3. Merge vào `staging` thì GitHub Actions tự chạy migration rồi deploy lên staging. Thử trên staging.
4. Chủ repo mở PR `staging` → `main` khi quyết lên production. Job deploy **từ chối** nếu `main` khác `staging`, nên production chỉ chạy code đã chạy ở staging.
5. Migration xoá hay dựng lại bảng không bao giờ được tự chạy: job dừng lại, người deploy làm tay theo `.agents/rules/deploy.md`.
6. Tiêu đề, mô tả và comment trên PR viết bằng tiếng Anh chuẩn, gạch đầu dòng ngắn gọn (mẫu ở `.github/pull_request_template.md`). Không có dòng ký tên của công cụ hay bot (ví dụ "Generated with Claude Code"). Commit cũng không có dòng `Co-Authored-By` của công cụ.

Không force-push lên `main` hay `staging`, không commit secret (`.dev.vars` đã bị bỏ qua).
GitHub chưa tự chặn điều này (gói Free không có luật bảo vệ nhánh cho repo private; luật đã viết sẵn ở `.github/rulesets/`), nên đây là quy ước của nhóm.

## 5. Kiểm tra trước khi mở PR

```bash
npx tsc -b                 # biến, import, tham số không dùng cũng là lỗi
npm run lint               # luật của hook React và typescript-eslint
npm run test               # mọi workspace
npm run build && npm run e2e   # app thật ở máy: Worker, D1, KV, không có tài khoản mail
```

`E2E_CHANNEL=chrome npm run e2e` dùng Chrome đã cài thay vì tải trình duyệt của Playwright.

## 6. Viết commit

Tiêu đề kiểu `fix(CB): …`, `feat(CA): …` (loại và Plan), thân nói vì sao. Chữ hiện cho người dùng là tiếng Việt;
code, comment và commit là tiếng Anh.
