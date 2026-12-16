'use strict';

const RSS_FEEDS = {
  mnam: 'https://xskt.com.vn/rss-feed/mien-nam-xsmn.rss',
  mtrung: 'https://xskt.com.vn/rss-feed/mien-trung-xsmt.rss',
  mbac: 'https://xskt.com.vn/rss-feed/mien-bac-xsmb.rss'
};

const EXPECTED_PRIZES = {
  mnam: 18,
  mtrung: 18,
  mbac: 27
};

function decodeXmlEntities(text) {
  return String(text || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function extractTag(block, tagName) {
  const re = new RegExp('<' + tagName + '[^>]*>([\\s\\S]*?)<\\/' + tagName + '>', 'i');
  const match = block.match(re);
  return match ? decodeXmlEntities(match[1]).trim() : '';
}

/** Chuyển "16/12/2026" hoặc URL ".../ngay-16-12-2026" sang "2026-12-16". */
function extractIsoDate(item) {
  const pub = (item.pubDate || '').trim();
  const ddmmyyyy = pub.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (ddmmyyyy) {
    return ddmmyyyy[3] + '-' + ddmmyyyy[2].padStart(2, '0') + '-' + ddmmyyyy[1].padStart(2, '0');
  }
  const linkMatch = (item.link || '').match(/ngay-(\d{1,2})-(\d{1,2})-(\d{4})/i);
  if (linkMatch) {
    return linkMatch[3] + '-' + linkMatch[2].padStart(2, '0') + '-' + linkMatch[1].padStart(2, '0');
  }
  const titleMatch = (item.title || '').match(/(\d{1,2})\/(\d{1,2})/);
  if (titleMatch) {
    const year = new Date().getFullYear();
    return year + '-' + titleMatch[2].padStart(2, '0') + '-' + titleMatch[1].padStart(2, '0');
  }
  return '';
}

function parseRssItems(xmlText) {
  const items = [];
  const itemRe = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  let match;
  while ((match = itemRe.exec(String(xmlText || ''))) !== null) {
    const raw = match[1];
    const item = {
      title: extractTag(raw, 'title'),
      description: extractTag(raw, 'description'),
      link: extractTag(raw, 'link'),
      pubDate: extractTag(raw, 'pubDate')
    };
    item.date = extractIsoDate(item);
    items.push(item);
  }
  return items;
}

function splitNumbers(str) {
  const matches = String(str || '').match(/\d{2,6}/g);
  return matches ? matches : [];
}

function parseStationLines(regionId, stationName, lines) {
  const prizes = {
    db: [],
    g1: [],
    g2: [],
    g3: [],
    g4: [],
    g5: [],
    g6: [],
    g7: [],
    g8: []
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    // Xử lý dòng đặc biệt của xskt.com.vn: "7: 8828: 84" (Giải 7 + Giải 8 trên cùng 1 dòng)
    const g7And8Match = line.match(/^7\s*:\s*([^:]+):\s*(.+)$/);
    if (g7And8Match && regionId !== 'mbac') {
      prizes.g7 = splitNumbers(g7And8Match[1]);
      prizes.g8 = splitNumbers(g7And8Match[2]);
      continue;
    }

    const rowMatch = line.match(/^(ĐB|DB|8|7|6|5|4|3|2|1)\s*:\s*(.*)$/i);
    if (!rowMatch) continue;

    const keyRaw = rowMatch[1].toUpperCase();
    const nums = splitNumbers(rowMatch[2]);
    if (keyRaw === 'ĐB' || keyRaw === 'DB') {
      prizes.db = nums;
    } else {
      prizes['g' + keyRaw] = nums;
    }
  }

  const allNumbers = []
    .concat(prizes.db)
    .concat(prizes.g1)
    .concat(prizes.g2)
    .concat(prizes.g3)
    .concat(prizes.g4)
    .concat(prizes.g5)
    .concat(prizes.g6)
    .concat(prizes.g7)
    .concat(prizes.g8);

  const expected = EXPECTED_PRIZES[regionId] || 18;
  return {
    name: stationName,
    prizes,
    allNumbers,
    prizeCount: allNumbers.length,
    expectedCount: expected,
    isComplete: allNumbers.length >= expected
  };
}

/**
 * Phân tích nội dung <description> từ RSS của xskt.com.vn thành từng đài và danh sách giải.
 */
function parseRegionalDescription(regionId, description) {
  const lines = String(description || '').split(/\r?\n/);
  const stations = [];

  if (regionId === 'mbac') {
    stations.push(parseStationLines('mbac', 'Miền Bắc', lines));
    return stations;
  }

  let currentName = null;
  let currentLines = [];

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    const headerMatch = trimmed.match(/^\[([^\]]+)\]$/);
    if (headerMatch) {
      if (currentName) {
        stations.push(parseStationLines(regionId, currentName, currentLines));
      }
      currentName = headerMatch[1].trim();
      currentLines = [];
    } else if (currentName) {
      currentLines.push(trimmed);
    }
  }

  if (currentName) {
    stations.push(parseStationLines(regionId, currentName, currentLines));
  }

  return stations;
}

/**
 * Gọi RSS kết quả xổ số theo miền & ngày (YYYY-MM-DD).
 * Kiểm tra đủ 18 giải/đài (Nam/Trung) hoặc 27 giải (Bắc) để frontend quyết định retry sau 5 phút.
 */
async function fetchLotteryResults(regionId, requestedDate, fetchImpl) {
  const feedUrl = RSS_FEEDS[regionId];
  if (!feedUrl) {
    const err = new Error('Miền không hợp lệ (chỉ hỗ trợ mnam, mtrung, mbac).');
    err.statusCode = 400;
    throw err;
  }

  const doFetch = fetchImpl || fetch;
  const response = await doFetch(feedUrl, {
    headers: { 'User-Agent': 'GTest-KQXS/1.0' }
  });

  if (!response.ok) {
    const err = new Error('Nguồn RSS trả về HTTP ' + response.status);
    err.statusCode = 502;
    throw err;
  }

  const xmlText = await response.text();
  const items = parseRssItems(xmlText);
  if (items.length === 0) {
    return {
      region: regionId,
      requestedDate: requestedDate || '',
      resultDate: '',
      isRequestedDateFound: false,
      expectedPerStation: EXPECTED_PRIZES[regionId],
      isComplete: false,
      minPrizeCount: 0,
      stations: [],
      fetchedAt: Date.now(),
      source: 'xskt.com.vn (RSS)'
    };
  }

  let matchedItem = null;
  if (requestedDate) {
    matchedItem = items.find((it) => it.date === requestedDate) || null;
  } else {
    matchedItem = items[0];
  }

  if (!matchedItem) {
    const latest = items[0];
    return {
      region: regionId,
      requestedDate: requestedDate || '',
      resultDate: latest.date || '',
      latestTitle: latest.title || '',
      isRequestedDateFound: false,
      expectedPerStation: EXPECTED_PRIZES[regionId],
      isComplete: false,
      minPrizeCount: 0,
      stations: [],
      fetchedAt: Date.now(),
      source: 'xskt.com.vn (RSS)'
    };
  }

  const stations = parseRegionalDescription(regionId, matchedItem.description);
  const minPrizeCount = stations.length > 0
    ? Math.min.apply(null, stations.map((s) => s.prizeCount))
    : 0;
  const isComplete = stations.length > 0 && stations.every((s) => s.isComplete);

  return {
    region: regionId,
    requestedDate: requestedDate || matchedItem.date,
    resultDate: matchedItem.date,
    title: matchedItem.title,
    isRequestedDateFound: true,
    expectedPerStation: EXPECTED_PRIZES[regionId],
    isComplete,
    minPrizeCount,
    stations,
    fetchedAt: Date.now(),
    source: 'xskt.com.vn (RSS)'
  };
}

module.exports = {
  RSS_FEEDS,
  EXPECTED_PRIZES,
  parseRssItems,
  parseRegionalDescription,
  fetchLotteryResults
};
