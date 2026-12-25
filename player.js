// Match the host's optional keyboard bindings when the scene exposes them.
function bindKeys(game) {
  const model = game.viewModelInstance;
  const input = model && (model.viewModel('input') || model);
  const move = input?.number('moveX');
  const run = input?.boolean('run');
  if (!move || !run) return;
  const left = ['ArrowLeft', 'KeyA'];
  const right = ['ArrowRight', 'KeyD'];
  const counters = [
    ['jumpCount', ['Space', 'ArrowUp', 'KeyW']],
    ['downCount', ['ArrowDown', 'KeyS']],
    ['actCount', ['KeyE', 'Enter']],
    ['backCount', ['Escape']]
  ].map(([name, keys]) => [input.number(name), keys]).filter(([counter]) => counter);
  const actionKeys = new Set([...left, ...right, ...counters.flatMap(([, keys]) => keys)]);
  const down = new Set();
  const update = () => {
    move.value = Number(right.some(key => down.has(key))) - Number(left.some(key => down.has(key)));
    run.value = down.has('ShiftLeft') || down.has('ShiftRight');
  };
  window.addEventListener('keydown', event => {
    if (actionKeys.has(event.code)) event.preventDefault();
    if (event.repeat) return;
    down.add(event.code);
    for (const [counter, keys] of counters) if (keys.includes(event.code)) counter.value++;
    update();
  });
  window.addEventListener('keyup', event => { down.delete(event.code); update(); });
  window.addEventListener('blur', () => { down.clear(); update(); });
}

// Load the published game with Vietnamese text. Online play uses this site's own room server.
(async () => {
  const canvas = document.querySelector('#game');
  const status = document.querySelector('#status');
  const url = name => new URL(name, document.baseURI).href;
  const fail = error => {
    status.hidden = false;
    status.textContent = 'Không thể tải Bicycle Kicks. Hãy thử dùng trình duyệt đã bật WebGL 2.';
    console.error(error);
  };
  try {
    rive.RuntimeLoader.setWasmUrl(url('rive.wasm'));
    rive.RuntimeLoader.setWasmFallbackUrl?.(url('rive_fallback.wasm'));
    // server/rooms.py answers at /v1; without it the game still plays, just not online.
    rive.RuntimeLoader.setCloud({url: location.origin, namespace: 'bicycle-kicks'});
    const file = new rive.RiveFile({src: url('bicycle-kicks.riv'), enableGPUCanvas: true});
    await file.init();
    const board = file.getInstance().defaultArtboard();
    const machine = board.stateMachineCount() ? board.stateMachineByIndex(0).name : undefined;
    board.delete();
    const game = new rive.Rive({
      riveFile: file,
      canvas,
      autoplay: true,
      autoBind: true,
      enableGPUCanvas: true,
      enableMultiTouch: true,
      stateMachine: machine,
      focusOptions: {allowFocusInterrupt: true},
      layout: new rive.Layout({fit: rive.Fit.Layout, alignment: rive.Alignment.Center}),
      onLoad: () => {
        game.resizeDrawingSurfaceToCanvas();
        canvas.focus({preventScroll: true});
        bindKeys(game);
        status.hidden = true;
      },
      onLoadError: fail
    });
    new ResizeObserver(() => game.resizeDrawingSurfaceToCanvas()).observe(canvas);
  } catch (error) {
    fail(error);
  }
})();
