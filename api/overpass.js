// Vercel Serverless Function — Overpass proxy
// Repo kökünde /api/overpass.js olarak koy. Tarayıcı bu endpoint'e istek atar,
// bu fonksiyon sunucu tarafında Overpass mirror'larına POST atar. Sunucu-sunucu
// istekleri CORS'a tabi değildir, o yüzden bu, tarayıcı kaynaklı CORS/406
// sorunlarını tamamen ortadan kaldırır.

const MIRRORS = [
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.openstreetmap.ru/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.osm.ch/api/interpreter',
  'https://overpass.nchc.org.tw/api/interpreter',
  'https://overpass-api.de/api/interpreter'
];

export default async function handler(req, res) {
  // Tarayıcıdan aynı origin geldiği için normalde CORS header gerekmez,
  // yine de local test / farklı origin ihtimaline karşı ekliyoruz.
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const query = (req.body && req.body.query) ? req.body.query : '';
  if (!query) {
    res.status(400).json({ error: 'query alanı gerekli' });
    return;
  }

  for (const base of MIRRORS) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      const r = await fetch(base, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json',
          'User-Agent': 'AtlasMap/1.0 (contact: atlas-map-ten.vercel.app)'
        },
        body: 'data=' + encodeURIComponent(query),
        signal: controller.signal
      });
      clearTimeout(timer);
      if (!r.ok) continue;
      const data = await r.json();
      if (data && Array.isArray(data.elements)) {
        res.status(200).json(data);
        return;
      }
    } catch (err) {
      // bu mirror başarısız oldu, sıradakine geç
    }
  }

  res.status(502).json({ error: 'Tüm Overpass aynaları başarısız oldu' });
}
