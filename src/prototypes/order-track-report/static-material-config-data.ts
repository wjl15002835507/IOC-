export type StaticConfigType = 'solution' | 'reason';
export type StaticMaterialType = 'static' | 'electromechanical' | 'low-consumption';
export type StaticConfigItem = { id: number; name: string; enabled: boolean; createdAt: string; createdBy: string };
export type StaticMaterialConfigData = Record<StaticConfigType, Record<StaticMaterialType, StaticConfigItem[]>> & { responsibility: StaticConfigItem[] };
export type AlertConditionBoundary = 'open' | 'closed';
export type AlertConditionOperator = 'range';
export type AlertCondition = { operator: AlertConditionOperator; min: number; max: number; minBoundary: AlertConditionBoundary; maxBoundary: AlertConditionBoundary };
export type AlertLevelConfigItem = { id: number; retention: AlertCondition; staticMonths: AlertCondition; level: string; severity: string };
export type RetentionAlertConfigItem = { plan: '计划留用' | '售后留用'; maxNormalMonths: number };

export const STATIC_MATERIAL_CONFIG_STORAGE_KEY = 'ioc-static-material-config';
export const ALERT_LEVEL_CONFIG_STORAGE_KEY = 'ioc-alert-level-config';
export const RETENTION_ALERT_CONFIG_STORAGE_KEY = 'ioc-retention-alert-config';
export const SOLUTION_IMPORT_RESTRICTION_STORAGE_KEY = 'ioc-solution-import-restrictions';

export type SolutionImportRestrictions = Record<StaticMaterialType, boolean>;
export const defaultSolutionImportRestrictions: SolutionImportRestrictions = {
  static: false,
  electromechanical: false,
  'low-consumption': false,
};

export const readSolutionImportRestrictions = (): SolutionImportRestrictions => {
  if (typeof window === 'undefined') return { ...defaultSolutionImportRestrictions };
  try {
    const stored = window.localStorage.getItem(SOLUTION_IMPORT_RESTRICTION_STORAGE_KEY);
    if (!stored) return { ...defaultSolutionImportRestrictions };
    const parsed = JSON.parse(stored) as Partial<SolutionImportRestrictions>;
    return {
      static: parsed.static === true,
      electromechanical: parsed.electromechanical === true,
      'low-consumption': parsed['low-consumption'] === true,
    };
  } catch {
    return { ...defaultSolutionImportRestrictions };
  }
};

export const saveSolutionImportRestrictions = (value: SolutionImportRestrictions) => {
  if (typeof window !== 'undefined') window.localStorage.setItem(SOLUTION_IMPORT_RESTRICTION_STORAGE_KEY, JSON.stringify(value));
};

const makeItems = (names: string[]): StaticConfigItem[] => names.map((name, index) => ({
  id: index + 1,
  name,
  enabled: true,
  createdAt: '2026-08-14 09:00',
  createdBy: '王俊杰',
}));

export const defaultStaticMaterialConfig: StaticMaterialConfigData = {
  solution: {
    static: makeItems(['生产留用', '售后留用', '材料替换', '暂时留存', '采购退货', '报废变卖', '开发新品', '开发特款']),
    electromechanical: makeItems(['生产留用']),
    'low-consumption': [],
  },
  reason: {
    static: makeItems(['采购大于需求', '计划大于需求', '样品采购', '首批采购', '起订量采购', '停单扣款', '报废拆件', '材料退回', '物料替换', '分厂需求', '计划取消', '业务调整', '设备报废', '常规备料', '战略备料', '专项备料']),
    electromechanical: makeItems(['业务调整', '设备报废', '起订量采购', '物料替换', '材料退回']),
    'low-consumption': [],
  },
  responsibility: makeItems(['采购二部', '采购一部', '板木工艺部', '板木设计部', '订单技术部', '定制工程设计部', '定制设计部', '床垫开发部', '电商开发部', '软体工艺部', '软体开发部', '监察部', '内控部', '八分厂', '备料分厂', '二分厂', '六分厂', '十二分厂', '实木八厂', '实木六厂', '实木七厂', '实木三厂', '实木五厂', '定制八厂', '定制橱柜二厂', '定制九厂', '定制六厂', '定制门板二厂', '定制门板一厂', '定制七厂', '定制十厂', '定制五A厂', '定制五B厂', '潜江定制厂', '潜江沙发厂', '清丰定制厂', '清丰沙发厂', '绷皮厂', '床垫厂', '功能沙发厂', '软床厂', '软床二厂', '沙发八厂', '沙发二厂', '沙发九厂', '沙发六厂', '沙发七厂', '沙发五厂', '沙发一厂', '材料管理部', '机电工程部', '计划管理部', '技改车间', '压贴二厂', '压贴三厂']),
};

export const defaultAlertLevelConfig: AlertLevelConfigItem[] = [
  { id: 1, retention: { operator: 'range', min: 0, max: 30, minBoundary: 'open', maxBoundary: 'open' }, staticMonths: { operator: 'range', min: 0, max: 3, minBoundary: 'open', maxBoundary: 'open' }, level: '-', severity: '正常' },
  { id: 2, retention: { operator: 'range', min: 30, max: 50, minBoundary: 'open', maxBoundary: 'open' }, staticMonths: { operator: 'range', min: 3, max: 6, minBoundary: 'open', maxBoundary: 'open' }, level: '3级', severity: '预警' },
  { id: 3, retention: { operator: 'range', min: 50, max: 70, minBoundary: 'open', maxBoundary: 'open' }, staticMonths: { operator: 'range', min: 6, max: 9, minBoundary: 'open', maxBoundary: 'open' }, level: '2级', severity: '警告' },
  { id: 4, retention: { operator: 'range', min: 70, max: 100, minBoundary: 'open', maxBoundary: 'open' }, staticMonths: { operator: 'range', min: 9, max: 120, minBoundary: 'open', maxBoundary: 'open' }, level: '1级', severity: '高危' },
];

export const defaultRetentionAlertConfig: RetentionAlertConfigItem[] = [
  { plan: '计划留用', maxNormalMonths: 12 },
  { plan: '售后留用', maxNormalMonths: 36 },
];

const cloneDefaultConfig = () => JSON.parse(JSON.stringify(defaultStaticMaterialConfig)) as StaticMaterialConfigData;

export const readStaticMaterialConfig = (): StaticMaterialConfigData => {
  if (typeof window === 'undefined') return cloneDefaultConfig();
  try {
    const stored = window.localStorage.getItem(STATIC_MATERIAL_CONFIG_STORAGE_KEY);
    if (!stored) return cloneDefaultConfig();
    const parsed = JSON.parse(stored) as StaticMaterialConfigData;
    if (!parsed?.solution?.static || !parsed?.solution?.electromechanical || !parsed?.reason?.static || !parsed?.reason?.electromechanical) return cloneDefaultConfig();
    parsed.solution['low-consumption'] ??= [];
    parsed.reason['low-consumption'] ??= [];
    if (!Array.isArray(parsed.responsibility)) parsed.responsibility = defaultStaticMaterialConfig.responsibility.map(item => ({ ...item }));
    // Keep existing browser data while adding newly released system options.
    if (!parsed.solution.static.some(item => item.name === '暂时留存')) {
      parsed.solution.static.splice(3, 0, { id: Date.now(), name: '暂时留存', enabled: true, createdAt: '2026-08-20 09:00', createdBy: '系统' });
    }
    return parsed;
  } catch {
    return cloneDefaultConfig();
  }
};

export const saveStaticMaterialConfig = (data: StaticMaterialConfigData) => {
  if (typeof window !== 'undefined') window.localStorage.setItem(STATIC_MATERIAL_CONFIG_STORAGE_KEY, JSON.stringify(data));
};

export const readAlertLevelConfig = (): AlertLevelConfigItem[] => {
  if (typeof window === 'undefined') return defaultAlertLevelConfig.map(item => ({ ...item }));
  try {
    const stored = window.localStorage.getItem(ALERT_LEVEL_CONFIG_STORAGE_KEY);
    if (!stored) return defaultAlertLevelConfig.map(item => ({ ...item }));
    const parsed = JSON.parse(stored) as AlertLevelConfigItem[];
    if (!Array.isArray(parsed) || parsed.length !== 4) {
      return defaultAlertLevelConfig.map(item => ({ ...item }));
    }
    return parsed.map((item, index) => {
      const source = item && typeof item === 'object' ? item : defaultAlertLevelConfig[index];
      return {
        ...defaultAlertLevelConfig[index],
        ...source,
        retention: normalizeAlertCondition(source.retention, defaultAlertLevelConfig[index].retention),
        staticMonths: normalizeAlertCondition(source.staticMonths, defaultAlertLevelConfig[index].staticMonths),
      };
    });
  } catch {
    return defaultAlertLevelConfig.map(item => ({ ...item }));
  }
};

export const normalizeAlertCondition = (value: unknown, fallback: AlertCondition): AlertCondition => {
  if (value && typeof value === 'object') {
    const candidate = value as Partial<AlertCondition>;
    const boundary = String((candidate as { boundary?: unknown }).boundary || '');
    const minBoundary = String((candidate as { minBoundary?: unknown }).minBoundary || '');
    const maxBoundary = String((candidate as { maxBoundary?: unknown }).maxBoundary || '');
    if (Number.isFinite(Number(candidate.min)) && Number.isFinite(Number(candidate.max)) && ['open', 'closed'].includes(minBoundary) && ['open', 'closed'].includes(maxBoundary)) {
      return {
        operator: 'range',
        min: Number(candidate.min),
        max: Number(candidate.max),
        minBoundary: minBoundary as AlertConditionBoundary,
        maxBoundary: maxBoundary as AlertConditionBoundary,
      };
    }
    if (Number.isFinite(Number(candidate.min)) && Number.isFinite(Number(candidate.max)) && ['open', 'closed'].includes(boundary)) {
      return {
        operator: 'range',
        min: Number(candidate.min),
        max: Number(candidate.max),
        minBoundary: boundary as AlertConditionBoundary,
        maxBoundary: boundary as AlertConditionBoundary,
      };
    }
    if (Number.isFinite(Number(candidate.min)) && ['lt', 'lte', 'between', 'gte', 'gt'].includes(String(candidate.operator))) {
      const min = String(candidate.operator) === 'lt' || String(candidate.operator) === 'lte' ? fallback.min : Number(candidate.min);
      const max = String(candidate.operator) === 'lt' || String(candidate.operator) === 'lte' ? Number(candidate.min) : (Number.isFinite(Number(candidate.max)) ? Number(candidate.max) : fallback.max);
      const operator = String(candidate.operator);
      return {
        operator: 'range',
        min,
        max,
        minBoundary: operator === 'gte' ? 'closed' : 'open',
        maxBoundary: operator === 'lte' ? 'closed' : 'open',
      };
    }
  }
  if (typeof value === 'string') {
    const numbers = value.match(/\d+(?:\.\d+)?/g)?.map(Number) || [];
    if (numbers.length >= 2) return { operator: 'range', min: numbers[0], max: numbers[1], minBoundary: value.includes('[') ? 'closed' : 'open', maxBoundary: value.includes(']') ? 'closed' : 'open' };
    if ((value.includes('<') && !value.includes('≤')) || value.includes('小于')) return { operator: 'range', min: fallback.min, max: numbers[0] ?? fallback.max, minBoundary: fallback.minBoundary, maxBoundary: 'open' };
    if (value.includes('≤') || value.includes('不超过')) return { operator: 'range', min: fallback.min, max: numbers[0] ?? fallback.max, minBoundary: fallback.minBoundary, maxBoundary: 'closed' };
    if (value.includes('≥') || value.includes('以上') || value.includes('大于等于') || value.includes('不低于')) return { operator: 'range', min: numbers[0] ?? fallback.min, max: fallback.max, minBoundary: 'closed', maxBoundary: fallback.maxBoundary };
    if (value.includes('大于')) return { operator: 'range', min: numbers[0] ?? fallback.min, max: fallback.max, minBoundary: 'open', maxBoundary: fallback.maxBoundary };
  }
  return { ...fallback };
};

export const formatAlertCondition = (condition: AlertCondition, unit: '%' | '个月') => {
  // Keep the display readable even when an older browser value is incomplete.
  const fallback: AlertCondition = unit === '%'
    ? { operator: 'range', min: 0, max: 30, minBoundary: 'open', maxBoundary: 'open' }
    : { operator: 'range', min: 0, max: 3, minBoundary: 'open', maxBoundary: 'open' };
  const normalized = normalizeAlertCondition(condition, fallback);
  const min = Number.isFinite(Number(normalized.min)) ? Number(normalized.min) : fallback.min;
  const max = Number.isFinite(Number(normalized.max)) ? Number(normalized.max) : min;
  const lowerBracket = normalized.minBoundary === 'closed' ? '[' : '(';
  const upperBracket = normalized.maxBoundary === 'closed' ? ']' : ')';
  return `${lowerBracket}${min}-${max}${unit}${upperBracket}`;
};

type AlertConditionRange = { lower: number; upper: number; lowerInclusive: boolean; upperInclusive: boolean };

const toAlertConditionRange = (condition: AlertCondition): AlertConditionRange | null => {
  if (!Number.isFinite(condition.min) || !Number.isFinite(condition.max) || condition.min >= condition.max) return null;
  return { lower: condition.min, upper: condition.max, lowerInclusive: condition.minBoundary === 'closed', upperInclusive: condition.maxBoundary === 'closed' };
};

const rangesOverlap = (left: AlertConditionRange, right: AlertConditionRange) => {
  const lower = Math.max(left.lower, right.lower);
  const upper = Math.min(left.upper, right.upper);
  if (lower < upper) return true;
  if (lower > upper) return false;
  // Adjacent ranges may share an endpoint; only two inclusive endpoints make
  // that shared point overlap.
  const leftIncludes = lower === left.lower ? left.lowerInclusive : left.upperInclusive;
  const rightIncludes = lower === right.lower ? right.lowerInclusive : right.upperInclusive;
  return leftIncludes && rightIncludes;
};

export const validateAlertLevelConfig = (levels: AlertLevelConfigItem[]) => {
  const dimensions: Array<{ key: 'retention' | 'staticMonths'; label: string }> = [
    { key: 'retention', label: '留存率' },
    { key: 'staticMonths', label: '静态月数' },
  ];
  for (const dimension of dimensions) {
    const ranges = levels.map((level, index) => ({ index, range: toAlertConditionRange(level[dimension.key]) }));
    for (const item of ranges) {
      if (!item.range) return `${dimension.label}第${item.index + 1}档的区间无效，请检查起止值`;
    }
    const validRanges = ranges as Array<{ index: number; range: AlertConditionRange }>;
    for (let left = 0; left < ranges.length; left += 1) {
      for (let right = left + 1; right < ranges.length; right += 1) {
        if (rangesOverlap(validRanges[left].range, validRanges[right].range)) {
          return `${dimension.label}第${left + 1}档与第${right + 1}档范围重叠，请调整后再保存`;
        }
      }
    }
  }
  return null;
};

export const saveAlertLevelConfig = (data: AlertLevelConfigItem[]) => {
  if (typeof window !== 'undefined') window.localStorage.setItem(ALERT_LEVEL_CONFIG_STORAGE_KEY, JSON.stringify(data));
};

export const readRetentionAlertConfig = (): RetentionAlertConfigItem[] => {
  if (typeof window === 'undefined') return defaultRetentionAlertConfig.map(item => ({ ...item }));
  try {
    const stored = window.localStorage.getItem(RETENTION_ALERT_CONFIG_STORAGE_KEY);
    if (!stored) return defaultRetentionAlertConfig.map(item => ({ ...item }));
    const parsed = JSON.parse(stored) as RetentionAlertConfigItem[];
    return defaultRetentionAlertConfig.map(fallback => {
      const source = Array.isArray(parsed) ? parsed.find(item => item?.plan === fallback.plan) : undefined;
      const maxNormalMonths = Number(source?.maxNormalMonths);
      return {
        plan: fallback.plan,
        maxNormalMonths: Number.isFinite(maxNormalMonths) && maxNormalMonths >= 0 ? maxNormalMonths : fallback.maxNormalMonths,
      };
    });
  } catch {
    return defaultRetentionAlertConfig.map(item => ({ ...item }));
  }
};

export const saveRetentionAlertConfig = (data: RetentionAlertConfigItem[]) => {
  if (typeof window !== 'undefined') window.localStorage.setItem(RETENTION_ALERT_CONFIG_STORAGE_KEY, JSON.stringify(data));
};

export const getEnabledConfigValues = (materialType: StaticMaterialType, configType: StaticConfigType) =>
  readStaticMaterialConfig()[configType][materialType].filter(item => item.enabled).map(item => item.name);

export const getEnabledResponsibilityValues = () =>
  readStaticMaterialConfig().responsibility.filter(item => item.enabled).map(item => item.name);
