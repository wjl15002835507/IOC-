import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Download, FileSpreadsheet, History, Pencil, RotateCcw, Search, Upload, X } from 'lucide-react';
import { getEnabledConfigValues, getEnabledResponsibilityValues, readSolutionImportRestrictions, type StaticMaterialType } from './static-material-config-data';
import { createXlsxTemplate, readXlsxRows } from './xlsx-template';
import StaticMaterialTrackingReport from './StaticMaterialTrackingReport';
import FormulaHelp from './FormulaHelp';
import { calculateRequiredConsumption, REMAINING_TOTAL_REQUIRED_FORMULA, VERIFIED_TOTAL_REQUIRED_FORMULA } from './static-material-consumption';

export type StaticReportId = 'strategic' | 'special' | 'strategic-special-base' | 'new-static' | 'electromechanical' | 'static-consumption' | 'low-consumption-tracking' | 'static-internal-control' | 'warning';

type Column = { key: string; label: string; width?: number; formula?: string; isNew?: boolean; isChanged?: boolean };
type Filter = { key: string; label: string; type?: 'select' | 'date' | 'month'; options?: string[]; placeholder?: string };
type ChangeRecord = { solution: string; opinion: string; updatedBy: string; updatedAt: string };
type Row = Record<string, string | number | ChangeRecord[] | undefined> & { changeHistory?: ChangeRecord[] };
const INITIAL_SOLUTION_FIELDS: (keyof Row)[] = ['solution','opinion','solutionDepartment','executionDepartment','solutionReportDate','expectedDate','retainedQuantity','retainedDate','expectedSampleDate'];
const lowConsumptionStorageKey = 'ioc-low-consumption-handling';
const lowConsumptionKeyPrefix = 'low-consumption:';
type HandlingState = {
  updates: Record<string, Partial<Row>>;
  history: Record<string, ChangeRecord[]>;
  snapshots: Record<string, Partial<Row>>;
};
const readLowConsumptionHandling = (): Partial<HandlingState> => {
  try {
    return JSON.parse(window.localStorage.getItem(lowConsumptionStorageKey) ?? '{}') ?? {};
  } catch {
    return {};
  }
};
const savedLowConsumptionHandling = readLowConsumptionHandling();
let sharedRowUpdates = savedLowConsumptionHandling.updates ?? {};
let sharedHistoryOverrides = savedLowConsumptionHandling.history ?? {};
let sharedInitialSolutionSnapshots = savedLowConsumptionHandling.snapshots ?? {};
const saveLowConsumptionHandling = ({ updates, history, snapshots }: HandlingState) => {
  const lowConsumptionEntries = <T,>(records: Record<string, T>) =>
    Object.fromEntries(Object.entries(records).filter(([key]) => key.startsWith(lowConsumptionKeyPrefix)));
  window.localStorage.setItem(lowConsumptionStorageKey, JSON.stringify({
    updates: lowConsumptionEntries(updates),
    history: lowConsumptionEntries(history),
    snapshots: lowConsumptionEntries(snapshots),
  }));
};
type ReportConfig = { title: string; total: number; columns: Column[]; filters: Filter[]; rows: Row[] };
type NewStaticTab = 'static' | 'electromechanical' | 'low-consumption';
type NewStaticTabConfig = Omit<ReportConfig, 'title'> & { label: string; templateFields: string[] };
type ImportMode = 'solution' | 'responsible-unit';

const ELECTROMECHANICAL_VERIFIED_FORMULA = '定性：核定后总应消耗量 = 形成时可用库存 + 形成供应商未交量 - 核定计划需求量\n定量：核定后总应消耗量 = 形成时可用库存 + 形成供应商未交量 - 核定计划需求量 - 安全库存量';
const ELECTROMECHANICAL_REMAINING_FORMULA = '定性：剩余总应消耗量 = 当前可用库存 + 当前供应商未交量 - 当前计划需求量\n定量：剩余总应消耗量 = 当前可用库存 + 当前供应商未交量 - 当前计划需求量 - 安全库存量';

const parseCsvLine = (line: string) => {
  const values: string[] = [];
  let value = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"' && line[index + 1] === '"' && quoted) { value += '"'; index += 1; }
    else if (character === '"') quoted = !quoted;
    else if (character === ',' && !quoted) { values.push(value.trim()); value = ''; }
    else value += character;
  }
  values.push(value.trim());
  return values;
};

type ResponsibilitySelectProps = { value: string; options: string[]; onChange: (value: string) => void; allowAll?: boolean };

function ResponsibilitySearchSelect({ value, options, onChange, allowAll = true }: ResponsibilitySelectProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const safeValue = value ?? '';
  const [query, setQuery] = useState(safeValue);
  React.useEffect(() => { if (!open) setQuery(safeValue); }, [open, safeValue]);
  React.useEffect(() => {
    const handleDocumentMouseDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handleDocumentMouseDown);
    return () => document.removeEventListener('mousedown', handleDocumentMouseDown);
  }, []);
  const keyword = (query ?? '').trim().toLowerCase();
  const filteredOptions = (options ?? []).filter(option => option.toLowerCase().includes(keyword));
  const selectOption = (nextValue: string) => { onChange(nextValue); setQuery(nextValue); setOpen(false); };
  return <div ref={containerRef} className="responsibility-search-select">
    <div className={`responsibility-search-input ${open ? 'is-open' : ''}`}>
      <input aria-label="责任单位模糊搜索" value={open ? query : safeValue} placeholder="请输入责任单位" onFocus={() => { setOpen(true); setQuery(''); }} onChange={event => { setOpen(true); setQuery(event.target.value); }} />
      <ChevronDown size={14} aria-hidden="true" />
    </div>
    {open && <div className="responsibility-search-options" role="listbox">
      {allowAll && <button type="button" className={!value ? 'selected' : ''} onMouseDown={event => event.preventDefault()} onClick={() => selectOption('')}>全部</button>}
      {filteredOptions.map(option => <button type="button" key={option} className={value === option ? 'selected' : ''} onMouseDown={event => event.preventDefault()} onClick={() => selectOption(option)}>{option}</button>)}
      {!filteredOptions.length && <span className="responsibility-search-empty">暂无匹配责任单位</span>}
    </div>}
  </div>;
}

const baseRows: Row[] = [
  { material:'101013732', materialGroup:'RA011316', materialGroupName:'原材料/板材/木皮板/多层/3木皮板', materialDescription:'3多层板单面贴水曲柳直纹木皮板2440*1220TT', productionType:'定量', development:'板木', category:'板材', factorySet:'6199', factoryName:'板木公司供应工厂', warehouseSet:'D001', warehouseName:'工业园板材三胺板呆滞库', unit:'ZHA', unitName:'张', reportedStock:28, availableStock:18, plannedDemand:6, supplierUnreceived:0, totalRequired:22, currentStock:18, received:'是', receivedQuantity:4, lastYearInbound:42, lastYearOutbound:24, responsibleUnit:'板木采购部', solutionDepartment:'板木产品部', staticReason:'采购大于需求', solution:'生产留用', opinion:'调贴皮车间砂光后转作在用木皮板', retainedQuantity:12, retainedDate:'2026-08-31', totalOutbound:4, outboundRatio:'18.18%', retention:'81.82%', staticDate:'2026-08-01', staticMonths:0, expectedDate:'2026-10-31', expectedSampleDate:'', changeHistory:[{solution:'材料替换',opinion:'评估同类板件替换使用',updatedBy:'李伟',updatedAt:'2026-08-07 16:42'},{solution:'生产留用',opinion:'调贴皮车间砂光后转作在用木皮板',updatedBy:'王俊励',updatedAt:'2026-08-11 09:30'}] },
  { material:'104009061', materialGroup:'RF050100', materialGroupName:'定制衣柜原材料/封边带', materialDescription:'H214#墨韵细木纹PVC浮雕封边带哑光1.2*28mm', productionType:'定性', development:'板木', category:'封边带', factorySet:'6199', factoryName:'板木公司供应工厂', warehouseSet:'D004', warehouseName:'定制呆滞库', unit:'M', unitName:'米', reportedStock:680, availableStock:570, plannedDemand:90, supplierUnreceived:20, totalRequired:610, currentStock:570, received:'否', receivedQuantity:0, lastYearInbound:1260, lastYearOutbound:690, responsibleUnit:'板木采购部', staticReason:'物料替换', solution:'材料替换', opinion:'替换相近颜色衣柜隔板封边带，优先用于隐藏部位', retainedQuantity:'', retainedDate:'', totalOutbound:40, outboundRatio:'6.56%', retention:'93.44%', staticDate:'2026-08-01', staticMonths:0, expectedDate:'2027-03-31', expectedSampleDate:'', changeHistory:[{solution:'方案待定',opinion:'',updatedBy:'赵敏',updatedAt:'2026-08-05 09:26'}] },
  { material:'104009061', materialGroup:'RF050100', materialGroupName:'定制衣柜原材料/封边带', materialDescription:'H214#墨韵细木纹PVC浮雕封边带哑光1.2*28mm', productionType:'定性', development:'定制', category:'封边带', factorySet:'8599', factoryName:'定制公司供应工厂', warehouseSet:'RC8Z', warehouseName:'定制呆滞库', unit:'M', unitName:'米', reportedStock:663, availableStock:558, plannedDemand:90, supplierUnreceived:40, totalRequired:613, currentStock:558, received:'否', receivedQuantity:0, lastYearInbound:1180, lastYearOutbound:622, responsibleUnit:'定制采购部', staticReason:'物料替换', solution:'材料替换', opinion:'替换相近颜色衣柜隔板封边带，优先用于隐藏部位', retainedQuantity:'', retainedDate:'', totalOutbound:55, outboundRatio:'8.97%', retention:'91.03%', staticDate:'2026-08-01', staticMonths:0, expectedDate:'2027-03-31', expectedSampleDate:'', changeHistory:[{solution:'方案待定',opinion:'',updatedBy:'赵敏',updatedAt:'2026-08-05 09:26'}] },
  { material:'301000214', materialGroup:'RM010101', materialGroupName:'机电材料/照明/灯带电源', materialDescription:'嵌入式灯带电源 24V', productionType:'定量', development:'配套', category:'电器', factorySet:'8599', factoryName:'定制公司供应工厂', warehouseSet:'D021', warehouseName:'成都一厂机电呆滞库', unit:'EA', unitName:'个', reportedStock:60, availableStock:54, plannedDemand:0, supplierUnreceived:0, totalRequired:60, currentStock:54, received:'是', receivedQuantity:6, lastYearInbound:96, lastYearOutbound:42, responsibleUnit:'机电部', staticReason:'业务调整', solution:'生产留用', opinion:'在新品样柜中优先配置消耗', retainedQuantity:54, retainedDate:'2026-12-31', totalOutbound:6, outboundRatio:'10.00%', retention:'90.00%', staticDate:'2026-08-01', staticMonths:0, expectedDate:'2026-12-31', expectedSampleDate:'' },
  { material:'105099901', materialGroup:'RF070801', materialGroupName:'辅料/装饰件', materialDescription:'清丰分厂专用装饰件', productionType:'定性', category:'五金', factorySet:'8999', factoryName:'清丰分公司供应工厂', warehouseSet:'QF01', warehouseName:'清丰呆滞库', unit:'EA', unitName:'个', reportedStock:36, availableStock:36, plannedDemand:0, supplierUnreceived:0, totalRequired:36, currentStock:36, received:'否', receivedQuantity:0, lastYearInbound:36, lastYearOutbound:0, responsibleUnit:'采购一部', solutionDepartment:'定制', staticReason:'采购大于需求', solution:'材料替换', opinion:'库房流程申请板材替换', retainedQuantity:'', retainedDate:'', totalOutbound:0, outboundRatio:'0.00%', retention:'0.00%', staticDate:'2026-10-01', staticMonths:2, expectedDate:'2027-03-23', expectedSampleDate:'' },
  { material:'105099902', materialGroup:'RF070801', materialGroupName:'辅料/装饰件', materialDescription:'清丰分厂专用装饰件（替代款）', productionType:'定性', category:'五金', factorySet:'8999', factoryName:'清丰分公司供应工厂', warehouseSet:'QF01', warehouseName:'清丰呆滞库', unit:'EA', unitName:'个', reportedStock:24, availableStock:24, plannedDemand:0, supplierUnreceived:0, totalRequired:24, currentStock:24, received:'否', receivedQuantity:0, lastYearInbound:24, lastYearOutbound:0, responsibleUnit:'采购一部', solutionDepartment:'定制', staticReason:'采购大于需求', solution:'生产留用', opinion:'分公司库房流程申请生产留用', retainedQuantity:24, retainedDate:'2026-12-23', totalOutbound:0, outboundRatio:'0.00%', retention:'0.00%', staticDate:'2026-10-01', staticMonths:2, expectedDate:'2026-12-23', expectedSampleDate:'' },
];

const makePaginatedDemoRows = (rows: Row[], total: number): Row[] => Array.from({ length: total }, (_, index) => {
  const row = rows[index % rows.length];
  if (index < rows.length) return row;
  const suffix = String(index + 1).padStart(3, '0');
  return {
    ...row,
    material: `${row.material}-${suffix}`,
    materialDescription: `${row.materialDescription}（示例${suffix}）`,
    availableStock: Number(row.availableStock ?? 0) + index,
    currentStock: Number(row.currentStock ?? 0) + index,
  };
});

const DEVELOPMENT_OPTIONS = ['板木', '软体', '定制'];
const branchCodes = (value: unknown) => String(value ?? '').split('/').map(code => code.trim()).filter(Boolean);
const calculatedDevelopmentType = (row: Row, rows: Row[] = baseRows): string => {
  const codes = branchCodes(row.factorySet);
  const description = String(row.materialDescription ?? '');
  if (codes.includes('8599')) return '定制';
  if (codes.includes('6199')) return '板木';
  if (codes.includes('6299')) return '软体';
  if (codes.includes('8699')) return description.includes('定制') ? '定制' : '板木';
  if (codes.some(code => code === '8899' || code === '8999')) {
    const sameMaterial = rows.find(candidate => candidate.material === row.material && branchCodes(candidate.factorySet).some(code => ['6199', '6299', '8599', '8699'].includes(code)));
    return sameMaterial ? calculatedDevelopmentType(sameMaterial, rows) : '';
  }
  return '';
};
const recordKey = (row: Row) => `${String(row.factorySet ?? '').trim()}|${String(row.material ?? '').trim()}`;
const newStaticImportKey = (row: Row) => `${String(row.material ?? '').trim()}|${String(row.factorySet ?? '').trim()}|${String(row.staticDate ?? '').trim()}`;
const handlingKey = (row: Row, isLowConsumption: boolean) =>
  isLowConsumption ? lowConsumptionKeyPrefix + newStaticImportKey(row) : recordKey(row);
const solutionSnapshotKey = (row: Row, isLowConsumption: boolean) =>
  isLowConsumption ? handlingKey(row, true) : newStaticImportKey(row);
const responsibilityImportFields = (tab: NewStaticTab) => tab === 'electromechanical'
  ? ['工厂编码','工厂描述','物料编码','物料描述','责任单位','静态提出日期']
  : tab === 'low-consumption'
    ? ['工厂编码','工厂描述','物料编码','物料描述','静态责任单位','形成静态时间']
    : ['工厂编码','工厂描述','物料编码','物料描述','开发类型','静态责任单位','形成静态时间'];
const responsibilityUnitField = (tab: NewStaticTab) => tab === 'electromechanical' ? '责任单位' : '静态责任单位';
const importStaticDateField = (tab: NewStaticTab) => tab === 'electromechanical' ? '静态提出日期' : '形成静态时间';
const importFieldKey: Record<string, string> = { '工厂编码':'factorySet', '工厂描述':'factoryName', '物料编码':'material', '物料描述':'materialDescription', '开发类型':'development', '责任单位':'responsibleUnit', '静态提出日期':'staticDate', '处理方案类型':'solution', '处理意见':'opinion', '方案制定部门':'solutionDepartment', '留用数量':'retainedQuantity', '留用时间':'retainedDate', '预计消耗完成时间':'expectedDate', '预计打样完成时间':'expectedSampleDate', '静态原因':'staticReason', '静态责任单位':'responsibleUnit', '形成静态时间':'staticDate', '方案提报日期':'solutionReportDate', '方案执行部门':'executionDepartment', '最小起订量':'minimumOrderQuantity', '安全库存':'safetyStock', '形成时可用库存':'availableStock', '形成供应商未交量':'supplierUnreceived', '核定供应商未交量':'supplierUnreceivedApproved', '形成计划需求量':'plannedDemand', '核定计划需求量':'plannedDemandApproved', '核定后总应消耗量':'totalRequiredApproved' };

type BaselineSnapshot = { included: boolean; value?: string };
// Each uninterrupted strategic/special membership period freezes the first SAP baseline value.
const frozenBaselineConsumption = (snapshots: BaselineSnapshot[]) => {
  let inActivePeriod = false;
  let frozenValue = '';
  for (const snapshot of snapshots) {
    if (!snapshot.included) {
      inActivePeriod = false;
      frozenValue = '';
    } else if (!inActivePeriod) {
      inActivePeriod = true;
      frozenValue = snapshot.value ?? '';
    }
  }
  return frozenValue;
};

const strategicRows: Row[] = [
  { category:'五金', materialCode:'117000001', materialDescription:'直径1.4钢丝', baselineAverageConsumption:frozenBaselineConsumption([{included:true,value:'4,820.16'},{included:true,value:'4,991.20'}]), preparationDays:'30天', currentStock:'174,993.03', averageConsumption:'4,929.38', supplyDays:'35.5', overstockQuantity:'27,111.59' },
  { category:'板材', materialCode:'101014131', materialDescription:'18mm双面星辰链结哑光三胺板', baselineAverageConsumption:frozenBaselineConsumption([{included:true,value:'18.60'},{included:false},{included:true,value:'20.40'},{included:true,value:'21.10'}]), preparationDays:'45天', currentStock:'824.00', averageConsumption:'18.60', supplyDays:'44.3', overstockQuantity:'173.00' },
  { category:'封边带', materialCode:'104009061', materialDescription:'H214#墨韵细木纹PVC浮雕封边带', baselineAverageConsumption:frozenBaselineConsumption([{included:true,value:'16.25'}]), preparationDays:'60天', currentStock:'1,128.00', averageConsumption:'14.70', supplyDays:'76.7', overstockQuantity:'245.00' },
];
const specialRows: Row[] = strategicRows.map((row, index) => ({ ...row, category:['刀具','电器','五金'][index], materialCode: ['205009815','301002596','198008694'][index], materialDescription: ['专项刀具MX-203眉线立铣金刚石刀','智能灯控模块 A3 专项备料','M079-128珍珠铬锌合金拉手'][index], preparationDays: ['20天','35天','50天'][index] }));
const strategicDataUpdatedAt = { strategic:'2026-08-19 08:00:00', special:'2026-08-19 08:00:00' };

const strategicColumns: Column[] = [
  {key:'category',label:'材料类别'}, {key:'materialCode',label:'物料编码'}, {key:'materialDescription',label:'物料描述',width:280},
  {key:'baselineAverageConsumption',label:'备料时3月月均消耗量',width:160}, {key:'preparationDays',label:'备料天数'},
  {key:'currentStock',label:'当前库存'}, {key:'averageConsumption',label:'近3月月均消耗量',width:150}, {key:'supplyDays',label:'可供应天数',formula:'可供应天数 = 当前库存 ÷ (备料时近3月月均消耗量 ÷ 30)'},
  {key:'overstockQuantity',label:'超量备料',formula:'超量备料 = 当前库存 − (备料时近3月月均消耗量 ÷ 30) × 备料天数'},
];

const strategicSpecialBaseColumns: Column[] = [
  { key: 'materialCode', label: '物料编码', width: 116 },
  { key: 'materialDescription', label: '物料描述', width: 300 },
  { key: 'materialType', label: '物料类型', width: 120 },
  { key: 'preparationPeriod', label: '备料周期', width: 104 },
  { key: 'referenceUnit', label: '引用单位', width: 116 },
  { key: 'createdAt', label: '创建日期', width: 116 },
  { key: 'createdBy', label: '创建人', width: 120 },
  { key: 'status', label: '状态', width: 94 },
  { key: 'changeType', label: '对比上次版本', width: 112 },
  { key: 'versionNo', label: '版本号', width: 142 },
];

const strategicSpecialVersionRows: Record<string, Row[]> = {
  'V20260812-001': [
    { materialCode:'117000001', materialDescription:'直径 1.4 钢丝', materialType:'战略', preparationPeriod:'30', referenceUnit:'天', createdAt:'2026-08-12', createdBy:'物料主数据组', status:'有效' },
    { materialCode:'101014131', materialDescription:'18mm 双面星辰链结哑光三胺板', materialType:'战略', preparationPeriod:'45', referenceUnit:'天', createdAt:'2026-08-12', createdBy:'板木采购部', status:'有效' },
    { materialCode:'205009815', materialDescription:'MX-203 眉线立铣金刚石刀', materialType:'专项', preparationPeriod:'20', referenceUnit:'天', createdAt:'2026-08-12', createdBy:'工艺技术部', status:'有效' },
  ],
  'V20260813-002': [
    { materialCode:'117000001', materialDescription:'直径 1.4 钢丝', materialType:'战略', preparationPeriod:'30', referenceUnit:'天', createdAt:'2026-08-12', createdBy:'物料主数据组', status:'有效' },
    { materialCode:'104009061', materialDescription:'H214# 墨韵细木纹 PVC 浮雕封边带', materialType:'专项', preparationPeriod:'60', referenceUnit:'天', createdAt:'2026-08-13', createdBy:'定制采购部', status:'有效' },
    { materialCode:'205009815', materialDescription:'MX-203 眉线立铣金刚石刀', materialType:'专项', preparationPeriod:'20', referenceUnit:'天', createdAt:'2026-08-12', createdBy:'工艺技术部', status:'有效' },
  ],
  'V20260813-003': [
    { materialCode:'117000001', materialDescription:'直径 1.4 钢丝', materialType:'战略', preparationPeriod:'30', referenceUnit:'天', createdAt:'2026-08-12', createdBy:'物料主数据组', status:'有效' },
    { materialCode:'104009061', materialDescription:'H214# 墨韵细木纹 PVC 浮雕封边带', materialType:'专项', preparationPeriod:'60', referenceUnit:'天', createdAt:'2026-08-13', createdBy:'定制采购部', status:'有效' },
    { materialCode:'301002596', materialDescription:'智能灯控模块 A3 专项备料', materialType:'专项', preparationPeriod:'35', referenceUnit:'天', createdAt:'2026-08-13', createdBy:'机电采购部', status:'有效' },
  ],
};

const DEFAULT_SOLUTION = '方案待定';
const hasAssignedSolution = (value: Row[string]) => {
  const solution = String(value ?? '').trim();
  return Boolean(solution && solution !== DEFAULT_SOLUTION);
};
const commonSolutions = [DEFAULT_SOLUTION,'生产留用','售后留用','材料替换','采购处理','报废/变卖','开发新品','开发特款'];
const configOptions = (materialType: StaticMaterialType, configType: 'solution' | 'reason', includePending = false) => {
  const values = getEnabledConfigValues(materialType, configType);
  return includePending ? [DEFAULT_SOLUTION, ...values] : values;
};
const responsibilityOptions = () => getEnabledResponsibilityValues();
const selfMadeUnreceivedColumn: Column = { key:'selfMadeUnreceived', label:'自制未交', width:112, isNew:true };
const newStaticStaticColumns: Column[] = [
  {key:'material',label:'物料编码'},{key:'materialDescription',label:'物料描述',width:300},{key:'development',label:'开发类型'},{key:'unit',label:'单位'},
  {key:'productionType',label:'产生类型'},
  {key:'customOrderMaterial',label:'定制订单制物料',width:142},
  {key:'category',label:'材料类别'},
  {key:'materialGroup',label:'物料组'},{key:'materialGroupName',label:'物料组描述',width:220},{key:'factorySet',label:'工厂编码'},
  {key:'factoryName',label:'工厂描述',width:180},{key:'minimumOrderQuantity',label:'最小起订量'},{key:'safetyStock',label:'安全库存'},
  {key:'staticDate',label:'形成静态时间',width:112},
  {key:'availableStock',label:'形成时可用库存',formula:'提出时可用库存=冻结库存(不可做账库存)+非限制库存(可做账库存)-中转库存(转运库存)，新增为静态物料时计算，静态展示'},
  {key:'supplierUnreceived',label:'形成供应商未交量',width:120},
  selfMadeUnreceivedColumn,
  {key:'plannedDemand',label:'形成计划需求量'},{key:'plannedDemandApproved',label:'核定计划需求量'},
  {key:'totalRequiredApproved',label:'核定后总应消耗量',formula:VERIFIED_TOTAL_REQUIRED_FORMULA,isChanged:true},
  {key:'threeMonthAverageConsumption',label:'近3个月月均消耗量',width:158,formula:'按工厂查询前三个月出库总量后除以 3。'},
  {key:'lastYearInbound',label:'近一年入库量',formula:'按工厂汇总配置的有效移动类型入库数量及采购订单对应的 101 入库数量。'},{key:'lastYearOutbound',label:'近一年出库量',formula:'按工厂汇总配置的有效移动类型出库数量及采购订单对应的 101 入库冲销数量。'},
  {key:'afterSalesOutbound',label:'其中售后出库量',width:142},
  {key:'responsibleUnit',label:'静态责任单位',width:140},{key:'staticReason',label:'静态原因',width:130},
  {key:'solution',label:'处理方案类型',width:130},{key:'opinion',label:'处理意见',width:280},{key:'solutionDepartment',label:'方案制定部门',width:130},{key:'expectedDate',label:'预计消耗完成时间',width:140},
  {key:'retainedQuantity',label:'留用数量'},{key:'retainedDate',label:'留用时间',width:112},{key:'expectedSampleDate',label:'预计打样完成时间',width:140},
];
const newStaticElectromechanicalColumns: Column[] = [
  {key:'material',label:'物料编码'},{key:'materialDescription',label:'物料描述',width:300},{key:'productionType',label:'产生类型'},
  {key:'materialGroup',label:'物料组'},
  {key:'materialGroupName',label:'物料组描述',width:220},{key:'factorySet',label:'工厂编码'},{key:'factoryName',label:'工厂描述',width:180},
  {key:'unit',label:'单位'},{key:'totalRequired',label:'核定后总应消耗量',formula:ELECTROMECHANICAL_VERIFIED_FORMULA},{key:'staticDate',label:'静态提出日期',width:112},
  {key:'lastYearInbound',label:'近一年入库量',formula:'按工厂汇总配置的有效移动类型入库数量及采购订单对应的 101 入库数量。'},{key:'lastYearOutbound',label:'近一年出库量',formula:'按工厂汇总配置的有效移动类型出库数量及采购订单对应的 101 入库冲销数量。'},{key:'responsibleUnit',label:'责任单位',width:130},
  {key:'staticReason',label:'静态原因',width:130},{key:'solution',label:'处理方案类型',width:130},{key:'opinion',label:'处理意见',width:280},{key:'solutionDepartment',label:'方案制定部门',width:130},
  {key:'retainedQuantity',label:'留用数量'},{key:'retainedDate',label:'留用时间',width:112},
];
const newStaticLowConsumptionColumns: Column[] = [
  {key:'material',label:'物料编码'},
  {key:'materialDescription',label:'物料描述',width:300},
  {key:'unitName',label:'单位'},
  {key:'productionType',label:'产生类型'},
  {key:'category',label:'材料类别'},
  {key:'materialGroup',label:'物料组'},
  {key:'materialGroupName',label:'物料组描述',width:220},
  {key:'factorySet',label:'工厂编码'},
  {key:'factoryName',label:'工厂描述',width:180},
  {key:'minimumOrderQuantity',label:'最小起订量'},
  {key:'safetyStock',label:'安全库存'},
  {key:'staticDate',label:'形成静态时间',width:112},
  {key:'availableStock',label:'形成时可用库存'},
  {key:'supplierUnreceived',label:'形成供应商未交量'},
  {key:'plannedDemand',label:'形成计划需求量'},
  {key:'plannedDemandApproved',label:'核定计划需求量'},
  {key:'totalRequiredApproved',label:'核定后总应消耗量',formula:VERIFIED_TOTAL_REQUIRED_FORMULA,isChanged:true},
  {key:'lastYearInbound',label:'近一年入库量'},
  {key:'lastYearOutbound',label:'近一年出库量'},
  {key:'responsibleUnit',label:'静态责任单位',width:140},
  {key:'staticReason',label:'静态原因',width:130},
  {key:'solutionDepartment',label:'方案制定部门',width:130},
  {key:'executionDepartment',label:'方案执行部门',width:130},
  {key:'solution',label:'处理方案类型',width:130},
  {key:'opinion',label:'处理意见',width:280},
  {key:'solutionReportDate',label:'方案提报日期',width:112},
  {key:'retainedDate',label:'留用时间',width:112},
  {key:'expectedDate',label:'预计消耗完成时间',width:140},
];
const newStaticBaseFilters: Filter[] = [{key:'staticDate',label:'静态提出日期',type:'month'},{key:'factoryName',label:'工厂描述',options:['板木公司供应工厂','定制公司供应工厂','清丰分公司供应工厂']},{key:'material',label:'物料编码',placeholder:'请输入物料编码'}];
const maintenanceFilters = (materialType: StaticMaterialType): Filter[] => [{key:'solution',label:'处理方案类型',options:configOptions(materialType, 'solution', true)},{key:'opinion',label:'处理意见',placeholder:'请输入处理意见'},{key:'responsibleUnit',label:'责任单位',options:responsibilityOptions()},{key:'staticReason',label:'静态原因',options:configOptions(materialType, 'reason')}];
const sapFieldDemoValues: Record<string, { customOrderMaterial: string; threeMonthAverageConsumption: number; afterSalesOutbound: number; selfMadeUnreceived: number; safetyStock: number }> = {
  '6199|101013732': { customOrderMaterial:'否', threeMonthAverageConsumption:6, afterSalesOutbound:2, selfMadeUnreceived:0, safetyStock:12 },
  '6199|104009061': { customOrderMaterial:'否', threeMonthAverageConsumption:58, afterSalesOutbound:16, selfMadeUnreceived:12, safetyStock:100 },
  '8599|104009061': { customOrderMaterial:'是', threeMonthAverageConsumption:52, afterSalesOutbound:12, selfMadeUnreceived:7, safetyStock:30 },
  '8999|105099901': { customOrderMaterial:'否', threeMonthAverageConsumption:0, afterSalesOutbound:0, selfMadeUnreceived:8, safetyStock:12 },
  '8999|105099902': { customOrderMaterial:'否', threeMonthAverageConsumption:0, afterSalesOutbound:0, selfMadeUnreceived:0, safetyStock:10 },
};
const sapFieldsForRow = (row: Row) => {
  const demoValues = sapFieldDemoValues[recordKey(row)];
  return {
    customOrderMaterial: row.customOrderMaterial ?? demoValues?.customOrderMaterial ?? '',
    threeMonthAverageConsumption: row.threeMonthAverageConsumption ?? demoValues?.threeMonthAverageConsumption ?? 0,
    afterSalesOutbound: row.afterSalesOutbound ?? demoValues?.afterSalesOutbound ?? 0,
    selfMadeUnreceived: row.selfMadeUnreceived ?? demoValues?.selfMadeUnreceived,
    safetyStock: row.safetyStock ?? demoValues?.safetyStock,
  };
};
const staticMaterialRows = makePaginatedDemoRows(baseRows.filter(row => row.category !== '电器').map((row, index) => ({
  ...row,
  ...sapFieldsForRow(row),
  minimumOrderQuantity: [10, 50, 20, 5, 10][index] ?? 10,
  availableStock: row.availableStock ?? row.currentStock,
  plannedDemandApproved: row.plannedDemand ?? 0,
  totalRequiredApproved: row.totalRequired ?? 0,
})), 137);
const newStaticTabs: Record<NewStaticTab, NewStaticTabConfig> = {
  static: { label:'静态材料', total:137, filters:[{...newStaticBaseFilters[0],label:'形成静态时间'},newStaticBaseFilters[1],{key:'development',label:'开发类型',options:DEVELOPMENT_OPTIONS},{key:'category',label:'材料类别',options:['板材','封边带','五金','电器']},newStaticBaseFilters[2],...maintenanceFilters('static')], columns:newStaticStaticColumns, rows:staticMaterialRows, templateFields:['工厂编码','工厂描述','物料编码','物料描述','开发类型','静态责任单位','形成静态时间','处理方案类型','处理意见','方案制定部门','预计消耗完成时间','留用数量','留用时间','预计打样完成时间','静态原因'] },
  electromechanical: { label:'机电材料', total:28, filters:[...newStaticBaseFilters,...maintenanceFilters('electromechanical')], columns:newStaticElectromechanicalColumns, rows:makePaginatedDemoRows(baseRows.filter(row=>row.category === '电器'), 28), templateFields:['工厂编码','工厂描述','物料编码','物料描述','责任单位','静态提出日期','处理方案类型','处理意见','方案制定部门','留用数量','留用时间','静态原因'] },
  'low-consumption': { label:'低耗材料', total:32, filters:[{...newStaticBaseFilters[0],label:'形成静态时间'},newStaticBaseFilters[1],newStaticBaseFilters[2],...maintenanceFilters('static')], columns:newStaticLowConsumptionColumns, rows:baseRows.filter(row => row.category !== '电器').map((row, index) => ({
    ...row,
    ...sapFieldsForRow(row),
    unitName: row.unitName ?? row.unit,
    minimumOrderQuantity: [10, 50, 20, 5, 10, 8][index] ?? 10,
    availableStock: row.availableStock ?? row.currentStock,
    plannedDemandApproved: row.plannedDemand ?? 0,
    totalRequiredApproved: row.totalRequired ?? 0,
    solutionReportDate: row.staticDate,
    executionDepartment: row.solutionDepartment,
  })), templateFields:['工厂编码','工厂描述','物料编码','物料描述','静态责任单位','形成静态时间','处理方案类型','处理意见','方案制定部门','方案执行部门','方案提报日期','留用时间','预计消耗完成时间','静态原因'] },
};
const LOW_CONSUMPTION_REMAINING_FORMULA = REMAINING_TOTAL_REQUIRED_FORMULA.replace(/剩余总应消耗量/g, '剩余应消耗总量');
const lowConsumptionSolutionImportFields = [
  '物料编码', '工厂编码', '形成静态时间',
  '方案执行部门', '处理方案类型', '处理意见', '方案提报日期', '预计消耗完成时间', '留用时间',
];
const electromechanicalSolutionImportFields = [
  '物料编码', '工厂编码', '静态提出日期', '处理方案类型', '处理意见', '留用数量', '留用时间',
];

const lowConsumptionTrackingColumns: Column[] = [
  ...newStaticLowConsumptionColumns.slice(0, 12),
  {key:'totalRequiredApproved',label:'核定后总应消耗量',width:145,formula:VERIFIED_TOTAL_REQUIRED_FORMULA,isChanged:true},
  {key:'plannedDemand',label:'形成计划需求量',width:130},
  {key:'plannedDemandApproved',label:'核定计划需求量',width:130},
  {key:'availableStock',label:'现可用库存',width:115},
  {key:'currentSupplierUnreceived',label:'当前供应商未交量',width:145},
  {key:'currentPlannedDemand',label:'当前计划需求量',width:130},
  {key:'remainingRequired',label:'剩余应消耗总量',width:135,formula:LOW_CONSUMPTION_REMAINING_FORMULA,isChanged:true},
  {key:'inventoryFactoryCode',label:'工厂编码',width:95},
  {key:'currentStock',label:'各工厂现可用库存',width:145},
  {key:'warehouseSet',label:'库位',width:90},
  ...newStaticLowConsumptionColumns.slice(17, 26),
  {key:'expectedDate',label:'预计消耗完成时间',width:145},
  {key:'retainedDate',label:'留用时间',width:112},
  {key:'staticMonths',label:'静态月数',width:95},
  {key:'receivedQuantity',label:'入库数量',width:95},
  {key:'totalOutbound',label:'总出库量',width:95},
  {key:'retention',label:'留存率',width:85},
];
const lowConsumptionTrackingRows = newStaticTabs['low-consumption'].rows.map(row => {
  const currentStock = Number(row.currentStock ?? 0);
  const currentSupplierUnreceived = Number(row.supplierUnreceived ?? 0);
  const currentPlannedDemand = Number(row.plannedDemand ?? 0);
  return {
    ...row,
    availableStockAtFormation: row.availableStock,
    availableStock: currentStock,
    inventoryFactoryCode: row.factorySet,
    currentSupplierUnreceived,
    currentPlannedDemand,
  };
});
const electromechanicalConsumptionColumns: Column[] = [
  {key:'material',label:'物料编码'},{key:'materialDescription',label:'物料描述',width:300},{key:'productionType',label:'产生类型'},{key:'factoryName',label:'工厂描述',width:180},
  {key:'development',label:'对应开发'},{key:'category',label:'材料类别'},{key:'unitName',label:'单位名称'},
  {key:'reportedStock',label:'核定后总应消耗量',width:140,formula:ELECTROMECHANICAL_VERIFIED_FORMULA},{key:'availableStock',label:'现可用库存',width:120,formula:'冻结库存(不可做账库存)+非限制库存(可做账库存)-中转库存(转运库存)'},{key:'totalRequired',label:'剩余总应消耗量',formula:ELECTROMECHANICAL_REMAINING_FORMULA},
  {key:'staticDate',label:'静态提出日期',width:112},{key:'received',label:'是否入库'},
  {key:'receivedQuantity',label:'入库数量'},{key:'responsibleUnit',label:'责任单位',width:130},{key:'staticReason',label:'静态原因',width:130},
  {key:'solution',label:'处理方案类型',width:130},{key:'opinion',label:'处理意见',width:280},{key:'retainedQuantity',label:'留用数量'},
  {key:'retainedDate',label:'留用时间',width:112},{key:'totalOutbound',label:'总出库量'},{key:'outboundRatio',label:'总出库比例',formula:'总出库比例 = 总出库量 ÷ 核定后总应消耗量 × 100%'},
];
const currentSelfMadeUnreceivedColumn: Column = { ...selfMadeUnreceivedColumn, label:'当前自制未交量', width:140 };
const staticConsumptionColumns: Column[] = [
  {key:'rowNumber',label:'序号',width:52},
  {key:'material',label:'物料编码',width:112},{key:'materialDescription',label:'物料描述',width:300},{key:'productionType',label:'产生类型',width:88},
  {key:'minimumOrderQuantity',label:'最小起订量',width:100},{key:'safetyStock',label:'安全库存',width:92},
  {key:'category',label:'材料类别',width:88},{key:'unit',label:'单位',width:64},{key:'staticDate',label:'形成静态时间',width:112},
  {key:'totalRequiredApproved',label:'核定后总应消耗量',width:150,formula:VERIFIED_TOTAL_REQUIRED_FORMULA,isChanged:true},
  {key:'plannedDemand',label:'形成计划需求量',width:120},{key:'plannedDemandApproved',label:'核定计划需求量',width:120},
  {key:'availableStock',label:'现可用库存',width:120,formula:'冻结库存(不可做账库存)+非限制库存(可做账库存)-中转库存(转运库存)'},
  {key:'supplierUnreceived',label:'当前供应商未交量',width:120,formula:'采购订单类型（CG01/CG03/CG07/CG08/CG09）的采购订单数量 − 已收货数量。'},
  currentSelfMadeUnreceivedColumn,
  {key:'currentPlannedDemand',label:'当前计划需求量',width:120,formula:'当前计划需求量 = 含备料 + 未排产 + 在制需求。'},
  {key:'totalRequired',label:'剩余总应消耗量',width:140,formula:REMAINING_TOTAL_REQUIRED_FORMULA.replace(/自制未交/g, currentSelfMadeUnreceivedColumn.label),isChanged:true},
  {key:'factorySet',label:'工厂编码',width:80},{key:'currentStock',label:'各工厂现可用库存',width:150},
  {key:'warehouseSet',label:'库位',width:90},
  {key:'responsibleUnit',label:'静态责任单位',width:140},{key:'staticReason',label:'静态原因',width:140},
  {key:'solutionDepartment',label:'方案制定部门',width:100},{key:'executionDepartment',label:'方案执行部门',width:100},
  {key:'solution',label:'处理方案类型',width:110},{key:'opinion',label:'处理意见',width:180},
  {key:'retainedQuantity',label:'售后留用数量',width:120},{key:'retainedDate',label:'留用时间',width:112},
  {key:'expectedSampleDate',label:'预计打样完成时间',width:140},{key:'expectedDate',label:'预计消耗完成时间',width:140},
  {key:'staticMonths',label:'静态月数',width:100,formula:'静态月数 = 按形成静态时间计算已完成的完整自然月'},
  {key:'receivedQuantity',label:'入库数量',width:80},{key:'totalOutbound',label:'总出库量',width:80},
  {key:'retention',label:'留存率',width:84,formula:'留存率=剩余应消耗量/核定后的总应消耗量*100%'},
];
const staticInternalControlColumns: Column[] = [
  {key:'material',label:'物料编码',width:112},
  {key:'materialDescription',label:'物料描述',width:280},
  {key:'unit',label:'单位',width:70},
  {key:'staticDate',label:'形成静态时间',width:130},
  {key:'executionDepartment',label:'方案执行部门',width:130},
  {key:'factoryName',label:'工厂',width:180},
  {key:'factorySet',label:'工厂编码',width:100},
  {key:'opinion',label:'处理意见',width:300},
  {key:'solution',label:'处理方案类型',width:130},
  {key:'currentPlannedDemand',label:'当前计划需求量',width:120},
  {key:'totalRequired',label:'剩余总应消耗量',width:130,formula:REMAINING_TOTAL_REQUIRED_FORMULA,isChanged:true},
  {key:'availableStock',label:'当前库存可用量',width:130},
  {key:'expectedDate',label:'预计消耗完成时间',width:140},
];
const staticConsumptionRows: Row[] = baseRows.filter(row => row.category !== '电器').flatMap(row => {
  const sapFields = sapFieldsForRow(row);
  const departments = { solutionDepartment:row.solutionDepartment || row.development || '定制', executionDepartment:'材料管理部' };
  const index = baseRows.filter(candidate => candidate.category !== '电器').indexOf(row);
  const trackingFields = {
    minimumOrderQuantity:[10,50,20,10,8][index] ?? 10,
    totalRequiredApproved:row.totalRequired ?? 0,
    plannedDemandApproved:row.plannedDemand ?? 0,
    currentPlannedDemand:row.plannedDemand ?? 0,
  };
  if (row.material !== '105099901') return [{ ...row, ...sapFields, ...trackingFields, ...departments }];
  // One material has two handling plans; its inventory metrics are shared by both lines.
  return [
    { ...row, ...sapFields, ...trackingFields, ...departments, executionDepartment:'内控部', solution:'材料替换', opinion:'库房走流程申请板材替换', retainedQuantity:'', retainedDate:'', expectedDate:'2027-03-23' },
    { ...row, ...sapFields, ...trackingFields, ...departments, factorySet:'6199', factoryName:'板木公司供应工厂', selfMadeUnreceived:0, safetyStock:12, responsibleUnit:'板木采购部', solutionDepartment:'板木产品部', executionDepartment:'内控部', solution:'材料替换', opinion:'板木分厂走流程申请材料替换', retainedQuantity:'', retainedDate:'', expectedDate:'2027-03-23' },
    { ...row, ...sapFields, ...trackingFields, ...departments, executionDepartment:'材料管理部', solution:'生产留用', opinion:'分公司库房走流程申请生产留用', retainedQuantity:24, retainedDate:'2026-12-23', expectedDate:'2026-12-23' },
  ];
});
const staticInternalControlRows = (() => {
  const groups = new Map<string, Row[]>();
  staticConsumptionRows
    .filter(row => String(row.executionDepartment ?? '').includes('内控部'))
    .forEach(row => {
      const key = JSON.stringify([row.material ?? '', row.materialDescription ?? '', row.unit ?? '', row.staticDate ?? '', row.executionDepartment ?? '']);
      groups.set(key, [...(groups.get(key) ?? []), row]);
    });
  return [...groups.values()].flat();
})();
const trackingDetailColumns = new Set(['rowNumber', 'factorySet', 'currentStock', 'warehouseSet', 'responsibleUnit', 'staticReason', 'solutionDepartment', 'executionDepartment', 'solution', 'opinion', 'retainedQuantity', 'retainedDate', 'expectedSampleDate', 'expectedDate']);
const trackingQuantityColumns = new Set(['totalRequiredApproved', 'plannedDemand', 'plannedDemandApproved', 'availableStock', 'supplierUnreceived', selfMadeUnreceivedColumn.key, 'currentPlannedDemand', 'totalRequired', 'receivedQuantity', 'totalOutbound']);
const trackingPrimaryFilters = new Set(['staticDate', 'factoryName', 'solutionDepartment', 'category', 'material']);
const warningColumns: Column[] = [
  {key:'factoryName',label:'工厂',width:180},{key:'category',label:'材料类别'},{key:'warehouseName',label:'库存地点',width:220},
  {key:'material',label:'物料编码'},{key:'materialDescription',label:'物料名称',width:280},{key:'development',label:'对应开发'},
  {key:'totalRequired',label:'核定后总应消耗量',formula:VERIFIED_TOTAL_REQUIRED_FORMULA,isChanged:true},{key:'currentStock',label:'现可用库存',formula:'冻结库存(不可做账库存)+非限制库存(可做账库存)-中转库存(转运库存)'},{key:'unitName',label:'单位'},
  {key:'staticReason',label:'静态原因',width:130},{key:'solution',label:'处理方案类型',width:130},{key:'solutionDepartment',label:'方案制定部门',width:130},{key:'retainedQuantity',label:'留用数量'},
  {key:'retainedDate',label:'留用时间',width:112},{key:'opinion',label:'处理意见',width:280},{key:'totalOutbound',label:'总出库量'},
  {key:'outboundRatio',label:'出库比例',formula:'出库比例 = 总出库量 ÷ 核定后总应消耗量 × 100%'},{key:'retention',label:'留存率',formula:'留存率=剩余应消耗量/核定后的总应消耗量*100%'},{key:'warningLevel',label:'警报级别'},
  {key:'staticDate',label:'呆滞提出时间',width:120},{key:'staticMonths',label:'静态月数',formula:'静态月数 = 按静态提出日期计算已完成的完整自然月'},
];
const reports: Record<StaticReportId, ReportConfig> = {
  strategic: { title:'战略备料表', total:86, columns:strategicColumns, filters:[{key:'category',label:'材料类别',options:['五金','板材','封边带']},{key:'materialCode',label:'物料编码',placeholder:'请输入物料编码'},{key:'materialDescription',label:'物料描述',placeholder:'请输入物料描述'},{key:'preparationDays',label:'备料天数',options:['20天','30天','45天','60天']},{key:'supplyDays',label:'可供应天数',options:['30天以内','30-60天','60天以上']}], rows:strategicRows },
  special: { title:'专项备料表', total:42, columns:strategicColumns, filters:[{key:'category',label:'材料类别',options:['刀具','电器','五金']},{key:'materialCode',label:'物料编码',placeholder:'请输入物料编码'},{key:'materialDescription',label:'物料描述',placeholder:'请输入物料描述'},{key:'preparationDays',label:'备料天数',options:['20天','30天','45天','60天']},{key:'supplyDays',label:'可供应天数',options:['30天以内','30-60天','60天以上']}], rows:specialRows },
  'strategic-special-base': { title:'战略和专项材料备料基础数据', total:12846, columns:strategicSpecialBaseColumns, filters:[{key:'version',label:'数据版本',options:['V20260813-003','V20260813-002','V20260812-001']},{key:'materialCode',label:'物料编码',placeholder:'请输入物料编码'},{key:'materialDescription',label:'物料描述',placeholder:'请输入物料描述'},{key:'materialType',label:'物料类型',options:['战略','专项']},{key:'status',label:'状态',options:['有效','失效']},{key:'changeType',label:'对比上次版本',options:['保持','新增','移除']}], rows:strategicSpecialVersionRows['V20260813-003'] },
  'new-static': { title:'新增静态物料表', ...newStaticTabs.static },
   electromechanical: { title:'机电材料跟踪消耗报表', total:84, filters:[{key:'staticDate',label:'静态提出日期',type:'month'},{key:'factoryName',label:'工厂描述',options:['定制公司供应工厂','板木公司供应工厂','清丰分公司供应工厂']},{key:'material',label:'物料编码',placeholder:'请输入物料编码'},{key:'development',label:'对应开发',options:['定制','板木','软体','配套']},{key:'category',label:'材料类别',options:['板材','封边带','五金','电器']},{key:'responsibleUnit',label:'责任单位',options:responsibilityOptions()},{key:'solution',label:'处理方案类型',options:configOptions('electromechanical', 'solution', true)}], columns:electromechanicalConsumptionColumns, rows:baseRows.filter(row=>row.category === '电器') },
   'static-consumption': { title:'静态材料跟踪消耗报表', total:126, filters:[{key:'staticDate',label:'形成静态时间',type:'month'},{key:'factoryName',label:'工厂',options:['定制公司供应工厂','板木公司供应工厂','清丰分公司供应工厂']},{key:'solutionDepartment',label:'方案制定部门',options:['定制','板木','软体','板木产品部']},{key:'category',label:'材料类别',options:['板材','封边带','五金']},{key:'material',label:'物料',placeholder:'物料编码/描述'},{key:'development',label:'开发类型',options:DEVELOPMENT_OPTIONS},{key:'responsibleUnit',label:'静态责任单位',options:responsibilityOptions()},{key:'solution',label:'处理方案类型',placeholder:'请输入处理方案类型'},{key:'executionDepartment',label:'执行部门',placeholder:'请输入执行部门'}], columns:staticConsumptionColumns, rows:staticConsumptionRows },
   'low-consumption-tracking': {
     title:'低耗材料消耗跟踪报表',
     total:lowConsumptionTrackingRows.length,
     filters:[
       {...newStaticBaseFilters[0],label:'形成静态时间'},
       newStaticBaseFilters[1],
       {key:'material',label:'物料',placeholder:'请输入物料编码或物料描述'},
       {key:'solution',label:'处理方案类型',placeholder:'请输入处理方案类型'},
     ],
     columns:lowConsumptionTrackingColumns,
     rows:lowConsumptionTrackingRows,
   },
   'static-internal-control': { title:'静态材料-内控', total:staticInternalControlRows.length, filters:[{key:'material',label:'物料',placeholder:'请输入物料编码或物料描述'},{key:'staticDate',label:'形成静态时间',type:'month'},{key:'solution',label:'处理方案类型',placeholder:'请输入处理方案类型'}], columns:staticInternalControlColumns, rows:staticInternalControlRows },
   warning: { title:'静态物料警报表', total:2117, filters:[{key:'factoryName',label:'工厂',options:['定制公司供应工厂','板木公司供应工厂','清丰分公司供应工厂']},{key:'development',label:'对应开发',options:['定制','板木','软体','配套']},{key:'category',label:'材料类别',options:['五金','板材','封边带','电器']},{key:'material',label:'物料编码',placeholder:'请输入物料编码'},{key:'responsibleUnit',label:'责任单位',options:responsibilityOptions()},{key:'solution',label:'处理方案类型',options:commonSolutions},{key:'staticMonths',label:'静态月数区间',options:['0-6个月','7-12个月','13-24个月','24个月以上']},{key:'retention',label:'留存率区间',options:['0-10%','10-30%','30-60%','60-90%','90-100%']},{key:'warningLevel',label:'警报级别',options:['高危','警报','预警','正常']}], columns:warningColumns, rows:baseRows.map((row,index)=>({...row,...sapFieldsForRow(row),staticMonths:[78,77,9,8,6][index],retention:['8.74%','93.68%','90.00%','90.00%','100.00%'][index],warningLevel:['高危','高危','预警','预警','正常'][index]})) },
};

const currentMonth = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};
const emptyFilters = (config: Pick<ReportConfig, 'filters'>) => Object.fromEntries(config.filters.map(filter => [filter.key, filter.type === 'month' ? currentMonth() : '']));
const defaultFilters = (config: Pick<ReportConfig, 'filters'>, reportId: StaticReportId) => {
  const filters = emptyFilters(config);
  if (reportId === 'new-static' || reportId === 'static-internal-control' || reportId === 'static-consumption' || reportId === 'low-consumption-tracking') filters.staticDate = '';
  return filters;
};

export const staticReportMenu = (Object.entries(reports) as [StaticReportId, ReportConfig][]).map(([id, config]) => ({ id, title: config.title }));

function StandardStaticMaterialReports({ reportId }: { reportId: StaticReportId }) {
  const config = reports[reportId];
  const [newStaticTab, setNewStaticTab] = useState<NewStaticTab>('static');
  const activeConfig = reportId === 'new-static' ? newStaticTabs[newStaticTab] : config;
  const [draft, setDraft] = useState<Record<string,string>>(() => defaultFilters(activeConfig, reportId));
  const [applied, setApplied] = useState<Record<string,string>>(() => defaultFilters(activeConfig, reportId));
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const isTrackingReport = reportId === 'static-consumption';
  const isLowConsumptionTracking = reportId === 'low-consumption-tracking';
  const isElectromechanicalTracking = reportId === 'electromechanical';
  const isLowConsumption = isLowConsumptionTracking || (reportId === 'new-static' && newStaticTab === 'low-consumption');
  const usesBlankSolutionTemplate = isTrackingReport || isLowConsumptionTracking || isElectromechanicalTracking;
  const importTab: NewStaticTab = isLowConsumption ? 'low-consumption' : isElectromechanicalTracking ? 'electromechanical' : isTrackingReport ? 'static' : newStaticTab;
  const [toast, setToast] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [importMode, setImportMode] = useState<ImportMode>('solution');
  const importFields = importMode === 'responsible-unit'
    ? responsibilityImportFields(importTab)
    : isLowConsumptionTracking
      ? lowConsumptionSolutionImportFields
      : isElectromechanicalTracking
        ? electromechanicalSolutionImportFields
      : isTrackingReport
        ? activeConfig.columns.filter(column => column.key !== 'rowNumber').map(column => column.label)
        : newStaticTabs[importTab].templateFields;
  const restrictNewStaticSolutionImports = reportId === 'new-static' && readSolutionImportRestrictions()[importTab];
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importError, setImportError] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const importInProgress = React.useRef(false);
  const [pendingDataDownloaded, setPendingDataDownloaded] = useState(false);
  const [historyOverrides, setHistoryOverrides] = useState<Record<string, ChangeRecord[]>>(() => sharedHistoryOverrides);
  const [rowUpdates, setRowUpdates] = useState<Record<string, Partial<Row>>>(() => sharedRowUpdates);
  const [initialSolutionSnapshots, setInitialSolutionSnapshots] = useState<Record<string, Partial<Row>>>(() => sharedInitialSolutionSnapshots);
  const [developmentOverrides, setDevelopmentOverrides] = useState<Record<string, string>>({});
  const [pendingDevelopments, setPendingDevelopments] = useState<Record<string, string>>({});
  const [editingDevelopments, setEditingDevelopments] = useState<Record<string, boolean>>({});
  const [pendingResponsibleUnits, setPendingResponsibleUnits] = useState<Record<string, string>>({});
  const [editingResponsibleUnits, setEditingResponsibleUnits] = useState<Record<string, boolean>>({});
  const [historyDialog, setHistoryDialog] = useState<{ material: string; records: ChangeRecord[] } | null>(null);
  const [versionDrawerOpen, setVersionDrawerOpen] = useState(false);
  const [selectedVersion, setSelectedVersion] = useState('V20260813-003');

  React.useEffect(() => { setNewStaticTab('static'); }, [reportId]);
  React.useEffect(() => { const next=defaultFilters(activeConfig, reportId); if (reportId === 'strategic-special-base') next.version = selectedVersion; setDraft(next); setApplied(next); setPage(1); setToast(''); setImportOpen(false); setImportFile(null); setImportError(''); setHistoryDialog(null); setVersionDrawerOpen(false); }, [reportId, newStaticTab, activeConfig, selectedVersion]);
  const reportRows = useMemo<Row[]>(() => {
    if (reportId === 'strategic-special-base') {
      const versionOrder = ['V20260812-001', 'V20260813-002', 'V20260813-003'];
      const versionIndex = versionOrder.indexOf(selectedVersion);
      const currentRows = strategicSpecialVersionRows[selectedVersion] ?? [];
      const previousRows = versionIndex > 0 ? strategicSpecialVersionRows[versionOrder[versionIndex - 1]] ?? [] : [];
      const previousCodes = new Set(previousRows.map(row => String(row.materialCode)));
      const currentCodes = new Set(currentRows.map(row => String(row.materialCode)));
      const activeRows = currentRows.map(row => ({ ...row, versionNo:selectedVersion, changeType: previousRows.length ? (previousCodes.has(String(row.materialCode)) ? '保持' : '新增') : '' }));
      const removedRows = previousRows.filter(row => !currentCodes.has(String(row.materialCode))).map(row => ({ ...row, status:'失效', versionNo:selectedVersion, changeType:'移除' }));
      return [...activeRows, ...removedRows];
    }
    return activeConfig.rows.map(row => {
      const key = handlingKey(row, isLowConsumption);
      const calculated = calculatedDevelopmentType(row, activeConfig.rows);
      const merged: Row = { ...row, development: developmentOverrides[key] ?? calculated, ...rowUpdates[key] };
      if (reportId === 'new-static') {
        const snapshot = initialSolutionSnapshots[solutionSnapshotKey(row, isLowConsumption)];
        for (const field of INITIAL_SOLUTION_FIELDS) merged[field] = snapshot?.[field] ?? row[field];
      }
      if ((reportId === 'new-static' && newStaticTab !== 'electromechanical') || isTrackingReport || isLowConsumptionTracking || reportId === 'warning') {
        const verifiedTotal = calculateRequiredConsumption({
          productionType: merged.productionType,
          stock: merged.availableStockAtFormation ?? merged.availableStock,
          supplierUnreceived: merged.supplierUnreceivedAtFormation ?? merged.supplierUnreceived,
          selfMadeUnreceived: merged.selfMadeUnreceivedAtFormation ?? merged.selfMadeUnreceived,
          plannedDemand: merged.plannedDemandApproved ?? merged.plannedDemand,
          safetyStock: merged.safetyStockAtFormation ?? merged.safetyStock,
        });
        if (reportId === 'warning') merged.totalRequired = verifiedTotal;
        else merged.totalRequiredApproved = verifiedTotal;
      }
      if (isTrackingReport || isLowConsumptionTracking || reportId === 'static-internal-control') {
        const remainingTotal = calculateRequiredConsumption({
          productionType: merged.productionType,
          stock: merged.availableStock,
          supplierUnreceived: merged.currentSupplierUnreceived ?? merged.supplierUnreceived,
          selfMadeUnreceived: merged.selfMadeUnreceived,
          plannedDemand: merged.currentPlannedDemand ?? merged.plannedDemand,
          safetyStock: merged.safetyStock,
        });
        if (isLowConsumptionTracking) merged.remainingRequired = remainingTotal;
        else merged.totalRequired = remainingTotal;
      }
      const solution = String(merged.solution ?? '').trim() || DEFAULT_SOLUTION;
      const usesSampleDate = !isLowConsumption && (solution === '开发新品' || solution === '开发特款');
      const reportedTotalRequired = Number((isTrackingReport || isLowConsumptionTracking ? merged.totalRequiredApproved : reportId === 'new-static' || reportId === 'warning' ? merged.totalRequired : merged.reportedStock) ?? 0);
      const totalOutbound = Number(merged.totalOutbound ?? 0);
      const outboundRatio = reportedTotalRequired > 0 ? `${(totalOutbound / reportedTotalRequired * 100).toFixed(2)}%` : '0.00%';
      const now = new Date();
      const staticDate = String(merged.staticDate ?? '');
      const staticMonths = staticDate ? Math.max(0, (now.getFullYear() - Number(staticDate.slice(0, 4))) * 12 + now.getMonth() + 1 - Number(staticDate.slice(5, 7))) : '';
      const retentionQuantity = isLowConsumptionTracking ? merged.remainingRequired : merged.availableStock;
      const retention = reportedTotalRequired > 0 ? `${(Number(retentionQuantity ?? 0) / reportedTotalRequired * 100).toFixed(2)}%` : '0.00%';
      return { ...merged, outboundRatio, ...(isTrackingReport || isLowConsumptionTracking ? { staticMonths, retention } : {}), expectedDate:usesSampleDate ? '' : merged.expectedDate, expectedSampleDate:usesSampleDate ? merged.expectedSampleDate : '', changeHistory: historyOverrides[key] ?? row.changeHistory ?? [] };
    });
  }, [activeConfig, developmentOverrides, historyOverrides, initialSolutionSnapshots, isLowConsumption, isLowConsumptionTracking, isTrackingReport, newStaticTab, reportId, rowUpdates, selectedVersion]);
  const rows = useMemo(() => reportRows.filter(row => activeConfig.filters.every(filter => {
    const query = applied[filter.key];
    if (!query) return true;
    if (reportId === 'strategic-special-base' && filter.key === 'version') return true;
    if (filter.key === 'supplyDays') { const value = Number(row.supplyDays); return query === '30天以内' ? value < 30 : query === '30-60天' ? value >= 30 && value <= 60 : value > 60; }
    if (filter.key === 'staticMonths') { const value=Number(row.staticMonths); return query === '0-6个月' ? value <= 6 : query === '7-12个月' ? value >= 7 && value <= 12 : query === '13-24个月' ? value >= 13 && value <= 24 : value > 24; }
    if (filter.key === 'retention') { const value=parseFloat(String(row.retention ?? '0')); const [min,max]=query.replace('%','').split('-').map(Number); return value >= min && value <= max; }
    if (filter.key === 'solution') return (String(row.solution ?? '').trim() || DEFAULT_SOLUTION).includes(query);
    if (reportId === 'static-internal-control' && filter.key === 'material') return String(row.material ?? '').trim() === query.trim() || String(row.materialDescription ?? '').toLowerCase().includes(query.trim().toLowerCase());
    if ((isTrackingReport || isLowConsumptionTracking) && filter.key === 'material') return String(row.material ?? '').includes(query.trim()) || String(row.materialDescription ?? '').toLowerCase().includes(query.trim().toLowerCase());
    if (filter.type === 'month') return String(row[filter.key] ?? '').startsWith(query);
    return String(row[filter.key] ?? '').includes(query);
  })), [applied, activeConfig, isLowConsumptionTracking, isTrackingReport, reportRows, reportId]);
  const paginatedDemoReport = (reportId === 'new-static' && newStaticTab !== 'low-consumption') || reportId === 'static-internal-control';
  const hasPaginatedRows = isTrackingReport || isLowConsumptionTracking || paginatedDemoReport;
  const total = hasPaginatedRows ? rows.length : rows.length ? activeConfig.total : 0;
  const visibleRows = hasPaginatedRows ? rows.slice((page - 1) * pageSize, page * pageSize) : rows;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const flash = (message: string) => { setToast(message); window.setTimeout(() => setToast(''), 2200); };
  const versions = [
    { id:'V20260813-003', time:'2026-08-13 10:32:18', count:'12,846', status:'传输成功', latest:true },
    { id:'V20260813-002', time:'2026-08-13 08:17:46', count:'12,839', status:'传输成功' },
    { id:'V20260812-001', time:'2026-08-12 08:16:03', count:'12,804', status:'传输成功' },
  ];
  const downloadPendingImportData = () => {
    if (reportId === 'new-static' && importMode === 'solution' && newStaticTab === 'static') {
      const missingMaterials = Array.from(new Set(reportRows
        .filter(row => !String(row.development ?? '').trim() || !String(row.responsibleUnit ?? '').trim())
        .map(row => String(row.material ?? '').trim())
        .filter(Boolean)));
      if (missingMaterials.length) {
        setImportError(`${missingMaterials.join('，')}（物料编码）当前还未维护责任单位或者开发类型，请维护后重新下载！`);
        return;
      }
    }
    setImportError('');
    const fields = importFields;
    const pendingRows = usesBlankSolutionTemplate && importMode === 'solution' ? [] : reportRows.filter(row => {
      if (importMode === 'responsible-unit') return !String(row.responsibleUnit ?? '').trim() || (newStaticTab === 'static' && !String(row.development ?? '').trim());
      return !restrictNewStaticSolutionImports || !hasAssignedSolution(row.solution);
    });
    const dataRows = pendingRows.map(row => Object.fromEntries(fields.map(field => [field, row[importFieldKey[field]] ?? ''])));
    const validations = [
      ...(importMode === 'responsible-unit' && importTab === 'static' ? [{ field:'开发类型', values:DEVELOPMENT_OPTIONS, errorTitle:'开发类型无效', errorMessage:'请选择板木、软体或定制，且不能为空' }] : []),
      ...(fields.includes(responsibilityUnitField(importTab)) ? [{ field:responsibilityUnitField(importTab), values:responsibilityOptions(), errorTitle:'责任单位无效', errorMessage:'请选择配置中心已启用的责任单位，失效责任单位不可导入', prompt:'选项来自配置中心责任单位页签当前已启用项' }] : []),
      ...(importMode === 'solution' ? [
        { field:'处理方案类型', values:configOptions(importTab, 'solution'), errorTitle:'处理方案无效', errorMessage:`请选择配置中心启用的${newStaticTabs[importTab].label}处理方案` },
      ] : []),
      ...(importMode === 'solution' && fields.includes('静态原因') ? [
        { field:'静态原因', values:configOptions(importTab, 'reason'), errorTitle:'静态原因无效', errorMessage:`请选择配置中心启用的${newStaticTabs[importTab].label}静态原因` },
      ] : []),
    ];
    const editableFields = usesBlankSolutionTemplate && importMode === 'solution'
      ? fields
      : importMode === 'responsible-unit'
        ? importTab === 'static' ? ['开发类型','责任单位'] : [responsibilityUnitField(importTab)]
        : fields.filter(field => !['工厂编码','工厂描述','物料编码','物料描述','开发类型','责任单位','静态提出日期'].includes(field) && field !== responsibilityUnitField(importTab) && field !== importStaticDateField(importTab));
    const url = URL.createObjectURL(createXlsxTemplate(fields, dataRows[0] ?? {}, validations, dataRows, editableFields, { freezeHeader:false, protectSheet:false }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${reportId === 'new-static' ? `新增${newStaticTabs[newStaticTab].label}` : config.title}${importMode === 'responsible-unit' ? '责任单位待导入数据' : '处理方案待导入数据'}.xlsx`;
    link.click();
    URL.revokeObjectURL(url);
    setPendingDataDownloaded(true);
    flash(usesBlankSolutionTemplate ? '已下载空白处理方案模板，请填写物料、工厂和方案字段' : pendingRows.length ? `已下载 ${pendingRows.length} 条待导入数据` : '当前没有待导入数据，已下载空模板');
  };
  const applyImport = async () => {
    if (!pendingDataDownloaded && !isLowConsumptionTracking) { setImportError('请先下载当前待导入数据，再上传处理后的文件。'); return; }
    if (!importFile) { flash('请选择导入文件'); return; }
    setImportError('');
    let headers: string[] = [];
    let dataRows: string[][] = [];
    try {
      if (importFile.name.toLowerCase().endsWith('.csv')) {
        const parsedRows = (await importFile.text()).replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean).map(parseCsvLine);
        headers = parsedRows[0] ?? [];
        dataRows = parsedRows.slice(1).filter(values => values.some(value => value.trim()));
      } else if (importFile.name.toLowerCase().endsWith('.xlsx')) {
        const records = await readXlsxRows(importFile);
        headers = Object.keys(records[0] ?? {});
        const dateColumns = new Set(headers.map((header, index) => /(日期|时间)$/.test(header) ? index : -1).filter(index => index >= 0));
        dataRows = records.map(record => headers.map((header, index) => {
          const value = (record[header] ?? '').trim();
          if (!dateColumns.has(index) || !/^\d{4,5}(?:\.\d+)?$/.test(value)) return value;
          return new Date(Date.UTC(1899, 11, 30) + Number(value) * 86_400_000).toISOString().slice(0, 10);
        }));
      } else {
        setImportError('请上传 .xlsx 或 .csv 文件。');
        return;
      }
    } catch (error) {
      setImportError(error instanceof Error ? error.message : '文件读取失败，请检查模板格式后重试。');
      return;
    }
    const expectedFields = importFields;
    const isTrackingSolutionImport = isTrackingReport && importMode === 'solution';
    const templateHeaders = isTrackingSolutionImport
      ? headers.map(header => header === selfMadeUnreceivedColumn.label ? currentSelfMadeUnreceivedColumn.label : header)
      : headers;
    const matchesTemplate = (fields: string[]) => templateHeaders.length === fields.length
      && templateHeaders.every((header, index) => header === fields[index]);
    const matchesPreviousTrackingTemplate = isTrackingSolutionImport
      && matchesTemplate(expectedFields.filter(field => field !== currentSelfMadeUnreceivedColumn.label));
    if (!matchesTemplate(expectedFields) && !matchesPreviousTrackingTemplate) {
      setImportError(`导入文件列名或列顺序已变更，请保持模板固定顺序：${expectedFields.join('、')}。`);
      return;
    }
    if (!dataRows.length) { setImportError('文件中没有可导入的数据行，请填写模板后重试。'); return; }
    const materialIndex = headers.indexOf('物料编码');
    const factoryIndex = headers.indexOf('工厂编码');
    const importDateField = importStaticDateField(importTab);
    const staticDateIndex = headers.indexOf(importDateField);
    const importKeys = new Set<string>();
    for (const values of dataRows) {
      const key = `${values[materialIndex]}|${values[factoryIndex]}|${values[staticDateIndex]}`;
      if (!values[materialIndex] || !values[factoryIndex] || !values[staticDateIndex]) { setImportError(`物料编码、工厂编码和${importDateField}不能为空。`); return; }
      if (importKeys.has(key)) { setImportError(`物料编码 ${values[materialIndex]}、工厂编码 ${values[factoryIndex]}、${importDateField} ${values[staticDateIndex]} 存在重复数据。`); return; }
      importKeys.add(key);
    }
    if (importMode === 'responsible-unit') {
      const developmentIndex = headers.indexOf('开发类型');
      const responsibleUnitIndex = headers.indexOf(responsibilityUnitField(importTab));
      if (factoryIndex < 0 || materialIndex < 0 || responsibleUnitIndex < 0 || (importTab === 'static' && developmentIndex < 0)) { setImportError(importTab === 'static' ? '责任单位导入文件必须包含“工厂编码”“物料编码”“开发类型”和“责任单位”。' : '责任单位导入文件缺少必要的工厂、物料或责任单位字段。'); return; }
      const nextUpdates = { ...rowUpdates };
      for (const values of dataRows) {
        const material = values[materialIndex];
        const development = developmentIndex >= 0 ? values[developmentIndex] : '';
        const responsibleUnit = values[responsibleUnitIndex];
        const row = reportRows.find(item=>newStaticImportKey(item) === `${material}|${values[factoryIndex]}|${values[staticDateIndex]}`);
        if (!row) { setImportError(`工厂编码 ${values[factoryIndex]}、物料编码 ${material} 的${importDateField} ${values[staticDateIndex]} 未匹配到记录。`); return; }
        if (!responsibleUnit || (importTab === 'static' && !development)) { setImportError(`工厂 ${row.factorySet}、物料编码 ${material} 的${importTab === 'static' ? '开发类型和责任单位' : '责任单位'}不能为空，请补充后重新导入。`); return; }
        if (importTab === 'static' && !DEVELOPMENT_OPTIONS.includes(development)) { setImportError(`工厂 ${row.factorySet}、物料编码 ${material} 的开发类型“${development}”无效，请选择板木、软体或定制。`); return; }
        if (!responsibilityOptions().includes(responsibleUnit)) { setImportError(`工厂 ${row.factorySet}、物料编码 ${material} 的责任单位“${responsibleUnit}”已失效或不存在，请选择配置中心已启用的责任单位。`); return; }
        const key = handlingKey(row, isLowConsumption);
        nextUpdates[key] = { ...nextUpdates[key], ...(importTab === 'static' ? { development } : {}), responsibleUnit };
      }
      if (isLowConsumption && !persistLowConsumptionImport(nextUpdates, historyOverrides, initialSolutionSnapshots)) return;
      sharedRowUpdates = nextUpdates;
      setRowUpdates(nextUpdates);
      setImportOpen(false);
      flash(`${importFile.name} 已提交责任单位导入`);
      return;
    }
    const solutionIndex = headers.indexOf('处理方案类型');
    const savedHandling = isLowConsumption ? readLowConsumptionHandling() : {};
    const nextHistory = { ...historyOverrides, ...savedHandling.history };
    const nextUpdates = { ...rowUpdates, ...savedHandling.updates };
    const nextInitialSolutionSnapshots = { ...initialSolutionSnapshots, ...savedHandling.snapshots };
    const allowedSolutions = configOptions(importTab, 'solution');
    const allowedReasons = configOptions(importTab, 'reason');
    for (const values of dataRows) {
      const material = values[materialIndex];
      if (!String(values[solutionIndex] ?? '').trim()) { setImportError(`工厂编码 ${values[factoryIndex]}、物料编码 ${material} 的处理方案类型不能为空。`); return; }
      const row = reportRows.find(item=>newStaticImportKey(item) === `${material}|${values[factoryIndex]}|${values[staticDateIndex]}`);
      if (!row) { setImportError(`工厂编码 ${values[factoryIndex]}、物料编码 ${material} 的${importDateField} ${values[staticDateIndex]} 未匹配到记录。`); return; }
      const key = handlingKey(row, isLowConsumption);
      const currentRow = { ...row, ...nextUpdates[key] };
      if (restrictNewStaticSolutionImports && hasAssignedSolution(nextUpdates[key]?.solution ?? row.solution)) {
        setImportError(`工厂 ${row.factorySet}、物料编码 ${material} 已存在处理方案，新增静态表仅允许首次导入空方案记录；后续修改请到跟踪表导入。`);
        return;
      }
      const readField = (label: string, fallback: Row[string]) => {
        const index = headers.indexOf(label);
        if (index < 0 || ((isLowConsumptionTracking || isElectromechanicalTracking) && !values[index])) return fallback;
        return values[index];
      };
      const currentSolution = String(nextUpdates[key]?.solution ?? row.solution ?? '').trim() || DEFAULT_SOLUTION;
      const currentOpinion = String(nextUpdates[key]?.opinion ?? row.opinion ?? '').trim();
      const solution = solutionIndex >= 0 ? (values[solutionIndex] || currentSolution) : currentSolution;
      const opinionIndex = headers.indexOf('处理意见');
      const opinion = opinionIndex >= 0 ? (values[opinionIndex] || currentOpinion) : currentOpinion;
      if (solutionIndex >= 0 && values[solutionIndex] && !allowedSolutions.includes(solution)) { setImportError(`工厂 ${row.factorySet}、物料编码 ${material} 的处理方案类型“${solution}”不在${newStaticTabs[importTab].label}配置启用项中。`); return; }
      const changedSolution = solution !== currentSolution || opinion !== currentOpinion;
      if (changedSolution) {
        const records = nextHistory[key] ?? row.changeHistory ?? [];
        if (records.length >= 2) { setImportError(`工厂 ${row.factorySet}、物料编码 ${material} 的处理方案类型已累计变更 2 次，不能继续导入更新。`); return; }
        nextHistory[key] = [...records, { solution, opinion, updatedBy:'王俊励', updatedAt:new Date().toLocaleString('zh-CN', { hour12:false }).replace(/\//g,'-') }];
      }
      const usesRetention = solution === '生产留用' || solution === '售后留用';
      if (isElectromechanicalTracking) {
        const solutionUpdates: Partial<Row> = {
          solution,
          opinion,
          retainedQuantity:usesRetention ? readField('留用数量', currentRow.retainedQuantity) : '',
          retainedDate:usesRetention ? readField('留用时间', currentRow.retainedDate) : '',
        };
        nextUpdates[key] = { ...nextUpdates[key], ...solutionUpdates };
        continue;
      }
      const solutionUpdates = {
        solution,
        opinion,
        executionDepartment:readField('方案执行部门', currentRow.executionDepartment),
        solutionReportDate:readField('方案提报日期', currentRow.solutionReportDate),
        expectedDate:readField('预计消耗完成时间', currentRow.expectedDate),
        retainedDate:usesRetention ? readField('留用时间', currentRow.retainedDate) : '',
      };
      if (isLowConsumptionTracking) {
        nextUpdates[key] = { ...nextUpdates[key], ...solutionUpdates };
        continue;
      }
      const staticReason = String(readField('静态原因', currentRow.staticReason) ?? '').trim();
      const responsibleUnit = String(readField(responsibilityUnitField(importTab), currentRow.responsibleUnit) ?? '').trim();
      if (staticReason && !allowedReasons.includes(staticReason)) { setImportError(`工厂 ${row.factorySet}、物料编码 ${material} 的静态原因“${staticReason}”不在${newStaticTabs[importTab].label}配置启用项中。`); return; }
      if (responsibleUnit && !responsibilityOptions().includes(responsibleUnit)) { setImportError(`工厂 ${row.factorySet}、物料编码 ${material} 的责任单位“${responsibleUnit}”已失效或不存在，请选择配置中心已启用的责任单位。`); return; }
      const usesSampleDate = !isLowConsumption && (solution === '开发新品' || solution === '开发特款');
      nextUpdates[key] = {
        ...nextUpdates[key],
        ...solutionUpdates,
        solutionDepartment:readField('方案制定部门', currentRow.solutionDepartment),
        staticReason,
        responsibleUnit,
        retainedQuantity:usesRetention ? readField('留用数量', currentRow.retainedQuantity) : '',
        expectedDate:usesSampleDate ? '' : solutionUpdates.expectedDate,
        expectedSampleDate:usesSampleDate ? readField('预计打样完成时间', currentRow.expectedSampleDate) : '',
      };
      const snapshotKey = solutionSnapshotKey(row, isLowConsumption);
      if (reportId === 'new-static' && !Object.prototype.hasOwnProperty.call(nextInitialSolutionSnapshots, snapshotKey)) {
        nextInitialSolutionSnapshots[snapshotKey] = Object.fromEntries(INITIAL_SOLUTION_FIELDS.map(field => [field, nextUpdates[key][field] ?? row[field]]));
      }
    }
    if (isLowConsumption && !persistLowConsumptionImport(nextUpdates, nextHistory, nextInitialSolutionSnapshots)) return;
    sharedHistoryOverrides = nextHistory;
    sharedRowUpdates = nextUpdates;
    sharedInitialSolutionSnapshots = nextInitialSolutionSnapshots;
    setHistoryOverrides(nextHistory);
    setRowUpdates(nextUpdates);
    setInitialSolutionSnapshots(nextInitialSolutionSnapshots);
    setImportOpen(false);
    flash(`${importFile.name} 已提交处理方案导入`);
  };
  const persistLowConsumptionImport = (updates: HandlingState['updates'], history: HandlingState['history'], snapshots: HandlingState['snapshots']) => {
    try {
      saveLowConsumptionHandling({ updates, history, snapshots });
      return true;
    } catch {
      setImportError('浏览器无法保存导入结果，请检查本地存储后重试。');
      return false;
    }
  };
  const confirmImport = async () => {
    if (importInProgress.current) return;
    importInProgress.current = true;
    setIsImporting(true);
    try {
      await applyImport();
    } finally {
      importInProgress.current = false;
      setIsImporting(false);
    }
  };
  const downloadReportExport = () => {
    const fields = activeConfig.columns.map(column => column.label);
    const fieldKeys = activeConfig.columns.map(column => column.key);
    const dataRows = rows.map((row,index) => Object.fromEntries(activeConfig.columns.map(column => [column.key, column.key === 'rowNumber' ? index + 1 : column.key === 'solution' ? (String(row[column.key] ?? '').trim() || DEFAULT_SOLUTION) : column.key === 'warehouseSet' && isTrackingReport ? trackingWarehouseCode(row) : row[column.key] ?? ''])));
    const url = URL.createObjectURL(createXlsxTemplate(fields, dataRows[0] ?? {}, [], dataRows, [], { fieldKeys }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${config.title}${reportId === 'new-static' ? `-${newStaticTabs[newStaticTab].label}` : ''}查询结果.xlsx`;
    link.click();
    URL.revokeObjectURL(url);
    flash(`已导出 ${rows.length} 条查询结果，数据列已锁定`);
  };

  const isTrackingSummaryColumn = (key: string) => isTrackingReport && !trackingDetailColumns.has(key);
  const sameTrackingGroup = (first: Row, second: Row) => first.material === second.material && first.staticDate === second.staticDate;
  const trackingGroupRows = (index: number) => {
    const groupedRows = [visibleRows[index]];
    for (let next = index + 1; next < visibleRows.length && sameTrackingGroup(visibleRows[index], visibleRows[next]); next += 1) groupedRows.push(visibleRows[next]);
    return groupedRows;
  };
  const trackingMergedValue = (row: Row, index: number, key: string) => {
    if (!trackingQuantityColumns.has(key)) return row[key];
    const uniqueFactoryRows = new Map<string, Row>();
    trackingGroupRows(index).forEach((factoryRow, offset) => {
      const factoryCode = String(factoryRow.factorySet ?? '').trim();
      uniqueFactoryRows.set(factoryCode || `__row-${offset}`, factoryRow);
    });
    const factoryRows = Array.from(uniqueFactoryRows.values());
    if (key === selfMadeUnreceivedColumn.key && factoryRows.every(factoryRow => factoryRow[key] == null || factoryRow[key] === '')) return undefined;
    return factoryRows.reduce((total, factoryRow) => {
      const value = Number(String(factoryRow[key] ?? 0).replace(/,/g, ''));
      return total + (Number.isFinite(value) ? value : 0);
    }, 0);
  };
  const trackingWarehouseCode = (row: Row) => {
    const codes = Array.from(new Set(reportRows
      .filter(candidate => candidate.material === row.material && candidate.staticDate === row.staticDate)
      .map(candidate => String(candidate.warehouseSet ?? '').trim())
      .filter(Boolean)));
    return codes.length > 1 ? codes.join(', ') : codes[0] ?? String(row.warehouseSet ?? '');
  };
  const isInternalMaterialColumn = (key: string) => reportId === 'static-internal-control' && ['material', 'materialDescription', 'unit', 'staticDate', 'executionDepartment'].includes(key);
  const sameInternalMaterial = (first: Row, second: Row) => first.material === second.material
    && first.materialDescription === second.materialDescription && first.unit === second.unit
    && first.staticDate === second.staticDate && first.executionDepartment === second.executionDepartment;
  const shouldMergeFactoryCell = (row: Row, index: number, key: string) => {
    if (isInternalMaterialColumn(key)) return index > 0 && sameInternalMaterial(visibleRows[index - 1], row);
    return isTrackingSummaryColumn(key) && index > 0 && sameTrackingGroup(visibleRows[index - 1], row);
  };
  const factoryRowSpan = (row: Row, index: number, key: string) => {
    if (isInternalMaterialColumn(key)) {
      let span = 1;
      while (index + span < visibleRows.length && sameInternalMaterial(row, visibleRows[index + span])) span += 1;
      return span;
    }
    if (!isTrackingSummaryColumn(key)) return undefined;
    return trackingGroupRows(index).length;
  };

  return <section className={`static-report-page${isTrackingReport ? ' static-consumption-page' : ''}`} aria-label={config.title}>
    {reportId === 'new-static' && <nav className="static-report-tabs" aria-label="新增静态物料分类">{(Object.entries(newStaticTabs) as [NewStaticTab, NewStaticTabConfig][]).map(([id, tab])=><button key={id} type="button" className={newStaticTab === id ? 'active' : ''} onClick={()=>setNewStaticTab(id)}>{tab.label}</button>)}</nav>}
    <section className={`static-report-filters${isTrackingReport && filtersExpanded ? ' is-expanded' : ''}`} aria-label="查询条件">
      {activeConfig.filters.filter(filter => !isTrackingReport || filtersExpanded || trackingPrimaryFilters.has(filter.key)).map(filter => <label key={filter.key} className={`static-filter-${filter.key}`}><span>{filter.label}</span>{filter.key === 'responsibleUnit' ? <ResponsibilitySearchSelect value={draft[filter.key]} options={filter.options || responsibilityOptions()} onChange={value => setDraft(current => ({ ...current, [filter.key]: value }))} /> : filter.options ? <select value={draft[filter.key]} onChange={event=>setDraft(current=>({...current,[filter.key]:event.target.value}))}><option value="">全部</option>{filter.options.map(option=><option key={option}>{option}</option>)}</select> : filter.type === 'month' ? <div className="static-report-month-control"><input type="month" value={draft[filter.key]} disabled={!draft[filter.key]} onChange={event=>setDraft(current=>({...current,[filter.key]:event.target.value}))}/><div className="static-report-all-time"><input aria-label="全部时间" type="checkbox" checked={!draft[filter.key]} onChange={event=>setDraft(current=>({...current,[filter.key]:event.target.checked ? '' : currentMonth()}))}/><span>全部时间</span></div></div> : <input type={filter.type === 'date' ? 'date' : 'text'} value={draft[filter.key]} placeholder={filter.placeholder || '请选择'} onChange={event=>setDraft(current=>({...current,[filter.key]:event.target.value}))}/>}</label>)}
      <div className="static-report-actions">{isTrackingReport && <button type="button" className="static-tracking-expand" aria-expanded={filtersExpanded} onClick={() => setFiltersExpanded(value => !value)}>{filtersExpanded ? '收起' : '展开'}<ChevronDown size={12}/></button>}<button type="button" className="query" onClick={()=>{setApplied(draft);setPage(1);flash('查询完成');}}><Search size={14}/>查询</button><button type="button" className="reset" onClick={()=>{const next=defaultFilters(activeConfig, reportId);setDraft(next);setApplied(next);setPage(1);}}><RotateCcw size={14}/>重置</button></div>
    </section>
    <section className="static-report-table-panel">
      <div className="static-report-toolbar"><div className="static-report-toolbar-context">{isTrackingReport && <span className="static-tracking-update">数据最后更新时间：<b>2026-10-16 07:00:00</b></span>}{reportId === 'strategic-special-base' && <><span>当前版本</span><b>{selectedVersion}</b><i>全量快照</i></>}</div><div className="static-report-toolbar-actions">{(reportId === 'strategic' || reportId === 'special') && <span className="static-report-data-updated-at"><span>数据更新时间：</span><b>{strategicDataUpdatedAt[reportId]}</b></span>}{reportId === 'strategic-special-base' && <button type="button" className="static-report-version-button" onClick={()=>setVersionDrawerOpen(true)}><History size={14}/>版本记录</button>}{(reportId === 'new-static' || usesBlankSolutionTemplate) && <button type="button" className="static-report-import-button" onClick={()=>{setImportMode('solution');setPendingDataDownloaded(false);setImportFile(null);setImportError('');setImportOpen(true)}}><Upload size={14}/>导入处理方案</button>}{reportId === 'new-static' && <button type="button" className="static-report-import-button secondary" onClick={()=>{setImportMode('responsible-unit');setPendingDataDownloaded(false);setImportFile(null);setImportError('');setImportOpen(true)}}><Upload size={14}/>导入责任单位</button>}<button type="button" onClick={downloadReportExport}><Download size={14}/>导出</button></div></div>
      <div className="static-report-table-scroll"><table>
        <thead><tr>{activeConfig.columns.map(column => <th key={column.key} data-column={column.key} className={column.formula ? 'formula-column' : undefined} style={{ width:column.width, minWidth:column.width }}><span className="static-report-formula-header"><span className="static-report-formula-label">{column.label}</span>{column.isNew && <span className="static-report-new-badge">新增</span>}{column.isChanged && <span className="static-report-new-badge" style={{ backgroundColor:'#2878c8' }}>变更</span>}{column.formula && <FormulaHelp label={column.label} formula={column.formula}/>}</span></th>)}</tr></thead>
        <tbody>{visibleRows.map((row, index) => <tr key={`${recordKey(row)}-${index}`}>
          {activeConfig.columns.map(column => {
            if (shouldMergeFactoryCell(row, index, column.key)) return null;
            const key = handlingKey(row, isLowConsumption);
            const cellValue = column.key === 'rowNumber' ? (page - 1) * pageSize + index + 1 : column.key === 'solution' ? (String(row.solution ?? '').trim() || DEFAULT_SOLUTION) : column.key === 'warehouseSet' && isTrackingReport ? trackingWarehouseCode(row) : isTrackingSummaryColumn(column.key) ? trackingMergedValue(row, index, column.key) : row[column.key];
            const history = row.changeHistory ?? [];
            const isChangeCell = (usesBlankSolutionTemplate || reportId === 'new-static' || reportId === 'electromechanical') && history.length > 0 && (column.key === 'solution' || column.key === 'opinion');
            const isDevelopmentCell = reportId === 'new-static' && column.key === 'development';
            const isResponsibleUnitCell = reportId === 'new-static' && column.key === 'responsibleUnit';
            const pendingResponsibleUnit = pendingResponsibleUnits[key];
            const currentResponsibleUnit = String(row.responsibleUnit ?? '');
            const enabledResponsibilityUnits = responsibilityOptions();
            const currentResponsibilityIsEnabled = enabledResponsibilityUnits.includes(currentResponsibleUnit);
            const isResponsibleUnitEditing = editingResponsibleUnits[key] === true || pendingResponsibleUnit !== undefined;
            const pending = pendingDevelopments[key];
            const currentDevelopment = String(row.development ?? '');
            const isEditing = editingDevelopments[key] === true || pending !== undefined;
            const showEditor = isDevelopmentCell && isEditing;
            const saveDevelopment = () => {
              if (!pending) return;
              setDevelopmentOverrides(current => ({ ...current, [key]:pending }));
              setPendingDevelopments(current => { const next={...current}; delete next[key]; return next; });
              setEditingDevelopments(current => { const next={...current}; delete next[key]; return next; });
              flash('开发类型已保存');
            };
            const cancelDevelopment = () => {
              setPendingDevelopments(current => { const next={...current}; delete next[key]; return next; });
              setEditingDevelopments(current => { const next={...current}; delete next[key]; return next; });
            };
            const saveResponsibleUnit = () => {
              const value = String(pendingResponsibleUnit ?? '').trim();
              if (!value || !enabledResponsibilityUnits.includes(value)) { flash('请选择配置中心中已启用的责任单位'); return; }
              setRowUpdates(current => ({ ...current, [key]:{ ...current[key], responsibleUnit:value } }));
              setPendingResponsibleUnits(current => { const next={...current}; delete next[key]; return next; });
              setEditingResponsibleUnits(current => { const next={...current}; delete next[key]; return next; });
              flash('责任单位已保存');
            };
            return <td key={column.key} data-column={column.key} rowSpan={factoryRowSpan(row, index, column.key)} title={String(cellValue ?? '')} style={{ width:column.width, minWidth:column.width }} className={`${column.key === 'warningLevel' ? `warning-${row[column.key]}` : ''} ${isChangeCell ? 'static-report-changed-cell' : ''}`}>
              {isChangeCell ? <button type="button" onClick={() => setHistoryDialog({ material:`${row.factorySet} / ${row.material}`, records:history })}>{String(cellValue ?? '')}</button>
                : showEditor ? <div className="static-report-development-editor"><select className="static-report-development-select" aria-label={`维护物料 ${row.factorySet} ${row.material} 开发类型`} value={pending ?? currentDevelopment} onChange={event => setPendingDevelopments(current => ({ ...current, [key]:event.target.value }))}>{!currentDevelopment && <option value="" disabled>请选择</option>}{DEVELOPMENT_OPTIONS.map(option => <option key={option}>{option}</option>)}</select><span><button type="button" className="save" disabled={!pending} onClick={saveDevelopment}>保存</button><button type="button" className="cancel" onClick={cancelDevelopment}>取消</button></span></div>
                : isResponsibleUnitCell && isResponsibleUnitEditing ? <div className="static-report-responsible-editor"><ResponsibilitySearchSelect value={pendingResponsibleUnit ?? currentResponsibleUnit} options={enabledResponsibilityUnits} allowAll={false} onChange={value => setPendingResponsibleUnits(current => ({ ...current, [key]:value }))}/><span><button type="button" className="save" disabled={!pendingResponsibleUnit || !currentResponsibilityIsEnabled && pendingResponsibleUnit === currentResponsibleUnit} onClick={saveResponsibleUnit}>保存</button><button type="button" className="cancel" onClick={() => { setPendingResponsibleUnits(current => { const next={...current}; delete next[key]; return next; }); setEditingResponsibleUnits(current => { const next={...current}; delete next[key]; return next; }); }}>取消</button></span></div>
                : isResponsibleUnitCell ? <div className="static-report-development-display"><span className={!currentResponsibleUnit ? 'unmaintained' : ''}>{currentResponsibleUnit || '未维护'}</span><button type="button" title="维护责任单位" onClick={() => setEditingResponsibleUnits(current => ({ ...current, [key]:true }))}><Pencil size={12}/></button></div>
                : isDevelopmentCell ? <div className="static-report-development-display"><span className={!currentDevelopment ? 'unmaintained' : ''}>{currentDevelopment || '未维护'}</span><button type="button" title="维护开发类型" aria-label={`维护物料 ${row.factorySet} ${row.material} 开发类型`} onClick={() => setEditingDevelopments(current => ({ ...current, [key]:true }))}><Pencil size={12}/></button></div>
                : String(cellValue ?? '-')}
            </td>;
          })}
        </tr>)}{!visibleRows.length && <tr><td className="static-report-empty" colSpan={activeConfig.columns.length}>暂无匹配记录</td></tr>}</tbody>
      </table></div>
      <footer className="static-report-pagination"><span>共 {total} 条记录</span><div><select value={pageSize} onChange={event=>{setPageSize(Number(event.target.value));setPage(1);}}><option value="20">20 条/页</option><option value="50">50 条/页</option><option value="100">100 条/页</option></select><button type="button" aria-label="上一页" disabled={page===1} onClick={()=>setPage(value=>Math.max(1,value-1))}><ChevronLeft size={14}/></button>{Array.from({length:Math.min(pageCount,5)},(_,index)=>index+1).map(value=><button type="button" key={value} className={page===value?'current':''} onClick={()=>setPage(value)}>{value}</button>)}{pageCount>5&&<><span>...</span><button type="button" className={page===pageCount?'current':''} onClick={()=>setPage(pageCount)}>{pageCount}</button></>}<button type="button" aria-label="下一页" disabled={page===pageCount} onClick={()=>setPage(value=>Math.min(pageCount,value+1))}><ChevronRight size={14}/></button><span>第 {page} / {pageCount} 页</span></div></footer>
    </section>
    {importOpen && <div className="static-report-import-backdrop" onMouseDown={event => {
      if (event.target === event.currentTarget && !isImporting) setImportOpen(false);
    }}>
      <section className="static-report-import-dialog" role="dialog" aria-modal="true" aria-labelledby="static-import-title">
        <header>
          <strong id="static-import-title">{importMode === 'responsible-unit' ? '导入责任单位' : '导入处理方案'}</strong>
          <button type="button" aria-label="关闭导入弹窗" disabled={isImporting} onClick={() => setImportOpen(false)}><X size={18}/></button>
        </header>
        <div className="static-report-import-body">
          <div className="static-report-import-file-row">
            <span>{usesBlankSolutionTemplate ? '导入模板' : '待导入数据'}</span>
            <div>
              <button type="button" className="static-report-template-link" disabled={isImporting} onClick={downloadPendingImportData}>
                <Download size={14}/>{usesBlankSolutionTemplate ? '下载空白处理方案模板' : '下载当前待导入数据'}
              </button>
              {pendingDataDownloaded && <strong className="selected">已下载，可上传处理后的文件</strong>}
              {!pendingDataDownloaded && !isLowConsumptionTracking && <strong>请先下载并维护当前待导入数据</strong>}
            </div>
          </div>
          <div className="static-report-import-file-row">
            <span>导入文件</span>
            <div>
              <label className="static-report-file-picker">
                <input type="file" aria-label="选择导入文件" disabled={isImporting || (!pendingDataDownloaded && !isLowConsumptionTracking)} accept=".xlsx,.csv" onChange={event => {
                  setImportFile(event.target.files?.[0] ?? null);
                  setImportError('');
                }}/>
                <Upload size={14}/><b>选择文件</b>
              </label>
              <strong className={importFile ? 'selected' : ''}>{importFile ? importFile.name : '支持 .xlsx、.csv 格式'}</strong>
            </div>
          </div>
          {isLowConsumptionTracking ? <>
            <p>按物料编码、工厂编码、形成静态时间（YYYY-MM-DD）匹配记录。可更新方案执行部门、处理方案类型、处理意见、方案提报日期、预计消耗完成时间和留用时间。方案类型须为低耗材料配置中的启用项。</p>
            {!configOptions('low-consumption', 'solution').length && <p>请先在「配置中心 → 静态材料配置 → 处理方案配置 → 低耗材料」启用处理方案。</p>}
          </> : isElectromechanicalTracking ? <>
            <p>按物料编码、工厂编码、静态提出日期匹配记录。可更新处理方案类型、处理意见、留用数量和留用时间；方案类型须为配置中心机电材料启用项。处理方案类型或处理意见累计可变更 2 次。</p>
            {!configOptions('electromechanical', 'solution').length && <p>请先在「配置中心 → 静态材料配置 → 处理方案配置 → 机电材料」启用处理方案。</p>}
          </> : isTrackingReport ? (
            <p>请下载空白模板，填写物料编码、工厂编码、形成静态时间及处理方案字段。处理方案类型和静态原因必须为配置中心已启用项。处理方案类型或处理意见累计可变更 2 次。</p>
          ) : importMode === 'responsible-unit' ? (
            <p>下载责任单位或（静态材料页签的）开发类型为空的当前数据后，填写必需字段。系统按物料编码 + 分厂编码 + 形成静态时间更新，工厂描述与物料描述用于核对。</p>
          ) : (
            <p>{restrictNewStaticSolutionImports ? '严格限制已启用，仅可导入尚未维护处理方案的记录；后续调整请在对应跟踪表导入。' : '严格限制已关闭，可下载当前记录维护处理方案。'}填写处理方案类型、处理意见和方案制定部门。处理方案类型和静态原因使用配置中心对应{newStaticTabs[newStaticTab].label}的启用项。处理方案类型或处理意见累计可变更 2 次。</p>
          )}
          {importError && <div className="static-report-import-error" role="alert">{importError}</div>}
        </div>
        <footer>
          <button type="button" className="static-report-cancel-button" disabled={isImporting} onClick={() => setImportOpen(false)}>取消</button>
          <button type="button" className="static-report-confirm-import" disabled={isImporting} onClick={confirmImport}>{isImporting ? '导入中…' : '确认导入'}</button>
        </footer>
      </section>
    </div>}
    {historyDialog && <div className="static-report-history-backdrop" onMouseDown={event=>event.target === event.currentTarget && setHistoryDialog(null)}><section className="static-report-history-dialog" role="dialog" aria-modal="true" aria-labelledby="history-title"><header><div><strong id="history-title">处理方案变更记录</strong><span>物料编码：{historyDialog.material}</span></div><button type="button" aria-label="关闭变更记录" onClick={()=>setHistoryDialog(null)}><X size={18}/></button></header><div><table><thead><tr><th>处理方案类型</th><th>处理意见</th><th>更新人</th><th>更新时间</th></tr></thead><tbody>{historyDialog.records.map((record,index)=><tr key={`${record.updatedAt}-${index}`}><td>{record.solution}</td><td>{record.opinion || '-'}</td><td>{record.updatedBy}</td><td>{record.updatedAt}</td></tr>)}</tbody></table></div><footer><button type="button" className="static-report-confirm-import" onClick={()=>setHistoryDialog(null)}>关闭</button></footer></section></div>}
    {versionDrawerOpen && <div className="static-report-version-backdrop" onMouseDown={event=>event.target === event.currentTarget && setVersionDrawerOpen(false)}><aside className="static-report-version-drawer" aria-label="传输版本记录"><header><div><strong>传输版本记录</strong><span>外围系统每次全量传输均生成独立版本</span></div><button type="button" aria-label="关闭版本记录" onClick={()=>setVersionDrawerOpen(false)}><X size={18}/></button></header><div className="static-report-version-list">{versions.map(version=><button type="button" key={version.id} className={selectedVersion === version.id ? 'active' : ''} onClick={()=>{setSelectedVersion(version.id); setDraft(current=>({...current,version:version.id})); setApplied(current=>({...current,version:version.id})); setVersionDrawerOpen(false); flash(`已切换至 ${version.id}`);}}><span className="static-report-version-dot"/><div><strong>{version.id}{version.latest && <em>当前</em>}</strong><span>{version.time}</span></div><small>{version.count} 条</small><b>{version.status}</b></button>)}</div><footer><span>保留所有成功传输的全量快照</span></footer></aside></div>}
    {toast&&<div className="static-report-toast" role="status">{toast}</div>}
  </section>;
}

export default function StaticMaterialReports({ reportId }: { reportId: StaticReportId }) {
  return reportId === 'static-consumption'
    ? <StaticMaterialTrackingReport currentView={<StandardStaticMaterialReports reportId="static-consumption" />} />
    : <StandardStaticMaterialReports reportId={reportId} />;
}
