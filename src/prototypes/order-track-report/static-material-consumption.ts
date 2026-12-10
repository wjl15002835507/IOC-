type ConsumptionInputs = {
  productionType: unknown;
  stock: unknown;
  supplierUnreceived: unknown;
  selfMadeUnreceived: unknown;
  plannedDemand: unknown;
  safetyStock: unknown;
};

function quantity(value: unknown): number {
  if (typeof value !== 'number' && typeof value !== 'string') return 0;
  const parsed = Number(typeof value === 'string' ? value.replace(/,/g, '') : value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function calculateRequiredConsumption(inputs: ConsumptionInputs): number {
  const safetyStock = inputs.productionType === '定量' ? quantity(inputs.safetyStock) : 0;
  return quantity(inputs.stock) + quantity(inputs.supplierUnreceived) + quantity(inputs.selfMadeUnreceived)
    - quantity(inputs.plannedDemand) - safetyStock;
}

function formatConsumptionFormula(formula: string): string {
  return '定性：' + formula + '\n定量：' + formula + ' - 安全库存量';
}

export const VERIFIED_TOTAL_REQUIRED_FORMULA = formatConsumptionFormula(
  '核定后总应消耗量 = 形成时可用库存 + 形成供应商未交量 + 自制未交 - 核定计划需求量',
);
export const REMAINING_TOTAL_REQUIRED_FORMULA = formatConsumptionFormula(
  '剩余总应消耗量 = 当前可用库存 + 当前供应商未交量 + 自制未交 - 当前计划需求量',
);
export const AT_NORMAL_TOTAL_REQUIRED_FORMULA = formatConsumptionFormula(
  '转为正常时应消耗总量 = 转为正常时可用库存 + 转为正常时供应商未交量 + 自制未交 - 转为正常时计划需求量',
);
