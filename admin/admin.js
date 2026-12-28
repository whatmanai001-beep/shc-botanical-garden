/* ==========================================================================
   หลังบ้านสวนพฤกษศาสตร์โรงเรียนพระหฤทัยคอนแวนต์ · admin.js
   หน้าเว็บล้วน ไม่ใช้เฟรมเวิร์ก สื่อสารกับ /api/*
   ========================================================================== */
(function () {
  'use strict';

  const GROUPS = [
    'ไม้ต้น', 'ไม้พุ่ม', 'ไม้ล้มลุก', 'ไม้เถา/ไม้เลื้อย',
    'หมาก/ปาล์ม', 'ไม้คลุมดิน/ทอดเลื้อย', 'ไม้ล้มลุกในน้ำ', 'อื่น ๆ'
  ];
  const ROLE_LABELS = { admin: 'ผู้ดูแลระบบ', editor: 'ผู้แก้ไขข้อมูล' };
  const ROLE_DESCRIPTIONS = {
    admin: 'จัดการพรรณไม้และบัญชีผู้ใช้ได้ทั้งหมด',
    editor: 'เพิ่ม แก้ไข และลบพรรณไม้ได้'
  };
  const ACTION_META = {
    create: { icon: 'ai-plus', cls: 'create', verb: 'เพิ่มพรรณไม้' },
    update: { icon: 'ai-edit', cls: 'update', verb: 'แก้ไขพรรณไม้' },
    delete: { icon: 'ai-trash', cls: 'delete', verb: 'ลบพรรณไม้' }
  };
  const STATUS_LABELS = { seen: 'พบเห็น', not_seen: 'ไม่พบเห็น', unknown: 'ไม่ทราบสถานะ' };
  const STATUS_BADGE = { seen: 'badge--ok', not_seen: 'badge--rose', unknown: 'badge--muted' };
  const FOUND_PLACE_LABELS = {
    area_1: 'พื้นที่ 1 ที่พึ่งของมารดา นฤมลศิริ สิรินาถ',
    area_2: 'พื้นที่ 2 ศาลาน้ำพุ บอนไซ ทรงไทย',
    area_3: 'พื้นที่ 3 หนึ่งทศวรรษ กฤษณา การเวก กุหลาบ ร้องมาลัย',
    area_4: 'พื้นที่ 4 มาร์การีตา ชบาไทร ใต้ร่มธรรม',
    area_5: 'พื้นที่ 5 มงคลมาลีนำนบ เคารพ พระหฤทัย',
    searching: 'กำลังสืบค้นข้อมูลสถานที่'
  };

  function plantStatus(plant) {
    return plant && STATUS_LABELS[plant.status] ? plant.status : 'unknown';
  }

  function plantFoundPlace(plant) {
    return plant && FOUND_PLACE_LABELS[plant.foundPlace] ? plant.foundPlace : 'searching';
  }

  const state = {
    me: null,
    plants: [],
    users: [],
    activity: [],
    page: 1,
    pageSize: 20,
    search: '',
    group: '',
    plantPk: null,
    photoBusy: false,
    pendingPhotos: [],
    pendingUpload: null,
    photoSeq: 0
  };

  const el = {};
  let toastTimer = null;

  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const norm = (value) => String(value == null ? '' : value).normalize('NFKC').toLowerCase();

  function codeNumber(code) {
    const match = /(\d+)(?:\/\d+)?$/.exec(String(code || ''));
    return match ? parseInt(match[1], 10) : 999999;
  }

  const dtfDateTime = new Intl.DateTimeFormat('th-TH', {
    day: 'numeric', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok'
  });
  const dtfDate = new Intl.DateTimeFormat('th-TH', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Bangkok'
  });

  function fmtDateTime(iso) {
    if (!iso) return '—';
    const date = new Date(iso);
    return isNaN(date.getTime()) ? '—' : dtfDateTime.format(date);
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    const date = new Date(iso);
    return isNaN(date.getTime()) ? '—' : dtfDate.format(date);
  }

  function cacheEls() {
    el.boot = $('#boot');
    el.loginView = $('#login-view');
    el.loginForm = $('#login-form');
    el.loginUsername = $('#login-username');
    el.loginPassword = $('#login-password');
    el.loginPasswordToggle = $('#login-password-toggle');
    el.loginError = $('#login-error');
    el.loginSubmit = $('#login-submit');

    el.appView = $('#app-view');
    el.sidebar = $('#sidebar');
    el.sidebarBackdrop = $('#sidebar-backdrop');
    el.menuToggle = $('#menu-toggle');
    el.logoutButton = $('#logout-button');
    el.topbarTitle = $('#topbar-title');
    el.userAvatar = $('#user-avatar');
    el.userName = $('#user-name');
    el.userRole = $('#user-role');
    el.main = $('#main');
    el.modal = $('#modal');
    el.modalCard = $('#modal-card');
    el.toast = $('#toast');

    el.ovRecords = $('#ov-records');
    el.ovFamilies = $('#ov-families');
    el.ovSci = $('#ov-sci');
    el.ovIntroduced = $('#ov-introduced');
    el.ovUpdated = $('#ov-updated');
    el.ovUpdatedBy = $('#ov-updated-by');
    el.ovGroups = $('#ov-groups');
    el.ovActivity = $('#ov-activity');
    el.overviewName = $('#overview-name');

    el.plantsLead = $('#plants-lead');
    el.plantsSearch = $('#plants-search');
    el.plantsGroupFilter = $('#plants-group-filter');
    el.plantsTbody = $('#plants-tbody');
    el.plantsTableWrap = $('#plants-tbody') ? $('#plants-tbody').closest('.table-wrap') : null;
    el.plantsEmpty = $('#plants-empty');
    el.plantsClearSearch = $('#plants-clear-search');
    el.plantsPagination = $('#plants-pagination');
    el.plantsRange = $('#plants-range');
    el.plantsPageLabel = $('#plants-page-label');
    el.plantsPrev = $('#plants-prev');
    el.plantsNext = $('#plants-next');

    el.plantForm = $('#plant-form');
    el.plantFormEyebrow = $('#plant-form-eyebrow');
    el.plantFormTitle = $('#plant-form-title');
    el.plantFormLead = $('#plant-form-lead');
    el.plantFormError = $('#plant-form-error');
    el.plantSave = $('#plant-save');
    el.plantDelete = $('#plant-delete');
    el.plantSuggestCode = $('#pf-suggest-code');

    el.photoNewNote = $('#photo-new-note');
    el.photoManager = $('#photo-manager');
    el.photoDrop = $('#photo-drop');
    el.photoDropTitle = $('#photo-drop-title');
    el.photoHint = $('#photo-hint');
    el.photoInput = $('#photo-input');
    el.photoPick = $('#photo-pick');
    el.photoProgress = $('#photo-progress');
    el.photoProgressText = $('#photo-progress-text');
    el.photoError = $('#photo-error');
    el.photoGrid = $('#photo-grid');
    el.photoEmpty = $('#photo-empty');
    el.photoCount = $('#photo-count');

    el.usersTbody = $('#users-tbody');
    el.userAddButton = $('#user-add-button');

    el.activityList = $('#activity-list');
    el.activityRefresh = $('#activity-refresh');

    el.passwordForm = $('#password-form');
    el.passwordError = $('#password-error');
    el.passwordSave = $('#password-save');
  }

  /* ---------- api ---------- */

  async function api(path, options) {
    const opts = Object.assign({ method: 'GET', credentials: 'same-origin', headers: { Accept: 'application/json' } }, options || {});
    if (typeof FormData !== 'undefined' && opts.body instanceof FormData) {
      // ให้เบราว์เซอร์กำหนด multipart boundary เอง
    } else if (opts.body && typeof opts.body !== 'string') {
      opts.headers = Object.assign({}, opts.headers, { 'Content-Type': 'application/json' });
      opts.body = JSON.stringify(opts.body);
    }
    let response;
    try {
      response = await fetch('/api' + path, opts);
    } catch (error) {
      const networkError = new Error('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่');
      networkError.network = true;
      throw networkError;
    }
    let data = {};
    try { data = await response.json(); } catch (error) { data = {}; }
    if (!response.ok) {
      const err = new Error(data.error || ('การทำงานไม่สำเร็จ (รหัส ' + response.status + ')'));
      err.status = response.status;
      err.field = data.field || null;
      if (response.status === 401 && path !== '/auth/login' && path !== '/auth/me') {
        handleSessionExpired();
      }
      throw err;
    }
    return data;
  }

  /* ---------- small UI helpers ---------- */

  function showToast(message, isError) {
    if (!el.toast) return;
    window.clearTimeout(toastTimer);
    el.toast.textContent = message;
    el.toast.classList.toggle('is-error', !!isError);
    el.toast.classList.add('is-visible');
    toastTimer = window.setTimeout(() => el.toast.classList.remove('is-visible'), 3400);
  }

  function setButtonBusy(button, busy, busyText) {
    if (!button) return;
    if (busy) {
      if (!button.dataset.idleHtml) button.dataset.idleHtml = button.innerHTML;
      button.disabled = true;
      button.textContent = busyText || 'กำลังบันทึก...';
    } else {
      button.disabled = false;
      if (button.dataset.idleHtml) {
        button.innerHTML = button.dataset.idleHtml;
        delete button.dataset.idleHtml;
      }
    }
  }

  function isAdmin() {
    return !!(state.me && state.me.role === 'admin');
  }

  function initialOf(name) {
    const chars = Array.from(String(name || '').trim());
    return chars.length ? chars[0] : 'ผ';
  }

  function findPlant(pk) {
    return state.plants.find((plant) => String(plant.pk) === String(pk)) || null;
  }

  function displayNameForUsername(username) {
    if (username === state.me?.username) return state.me.displayName || username;
    const user = state.users.find((item) => item.username === username);
    if (user) return user.displayName || user.username;
    if (username === 'seed') return 'นำเข้าจากทะเบียนเดิม';
    return username || 'ไม่ระบุ';
  }

  function icon(name) {
    return '<svg class="icon" aria-hidden="true"><use href="#' + name + '"></use></svg>';
  }

  /* ---------- modal ---------- */

  function openModal(html) {
    el.modalCard.innerHTML = html;
    if (typeof el.modal.showModal === 'function') {
      if (!el.modal.open) el.modal.showModal();
    } else {
      el.modal.setAttribute('open', '');
    }
  }

  function closeModal() {
    if (!el.modal) return;
    if (typeof el.modal.close === 'function' && el.modal.open) el.modal.close();
    else el.modal.removeAttribute('open');
  }

  function modalHead(eyebrow, title, lead) {
    return '<div class="modal-head"><div>' +
      (eyebrow ? '<p class="eyebrow">' + esc(eyebrow) + '</p>' : '') +
      '<h2 id="modal-title">' + esc(title) + '</h2>' +
      (lead ? '<p>' + esc(lead) + '</p>' : '') +
      '</div><button class="icon-btn modal-close" type="button" data-modal-close aria-label="ปิดหน้าต่าง">' + icon('ai-close') + '</button></div>';
  }

  function showFormError(errorBox, error, scope) {
    if (!errorBox) return;
    errorBox.textContent = error.message || 'เกิดข้อผิดพลาด กรุณาลองใหม่';
    errorBox.hidden = false;
    if (scope) {
      $$('[aria-invalid="true"]', scope).forEach((node) => node.removeAttribute('aria-invalid'));
    }
    if (error.field && scope) {
      const field = scope.querySelector('[name="' + error.field + '"]');
      if (field) {
        field.setAttribute('aria-invalid', 'true');
        if (typeof field.focus === 'function') field.focus({ preventScroll: false });
      }
    }
  }

  function clearFormError(errorBox, scope) {
    if (errorBox) {
      errorBox.hidden = true;
      errorBox.textContent = '';
    }
    if (scope) {
      $$('[aria-invalid="true"]', scope).forEach((node) => node.removeAttribute('aria-invalid'));
    }
  }

  /* ---------- session / login ---------- */

  function showLogin(message) {
    state.me = null;
    state.plants = [];
    state.users = [];
    state.activity = [];
    closeSidebar();
    closeModal();
    el.appView.hidden = true;
    el.loginView.hidden = false;
    el.boot.hidden = true;
    el.loginError.hidden = !message;
    el.loginError.textContent = message || '';
    el.loginSubmit.disabled = false;
    el.loginPassword.value = '';
    if (!message) el.loginUsername.value = '';
    window.setTimeout(() => {
      if (el.loginUsername.value) el.loginPassword.focus();
      else el.loginUsername.focus();
    }, 60);
  }

  function handleSessionExpired() {
    if (!state.me) return;
    showLogin('เซสชันหมดอายุเพื่อความปลอดภัย กรุณาเข้าสู่ระบบอีกครั้ง');
  }

  function applyUserUI() {
    if (!state.me) return;
    const user = state.me;
    el.userName.textContent = user.displayName;
    el.userRole.textContent = ROLE_LABELS[user.role] || user.role;
    el.userAvatar.textContent = initialOf(user.displayName);
    el.overviewName.textContent = (user.displayName || '').split(/\s+/)[0] || user.displayName;
    $$('[data-admin-only]').forEach((node) => { node.hidden = !isAdmin(); });
  }

  async function handleLogin(event) {
    event.preventDefault();
    clearFormError(el.loginError);
    const username = el.loginUsername.value.trim();
    const password = el.loginPassword.value;
    if (!username || !password) {
      el.loginError.textContent = 'กรุณากรอกชื่อผู้ใช้และรหัสผ่านให้ครบถ้วน';
      el.loginError.hidden = false;
      (username ? el.loginPassword : el.loginUsername).focus();
      return;
    }
    setButtonBusy(el.loginSubmit, true, 'กำลังเข้าสู่ระบบ...');
    try {
      const data = await api('/auth/login', { method: 'POST', body: { username, password } });
      state.me = data.user;
      el.loginPassword.value = '';
      el.loginError.hidden = true;
      await enterApp();
    } catch (error) {
      el.loginError.textContent = error.message;
      el.loginError.hidden = false;
      el.loginPassword.focus();
      el.loginPassword.select();
    } finally {
      setButtonBusy(el.loginSubmit, false);
    }
  }

  async function handleLogout() {
    el.logoutButton.disabled = true;
    try { await api('/auth/logout', { method: 'POST' }); } catch (error) { /* ออกจากระบบฝั่งหน้าเว็บได้เสมอ */ }
    el.logoutButton.disabled = false;
    history.replaceState(null, '', window.location.pathname + window.location.search);
    showLogin();
    showToast('ออกจากระบบเรียบร้อยแล้ว');
  }

  function togglePasswordVisibility() {
    const showing = el.loginPassword.type === 'text';
    el.loginPassword.type = showing ? 'password' : 'text';
    el.loginPasswordToggle.setAttribute('aria-pressed', String(!showing));
    el.loginPasswordToggle.setAttribute('aria-label', showing ? 'แสดงรหัสผ่าน' : 'ซ่อนรหัสผ่าน');
    el.loginPassword.focus();
  }

  async function enterApp() {
    el.loginView.hidden = true;
    el.appView.hidden = false;
    el.boot.hidden = true;
    applyUserUI();
    await refreshAll(false);
    if (!state.me) return;
    await handleRoute();
  }

  async function boot() {
    try {
      const data = await api('/auth/me');
      state.me = data.user;
      await enterApp();
    } catch (error) {
      if (error.status === 401) showLogin();
      else {
        showLogin(error.message || 'เปิดหน้าหลังบ้านไม่สำเร็จ กรุณาลองใหม่');
      }
    } finally {
      if (el.boot) el.boot.hidden = true;
    }
  }

  /* ---------- data refresh ---------- */

  async function refreshAll(showError) {
    if (!state.me) return;
    try {
      const jobs = [api('/admin/plants'), api('/admin/activity?limit=60')];
      if (isAdmin()) jobs.push(api('/admin/users'));
      const results = await Promise.all(jobs);
      state.plants = results[0].plants || [];
      state.activity = results[1].items || [];
      if (results[2]) state.users = results[2].users || [];
      renderAll();
    } catch (error) {
      if (error.status !== 401 && showError !== false) showToast(error.message, true);
    }
  }

  function renderAll() {
    populateGroupFilter();
    renderOverview();
    renderPlants();
    renderUsers();
    renderActivity();
  }

  function populateGroupFilter() {
    const counts = {};
    GROUPS.forEach((group) => { counts[group] = 0; });
    state.plants.forEach((plant) => {
      if (Object.prototype.hasOwnProperty.call(counts, plant.habitGroup)) counts[plant.habitGroup] += 1;
    });
    if (state.group && !counts[state.group]) state.group = '';
    el.plantsGroupFilter.innerHTML = '<option value="">ทุกกลุ่มพืช (' + state.plants.length + ')</option>' +
      GROUPS.filter((group) => counts[group] > 0)
        .map((group) => '<option value="' + esc(group) + '">' + esc(group) + ' (' + counts[group] + ')</option>')
        .join('');
    el.plantsGroupFilter.value = state.group;
  }

  /* ---------- overview ---------- */

  function renderOverview() {
    const total = state.plants.length;
    const families = new Set();
    const scientific = new Set();
    let introduced = 0;
    let latest = null;

    state.plants.forEach((plant) => {
      if ((plant.family || '').trim()) families.add(plant.family.trim());
      const sci = (plant.scientificName || '').trim().replace(/\s+/g, ' ').toLowerCase();
      if (sci) scientific.add(sci);
      if (plant.introduced) introduced += 1;
      if (plant.updatedAt && plant.updatedBy !== 'seed' && (!latest || plant.updatedAt > latest.updatedAt)) latest = plant;
    });

    el.ovRecords.textContent = String(total);
    el.ovFamilies.textContent = String(families.size);
    el.ovSci.textContent = 'ชื่อวิทยาศาสตร์ ' + scientific.size + ' ชื่อ';
    el.ovIntroduced.textContent = String(introduced);

    if (latest) {
      el.ovUpdated.textContent = fmtDate(latest.updatedAt);
      el.ovUpdatedBy.textContent = 'โดย ' + displayNameForUsername(latest.updatedBy);
    } else {
      el.ovUpdated.textContent = '—';
      el.ovUpdatedBy.textContent = 'อ้างอิงทะเบียนเดิม ปี 2557';
    }

    const counts = {};
    GROUPS.forEach((group) => { counts[group] = 0; });
    state.plants.forEach((plant) => {
      if (Object.prototype.hasOwnProperty.call(counts, plant.habitGroup)) counts[plant.habitGroup] += 1;
    });
    const rows = GROUPS.map((group) => ({ name: group, count: counts[group] })).filter((row) => row.count > 0);
    const max = Math.max(1, ...rows.map((row) => row.count));
    el.ovGroups.innerHTML = rows.map((row) => {
      const percent = total ? Math.round((row.count / total) * 100) : 0;
      return '<div class="bar-item">' +
        '<div class="bar-item-head"><span>' + esc(row.name) + '</span><span><strong>' + row.count + '</strong> รายการ · ' + percent + '%</span></div>' +
        '<div class="bar-track"><div class="bar-fill" style="width:' + Math.max(4, Math.round((row.count / max) * 100)) + '%"></div></div>' +
        '</div>';
    }).join('') || '<p class="activity-empty">ยังไม่มีข้อมูลกลุ่มพืช</p>';

    el.ovActivity.innerHTML = activityListHTML(state.activity.slice(0, 5));
  }

  /* ---------- plants list ---------- */

  function renderPlants() {
    const tokens = norm(state.search).trim().split(/\s+/).filter(Boolean);
    const list = state.plants.filter((plant) => {
      if (state.group && plant.habitGroup !== state.group) return false;
      if (!tokens.length) return true;
      const haystack = norm([
        plant.code, plant.name, plant.localNames, plant.scientificName,
        plant.family, plant.habitGroup, plant.habit, plant.location,
        FOUND_PLACE_LABELS[plantFoundPlace(plant)], STATUS_LABELS[plantStatus(plant)]
      ].join(' '));
      return tokens.every((token) => haystack.indexOf(token) !== -1);
    }).sort((a, b) => (codeNumber(a.code) - codeNumber(b.code)) || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0) || (a.pk - b.pk));

    const total = list.length;
    const pages = Math.max(1, Math.ceil(total / state.pageSize));
    if (state.page > pages) state.page = pages;
    if (state.page < 1) state.page = 1;
    const start = (state.page - 1) * state.pageSize;
    const shown = list.slice(start, start + state.pageSize);
    const filtering = tokens.length > 0 || !!state.group;

    el.plantsLead.textContent = filtering
      ? 'พบ ' + total + ' รายการจากทั้งหมด ' + state.plants.length + ' รายการในทะเบียน'
      : 'ทั้งหมด ' + state.plants.length + ' รายการในทะเบียน · แสดง ' + state.pageSize + ' รายการต่อหน้า';

    const hasRows = total > 0;
    el.plantsTableWrap.hidden = !hasRows;
    el.plantsEmpty.hidden = hasRows;
    el.plantsPagination.hidden = !hasRows;

    el.plantsTbody.innerHTML = shown.map((plant) => {
      return '<tr>' +
        '<td class="cell-plant"><strong>' + esc(plant.name) + '</strong>' +
          (plant.scientificName ? '<small class="sci-name">' + esc(plant.scientificName) + '</small>' : '') +
          '<span class="cell-code">' + esc(plant.code) + '</span></td>' +
        '<td><span class="badge-group"><span class="badge">' + esc(plant.habitGroup) + '</span>' +
          '<span class="badge ' + STATUS_BADGE[plantStatus(plant)] + '">' + STATUS_LABELS[plantStatus(plant)] + '</span>' +
          (plant.introduced ? '<span class="badge badge--gold">ต่างประเทศ</span>' : '') + '</span></td>' +
        '<td class="col-optional cell-family">' + esc(plant.family || '—') + '</td>' +
        '<td class="col-optional cell-year">' + (plant.firstYear ? 'พ.ศ. ' + esc(String(plant.firstYear)) : '—') + '</td>' +
        '<td class="col-optional cell-updated" title="' + esc(fmtDateTime(plant.updatedAt)) + (plant.updatedBy ? ' โดย ' + esc(displayNameForUsername(plant.updatedBy)) : '') + '">' + esc(fmtDate(plant.updatedAt)) + '</td>' +
        '<td class="col-actions"><span class="cell-actions">' +
          '<a class="icon-btn" href="#/plant/' + plant.pk + '" aria-label="แก้ไข ' + esc(plant.name) + '" title="แก้ไข">' + icon('ai-edit') + '</a>' +
          '<button class="icon-btn icon-btn--danger" type="button" data-delete-pk="' + plant.pk + '" aria-label="ลบ ' + esc(plant.name) + '" title="ลบ">' + icon('ai-trash') + '</button>' +
        '</span></td>' +
      '</tr>';
    }).join('');

    if (hasRows) {
      const from = start + 1;
      const to = Math.min(start + state.pageSize, total);
      el.plantsRange.textContent = 'แสดง ' + from + '–' + to + ' จาก ' + total + ' รายการ';
      el.plantsPageLabel.textContent = 'หน้า ' + state.page + ' จาก ' + pages;
      el.plantsPrev.disabled = state.page <= 1;
      el.plantsNext.disabled = state.page >= pages;
    }
  }

  function clearPlantFilters() {
    state.search = '';
    state.group = '';
    state.page = 1;
    el.plantsSearch.value = '';
    el.plantsGroupFilter.value = '';
    renderPlants();
    el.plantsSearch.focus();
  }

  function openDeletePlantModal(pk, afterDelete) {
    const plant = findPlant(pk);
    if (!plant) {
      showToast('ไม่พบพรรณไม้รายการนี้ อาจถูกลบไปแล้ว', true);
      refreshAll();
      return;
    }
    openModal(
      modalHead('ยืนยันการลบ', 'ลบพรรณไม้นี้?', '') +
      '<p class="modal-plain">รายการนี้จะหายจากฐานข้อมูลบนเว็บไซต์ทันที และไม่สามารถกู้คืนได้จากหน้าเว็บ แต่ยังดูประวัติการลบได้ในหน้า “ประวัติการแก้ไข”</p>' +
      '<div class="modal-plant"><strong>' + esc(plant.name) + '</strong><small>' + esc(plant.code) +
        (plant.scientificName ? ' · ' + esc(plant.scientificName) : '') + '</small></div>' +
      '<p class="form-error" id="delete-error" role="alert" hidden></p>' +
      '<div class="modal-actions"><button class="btn btn-ghost" type="button" data-modal-close>ยกเลิก</button>' +
        '<button class="btn btn-danger" id="confirm-delete" type="button">' + icon('ai-trash') + 'ลบรายการนี้</button></div>'
    );
    const button = $('#confirm-delete');
    button.addEventListener('click', async () => {
      clearFormError($('#delete-error'));
      setButtonBusy(button, true, 'กำลังลบ...');
      try {
        await api('/admin/plants/' + plant.pk, { method: 'DELETE' });
        closeModal();
        showToast('ลบ “' + plant.name + '” ออกจากทะเบียนแล้ว');
        await refreshAll();
        if (typeof afterDelete === 'function') afterDelete();
      } catch (error) {
        showFormError($('#delete-error'), error);
        setButtonBusy(button, false);
      }
    });
  }

  /* ---------- plant form ---------- */

  function suggestNextCode() {
    const prefixes = new Map();
    let bestPrefix = '7-10110-003-';
    let bestCount = 0;
    let width = 3;
    let maxNumber = 0;

    state.plants.forEach((plant) => {
      const match = /^(.*-)(\d+)(?:\/\d+)?$/.exec(plant.code || '');
      if (!match) return;
      const prefix = match[1];
      prefixes.set(prefix, (prefixes.get(prefix) || 0) + 1);
      if ((prefixes.get(prefix) || 0) > bestCount) {
        bestCount = prefixes.get(prefix);
        bestPrefix = prefix;
      }
    });
    state.plants.forEach((plant) => {
      const match = /^(.*-)(\d+)(?:\/\d+)?$/.exec(plant.code || '');
      if (!match || match[1] !== bestPrefix) return;
      const num = parseInt(match[2], 10);
      if (num > maxNumber) {
        maxNumber = num;
        width = Math.max(3, match[2].length);
      }
    });
    return bestPrefix + String(maxNumber + 1).padStart(width, '0');
  }

  function clearPlantErrors() {
    el.plantFormError.hidden = true;
    el.plantFormError.textContent = '';
    $$('.field-error', el.plantForm).forEach((node) => { node.hidden = true; node.textContent = ''; });
    $$('[aria-invalid="true"]', el.plantForm).forEach((node) => node.removeAttribute('aria-invalid'));
  }

  function clearPlantFieldError(target) {
    if (!target || !target.name) return;
    target.removeAttribute('aria-invalid');
    const errorNode = el.plantForm.querySelector('[data-error-for="' + target.name + '"]');
    if (errorNode) {
      errorNode.hidden = true;
      errorNode.textContent = '';
    }
  }

  function openPlantForm(pk) {
    let plant = null;
    if (pk) {
      plant = findPlant(pk);
      if (!plant) {
        showToast('ไม่พบพรรณไม้รายการนี้ อาจถูกลบไปแล้ว', true);
        window.location.hash = '#/plants';
        return false;
      }
    }
    const editing = !!plant;
    state.plantPk = editing ? plant.pk : null;
    clearPendingPhotos();
    el.plantForm.reset();
    clearPlantErrors();
    el.plantFormEyebrow.textContent = editing ? 'แก้ไขรายการในทะเบียน' : 'เพิ่มรายการใหม่';
    el.plantFormTitle.textContent = editing ? plant.name : 'เพิ่มพรรณไม้';
    el.plantFormLead.textContent = editing
      ? 'แก้ไขข้อมูลด้านล่างแล้วกดบันทึก ข้อมูลบนเว็บไซต์จะอัปเดตทันที'
      : 'กรอกรายละเอียดเท่าที่มี โดยคงชื่อวิทยาศาสตร์ตามที่ครูตรวจสอบแล้ว';
    el.plantDelete.hidden = !editing;

    const f = el.plantForm.elements;
    if (plant) {
      f.code.value = plant.code || '';
      f.name.value = plant.name || '';
      f.localNames.value = plant.localNames || '';
      f.scientificName.value = plant.scientificName || '';
      f.family.value = plant.family || '';
      f.habit.value = plant.habit || '';
      f.habitGroup.value = plant.habitGroup || '';
      f.traits.value = plant.traits || '';
      f.location.value = plant.location || '';
      f.foundPlace.value = plantFoundPlace(plant);
      f.firstYear.value = plant.firstYear || 2557;
      f.introduced.checked = !!plant.introduced;
      f.status.value = plantStatus(plant);
    } else {
      f.firstYear.value = 2557;
      f.habitGroup.value = '';
      f.foundPlace.value = 'searching';
      f.status.value = 'unknown';
      f.code.placeholder = 'เช่น ' + suggestNextCode();
    }
    // รูปพรรณไม้: สร้างใหม่เลือกไว้ก่อนได้แล้วอัปโหลดตอนกดบันทึก ส่วนแก้ไขอัปโหลดทันทีที่เลือก
    state.photoBusy = false;
    el.photoNewNote.hidden = editing;
    el.photoManager.hidden = false;
    el.photoInput.value = '';
    el.photoInput.disabled = false;
    el.photoPick.disabled = false;
    el.photoProgress.hidden = true;
    el.photoError.hidden = true;
    el.photoError.textContent = '';
    el.photoDrop.classList.remove('is-dragover');
    renderPlantPhotos(plant);
    return true;
  }

  function plantPayload() {
    const f = el.plantForm.elements;
    return {
      code: f.code.value.trim(),
      name: f.name.value.trim(),
      localNames: f.localNames.value,
      scientificName: f.scientificName.value,
      family: f.family.value,
      habit: f.habit.value,
      habitGroup: f.habitGroup.value,
      traits: f.traits.value,
      location: f.location.value,
      foundPlace: f.foundPlace.value,
      firstYear: f.firstYear.value.trim(),
      introduced: f.introduced.checked,
      status: f.status.value
    };
  }

  function showPlantError(error) {
    clearPlantErrors();
    el.plantFormError.textContent = error.message || 'บันทึกไม่สำเร็จ กรุณาลองใหม่';
    el.plantFormError.hidden = false;
    if (error.field) {
      const field = el.plantForm.elements[error.field];
      const errorNode = el.plantForm.querySelector('[data-error-for="' + error.field + '"]');
      if (errorNode) {
        errorNode.textContent = error.message;
        errorNode.hidden = false;
      }
      if (field && typeof field.focus === 'function') {
        if (field.setAttribute) field.setAttribute('aria-invalid', 'true');
        const card = field.closest('.form-card');
        if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        field.focus({ preventScroll: true });
      }
    } else {
      el.plantFormError.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  async function handlePlantSubmit(event) {
    event.preventDefault();
    clearPlantErrors();
    const editingPk = state.plantPk;
    const payload = plantPayload();
    setButtonBusy(el.plantSave, true, 'กำลังบันทึก...');
    try {
      let result;
      if (editingPk) result = await api('/admin/plants/' + editingPk, { method: 'PUT', body: payload });
      else result = await api('/admin/plants', { method: 'POST', body: payload });
      state.plantPk = null;
      await refreshAll();
      if (editingPk) {
        showToast('บันทึกการแก้ไขแล้ว ข้อมูลบนเว็บไซต์อัปเดตทันที');
        if (window.location.hash === '#/plants') handleRoute();
        else window.location.hash = '#/plants';
      } else {
        const newPk = result && result.plant ? result.plant.pk : null;
        const queued = state.pendingPhotos.slice();
        if (newPk && queued.length) {
          queued.forEach((item) => { try { URL.revokeObjectURL(item.url); } catch (error) { /* ไม่กระทบการอัปโหลด */ } });
          state.pendingPhotos = [];
          state.pendingUpload = { pk: newPk, files: queued.map((item) => item.file) };
        }
        showToast(queued.length ? 'เพิ่มพรรณไม้แล้ว กำลังอัปโหลดรูปให้เลย...' : 'เพิ่มพรรณไม้แล้ว เพิ่มรูปพรรณไม้ต่อได้เลย');
        if (newPk) window.location.hash = '#/plant/' + newPk;
        else window.location.hash = '#/plants';
      }
    } catch (error) {
      if (error.status !== 401) showPlantError(error);
    } finally {
      setButtonBusy(el.plantSave, false);
    }
  }

  /* ---------- plant photos: Google Drive originals + web-optimised WebP ---------- */

  function formatBytes(bytes) {
    const value = Number(bytes) || 0;
    if (value >= 1024 * 1024) return (value / (1024 * 1024)).toFixed(1) + ' MB';
    return Math.max(1, Math.round(value / 1024)) + ' KB';
  }

  function clearPendingPhotos() {
    state.pendingPhotos.forEach((item) => {
      try { URL.revokeObjectURL(item.url); } catch (error) { /* ไม่สำคัญ */ }
    });
    state.pendingPhotos = [];
  }

  function updatePhotoUi() {
    const editing = !!state.plantPk;
    const images = editing ? ((findPlant(state.plantPk) || {}).images || []) : [];
    const pending = state.pendingPhotos.length;
    const count = editing ? images.length : pending;

    el.photoPick.textContent = editing ? 'อัปโหลดรูป' : 'เลือกรูป';
    el.photoDropTitle.textContent = editing ? 'ลากรูปมาวางที่นี่ หรือกดปุ่มอัปโหลดรูป' : 'ลากรูปมาวางที่นี่ หรือเลือกรูปจากอุปกรณ์';
    el.photoHint.textContent = editing
      ? 'กด “อัปโหลดรูป” แล้วเลือกรูปได้เลย ระบบจะอัปโหลดทันที ส่วนไฟล์ต้นฉบับจะเก็บใน Google Drive แยกโฟลเดอร์ตามรหัสพรรณไม้'
      : 'ระบบจะย่อรูปเป็น WebP 2 ขนาด และอัปโหลดขึ้น Google Drive ให้อัตโนมัติเมื่อกด “บันทึกและอัปโหลดรูป” ด้านล่าง';
    el.photoEmpty.textContent = editing ? 'ยังไม่มีรูปสำหรับพรรณไม้นี้' : 'ยังไม่ได้เลือกรูป (ไม่บังคับ)';
    el.photoEmpty.hidden = count > 0;
    el.photoCount.hidden = count === 0;
    el.photoCount.textContent = editing ? count + ' รูป' : count + ' รูป รออัปโหลด';

    el.plantSave.innerHTML = editing
      ? icon('ai-check') + 'บันทึกการแก้ไข'
      : icon('ai-check') + (pending ? 'บันทึกและอัปโหลดรูป (' + pending + ')' : 'บันทึกข้อมูล');
  }

  function renderPlantPhotos(plant) {
    const images = (plant && plant.images) || [];
    let html = images.map((image) => {
      const meta = image.width + ' × ' + image.height + ' px · ' + fmtDate(image.createdAt) + ' · ' + formatBytes(image.sizeBytes);
      return '<figure class="photo-item' + (image.isCover ? ' is-cover' : '') + '">' +
        '<div class="photo-frame"><img src="' + esc(image.thumbUrl) + '" alt="' + esc('รูปพรรณไม้ ' + (plant ? plant.name : '')) + '" decoding="async" width="' + (image.width || 640) + '" height="' + (image.height || 480) + '">' +
          (image.isCover ? '<span class="photo-cover-badge">รูปปก</span>' : '') + '</div>' +
        '<figcaption><span class="photo-name" title="' + esc(image.originalName) + '">' + esc(image.originalName || 'รูปภาพ') + '</span>' +
          '<span class="photo-meta" title="อัปโหลดโดย ' + esc(displayNameForUsername(image.uploadedBy)) + '">' + esc(meta) + '</span></figcaption>' +
        '<div class="photo-actions">' +
          (image.isCover ? '' : '<button class="btn btn-ghost btn-xs" type="button" data-photo-cover="' + image.id + '"' + (state.photoBusy ? ' disabled' : '') + '>ตั้งเป็นรูปปก</button>') +
          (image.driveUrl ? '<a class="btn btn-ghost btn-xs" href="' + esc(image.driveUrl) + '" target="_blank" rel="noopener">เปิดต้นฉบับ</a>' : '') +
          '<button class="btn btn-ghost btn-xs btn-photo-delete" type="button" data-photo-delete="' + image.id + '"' + (state.photoBusy ? ' disabled' : '') + '>ลบจากเว็บ</button>' +
        '</div>' +
      '</figure>';
    }).join('');

    if (!state.plantPk) {
      html += state.pendingPhotos.map((item) => {
        const fileName = item.file.name || 'รูปภาพ';
        return '<figure class="photo-item is-pending">' +
          '<div class="photo-frame"><img src="' + esc(item.url) + '" alt="' + esc('ตัวอย่างรูป ' + fileName) + '" decoding="async">' +
            '<span class="photo-pending-badge">รออัปโหลด</span></div>' +
          '<figcaption><span class="photo-name" title="' + esc(fileName) + '">' + esc(fileName) + '</span>' +
            '<span class="photo-meta">' + esc(formatBytes(item.file.size)) + ' · จะอัปโหลดเมื่อกดบันทึก</span></figcaption>' +
          '<div class="photo-actions">' +
            '<button class="btn btn-ghost btn-xs btn-photo-delete" type="button" data-pending-remove="' + esc(item.id) + '"' + (state.photoBusy ? ' disabled' : '') + '>เอาออกจากรายการ</button>' +
          '</div>' +
        '</figure>';
      }).join('');
    }

    el.photoGrid.innerHTML = html;
    updatePhotoUi();
  }

  function clearPhotoError() {
    el.photoError.hidden = true;
    el.photoError.textContent = '';
  }

  function showPhotoError(message) {
    el.photoError.textContent = message;
    el.photoError.hidden = false;
  }

  function setPhotoBusy(busy, text) {
    state.photoBusy = busy;
    el.photoProgress.hidden = !busy;
    if (text && el.photoProgressText) el.photoProgressText.textContent = text;
    el.photoInput.disabled = busy;
    el.photoPick.disabled = busy;
    $$('.photo-actions button', el.photoGrid).forEach((button) => { button.disabled = busy; });
  }

  async function decodeImageSource(file) {
    let blob = file;
    const name = String(file.name || '');
    const isHeic = /^image\/hei[cf]$/i.test(file.type) || /\.hei[cf]$/i.test(name);
    if (isHeic) {
      if (typeof window.heic2any !== 'function') {
        throw new Error('ยังโหลดตัวแปลงไฟล์ HEIC ไม่สำเร็จ กรุณาลองใหม่หรือแปลงเป็น JPG ก่อน');
      }
      const converted = await window.heic2any({ blob: file, toType: 'image/jpeg', quality: 0.9 });
      blob = Array.isArray(converted) ? converted[0] : converted;
    }
    if (typeof createImageBitmap === 'function') {
      try { return await createImageBitmap(blob); } catch (error) { /* ลองวิธีสำรองด้านล่าง */ }
    }
    return await new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(blob);
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('เปิดไฟล์รูปนี้ไม่ได้ อาจเป็นไฟล์เสียหรือไม่รองรับ')); };
      img.src = url;
    });
  }

  function canvasToWebp(canvas, quality) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('เบราว์เซอร์นี้สร้างรูป WebP ไม่ได้ กรุณาใช้ Chrome หรือ Edge'));
      }, 'image/webp', quality);
    });
  }

  async function prepareImage(file) {
    const source = await decodeImageSource(file);
    const sw = source.width || source.naturalWidth || 0;
    const sh = source.height || source.naturalHeight || 0;
    if (!sw || !sh) throw new Error('อ่านขนาดรูปไม่ได้');

    const fullScale = Math.min(1, 1600 / Math.max(sw, sh));
    const fw = Math.max(1, Math.round(sw * fullScale));
    const fh = Math.max(1, Math.round(sh * fullScale));
    const fullCanvas = document.createElement('canvas');
    fullCanvas.width = fw;
    fullCanvas.height = fh;
    const fctx = fullCanvas.getContext('2d');
    fctx.imageSmoothingEnabled = true;
    fctx.imageSmoothingQuality = 'high';
    fctx.drawImage(source, 0, 0, fw, fh);
    const fullBlob = await canvasToWebp(fullCanvas, 0.82);

    const tw = 640;
    const th = 480;
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = tw;
    thumbCanvas.height = th;
    const tctx = thumbCanvas.getContext('2d');
    tctx.imageSmoothingEnabled = true;
    tctx.imageSmoothingQuality = 'high';
    const targetRatio = tw / th;
    let cropW = sw;
    let cropH = Math.round(sw / targetRatio);
    if (cropH > sh) {
      cropH = sh;
      cropW = Math.round(sh * targetRatio);
    }
    const sx = Math.max(0, Math.round((sw - cropW) / 2));
    const sy = Math.max(0, Math.round((sh - cropH) / 2));
    tctx.drawImage(source, sx, sy, cropW, cropH, 0, 0, tw, th);
    const thumbBlob = await canvasToWebp(thumbCanvas, 0.78);

    if (typeof source.close === 'function') source.close();
    return { thumbBlob, fullBlob, width: sw, height: sh };
  }

  function isSupportedPhotoFile(file) {
    return /^image\//i.test(file.type || '') || /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(file.name || '');
  }

  function stagePhotoFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    clearPhotoError();
    const errors = [];
    let added = 0;
    files.forEach((file) => {
      const fileName = file.name || 'ไฟล์';
      if (!isSupportedPhotoFile(file)) {
        errors.push('“' + fileName + '”: ไม่ใช่ไฟล์รูปภาพที่รองรับ');
        return;
      }
      if (!file.size) {
        errors.push('“' + fileName + '”: ไฟล์รูปว่างเปล่า');
        return;
      }
      if (file.size > 20 * 1024 * 1024) {
        errors.push('“' + fileName + '”: ไฟล์ต้นฉบับต้องมีขนาดไม่เกิน 20 MB');
        return;
      }
      state.photoSeq += 1;
      state.pendingPhotos.push({ id: 'pending-' + state.photoSeq, file, url: URL.createObjectURL(file) });
      added += 1;
    });
    if (added) {
      renderPlantPhotos(null);
      showToast('เลือกรูปไว้ ' + state.pendingPhotos.length + ' รูปแล้ว จะอัปโหลดให้เมื่อกดบันทึก');
    }
    if (errors.length) showPhotoError('บางรูปใช้ไม่ได้: ' + errors.join(' | '));
  }

  function removePendingPhoto(id) {
    const index = state.pendingPhotos.findIndex((item) => item.id === id);
    if (index < 0) return;
    try { URL.revokeObjectURL(state.pendingPhotos[index].url); } catch (error) { /* ไม่สำคัญ */ }
    state.pendingPhotos.splice(index, 1);
    clearPhotoError();
    renderPlantPhotos(null);
  }

  async function uploadPhotoFiles(fileList) {
    if (state.photoBusy) return;
    const pk = state.plantPk;
    if (!pk) {
      showToast('กรุณาบันทึกข้อมูลพรรณไม้ก่อนเพิ่มรูป', true);
      return;
    }
    const files = Array.from(fileList || []);
    if (!files.length) return;
    clearPhotoError();
    const errors = [];
    let done = 0;
    setPhotoBusy(true, 'กำลังเตรียมรูป...');
    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      try {
        if (state.plantPk !== pk) throw new Error('หน้าจอเปลี่ยนเป็นรายการอื่นแล้ว');
        if (!isSupportedPhotoFile(file)) {
          throw new Error('ไม่ใช่ไฟล์รูปภาพที่รองรับ');
        }
        if (file.size > 20 * 1024 * 1024) throw new Error('ไฟล์ต้นฉบับต้องมีขนาดไม่เกิน 20 MB');
        el.photoProgressText.textContent = 'กำลังเตรียมรูป ' + (i + 1) + ' จาก ' + files.length + ': ' + file.name;
        const prepared = await prepareImage(file);
        if (state.plantPk !== pk) throw new Error('หน้าจอเปลี่ยนเป็นรายการอื่นแล้ว');
        el.photoProgressText.textContent = 'กำลังอัปโหลดรูป ' + (i + 1) + ' จาก ' + files.length + ' ขึ้น Google Drive...';
        const form = new FormData();
        form.append('original', file, file.name || ('photo-' + (i + 1) + '.jpg'));
        form.append('thumb', prepared.thumbBlob, 'thumb.webp');
        form.append('full', prepared.fullBlob, 'full.webp');
        form.append('width', String(prepared.width));
        form.append('height', String(prepared.height));
        await api('/admin/plants/' + pk + '/images', { method: 'POST', body: form });
        done += 1;
      } catch (error) {
        if (error.status === 401) {
          setPhotoBusy(false);
          return;
        }
        errors.push('“' + (file.name || 'รูปภาพ') + '”: ' + (error.message || 'อัปโหลดไม่สำเร็จ'));
      }
    }
    setPhotoBusy(false);
    if (state.plantPk === pk) {
      await refreshAll();
      const updated = findPlant(pk);
      const formView = $('#view-plant-form');
      if (updated && formView && !formView.hidden && state.plantPk === pk) renderPlantPhotos(updated);
    }
    if (done) showToast('เพิ่มรูปพรรณไม้แล้ว ' + done + ' รูป ข้อมูลบนเว็บไซต์อัปเดตทันที');
    if (errors.length) showPhotoError('บางรูปไม่สำเร็จ: ' + errors.join(' | '));
  }

  async function setCoverPhoto(imageId) {
    if (state.photoBusy) return;
    const pk = state.plantPk;
    if (!pk) return;
    try {
      await api('/admin/plants/' + pk + '/images/' + imageId, { method: 'PATCH', body: { isCover: true } });
      await refreshAll();
      if (state.plantPk === pk) renderPlantPhotos(findPlant(pk));
      showToast('ตั้งเป็นรูปปกแล้ว รูปปกจะแสดงบนการ์ดพรรณไม้');
    } catch (error) {
      if (error.status !== 401) showToast(error.message, true);
    }
  }

  function openDeletePhotoModal(imageId) {
    const plant = findPlant(state.plantPk);
    const image = plant && (plant.images || []).find((item) => String(item.id) === String(imageId));
    if (!plant || !image) {
      showToast('ไม่พบรูปนี้แล้ว กรุณารีเฟรชหน้า', true);
      return;
    }
    openModal(
      modalHead('ลบรูปออกจากเว็บ', 'ลบรูปนี้?', '') +
      '<div class="modal-plant"><strong>' + esc(image.originalName || 'รูปภาพ') + '</strong><small>' + esc(plant.name) + ' · ' + esc(plant.code) + '</small></div>' +
      '<p class="modal-plain">รูปนี้จะหายจากหน้าพรรณไม้ทันที แต่ <strong>ไฟล์ต้นฉบับยังคงอยู่ใน Google Drive</strong> ตามเดิม</p>' +
      '<p class="form-error" id="photo-delete-error" role="alert" hidden></p>' +
      '<div class="modal-actions"><button class="btn btn-ghost" type="button" data-modal-close>ยกเลิก</button>' +
        '<button class="btn btn-danger" id="confirm-photo-delete" type="button">' + icon('ai-trash') + 'ลบรูปนี้ออกจากเว็บ</button></div>'
    );
    const button = $('#confirm-photo-delete');
    button.addEventListener('click', async () => {
      clearFormError($('#photo-delete-error'));
      setButtonBusy(button, true, 'กำลังลบ...');
      try {
        await api('/admin/plants/' + plant.pk + '/images/' + image.id, { method: 'DELETE' });
        closeModal();
        await refreshAll();
        if (state.plantPk === plant.pk) renderPlantPhotos(findPlant(plant.pk));
        showToast('ลบรูปออกจากเว็บแล้ว ไฟล์ต้นฉบับยังอยู่ใน Google Drive');
      } catch (error) {
        showFormError($('#photo-delete-error'), error);
        setButtonBusy(button, false);
      }
    });
  }

  /* ---------- users ---------- */

  function roleLabel(role) {
    return ROLE_LABELS[role] || role;
  }

  function renderUsers() {
    if (!isAdmin()) {
      el.usersTbody.innerHTML = '';
      return;
    }
    el.usersTbody.innerHTML = state.users.map((user) => {
      const self = state.me && user.id === state.me.id;
      return '<tr>' +
        '<td><div class="user-cell"><span class="avatar">' + esc(initialOf(user.displayName)) + '</span>' +
          '<div><strong>' + esc(user.displayName) + (self ? ' <span class="badge badge--muted">คุณ</span>' : '') + '</strong>' +
          '<small>สร้างเมื่อ ' + esc(fmtDate(user.createdAt)) + '</small></div></div></td>' +
        '<td><span class="username-code">' + esc(user.username) + '</span></td>' +
        '<td><span class="badge ' + (user.role === 'admin' ? 'badge--admin' : '') + '">' + esc(roleLabel(user.role)) + '</span></td>' +
        '<td class="col-optional cell-updated">' + esc(user.lastLoginAt ? fmtDateTime(user.lastLoginAt) : 'ยังไม่เคยเข้าใช้') + '</td>' +
        '<td>' + (user.active ? '<span class="badge badge--ok">ใช้งานได้</span>' : '<span class="badge badge--rose">ระงับไว้</span>') + '</td>' +
        '<td class="col-actions"><span class="cell-actions">' +
          '<button class="icon-btn" type="button" data-edit-user="' + user.id + '" aria-label="แก้ไขผู้ใช้ ' + esc(user.displayName) + '" title="แก้ไข">' + icon('ai-edit') + '</button>' +
        '</span></td>' +
      '</tr>';
    }).join('');
  }

  function randomPassword() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    let out = 'Flora-';
    for (let i = 0; i < bytes.length; i += 1) out += alphabet[bytes[i] % alphabet.length];
    return out;
  }

  function openUserModal(user) {
    const editing = !!user;
    const self = editing && state.me && user.id === state.me.id;
    const currentRole = editing ? user.role : 'editor';
    const roleOption = (value) =>
      '<label class="role-option"><input type="radio" name="role" value="' + value + '"' +
      (currentRole === value ? ' checked' : '') + (self ? ' disabled' : '') + '>' +
      '<span><strong>' + esc(ROLE_LABELS[value]) + '</strong><small>' + esc(ROLE_DESCRIPTIONS[value]) + '</small></span></label>';

    const usernameField = editing
      ? '<div class="field"><label class="field-label" for="uf-username">ชื่อผู้ใช้</label>' +
        '<input id="uf-username" name="username" type="text" value="' + esc(user.username) + '" readonly autocomplete="off">' +
        '<p class="field-hint">เปลี่ยนชื่อผู้ใช้ไม่ได้ เพื่อรักษาประวัติการแก้ไข</p></div>'
      : '<div class="field"><label class="field-label" for="uf-username">ชื่อผู้ใช้ <span class="req">*</span></label>' +
        '<input id="uf-username" name="username" type="text" maxlength="32" required autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="เช่น kru.somsri">' +
        '<p class="field-hint">ใช้ได้ทั้งอักษรไทย อังกฤษ ตัวเลข จุด ขีดกลาง และขีดล่าง ยาว 3–32 ตัว</p></div>';

    let passwordField;
    if (self) {
      passwordField = '<p class="field-hint">ต้องการเปลี่ยนรหัสผ่านของคุณเอง? ไปที่เมนู <a class="text-link" href="#/password" data-modal-close>เปลี่ยนรหัสผ่าน</a></p>';
    } else if (editing) {
      passwordField = '<div class="field"><div class="field-label-row"><label class="field-label" for="uf-password">ตั้งรหัสผ่านใหม่ (ไม่บังคับ)</label>' +
        '<button class="mini-link" id="uf-generate" type="button">สุ่มรหัสผ่าน</button></div>' +
        '<input id="uf-password" name="password" type="text" maxlength="200" autocomplete="off" spellcheck="false" placeholder="เว้นว่างไว้หากไม่ต้องการเปลี่ยน">' +
        '<p class="field-hint">หากตั้งใหม่ ผู้ใช้รายนี้จะถูกออกจากระบบทุกอุปกรณ์ และต้องใช้รหัสผ่านใหม่ในการเข้าครั้งถัดไป</p></div>';
    } else {
      passwordField = '<div class="field"><div class="field-label-row"><label class="field-label" for="uf-password">รหัสผ่านเริ่มต้น <span class="req">*</span></label>' +
        '<button class="mini-link" id="uf-generate" type="button">สุ่มรหัสผ่าน</button></div>' +
        '<input id="uf-password" name="password" type="text" maxlength="200" required autocomplete="off" spellcheck="false" placeholder="อย่างน้อย 8 ตัวอักษร">' +
        '<p class="field-hint">คัดลอกรหัสผ่านนี้ส่งให้ผู้ใช้ทางช่องทางส่วนตัว และแนะนำให้เปลี่ยนเมื่อเข้าสู่ระบบครั้งแรก</p></div>';
    }

    const activeField = editing && !self
      ? '<div class="switch-row"><div><strong>เปิดใช้งานบัญชี</strong><small>ปิดเพื่อระงับการเข้าใช้งานชั่วคราว (ผู้ใช้นั้นจะถูกออกจากระบบทันที)</small></div>' +
        '<label class="switch"><input id="uf-active" name="active" type="checkbox"' + (user.active ? ' checked' : '') + '><span></span></label></div>'
      : '';

    openModal(
      modalHead(editing ? 'แก้ไขบัญชี' : 'เพิ่มบัญชีใหม่', editing ? 'แก้ไขผู้ใช้งาน' : 'เพิ่มผู้ใช้งาน',
        editing ? (self ? 'แก้ไขชื่อที่แสดงของบัญชีคุณ' : 'ปรับชื่อที่แสดง สิทธิ์ รหัสผ่าน หรือสถานะการใช้งาน') : 'สร้างบัญชีให้ครูหรือผู้ช่วยดูแลเว็บไซต์') +
      '<form class="modal-body" id="user-form" novalidate>' +
        '<p class="form-error" id="user-form-error" role="alert" hidden></p>' +
        '<div class="field"><label class="field-label" for="uf-displayName">ชื่อที่แสดง <span class="req">*</span></label>' +
          '<input id="uf-displayName" name="displayName" type="text" maxlength="60" required autocomplete="off" placeholder="เช่น ครูสมศรี ใจดี" value="' + esc(editing ? user.displayName : '') + '"></div>' +
        usernameField +
        '<div class="field"><span class="field-label">สิทธิ์การใช้งาน</span><div class="role-picker">' + roleOption('editor') + roleOption('admin') + '</div>' +
          (self ? '<p class="field-hint">ไม่สามารถเปลี่ยนสิทธิ์ของบัญชีตนเองได้</p>' : '') + '</div>' +
        passwordField +
        activeField +
        '<div class="modal-actions">' +
          '<button class="btn btn-ghost" type="button" data-modal-close>ยกเลิก</button>' +
          '<button class="btn btn-primary" id="user-save" type="submit">' + icon('ai-check') + (editing ? 'บันทึกการแก้ไข' : 'สร้างบัญชี') + '</button>' +
        '</div>' +
      '</form>'
    );

    const form = $('#user-form');
    const errorBox = $('#user-form-error');
    const saveButton = $('#user-save');
    const generateButton = $('#uf-generate');
    if (generateButton) {
      generateButton.addEventListener('click', () => {
        const input = $('#uf-password');
        input.value = randomPassword();
        input.type = 'text';
        input.focus();
        input.select();
      });
    }

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      clearFormError(errorBox, form);
      const displayName = form.elements.displayName.value.trim();
      if (!displayName) {
        showFormError(errorBox, { message: 'กรุณากรอกชื่อที่แสดง', field: 'displayName' }, form);
        return;
      }
      let payload;
      if (editing) {
        payload = { displayName };
        if (!self) {
          const checkedRole = form.querySelector('input[name="role"]:checked');
          payload.role = checkedRole ? checkedRole.value : user.role;
          if (form.elements.active) payload.active = form.elements.active.checked;
          const password = form.elements.password ? form.elements.password.value : '';
          if (password) {
            if (password.length < 8) {
              showFormError(errorBox, { message: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร', field: 'password' }, form);
              return;
            }
            payload.password = password;
          }
        }
      } else {
        const username = form.elements.username.value.trim();
        const checkedRole = form.querySelector('input[name="role"]:checked');
        const password = form.elements.password.value;
        if (!username) {
          showFormError(errorBox, { message: 'กรุณากรอกชื่อผู้ใช้', field: 'username' }, form);
          return;
        }
        if (password.length < 8) {
          showFormError(errorBox, { message: 'รหัสผ่านเริ่มต้นต้องมีอย่างน้อย 8 ตัวอักษร', field: 'password' }, form);
          return;
        }
        payload = { username, displayName, role: checkedRole ? checkedRole.value : 'editor', password };
      }

      setButtonBusy(saveButton, true, editing ? 'กำลังบันทึก...' : 'กำลังสร้างบัญชี...');
      try {
        const data = await api('/admin/users' + (editing ? '/' + user.id : ''), { method: editing ? 'PATCH' : 'POST', body: payload });
        if (editing && self) {
          state.me.displayName = data.user.displayName;
          applyUserUI();
        }
        closeModal();
        showToast(editing ? 'บันทึกข้อมูลผู้ใช้งานแล้ว' : 'สร้างบัญชี “' + data.user.username + '” แล้ว');
        await refreshAll();
      } catch (error) {
        if (error.status !== 401) {
          showFormError(errorBox, error, form);
          setButtonBusy(saveButton, false);
        }
      }
    });
  }

  /* ---------- activity ---------- */

  function activityItemHTML(item) {
    const meta = ACTION_META[item.action] || ACTION_META.update;
    const who = item.displayName || item.username || 'ไม่ระบุ';
    return '<div class="activity-item">' +
      '<span class="activity-dot activity-dot--' + meta.cls + '">' + icon(meta.icon) + '</span>' +
      '<div class="activity-body">' +
        '<p class="activity-title">' + esc(meta.verb) + ' “' + esc(item.plantName) + '”</p>' +
        '<p class="activity-meta">' + esc(who) + ' · ' + esc(fmtDateTime(item.changedAt)) + '</p>' +
        '<p class="activity-summary">' + esc(item.summary) + ' · รหัส ' + esc(item.plantCode) + '</p>' +
      '</div>' +
    '</div>';
  }

  function activityListHTML(items) {
    if (!items || !items.length) {
      return '<div class="activity-empty">ยังไม่มีประวัติการแก้ไข เมื่อมีการเพิ่มหรือแก้ไขพรรณไม้ รายการจะแสดงที่นี่</div>';
    }
    return items.map(activityItemHTML).join('');
  }

  function renderActivity() {
    el.activityList.innerHTML = activityListHTML(state.activity);
  }

  /* ---------- password ---------- */

  async function handlePasswordSubmit(event) {
    event.preventDefault();
    clearFormError(el.passwordError, el.passwordForm);
    const currentPassword = el.passwordForm.elements.currentPassword.value;
    const newPassword = el.passwordForm.elements.newPassword.value;
    const confirmPassword = el.passwordForm.elements.confirmPassword.value;
    if (!currentPassword) {
      showFormError(el.passwordError, { message: 'กรุณากรอกรหัสผ่านปัจจุบัน', field: 'currentPassword' }, el.passwordForm);
      return;
    }
    if (newPassword.length < 8) {
      showFormError(el.passwordError, { message: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร', field: 'newPassword' }, el.passwordForm);
      return;
    }
    if (newPassword !== confirmPassword) {
      showFormError(el.passwordError, { message: 'รหัสผ่านใหม่ทั้งสองช่องไม่ตรงกัน', field: 'confirmPassword' }, el.passwordForm);
      return;
    }
    if (newPassword === currentPassword) {
      showFormError(el.passwordError, { message: 'รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านปัจจุบัน', field: 'newPassword' }, el.passwordForm);
      return;
    }
    setButtonBusy(el.passwordSave, true, 'กำลังบันทึก...');
    try {
      await api('/auth/password', { method: 'POST', body: { currentPassword, newPassword } });
      el.passwordForm.reset();
      showToast('เปลี่ยนรหัสผ่านแล้ว ครั้งต่อไปกรุณาใช้รหัสผ่านใหม่');
    } catch (error) {
      if (error.status !== 401) showFormError(el.passwordError, error, el.passwordForm);
    } finally {
      setButtonBusy(el.passwordSave, false);
    }
  }

  /* ---------- routing ---------- */

  function showView(id) {
    $$('.view').forEach((view) => { view.hidden = view.id !== id; });
  }

  function openSidebar() {
    el.appView.classList.add('is-sidebar-open');
    el.sidebarBackdrop.hidden = false;
    el.menuToggle.setAttribute('aria-expanded', 'true');
  }

  function closeSidebar() {
    if (!el.appView) return;
    el.appView.classList.remove('is-sidebar-open');
    el.sidebarBackdrop.hidden = true;
    el.menuToggle.setAttribute('aria-expanded', 'false');
  }

  async function handleRoute() {
    if (!state.me) return;
    const raw = (window.location.hash || '').replace(/^#\/?/, '');
    const parts = raw.split('/').filter(Boolean);
    const name = parts[0] || 'overview';
    const arg = parts[1] || null;
    const known = ['overview', 'plants', 'plant', 'users', 'activity', 'password'];
    if (!known.includes(name)) {
      history.replaceState(null, '', '#/overview');
      return handleRoute();
    }
    let route = name;
    if (route === 'users' && !isAdmin()) {
      showToast('เฉพาะผู้ดูแลระบบเท่านั้นที่จัดการผู้ใช้งานได้', true);
      history.replaceState(null, '', '#/overview');
      return handleRoute();
    }
    if (route === 'plant') {
      if (arg === 'new') route = 'plant-new';
      else if (arg) route = 'plant-edit';
      else {
        history.replaceState(null, '', '#/plant/new');
        return handleRoute();
      }
    }

    let title = 'ภาพรวม';
    if (route === 'overview') {
      title = 'ภาพรวม';
      renderOverview();
      showView('view-overview');
    } else if (route === 'plants') {
      title = 'รายการพรรณไม้';
      populateGroupFilter();
      renderPlants();
      showView('view-plants');
    } else if (route === 'plant-new' || route === 'plant-edit') {
      title = route === 'plant-new' ? 'เพิ่มพรรณไม้' : 'แก้ไขพรรณไม้';
      const ok = openPlantForm(route === 'plant-edit' ? arg : null);
      if (!ok) return;
      showView('view-plant-form');
      if (route === 'plant-edit' && state.pendingUpload && String(state.pendingUpload.pk) === String(arg)) {
        const queued = state.pendingUpload;
        state.pendingUpload = null;
        uploadPhotoFiles(queued.files);
      }
    } else if (route === 'users') {
      title = 'ผู้ใช้งาน';
      renderUsers();
      showView('view-users');
    } else if (route === 'activity') {
      title = 'ประวัติการแก้ไข';
      renderActivity();
      showView('view-activity');
    } else if (route === 'password') {
      title = 'เปลี่ยนรหัสผ่าน';
      clearFormError(el.passwordError, el.passwordForm);
      el.passwordForm.reset();
      showView('view-password');
    }

    const navKey = route === 'plant-edit' ? 'plants' : route;
    $$('.side-link[data-nav]').forEach((link) => {
      const active = link.getAttribute('data-nav') === navKey;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    el.topbarTitle.textContent = title;
    document.title = title + ' | หลังบ้านสวนพฤกษศาสตร์ฯ';
    closeSidebar();
    window.scrollTo(0, 0);
  }

  /* ---------- event binding ---------- */

  function bindEvents() {
    el.loginForm.addEventListener('submit', handleLogin);
    el.loginPasswordToggle.addEventListener('click', togglePasswordVisibility);
    el.loginUsername.addEventListener('input', () => { el.loginError.hidden = true; });
    el.loginPassword.addEventListener('input', () => { el.loginError.hidden = true; });
    el.logoutButton.addEventListener('click', handleLogout);

    el.menuToggle.addEventListener('click', () => {
      if (el.appView.classList.contains('is-sidebar-open')) closeSidebar();
      else openSidebar();
    });
    el.sidebarBackdrop.addEventListener('click', closeSidebar);
    $$('.side-link[data-nav]').forEach((link) => link.addEventListener('click', closeSidebar));

    el.modal.addEventListener('click', (event) => {
      if (event.target === el.modal) closeModal();
    });
    el.modalCard.addEventListener('click', (event) => {
      const closeButton = event.target.closest('[data-modal-close]');
      if (closeButton) {
        if (closeButton.tagName !== 'A') event.preventDefault();
        closeModal();
      }
    });

    el.plantsSearch.addEventListener('input', () => {
      state.search = el.plantsSearch.value;
      state.page = 1;
      renderPlants();
    });
    el.plantsGroupFilter.addEventListener('change', () => {
      state.group = el.plantsGroupFilter.value;
      state.page = 1;
      renderPlants();
    });
    el.plantsClearSearch.addEventListener('click', clearPlantFilters);
    el.plantsPrev.addEventListener('click', () => {
      if (state.page > 1) { state.page -= 1; renderPlants(); }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    el.plantsNext.addEventListener('click', () => {
      state.page += 1;
      renderPlants();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    el.plantsTbody.addEventListener('click', (event) => {
      const deleteButton = event.target.closest('[data-delete-pk]');
      if (deleteButton) openDeletePlantModal(deleteButton.getAttribute('data-delete-pk'));
    });

    el.plantForm.addEventListener('submit', handlePlantSubmit);
    el.plantForm.addEventListener('input', (event) => clearPlantFieldError(event.target));
    el.plantForm.addEventListener('change', (event) => clearPlantFieldError(event.target));
    el.plantSuggestCode.addEventListener('click', () => {
      el.plantForm.elements.code.value = suggestNextCode();
      clearPlantFieldError(el.plantForm.elements.code);
      el.plantForm.elements.code.focus();
    });
    el.plantDelete.addEventListener('click', () => {
      if (!state.plantPk) return;
      openDeletePlantModal(state.plantPk, () => {
        state.plantPk = null;
        if (window.location.hash.indexOf('#/plant/') === 0) window.location.hash = '#/plants';
      });
    });

    el.photoPick.addEventListener('click', () => {
      if (!state.photoBusy) el.photoInput.click();
    });
    el.photoDrop.addEventListener('click', (event) => {
      if (event.target.closest('button') || state.photoBusy) return;
      el.photoInput.click();
    });
    el.photoInput.addEventListener('change', () => {
      const files = Array.from(el.photoInput.files || []);
      el.photoInput.value = '';
      if (!files.length) return;
      if (state.plantPk) uploadPhotoFiles(files);
      else stagePhotoFiles(files);
    });
    ['dragenter', 'dragover'].forEach((type) => {
      el.photoDrop.addEventListener(type, (event) => {
        event.preventDefault();
        if (!state.photoBusy) el.photoDrop.classList.add('is-dragover');
      });
    });
    el.photoDrop.addEventListener('dragleave', (event) => {
      if (!el.photoDrop.contains(event.relatedTarget)) el.photoDrop.classList.remove('is-dragover');
    });
    el.photoDrop.addEventListener('drop', (event) => {
      event.preventDefault();
      el.photoDrop.classList.remove('is-dragover');
      if (state.photoBusy) return;
      const files = event.dataTransfer && event.dataTransfer.files ? Array.from(event.dataTransfer.files) : [];
      if (!files.length) return;
      if (state.plantPk) uploadPhotoFiles(files);
      else stagePhotoFiles(files);
    });
    el.photoGrid.addEventListener('click', (event) => {
      const removePendingButton = event.target.closest('[data-pending-remove]');
      if (removePendingButton) {
        removePendingPhoto(removePendingButton.getAttribute('data-pending-remove'));
        return;
      }
      const coverButton = event.target.closest('[data-photo-cover]');
      if (coverButton) {
        setCoverPhoto(coverButton.getAttribute('data-photo-cover'));
        return;
      }
      const deleteButton = event.target.closest('[data-photo-delete]');
      if (deleteButton) openDeletePhotoModal(deleteButton.getAttribute('data-photo-delete'));
    });

    el.userAddButton.addEventListener('click', () => openUserModal(null));
    el.usersTbody.addEventListener('click', (event) => {
      const editButton = event.target.closest('[data-edit-user]');
      if (!editButton) return;
      const user = state.users.find((item) => String(item.id) === editButton.getAttribute('data-edit-user'));
      if (user) openUserModal(user);
    });

    el.activityRefresh.addEventListener('click', async () => {
      setButtonBusy(el.activityRefresh, true, 'กำลังโหลด...');
      await refreshAll();
      renderActivity();
      setButtonBusy(el.activityRefresh, false);
      showToast('อัปเดตประวัติการแก้ไขแล้ว');
    });

    el.passwordForm.addEventListener('submit', handlePasswordSubmit);
    el.passwordForm.addEventListener('input', (event) => {
      clearFormError(el.passwordError, el.passwordForm);
    });

    window.addEventListener('hashchange', handleRoute);
    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && el.appView.classList.contains('is-sidebar-open')) closeSidebar();
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth > 1024 && el.appView.classList.contains('is-sidebar-open')) closeSidebar();
    });
    window.addEventListener('beforeunload', (event) => {
      if (!state.pendingPhotos.length) return;
      event.preventDefault();
      event.returnValue = '';
    });
  }

  function init() {
    cacheEls();
    bindEvents();
    boot();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
