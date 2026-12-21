/**
 * @name 新供应商开发进度跟踪（移动端）
 */
import React, { useMemo, useState } from 'react';
import { BellOff, ChevronDown, Filter, RotateCcw, Search, Signal, Wifi, X } from 'lucide-react';
import './style.css';

type OrderLine = { po: string; materialCode: string; material: string; unit: string; quantity: number; unitPrice: number; date: string };
type MaterialCategory = { code: string; name: string; maintainedAt: string; materialCodes: string[] };
type Supplier = { code: string; name: string; introducedAt: string; officialAt: string; categories: MaterialCategory[]; orders: OrderLine[] };
type DatePreset = '不限' | '近1个月' | '近3个月' | '近6个月' | '近1年' | '自定义';
type Filters = { supplier: string; category: string; categoryPreset: DatePreset; categoryFrom: string; categoryTo: string };
type ActiveFilterDropdown = 'category' | null;

const suppliers: Supplier[] = [
  { code: 'V208641', name: '苏州精工五金有限公司', introducedAt: '2026-09-08', officialAt: '2026-09-18', categories: [{ code: 'MC-1001', name: '五金配件', maintainedAt: '2026-10-08', materialCodes: ['M-100284'] }, { code: 'MC-2003', name: '家具功能件', maintainedAt: '2026-10-12', materialCodes: ['M-100517'] }, { code: 'MC-4001', name: '紧固件', maintainedAt: '2026-10-20', materialCodes: ['M-100600'] }, { code: 'MC-5002', name: '家具连接件', maintainedAt: '2026-11-03', materialCodes: ['M-100601'] }], orders: [
    { po: 'PO-261018-042', materialCode: 'M-100284', material: '缓冲铰链 110°', unit: '只', quantity: 1200, unitPrice: 12.5, date: '2026-10-18' },
    { po: 'PO-261025-019', materialCode: 'M-100284', material: '缓冲铰链 110°', unit: '只', quantity: 800, unitPrice: 11.9, date: '2026-10-25' },
    { po: 'PO-261106-033', materialCode: 'M-100284', material: '缓冲铰链 110°', unit: '只', quantity: 1600, unitPrice: 12.2, date: '2026-11-06' },
    { po: 'PO-261029-011', materialCode: 'M-100517', material: '三节静音导轨 450mm', unit: '副', quantity: 480, unitPrice: 34.5, date: '2026-10-29' },
    { po: 'PO-261113-007', materialCode: 'M-100517', material: '三节静音导轨 450mm', unit: '副', quantity: 720, unitPrice: 33.8, date: '2026-11-13' },
    { po: 'PO-261022-061', materialCode: 'M-100600', material: '高强度紧固件', unit: '套', quantity: 2600, unitPrice: 4.2, date: '2026-10-22' },
    { po: 'PO-261115-044', materialCode: 'M-100600', material: '高强度紧固件', unit: '套', quantity: 1800, unitPrice: 4.1, date: '2026-11-15' },
    { po: 'PO-261109-028', materialCode: 'M-100601', material: '家具连接件', unit: '套', quantity: 900, unitPrice: 6.8, date: '2026-11-09' },
  ] },
  { code: 'V208655', name: '广东新锐装饰材料有限公司', introducedAt: '2026-09-26', officialAt: '2026-10-02', categories: [{ code: 'MC-3002', name: '装饰辅材', maintainedAt: '2026-09-26', materialCodes: ['M-304026', 'M-304082'] }], orders: [
    { po: 'PO-261011-016', materialCode: 'M-304026', material: 'PVC封边带 22mm', unit: '米', quantity: 3000, unitPrice: 1.8, date: '2026-10-11' },
    { po: 'PO-261024-052', materialCode: 'M-304026', material: 'PVC封边带 22mm', unit: '米', quantity: 4500, unitPrice: 1.75, date: '2026-10-24' },
    { po: 'PO-261108-021', materialCode: 'M-304026', material: 'PVC封边带 22mm', unit: '米', quantity: 3800, unitPrice: 1.78, date: '2026-11-08' },
    { po: 'PO-261117-031', materialCode: 'M-304082', material: 'PVC封边带 35mm', unit: '米', quantity: 1600, unitPrice: 2.4, date: '2026-11-17' },
  ] },
  { code: 'V208672', name: '青岛恒木新材料有限公司', introducedAt: '2026-10-14', officialAt: '2026-10-21', categories: [{ code: 'MC-5001', name: '板材类', maintainedAt: '2026-10-14', materialCodes: ['M-502109'] }], orders: [
    { po: 'PO-261030-008', materialCode: 'M-502109', material: '桦木多层板 18mm', unit: '张', quantity: 360, unitPrice: 168, date: '2026-10-30' },
    { po: 'PO-261112-014', materialCode: 'M-502109', material: '桦木多层板 18mm', unit: '张', quantity: 480, unitPrice: 165, date: '2026-11-12' },
  ] },
  { code: 'V208691', name: '宁波力拓照明科技有限公司', introducedAt: '2026-10-28', officialAt: '2026-11-04', categories: [{ code: 'MC-7002', name: '灯具类', maintainedAt: '2026-10-28', materialCodes: ['M-710055'] }], orders: [
    { po: 'PO-261110-027', materialCode: 'M-710055', material: '柜内感应灯 400mm', unit: '套', quantity: 240, unitPrice: 42.5, date: '2026-11-10' },
    { po: 'PO-261119-005', materialCode: 'M-710055', material: '柜内感应灯 400mm', unit: '套', quantity: 360, unitPrice: 41.8, date: '2026-11-19' },
  ] },
  { code: 'V208704', name: '佛山森屿五金制品厂', introducedAt: '2026-11-06', officialAt: '2026-11-12', categories: [{ code: 'MC-1001', name: '五金配件', maintainedAt: '2026-11-06', materialCodes: ['M-120430'] }], orders: [
    { po: 'PO-261116-012', materialCode: 'M-120430', material: '偏心连接件', unit: '套', quantity: 1800, unitPrice: 0.85, date: '2026-11-16' },
    { po: 'PO-261121-018', materialCode: 'M-120430', material: '偏心连接件', unit: '套', quantity: 2200, unitPrice: 0.82, date: '2026-11-21' },
  ] },
];

const datePresets: DatePreset[] = ['不限', '近1个月', '近3个月', '近6个月', '近1年', '自定义'];
const presetMonths: Partial<Record<DatePreset, number>> = { '近1个月': 1, '近3个月': 3, '近6个月': 6, '近1年': 12 };

function toDateInputValue(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getRangeForPreset(preset: Exclude<DatePreset, '自定义'>, today = new Date()) {
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const startDay = end.getDate();
  const startMonth = new Date(end.getFullYear(), end.getMonth() - (presetMonths[preset] || 3), 1);
  const lastDayOfStartMonth = new Date(startMonth.getFullYear(), startMonth.getMonth() + 1, 0).getDate();
  startMonth.setDate(Math.min(startDay, lastDayOfStartMonth));
  return { from: toDateInputValue(startMonth), to: toDateInputValue(end) };
}

function createInitialFilters(): Filters {
  const recentRange = getRangeForPreset('近3个月');
  return { supplier: '', category: '', categoryPreset: '近3个月', categoryFrom: recentRange.from, categoryTo: recentRange.to };
}

const initialFilters = createInitialFilters();

function SupplierCard({ supplier, categories }: { supplier: Supplier; categories: MaterialCategory[] }) {
  return <article className="mobile-supplier-card mobile-category-card">
    <div className="mobile-supplier-head"><h2>{supplier.name}</h2><small>{supplier.code}</small></div>
    <div className="mobile-category-columns"><span>类别名称</span><span>引入时间</span><span>采购次数</span><span>总量</span></div>
    {categories.map(category => {
      const orders = supplier.orders.filter(order => category.materialCodes.includes(order.materialCode) && order.date >= category.maintainedAt);
      const count = new Set(orders.map(order => order.po)).size;
      const quantity = orders.reduce((sum, order) => sum + order.quantity, 0);
      return <div className="mobile-category-row" key={category.code}><span><b>{category.name}</b></span><time>{category.maintainedAt}</time><b>{count}</b><b>{quantity.toLocaleString()}</b></div>;
    })}
  </article>;
}

export default function SupplierDevelopmentMobile() {
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [applied, setApplied] = useState<Filters>(initialFilters);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [activeDropdown, setActiveDropdown] = useState<ActiveFilterDropdown>(null);
  const visibleSuppliers = suppliers.map(supplier => ({ supplier, categories: supplier.categories.filter(category =>
    (!applied.category || category.name.includes(applied.category) || category.code.includes(applied.category)) &&
    (!applied.categoryFrom || category.maintainedAt >= applied.categoryFrom) && (!applied.categoryTo || category.maintainedAt <= applied.categoryTo)) })).filter(({ supplier, categories }) =>
    (!applied.supplier || supplier.name.includes(applied.supplier) || supplier.code.includes(applied.supplier)) && categories.length > 0);
  const categoryFilterActive = Boolean(applied.categoryFrom && applied.categoryTo);
  const hasActiveFilter = Boolean(applied.supplier.trim() || applied.category.trim() || categoryFilterActive);
  const update = (key: keyof Filters, value: string) => setFilters(current => ({ ...current, [key]: value }));
  const setDatePreset = (value: DatePreset) => {
    setFilters(current => {
      if (value === '自定义') return { ...current, categoryPreset: value };
      if (value === '不限') return { ...current, categoryPreset: value, categoryFrom: '', categoryTo: '' };
      const range = getRangeForPreset(value);
      return { ...current, categoryPreset: value, categoryFrom: range.from, categoryTo: range.to };
    });
  };
  const closeFilters = () => { setFilters(applied); setFiltersOpen(false); setActiveDropdown(null); };
  const resetFilters = () => setFilters(createInitialFilters());
  const applyFilters = () => { setApplied(filters); setFiltersOpen(false); setActiveDropdown(null); };

  return <main className="mobile-report-app">
    <div className="mobile-device-status" aria-label="设备状态栏"><span>19:31 <BellOff size={13}/></span><span><Signal size={15}/><Wifi size={16}/><b>98</b></span></div>
    <div className="mobile-top-accent" />
    <div className="mobile-screen-frame"><section className="mobile-screen-panel">
      <h1 className="mobile-report-title">新供应商开发进度跟踪</h1>
      <section className="mobile-filter-section" aria-label="筛选条件">
        <div className="mobile-filter-row">
          <div className="mobile-filter-controls">
          <button type="button" className={`mobile-time-shortcut ${categoryFilterActive ? 'selected' : ''}`} aria-expanded={activeDropdown === 'category'} onClick={() => { setFilters(applied); setActiveDropdown(current => current === 'category' ? null : 'category'); }}>{applied.categoryPreset === '近3个月' ? '近3月' : applied.categoryPreset}<ChevronDown size={11}/></button>
          </div>
          <button type="button" className={`mobile-filter-button ${hasActiveFilter ? 'selected' : ''}`} aria-label="更多筛选条件" onClick={() => { setFilters(applied); setFiltersOpen(true); }}><Filter size={17}/></button>
        </div>
        {activeDropdown && <div className="mobile-filter-dropdown">
          <div className="mobile-dropdown-presets">{datePresets.map(preset => <button type="button" key={preset} className={filters.categoryPreset === preset ? 'selected' : ''} onClick={() => setDatePreset(preset)}>{preset}</button>)}</div>
          <div className="mobile-dialog-date-range"><input aria-label="类别维护开始日期" type="date" value={filters.categoryFrom} disabled={filters.categoryPreset === '不限'} onChange={event => { update('categoryFrom', event.target.value); update('categoryPreset', '自定义'); }} /><b>至</b><input aria-label="类别维护结束日期" type="date" value={filters.categoryTo} disabled={filters.categoryPreset === '不限'} onChange={event => { update('categoryTo', event.target.value); update('categoryPreset', '自定义'); }} /></div>
          <div className="mobile-dropdown-actions"><button type="button" onClick={() => setDatePreset('近3个月')}>重置</button><button type="button" className="confirm" onClick={applyFilters}>确认</button></div>
        </div>}
      </section>
      <section className="mobile-supplier-list" aria-label="供应商物料类别采购汇总">{visibleSuppliers.map(({ supplier, categories }) => <SupplierCard key={supplier.code} supplier={supplier} categories={categories} />)}{visibleSuppliers.length === 0 && <div className="mobile-empty">没有符合条件的记录</div>}</section>
      <footer className="mobile-bottom-note">示例数据 · 按物料类别维护日期累计采购情况</footer>
    </section></div>
    {filtersOpen && <div className="mobile-filter-scrim" onClick={closeFilters}>
      <section className="mobile-filter-dialog" role="dialog" aria-modal="true" aria-labelledby="mobile-filter-title" onClick={event => event.stopPropagation()}>
        <header className="mobile-filter-dialog-header"><h2 id="mobile-filter-title">筛选</h2><button type="button" aria-label="关闭筛选" onClick={closeFilters}><X size={23}/></button></header>
        <div className="mobile-filter-dialog-body">
          <label className="mobile-dialog-field"><span>供应商</span><input value={filters.supplier} placeholder="输入供应商名称，支持模糊搜索" onChange={event => update('supplier', event.target.value)} /></label>
          <label className="mobile-dialog-field"><span>物料类别</span><input value={filters.category} placeholder="输入物料类别，支持模糊搜索" onChange={event => update('category', event.target.value)} /></label>
          <fieldset className="mobile-date-filter"><div className="mobile-date-filter-heading"><legend>引入时间</legend><div className="mobile-dialog-presets">{datePresets.map(preset => <button type="button" key={preset} className={filters.categoryPreset === preset ? 'selected' : ''} onClick={() => setDatePreset(preset)}>{preset}</button>)}</div></div><div className="mobile-dialog-date-range"><input aria-label="引入开始日期" type="date" value={filters.categoryFrom} disabled={filters.categoryPreset === '不限'} onChange={event => { update('categoryFrom', event.target.value); update('categoryPreset', '自定义'); }} /><b>至</b><input aria-label="引入结束日期" type="date" value={filters.categoryTo} disabled={filters.categoryPreset === '不限'} onChange={event => { update('categoryTo', event.target.value); update('categoryPreset', '自定义'); }} /></div></fieldset>
        </div>
        <footer className="mobile-filter-dialog-actions"><button type="button" className="mobile-dialog-reset" onClick={resetFilters}><RotateCcw size={16}/>重置</button><button type="button" className="mobile-dialog-confirm" onClick={applyFilters}><Search size={16}/>确认</button></footer>
      </section>
    </div>}
  </main>;
}
