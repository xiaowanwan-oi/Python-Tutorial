/* ES5 bootstrap: keep the browser notice readable even in Internet Explorer. */
(function (root) {
  'use strict';
  var serial = 0;
  function eventId() {
    serial += 1;
    var crypto = root.crypto || root.msCrypto;
    var bytes = new Uint8Array(16);
    if (crypto && typeof crypto.getRandomValues === 'function') {
      crypto.getRandomValues(bytes);
    } else {
      for (var i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
    }
    var hex = '';
    for (var j = 0; j < bytes.length; j += 1) hex += ('0' + bytes[j].toString(16)).slice(-2);
    // This identifies a leave event for deduplication; it is not an auth token.
    return Date.now().toString(36) + '-' + serial.toString(36) + '-' + hex;
  }
  root.ExamCompatibility = { eventId: eventId };
  var chrome = /(?:Chrome|Chromium)\/(\d+)/.exec(root.navigator.userAgent);
  var firefox = /Firefox\/(\d+)/.exec(root.navigator.userAgent);
  var supported = !!(root.fetch && root.Promise && Object.fromEntries &&
    ((chrome && Number(chrome[1]) >= 92) || (firefox && Number(firefox[1]) >= 90)));
  if (!supported) {
    var notice = root.document.createElement('div');
    notice.id = 'browser-compatibility-notice';
    notice.className = 'browser-compatibility-notice';
    notice.setAttribute('role', 'alert');
    notice.appendChild(root.document.createTextNode('当前浏览器版本过旧或尚未验证，请更换浏览器后再考试。Windows 7 建议使用 Chrome 109；Windows 10/11 使用新版 Chrome 或 Edge。不要使用 Internet Explorer 或浏览器的 IE 兼容模式。'));
    root.document.body.insertBefore(notice, root.document.body.firstChild);
  }
}(window));
