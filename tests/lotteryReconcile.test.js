'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Config = require('../js/config.js');
const Reconcile = require('../js/reconcile.js');
const { parseRssItems, parseRegionalDescription, fetchLotteryResults } = require('../lib/lotteryRss.js');

const SAMPLE_MNAM_COMPLETE_XML = `<?xml version="1.0" encoding="utf-8"?><rss version="2.0"><channel>
<item>
<title>KẾT QUẢ XỔ SỐ MIỀN NAM NGÀY 16/12 (Thứ Tư)</title>
<description>
[Cần Thơ]
ĐB: 700360
1: 91550
2: 56033
3: 63100 - 02803
4: 99781 - 15269 - 45277 - 21169 - 28904 - 64683 - 43174
5: 6146
6: 9677 - 5422 - 2998
7: 8828: 84
</description>
<link>https://xskt.com.vn/xsmn/ngay-16-12-2026</link>
<pubDate>16/12/2026</pubDate>
</item>
</channel></rss>`;

const SAMPLE_MTRUNG_INCOMPLETE_XML = `<?xml version="1.0" encoding="utf-8"?><rss version="2.0"><channel>
<item>
<title>KẾT QUẢ XỔ SỐ MIỀN TRUNG NGÀY 16/12 (Thứ Tư)</title>
<description>
[Đà Nẵng]
6: 9677 - 5422 - 2998
7: 8828: 84
</description>
<link>https://xskt.com.vn/xsmt/ngay-16-12-2026</link>
<pubDate>16/12/2026</pubDate>
</item>
</channel></rss>`;

const SAMPLE_MBAC_COMPLETE_XML = `<?xml version="1.0" encoding="utf-8"?><rss version="2.0"><channel>
<item>
<title>KẾT QUẢ XỔ SỐ MIỀN BẮC NGÀY 15/12 (Thứ Ba)</title>
<description>
ĐB: 08241
1: 12682
2: 27619 - 56523
3: 16504 - 06260 - 29785 - 31845 - 83675 - 01971
4: 1824 - 6257 - 3632 - 8704
5: 0031 - 9590 - 2592 - 9222 - 1220 - 1397
6: 073 - 955 - 114
7: 42 - 14 - 07 - 27
</description>
<link>https://xskt.com.vn/xsmb/ngay-15-12-2026</link>
<pubDate>15/12/2026</pubDate>
</item>
</channel></rss>`;

test('parses 18 prizes for M.NAM including combined 7/8 line', () => {
  const items = parseRssItems(SAMPLE_MNAM_COMPLETE_XML);
  assert.equal(items.length, 1);
  assert.equal(items[0].date, '2026-12-16');

  const stations = parseRegionalDescription('mnam', items[0].description);
  assert.equal(stations.length, 1);
  assert.equal(stations[0].name, 'Cần Thơ');
  assert.equal(stations[0].prizeCount, 18);
  assert.equal(stations[0].isComplete, true);
  assert.deepEqual(stations[0].prizes.g7, ['8828']);
  assert.deepEqual(stations[0].prizes.g8, ['84']);
});

test('marks M.TRUNG incomplete when fewer than 18 prizes exist', async () => {
  const mockFetch = async () => ({
    ok: true,
    status: 200,
    text: async () => SAMPLE_MTRUNG_INCOMPLETE_XML
  });
  const res = await fetchLotteryResults('mtrung', '2026-12-16', mockFetch);
  assert.equal(res.isRequestedDateFound, true);
  assert.equal(res.isComplete, false);
  assert.equal(res.minPrizeCount, 5);
  assert.equal(res.expectedPerStation, 18);
});

test('parses 27 prizes for M.BAC', () => {
  const items = parseRssItems(SAMPLE_MBAC_COMPLETE_XML);
  const stations = parseRegionalDescription('mbac', items[0].description);
  assert.equal(stations[0].prizeCount, 27);
  assert.equal(stations[0].isComplete, true);
});

test('reconciles 2C lo, 2C DD, 3C, and Da thang ky_ruoi accurately', () => {
  const customer = Config.createDefaultCustomer();
  const stations = parseRegionalDescription('mnam', parseRssItems(SAMPLE_MNAM_COMPLETE_XML)[0].description);

  // Số 69 xuất hiện 2 lần ở giải 4 (15269, 21169); số 60 xuất hiện 1 lần ở ĐB (700360)
  const bets = [
    { betType: '2c_lo', stationName: 'Cần Thơ', numbers: '69', stake: 10 },
    { betType: '2c_dd', stationName: 'Cần Thơ', numbers: '84', stake: 10 },
    { betType: '3c_lo', stationName: 'Cần Thơ', numbers: '360', stake: 5 },
    { betType: '2c_dat', stationName: 'Cần Thơ', numbers: '69 - 60', stake: 10 }
  ];

  const summary = Reconcile.reconcileBetList(bets, customer, 'mnam', stations);
  assert.equal(summary.items[0].hits, 2); // 69 về 2 nháy
  assert.equal(summary.items[0].payout, 1500); // 10 * 75 * 2
  assert.equal(summary.items[1].hits, 1); // 84 ở G8
  assert.equal(summary.items[2].hits, 1); // 360 ở ĐB
  assert.equal(summary.items[2].payout, 3250); // 5 * 650
  assert.equal(summary.items[3].hits, 1.5); // ky_ruoi: 69 (2 nháy) + 60 (1 nháy) = 1.5
  assert.equal(summary.items[3].payout, 10500); // 10 * 700 * 1.5
});
