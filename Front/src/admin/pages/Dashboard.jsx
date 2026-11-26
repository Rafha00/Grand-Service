import { useState } from 'react';
import { Link } from 'react-router-dom';
import { getStats, getAuditLogs, bookingApi } from '../adminApi';
import { PageHeader, Badge, useLoad, card, TONES, STOCK_STATUS, BOOKING_STATUS, ACTIONS, ENTITIES } from '../ui';
import { useCan } from '../AdminMenuLink';

const BOOKING_BY_KEY = Object.fromEntries(BOOKING_STATUS.map(function (s) { return [s[0], s]; }));
const today = new Date().toLocaleDateString('sv-SE');

function n(value) {
  return value == null ? '—' : Number(value).toLocaleString('th-TH');
}

// ตัวเลขย่อบนกราฟ เช่น 385K, 1.4M
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

function StatCard({ to, label, icon, value, children }) {
  return (
    <Link to={`/admin/${to}`} className={`${card} group flex flex-col p-6 transition hover:border-white/50`}>
      <div className="flex items-center justify-between text-sm text-neutral-300">
        {label}
        <i className={`fa-solid ${icon} text-xs text-gray-300`} />
      </div>
      <p className="mt-4 text-5xl font-light tracking-tight text-white">{value}</p>
      <div className="mt-auto space-y-1.5 border-t border-white/10 pt-4 text-xs text-neutral-300">{children}</div>
    </Link>
  );
}

// แถวข้อมูลย่อยในการ์ด: [[ชื่อ, ค่า, สีจุด?], ...]
function Line({ items }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1">
      {items.map(function ([label, value, dot]) {
        return (
          <span key={label} className="inline-flex items-center gap-1.5">
            {dot && <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />}
            {label} <span className="text-neutral-200">{n(value)}</span>
          </span>
        );
      })}
    </div>
  );
}

function CardHead({ title, to, children }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <p className="text-sm text-neutral-300">{title}</p>
      {children || <Link to={`/admin/${to}`} className="text-xs text-neutral-400 transition hover:text-white">ดูทั้งหมด</Link>}
    </div>
  );
}

// ยอดขายรายวัน: แท่งแนวตั้ง 1 แท่ง/วัน (วันนี้สีเข้มกว่า) ชี้แท่งเพื่อดูยอดของวันนั้น
function DailySales({ days }) {
  const [active, setActive] = useState(null);
  const list = days || [];
  const max = Math.max(1, ...list.map(function (d) { return d.total; }));
  const shown = list[active == null ? list.length - 1 : active];

  return (
    <div className={`${card} p-6 lg:col-span-2`}>
      <CardHead title="ยอดขายรายวัน">
        <span className="text-xs text-neutral-400">
          {shown ? `${shortDate(shown.date)} · ${n(shown.total)} บาท · ${shown.count} บิล` : '7 วันล่าสุด'}
        </span>
      </CardHead>
      {!days ? <p className="py-16 text-center text-sm text-neutral-400">กำลังโหลด...</p> : (
        <>
          <div className="mt-2 flex h-52 items-end gap-3 border-b border-white/20 pt-7">
            {list.map(function (d, i) {
              const isToday = i === list.length - 1;
              return (
                <div key={d.date} className="flex h-full flex-1 cursor-default items-end justify-center"
                  onMouseEnter={function () { setActive(i); }} onMouseLeave={function () { setActive(null); }}>
                  <div className={`relative w-full max-w-12 rounded-t transition ${isToday ? 'bg-white' : 'bg-neutral-500'} ${active === i ? 'opacity-80' : ''}`}
                    style={{ height: `${(d.total / max) * 100}%` }}>
                    {(i === active || d.total === max) && d.total > 0 && (
                      <span className="absolute bottom-full left-1/2 mb-1.5 -translate-x-1/2 whitespace-nowrap text-xs text-neutral-300">{compact.format(d.total)}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex gap-3">
            {list.map(function (d) { return <span key={d.date} className="flex-1 text-center text-xs text-neutral-400">{shortDate(d.date)}</span>; })}
          </div>
        </>
      )}
    </div>
  );
}

// ยอดขายตามแบรนด์: แท่งแนวนอนเรียงจากมากไปน้อย
function BrandSales({ loading, brands }) {
  const max = Math.max(1, ...(brands || []).map(function (b) { return b.total; }));
  return (
    <div className={`${card} p-6`}>
      <CardHead title="ยอดขายตามแบรนด์"><span className="text-xs text-neutral-400">7 วัน · บาท</span></CardHead>
      <div className="mt-6 space-y-3">
        {loading ? <p className="py-12 text-center text-sm text-neutral-400">กำลังโหลด...</p>
          : !brands ? <p className="py-12 text-center text-sm text-neutral-400">ดึงข้อมูลแบรนด์ไม่ได้</p>
          : brands.length === 0 ? <p className="py-12 text-center text-sm text-neutral-400">ยังไม่มียอดขาย</p>
            : brands.map(function (b) {
              return (
                <div key={b.brand} title={`${b.brand}: ${n(b.total)} บาท`} className="grid grid-cols-[7rem_1fr_3.5rem] items-center gap-3 text-sm">
                  <span className={`truncate ${b.other ? 'text-neutral-400' : 'text-neutral-200'}`}>{b.brand}</span>
                  <div className="h-3"><div className={`h-full rounded-r ${b.other ? 'bg-neutral-600' : 'bg-neutral-400'}`} style={{ width: `${(b.total / max) * 100}%` }} /></div>
                  <span className="text-right text-xs text-neutral-300">{compact.format(b.total)}</span>
                </div>
              );
            })}
      </div>
    </div>
  );
}

// สถานะแบบแถบเดียวแบ่งสัดส่วน + รายการกดไปหน้าที่กรองสถานะนั้น
function StatusBar({ title, to, statuses, counts }) {
  const [active, setActive] = useState(null);
  const values = counts || {};
  const total = statuses.reduce(function (sum, [key]) { return sum + (values[key] || 0); }, 0);
  const percent = function (count) { return total > 0 ? Math.round((count / total) * 100) : 0; };

  return (
    <div>
      <CardHead title={title} to={to}><span className="text-xs text-neutral-400">{counts ? `${n(total)} รายการ` : ''}</span></CardHead>
      <div className="mt-3 flex h-3 gap-0.5 overflow-hidden rounded bg-white/6">
        {total > 0 && statuses.map(function ([key, , tone]) {
          return values[key] > 0 && (
            <div key={key} className={`${TONES[tone].dot} transition ${active && active !== key ? 'opacity-30' : ''}`} style={{ flex: values[key] }} />
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-1 gap-y-1">
        {statuses.map(function ([key, label, tone]) {
          const count = values[key] || 0;
          return (
            <Link key={key} to={`/admin/${to}?status=${key}`}
              onMouseEnter={function () { setActive(key); }} onMouseLeave={function () { setActive(null); }}
              className={`flex items-center gap-2 rounded-lg px-2 py-1 text-sm transition hover:bg-white/6 ${count === 0 ? 'text-neutral-400' : 'text-neutral-100'}`}>
              <span className={`h-2 w-2 rounded-full ${TONES[tone].dot} ${count === 0 ? 'opacity-40' : ''}`} />
              {label} <span>{counts ? n(count) : '—'}</span><span className="text-xs text-neutral-400">{percent(count)}%</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function Panel({ title, to, children, empty }) {
  return (
    <div className={`${card} p-6`}>
      <CardHead title={title} to={to} />
      {children == null ? <p className="mt-3 py-8 text-center text-sm text-neutral-400">กำลังโหลด...</p>
        : children.length === 0 ? <p className="mt-3 py-8 text-center text-sm text-neutral-400">{empty}</p>
          : <div className="mt-3 divide-y divide-white/10">{children}</div>}
    </div>
  );
}

function shortDate(date) {
  if (date === today) return 'วันนี้';
  return new Date(`${date}T00:00:00`).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });
}

export default function Dashboard() {
  const can = useCan();
  const [stats] = useLoad(getStats);
  const [bookings] = useLoad(bookingApi.list);
  const [logs] = useLoad(can('auditLogs') ? getAuditLogs : function () { return Promise.resolve([]); });
  const s = stats || {};
  const stock = s.inventoryByStatus || {};

  const upcoming = bookings && bookings
    .filter(function (b) { return b.booking_date >= today && b.status !== 'cancelled'; })
    .sort(function (a, b) { return `${a.booking_date} ${a.booking_time}`.localeCompare(`${b.booking_date} ${b.booking_time}`); })
    .slice(0, 5);

  return (
    <div>
      <PageHeader title="ภาพรวม" />

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard to="checkout" label="ยอดขายวันนี้" icon="fa-cash-register" value={n(s.salesToday)}>
          <Line items={[['บิล', s.salesTodayCount]]} />
        </StatCard>

        <StatCard to="checkout" label="ยอดขาย 7 วัน" icon="fa-chart-column" value={n(s.sales7d)}>
          <Line items={[['บิล', s.sales7dCount]]} />
        </StatCard>

        <StatCard to="inventory?status=available" label="พร้อมขาย" icon="fa-box" value={n(stock.available)}>
          <Line items={[['ทั้งหมด', s.inventory], ['จองแล้ว', stock.reserved, TONES.warn.dot]]} />
        </StatCard>

        <StatCard to="bookings?status=pending" label="การจองรอยืนยัน" icon="fa-calendar" value={n(s.pendingBookings)}>
          <Line items={[['วันนี้', s.todayBookings], ['ล่วงหน้า', s.upcomingBookings]]} />
        </StatCard>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
        <DailySales days={stats && (s.salesDaily || [])} />
        <BrandSales loading={!stats} brands={s.salesByBrand} />
      </div>

      <div className={`${card} mt-5 grid grid-cols-1 gap-8 p-6 lg:grid-cols-2`}>
        <StatusBar title="สต็อก" to="inventory" statuses={STOCK_STATUS} counts={s.inventoryByStatus} />
        <StatusBar title="การจอง" to="bookings" statuses={BOOKING_STATUS} counts={s.bookingsByStatus} />
      </div>

      <div className={`mt-5 grid grid-cols-1 gap-5 ${can('auditLogs') ? 'lg:grid-cols-2' : ''}`}>
        <Panel title="การจองที่จะถึง" to="bookings" empty="ไม่มีการจอง">
          {upcoming && upcoming.map(function (b) {
            const [, label, tone] = BOOKING_BY_KEY[b.status || 'pending'] || [null, b.status, 'off'];
            return (
              <div key={b.id} className="flex items-center gap-4 py-3 text-sm">
                <div className="w-16 shrink-0">
                  <div className="text-neutral-200">{shortDate(b.booking_date)}</div>
                  <div className="text-xs text-neutral-400">{String(b.booking_time || '').slice(0, 5)}</div>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-neutral-200">{b.product_name || '-'}</div>
                  <div className="truncate text-xs text-neutral-400">{b.location_name || '-'}</div>
                </div>
                <Badge tone={tone}>{label}</Badge>
              </div>
            );
          })}
        </Panel>

        {can('auditLogs') && (
          <Panel title="แก้ไขล่าสุด" to="audit-logs" empty="ยังไม่มีประวัติ">
            {logs && logs.slice(0, 5).map(function (l) {
              return (
                <div key={l.id} className="flex items-center gap-4 py-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-neutral-200">{(ACTIONS[l.action] || [l.action])[0]}{ENTITIES[l.entity] || l.entity}</div>
                    <div className="truncate text-xs text-neutral-400">{l.user ? (l.user.full_name || l.user.email) : '-'}</div>
                  </div>
                  <span className="shrink-0 text-xs text-neutral-400">
                    {new Date(l.created_at).toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              );
            })}
          </Panel>
        )}
      </div>
    </div>
  );
}
