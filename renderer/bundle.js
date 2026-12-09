(() => {
  // renderer/lib/index.mjs
  var Queue = class {
    _queue;
    _onEmptyCallback;
    _active;
    constructor(onEmptyCallback) {
      this._queue = [];
      this._onEmptyCallback = onEmptyCallback;
    }
    queue(func) {
      this._queue.push(func);
      if (this._queue.length === 1 && !this._active) this._progressQueue();
    }
    _progressQueue() {
      if (!this._queue.length) {
        this._onEmptyCallback();
        return;
      }
      let f = this._queue.shift();
      this._active = true;
      f(this.next.bind(this));
    }
    clear() {
      this._queue = [];
    }
    next() {
      this._active = false;
      this._progressQueue();
    }
    dispose() {
      this._queue = [];
      this._active = false;
      this._onEmptyCallback = () => {
      };
    }
  };
  var Animator = class Animator2 {
    _el;
    _data;
    _mapUrl;
    _currentFrameIndex;
    _currentFrame;
    _exiting;
    _currentAnimation;
    _endCallback;
    _started;
    _sounds;
    currentAnimationName;
    _overlays;
    _loop;
    static States;
    constructor(el, mapUrl, data, sounds) {
      this._el = el;
      this._data = data;
      this._mapUrl = mapUrl;
      this._currentFrameIndex = 0;
      this._currentFrame = void 0;
      this._exiting = false;
      this._currentAnimation = void 0;
      this._endCallback = void 0;
      this._started = false;
      this._sounds = {};
      this.currentAnimationName = void 0;
      this.preloadSounds(sounds);
      this._overlays = [this._el];
      let curr = this._el;
      this._setupElement(this._el);
      for (let i = 1; i < this._data.overlayCount; i++) {
        let inner = this._setupElement(document.createElement("div"));
        curr.appendChild(inner);
        this._overlays.push(inner);
        curr = inner;
      }
    }
    _setupElement(el) {
      let frameSize2 = this._data.framesize;
      el.style.display = "none";
      el.style.width = frameSize2[0] + "px";
      el.style.height = frameSize2[1] + "px";
      el.style.background = "url('" + this._mapUrl + "') no-repeat";
      return el;
    }
    animations() {
      let r = [];
      let d = this._data.animations;
      for (let n in d) r.push(n);
      return r;
    }
    preloadSounds(sounds) {
      for (let i = 0; i < this._data.sounds.length; i++) {
        let snd = this._data.sounds[i];
        let uri = sounds[snd];
        if (!uri) continue;
        this._sounds[snd] = new Audio(uri);
      }
    }
    hasAnimation(name) {
      return !!this._data.animations[name];
    }
    exitAnimation() {
      this._exiting = true;
    }
    showAnimation(animationName, stateChangeCallback) {
      this._exiting = false;
      if (!this.hasAnimation(animationName)) return false;
      this._currentAnimation = this._data.animations[animationName];
      this.currentAnimationName = animationName;
      if (!this._started) {
        this._step();
        this._started = true;
      }
      this._currentFrameIndex = 0;
      this._currentFrame = void 0;
      this._endCallback = stateChangeCallback;
      return true;
    }
    _draw() {
      let images = [];
      if (this._currentFrame) images = this._currentFrame.images || [];
      for (let i = 0; i < this._overlays.length; i++) if (i < images.length) {
        let xy = images[i];
        let bg = -xy[0] + "px " + -xy[1] + "px";
        this._overlays[i].style.backgroundPosition = bg;
        this._overlays[i].style.display = "block";
      } else this._overlays[i].style.display = "none";
    }
    _getNextAnimationFrame() {
      if (!this._currentAnimation) return void 0;
      if (!this._currentFrame) return 0;
      let currentFrame = this._currentFrame;
      let branching = this._currentFrame.branching;
      if (this._exiting && currentFrame.exitBranch !== void 0) return currentFrame.exitBranch;
      else if (branching) {
        let rnd = Math.random() * 100;
        for (let i = 0; i < branching.branches.length; i++) {
          let branch = branching.branches[i];
          if (rnd <= branch.weight) return branch.frameIndex;
          rnd -= branch.weight;
        }
      }
      return this._currentFrameIndex + 1;
    }
    _playSound() {
      let s = this._currentFrame.sound;
      if (!s) return;
      let audio = this._sounds[s];
      if (audio) audio.play().catch(() => {
      });
    }
    _atLastFrame() {
      return this._currentFrameIndex >= this._currentAnimation.frames.length - 1;
    }
    _step() {
      if (!this._currentAnimation) return;
      let newFrameIndex = Math.min(this._getNextAnimationFrame(), this._currentAnimation.frames.length - 1);
      let frameChanged = !this._currentFrame || this._currentFrameIndex !== newFrameIndex;
      this._currentFrameIndex = newFrameIndex;
      if (!(this._atLastFrame() && this._currentAnimation.useExitBranching)) this._currentFrame = this._currentAnimation.frames[this._currentFrameIndex];
      this._draw();
      this._playSound();
      this._loop = window.setTimeout(this._step.bind(this), this._currentFrame.duration);
      if (this._endCallback && frameChanged && this._atLastFrame()) if (this._currentAnimation.useExitBranching && !this._exiting) this._endCallback(this.currentAnimationName, Animator2.States.WAITING);
      else this._endCallback(this.currentAnimationName, Animator2.States.EXITED);
    }
    pause() {
      window.clearTimeout(this._loop);
    }
    resume() {
      this._step();
    }
    dispose() {
      window.clearTimeout(this._loop);
      this._currentAnimation = void 0;
      this._currentFrame = void 0;
      this._endCallback = void 0;
      this._started = false;
      for (const key in this._sounds) {
        this._sounds[key].pause();
        this._sounds[key].src = "";
      }
      this._sounds = {};
    }
  };
  Animator.States = {
    WAITING: 1,
    EXITED: 0
  };
  var Balloon = class {
    _targetEl;
    _balloon;
    _content;
    _tip;
    _hidden;
    _active;
    _hold;
    _hiding;
    WORD_SPEAK_TIME;
    CLOSE_BALLOON_DELAY;
    _BALLOON_MARGIN;
    _complete;
    _addWord;
    _loop;
    constructor(targetEl) {
      this._targetEl = targetEl;
      this._hidden = true;
      this._setup();
      this.WORD_SPEAK_TIME = 35;
      this.CLOSE_BALLOON_DELAY = 14e3;
      this._BALLOON_MARGIN = 15;
    }
    _setup() {
      this._balloon = document.createElement("div");
      Object.assign(this._balloon.style, {
        position: "fixed",
        zIndex: "10001",
        cursor: "pointer",
        pointerEvents: "auto",
        background: "#ffc",
        color: "black",
        padding: "14px 16px",
        border: "1px solid black",
        borderRadius: "8px",
        display: "none"
      });
      this._tip = document.createElement("div");
      Object.assign(this._tip.style, {
        width: "10px",
        height: "16px",
        background: "url(data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABQAAAAgCAMAAAAlvKiEAAAAGXRFWHRTb2Z0d2FyZQBBZG9iZSBJbWFnZVJlYWR5ccllPAAAAAlQTFRF///MAAAA////52QwgAAAAAN0Uk5T//8A18oNQQAAAGxJREFUeNqs0kEOwCAIRFHn3//QTUU6xMyyxii+jQosrTPkyPEM6IN3FtzIRk1U4dFeKWQiH6pRRowMVKEmvronEynkwj0uZJgR22+YLopPSo9P34wJSamLSU7lSIWLJU7NkNomNlhqxUeAAQC+TQLZyEuJBwAAAABJRU5ErkJggg==) no-repeat",
        position: "absolute"
      });
      this._content = document.createElement("div");
      Object.assign(this._content.style, {
        maxWidth: "380px",
        minWidth: "220px",
        fontFamily: '"Microsoft Sans", sans-serif',
        fontSize: "16px",
        lineHeight: "1.35",
        whiteSpace: "pre-wrap"
      });
      this._balloon.appendChild(this._tip);
      this._balloon.appendChild(this._content);
      this._balloon.addEventListener("mousedown", (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        this.hide(true);
        window.dispatchEvent(new Event("clippy-balloon-click"));
      });
      document.body.appendChild(this._balloon);
    }
    reposition() {
      let sides = [
        "top-left",
        "top-right",
        "bottom-left",
        "bottom-right"
      ];
      for (let i = 0; i < sides.length; i++) {
        let s = sides[i];
        this._position(s);
        if (!this._isOut()) break;
      }
    }
    _position(side) {
      let o = this._targetEl.getBoundingClientRect();
      let h = this._targetEl.offsetHeight;
      let w = this._targetEl.offsetWidth;
      let bH = this._balloon.offsetHeight;
      let bW = this._balloon.offsetWidth;
      let left, top;
      switch (side) {
        case "top-left":
          left = o.left + w - bW;
          top = o.top - bH - this._BALLOON_MARGIN;
          break;
        case "top-right":
          left = o.left;
          top = o.top - bH - this._BALLOON_MARGIN;
          break;
        case "bottom-right":
          left = o.left;
          top = o.top + h + this._BALLOON_MARGIN;
          break;
        case "bottom-left":
          left = o.left + w - bW;
          top = o.top + h + this._BALLOON_MARGIN;
          break;
      }
      this._balloon.style.top = top + "px";
      this._balloon.style.left = left + "px";
      this._positionTip(side);
    }
    _positionTip(side) {
      const s = this._tip.style;
      s.top = "";
      s.left = "";
      s.marginTop = "";
      s.marginLeft = "";
      s.backgroundPosition = "";
      switch (side) {
        case "top-left":
          s.top = "100%";
          s.marginTop = "0px";
          s.left = "100%";
          s.marginLeft = "-50px";
          break;
        case "top-right":
          s.top = "100%";
          s.marginTop = "0px";
          s.left = "0";
          s.marginLeft = "50px";
          s.backgroundPosition = "-10px 0";
          break;
        case "bottom-right":
          s.top = "0";
          s.marginTop = "-16px";
          s.left = "0";
          s.marginLeft = "50px";
          s.backgroundPosition = "-10px -16px";
          break;
        case "bottom-left":
          s.top = "0";
          s.marginTop = "-16px";
          s.left = "100%";
          s.marginLeft = "-50px";
          s.backgroundPosition = "0px -16px";
          break;
      }
    }
    _isOut() {
      let o = this._balloon.getBoundingClientRect();
      let bH = this._balloon.offsetHeight;
      let bW = this._balloon.offsetWidth;
      let wW = window.innerWidth;
      let wH = window.innerHeight;
      let top = o.top;
      let left = o.left;
      let m = 5;
      if (top - m < 0 || left - m < 0) return true;
      return top + bH + m > wH || left + bW + m > wW;
    }
    speak(complete, text, hold) {
      this._hidden = false;
      this.show();
      let c = this._content;
      c.style.height = "auto";
      c.style.width = "auto";
      c.textContent = text;
      c.style.height = c.offsetHeight + "px";
      c.style.width = c.offsetWidth + "px";
      c.textContent = "";
      this.reposition();
      this._complete = complete;
      this._sayWords(text, hold, complete);
    }
    show() {
      if (this._hidden) return;
      this._balloon.style.display = "block";
    }
    hide(fast) {
      if (this._hiding) {
        window.clearTimeout(this._hiding);
        this._hiding = null;
      }
      if (!fast) {
        this._hiding = window.setTimeout(this._finishHideBalloon.bind(this), this.CLOSE_BALLOON_DELAY);
        return;
      }
      window.clearTimeout(this._loop);
      this._loop = null;
      const release = this._active || this._hold;
      this._active = false;
      this._hold = false;
      this._addWord = void 0;
      this._balloon.style.display = "none";
      this._hidden = true;
      if (release && this._complete) {
        const done = this._complete;
        this._complete = void 0;
        done();
      }
    }
    _finishHideBalloon() {
      if (this._active) return;
      this._balloon.style.display = "none";
      this._hidden = true;
      this._hiding = null;
    }
    _sayWords(text, hold, complete) {
      this._active = true;
      this._hold = hold;
      const tokens = [];
      for (const line of String(text).split("\n")) {
        if (tokens.length) tokens.push("\n");
        for (const word of line.split(/[^\S-]/)) if (word) tokens.push(word);
      }
      let time = this.WORD_SPEAK_TIME;
      let el = this._content;
      let idx = 1;
      const spoken = (count) => {
        let out = "";
        for (let i = 0; i < count && i < tokens.length; i++) {
          const token = tokens[i];
          if (token === "\n") out += "\n";
          else out += (out && !out.endsWith("\n") ? " " : "") + token;
        }
        return out;
      };
      this._addWord = () => {
        if (!this._active) return;
        if (idx > tokens.length) {
          delete this._addWord;
          this._active = false;
          if (!this._hold) {
            this._complete = void 0;
            complete();
          }
        } else {
          el.textContent = spoken(idx);
          idx++;
          this._loop = window.setTimeout(this._addWord, time);
        }
      };
      this._addWord();
    }
    close() {
      if (this._active) this._hold = false;
      else if (this._hold) this._complete();
    }
    pause() {
      window.clearTimeout(this._loop);
      if (this._hiding) {
        window.clearTimeout(this._hiding);
        this._hiding = null;
      }
    }
    resume() {
      if (this._addWord) this._addWord();
    }
    dispose() {
      window.clearTimeout(this._loop);
      if (this._hiding) {
        window.clearTimeout(this._hiding);
        this._hiding = null;
      }
      this._active = false;
      this._addWord = void 0;
      this._balloon.remove();
    }
  };
  var Agent = class {
    _queue;
    _el;
    _animator;
    _balloon;
    _hidden;
    _idlePromise;
    _idleResolve;
    _offset;
    _targetX;
    _targetY;
    _moveHandle;
    _upHandle;
    _dragUpdateLoop;
    _dragging;
    _resizeHandle;
    _mouseDownHandle;
    _dblClickHandle;
    constructor(mapUrl, data, sounds) {
      this._queue = new Queue(this._onQueueEmpty.bind(this));
      this._el = document.createElement("div");
      Object.assign(this._el.style, {
        position: "fixed",
        zIndex: "10001",
        cursor: "pointer",
        pointerEvents: "auto",
        display: "none"
      });
      document.body.appendChild(this._el);
      this._animator = new Animator(this._el, mapUrl, data, sounds);
      this._balloon = new Balloon(this._el);
      this._setupEvents();
    }
    gestureAt(x, y) {
      let d = this._getDirection(x, y);
      let gAnim = "Gesture" + d;
      let lookAnim = "Look" + d;
      let animation = this.hasAnimation(gAnim) ? gAnim : lookAnim;
      return this.play(animation);
    }
    hide(fast, callback) {
      this._hidden = true;
      let el = this._el;
      this.stop();
      if (fast) {
        this._el.style.display = "none";
        this.stop();
        this.pause();
        if (callback) callback();
        return;
      }
      return this._playInternal("Hide", function() {
        el.style.display = "none";
        this.pause();
        if (callback) callback();
      });
    }
    moveTo(x, y, duration) {
      let anim = "Move" + this._getDirection(x, y);
      if (duration === void 0) duration = 1e3;
      this._addToQueue(function(complete) {
        let clamped = this._clampXY(x, y);
        let cx = clamped.x;
        let cy = clamped.y;
        if (duration === 0) {
          this._el.style.top = cy + "px";
          this._el.style.left = cx + "px";
          this.reposition();
          complete();
          return;
        }
        if (!this.hasAnimation(anim)) {
          this._animate(this._el, {
            top: cy,
            left: cx
          }, duration, complete);
          return;
        }
        let callback = (name, state) => {
          if (state === Animator.States.EXITED) complete();
          if (state === Animator.States.WAITING) this._animate(this._el, {
            top: cy,
            left: cx
          }, duration, () => {
            this._animator.exitAnimation();
          });
        };
        this._playInternal(anim, callback);
      }, this);
    }
    _animate(element, props, duration, callback) {
      const start = performance.now();
      const startProps = {};
      for (let prop in props) startProps[prop] = parseFloat(getComputedStyle(element)[prop]) || 0;
      const swing = (p) => 0.5 - Math.cos(p * Math.PI) / 2;
      const animate = (currentTime) => {
        const elapsed = currentTime - start;
        const progress = Math.min(elapsed / duration, 1);
        const eased = swing(progress);
        for (let prop in props) {
          const startValue = startProps[prop];
          const currentValue = startValue + (props[prop] - startValue) * eased;
          element.style[prop] = currentValue + "px";
        }
        if (progress < 1) requestAnimationFrame(animate);
        else if (callback) callback();
      };
      requestAnimationFrame(animate);
    }
    _playInternal(animation, callback) {
      if (this._isIdleAnimation() && this._idlePromise) {
        this._idlePromise.then(() => {
          this._playInternal(animation, callback);
        });
        return;
      }
      this._animator.showAnimation(animation, callback);
    }
    play(animation, timeout, cb) {
      if (!this.hasAnimation(animation)) return false;
      if (timeout === void 0) timeout = 5e3;
      this._addToQueue(function(complete) {
        let completed = false;
        let callback = function(name, state) {
          if (state === Animator.States.EXITED) {
            completed = true;
            if (cb) cb();
            complete();
          }
        };
        if (timeout) window.setTimeout(() => {
          if (completed) return;
          this._animator.exitAnimation();
        }, timeout);
        this._playInternal(animation, callback);
      }, this);
      return true;
    }
    show(fast) {
      this._hidden = false;
      if (fast) {
        this._el.style.display = "block";
        this.resume();
        this._onQueueEmpty();
        return;
      }
      const style = getComputedStyle(this._el);
      if (style.top === "auto" || style.left === "auto") {
        let left = window.innerWidth * 0.8;
        let top = window.innerHeight * 0.8;
        let clamped = this._clampXY(left, top);
        this._el.style.top = clamped.y + "px";
        this._el.style.left = clamped.x + "px";
      }
      this.resume();
      return this.play("Show");
    }
    speak(text, hold) {
      this._addToQueue(function(complete) {
        this._balloon.speak(complete, text, hold);
      }, this);
    }
    closeBalloon() {
      this._balloon.hide(true);
    }
    delay(time) {
      time = time || 250;
      this._addToQueue(function(complete) {
        this._onQueueEmpty();
        window.setTimeout(complete, time);
      });
    }
    stopCurrent() {
      this._animator.exitAnimation();
      this._balloon.close();
    }
    stop() {
      this._queue.clear();
      this._animator.exitAnimation();
      this._balloon.hide(true);
    }
    hasAnimation(name) {
      return this._animator.hasAnimation(name);
    }
    animations() {
      return this._animator.animations();
    }
    animate() {
      let animations = this.animations();
      let anim = animations[Math.floor(Math.random() * animations.length)];
      if (anim.indexOf("Idle") === 0) return this.animate();
      return this.play(anim);
    }
    _getDirection(x, y) {
      let rect = this._el.getBoundingClientRect();
      let h = this._el.offsetHeight;
      let w = this._el.offsetWidth;
      let centerX = rect.left + w / 2;
      let a = rect.top + h / 2 - y;
      let b = centerX - x;
      let r = Math.round(180 * Math.atan2(a, b) / Math.PI);
      if (-45 <= r && r < 45) return "Right";
      if (45 <= r && r < 135) return "Up";
      if (135 <= r && r <= 180 || -180 <= r && r < -135) return "Left";
      if (-135 <= r && r < -45) return "Down";
      return "Top";
    }
    _onQueueEmpty() {
      if (this._hidden || this._isIdleAnimation() || window.__clippyNoIdle) return;
      let idleAnim = this._getIdleAnimation();
      this._idlePromise = new Promise((resolve) => {
        this._idleResolve = resolve;
      });
      this._animator.showAnimation(idleAnim, this._onIdleComplete.bind(this));
    }
    _onIdleComplete(name, state) {
      if (state === Animator.States.EXITED) {
        if (this._idleResolve) this._idleResolve();
        this._idlePromise = null;
        this._idleResolve = null;
      }
    }
    _isIdleAnimation() {
      let c = this._animator.currentAnimationName;
      return c && c.indexOf("Idle") === 0;
    }
    _getIdleAnimation() {
      return "IdleSnooze";
    }
    _setupEvents() {
    }
    _onDoubleClick() {
      if (!this.play("ClickedOn")) this.animate();
    }
    reposition() {
      this._balloon.reposition();
    }
    _onMouseDown(e) {
      e.preventDefault();
      this._startDrag(e);
    }
    _startDrag(e) {
      this.pause();
      this._balloon.hide(true);
      this._offset = this._calculateClickOffset(e);
      this._moveHandle = this._dragMove.bind(this);
      this._upHandle = this._finishDrag.bind(this);
      window.addEventListener("mousemove", this._moveHandle);
      window.addEventListener("mouseup", this._upHandle);
      this._dragUpdateLoop = window.setTimeout(this._updateLocation.bind(this), 10);
    }
    _calculateClickOffset(e) {
      let mouseX = e.pageX;
      let mouseY = e.pageY;
      let o = this._el.getBoundingClientRect();
      return {
        top: mouseY - (o.top + window.pageYOffset),
        left: mouseX - (o.left + window.pageXOffset)
      };
    }
    _updateLocation() {
      this._el.style.top = this._targetY + "px";
      this._el.style.left = this._targetX + "px";
      this._dragUpdateLoop = window.setTimeout(this._updateLocation.bind(this), 10);
    }
    _dragMove(e) {
      e.preventDefault();
      let x = e.clientX - this._offset.left;
      let y = e.clientY - this._offset.top;
      this._targetX = x;
      this._targetY = y;
      this._clampTarget();
    }
    _finishDrag() {
      window.clearTimeout(this._dragUpdateLoop);
      window.removeEventListener("mousemove", this._moveHandle);
      window.removeEventListener("mouseup", this._upHandle);
      this._balloon.show();
      this.reposition();
      this.resume();
    }
    _clampTarget() {
      let m = 5;
      let bW = this._el.offsetWidth;
      let bH = this._el.offsetHeight;
      let wW = window.innerWidth;
      let wH = window.innerHeight;
      this._targetX = Math.max(m, Math.min(this._targetX, wW - bW - m));
      this._targetY = Math.max(m, Math.min(this._targetY, wH - bH - m));
    }
    _clampXY(x, y) {
      let m = 5;
      let bW = this._el.offsetWidth;
      let bH = this._el.offsetHeight;
      let wW = window.innerWidth;
      let wH = window.innerHeight;
      return {
        x: Math.max(m, Math.min(x, wW - bW - m)),
        y: Math.max(m, Math.min(y, wH - bH - m))
      };
    }
    _addToQueue(func, scope) {
      if (scope) func = func.bind(scope);
      this._queue.queue(func);
    }
    dispose() {
      this.stop();
      window.removeEventListener("resize", this._resizeHandle);
      window.clearTimeout(this._dragUpdateLoop);
      window.removeEventListener("mousemove", this._moveHandle);
      window.removeEventListener("mouseup", this._upHandle);
      this._animator.dispose();
      this._balloon.dispose();
      this._queue.dispose();
      this._el.remove();
    }
    pause() {
      this._animator.pause();
      this._balloon.pause();
    }
    resume() {
      this._animator.resume();
      this._balloon.resume();
    }
  };
  async function initAgent(loaders) {
    const [{ default: data }, { default: map }, sounds] = await Promise.all([
      loaders.agent(),
      loaders.map(),
      _loadSounds(loaders)
    ]);
    return new Agent(map, data, sounds);
  }
  async function _loadSounds(loaders) {
    const audio = document.createElement("audio");
    if (!(!!audio.canPlayType && audio.canPlayType("audio/mp3") !== "")) return {};
    return (await loaders.sound()).default;
  }

  // renderer/i18n.mjs
  var de = {
    annoyingTips: [
      "Es sieht so aus, als wuerden Sie programmieren. Moechten Sie Hilfe?",
      "Wussten Sie? Mit Strg+Z koennen Sie Fehler rueckgaengig machen!",
      "Tipp: Regelmaessig committen verhindert Datenverlust!",
      "Moechten Sie Ihren Code optimieren? Ich haette da ein paar Ideen...",
      "Haben Sie schon an Unit Tests gedacht?",
      "Soll ich fuer Sie einen Brief schreiben? ...Oh, falsches Programm.",
      "Wussten Sie, dass ich 37 Animationen kann? Doppelklicken Sie mich!",
      "Tipp: Trinken Sie genuegend Wasser beim Programmieren!",
      "Sie arbeiten schon eine Weile. Wie waere es mit einer Pause?",
      "Moechten Sie eine Tabelle in Ihren Code einfuegen? Nein? Okay...",
      "Fun Fact: Ich wurde 1997 geboren und 2007 gefeuert. Jetzt bin ich zurueck!",
      "Soll ich Ihren Code kommentieren? Ich liebe Kommentare!",
      "Tipp: Variablennamen sollten aussagekraeftig sein. 'x' zaehlt nicht!",
      "Ich habe bemerkt, dass Sie keinen Kaffee haben. Das ist ein Fehler.",
      "Wussten Sie? 90% aller Bugs entstehen zwischen Stuhl und Tastatur!",
      "Tipp: Wenn nichts mehr hilft - Computer neu starten!",
      "Ich koennte Ihnen ein Gedicht ueber Ihren Code schreiben!",
      "Haben Sie heute schon gepusht? Ich frage nur fuer einen Freund...",
      "Es sieht so aus, als haetten Sie Spass. Kann ich mitmachen?"
    ],
    dblclick: [
      "Au! Das hat wehgetan!",
      "Hoeren Sie auf mich zu klicken!",
      "Was? WAAS? Ich hab geschlafen!",
      "Sie schon wieder...",
      "Ich bin eine Bueroklammer, kein Spielzeug!",
      "Moechten Sie einen Brief schreiben? NEIN? Schade.",
      "Ich hatte gerade einen schoenen Traum von Word 97...",
      "Ey! Finger weg!",
      "Das kitzelt!",
      "Nochmal und ich rufe den Task Manager!",
      "Hilfe! Ich werde misshandelt!"
    ],
    tool: {
      Bash: ["Terminal-Zeit!", "Befehl kommt!", "Achtung, Terminal!"],
      Write: ["Neue Datei!", "Wird geschrieben!"],
      Edit: ["Kleine Korrektur...", "Code-Aenderung!"],
      Read: ["Mal nachschauen...", "Recherche!"],
      Agent: ["Verstaerkung kommt!", "Teamarbeit!"],
      WebSearch: ["Ab ins Internet!", "Web-Recherche!"],
      Grep: ["Code durchsuchen!", "Wo steckt das nur?"],
      Glob: ["Dateien finden...", "Mal schauen..."]
    },
    complete: ["Geschafft!", "Fertig!", "Tada! Erledigt!", "Das waere geschafft!", "Mission erfuellt!"],
    error: ["Oh oh! Was schiefgelaufen...", "Hoppla! Ein Problem!", "Hilfe bei diesem Fehler?", "Ups!"],
    question: ["Claude moechte Sie etwas fragen!", "Claude hat eine Frage!", "Schauen Sie mal in den Chat!"],
    busy: ["Claude ist heute fleissig!", "Brauchen Sie eine Pause?", "Schlag auf Schlag!"],
    greeting: "Hallo! Ich bin Clippy!\nKlick = VSCode oeffnen\nDoppelklick = Spruch",
    step: "Schritt",
    stepsIn: "Schritte in",
    min: "Min",
    errorRepeat: "Schon wieder dieser Fehler!",
    hadBefore: "Das hatten wir schon",
    timesBefore: "x vorher!",
    advice: {
      waiting: 'Wartet auf deine Antwort: "%s"',
      project: "Fertig in %s.",
      file: "Die meisten Aenderungen waren in %s.",
      steps: "%d Schritte in diesem Durchgang.",
      errors: "%d Befehle sind fehlgeschlagen.",
      topic: 'Letzte Aufgabe: "%s"'
    },
    ctx: {
      topicStill: 'Ihr redet immer noch ueber "%s"? Wird das heute noch was?',
      topicLetter: '"%s" - soll ich einen Brief darueber schreiben?',
      topicOverheard: 'Ich hab mitgehoert: "%s". Braucht ihr keine Pause?',
      topicWord: 'Immer noch "%s"? Frueher hat man sowas in Word gemacht!',
      lastWish: 'Euer letzter Wunsch war: "%s". Habt ihr nicht genug?',
      lastExcel: '"%s" - in Excel haette ich das in 5 Sekunden erledigt.',
      projectWhen: 'Projekt "%s"... wann ist das eigentlich fertig?',
      projectStill: 'Arbeitet ihr immer noch an "%s"? Das zieht sich!',
      projectImportant: '"%s" - klingt wichtig. Ist es das auch?',
      fileAgain: "Schon wieder %s? Die Datei hat Angst vor euch!",
      filePlease: '%s: "Bitte... nicht schon wieder..."',
      editsMany: "%d Aenderungen! Wisst ihr was ihr tut?",
      bashMany: "%d Terminal-Befehle! Seid ihr Hacker?",
      filesMany: "%d Dateien angefasst! Unentschlossen?",
      idle: "Hallo? Ist da noch jemand?",
      lastEdit: "Gerade noch %s bearbeitet. Hoffentlich nichts kaputt!",
      tasksMany: "%d Tasks heute! Fuer eure Verhaeltnisse beeindruckend.",
      tasksOne: "Erst 1 Task? Das wird ein langer Tag!"
    }
  };
  var en = {
    annoyingTips: [
      "It looks like you're programming. Would you like help?",
      "Did you know? Ctrl+Z can undo mistakes!",
      "Tip: Commit regularly to prevent data loss!",
      "Would you like me to optimize your code? I have ideas...",
      "Have you thought about unit tests?",
      "Should I write you a letter? ...Oh, wrong program.",
      "Did you know I can do 37 animations? Double-click me!",
      "Tip: Stay hydrated while coding!",
      "You've been working a while. How about a break?",
      "Would you like a table in your code? No? Okay...",
      "Fun fact: Born 1997, fired 2007. Now I'm back!",
      "Should I comment your code? I love comments!",
      "Tip: Variable names should be descriptive. 'x' doesn't count!",
      "I noticed you don't have coffee. That's a bug.",
      "90% of all bugs occur between chair and keyboard!",
      "Tip: When all else fails - restart the computer!",
      "I could write a poem about your code!",
      "Have you pushed today? Asking for a friend...",
      "Looks like you're having fun. Can I join?"
    ],
    dblclick: [
      "Ouch! That hurt!",
      "Stop clicking me!",
      "What? WHAT? I was sleeping!",
      "You again...",
      "I'm a paperclip, not a toy!",
      "Want to write a letter? NO? Too bad.",
      "I was dreaming about Word 97...",
      "Hey! Hands off!",
      "That tickles!",
      "One more and I'm calling Task Manager!",
      "Help! I'm being harassed!"
    ],
    tool: {
      Bash: ["Terminal time!", "Command incoming!", "Watch out, terminal!"],
      Write: ["New file!", "Writing away!"],
      Edit: ["Small tweak...", "Code change!"],
      Read: ["Let me check...", "Research!"],
      Agent: ["Backup incoming!", "Teamwork!"],
      WebSearch: ["Off to the internet!", "Web research!"],
      Grep: ["Searching code!", "Where is it hiding?"],
      Glob: ["Finding files...", "Let me look..."]
    },
    complete: ["Done! Not so hard, was it?", "Finished!", "Tada! All done!", "That's a wrap!", "Mission accomplished!"],
    error: ["Uh oh! Something went wrong...", "Oops! A problem!", "Help with this error?", "Oops!"],
    question: ["Claude wants to ask you something!", "Claude has a question!", "Check the chat!"],
    busy: ["Claude is busy today!", "Need a break?", "Things are moving fast!"],
    greeting: "Hi! I'm Clippy!\nClick = open VSCode\nDouble-click = quip",
    step: "Step",
    stepsIn: "steps in",
    min: "min",
    errorRepeat: "This error again!",
    hadBefore: "We've seen this",
    timesBefore: "x before!",
    advice: {
      waiting: 'Waiting on your answer: "%s"',
      project: "Finished in %s.",
      file: "Most of the edits were in %s.",
      steps: "%d steps in this turn.",
      errors: "%d commands failed.",
      topic: 'Last request: "%s"'
    },
    ctx: {
      topicStill: 'Still talking about "%s"? Are we finishing this?',
      topicLetter: '"%s" - sounds hard. Should I write a letter about it?',
      topicOverheard: `I overheard: "%s". Don't you need a break?`,
      topicWord: 'Still on "%s"? Back in my day we did this in Word!',
      lastWish: `Your last request: "%s". Haven't you had enough?`,
      lastExcel: `"%s" - could've done that in 5 seconds. In Excel.`,
      projectWhen: 'Project "%s"... when is this shipping?',
      projectStill: 'Still on "%s"? This is taking forever!',
      projectImportant: '"%s" - sounds important. Is it though?',
      fileAgain: "%s again? That file must be terrified!",
      filePlease: '%s: "Please... not again..."',
      editsMany: "%d edits! Do you know what you're doing?",
      bashMany: "%d terminal commands! Are you a hacker?",
      filesMany: "%d files touched! Indecisive today?",
      idle: "Hello? Anyone there? I'm bored!",
      lastEdit: "Just edited %s. Hopefully nothing broke!",
      tasksMany: "%d tasks today! Impressive. For you.",
      tasksOne: "Only 1 task? Long day ahead!"
    }
  };

  // renderer/app.js
  var CHARACTERS = [
    { id: "clippy", label: "Clippy" },
    { id: "bonzi", label: "Bonzi" },
    { id: "f1", label: "F1" },
    { id: "genie", label: "Genie" },
    { id: "genius", label: "Genius" },
    { id: "links", label: "Links" },
    { id: "merlin", label: "Merlin" },
    { id: "peedy", label: "Peedy" },
    { id: "rocky", label: "Rocky" },
    { id: "rover", label: "Rover" }
  ];
  var lastSource = "claude";
  var muted = localStorage.getItem("clippy-ai-muted") === "1";
  var currentCharacter = localStorage.getItem("clippy-ai-character") || "clippy";
  if (!CHARACTERS.some((character) => character.id === currentCharacter)) currentCharacter = "clippy";
  var switching = false;
  var windowDragBound = false;
  var dragging = false;
  var dragDistance = 0;
  var dragStartX = 0;
  var dragStartY = 0;
  var clickTimer = null;
  var wrappedAnimators = /* @__PURE__ */ new WeakSet();
  var importAgent = new Function("id", "return import('./lib/agents/' + id + '/index.mjs')");
  function loadCharacter(id) {
    return importAgent(id).then((mod) => initAgent(mod.default));
  }
  var t = en;
  window.clippy.onSetLanguage((lang) => {
    t = lang === "de" ? de : en;
    console.log("Language set:", lang);
  });
  var agent = null;
  var currentState = "idle";
  var idleTimeout = null;
  var lastBubbleTime = 0;
  var BUBBLE_THROTTLE_MS = 4500;
  var ANIM_HOLD_MS = 2800;
  var animName = "";
  var animStartedAt = 0;
  var pendingAnim = null;
  var pendingTimer = null;
  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }
  function trunc(s, n) {
    return !s ? "" : s.length > n ? s.slice(0, n) + "..." : s;
  }
  function fmt(s, v) {
    return s.replace("%s", v).replace("%d", v);
  }
  var errorMemory = [];
  function rememberError(msg) {
    if (!msg) return null;
    const key = msg.slice(0, 80);
    const ex = errorMemory.find((e) => e.key === key);
    if (ex) {
      ex.count++;
      ex.lastSeen = Date.now();
      return ex;
    }
    const entry = { key, message: msg, count: 1, lastSeen: Date.now() };
    errorMemory.push(entry);
    if (errorMemory.length > 50) errorMemory.shift();
    return null;
  }
  var taskToolCount = 0;
  var taskStartTime = 0;
  var taskActive = false;
  function startTask() {
    taskToolCount = 0;
    taskStartTime = Date.now();
    taskActive = true;
  }
  function tickTask() {
    if (!taskActive) startTask();
    taskToolCount++;
  }
  function endTask() {
    const duration = taskActive ? Math.round((Date.now() - taskStartTime) / 1e3) : 0;
    const count = taskToolCount;
    taskActive = false;
    taskToolCount = 0;
    return { count, duration };
  }
  var dailyStats = { date: (/* @__PURE__ */ new Date()).toDateString(), toolsUsed: 0, filesEdited: /* @__PURE__ */ new Set(), filesWritten: /* @__PURE__ */ new Set(), errors: 0, tasksCompleted: 0, bashCommands: 0, searches: 0 };
  function trackStat(event) {
    const today = (/* @__PURE__ */ new Date()).toDateString();
    if (dailyStats.date !== today) Object.assign(dailyStats, { date: today, toolsUsed: 0, filesEdited: /* @__PURE__ */ new Set(), filesWritten: /* @__PURE__ */ new Set(), errors: 0, tasksCompleted: 0, bashCommands: 0, searches: 0 });
    dailyStats.toolsUsed++;
    const tool = event.toolName || "";
    if (tool === "Edit") dailyStats.filesEdited.add(event.message || "?");
    if (tool === "Write") dailyStats.filesWritten.add(event.message || "?");
    if (tool === "Bash") dailyStats.bashCommands++;
    if (["Grep", "Glob", "WebSearch"].includes(tool)) dailyStats.searches++;
    if (event.type === "error") dailyStats.errors++;
    if (event.type === "task_complete") dailyStats.tasksCompleted++;
  }
  var recentActions = [];
  var conversationContext = { project: "", topic: "", userMessages: [], assistantMessages: [] };
  function trackAction(event) {
    const file = (event.message || "").match(/[\w-]+\.\w+/)?.[0] || "";
    recentActions.push({ tool: event.toolName || "", file, message: event.message || "", time: Date.now() });
    if (recentActions.length > 20) recentActions.shift();
    if (event.context) {
      if (event.context.topic) conversationContext.topic = event.context.topic;
      if (event.context.project) conversationContext.project = event.context.project;
      if (event.context.userMessages?.length) conversationContext.userMessages = event.context.userMessages;
      if (event.context.assistantMessages?.length) conversationContext.assistantMessages = event.context.assistantMessages;
    }
  }
  function getContextPhrase() {
    const phrases = [];
    const ctx = conversationContext;
    const topic = ctx.topic || "";
    const project = ctx.project || "";
    const lastUser = ctx.userMessages?.length ? ctx.userMessages[ctx.userMessages.length - 1] : "";
    const c = t.ctx;
    if (topic) {
      phrases.push(
        fmt(c.topicStill, trunc(topic, 50)),
        fmt(c.topicLetter, trunc(topic, 40)),
        fmt(c.topicOverheard, trunc(topic, 40)),
        fmt(c.topicWord, trunc(topic, 40))
      );
    }
    if (lastUser) {
      phrases.push(fmt(c.lastWish, trunc(lastUser, 50)), fmt(c.lastExcel, trunc(lastUser, 50)));
    }
    if (project) {
      phrases.push(fmt(c.projectWhen, project), fmt(c.projectStill, project), fmt(c.projectImportant, project));
    }
    if (recentActions.length > 0) {
      const last = recentActions[recentActions.length - 1];
      const files = recentActions.map((a) => a.file).filter(Boolean);
      const uniqueFiles = [...new Set(files)];
      const editCount = recentActions.filter((a) => a.tool === "Edit" || a.tool === "Write").length;
      const bashCount = recentActions.filter((a) => a.tool === "Bash").length;
      const mostEdited = files.sort((a, b) => files.filter((f) => f === b).length - files.filter((f) => f === a).length)[0];
      const timeSince = Date.now() - last.time;
      if (mostEdited && files.filter((f) => f === mostEdited).length > 2) {
        phrases.push(fmt(c.fileAgain, mostEdited), fmt(c.filePlease, mostEdited));
      }
      if (editCount > 5) phrases.push(fmt(c.editsMany, editCount));
      if (bashCount > 5) phrases.push(fmt(c.bashMany, bashCount));
      if (uniqueFiles.length > 3) phrases.push(fmt(c.filesMany, uniqueFiles.length));
      if (timeSince > 3e4) phrases.push(c.idle);
      if (last.tool === "Edit" && last.file) phrases.push(fmt(c.lastEdit, last.file));
    }
    if (dailyStats.tasksCompleted >= 5) phrases.push(fmt(c.tasksMany, dailyStats.tasksCompleted));
    else if (dailyStats.tasksCompleted === 1) phrases.push(c.tasksOne);
    return phrases.length ? pick(phrases) : pick(t.dblclick);
  }
  var ADVICE_AFTER_MS = 3 * 60 * 1e3;
  var sessions = /* @__PURE__ */ new Map();
  var adviceTimer = null;
  var adviceGiven = false;
  function sessionOf(event) {
    const id = event.sessionId || "default";
    let session = sessions.get(id);
    if (!session) {
      session = { busy: false, status: "idle", project: "", topic: "", request: "", question: "", files: /* @__PURE__ */ new Map(), steps: 0, errors: 0, updatedAt: 0 };
      sessions.set(id, session);
    }
    return session;
  }
  function anyBusy() {
    for (const session of sessions.values()) if (session.busy) return true;
    return false;
  }
  function fileFrom(event) {
    if (event.toolName !== "Edit" && event.toolName !== "Write") return "";
    return (event.message || "").match(/[\w.-]+\.\w+/)?.[0] || "";
  }
  function noteSession(event) {
    const session = sessionOf(event);
    session.updatedAt = Date.now();
    if (event.context?.project) session.project = event.context.project;
    if (event.context?.topic) session.topic = event.context.topic;
    const file = fileFrom(event);
    if (file) session.files.set(file, (session.files.get(file) || 0) + 1);
    if (event.type === "user_prompt") {
      session.busy = true;
      session.status = "working";
      session.steps = 0;
      session.errors = 0;
      session.files = /* @__PURE__ */ new Map();
      session.question = "";
      session.request = cleanRequest(event.userMessage || "");
    } else if (event.type === "thinking" || event.type === "working" || event.type === "working_quiet") {
      session.busy = true;
      session.status = "working";
      session.steps++;
    } else if (event.type === "task_complete") {
      session.busy = false;
      session.status = "done";
    } else if (event.type === "question") {
      session.busy = false;
      session.status = "question";
      session.question = event.message || "";
    } else if (event.type === "error") {
      session.busy = false;
      session.status = "error";
      session.errors++;
    }
    scheduleAdvice();
  }
  function cleanRequest(text) {
    return (text || "").replace(/\s+/g, " ").trim();
  }
  function doneMessage(session, count, duration) {
    const lines = [];
    const request = cleanRequest(session.request || session.topic || "");
    if (request) lines.push(trunc(request, 120));
    const file = topFile(session);
    if (file) lines.push(file.count > 1 ? `${file.name} (${file.count})` : file.name);
    let steps = "";
    if (count > 0 && duration > 0) {
      const time = duration > 60 ? `${Math.round(duration / 60)} ${t.min}` : `${duration}s`;
      steps = `${count} ${t.stepsIn} ${time}`;
    } else if (count > 0) {
      steps = `${count} ${count === 1 ? t.step.toLowerCase() : "steps"}`;
    } else if (duration > 0) {
      steps = duration > 60 ? `${Math.round(duration / 60)} ${t.min}` : `${duration}s`;
    }
    if (steps) lines.push(`(${steps})`);
    return trunc(lines.join("\n") || "Done", 200);
  }
  function topFile(session) {
    let name = "";
    let count = 0;
    for (const [file, n] of session.files) {
      if (n > count) {
        name = file;
        count = n;
      }
    }
    return name ? { name, count } : null;
  }
  function meaningfulAdvice() {
    const quiet = [...sessions.values()].filter((session2) => !session2.busy).sort((a, b) => b.updatedAt - a.updatedAt);
    const waiting = quiet.find((session2) => session2.status === "question" && session2.question);
    if (waiting) return trunc(fmt(t.advice.waiting, trunc(waiting.question, 90)), 180);
    const session = quiet[0];
    if (!session) return "";
    const lines = [];
    if (session.project) lines.push(fmt(t.advice.project, session.project));
    const file = topFile(session);
    if (file) lines.push(fmt(t.advice.file, file.count > 1 ? `${file.name} (${file.count})` : file.name));
    if (session.steps > 1) lines.push(fmt(t.advice.steps, session.steps));
    if (session.errors > 0) lines.push(fmt(t.advice.errors, session.errors));
    if (!lines.length && session.topic) lines.push(fmt(t.advice.topic, trunc(session.topic, 90)));
    return trunc(lines.join("\n"), 180);
  }
  function scheduleAdvice() {
    if (muted || anyBusy()) {
      clearTimeout(adviceTimer);
      adviceTimer = null;
      adviceGiven = false;
      return;
    }
    if (adviceTimer || adviceGiven || sessions.size === 0) return;
    adviceTimer = setTimeout(() => {
      adviceTimer = null;
      if (muted || anyBusy()) return;
      const text = meaningfulAdvice();
      adviceGiven = true;
      if (!text || !agent) return;
      playAnim("GetAttention", true);
      setTimeout(() => showBubble(text), 150);
    }, ADVICE_AFTER_MS);
  }
  function onPetMouseDown(e) {
    if (e.button !== 0) return;
    dragging = true;
    dragDistance = 0;
    dragStartX = e.screenX;
    dragStartY = e.screenY;
    window.clippy.dragStart();
    e.preventDefault();
    e.stopPropagation();
  }
  function onPetMouseMove(e) {
    if (!dragging) return;
    dragDistance = Math.abs(e.screenX - dragStartX) + Math.abs(e.screenY - dragStartY);
    if (dragDistance > 5) {
      e.preventDefault();
      window.clippy.dragMove();
    }
  }
  function onPetMouseUp() {
    if (!dragging) return;
    dragging = false;
    window.clippy.dragEnd();
    if (dragDistance < 8) {
      if (clickTimer) {
        clearTimeout(clickTimer);
        clickTimer = null;
        onDoubleClick();
        return;
      }
      clickTimer = setTimeout(() => {
        clickTimer = null;
        dismissBubble();
        window.clippy.focusApp(lastSource);
      }, 220);
    }
  }
  window.addEventListener("clippy-balloon-click", () => {
    dismissBubble();
    window.clippy.focusApp(lastSource);
  });
  function onPetContextMenu(e) {
    e.preventDefault();
    e.stopPropagation();
    window.clippy.showPetMenu({
      muted,
      character: currentCharacter,
      characters: CHARACTERS
    });
  }
  function frameSize(next) {
    const size = next && next._animator && next._animator._data && next._animator._data.framesize;
    return Array.isArray(size) ? size : [124, 93];
  }
  function placePet(next) {
    const el = next && next._el;
    if (!el) return;
    const [w, h] = frameSize(next);
    const margin = 16;
    el.style.position = "fixed";
    el.style.right = "auto";
    el.style.bottom = "auto";
    el.style.margin = "0";
    el.style.left = Math.max(margin, window.innerWidth - w - margin) + "px";
    el.style.top = Math.max(margin, window.innerHeight - h - margin) + "px";
  }
  async function fitWindow(next) {
    const [w, h] = frameSize(next);
    await window.clippy.fitWindow({ width: Math.max(w + 80, 460), height: h + 280 });
  }
  var mouseIgnored = true;
  function setMouseIgnored(ignore) {
    if (ignore === mouseIgnored) return;
    mouseIgnored = ignore;
    window.clippy.setIgnoreMouse(ignore);
  }
  function overPetOrBubble(x, y) {
    const el = document.elementFromPoint(x, y);
    return !!(el && el !== document.body && el !== document.documentElement);
  }
  window.addEventListener("mousemove", (e) => {
    if (dragging) {
      setMouseIgnored(false);
      return;
    }
    setMouseIgnored(!overPetOrBubble(e.clientX, e.clientY));
  }, true);
  window.addEventListener("mouseout", (e) => {
    if (!e.relatedTarget && !dragging) setMouseIgnored(true);
  });
  function bindPet(next) {
    const el = next && next._el;
    if (!el) return;
    el.addEventListener("mousedown", onPetMouseDown, true);
    el.addEventListener("contextmenu", onPetContextMenu, true);
    if (!windowDragBound) {
      window.addEventListener("mousemove", onPetMouseMove, true);
      window.addEventListener("mouseup", onPetMouseUp, true);
      windowDragBound = true;
    }
  }
  async function presentPet(next) {
    bindPet(next);
    await fitWindow(next);
    next.show(true);
    placePet(next);
  }
  function silenceSounds() {
    const sounds = agent && agent._animator && agent._animator._sounds;
    if (!sounds) return;
    for (const key of Object.keys(sounds)) {
      try {
        sounds[key].pause();
      } catch {
      }
    }
  }
  function applyMute() {
    const animator = agent && agent._animator;
    if (animator && !wrappedAnimators.has(animator)) {
      const original = animator._playSound.bind(animator);
      animator._playSound = function playSoundIfAudible() {
        if (!muted) original();
      };
      wrappedAnimators.add(animator);
    }
    if (muted) {
      silenceSounds();
      dismissBubble();
    }
  }
  function setMuted(next) {
    muted = !!next;
    localStorage.setItem("clippy-ai-muted", muted ? "1" : "0");
    applyMute();
    scheduleAdvice();
  }
  async function switchCharacter(id) {
    if (!id || id === currentCharacter || switching) return;
    if (!CHARACTERS.some((character) => character.id === id)) return;
    switching = true;
    const previous = agent;
    try {
      const next = await loadCharacter(id);
      agent = next;
      await presentPet(next);
      if (previous && previous !== next) previous.dispose();
      currentCharacter = id;
      animName = "";
      animStartedAt = 0;
      localStorage.setItem("clippy-ai-character", id);
      applyMute();
      next.play("Greeting");
      showBubble(t.greeting);
    } catch (err) {
      console.error("Character switch failed:", err);
      agent = previous;
    } finally {
      switching = false;
    }
  }
  async function init() {
    try {
      try {
        agent = await loadCharacter(currentCharacter);
      } catch (err) {
        console.error("Character load failed:", err);
        currentCharacter = "clippy";
        agent = await loadCharacter("clippy");
      }
      await presentPet(agent);
      applyMute();
      setTimeout(() => {
        if (!agent) return;
        agent.play("Greeting");
        showBubble(t.greeting);
      }, 800);
      setTimeout(() => setState("idle"), 8e3);
    } catch (err) {
      console.error("Clippy init failed:", err);
    }
  }
  function onDoubleClick() {
    if (!agent) return;
    const anims = agent.animations ? agent.animations() : [];
    const fun = anims.filter((a) => !a.startsWith("Idle") && a !== "Show" && a !== "Hide" && a !== "RestPose");
    if (fun.length > 0) playAnim(pick(fun), true);
    setTimeout(() => showBubble(getContextPhrase()), 150);
  }
  var QUICK_BUBBLE_MS = 2e3;
  var bubbleSticky = false;
  var bubbleHideTimer = null;
  function dismissBubble() {
    clearTimeout(bubbleHideTimer);
    bubbleHideTimer = null;
    bubbleSticky = false;
    if (agent && agent.closeBalloon) agent.closeBalloon();
  }
  function stopBalloonTyping() {
    const balloon = agent && agent._balloon;
    if (!balloon) return;
    window.clearTimeout(balloon._loop);
    balloon._loop = null;
    balloon._active = false;
    balloon._hold = false;
    balloon._addWord = void 0;
    balloon._complete = void 0;
    if (agent._queue) {
      agent._queue.clear();
      agent._queue._active = false;
    }
  }
  function showBubble(text, sticky) {
    if (muted || !agent || !text) return;
    if (bubbleSticky && !sticky) return;
    clearTimeout(bubbleHideTimer);
    bubbleHideTimer = null;
    bubbleSticky = !!sticky;
    if (sticky && agent._balloon) {
      stopBalloonTyping();
      agent._balloon.speak(() => {
      }, text, true);
    } else {
      agent.speak(text);
    }
    window.clippy.bubbleShow();
    if (!bubbleSticky) {
      bubbleHideTimer = setTimeout(() => {
        bubbleHideTimer = null;
        bubbleSticky = false;
        if (agent && agent.closeBalloon) agent.closeBalloon();
      }, QUICK_BUBBLE_MS);
    }
  }
  function canShowBubble() {
    const now = Date.now();
    if (now - lastBubbleTime < BUBBLE_THROTTLE_MS) return false;
    lastBubbleTime = now;
    return true;
  }
  function setState(state) {
    currentState = state;
    window.__clippyNoIdle = state === "working";
  }
  function resetIdleTimer() {
    clearTimeout(idleTimeout);
    idleTimeout = setTimeout(() => {
      if (currentState !== "idle") setState("idle");
    }, 6e4);
  }
  function getAnimation(toolName) {
    const map = { Bash: "CheckingSomething", Write: "Writing", Edit: "Writing", Read: "Searching", Grep: "Searching", Glob: "Searching", Agent: "GetTechy", WebSearch: "Searching" };
    return map[toolName] || "Thinking";
  }
  function playAnim(name, force) {
    if (!agent || !name) return;
    if (!agent.hasAnimation(name)) name = "Thinking";
    if (!agent.hasAnimation(name)) return;
    if (!force && name === animName) return;
    const elapsed = Date.now() - animStartedAt;
    if (!force && animName && elapsed < ANIM_HOLD_MS) {
      pendingAnim = name;
      if (!pendingTimer) {
        pendingTimer = setTimeout(() => {
          pendingTimer = null;
          const next = pendingAnim;
          pendingAnim = null;
          if (next) playAnim(next, true);
        }, ANIM_HOLD_MS - elapsed);
      }
      return;
    }
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      pendingTimer = null;
    }
    pendingAnim = null;
    animName = name;
    animStartedAt = Date.now();
    agent._queue.clear();
    if (agent._idleResolve) {
      agent._idleResolve();
      agent._idlePromise = null;
      agent._idleResolve = null;
    }
    agent._animator.showAnimation(name, () => {
    });
  }
  function buildMessage(event) {
    const hookMsg = event.message || "";
    const phrases = t.tool[event.toolName];
    const intro = phrases ? pick(phrases) : "";
    if (hookMsg && hookMsg.length > 1) return intro ? `${intro} ${hookMsg}` : hookMsg;
    return intro;
  }
  function handleEvent(event) {
    if (!agent) return;
    if (event.source === "cursor" || event.source === "claude") lastSource = event.source;
    trackStat(event);
    trackAction(event);
    noteSession(event);
    switch (event.type) {
      case "user_prompt": {
        setState("working");
        startTask();
        playAnim("Thinking", true);
        break;
      }
      case "thinking":
      case "working": {
        setState("working");
        tickTask();
        playAnim(getAnimation(event.toolName));
        if (canShowBubble()) {
          const msg = buildMessage(event);
          if (msg) setTimeout(() => showBubble(trunc(msg, 120)), 150);
        }
        break;
      }
      case "working_quiet": {
        setState("working");
        tickTask();
        playAnim(getAnimation(event.toolName));
        break;
      }
      case "task_complete": {
        setState("done");
        const { count, duration } = endTask();
        playAnim("Congratulate", true);
        const session = sessionOf(event);
        if (!session.request) session.request = cleanRequest(event.context?.topic || "");
        const msg = doneMessage(session, count, duration);
        showBubble(msg, true);
        setTimeout(() => {
          if (currentState === "done") setState("idle");
        }, 15e3);
        break;
      }
      case "question": {
        setState("question");
        playAnim("GetAttention", true);
        showBubble(trunc(event.message || pick(t.question), 160), true);
        break;
      }
      case "error": {
        setState("error");
        const prev = rememberError(event.message || "");
        playAnim("Alert", true);
        if (prev && prev.count > 1) {
          setTimeout(() => showBubble(`${t.errorRepeat} (${prev.count}x)
${t.hadBefore} ${prev.count - 1}${t.timesBefore}`), 150);
        } else {
          setTimeout(() => showBubble(pick(t.error)), 150);
        }
        break;
      }
    }
    resetIdleTimer();
  }
  window.clippy.onClaudeEvent((event) => {
    console.log("Event:", event.type, event.toolName, event.message?.slice(0, 50));
    handleEvent(event);
  });
  window.clippy.onMenuAction((action) => {
    if (!action) return;
    if (action.type === "mute") setMuted(!muted);
    if (action.type === "character") switchCharacter(action.id);
  });
  init();
  resetIdleTimer();
})();
