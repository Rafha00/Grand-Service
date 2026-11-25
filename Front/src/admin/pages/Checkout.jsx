import { useRef, useState } from 'react';
import { inventoryApi, productApi, saleApi } from '../adminApi';
import { getProfileAPI } from '../../api/authApi';
import paymentQr from '../../assets/payment-qr.webp';
import {
  PageHeader, FilterBar, FilterSelect, DateFilter, countTabs, Table, Td, SearchInput,
  useLoad, ask, toastError, searchRows, inputClass, btnPrimary, btnGhost,
} from '../ui';

const METHODS = { cash: ['เงินสด', 'fa-money-bill-wave'], transfer: ['QR', 'fa-qrcode'] };
const VAT_RATE = 7;

function baht(n) {
  return `฿${Number(n || 0).toLocaleString('th-TH', { maximumFractionDigits: 2 })}`;
}

function firstImage(p) {
  const imgs = ((p && p.Product_Images) || []).slice().sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });
  return imgs[0] && imgs[0].image_url;
}

function productLabel(p) {
  return p ? [p.brands && p.brands.name, p.name].filter(Boolean).join(' ') : 'สินค้า';
}

function Thumb({ src }) {
  return src ? <img src={src} alt="" className="h-11 w-11 shrink-0 rounded-lg object-cover" /> : <div className="h-11 w-11 shrink-0 rounded-lg bg-neutral-800" />;
}

// ---------- ใบเสร็จ (พิมพ์ได้: admin.css ซ่อนทุกอย่างยกเว้น .print-area ตอนพิมพ์) ----------
function Receipt({ sale, staff, onClose }) {
  if (!sale) return null;
  const items = sale.Sale_Items || [];
  const vat = (Number(sale.total) * VAT_RATE) / (100 + VAT_RATE);
  const row = 'flex justify-between gap-4';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <div onClick={function (e) { e.stopPropagation(); }} className="flex max-h-[92vh] w-full max-w-sm flex-col">
        <div className="print-area min-h-0 overflow-y-auto rounded-2xl bg-white px-7 py-8 text-[13px] text-neutral-900 tabular-nums shadow-2xl">
          <div className="text-center">
            <p className="font-serif text-lg font-bold tracking-widest">GRAND SERVICE</p>
            <p className="text-xs text-neutral-500">ใบเสร็จรับเงิน / ใบกำกับภาษีอย่างย่อ</p>
          </div>

          <div className="mt-5 space-y-0.5 border-y border-dashed border-neutral-400 py-3 text-xs">
            <div className={row}><span>เลขที่</span><span>{sale.receipt_no}</span></div>
            <div className={row}><span>วันที่</span><span>{new Date(sale.created_at).toLocaleString('th-TH')}</span></div>
            {sale.customer_name && <div className={row}><span>ลูกค้า</span><span className="text-right">{sale.customer_name}</span></div>}
            {sale.customer_phone && <div className={row}><span>โทร</span><span>{sale.customer_phone}</span></div>}
            {staff && <div className={row}><span>พนักงาน</span><span className="text-right">{staff}</span></div>}
          </div>

          <div className="space-y-2 py-3">
            {items.map(function (it) {
              return (
                <div key={it.id}>
                  <div className={row}><span>{it.product_name}</span><span className="shrink-0">{baht(it.price)}</span></div>
                  <div className="text-[11px] text-neutral-500">S/N {it.serial_number || '-'}{it.sku ? ` · ${it.sku}` : ''}</div>
                </div>
              );
            })}
          </div>

          <div className="space-y-0.5 border-t border-dashed border-neutral-400 pt-3">
            <div className={row}><span>รวม {items.length} รายการ</span><span>{baht(sale.subtotal)}</span></div>
            {Number(sale.discount) > 0 && <div className={row}><span>ส่วนลด</span><span>-{baht(sale.discount)}</span></div>}
            <div className={`${row} pt-1 text-base font-bold`}><span>ยอดสุทธิ</span><span>{baht(sale.total)}</span></div>
            <div className={`${row} text-[11px] text-neutral-500`}><span>VAT {VAT_RATE}% (รวมในราคา)</span><span>{baht(vat)}</span></div>
          </div>

          <div className="mt-3 space-y-0.5 border-t border-dashed border-neutral-400 pt-3">
            <div className={row}><span>ชำระด้วย</span><span>{(METHODS[sale.payment_method] || [sale.payment_method])[0]}</span></div>
            {sale.payment_method === 'cash' && <div className={row}><span>รับเงิน</span><span>{baht(sale.cash_received)}</span></div>}
            {sale.payment_method === 'cash' && <div className={row}><span>เงินทอน</span><span>{baht(sale.change_due)}</span></div>}
          </div>

          <p className="mt-6 text-center text-xs text-neutral-500">ขอบคุณที่ใช้บริการ</p>
        </div>

        <div className="no-print mt-4 flex justify-center gap-3">
          <button type="button" onClick={onClose} className={btnGhost}>ปิด</button>
          <button type="button" onClick={function () { window.print(); }} className={btnPrimary}><i className="fa-solid fa-print text-xs" />พิมพ์ใบเสร็จ</button>
        </div>
      </div>
    </div>
  );
}

// ---------- คิดเงินหน้าเคาน์เตอร์ (เลือก/สแกนนาฬิกา → บิล → พิมพ์รับเงิน → Enter รับชำระ) ----------
const DIVIDER = 'bg-white/[0.1]';

function PointOfSale({ staff, onReceipt }) {
  const [items, reloadItems] = useLoad(inventoryApi.list);
  const [products] = useLoad(productApi.list);
  const [code, setCode] = useState('');
  const [cart, setCart] = useState([]);
  const [last, setLast] = useState(null);
  const [customer, setCustomer] = useState({ name: '', phone: '' });
  const [discount, setDiscount] = useState('');
  const [method, setMethod] = useState('cash');
  const [cash, setCash] = useState('');
  const [paying, setPaying] = useState(false);
  const scanRef = useRef(null);

  const productById = {};
  (products || []).forEach(function (p) { productById[p.id] = p; });
  const unitById = {};
  (items || []).forEach(function (u) { unitById[u.id] = u; });
  const priceOf = function (u) { return Number((productById[u.product_id] || {}).price || 0); };
  const free = (items || []).filter(function (u) { return u.status === 'available' && !cart.includes(u.id); });
  const keyword = code.trim().toLowerCase();

  // การ์ดนาฬิกา: รวมเรือนพร้อมขายตามรุ่น, ช่องค้นหากรองการ์ดไปด้วย
  const groups = {};
  free.forEach(function (u) {
    const p = productById[u.product_id];
    if (!p) return;
    const text = `${productLabel(p)} ${p.model} ${p.reference_number} ${u.serial_number} ${u.sku}`.toLowerCase();
    if (keyword && !text.includes(keyword)) return;
    if (!groups[u.product_id]) groups[u.product_id] = { product: p, units: [] };
    groups[u.product_id].units.push(u);
  });
  const cards = Object.values(groups).sort(function (a, b) { return productLabel(a.product).localeCompare(productLabel(b.product)); });

  const cartUnits = cart.map(function (id) { return unitById[id]; }).filter(Boolean);
  const subtotal = cartUnits.reduce(function (sum, u) { return sum + priceOf(u); }, 0);
  const discountAmount = Math.min(Math.max(Number(discount) || 0, 0), subtotal);
  const total = Math.round((subtotal - discountAmount) * 100) / 100;
  const cashValue = Number(cash) || 0;
  const change = cashValue - total;
  const vat = (total * VAT_RATE) / (100 + VAT_RATE);
  const canPay = cartUnits.length > 0 && (method !== 'cash' || cashValue >= total);

  function focusScan() { setTimeout(function () { if (scanRef.current) scanRef.current.focus(); }, 0); }

  function add(unit) {
    setCart(function (c) { return c.concat([unit.id]); });
    setLast(unit.id);
    setCode('');
    focusScan();
  }

  // Enter ที่ช่องค้นหา: ตรง Serial ก่อน → SKU / Ref → การ์ดแรกที่ค้นเจอ
  function scan() {
    if (!keyword) return;
    const found = free.find(function (u) { return String(u.serial_number || '').toLowerCase() === keyword; })
      || free.find(function (u) {
        const p = productById[u.product_id] || {};
        return String(u.sku || '').toLowerCase() === keyword || String(p.reference_number || '').toLowerCase() === keyword;
      })
      || (cards[0] && cards[0].units[0]);
    if (found) add(found);
    else toastError(new Error(`ไม่พบ "${code.trim()}" ในสต็อกพร้อมขาย`));
  }

  function remove(id) { setCart(cart.filter(function (x) { return x !== id; })); focusScan(); }

  function reset() {
    setCart([]); setLast(null); setCustomer({ name: '', phone: '' }); setDiscount(''); setMethod('cash'); setCash(''); setCode('');
    focusScan();
  }

  async function pay() {
    if (!canPay) return;
    const detail = `${cart.length} รายการ · ${METHODS[method][0]}${method === 'cash' ? ` · ทอน ${baht(change)}` : ''}`;
    if (!(await ask(`รับชำระ ${baht(total)}?`, detail, 'รับชำระ'))) return;
    setPaying(true);
    try {
      const res = await saleApi.create({
        items: cart, discount: discountAmount, payment_method: method, cash_received: method === 'cash' ? cashValue : null,
        customer_name: customer.name, customer_phone: customer.phone,
      });
      onReceipt(res.data);
      reset();
    } catch (err) {
      toastError(err);
    }
    setPaying(false);
    reloadItems();
  }

  const num = function (e) { if ('-+eE'.includes(e.key)) e.preventDefault(); };
  const noSpin = '[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none';

  return (
    <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_380px]">
      {/* ---------- ซ้าย: ค้นหา / สแกน + การ์ดนาฬิกา ---------- */}
      <div className="min-w-0">
        <div className="relative">
          <i className="fa-solid fa-magnifying-glass pointer-events-none absolute top-1/2 left-0 -translate-y-1/2 text-lg text-neutral-500" />
          <input ref={scanRef} autoFocus value={code} autoComplete="off"
            onChange={function (e) { setCode(e.target.value); }}
            onKeyDown={function (e) {
              if (e.key === 'Enter') { e.preventDefault(); scan(); }
              else if (e.key === 'Escape') setCode('');
            }}
            placeholder="ค้นหาหรือสแกน Serial / ชื่อรุ่น"
            className="h-14 w-full border-0 border-b border-white/15 bg-transparent pr-4 pl-9 text-lg font-light text-white placeholder-neutral-600 transition focus:border-white/50 focus:outline-none" />
        </div>

        {!items || !products ? (
          <p className="py-24 text-center text-sm text-neutral-500">กำลังโหลด...</p>
        ) : cards.length === 0 ? (
          <p className="py-24 text-center text-sm text-neutral-500">{keyword ? `ไม่พบ "${code.trim()}"` : 'ไม่มีนาฬิกาพร้อมขาย'}</p>
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 2xl:grid-cols-4">
            {cards.map(function (g) {
              const p = g.product;
              const img = firstImage(p);
              const inBill = cartUnits.filter(function (u) { return String(u.product_id) === String(p.id); }).length;
              return (
                <button key={p.id} type="button" onClick={function () { add(g.units[0]); }}
                  className={`group flex cursor-pointer flex-col overflow-hidden rounded-2xl border bg-[#141416] text-left transition hover:-translate-y-0.5 hover:border-white/50 ${inBill ? 'border-white/60' : 'border-white/[0.12]'}`}>
                  <div className="relative aspect-square w-full overflow-hidden bg-neutral-900">
                    {img ? <img src={img} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                      : <div className="flex h-full items-center justify-center text-neutral-700"><i className="fa-solid fa-clock text-3xl" /></div>}
                    {inBill > 0 && <span className="absolute top-2.5 right-2.5 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-black">ในบิล {inBill}</span>}
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <span className="text-[11px] tracking-[0.15em] text-neutral-400 uppercase">{p.brands ? p.brands.name : ''}</span>
                    <span className="mt-1 line-clamp-2 text-sm leading-snug text-white">{p.name}</span>
                    <div className="mt-auto flex items-baseline justify-between gap-2 pt-3">
                      <span className="text-sm text-white tabular-nums">{baht(p.price)}</span>
                      <span className="shrink-0 text-[11px] text-neutral-500">เหลือ {g.units.length}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* ---------- ขวา: บิล + ยอด + รับเงิน ---------- */}
      <div className="rounded-2xl border border-white/[0.12] bg-[#141416] p-6 xl:sticky xl:top-6">
        <div className="flex items-center justify-between">
          <p className="text-sm text-neutral-400">บิล{cartUnits.length > 0 && ` · ${cartUnits.length} รายการ`}</p>
          {cartUnits.length > 0 && <span role="button" tabIndex={0} onClick={reset} onKeyDown={function (e) { if (e.key === 'Enter') reset(); }} className="cursor-pointer text-xs text-neutral-500 hover:text-red-300">ยกเลิกบิล</span>}
        </div>

        {cartUnits.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-white/10 py-6 text-center text-sm text-neutral-500">เลือกนาฬิกาทางซ้าย</p>
        ) : (
          <ul className="mt-3 max-h-56 space-y-1 overflow-y-auto pr-1">
            {cartUnits.map(function (u) {
              const p = productById[u.product_id] || u.Products || {};
              return (
                <li key={u.id} className={`group flex items-center gap-3 rounded-xl p-2 ${u.id === last ? 'bg-white/[0.05]' : ''}`}>
                  <Thumb src={firstImage(p)} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-white">{productLabel(p)}</p>
                    <p className="truncate text-[11px] text-neutral-500">S/N {u.serial_number || '-'}</p>
                  </div>
                  <span className="shrink-0 text-sm text-white tabular-nums">{baht(priceOf(u))}</span>
                  <button type="button" aria-label="นำออก" onClick={function () { remove(u.id); }}
                    className="shrink-0 cursor-pointer px-1 text-neutral-600 hover:text-red-400"><i className="fa-solid fa-xmark text-xs" /></button>
                </li>
              );
            })}
          </ul>
        )}

        <div className={`my-5 h-px ${DIVIDER}`} />

        <div className="flex items-end justify-between">
          <p className="text-sm text-neutral-400">ยอดชำระ</p>
          <p className="text-4xl font-light tracking-tight text-white tabular-nums">{baht(total)}</p>
        </div>
        <div className="mt-3 space-y-1.5 text-xs text-neutral-400">
          <div className="flex justify-between"><span>ราคาสินค้า</span><span className="tabular-nums">{baht(subtotal)}</span></div>
          <div className="flex items-center justify-between">
            <span>ส่วนลด</span>
            <input type="number" min={0} value={discount} placeholder="0" onChange={function (e) { setDiscount(e.target.value); }} onKeyDown={num}
              className={`w-28 border-0 border-b border-transparent bg-transparent p-0 text-right text-xs text-white placeholder-neutral-600 tabular-nums hover:border-white/15 focus:border-white/50 focus:outline-none focus:ring-0 ${noSpin}`} />
          </div>
          <div className="flex justify-between"><span>รวม VAT {VAT_RATE}%</span><span className="tabular-nums">{baht(vat)}</span></div>
        </div>

        <div className={`my-5 h-px ${DIVIDER}`} />

        {/* วิธีชำระ: ตัวหนังสือเรียบ ๆ */}
        <div className="flex gap-6 text-sm">
          {Object.entries(METHODS).map(function ([k, [text]]) {
            return (
              <span key={k} role="radio" aria-checked={method === k} tabIndex={0}
                onClick={function () { setMethod(k); }} onKeyDown={function (e) { if (e.key === 'Enter' || e.key === ' ') setMethod(k); }}
                className={`cursor-pointer border-b pb-1 transition ${method === k ? 'border-white text-white' : 'border-transparent text-neutral-500 hover:text-neutral-200'}`}>{text}</span>
            );
          })}
        </div>

        {method === 'cash' ? (
          <div className="mt-4 grid grid-cols-2 items-end gap-4">
            <label className="block">
              <span className="text-xs text-neutral-400">รับเงิน</span>
              <input type="number" min={0} value={cash} placeholder="0" onChange={function (e) { setCash(e.target.value); }}
                onKeyDown={function (e) { num(e); if (e.key === 'Enter') { e.preventDefault(); pay(); } }}
                className={`mt-1 w-full border-0 border-b border-white/15 bg-transparent px-0 py-1.5 text-2xl font-light text-white placeholder-neutral-600 tabular-nums focus:border-white/50 focus:outline-none focus:ring-0 ${noSpin}`} />
            </label>
            <div className="text-right">
              <span className="text-xs text-neutral-400">{cash !== '' && change < 0 ? 'ยังขาด' : 'เงินทอน'}</span>
              <p className={`mt-1 py-1.5 text-2xl font-light tabular-nums ${cash !== '' && change < 0 ? 'text-red-300' : 'text-white'}`}>{cash === '' ? '—' : baht(Math.abs(change))}</p>
            </div>
          </div>
        ) : (
          <div className="mt-4 flex justify-center">
            <img src={paymentQr} alt="QR ชำระเงิน" className="w-44 rounded-xl bg-white p-2.5" />
          </div>
        )}

        <div className={`my-5 h-px ${DIVIDER}`} />

        {/* ข้อมูลลูกค้า (ไม่กรอกก็ขายได้) */}
        <p className="mb-2 text-xs text-neutral-400">ลูกค้า</p>
        <div className="space-y-2">
          <div className="relative">
            <i className="fa-regular fa-user pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-xs text-neutral-500" />
            <input value={customer.name} placeholder="ชื่อ-นามสกุล" autoComplete="off"
              onChange={function (e) { setCustomer({ ...customer, name: e.target.value }); }} className={`${inputClass} pl-10`} />
          </div>
          <div className="relative">
            <i className="fa-solid fa-phone pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-xs text-neutral-500" />
            <input type="tel" inputMode="tel" value={customer.phone} placeholder="เบอร์โทร" autoComplete="off" maxLength={15}
              onChange={function (e) { setCustomer({ ...customer, phone: e.target.value.replace(/[^0-9+\-\s]/g, '') }); }} className={`${inputClass} pl-10`} />
          </div>
        </div>

        <button type="button" disabled={paying || !canPay} onClick={pay}
          className="mt-6 h-13 w-full cursor-pointer rounded-full bg-white py-3.5 text-base font-medium text-black transition hover:bg-gray-200 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-neutral-500">
          {paying ? 'กำลังบันทึก...' : `รับชำระ ${cartUnits.length ? baht(total) : ''}`}
        </button>
        {staff && <p className="mt-3 text-center text-xs text-neutral-500">แคชเชียร์ {staff}</p>}
      </div>
    </div>
  );
}

// ---------- ประวัติการขาย ----------
function SalesHistory({ onReceipt }) {
  const [sales] = useLoad(saleApi.list);
  const [search, setSearch] = useState('');
  const [method, setMethod] = useState('');
  const [date, setDate] = useState('');

  const rows = sales && searchRows(sales.filter(function (s) {
    return (!method || s.payment_method === method) && (!date || new Date(s.created_at).toLocaleDateString('sv-SE') === date);
  }), search, function (s) {
    return `${s.receipt_no} ${s.customer_name} ${s.customer_phone} ${(s.Sale_Items || []).map(function (i) { return `${i.product_name} ${i.serial_number}`; }).join(' ')}`;
  });
  const sum = (rows || []).reduce(function (t, s) { return t + Number(s.total); }, 0);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <SearchInput placeholder="ค้นหาเลขที่ / ลูกค้า / Serial" value={search} onChange={setSearch} className="w-72" />
        {rows && <p className="text-sm text-neutral-300">{rows.length} ใบ · รวม <span className="text-lg text-white">{baht(sum)}</span></p>}
      </div>
      <FilterBar tabs={countTabs(sales, Object.entries(METHODS).map(function ([k, [label]]) { return [k, label]; }), function (s) { return s.payment_method; })}
        value={method} onChange={setMethod} onClear={date && function () { setDate(''); }}>
        <DateFilter value={date} onChange={setDate} />
      </FilterBar>
      <Table
        headers={['เลขที่', 'เวลา', 'ลูกค้า', 'รายการ', 'ชำระด้วย', 'ยอดสุทธิ', '']}
        rows={rows}
        renderRow={function (s) {
          const items = s.Sale_Items || [];
          return (
            <>
              <Td className="whitespace-nowrap font-mono text-xs">{s.receipt_no}</Td>
              <Td className="whitespace-nowrap text-neutral-300">{new Date(s.created_at).toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</Td>
              <Td>{s.customer_name || <span className="text-neutral-400">walk-in</span>}</Td>
              <Td className="max-w-64"><div className="truncate">{items.map(function (i) { return i.product_name; }).join(', ')}</div><div className="text-xs text-neutral-400">{items.length} เรือน</div></Td>
              <Td className="whitespace-nowrap">{(METHODS[s.payment_method] || [s.payment_method])[0]}</Td>
              <Td className="whitespace-nowrap">{baht(s.total)}</Td>
              <Td className="text-right"><button type="button" onClick={function () { onReceipt(s); }} className={`${btnGhost} px-4 py-1.5`}>ใบเสร็จ</button></Td>
            </>
          );
        }}
      />
    </div>
  );
}

const TABS = { pos: 'คิดเงิน', history: 'ประวัติการขาย' };

export default function Checkout() {
  const [tab, setTab] = useState('pos');
  const [receipt, setReceipt] = useState(null);
  const [me] = useLoad(function () { return getProfileAPI().then(function (res) { return res.user; }); });
  const staff = me ? me.name || me.full_name || me.email : '';

  return (
    <div>
      <PageHeader title="ชำระเงิน" />
      <div className="mb-6 flex gap-8 border-b border-white/[0.12]">
        {Object.entries(TABS).map(function ([key, label]) {
          return (
            <button key={key} type="button" onClick={function () { setTab(key); }}
              className={`-mb-px cursor-pointer border-b pb-3 text-sm transition ${key === tab ? 'border-white text-white' : 'border-transparent text-neutral-300 hover:text-white'}`}>
              {label}
            </button>
          );
        })}
      </div>

      {tab === 'pos' ? <PointOfSale staff={staff} onReceipt={setReceipt} /> : <SalesHistory onReceipt={setReceipt} />}
      <Receipt sale={receipt} staff={tab === 'pos' ? staff : ''} onClose={function () { setReceipt(null); }} />
    </div>
  );
}
