(() => {
  const catalog = window.ATLAS_CATALOG;
  const events = catalog.events;
  const categories = {
    security: ['海上动态', '#ffac69'],
    diplomacy: ['外交政策', '#58e3d0'],
    energy: ['能源矿产', '#aedc83'],
    infrastructure: ['产业基建', '#7bbdff'],
    politics: ['政局变化', '#d6a3ff'],
  };
  const evidenceLabels = {
    confirmed: '日报列为事实',
    stated: '当事方说法',
    reported: '媒体报道',
  };
  const $ = (id) => document.getElementById(id);
  const controls = Object.fromEntries(
    [
      'coverage',
      'about',
      'about-dialog',
      'about-coverage',
      'map-summary',
      'map-coordinate',
      'markers',
      'legend',
      'globe',
      'flat',
      'zoom-in',
      'zoom-out',
      'home',
      'search',
      'region',
      'evidence',
      'clear',
      'result-count',
      'detail',
      'events',
      'list-label',
      'sort',
      'export',
      'histogram',
      'scrubber',
      'active-date',
      'time-ticks',
      'play',
      'all-time',
    ].map((id) => [id, $(id)]),
  );
  const day = 86400000;
  const dates = events.map((item) => item.date).sort();
  const minimum = dates[0];
  const maximum = catalog.metadata.briefDates.at(-1);
  const origin = Date.parse(minimum);
  const last = (Date.parse(maximum) - origin) / day;
  const formatDate = (index) =>
    new Date(origin + index * day).toISOString().slice(0, 10);
  const shortDate = (date) => date.slice(5).replace('-', '.');
  const entryFromLocation = () =>
    events.find((item) => location.hash === '#event=' + item.id);
  let selected = entryFromLocation() || events[0];
  let category = '';
  let cursor = null;
  let singleDay = false;
  let visible = events;
  let clusterIds = null;
  let ascending = false;
  let timer = null;
  const markerButtons = new Map();

  const node = (tag, className, text) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  };
  const button = (className, text) => {
    const el = node('button', className, text);
    el.type = 'button';
    return el;
  };
  const externalLink = ({ label, url }) => {
    const el = node('a', '', label + ' ↗');
    el.href = url;
    el.target = '_blank';
    el.rel = 'noreferrer noopener';
    return el;
  };
  const archive = document.querySelector('.archive');
  const map = new window.AtlasMap($('map'), drawMarkers);

  const panel = $('layer-menu');
  const atlas = document.querySelector('.atlas');
  function layers(open) {
    panel.hidden = !open;
    $('layers').setAttribute('aria-expanded', String(open));
  }
  $('layers').onclick = () => layers(panel.hidden);
  document.addEventListener('pointerdown', (event) => {
    if (!panel.hidden && !event.target.closest('#layer-menu,#layers'))
      layers(false);
  });
  function expand(enabled) {
    document.body.classList.toggle('expanded', enabled);
    $('expand').setAttribute('aria-pressed', String(enabled));
    const name = enabled ? '退出全屏' : '全屏地图';
    $('expand').title = name;
    $('expand').setAttribute('aria-label', name);
    if (!enabled) atlas.scrollIntoView({ block: 'nearest' });
  }
  $('expand').onclick = () =>
    expand(!document.body.classList.contains('expanded'));
  function setTerrain(enabled) {
    map.options.terrain = enabled;
    $('terrain').setAttribute('aria-pressed', String(enabled));
    $('satellite').setAttribute('aria-pressed', String(!enabled));
    panel.querySelector('.depth-key').hidden = !enabled;
    map.requestDraw();
  }
  $('terrain').onclick = () => setTerrain(true);
  $('satellite').onclick = () => setTerrain(false);
  for (const [id, option] of [
    ['graticule', 'grid'],
    ['labels', 'labels'],
    ['coast', 'coast'],
  ]) {
    $(id).onchange = () => {
      map.options[option] = $(id).checked;
      map.requestDraw();
    };
  }
  $('map').addEventListener('coastmissing', () => {
    $('coast').checked = false;
    $('coast').disabled = true;
  });
  $('credits').onclick = () => {
    $('about-dialog').showModal();
  };
  $('back-map').onclick = () => atlas.scrollIntoView({ block: 'start' });
  const radius = 6371.0088;
  const radians = Math.PI / 180;
  const ruler = $('ruler');
  const measureHint = document.querySelector('.measure-hint');
  let measuring = false,
    points = [],
    press = null;
  function measure(enabled) {
    measuring = enabled;
    points = [];
    measureHint.hidden = !enabled;
    $('measure').setAttribute('aria-pressed', String(enabled));
    $('measure-text').textContent = '在地图上点选起点';
    atlas.classList.toggle('measuring', enabled);
    map.requestDraw();
  }
  $('measure').onclick = () => measure(!measuring);
  $('measure-end').onclick = () => measure(false);
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || $('about-dialog').open) return;
    if (!panel.hidden) layers(false);
    else if (measuring) measure(false);
    else if (document.body.classList.contains('expanded')) expand(false);
  });
  const cartesian = ([lon, lat]) => [
    Math.cos(lat * radians) * Math.cos(lon * radians),
    Math.cos(lat * radians) * Math.sin(lon * radians),
    Math.sin(lat * radians),
  ];
  function drawRuler() {
    if (ruler.width !== map.grid.width || ruler.height !== map.grid.height) {
      ruler.width = map.grid.width;
      ruler.height = map.grid.height;
    }
    const ctx = ruler.getContext('2d');
    ctx.setTransform(map.dpr, 0, 0, map.dpr, 0, 0);
    ctx.clearRect(0, 0, map.width, map.height);
    if (!points.length) return;
    if (points.length === 2) {
      const [start, end] = points.map(cartesian);
      const angle = Math.acos(
        Math.max(
          -1,
          Math.min(
            1,
            start.reduce((sum, value, i) => sum + value * end[i], 0),
          ),
        ),
      );
      const distance = radius * angle;
      $('measure-text').textContent =
        distance.toFixed(1) +
        ' 公里 · ' +
        (distance / 1.852).toFixed(1) +
        ' 海里';
      let last = null;
      ctx.beginPath();
      for (let step = 0; step <= 100; step++) {
        const t = step / 100;
        const [x, y, z] = start.map(
          (value, i) =>
            value * Math.sin((1 - t) * angle) + end[i] * Math.sin(t * angle),
        );
        const p =
          angle < 1e-7
            ? map.point(...points[0])
            : map.point(
                Math.atan2(y, x) / radians,
                Math.atan2(z, Math.hypot(x, y)) / radians,
              );
        if (p) {
          if (!last || Math.abs(last[0] - p[0]) > map.width / 2)
            ctx.moveTo(...p);
          else ctx.lineTo(...p);
        }
        last = p;
      }
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#091824bb';
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffdc84';
      ctx.setLineDash([7, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    for (const point of points) {
      const p = map.point(...point);
      if (!p) continue;
      ctx.beginPath();
      ctx.arc(...p, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#ffde88';
      ctx.fill();
      ctx.strokeStyle = '#0c2032';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  $('map').addEventListener('pointerdown', (event) => {
    press =
      measuring && event.isPrimary && event.button === 0
        ? [event.clientX, event.clientY]
        : null;
  });
  $('map').addEventListener('pointerup', (event) => {
    if (
      !measuring ||
      !press ||
      Math.hypot(press[0] - event.clientX, press[1] - event.clientY) > 5
    )
      return;
    press = null;
    const rect = $('map').getBoundingClientRect();
    const location = map.unproject(
      event.clientX - rect.left,
      event.clientY - rect.top,
    );
    if (!location) return;
    if (points.length === 2) points = [];
    points.push(location);
    $('measure-text').textContent = '点选终点';
    map.requestDraw();
  });
  const coordinate = (value, pos, neg) =>
    Math.abs(value).toFixed(2) + '°' + (value < 0 ? neg : pos);
  function showCoord([lon, lat], label) {
    $('map-coordinate').textContent =
      label +
      ' ' +
      coordinate(lat, 'N', 'S') +
      '  ' +
      coordinate(lon, 'E', 'W');
  }
  $('map').addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || event.buttons) return;
    const rect = $('map').getBoundingClientRect();
    const pos = map.unproject(
      event.clientX - rect.left,
      event.clientY - rect.top,
    );
    if (pos) showCoord(pos, '指针');
  });
  $('map').addEventListener('pointerleave', () =>
    showCoord([map.camera.lon, map.camera.lat], '中心'),
  );

  function drawInstruments() {
    const kilometers = (radius * 76) / map.scale;
    const unit = 10 ** Math.floor(Math.log10(kilometers));
    const length =
      [5, 2, 1].find((factor) => factor * unit <= kilometers) * unit;
    $('distance').textContent = length + ' km';
    $('distance').style.setProperty(
      '--bar-width',
      (length * map.scale) / radius + 'px',
    );
    showCoord([map.camera.lon, map.camera.lat], '中心');
    drawRuler();
  }

  function markerRing(items) {
    const stops = [];
    let offset = 0;
    for (const [key, [, color]] of Object.entries(categories)) {
      const count = items.filter((item) => item.category === key).length;
      if (!count) continue;
      const end = offset + (360 * count) / items.length;
      stops.push(color + ' ' + offset + 'deg ' + end + 'deg');
      offset = end;
    }
    return 'conic-gradient(' + stops.join(',') + ')';
  }

  function setMode(flat) {
    map.setMode(flat);
    controls.globe.setAttribute('aria-pressed', String(!map.flat));
    controls.flat.setAttribute('aria-pressed', String(map.flat));
    $('map').setAttribute(
      'aria-label',
      (map.flat ? '平面地图' : '地球视图') + '。方向键平移，加号和减号缩放。',
    );
  }
  $('map').addEventListener('mapfallback', () => {
    setMode(true);
    controls.globe.disabled = true;
    controls.globe.title = '此浏览器使用平面地图模式';
  });
  controls.globe.addEventListener('click', () => setMode(false));
  controls.flat.addEventListener('click', () => setMode(true));
  controls['zoom-in'].addEventListener('click', () => map.zoom(1.37));
  controls['zoom-out'].addEventListener('click', () => map.zoom(1 / 1.37));
  controls.home.addEventListener('click', () => {
    map.reset();
    clusterIds = null;
    update();
  });

  function filterText(item) {
    return [
      item.title,
      item.summary,
      item.place,
      item.region,
      item.date,
      item.brief,
      categories[item.category][0],
      evidenceLabels[item.evidence],
      ...item.sources.map((source) => source.label),
    ]
      .join(' ')
      .toLowerCase();
  }

  function candidates() {
    const terms = controls.search.value
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    return events.filter(
      (item) =>
        (!category || item.category === category) &&
        (!controls.region.value || item.region === controls.region.value) &&
        (!controls.evidence.value ||
          item.evidence === controls.evidence.value) &&
        terms.every((term) => filterText(item).includes(term)),
    );
  }

  function update() {
    const matched = candidates();
    controls.play.disabled = !matched.length;
    const cutoff = cursor === null ? maximum : formatDate(cursor);
    visible = matched.filter((item) =>
      singleDay && cursor !== null ? item.date === cutoff : item.date <= cutoff,
    );
    if (selected && !visible.includes(selected)) {
      selected = null;
      if (location.hash.startsWith('#event='))
        history.replaceState(null, '', location.pathname + location.search);
    }
    if (clusterIds) {
      const retained = visible.filter((item) => clusterIds.has(item.id));
      clusterIds = retained.length
        ? new Set(retained.map((item) => item.id))
        : null;
    }
    const shown = listItems();
    controls['result-count'].textContent = shown.length + ' 条事件';
    controls.export.disabled = !shown.length;
    $('fit').disabled = !shown.length;
    controls['map-summary'].textContent =
      visible.length +
      ' 条事件　/　' +
      catalog.metadata.briefDates.length +
      ' 份日报';
    controls['list-label'].textContent = clusterIds
      ? '当前热点 · ' + shown.length + ' 条'
      : ascending
        ? '最早事件'
        : '最新事件';
    controls.legend
      .querySelectorAll('button')
      .forEach((el) =>
        el.setAttribute(
          'aria-pressed',
          String(el.dataset.category === category),
        ),
      );
    controls.events.replaceChildren();
    const list = ascending ? [...shown].reverse() : shown;
    if (!list.length)
      controls.events.append(
        node(
          'p',
          'empty',
          '当前筛选没有匹配的事件。可以调整关键词、地区或时间。',
        ),
      );
    if (clusterIds) {
      const restore = button('text-button', '返回全部匹配事件');
      restore.addEventListener('click', () => {
        clusterIds = null;
        update();
        controls['list-label'].focus();
      });
      controls.events.append(restore);
    }
    for (const item of list) {
      const card = button('event');
      card.dataset.id = item.id;
      card.setAttribute('aria-current', String(selected === item));
      card.style.setProperty('--dot', categories[item.category][1]);
      const wrapper = node('span');
      wrapper.append(
        node('h3', '', item.title),
        node('p', '', item.place + ' · ' + evidenceLabels[item.evidence]),
      );
      const time = node('time', '', shortDate(item.date));
      time.dateTime = item.date;
      card.append(node('i', 'event-dot'), wrapper, time);
      card.addEventListener('click', () =>
        select(item, { zoom: true, show: true }),
      );
      controls.events.append(card);
    }
    drawDetail();
    drawTimeline(matched);
    map.requestDraw();
  }

  function select(item, { zoom = false, show = false, write = true } = {}) {
    if (show) {
      stop();
      if (document.body.classList.contains('expanded')) expand(false);
    }
    selected = item;
    if (write) history.replaceState(null, '', '#event=' + item.id);
    if (zoom) {
      map.flyTo(item.lon, item.lat, Math.max(map.camera.zoom, 1.65));
    }
    update();
    if (show) revealArchive();
  }

  function revealArchive() {
    const target = selected
      ? controls.detail.querySelector('h3')
      : $('results-heading');
    if (!target) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (matchMedia('(max-width:730px)').matches)
      target.scrollIntoView({
        behavior: reduced ? 'instant' : 'smooth',
        block: 'center',
      });
    else archive.scrollTo({ top: 0, behavior: reduced ? 'instant' : 'smooth' });
    target.focus({ preventScroll: true });
  }

  function drawDetail() {
    $('back-map').hidden = !selected;
    controls.detail.hidden = !selected;
    controls.detail.replaceChildren();
    if (!selected) return;
    const item = selected;
    const close = button('close quiet', '×');
    close.setAttribute('aria-label', '关闭事件详情');
    close.addEventListener('click', () => {
      selected = null;
      history.replaceState(null, '', location.pathname + location.search);
      update();
      (
        controls.events.querySelector('[data-id="' + item.id + '"]') ||
        $('results-heading')
      ).focus({ preventScroll: true });
    });
    const heading = node('div', 'detail-header');
    const cat = node('span', 'tag', categories[item.category][0]);
    cat.style.color = categories[item.category][1];
    heading.append(cat, node('span', 'tag', evidenceLabels[item.evidence]));
    const title = node('h3', '', item.title);
    title.tabIndex = -1;
    const when = node(
      'div',
      'detail-date',
      item.date + ' · 日报 ' + shortDate(item.brief),
    );
    const locationLabel = node(
      'p',
      'precision',
      item.place + ' · ' + item.precision,
    );
    const paths = node('div', 'sources');
    for (const source of item.sources) paths.append(externalLink(source));
    const peers = events.filter(
      (event) => event.series === item.series && event !== item,
    );
    controls.detail.append(
      close,
      heading,
      title,
      when,
      node('p', '', item.summary),
      locationLabel,
      paths,
    );
    const actions = node('div', 'detail-actions');
    const locate = button('', '地图定位');
    locate.addEventListener('click', () => {
      map.flyTo(item.lon, item.lat, Math.max(map.camera.zoom, 3));
      atlas.scrollIntoView({ block: 'nearest' });
    });
    const copy = button('', '复制链接');
    copy.addEventListener('click', async () => {
      const url = new URL(location.href);
      url.hash = 'event=' + item.id;
      try {
        await navigator.clipboard.writeText(url.href);
        copy.textContent = '已复制';
        setTimeout(() => {
          copy.textContent = '复制链接';
        }, 1800);
      } catch {
        const field = node('input');
        field.readOnly = true;
        field.value = url.href;
        field.setAttribute('aria-label', '事件链接');
        actions.replaceChildren(field);
        field.select();
      }
    });
    actions.append(locate, copy);
    controls.detail.append(actions);
    if (peers.length) {
      const related = node('div', 'related');
      related.append(node('span', '', '同一议题'));
      for (const peer of [...peers].reverse()) {
        const go = button('', shortDate(peer.date));
        go.title = peer.title;
        go.setAttribute('aria-label', peer.date + ' ' + peer.title);
        go.addEventListener('click', () => {
          resetFilters();
          select(peer, { zoom: true, show: true });
        });
        related.append(go);
      }
      controls.detail.append(related);
    }
  }

  function drawMarkers() {
    const { width, height } = map;
    if (!width || !height) return [];
    const groups = [];
    const exclusions = [
      [92, 39, 90, 35],
      [width - 100, 36, 99, 31],
      [width - 32, height - 166, 24, 81],
      [145, height - (width < 550 ? 59 : 69), 146, 13],
    ];
    const clusterDistance = width < 550 ? 35 : 39;
    const items = selected
      ? [selected, ...visible.filter((item) => item !== selected)]
      : visible;
    for (const item of items) {
      const p = map.point(item.lon, item.lat);
      if (
        !p ||
        p[0] < 14 ||
        p[0] > width - 14 ||
        p[1] < 15 ||
        p[1] > height - 53 ||
        exclusions.some(
          ([cx, cy, w, h]) =>
            Math.abs(cx - p[0]) < w + 12 && Math.abs(cy - p[1]) < h + 12,
        )
      )
        continue;
      const group = groups.find(
        (other) => Math.hypot(p[0] - other.x, p[1] - other.y) < clusterDistance,
      );
      if (group) group.items.push(item);
      else groups.push({ x: p[0], y: p[1], items: [item] });
    }
    const keep = new Set();
    const obstacles = groups.map(({ x, y, items }) => [
      x,
      y,
      items.length > 1 ? 18 : 11,
      items.length > 1 ? 18 : 11,
    ]);
    const small = width < 550;
    obstacles.push(...exclusions);
    const { ctx } = map;
    ctx.save();
    ctx.font =
      '600 ' + (small ? 11 : 12) + 'px "PingFang SC", system-ui, sans-serif';
    for (const { x, y, items: hits } of groups) {
      const primary = hits[0];
      const key = hits
        .map((item) => item.id)
        .sort()
        .join(',');
      keep.add(key);
      let marker = markerButtons.get(key);
      if (!marker) {
        marker = button('marker');
        marker.addEventListener('pointerdown', (event) =>
          event.stopPropagation(),
        );
        marker.addEventListener('click', () => {
          if (hits.length === 1) {
            clusterIds = null;
            select(primary, { show: true });
          } else {
            clusterIds = new Set(hits.map((item) => item.id));
            select(hits.includes(selected) ? selected : hits[0], {
              show: true,
            });
          }
        });
        controls.markers.append(marker);
        markerButtons.set(key, marker);
      }
      const active = hits.includes(selected);
      marker.classList.toggle(
        'fresh',
        cursor !== null &&
          hits.some((item) => item.date === formatDate(cursor)),
      );
      marker.style.setProperty('--dot', categories[primary.category][1]);
      if (!marker.dataset.ready) {
        marker.style.setProperty('--ring', markerRing(hits));
        marker.dataset.ready = 'true';
      }
      marker.title =
        hits.length === 1
          ? primary.title
          : primary.place + '附近 · ' + hits.length + ' 条，点击查看';
      marker.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-50%)`;
      marker.classList.toggle('single', hits.length === 1);
      marker.setAttribute('aria-current', String(active));
      marker.setAttribute(
        'aria-label',
        hits.length === 1
          ? primary.title
          : primary.place + '附近 ' + hits.length + ' 条事件',
      );
      if (!marker.firstChild) {
        marker.append(
          node('span', 'count', hits.length === 1 ? '' : String(hits.length)),
        );
      }
      const name = primary.place
        .replace('卡马里内斯北省 Mercedes', '梅赛德斯')
        .replace('马来西亚东海岸铁路走廊', '东海岸铁路')
        .replace('西内格罗斯省卡瓦延近海', '西内格罗斯')
        .replace('附近', '');
      const textWidth = ctx.measureText(name).width + 12;
      const gap = hits.length > 1 ? 22 : 13;
      let placed = false;
      if (
        map.options.labels &&
        (active ||
          (map.camera.zoom >= 0.78 &&
            (!small || hits.length > 1 || map.camera.zoom >= 1.6)))
      ) {
        const shift = textWidth / 2 + gap;
        const sign = x > width * 0.7 ? -1 : 1;
        const options = [
          [sign * shift, 0],
          [-sign * shift, 0],
          [0, -gap - 10],
          [0, gap + 10],
        ];
        for (const [dx, dy] of options) {
          const cx = x + dx,
            cy = y + dy;
          if (
            cx < textWidth / 2 + 6 ||
            cx > width - textWidth / 2 - 6 ||
            cy < 23 ||
            cy > height - 67
          )
            continue;
          if (
            obstacles.some(
              ([a, b, w, h]) =>
                Math.abs(cx - a) < w + textWidth / 2 &&
                Math.abs(cy - b) < h + 9,
            )
          )
            continue;
          obstacles.push([cx, cy, textWidth / 2 + 2, 11]);
          let caption = marker.querySelector('.marker-caption');
          if (!caption) {
            caption = node('span', 'marker-caption');
            marker.append(caption);
          }
          if (caption.textContent !== name) caption.textContent = name;
          caption.style.transform =
            'translate(-50%,-50%) translate(' + dx + 'px,' + dy + 'px)';
          placed = true;
          break;
        }
      }
      if (!placed) marker.querySelector('.marker-caption')?.remove();
    }
    ctx.restore();
    for (const [key, marker] of markerButtons) {
      if (!keep.has(key)) {
        marker.remove();
        markerButtons.delete(key);
      }
    }
    drawInstruments();
    return obstacles;
  }

  function drawTimeline(matched) {
    const days = new Map();
    for (const item of matched)
      days.set(item.date, (days.get(item.date) || 0) + 1);
    const peak = Math.max(1, ...days.values());
    controls.histogram.replaceChildren(
      ...Array.from({ length: last + 1 }, (_, index) => {
        const date = formatDate(index);
        const tick = node(
          'i',
          index === cursor
            ? 'today'
            : cursor !== null && index > cursor
              ? 'future'
              : '',
        );
        tick.title = shortDate(date) + ' · ' + (days.get(date) || 0) + ' 条';

        tick.style.height =
          (days.has(date) ? 3 + (19 * days.get(date)) / peak : 2) + 'px';
        return tick;
      }),
    );
    $('day-mode').setAttribute('aria-pressed', String(singleDay));
    $('day-mode').textContent = singleDay ? '单日 ⇄' : '累计 ⇄';
    controls.scrubber.value = cursor ?? last;
    controls.scrubber.setAttribute(
      'aria-valuetext',
      cursor === null
        ? '全部时间'
        : formatDate(cursor) + (singleDay ? ' 当日' : '及之前'),
    );
    controls['active-date'].textContent =
      cursor === null ? '全部时间' : formatDate(cursor);
    controls['all-time'].setAttribute('aria-pressed', String(cursor === null));
  }

  function stop() {
    clearInterval(timer);
    timer = null;
    controls.play.textContent = '▶';
    controls.play.setAttribute('aria-label', '播放时间轴');
    controls.play.title = '播放时间轴';
  }

  function resetFilters() {
    stop();
    cursor = null;
    singleDay = false;
    category = '';
    clusterIds = null;
    controls.search.value = '';
    controls.region.value = '';
    controls.evidence.value = '';
  }

  function listItems() {
    return clusterIds
      ? visible.filter((item) => clusterIds.has(item.id))
      : visible;
  }
  function fitRows(rows) {
    if (!rows.length) return;
    const lons = rows.map((item) => item.lon);
    const lats = rows.map((item) => item.lat);
    const lon = (Math.max(...lons) + Math.min(...lons)) / 2;
    const lat = (Math.max(...lats) + Math.min(...lats)) / 2;
    const dx = Math.max(...lons) - Math.min(...lons);
    const dy = Math.max(...lats) - Math.min(...lats);
    const scale =
      Math.min(
        (map.width - 125) / Math.max(1, dx),
        (map.height - 205) / Math.max(1, dy),
      ) / radians;
    map.flyTo(
      lon,
      lat,
      Math.max(0.18, Math.min(3.4, (scale * map.camera.zoom) / map.scale)),
    );
  }
  $('fit').onclick = () => {
    fitRows(listItems());
    atlas.scrollIntoView({ block: 'nearest' });
  };
  $('day-mode').onclick = () => {
    stop();
    singleDay = !singleDay;
    clusterIds = null;
    if (cursor === null)
      cursor = (Date.parse(candidates()[0]?.date ?? maximum) - origin) / day;
    update();
  };
  controls.histogram.onclick = (event) => {
    const bounds = controls.histogram.getBoundingClientRect();
    const fraction = (event.clientX - bounds.left - 6) / (bounds.width - 12);
    stop();
    cursor = Math.min(last, Math.max(0, Math.round(fraction * last)));
    clusterIds = null;
    update();
  };
  controls.scrubber.max = last;
  controls.scrubber.addEventListener('input', () => {
    stop();
    clusterIds = null;
    cursor = Number(controls.scrubber.value);
    update();
  });
  controls['all-time'].addEventListener('click', () => {
    stop();
    cursor = null;
    singleDay = false;
    clusterIds = null;
    update();
  });
  controls.play.addEventListener('click', () => {
    if (timer) {
      stop();
      return;
    }
    const days = candidates().map(
      (item) => (Date.parse(item.date) - origin) / day,
    );
    if (!days.length) return;
    fitRows(candidates());
    const firstDay = Math.min(...days);
    const lastDay = Math.max(...days);
    if (cursor === null || cursor >= lastDay || cursor < firstDay)
      cursor = firstDay;
    clusterIds = null;
    controls.play.textContent = 'Ⅱ';
    controls.play.setAttribute('aria-label', '暂停时间轴');
    controls.play.title = '暂停时间轴';
    update();
    timer = setInterval(() => {
      const next = days.filter((index) => index > cursor);
      cursor = next.length ? Math.min(...next) : lastDay;
      update();
      if (cursor >= lastDay) stop();
    }, 580);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
  });
  controls['time-ticks'].append(
    ...[0, 0.25, 0.5, 0.75, 1].map((fraction) =>
      node('span', '', shortDate(formatDate(Math.round(last * fraction)))),
    ),
  );
  controls.sort.addEventListener('click', () => {
    ascending = !ascending;
    controls.sort.textContent = ascending ? '时间 ↑' : '时间 ↓';
    controls.sort.setAttribute('aria-pressed', String(ascending));
    update();
  });
  controls.export.addEventListener('click', () => {
    const rows = listItems();
    const collection = {
      type: 'FeatureCollection',
      features: rows.map(({ id, lon, lat, ...properties }) => ({
        type: 'Feature',
        id,
        geometry: { type: 'Point', coordinates: [lon, lat] },
        properties,
      })),
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(collection, null, 2)], {
        type: 'application/geo+json',
      }),
    );
    const download = node('a');
    download.href = url;
    download.download = 'south-china-sea-events.geojson';
    document.body.append(download);
    download.click();
    download.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  for (const key of ['search', 'region', 'evidence']) {
    controls[key].addEventListener(
      key === 'search' ? 'input' : 'change',
      () => {
        stop();
        clusterIds = null;
        update();
      },
    );
  }
  controls.clear.addEventListener('click', () => {
    resetFilters();
    update();
  });
  const regions = [...new Set(events.map((item) => item.region))].sort((a, b) =>
    a.localeCompare(b, 'zh-CN'),
  );
  for (const place of regions) controls.region.add(new Option(place, place));
  for (const [key, [label, color]] of Object.entries(categories)) {
    const toggle = button('', label);
    toggle.prepend(node('i'));
    toggle.style.setProperty('--dot', color);
    toggle.dataset.category = key;
    toggle.addEventListener('click', () => {
      stop();
      category = category === key ? '' : key;
      clusterIds = null;
      update();
    });
    controls.legend.append(toggle);
  }
  window.addEventListener('keydown', (event) => {
    if (
      event.key === '/' &&
      !event.ctrlKey &&
      !event.metaKey &&
      !$('about-dialog').open &&
      !event.target.closest('input,select,textarea')
    ) {
      event.preventDefault();
      if (document.body.classList.contains('expanded')) expand(false);
      controls.search.focus();
    }
  });
  controls.about.addEventListener('click', () =>
    controls['about-dialog'].showModal(),
  );
  controls.coverage.textContent =
    shortDate(catalog.metadata.briefDates[0]) + ' — ' + shortDate(maximum);
  controls['about-coverage'].textContent =
    `本图收录 ${catalog.metadata.briefDates[0]} 至 ${maximum} 期间 ${catalog.metadata.briefDates.length} 份南海通日报，共 ${events.length} 条热点与跟踪节点。数字标记显示邻近事件总数，外圈各色弧段表示对应类别的占比。`;
  $('results-heading').tabIndex = -1;
  controls['list-label'].tabIndex = -1;
  window.addEventListener('hashchange', () => {
    const item = entryFromLocation();
    if (!item) return;
    resetFilters();
    select(item, { zoom: true, write: false });
  });
  update();
  if (entryFromLocation()) select(selected, { zoom: true, write: false });
})();
