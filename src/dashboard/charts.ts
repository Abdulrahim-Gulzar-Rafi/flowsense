// ECharts setup (only the modules we use, to keep the bundle small) and the two dashboard charts.
import * as echarts from 'echarts/core';
import { BarChart, LineChart } from 'echarts/charts';
import { GridComponent, MarkLineComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { CONFIG } from '../sim/config';
import { formatClock } from '../sim/demand';
import { bandColor, COLORS } from '../map/colors';

echarts.use([LineChart, BarChart, GridComponent, TooltipComponent, MarkLineComponent, CanvasRenderer]);

const AXIS = { color: '#74829a', fontSize: 11, fontFamily: 'Inter, system-ui, sans-serif' };
const GRID_LINE = { lineStyle: { color: '#1f2a3b' } };
const TOOLTIP = {
  backgroundColor: '#0f1622', borderColor: '#2a3547', textStyle: { color: '#e8edf4', fontSize: 12 },
  extraCssText: 'box-shadow:0 8px 24px #000a;border-radius:8px;',
};

function autoResize(chart: echarts.ECharts, el: HTMLElement) {
  new ResizeObserver(() => chart.resize()).observe(el);
}

/** Line chart: network-wide average density over time, with the regression forecast dashed. */
export class CityChart {
  private chart: echarts.ECharts;

  constructor(el: HTMLElement) {
    this.chart = echarts.init(el, undefined, { renderer: 'canvas' });
    autoResize(this.chart, el);
    this.chart.setOption({
      animation: false,
      grid: { left: 38, right: 10, top: 10, bottom: 22 },
      tooltip: {
        ...TOOLTIP, trigger: 'axis',
        axisPointer: { type: 'line', lineStyle: { color: '#475569' } },
        formatter: (ps: { seriesName: string; value: [number, number] }[]) => {
          const p = ps.find((x) => x.value?.[1] != null);
          if (!p) return '';
          const rows = ps.filter((x) => x.value?.[1] != null).map((x) => `${x.seriesName}: <b>${x.value[1].toFixed(0)}%</b>`);
          return `${formatClock(CONFIG.startClock + p.value[0])}<br/>${rows.join('<br/>')}`;
        },
      },
      xAxis: {
        type: 'value', scale: true, splitNumber: 4,
        axisLabel: { ...AXIS, formatter: (v: number) => formatClock(CONFIG.startClock + v).slice(0, 5) },
        axisLine: { lineStyle: { color: '#2a3547' } }, splitLine: { show: false },
      },
      yAxis: {
        type: 'value', min: 0, max: (e: { max: number }) => Math.max(60, Math.ceil((e.max + 5) / 20) * 20),
        axisLabel: { ...AXIS, formatter: '{value}%' }, splitLine: GRID_LINE, splitNumber: 3,
      },
      series: [
        {
          name: 'City density', type: 'line', showSymbol: false, smooth: true,
          lineStyle: { width: 2, color: COLORS.reroute }, itemStyle: { color: COLORS.reroute },
          areaStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: '#338ced44' }, { offset: 1, color: '#338ced00' }]) },
          data: [],
          markLine: {
            silent: true, symbol: 'none',
            lineStyle: { color: COLORS.bad, type: 'dotted', width: 1 },
            label: { formatter: 'congested 75%', color: '#f87171', fontSize: 10, position: 'insideEndTop' },
            data: [{ yAxis: 75 }],
          },
        },
        {
          name: 'AI forecast', type: 'line', showSymbol: false,
          lineStyle: { width: 2, type: 'dashed', color: COLORS.predict }, itemStyle: { color: COLORS.predict },
          data: [],
        },
      ],
    });
  }

  update(history: number[], forecast: number[], now: number) {
    const step = CONFIG.sampleEvery;
    const n = history.length;
    const hist = history.map((v, i) => [now - (n - 1 - i) * step, v * 100]);
    const fc = forecast.map((v, k) => [now + k * step, v * 100]);
    this.chart.setOption({ series: [{ data: hist }, { data: fc }] });
  }
}

/** Horizontal bars: the 5 busiest roads right now, coloured by their density band. */
export class TopRoadsChart {
  private chart: echarts.ECharts;

  constructor(el: HTMLElement) {
    this.chart = echarts.init(el, undefined, { renderer: 'canvas' });
    autoResize(this.chart, el);
    this.chart.setOption({
      animation: false, // rows re-sort every update; animating that looks glitchy
      grid: { left: 118, right: 40, top: 4, bottom: 4 },
      tooltip: { ...TOOLTIP, trigger: 'item', formatter: (p: { name: string; value: number }) => `${p.name}<br/>Density: <b>${p.value}%</b>` },
      xAxis: { type: 'value', min: 0, max: (e: { max: number }) => Math.max(100, e.max), show: false },
      yAxis: {
        type: 'category', inverse: true,
        axisLabel: { ...AXIS, color: '#c8d2df', fontSize: 11, width: 110, overflow: 'truncate' },
        axisLine: { show: false }, axisTick: { show: false },
      },
      series: [{
        type: 'bar', barWidth: '62%', data: [],
        itemStyle: { borderRadius: [0, 4, 4, 0] },
        label: { show: true, position: 'right', color: '#e8edf4', fontSize: 11, formatter: '{c}%' },
        showBackground: true, backgroundStyle: { color: '#1b2535', borderRadius: [0, 4, 4, 0] },
      }],
    });
  }

  update(rows: { name: string; density: number }[]) {
    this.chart.setOption({
      yAxis: { data: rows.map((r) => r.name) },
      series: [{ data: rows.map((r) => ({ value: Math.round(r.density * 100), itemStyle: { color: bandColor(r.density) } })) }],
    });
  }
}
