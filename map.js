(() => {
  const RAD = Math.PI / 180;
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const wrap = (lon) => ((((lon + 180) % 360) + 360) % 360) - 180;
  const initial = { lon: 113.1, lat: 13.0, zoom: 1 };
  const regions = [
    { id: 6, west: 74, north: 47, spanX: 79, spanY: 69, threshold: 0 },
    { id: 7, west: 96, north: 29, spanX: 36, spanY: 33, threshold: 1.28 },
    { id: 8, west: 106, north: 23, spanX: 18, spanY: 17, threshold: 2.6 },
  ];
  const labels = [
    [113.5, 13.2, '南　海', 'main'],
    [104.5, 25.8, '中 国', 'region'],
    [107.5, 15.95, '越 南', 'region'],
    [124.8, 12.3, '菲律宾', 'region'],
    [104.5, 12.8, '柬埔寨', 'region'],
    [102.2, 18.5, '老 挝', 'region'],
    [100.6, 15.1, '泰 国', 'region'],
    [114.3, 2.1, '婆罗洲', 'region'],
    [121, 23.6, '台湾岛', 'land'],
    [109.65, 19.25, '海南岛', 'land'],
    [101.6, 4.8, '马来半岛', 'land'],
    [99.6, 1.6, '苏门答腊岛', 'land'],
    [112, 16.6, '西沙群岛', 'sea'],
    [114.4, 9.1, '南沙群岛', 'sea'],
    [101.5, 9.2, '泰国湾', 'sea'],
    [128.1, 18.5, '菲律宾海', 'sea'],
    [119.13, 21.8, '巴士海峡', 'sea'],
    [121, 8.2, '苏禄海', 'sea'],
    [107.7, 19.85, '北部湾', 'sea'],
    [121.3, 16.2, '吕宋岛', 'land'],
    [117.5, 10, '巴拉望岛', 'land'],
    [124.7, 7.55, '棉兰老岛', 'land'],
    [107.5, -5, '爪哇海', 'sea'],
    [108.35, 2.75, '纳土纳群岛', 'land'],
    [113.3, 15.75, '中沙群岛', 'sea', 2.1],
    [118.9, 24.6, '台湾海峡', 'sea', 1.6],
    [110.2, 20.2, '琼州海峡', 'sea', 3],
    [121.95, 12.9, '锡布延海', 'sea', 2.4],
    [109.5, 18.25, '三亚', 'city', 1.5],
    [110.33, 20.02, '海口', 'city', 1.5],
    [113.27, 23.13, '广州', 'city', 1.6],
    [108.37, 22.82, '南宁', 'city', 1.5],
    [108.22, 16.06, '岘港', 'city', 1.6],
    [109.2, 12.24, '芽庄', 'city', 1.6],
    [106.7, 10.78, '胡志明市', 'city', 1.3],
    [103.82, 1.29, '新加坡', 'city', 1.3],
    [116.07, 5.98, '亚庇', 'city', 1.5],
    [110.35, 1.55, '古晋', 'city', 1.5],
    [118.74, 9.74, '普林塞萨港', 'city', 1.6],
    [123.9, 10.31, '宿务', 'city', 1.5],
    [120.3, 22.63, '高雄', 'city', 1.5],
    [118.09, 24.48, '厦门', 'city', 1.6],
    [114.17, 22.32, '香港', 'city', 2.4],
    [120.62, 16.41, '碧瑶', 'city', 2.3],
    [120.6, 18.2, '佬沃', 'city', 2.4],
    [120.28, 14.83, '苏比克湾', 'city', 3],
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
    uniform sampler2D overview, regional, detail;
    uniform vec4 extent0, extent1, extent2;
    uniform vec3 blend;
    uniform vec2 size;
    uniform vec2 center;
    uniform float scale;
    uniform float planar;
    const float PI=3.14159265;
    vec3 relief(vec3 base, sampler2D tex, vec2 location, vec4 extent, float opacity){
      vec2 uv=(location-extent.xy)/extent.zw;
      vec2 edge=min(uv,1.-uv);
      float weight=opacity*smoothstep(0.,.055,min(edge.x,edge.y));
      if(weight<=0.) return base;
      return mix(base,texture2D(tex,uv).rgb,weight);
    }
    void main(){
      vec2 p=pixel*size/(2.0*scale);
      float r=length(p);
      float lon=center.x;
      float lat=center.y;
      float depth=1.0;
      if(planar<0.5){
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
      vec2 location=vec2(mod(lon+PI,2.*PI)-PI,lat)*(180./PI);
      color=relief(color,overview,location,extent0,blend.x);
      color=relief(color,regional,location,extent1,blend.y);
      color=relief(color,detail,location,extent2,blend.z);
      float vignette=1.-.15*clamp(length(pixel)*.68,0.,1.);
      color*=vignette*(.76+.24*depth);
      if(planar<.5) color+=pow(1.-depth,5.)*vec3(.10,.29,.34);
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
      this.options = { terrain: true, grid: true, labels: true, coast: true };
      this.layers = regions.map((region) => ({ ...region }));
      this.coast = [];
      this.image = new Image();
      this.resize = this.resize.bind(this);
      // The regional relief can render without waiting for the global texture.
      try {
        this.gpu = this.setupGL();
      } catch (error) {
        console.warn('WebGL unavailable, using regional map.', error.message);
      }
      if (!this.gpu) this.enableSoftwareGlobe();
      this.image.addEventListener('load', () => {
        if (this.gpu) {
          const { gl } = this.gpu;
          gl.activeTexture(gl.TEXTURE0);
          gl.texImage2D(
            gl.TEXTURE_2D,
            0,
            gl.RGB,
            gl.RGB,
            gl.UNSIGNED_BYTE,
            this.image,
          );
        } else this.enableSoftwareGlobe();
        this.requestDraw();
      });
      const preview = new Image();
      preview.onload = () => {
        const base = this.layers[0];
        if (base.image) return;
        base.image = preview;
        base.preview = true;
        this.prepareLayer(base);
        this.requestDraw();
      };
      preview.fetchPriority = 'high';
      preview.src = './assets/preview.webp';
      this.image.fetchPriority = 'low';
      this.earth.addEventListener('webglcontextlost', (event) => {
        event.preventDefault();
        this.useSoftware();
      });
      this.image.src = './assets/earth.jpg';
      this.loadLayer(this.layers[0]);
      fetch('./assets/coast.json')
        .then((response) => response.json())
        .then((lines) => {
          this.coast = lines;
          this.requestDraw();
        })
        .catch(() => {
          this.options.coast = false;
          element.dispatchEvent(new Event('coastmissing'));
        });
      new ResizeObserver(this.resize).observe(element);
      this.bindControls();
      this.resize();
    }

    useSoftware() {
      this.gpu = null;
      this.enableSoftwareGlobe();
      for (const layer of this.layers) {
        layer.ready = false;
        if (layer.image) this.prepareLayer(layer);
      }
      this.requestDraw();
    }

    loadLayer(layer) {
      if (layer.loading || (layer.image && !layer.preview)) return;
      layer.loading = true;
      const image = new Image();
      image.decoding = 'async';
      image.onload = () => {
        layer.preview = false;
        layer.image = image;
        if (this.gpu || this.software) this.prepareLayer(layer);
        this.requestDraw();
      };
      image.onerror = () => {
        if (!layer.retried) {
          layer.retried = true;
          setTimeout(() => {
            layer.loading = false;
            this.loadLayer(layer);
          }, 1800);
        } else {
          layer.failed = true;
          this.requestDraw();
        }
      };
      image.src = './assets/relief-' + layer.id + '.webp';
    }

    prepareLayer(layer) {
      const { image } = layer;
      if (this.gpu) {
        const { gl } = this.gpu;
        gl.activeTexture(gl.TEXTURE0 + this.layers.indexOf(layer) + 1);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGB,
          gl.RGB,
          gl.UNSIGNED_BYTE,
          image,
        );
        gl.activeTexture(gl.TEXTURE0);
      } else if (this.software) {
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0);
        layer.pixels = context.getImageData(
          0,
          0,
          image.width,
          image.height,
        ).data;
        canvas.width = 0;
      }
      if (this.software) this.software.key = '';
      layer.ready = true;
    }

    layersForView() {
      const { zoom, lon, lat } = this.camera;
      return this.layers.map((layer) => {
        const { west, north, spanX, spanY, threshold } = layer;
        const margin = 30 / zoom;
        const visible =
          lon > west - margin &&
          lon < west + spanX + margin &&
          lat > north - spanY - margin &&
          lat < north + margin;
        if (!this.options.terrain || !visible || zoom < threshold) return 0;
        this.loadLayer(layer);
        return layer.ready
          ? clamp((zoom - threshold) * 3, 0, 1) * clamp((zoom - 0.28) * 3, 0, 1)
          : 0;
      });
    }

    forceFlat() {
      this.flat = true;
      this.element.dispatchEvent(new Event('mapfallback'));
      this.requestDraw();
    }

    enableSoftwareGlobe() {
      try {
        const source = document.createElement('canvas');
        source.width = this.image.naturalWidth || 2;
        source.height = this.image.naturalHeight || 1;
        const ctx = source.getContext('2d');
        if (this.image.naturalWidth)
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
      if (gl.getParameter(gl.MAX_TEXTURE_SIZE) < 3476) return null;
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
        1,
        1,
        0,
        gl.RGB,
        gl.UNSIGNED_BYTE,
        new Uint8Array([6, 22, 45]),
      );
      this.layers.forEach((layer, index) => {
        gl.activeTexture(gl.TEXTURE0 + index + 1);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGB,
          1,
          1,
          0,
          gl.RGB,
          gl.UNSIGNED_BYTE,
          new Uint8Array(3),
        );
        gl.uniform1i(
          gl.getUniformLocation(
            program,
            ['overview', 'regional', 'detail'][index],
          ),
          index + 1,
        );
        gl.uniform4f(
          gl.getUniformLocation(program, 'extent' + index),
          layer.west,
          layer.north,
          layer.spanX,
          -layer.spanY,
        );
      });
      gl.activeTexture(gl.TEXTURE0);
      return {
        gl,
        uniforms: Object.fromEntries(
          ['size', 'center', 'scale', 'planar', 'blend'].map((key) => [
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
      return Math.min(this.width / 0.49, this.height / 0.55) * this.camera.zoom;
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

    unproject(px, py) {
      const x = (px - this.width / 2) / this.scale;
      const y = (this.height / 2 - py) / this.scale;
      const focus = this.camera.lat * RAD;
      if (this.flat) {
        const lat = this.camera.lat + y / RAD;
        return Math.abs(lat) > 90
          ? null
          : [
              wrap(
                this.camera.lon + x / (RAD * Math.max(0.28, Math.cos(focus))),
              ),
              lat,
            ];
      }
      if (x * x + y * y > 1) return null;
      const z = Math.sqrt(1 - x * x - y * y);
      const lat = Math.asin(
        clamp(z * Math.sin(focus) + y * Math.cos(focus), -1, 1),
      );
      const delta = Math.atan2(x, z * Math.cos(focus) - y * Math.sin(focus));
      return [wrap(this.camera.lon + delta / RAD), lat / RAD];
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
      this.weights = this.layersForView();
      const base = this.layers[0];
      const status = this.element.querySelector('#map-loading');
      status.hidden =
        !!(this.gpu || this.software || this.flat) &&
        (!this.options.terrain || base.ready);
      if (!status.hidden)
        status.textContent = base.failed
          ? '地形暂不可用，已切换到底图'
          : '正在加载地图…';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      if (this.gpu) {
        const { gl, uniforms } = this.gpu;
        gl.viewport(0, 0, this.earth.width, this.earth.height);
        gl.uniform2f(uniforms.size, width, height);
        gl.uniform2f(uniforms.center, lon * RAD, lat * RAD);
        gl.uniform1f(uniforms.scale, scale);
        gl.uniform1f(uniforms.planar, Number(this.flat));
        gl.uniform3fv(uniforms.blend, this.weights);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (!this.software && this.flat && this.image.naturalWidth) {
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
      if (this.options.grid) this.drawGrid();
      if (this.options.coast) this.drawCoast();
      const obstacles = this.onFrame();
      if (this.options.labels) this.drawLabels(obstacles);
    }

    drawSoftwareGlobe() {
      const { width, height, camera, scale, ctx, software } = this;
      const { canvas, texture } = software;
      const moving = performance.now() - this.lastMove < 120;
      const key = [
        width,
        height,
        camera.lon,
        camera.lat,
        scale,
        this.flat,
        moving,
        ...this.weights,
      ].join('/');
      if (moving) {
        clearTimeout(this.refine);
        this.refine = setTimeout(() => this.requestDraw(), 150);
      }
      if (software.key !== key) {
        const ratio = Math.min(
          this.dpr,
          Math.sqrt((moving ? 145000 : 1550000) / (width * height)),
        );
        const layers = this.layers.filter(
          (layer, i) => this.weights[i] && layer.pixels,
        );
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
            if (!this.flat && radiusSquared > 1) {
              const glow = 48 * Math.exp((1 - Math.sqrt(radiusSquared)) * 39);
              data[index] = 6 + glow * 0.31;
              data[index + 1] = 14 + glow * 0.73;
              data[index + 2] = 23 + glow;
            } else {
              const z = this.flat ? 1 : Math.sqrt(1 - radiusSquared);
              const lat = this.flat
                ? clamp(focus + y, -Math.PI / 2, Math.PI / 2)
                : Math.asin(clamp(z * sinFocus + y * cosFocus, -1, 1));
              const lon = this.flat
                ? x / Math.max(0.28, cosFocus)
                : Math.atan2(x, z * cosFocus - y * sinFocus);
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
              const longitude = wrap(camera.lon + lon / RAD);
              for (const layer of layers) {
                const u = (longitude - layer.west) / layer.spanX;
                const v = (layer.north - lat / RAD) / layer.spanY;
                const edge = Math.min(u, v, 1 - u, 1 - v);
                if (edge <= 0) continue;
                const opacity =
                  this.weights[layer.id - 6] * Math.min(1, edge / 0.055);
                const pos =
                  4 *
                  (Math.floor(v * layer.image.height) * layer.image.width +
                    Math.floor(u * layer.image.width));
                for (let channel = 0; channel < 3; channel++) {
                  const old = data[index + channel];
                  data[index + channel] =
                    old + opacity * (layer.pixels[pos + channel] * light - old);
                }
              }
            }
            data[index + 3] = 255;
          }
        }
        surface.putImageData(image, 0, 0);
        software.key = key;
      }
      ctx.drawImage(canvas, 0, 0, width, height);
    }

    drawCoast() {
      const { ctx, camera, width, height } = this;
      if (camera.zoom < 0.48) return;
      const range = Math.max(width, height) / this.scale / RAD;
      ctx.beginPath();
      for (const [west, south, segments] of this.coast) {
        if (
          Math.abs(south + 1.5 - camera.lat) > range + 3 ||
          Math.abs(wrap(west + 1.5 - camera.lon)) >
            range / Math.max(0.2, Math.cos(camera.lat * RAD)) + 4
        )
          continue;
        for (const segment of segments) {
          let previous = null;
          for (let i = 0; i < segment.length; i += 2) {
            const p = this.point(segment[i] / 10000, segment[i + 1] / 10000);
            if (!p) {
              previous = null;
              continue;
            }
            if (!previous || Math.abs(p[0] - previous[0]) > width / 2)
              ctx.moveTo(...p);
            else ctx.lineTo(...p);
            previous = p;
          }
        }
      }
      ctx.lineJoin = 'round';
      ctx.lineWidth = camera.zoom > 3 ? 1.1 : 0.74;
      ctx.strokeStyle = this.options.terrain ? '#9bebe0b3' : '#bceed9a6';
      ctx.stroke();
    }

    drawGrid() {
      const { ctx, width, height } = this;
      const spacing =
        this.camera.zoom > 7
          ? 0.5
          : this.camera.zoom > 3.8
            ? 1
            : this.camera.zoom > 2.3
              ? 2
              : this.camera.zoom > 0.66
                ? 5
                : 15;
      ctx.lineWidth = 0.7;
      ctx.strokeStyle = '#d2f6f429';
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
      if (this.camera.zoom > 2) {
        const delta = (Math.max(width, height) / this.scale / RAD) * 1.35;
        const lonRange = delta / Math.max(0.2, Math.cos(this.camera.lat * RAD));
        const west =
          Math.floor((this.camera.lon - lonRange) / spacing) * spacing;
        const south = Math.max(
          -90,
          Math.floor((this.camera.lat - delta) / spacing) * spacing,
        );
        const east = this.camera.lon + lonRange;
        const north = Math.min(90, this.camera.lat + delta);
        for (let lon = west; lon <= east; lon += spacing)
          line(
            Array.from({ length: 41 }, (_, i) => [
              lon,
              south + ((north - south) * i) / 40,
            ]),
          );
        for (let lat = south; lat <= north; lat += spacing)
          line(
            Array.from({ length: 51 }, (_, i) => [
              west + ((east - west) * i) / 50,
              lat,
            ]),
          );
        ctx.setLineDash([]);
        return;
      }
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

    drawLabels(obstacles) {
      const { ctx, width, height } = this;
      if (this.camera.zoom < 0.46) return;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      const compact = width < 550;
      for (const [lon, lat, label, type, threshold = 0] of labels) {
        if (this.camera.zoom < threshold) continue;
        const point = this.point(lon, lat);
        if (!point) continue;
        const [x, y] = point;
        const main = type === 'main';
        const region = type === 'region';
        const size = main
          ? compact
            ? 19
            : 26
          : region
            ? compact
              ? 12
              : 15
            : compact
              ? 10
              : 12;
        ctx.font =
          (region ? '600 ' : main ? '500 ' : '450 ') +
          size +
          'px "PingFang SC",system-ui,sans-serif';
        const half = ctx.measureText(label).width / 2 + 5;
        const above = size * 0.68;
        if (x - half < 1 || x + half > width || y < 60 || y > height - 67)
          continue;
        if (
          obstacles.some(
            ([cx, cy, w, h]) =>
              Math.abs(cx - x) < w + half && Math.abs(cy - y) < h + above,
          )
        )
          continue;
        obstacles.push([x, y, half, above]);
        ctx.lineWidth = main ? 3 : 2.6;
        ctx.strokeStyle = main ? '#0c263e73' : '#061929a1';
        ctx.fillStyle = main
          ? '#c1edffc2'
          : region
            ? '#f4f5dff2'
            : type === 'sea'
              ? '#c2e8f4cf'
              : '#e2eee8ea';
        ctx.strokeText(label, x, y);
        ctx.fillText(label, x, y);
      }
      ctx.restore();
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
        this.lastMove = now;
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

    zoom(factor, px = this.width / 2, py = this.height / 2) {
      this.lastMove = performance.now();
      const anchor = this.unproject(px, py);
      cancelAnimationFrame(this.flight);
      this.camera.zoom = clamp(this.camera.zoom * factor, 0.15, 15);
      if (anchor) {
        for (let i = 0; i < 3; i++) {
          const after = this.unproject(px, py);
          if (!after) break;
          this.camera.lon = wrap(this.camera.lon + wrap(anchor[0] - after[0]));
          this.camera.lat = clamp(
            this.camera.lat + anchor[1] - after[1],
            -85,
            85,
          );
        }
      }
      this.requestDraw();
    }

    move(dx, dy) {
      this.lastMove = performance.now();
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
          const rect = element.getBoundingClientRect();
          if (oldDistance > 4)
            this.zoom(
              Math.hypot(after[0] - other[0], after[1] - other[1]) /
                oldDistance,
              (other[0] + after[0]) / 2 - rect.left,
              (other[1] + after[1]) / 2 - rect.top,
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
          const rect = element.getBoundingClientRect();
          this.zoom(
            Math.exp(-clamp(event.deltaY, -190, 190) * 0.002),
            event.clientX - rect.left,
            event.clientY - rect.top,
          );
        },
        { passive: false },
      );
      element.addEventListener('dblclick', (event) => {
        const rect = element.getBoundingClientRect();
        if (!event.target.closest('button'))
          this.zoom(1.8, event.clientX - rect.left, event.clientY - rect.top);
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
