/**
 * @name 新供应商开发进度跟踪（移动端）
 */
import React, { useMemo, useState } from 'react';
import { BellOff, CalendarDays, RotateCcw, Search, Signal, Wifi } from 'lucide-react';
import './style.css';

type OrderLine = { po: string; materialCode: string; material: string; unit: string; quantity: number; unitPrice: number; date: string };
type MaterialCategory = { code: string; name: string; maintainedAt: string; materialCodes: string[] };
type Supplier = { code: string; name: string; introducedAt: string; officialAt: string; categories: MaterialCategory[]; orders: OrderLine[] };
type DatePreset = '不限' | '近7天' | '近30天' | '近60天' | '近90天' | '上一个月' | '上两个月' | '上一年' | '今年' | '自定义';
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
  return { supplier: '', category: '', categoryPreset: '近90天', categoryFrom: recentRange.from, categoryTo: recentRange.to };
}

const initialFilters = createInitialFilters();

function SupplierCard({ supplier, categories }: { supplier: Supplier; categories: MaterialCategory[] }) {
  return <article className="mobile-supplier-card mobile-category-card">
    <div className="mobile-supplier-head"><h2>{supplier.name}</h2><small>{supplier.code}</small></div>
    <div className="mobile-category-columns"><span>采购类别</span><span>引入时间</span><span>采购次数</span><span>采购总数量</span></div>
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
  const [activeDropdown, setActiveDropdown] = useState<ActiveFilterDropdown>(null);
  const visibleSuppliers = suppliers.map(supplier => ({ supplier, categories: supplier.categories.filter(category =>
    (!applied.category || category.name.includes(applied.category) || category.code.includes(applied.category)) &&
    (!applied.categoryFrom || category.maintainedAt >= applied.categoryFrom) && (!applied.categoryTo || category.maintainedAt <= applied.categoryTo)) })).filter(({ supplier, categories }) =>
    (!applied.supplier || supplier.name.includes(applied.supplier) || supplier.code.includes(applied.supplier)) && categories.length > 0);
  const update = (key: keyof Filters, value: string) => setFilters(current => ({ ...current, [key]: value }));
  const setDatePreset = (value: DatePreset) => {
    setFilters(current => {
      if (value === '自定义') return { ...current, categoryPreset: value };
      if (value === '不限') return { ...current, categoryPreset: value, categoryFrom: '', categoryTo: '' };
      const range = getRangeForPreset(value);
      return { ...current, categoryPreset: value, categoryFrom: range.from, categoryTo: range.to };
    });
  };
  const applyFilters = () => { setApplied(filters); setActiveDropdown(null); };

  return <main className="mobile-report-app">
    <div className="mobile-device-status" aria-label="设备状态栏"><span>19:31 <BellOff size={13}/></span><span><Signal size={15}/><Wifi size={16}/><b>98</b></span></div>
    <div className="mobile-top-accent" />
    <div className="mobile-screen-frame"><section className="mobile-screen-panel">
      <h1 className="mobile-report-title">采购总览</h1>
      <nav className="mobile-module-tabs" aria-label="采购模块"><button type="button">行情</button><button type="button">价格</button><button type="button" className="selected">新供应商</button><button type="button">采购&使用</button><button type="button">任务跟踪</button><button type="button">工作量统计</button><button type="button">跟进情况</button></nav>
      <section className="mobile-filter-section" aria-label="筛选条件">
        <div className="mobile-filter-row">
          <div className="mobile-filter-controls">
            <div className={`mobile-supplier-search ${filters.supplier.trim() ? 'selected' : ''}`}><input className="mobile-supplier-inline-search" aria-label="按供应商名称模糊搜索" value={filters.supplier} placeholder="供应商名称" onChange={event => update('supplier', event.target.value)} onKeyDown={event => { if (event.key === 'Enter') setApplied(filters); }} /><button type="button" className="mobile-supplier-search-button" aria-label="搜索供应商" onClick={() => setApplied(filters)}><Search size={14}/></button></div>
            <div className={`mobile-supplier-search mobile-category-search ${filters.category.trim() ? 'selected' : ''}`}><input className="mobile-supplier-inline-search" aria-label="按物料类别模糊搜索" value={filters.category} placeholder="物料类别" onChange={event => update('category', event.target.value)} onKeyDown={event => { if (event.key === 'Enter') setApplied(filters); }} /><button type="button" className="mobile-supplier-search-button" aria-label="搜索物料类别" onClick={() => setApplied(filters)}><Search size={14}/></button></div>
          </div>
          <div className="mobile-filter-actions"><button type="button" className="mobile-time-shortcut" aria-expanded={activeDropdown === 'category'} onClick={() => { setFilters(applied); setActiveDropdown(current => current === 'category' ? null : 'category'); }}>{applied.categoryPreset}</button><button type="button" className="mobile-filter-button" aria-label="筛选时间" onClick={() => { setFilters(applied); setActiveDropdown(current => current === 'category' ? null : 'category'); }}><svg aria-hidden="true" viewBox="0 0 20 18"><path d="M1.5 2.5h11.2L8.6 7.4v6.1l-3.1-1.7V7.4L1.5 2.5Z"/><path className="mobile-filter-indicator" d="M14 9.2h4.3M14 12.2h4.3"/></svg></button></div>
        </div>
        {activeDropdown && <div className="mobile-filter-scrim" onClick={() => setActiveDropdown(null)}>
          <section className="mobile-time-sheet" role="dialog" aria-modal="true" aria-label="时间筛选" onClick={event => event.stopPropagation()}>
            <h2>快速搜索</h2>
            <div className="mobile-time-presets">{datePresets.map(preset => <button type="button" key={preset} className={filters.categoryPreset === preset ? 'selected' : ''} onClick={() => setDatePreset(preset)}>{preset}</button>)}</div>
            <h3>日期选择</h3>
            <div className="mobile-sheet-date-row"><CalendarDays size={24} aria-hidden="true" /><strong>统计时间</strong><input aria-label="类别引入开始日期" type="date" value={filters.categoryFrom} disabled={filters.categoryPreset === '不限'} onChange={event => { update('categoryFrom', event.target.value); update('categoryPreset', '自定义'); }} /><b>至</b><input aria-label="类别引入结束日期" type="date" value={filters.categoryTo} disabled={filters.categoryPreset === '不限'} onChange={event => { update('categoryTo', event.target.value); update('categoryPreset', '自定义'); }} /><button type="button" aria-label="重置日期" onClick={() => setDatePreset('近90天')}><RotateCcw size={20} /></button></div>
            <div className="mobile-sheet-actions"><button type="button" onClick={() => setDatePreset('近90天')}>重置</button><button type="button" className="confirm" onClick={applyFilters}>确定</button></div>
          </section>
        </div>}
      </section>
      <section className="mobile-supplier-list" aria-label="供应商物料类别采购汇总">{visibleSuppliers.map(({ supplier, categories }) => <SupplierCard key={supplier.code} supplier={supplier} categories={categories} />)}{visibleSuppliers.length === 0 && <div className="mobile-empty">没有符合条件的记录</div>}</section>
      <footer className="mobile-bottom-note">示例数据 · 按物料类别维护日期累计采购情况</footer>
    </section></div>
  </main>;
}
