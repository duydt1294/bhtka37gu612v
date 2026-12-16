(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    var cfg = require('./config.js');
    module.exports = factory(cfg);
  } else {
    root.AppReconcile = factory(root.AppConfig);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (AppConfig) {
  'use strict';

  function toNumber(val, fallback) {
    var n = parseFloat(String(val === undefined || val === null ? '' : val).replace(',', '.'));
    return isNaN(n) ? (fallback || 0) : n;
  }

  function lastDigits(numStr, len) {
    var s = String(numStr || '').trim();
    if (s.length < len) return null;
    return s.slice(-len);
  }

  function parseBetNumbers(rawNumbers) {
    var parts = String(rawNumbers || '')
      .split(/[\s,;.\-/]+/)
      .map(function (s) { return s.trim(); })
      .filter(Boolean);
    return parts;
  }

  /**
   * Lấy danh sách số (đã cắt đuôi len chữ số) theo loại cược cho 1 đài.
   */
  function getTargetPoolForStation(regionId, betType, station) {
    var p = station && station.prizes ? station.prizes : {};
    var pool = [];

    function pushTail(arr, len) {
      if (!Array.isArray(arr)) return;
      for (var i = 0; i < arr.length; i++) {
        var tail = lastDigits(arr[i], len);
        if (tail !== null) pool.push(tail);
      }
    }

    if (betType === '2c_lo' || betType === '2c_dat' || betType === '2c_dx' || betType === '2c_da') {
      pushTail(station.allNumbers || [], 2);
      return pool;
    }

    if (betType === '2c_dd') {
      if (regionId === 'mbac') {
        pushTail(p.db, 2);
        pushTail(p.g7, 2);
      } else {
        pushTail(p.db, 2);
        pushTail(p.g8, 2);
      }
      return pool;
    }

    if (betType === '2c_7lo') {
      pushTail(p.g8, 2);
      pushTail(p.g7, 2);
      pushTail(p.g6, 2);
      pushTail(p.g5, 2);
      pushTail(p.db, 2);
      return pool;
    }

    if (betType === '2c_8lo') {
      pushTail(p.g7, 2);
      pushTail(p.g6, 2);
      pushTail(p.db, 2);
      return pool;
    }

    if (betType === '3c_lo') {
      pushTail(station.allNumbers || [], 3);
      return pool;
    }

    if (betType === '3c_dd') {
      if (regionId === 'mbac') {
        pushTail(p.db, 3);
        pushTail(p.g6, 3);
      } else {
        pushTail(p.db, 3);
        pushTail(p.g7, 3);
      }
      return pool;
    }

    if (betType === '3c_7lo') {
      pushTail(p.g7, 3);
      pushTail(p.g6, 3);
      pushTail(p.g5, 3);
      if (Array.isArray(p.g4) && p.g4.length > 0) {
        pushTail([p.g4[0]], 3);
      }
      pushTail(p.db, 3);
      return pool;
    }

    if (betType === '4c') {
      pushTail(station.allNumbers || [], 4);
      return pool;
    }

    return pool;
  }

  /**
   * Số lô quy chuẩn để tính tiền xác cho 1 đài (phục vụ chế độ Cò = Tỉ lệ).
   */
  function getLotMultiplier(regionId, betType) {
    if (betType === '2c_lo') return regionId === 'mbac' ? 27 : 18;
    if (betType === '2c_dd') return regionId === 'mbac' ? 5 : 2;
    if (betType === '2c_7lo') return 7;
    if (betType === '2c_8lo') return 8;
    if (betType === '2c_dat' || betType === '2c_da') return regionId === 'mbac' ? 54 : 36;
    if (betType === '2c_dx') return 36;
    if (betType === '3c_lo') return regionId === 'mbac' ? 23 : 17;
    if (betType === '3c_dd') return regionId === 'mbac' ? 4 : 2;
    if (betType === '3c_7lo') return 7;
    if (betType === '4c') return regionId === 'mbac' ? 20 : 16;
    return 1;
  }

  /**
   * Tính số lần trúng cặp Đá theo quy tắc: '1_lan', 'ky_ruoi', 'nhieu_cap'.
   */
  function computePairHitMultiplier(countA, countB, rule) {
    if (countA <= 0 || countB <= 0) return 0;
    if (rule === '1_lan') return 1;
    var minCount = Math.min(countA, countB);
    var maxCount = Math.max(countA, countB);
    if (rule === 'nhieu_cap') {
      return minCount;
    }
    // 'ky_ruoi': 1 cặp cơ bản + 0.5 nếu một trong hai số về từ 2 nháy trở lên (hoặc min >= 2 -> thêm cặp)
    if (minCount >= 2) {
      return minCount + (maxCount > minCount ? 0.5 : 0);
    }
    return maxCount >= 2 ? 1.5 : 1;
  }

  function countOccurrences(pool, target) {
    var count = 0;
    for (var i = 0; i < pool.length; i++) {
      if (pool[i] === target) count++;
    }
    return count;
  }

  /**
   * Đối chiếu một dòng cược với danh sách đài KQXS đã tải về.
   */
  function evaluateBetItem(bet, customer, regionId, stations) {
    var cfg = customer && customer.regions && customer.regions[regionId]
      ? customer.regions[regionId]
      : AppConfig.createDefaultRegionConfig(regionId);

    var coRate = toNumber(cfg.co[bet.betType], 0);
    var trungRate = toNumber(cfg.trung[bet.betType], 0);
    var stake = toNumber(bet.stake, 0);
    var numbers = parseBetNumbers(bet.numbers);

    var selectedStations = [];
    if (Array.isArray(stations)) {
      for (var i = 0; i < stations.length; i++) {
        if (!bet.stationName || bet.stationName === '__ALL__' || stations[i].name === bet.stationName) {
          selectedStations.push(stations[i]);
        }
      }
    }

    var stationCount = selectedStations.length || 1;
    var isPairType = bet.betType === '2c_dat' || bet.betType === '2c_dx' || bet.betType === '2c_da';
    var lotMultiplier = getLotMultiplier(regionId, bet.betType);

    var cost = 0;
    if (customer && customer.loaiCo === 'thanh_tien') {
      cost = stake * coRate * (isPairType ? 1 : stationCount);
    } else {
      var unitCount = isPairType ? 1 : numbers.length;
      var effectiveStations = bet.betType === '2c_dx' ? 1 : stationCount;
      cost = stake * lotMultiplier * coRate * effectiveStations * Math.max(1, unitCount);
    }

    var hits = 0;
    var matchedDetails = [];

    if (bet.betType === '2c_dx') {
      // Đá xiên 2 đài: gom pool của tối đa 2 đài được chọn (hoặc tất cả đài)
      if (numbers.length >= 2 && selectedStations.length >= 2) {
        var combinedPool = [];
        for (var sIdx = 0; sIdx < selectedStations.length; sIdx++) {
          combinedPool = combinedPool.concat(getTargetPoolForStation(regionId, '2c_dx', selectedStations[sIdx]));
        }
        var cA = countOccurrences(combinedPool, numbers[0]);
        var cB = countOccurrences(combinedPool, numbers[1]);
        hits = computePairHitMultiplier(cA, cB, cfg.tinhTrungDaXien || 'nhieu_cap');
        if (hits > 0) {
          matchedDetails.push(numbers[0] + ' (' + cA + ') & ' + numbers[1] + ' (' + cB + ')');
        }
      }
    } else if (bet.betType === '2c_dat' || bet.betType === '2c_da') {
      if (numbers.length >= 2) {
        for (var dIdx = 0; dIdx < selectedStations.length; dIdx++) {
          var stPool = getTargetPoolForStation(regionId, bet.betType, selectedStations[dIdx]);
          var count1 = countOccurrences(stPool, numbers[0]);
          var count2 = countOccurrences(stPool, numbers[1]);
          var pairHits = computePairHitMultiplier(count1, count2, cfg.tinhTrungDaThang || 'ky_ruoi');
          if (pairHits > 0) {
            hits += pairHits;
            matchedDetails.push(selectedStations[dIdx].name + ': ' + pairHits + 'x');
          }
        }
      }
    } else {
      for (var stIdx = 0; stIdx < selectedStations.length; stIdx++) {
        var st = selectedStations[stIdx];
        var pool = getTargetPoolForStation(regionId, bet.betType, st);
        for (var nIdx = 0; nIdx < numbers.length; nIdx++) {
          var numHits = countOccurrences(pool, numbers[nIdx]);
          if (numHits > 0) {
            hits += numHits;
            matchedDetails.push(st.name + ' (' + numbers[nIdx] + ' x' + numHits + ')');
          }
        }
      }
    }

    var payout = stake * trungRate * hits;
    return {
      cost: Math.round(cost * 100) / 100,
      hits: hits,
      payout: Math.round(payout * 100) / 100,
      net: Math.round((payout - cost) * 100) / 100,
      matchedDetails: matchedDetails
    };
  }

  /**
   * Tổng hợp toàn bộ đơn cược cho 1 khách hàng, áp dụng Phần trăm tổng và Phần trăm hồi.
   */
  function reconcileBetList(bets, customer, regionId, stations) {
    var cfg = customer && customer.regions && customer.regions[regionId]
      ? customer.regions[regionId]
      : AppConfig.createDefaultRegionConfig(regionId);

    var totalCost = 0;
    var totalPayout = 0;
    var items = [];

    for (var i = 0; i < bets.length; i++) {
      var res = evaluateBetItem(bets[i], customer, regionId, stations);
      totalCost += res.cost;
      totalPayout += res.payout;
      items.push(Object.assign({}, bets[i], res));
    }

    var pctTong = toNumber(cfg.phanTramTong, 100) / 100;
    var pctHoi = toNumber(cfg.phanTramHoi, 0) / 100;
    var rawDiff = totalPayout - totalCost;
    var adjustedCost = Math.round(totalCost * pctTong * 100) / 100;
    var adjustedPayout = Math.round(totalPayout * pctTong * 100) / 100;
    var hoiBonus = rawDiff < 0 ? Math.round(Math.abs(rawDiff) * pctHoi * 100) / 100 : 0;
    var finalNet = Math.round((adjustedPayout - adjustedCost + hoiBonus) * 100) / 100;

    return {
      items: items,
      totalCost: adjustedCost,
      totalPayout: adjustedPayout,
      hoiBonus: hoiBonus,
      finalNet: finalNet
    };
  }

  return {
    parseBetNumbers: parseBetNumbers,
    getTargetPoolForStation: getTargetPoolForStation,
    computePairHitMultiplier: computePairHitMultiplier,
    evaluateBetItem: evaluateBetItem,
    reconcileBetList: reconcileBetList
  };
});
