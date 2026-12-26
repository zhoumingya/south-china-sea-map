(() => {
  const catalog = window.ATLAS_CATALOG;
  const events = catalog.events;
  const categories = {
    security: ['海上动态', '#f3b176'],
    diplomacy: ['外交政策', '#84dacc'],
    energy: ['能源矿产', '#aedc83'],
    infrastructure: ['产业基建', '#8bb8f2'],
    politics: ['政局变化', '#d2a7ef'],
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
  controls.home.addEventListener('click', () => map.reset());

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
    const cutoff = cursor === null ? maximum : formatDate(cursor);
    visible = matched.filter((item) => item.date <= cutoff);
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
    const shown = clusterIds
      ? visible.filter((item) => clusterIds.has(item.id))
      : visible;
    controls['result-count'].textContent = shown.length + ' 条事件';
    controls.export.disabled = !shown.length;
    controls['map-summary'].textContent =
      visible.length +
      ' 条事件 · ' +
      catalog.metadata.briefDates.length +
      ' 份已发布日报';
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
    selected = item;
    if (write) history.replaceState(null, '', '#event=' + item.id);
    if (zoom) {
      const point = map.point(item.lon, item.lat);
      const regional =
        point &&
        point[0] > map.width * 0.23 &&
        point[0] < map.width * 0.77 &&
        point[1] > map.height * 0.22 &&
        point[1] < map.height * 0.78;
      if (!regional)
        map.flyTo(item.lon, item.lat, Math.max(map.camera.zoom, 0.9));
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
    if (!width || !height) return;
    const groups = [];
    const clusterDistance = width < 550 ? 30 : 33;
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
        p[1] > height - 15
      )
        continue;
      const group = groups.find(
        (other) => Math.hypot(p[0] - other.x, p[1] - other.y) < clusterDistance,
      );
      if (group) group.items.push(item);
      else groups.push({ x: p[0], y: p[1], items: [item] });
    }
    const keep = new Set();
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
      marker.style.setProperty('--dot', categories[primary.category][1]);
      marker.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-50%)`;
      marker.classList.toggle('single', hits.length === 1);
      marker.setAttribute('aria-current', String(active));
      marker.setAttribute(
        'aria-label',
        hits.length === 1
          ? primary.title
          : primary.place + '附近 ' + hits.length + ' 条事件',
      );
      if (
        marker.dataset.active !== String(active) ||
        (active && marker.dataset.title !== selected.place)
      ) {
        marker.dataset.active = String(active);
        marker.dataset.title = active ? selected.place : '';
        marker.textContent = hits.length === 1 ? '' : hits.length;
        if (active)
          marker.append(
            node(
              'span',
              'marker-caption' + (x > width * 0.63 ? ' left' : ''),
              selected.place,
            ),
          );
      }
      marker
        .querySelector('.marker-caption')
        ?.classList.toggle('left', x > width * 0.63);
    }
    for (const [key, marker] of markerButtons) {
      if (!keep.has(key)) {
        marker.remove();
        markerButtons.delete(key);
      }
    }
    const coord = (degrees, a, b) =>
      Math.abs(degrees).toFixed(1) + '°' + (degrees < 0 ? b : a);
    controls['map-coordinate'].textContent =
      coord(map.camera.lat, 'N', 'S') +
      '  /  ' +
      coord(map.camera.lon, 'E', 'W');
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
        tick.style.height =
          (days.has(date) ? 3 + (19 * days.get(date)) / peak : 2) + 'px';
        return tick;
      }),
    );
    controls.scrubber.value = cursor ?? last;
    controls.scrubber.setAttribute(
      'aria-valuetext',
      cursor === null ? '全部时间' : formatDate(cursor) + '及之前',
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
    category = '';
    clusterIds = null;
    controls.search.value = '';
    controls.region.value = '';
    controls.evidence.value = '';
  }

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
    clusterIds = null;
    update();
  });
  controls.play.addEventListener('click', () => {
    if (timer) {
      stop();
      return;
    }
    cursor = cursor === null || cursor === last ? 0 : cursor;
    clusterIds = null;
    controls.play.textContent = 'Ⅱ';
    controls.play.setAttribute('aria-label', '暂停时间轴');
    controls.play.title = '暂停时间轴';
    update();
    timer = setInterval(() => {
      cursor = Math.min(last, cursor + 1);
      update();
      if (cursor === last) stop();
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
    const rows = clusterIds
      ? visible.filter((item) => clusterIds.has(item.id))
      : visible;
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
      category = category === key ? '' : key;
      clusterIds = null;
      update();
    });
    controls.legend.append(toggle);
  }
  controls.about.addEventListener('click', () =>
    controls['about-dialog'].showModal(),
  );
  controls.coverage.textContent =
    shortDate(catalog.metadata.briefDates[0]) + ' — ' + shortDate(maximum);
  controls['about-coverage'].textContent =
    `已查到 ${catalog.metadata.briefDates[0]} 至 ${maximum} 共 ${catalog.metadata.briefDates.length} 份成功发布的南海通日报，从中整理 ${events.length} 条可以定位的热点与跟踪节点。12 月 26 日的本地记录显示发送失败，当前未纳入。`;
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
