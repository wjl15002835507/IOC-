/**
 * @name 新供应商引入统计（移动端）
 */
import React, { useEffect, useRef, useState } from 'react';
import { BellOff, CalendarDays, ChevronLeft, RotateCcw, Search, Signal, Wifi } from 'lucide-react';
import { useHashPage } from '../../common/useHashPage';
import './style.css';

type OrderLine = { po: string; materialCode: string; material: string; unit: string; quantity: number; unitPrice: number; date: string };
type MaterialCategory = { code: string; name: string; maintainedAt: string; materialCodes: string[] };
type Supplier = { code: string; name: string; introducedAt: string; officialAt: string; categories: MaterialCategory[]; orders: OrderLine[] };
type DatePreset = '不限' | '近7天' | '近30天' | '近60天' | '近90天' | '上一个月' | '上两个月' | '上一年' | '今年' | '自定义';
type Filters = { supplier: string; supplierPreset: DatePreset; supplierFrom: string; supplierTo: string };
type MaterialSummary = { materialCode: string; material: string; unit: string; firstPurchaseDate: string; purchaseOrders: Set<string>; quantity: number };
type ActiveFilterDropdown = 'supplier' | null;

const suppliers: Supplier[] = [
  { code: 'V208641', name: '苏州精工五金有限公司', introducedAt: '2026-09-08', officialAt: '2026-09-18', categories: [{ code: 'MC-1001', name: '五金配件', maintainedAt: '2026-10-08', materialCodes: ['101013732'] }, { code: 'MC-2003', name: '家具功能件', maintainedAt: '2026-10-12', materialCodes: ['104009061'] }, { code: 'MC-4001', name: '紧固件', maintainedAt: '2026-10-20', materialCodes: ['301000214'] }, { code: 'MC-5002', name: '家具连接件', maintainedAt: '2026-11-03', materialCodes: ['105099901'] }], orders: [
    { po: 'PO-261018-042', materialCode: '101013732', material: '3多层板单面贴水曲柳直纹木皮板2440*1220TT', unit: '只', quantity: 1200, unitPrice: 12.5, date: '2026-10-18' },
    { po: 'PO-261025-019', materialCode: '101013732', material: '3多层板单面贴水曲柳直纹木皮板2440*1220TT', unit: '只', quantity: 800, unitPrice: 11.9, date: '2026-10-25' },
    { po: 'PO-261106-033', materialCode: '101013732', material: '3多层板单面贴水曲柳直纹木皮板2440*1220TT', unit: '只', quantity: 1600, unitPrice: 12.2, date: '2026-11-06' },
    { po: 'PO-261029-011', materialCode: '104009061', material: 'H214#墨韵细木纹PVC浮雕封边带哑光1.2*28mm', unit: '副', quantity: 480, unitPrice: 34.5, date: '2026-10-29' },
    { po: 'PO-261113-007', materialCode: '104009061', material: 'H214#墨韵细木纹PVC浮雕封边带哑光1.2*28mm', unit: '副', quantity: 720, unitPrice: 33.8, date: '2026-11-13' },
    { po: 'PO-261022-061', materialCode: '301000214', material: '嵌入式灯带电源 24V', unit: '套', quantity: 2600, unitPrice: 4.2, date: '2026-10-22' },
    { po: 'PO-261115-044', materialCode: '301000214', material: '嵌入式灯带电源 24V', unit: '套', quantity: 1800, unitPrice: 4.1, date: '2026-11-15' },
    { po: 'PO-261109-028', materialCode: '105099901', material: '清丰分厂专用装饰件', unit: '套', quantity: 900, unitPrice: 6.8, date: '2026-11-09' },
  ] },
  { code: 'V208655', name: '广东新锐装饰材料有限公司', introducedAt: '2026-09-26', officialAt: '2026-10-02', categories: [{ code: 'MC-3002', name: '装饰辅材', maintainedAt: '2026-09-26', materialCodes: ['105099902', '101014131'] }], orders: [
    { po: 'PO-261011-016', materialCode: '105099902', material: '清丰分厂专用装饰件（替代款）', unit: '米', quantity: 3000, unitPrice: 1.8, date: '2026-10-11' },
    { po: 'PO-261024-052', materialCode: '105099902', material: '清丰分厂专用装饰件（替代款）', unit: '米', quantity: 4500, unitPrice: 1.75, date: '2026-10-24' },
    { po: 'PO-261108-021', materialCode: '105099902', material: '清丰分厂专用装饰件（替代款）', unit: '米', quantity: 3800, unitPrice: 1.78, date: '2026-11-08' },
    { po: 'PO-261117-031', materialCode: '101014131', material: '18mm双面星辰链结哑光三胺板', unit: '米', quantity: 1600, unitPrice: 2.4, date: '2026-11-17' },
  ] },
  { code: 'V208672', name: '青岛恒木新材料有限公司', introducedAt: '2026-10-14', officialAt: '2026-10-21', categories: [{ code: 'MC-5001', name: '板材类', maintainedAt: '2026-10-14', materialCodes: ['117000001', '101013732', '101014131'] }], orders: [
    { po: 'PO-261030-008', materialCode: '117000001', material: '直径1.4钢丝', unit: '张', quantity: 360, unitPrice: 168, date: '2026-10-30' },
    { po: 'PO-261112-014', materialCode: '117000001', material: '直径1.4钢丝', unit: '张', quantity: 480, unitPrice: 165, date: '2026-11-12' },
    { po: 'PO-261021-026', materialCode: '101013732', material: '3多层板单面贴水曲柳直纹木皮板2440*1220TT', unit: '张', quantity: 520, unitPrice: 126, date: '2026-10-21' },
    { po: 'PO-261108-016', materialCode: '101013732', material: '3多层板单面贴水曲柳直纹木皮板2440*1220TT', unit: '张', quantity: 760, unitPrice: 124, date: '2026-11-08' },
    { po: 'PO-261026-041', materialCode: '101014131', material: '18mm双面星辰链结哑光三胺板', unit: '张', quantity: 300, unitPrice: 98, date: '2026-10-26' },
    { po: 'PO-261119-022', materialCode: '101014131', material: '18mm双面星辰链结哑光三胺板', unit: '张', quantity: 460, unitPrice: 96, date: '2026-11-19' },
  ] },
  { code: 'V208691', name: '宁波力拓照明科技有限公司', introducedAt: '2026-10-28', officialAt: '2026-11-04', categories: [{ code: 'MC-7002', name: '灯具类', maintainedAt: '2026-10-28', materialCodes: ['205009815'] }], orders: [
    { po: 'PO-261110-027', materialCode: '205009815', material: '专项刀具MX-203眉线立铣金刚石刀', unit: '套', quantity: 240, unitPrice: 42.5, date: '2026-11-10' },
    { po: 'PO-261119-005', materialCode: '205009815', material: '专项刀具MX-203眉线立铣金刚石刀', unit: '套', quantity: 360, unitPrice: 41.8, date: '2026-11-19' },
  ] },
  { code: 'V208704', name: '佛山森屿五金制品厂', introducedAt: '2026-11-06', officialAt: '2026-11-12', categories: [{ code: 'MC-1001', name: '五金配件', maintainedAt: '2026-11-06', materialCodes: ['301002596'] }], orders: [
    { po: 'PO-261116-012', materialCode: '301002596', material: '智能灯控模块 A3 专项备料', unit: '套', quantity: 1800, unitPrice: 0.85, date: '2026-11-16' },
    { po: 'PO-261121-018', materialCode: '301002596', material: '智能灯控模块 A3 专项备料', unit: '套', quantity: 2200, unitPrice: 0.82, date: '2026-11-21' },
  ] },
  { code: 'V208718', name: '上海华森板业有限公司', introducedAt: '2026-09-30', officialAt: '2026-10-08', categories: [{ code: 'MC-5003', name: '板材类', maintainedAt: '2026-09-30', materialCodes: ['101013732'] }], orders: [
    { po: 'PO-261006-018', materialCode: '101013732', material: '3多层板单面贴水曲柳直纹木皮板2440*1220TT', unit: '张', quantity: 420, unitPrice: 128, date: '2026-10-06' },
    { po: 'PO-261028-036', materialCode: '101013732', material: '3多层板单面贴水曲柳直纹木皮板2440*1220TT', unit: '张', quantity: 560, unitPrice: 125, date: '2026-10-28' },
  ] },
  { code: 'V208733', name: '杭州睿木供应链有限公司', introducedAt: '2026-10-05', officialAt: '2026-10-13', categories: [{ code: 'MC-5004', name: '板材类', maintainedAt: '2026-10-05', materialCodes: ['101014131'] }], orders: [
    { po: 'PO-261014-009', materialCode: '101014131', material: '18mm双面星辰链结哑光三胺板', unit: '张', quantity: 260, unitPrice: 99, date: '2026-10-14' },
    { po: 'PO-261107-024', materialCode: '101014131', material: '18mm双面星辰链结哑光三胺板', unit: '张', quantity: 380, unitPrice: 97, date: '2026-11-07' },
  ] },
  { code: 'V208748', name: '厦门森凯材料有限公司', introducedAt: '2026-11-15', officialAt: '2026-11-21', categories: [{ code: 'MC-5005', name: '五金材料', maintainedAt: '2026-11-15', materialCodes: ['117000001'] }], orders: [
    { po: 'PO-261122-011', materialCode: '117000001', material: '直径1.4钢丝', unit: '张', quantity: 300, unitPrice: 166, date: '2026-11-22' },
    { po: 'PO-261205-017', materialCode: '117000001', material: '直径1.4钢丝', unit: '张', quantity: 420, unitPrice: 164, date: '2026-12-05' },
  ] },
];

const datePresets: DatePreset[] = ['近7天', '近30天', '近60天', '近90天', '上一个月', '上两个月', '上一年', '今年'];

function toDateInputValue(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getRangeForPreset(preset: Exclude<DatePreset, '自定义'>, today = new Date()) {
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const dayRanges: Partial<Record<DatePreset, number>> = { '近7天': 7, '近30天': 30, '近60天': 60, '近90天': 90 };
  if (dayRanges[preset]) {
    const start = new Date(end);
    start.setDate(start.getDate() - dayRanges[preset]! + 1);
    return { from: toDateInputValue(start), to: toDateInputValue(end) };
  }
  if (preset === '上一个月' || preset === '上两个月') {
    const monthOffset = preset === '上一个月' ? 1 : 2;
    const start = new Date(end.getFullYear(), end.getMonth() - monthOffset, 1);
    const finish = new Date(end.getFullYear(), end.getMonth() - (monthOffset - 1), 0);
    return { from: toDateInputValue(start), to: toDateInputValue(finish) };
  }
  if (preset === '上一年') {
    return { from: `${end.getFullYear() - 1}-01-01`, to: `${end.getFullYear() - 1}-12-31` };
  }
  if (preset === '今年') {
    return { from: `${end.getFullYear()}-01-01`, to: toDateInputValue(end) };
  }
  return { from: '', to: '' };
}

function createInitialFilters(): Filters {
  const recentRange = getRangeForPreset('近90天');
  return { supplier: '', supplierPreset: '近90天', supplierFrom: recentRange.from, supplierTo: recentRange.to };
}

const initialFilters = createInitialFilters();

function getMaterialSummaries(supplier: Supplier): MaterialSummary[] {
  const materialOrders = new Map<string, OrderLine[]>();
  supplier.orders.filter(order => order.date >= supplier.introducedAt).forEach(order => {
    materialOrders.set(order.materialCode, [...(materialOrders.get(order.materialCode) || []), order]);
  });
  return Array.from(materialOrders.entries()).map(([materialCode, orders]) => ({
    materialCode,
    material: orders[0].material,
    unit: orders[0].unit,
    firstPurchaseDate: orders.reduce((first, order) => order.date < first ? order.date : first, orders[0].date),
    purchaseOrders: new Set(orders.map(order => order.po)),
    quantity: orders.reduce((sum, order) => sum + order.quantity, 0),
  }));
}

function SupplierCard({ supplier, materials, onShowDetails }: { supplier: Supplier; materials: MaterialSummary[]; onShowDetails: () => void }) {
  const purchaseOrders = new Set(materials.flatMap(material => Array.from(material.purchaseOrders)));
  const totalQuantity = materials.reduce((sum, material) => sum + material.quantity, 0);
  const firstPurchaseDate = materials.reduce((first, material) => material.firstPurchaseDate < first ? material.firstPurchaseDate : first, materials[0]?.firstPurchaseDate ?? '—');
  return <article className="mobile-supplier-card mobile-category-card">
    <div className="mobile-supplier-head"><h2>{supplier.name}</h2><time dateTime={supplier.introducedAt}><span>引入时间</span> <b>{supplier.introducedAt}</b></time></div>
    <div className="mobile-supplier-summary">
      <div><span>首次采购时间</span><b>{firstPurchaseDate}</b></div>
      <div><span>采购次数</span><b>{purchaseOrders.size}</b></div>
      <div><span>采购总数量</span><button type="button" className="mobile-total-quantity" onClick={onShowDetails} aria-label={`${supplier.name}采购总数量及物料明细`}>{totalQuantity.toLocaleString()}</button></div>
    </div>
  </article>;
}

function MaterialPurchaseDetails({ supplier, materials, onBack }: { supplier: Supplier; materials: MaterialSummary[]; onBack: () => void }) {
  const [materialSearch, setMaterialSearch] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const search = materialSearch.trim().toLowerCase();
  const visibleMaterials = materials.filter(material => material.material.toLowerCase().includes(search));

  useEffect(() => {
    heading.current?.focus();
  }, []);

  return <section className="mobile-purchase-detail-page" aria-label={`${supplier.name}物料采购明细`}>
    <header className="mobile-purchase-detail-header">
      <button type="button" aria-label="返回供应商汇总" onClick={onBack}><ChevronLeft size={20} aria-hidden="true" />返回</button>
      <h1 ref={heading} tabIndex={-1}>物料采购明细</h1>
    </header>
    <div className="mobile-purchase-detail-body">
      <div className="mobile-purchase-detail-supplier">
        <h2>{supplier.name}</h2>
        <time dateTime={supplier.introducedAt}><span>引入时间</span> <b>{supplier.introducedAt}</b></time>
      </div>
      <section className="mobile-purchase-detail-card">
        <label className="mobile-material-search">
          <Search size={16} aria-hidden="true" />
          <input type="search" aria-label="搜索物料名称" value={materialSearch} onChange={event => setMaterialSearch(event.target.value)} placeholder="搜索物料名称" />
        </label>
        <table className="mobile-purchase-detail-table" aria-label="物料采购明细">
          <colgroup><col /><col className="mobile-detail-unit" /><col className="mobile-detail-first-date" /><col className="mobile-detail-count" /><col className="mobile-detail-quantity" /></colgroup>
          <thead><tr><th scope="col">物料名称</th><th scope="col">单位</th><th scope="col">首次采购时间</th><th scope="col">采购次数</th><th scope="col">采购数量</th></tr></thead>
          <tbody>
            {visibleMaterials.map(material => <tr key={material.materialCode}>
              <td>{material.material}</td><td>{material.unit}</td><td>{material.firstPurchaseDate}</td><td>{material.purchaseOrders.size}</td><td>{material.quantity.toLocaleString()}</td>
            </tr>)}
            {visibleMaterials.length === 0 && <tr><td className="mobile-detail-empty" colSpan={5}>{search ? '没有符合条件的物料' : '暂无物料采购记录'}</td></tr>}
          </tbody>
        </table>
      </section>
    </div>
  </section>;
}

export default function SupplierDevelopmentMobile() {
  const { page, setPage } = useHashPage('overview');
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [applied, setApplied] = useState<Filters>(initialFilters);
  const [activeDropdown, setActiveDropdown] = useState<ActiveFilterDropdown>(null);
  const openedDetail = useRef<string | null>(null);
  const detailSupplier = suppliers.find(supplier => page === `detail-${supplier.code.toLowerCase()}`);
  const visibleSuppliers = suppliers.map(supplier => ({ supplier, materials: getMaterialSummaries(supplier) })).filter(({ supplier }) =>
    (!applied.supplier || supplier.name.includes(applied.supplier) || supplier.code.includes(applied.supplier)) &&
    supplier.introducedAt >= applied.supplierFrom && supplier.introducedAt <= applied.supplierTo);
  const update = (key: keyof Filters, value: string) => setFilters(current => ({ ...current, [key]: value }));
  const setDatePreset = (value: DatePreset) => {
    setFilters(current => {
      if (value === '自定义') return { ...current, supplierPreset: value };
      if (value === '不限') return { ...current, supplierPreset: value, supplierFrom: '', supplierTo: '' };
      const range = getRangeForPreset(value);
      return { ...current, supplierPreset: value, supplierFrom: range.from, supplierTo: range.to };
    });
  };
  const applyFilters = () => { setApplied(filters); setActiveDropdown(null); };
  const openDetails = (supplier: Supplier) => {
    const detailPage = `detail-${supplier.code.toLowerCase()}`;
    openedDetail.current = detailPage;
    setPage(detailPage);
  };
  const returnToOverview = () => {
    if (openedDetail.current === page) window.history.back();
    else setPage('overview');
  };

  return <main className="mobile-report-app">
    <div className="mobile-device-status" aria-label="设备状态栏"><span>19:31 <BellOff size={13}/></span><span><Signal size={15}/><Wifi size={16}/><b>98</b></span></div>
    {detailSupplier ? <MaterialPurchaseDetails key={detailSupplier.code} supplier={detailSupplier} materials={getMaterialSummaries(detailSupplier)} onBack={returnToOverview} /> : <>
    <div className="mobile-top-accent" />
    <div className="mobile-screen-frame"><section className="mobile-screen-panel">
      <h1 className="mobile-report-title">采购总览</h1>
      <nav className="mobile-module-tabs" aria-label="采购模块"><button type="button">行情</button><button type="button">价格</button><button type="button" className="selected">新供应商</button><button type="button">采购&使用</button><button type="button">任务跟踪</button><button type="button">工作量统计</button><button type="button">跟进情况</button></nav>
      <section className="mobile-filter-section" aria-label="筛选条件">
        <div className="mobile-filter-row">
          <div className="mobile-filter-controls">
            <div className={`mobile-supplier-search ${filters.supplier.trim() ? 'selected' : ''}`}><input className="mobile-supplier-inline-search" aria-label="按供应商名称模糊搜索" value={filters.supplier} placeholder="供应商名称" onChange={event => update('supplier', event.target.value)} onKeyDown={event => { if (event.key === 'Enter') setApplied(filters); }} /><button type="button" className="mobile-supplier-search-button" aria-label="搜索供应商" onClick={() => setApplied(filters)}><Search size={14}/></button></div>
          </div>
          <div className="mobile-filter-actions"><button type="button" className="mobile-time-shortcut" aria-expanded={activeDropdown === 'supplier'} onClick={() => { setFilters(applied); setActiveDropdown(current => current === 'supplier' ? null : 'supplier'); }}>{applied.supplierPreset}</button><button type="button" className="mobile-filter-button" aria-label="筛选引入时间" onClick={() => { setFilters(applied); setActiveDropdown(current => current === 'supplier' ? null : 'supplier'); }}><svg aria-hidden="true" viewBox="0 0 20 18"><path d="M1.5 2.5h11.2L8.6 7.4v6.1l-3.1-1.7V7.4L1.5 2.5Z"/><path className="mobile-filter-indicator" d="M14 9.2h4.3M14 12.2h4.3"/></svg></button></div>
        </div>
        {activeDropdown && <div className="mobile-filter-scrim" onClick={() => setActiveDropdown(null)}>
          <section className="mobile-time-sheet" role="dialog" aria-modal="true" aria-label="时间筛选" onClick={event => event.stopPropagation()}>
            <h2>快速搜索</h2>
            <div className="mobile-time-presets">{datePresets.map(preset => <button type="button" key={preset} className={filters.supplierPreset === preset ? 'selected' : ''} onClick={() => setDatePreset(preset)}>{preset}</button>)}</div>
            <h3>日期选择</h3>
            <div className="mobile-sheet-date-row"><CalendarDays size={24} aria-hidden="true" /><strong>引入时间</strong><input aria-label="引入开始日期" type="date" value={filters.supplierFrom} disabled={filters.supplierPreset === '不限'} onChange={event => { update('supplierFrom', event.target.value); update('supplierPreset', '自定义'); }} /><b>至</b><input aria-label="引入结束日期" type="date" value={filters.supplierTo} disabled={filters.supplierPreset === '不限'} onChange={event => { update('supplierTo', event.target.value); update('supplierPreset', '自定义'); }} /><button type="button" aria-label="重置日期" onClick={() => setDatePreset('近90天')}><RotateCcw size={20} /></button></div>
            <div className="mobile-sheet-actions"><button type="button" onClick={() => setDatePreset('近90天')}>重置</button><button type="button" className="confirm" onClick={applyFilters}>确定</button></div>
          </section>
        </div>}
      </section>
      <section className="mobile-supplier-list" aria-label="供应商采购汇总">{visibleSuppliers.map(({ supplier, materials }) => <SupplierCard key={supplier.code} supplier={supplier} materials={materials} onShowDetails={() => openDetails(supplier)} />)}{visibleSuppliers.length === 0 && <div className="mobile-empty">没有符合条件的记录</div>}</section>
      <footer className="mobile-bottom-note">示例数据 · 按供应商引入日期累计采购情况</footer>
    </section></div>
    </>}
  </main>;
}
