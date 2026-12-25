# Bicycle Kicks

**[▶ Play the GitHub Pages copy](https://leomarston.github.io/bicycle-kicks/)** · [Original Rive release](https://bicycle-kicks-e179jl.uat.rive.to/)

![Official Bicycle Kicks preview](bicycle-kicks-cover.png)

This repository preserves the published Rive game file and includes its own small web player. It is not the creator’s editable Rive project or source history. In this fork the text inside the game file is translated into Vietnamese and the on-screen controls stay visible on touch devices; the rest of the game is unchanged. The surrounding web player has also been replaced. This copy does not use the original publisher’s Rive Cloud namespace or sign-in: online matches run on its own small room server.

## Files

- `bicycle-kicks.riv` is the published game with Vietnamese text.
- `localization/` holds the translations (`vi.json`) and the script that applies them.
- `index.html` and `player.js` are the standalone web launcher.
- `server/rooms.py` is the room server for online play.
- `rive.js`, `rive.wasm`, and `rive_fallback.wasm` are the MIT-licensed [Rive WebGL2 runtime](https://github.com/rive-app/rive-wasm), version 2.60.0. The runtime license is included separately. The bundled fonts have their own notices. No general license is asserted for the game.

## Run locally

Run `python3 server/rooms.py --site .` from this folder, then open `http://localhost:3070` in a modern WebGL 2 browser. Online play works between tabs on the same machine. Any static web server also works, without online play.

## Online play

`server/rooms.py` needs Python 3.10 or newer and nothing else. It speaks the part of the Rive Cloud protocol that this game uses, worked out from the game file and its own traffic:

- **Rooms.** The game runs in lockstep, so the server only numbers the players' actions, 60 ticks a second, and sends the same ticks to both. A new or returning player gets the last snapshot and every tick after it. Snapshots come from the players and are kept only if both games report the same hash.
- **Quick match** pairs players with the same format and game version.
- **Settings** (key bindings) are stored per browser in a SQLite file. There are no accounts, names or addresses in it.

A player who loses the connection has 10 seconds to come back, or 5 minutes while still waiting for an opponent. Rooms live in memory, so a restart ends the matches in progress.

To host it, serve the static files as usual and pass `/v1/`, including WebSockets, to the server. It listens on 127.0.0.1 only:

```sh
python3 server/rooms.py --origin https://your-site.example --port 3070
```

## Hướng dẫn tiếng Việt

Đây là fork của [leomarston/bicycle-kicks](https://github.com/leomarston/bicycle-kicks). Toàn bộ menu, hướng dẫn và thông báo trong game đã được Việt hóa; logo, tên phím và runtime giữ nguyên.

- Chạy `python3 server/rooms.py --site .` tại thư mục dự án, mở `http://localhost:3070` trên trình duyệt hỗ trợ WebGL 2.
- Chơi trực tuyến (ghép nhanh, tạo phòng, vào bằng mã) dùng máy chủ riêng `server/rooms.py`; cách triển khai xem mục Online play ở trên.
- Trên điện thoại, cần điều khiển và các nút luôn hiện trong trận.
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

## Pickleball đường phố

`pickleball/` là biến thể pickleball, dùng chung nhân vật, shader và máy chủ phòng với game đá bóng.

- Chơi tại chỗ: `python3 server/rooms.py --site . --namespace pickleball`, rồi mở `/pickleball/`.
- `pickleball/build.py` trích `pickleball/assets/` từ `bicycle-kicks.riv`.
- Test: `node pickleball/test/rules.mjs` (luật) và `node pickleball/test/online.mjs` (chơi trực tuyến).
