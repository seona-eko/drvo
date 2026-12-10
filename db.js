/** Kleiner IndexedDB-Speicher (nur „kv“): Listen und Einstellungen bleiben auf dem Handy. */
var DB = (function () {
  var p = null;
  function open() {
    if (p) return p;
    p = new Promise(function (ok, err) {
      var req = indexedDB.open('seona-drvo', 1);
      req.onupgradeneeded = function () { req.result.createObjectStore('kv'); };
      req.onsuccess = function () { ok(req.result); };
      req.onerror = function () { err(req.error); };
    });
    return p;
  }
  function tx(mode, fn) {
    return open().then(function (db) {
      return new Promise(function (ok, err) {
        var t = db.transaction('kv', mode), res, r = fn(t.objectStore('kv'));
        if (r) r.onsuccess = function () { res = r.result; };
        t.oncomplete = function () { ok(res); };
        t.onerror = t.onabort = function () { err(t.error); };
      });
    });
  }
  return {
    get: function (k) { return tx('readonly', function (s) { return s.get(k); }); },
    set: function (k, v) { return tx('readwrite', function (s) { return s.put(v, k); }); }
  };
})();
