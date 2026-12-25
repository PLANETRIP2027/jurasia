(function () {
  'use strict';

  var W = 311, H = 716;      // チケットの表示サイズ
  var Y = 467;               // ミシン目の高さ
  var X0 = 16, X1 = 295;     // 矢印が動く範囲
  var $ = function (id) { return document.getElementById(id); };
  var screenEl = $('ticket-screen'), stage = $('stage'), wrap = $('wrap');
  var fly = $('fly'), hinge = $('hinge'), handle = $('handle'), dash = $('dash');
  var welcome = $('welcome'), mapButton = $('map-button');
  var map = $('map'), mapImage = $('map-image');
  var markers = [].slice.call(document.querySelectorAll('.marker'));
  var MAP = 1024;            // マップ画像の大きさ
  var ms = 1, mx = 0, my = 0, mapReady = false;
  var calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* 画面サイズに合わせてチケットを拡大・縮小 */
  var scale = 1;
  function fit() {
    scale = Math.min(screenEl.clientWidth * .725 / W, screenEl.clientHeight * .88 / H);
    wrap.style.transform = 'scale(' + scale + ')';
    stage.style.width = W * scale + 'px';
    stage.style.height = H * scale + 'px';
    welcome.style.setProperty('--k', Math.min(welcome.clientWidth / 402, welcome.clientHeight / 874));
  }
  addEventListener('resize', function () { fit(); if (mapReady) drawMap(); });
  fit();

  /* ミシン目の点線（元画像と同じ位置） */
  var d = 'M20.6 ' + Y + 'H24';
  for (var i = 0; i < 15; i++) d += 'M' + (32.5 + i * 16.25) + ' ' + Y + 'h9.5';
  d += 'M276.2 ' + Y + 'H279';
  $('dash-line').setAttribute('d', d);

  /* ちぎれ目のギザギザで上下に分ける */
  var seed = 7;
  function rnd() { seed = seed * 16807 % 2147483647; return seed / 2147483647; }
  var edge = [];
  for (var x = 0, n = 0; x < W + 6; x += 6, n++) {
    edge.push([Math.min(x, W), Y + (n % 2 ? 1.8 : -1.8) + (rnd() - .5) * 1.4]);
  }
  function poly(points) {
    return 'polygon(' + points.map(function (p) { return p[0].toFixed(1) + 'px ' + p[1].toFixed(1) + 'px'; }).join(',') + ')';
  }
  $('top').style.clipPath = poly([[0, 0], [W, 0]].concat(edge.map(function (p) { return [p[0], p[1] + .6]; }).reverse()));
  $('stub').style.clipPath = poly(edge.concat([[W, H], [0, H]]));

  /* t: 0 = つながっている / 1 = ちぎれた */
  var state = 'idle', t = 0, raf = 0, grab = 0;
  function render() {
    var hx = X0 + t * (X1 - X0);
    handle.style.left = hx + 'px';
    handle.setAttribute('aria-valuenow', Math.round(t * 100));
    dash.style.clipPath = 'inset(0 0 0 ' + (t ? hx : 0) + 'px)';
    hinge.style.transform = t ? 'rotate(' + (-t * 7) + 'deg)' : '';
    fly.style.filter = t ? 'drop-shadow(0 ' + (2 + t * 8) + 'px ' + (3 + t * 7) + 'px rgba(0,0,0,' + (t * .45) + '))' : '';
  }

  function back() {
    state = 'back';
    var from = t, t0 = performance.now();
    (function step() {
      var k = Math.min(1, (performance.now() - t0) / 380);
      t = from * Math.pow(1 - k, 3);
      render();
      if (k < 1) raf = requestAnimationFrame(step); else state = 'idle';
    })();
  }

  function tear() {
    state = 'fly';
    t = 1;
    render();
    handle.classList.remove('drag');
    handle.classList.add('off');
    try { if (navigator.vibrate) navigator.vibrate(15); } catch (e) {}
    setTimeout(showWelcome, 1500);

    var px = 0, py = 0, r = 0, vx = -.4, vy = 1.5, vr = .22, last = performance.now();
    (function step() {
      var now = performance.now(), f = Math.min(3, (now - last) / 16.67);
      last = now;
      vy += .6 * f; px += vx * f; py += vy * f; r += vr * f;
      fly.style.transform = 'translate(' + px + 'px,' + py + 'px) rotate(' + r + 'deg)';
      if (py < H + 260) raf = requestAnimationFrame(step);
      else fly.style.visibility = 'hidden';
    })();
  }

  /* ちぎれたら、ようこそ画面へ切り替える */
  function showWelcome() {
    welcome.classList.add('on');
    welcome.inert = false;
    screenEl.inert = true;
  }

  /* 「マップを開く」ボタン：押すと光る */
  var litTimer = 0;
  function unlit() {
    clearTimeout(litTimer);
    litTimer = setTimeout(function () { mapButton.classList.remove('lit'); }, 250);
  }
  mapButton.addEventListener('pointerdown', function () { clearTimeout(litTimer); mapButton.classList.add('lit'); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (type) { mapButton.addEventListener(type, unlit); });

  mapButton.addEventListener('click', openMap);

  /* ---------- マップ画面 ---------- */
  function openMap() {
    if (!mapReady) {
      /* 最初の表示位置（完成イメージと同じ） */
      mapReady = true;
      ms = map.clientWidth / 402;
      mx = -186.9 * ms;
      my = map.clientHeight / 2 - 468.9 * ms;
      drawMap();
    }
    map.classList.add('on');
    map.inert = false;
    welcome.inert = true;
  }

  /* 画像の外が見えない範囲に収めて、マップとピンを描く */
  function drawMap() {
    var vw = map.clientWidth, vh = map.clientHeight;
    ms = Math.max(ms, vw / MAP, vh / MAP);
    mx = Math.min(0, Math.max(vw - MAP * ms, mx));
    my = Math.min(0, Math.max(vh - MAP * ms, my));
    mapImage.style.transform = 'translate(' + mx + 'px,' + my + 'px) scale(' + ms + ')';
    markers.forEach(function (el) {
      el.style.transform = 'translate(' + (mx + el.dataset.x * ms) + 'px,' + (my + el.dataset.y * ms) + 'px) translate(-50%,' +
        (el.classList.contains('here') ? '-50%' : '-100%') + ')';
    });
  }

  /* (cx, cy) を中心に拡大・縮小 */
  function zoom(k, cx, cy) {
    var min = Math.max(map.clientWidth, map.clientHeight) / MAP;
    var next = Math.max(min, Math.min(3, ms * k));
    k = next / ms;
    mx = cx - (cx - mx) * k;
    my = cy - (cy - my) * k;
    ms = next;
    drawMap();
  }

  var fingers = {}, tap = null;
  map.addEventListener('pointerdown', function (e) {
    map.setPointerCapture(e.pointerId);
    fingers[e.pointerId] = { x: e.clientX, y: e.clientY };
    /* 指1本で動かさずに離したら「タップ」 */
    tap = Object.keys(fingers).length === 1 ? { x: e.clientX, y: e.clientY, time: performance.now() } : null;
  });
  map.addEventListener('pointermove', function (e) {
    var p = fingers[e.pointerId];
    if (!p) return;
    var ids = Object.keys(fingers);
    var dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (ids.length === 1) {
      mx += dx; my += dy;
      drawMap();
    } else {
      /* 2本指：動かした指と、もう1本の指の距離の変化で拡大・縮小 */
      var q = fingers[ids[0] === String(e.pointerId) ? ids[1] : ids[0]], r = map.getBoundingClientRect();
      var before = Math.hypot(p.x - q.x, p.y - q.y), after = Math.hypot(e.clientX - q.x, e.clientY - q.y);
      mx += dx / 2; my += dy / 2;
      if (before > 0) zoom(after / before, (e.clientX + q.x) / 2 - r.left, (e.clientY + q.y) / 2 - r.top);
    }
    p.x = e.clientX; p.y = e.clientY;
    if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 8) tap = null;
  });
  map.addEventListener('pointerup', function (e) {
    delete fingers[e.pointerId];
    if (tap && performance.now() - tap.time < 500) {
      var pin = pinAt(e.clientX, e.clientY);
      if (pin) openDetail(pin);
    }
    tap = null;
  });
  map.addEventListener('pointercancel', function (e) { delete fingers[e.pointerId]; tap = null; });
  map.addEventListener('wheel', function (e) {
    e.preventDefault();
    var r = map.getBoundingClientRect();
    zoom(Math.exp(-e.deltaY * .002), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });

  /* ---------- ピンの詳細画面 ---------- */
  var detail = $('detail'), sheet = $('sheet'), backdrop = $('detail-back'), bar = $('sheet-handle');
  var pins = markers.filter(function (el) { return el.dataset.spot; });
  var spots = [].slice.call(document.querySelectorAll('.spot'));
  var openedPin = null;

  /* 押した場所にいちばん近いピン（まわり14pxまで反応） */
  function pinAt(x, y) {
    var hit = null, best = Infinity;
    pins.forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (x < r.left - 14 || x > r.right + 14 || y < r.top - 14 || y > r.bottom + 14) return;
      var dist = Math.hypot(x - (r.left + r.right) / 2, y - (r.top + r.bottom) / 2);
      if (dist < best) { best = dist; hit = el; }
    });
    return hit;
  }
  function openDetail(pin) {
    openedPin = pin;
    spots.forEach(function (el) { el.hidden = el.dataset.spot !== pin.dataset.spot; });
    sheet.scrollTop = 0;
    detail.classList.add('on');
    detail.inert = false;
    map.inert = true;
  }
  function closeDetail() {
    if (!openedPin) return;
    detail.classList.remove('on');
    detail.inert = true;
    map.inert = false;
    openedPin = null;
  }
  pins.forEach(function (el) {
    el.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      openDetail(el);
      $('sheet-close').focus();
    });
  });
  backdrop.addEventListener('click', closeDetail);
  $('sheet-close').addEventListener('click', closeDetail);
  addEventListener('keydown', function (e) {
    var pin = openedPin;
    if (e.key === 'Escape' && pin) { closeDetail(); pin.focus(); }
  });

  /* 上のバーを下へ引っぱって閉じる */
  var pull = null;
  bar.addEventListener('pointerdown', function (e) {
    pull = { y: e.clientY, d: 0, time: performance.now() };
    bar.setPointerCapture(e.pointerId);
    detail.classList.add('drag');
  });
  bar.addEventListener('pointermove', function (e) {
    if (!pull) return;
    pull.d = Math.max(0, e.clientY - pull.y);
    sheet.style.transform = 'translateY(' + pull.d + 'px)';
    backdrop.style.opacity = Math.max(0, 1 - pull.d / 500);
  });
  function endPull() {
    if (!pull) return;
    var d = pull.d, speed = d / Math.max(1, performance.now() - pull.time);
    pull = null;
    sheet.offsetHeight;
    detail.classList.remove('drag');
    sheet.style.transform = '';
    backdrop.style.opacity = '';
    if (d > 140 || (speed > .6 && d > 30)) closeDetail();
  }
  bar.addEventListener('pointerup', endPull);
  bar.addEventListener('pointercancel', endPull);

  /* 矢印のドラッグ */
  function pos(e) { return (e.clientX - wrap.getBoundingClientRect().left) / scale; }
  handle.addEventListener('pointerdown', function (e) {
    if (state !== 'idle' && state !== 'back' && state !== 'hint') return;
    cancelAnimationFrame(raf);
    state = 'drag';
    grab = pos(e) - (X0 + t * (X1 - X0));
    handle.classList.add('drag');
    handle.setPointerCapture(e.pointerId);
  });
  handle.addEventListener('pointermove', function (e) {
    if (state !== 'drag') return;
    t = Math.max(0, Math.min(1, (pos(e) - grab - X0) / (X1 - X0)));
    render();
    if (t >= .97) tear();
  });
  function release() {
    if (state !== 'drag') return;
    handle.classList.remove('drag');
    if (t >= .85) tear(); else back();
  }
  handle.addEventListener('pointerup', release);
  handle.addEventListener('pointercancel', release);
  handle.addEventListener('keydown', function (e) {
    if (state !== 'idle' || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
    e.preventDefault();
    t = Math.max(0, Math.min(1, t + (e.key === 'ArrowRight' ? .1 : -.1)));
    render();
    if (t >= .97) tear();
  });

  /* 最初に一度だけ矢印を少し動かして、スライドできることを知らせる */
  if (!calm) setTimeout(function () {
    if (state !== 'idle' || t !== 0) return;
    state = 'hint';
    var t0 = performance.now();
    (function step() {
      var k = Math.min(1, (performance.now() - t0) / 900);
      t = k < 1 ? .14 * Math.sin(k * Math.PI) : 0;
      render();
      if (k < 1) raf = requestAnimationFrame(step); else state = 'idle';
    })();
  }, 900);

  render();
})();
