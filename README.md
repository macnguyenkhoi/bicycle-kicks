# Bicycle Kicks

**[▶ Play the GitHub Pages copy](https://leomarston.github.io/bicycle-kicks/)** · [Original Rive release](https://bicycle-kicks-e179jl.uat.rive.to/)

![Official Bicycle Kicks preview](bicycle-kicks-cover.png)

This repository preserves the published Rive game file and includes its own small web player. It is not the creator’s editable Rive project or source history. In this fork the text inside the game file is translated into Vietnamese; game logic is unchanged. The surrounding web player has also been replaced. This copy does not use the original publisher’s Rive Cloud namespace or sign-in.

## Files

- `bicycle-kicks.riv` is the published game with Vietnamese text.
- `localization/` holds the translations (`vi.json`) and the script that applies them.
- `index.html` and `player.js` are the standalone web launcher.
- `rive.js`, `rive.wasm`, and `rive_fallback.wasm` are the MIT-licensed [Rive WebGL2 runtime](https://github.com/rive-app/rive-wasm), version 2.60.0. The runtime license is included separately. The bundled fonts have their own notices. No general license is asserted for the game.

## Run locally

Run `python3 -m http.server 8000` from this folder, then open `http://localhost:8000` in a modern WebGL 2 browser.

## Hướng dẫn tiếng Việt

Đây là fork của [leomarston/bicycle-kicks](https://github.com/leomarston/bicycle-kicks). Toàn bộ menu, hướng dẫn và thông báo trong game đã được Việt hóa; logo, tên phím và runtime giữ nguyên.

- Chạy `python3 -m http.server 8000` tại thư mục dự án, mở `http://localhost:8000` trên trình duyệt hỗ trợ WebGL 2.
- Nếu game cung cấp các input tương ứng: A/D hoặc trái/phải để di chuyển, Shift để chạy; Space/W/lên, S/xuống, E/Enter và Esc kích hoạt các thao tác tương ứng của game.
- Bản game phát hành gốc và giấy phép nằm tại các liên kết ở trên; MIT áp dụng cho Rive runtime, không phải toàn bộ game.

### Sửa bản dịch

Sửa `localization/vi.json` (chuỗi gốc tiếng Anh → tiếng Việt), rồi build lại từ file game gốc trong lịch sử git:

```sh
pip install fonttools
git show 499d2fa:bicycle-kicks.riv > /tmp/original.riv
python3 localization/build.py /tmp/original.riv bicycle-kicks.riv
```

Font viết tay nhúng trong game (Caveat, giấy phép OFL) được bổ sung chữ có dấu và đổi tên thành Handwriting VN.

`build.py` chỉ dùng được với đúng file gốc ở trên: các hằng số đầu file (`HEAP_BASE`, `UI_FUNCTIONS`, `OVERRIDES`, `LAYOUT`, `TOUCH`, `NODES`) phải dò lại nếu cập nhật bản game mới.
