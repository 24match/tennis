
import { useTheme } from '@mui/material/styles';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import Typography from '@mui/material/Typography';
import Stack from '@mui/material/Stack';
import { LineChart } from '@mui/x-charts/LineChart';
import type { PlayMetric } from '../../../utils/adminStats';

function AreaGradient({ color, id }: { color: string; id: string }) {
  return (
    <defs>
      <linearGradient id={id} x1="50%" y1="0%" x2="50%" y2="100%">
        <stop offset="0%" stopColor={color} stopOpacity={0.5} />
        <stop offset="100%" stopColor={color} stopOpacity={0} />
      </linearGradient>
    </defs>
  );
}

export default function SessionsChart({ metric, free, periodControl }: { free: number; metric: PlayMetric; periodControl: React.ReactNode }) {
  const theme = useTheme();
  const { labels: dates, data: values, total, comparison, trend } = metric;
  const colorPalette = [
    theme.palette.primary.light,
    theme.palette.primary.main,
    theme.palette.primary.dark,
  ];

  return (
    <Card variant="outlined" sx={{ width: '100%', height: '100%' }}>
      <CardContent>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
          <Typography component="h2" variant="subtitle2">打球趋势</Typography>
          {periodControl}
        </Stack>
        <Stack sx={{ justifyContent: 'space-between' }}>
          <Stack
            direction="row"
            sx={{
              alignContent: 'flex-start',
              alignItems: 'center',
              gap: 1,
            }}
          >
            <Typography variant="h4" component="p">
              {total.toLocaleString('zh-CN')} 次
            </Typography>
            <Chip
              size="small"
              color={trend === 'up' ? 'success' : trend === 'down' ? 'error' : 'default'}
              label={comparison}
            />
          </Stack>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            近 {dates.length} 天含免费场 {free} 次 · 对比前 {dates.length} 天
          </Typography>
        </Stack>
        {dates.length > 0 && (
          <LineChart
            colors={colorPalette}
            xAxis={[
              {
                scaleType: 'point',
                data: dates,
                tickInterval: (_value: unknown, i: number) => i % Math.ceil(dates.length / 6) === 0,
              },
            ]}
            series={[
              {
                id: 'games',
                label: '打球次数',
                showMark: false,
                curve: 'linear',
                area: true,
                data: values,
              },
            ]}
            height={250}
            margin={{ left: 0, right: 14, top: 16, bottom: 0 }}
            grid={{ horizontal: true }}
            sx={{
              '& .MuiAreaElement-series-games': {
                fill: "url('#games')",
              },
            }}
            hideLegend
          >
            <AreaGradient color={theme.palette.primary.main} id="games" />
          </LineChart>
        )}
      </CardContent>
    </Card>
  );
}
