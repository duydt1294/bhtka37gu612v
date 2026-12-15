(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    var cfg = require('./config.js');
    module.exports = factory(cfg);
  } else {
    root.AppStorage = factory(root.AppConfig);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (AppConfig) {
  'use strict';

  var DAY_MS = 24 * 60 * 60 * 1000;

  /** Bộ nhớ dự phòng khi môi trường không có localStorage. */
  function createMemoryAdapter() {
    var store = {};
    return {
      getItem: function (key) {
        return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null;
      },
      setItem: function (key, value) {
        store[key] = String(value);
      },
      removeItem: function (key) {
        delete store[key];
      }
    };
  }

  function resolveAdapter(customAdapter) {
    if (customAdapter) {
      return customAdapter;
    }
    try {
      if (typeof localStorage !== 'undefined' && localStorage !== null) {
        var testKey = '__gtest_probe__';
        localStorage.setItem(testKey, '1');
        localStorage.removeItem(testKey);
        return localStorage;
      }
    } catch (_) {
      // Fallback sang memory adapter nếu localStorage bị vô hiệu hóa.
    }
    return createMemoryAdapter();
  }

  function generateId() {
    return 'kh_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  /** Chuyển chuỗi YYYY-MM-DD sang timestamp đầu ngày hoặc cuối ngày theo giờ địa phương. */
  function parseLocalDateBoundary(dateStr, isEndOfDay) {
    if (!dateStr || typeof dateStr !== 'string') return null;
    var parts = dateStr.split('-');
    if (parts.length !== 3) return null;
    var y = parseInt(parts[0], 10);
    var m = parseInt(parts[1], 10) - 1;
    var d = parseInt(parts[2], 10);
    if (isNaN(y) || isNaN(m) || isNaN(d)) return null;
    var dt = isEndOfDay
      ? new Date(y, m, d, 23, 59, 59, 999)
      : new Date(y, m, d, 0, 0, 0, 0);
    return dt.getTime();
  }

  function formatDateInputValue(ts) {
    var d = new Date(ts);
    var yyyy = d.getFullYear();
    var mm = String(d.getMonth() + 1).padStart(2, '0');
    var dd = String(d.getDate()).padStart(2, '0');
    return yyyy + '-' + mm + '-' + dd;
  }

  /**
   * Tính khoảng timestamp [fromTs, toTs] cho các nút xóa nhanh theo tuần hoặc theo tháng.
   * - this_week: Từ Thứ 2 đầu tuần hiện tại đến cuối ngày hôm nay.
   * - this_month: Từ ngày 01 đầu tháng hiện tại đến cuối ngày hôm nay.
   * - older_than_week: Mọi dữ liệu có ngày lưu trước 7 ngày gần đây.
   * - older_than_month: Mọi dữ liệu có ngày lưu trước 1 tháng (30 ngày) gần đây.
   */
  function getPeriodRange(preset, nowTs) {
    var base = new Date(typeof nowTs === 'number' ? nowTs : Date.now());
    var endToday = new Date(base.getFullYear(), base.getMonth(), base.getDate(), 23, 59, 59, 999).getTime();

    if (preset === 'this_week') {
      var dayOfWeek = base.getDay();
      var diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
      var monday = new Date(base.getFullYear(), base.getMonth(), base.getDate() - diffToMonday, 0, 0, 0, 0);
      return {
        preset: preset,
        label: 'Tuần này',
        fromTs: monday.getTime(),
        toTs: endToday
      };
    }

    if (preset === 'this_month') {
      var firstOfMonth = new Date(base.getFullYear(), base.getMonth(), 1, 0, 0, 0, 0);
      return {
        preset: preset,
        label: 'Tháng này',
        fromTs: firstOfMonth.getTime(),
        toTs: endToday
      };
    }

    if (preset === 'older_than_week') {
      var weekCutoff = new Date(base.getFullYear(), base.getMonth(), base.getDate() - 7, 23, 59, 59, 999).getTime();
      return {
        preset: preset,
        label: 'Cũ hơn 1 tuần',
        fromTs: 0,
        toTs: weekCutoff
      };
    }

    if (preset === 'older_than_month') {
      var monthCutoff = new Date(base.getFullYear(), base.getMonth(), base.getDate() - 30, 23, 59, 59, 999).getTime();
      return {
        preset: preset,
        label: 'Cũ hơn 1 tháng',
        fromTs: 0,
        toTs: monthCutoff
      };
    }

    return null;
  }

  /**
   * Khởi tạo kho lưu trữ khách hàng (không tự động xóa, người dùng tự xóa theo khoảng ngày / tuần / tháng).
   */
  function createCustomerStore(options) {
    var opts = options || {};
    var adapter = resolveAdapter(opts.adapter);
    var storageKey = opts.storageKey || AppConfig.STORAGE_KEY;
    var nowFn = typeof opts.now === 'function' ? opts.now : function () { return Date.now(); };

    function readEnvelope() {
      var raw = adapter.getItem(storageKey);
      if (!raw) {
        return { version: 2, lastManualCleanupAt: null, records: [] };
      }
      try {
        var parsed = JSON.parse(raw);
        if (!parsed || !Array.isArray(parsed.records)) {
          return { version: 2, lastManualCleanupAt: null, records: [] };
        }
        return parsed;
      } catch (_) {
        return { version: 2, lastManualCleanupAt: null, records: [] };
      }
    }

    function writeEnvelope(envelope) {
      adapter.setItem(storageKey, JSON.stringify(envelope));
    }

    function getRecordTimestamp(record) {
      return typeof record.updatedAt === 'number' ? record.updatedAt : (record.createdAt || 0);
    }

    function matchesRange(record, fromTs, toTs) {
      var ts = getRecordTimestamp(record);
      if (typeof fromTs === 'number' && ts < fromTs) return false;
      if (typeof toTs === 'number' && ts > toTs) return false;
      return true;
    }

    function list() {
      var envelope = readEnvelope();
      return envelope.records.slice().sort(function (a, b) {
        return getRecordTimestamp(b) - getRecordTimestamp(a);
      });
    }

    function getById(id) {
      var records = list();
      for (var i = 0; i < records.length; i++) {
        if (records[i].id === id) {
          return clone(records[i]);
        }
      }
      return null;
    }

    function save(customerData) {
      var now = nowFn();
      var envelope = readEnvelope();
      var payload = clone(customerData);
      var existingIdx = -1;

      if (payload.id) {
        for (var i = 0; i < envelope.records.length; i++) {
          if (envelope.records[i].id === payload.id) {
            existingIdx = i;
            break;
          }
        }
      }

      if (existingIdx >= 0) {
        payload.createdAt = envelope.records[existingIdx].createdAt || now;
        payload.updatedAt = typeof payload.customTimestamp === 'number' ? payload.customTimestamp : now;
        delete payload.customTimestamp;
        envelope.records[existingIdx] = payload;
      } else {
        payload.id = payload.id || generateId();
        var stamp = typeof payload.customTimestamp === 'number' ? payload.customTimestamp : now;
        delete payload.customTimestamp;
        payload.createdAt = stamp;
        payload.updatedAt = stamp;
        envelope.records.unshift(payload);
      }

      writeEnvelope(envelope);
      return clone(payload);
    }

    function remove(id) {
      var envelope = readEnvelope();
      var nextRecords = [];
      var deleted = false;

      for (var i = 0; i < envelope.records.length; i++) {
        if (envelope.records[i].id === id) {
          deleted = true;
          continue;
        }
        nextRecords.push(envelope.records[i]);
      }

      envelope.records = nextRecords;
      writeEnvelope(envelope);
      return deleted;
    }

    /** Đếm số bản ghi nằm trong khoảng [fromTs, toTs]. */
    function countByRange(fromTs, toTs) {
      var envelope = readEnvelope();
      var count = 0;
      for (var i = 0; i < envelope.records.length; i++) {
        if (matchesRange(envelope.records[i], fromTs, toTs)) {
          count++;
        }
      }
      return count;
    }

    /** Xóa các bản ghi nằm trong khoảng timestamp [fromTs, toTs]. */
    function removeByRange(fromTs, toTs) {
      var now = nowFn();
      var envelope = readEnvelope();
      var kept = [];
      var removedCount = 0;

      for (var i = 0; i < envelope.records.length; i++) {
        if (matchesRange(envelope.records[i], fromTs, toTs)) {
          removedCount++;
        } else {
          kept.push(envelope.records[i]);
        }
      }

      envelope.records = kept;
      if (removedCount > 0) {
        envelope.lastManualCleanupAt = now;
      }
      writeEnvelope(envelope);

      return {
        removedCount: removedCount,
        remainingCount: kept.length,
        cleanedAt: now
      };
    }

    /** Xóa theo chuỗi ngày từ YYYY-MM-DD đến YYYY-MM-DD (bao gồm trọn cả 2 ngày). */
    function removeByDateStrings(fromDateStr, toDateStr) {
      var fromTs = fromDateStr ? parseLocalDateBoundary(fromDateStr, false) : null;
      var toTs = toDateStr ? parseLocalDateBoundary(toDateStr, true) : null;
      return removeByRange(fromTs, toTs);
    }

    /** Xóa nhanh theo preset: 'this_week', 'this_month', 'older_than_week', 'older_than_month'. */
    function removeByPreset(preset) {
      var range = getPeriodRange(preset, nowFn());
      if (!range) {
        return { removedCount: 0, remainingCount: list().length, cleanedAt: nowFn() };
      }
      return removeByRange(range.fromTs, range.toTs);
    }

    /** Tạo dữ liệu mẫu ở nhiều mốc thời gian (hôm nay, trong tuần, trong tháng, >1 tháng) để dễ kiểm thử. */
    function seedTimelineSamples() {
      var now = nowFn();
      var samples = [
        { name: 'Nguyễn Văn Hôm Nay', phone: '0901000001', role: 'khach', daysAgo: 0 },
        { name: 'Trần Thị Trong Tuần', phone: '0901000002', role: 'khach', daysAgo: 3 },
        { name: 'Lê Văn Trong Tháng', phone: '0901000003', role: 'chu', daysAgo: 14 },
        { name: 'Phạm Thị Tháng Trước', phone: '0901000004', role: 'chu', daysAgo: 40 }
      ];

      var created = [];
      for (var i = 0; i < samples.length; i++) {
        var s = samples[i];
        var item = AppConfig.createDefaultCustomer();
        item.fullName = s.name;
        item.phone = s.phone;
        item.role = s.role;
        item.customTimestamp = now - s.daysAgo * DAY_MS;
        created.push(save(item));
      }
      return created;
    }

    function clearAll() {
      adapter.removeItem(storageKey);
    }

    function getStats() {
      var envelope = readEnvelope();
      var raw = adapter.getItem(storageKey) || '';
      return {
        totalCount: envelope.records.length,
        lastManualCleanupAt: envelope.lastManualCleanupAt,
        approxBytes: raw.length * 2,
        now: nowFn()
      };
    }

    return {
      list: list,
      getById: getById,
      save: save,
      remove: remove,
      countByRange: countByRange,
      removeByRange: removeByRange,
      removeByDateStrings: removeByDateStrings,
      removeByPreset: removeByPreset,
      seedTimelineSamples: seedTimelineSamples,
      clearAll: clearAll,
      getStats: getStats
    };
  }

  return {
    createCustomerStore: createCustomerStore,
    createMemoryAdapter: createMemoryAdapter,
    parseLocalDateBoundary: parseLocalDateBoundary,
    formatDateInputValue: formatDateInputValue,
    getPeriodRange: getPeriodRange
  };
});
