import React, { useMemo, useState } from 'react';
import { RotateCcw, Search } from 'lucide-react';
import './supplier-development-report.css';

type Order = { number: string; materialCode: string; material: string; unit: string; quantity: number; unitPrice: number; date: string };
type Supplier = { code: string; name: string; introducedAt: string; officialAt: string; orders: Order[] };
type ReportFilters = { supplier: string; materialCode: string; material: string; introducedFrom: string; introducedTo: string; orderFrom: string; orderTo: string };
type ReportRow = { supplier: Supplier; materialCode: string; material: string; unit: string; purchaseOrders: Set<string>; quantity: number; totalAmount: number };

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
  return { supplier: '', materialCode: '', material: '', introducedFrom: recentRange.from, introducedTo: recentRange.to, orderFrom: '', orderTo: '' };
}

const sampleSuppliers: Supplier[] = [
  { code: 'V208641', name: '苏州精工五金有限公司', introducedAt: '2026-09-08', officialAt: '2026-09-18', orders: [
    { number: 'PO-261018-042', materialCode: 'M-100284', material: '缓冲铰链 110°', unit: '只', quantity: 1200, unitPrice: 12.5, date: '2026-10-18' },
    { number: 'PO-261025-019', materialCode: 'M-100284', material: '缓冲铰链 110°', unit: '只', quantity: 800, unitPrice: 11.9, date: '2026-10-25' },
    { number: 'PO-261106-033', materialCode: 'M-100284', material: '缓冲铰链 110°', unit: '只', quantity: 1600, unitPrice: 12.2, date: '2026-11-06' },
    { number: 'PO-261029-011', materialCode: 'M-100517', material: '三节静音导轨 450mm', unit: '副', quantity: 480, unitPrice: 34.5, date: '2026-10-29' },
    { number: 'PO-261113-007', materialCode: 'M-100517', material: '三节静音导轨 450mm', unit: '副', quantity: 720, unitPrice: 33.8, date: '2026-11-13' },
  ] },
  { code: 'V208655', name: '广东新锐装饰材料有限公司', introducedAt: '2026-09-26', officialAt: '2026-10-02', orders: [
    { number: 'PO-261011-016', materialCode: 'M-304026', material: 'PVC封边带 22mm', unit: '米', quantity: 3000, unitPrice: 1.8, date: '2026-10-11' },
    { number: 'PO-261024-052', materialCode: 'M-304026', material: 'PVC封边带 22mm', unit: '米', quantity: 4500, unitPrice: 1.75, date: '2026-10-24' },
    { number: 'PO-261108-021', materialCode: 'M-304026', material: 'PVC封边带 22mm', unit: '米', quantity: 3800, unitPrice: 1.78, date: '2026-11-08' },
    { number: 'PO-261117-031', materialCode: 'M-304082', material: 'PVC封边带 35mm', unit: '米', quantity: 1600, unitPrice: 2.4, date: '2026-11-17' },
  ] },
  { code: 'V208672', name: '青岛恒木新材料有限公司', introducedAt: '2026-10-14', officialAt: '2026-10-21', orders: [
    { number: 'PO-261030-008', materialCode: 'M-502109', material: '桦木多层板 18mm', unit: '张', quantity: 360, unitPrice: 168, date: '2026-10-30' },
    { number: 'PO-261112-014', materialCode: 'M-502109', material: '桦木多层板 18mm', unit: '张', quantity: 480, unitPrice: 165, date: '2026-11-12' },
  ] },
  { code: 'V208691', name: '宁波力拓照明科技有限公司', introducedAt: '2026-10-28', officialAt: '2026-11-04', orders: [
    { number: 'PO-261110-027', materialCode: 'M-710055', material: '柜内感应灯 400mm', unit: '套', quantity: 240, unitPrice: 42.5, date: '2026-11-10' },
    { number: 'PO-261119-005', materialCode: 'M-710055', material: '柜内感应灯 400mm', unit: '套', quantity: 360, unitPrice: 41.8, date: '2026-11-19' },
  ] },
  { code: 'V208704', name: '佛山森屿五金制品厂', introducedAt: '2026-11-06', officialAt: '2026-11-12', orders: [
    { number: 'PO-261116-012', materialCode: 'M-120430', material: '偏心连接件', unit: '套', quantity: 1800, unitPrice: 0.85, date: '2026-11-16' },
    { number: 'PO-261121-018', materialCode: 'M-120430', material: '偏心连接件', unit: '套', quantity: 2200, unitPrice: 0.82, date: '2026-11-21' },
  ] },
];

const initialFilters = createInitialFilters();
const within = (value: string, from: string, to: string) => value >= from && value <= to;

function getRows(filters: ReportFilters): ReportRow[] {
  return sampleSuppliers.flatMap(supplier => {
    if (!supplier.name.includes(filters.supplier) && !supplier.code.includes(filters.supplier)) return [];
    if (!within(supplier.introducedAt, filters.introducedFrom, filters.introducedTo)) return [];
    const byMaterial = new Map<string, ReportRow>();
    supplier.orders.filter(order => order.date >= supplier.officialAt && (!filters.orderFrom || order.date >= filters.orderFrom) && (!filters.orderTo || order.date <= filters.orderTo) && (!filters.materialCode.trim() || order.materialCode === filters.materialCode.trim()) && (!filters.material.trim() || order.material.includes(filters.material.trim()))).forEach(order => {
      const key = `${order.materialCode}-${order.unit}`;
      const row = byMaterial.get(key) || { supplier, materialCode: order.materialCode, material: order.material, unit: order.unit, purchaseOrders: new Set<string>(), quantity: 0, totalAmount: 0 };
      row.purchaseOrders.add(order.number);
      row.quantity += order.quantity;
      row.totalAmount += order.quantity * order.unitPrice;
      byMaterial.set(key, row);
    });
    return [...byMaterial.values()];
  });
}

export default function SupplierDevelopmentReport({ onBack }: { onBack?: () => void }) {
  const [filters, setFilters] = useState<ReportFilters>(initialFilters);
  const [applied, setApplied] = useState<ReportFilters>(initialFilters);
  const rows = useMemo(() => getRows(applied), [applied]);
  const update = (key: keyof ReportFilters, value: string) => setFilters(current => ({ ...current, [key]: value }));

  return <div className="supplier-report">
    {onBack && <button className="supplier-back" type="button" onClick={onBack}>返回报表</button>}

    <section className="supplier-filter-panel" aria-label="筛选条件">
      <div className="supplier-filter-grid">
        <label className="supplier-keyword"><span>供应商</span><input value={filters.supplier} placeholder="名称或编码" onChange={event => update('supplier', event.target.value)} /></label>
        <label><span>物料编码</span><input value={filters.materialCode} placeholder="精确查询" onChange={event => update('materialCode', event.target.value)} /></label>
        <label><span>物料描述</span><input value={filters.material} placeholder="模糊查询" onChange={event => update('material', event.target.value)} /></label>
        <label><span>引进时间</span><div className="supplier-date-range"><input type="date" value={filters.introducedFrom} onChange={event => update('introducedFrom', event.target.value)} /><b>至</b><input type="date" value={filters.introducedTo} onChange={event => update('introducedTo', event.target.value)} /></div></label>
        <label><span>下单时间</span><div className="supplier-date-range"><input type="date" value={filters.orderFrom} onChange={event => update('orderFrom', event.target.value)} /><b>至</b><input type="date" value={filters.orderTo} onChange={event => update('orderTo', event.target.value)} /></div></label>
        <div className="supplier-actions"><button type="button" className="supplier-query" onClick={() => setApplied(filters)}><Search size={15} />查询</button><button type="button" className="supplier-reset" onClick={() => { setFilters(initialFilters); setApplied(initialFilters); }}><RotateCcw size={14} />重置</button></div>
      </div>
      <div className="supplier-filter-hint"><span>引进时间默认近三个月</span><span>仅统计正式下单，且下单日期不早于正式供应商日期</span></div>
    </section>

    <section className="supplier-table-section">
      <div className="supplier-table-heading"><div /><div className="supplier-updated">数据更新时间 <b>2026-11-24 09:20</b></div></div>
      <div className="supplier-table-wrap"><table><colgroup><col className="supplier-name-column" /><col className="supplier-code-column" /><col className="supplier-date-column" /><col className="supplier-code-column" /><col className="supplier-material-column" /><col className="supplier-unit-column" /><col className="supplier-number-column" /><col className="supplier-number-column" /><col className="supplier-number-column" /><col className="supplier-date-column" /><col className="supplier-date-column" /><col className="supplier-date-column" /><col className="supplier-date-column" /></colgroup><thead><tr>
        <th>供应商名称</th><th>供应商编码</th><th>引进日期</th><th>物料编码</th><th>物料描述</th><th>单位</th><th>采购次数</th><th>平均单价</th><th>下单数量</th><th>业务需求日期</th><th>采购开发日期</th><th>核价完成日期</th><th>正式供应商日期</th>
      </tr></thead><tbody>{rows.map(row => <tr key={`${row.supplier.code}-${row.materialCode}`}>
        <td title={row.supplier.name}>{row.supplier.name}</td><td>{row.supplier.code}</td>
        <td>{row.supplier.introducedAt}<small className="supplier-demo-label">示例日期</small></td>
        <td>{row.materialCode}</td><td title={row.material}>{row.material}</td>
        <td>{row.unit}</td><td><b className="supplier-order-count">{row.purchaseOrders.size}</b></td><td><b className="supplier-unit-price">{(row.totalAmount / row.quantity).toFixed(2)}</b></td><td><b className="supplier-quantity">{row.quantity.toLocaleString()}</b></td>
        <td><span className="supplier-date-pending">待补充</span></td><td><span className="supplier-date-pending">待补充</span></td><td><span className="supplier-date-pending">待补充</span></td><td><b className="supplier-official-date">{row.supplier.officialAt}</b><small className="supplier-demo-label">示例日期</small></td>
      </tr>)}</tbody></table>{rows.length === 0 && <div className="supplier-empty">没有符合条件的记录</div>}</div>
      <div className="supplier-data-note">当前为交互示例数据。供应商引进日期为模拟值，正式日期节点及“正式下单”状态范围待业务确认。</div>
    </section>
  </div>;
}
