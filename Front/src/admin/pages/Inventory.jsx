import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { inventoryApi, productApi } from '../adminApi';
import {
  PageHeader, FilterBar, Table, Td, RowActions, EditorModal, Field, SearchInput, Combobox, FilterSelect, StatusSelect, Thumb,
  STOCK_STATUS, labelsOf, countTabs, uniqueOptions, byId, firstImage, useLoad, useEditor, useFilter, askRun, confirmRun, toastError, searchRows, inputClass, btnPrimary,
} from '../ui';
import { useCan } from '../AdminMenuLink';

const STATUSES = labelsOf(STOCK_STATUS);
// serials = ข้อความ บรรทัดละ 1 เรือน (เครื่องสแกนกด Enter = ขึ้นบรรทัดใหม่, วางหลายบรรทัดได้)
const empty = { product_id: '', serials: '', status: 'available', location: '' };
const noFilter = { brand: '', category: '', location: '' };
export default function Inventory() {
  const [items, reload] = useLoad(inventoryApi.list);
  const [products] = useLoad(productApi.list);
  const [search, setSearch] = useState('');
  const [params] = useSearchParams();
  const [tab, setTab] = useState(STATUSES[params.get('status')] ? params.get('status') : '');
  const [filter, setF, clearFilter] = useFilter(noFilter);
  const [opened, setOpened] = useState({});
  const can = useCan();
  const ed = useEditor(empty, function (item) {
    return {
      product_id: item.product_id || '', serials: item.serial_number || '',
      status: item.status || 'available', location: item.location || '',
    };
  });

  const productById = byId(products);
  const all = items || [];
  const unitsOf = function (productId) { return all.filter(function (i) { return i.product_id === productId; }); };
  const countOf = function (list, status) { return list.filter(function (i) { return i.status === status; }).length; };

  const serials = ed.form.serials.split(/[\n,\t]+/).map(function (s) { return s.trim(); }).filter(Boolean);
  const upper = function (s) { return String(s || '').toUpperCase(); };
  const ownSerial = ed.isEdit ? upper((all.find(function (i) { return i.id === ed.id; }) || {}).serial_number) : null;
  function isTaken(sn) { return upper(sn) !== ownSerial && all.some(function (i) { return upper(i.serial_number) === upper(sn); }); }
  const duplicates = serials.filter(function (sn, i) { return isTaken(sn) || serials.indexOf(sn) !== i; });
  const picked = unitsOf(ed.form.product_id);
  const pickedProduct = productById[ed.form.product_id];

  function pickProduct(id) { ed.setField('product_id', id); }

  function openAdd(productId) {
    ed.open({});
    if (productId) pickProduct(productId);
  }

  function submit() {
    if (!serials.length) return toastError('กรุณาใส่ Serial');
    if (duplicates.length) return toastError(`Serial ซ้ำ: ${[...new Set(duplicates)].join(', ')}`);
    const body = { status: ed.form.status, location: ed.form.location };
    if (ed.isEdit) {
      return ed.save(function () { return inventoryApi.update(ed.id, { ...body, serial_number: serials[0] }); }, 'แก้ไขสต็อกแล้ว', reload);
    }
    return ed.save(function () {
      return Promise.all(serials.map(function (sn) { return inventoryApi.create({ ...body, product_id: ed.form.product_id, serial_number: sn }); }));
    }, `เพิ่มเข้าสต็อก ${serials.length} เรือนแล้ว`, reload);
  }

  function changeStatus(i, status) {
    askRun('เปลี่ยนสถานะ?', `Serial ${i.serial_number || '-'}: ${STATUSES[i.status] || '-'} → ${STATUSES[status]}`, function () {
      return inventoryApi.update(i.id, { status });
    }, 'อัปเดตสถานะแล้ว').then(function (ok) { if (ok) reload(); });
  }

  const productItems = (products || []).map(function (p) {
    return { id: p.id, image: firstImage(p), name: [p.brands && p.brands.name, p.name, p.model, p.reference_number].filter(Boolean).join(' · ') };
  });

  const tabs = countTabs(all, STOCK_STATUS, function (i) { return i.status; });

  const brandOptions = uniqueOptions(products, function (p) { return p.brand_id; }, function (p) { return p.brands && p.brands.name; });
  const categoryOptions = uniqueOptions(products, function (p) { return p.category_id; }, function (p) { return p.Categories && p.Categories.name; });
  const locationOptions = uniqueOptions(all, function (i) { return i.location; }, function (i) { return i.location; });
  const filtering = filter.brand || filter.category || filter.location;

  const units = items && searchRows(items.filter(function (i) {
    const p = productById[i.product_id] || {};
    return (!tab || i.status === tab)
      && (!filter.brand || String(p.brand_id) === filter.brand)
      && (!filter.category || String(p.category_id) === filter.category)
      && (!filter.location || i.location === filter.location);
  }), search, function (i) {
    const p = productById[i.product_id] || i.Products || {};
    return `${p.name} ${p.model} ${p.reference_number} ${p.brands ? p.brands.name : ''} ${p.sku} ${i.serial_number} ${i.location}`;
  });

  // 1 แถว = 1 รุ่น (เฉพาะรุ่นที่มีเรือนตรงกับแท็บ / ตัวกรอง / คำค้น) กดแถวเพื่อดูแต่ละเรือน
  const nameOf = function (id) { const p = productById[id] || {}; return `${p.brands ? p.brands.name : ''} ${p.name || ''}`; };
  const groups = units && Object.values(units.reduce(function (acc, u) {
    (acc[u.product_id] = acc[u.product_id] || { id: u.product_id, units: [] }).units.push(u);
    return acc;
  }, {})).sort(function (a, b) { return nameOf(a.id).localeCompare(nameOf(b.id)); });
  const isOpen = function (id) { return Boolean(search) || opened[id]; };
  function toggle(id) { setOpened({ ...opened, [id]: !opened[id] }); }

  function renderUnits(g) {
    if (!isOpen(g.id)) return null;
    return (
      <table className="w-full text-sm">
        <tbody className="divide-y divide-white/6">
          {g.units.map(function (i) {
            const sold = i.status === 'sold';
            return (
              <tr key={i.id}>
                <Td className="w-full pl-20 font-mono">{i.serial_number || '-'}</Td>
                <Td>
                  <StatusSelect statuses={STOCK_STATUS} value={i.status || 'available'} disabled={sold} onChange={function (next) { changeStatus(i, next); }} />
                </Td>
                <Td className="whitespace-nowrap text-neutral-300">{i.location || '-'}</Td>
                <RowActions
                  onEdit={!sold && function () { ed.open(i); }}
                  onDelete={!sold && can('deleteStock') && function () { confirmRun(`Serial ${i.serial_number || i.id}`, function () { return inventoryApi.remove(i.id); }, 'ลบรายการแล้ว').then(reload); }}
                />
              </tr>
            );
          })}
        </tbody>
      </table>
    );
  }

  return (
    <div>
      <PageHeader title="สต็อกสินค้า">
        <SearchInput placeholder="ค้นหาสินค้า / SKU / Serial" value={search} onChange={setSearch} />
        <button onClick={function () { openAdd(); }} className={btnPrimary}>เพิ่มเข้าสต็อก</button>
      </PageHeader>

      <FilterBar tabs={tabs} value={tab} onChange={setTab} onClear={filtering && function () { clearFilter(); }}>
        <FilterSelect value={filter.brand} onChange={setF('brand')} all="ทุกแบรนด์" options={brandOptions} />
        <FilterSelect value={filter.category} onChange={setF('category')} all="ทุกหมวดหมู่" options={categoryOptions} />
        <FilterSelect value={filter.location} onChange={setF('location')} all="ทุกที่เก็บ" options={locationOptions} />
      </FilterBar>

      <Table
        headers={['สินค้า', 'พร้อมขาย', 'ทั้งหมด', '']}
        rows={groups}
        renderDetail={renderUnits}
        renderRow={function (g) {
          const p = productById[g.id] || {};
          const mine = unitsOf(g.id);
          return (
            <>
              <Td className="w-full">
                <button type="button" onClick={function () { toggle(g.id); }} className="flex w-full cursor-pointer items-center gap-3 text-left">
                  <i className={`fa-solid fa-chevron-right w-3 text-[10px] text-neutral-400 transition ${isOpen(g.id) ? 'rotate-90' : ''}`} />
                  <Thumb src={firstImage(p)} />
                  <div>
                    <div className="whitespace-nowrap font-medium">{p.name || `#${g.id}`}</div>
                    <div className="text-xs text-neutral-300">{[p.brands && p.brands.name, p.model, p.reference_number].filter(Boolean).join(' · ')}</div>
                  </div>
                </button>
              </Td>
              <Td className={countOf(mine, 'available') ? '' : 'text-neutral-400'}>{countOf(mine, 'available')}</Td>
              <Td className="text-neutral-300">{mine.length}</Td>
              <RowActions onAdd={function () { openAdd(g.id); }} />
            </>
          );
        }}
      />

      <EditorModal ed={ed} title="สต็อก" onSubmit={submit} width="max-w-2xl">
        <Field label="สินค้า *">
          <Combobox required disabled={ed.isEdit} items={productItems} value={ed.form.product_id}
            onChange={pickProduct} placeholder="ค้นหาสินค้า" />
          {pickedProduct && (
            <div className="mt-3 flex gap-4 rounded-xl border border-white/10 bg-black/20 p-3">
              <Thumb src={firstImage(pickedProduct)} className="h-32 w-32" />
              <div className="min-w-0 space-y-1 text-sm">
                <div className="text-xs text-neutral-400">{pickedProduct.brands && pickedProduct.brands.name}</div>
                <div className="font-medium">{pickedProduct.name}</div>
                <div className="text-neutral-300">{[pickedProduct.model, pickedProduct.reference_number].filter(Boolean).join(' · ')}</div>
                {pickedProduct.sku && <div className="font-mono text-xs text-neutral-300">{pickedProduct.sku}</div>}
                <div className="pt-1 text-xs text-neutral-300">
                  ในสต็อก {picked.length} เรือน
                  {picked.length > 0 && STOCK_STATUS.map(function ([key, label]) { return ` · ${label} ${countOf(picked, key)}`; })}
                </div>
              </div>
            </div>
          )}
        </Field>

        <Field label="ที่เก็บ / สาขา"><input {...ed.bind('location')} /></Field>

        <Field label={ed.isEdit ? 'Serial Number *' : `Serial Number *${serials.length > 1 ? ` — ${serials.length} เรือน` : ''}`}>
          {ed.isEdit
            ? <input value={ed.form.serials} onChange={function (e) { ed.setField('serials', e.target.value.toUpperCase()); }} className={`${inputClass} font-mono`} />
            : <textarea rows={5} value={ed.form.serials} placeholder="บรรทัดละ 1 เรือน" onChange={function (e) { ed.setField('serials', e.target.value.toUpperCase()); }} className={`${inputClass} font-mono`} />}
          {duplicates.length > 0 && <p className="mt-2 text-xs text-red-300">ซ้ำ: {[...new Set(duplicates)].join(', ')}</p>}
        </Field>

        <Field label="สถานะ">
          <div className="grid grid-cols-3 gap-2">
            {STOCK_STATUS.map(function ([value, label]) {
              return (
                <button key={value} type="button" onClick={function () { ed.setField('status', value); }}
                  className={`cursor-pointer rounded-xl border py-2.5 text-sm transition ${
                    ed.form.status === value ? 'border-white bg-white text-black' : 'border-white/15 text-neutral-300 hover:text-white'
                  }`}>
                  {label}
                </button>
              );
            })}
          </div>
        </Field>
      </EditorModal>
    </div>
  );
}
