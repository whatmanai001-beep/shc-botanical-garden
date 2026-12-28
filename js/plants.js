/* ==========================================================================
   ฐานข้อมูลพรรณไม้ · plants.js
   Pure JavaScript search, filters, URL state and detail dialog.
   Data: /api/plants (Cloudflare D1), with window.GARDEN_DATA as offline fallback
   ========================================================================== */
(function () {
  'use strict';

  var grid = document.getElementById('plants-grid');
  if (!grid) return;

  var UI = window.GardenUI || {
    showToast: function () {},
    syncModalState: function () {}
  };

  var plants = [];
  var meta = { habitGroups: [], firstYearCounts: {} };
  var searchIndex = [];
  var byId = new Map();
  var familyCounts = new Map();
  var familyNames = [];
  var collator = new Intl.Collator('th');
  var root = document.documentElement;
  var STATUS_ORDER = ['seen', 'not_seen', 'unknown'];
  var STATUS_LABELS = { seen: 'พบเห็น', not_seen: 'ไม่พบเห็น', unknown: 'ไม่ทราบสถานะ' };
  var FOUND_PLACE_ORDER = ['area_1', 'area_2', 'area_3', 'area_4', 'area_5', 'searching'];
  var FOUND_PLACE_LABELS = {
    area_1: 'พื้นที่ 1 ที่พึ่งของมารดา นฤมลศิริ สิรินาถ',
    area_2: 'พื้นที่ 2 ศาลาน้ำพุ บอนไซ ทรงไทย',
    area_3: 'พื้นที่ 3 หนึ่งทศวรรษ กฤษณา การเวก กุหลาบ ร้องมาลัย',
    area_4: 'พื้นที่ 4 มาร์การีตา ชบาไทร ใต้ร่มธรรม',
    area_5: 'พื้นที่ 5 มงคลมาลีนำนบ เคารพ พระหฤทัย',
    searching: 'กำลังสืบค้นข้อมูลสถานที่'
  };

  function statusOf(plant) {
    return plant && STATUS_LABELS[plant.status] ? plant.status : 'unknown';
  }

  function foundPlaceOf(plant) {
    return plant && FOUND_PLACE_LABELS[plant.foundPlace] ? plant.foundPlace : 'searching';
  }

  function statusPill(status) {
    var key = STATUS_LABELS[status] ? status : 'unknown';
    return '<span class="status-pill status-pill--' + key.replace('_', '-') + '">' + STATUS_LABELS[key] + '</span>';
  }

  var el = {
    grid: grid,
    count: document.getElementById('result-count'),
    empty: document.getElementById('empty-state'),
    emptyClear: document.getElementById('empty-clear'),
    loadWrap: document.getElementById('load-more-wrap'),
    loadMore: document.getElementById('load-more'),
    loadNote: document.getElementById('load-more-note'),
    searchInput: document.getElementById('search-input'),
    searchClear: document.getElementById('search-clear'),
    statusOptions: document.getElementById('status-options'),
    habitOptions: document.getElementById('habit-options'),
    habitTotal: document.getElementById('habit-total'),
    familySelect: document.getElementById('family-select'),
    familyTotal: document.getElementById('family-total'),
    foundPlaceSelect: document.getElementById('found-place-select'),
    yearSelect: document.getElementById('year-select'),
    foreignCheck: document.getElementById('foreign-check'),
    clearFilters: document.getElementById('clear-filters'),
    sortSelect: document.getElementById('sort-select'),
    chips: document.getElementById('active-chips'),
    filters: document.getElementById('filters-panel'),
    filterToggle: document.getElementById('filter-toggle'),
    filterBadge: document.getElementById('filter-badge'),
    filterBackdrop: document.getElementById('filter-backdrop'),
    dialog: document.getElementById('plant-dialog'),
    dialogContent: document.getElementById('dialog-content'),
    dialogClose: document.getElementById('dialog-close')
  };

  var state = {
    q: '',
    status: '',
    group: '',
    family: '',
    place: '',
    year: '',
    foreign: false,
    sort: 'code',
    limit: 24,
    id: null
  };

  var dialogTrigger = null;

  /* ---------- tiny utilities ---------- */

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escAttr(value) {
    return esc(value).replace(/\n/g, ' ');
  }

  function norm(value) {
    return String(value == null ? '' : value).normalize('NFKC').toLowerCase();
  }

  function codeNumber(plant) {
    var match = /(\d+)(?:\/\d+)?$/.exec(plant.code);
    return match ? parseInt(match[1], 10) : 99999;
  }

  function initData(payload) {
    plants = Array.isArray(payload && payload.plants) ? payload.plants : [];
    meta = (payload && payload.meta) || {};
    if (!Array.isArray(meta.habitGroups)) meta.habitGroups = [];
    if (!meta.firstYearCounts || typeof meta.firstYearCounts !== 'object') meta.firstYearCounts = {};

    var statusCounts = { seen: 0, not_seen: 0, unknown: 0 };
    var foundPlaceCounts = { area_1: 0, area_2: 0, area_3: 0, area_4: 0, area_5: 0, searching: 0 };
    plants.forEach(function (plant) {
      plant.status = statusOf(plant);
      statusCounts[plant.status] += 1;
      plant.foundPlace = foundPlaceOf(plant);
      foundPlaceCounts[plant.foundPlace] += 1;
    });
    meta.statusCounts = statusCounts;
    meta.foundPlaceCounts = foundPlaceCounts;

    searchIndex = plants.map(function (plant) {
      return norm([
        plant.name,
        plant.localNames,
        plant.scientificName,
        plant.family,
        plant.habit,
        plant.traits,
        plant.location,
        FOUND_PLACE_LABELS[plant.foundPlace],
        plant.code
      ].join(' '));
    });

    byId = new Map();
    plants.forEach(function (plant) { byId.set(plant.id, plant); });

    familyCounts = new Map();
    plants.forEach(function (plant) {
      if (!plant.family) return;
      familyCounts.set(plant.family, (familyCounts.get(plant.family) || 0) + 1);
    });
    familyNames = Array.from(familyCounts.keys()).sort(function (a, b) {
      return collator.compare(a, b);
    });
  }

  /* ---------- build sidebar controls ---------- */

  function buildControls() {
    var statusHtml = '<label class="filter-radio"><input type="radio" name="status" value="" checked><span>ทุกสถานะ</span><span class="count">' + plants.length + '</span></label>';
    STATUS_ORDER.forEach(function (key) {
      statusHtml += '<label class="filter-radio"><input type="radio" name="status" value="' + key + '"><span>' + STATUS_LABELS[key] + '</span><span class="count">' + (meta.statusCounts[key] || 0) + '</span></label>';
    });
    el.statusOptions.innerHTML = statusHtml;

    var habitHtml = '<label class="filter-radio"><input type="radio" name="habit" value="" checked><span>ทั้งหมด</span><span class="count">' + plants.length + '</span></label>';
    meta.habitGroups.forEach(function (group) {
      habitHtml += '<label class="filter-radio"><input type="radio" name="habit" value="' + escAttr(group.key) + '"><span>' + esc(group.label) + '</span><span class="count">' + group.count + '</span></label>';
    });
    el.habitOptions.innerHTML = habitHtml;
    if (el.habitTotal) el.habitTotal.textContent = meta.habitGroups.length + ' กลุ่ม';

    var familyFragment = document.createDocumentFragment();
    familyNames.forEach(function (name) {
      var option = document.createElement('option');
      option.value = name;
      option.textContent = name + ' (' + familyCounts.get(name) + ')';
      familyFragment.appendChild(option);
    });
    el.familySelect.appendChild(familyFragment);
    if (el.familyTotal) el.familyTotal.textContent = familyNames.length + ' วงศ์';

    var placeHtml = '<option value="">ทุกสถานที่</option>';
    FOUND_PLACE_ORDER.forEach(function (key) {
      placeHtml += '<option value="' + key + '">' + esc(FOUND_PLACE_LABELS[key]) + ' (' + (meta.foundPlaceCounts[key] || 0) + ')</option>';
    });
    el.foundPlaceSelect.innerHTML = placeHtml;

    Object.keys(meta.firstYearCounts)
      .filter(function (year) { return meta.firstYearCounts[year] > 0; })
      .sort(function (a, b) { return Number(a) - Number(b); })
      .forEach(function (year) {
        var option = document.createElement('option');
        option.value = year;
        option.textContent = 'พ.ศ. ' + year + ' (' + meta.firstYearCounts[year] + ' รายการ)';
        el.yearSelect.appendChild(option);
      });
  }

  /* ---------- URL state ---------- */

  function readURL() {
    var params = new URLSearchParams(window.location.search);
    state.q = params.get('q') || '';
    state.status = params.get('status') || '';
    if (STATUS_ORDER.indexOf(state.status) === -1) state.status = '';
    state.group = params.get('group') || '';
    if (!meta.habitGroups.some(function (group) { return group.key === state.group; })) state.group = '';
    state.family = params.get('family') || '';
    if (!familyCounts.has(state.family)) state.family = '';
    state.place = params.get('place') || '';
    if (FOUND_PLACE_ORDER.indexOf(state.place) === -1) state.place = '';
    state.year = params.get('year') || '';
    if (!(state.year in meta.firstYearCounts)) state.year = '';
    state.foreign = params.get('foreign') === '1' || params.get('foreign') === 'true';
    var sort = params.get('sort') || 'code';
    state.sort = ['code', 'name', 'family', 'year'].indexOf(sort) !== -1 ? sort : 'code';
    state.id = params.get('id') || null;
    state.limit = 24;
  }

  function buildParams(includeId) {
    var params = new URLSearchParams();
    if (state.q.trim()) params.set('q', state.q.trim());
    if (state.status) params.set('status', state.status);
    if (state.group) params.set('group', state.group);
    if (state.family) params.set('family', state.family);
    if (state.place) params.set('place', state.place);
    if (state.year) params.set('year', state.year);
    if (state.foreign) params.set('foreign', '1');
    if (state.sort !== 'code') params.set('sort', state.sort);
    if (includeId !== false && state.id) params.set('id', state.id);
    return params;
  }

  function syncURL() {
    var query = buildParams(true).toString();
    var next = window.location.pathname + (query ? '?' + query : '');
    try {
      window.history.replaceState(null, '', next);
    } catch (error) {
      /* file:// previews can block history updates; search still works */
    }
  }

  function buildShareUrl() {
    var query = buildParams(true).toString();
    var base = window.location.origin && window.location.origin !== 'null'
      ? window.location.origin + window.location.pathname
      : window.location.href.split('?')[0];
    return base + (query ? '?' + query : '');
  }

  /* ---------- controls <-> state ---------- */

  function activeFilterCount() {
    var count = 0;
    if (state.status) count += 1;
    if (state.group) count += 1;
    if (state.family) count += 1;
    if (state.place) count += 1;
    if (state.year) count += 1;
    if (state.foreign) count += 1;
    return count;
  }

  function updateFilterBadge() {
    var count = activeFilterCount();
    if (!el.filterBadge) return;
    el.filterBadge.textContent = String(count);
    el.filterBadge.classList.toggle('is-visible', count > 0);
  }

  function syncControls() {
    el.searchInput.value = state.q;
    el.searchClear.classList.toggle('is-visible', state.q.length > 0);
    var statusRadios = el.statusOptions.querySelectorAll('input[name="status"]');
    Array.prototype.forEach.call(statusRadios, function (radio) {
      radio.checked = radio.value === state.status;
    });
    var radios = el.habitOptions.querySelectorAll('input[name="habit"]');
    Array.prototype.forEach.call(radios, function (radio) {
      radio.checked = radio.value === state.group;
    });
    el.familySelect.value = state.family;
    el.foundPlaceSelect.value = state.place;
    el.yearSelect.value = state.year;
    el.foreignCheck.checked = state.foreign;
    el.sortSelect.value = state.sort;
    updateFilterBadge();
  }

  function applyChange(resetLimit) {
    if (resetLimit !== false) state.limit = 24;
    syncURL();
    render();
  }

  /* ---------- filtering & sorting ---------- */

  function relevanceScore(plant, tokens) {
    var score = 0;
    var name = norm(plant.name);
    var local = norm(plant.localNames);
    var sci = norm(plant.scientificName);
    var family = norm(plant.family);
    var rest = norm([plant.habit, plant.traits, plant.location, FOUND_PLACE_LABELS[foundPlaceOf(plant)], plant.code].join(' '));
    var whole = norm(state.q).trim();
    if (name === whole) score += 300;
    tokens.forEach(function (token) {
      if (name.indexOf(token) !== -1) score += 120;
      else if (local.indexOf(token) !== -1) score += 70;
      else if (sci.indexOf(token) !== -1) score += 45;
      else if (family.indexOf(token) !== -1) score += 30;
      else if (rest.indexOf(token) !== -1) score += 8;
    });
    return score;
  }

  function sortResults(list, scores, hasQuery) {
    list.sort(function (a, b) {
      if (hasQuery && state.sort === 'code') {
        var scoreDiff = (scores.get(b) || 0) - (scores.get(a) || 0);
        if (scoreDiff !== 0) return scoreDiff;
      }
      if (state.sort === 'name') {
        return collator.compare(a.name, b.name) || codeNumber(a) - codeNumber(b);
      }
      if (state.sort === 'family') {
        return collator.compare(a.family, b.family) || collator.compare(a.name, b.name);
      }
      if (state.sort === 'year') {
        return (a.firstYear - b.firstYear) || codeNumber(a) - codeNumber(b);
      }
      return (codeNumber(a) - codeNumber(b)) || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0);
    });
    return list;
  }

  function getResults() {
    var tokens = norm(state.q).trim().split(/\s+/).filter(Boolean);
    var out = [];
    var scores = new Map();
    for (var i = 0; i < plants.length; i += 1) {
      var plant = plants[i];
      if (tokens.length) {
        var haystack = searchIndex[i];
        var matchesAll = true;
        for (var t = 0; t < tokens.length; t += 1) {
          if (haystack.indexOf(tokens[t]) === -1) { matchesAll = false; break; }
        }
        if (!matchesAll) continue;
      }
      if (state.status && statusOf(plant) !== state.status) continue;
      if (state.group && plant.habitGroup !== state.group) continue;
      if (state.family && plant.family !== state.family) continue;
      if (state.place && foundPlaceOf(plant) !== state.place) continue;
      if (state.year && String(plant.firstYear) !== state.year) continue;
      if (state.foreign && !plant.introduced) continue;
      scores.set(plant, tokens.length ? relevanceScore(plant, tokens) : 0);
      out.push(plant);
    }
    return sortResults(out, scores, tokens.length > 0);
  }

  function cardHTML(plant) {
    var shortCode = plant.code.replace(/^7-10110-003-/, '-');
    var status = statusOf(plant);
    var tags = '<span class="tag">' + esc(plant.habitGroup) + '</span>' +
      (plant.introduced ? '<span class="tag tag--gold">มาจากต่างประเทศ</span>' : '') +
      statusPill(status);
    var traits = plant.traits ? esc(plant.traits) : 'ไม่มีข้อมูลลักษณะเด่นของพืชในทะเบียน';
    var cover = plant.images && plant.images.length ? plant.images[0] : null;
    var photoSlot = '<span class="plant-card-photo' + (cover ? ' has-photo' : '') + '" aria-hidden="true">' +
      (cover ? '<img src="' + escAttr(cover.thumbUrl) + '" alt="" loading="lazy" decoding="async" width="640" height="480">' : '') +
      '</span>';
    return '<button class="plant-card" type="button" data-plant-id="' + escAttr(plant.id) + '" aria-label="ดูรายละเอียด ' + escAttr(plant.name) + ' ' + escAttr(plant.scientificName || '') + '">' +
      '<span class="plant-card-top">' + tags + '<span class="plant-code">รหัส ' + esc(shortCode) + '</span></span>' +
      '<span class="plant-card-body">' +
        '<span class="plant-card-info">' +
          '<span class="plant-name">' + esc(plant.name) + '</span>' +
          '<span class="plant-sci">' + esc(plant.scientificName || 'ไม่ระบุชื่อวิทยาศาสตร์') + '</span>' +
          '<span class="plant-family">' + esc(plant.family || 'ไม่ระบุวงศ์') + '</span>' +
        '</span>' +
        photoSlot +
      '</span>' +
      '<span class="plant-traits">' + traits + '</span>' +
      '<span class="plant-meta">' +
        '<span class="plant-meta-row"><svg class="icon" aria-hidden="true"><use href="#i-pin"></use></svg><span>' + esc(plant.location || 'ไม่ระบุบริเวณที่พบ') + '</span></span>' +
        '<span class="plant-meta-row"><svg class="icon" aria-hidden="true"><use href="#i-calendar"></use></svg><span>พบครั้งแรก พ.ศ. ' + esc(String(plant.firstYear)) + '</span></span>' +
      '</span>' +
    '</button>';
  }

  function renderChips() {
    var chips = [];
    function add(key, label) {
      chips.push('<button class="chip" type="button" data-clear="' + key + '">' + esc(label) + ' <span class="x" aria-hidden="true">×</span></button>');
    }
    if (state.status) add('status', 'สถานะ: ' + STATUS_LABELS[state.status]);
    if (state.place) add('place', 'สถานที่ที่พบ: ' + FOUND_PLACE_LABELS[state.place]);
    if (state.group) add('group', 'กลุ่มพืช: ' + state.group);
    if (state.family) add('family', 'วงศ์: ' + state.family);
    if (state.year) add('year', 'ปีที่พบครั้งแรก: พ.ศ. ' + state.year);
    if (state.foreign) add('foreign', 'มาจากต่างประเทศ');
    if (!chips.length) {
      el.chips.innerHTML = '';
      return;
    }
    el.chips.innerHTML = '<span class="chips-label">ตัวกรองที่เลือก:</span>' + chips.join('') + '<button class="chip chip--clear" type="button" data-clear="all">ล้างทั้งหมด</button>';
  }

  function render() {
    var results = getResults();
    var shown = results.slice(0, state.limit);

    el.grid.innerHTML = shown.map(cardHTML).join('');
    el.grid.hidden = results.length === 0;
    el.empty.hidden = results.length !== 0;

    if (results.length === 0) {
      el.count.textContent = 'ไม่พบรายการที่ตรงกับเงื่อนไข';
    } else if (results.length === plants.length) {
      el.count.innerHTML = 'พบ <strong>' + results.length + '</strong> รายการ จากทั้งหมด ' + plants.length + ' รายการ';
    } else {
      el.count.innerHTML = 'พบ <strong>' + results.length + '</strong> รายการ จากทั้งหมด ' + plants.length + ' รายการ';
    }

    if (results.length > state.limit) {
      el.loadWrap.hidden = false;
      el.loadMore.textContent = 'แสดงเพิ่มเติมอีก ' + Math.min(24, results.length - state.limit) + ' รายการ';
      el.loadNote.textContent = 'กำลังแสดง ' + state.limit + ' จาก ' + results.length + ' รายการ';
    } else {
      el.loadWrap.hidden = true;
    }

    renderChips();
    updateFilterBadge();
  }

  /* ---------- changing filters ---------- */

  function clearFilters(includeQuery) {
    state.status = '';
    state.group = '';
    state.family = '';
    state.place = '';
    state.year = '';
    state.foreign = false;
    if (includeQuery) state.q = '';
    state.limit = 24;
    syncControls();
    applyChange();
  }

  function clearChip(key) {
    if (key === 'status') state.status = '';
    if (key === 'place') state.place = '';
    if (key === 'group') state.group = '';
    if (key === 'family') state.family = '';
    if (key === 'year') state.year = '';
    if (key === 'foreign') state.foreign = false;
    state.limit = 24;
    syncControls();
    applyChange();
  }

  var searchTimer = null;

  function bindFilterEvents() {
    el.statusOptions.addEventListener('change', function (event) {
      if (event.target && event.target.name === 'status') {
        state.status = event.target.value;
        state.limit = 24;
        applyChange();
      }
    });

    el.habitOptions.addEventListener('change', function (event) {
      if (event.target && event.target.name === 'habit') {
        state.group = event.target.value;
        state.limit = 24;
        applyChange();
      }
    });

    el.familySelect.addEventListener('change', function () {
      state.family = el.familySelect.value;
      state.limit = 24;
      applyChange();
    });

    el.foundPlaceSelect.addEventListener('change', function () {
      state.place = el.foundPlaceSelect.value;
      state.limit = 24;
      applyChange();
    });

    el.yearSelect.addEventListener('change', function () {
      state.year = el.yearSelect.value;
      state.limit = 24;
      applyChange();
    });

    el.foreignCheck.addEventListener('change', function () {
      state.foreign = el.foreignCheck.checked;
      state.limit = 24;
      applyChange();
    });

    el.searchInput.addEventListener('input', function () {
      state.q = el.searchInput.value;
      el.searchClear.classList.toggle('is-visible', state.q.length > 0);
      window.clearTimeout(searchTimer);
      searchTimer = window.setTimeout(function () {
        state.limit = 24;
        applyChange();
      }, 160);
    });

    el.searchInput.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && el.searchInput.value) {
        event.preventDefault();
        el.searchInput.value = '';
        state.q = '';
        el.searchClear.classList.remove('is-visible');
        state.limit = 24;
        applyChange();
      }
    });

    el.searchClear.addEventListener('click', function () {
      el.searchInput.value = '';
      state.q = '';
      el.searchClear.classList.remove('is-visible');
      state.limit = 24;
      applyChange();
      el.searchInput.focus();
    });

    el.clearFilters.addEventListener('click', function () {
      clearFilters(false);
    });

    el.emptyClear.addEventListener('click', function () {
      clearFilters(true);
      el.searchInput.focus();
    });

    el.sortSelect.addEventListener('change', function () {
      state.sort = el.sortSelect.value;
      state.limit = 24;
      applyChange();
    });

    el.chips.addEventListener('click', function (event) {
      var chip = event.target.closest('[data-clear]');
      if (!chip) return;
      var key = chip.getAttribute('data-clear');
      if (key === 'all') clearFilters(false);
      else clearChip(key);
    });

    el.loadMore.addEventListener('click', function () {
      state.limit += 24;
      render();
    });
  }

  /* ---------- mobile filter drawer ---------- */

  function openFilters() {
    el.filters.classList.add('is-open');
    el.filterBackdrop.hidden = false;
    el.filterToggle.setAttribute('aria-expanded', 'true');
    root.classList.add('filters-open');
    var closeButton = el.filters.querySelector('.filter-close');
    if (closeButton) closeButton.focus({ preventScroll: true });
  }

  function closeFilters(restoreFocus) {
    if (!el.filters.classList.contains('is-open')) return;
    el.filters.classList.remove('is-open');
    el.filterBackdrop.hidden = true;
    el.filterToggle.setAttribute('aria-expanded', 'false');
    root.classList.remove('filters-open');
    if (restoreFocus !== false) el.filterToggle.focus({ preventScroll: true });
  }

  function bindDrawerEvents() {
    el.filterToggle.addEventListener('click', openFilters);
    Array.prototype.forEach.call(document.querySelectorAll('[data-filters-close]'), function (node) {
      node.addEventListener('click', function () { closeFilters(true); });
    });
    window.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && el.filters.classList.contains('is-open')) closeFilters(true);
    });
    window.addEventListener('resize', function () {
      if (window.innerWidth > 980 && el.filters.classList.contains('is-open')) closeFilters(false);
    });
  }

  /* ---------- copy helpers ---------- */

  function fallbackCopy(text) {
    var area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '0';
    area.style.left = '-9999px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.focus();
    area.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (error) { ok = false; }
    document.body.removeChild(area);
    return ok;
  }

  function copyText(text) {
    return new Promise(function (resolve) {
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(function () { resolve(true); }, function () { resolve(fallbackCopy(text)); });
      } else {
        resolve(fallbackCopy(text));
      }
    });
  }

  /* ---------- plant detail dialog ---------- */

  function factHTML(icon, label, value) {
    return '<div class="dialog-fact"><dt><svg class="icon" aria-hidden="true"><use href="#' + icon + '"></use></svg>' + esc(label) + '</dt><dd>' + esc(value) + '</dd></div>';
  }

  function galleryHTML(plant) {
    var images = plant.images || [];
    if (!images.length) return '';
    var main = images[0];
    var html = '<div class="dialog-gallery">' +
      '<button class="dialog-photo-main" type="button" data-photo-open="' + escAttr(main.fullUrl) + '" aria-label="เปิดดูรูปพรรณไม้ขนาดเต็ม">' +
        '<img src="' + escAttr(main.fullUrl) + '" alt="' + escAttr('รูปพรรณไม้ ' + plant.name) + '" loading="lazy" decoding="async" width="' + (main.width || 1600) + '" height="' + (main.height || 1200) + '">' +
        '<span class="dialog-photo-zoom"><svg class="icon" aria-hidden="true"><use href="#i-expand"></use></svg>ดูรูปขนาดเต็ม</span>' +
      '</button>';
    if (images.length > 1) {
      html += '<div class="dialog-thumbs" aria-label="รูปพรรณไม้ทั้งหมด">' + images.map(function (image, index) {
        return '<button class="dialog-thumb' + (index === 0 ? ' is-active' : '') + '" type="button" data-gallery-full="' + escAttr(image.fullUrl) + '" aria-label="ดูรูปที่ ' + (index + 1) + '">' +
          '<img src="' + escAttr(image.thumbUrl) + '" alt="" loading="lazy" decoding="async" width="640" height="480"></button>';
      }).join('') + '</div>';
    }
    html += '</div>';
    return html;
  }

  function renderDialog(plant) {
    var relatedPool = plant.family
      ? plants.filter(function (item) { return item.family === plant.family && item.id !== plant.id; })
      : plants.filter(function (item) { return item.habitGroup === plant.habitGroup && item.id !== plant.id; });
    relatedPool.sort(function (a, b) { return collator.compare(a.name, b.name); });
    var related = relatedPool.slice(0, 6);
    var relatedTitle = plant.family ? 'พรรณไม้อื่นในวงศ์ ' + plant.family : 'พรรณไม้อื่นในกลุ่ม' + plant.habitGroup;

    var html = '' +
      '<div class="dialog-kicker">' +
        statusPill(statusOf(plant)) +
        '<span class="tag">' + esc(plant.habitGroup) + '</span>' +
        (plant.introduced ? '<span class="tag tag--gold">มาจากต่างประเทศ</span>' : '') +
        '<span class="tag">' + esc(plant.family || 'ไม่ระบุวงศ์') + '</span>' +
      '</div>' +
      galleryHTML(plant) +
      '<h2 class="dialog-title" id="dialog-title">' + esc(plant.name) + '</h2>' +
      '<p class="dialog-sci">' + esc(plant.scientificName || 'ไม่ระบุชื่อวิทยาศาสตร์') + '</p>' +
      '<p class="dialog-names"><strong>ชื่อพื้นเมือง:</strong> ' + esc(plant.localNames || 'ไม่ระบุ') + '</p>' +
      '<div class="dialog-code-row">' +
        '<span class="label">รหัสพรรณไม้</span>' +
        '<code>' + esc(plant.code) + '</code>' +
        '<button class="copy-btn" type="button" data-copy-code="' + escAttr(plant.code) + '"><svg class="icon" aria-hidden="true"><use href="#i-copy"></use></svg>คัดลอก</button>' +
      '</div>' +
      '<dl class="dialog-grid">' +
        factHTML('i-sprout', 'ลักษณะวิสัย', plant.habit || 'ไม่ระบุ') +
        factHTML('i-calendar', 'ปีที่พบครั้งแรก', 'พ.ศ. ' + plant.firstYear) +
        factHTML('i-pin', 'สถานที่ที่พบ', FOUND_PLACE_LABELS[foundPlaceOf(plant)]) +
        factHTML('i-pin', 'บริเวณที่พบ', plant.location || 'ไม่ระบุ') +
        factHTML('i-family', 'วงศ์', plant.family || 'ไม่ระบุ') +
      '</dl>' +
      '<div class="dialog-block">' +
        '<h4><svg class="icon" aria-hidden="true"><use href="#i-leaf"></use></svg>ลักษณะเด่นของพืช</h4>' +
        '<p>' + esc(plant.traits || 'ไม่มีข้อมูลลักษณะเด่นของพืชในทะเบียน') + '</p>' +
      '</div>';

    if (related.length) {
      html += '<div class="related"><h4>' + esc(relatedTitle) + '</h4><div class="related-chips">' +
        related.map(function (item) {
          return '<button class="related-chip" type="button" data-related-id="' + escAttr(item.id) + '">' + esc(item.name) + '</button>';
        }).join('') +
        '</div></div>';
    }

    html += '<div class="dialog-actions">' +
      '<button class="btn btn-primary btn-sm" type="button" data-copy-link><svg class="icon" aria-hidden="true"><use href="#i-link"></use></svg>คัดลอกลิงก์รายการนี้</button>' +
      '<a class="btn btn-ghost btn-sm" href="/#map"><svg class="icon" aria-hidden="true"><use href="#i-pin"></use></svg>ดูแผนผังสวน</a>' +
      '</div>' +
      '<p class="dialog-note">ข้อมูลจากทะเบียนพรรณไม้ ปีการศึกษา 2557 ของโรงเรียนพระหฤทัยคอนแวนต์ · ข้อความและชื่อวิทยาศาสตร์คงตามต้นฉบับในทะเบียน</p>';

    el.dialogContent.innerHTML = html;
  }

  function openPlant(id, fromUrl) {
    var plant = byId.get(id);
    if (!plant) {
      if (!fromUrl) UI.showToast('ไม่พบข้อมูลพรรณไม้รายการนี้ในทะเบียน');
      if (state.id) {
        state.id = null;
        syncURL();
      }
      return;
    }

    if (!el.dialog.open) {
      dialogTrigger = fromUrl ? null : Array.prototype.slice.call(el.grid.querySelectorAll('[data-plant-id]')).filter(function (node) {
        return node.getAttribute('data-plant-id') === id;
      })[0] || null;
    }

    state.id = id;
    renderDialog(plant);
    if (!el.dialog.open) {
      if (typeof el.dialog.showModal === 'function') el.dialog.showModal();
      else el.dialog.setAttribute('open', '');
    }
    el.dialogContent.scrollTop = 0;
    UI.syncModalState();
    syncURL();
    el.dialogClose.focus({ preventScroll: true });
  }

  function bindDialogEvents() {
    if (!el.dialog) return;

    el.grid.addEventListener('click', function (event) {
      var card = event.target.closest('[data-plant-id]');
      if (!card) return;
      openPlant(card.getAttribute('data-plant-id'), false);
    });

    el.dialogClose.addEventListener('click', function () { el.dialog.close(); });

    el.dialog.addEventListener('click', function (event) {
      if (event.target === el.dialog) el.dialog.close();
    });

    el.dialog.addEventListener('close', function () {
      state.id = null;
      UI.syncModalState();
      syncURL();
      if (dialogTrigger && document.contains(dialogTrigger)) {
        var target = dialogTrigger;
        dialogTrigger = null;
        target.focus({ preventScroll: true });
      } else {
        dialogTrigger = null;
      }
    });

    el.dialogContent.addEventListener('click', function (event) {
      var photoOpen = event.target.closest('[data-photo-open]');
      if (photoOpen) {
        window.open(photoOpen.getAttribute('data-photo-open'), '_blank', 'noopener');
        return;
      }

      var galleryThumb = event.target.closest('[data-gallery-full]');
      if (galleryThumb) {
        var mainButton = el.dialogContent.querySelector('.dialog-photo-main');
        var fullUrl = galleryThumb.getAttribute('data-gallery-full');
        if (mainButton && fullUrl) {
          mainButton.setAttribute('data-photo-open', fullUrl);
          var mainImage = mainButton.querySelector('img');
          if (mainImage) mainImage.src = fullUrl;
        }
        Array.prototype.forEach.call(el.dialogContent.querySelectorAll('.dialog-thumb'), function (thumb) {
          thumb.classList.toggle('is-active', thumb === galleryThumb);
        });
        return;
      }

      var codeButton = event.target.closest('[data-copy-code]');
      if (codeButton) {
        copyText(codeButton.getAttribute('data-copy-code')).then(function (ok) {
          UI.showToast(ok ? 'คัดลอกรหัสพรรณไม้แล้ว' : 'คัดลอกไม่สำเร็จ กรุณาเลือกข้อความด้วยตนเอง');
        });
        return;
      }

      var linkButton = event.target.closest('[data-copy-link]');
      if (linkButton) {
        syncURL();
        copyText(buildShareUrl()).then(function (ok) {
          UI.showToast(ok ? 'คัดลอกลิงก์รายการนี้แล้ว' : 'คัดลอกไม่สำเร็จ กรุณาคัดลอกจากแถบที่อยู่');
        });
        return;
      }

      var related = event.target.closest('[data-related-id]');
      if (related) {
        var nextId = related.getAttribute('data-related-id');
        var nextPlant = byId.get(nextId);
        if (!nextPlant) return;
        state.id = nextId;
        renderDialog(nextPlant);
        el.dialogContent.scrollTop = 0;
        syncURL();
        el.dialogClose.focus({ preventScroll: true });
      }
    });
  }

  /* ---------- boot ---------- */

  function start(payload) {
    initData(payload);
    buildControls();
    readURL();
    syncControls();
    render();
    if (state.id) {
      openPlant(state.id, true);
    }
  }

  function loadData() {
    if (!window.fetch) return Promise.reject(new Error('fetch unavailable'));
    return window.fetch('/api/plants', { headers: { Accept: 'application/json' } }).then(function (response) {
      if (!response.ok) throw new Error('API ' + response.status);
      return response.json();
    });
  }

  bindFilterEvents();
  bindDrawerEvents();
  bindDialogEvents();

  loadData().then(start).catch(function () {
    if (window.GARDEN_DATA) {
      start(window.GARDEN_DATA);
    } else {
      el.count.textContent = 'โหลดข้อมูลพรรณไม้ไม่สำเร็จ กรุณารีเฟรชหน้าอีกครั้ง';
      el.empty.hidden = false;
    }
  });
})();
