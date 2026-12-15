(function () {
  'use strict';

  var Config = window.AppConfig;
  var Storage = window.AppStorage;

  var isFileProtocol = typeof window !== 'undefined' && window.location && window.location.protocol === 'file:';
  var store = isFileProtocol
    ? Storage.createCustomerStore()
    : Storage.createRemoteCustomerStore('/api/customers');

  var state = {
    view: 'form', // 'form' | 'list'
    activeRegion: 'mnam',
    draft: Config.createDefaultCustomer(),
    filterRole: 'all',
    searchQuery: '',
    recordsCache: [],
    pendingConfirmAction: null
  };

  var els = {
    headerBackBtn: document.getElementById('headerBackBtn'),
    headerBackLabel: document.getElementById('headerBackLabel'),
    headerTitle: document.getElementById('headerTitle'),
    headerActionBtn: document.getElementById('headerActionBtn'),
    headerBadgeCount: document.getElementById('headerBadgeCount'),
    appContent: document.getElementById('appContent'),
    formView: document.getElementById('formView'),
    listView: document.getElementById('listView'),
    dbStatusBanner: document.getElementById('dbStatusBanner'),

    fullNameInput: document.getElementById('fullNameInput'),
    phoneInput: document.getElementById('phoneInput'),
    roleButtons: document.querySelectorAll('.role-btn'),
    regionTabs: document.querySelectorAll('.region-tab'),
    coFieldsContainer: document.getElementById('coFieldsContainer'),
    trungFieldsContainer: document.getElementById('trungFieldsContainer'),
    daThangGroup: document.getElementById('daThangGroup'),
    daXienContainer: document.getElementById('daXienContainer'),
    daXienGroup: document.getElementById('daXienGroup'),
    phanTramTongInput: document.getElementById('phanTramTongInput'),
    phanTramHoiInput: document.getElementById('phanTramHoiInput'),
    saveCustomerBtn: document.getElementById('saveCustomerBtn'),
    editingStatusNote: document.getElementById('editingStatusNote'),

    searchInput: document.getElementById('searchInput'),
    filterPills: document.querySelectorAll('.filter-pill'),
    deleteFromDate: document.getElementById('deleteFromDate'),
    deleteToDate: document.getElementById('deleteToDate'),
    rangeMatchCount: document.getElementById('rangeMatchCount'),
    deleteByRangeBtn: document.getElementById('deleteByRangeBtn'),
    presetButtons: document.querySelectorAll('.preset-btn'),
    customerListContainer: document.getElementById('customerListContainer'),
    createNewFromListBtn: document.getElementById('createNewFromListBtn'),

    edgeDrawerTab: document.getElementById('edgeDrawerTab'),
    drawerBackdrop: document.getElementById('drawerBackdrop'),
    sideDrawer: document.getElementById('sideDrawer'),
    closeDrawerBtn: document.getElementById('closeDrawerBtn'),
    navToCreateBtn: document.getElementById('navToCreateBtn'),
    navToListBtn: document.getElementById('navToListBtn'),
    drawerSubtitle: document.getElementById('drawerSubtitle'),
    drawerSavedCount: document.getElementById('drawerSavedCount'),
    statConnStatus: document.getElementById('statConnStatus'),
    statDbName: document.getElementById('statDbName'),
    statCollectionName: document.getElementById('statCollectionName'),
    statActiveCount: document.getElementById('statActiveCount'),
    statBytes: document.getElementById('statBytes'),
    statLastCleanup: document.getElementById('statLastCleanup'),
    seedSamplesBtn: document.getElementById('seedSamplesBtn'),
    drawerDeleteWeekBtn: document.getElementById('drawerDeleteWeekBtn'),
    drawerDeleteMonthBtn: document.getElementById('drawerDeleteMonthBtn'),
    exportJsonBtn: document.getElementById('exportJsonBtn'),
    clearAllDataBtn: document.getElementById('clearAllDataBtn'),
    jsonPreview: document.getElementById('jsonPreview'),

    confirmModal: document.getElementById('confirmModal'),
    confirmTitle: document.getElementById('confirmTitle'),
    confirmDesc: document.getElementById('confirmDesc'),
    confirmCancelBtn: document.getElementById('confirmCancelBtn'),
    confirmOkBtn: document.getElementById('confirmOkBtn'),
    toast: document.getElementById('toast')
  };

  var toastTimer = null;

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.hidden = false;
    if (toastTimer) {
      clearTimeout(toastTimer);
    }
    toastTimer = setTimeout(function () {
      els.toast.hidden = true;
    }, 3000);
  }

  function formatDateTime(ts) {
    if (!ts) return 'Chưa thực hiện';
    var d = new Date(ts);
    return d.toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  }

  function formatDateOnly(ts) {
    if (!ts) return '--';
    return new Date(ts).toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return bytes + ' B';
    return (bytes / 1024).toFixed(2) + ' KB';
  }

  function updateHeaderBadge(count) {
    els.headerBadgeCount.textContent = String(count);
    els.headerBadgeCount.hidden = count === 0;
    els.drawerSavedCount.textContent = String(count);
  }

  function renderDbStatusBanner(stats) {
    if (!stats) {
      els.dbStatusBanner.hidden = true;
      return;
    }
    if (stats.mode === 'localStorage') {
      els.dbStatusBanner.className = 'status-alert';
      els.dbStatusBanner.hidden = false;
      els.dbStatusBanner.textContent =
        'Đang mở trực tiếp qua file:// nên lưu tạm vào localStorage. Để lưu lên MongoDB, hãy chạy qua server (npm start) hoặc Vercel.';
      return;
    }
    if (!stats.connected) {
      els.dbStatusBanner.className = 'status-alert';
      els.dbStatusBanner.hidden = false;
      els.dbStatusBanner.textContent = 'Chưa kết nối được MongoDB: ' + (stats.error || 'Kiểm tra MONGODB_URI');
      return;
    }
    els.dbStatusBanner.className = 'status-alert is-ok';
    els.dbStatusBanner.hidden = false;
    els.dbStatusBanner.textContent =
      'Đã kết nối MongoDB • DB: ' + stats.database + ' • Collection: ' + stats.collection;
  }

  function createNotchedRateField(id, labelText, value, onInput) {
    var wrapper = document.createElement('div');
    wrapper.className = 'notched-field';

    var label = document.createElement('label');
    label.setAttribute('for', id);
    label.textContent = labelText;

    var input = document.createElement('input');
    input.id = id;
    input.type = 'text';
    input.setAttribute('inputmode', 'decimal');
    input.value = value;
    input.addEventListener('input', function (e) {
      onInput(e.target.value);
    });

    wrapper.appendChild(label);
    wrapper.appendChild(input);
    return wrapper;
  }

  function renderHitRuleGroup(container, radioName, currentValue, onChange) {
    container.innerHTML = '';
    Config.HIT_RULE_OPTIONS.forEach(function (opt) {
      var label = document.createElement('label');
      label.className = 'custom-radio';

      var input = document.createElement('input');
      input.type = 'radio';
      input.name = radioName;
      input.value = opt.value;
      input.checked = currentValue === opt.value;
      input.addEventListener('change', function () {
        if (input.checked) {
          onChange(opt.value);
        }
      });

      var circle = document.createElement('span');
      circle.className = 'radio-circle';

      var text = document.createElement('span');
      text.className = 'radio-label';
      text.textContent = opt.label;

      label.appendChild(input);
      label.appendChild(circle);
      label.appendChild(text);
      container.appendChild(label);
    });
  }

  function renderRegionSection() {
    var regionId = state.activeRegion;
    var schema = Config.REGION_SCHEMAS[regionId];
    var regionData = state.draft.regions[regionId];

    els.regionTabs.forEach(function (tab) {
      var isActive = tab.dataset.region === regionId;
      tab.classList.toggle('is-active', isActive);
      tab.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });

    els.coFieldsContainer.innerHTML = '';
    els.trungFieldsContainer.innerHTML = '';

    schema.rates.forEach(function (item) {
      var coField = createNotchedRateField(
        'co_' + regionId + '_' + item.key,
        item.label,
        regionData.co[item.key],
        function (val) {
          regionData.co[item.key] = val;
        }
      );
      els.coFieldsContainer.appendChild(coField);

      var trungField = createNotchedRateField(
        'trung_' + regionId + '_' + item.key,
        item.label,
        regionData.trung[item.key],
        function (val) {
          regionData.trung[item.key] = val;
        }
      );
      els.trungFieldsContainer.appendChild(trungField);
    });

    renderHitRuleGroup(
      els.daThangGroup,
      'tinhTrungDaThang_' + regionId,
      regionData.tinhTrungDaThang,
      function (val) {
        regionData.tinhTrungDaThang = val;
      }
    );

    if (schema.hasDaXienRule) {
      els.daXienContainer.hidden = false;
      renderHitRuleGroup(
        els.daXienGroup,
        'tinhTrungDaXien_' + regionId,
        regionData.tinhTrungDaXien,
        function (val) {
          regionData.tinhTrungDaXien = val;
        }
      );
    } else {
      els.daXienContainer.hidden = true;
    }

    els.phanTramTongInput.value = regionData.phanTramTong;
    els.phanTramHoiInput.value = regionData.phanTramHoi;
  }

  function setRadioChecked(name, value) {
    var radios = document.querySelectorAll('input[name="' + name + '"]');
    radios.forEach(function (r) {
      r.checked = r.value === String(value);
    });
  }

  function renderForm() {
    els.fullNameInput.value = state.draft.fullName || '';
    els.phoneInput.value = state.draft.phone || '';

    els.roleButtons.forEach(function (btn) {
      btn.classList.toggle('is-selected', btn.dataset.role === state.draft.role);
    });

    setRadioChecked('loaiCo', state.draft.loaiCo);
    setRadioChecked('xienMienBac', String(state.draft.xienMienBac));
    setRadioChecked('tinhUi', String(state.draft.tinhUi));

    if (state.draft.id) {
      els.headerTitle.textContent = 'CẬP NHẬT KHÁCH HÀNG';
      els.saveCustomerBtn.textContent = 'CẬP NHẬT THÔNG TIN';
      els.editingStatusNote.hidden = false;
      els.editingStatusNote.textContent = 'Cập nhật lần cuối: ' + formatDateTime(state.draft.updatedAt);
    } else {
      els.headerTitle.textContent = 'TẠO KHÁCH HÀNG';
      els.saveCustomerBtn.textContent = 'LƯU THÔNG TIN';
      els.editingStatusNote.hidden = true;
    }

    renderRegionSection();
  }

  async function updateRangePreviewCount() {
    var fromTs = els.deleteFromDate.value ? Storage.parseLocalDateBoundary(els.deleteFromDate.value, false) : null;
    var toTs = els.deleteToDate.value ? Storage.parseLocalDateBoundary(els.deleteToDate.value, true) : null;

    if (fromTs !== null && toTs !== null && fromTs > toTs) {
      els.rangeMatchCount.textContent = 'Ngày không hợp lệ';
      return;
    }

    try {
      var count = await store.countByRange(fromTs, toTs);
      els.rangeMatchCount.textContent = count + ' hồ sơ';
    } catch (_) {
      els.rangeMatchCount.textContent = '-- hồ sơ';
    }
  }

  function drawCustomerCards(records) {
    var query = state.searchQuery.trim().toLowerCase();

    var filtered = records.filter(function (rec) {
      if (state.filterRole !== 'all' && rec.role !== state.filterRole) {
        return false;
      }
      if (query) {
        var nameMatch = (rec.fullName || '').toLowerCase().indexOf(query) !== -1;
        var phoneMatch = (rec.phone || '').toLowerCase().indexOf(query) !== -1;
        return nameMatch || phoneMatch;
      }
      return true;
    });

    els.customerListContainer.innerHTML = '';

    if (filtered.length === 0) {
      var empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = records.length === 0
        ? 'Chưa có khách hàng nào được lưu.'
        : 'Không tìm thấy khách hàng phù hợp.';
      els.customerListContainer.appendChild(empty);
      return;
    }

    filtered.forEach(function (rec) {
      var item = document.createElement('article');
      item.className = 'customer-item';

      var top = document.createElement('div');
      top.className = 'customer-item-top';

      var identity = document.createElement('div');
      var nameEl = document.createElement('div');
      nameEl.className = 'customer-name';
      nameEl.textContent = rec.fullName || '(Chưa đặt tên)';

      var phoneEl = document.createElement('div');
      phoneEl.className = 'customer-phone';
      phoneEl.textContent = rec.phone ? 'SĐT: ' + rec.phone : 'Chưa có SĐT';

      identity.appendChild(nameEl);
      identity.appendChild(phoneEl);

      var dateBadge = document.createElement('span');
      dateBadge.className = 'tag tag-date';
      dateBadge.textContent = formatDateOnly(rec.updatedAt || rec.createdAt);

      top.appendChild(identity);
      top.appendChild(dateBadge);

      var badges = document.createElement('div');
      badges.className = 'badges-row';

      var roleTag = document.createElement('span');
      roleTag.className = 'tag tag-role';
      roleTag.textContent = rec.role === 'chu' ? 'Chủ' : 'Khách';

      var coTag = document.createElement('span');
      coTag.className = 'tag tag-meta';
      coTag.textContent = rec.loaiCo === 'thanh_tien' ? 'Cò: Thành tiền' : 'Cò: Tỉ lệ';

      var timeTag = document.createElement('span');
      timeTag.className = 'tag tag-meta';
      timeTag.textContent = 'Lưu lúc: ' + formatDateTime(rec.updatedAt || rec.createdAt);

      badges.appendChild(roleTag);
      badges.appendChild(coTag);
      badges.appendChild(timeTag);

      var actions = document.createElement('div');
      actions.className = 'customer-item-actions';

      var editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'item-btn';
      editBtn.textContent = 'Chỉnh sửa';
      editBtn.addEventListener('click', async function () {
        try {
          var loaded = await store.getById(rec.id);
          state.draft = loaded || Config.createDefaultCustomer();
          await switchView('form');
        } catch (err) {
          showToast(err.message || 'Không tải được hồ sơ');
        }
      });

      var deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'item-btn is-delete';
      deleteBtn.textContent = 'Xóa';
      deleteBtn.addEventListener('click', function () {
        openConfirm(
          'Xóa hồ sơ',
          'Xóa hồ sơ "' + (rec.fullName || 'khách hàng') + '"? Thao tác này không thể hoàn tác.',
          async function () {
            await store.remove(rec.id);
            await renderCustomerList();
            await refreshDrawerStats();
            showToast('Đã xóa hồ sơ ' + (rec.fullName || 'khách hàng'));
          }
        );
      });

      actions.appendChild(editBtn);
      actions.appendChild(deleteBtn);

      item.appendChild(top);
      item.appendChild(badges);
      item.appendChild(actions);
      els.customerListContainer.appendChild(item);
    });
  }

  async function renderCustomerList() {
    try {
      var stats = await store.getStats();
      renderDbStatusBanner(stats);
      state.recordsCache = Array.isArray(stats.records) ? stats.records : await store.list();
      updateHeaderBadge(state.recordsCache.length);
      drawCustomerCards(state.recordsCache);
      await updateRangePreviewCount();
    } catch (err) {
      els.customerListContainer.innerHTML = '';
      var errBox = document.createElement('div');
      errBox.className = 'empty-state';
      errBox.textContent = 'Không tải được dữ liệu: ' + (err.message || 'Lỗi kết nối');
      els.customerListContainer.appendChild(errBox);
    }
  }

  async function switchView(targetView) {
    state.view = targetView;
    if (targetView === 'form') {
      els.formView.hidden = false;
      els.listView.hidden = true;
      els.headerBackLabel.textContent = 'Trở lại';
      renderForm();
    } else {
      els.formView.hidden = true;
      els.listView.hidden = false;
      els.headerBackLabel.textContent = 'Tạo mới';
      els.headerTitle.textContent = 'DANH SÁCH KHÁCH HÀNG';
      await renderCustomerList();
    }
    els.appContent.scrollTop = 0;
  }

  async function refreshDrawerStats() {
    var stats = await store.getStats();
    var records = Array.isArray(stats.records) ? stats.records : await store.list();
    state.recordsCache = records;

    els.drawerSubtitle.textContent = stats.mode === 'mongodb'
      ? 'MongoDB Atlas (th1n342hgvtb3)'
      : 'LocalStorage (Chế độ file://)';
    els.statConnStatus.textContent = stats.connected
      ? 'Đã kết nối'
      : ('Lỗi: ' + (stats.error || 'Ngắt kết nối'));
    els.statDbName.textContent = stats.database || 'th1n342hgvtb3';
    els.statCollectionName.textContent = stats.collection || 'th1n342hgvtb3';
    els.statActiveCount.textContent = String(stats.totalCount || 0);
    els.statBytes.textContent = formatBytes(stats.approxBytes || 0);
    els.statLastCleanup.textContent = formatDateTime(stats.lastManualCleanupAt);
    els.jsonPreview.textContent = JSON.stringify(records, null, 2);

    updateHeaderBadge(records.length);
    renderDbStatusBanner(stats);
  }

  function openDrawer() {
    els.drawerBackdrop.hidden = false;
    els.sideDrawer.classList.add('is-open');
    els.sideDrawer.setAttribute('aria-hidden', 'false');
    refreshDrawerStats();
  }

  function closeDrawer() {
    els.sideDrawer.classList.remove('is-open');
    els.sideDrawer.setAttribute('aria-hidden', 'true');
    els.drawerBackdrop.hidden = true;
  }

  function openConfirm(title, desc, onConfirm) {
    els.confirmTitle.textContent = title;
    els.confirmDesc.textContent = desc;
    state.pendingConfirmAction = onConfirm;
    els.confirmModal.hidden = false;
  }

  function closeConfirm() {
    els.confirmModal.hidden = true;
    state.pendingConfirmAction = null;
  }

  async function promptPresetDeletion(preset) {
    var range = Storage.getPeriodRange(preset, Date.now());
    if (!range) return;

    try {
      var count = await store.countByRange(range.fromTs, range.toTs);
      if (count === 0) {
        showToast('Không có hồ sơ nào thuộc mục "' + range.label + '"');
        return;
      }

      var rangeText = range.fromTs === 0
        ? 'tất cả dữ liệu lưu đến hết ngày ' + formatDateOnly(range.toTs)
        : 'dữ liệu từ ngày ' + formatDateOnly(range.fromTs) + ' đến ' + formatDateOnly(range.toTs);

      openConfirm(
        'Xóa theo: ' + range.label,
        'Hệ thống sẽ xóa ' + count + ' hồ sơ trên MongoDB (' + rangeText + '). Thao tác này không thể hoàn tác.',
        async function () {
          var result = await store.removeByRange(range.fromTs, range.toTs);
          await refreshDrawerStats();
          if (state.view === 'list') {
            await renderCustomerList();
          }
          showToast('Đã xóa ' + result.removedCount + ' hồ sơ (' + range.label + ')');
        }
      );
    } catch (err) {
      showToast(err.message || 'Không kiểm tra được dữ liệu');
    }
  }

  function initDefaultDateInputs() {
    var todayStr = Storage.formatDateInputValue(Date.now());
    var sevenDaysAgoStr = Storage.formatDateInputValue(Date.now() - 7 * 24 * 60 * 60 * 1000);
    els.deleteFromDate.value = sevenDaysAgoStr;
    els.deleteToDate.value = todayStr;
  }

  function bindEvents() {
    els.headerBackBtn.addEventListener('click', function () {
      if (state.view === 'form') {
        switchView('list');
      } else {
        state.draft = Config.createDefaultCustomer();
        state.activeRegion = 'mnam';
        switchView('form');
      }
    });

    els.headerActionBtn.addEventListener('click', function () {
      switchView(state.view === 'form' ? 'list' : 'form');
    });

    els.fullNameInput.addEventListener('input', function (e) {
      state.draft.fullName = e.target.value;
    });

    els.phoneInput.addEventListener('input', function (e) {
      state.draft.phone = e.target.value;
    });

    els.roleButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.draft.role = btn.dataset.role;
        els.roleButtons.forEach(function (item) {
          item.classList.toggle('is-selected', item.dataset.role === state.draft.role);
        });
      });
    });

    document.querySelectorAll('input[name="loaiCo"]').forEach(function (radio) {
      radio.addEventListener('change', function () {
        if (radio.checked) state.draft.loaiCo = radio.value;
      });
    });

    document.querySelectorAll('input[name="xienMienBac"]').forEach(function (radio) {
      radio.addEventListener('change', function () {
        if (radio.checked) state.draft.xienMienBac = radio.value === 'true';
      });
    });

    document.querySelectorAll('input[name="tinhUi"]').forEach(function (radio) {
      radio.addEventListener('change', function () {
        if (radio.checked) state.draft.tinhUi = radio.value === 'true';
      });
    });

    els.regionTabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        state.activeRegion = tab.dataset.region;
        renderRegionSection();
      });
    });

    els.phanTramTongInput.addEventListener('input', function (e) {
      state.draft.regions[state.activeRegion].phanTramTong = e.target.value;
    });

    els.phanTramHoiInput.addEventListener('input', function (e) {
      state.draft.regions[state.activeRegion].phanTramHoi = e.target.value;
    });

    els.saveCustomerBtn.addEventListener('click', async function () {
      var trimmedName = (state.draft.fullName || '').trim();
      if (!trimmedName) {
        showToast('Vui lòng nhập Họ tên khách hàng');
        els.fullNameInput.focus();
        return;
      }
      state.draft.fullName = trimmedName;
      state.draft.phone = (state.draft.phone || '').trim();

      var originalLabel = els.saveCustomerBtn.textContent;
      els.saveCustomerBtn.disabled = true;
      els.saveCustomerBtn.textContent = 'ĐANG LƯU...';

      try {
        var saved = await store.save(state.draft);
        state.draft = Config.createDefaultCustomer();
        state.activeRegion = 'mnam';
        showToast('Đã lưu "' + saved.fullName + '"');
        await switchView('list');
      } catch (err) {
        showToast('Lỗi lưu MongoDB: ' + (err.message || 'Không lưu được'));
      } finally {
        els.saveCustomerBtn.disabled = false;
        els.saveCustomerBtn.textContent = originalLabel;
      }
    });

    els.searchInput.addEventListener('input', function (e) {
      state.searchQuery = e.target.value;
      drawCustomerCards(state.recordsCache);
    });

    els.filterPills.forEach(function (pill) {
      pill.addEventListener('click', function () {
        state.filterRole = pill.dataset.filter;
        els.filterPills.forEach(function (p) {
          p.classList.toggle('is-active', p.dataset.filter === state.filterRole);
        });
        drawCustomerCards(state.recordsCache);
      });
    });

    els.deleteFromDate.addEventListener('change', updateRangePreviewCount);
    els.deleteToDate.addEventListener('change', updateRangePreviewCount);

    els.deleteByRangeBtn.addEventListener('click', async function () {
      var fromStr = els.deleteFromDate.value;
      var toStr = els.deleteToDate.value;
      if (!fromStr && !toStr) {
        showToast('Vui lòng chọn ít nhất Từ ngày hoặc Đến ngày');
        return;
      }

      var fromTs = fromStr ? Storage.parseLocalDateBoundary(fromStr, false) : null;
      var toTs = toStr ? Storage.parseLocalDateBoundary(toStr, true) : null;

      if (fromTs !== null && toTs !== null && fromTs > toTs) {
        showToast('Từ ngày không được lớn hơn Đến ngày');
        return;
      }

      try {
        var count = await store.countByRange(fromTs, toTs);
        if (count === 0) {
          showToast('Không có hồ sơ nào trong khoảng ngày đã chọn');
          return;
        }

        var labelFrom = fromStr ? formatDateOnly(fromTs) : 'trước đó';
        var labelTo = toStr ? formatDateOnly(toTs) : 'hiện tại';

        openConfirm(
          'Xóa theo khoảng ngày',
          'Xóa ' + count + ' hồ sơ được lưu từ ' + labelFrom + ' đến ' + labelTo + '?',
          async function () {
            var result = await store.removeByRange(fromTs, toTs);
            await refreshDrawerStats();
            await renderCustomerList();
            showToast('Đã xóa ' + result.removedCount + ' hồ sơ trong khoảng ngày đã chọn');
          }
        );
      } catch (err) {
        showToast(err.message || 'Lỗi kiểm tra khoảng ngày');
      }
    });

    els.presetButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        promptPresetDeletion(btn.dataset.preset);
      });
    });

    els.createNewFromListBtn.addEventListener('click', function () {
      state.draft = Config.createDefaultCustomer();
      state.activeRegion = 'mnam';
      switchView('form');
    });

    // Side drawer bindings
    els.edgeDrawerTab.addEventListener('click', openDrawer);
    els.closeDrawerBtn.addEventListener('click', closeDrawer);
    els.drawerBackdrop.addEventListener('click', closeDrawer);

    els.navToCreateBtn.addEventListener('click', function () {
      state.draft = Config.createDefaultCustomer();
      state.activeRegion = 'mnam';
      closeDrawer();
      switchView('form');
    });

    els.navToListBtn.addEventListener('click', function () {
      closeDrawer();
      switchView('list');
    });

    els.seedSamplesBtn.addEventListener('click', async function () {
      try {
        await store.seedTimelineSamples();
        await refreshDrawerStats();
        if (state.view === 'list') {
          await renderCustomerList();
        }
        showToast('Đã thêm 4 khách mẫu vào MongoDB');
      } catch (err) {
        showToast('Lỗi thêm mẫu: ' + (err.message || 'Không kết nối được'));
      }
    });

    els.drawerDeleteWeekBtn.addEventListener('click', function () {
      closeDrawer();
      promptPresetDeletion('older_than_week');
    });

    els.drawerDeleteMonthBtn.addEventListener('click', function () {
      closeDrawer();
      promptPresetDeletion('older_than_month');
    });

    els.exportJsonBtn.addEventListener('click', async function () {
      try {
        var records = await store.list();
        var blob = new Blob([JSON.stringify(records, null, 2)], { type: 'application/json' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'khach-hang-mongodb-backup.json';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showToast('Đã xuất file JSON');
      } catch (err) {
        showToast(err.message || 'Lỗi xuất JSON');
      }
    });

    els.clearAllDataBtn.addEventListener('click', async function () {
      try {
        var records = await store.list();
        if (records.length === 0) {
          showToast('Danh sách hiện đang trống');
          return;
        }
        closeDrawer();
        openConfirm(
          'Xóa toàn bộ dữ liệu',
          'Bạn chắc chắn muốn xóa toàn bộ ' + records.length + ' hồ sơ khách hàng trên MongoDB?',
          async function () {
            await store.clearAll();
            await refreshDrawerStats();
            if (state.view === 'list') {
              await renderCustomerList();
            }
            showToast('Đã xóa toàn bộ dữ liệu');
          }
        );
      } catch (err) {
        showToast(err.message || 'Lỗi kết nối MongoDB');
      }
    });

    // Confirmation modal bindings
    els.confirmCancelBtn.addEventListener('click', closeConfirm);
    els.confirmOkBtn.addEventListener('click', async function () {
      var action = state.pendingConfirmAction;
      closeConfirm();
      if (typeof action === 'function') {
        try {
          await action();
        } catch (err) {
          showToast(err.message || 'Thao tác thất bại');
        }
      }
    });
  }

  async function init() {
    initDefaultDateInputs();
    bindEvents();
    await switchView('form');
    try {
      await refreshDrawerStats();
    } catch (_) {
      // Lỗi hiển thị trong ngăn kéo và banner khi mở danh sách.
    }
  }

  init();
})();
