/* GOGGLES: ski-goggle interlude. render(p, p0, powder) is a pure function: p0 is the progress at which the
   lens was last wiped, powder is true after Tim's "make it rain" / "powder" easter egg filled #snow (the
   lens is then snowed over completely until wiped). Both are explicit user state, never written by
   render. The glove sweep is a bounded one-shot, cancelled by wheel / touch / key input. */
(function () {
  'use strict';
  var BASE_P0 = 0.22;   // where snow starts to build by default
  var SPAN = 0.30;      // scroll distance (in p) from clear to fully snowed up
  var p0 = BASE_P0;
  var powder = false;   // true after the page's snow easter egg ran: lens fully snowed until wiped
  var gloveG = -1;      // -1 = glove off-lens; 0..1 = sweep position
  var animating = false;
  var raf = 0, timer = 0;

  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function c01(x) { return clamp(x, 0, 1); }
  function smooth(a, b, x) { var t = c01((x - a) / (b - a)); return t * t * (3 - 2 * t); }

  function render(p, ctx) {
    var scene = ctx.scene;
    p = c01(p);
    var snow = powder ? 1 : c01((p - p0) / SPAN);   // c01 keeps it from going negative before the wipe point
    var m = c01((p - 0.2) / 0.6);                 // the 0.20 -> 0.80 story
    var reduced = !!ctx.reduced;
    var fade = smooth(0.45, 0.58, p);
    var gx = -500, gy = 300, gr = 0;
    if (gloveG >= 0) {
      gx = -330 + 1860 * gloveG;
      gy = 380 - 170 * Math.sin(Math.PI * gloveG);
      gr = -30 + 60 * gloveG;
    }
    ctx.set(scene, '--gg-fade', fade.toFixed(4));
    ctx.set(scene, '--gg-zoom', reduced ? '1' : (1 + 0.10 * m).toFixed(4));
    ctx.set(scene, '--gg-px', reduced ? '0' : ((0.5 - m) * 1.6).toFixed(4));
    ctx.set(scene, '--gg-py', reduced ? '0' : (-0.8 * m).toFixed(4));
    ctx.set(scene, '--gg-tc', (0.18 * (1 - m)).toFixed(4));
    ctx.set(scene, '--gg-tw', (0.10 * m).toFixed(4));
    ctx.set(scene, '--gg-snow', snow.toFixed(4));
    ctx.set(scene, '--gg-carve', reduced ? '0' : Math.sin(4 * Math.PI * m).toFixed(4));
    ctx.set(scene, '--gg-gx', gx.toFixed(1));
    ctx.set(scene, '--gg-gy', gy.toFixed(1));
    ctx.set(scene, '--gg-gr', gr.toFixed(2));
  }

  function init(ctx) {
    var btn = ctx.scene && ctx.scene.querySelector('.gg-wipe');
    if (!btn) return;
    function clearSnow() { powder = false; p0 = Math.max(BASE_P0, ctx.p || 0); }
    // the page's snow layer (#snow) is filled with flakes by script.js for about 10 s: snow the lens over
    var snowEl = document.getElementById('snow');
    if (snowEl && window.MutationObserver) {
      new MutationObserver(function (list) {
        for (var i = 0; i < list.length; i++) {
          if (list[i].addedNodes && list[i].addedNodes.length) {
            if (!powder) { powder = true; ctx.requestRender(); }
            return;
          }
        }
      }).observe(snowEl, { childList: true });
    }
    var cancelEv = ['wheel', 'touchstart', 'keydown'];
    function onInput() { finish(cleared0); }
    var cleared0 = false;
    function listen(on) {
      for (var i = 0; i < cancelEv.length; i++) {
        window[on ? 'addEventListener' : 'removeEventListener'](cancelEv[i], onInput, { passive: true });
      }
    }
    function finish(cleared) {
      if (raf) cancelAnimationFrame(raf);
      if (timer) clearTimeout(timer);
      raf = 0; timer = 0;
      listen(false);
      if (!cleared) clearSnow();
      gloveG = -1;
      animating = false;
      ctx.requestRender();
    }
    btn.addEventListener('click', function () {
      if (ctx.reduced) { clearSnow(); ctx.requestRender(); return; }
      if (animating) return;
      animating = true;
      cleared0 = false;
      listen(true);
      var cleared = false, t0 = null, DUR = 520;
      timer = setTimeout(function () { finish(cleared); }, 600);
      function step(now) {
        if (t0 === null) t0 = now;
        var u = (now - t0) / DUR;
        if (u >= 1) { finish(cleared); return; }
        var g = u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u);
        gloveG = g;
        if (!cleared && g >= 0.5) { clearSnow(); cleared = cleared0 = true; }
        ctx.requestRender();
        raf = requestAnimationFrame(step);
      }
      gloveG = 0;
      raf = requestAnimationFrame(step);
    });
  }

  (window.POV = window.POV || {}).goggles = { init: init, render: render };
})();
