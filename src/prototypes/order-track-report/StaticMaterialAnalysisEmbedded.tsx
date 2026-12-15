/**
 * @name 静态材料处理跟踪分析
 */
import React, { useMemo, useState } from 'react';
import {
  BarChart3, Boxes, ChevronDown, ChevronLeft, ChevronRight, Columns3, Download, FileSearch, FileText,
  FolderPlus, Grid2X2, Menu, PieChart, Printer, Search, Settings, ShieldAlert, SlidersHorizontal, UserRound, X,
} from 'lucide-react';
import './static-material-analysis.css';
import FormulaHelp from './FormulaHelp';
import { calculateRequiredConsumption, VERIFIED_TOTAL_REQUIRED_FORMULA } from './static-material-consumption';
import '../shared/ioc-navigation.css';
import { defaultAlertLevelConfig, formatAlertCondition, readAlertLevelConfig, type AlertCondition } from './static-material-config-data';

type AlertScope = 'retention' | 'other';
type DevType = '软体' | '板木' | '定制';
type Filters = { factory: string; plan: string; age: string; retention: string[] };
type MaterialRow = {
  code: string; name: string; dev: DevType; category: string; warehouse: string; reported: number; stock: number;
  plan: string; unit: string; ageMonths: number; age: string; retention: string; alert: number; reason: string;
  suggestion: string; staleDate: string; productionDate: string; expectedSampleDate?: string;
  factoryName?: string; solutionDepartment?: string; retainedQuantity?: number; retainedDate?: string;
  totalOutbound?: number; outboundRatio?: string;
};

const number = new Intl.NumberFormat('zh-CN');
const blankFilters: Filters = { factory: '', plan: '', age: '', retention: [] };
const departmentGroups = [
  { dev: '', title: '全部' },
  { dev: '定制', title: '方案制定部门-定制开发本部' },
  { dev: '软体', title: '方案制定部门-软体开发本部' },
  { dev: '板木', title: '方案制定部门-板木开发本部' },
] as const;
const retentionPlans = [
  { name: '计划留用', maxMonths: 12, within: '1年以内', over: '超过1年' },
  { name: '售后留用', maxMonths: 36, within: '3年以内', over: '超过3年' },
] as const;
type RetentionPlan = typeof retentionPlans[number];

const displayPlan = (plan: string) => plan === '生产留用' ? '计划留用' : plan || '方案待定';
const findRetentionPlan = (plan: string) => retentionPlans.find(rule => rule.name === displayPlan(plan));
const retentionAgeBand = (months: number, rule: RetentionPlan) => months <= rule.maxMonths ? rule.within : rule.over;
const ageOptions = (plan: string, scope: AlertScope, otherBands: string[]) => {
  if (scope === 'other') return otherBands;
  const rules = retentionPlans.filter(rule => !plan || rule.name === plan);
  return rules.flatMap(rule => [rule.within, rule.over]);
};

const factoryStats = [
  { name: '成都工厂', value: 988 },
  { name: '羊马工厂', value: 445 },
  { name: '潜江工厂', value: 678 },
] as const;
const materialFactory = (row: MaterialRow) => row.warehouse.includes('羊马') ? '羊马工厂' : row.warehouse.includes('潜江') ? '潜江工厂' : '成都工厂';


type MaterialSnapshot = Omit<MaterialRow, 'reported'> & {
  stockAtFormation: number;
  productionType?: '定性' | '定量';
  supplierUnreceived?: number;
  selfMadeUnreceived?: number;
  plannedDemandApproved?: number;
  safetyStock?: number;
};

const materials: MaterialSnapshot[] = [
  { code:'105010942', name:'LS-003银色拉手孔距288mmTT', dev:'定制', category:'五金', warehouse:'定制区1号总库定制呆滞库', stockAtFormation:991, productionType:'定性', supplierUnreceived:10, selfMadeUnreceived:20, plannedDemandApproved:15, safetyStock:10, stock:991, plan:'售后留用', unit:'张', ageMonths:71, age:'10个月以上', retention:'≥60%', alert:1, reason:'供大于需', suggestion:'由销售部做进包件配套消化', staleDate:'2020/11/7', productionDate:'系统已无法查询' },
  { code:'126001424', name:'青古色LS-034拉手孔距128MM(TT)', dev:'定制', category:'五金', warehouse:'定制区1号总库定制呆滞库', stockAtFormation:190, productionType:'定量', supplierUnreceived:5, plannedDemandApproved:4, safetyStock:4, stock:178, plan:'售后留用', unit:'个', ageMonths:70, age:'10个月以上', retention:'≥60%', alert:1, reason:'供大于需', suggestion:'由销售部做进包件配套消化', staleDate:'2020/12/3', productionDate:'系统已无法查询' },
  { code:'198008693', name:'M079-128咖啡红铜锌合金拉手', dev:'定制', category:'五金', warehouse:'定制区1号总库定制呆滞库', stockAtFormation:3424, stock:3120, plan:'生产留用', unit:'个', ageMonths:70, age:'10个月以上', retention:'≥60%', alert:1, reason:'供大于需', suggestion:'进包件配套消化', staleDate:'2020/12/3', productionDate:'2020/1/7' },
  { code:'205009815', name:'MX-203眉线立铣金刚石刀1/2*20*51.3', dev:'定制', category:'低值', warehouse:'潜江呆滞材料库', stockAtFormation:8, stock:8, plan:'生产留用', unit:'把', ageMonths:58, age:'10个月以上', retention:'≥60%', alert:1, reason:'业务取消呆滞', suggestion:'产品未退市，按分厂需求发放', staleDate:'2021/12/3', productionDate:'2020/11/9' },
  { code:'118000310', name:'冷凝胶垫1780*2160*20mm(异型)', dev:'软体', category:'主材', warehouse:'羊马床垫总厂原材料库', stockAtFormation:40, stock:40, plan:'生产留用', unit:'把', ageMonths:4, age:'≤3个月', retention:'≥60%', alert:1, reason:'供大于需', suggestion:'暂时留用', staleDate:'2026/6/2', productionDate:'2025/10/16' },
  { code:'122015966', name:'45#星海竹炭乳胶1780*2180*20MM', dev:'软体', category:'主材', warehouse:'羊马床垫总厂原材料库', stockAtFormation:4, stock:4, plan:'方案待定', unit:'把', ageMonths:4, age:'≤3个月', retention:'≥60%', alert:1, reason:'供大于需', suggestion:'暂时留用', staleDate:'2026/6/2', productionDate:'-' },
  { code:'105020804', name:'通用沙发玫瑰金色蝴蝶装饰五金把', dev:'软体', category:'辅料', warehouse:'软体材料总库呆滞库', stockAtFormation:41, stock:41, plan:'售后留用', unit:'个', ageMonths:4, age:'≤3个月', retention:'≥60%', alert:1, reason:'供大于需', suggestion:'售后使用', staleDate:'2026/6/2', productionDate:'2025/1/10' },
  { code:'116006173', name:'98032软床床边床尾中纤把40*70*61', dev:'软体', category:'内外架', warehouse:'软体材料总库内架区', stockAtFormation:16, stock:16, plan:'材料替换', unit:'个', ageMonths:4, age:'≤3个月', retention:'≥60%', alert:1, reason:'供大于需', suggestion:'退板式分厂改用', staleDate:'2026/6/2', productionDate:'2025/11/28' },
  { code:'123022293', name:'600768-1-2储物单床体滑抽饰条A-15', dev:'板木', category:'辅料', warehouse:'五金总库呆滞库区', stockAtFormation:1, stock:2, plan:'售后留用', unit:'个', ageMonths:4, age:'≤3个月', retention:'≥60%', alert:1, reason:'12分厂生产退回', suggestion:'售后再留用半年', staleDate:'2026/6/2', productionDate:'2026/2/5' },
  { code:'104004022', name:'867B#松巴樱桃木PVC封边带1.2*28mm', dev:'板木', category:'封边带', warehouse:'二分厂封边带库', stockAtFormation:172.4, stock:200, plan:'材料替换', unit:'米', ageMonths:4, age:'≤3个月', retention:'≥60%', alert:1, reason:'生产节约退库', suggestion:'替换相近颜色格板使用', staleDate:'2026/6/2', productionDate:'2026/2/5' },
  { code:'104006178', name:'0.5mm尤加利染色木把细直把YT', dev:'板木', category:'木皮', warehouse:'五金总库呆滞库区', stockAtFormation:302.85, stock:302.85, plan:'生产留用', unit:'骞虫柟米', ageMonths:37, age:'10个月以上', retention:'≥60%', alert:1, reason:'请购需求未使用把', suggestion:'替换餐桌面板打底使用', staleDate:'2023/9/3', productionDate:'系统已无法查询' },
  { code:'105024943', name:'可调节黑色五金脚把20*40*(105-125)H', dev:'板木', category:'五金', warehouse:'五金总库呆滞库区', stockAtFormation:70, stock:70, plan:'材料替换', unit:'个', ageMonths:11, age:'4-6个月', retention:'≥60%', alert:1, reason:'供大于需', suggestion:'板木分厂替换使用', staleDate:'2025/11/3', productionDate:'系统已无法查询' },
  { code:'105022473', name:'喷砂灰铝横梁L6000*W34.65*D17', dev:'定制', category:'铝材', warehouse:'定制材料呆滞库', stockAtFormation:20, stock:19, plan:'生产留用', unit:'张', ageMonths:35, age:'10个月以上', retention:'≥60%', alert:1, reason:'供大于需', suggestion:'高定物料随订单消化', staleDate:'2023/11/3', productionDate:'2023/7/13' },
  { code:'105008320', name:'T4526-32拉手镀亮络(定制)YT', dev:'定制', category:'五金', warehouse:'1号总库定制呆滞把', stockAtFormation:2806, stock:1882, plan:'采购处理', unit:'个', ageMonths:55, age:'10个月以上', retention:'≥60%', alert:1, reason:'供大于需', suggestion:'采购对接商家打折变卖', staleDate:'2021/12/3', productionDate:'2021/1/4' },
  { code:'105014235', name:'LS1910-160亮不锈钢深咖啡色皮质拉手', dev:'定制', category:'五金', warehouse:'1号总库定制呆滞把', stockAtFormation:572, stock:32, plan:'报废/变卖', unit:'个', ageMonths:39, age:'10个月以上', retention:'<30%', alert:1, reason:'供大于需', suggestion:'申请二折促销处理', staleDate:'2023/3/3', productionDate:'2021/1/25' },
];

const columns = [
  ['factoryName','工厂'],['category','材料类别'],['warehouse','库存地点'],['code','物料编码'],['name','物料名称'],['dev','对应开发'],['reported','核定后总应消耗量'],['stock','现可用库存'],['unit','单位'],['reason','静态原因'],['plan','处理方案类型'],['solutionDepartment','方案制定部门'],['retainedQuantity','留用数量'],['retainedDate','留用时间'],['suggestion','处理意见'],['totalOutbound','总出库量'],['outboundRatio','出库比例'],['retention','留存率'],['alert','警报级别'],['staleDate','呆滞提出时间'],['ageMonths','静态月数'],
] as const;
const detailColumnFormulas: Record<string, string> = {
  reported: VERIFIED_TOTAL_REQUIRED_FORMULA,
  stock: '现可用库存=冻结库存(不可做账库存)+非限制库存(可做账库存)-中转库存(转运库存)',
  outboundRatio: '出库比例 = 总出库量 ÷ 核定后总应消耗量 × 100%',
  retention: '留存率=剩余应消耗量/核定后的总应消耗量*100%',
  ageMonths: '静态月数 = 按静态提出日期计算已完成的完整自然月',
};
const changedDetailColumns = new Set(['reported']);

const menuItems = [
  { label:'我的应用', icon:Grid2X2 }, { label:'分析看板', icon:BarChart3 }, { label:'报表中心', icon:FileText },
  { label:'电商运营', icon:PieChart }, { label:'配置中心', icon:Settings }, { label:'导入导出', icon:Printer },
  { label:'导入', icon:FolderPlus }, { label:'自定义报表配置', icon:SlidersHorizontal },
];


const alertLevels = [6, 3, 2, 1] as const;
const configuredAlertLevels = readAlertLevelConfig();
const alertLevelLabel = (level: number) => configuredAlertLevels[alertLevels.findIndex(value => value === level)]?.level ?? '—';
const alertSeverity = (level: number) => configuredAlertLevels[alertLevels.findIndex(value => value === level)]?.severity ?? '正常';

const useDefaultBands = (key: 'staticMonths' | 'retention') => configuredAlertLevels.every((item, index) => {
  const { min, max, minBoundary, maxBoundary } = item[key];
  const fallback = defaultAlertLevelConfig[index][key];
  return min === fallback.min && max === fallback.max
    && minBoundary === fallback.minBoundary && maxBoundary === fallback.maxBoundary;
});

const defaultAgeBands = useDefaultBands('staticMonths');
const defaultRetentionBands = useDefaultBands('retention');
const ageColumns = defaultAgeBands ? ['≤3个月', '4-6个月', '7-9个月', '10个月以上']
  : configuredAlertLevels.map(item => formatAlertCondition(item.staticMonths, '个月'));
const retentionRows = defaultRetentionBands ? ['<30%', '30-50%', '50-70%', '≥70%']
  : configuredAlertLevels.map(item => formatAlertCondition(item.retention, '%'));

function matchesCondition(value: number, condition: AlertCondition) {
  const { min, max, minBoundary, maxBoundary } = condition;
  return (value > min || (minBoundary === 'closed' && value === min))
    && (value < max || (maxBoundary === 'closed' && value === max));
}

function configuredBand(value: number, key: 'staticMonths' | 'retention') {
  for (let index = configuredAlertLevels.length - 1; index >= 0; index--) {
    if (matchesCondition(value, configuredAlertLevels[index][key])) return index;
  }
  const next = configuredAlertLevels.findIndex(item => value <= item[key].min);
  return next < 0 ? configuredAlertLevels.length - 1 : Math.max(0, next - 1);
}

const otherAgeBand = (months: number) => defaultAgeBands
  ? Number(months > 3) + Number(months > 6) + Number(months > 9)
  : configuredBand(months, 'staticMonths');
const getRetentionBand = (rate: number) => defaultRetentionBands
  ? Number(rate >= 30) + Number(rate >= 50) + Number(rate >= 70)
  : configuredBand(rate, 'retention');

function calculateAlertLevel(plan: string, months: number, retentionBand: number) {
  const rule = findRetentionPlan(plan);
  if (rule) return months > rule.maxMonths ? 1 : 6;
  return months <= 2 ? 6 : alertLevels[Math.max(otherAgeBand(months), retentionBand)];
}

const ANALYSIS_AS_OF = Date.UTC(2026, 5, 30);

const parseMaterialDate = (value?: string) => {
  if (!value || value === '-') return null;
  const parts = value.split(/[\/-]/).map(Number);
  if (parts.length < 3 || parts.some((part) => !Number.isFinite(part))) return null;
  return Date.UTC(parts[0], parts[1] - 1, parts[2]);
};

const monthsSince = (startDate: number, endDate = ANALYSIS_AS_OF) => {
  if (startDate > endDate) return 0;
  const start = new Date(startDate);
  const end = new Date(endDate);
  const monthDelta = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth();
  return Math.max(0, monthDelta - (end.getUTCDate() < start.getUTCDate() ? 1 : 0));
};

const effectiveStaticMonths = (row: MaterialRow) => {
  if (row.plan === '开发新品' || row.plan === '开发特款') {
    const sampleDate = parseMaterialDate(row.expectedSampleDate);
    if (sampleDate !== null) return monthsSince(sampleDate);
  }
  const receivedDate = parseMaterialDate(row.staleDate);
  if (receivedDate !== null) return monthsSince(receivedDate);
  return Math.max(0, row.ageMonths || 0);
};


const normalizedMaterials = materials.map(snapshot => {
  const row: MaterialRow = {
    ...snapshot,
    plan: displayPlan(snapshot.plan),
    reported: calculateRequiredConsumption({
      productionType: snapshot.productionType,
      stock: snapshot.stockAtFormation,
      supplierUnreceived: snapshot.supplierUnreceived,
      selfMadeUnreceived: snapshot.selfMadeUnreceived,
      plannedDemand: snapshot.plannedDemandApproved,
      safetyStock: snapshot.safetyStock,
    }),
  };
  const ageMonths = effectiveStaticMonths(row);
  const rate = row.reported > 0 ? row.stock / row.reported * 100 : 0;
  const retentionBand = getRetentionBand(rate);
  const rule = findRetentionPlan(row.plan);
  const totalOutbound = Math.max(0, row.reported - row.stock);
  const solutionDepartment = departmentGroups.find(group => group.dev === row.dev)?.title.replace('方案制定部门-', '');
  return {
    ...row,
    ageMonths,
    age: rule ? retentionAgeBand(ageMonths, rule) : ageColumns[otherAgeBand(ageMonths)],
    retention: rate.toFixed(2) + '%',
    retentionBand,
    alert: calculateAlertLevel(row.plan, ageMonths, retentionBand),
    factoryName: materialFactory(row),
    solutionDepartment,
    retainedQuantity: rule ? row.stock : 0,
    retainedDate: rule ? row.staleDate : '-',
    totalOutbound,
    outboundRatio: row.reported ? ((totalOutbound / row.reported) * 100).toFixed(2) + '%' : '-',
  };
});
const otherPlans = [...new Set(normalizedMaterials.map(row => row.plan))].filter(plan => !findRetentionPlan(plan));
type AnalysisRow = typeof normalizedMaterials[number];

function AlertBadge({ level }: { level: number }) {
  return <span className={'alert-badge alert-' + level}><i />{alertLevelLabel(level)} · {alertSeverity(level)}</span>;
}

function MatrixView({ rows, ages, groupName, plan, onSelect }: {
  rows: AnalysisRow[];
  ages: readonly string[];
  groupName: string;
  plan?: string;
  onSelect: (rows: AnalysisRow[], context: string) => void;
}) {
  const cells = retentionRows.map((_, index) => ages.map(age => rows.filter(row => row.retentionBand === index && row.age === age)));
  const columnTotals = ages.map((_, index) => cells.reduce((sum, row) => sum + row[index].length, 0));
  const tableName = [groupName, plan].filter(Boolean).join(' · ');
  return <div className="matrix-scroll"><table className="risk-matrix" aria-label={tableName}>
    <thead>
      {plan && <tr className="analysis-matrix-plan"><th colSpan={ages.length + 2}>{plan}</th></tr>}
      <tr><th scope="col" className="matrix-axis-heading">留存率/静态月数</th>{ages.map(age => <th scope="col" key={age}>{age}</th>)}<th scope="col">物料总数</th></tr>
    </thead>
    <tbody>{cells.map((row, index) => <tr key={index}>
      <th scope="row">{retentionRows[index]}</th>
      {row.map((materials, ageIndex) => {
        const level = materials.reduce((highest, material) => Math.min(highest, material.alert), 6);
        const context = [tableName, retentionRows[index], ages[ageIndex]].join(' · ');
        return <td key={ageIndex}>{materials.length
          ? <button type="button" className={'matrix-alert-level-' + level} aria-label={context + ' · ' + materials.length + ' 条'} onClick={() => onSelect(materials, context)}>{number.format(materials.length)}</button>
          : 0}</td>;
      })}
      <td className="matrix-total">{number.format(row.reduce((sum, materials) => sum + materials.length, 0))}</td>
    </tr>)}</tbody>
    <tfoot><tr><th scope="row">合计</th>{columnTotals.map((total, index) => <td key={index}>{number.format(total)}</td>)}<td>{number.format(rows.length)}</td></tr></tfoot>
  </table></div>;
}

function AlertStandard() {
  return <aside className="analysis-standard-panel" aria-label="警报标准">
    <h3>警报标准</h3>
    <table className="latest-standard-table">
      <thead><tr><th>留存率</th><th>静态月数</th><th>警报级别</th><th>风险度</th></tr></thead>
      <tbody>{retentionRows.map((retention, index) => {
        const level = alertLevels[index];
        return <tr key={retention} className={'standard-level-' + level}>
          <td>{retention}</td>
          <td>{ageColumns[index]}</td>
          <td>{alertLevelLabel(level)}</td>
          <td>{configuredAlertLevels[index].severity}</td>
        </tr>;
      })}</tbody>
    </table>
    <p className="analysis-standard-note">新增静态物料前2个月为缓冲期，从第3个月开始计算。开发新品、开发特款按预计打样完成时间起算，跨区间时按风险较高的级别展示。</p>
  </aside>;
}

function RetentionAlertStandard() {
  return <aside className="analysis-standard-panel retention-standard-panel" aria-label="留用警报标准">
    <h3>警报标准</h3>
    {retentionPlans.map(plan => <section key={plan.name}>
      <h4>{plan.name}</h4>
      <table>
        <thead><tr><th>静态月数</th><th>警报级别</th><th>严重度</th></tr></thead>
        <tbody>
          <tr><td>≤{plan.maxMonths}个月</td><td>—</td><td>正常</td></tr>
          <tr className="standard-level-1"><td>&gt;{plan.maxMonths}个月</td><td>1级</td><td>高危</td></tr>
        </tbody>
      </table>
    </section>)}
  </aside>;
}

type StaticMaterialProps = { embedded?: boolean };

export default function StaticMaterialTrackingAnalysis({ embedded = false }: StaticMaterialProps) {
  const [view, setView] = useState<'overview' | 'alerts' | 'details'>('alerts');
  const [scope, setScope] = useState<AlertScope>('retention');
  const [draft, setDraft] = useState<Filters>(blankFilters);
  const [applied, setApplied] = useState<Filters>(blankFilters);
  const [detail, setDetail] = useState<{ rows: AnalysisRow[]; context: string } | null>(null);
  const [drawerRow, setDrawerRow] = useState<MaterialRow | null>(null);
  const [columnMenu, setColumnMenu] = useState(false);
  const [retentionMenu, setRetentionMenu] = useState(false);
  const [visibleColumns, setVisibleColumns] = useState(() => new Set(columns.map(([key]) => key)));
  const [page, setPage] = useState(1);
  const [toast, setToast] = useState('');
  const [analysisMenuOpen, setAnalysisMenuOpen] = useState(false);
  const [reportMenuOpen, setReportMenuOpen] = useState(false);

  const isRetention = scope === 'retention';
  const plans = view === 'alerts'
    ? isRetention ? retentionPlans.map(rule => rule.name) : otherPlans
    : [...new Set(normalizedMaterials.map(row => row.plan))];
  const filterScope: AlertScope = view === 'alerts' ? scope : findRetentionPlan(draft.plan) ? 'retention' : 'other';
  const shownLevels = isRetention ? [1, 6] : [1, 2, 3, 6];
  const matchingRows = useMemo(() => normalizedMaterials.filter(row =>
    (!applied.factory || row.factoryName === applied.factory)
    && (!applied.plan || row.plan === applied.plan)
    && (!applied.age || row.age === applied.age)
    && (!applied.retention.length || applied.retention.includes(retentionRows[row.retentionBand]))
  ), [applied]);
  const alertRows = normalizedMaterials.filter(row =>
    (!applied.factory || row.factoryName === applied.factory)
    && (!applied.plan || row.plan === applied.plan)
    && (!applied.age || row.age === applied.age)
    && (scope === 'retention' || !applied.retention.length || applied.retention.includes(retentionRows[row.retentionBand]))
  );
  const filteredRows = alertRows.filter(row => Boolean(findRetentionPlan(row.plan)) === (scope === 'retention'));
  const retentionPlanTotals = retentionPlans.map(plan => {
    const rows = filteredRows.filter(row => row.plan === plan.name);
    return {
      ...plan,
      total: rows.length,
      normal: rows.filter(row => row.ageMonths <= plan.maxMonths).length,
      highRisk: rows.filter(row => row.ageMonths > plan.maxMonths).length,
    };
  });
  const retentionTableRows = departmentGroups.flatMap(group => retentionPlans
    .filter(rule => !applied.plan || rule.name === applied.plan)
    .map(rule => {
      const rows = filteredRows.filter(row => (!group.dev || row.dev === group.dev) && row.plan === rule.name);
      const normal = rows.filter(row => row.ageMonths <= rule.maxMonths);
      const highRisk = rows.filter(row => row.ageMonths > rule.maxMonths);
      return { department: group.title, plan: rule.name, rule, rows, normal, highRisk };
    }));
  const otherPlanColumns = [...new Set(matchingRows
    .filter(row => !findRetentionPlan(row.plan))
    .map(row => row.plan))];
  const overviewPlanColumns = [...new Set(normalizedMaterials.map(row => row.plan))].map(name => ({ name }));
  const overviewDepartments = departmentGroups.map(group => {
    const rows = matchingRows.filter(row => !group.dev || row.dev === group.dev);
    const alertRows = [1, 2, 3, 6].map(level => ({
      level,
      counts: overviewPlanColumns.map(plan => rows.filter(row => row.alert === level && row.plan === plan.name).length),
    }));
    const totals = overviewPlanColumns.map(plan => rows.filter(row => row.plan === plan.name).length);
    return { ...group, rows, alertRows, totals, total: rows.length };
  });
  const pageSize = 6;
  const detailRows = detail?.rows ?? matchingRows;
  const pageCount = Math.max(1, Math.ceil(detailRows.length / pageSize));
  const pageRows = detailRows.slice((page - 1) * pageSize, page * pageSize);

  const switchScope = (next: AlertScope) => {
    if (next === scope) return;
    setScope(next);
    setDraft(current => ({ ...current, age: '', plan: '' }));
    setApplied(current => ({ ...current, age: '', plan: '' }));
    setRetentionMenu(false);
    setDetail(null);
    setView('alerts');
  };

  const openDetails = (rows: AnalysisRow[], context: string) => {
    setRetentionMenu(false);
    setColumnMenu(false);
    setPage(1);
    setDetail({ rows, context });
    setView('details');
  };

  const closeDetails = () => {
    setColumnMenu(false);
    setDetail(null);
    setPage(1);
    setView('alerts');
  };
  const toggleRetention = (value: string) => setDraft(current => ({
    ...current, retention: current.retention.includes(value)
      ? current.retention.filter(item => item !== value) : [...current.retention, value],
  }));
  const showToast = (message: string) => { setToast(message); window.setTimeout(() => setToast(''), 2200); };
  const toggleColumn = (key: typeof columns[number][0]) => setVisibleColumns(current => {
    const next = new Set(current);
    if (next.has(key)) {
      if (next.size > 1) next.delete(key);
    } else {
      next.add(key);
    }
    return next;
  });

  return <div className={'ioc-shell material-analysis ' + (embedded ? 'material-analysis-embedded' : '')}>
    <header className="topbar">
      <div className="brand"><span className="brand-latin">QUANU</span><span>全友</span></div>
      <div className="topbar-main"><div className="breadcrumb"><Menu size={16}/><b>IOC运营平台</b><span>·</span><strong>报表中心</strong><span>·</span><b>静态材料处理跟踪分析</b></div><div className="user-area"><UserRound size={15}/><span>王俊励</span><ChevronDown size={14}/></div></div>
    </header>
    <div className="workspace">
    <aside className="sidebar" aria-label="IOC 导航"><div className="platform-title">IOC运营平台</div><nav>{menuItems.map(({ label, icon: Icon }) => <button type='button' key={label} className="nav-item" onClick={() => { if (label === '分析看板') { setAnalysisMenuOpen((value) => !value); setReportMenuOpen(false); } if (label === '报表中心') { setReportMenuOpen((value) => !value); setAnalysisMenuOpen(false); } }}><Icon size={17}/><span>{label}</span></button>)}</nav>{analysisMenuOpen && <div className='ioc-sidebar-menu'><h3>分析看板</h3><div className='ioc-sidebar-menu-list'><button type='button' className='selected'>静态材料处理跟踪分析</button></div></div>}{reportMenuOpen && <div className='ioc-sidebar-menu'><h3>定制</h3><div className='ioc-sidebar-menu-list'><button type='button' onClick={() => window.location.assign('/prototypes/order-track-report')}>订单跟踪报表</button><button type='button' onClick={() => window.location.assign('/prototypes/order-track-report?report=custom-sales')}>定制接单打款销售统计报表</button></div></div>}</aside>
      <main className="main-area">
        <div className="tabbar"><span className="tab-close"><X size={14}/></span><span className="active-tab">静态材料处理跟踪分析<X size={12} /></span></div>
        <div className="analysis-content">


          <section className="filter-strip analysis-alert-filters" aria-label="全局筛选">
            <label><span>处理方案</span><select value={draft.plan} onChange={event => {
              const plan = event.target.value;
              setDraft(current => ({
                ...current, plan, age: ageOptions(plan, filterScope, ageColumns).includes(current.age) ? current.age : '',
              }));
            }}><option value="">全部</option>{plans.map(plan => <option key={plan}>{plan}</option>)}</select></label>
            <label><span>工厂</span><select value={draft.factory} onChange={event => setDraft(current => ({ ...current, factory: event.target.value }))}>
              <option value="">全部</option>{factoryStats.map(item => <option key={item.name}>{item.name}</option>)}
            </select></label>
            <label><span>静态月数</span><select value={draft.age} onChange={event => setDraft(current => ({ ...current, age: event.target.value }))}>
              <option value="">全部</option>{ageOptions(draft.plan, filterScope, ageColumns).map(age => <option key={age}>{age}</option>)}
            </select></label>
            {!(view === 'alerts' && isRetention) && <div className="filter-field retention-filter">
              <span>留存率</span><div className="multi-select">
                <button type="button" className="multi-select-trigger" aria-label="留存率" aria-expanded={retentionMenu} onClick={() => setRetentionMenu(value => !value)}>
                  {draft.retention.length ? '已选' + draft.retention.length + '项' : '全部'}<ChevronDown size={13}/>
                </button>
                {retentionMenu && <div className="multi-select-menu">
                  {retentionRows.map(item => <label key={item}><input type="checkbox" checked={draft.retention.includes(item)} onChange={() => toggleRetention(item)}/><span>{item}</span></label>)}
                  <button type="button" className="multi-select-clear" onClick={() => setDraft(current => ({ ...current, retention: [] }))}>清空选择</button>
                </div>}
              </div>
            </div>}
            <div className="filter-buttons">
              <button type="button" className="text-button" onClick={() => {
                setDraft(blankFilters); setApplied(blankFilters); setRetentionMenu(false); closeDetails();
              }}>重置</button>
              <button type="button" className="primary-button" onClick={() => {
                setApplied(draft); setRetentionMenu(false); closeDetails();
              }}><Search size={14}/>查询</button>
            </div>
          </section>

          <div className="view-tabs dashboard-view-tabs">
            <nav aria-label="分析看板页签">
              <button type="button" className={view === 'overview' ? 'active' : ''} aria-pressed={view === 'overview'} onClick={() => { closeDetails(); setView('overview'); }}><BarChart3 size={15}/>总览</button>
              <button type="button" className={view === 'alerts' ? 'active' : ''} aria-pressed={view === 'alerts'} onClick={() => { closeDetails(); setView('alerts'); }}><ShieldAlert size={15}/>警报分析</button>
              <button type="button" className={view === 'details' ? 'active' : ''} aria-pressed={view === 'details'} onClick={() => { setDetail({ rows: matchingRows, context: '当前筛选结果' }); setPage(1); setView('details'); }}><FileSearch size={15}/>明细</button>
              <span className="view-tabs-meta">数据口径：最新数据 · 按工厂物料编码计数</span>
            </nav>
          </div>

          <div className="view-content alert-view-content">
            {view === 'overview' && <div className="overview-summary-table-panel">
              <div className="analysis-alert-summary">
                <div className="all-alert-summary"><span>物料总数</span><strong>{number.format(matchingRows.length)}</strong></div>
                {[1, 2, 3, 6].map(level => <div key={level} className={'level-' + level}><span>{alertLevelLabel(level)} {alertSeverity(level)}</span><strong>{number.format(matchingRows.filter(row => row.alert === level).length)}</strong></div>)}
              </div>
              <div className="overview-summary-grid">
                {overviewDepartments.map(group => <section className="overview-summary-table" key={group.dev || 'all'}>
                  <header><strong>{group.title}</strong><span>物料涉及方案总数 {number.format(group.total)}</span></header>
                  <div className="overview-table-scroll"><table>
                    <thead><tr><th>警报级别</th>{overviewPlanColumns.map(plan => <th key={plan.name}>{plan.name}</th>)}<th>总计</th><th>比重</th></tr></thead>
                    <tbody>
                      {[6, 3, 2, 1].map(level => {
                        const row = group.alertRows.find(item => item.level === level)!;
                        const rowTotal = row.counts.reduce((sum, count) => sum + count, 0);
                        return <tr className={'overview-alert-row level-row-' + level} key={level}>
                          <th><span className={'overview-level level-' + level}>{alertLevelLabel(level)}</span></th>
                          {row.counts.map((count, index) => <td key={overviewPlanColumns[index].name}>{count ? <button type="button" onClick={() => openDetails(group.rows.filter(item => item.alert === level && item.plan === overviewPlanColumns[index].name), `${group.title} · ${alertLevelLabel(level)} · ${overviewPlanColumns[index].name}`)}>{number.format(count)}</button> : 0}</td>)}
                          <td>{number.format(rowTotal)}</td><td>{group.total ? ((rowTotal / group.total) * 100).toFixed(1) + '%' : '0.0%'}</td>
                        </tr>;
                      })}
                      <tr className="overview-grand-total"><th>合计</th>{group.totals.map((count, index) => <td key={overviewPlanColumns[index].name}>{number.format(count)}</td>)}<td>{number.format(group.total)}</td><td>{group.total ? '100.0%' : '0.0%'}</td></tr>
                      <tr className="overview-share-row"><th>占比</th>{group.totals.map((count, index) => <td key={overviewPlanColumns[index].name}>{group.total ? ((count / group.total) * 100).toFixed(1) + '%' : '0.0%'}</td>)}<td>-</td><td>-</td></tr>
                    </tbody>
                  </table></div>
                </section>)}
              </div>
            </div>}

            {view === 'alerts' && <div className="analysis-grid-view">
              <div className="analysis-alert-summary" aria-live="polite">
                <span className="alert-scope-label">处理方案</span>
                <div className="analysis-filter-buttons alert-scope-switch" role="group" aria-label="警报分析范围">
                  <button type="button" className={isRetention ? 'active' : ''} aria-pressed={isRetention} onClick={() => switchScope('retention')}>留用</button>
                  <button type="button" className={!isRetention ? 'active' : ''} aria-pressed={!isRetention} onClick={() => switchScope('other')}>其它</button>
                </div>
                <div className="all-alert-summary"><span>全部</span><strong>{number.format(filteredRows.length)}</strong></div>
                {isRetention
                  ? retentionPlanTotals.map(plan => <div key={plan.name} className="retention-plan-stat">
                      <span>{plan.name}</span><strong>{number.format(plan.total)}</strong>
                      <small><span>正常 {number.format(plan.normal)}</span><span>1级高危 {number.format(plan.highRisk)}</span></small>
                    </div>)
                  : shownLevels.map(level => <div key={level} className={'level-' + level}>
                  <span>{alertLevelLabel(level)} {alertSeverity(level)}</span>
                  <strong>{number.format(filteredRows.filter(row => row.alert === level).length)}</strong>
                </div>)}
              </div>
              {isRetention ? <div className="analysis-grid-layout">
                <div className="retention-summary-grid">
                  {departmentGroups.map(group => {
                    const rows = retentionTableRows.filter(row => row.department === group.title);
                    const planCount = rows.find(row => row.plan === retentionPlans[0].name)?.rows.length ?? 0;
                    const afterSalesCount = rows.find(row => row.plan === retentionPlans[1].name)?.rows.length ?? 0;
                    const totalCount = planCount + afterSalesCount;
                    return <section className="panel analysis-matrix-card retention-summary-card" key={group.dev || 'all'}>
                      <header>
                        <strong>{group.title}</strong>
                        <div className="retention-card-counts">
                          <span className="retention-card-total">物料总数 <b>{number.format(totalCount)}</b></span>
                          <span className="retention-card-breakdown">计划留用 <b>{number.format(planCount)}</b></span>
                          <span className="retention-card-breakdown">售后留用 <b>{number.format(afterSalesCount)}</b></span>
                        </div>
                      </header>
                      <div className="retention-plan-tables">
                        {retentionPlans.map(plan => {
                          const row = rows.find(item => item.plan === plan.name);
                          const normalRows = row?.normal ?? [];
                          const highRiskRows = row?.highRisk ?? [];
                          const planTotal = normalRows.length + highRiskRows.length;
                          return <section className="retention-plan-table" key={plan.name}>
                            <h4>{plan.name}</h4>
                            <div className="alert-table-scroll"><table className="alert-summary-table">
                              <thead><tr><th>警报级别</th><th>静态月数</th><th>物料数量</th></tr></thead>
                              <tbody>
                                <tr><td>正常</td><td>≤{plan.maxMonths}个月</td><td>{normalRows.length ? <button type="button" onClick={() => openDetails(normalRows, group.title + ' · ' + plan.name + ' · 正常 · ≤' + plan.maxMonths + '个月')}>{number.format(normalRows.length)}</button> : 0}</td></tr>
                                <tr className={highRiskRows.length ? 'retention-high-risk' : ''}><td>1级高危</td><td>&gt;{plan.maxMonths}个月</td><td>{highRiskRows.length ? <button type="button" onClick={() => openDetails(highRiskRows, group.title + ' · ' + plan.name + ' · 1级高危 · >' + plan.maxMonths + '个月')}>{number.format(highRiskRows.length)}</button> : 0}</td></tr>
                              </tbody>
                              <tfoot><tr className="alert-summary-total"><th colSpan={2}>合计</th><td>{number.format(planTotal)}</td></tr></tfoot>
                            </table></div>
                          </section>;
                        })}
                      </div>
                    </section>;
                  })}
                </div>
                <RetentionAlertStandard/>
              </div> : <div className="analysis-grid-layout">
                <div className="analysis-matrix-grid">
                  {departmentGroups.map(group => {
                    const groupRows = alertRows.filter(row => !findRetentionPlan(row.plan) && (!group.dev || row.dev === group.dev));
                    return <section className="panel analysis-matrix-card" key={group.dev || 'all'}>
                      <header><strong>{group.title}</strong><span>物料总数 {number.format(groupRows.length)}</span></header>
                      <MatrixView rows={groupRows} ages={ageColumns} groupName={group.title}
                        onSelect={(selected, context) => openDetails(selected, context)}/>
                    </section>;
                  })}
                </div>
                <AlertStandard/>
              </div>}
            </div>}

            {view === 'details' && (
              <div className="details-view">
                <section className="detail-toolbar">
                  <div>
                    <strong>材料明细</strong>
                    <span>共 {number.format(detailRows.length)} 项</span>
                    <em>{detail?.context ?? '当前筛选结果'}</em>
                  </div>
                  <div className="toolbar-actions"><button type="button" className="ghost-button" onClick={closeDetails}><ChevronLeft size={14}/>返回警报分析</button>
                    <div className="column-control">
                      <button type="button" className="ghost-button" onClick={() => setColumnMenu(!columnMenu)}>
                        <Columns3 size={14}/>列设置
                      </button>
                      {columnMenu && <div className="column-popover">
                        <header><strong>显示字段</strong><button type="button" onClick={() => setColumnMenu(false)}><X size={14}/></button></header>
                        {columns.map(([key,label]) => <label key={key}><input type="checkbox" checked={visibleColumns.has(key)} onChange={() => toggleColumn(key)}/><span>{label}</span></label>)}
                      </div>}
                    </div>
                    <button type="button" className="primary-button" onClick={() => showToast('已生成当前筛选条件的导出任务')}><Download size={14}/>导出</button>
                  </div>
                </section>
                <section className="detail-table-panel">
                  <div className="detail-table-scroll">
                    <table>
                      <thead><tr>{columns.filter(([key]) => visibleColumns.has(key)).map(([key,label]) => <th key={key} className={detailColumnFormulas[key] ? 'formula-column' : undefined}><span className="static-analysis-formula-header"><span>{label}</span>{changedDetailColumns.has(key) && <span className="static-report-new-badge" style={{ backgroundColor:'#2878c8' }}>变更</span>}{detailColumnFormulas[key] && <FormulaHelp label={label} formula={detailColumnFormulas[key]} variant="analysis"/>}</span></th>)}</tr></thead>
                      <tbody>
                        {pageRows.length ? pageRows.map((row) => (
                          <tr key={row.code} onDoubleClick={() => setDrawerRow(row)}>
                            {columns.filter(([key]) => visibleColumns.has(key)).map(([key]) => {
                              const raw = row[key as keyof MaterialRow];
                              const value = typeof raw === 'number' && !['alert','ageMonths'].includes(key) ? number.format(raw) : raw;
                              return <td key={key} title={String(value)}>{key === 'alert' ? <AlertBadge level={Number(raw)}/> : value}</td>;
                            })}
                          </tr>
                        )) : (
                          <tr><td colSpan={visibleColumns.size} className="empty-state"><FileSearch size={32}/><strong>未找到匹配材料</strong><p>请调整筛选条件后重新查询</p><button type="button" onClick={closeDetails}>返回警报分析</button></td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  <footer className="pagination">
                    <span>第 {page} / {pageCount} 项</span>
                    <button type="button" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1,value-1))}><ChevronLeft size={15}/></button>
                    {Array.from({length:pageCount},(_,index) => index+1).map((item) => <button type="button" className={page === item ? 'current' : ''} key={item} onClick={() => setPage(item)}>{item}</button>)}
                    <button type="button" disabled={page >= pageCount} onClick={() => setPage((value) => Math.min(pageCount,value+1))}><ChevronRight size={15}/></button>
                  </footer>
                </section>
              </div>
            )}

          </div>
        </div>
      </main>
    </div>

    <div className="watermark-layer" aria-hidden="true">{Array.from({length:90},(_,index) => <span key={index}>QY-00260959　王俊励　2026-07-30</span>)}</div>
    {drawerRow && <div className="drawer-backdrop" onMouseDown={(event) => {if(event.target === event.currentTarget) setDrawerRow(null);}}><aside className="detail-drawer" aria-label="材料详情"><header><div><span>材料详情</span><strong>{drawerRow.code}</strong></div><button type="button" onClick={() => setDrawerRow(null)} aria-label="关闭"><X size={18}/></button></header><section className="drawer-identity"><div><Boxes size={22}/></div><span><strong>{drawerRow.name}</strong><p>{drawerRow.dev} · {drawerRow.category} · {drawerRow.plan}</p></span><AlertBadge level={drawerRow.alert}/></section><section><h3>库存与风险</h3><dl><div><dt>提报呆滞时数据</dt><dd>{number.format(drawerRow.reported)} {drawerRow.unit}</dd></div><div><dt>现库存数量</dt><dd>{number.format(drawerRow.stock)} {drawerRow.unit}</dd></div><div><dt>静态月数</dt><dd>{drawerRow.ageMonths} 个月（{drawerRow.age}）</dd></div><div><dt>留存率</dt><dd>{drawerRow.retention}</dd></div><div className="wide"><dt>库存地点</dt><dd>{drawerRow.warehouse}</dd></div></dl></section><section><h3>处置事实</h3><dl><div><dt>静态原因</dt><dd>{drawerRow.reason}</dd></div><div><dt>呆滞提出时间</dt><dd>{drawerRow.staleDate}</dd></div><div className="wide"><dt>处理意见</dt><dd>{drawerRow.suggestion}</dd></div><div className="wide"><dt>材料生产日期</dt><dd>{drawerRow.productionDate}</dd></div></dl></section><footer><button type="button" className="ghost-button" onClick={() => setDrawerRow(null)}>关闭</button><button type="button" className="primary-button" onClick={() => showToast('复制物料编码')}>复制物料编码</button></footer></aside></div>}
    {toast && <div className="toast" role="status">{toast}</div>}
  </div>;
}
