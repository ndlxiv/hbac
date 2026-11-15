## Thay đổi gì, vì sao

<!-- Một hai câu: người dùng thấy gì khác, vì sao cần. Ghi Plan nếu có (Plan CB...). -->

## Đã kiểm tra

- [ ] `npx tsc -b` sạch
- [ ] `npm run test` xanh
- [ ] `npm run build && npm run e2e` xanh (khi đụng màn hình hoặc API)
- [ ] Đã thử trên staging sau khi merge vào `staging`

## Đụng tới

- [ ] Migration mới (chỉ thêm bảng hoặc cột; xoá hay dựng lại bảng thì làm tay, xem `.claude/rules/deploy.md`)
- [ ] Action mới trong `shared/contract/src/actions.ts` (đọc `.claude/rules/api-contract.md`)
- [ ] Bất cứ gì xem được khi chưa đăng nhập (đọc `.claude/rules/public-surface.md`)
- [ ] Chữ trên màn hình (không dùng `·` hay `—`, xem `.claude/rules/ui-conventions.md`)
