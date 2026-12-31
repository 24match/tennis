import { useMemo, useState } from 'react';
import { Button, Card, CardContent, Grid, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { BarChart } from '@mui/x-charts/BarChart';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import { zhCN } from '@mui/x-data-grid/locales';
import dayjs from 'dayjs';
import ChartUserByCountry from './ChartUserByCountry';
import SessionsChart from './SessionsChart';
import { useAppStore, familyScope } from '../../../store/useAppStore';
import { playWindow } from '../../../utils/adminStats';
import { monthlyExpenses } from '../../../utils/expenses';
import { fmtHours, fromCents, money, todayStr } from '../../../utils/format';
import type { FamilyStats } from '../../../types';
import type { AdminPage } from '../pages';

const categories = [
  { key: 'hours', label: '学时充值', color: '#3579d7' },
  { key: 'booking', label: '场地', color: '#18a698' },
  { key: 'equipment', label: '装备', color: '#dc913c' },
] as const;

function FamilyUsage({ rows }: { rows: FamilyStats[] }) {
  const switchFamily = useAppStore(s => s.switchFamily);
  const columns: GridColDef<FamilyStats>[] = [
    { field: 'name', headerName: '家庭', flex: 1, minWidth: 108 },
    { field: 'members', headerName: '成员', type: 'number', width: 70 },
    { field: 'games', headerName: '打球次数', type: 'number', width: 92 },
    { field: 'minutes', headerName: '累计小时', type: 'number', width: 92,
      valueFormatter: value => fmtHours(Number(value) / 60) },
    { field: 'cents', headerName: '累计花费', type: 'number', width: 115,
      valueFormatter: value => money(fromCents(Number(value))) },
    { field: 'lastPlay', headerName: '最近打球', width: 115, valueFormatter: value => value || '—' },
    { field: 'view', headerName: '操作', sortable: false, width: 90,
      renderCell: ({ row }) => <Button size="small" onClick={async () => {
        await switchFamily(row.id);
        if (useAppStore.getState().familyView === row.id) window.scrollTo(0, 0);
      }}>查看</Button> },
  ];
  return <Stack spacing={1.5}>
    <Typography variant="h6">家庭使用情况</Typography>
    <DataGrid rows={rows} columns={columns} disableRowSelectionOnClick disableColumnMenu
      localeText={{ ...zhCN.components.MuiDataGrid.defaultProps.localeText, noRowsLabel: '暂无家庭' }}
      initialState={{ pagination: { paginationModel: { page: 0, pageSize: 10 } } }}
      pageSizeOptions={[10, 20, 50]} hideFooter={rows.length <= 10}
      sx={{ minHeight: 160, flex: 'none' }} />
  </Stack>;
}

export default function MainGrid({ onNavigate }: { onNavigate: (page: AdminPage) => void }) {
  const metrics = useAppStore(s => s.data.metrics);
  const scope = useAppStore(familyScope);
  const family = useAppStore(s => s.familyView);
  const switchFamily = useAppStore(s => s.switchFamily);
  const [period, setPeriod] = useState(30);
  const today = todayStr();
  const start = dayjs(today).startOf('month');
  const month = start.format('YYYY-MM-DD');
  const first = start.subtract(5, 'month').format('YYYY-MM-DD');
  const { months, total } = useMemo(() => monthlyExpenses(metrics?.entries ?? [], first, today),
    [metrics, first, today]);
  const stats = useMemo(() => playWindow(metrics?.days ?? [], today, period), [metrics, today, period]);
  if (!metrics) return <Typography>正在读取总览…</Typography>;
  const rows = metrics.familyStats;
  const selected = rows.find(row => row.id === family);
  const games = metrics.days.reduce((sum, d) => sum + (d.date >= month && d.date <= today ? d.count : 0), 0);
  const cards = family ? [
    ['累计打球', (selected?.games ?? 0) + ' 次', ''],
    ['累计训练', fmtHours((selected?.minutes ?? 0) / 60) + ' 小时', 'lessons'],
    ['累计花费', money(fromCents(selected?.cents ?? 0)), ''],
    ['剩余学时', fmtHours(metrics.remainingHours) + ' 小时', 'hours'],
  ] as const : [
    ['家庭总数', rows.length, 'families'],
    ['成员总数', rows.reduce((n, row) => n + (row.members ?? 0), 0), 'families'],
    ['本月打球', games + ' 次', ''],
    ['本月花费', money(fromCents(months.at(-1)?.total ?? 0)), ''],
  ] as const;

  return <Stack spacing={2} sx={{ width: '100%', maxWidth: 1700 }}>
    <Stack direction="row" sx={{ gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
      <Typography component="h2" variant="h6" sx={{ flexGrow: 1 }}>总览 · {scope}</Typography>
      {family && <Button size="small" onClick={() => switchFamily('')}>返回全部家庭</Button>}
    </Stack>
    <Grid container spacing={2}>
      {cards.map(([title, value, page]) => <Grid key={title} size={3}>
        <Card variant="outlined" sx={{ height: '100%' }}>
          <CardContent>
            <Typography variant="body2" color="text.secondary">{title}</Typography>
            <Typography variant="h4" sx={{ mt: 1, overflowWrap: 'anywhere', fontVariantNumeric: 'tabular-nums' }}>{value}</Typography>
            {page && <Button size="small" sx={{ mt: 1 }} onClick={() => onNavigate(page)}>
              {page === 'families' ? '管理家庭' : page === 'hours' ? '查看账户' : '查看课程'}
            </Button>}
            {!page && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>
              {title === '累计花费' ? '含无日期的历史充值' : '截至 ' + today}
            </Typography>}
          </CardContent>
        </Card>
      </Grid>)}
      <Grid size={6}>
        <SessionsChart metric={stats.count} free={stats.free.total} periodControl={
          <ToggleButtonGroup size="small" exclusive value={period} aria-label="打球趋势统计周期"
            onChange={(_, next) => { if (next) setPeriod(next); }}>
            {[7, 30, 90].map(n => <ToggleButton key={n} value={n}>{n} 天</ToggleButton>)}
          </ToggleButtonGroup>
        } />
      </Grid>
      <Grid size={6}>
        <Card variant="outlined" sx={{ height: '100%' }}><CardContent>
          <Typography variant="subtitle2" gutterBottom>费用构成</Typography>
          <Typography variant="h4">{money(fromCents(total))}</Typography>
          <Typography variant="caption" color="text.secondary">
            近六个月至今{metrics.undated > 0 && ' · 不含未注明日期的充值 ' + money(fromCents(metrics.undated))}
          </Typography>
          <BarChart height={260} margin={{ left: 0, right: 8, top: 12, bottom: 0 }}
            xAxis={[{ scaleType: 'band', data: months.map(m => Number(m.key.slice(5)) + '月') }]}
            series={categories.map(({ key, label, color }) => ({
              label, color, stack: 'expense', data: months.map(m => fromCents(m[key])),
              valueFormatter: value => money(value),
            }))} grid={{ horizontal: true }} />
        </CardContent></Card>
      </Grid>
      <Grid size={9}>
        {!family ? <FamilyUsage rows={rows} /> : <Card variant="outlined"><CardContent>
          <Typography variant="h6" gutterBottom>最近课程</Typography>
          {!metrics.recent.length && <Typography>还没有课程记录</Typography>}
          {metrics.recent.map(l => <Stack key={l.id} direction="row" sx={{ py: 1.5, gap: 2, flexWrap: 'wrap', borderBottom: 1, borderColor: 'divider' }}>
            <Typography variant="body2">{l.date} {l.time}</Typography>
            <Typography variant="body2">{l.kind}</Typography>
            <Typography variant="body2" color="text.secondary">{l.coach}</Typography>
          </Stack>)}
          <Button sx={{ mt: 2 }} onClick={() => onNavigate('lessons')}>查看全部课程</Button>
        </CardContent></Card>}
      </Grid>
      <Grid size={3}><ChartUserByCountry /></Grid>
    </Grid>
  </Stack>;
}
