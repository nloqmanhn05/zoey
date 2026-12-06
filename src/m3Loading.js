/**
 * Material Design 3 Expressive Morphing Loading Indicator (<md-loading>)
 * Zero-dependency Web Component implementing 7-shape spring-physics morphing.
 */
(function () {
  const SHAPE_COUNT = 7;
  const NUM_POINTS = 48;
  const _lerpBuffer = new Float32Array(NUM_POINTS * 2);

  const _reducedMotionMql =
    typeof window !== "undefined" ? (window.matchMedia?.("(prefers-reduced-motion: reduce)") ?? null) : null;
  const _forcedColorsMql =
    typeof window !== "undefined" ? (window.matchMedia?.("(forced-colors: active)") ?? null) : null;

  // --- Animator State Machine ---
  const DURATION_PER_SHAPE_MS = 650;
  const CONSTANT_ROTATION_DEG = 50;
  const EXTRA_ROTATION_DEG = 90;
  const DEFAULT_SPRING_STIFFNESS = 200;
  const DEFAULT_SPRING_DAMPING = 0.6;

  let _cachedShapes = null;

  function samplePolarShape(radiusFn) {
    const pts = [];
    for (let i = 0; i < NUM_POINTS; i++) {
      const theta = (i / NUM_POINTS) * Math.PI * 2 - Math.PI / 2;
      const r = radiusFn(theta);
      pts.push([50 + r * Math.cos(theta), 50 + r * Math.sin(theta)]);
    }
    return pts;
  }

  function sampleRoundedPolygon(sides, radius = 38, cornerPull = 0.08) {
    return samplePolarShape((theta) => {
      const sector = (Math.PI * 2) / sides;
      const offset = ((theta + Math.PI / 2) % sector + sector) % sector - sector / 2;
      const base = radius * (Math.cos(Math.PI / sides) / Math.cos(offset));
      return base * (1 - cornerPull * (1 - Math.cos(offset * sides)));
    });
  }

  function getShapes() {
    if (_cachedShapes) return _cachedShapes;
    _cachedShapes = [
      // 0: Soft Burst (8-lobe flower)
      samplePolarShape((t) => 33 + 7 * Math.cos(8 * t)),
      // 1: Cookie (6-lobe scallop)
      samplePolarShape((t) => 34 + 6.5 * Math.cos(6 * t)),
      // 2: Rounded Pentagon
      sampleRoundedPolygon(5, 38, 0.14),
      // 3: Pill / Stadium
      samplePolarShape((t) => {
        const c = Math.cos(t);
        const s = Math.sin(t);
        return 1 / Math.sqrt((c * c) / (41 * 41) + (s * s) / (26 * 26));
      }),
      // 4: Sunny (10-lobe)
      samplePolarShape((t) => 34.5 + 5.5 * Math.cos(10 * t)),
      // 5: 4-Leaf Clover
      samplePolarShape((t) => 31 + 9.5 * Math.cos(4 * t)),
      // 6: Circle
      samplePolarShape(() => 36)
    ];
    return _cachedShapes;
  }

  function getMorphedShape(morphFraction) {
    const shapes = getShapes();
    const idx = Math.floor(morphFraction);
    const from = ((idx % SHAPE_COUNT) + SHAPE_COUNT) % SHAPE_COUNT;
    const to = (from + 1) % SHAPE_COUNT;
    const t = Math.max(0, Math.min(1, morphFraction - idx));
    const a = shapes[from];
    const b = shapes[to];
    for (let i = 0; i < a.length; i++) {
      const j = i * 2;
      _lerpBuffer[j] = a[i][0] + (b[i][0] - a[i][0]) * t;
      _lerpBuffer[j + 1] = a[i][1] + (b[i][1] - a[i][1]) * t;
    }
    return _lerpBuffer;
  }

  function buildSmoothPath(buf) {
    const n = buf.length / 2;
    if (n < 3) return "";
    let d = "";
    for (let i = 0; i < n; i++) {
      const x0 = buf[((i - 1 + n) % n) * 2];
      const y0 = buf[((i - 1 + n) % n) * 2 + 1];
      const x1 = buf[i * 2];
      const y1 = buf[i * 2 + 1];
      const x2 = buf[((i + 1) % n) * 2];
      const y2 = buf[((i + 1) % n) * 2 + 1];
      const x3 = buf[((i + 2) % n) * 2];
      const y3 = buf[((i + 2) % n) * 2 + 1];

      if (i === 0) d += `M ${x1.toFixed(2)} ${y1.toFixed(2)} `;
      const cp1x = x1 + (x2 - x0) / 6;
      const cp1y = y1 + (y2 - y0) / 6;
      const cp2x = x2 - (x3 - x1) / 6;
      const cp2y = y2 - (y3 - y1) / 6;
      d += `C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${x2.toFixed(2)} ${y2.toFixed(2)} `;
    }
    return d + "Z";
  }

  class MdLoadingElement extends HTMLElement {
    static get observedAttributes() {
      return ["size", "contained", "color", "container-color", "speed", "paused", "size-ratio"];
    }

    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._rafId = null;
      this._lastTime = 0;
      this._stepTimer = 0;
      this._targetStep = 0;
      this._morphPos = 0;
      this._morphVel = 0;
      this._baseRotDeg = 0;
      this._extraRotTarget = 0;
      this._extraRotPos = 0;
      this._extraRotVel = 0;
    }

    connectedCallback() {
      if (!this.hasAttribute("role")) {
        this.setAttribute("role", "progressbar");
      }
      this._renderShell();
      this._startLoop();
    }

    disconnectedCallback() {
      this._stopLoop();
    }

    attributeChangedCallback() {
      if (this.shadowRoot.innerHTML) {
        this._syncStyles();
        if (this.hasAttribute("paused")) this._stopLoop();
        else if (this.isConnected && !this._rafId) this._startLoop();
      }
    }

    _getNumAttr(name, fallback) {
      const val = parseFloat(this.getAttribute(name));
      return Number.isFinite(val) ? val : fallback;
    }

    _renderShell() {
      this.shadowRoot.innerHTML = `
        <style>
          :host {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: var(--_size, 48px);
            height: var(--_size, 48px);
            flex-shrink: 0;
            vertical-align: middle;
          }
          .container {
            width: 100%;
            height: 100%;
            border-radius: 9999px;
            display: flex;
            align-items: center;
            justify-content: center;
            background: transparent;
          }
          :host([contained]) .container {
            background: var(--_container-color, var(--md-loading-container-color, var(--brand-fixed, #ffdad5)));
          }
          svg {
            width: calc(100% * var(--_ratio, 0.79));
            height: calc(100% * var(--_ratio, 0.79));
            overflow: visible;
          }
          path {
            fill: var(--_indicator-color, var(--md-loading-indicator-color, var(--brand-primary, #ac2c24)));
            transform-origin: 50px 50px;
          }
          :host([contained]) path {
            fill: var(--_contained-indicator-color, var(--md-loading-contained-indicator-color, var(--brand-primary, #ac2c24)));
          }
        </style>
        <div class="container">
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <path id="morph-path"></path>
          </svg>
        </div>
      `;
      this._pathEl = this.shadowRoot.getElementById("morph-path");
      this._syncStyles();
    }

    _syncStyles() {
      const size = this.getAttribute("size");
      const ratio = this._getNumAttr("size-ratio", 0.79);
      const color = this.getAttribute("color");
      const containerColor = this.getAttribute("container-color");

      if (size) this.style.setProperty("--_size", `${parseFloat(size)}px`);
      else this.style.setProperty("--_size", "var(--md-loading-size, 48px)");

      this.style.setProperty("--_ratio", String(ratio));

      if (_forcedColorsMql?.matches) {
        this.style.setProperty("--_indicator-color", "CanvasText");
        this.style.setProperty("--_contained-indicator-color", "HighlightText");
        this.style.setProperty("--_container-color", "Highlight");
      } else {
        if (color) {
          this.style.setProperty("--_indicator-color", color);
          this.style.setProperty("--_contained-indicator-color", color);
        } else {
          this.style.removeProperty("--_indicator-color");
          this.style.removeProperty("--_contained-indicator-color");
        }
        if (containerColor) this.style.setProperty("--_container-color", containerColor);
        else this.style.removeProperty("--_container-color");
      }
    }

    _startLoop() {
      if (this._rafId || this.hasAttribute("paused")) return;
      this._lastTime = performance.now();
      const tick = (now) => {
        const rawDt = Math.min(0.05, Math.max(0.001, (now - this._lastTime) / 1000));
        this._lastTime = now;

        const speedAttr = this._getNumAttr("speed", 1);
        const speed = _reducedMotionMql?.matches ? speedAttr * 0.35 : speedAttr;
        const dt = rawDt * speed;

        this._stepTimer += dt * 1000;
        if (this._stepTimer >= DURATION_PER_SHAPE_MS) {
          this._stepTimer -= DURATION_PER_SHAPE_MS;
          this._targetStep += 1;
          this._extraRotTarget += EXTRA_ROTATION_DEG;
        }

        // Damped spring physics (stiffness=200, dampingRatio=0.6)
        const k = DEFAULT_SPRING_STIFFNESS;
        const c = 2 * DEFAULT_SPRING_DAMPING * Math.sqrt(k);

        const morphAccel = k * (this._targetStep - this._morphPos) - c * this._morphVel;
        this._morphVel += morphAccel * dt;
        this._morphPos += this._morphVel * dt;

        const rotAccel = k * (this._extraRotTarget - this._extraRotPos) - c * this._extraRotVel;
        this._extraRotVel += rotAccel * dt;
        this._extraRotPos += this._extraRotVel * dt;

        this._baseRotDeg = (this._baseRotDeg + CONSTANT_ROTATION_DEG * dt) % 360;

        if (this._pathEl) {
          const buf = getMorphedShape(this._morphPos);
          this._pathEl.setAttribute("d", buildSmoothPath(buf));
          const totalDeg = (this._baseRotDeg + this._extraRotPos) % 360;
          this._pathEl.style.transform = `rotate(${totalDeg.toFixed(2)}deg)`;
        }

        this._rafId = requestAnimationFrame(tick);
      };
      this._rafId = requestAnimationFrame(tick);
    }

    _stopLoop() {
      if (this._rafId) {
        cancelAnimationFrame(this._rafId);
        this._rafId = null;
      }
    }
  }

  if (typeof customElements !== "undefined" && !customElements.get("md-loading")) {
    customElements.define("md-loading", MdLoadingElement);
  }
})();
