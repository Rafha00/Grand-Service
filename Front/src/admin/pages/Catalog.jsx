import { useSearchParams } from 'react-router-dom';
import { UnderlineTabs } from '../ui';
import Products from './Products';
import Lookup from './Lookup';

const TABS = { products: 'สินค้า', brands: 'แบรนด์', categories: 'หมวดหมู่' };

// หัวหน้า (ชื่อ + ค้นหา + ปุ่มเพิ่ม) อยู่ในแต่ละหน้าย่อย ส่วนแท็บ สินค้า/แบรนด์/หมวดหมู่ ส่งลงไปแสดงใต้หัว
export default function Catalog() {
  const [params, setParams] = useSearchParams();
  const tab = TABS[params.get('tab')] ? params.get('tab') : 'products';
  const tabs = <UnderlineTabs tabs={TABS} value={tab} onChange={function (key) { setParams(key === 'products' ? {} : { tab: key }); }} />;
  return tab === 'products' ? <Products tabs={tabs} /> : <Lookup key={tab} kind={tab} tabs={tabs} />;
}
