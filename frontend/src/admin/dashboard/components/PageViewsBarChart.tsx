
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import Typography from '@mui/material/Typography';
import Stack from '@mui/material/Stack';
import { BarChart } from '@mui/x-charts/BarChart';
import { useTheme } from '@mui/material/styles';
import { useAppStore } from '../../../store/useAppStore';
import { COURT_TYPES } from '../../../constants';

/** 场地类型分布：各类型场地次数，按「上课 / 非上课」堆叠 */
export default function PageViewsBarChart() {
  const theme = useTheme();
  const courts = useAppStore((s) => s.data.metrics?.courts) ?? [];

  const byType = new Map(courts.map((c) => [c.type, c]));
  const labels = COURT_TYPES.filter((t) => byType.has(t.id));
  const xAxisData = labels.map((t) => t.label);
  const linked = labels.map((t) => byType.get(t.id)!.linked);
  const practice = labels.map((t) => byType.get(t.id)!.n - byType.get(t.id)!.linked);
  const totalN = courts.reduce((sum, c) => sum + c.n, 0);
  const totalLinked = courts.reduce((sum, c) => sum + c.linked, 0);

  const colorPalette = [
    (theme.vars || theme).palette.primary.dark,
    (theme.vars || theme).palette.primary.main,
  ];

  return (
    <Card variant="outlined" sx={{ width: '100%' }}>
      <CardContent>
        <Typography component="h2" variant="subtitle2" gutterBottom>
          场地类型分布
        </Typography>
        <Stack sx={{ justifyContent: 'space-between' }}>
          <Stack
            direction="row"
            sx={{
              alignContent: { xs: 'center', sm: 'flex-start' },
              alignItems: 'center',
              gap: 1,
            }}
          >
            <Typography variant="h4" component="p">
              {totalN}
            </Typography>
            <Chip
              size="small"
              color="primary"
              variant="outlined"
              label={`上课 ${Math.round((totalLinked / Math.max(1, totalN)) * 100)}%`}
            />
          </Stack>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            全部日期 · 按上课与非上课统计
          </Typography>
        </Stack>
        {totalN > 0 && (
          <BarChart
            borderRadius={8}
            colors={colorPalette}
            xAxis={
              [
                {
                  scaleType: 'band',
                  categoryGapRatio: 0.5,
                  data: xAxisData,
                },
              ] as any
            }
            series={[
              {
                id: 'lesson',
                label: '上课场地',
                data: linked,
                stack: 'A',
              },
              {
                id: 'practice',
                label: '非上课场地',
                data: practice,
                stack: 'A',
              },
            ]}
            height={250}
            margin={{ left: 50, right: 0, top: 20, bottom: 20 }}
            grid={{ horizontal: true }}
            hideLegend
          />
        )}
      </CardContent>
    </Card>
  );
}
