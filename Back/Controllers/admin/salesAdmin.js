// Inventory Service: การขาย / ชำระเงินหน้าร้าน (ตาราง Sales, Sale_Items ใน schema inventory)
// ราคาคิดฝั่ง server จาก Catalog เสมอ (ไม่เชื่อราคาที่หน้าเว็บส่งมา)
import { inventoryDb as supabase } from '../../Config/db.js';
import { callService } from '../../Services/internal.js';

const PAYMENT_METHODS = ['cash', 'transfer']; // เงินสด / QR
const money = (n) => Math.round(Number(n) * 100) / 100;

// ยังไม่ได้สร้างตาราง inventory.Sales / Sale_Items: บอกวิธีแก้แทนข้อความ error ของฐานข้อมูล
const NO_TABLE = 'ยังไม่ได้สร้างตารางการขาย (inventory.Sales) ในฐานข้อมูล ให้ Admin รัน SQL สร้างตารางใน Supabase ก่อน';
const fail = (res, err) => (err && (err.code === 'PGRST205' || /Sales|Sale_Items/.test(err.message || '')) && /schema cache|does not exist/.test(err.message || '')
  ? res.status(503).json({ message: NO_TABLE })
  : res.status(500).json({ message: err.message }));

// เลขใบเสร็จ GS-YYYYMMDD-0001 (นับต่อจากใบล่าสุดของวันนั้น ตามเวลาไทย)
const nextReceiptNo = async () => {
  const day = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' }).replaceAll('-', '');
  const prefix = `GS-${day}-`;
  const { data, error } = await supabase.from('Sales').select('receipt_no').like('receipt_no', `${prefix}%`)
    .order('receipt_no', { ascending: false }).limit(1);
  if (error) throw error;
  const last = data[0] ? Number(data[0].receipt_no.slice(prefix.length)) : 0;
  return prefix + String(last + 1).padStart(4, '0');
};

// คืนสถานะเรือนที่ล็อกไว้กลับเป็นพร้อมขาย (ใช้ตอนบันทึกใบเสร็จไม่สำเร็จ)
const releaseUnits = (ids) => supabase.from('Inventory').update({ status: 'available' }).in('id', ids).eq('status', 'sold');

// POST /api/admin/sales
// คิดเงินหน้าเคาน์เตอร์ (ไม่เกี่ยวกับการจอง: การจองคือนัดเข้ามาดูสินค้าเท่านั้น)
// body: { items: [inventory_id], discount, payment_method, cash_received, customer_name, customer_phone, note }
export const createSale = async (req, res) => {
  const ids = [...new Set([].concat(req.body.items || []).map(String))];
  let locked = [];
  let saleId = null;
  try {
    const { payment_method, note } = req.body;
    if (!ids.length) return res.status(400).json({ message: 'ยังไม่ได้เลือกสินค้า' });
    if (!PAYMENT_METHODS.includes(payment_method)) return res.status(400).json({ message: 'กรุณาเลือกวิธีชำระเงิน' });

    // 1) เรือนที่เลือกต้องมีอยู่จริงและพร้อมขาย
    const { data: units, error: unitErr } = await supabase.from('Inventory').select('*').in('id', ids);
    if (unitErr) throw unitErr;
    if (units.length !== ids.length) return res.status(400).json({ message: 'ไม่พบบางรายการในสต็อก' });
    const notReady = units.filter((u) => u.status !== 'available');
    if (notReady.length) {
      return res.status(409).json({ message: `ขายไม่ได้: ${notReady.map((u) => u.serial_number || u.id).join(', ')} ไม่ได้อยู่ในสถานะพร้อมขาย` });
    }

    // 2) ราคาจาก Catalog (เรียกแบบ internal ได้สินค้าครบทุกตัว)
    const products = await callService('catalog', '/api/products');
    const productById = Object.fromEntries(products.map((p) => [String(p.id), p]));
    const lines = units.map((u) => {
      const p = productById[String(u.product_id)] || {};
      return {
        inventory_id: String(u.id), product_id: u.product_id != null ? String(u.product_id) : null,
        product_name: [p.brands && p.brands.name, p.name].filter(Boolean).join(' ') || 'สินค้า',
        sku: p.sku || null, serial_number: u.serial_number || null, price: money(p.price || 0),
      };
    });
    const subtotal = money(lines.reduce((sum, l) => sum + l.price, 0));
    const discount = Math.min(Math.max(money(req.body.discount || 0), 0), subtotal);
    const total = money(subtotal - discount);

    let cashReceived = null;
    let change = null;
    if (payment_method === 'cash') {
      cashReceived = money(req.body.cash_received || 0);
      if (cashReceived < total) return res.status(400).json({ message: 'รับเงินมาไม่พอ' });
      change = money(cashReceived - total);
    }

    // 3) ล็อกเรือน: เปลี่ยนเป็นขายแล้ว เฉพาะที่ยังพร้อมขาย (กันขายซ้ำถ้ามีคนกดพร้อมกัน)
    const { data: soldRows, error: lockErr } = await supabase.from('Inventory').update({ status: 'sold' })
      .in('id', ids).eq('status', 'available').select('id');
    if (lockErr) throw lockErr;
    locked = soldRows.map((r) => r.id);
    if (locked.length !== ids.length) {
      await releaseUnits(locked);
      locked = [];
      return res.status(409).json({ message: 'มีบางเรือนเพิ่งถูกขายไป กรุณาเลือกใหม่' });
    }

    // 4) บันทึกใบเสร็จ (เลขซ้ำเพราะคิดเงินพร้อมกัน = ลองเลขถัดไป)
    let sale = null;
    for (let attempt = 0; attempt < 3 && !sale; attempt++) {
      const { data, error } = await supabase.from('Sales').insert({
        receipt_no: await nextReceiptNo(), customer_name: (req.body.customer_name || '').trim() || null,
        customer_phone: (req.body.customer_phone || '').trim() || null,
        subtotal, discount, total, payment_method, cash_received: cashReceived, change_due: change,
        note: (note || '').trim() || null, staff_id: req.user.id,
      }).select('*').single();
      if (error && error.code !== '23505') throw error;
      sale = data;
    }
    if (!sale) throw new Error('สร้างเลขใบเสร็จไม่สำเร็จ ลองใหม่อีกครั้ง');
    saleId = sale.id;

    const { data: items, error: itemErr } = await supabase.from('Sale_Items')
      .insert(lines.map((l) => ({ ...l, sale_id: sale.id }))).select('*');
    if (itemErr) throw itemErr;

    return res.status(201).json({ message: 'ชำระเงินเรียบร้อย', data: { ...sale, Sale_Items: items } });
  } catch (err) {
    // ย้อนกลับ: ลบใบเสร็จที่สร้างค้าง และคืนสต็อกเป็นพร้อมขาย
    if (saleId) await supabase.from('Sales').delete().eq('id', saleId);
    if (locked.length) await releaseUnits(locked);
    return fail(res, err);
  }
};

// GET /api/admin/sales  (200 ใบล่าสุด พร้อมรายการสินค้า)
export const getSales = async (req, res) => {
  try {
    const { data, error } = await supabase.from('Sales').select('*, Sale_Items(*)')
      .order('created_at', { ascending: false }).limit(200);
    if (error) throw error;
    return res.json(data);
  } catch (err) {
    return fail(res, err);
  }
};

// ---------- internal API ----------
// ยอดขายให้หน้าภาพรวม (Admin Service): วันนี้, รายวัน 7 วัน, ตามแบรนด์ 7 วัน (วันตามเวลาไทย)
const DAYS = 7;
const TOP_BRANDS = 4;
const bkkDay = (d) => new Date(d).toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' });

export const internalSalesStats = async (req, res) => {
  const days = Array.from({ length: DAYS }, (_, i) => bkkDay(Date.now() - (DAYS - 1 - i) * 86400000));
  const { data, error } = await supabase.from('Sales').select('total, subtotal, created_at, Sale_Items(product_id, price)')
    .gte('created_at', `${days[0]}T00:00:00+07:00`);
  if (error) return res.json({ salesToday: null, salesTodayCount: null }); // ยังไม่ได้สร้างตาราง: ไม่ทำให้หน้าภาพรวมพัง

  const daily = days.map((date) => ({ date, total: 0, count: 0 }));
  const byDate = Object.fromEntries(daily.map((d) => [d.date, d]));
  data.forEach((s) => {
    const d = byDate[bkkDay(s.created_at)];
    if (d) { d.total = money(d.total + Number(s.total)); d.count += 1; }
  });

  // ยอดตามแบรนด์: ราคาแต่ละเรือนหักส่วนลดของบิลตามสัดส่วน (รวมกันแล้วเท่ายอดสุทธิ)
  // Catalog ล่ม = ไม่ส่งยอดตามแบรนด์ (null) แทนการรวมทุกอย่างเป็นแบรนด์เดียว
  const products = await callService('catalog', '/api/products').catch(() => null);
  const brandOf = Object.fromEntries((products || []).map((p) => [String(p.id), (p.brands && p.brands.name) || 'ไม่ระบุแบรนด์']));
  const brandTotals = {};
  data.forEach((s) => {
    const ratio = Number(s.subtotal) > 0 ? Number(s.total) / Number(s.subtotal) : 0;
    (s.Sale_Items || []).forEach((item) => {
      const brand = brandOf[String(item.product_id)] || 'ไม่ระบุแบรนด์';
      brandTotals[brand] = (brandTotals[brand] || 0) + Number(item.price) * ratio;
    });
  });
  const ranked = Object.entries(brandTotals).map(([brand, total]) => ({ brand, total: money(total) })).sort((a, b) => b.total - a.total);
  const rest = ranked.slice(TOP_BRANDS);
  const salesByBrand = ranked.slice(0, TOP_BRANDS).concat(rest.length
    ? [{ brand: `อื่น ๆ (${rest.length})`, total: money(rest.reduce((sum, r) => sum + r.total, 0)), other: true }] : []);

  const todayRow = daily[daily.length - 1];
  res.json({
    salesToday: todayRow.total, salesTodayCount: todayRow.count,
    sales7d: money(daily.reduce((sum, d) => sum + d.total, 0)), sales7dCount: daily.reduce((sum, d) => sum + d.count, 0),
    salesDaily: daily, salesByBrand: products ? salesByBrand : null,
  });
};
