(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AppConfig = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var STORAGE_KEY = 'gtest_customers_v1';

  var REGIONS = [
    { id: 'mnam', label: 'M.NAM' },
    { id: 'mbac', label: 'M.BẮC' },
    { id: 'mtrung', label: 'M.TRUNG' }
  ];

  var NAM_TRUNG_RATES = [
    { key: '2c_lo', label: '2C lô', co: '0.75', trung: '75' },
    { key: '2c_dd', label: '2C ĐĐ', co: '0.75', trung: '75' },
    { key: '2c_7lo', label: '2C 7lô', co: '0.75', trung: '75' },
    { key: '2c_dat', label: '2C ĐáT', co: '0.75', trung: '700' },
    { key: '2c_dx', label: '2C DX', co: '0.75', trung: '550' },
    { key: '3c_lo', label: '3C lô', co: '0.65', trung: '650' },
    { key: '3c_7lo', label: '3C 7lô', co: '0.65', trung: '650' },
    { key: '3c_dd', label: '3C ĐĐ', co: '0.65', trung: '650' },
    { key: '4c', label: '4C', co: '0.65', trung: '5500' }
  ];

  var BAC_RATES = [
    { key: '2c_lo', label: '2C lô', co: '0.75', trung: '75' },
    { key: '2c_dd', label: '2C ĐĐ', co: '0.75', trung: '75' },
    { key: '2c_8lo', label: '2C 8lô', co: '0.75', trung: '75' },
    { key: '2c_da', label: '2C Đá', co: '0.75', trung: '650' },
    { key: '3c_lo', label: '3C lô', co: '0.65', trung: '650' },
    { key: '3c_7lo', label: '3C 7lô', co: '0.65', trung: '650' },
    { key: '3c_dd', label: '3C ĐĐ', co: '0.65', trung: '650' },
    { key: '4c', label: '4C', co: '0.65', trung: '5500' }
  ];

  var REGION_SCHEMAS = {
    mnam: {
      rates: NAM_TRUNG_RATES,
      hasDaXienRule: true,
      defaultDaThangRule: 'ky_ruoi',
      defaultDaXienRule: 'nhieu_cap'
    },
    mbac: {
      rates: BAC_RATES,
      hasDaXienRule: false,
      defaultDaThangRule: 'nhieu_cap',
      defaultDaXienRule: null
    },
    mtrung: {
      rates: NAM_TRUNG_RATES,
      hasDaXienRule: true,
      defaultDaThangRule: 'ky_ruoi',
      defaultDaXienRule: 'nhieu_cap'
    }
  };

  var HIT_RULE_OPTIONS = [
    { value: '1_lan', label: '1 lần' },
    { value: 'ky_ruoi', label: 'ky rưỡi' },
    { value: 'nhieu_cap', label: 'nhiều cặp' }
  ];

  /** Tạo cấu hình mặc định cho một miền cụ thể. */
  function createDefaultRegionConfig(regionId) {
    var schema = REGION_SCHEMAS[regionId];
    var co = {};
    var trung = {};

    for (var i = 0; i < schema.rates.length; i++) {
      var item = schema.rates[i];
      co[item.key] = item.co;
      trung[item.key] = item.trung;
    }

    var config = {
      co: co,
      trung: trung,
      tinhTrungDaThang: schema.defaultDaThangRule,
      phanTramTong: '100',
      phanTramHoi: '0'
    };

    if (schema.hasDaXienRule) {
      config.tinhTrungDaXien = schema.defaultDaXienRule;
    }

    return config;
  }

  /** Tạo object khách hàng mới với đầy đủ giá trị mặc định giống màn hình mẫu. */
  function createDefaultCustomer() {
    return {
      id: null,
      fullName: '',
      phone: '',
      role: 'khach',
      loaiCo: 'ti_le',
      xienMienBac: false,
      tinhUi: false,
      regions: {
        mnam: createDefaultRegionConfig('mnam'),
        mbac: createDefaultRegionConfig('mbac'),
        mtrung: createDefaultRegionConfig('mtrung')
      }
    };
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    REGIONS: REGIONS,
    REGION_SCHEMAS: REGION_SCHEMAS,
    HIT_RULE_OPTIONS: HIT_RULE_OPTIONS,
    createDefaultRegionConfig: createDefaultRegionConfig,
    createDefaultCustomer: createDefaultCustomer
  };
});
