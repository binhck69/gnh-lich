/**
 * Chụp API lịch của CRM (GET /api/public/schedule) vào crm/du-lieu.json.
 *
 * crm/du-lieu.json là LỚP DỰ PHÒNG của crm/index.html: bình thường trang gọi
 * thẳng API (sửa ở CRM là thấy sau tối đa 5 phút), file này chỉ dùng khi API
 * lỗi/chậm. B210 — PO chốt 02/12/2026 đặt trang ở gnh-lich (hướng B).
 *
 * Dùng trong GitHub Action:   node scripts/sync-crm.mjs
 * Thử API khác:               CRM_API=https://api-test.bke.app/api/public/schedule node scripts/sync-crm.mjs
 *
 * Luật giữ bản cũ: API lỗi / 404 (B210 chưa lên prod) / sai định dạng / không
 * có sự kiện nào → KHÔNG ghi đè, thoát 0. Danh sách sự kiện không đổi → cũng
 * không ghi lại (generatedAt giữ nguyên), để không sinh commit mỗi lần chạy.
 */
import { readFile, writeFile } from 'node:fs/promises';

const OUT = 'crm/du-lieu.json';
const TIMEOUT_MS = 20000;

// Địa chỉ API prod lấy từ crm/index.html (nhánh sau dấu ":" của const CRM_API) —
// chỉ một chỗ để sửa cấu hình, giống cách sync-sheet đọc const SHEET.
async function apiUrl() {
  if (process.env.CRM_API) return process.env.CRM_API;
  const html = await readFile('crm/index.html', 'utf8');
  const m = html.match(/const CRM_API = [\s\S]*?:\s*'(https:\/\/[^']+\/api\/public\/schedule)'/);
  if (!m) throw new Error('Không đọc được const CRM_API trong crm/index.html');
  return m[1];
}

async function main() {
  const url = await apiUrl();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  let body;
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { accept: 'application/json' } });
    if (!res.ok) {
      console.log(`API ${url} trả HTTP ${res.status} → giữ ${OUT} như cũ.`);
      return;
    }
    body = await res.json();
  } catch (err) {
    console.log(`Không gọi được API ${url} (${err.message}) → giữ ${OUT} như cũ.`);
    return;
  } finally {
    clearTimeout(timer);
  }

  const items = body?.data?.items;
  if (!Array.isArray(items)) {
    console.log(`API trả sai định dạng (thiếu data.items) → giữ ${OUT} như cũ.`);
    return;
  }
  if (items.length === 0) {
    console.log(`API trả 0 sự kiện → giữ ${OUT} như cũ.`);
    return;
  }

  let old = null;
  try { old = JSON.parse(await readFile(OUT, 'utf8')); } catch { /* chưa có file */ }
  if (old && JSON.stringify(old?.data?.items) === JSON.stringify(items)) {
    console.log(`API trả ${items.length} sự kiện, giống bản đang lưu → không ghi lại.`);
    return;
  }

  await writeFile(OUT, JSON.stringify(body, null, 2) + '\n', 'utf8');
  console.log(`Đã ghi ${OUT}: ${items.length} sự kiện, dựng lúc ${body.data.generatedAt}.`);
}

main().catch(err => { console.error(err); process.exit(1); });
