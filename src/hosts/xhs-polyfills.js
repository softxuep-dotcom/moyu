(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : this;
  if (typeof root.globalThis === 'undefined') {
    try { Object.defineProperty(root, 'globalThis', { value: root, writable: true, configurable: true }); }
    catch (e) { try { root.globalThis = root; } catch (ignored) { /* 只读环境 */ } }
  }
  function define(target, name, value) {
    if (target && !target[name]) {
      // 容器可能冻结内置对象：补丁装不上就跳过，绝不让启动脚本抛错。
      try { Object.defineProperty(target, name, { value: value, writable: true, configurable: true }); }
      catch (e) { try { target[name] = value; } catch (ignored) { /* 只读环境 */ } }
    }
  }
  define(Object, 'fromEntries', function (entries) {
    var result = {};
    Array.from(entries, function (pair) { result[pair[0]] = pair[1]; });
    return result;
  });
  define(Object, 'hasOwn', function (object, key) { return Object.prototype.hasOwnProperty.call(object, key); });
  define(Array.prototype, 'flat', function flat(depth) {
    var level = depth === undefined ? 1 : Number(depth) || 0;
    var out = [];
    (function walk(list, d) {
      for (var i = 0; i < list.length; i++) {
        if (!(i in list)) continue;
        if (Array.isArray(list[i]) && d > 0) walk(list[i], d - 1); else out.push(list[i]);
      }
    })(this, level);
    return out;
  });
  define(Array.prototype, 'flatMap', function (fn, thisArg) { return Array.prototype.map.call(this, fn, thisArg).flat(1); });
  define(Array.prototype, 'at', function (index) {
    var n = Math.trunc(index) || 0;
    if (n < 0) n += this.length;
    return n < 0 || n >= this.length ? undefined : this[n];
  });
  define(String.prototype, 'trimStart', String.prototype.trimLeft || function () { return this.replace(/^\s+/, ''); });
  define(String.prototype, 'trimEnd', String.prototype.trimRight || function () { return this.replace(/\s+$/, ''); });
  define(String.prototype, 'replaceAll', function (search, replacement) {
    if (search instanceof RegExp) return this.replace(search, replacement);
    return this.split(String(search)).join(String(replacement));
  });
  if (typeof Promise !== 'undefined') {
    define(Promise.prototype, 'finally', function (fn) {
      var C = this.constructor || Promise;
      return this.then(
        function (value) { return C.resolve(fn()).then(function () { return value; }); },
        function (reason) { return C.resolve(fn()).then(function () { throw reason; }); });
    });
    define(Promise, 'allSettled', function (list) {
      return Promise.all(Array.from(list, function (item) {
        return Promise.resolve(item).then(
          function (value) { return { status: 'fulfilled', value: value }; },
          function (reason) { return { status: 'rejected', reason: reason }; });
      }));
    });
  }
  define(root, 'queueMicrotask', function (fn) { Promise.resolve().then(fn); });

})();
