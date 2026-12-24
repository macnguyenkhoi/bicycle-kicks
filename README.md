# Bicycle Kicks

**[▶ Play the GitHub Pages copy](https://leomarston.github.io/bicycle-kicks/)** · [Original Rive release](https://bicycle-kicks-e179jl.uat.rive.to/)

![Official Bicycle Kicks preview](bicycle-kicks-cover.png)

This repository preserves the published Rive game file and includes its own small web player. It is not the creator’s editable Rive project or source history. The game file is unmodified; only the surrounding web player has been replaced. This copy does not use the original publisher’s Rive Cloud namespace or sign-in.

## Files

- `bicycle-kicks.riv` is the published game.
- `index.html` and `player.js` are the standalone web launcher.
- `rive.js`, `rive.wasm`, and `rive_fallback.wasm` are the MIT-licensed [Rive WebGL2 runtime](https://github.com/rive-app/rive-wasm), version 2.60.0. The runtime license is included separately. The bundled fonts have their own notices. No general license is asserted for the game.

## Run locally

Run `python3 -m http.server 8000` from this folder, then open `http://localhost:8000` in a modern WebGL 2 browser.

## Hướng dẫn tiếng Việt

Đây là fork của [leomarston/bicycle-kicks](https://github.com/leomarston/bicycle-kicks). Các file game `.riv` và runtime được giữ nguyên. Chỉ giao diện tải game, thông báo lỗi và mô tả trang được Việt hóa; chữ và các menu được vẽ trong game chưa được dịch.

- Chạy `python3 -m http.server 8000` tại thư mục dự án, mở `http://localhost:8000` trên trình duyệt hỗ trợ WebGL 2.
- Nếu game cung cấp các input tương ứng: A/D hoặc trái/phải để di chuyển, Shift để chạy; Space/W/lên, S/xuống, E/Enter và Esc kích hoạt các thao tác tương ứng của game.
- Bản game phát hành gốc và giấy phép nằm tại các liên kết ở trên; MIT áp dụng cho Rive runtime, không phải toàn bộ game.
