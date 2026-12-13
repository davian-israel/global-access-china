// Local stand-in for the Onebound Taobao API and Paystack, for tests only.
// Usage: node scripts/mock-onebound.mjs [port]   (default 3399)
// Every search returns 20 plausible items with images; any item id resolves.
// Point DEEPL_API_URL at http://localhost:<port>/v2/translate to test translation too.
import http from 'node:http';

const port = Number(process.argv[2] || 3399);
const words = ['无线蓝牙耳机', '真人发假发', '连衣裙', '空气炸锅', '运动鞋', '手机壳', '收纳盒', '双肩包', 'LED灯', '充电宝'];
let n = 0;

function item(id, q) {
  const price = (10 + (Number(String(id).slice(-3)) % 400)).toFixed(2);
  return {
    num_iid: String(id),
    title: `${q} ${words[Number(id) % words.length]} 款式${id % 7}`,
    price,
    promotion_price: price,
    sales: (Number(id) * 37) % 20000,
    pic_url: `//img.alicdn.com/imgextra/i${id % 4}/mock/${id}.jpg`,
    detail_url: `https://item.taobao.com/item.htm?id=${id}`,
  };
}

http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    n += 1;
    res.setHeader('content-type', 'application/json');
    const p = u.searchParams;
    if (u.pathname === '/_count') return res.end(JSON.stringify({ calls: n }));
    if (u.pathname.startsWith('/taobao/item_search')) {
      const page = Number(p.get('page') || 1);
      const q = p.get('q') || '';
      const base = 600000000000 + (q.length * 1000) + page * 50;
      return res.end(JSON.stringify({ error_code: '0000', items: { page, real_total_results: 60, has_more: page < 3 ? 'true' : 'false', item: Array.from({ length: 20 }, (_, i) => item(base + i, q)) } }));
    }
    if (u.pathname.startsWith('/taobao/item_get')) {
      const id = p.get('num_iid');
      const it = item(Number(id) || 1, '商品');
      return res.end(JSON.stringify({ error_code: '0000', item: { ...it, nick: '测试店铺', seller_id: '888', item_imgs: [{ url: it.pic_url }, { url: it.pic_url.replace('.jpg', 'b.jpg') }],
        skus: { sku: [{ sku_id: '1', properties_name: '1627207:1:颜色分类:黑色', price: it.price, quantity: '50' }, { sku_id: '2', properties_name: '1627207:2:颜色分类:白色', price: it.price, quantity: '0' }] } } }));
    }
    if (u.pathname.startsWith('/taobao/item_list_weight')) {
      return res.end(JSON.stringify({ error_code: '0000', items: { item: [{ num_iid: p.get('num_iids'), weight: 0.35, unit: 'kg' }] } }));
    }
    if (u.pathname === '/v2/translate') {
      // DeepL stand-in: returns plain English placeholders so tests can check the translation path.
      const j = JSON.parse(body || '{}');
      const out = (j.text || []).map((t) => (/[\u3400-\u9fff]/.test(t) && j.target_lang?.startsWith('EN') ? `Item ${Buffer.from(t).toString('hex').slice(0, 8)}` : t));
      return res.end(JSON.stringify({ translations: out.map((text) => ({ text })) }));
    }
    if (u.pathname === '/transaction/initialize') {
      const j = JSON.parse(body || '{}');
      return res.end(JSON.stringify({ status: true, data: { authorization_url: 'https://checkout.paystack.com/mock', access_code: 'x', reference: j.reference } }));
    }
    res.statusCode = 404;
    res.end('{}');
  });
}).listen(port, () => console.log(`mock onebound on ${port}`));
