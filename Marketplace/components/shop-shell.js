// The shell of a shop screen before its content (a classic script at the end of the page's body, so it runs while the page is read and
// before the page is shown). It fills the device placeholder (the .device with data-shell) with the screen's loading picture: the back
// chevron and the grey shapes of the content, the reference's loading picture. A slide or a circle that reveals the page therefore shows
// this picture, not an empty phone. The module draws the content over it once the data has loaded (components/shop.js draw), and the
// module's own loading state uses the same body through window.grabtShell, so each shell has one copy.
(function () {
  // The back path is the one shopIcon('back') draws (components/icons.js).
  var BACK = '<svg class="icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" ' +
    'stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" d="M 12.5 4 L 6.5 10 L 12.5 16"/></svg>';
  function repeat(n, html) {
    var out = '';
    for (var i = 0; i < n; i++) out += html;
    return out;
  }
  // The Top brands area's grey: two cards, each followed by a long and a short line (the reference's frames at 2.63 s and 3.38 s; the second
  // pair's first line shows at the tab bar's top in the shell). The shell has them light grey after its heading; the head step has them deep grey
  // (deep), higher on the screen, after the category labels.
  function cards(deep) {
    return '<div class="shell-cards' + (deep ? ' is-deep' : '') + '"><div class="shell-card is-first"></div>' +
      '<div class="shell-line is-long"></div><div class="shell-line is-short"></div><div class="shell-card is-second"></div>' +
      '<div class="shell-line is-long"></div><div class="shell-line is-short"></div></div>';
  }
  var bodies = {
    // The list screens (Groceries): the back circle, the title bar, the search bar, five round icons, four pills, the heading and the cards. Each block
    // sits at its measured place (shop.css), as the reference's picture does. The cards are shared with the head step (window.grabtShellParts).
    groceries: function () {
      return '<div class="shell-row is-top"><span class="icon-btn shell-back" aria-hidden="true">' + BACK + '</span></div>' +
        '<div class="shell-bar is-title"></div><div class="shell-bar is-search"></div>' +
        '<div class="shell-row is-round">' + repeat(5, '<span class="shell-round"></span>') + '</div>' +
        '<div class="shell-row is-pills">' + repeat(4, '<span class="shell-pill"></span>') + '</div>' +
        '<div class="shell-bar is-heading"></div>' + cards(false);
    },
    // The store page: the back chevron and the white page; the hero and the sections come in as the data and the pictures load.
    store: function () {
      return '';
    }
  };
  // The header of each shell: the store has its back chevron in the top bar (as its real page does). The list has no top bar: its back circle is in
  // the body, under the status bar, as the reference's picture has it (null: no header).
  var headers = {
    groceries: null,
    store: '<span class="icon-btn shell-back" aria-hidden="true">' + BACK + '</span>'
  };
  // The layout of each shell's frame (the same layout names the modules use).
  var layouts = {groceries: 'list', store: 'photo'};
  window.grabtShell = bodies;
  window.grabtShellParts = {cards: cards};

  var device = document.querySelector('.device[data-shell]');
  if (!device) return;
  var kind = device.getAttribute('data-shell');
  device.className = 'device is-' + layouts[kind];
  device.innerHTML = '<div class="device-screen">' + (headers[kind] === null ? '' : '<header class="shop-top">' + headers[kind] + '</header>') +
    '<main class="shop-main is-shell" id="shop-main" aria-hidden="true">' + bodies[kind]() + '</main></div>';
})();
