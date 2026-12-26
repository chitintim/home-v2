/* The rider's own skis, bar and gloves: two flat drawings placed by the scene's camera.
   Both were drawn for one reference view (leaning over the bar, looking 50 degrees down, window
   800 x 1000, focal length 651.6). Each has one anchor point with a known place in the chair
   (metres from the upright eye: x right, y up, z forward). Per frame the anchor is projected with
   the live camera, and the drawing is scaled by how much nearer or farther that point now is.
   To swap in finished artwork: keep the same canvas box and change `src`. */
(function () {
  'use strict';
  var REF_F = 651.6;
  var LAYERS = [
    { id: 'fg-skis', src: '../art/sprites/lift/fg-skis.webp',
      box: [140, 320, 660, 1013.33],      /* the drawing's canvas, in reference-window pixels */
      anchor: [400, 408.28],              /* midpoint between the two ski tips */
      world: [0, -1.14, 1.50], dref: 1.5987, swing: 1 },
    { id: 'fg-lap', src: '../art/sprites/lift/fg-lap.webp',
      box: [-139.4, 747.8, 940.6, 1309.4],
      anchor: [400, 838.79],              /* the bar, at its centre */
      world: [0, -0.42, 0.38], dref: 0.3272, swing: 0.35 }
  ];
  var DOWN = 50 * Math.PI / 180, AHEAD = 8 * Math.PI / 180;

  function place(cam) {
    if (!cam || !cam.H) return;
    var sp = Math.sin(cam.pitch), cp = Math.cos(cam.pitch);
    var eye = cam.eye || [0, 0, 0];
    /* 0 when looking ahead, 1 when fully looking down */
    var t = Math.max(0, Math.min(1, (-cam.pitch - AHEAD) / (DOWN - AHEAD)));
    for (var i = 0; i < LAYERS.length; i++) {
      var L = LAYERS[i], el = L.el || (L.el = document.getElementById(L.id));
      if (!el) continue;
      if (!L.loaded) { L.loaded = true; el.src = L.src; el.decoding = 'async'; }
      var vx = L.world[0] - eye[0], vy = L.world[1] - eye[1], vz = L.world[2] - eye[2];
      var d = Math.max(0.05, vy * sp + vz * cp);
      var up = vy * cp - vz * sp;
      var X = cam.W / 2 + cam.F * vx / d;
      var Y = cam.H / 2 - cam.F * up / d;
      var k = (cam.F / d) / (REF_F / L.dref);
      if (L.id === 'fg-lap') {
        /* Seen edge-on from the upright seat the gloves are much flatter than this drawing of
           them from above, so the bar is held just under the window until the head tips down. */
        Y += (1 - t) * (1 - t) * 0.16 * cam.H;
      }
      var w = (L.box[2] - L.box[0]) * k, h = (L.box[3] - L.box[1]) * k;
      var left = X - (L.anchor[0] - L.box[0]) * k + (cam.swing || 0) * L.swing;
      var top = Y - (L.anchor[1] - L.box[1]) * k;
      el.style.width = w.toFixed(2) + 'px';
      el.style.height = h.toFixed(2) + 'px';
      el.style.transform = 'translate3d(' + left.toFixed(2) + 'px,' + top.toFixed(2) + 'px,0)';
      el.style.visibility = (top > cam.H || top + h < 0) ? 'hidden' : 'visible';
    }
  }
  window.LiftFG = { place: place, layers: LAYERS };
})();
