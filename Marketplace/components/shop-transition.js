// The direction of the screen change between shop pages. A classic script in the head of each shop page, so it runs before the new page is
// revealed. Three kinds of move, each drawn by areas/shop/shop.css from the data-nav attribute on the html element:
// - forward (a link, a card, a tab): the new screen comes in from the right and the old one leaves to the left (a slide, as on the reference).
// - back (a Back button, data-nav="back"): the reverse of forward.
// - circle (a Home category icon, data-reveal="circle"): the new screen grows out of the tapped icon as a circle (the reference's Groceries tap).
// The move is marked by the click on the page that leaves, then stored in sessionStorage when that page's pageswap event runs. The new page
// reads the mark once, clears it, and sets data-nav; for a circle it also sets the tap's position and the radius that covers the frame (in
// px, measured on the phone frame). Every click replaces the mark, so a move that is not a click is forward.
(function () {
  var KEY = 'grabt-shop-nav';
  var mark = null;

  // The capture-phase listener runs before the app's click handler, so the mark is set before the page changes.
  document.addEventListener('click', function (e) {
    var el = e.target;
    mark = null;
    if (!el || !el.closest) return;
    // The page's own root element carries data-nav too (set on load from the move that brought the page here), so a tap on the root or
    // anywhere on a page is not a Back button: only an element inside the page counts.
    var backEl = el.closest('[data-nav="back"]');
    if (backEl && backEl !== document.documentElement) { mark = {kind: 'back'}; return; }
    var icon = el.closest('[data-reveal="circle"]');
    if (!icon) return;
    var frame = document.querySelector('.device');
    var box = frame ? frame.getBoundingClientRect() : {left: 0, top: 0, width: window.innerWidth, height: window.innerHeight};
    // The circle starts at the round icon's centre (the link also holds the label under the icon).
    var r = (icon.querySelector('.cat-round') || icon).getBoundingClientRect();
    var x = r.left + r.width / 2 - box.left;
    var y = r.top + r.height / 2 - box.top;
    // The radius that reaches the frame's farthest corner from the tap: the circle covers the whole frame when it is complete.
    var radius = Math.hypot(Math.max(x, box.width - x), Math.max(y, box.height - y));
    mark = {kind: 'circle', x: x.toFixed(1), y: y.toFixed(1), r: radius.toFixed(1)};
  }, true);

  window.addEventListener('pageswap', function () {
    if (!mark) return;
    try { sessionStorage.setItem(KEY, JSON.stringify(mark)); } catch (err) { /* no store (a private window): the move shows as forward */ }
  });

  // A page that is drawn before the browser reveals it makes the browser abort its transition ("Page already revealed"); the move then just shows without the slide. Each promise of the
  // transition is caught here, so the abort is not an unhandled error in the console (17 Dec 2026 review).
  window.addEventListener('pagereveal', function (e) {
    var vt = e.viewTransition;
    if (!vt) return;
    ['ready', 'finished', 'updateCallbackDone'].forEach(function (k) { if (vt[k] && vt[k].catch) vt[k].catch(function () {}); });
  });

  var move = {kind: 'forward'};
  try {
    var saved = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    if (saved) move = JSON.parse(saved);
  } catch (err) { move = {kind: 'forward'}; }
  var root = document.documentElement;
  root.setAttribute('data-nav', move.kind === 'back' || move.kind === 'circle' ? move.kind : 'forward');
  if (move.kind === 'circle') {
    // The circle's keyframes carry the tap's position and radius as literal pixels: a keyframe cannot read a custom property in this browser,
    // and a circle with a percentage radius did not draw (a test page drew the same circle with a pixel radius).
    var at = ' at ' + move.x + 'px ' + move.y + 'px';
    var keyframes = document.createElement('style');
    keyframes.textContent = '@keyframes shop-page-reveal-circle{from{clip-path:circle(0px' + at + ')}to{clip-path:circle(' + move.r + 'px' + at + ')}}';
    document.head.appendChild(keyframes);
  }
})();
