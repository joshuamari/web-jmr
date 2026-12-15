'use client';

import { createRoot } from 'react-dom/client';
import type { ExportChartImages } from './exportReport';
import type { BuiltReport } from './reportCalculations';
import {
  barLegendItems,
  buildManhourChartModel,
  CATEGORY_CHART_NOTE,
  categoryChartTitle,
  distributionEmptyMessage,
  distributionLegendItems,
  DONUT_MIN_SEGMENT_NOTE,
  donutMinimumAngle,
  groupChartNote,
  groupChartTitle,
  type ChartMode,
  type LegendItem,
  type ManhourChartModel,
} from './chartData';
import { CategoryDistributionChart } from '../components/CategoryDistributionChart';
import { GroupManhourChart } from '../components/GroupManhourChart';

const SCALE = 2;
const GROUP_PLOT = { width: 1100, height: 520 };
const DISTRIBUTION_PLOT = { width: 594, height: 430 };
const GROUP_LEGEND_BAND = 36;
const DISTRIBUTION_LEGEND_BAND = 78;

export class ChartExportError extends Error {
  constructor(message = 'The chart images could not be created.') {
    super(message);
    this.name = 'ChartExportError';
  }
}

export async function renderManhourChartImages(
  report: BuiltReport,
  groupIds: readonly string[],
  mode: ChartMode,
  monthLabel: string,
): Promise<ExportChartImages> {
  if (typeof document === 'undefined') {
    throw new ChartExportError('Chart images can only be created in the browser.');
  }
  const model = buildManhourChartModel(report, groupIds);
  if (model.groups.length === 0) {
    throw new ChartExportError('Select at least one group before exporting charts.');
  }

  const host = document.createElement('div');
  host.setAttribute('data-chart-export-host', 'true');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:fixed;left:0;top:0;opacity:0;pointer-events:none;z-index:-1;background:#ffffff;';
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    root.render(<ExportChartBoard model={model} mode={mode} />);
    if (document.fonts?.ready) await document.fonts.ready;
    await waitForCharts(host);
    const groupNode = host.querySelector('[data-export-chart="group"]');
    const distributionNode = host.querySelector('[data-export-chart="distribution"]');
    if (!(groupNode instanceof HTMLElement) || !(distributionNode instanceof HTMLElement)) {
      throw new ChartExportError();
    }
    const groupTitle = groupChartTitle(monthLabel);
    const groupNote = groupChartNote(mode);
    const categoryTitle = categoryChartTitle(monthLabel);
    const distributionFootnote = donutMinimumAngle(model.distribution) > 0 ? DONUT_MIN_SEGMENT_NOTE : null;
    const titleBand = Math.max(
      captionBand(groupTitle, groupNote, GROUP_PLOT.width),
      captionBand(categoryTitle, CATEGORY_CHART_NOTE, DISTRIBUTION_PLOT.width),
    );
    const groupCanvas = {
      width: GROUP_PLOT.width,
      height: titleBand + GROUP_PLOT.height + GROUP_LEGEND_BAND,
    };
    const distributionLegendBand = DISTRIBUTION_LEGEND_BAND + (distributionFootnote ? 20 : 0);
    const distributionCanvas = {
      width: DISTRIBUTION_PLOT.width,
      height: titleBand + DISTRIBUTION_PLOT.height + distributionLegendBand,
    };
    const sharedHeight = Math.max(groupCanvas.height, distributionCanvas.height);
    const groupPng = await composeChartPng({
      svg: requiredSvg(groupNode),
      width: groupCanvas.width,
      height: sharedHeight,
      titleBand,
      title: groupTitle,
      note: groupNote,
      plot: GROUP_PLOT,
      legend: barLegendItems(model),
      legendStacked: false,
    });
    const distributionPng = await composeChartPng({
      svg: requiredSvg(distributionNode),
      width: distributionCanvas.width,
      height: sharedHeight,
      titleBand,
      title: categoryTitle,
      note: CATEGORY_CHART_NOTE,
      plot: DISTRIBUTION_PLOT,
      legend: distributionLegendItems(model),
      legendStacked: true,
      message: distributionEmptyMessage(model),
      footnote: distributionFootnote,
    });
    return {
      groupPng,
      distributionPng,
      groupWidthPx: groupCanvas.width,
      groupHeightPx: sharedHeight,
      distributionWidthPx: distributionCanvas.width,
      distributionHeightPx: sharedHeight,
    };
  } catch (error) {
    if (error instanceof ChartExportError) throw error;
    throw new ChartExportError();
  } finally {
    root.unmount();
    host.remove();
  }
}

function ExportChartBoard({ model, mode }: { model: ManhourChartModel; mode: ChartMode }) {
  return (
    <>
      <div data-export-chart="group" style={{ width: GROUP_PLOT.width, height: GROUP_PLOT.height, background: '#ffffff' }}>
        <GroupManhourChart model={model} mode={mode} variant="export" />
      </div>
      <div data-export-chart="distribution" style={{ width: DISTRIBUTION_PLOT.width, height: DISTRIBUTION_PLOT.height, background: '#ffffff' }}>
        <CategoryDistributionChart model={model} variant="export" />
      </div>
    </>
  );
}

function requiredSvg(node: HTMLElement): SVGSVGElement {
  const svg = node.querySelector('svg');
  if (!(svg instanceof SVGSVGElement)) throw new ChartExportError();
  const box = svg.getBoundingClientRect();
  if (box.width < 20 || box.height < 20) throw new ChartExportError();
  return svg;
}

async function waitForCharts(host: HTMLElement): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < 4000) {
    const group = host.querySelector('[data-export-chart="group"] svg');
    const distribution = host.querySelector('[data-export-chart="distribution"] svg');
    const groupBox = group?.getBoundingClientRect();
    const distributionBox = distribution?.getBoundingClientRect();
    if (
      groupBox && distributionBox
      && groupBox.width > 100 && groupBox.height > 100
      && distributionBox.width > 100 && distributionBox.height > 100
    ) {
      await new Promise((resolve) => window.setTimeout(resolve, 60));
      return;
    }
    await new Promise((resolve) => window.setTimeout(resolve, 50));
  }
  throw new ChartExportError();
}

async function composeChartPng(options: {
  svg: SVGSVGElement;
  width: number;
  height: number;
  titleBand: number;
  title: string;
  note: string;
  plot: { width: number; height: number };
  legend: readonly LegendItem[];
  legendStacked: boolean;
  message?: string | null;
  footnote?: string | null;
}): Promise<Uint8Array> {
  const canvas = document.createElement('canvas');
  canvas.width = options.width * SCALE;
  canvas.height = options.height * SCALE;
  const context = canvas.getContext('2d');
  if (!context) throw new ChartExportError();
  context.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, options.width, options.height);
  const textWidth = options.width - 24;
  const titleBottom = drawWrappedText(context, options.title, 12, 4, textWidth, '#26333d', '600 14px "Segoe UI", Tahoma, sans-serif');
  drawWrappedText(context, options.note, 12, titleBottom + 4, textWidth, '#56585a', '12px "Segoe UI", Tahoma, sans-serif');

  if (options.message) {
    drawWrappedText(context, options.message, 24, options.titleBand + 24, options.width - 48, '#56585a', '13px "Segoe UI", Tahoma, sans-serif');
  } else {
    const image = await svgToImage(options.svg);
    const fitted = contain(
      image.naturalWidth || options.plot.width,
      image.naturalHeight || options.plot.height,
      options.plot.width,
      options.plot.height,
    );
    context.drawImage(image, fitted.x, options.titleBand + fitted.y, fitted.width, fitted.height);
  }

  const legendBottom = drawLegend(
    context,
    options.legend,
    options.width,
    options.titleBand + options.plot.height + 8,
    options.legendStacked,
  );
  if (options.footnote) {
    context.font = '11px "Segoe UI", Tahoma, sans-serif';
    context.fillStyle = '#56585a';
    context.textAlign = 'center';
    context.textBaseline = 'top';
    context.fillText(options.footnote, options.width / 2, legendBottom + 2);
    context.textAlign = 'left';
  }
  const bytes = await canvasToPng(canvas);
  canvas.width = 0;
  canvas.height = 0;
  return bytes;
}

function contain(sourceWidth: number, sourceHeight: number, slotWidth: number, slotHeight: number) {
  const scale = Math.min(slotWidth / sourceWidth, slotHeight / sourceHeight);
  const width = sourceWidth * scale;
  const height = sourceHeight * scale;
  return {
    x: (slotWidth - width) / 2,
    y: (slotHeight - height) / 2,
    width,
    height,
  };
}

function svgToImage(svg: SVGSVGElement): Promise<HTMLImageElement> {
  const box = svg.getBoundingClientRect();
  const width = Math.max(1, Math.round(box.width));
  const height = Math.max(1, Math.round(box.height));
  const clone = svg.cloneNode(true) as SVGSVGElement;
  inlinePaint(svg, clone);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  if (!clone.getAttribute('viewBox')) clone.setAttribute('viewBox', `0 0 ${width} ${height}`);
  const background = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  background.setAttribute('width', '100%');
  background.setAttribute('height', '100%');
  background.setAttribute('fill', '#ffffff');
  clone.insertBefore(background, clone.firstChild);
  const xml = new XMLSerializer().serializeToString(clone);
  const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }));
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new ChartExportError());
    };
    image.src = url;
  });
}

function inlinePaint(source: SVGSVGElement, clone: SVGSVGElement) {
  copyPaint(source.querySelectorAll('text, tspan'), clone.querySelectorAll('text, tspan'), true);
  copyPaint(source.querySelectorAll('rect, path'), clone.querySelectorAll('rect, path'), false);
}

function copyPaint(liveNodes: NodeListOf<Element>, copiedNodes: NodeListOf<Element>, text: boolean) {
  liveNodes.forEach((node, index) => {
    const target = copiedNodes[index];
    if (!(target instanceof SVGElement) || !(node instanceof Element)) return;
    const style = window.getComputedStyle(node);
    if (style.fill && style.fill !== 'none') target.setAttribute('fill', style.fill);
    if (text) {
      target.setAttribute('font-family', 'Segoe UI, Tahoma, sans-serif');
      if (style.fontSize) target.setAttribute('font-size', style.fontSize);
      if (style.fontWeight) target.setAttribute('font-weight', style.fontWeight);
      return;
    }
    if (style.stroke && style.stroke !== 'none') target.setAttribute('stroke', style.stroke);
  });
}

function drawLegend(
  context: CanvasRenderingContext2D,
  items: readonly LegendItem[],
  width: number,
  top: number,
  stacked: boolean,
): number {
  context.font = '12px "Segoe UI", Tahoma, sans-serif';
  context.textBaseline = 'middle';
  const swatch = 10;
  const gap = 6;
  if (stacked) {
    return drawStackedLegend(context, items, width, top, swatch, gap);
  }
  const labels = items.map((item) => legendText(item));
  const widths = labels.map((label) => swatch + gap + context.measureText(label).width);
  const itemGap = 18;
  const total = widths.reduce((sum, item) => sum + item, 0) + itemGap * Math.max(items.length - 1, 0);
  let x = Math.max(12, (width - total) / 2);
  items.forEach((item, index) => {
    const y = top + 8;
    context.fillStyle = item.color;
    context.fillRect(x, y - 5, swatch, swatch);
    context.fillStyle = '#26333d';
    context.fillText(legendText(item), x + swatch + gap, y);
    x += widths[index] + itemGap;
  });
  return top + 16;
}

function drawStackedLegend(
  context: CanvasRenderingContext2D,
  items: readonly LegendItem[],
  width: number,
  top: number,
  swatch: number,
  gap: number,
): number {
  const columnGap = 16;
  const nameWidth = Math.max(...items.map((item) => context.measureText(item.name).width), 0);
  const hoursWidth = Math.max(...items.map((item) => context.measureText(item.hours ?? '').width), 0);
  const percentWidth = Math.max(...items.map((item) => context.measureText(item.trailing ?? '').width), 0);
  const blockWidth = swatch + gap + nameWidth + columnGap + hoursWidth + columnGap + percentWidth;
  const x = Math.max(16, (width - blockWidth) / 2);
  const hoursRight = x + swatch + gap + nameWidth + columnGap + hoursWidth;
  const percentRight = hoursRight + columnGap + percentWidth;
  items.forEach((item, index) => {
    const y = top + index * 20 + 6;
    context.fillStyle = item.color;
    context.fillRect(x, y - 5, swatch, swatch);
    context.fillStyle = '#26333d';
    context.textAlign = 'left';
    context.fillText(item.name, x + swatch + gap, y);
    context.textAlign = 'right';
    if (item.hours) context.fillText(item.hours, hoursRight, y);
    if (item.trailing) context.fillText(item.trailing, percentRight, y);
  });
  context.textAlign = 'left';
  return top + items.length * 20;
}

function legendText(item: LegendItem): string {
  return item.trailing ? `${item.name}  ${item.trailing}` : item.name;
}

function captionBand(title: string, note: string, width: number): number {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) return 52;
  const inner = width - 24;
  const titleLines = lineCount(context, title, inner, '600 14px "Segoe UI", Tahoma, sans-serif');
  const noteLines = lineCount(context, note, inner, '12px "Segoe UI", Tahoma, sans-serif');
  return 4 + titleLines * 18 + 4 + noteLines * 18 + 8;
}

function lineCount(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  font: string,
): number {
  context.font = font;
  const words = text.split(/\s+/).filter(Boolean);
  let lines = 1;
  let line = '';
  words.forEach((word) => {
    const next = line ? `${line} ${word}` : word;
    if (context.measureText(next).width > maxWidth && line) {
      lines += 1;
      line = word;
      return;
    }
    line = next;
  });
  return Math.max(lines, 1);
}

function drawWrappedText(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  color: string,
  font: string,
): number {
  context.fillStyle = color;
  context.font = font;
  context.textBaseline = 'top';
  const words = text.split(/\s+/).filter(Boolean);
  let line = '';
  let cursor = y;
  words.forEach((word) => {
    const next = line ? `${line} ${word}` : word;
    if (context.measureText(next).width > maxWidth && line) {
      context.fillText(line, x, cursor);
      cursor += 18;
      line = word;
      return;
    }
    line = next;
  });
  if (line) context.fillText(line, x, cursor);
  return cursor + 18;
}

function canvasToPng(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new ChartExportError());
        return;
      }
      blob.arrayBuffer().then((buffer) => resolve(new Uint8Array(buffer))).catch(() => reject(new ChartExportError()));
    }, 'image/png');
  });
}
