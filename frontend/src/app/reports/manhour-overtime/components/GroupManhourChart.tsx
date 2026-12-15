'use client';

import { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, LabelList, useXAxisScale, useYAxisScale, XAxis, YAxis } from 'recharts';
import { Card, CardAction, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, type ChartConfig } from '@/components/ui/chart';
import {
  barLegendItems,
  categoryShare,
  formatAxisHours,
  formatCategoryHours,
  formatTooltipPercent,
  groupChartNote,
  groupChartTitle,
  toBarRows,
  type ChartMode,
  type GroupChartDatum,
  type ManhourBarRow,
  type ManhourChartModel,
} from '../utils/chartData';
import { CategoryLegend } from './CategoryLegend';
import styles from '../report.module.css';

export function GroupManhourChart({
  model,
  monthLabel = '',
  mode,
  onModeChange,
  variant = 'screen',
}: {
  model: ManhourChartModel;
  monthLabel?: string;
  mode: ChartMode;
  onModeChange?: (mode: ChartMode) => void;
  variant?: 'screen' | 'export';
}) {
  const rows = useMemo(() => toBarRows(model, mode), [model, mode]);
  const config = useMemo(() => chartConfig(model), [model]);
  const hoursMax = rows.reduce((max, row) => Math.max(max, row.total), 0);
  const hoursDomain: [number, number] = [0, hoursMax <= 0 ? 1 : hoursMax];
  const angled = model.groups.length > 8 || model.groups.some((group) => group.name.length > 10);
  const plot = (
    <ChartContainer
      config={config}
      initialDimension={{ width: variant === 'export' ? 1100 : 720, height: variant === 'export' ? 520 : 320 }}
      className="aspect-auto h-full w-full bg-white text-[11px]"
    >
      <BarChart
        data={rows}
        margin={{ top: 22, right: 12, left: mode === 'percent' ? 8 : 4, bottom: 4 }}
        barCategoryGap="18%"
        accessibilityLayer={variant !== 'export'}
      >
        <CartesianGrid vertical={false} stroke="#e6eef4" />
        <XAxis
          dataKey="name"
          tickLine={false}
          axisLine={{ stroke: '#d5e2ec' }}
          tick={{ fill: '#56585a', fontSize: angled ? 10 : 11 }}
          interval={0}
          angle={angled ? -35 : 0}
          textAnchor={angled ? 'end' : 'middle'}
          height={angled ? 64 : 28}
        />
        <YAxis
          allowDataOverflow
          tickLine={false}
          axisLine={false}
          width={mode === 'percent' ? 56 : 52}
          domain={mode === 'percent' ? [0, 100] : hoursDomain}
          ticks={mode === 'percent' ? [0, 25, 50, 75, 100] : hoursMax <= 0 ? [0, 1] : undefined}
          allowDecimals={mode === 'hours'}
          tick={{ fill: '#56585a', fontSize: 11 }}
          tickFormatter={(value) => (mode === 'percent' ? `${value}%` : formatAxisHours(Number(value)))}
        />
        {variant === 'screen' ? (
          <ChartTooltip
            shared
            isAnimationActive={false}
            cursor={{ fill: 'rgba(38, 51, 61, 0.05)' }}
            content={(props) => (
              <GroupTooltip
                active={props.active}
                payload={props.payload}
                groups={model.groups}
              />
            )}
          />
        ) : null}
        {model.categories.map((category) => (
          <Bar
            key={category.id}
            dataKey={category.id}
            name={category.name}
            stackId="category"
            fill={category.color}
            maxBarSize={48}
            isAnimationActive={false}
          >
            {mode === 'percent' ? (
              <LabelList dataKey={category.id} content={PercentSegmentLabel} fill={category.color} />
            ) : null}
          </Bar>
        ))}
        <StackTotalLabels rows={rows} mode={mode} />
      </BarChart>
    </ChartContainer>
  );

  if (variant === 'export') {
    return plot;
  }

  const scroll = model.groups.length > 12;
  return (
    <Card className="h-full min-w-0 gap-2 overflow-visible rounded-lg border border-solid border-[#e1e4e8] bg-white py-3 shadow-none ring-0">
      <CardHeader className="px-3">
        <div className={styles.chartCardHeading}>
          <h3 className={styles.chartCardTitle}>{groupChartTitle(monthLabel)}</h3>
          <CardDescription className={`${styles.chartCardSubtitle} text-xs leading-snug`}>{groupChartNote(mode)}</CardDescription>
        </div>
        <CardAction>
          <div className={`${styles.segment} shrink-0`} role="group" aria-label="Man-hours by group values">
            <button
              type="button"
              className={mode === 'hours' ? styles.segmentOn : styles.segmentOff}
              aria-pressed={mode === 'hours'}
              onClick={() => onModeChange?.('hours')}
            >
              Man-hours
            </button>
            <button
              type="button"
              className={mode === 'percent' ? styles.segmentOn : styles.segmentOff}
              aria-pressed={mode === 'percent'}
              onClick={() => onModeChange?.('percent')}
            >
              Percentage (%)
            </button>
          </div>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col px-3">
        <div className={scroll ? styles.chartPlotScroll : undefined}>
          <div
            className={styles.chartPlot}
            style={scroll ? { minWidth: model.groups.length * 56 } : undefined}
            aria-label="Stacked bar chart of category man-hours by group, lowest workload first"
          >
            {plot}
          </div>
        </div>
        <CategoryLegend items={barLegendItems(model)} />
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

function StackTotalLabels({ rows, mode }: { rows: ManhourBarRow[]; mode: ChartMode }) {
  const xScale = useXAxisScale();
  const yScale = useYAxisScale();
  if (!xScale || !yScale) return null;
  return (
    <g>
      {rows.map((row) => {
        const x = xScale(row.name, { position: 'middle' });
        const yValue = mode === 'percent' ? (row.total > 0 ? 100 : 0) : row.total;
        const y = yScale(yValue);
        if (x === undefined || y === undefined) return null;
        return (
          <text
            key={row.id}
            x={x}
            y={y}
            dy={-4}
            textAnchor="middle"
            fill="#26333d"
            fontSize={11}
            fontWeight={600}
            fontFamily="Segoe UI, Tahoma, sans-serif"
          >
            {row.totalLabel}
          </text>
        );
      })}
    </g>
  );
}

function PercentSegmentLabel(props: {
  viewBox?: unknown;
  value?: unknown;
  fill?: unknown;
}) {
  const box = props.viewBox as { x?: number; y?: number; width?: number; height?: number } | undefined;
  const fill = typeof props.fill === 'string' ? props.fill : undefined;
  const value = typeof props.value === 'number' ? props.value : Number(props.value);
  if (!box || !Number.isFinite(value) || value <= 0) return <g />;
  const width = Math.abs(Number(box.width ?? 0));
  const height = Math.abs(Number(box.height ?? 0));
  if (width < 28 || height < 16) return <g />;
  const x = Number(box.x ?? 0) + width / 2;
  const y = Number(box.y ?? 0) + height / 2;
  return (
    <text
      x={x}
      y={y}
      textAnchor="middle"
      dominantBaseline="central"
      fill={segmentTextColor(fill)}
      fontSize={11}
      fontWeight={600}
      fontFamily="Segoe UI, Tahoma, sans-serif"
    >
      {`${value.toFixed(1)}%`}
    </text>
  );
}

function segmentTextColor(fill: string | undefined): string {
  if (!fill || !fill.startsWith('#') || fill.length !== 7) return '#ffffff';
  const red = Number.parseInt(fill.slice(1, 3), 16);
  const green = Number.parseInt(fill.slice(3, 5), 16);
  const blue = Number.parseInt(fill.slice(5, 7), 16);
  const luminance = ((0.299 * red) + (0.587 * green) + (0.114 * blue)) / 255;
  return luminance > 0.62 ? '#26333d' : '#ffffff';
}

function GroupTooltip({
  active,
  payload,
  groups,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: ManhourBarRow }>;
  groups: readonly GroupChartDatum[];
}) {
  const row = payload?.find((item) => item.payload?.id)?.payload;
  if (!active || !row) return null;
  const group = groups.find((item) => item.id === row.id);
  if (!group) return null;
  return (
    <div className={styles.chartTooltip} role="tooltip">
      <p className={styles.chartTooltipTitle}>{group.name}</p>
      {group.categories.filter((category) => category.status !== 'missing').map((category) => {
        const share = categoryShare(category.hours, group.total, category.status);
        return (
          <div key={category.id} className={styles.chartTooltipRow}>
            <span className={styles.chartTooltipSwatch} style={{ backgroundColor: category.color }} />
            <span>{category.name}</span>
            <span className={styles.chartTooltipValue}>
              {formatCategoryHours(category.status, category.hours)}
              {' '}
              ({formatTooltipPercent(share)})
            </span>
          </div>
        );
      })}
      <p className={styles.chartTooltipTotal}>
        <span>Total category man-hours</span>
        <span>{formatCategoryHours(group.totalStatus, group.total)}</span>
      </p>
    </div>
  );
}
