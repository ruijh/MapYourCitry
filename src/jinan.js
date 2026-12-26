'use strict';

    const data = window.cityGuide;
    const get = id => document.getElementById(id);
    const maps = new Map(data.maps.map(map => [map.id, map]));
    const spots = new Map(data.spots.map((spot, index) => {
      spot.number ??= index + 1;
      return [String(spot.id), spot];
    }));
    const areaColors = new Map(data.areas.map(area => [area.name, area.color]));
    const spotsByView = new Map(data.maps.map(map => [map.id, data.spots.filter(spot => spot.map === map.id)]));
    const seasonalColors = {
      '春': ['#eef4e5', '#365637'], '夏': ['#e3f0f5', '#275b69'],
      '秋': ['#f8ece1', '#854b24'], '冬': ['#e9edf7', '#3e4f78']
    };
    const mobile = matchMedia('(max-width: 720px)');
    const state = {
      map: data.maps[0].id, query: '', area: '', season: '', selected: '', cluster: [],
      cameras: new Map(data.maps.map(map => [map.id, { x: .5, y: .5, zoom: 1 }])),
      sheetOpen: false, sheetExpanded: false, returnFocus: null
    };
    const ui = {
      search: get('spot-search'), tabs: get('map-tabs'), filterToggle: get('filter-toggle'),
      filters: get('filters'), area: get('filter-area'), season: get('filter-season'), filterOutput: get('filter-output'),
      mapWindow: get('map-window'), mapImage: get('map-image'), markers: get('map-markers'), region: get('map-region'),
      zoomIn: get('zoom-in'), zoomOut: get('zoom-out'), reset: get('reset-view'), viewStatus: get('view-status'),
      panel: get('side-panel'), panelTitle: get('panel-title'), panelContent: get('panel-content'),
      close: get('close-panel'), open: get('open-sheet'), handle: get('sheet-handle'), announcement: get('announcement')
    };

    function element(tag, className, label) {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (label != null) node.textContent = label;
      return node;
    }

    function button(className, label) {
      const node = element('button', className, label);
      node.type = 'button';
      return node;
    }

    function appendOption(select, value, label) {
      const option = element('option', '', label);
      option.value = value;
      select.append(option);
    }

    function updateColor(node, spot) {
      node.style.setProperty('--mark', areaColors.get(spot.area) || '#2c3e60');
    }

    function normalize(text) {
      return String(text ?? '').normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\s]/gu, '');
    }

    const lookups = new Map(data.spots.map(spot => [spot, [spot.name, ...(spot.aliases || [])].map(normalize)]));

    function matching(spotsToCheck) {
      const query = normalize(state.query);
      const matches = [];
      for (const spot of spotsToCheck) {
        if (state.area && spot.area !== state.area) continue;
        if (state.season && !spot.seasons?.[state.season]) continue;
        const terms = lookups.get(spot);
        let rank = 0;
        if (query) {
          if (terms.includes(query)) rank = 1;
          else if (terms.some(term => term.startsWith(query))) rank = 2;
          else if (terms.some(term => term.includes(query))) rank = 3;
          else continue;
        }
        matches.push({ spot, rank });
      }
      return matches.sort((first, second) => first.rank - second.rank || first.spot.number - second.spot.number)
        .map(result => result.spot);
    }

    function isSearching() {
      return Boolean(normalize(state.query) || state.area || state.season);
    }

    function setSheet(open, expanded = false) {
      state.sheetOpen = open;
      state.sheetExpanded = open && expanded;
      ui.panel.classList.toggle('is-open', open);
      ui.panel.classList.toggle('is-expanded', state.sheetExpanded);
      ui.open.setAttribute('aria-expanded', String(open));
      ui.handle.setAttribute('aria-expanded', String(state.sheetExpanded));
      ui.handle.setAttribute('aria-label', state.sheetExpanded ? '收起面板高度' : '展开面板');
    }

    function syncTabs() {
      for (const tab of ui.tabs.children) {
        if (tab.dataset.map === state.map) tab.setAttribute('aria-current', 'true');
        else tab.removeAttribute('aria-current');
      }
    }

    function setMap(mapId, keepSheet = false) {
      if (!maps.has(mapId)) return;
      const mapChanged = state.map !== mapId;
      state.map = mapId;
      state.selected = '';
      state.cluster = [];
      if (mapChanged || !ui.mapImage.hasAttribute('src')) {
        const map = maps.get(mapId);
        ui.mapImage.src = map.image;
        ui.mapWindow.setAttribute('aria-label', map.name);
      }
      if (!keepSheet) setSheet(false);
      syncTabs();
    }

    function focusRelevantPoint(spot) {
      const id = String(spot.id);
      const camera = state.cameras.get(state.map);
      const nodes = [...ui.markers.children];
      const point = nodes.find(node => node.dataset.spot === id);
      if (point && !mobile.matches) return point.focus({ preventScroll: true });
      const cluster = nodes.find(node => node._group?.some(member => String(member.id) === id));
      if (cluster && !mobile.matches) return cluster.focus({ preventScroll: true });
      if (state.returnFocus?.isConnected && state.returnFocus !== ui.close) {
        state.returnFocus.focus({ preventScroll: true });
        return;
      }
      if (mobile.matches) ui.open.focus({ preventScroll: true });
      else if (camera) ui.tabs.querySelector('[aria-current="true"]')?.focus({ preventScroll: true });
    }

    function selectSpot(spot, { recenter = false, keyboard = false } = {}) {
      if (!ui.filters.hidden) toggleFilters(false);
      if (state.map !== spot.map) {
        setMap(spot.map, true);
        recenter = true;
      }
      state.returnFocus = document.activeElement;
      state.selected = String(spot.id);
      state.cluster = [];
      setSheet(true);
      const camera = state.cameras.get(state.map);
      if (recenter) {
        camera.zoom = Math.max(mobile.matches ? 2.2 : 1.7, camera.zoom);
        camera.x = spot.x;
        camera.y = spot.y;
      }
      if (mobile.matches) {
        const geometry = mapGeometry();
        const visible = mapVisibleHeight(geometry.height);
        const markerY = geometry.top + spot.y * geometry.mapHeight;
        if (geometry.mapHeight && (recenter || markerY > visible - 27 || markerY < 17)) {
          camera.y = spot.y + (geometry.height / 2 - visible * .54) / geometry.mapHeight;
        }
      }
      status();
      renderPanel();
      drawMap();
      ui.announcement.textContent = `${spot.name}景点详情`;
      if (keyboard) get('detail-title')?.focus({ preventScroll: true });
    }

    function closePanel() {
      const selected = spots.get(state.selected);
      state.selected = '';
      state.cluster = [];
      setSheet(false);
      renderPanel();
      drawMap();
      if (selected) focusRelevantPoint(selected);
      else if (mobile.matches) ui.open.focus({ preventScroll: true });
      else ui.panelTitle.focus({ preventScroll: true });
    }

    function makeLink(source, label) {
      if (!source?.url || !/^https?:\/\//i.test(source.url)) return null;
      const link = element('a', '', label || source.title || '资料来源');
      link.href = source.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      return link;
    }

    function addPhoto(spot, article) {
      if (!spot.image) return;
      const figure = element('figure');
      const frame = element('div', 'photo-frame');
      const image = element('img');
      image.alt = spot.imageAlt || spot.name;
      image.decoding = 'async';
      image.src = spot.image;
      frame.append(image);
      figure.append(frame);
      const caption = element('figcaption', 'photo-caption', spot.imageCaption || '');
      const credit = makeLink(spot.imageSource);
      if (credit) {
        if (caption.textContent) caption.append(' ｜ ');
        caption.append(credit);
      }
      if (caption.hasChildNodes()) figure.append(caption);
      article.append(figure);
    }

    function renderDetail(spot) {
      const article = element('article', 'detail');
      addPhoto(spot, article);
      const title = element('h2', '', spot.name);
      title.id = 'detail-title';
      title.tabIndex = -1;
      const area = element('p', 'detail-area');
      const dot = element('span', 'area-dot');
      updateColor(dot, spot);
      area.append(dot, spot.area);
      article.append(title, area, element('p', 'description', spot.description));

      const seasonRows = element('ul', 'season-list');
      for (const [season, [background, color]] of Object.entries(seasonalColors)) {
        if (!spot.seasons?.[season]) continue;
        const row = element('li', 'season-row');
        const badge = element('span', 'season-pill', season);
        badge.style.setProperty('--season-bg', background);
        badge.style.setProperty('--season-ink', color);
        row.append(badge, element('span', '', spot.seasons[season]));
        seasonRows.append(row);
      }
      if (seasonRows.childElementCount) article.append(element('h3', 'season-title', '四季看点'), seasonRows);

      const facts = element('div', 'facts');
      if (spot.address) facts.append(element('p', '', `位置　${spot.address}`));
      if (spot.locationNote) facts.append(element('p', '', spot.locationNote));
      const links = element('ul', 'source-list');
      for (const source of spot.sources || []) {
        const link = makeLink(source);
        if (!link) continue;
        const item = element('li');
        item.append(link);
        links.append(item);
      }
      if (links.childElementCount) facts.append(links);
      if (facts.childElementCount) article.append(facts);
      ui.panelContent.replaceChildren(article);
    }

    function renderIndex(list, intro) {
      if (!list.length) {
        const empty = element('div', 'empty');
        empty.append(element('p', '', '没有找到匹配的景点。'));
        const clear = button('filter-reset', '清除搜索和筛选');
        clear.addEventListener('click', () => resetFilters(true));
        empty.append(clear);
        ui.panelContent.replaceChildren(empty);
        return;
      }
      const index = element('ol', 'index-list');
      for (const spot of list) {
        const row = element('li');
        const item = button('index-item');
        item.dataset.spot = String(spot.id);
        const number = element('span', 'index-number', String(spot.number).padStart(2, '0'));
        number.setAttribute('aria-hidden', 'true');
        updateColor(number, spot);
        const info = element('span');
        info.append(element('span', 'index-name', spot.name), element('span', 'index-area', spot.area));
        const region = element('span', 'index-region', spot.map);
        region.title = maps.get(spot.map).name;
        region.setAttribute('aria-hidden', 'true');
        item.append(number, info, region);
        row.append(item);
        index.append(row);
      }
      const children = intro ? [element('p', 'side-intro', intro), index] : [index];
      ui.panelContent.replaceChildren(...children);
    }

    function renderPanel() {
      const selected = spots.get(state.selected);
      const nearby = state.cluster.map(id => spots.get(id)).filter(Boolean);
      const searching = isSearching();
      const list = matching(nearby.length ? nearby : searching ? data.spots : spotsByView.get(state.map));
      const panelTitle = selected ? '景点详情' : nearby.length ? '附近景点' : normalize(state.query) ? '搜索结果' : searching ? '筛选结果' : '景点索引';
      ui.panelTitle.textContent = panelTitle;
      if (!selected) ui.panelTitle.append(element('span', 'panel-count', `${list.length} 处`));
      ui.close.hidden = !selected && !nearby.length && !mobile.matches;
      ui.close.setAttribute('aria-label', selected ? '关闭景点详情' : '关闭面板');
      if (selected) renderDetail(selected);
      else renderIndex(list, nearby.length ? '选择一处景点查看详情。' : '选择一处景点，在地图中查看位置。');
      ui.panelContent.scrollTop = 0;
      ui.open.textContent = `景点索引 ${spotsByView.get(state.map).length}`;
    }

    const MAX_ZOOM = 8;
    const clamp = (number, min, max) => Math.max(min, Math.min(max, number));

    function constrainCenter(center, total, viewport) {
      if (!total || total <= viewport) return .5;
      const minimum = viewport / (2 * total);
      return clamp(center, minimum, 1 - minimum);
    }

    function mapVisibleHeight(height) {
      if (!mobile.matches || !state.sheetOpen || (!state.selected && !state.cluster.length)) return height;
      return clamp(ui.panel.getBoundingClientRect().top - ui.mapWindow.getBoundingClientRect().top, Math.min(60, height), height);
    }

    function constrainMapY(center, total, height) {
      const visible = mapVisibleHeight(height);
      if (!total || visible === height) return constrainCenter(center, total, height);
      if (total <= visible) return .5 + (height - visible) / (2 * total);
      return clamp(center, height / (2 * total), 1 + (height / 2 - visible) / total);
    }

    function mapGeometry() {
      const map = maps.get(state.map);
      const camera = state.cameras.get(state.map);
      const width = ui.mapWindow.clientWidth;
      const height = ui.mapWindow.clientHeight;
      const scale = Math.min(width / map.width, height / map.height) * camera.zoom;
      const mapWidth = scale * map.width;
      const mapHeight = scale * map.height;
      camera.x = constrainCenter(camera.x, mapWidth, width);
      camera.y = constrainMapY(camera.y, mapHeight, height);
      return { width, height, mapWidth, mapHeight, left: width / 2 - camera.x * mapWidth, top: height / 2 - camera.y * mapHeight };
    }

    function clusterPositions(items, threshold) {
      const groups = [];
      for (const item of items) {
        const group = groups.find(candidate => !candidate.exclusive && Math.hypot(candidate.x - item.x, candidate.y - item.y) < threshold);
        if (!group) {
          groups.push({ x: item.x, y: item.y, items: [item], exclusive: String(item.spot.id) === state.selected });
          continue;
        }
        const total = group.items.length + 1;
        group.x += (item.x - group.x) / total;
        group.y += (item.y - group.y) / total;
        group.items.push(item);
      }
      return groups;
    }

    function moveNode(node, x, y) {
      node.style.left = `${x}px`;
      node.style.top = `${y}px`;
    }

    function renderMarkers(geometry) {
      const items = matching(spotsByView.get(state.map)).map(spot => ({
        spot, x: geometry.left + spot.x * geometry.mapWidth, y: geometry.top + spot.y * geometry.mapHeight
      }));
      const visible = items.filter(({ x, y }) => x >= 0 && x <= geometry.width && y >= 0 && y <= geometry.height);
      const selected = visible.find(item => String(item.spot.id) === state.selected);
      const regular = selected ? visible.filter(item => item !== selected) : visible;
      const groups = clusterPositions(regular, mobile.matches ? 39 : 33);
      if (selected) groups.push({ x: selected.x, y: selected.y, items: [selected] });
      const oldMarkers = new Map([...ui.markers.children].map(marker => [marker.dataset.key, marker]));
      for (const group of groups) {
        const members = group.items.map(item => item.spot);
        const spot = members[0];
        const clustered = members.length > 1;
        const key = members.map(member => member.id).join('/');
        const marker = oldMarkers.get(key) || button('marker');
        if (!marker.isConnected) {
          marker.dataset.key = key;
          marker.append(element('span', 'marker-face'), element('span', 'marker-label'));
          ui.markers.append(marker);
        }
        oldMarkers.delete(key);
        const label = clustered ? `${members.length} 处相邻景点` : spot.name;
        marker.setAttribute('aria-label', `${label}，${clustered ? '放大或选择景点' : '查看详情'}`);
        marker.classList.toggle('cluster', clustered);
        marker.classList.toggle('selected', !clustered && String(spot.id) === state.selected);
        if (marker.classList.contains('selected')) marker.setAttribute('aria-current', 'true');
        else marker.removeAttribute('aria-current');
        if (clustered) {
          marker._group = members;
          delete marker.dataset.spot;
          marker.style.removeProperty('--mark');
        } else {
          marker._group = null;
          marker.dataset.spot = String(spot.id);
          updateColor(marker, spot);
        }
        marker.firstElementChild.textContent = clustered ? members.length : spot.number;
        marker.lastElementChild.textContent = label;
        moveNode(marker, group.x, group.y);
      }
      for (const marker of oldMarkers.values()) marker.remove();
    }

    function drawMap() {
      const geometry = mapGeometry();
      if (!geometry.width || !geometry.height) return;
      const map = maps.get(state.map);
      const camera = state.cameras.get(state.map);
      moveNode(ui.mapImage, geometry.left, geometry.top);
      ui.mapImage.style.width = `${geometry.mapWidth}px`;
      ui.mapImage.style.height = `${geometry.mapHeight}px`;
      ui.zoomIn.disabled = camera.zoom >= MAX_ZOOM;
      ui.zoomOut.disabled = camera.zoom <= 1;
      const child = map.child;
      ui.region.hidden = !child || !maps.has(child.id);
      if (!ui.region.hidden) {
        const label = maps.get(child.id).name;
        moveNode(ui.region, geometry.left + child.x * geometry.mapWidth, geometry.top + child.y * geometry.mapHeight);
        ui.region.style.width = `${child.width * geometry.mapWidth}px`;
        ui.region.style.height = `${child.height * geometry.mapHeight}px`;
        ui.region.setAttribute('aria-label', `进入${label}地图`);
        ui.region.firstElementChild.textContent = `进入${label}`;
        const regionBox = ui.region.getBoundingClientRect();
        const mapBox = ui.mapWindow.getBoundingClientRect();
        ui.region.tabIndex = regionBox.right > mapBox.left && regionBox.left < mapBox.right &&
          regionBox.bottom > mapBox.top && regionBox.top < mapBox.bottom ? 0 : -1;
      }
      renderMarkers(geometry);
    }

    let frame = 0;
    function queueDraw() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        drawMap();
      });
    }

    function status() {
      const count = matching(spotsByView.get(state.map)).length;
      ui.viewStatus.textContent = `${maps.get(state.map).name} · ${count} 处景点`;
      ui.filterOutput.textContent = `共 ${matching(data.spots).length} 处匹配`;
      const filters = Number(Boolean(state.area)) + Number(Boolean(state.season));
      ui.filterToggle.classList.toggle('has-filters', filters > 0);
      ui.filterToggle.textContent = filters ? `筛选 ${filters}` : '筛选';
    }

    function updateResults(announce = false) {
      status();
      renderPanel();
      drawMap();
      if (announce) ui.announcement.textContent = ui.filterOutput.textContent;
    }

    function changeView(mapId, keyboard = false) {
      if (!ui.filters.hidden) toggleFilters(false);
      setMap(mapId);
      updateResults();
      ui.announcement.textContent = `已切换到${maps.get(state.map).name}`;
      if (keyboard) ui.tabs.querySelector('[aria-current="true"]').focus({ preventScroll: true });
    }

    function positionWithinMap(clientX, clientY) {
      const rect = ui.mapWindow.getBoundingClientRect();
      return { x: clientX - rect.left, y: clientY - rect.top };
    }

    function zoomMap(factor, anchor, target = anchor) {
      const camera = state.cameras.get(state.map);
      const before = mapGeometry();
      if (!before.mapWidth || !before.mapHeight) return;
      const midpoint = { x: before.width / 2, y: before.height / 2 };
      anchor ||= midpoint;
      target ||= anchor;
      const worldX = (anchor.x - before.left) / before.mapWidth;
      const worldY = (anchor.y - before.top) / before.mapHeight;
      const nextZoom = clamp(camera.zoom * factor, 1, MAX_ZOOM);
      const zoomChange = nextZoom / camera.zoom;
      camera.zoom = nextZoom;
      camera.x = worldX - (target.x - midpoint.x) / (before.mapWidth * zoomChange);
      camera.y = worldY - (target.y - midpoint.y) / (before.mapHeight * zoomChange);
      queueDraw();
    }

    function openCluster(marker, keyboard) {
      const members = marker._group;
      const camera = state.cameras.get(state.map);
      const geometry = mapGeometry();
      const anchor = { x: parseFloat(marker.style.left), y: parseFloat(marker.style.top) };
      const zoom = Math.min(2.3, MAX_ZOOM / camera.zoom);
      state.selected = '';
      state.cluster = members.map(spot => String(spot.id));
      setSheet(true);
      const target = { x: geometry.width / 2, y: mapVisibleHeight(geometry.height) * .5 };
      zoomMap(zoom, anchor, target);
      renderPanel();
      ui.announcement.textContent = `${members.length} 处附近景点`;
      if (keyboard) ui.panelTitle.focus({ preventScroll: true });
    }

    function toggleFilters(open, focus = false) {
      ui.filters.hidden = !open;
      ui.filterToggle.setAttribute('aria-expanded', String(open));
      if (focus) (open ? ui.area : ui.filterToggle).focus({ preventScroll: true });
    }

    function resetFilters(clearQuery = false) {
      state.area = ui.area.value = '';
      state.season = ui.season.value = '';
      if (clearQuery) state.query = ui.search.value = '';
      state.selected = '';
      state.cluster = [];
      updateResults(true);
    }

    function applySearchOrFilter() {
      state.query = ui.search.value;
      state.area = ui.area.value;
      state.season = ui.season.value;
      state.selected = '';
      state.cluster = [];
      setSheet(isSearching());
      updateResults(true);
    }

    // Coordinates are normalized to each embedded raster, while grouping and hit targets use screen pixels.
    const pointers = new Map();
    let moved = false;
    let previousGesture = null;
    let suppressClicksUntil = 0;

    function startGesture(event) {
      if (event.button > 0 || pointers.size >= 2) return;
      if (!pointers.size) suppressClicksUntil = 0;
      const point = positionWithinMap(event.clientX, event.clientY);
      pointers.set(event.pointerId, { point, start: point });
      if (pointers.size === 2) {
        moved = true;
        previousGesture = pinchGeometry();
      } else {
        moved = false;
        previousGesture = null;
        if (!event.target.closest('button')) ui.mapWindow.setPointerCapture(event.pointerId);
      }
    }

    function pinchGeometry() {
      const [a, b] = [...pointers.values()].map(pointer => pointer.point);
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) };
    }

    function moveGesture(event) {
      const pointer = pointers.get(event.pointerId);
      if (!pointer) return;
      const point = positionWithinMap(event.clientX, event.clientY);
      const previous = pointer.point;
      pointer.point = point;
      if (pointers.size === 2) {
        const gesture = pinchGeometry();
        if (previousGesture?.distance > 0) zoomMap(gesture.distance / previousGesture.distance, previousGesture, gesture);
        previousGesture = gesture;
        return;
      }
      if (!moved && Math.hypot(point.x - pointer.start.x, point.y - pointer.start.y) < 5) return;
      moved = true;
      if (!ui.mapWindow.hasPointerCapture(event.pointerId)) ui.mapWindow.setPointerCapture(event.pointerId);
      ui.mapWindow.classList.add('is-panning');
      const camera = state.cameras.get(state.map);
      const geometry = mapGeometry();
      if (geometry.mapWidth) camera.x -= (point.x - previous.x) / geometry.mapWidth;
      if (geometry.mapHeight) camera.y -= (point.y - previous.y) / geometry.mapHeight;
      queueDraw();
    }

    function finishGesture(event) {
      if (!pointers.delete(event.pointerId)) return;
      previousGesture = null;
      if (moved) suppressClicksUntil = performance.now() + 200;
      if (!pointers.size) ui.mapWindow.classList.remove('is-panning');
    }

    get('spot-count').textContent = spots.size;
    get('area-count').textContent = data.areas.length;
    for (const map of data.maps) {
      const tab = button('tab');
      tab.dataset.map = map.id;
      const letter = element('span', 'tab-letter', map.id);
      letter.setAttribute('aria-hidden', 'true');
      tab.append(letter, map.name);
      tab.addEventListener('click', event => changeView(map.id, event.detail === 0));
      ui.tabs.append(tab);
    }
    appendOption(ui.area, '', '全部片区');
    for (const area of data.areas) appendOption(ui.area, area.name, area.name);
    appendOption(ui.season, '', '全部季节');
    for (const season of Object.keys(seasonalColors)) {
      const count = data.spots.filter(spot => spot.seasons?.[season]).length;
      appendOption(ui.season, season, `${season}季　${count} 处`);
    }

    ui.search.addEventListener('input', applySearchOrFilter);
    ui.search.addEventListener('keydown', event => {
      if (event.key !== 'Enter' || event.isComposing) return;
      const first = isSearching() ? matching(data.spots)[0] : null;
      if (first) {
        event.preventDefault();
        selectSpot(first, { recenter: true, keyboard: true });
        if (mobile.matches) ui.search.blur();
      }
    });
    ui.filterToggle.addEventListener('click', event => toggleFilters(ui.filters.hidden, event.detail === 0));
    ui.area.addEventListener('change', applySearchOrFilter);
    ui.season.addEventListener('change', applySearchOrFilter);
    get('reset-filters').addEventListener('click', () => resetFilters());
    document.addEventListener('pointerdown', event => {
      if (!ui.filters.hidden && !ui.filters.contains(event.target) && !ui.filterToggle.contains(event.target)) {
        toggleFilters(false);
      }
    });
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      if (!ui.filters.hidden) toggleFilters(false, true);
      else if (state.selected || state.cluster.length || (mobile.matches && state.sheetOpen)) closePanel();
      else return;
      event.preventDefault();
    });

    ui.panelContent.addEventListener('click', event => {
      const item = event.target.closest('.index-item');
      if (item) selectSpot(spots.get(item.dataset.spot), { recenter: true, keyboard: event.detail === 0 });
    });
    ui.close.addEventListener('click', closePanel);
    ui.open.addEventListener('click', event => {
      if (state.sheetOpen) closePanel();
      else {
        setSheet(true);
        renderPanel();
        if (event.detail === 0) ui.panelTitle.focus({ preventScroll: true });
      }
    });
    let gripStart;
    let lastGripDrag = 0;
    ui.handle.addEventListener('pointerdown', event => {
      gripStart = event.clientY;
      ui.handle.setPointerCapture(event.pointerId);
    });
    ui.handle.addEventListener('pointerup', event => {
      if (gripStart == null || Math.abs(event.clientY - gripStart) < 24) return;
      lastGripDrag = performance.now();
      if (event.clientY < gripStart) setSheet(true, true);
      else if (state.sheetExpanded) setSheet(true);
      else closePanel();
      gripStart = undefined;
    });
    ui.handle.addEventListener('pointercancel', () => { gripStart = undefined; });
    ui.handle.addEventListener('click', event => {
      if (event.detail === 0 || performance.now() - lastGripDrag > 180) setSheet(true, !state.sheetExpanded);
    });

    ui.zoomIn.addEventListener('click', () => zoomMap(1.4));
    ui.zoomOut.addEventListener('click', () => zoomMap(1 / 1.4));
    function resetMap() {
      state.cameras.set(state.map, { x: .5, y: .5, zoom: 1 });
      drawMap();
    }
    ui.reset.addEventListener('click', resetMap);
    const arrowOffsets = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    ui.mapWindow.addEventListener('keydown', event => {
      if (event.target !== ui.mapWindow) return;
      const movement = arrowOffsets[event.key];
      if (movement) {
        const camera = state.cameras.get(state.map);
        const geometry = mapGeometry();
        camera.x += movement[0] * 72 / geometry.mapWidth;
        camera.y += movement[1] * 72 / geometry.mapHeight;
        drawMap();
      } else if (event.key === '+' || event.key === '=') zoomMap(1.4);
      else if (event.key === '-') zoomMap(1 / 1.4);
      else if (event.key === 'Home') resetMap();
      else return;
      event.preventDefault();
    });
    ui.mapWindow.addEventListener('pointerdown', startGesture);
    ui.mapWindow.addEventListener('pointermove', moveGesture);
    for (const name of ['pointerup', 'pointercancel']) window.addEventListener(name, finishGesture);
    ui.mapWindow.addEventListener('wheel', event => {
      event.preventDefault();
      const anchor = positionWithinMap(event.clientX, event.clientY);
      const delta = event.deltaY * (event.deltaMode ? 18 : 1);
      zoomMap(Math.exp(clamp(-delta / 310, -.55, .55)), anchor);
    }, { passive: false });
    ui.mapWindow.addEventListener('click', event => {
      if (event.detail !== 0 && performance.now() < suppressClicksUntil) return;
      const keyboard = event.detail === 0;
      const marker = event.target.closest('.marker');
      if (marker?._group) openCluster(marker, keyboard);
      else if (marker?.dataset.spot) selectSpot(spots.get(marker.dataset.spot), { keyboard });
      else if (event.target.closest('.map-region')) changeView(maps.get(state.map).child?.id, keyboard);
    });

    new ResizeObserver(queueDraw).observe(ui.mapWindow);
    mobile.addEventListener('change', updateResults);
    setMap(state.map);
    updateResults();

function openBookmark() {
  const spot=spots.get(location.hash.slice(1));
  if (spot) selectSpot(spot,{recenter:true});
}
window.addEventListener('hashchange',openBookmark);
openBookmark();
