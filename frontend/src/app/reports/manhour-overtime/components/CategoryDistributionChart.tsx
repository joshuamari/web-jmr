'use client';

import { useMemo } from 'react';
import { Cell, Pie, PieChart, useChartHeight, useChartWidth } from 'recharts';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, type ChartConfig } from '@/components/ui/chart';
import { formatHours } from '../utils/formatHours';
import {
  CATEGORY_CHART_NOTE,
  categoryChartTitle,
  categoryShare,
  distributionEmptyMessage,
  distributionLegendItems,
  DONUT_MIN_SEGMENT_NOTE,
  donutMinimumAngle,
  formatCategoryHours,
  formatTooltipPercent,
  type CategoryDistributionDatum,
  type ManhourChartModel,
} from '../utils/chartData';
import { CategoryLegend } from './CategoryLegend';
import styles from '../report.module.css';

export function CategoryDistributionChart({
  model,
  monthLabel = '',
  variant = 'screen',
}: {
  model: ManhourChartModel;
  monthLabel?: string;
  variant?: 'screen' | 'export';
}) {
  const emptyMessage = distributionEmptyMessage(model);
  const config = useMemo(() => chartConfig(model), [model]);
  const slices = model.distribution.filter((item) => item.hours > 0);
  const minAngle = donutMinimumAngle(slices);
  const legend = <CategoryLegend items={distributionLegendItems(model)} stacked />;

  const plot = emptyMessage ? (
    variant === 'export' ? (
      <svg data-export-empty="true" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label={emptyMessage}>
        <rect width="100%" height="100%" fill="#ffffff" />
      </svg>
    ) : (
      <p className={styles.chartEmpty}>{emptyMessage}</p>
    )
  ) : (
    <ChartContainer
      config={config}
      initialDimension={{ width: variant === 'export' ? 594 : 320, height: variant === 'export' ? 430 : 260 }}
      className="aspect-auto h-full min-h-[220px] w-full flex-1 bg-white"
    >
      <PieChart accessibilityLayer={variant !== 'export'} margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
        {variant === 'screen' ? (
          <ChartTooltip
            isAnimationActive={false}
            content={(props) => (
              <DistributionTooltip active={props.active} payload={props.payload} total={model.totalHours} />
            )}
          />
        ) : null}
        <Pie
          data={slices}
          dataKey="hours"
          nameKey="name"
          cx="50%"
          cy="50%"
          innerRadius="62%"
          outerRadius="84%"
          startAngle={90}
          endAngle={-270}
          stroke="#ffffff"
          strokeWidth={slices.length > 1 ? 1 : 0}
          minAngle={minAngle}
          isAnimationActive={false}
          paddingAngle={0}
        >
          {slices.map((slice) => (
            <Cell key={slice.id} fill={slice.color} />
          ))}
        </Pie>
        <DonutCenter total={formatHours(model.totalHours)} />
      </PieChart>
    </ChartContainer>
  );

  if (variant === 'export') {
    return plot;
  }

  return (
    <Card className="h-full min-w-0 gap-2 overflow-visible rounded-lg border border-solid border-[#e1e4e8] bg-white py-3 shadow-none ring-0">
      <CardHeader className="px-3">
        <div className={styles.chartCardHeading}>
          <h3 className={styles.chartCardTitle}>{categoryChartTitle(monthLabel)}</h3>
          <CardDescription className={`${styles.chartCardSubtitle} text-xs leading-snug`}>{CATEGORY_CHART_NOTE}</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col px-3" aria-label="Donut chart of man-hours by category for the selected groups">
        {plot}
        {legend}
        {minAngle > 0 ? <p className={styles.chartVisibilityNote}>{DONUT_MIN_SEGMENT_NOTE}</p> : null}
      </CardContent>
    </Card>
  );
}

function chartConfig(model: ManhourChartModel): ChartConfig {
  return Object.fromEntries(model.categories.map((category) => [
    category.id,
    { label: category.name, color: category.color },
  ]));
}

function DonutCenter({ total }: { total: string }) {
  const width = useChartWidth();
  const height = useChartHeight();
  if (!width || !height) return null;
  const size = total.length > 10 ? 16 : 22;
  return (
    <g pointerEvents="none">
      <text
        x={width / 2}
        y={height / 2 - 6}
        textAnchor="middle"
        fill="#26333d"
        fontSize={size}
        fontWeight={700}
        fontFamily="Segoe UI, Tahoma, sans-serif"
      >
        {total}
      </text>
      <text
        x={width / 2}
        y={height / 2 + 14}
        textAnchor="middle"
        fill="#56585a"
        fontSize={11}
        fontFamily="Segoe UI, Tahoma, sans-serif"
      >
        Man-hours
      </text>
    </g>
  );
}

function DistributionTooltip({
  active,
  payload,
  total,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: CategoryDistributionDatum }>;
  total: number;
}) {
  const item = payload?.find((entry) => entry.payload?.id)?.payload;
  if (!active || !item) return null;
  const share = categoryShare(item.hours, total, item.status);
  return (
    <div className={styles.chartTooltip} role="tooltip">
      <p className={styles.chartTooltipTitle}>
        <span className={styles.chartTooltipSwatch} style={{ backgroundColor: item.color }} />
        {item.name}
      </p>
      <p className={styles.chartTooltipLine}>
        <span>Total category man-hours</span>
        <span>{formatCategoryHours(item.status, item.hours)}</span>
      </p>
      <p className={styles.chartTooltipLine}>
        <span>Percentage</span>
        <span>{formatTooltipPercent(share)}</span>
      </p>
    </div>
  );
}
