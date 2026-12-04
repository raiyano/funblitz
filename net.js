/*
 * Trapdoor Blitz: Castle Edition. Network layer.
 *
 * One small interface with two backends:
 *   FirebaseNet  – Firebase Realtime Database (real online play)
 *   LocalNet     – localStorage + BroadcastChannel, so two tabs of the same
 *                  browser can play each other with no Firebase project.
 *
 * Interface (paths are strings like "rooms/ABCD/players"):
 *   init() -> Promise
 *   serverNow() -> ms, corrected for clock skew
 *   get(path) -> Promise<value|null>
 *   set(path, value) -> Promise
 *   update(path, {relative/path: value}) -> Promise
 *   remove(path) -> Promise
 *   on(path, cb(value)) -> unsubscribe()
 *   transaction(path, fn(current) -> next|undefined) -> Promise<{committed, value}>
 *   onDisconnectSet(path, value)  /  cancelOnDisconnect(path)
 *   onConnectionChange(cb(bool))
 */
(function (root) {
  'use strict';
 
  // ---------------------------------------------------------------- Firebase
  function FirebaseNet(config) {
    this.config = config;
    this.mode = 'firebase';
    this.offset = 0;
    this.db = null;
  }
 
  FirebaseNet.prototype.init = function () {
    var self = this;
    if (typeof firebase === 'undefined' || !firebase.database) {
      return Promise.reject(new Error('The Firebase library didn\u2019t load. In Brave, turn Shields off for this site (lion icon), then reload.'));
    }
    try {
      if (!firebase.apps.length) firebase.initializeApp(this.config);
      this.db = firebase.database();
      this.db.ref('.info/serverTimeOffset').on('value', function (s) {
        self.offset = s.val() || 0;
      });
    } catch (e) {
      return Promise.reject(new Error('Firebase setup failed: ' + (e && e.message ? e.message : e)));
    }
    return Promise.resolve();
  };
 
  FirebaseNet.prototype.serverNow = function () { return Date.now() + this.offset; };
  FirebaseNet.prototype.ref = function (p) { return this.db.ref(p); };
  FirebaseNet.prototype.get = function (p) {
    return this.ref(p).once('value').then(function (s) { return s.val(); });
  };
  FirebaseNet.prototype.set = function (p, v) { return this.ref(p).set(v); };
  FirebaseNet.prototype.update = function (p, v) { return this.ref(p).update(v); };
  FirebaseNet.prototype.remove = function (p) { return this.ref(p).remove(); };
  FirebaseNet.prototype.on = function (p, cb, onErr) {
    var r = this.ref(p);
    var h = r.on('value', function (s) { cb(s.val()); }, onErr || undefined);
    return function () { r.off('value', h); };
  };
  FirebaseNet.prototype.transaction = function (p, fn) {
    return this.ref(p).transaction(fn).then(function (res) {
      return { committed: res.committed, value: res.snapshot ? res.snapshot.val() : null };
    });
  };
  FirebaseNet.prototype.onDisconnectSet = function (p, v) { this.ref(p).onDisconnect().set(v); };
  FirebaseNet.prototype.cancelOnDisconnect = function (p) { this.ref(p).onDisconnect().cancel(); };
  /** Nudge the connection back up (after the phone wakes from sleep). */
  FirebaseNet.prototype.reconnect = function () { try { this.db.goOffline(); this.db.goOnline(); } catch (e) {} };
  FirebaseNet.prototype.onConnectionChange = function (cb) {
    this.ref('.info/connected').on('value', function (s) { cb(!!s.val()); });
  };
 
  // ------------------------------------------------------------------ Local
  var LS_KEY = 'trapdoor-local-db';
 
  function splitPath(p) { return String(p).split('/').filter(Boolean); }
  function clone(v) { return v === undefined ? null : JSON.parse(JSON.stringify(v)); }
 
  function readAt(tree, parts) {
    var node = tree;
    for (var i = 0; i < parts.length; i++) {
      if (node === null || typeof node !== 'object') return null;
      node = node[parts[i]];
      if (node === undefined) return null;
    }
    return node === undefined ? null : node;
  }
 
  // Mimic Firebase: arrays become objects only when sparse; nulls delete keys,
  // and empty objects vanish.
  function prune(node) {
    if (node === null || typeof node !== 'object') return node;
    var keys = Object.keys(node);
    for (var i = 0; i < keys.length; i++) {
      var v = prune(node[keys[i]]);
      if (v === null || v === undefined) delete node[keys[i]];
      else node[keys[i]] = v;
    }
    return Object.keys(node).length ? node : null;
  }
 
  function writeAt(tree, parts, value) {
    if (!parts.length) return clone(value);
    tree = tree && typeof tree === 'object' ? tree : {};
    var node = tree;
    for (var i = 0; i < parts.length - 1; i++) {
      if (node[parts[i]] === null || typeof node[parts[i]] !== 'object') node[parts[i]] = {};
      node = node[parts[i]];
    }
    node[parts[parts.length - 1]] = clone(value);
    return tree;
  }
 
  function LocalNet() {
    this.mode = 'local';
    this.listeners = [];
    this.disconnectWrites = {};
    this.channel = null;
  }
 
  LocalNet.prototype.init = function () {
    var self = this;
    if ('BroadcastChannel' in root) {
      this.channel = new BroadcastChannel('trapdoor-local');
      this.channel.onmessage = function () { self._notify(); };
    }
    root.addEventListener('storage', function (e) { if (e.key === LS_KEY) self._notify(); });
    root.addEventListener('pagehide', function () { self._runDisconnect(); });
    root.addEventListener('beforeunload', function () { self._runDisconnect(); });
    return Promise.resolve();
  };
 
  LocalNet.prototype._load = function () {
    try { return JSON.parse(localStorage.getItem(LS_KEY)) || {}; } catch (e) { return {}; }
  };
  LocalNet.prototype._save = function (tree) {
    localStorage.setItem(LS_KEY, JSON.stringify(prune(tree) || {}));
    if (this.channel) this.channel.postMessage('changed');
    this._notify();
  };
  LocalNet.prototype._notify = function () {
    var tree = this._load();
    this.listeners.slice().forEach(function (l) {
      var v = readAt(tree, l.parts);
      var json = JSON.stringify(v);
      if (json !== l.last) { l.last = json; l.cb(clone(v)); }
    });
  };
  LocalNet.prototype._runDisconnect = function () {
    var self = this;
    var tree = this._load();
    Object.keys(this.disconnectWrites).forEach(function (p) {
      tree = writeAt(tree, splitPath(p), self.disconnectWrites[p]);
    });
    this.disconnectWrites = {};
    this._save(tree);
  };
 
  LocalNet.prototype.serverNow = function () { return Date.now(); };
  LocalNet.prototype.get = function (p) {
    return Promise.resolve(clone(readAt(this._load(), splitPath(p))));
  };
  LocalNet.prototype.set = function (p, v) {
    this._save(writeAt(this._load(), splitPath(p), v));
    return Promise.resolve();
  };
  LocalNet.prototype.update = function (p, obj) {
    var tree = this._load();
    var base = splitPath(p);
    Object.keys(obj).forEach(function (k) {
      tree = writeAt(tree, base.concat(splitPath(k)), obj[k]);
    });
    this._save(tree);
    return Promise.resolve();
  };
  LocalNet.prototype.remove = function (p) { return this.set(p, null); };
  LocalNet.prototype.on = function (p, cb) {
    var self = this;
    var l = { parts: splitPath(p), cb: cb, last: undefined };
    this.listeners.push(l);
    setTimeout(function () { self._notify(); }, 0);
    return function () {
      var i = self.listeners.indexOf(l);
      if (i >= 0) self.listeners.splice(i, 1);
    };
  };
  LocalNet.prototype.transaction = function (p, fn) {
    // localStorage writes are synchronous within a tab, which is atomic enough
    // for a two-tab test harness.
    var tree = this._load();
    var parts = splitPath(p);
    var next = fn(clone(readAt(tree, parts)));
    if (next === undefined) {
      return Promise.resolve({ committed: false, value: clone(readAt(tree, parts)) });
    }
    this._save(writeAt(tree, parts, next));
    return Promise.resolve({ committed: true, value: clone(next) });
  };
  LocalNet.prototype.onDisconnectSet = function (p, v) { this.disconnectWrites[p] = v; };
  LocalNet.prototype.cancelOnDisconnect = function (p) { delete this.disconnectWrites[p]; };
  LocalNet.prototype.onConnectionChange = function (cb) { setTimeout(function () { cb(true); }, 0); };
  LocalNet.prototype.reconnect = function () {};
 
  root.TrapdoorNet = {
    VERSION: '8.16.0',
    FirebaseNet: FirebaseNet,
    LocalNet: LocalNet
  };
})(typeof self !== 'undefined' ? self : this);
 