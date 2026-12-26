(() => {
  const RAD = Math.PI / 180;
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const wrap = (lon) => ((lon + 540) % 360) - 180;
  const initial = { lon: 112.8, lat: 12.9, zoom: 1 };
  const labels = [
    [104.3, 26.3, '中国', 'region'],
    [109.7, 19.2, '海南岛', 'land'],
    [102.6, 17.8, '老挝', 'region'],
    [104.4, 12.7, '柬埔寨', 'region'],
    [100.5, 15.1, '泰国', 'region'],
    [106.8, 15.4, '越南', 'region'],
    [121.0, 13.5, '菲律宾', 'region'],
    [120.9, 23.5, '台湾岛', 'land'],
    [113.1, 4.1, '婆罗洲', 'region'],
    [101.6, 5.1, '马来半岛', 'land'],
    [106.8, -5.4, '爪哇海', 'sea'],
    [98.8, 2.6, '苏门答腊岛', 'land'],
    [113.8, 13.3, '南 海', 'main'],
    [125.7, 19.5, '菲律宾海', 'sea'],
    [110.9, 16.7, '西沙群岛', 'sea'],
    [114.0, 9.0, '南沙群岛', 'sea'],
    [101.8, 9.1, '泰国湾', 'sea'],
    [119.4, 21.1, '巴士海峡', 'sea'],
  ];

  const vertex = `
    attribute vec2 position;
    varying vec2 pixel;
    void main(){ pixel=position; gl_Position=vec4(position,0.,1.); }
  `;
  const fragment = `
    precision highp float;
    varying vec2 pixel;
    uniform sampler2D earth;
    uniform vec2 size;
    uniform vec2 center;
    uniform float scale;
    uniform float flat;
    const float PI=3.14159265;
    void main(){
      vec2 p=pixel*size/(2.0*scale);
      float r=length(p);
      float lon=center.x;
      float lat=center.y;
      float depth=1.0;
      if(flat<0.5){
        if(r>1.0){
          float halo=exp(-(r-1.0)*44.)*.21;
          float speck=step(.9992,fract(sin(dot(floor(gl_FragCoord.xy),vec2(17.783,67.349)))*43857.5));
          gl_FragColor=vec4(vec3(.022,.049,.079)+halo*vec3(.22,.58,.73)+speck*.18,1.);
          return;
        }
        depth=sqrt(max(0.,1.-r*r));
        lat=asin(clamp(depth*sin(center.y)+p.y*cos(center.y),-1.,1.));
        lon=lon+atan(p.x,depth*cos(center.y)-p.y*sin(center.y));
      }else{
        lon=lon+p.x/max(.28,cos(center.y));
        lat=clamp(lat+p.y,-PI/2.,PI/2.);
      }
      vec3 photo=texture2D(earth,vec2(fract(.5+lon/(2.*PI)),.5-lat/PI)).rgb;
      float luminance=dot(photo,vec3(.23,.58,.19));
      float water=smoothstep(.004,.14,photo.b-max(photo.r,photo.g));
      vec3 land=mix(vec3(.065,.16,.15),vec3(.56,.64,.44),pow(luminance,.72));
      land=mix(land,photo,.26);
      vec3 ocean=mix(vec3(.024,.10,.154),vec3(.12,.39,.45),clamp(luminance*1.42,0.,1.));
      vec3 color=mix(land,ocean,water);
      float vignette=1.-.15*clamp(length(pixel)*.68,0.,1.);
      color*=vignette*(.76+.24*depth);
      if(flat<.5) color+=pow(1.-depth,5.)*vec3(.10,.29,.34);
      gl_FragColor=vec4(color,1.);
    }
  `;

  class AtlasMap {
    constructor(element, onFrame) {
      this.element = element;
      this.earth = element.querySelector('#earth');
      this.grid = element.querySelector('#grid');
      this.ctx = this.grid.getContext('2d');
      this.onFrame = onFrame;
      this.camera = { ...initial };
      this.flat = false;
      this.pointers = new Map();
      this.image = new Image();
      this.resize = this.resize.bind(this);
      this.image.addEventListener('load', () => {
        try {
          this.gpu = this.setupGL();
        } catch (error) {
          console.warn('WebGL unavailable, using regional map.', error.message);
        }
        if (!this.gpu) this.enableSoftwareGlobe();
        this.requestDraw();
      });
      this.image.addEventListener('error', () => this.forceFlat());
      this.earth.addEventListener('webglcontextlost', (event) => {
        event.preventDefault();
        this.gpu = null;
        this.enableSoftwareGlobe();
        this.requestDraw();
      });
      this.image.src = './assets/earth.jpg';
      new ResizeObserver(this.resize).observe(element);
      this.bindControls();
      this.resize();
    }

    forceFlat() {
      this.flat = true;
      this.element.dispatchEvent(new Event('mapfallback'));
      this.requestDraw();
    }

    enableSoftwareGlobe() {
      try {
        const source = document.createElement('canvas');
        source.width = 1536;
        source.height = 768;
        const ctx = source.getContext('2d');
        ctx.drawImage(this.image, 0, 0, source.width, source.height);
        const texture = ctx.getImageData(
          0,
          0,
          source.width,
          source.height,
        ).data;
        this.software = {
          texture,
          width: source.width,
          height: source.height,
          canvas: document.createElement('canvas'),
          key: '',
        };
      } catch {
        this.forceFlat();
      }
    }

    setupGL() {
      const gl = this.earth.getContext('webgl', {
        alpha: false,
        antialias: false,
      });
      if (!gl) return null;
      const program = gl.createProgram();
      for (const [type, code] of [
        [gl.VERTEX_SHADER, vertex],
        [gl.FRAGMENT_SHADER, fragment],
      ]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, code);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
          throw new Error(gl.getShaderInfoLog(shader));
        gl.attachShader(program, shader);
        gl.deleteShader(shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS))
        throw new Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
        gl.STATIC_DRAW,
      );
      const attr = gl.getAttribLocation(program, 'position');
      gl.enableVertexAttribArray(attr);
      gl.vertexAttribPointer(attr, 2, gl.FLOAT, false, 0, 0);
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGB,
        gl.RGB,
        gl.UNSIGNED_BYTE,
        this.image,
      );
      return {
        gl,
        uniforms: Object.fromEntries(
          ['size', 'center', 'scale', 'flat'].map((key) => [
            key,
            gl.getUniformLocation(program, key),
          ]),
        ),
      };
    }

    resize() {
      this.width = this.element.clientWidth;
      this.height = this.element.clientHeight;
      if (!this.width || !this.height) return;
      const dpr = window.devicePixelRatio || 1;
      this.dpr = Math.min(
        dpr,
        Math.sqrt(3_000_000 / (this.width * this.height)),
        2,
      );
      for (const canvas of [this.earth, this.grid]) {
        canvas.width = Math.round(this.width * this.dpr);
        canvas.height = Math.round(this.height * this.dpr);
      }
      this.requestDraw();
    }

    get scale() {
      return Math.min(this.width / 0.79, this.height / 0.65) * this.camera.zoom;
    }

    point(lon, lat) {
      const distance = wrap(lon - this.camera.lon) * RAD;
      const phi = lat * RAD;
      const focus = this.camera.lat * RAD;
      const depth =
        Math.sin(focus) * Math.sin(phi) +
        Math.cos(focus) * Math.cos(phi) * Math.cos(distance);
      if (!this.flat && depth < 0) return null;
      const dx = this.flat
        ? distance * Math.max(0.28, Math.cos(focus))
        : Math.cos(phi) * Math.sin(distance);
      const dy = this.flat
        ? phi - focus
        : Math.cos(focus) * Math.sin(phi) -
          Math.sin(focus) * Math.cos(phi) * Math.cos(distance);
      return [
        this.width / 2 + dx * this.scale,
        this.height / 2 - dy * this.scale,
      ];
    }

    requestDraw() {
      if (this.frame) return;
      this.frame = requestAnimationFrame(() => {
        this.frame = 0;
        this.draw();
      });
    }

    draw() {
      if (!this.width || !this.height) return;
      const { width, height, dpr, camera, scale, ctx } = this;
      const { lon, lat } = camera;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      if (this.gpu) {
        const { gl, uniforms } = this.gpu;
        gl.viewport(0, 0, this.earth.width, this.earth.height);
        gl.uniform2f(uniforms.size, width, height);
        gl.uniform2f(uniforms.center, lon * RAD, lat * RAD);
        gl.uniform1f(uniforms.scale, scale);
        gl.uniform1f(uniforms.flat, Number(this.flat));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (this.flat && this.image.naturalWidth) {
        const factor = Math.max(0.28, Math.cos(lat * RAD));
        const imageWidth = scale * 2 * Math.PI * factor;
        const imageHeight = scale * Math.PI;
        const top = height / 2 - (90 - lat) * RAD * scale;
        const left = width / 2 - (180 + lon) * RAD * scale * factor;
        ctx.filter = 'brightness(.63) saturate(.68) hue-rotate(12deg)';
        for (const repeat of [-1, 0, 1])
          ctx.drawImage(
            this.image,
            left + repeat * imageWidth,
            top,
            imageWidth,
            imageHeight,
          );
        ctx.filter = 'none';
        ctx.fillStyle = '#10384330';
        ctx.fillRect(0, 0, width, height);
      } else if (this.software) {
        this.drawSoftwareGlobe();
      }
      this.drawGrid();
      this.drawLabels();
      this.onFrame();
    }

    drawSoftwareGlobe() {
      const { width, height, camera, scale, ctx, software } = this;
      const { canvas, texture } = software;
      const key = [width, height, camera.lon, camera.lat, scale].join('/');
      if (software.key !== key) {
        const ratio = Math.min(1, Math.sqrt(315000 / (width * height)));
        const columns = Math.max(1, Math.round(width * ratio));
        const rows = Math.max(1, Math.round(height * ratio));
        if (canvas.width !== columns || canvas.height !== rows) {
          canvas.width = columns;
          canvas.height = rows;
        }
        const surface = canvas.getContext('2d');
        const image = surface.createImageData(columns, rows);
        const { data } = image;
        const focus = camera.lat * RAD;
        const sinFocus = Math.sin(focus);
        const cosFocus = Math.cos(focus);
        const lonOffset = 0.5 + camera.lon / 360;
        const stepX = width / (columns * scale);
        const stepY = height / (rows * scale);
        for (let row = 0; row < rows; row += 1) {
          const y = (rows / 2 - row - 0.5) * stepY;
          for (let column = 0; column < columns; column += 1) {
            const x = (column - columns / 2 + 0.5) * stepX;
            const radiusSquared = x * x + y * y;
            const index = 4 * (row * columns + column);
            if (radiusSquared > 1) {
              const glow = 48 * Math.exp((1 - Math.sqrt(radiusSquared)) * 39);
              data[index] = 6 + glow * 0.31;
              data[index + 1] = 14 + glow * 0.73;
              data[index + 2] = 23 + glow;
            } else {
              const z = Math.sqrt(1 - radiusSquared);
              const lat = Math.asin(clamp(z * sinFocus + y * cosFocus, -1, 1));
              const lon = Math.atan2(x, z * cosFocus - y * sinFocus);
              const u = Math.floor(
                ((lonOffset + lon / (2 * Math.PI) + 1) % 1) * software.width,
              );
              const v = Math.min(
                software.height - 1,
                Math.floor((0.5 - lat / Math.PI) * software.height),
              );
              const sample = (v * software.width + u) * 4;
              const light = 0.64 + 0.34 * z;
              const rim = (1 - z) ** 4 * 64;
              data[index] = texture[sample] * 0.66 * light + rim * 0.28;
              data[index + 1] = texture[sample + 1] * 0.76 * light + rim * 0.8;
              data[index + 2] = texture[sample + 2] * 0.77 * light + rim;
            }
            data[index + 3] = 255;
          }
        }
        surface.putImageData(image, 0, 0);
        software.key = key;
      }
      ctx.drawImage(canvas, 0, 0, width, height);
    }

    drawGrid() {
      const { ctx, width, height } = this;
      const spacing =
        this.camera.zoom > 2.3 ? 2 : this.camera.zoom > 0.66 ? 5 : 15;
      ctx.lineWidth = 0.7;
      ctx.strokeStyle = '#9cdddb32';
      ctx.setLineDash([2, 4]);
      const line = (samples) => {
        ctx.beginPath();
        let previous = null;
        for (const [lon, lat] of samples) {
          const next = this.point(lon, lat);
          if (!next) {
            previous = null;
            continue;
          }
          if (
            !previous ||
            Math.hypot(next[0] - previous[0], next[1] - previous[1]) > width / 2
          )
            ctx.moveTo(...next);
          else ctx.lineTo(...next);
          previous = next;
        }
        ctx.stroke();
      };
      for (let lon = -180; lon < 180; lon += spacing) {
        if (
          Math.abs(wrap(lon - this.camera.lon)) >
          (this.camera.zoom > 2.3 ? 47 : 112)
        )
          continue;
        line(Array.from({ length: 61 }, (_, i) => [lon, i * 3 - 90]));
      }
      for (let lat = -75; lat <= 75; lat += spacing) {
        if (
          Math.abs(lat - this.camera.lat) > (this.camera.zoom > 2.3 ? 34 : 91)
        )
          continue;
        line(Array.from({ length: 121 }, (_, i) => [i * 3 - 180, lat]));
      }
      ctx.setLineDash([]);
    }

    drawLabels() {
      const { ctx, width, height } = this;
      if (this.camera.zoom < 0.46) return;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const [lon, lat, label, type] of labels) {
        const point = this.point(lon, lat);
        if (
          !point ||
          point[0] < 15 ||
          point[0] > width - 15 ||
          point[1] < 77 ||
          point[1] > height - 39
        )
          continue;
        const main = type === 'main';
        const size = main
          ? width < 500
            ? 20
            : 29
          : type === 'region'
            ? 13
            : 10;
        ctx.font = `${main ? 550 : 500} ${size}px "PingFang SC", system-ui, sans-serif`;
        ctx.lineWidth = main ? 4 : 2;
        ctx.strokeStyle = '#102c38bd';
        ctx.fillStyle = main
          ? '#b3e2e2b0'
          : type === 'region'
            ? '#e0e8d1c9'
            : '#b0d3d5af';
        ctx.strokeText(label, ...point);
        ctx.fillText(label, ...point);
      }
    }

    setMode(flat) {
      if (!flat && !this.gpu && !this.software && this.image.complete) return;
      this.flat = flat;
      this.requestDraw();
    }

    flyTo(lon, lat, zoom = this.camera.zoom) {
      cancelAnimationFrame(this.flight);
      const from = { ...this.camera };
      const delta = wrap(lon - from.lon);
      const start = performance.now();
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const fly = (now) => {
        const progress = reduced ? 1 : Math.min(1, (now - start) / 420);
        const ease = 1 - (1 - progress) ** 3;
        this.camera.lon = wrap(from.lon + delta * ease);
        this.camera.lat = from.lat + (lat - from.lat) * ease;
        this.camera.zoom = from.zoom + (zoom - from.zoom) * ease;
        this.requestDraw();
        if (progress < 1) this.flight = requestAnimationFrame(fly);
      };
      this.flight = requestAnimationFrame(fly);
    }

    reset() {
      this.flyTo(initial.lon, initial.lat, initial.zoom);
    }

    zoom(factor) {
      cancelAnimationFrame(this.flight);
      this.camera.zoom = clamp(this.camera.zoom * factor, 0.23, 7.5);
      this.requestDraw();
    }

    move(dx, dy) {
      const factor = 1 / (this.scale * RAD);
      this.camera.lon = wrap(
        this.camera.lon -
          (dx * factor) / Math.max(0.35, Math.cos(this.camera.lat * RAD)),
      );
      this.camera.lat = clamp(this.camera.lat + dy * factor, -80, 80);
      this.requestDraw();
    }

    bindControls() {
      const { element } = this;
      element.addEventListener('pointerdown', (event) => {
        if (event.target.closest('button') || event.button !== 0) return;
        cancelAnimationFrame(this.flight);
        element.setPointerCapture(event.pointerId);
        this.pointers.set(event.pointerId, [event.clientX, event.clientY]);
      });
      element.addEventListener('pointermove', (event) => {
        const before = this.pointers.get(event.pointerId);
        if (!before) return;
        const after = [event.clientX, event.clientY];
        this.pointers.set(event.pointerId, after);
        if (this.pointers.size === 1)
          this.move(after[0] - before[0], after[1] - before[1]);
        if (this.pointers.size === 2) {
          const other = [...this.pointers].find(
            ([id]) => id !== event.pointerId,
          )[1];
          const oldDistance = Math.hypot(
            before[0] - other[0],
            before[1] - other[1],
          );
          if (oldDistance > 4)
            this.zoom(
              Math.hypot(after[0] - other[0], after[1] - other[1]) /
                oldDistance,
            );
        }
      });
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        element.addEventListener(type, (event) =>
          this.pointers.delete(event.pointerId),
        );
      }
      element.addEventListener(
        'wheel',
        (event) => {
          event.preventDefault();
          this.zoom(Math.exp(-clamp(event.deltaY, -190, 190) * 0.00125));
        },
        { passive: false },
      );
      element.addEventListener('dblclick', (event) => {
        if (!event.target.closest('button')) this.zoom(1.45);
      });
      element.addEventListener('keydown', (event) => {
        if (event.target !== element) return;
        const moves = {
          ArrowUp: [0, 20],
          ArrowDown: [0, -20],
          ArrowLeft: [20, 0],
          ArrowRight: [-20, 0],
        };
        if (moves[event.key]) this.move(...moves[event.key]);
        else if (['+', '='].includes(event.key)) this.zoom(1.3);
        else if (event.key === '-') this.zoom(1 / 1.3);
        else if (event.key === 'Home') this.reset();
        else return;
        event.preventDefault();
      });
    }
  }

  window.AtlasMap = AtlasMap;
})();
