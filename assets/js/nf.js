/* 404 page — theme match + back button */
(function () {
  'use strict';

  /* keep the visitor's saved theme so the 404 does not flash the wrong colours */
  try {
    var raw = localStorage.getItem('rattil:settings') || localStorage.getItem('settings');
    if (raw) {
      var s = JSON.parse(raw);
      var t = s && s.theme;
      if (t === 'system') t = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
      if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
      if (s && s.lang === 'en') {
        document.documentElement.lang = 'en';
        document.documentElement.dir = 'ltr';
      }
    }
  } catch (e) {}

  var back = document.getElementById('nfBack');
  if (back) {
    back.addEventListener('click', function () {
      if (window.history.length > 1) window.history.back();
      else window.location.href = '/';
    });
  }
})();
