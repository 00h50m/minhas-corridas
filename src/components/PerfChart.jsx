// Gráfico semana a semana do desempenho (ECharts, só os módulos usados; carrega sob demanda).
// Barras: km (corrida), sessões (musculação) ou minutos (outras). Linha: pace (corrida) ou volume (musculação).
// Semana sem registro fica sem barra e aparece como “sem registro” no toque.
import { useEffect, useRef } from 'react'
import * as echarts from 'echarts/core'
import { BarChart, LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'

echarts.use([BarChart, LineChart, GridComponent, TooltipComponent, SVGRenderer])

const pace = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`
const num = (n) => String(n).replace('.', ',')

/** Séries do gráfico para a modalidade. */
export function chartSpec(weeks, modality) {
  const labels = weeks.map((w) => `${w.start.slice(8)}/${w.start.slice(5, 7)}`)
  if (modality === 'corrida') {
    return { labels, bar: { name: 'km', data: weeks.map((w) => (w.sessions ? w.km : null)), fmt: (v) => `${num(v)} km` }, line: { name: 'pace', data: weeks.map((w) => w.pace), fmt: (v) => `${pace(v)} /km`, inverse: true } }
  }
  if (modality === 'academia') {
    return { labels, bar: { name: 'sessões', data: weeks.map((w) => (w.sessions || null)), fmt: (v) => `${v} ${v === 1 ? 'sessão' : 'sessões'}` }, line: weeks.some((w) => w.volume) ? { name: 'volume', data: weeks.map((w) => w.volume), fmt: (v) => `${v.toLocaleString('pt-BR')} kg` } : null }
  }
  return { labels, bar: { name: 'min', data: weeks.map((w) => (w.sessions && w.sec != null ? Math.round(w.sec / 60) : null)), fmt: (v) => `${v} min` }, line: null }
}

export default function PerfChart({ weeks, modality }) {
  const el = useRef(null)
  useEffect(() => {
    if (!el.current) return undefined
    const css = getComputedStyle(el.current)
    const v = (n, f) => css.getPropertyValue(n).trim() || f
    const brand = v('--brand', '#ff6a4d')
    const ink3 = v('--ink-3', '#9aa')
    const line = v('--line', '#333')
    const ink = v('--ink', '#fff')
    const spec = chartSpec(weeks, modality)
    const chart = echarts.init(el.current, null, { renderer: 'svg' })
    const axisLabel = { color: ink3, fontSize: 10 }
    chart.setOption({
      animation: false,
      textStyle: { fontFamily: css.fontFamily },
      grid: { left: 8, right: spec.line ? 8 : 4, top: 18, bottom: 4, containLabel: true },
      tooltip: {
        trigger: 'axis',
        confine: true,
        backgroundColor: v('--surface', '#222'),
        borderColor: line,
        textStyle: { color: ink, fontSize: 12 },
        formatter: (ps) => {
          const i = ps[0]?.dataIndex ?? 0
          const b = spec.bar.data[i]
          const l = spec.line?.data[i]
          const wk = `Semana de ${spec.labels[i]}`
          if (b == null && l == null) return `${wk}<br/>sem registro`
          return [wk, b != null ? spec.bar.fmt(b) : null, l != null ? spec.line.fmt(l) : null].filter(Boolean).join('<br/>')
        }
      },
      xAxis: { type: 'category', data: spec.labels, axisLine: { lineStyle: { color: line } }, axisTick: { show: false }, axisLabel: { ...axisLabel, hideOverlap: true } },
      yAxis: [
        { type: 'value', name: spec.bar.name, nameTextStyle: { color: ink3, fontSize: 10 }, splitLine: { lineStyle: { color: line } }, axisLabel, minInterval: modality === 'academia' ? 1 : 0 },
        ...(spec.line ? [{ type: 'value', name: spec.line.name, nameLocation: spec.line.inverse ? 'start' : 'end', inverse: !!spec.line.inverse, scale: true, nameTextStyle: { color: ink3, fontSize: 10 }, splitLine: { show: false }, axisLabel: { ...axisLabel, formatter: (x) => (spec.line.name === 'pace' ? pace(x) : x >= 1000 ? `${Math.round(x / 1000)}k` : x) } }] : [])
      ],
      series: [
        { type: 'bar', data: spec.bar.data, itemStyle: { color: brand, borderRadius: [4, 4, 0, 0] }, barMaxWidth: 22 },
        ...(spec.line ? [{ type: 'line', yAxisIndex: 1, data: spec.line.data, connectNulls: true, symbolSize: 6, itemStyle: { color: ink }, lineStyle: { color: ink, width: 2 } }] : [])
      ]
    })
    const onResize = () => chart.resize()
    window.addEventListener('resize', onResize)
    return () => { window.removeEventListener('resize', onResize); chart.dispose() }
  }, [weeks, modality])
  return <div ref={el} className="perf-chart" role="img" aria-label="Gráfico semana a semana" data-testid="perf-chart" />
}
