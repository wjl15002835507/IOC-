import React, { useMemo, useState } from 'react';
import { RotateCcw, Search } from 'lucide-react';
import './supplier-development-report.css';

type Order = { number: string; materialCode: string; material: string; unit: string; quantity: number; unitPrice: number; date: string };
type MaterialCategory = { code: string; name: string; maintainedAt: string; materialCodes: string[] };
type Supplier = { code: string; name: string; introducedAt: string; officialAt: string; categories: MaterialCategory[]; orders: Order[] };
type ReportFilters = { supplier: string; material: string; introducedFrom: string; introducedTo: string };
type ReportRow = { supplier: Supplier; materialCode: string; material: string; unit: string; firstPurchaseDate: string; purchaseOrders: Set<string>; quantity: number };

function toDateInputValue(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getRecentThreeMonths() {
  const today = new Date();
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const monthStart = new Date(end.getFullYear(), end.getMonth() - 3, 1);
  monthStart.setDate(Math.min(end.getDate(), new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0).getDate()));
  return { from: toDateInputValue(monthStart), to: toDateInputValue(end) };
}

function createInitialFilters(): ReportFilters {
  const recentRange = getRecentThreeMonths();
  return { supplier: '', material: '', introducedFrom: recentRange.from, introducedTo: recentRange.to };
}

const sampleSuppliers: Supplier[] = [
  { code: 'V208641', name: '苏州精工五金有限公司', introducedAt: '2026-09-08', officialAt: '2026-09-18', categories: [{ code: 'MC-1001', name: '五金配件', maintainedAt: '2026-10-08', materialCodes: ['101013732'] }, { code: 'MC-2003', name: '家具功能件', maintainedAt: '2026-10-12', materialCodes: ['104009061'] }, { code: 'MC-4001', name: '紧固件', maintainedAt: '2026-10-20', materialCodes: ['301000214'] }, { code: 'MC-5002', name: '家具连接件', maintainedAt: '2026-11-03', materialCodes: ['105099901'] }], orders: [
    { number: 'PO-261018-042', materialCode: '101013732', material: '3多层板单面贴水曲柳直纹木皮板2440*1220TT', unit: '只', quantity: 1200, unitPrice: 12.5, date: '2026-10-18' },
    { number: 'PO-261025-019', materialCode: '101013732', material: '3多层板单面贴水曲柳直纹木皮板2440*1220TT', unit: '只', quantity: 800, unitPrice: 11.9, date: '2026-10-25' },
    { number: 'PO-261106-033', materialCode: '101013732', material: '3多层板单面贴水曲柳直纹木皮板2440*1220TT', unit: '只', quantity: 1600, unitPrice: 12.2, date: '2026-11-06' },
    { number: 'PO-261029-011', materialCode: '104009061', material: 'H214#墨韵细木纹PVC浮雕封边带哑光1.2*28mm', unit: '副', quantity: 480, unitPrice: 34.5, date: '2026-10-29' },
    { number: 'PO-261113-007', materialCode: '104009061', material: 'H214#墨韵细木纹PVC浮雕封边带哑光1.2*28mm', unit: '副', quantity: 720, unitPrice: 33.8, date: '2026-11-13' },
    { number: 'PO-261022-061', materialCode: '301000214', material: '嵌入式灯带电源 24V', unit: '套', quantity: 2600, unitPrice: 4.2, date: '2026-10-22' },
    { number: 'PO-261115-044', materialCode: '301000214', material: '嵌入式灯带电源 24V', unit: '套', quantity: 1800, unitPrice: 4.1, date: '2026-11-15' },
    { number: 'PO-261109-028', materialCode: '105099901', material: '清丰分厂专用装饰件', unit: '套', quantity: 900, unitPrice: 6.8, date: '2026-11-09' },
  ] },
  { code: 'V208655', name: '广东新锐装饰材料有限公司', introducedAt: '2026-09-26', officialAt: '2026-10-02', categories: [{ code: 'MC-3002', name: '装饰辅材', maintainedAt: '2026-09-26', materialCodes: ['105099902', '101014131'] }], orders: [
    { number: 'PO-261011-016', materialCode: '105099902', material: '清丰分厂专用装饰件（替代款）', unit: '米', quantity: 3000, unitPrice: 1.8, date: '2026-10-11' },
    { number: 'PO-261024-052', materialCode: '105099902', material: '清丰分厂专用装饰件（替代款）', unit: '米', quantity: 4500, unitPrice: 1.75, date: '2026-10-24' },
    { number: 'PO-261108-021', materialCode: '105099902', material: '清丰分厂专用装饰件（替代款）', unit: '米', quantity: 3800, unitPrice: 1.78, date: '2026-11-08' },
    { number: 'PO-261117-031', materialCode: '101014131', material: '18mm双面星辰链结哑光三胺板', unit: '米', quantity: 1600, unitPrice: 2.4, date: '2026-11-17' },
  ] },
  { code: 'V208672', name: '青岛恒木新材料有限公司', introducedAt: '2026-10-14', officialAt: '2026-10-21', categories: [{ code: 'MC-5001', name: '板材类', maintainedAt: '2026-10-14', materialCodes: ['117000001'] }], orders: [
    { number: 'PO-261030-008', materialCode: '117000001', material: '直径1.4钢丝', unit: '张', quantity: 360, unitPrice: 168, date: '2026-10-30' },
    { number: 'PO-261112-014', materialCode: '117000001', material: '直径1.4钢丝', unit: '张', quantity: 480, unitPrice: 165, date: '2026-11-12' },
  ] },
  { code: 'V208691', name: '宁波力拓照明科技有限公司', introducedAt: '2026-10-28', officialAt: '2026-11-04', categories: [{ code: 'MC-7002', name: '灯具类', maintainedAt: '2026-10-28', materialCodes: ['205009815'] }], orders: [
    { number: 'PO-261110-027', materialCode: '205009815', material: '专项刀具MX-203眉线立铣金刚石刀', unit: '套', quantity: 240, unitPrice: 42.5, date: '2026-11-10' },
    { number: 'PO-261119-005', materialCode: '205009815', material: '专项刀具MX-203眉线立铣金刚石刀', unit: '套', quantity: 360, unitPrice: 41.8, date: '2026-11-19' },
  ] },
  { code: 'V208704', name: '佛山森屿五金制品厂', introducedAt: '2026-11-06', officialAt: '2026-11-12', categories: [{ code: 'MC-1001', name: '五金配件', maintainedAt: '2026-11-06', materialCodes: ['301002596'] }], orders: [
    { number: 'PO-261116-012', materialCode: '301002596', material: '智能灯控模块 A3 专项备料', unit: '套', quantity: 1800, unitPrice: 0.85, date: '2026-11-16' },
    { number: 'PO-261121-018', materialCode: '301002596', material: '智能灯控模块 A3 专项备料', unit: '套', quantity: 2200, unitPrice: 0.82, date: '2026-11-21' },
  ] },
];

const initialFilters = createInitialFilters();
const within = (value: string, from: string, to: string) => value >= from && value <= to;

function getRows(filters: ReportFilters): ReportRow[] {
  return sampleSuppliers.flatMap(supplier => {
    if (!supplier.name.includes(filters.supplier) && !supplier.code.includes(filters.supplier)) return [];
    if (!within(supplier.introducedAt, filters.introducedFrom, filters.introducedTo)) return [];
    const materialOrders = new Map<string, Order[]>();
    supplier.orders.filter(order => order.date >= supplier.introducedAt).forEach(order => {
      if (filters.material && !order.material.includes(filters.material) && !order.materialCode.includes(filters.material)) return;
      materialOrders.set(order.materialCode, [...(materialOrders.get(order.materialCode) || []), order]);
    });
    return Array.from(materialOrders.entries()).map(([materialCode, orders]) => ({
      supplier,
      materialCode,
      material: orders[0].material,
      unit: orders[0].unit,
      firstPurchaseDate: orders.reduce((first, order) => order.date < first ? order.date : first, orders[0].date),
      purchaseOrders: new Set(orders.map(order => order.number)),
      quantity: orders.reduce((sum, order) => sum + order.quantity, 0),
    }));
  });
}

export default function SupplierDevelopmentReport({ onBack }: { onBack?: () => void }) {
  const [view, setView] = useState<'summary' | 'detail'>('summary');
  const [filters, setFilters] = useState<ReportFilters>(initialFilters);
  const [applied, setApplied] = useState<ReportFilters>(initialFilters);
  const rows = useMemo(() => getRows(view === 'summary' ? { ...applied, material: '' } : applied), [applied, view]);
  const summaryRows = useMemo(() => {
    const grouped = new Map<string, ReportRow[]>();
    rows.forEach(row => grouped.set(row.supplier.code, [...(grouped.get(row.supplier.code) ?? []), row]));
    return Array.from(grouped.values()).map(supplierRows => {
      const firstRow = supplierRows[0];
      const firstPurchaseDate = supplierRows.reduce((first, row) => row.firstPurchaseDate < first ? row.firstPurchaseDate : first, firstRow.firstPurchaseDate);
      const purchaseOrders = new Set(supplierRows.flatMap(row => Array.from(row.purchaseOrders)));
      const units = new Set(supplierRows.map(row => row.unit));
      return {
        ...firstRow,
        unit: units.size === 1 ? firstRow.unit : '多单位',
        firstPurchaseDate,
        purchaseOrders,
        quantity: supplierRows.reduce((sum, row) => sum + row.quantity, 0),
      };
    });
  }, [rows]);
  const displayedRows = view === 'summary' ? summaryRows : rows;
  const supplierRowCounts = useMemo(() => rows.reduce((counts, row) => counts.set(row.supplier.code, (counts.get(row.supplier.code) || 0) + 1), new Map<string, number>()), [rows]);
  const update = (key: keyof ReportFilters, value: string) => setFilters(current => ({ ...current, [key]: value }));
  const runQuery = () => {
    const nextFilters = view === 'summary' ? { ...filters, material: '' } : filters;
    setFilters(nextFilters);
    setApplied(nextFilters);
  };

  return <div className="supplier-report">
    {onBack && <button className="supplier-back" type="button" onClick={onBack}>返回报表</button>}

    <nav className="supplier-view-tabs" role="tablist" aria-label="供应商列表视图"><button type="button" role="tab" aria-selected={view === 'summary'} className={view === 'summary' ? 'active' : ''} onClick={() => setView('summary')}>汇总</button><button type="button" role="tab" aria-selected={view === 'detail'} className={view === 'detail' ? 'active' : ''} onClick={() => setView('detail')}>明细</button></nav>

    <section className="supplier-filter-panel" aria-label="筛选条件">
      <div className="supplier-filter-grid">
        <label className="supplier-maintained-filter"><span>引入时间</span><div className="supplier-date-range"><input type="date" value={filters.introducedFrom} onChange={event => update('introducedFrom', event.target.value)} /><b>至</b><input type="date" value={filters.introducedTo} onChange={event => update('introducedTo', event.target.value)} /></div></label>
        <label className="supplier-keyword"><span>供应商</span><input value={filters.supplier} placeholder="名称或编码" onChange={event => update('supplier', event.target.value)} /></label>
        {view === 'detail' && <label><span>物料</span><input value={filters.material} placeholder="描述或编码" onChange={event => update('material', event.target.value)} /></label>}
        <div className="supplier-actions"><button type="button" className="supplier-query" onClick={runQuery}><Search size={15} />查询</button><button type="button" className="supplier-reset" onClick={() => { setFilters(initialFilters); setApplied(initialFilters); }}><RotateCcw size={14} />重置</button></div>
      </div>
      <div className="supplier-filter-hint"><span>引入时间默认近三个月</span><span>采购汇总从供应商引入日期起累计</span></div>
    </section>

    <section className="supplier-table-section">
      <div className="supplier-table-heading"><div /><div className="supplier-updated">数据更新时间 <b>2026-11-24 09:20</b></div></div>
      <div className="supplier-table-wrap"><table><colgroup><col className="supplier-name-column" /><col className="supplier-introduced-column" />{view === 'detail' && <><col className="supplier-material-code-column" /><col className="supplier-material-column" /></>}{view === 'detail' && <col className="supplier-unit-column" /> }<col className="supplier-date-column" /><col className="supplier-number-column" /><col className="supplier-number-column" /></colgroup><thead><tr>
        <th>供应商名称</th><th>引入时间</th>{view === 'detail' && <><th>物料编码</th><th>物料描述</th></>}{view === 'detail' && <th>单位</th>}<th>首次采购时间</th><th>采购次数</th><th>采购总数量</th>
      </tr></thead><tbody>{displayedRows.map((row, index) => {
        const firstSupplierRow = view === 'summary' || index === 0 || displayedRows[index - 1].supplier.code !== row.supplier.code;
        return <tr key={`${view}-${row.supplier.code}-${row.materialCode}`}>
          {firstSupplierRow && <><td rowSpan={view === 'summary' ? 1 : supplierRowCounts.get(row.supplier.code)}>{row.supplier.name}</td><td rowSpan={view === 'summary' ? 1 : supplierRowCounts.get(row.supplier.code)}>{row.supplier.introducedAt}</td></>}
          {view === 'detail' && <><td>{row.materialCode}</td><td title={row.material}><strong>{row.material}</strong></td></>}{view === 'detail' && <td>{row.unit}</td>}<td>{row.firstPurchaseDate}</td><td><b className="supplier-order-count">{row.purchaseOrders.size}</b></td><td><b className="supplier-quantity">{row.quantity.toLocaleString()}</b></td>
        </tr>;
      })}</tbody></table>{displayedRows.length === 0 && <div className="supplier-empty">没有符合条件的记录</div>}</div>
      <div className="supplier-data-note">当前为交互示例数据。统计供应商引入日期之后的物料采购情况，采购次数按采购订单号去重。</div>
    </section>
  </div>;
}
