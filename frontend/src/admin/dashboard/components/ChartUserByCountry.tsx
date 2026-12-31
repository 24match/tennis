import * as React from 'react';
import { PieChart } from '@mui/x-charts/PieChart';
import { useDrawingArea } from '@mui/x-charts/hooks';
import { styled } from '@mui/material/styles';
import Typography from '@mui/material/Typography';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import LinearProgress, { linearProgressClasses } from '@mui/material/LinearProgress';
import { useAppStore } from '../../../store/useAppStore';
import { COURT_TYPES } from '../../../constants';

interface StyledTextProps {
  variant: 'primary' | 'secondary';
}

const StyledText = styled('text', {
  shouldForwardProp: (prop) => prop !== 'variant',
})<StyledTextProps>(({ theme }) => ({
  textAnchor: 'middle',
  dominantBaseline: 'central',
  fill: (theme.vars || theme).palette.text.secondary,
  variants: [
    {
      props: {
        variant: 'primary',
      },
      style: {
        fontSize: theme.typography.h5.fontSize,
      },
    },
    {
      props: ({ variant }) => variant !== 'primary',
      style: {
        fontSize: theme.typography.body2.fontSize,
      },
    },
    {
      props: {
        variant: 'primary',
      },
      style: {
        fontWeight: theme.typography.h5.fontWeight,
      },
    },
    {
      props: {
        variant: 'primary',
      },
      style: {
        fontWeight: theme.typography.body2.fontWeight,
      },
    },
  ],
}));

interface PieCenterLabelProps {
  primaryText: string;
  secondaryText: string;
}

function PieCenterLabel({ primaryText, secondaryText }: PieCenterLabelProps) {
  const { width, height, left, top } = useDrawingArea();
  const primaryY = top + height / 2 - 10;
  const secondaryY = primaryY + 24;

  return (
    <React.Fragment>
      <StyledText variant="primary" x={left + width / 2} y={primaryY}>
        {primaryText}
      </StyledText>
      <StyledText variant="secondary" x={left + width / 2} y={secondaryY}>
        {secondaryText}
      </StyledText>
    </React.Fragment>
  );
}

const colors = [
  'hsl(220, 20%, 65%)',
  'hsl(220, 20%, 42%)',
  'hsl(220, 20%, 35%)',
  'hsl(220, 20%, 25%)',
];

/** 场地类型占比（环形饼图 + 进度条列表） */
export default function ChartUserByCountry() {
  const courts = useAppStore((s) => s.data.metrics?.courts) ?? [];

  const total = courts.reduce((sum, c) => sum + c.n, 0);
  const items = [...courts]
    .sort((a, b) => b.n - a.n)
    .map((c, index) => {
      const meta = COURT_TYPES.find((t) => t.id === c.type);
      return {
        name: meta?.label || c.type,
        value: c.n,
        pct: total > 0 ? Math.round((c.n / total) * 100) : 0,
        color: colors[index % colors.length],
      };
    });
  const pieData = items.map((item, index) => ({ id: index, value: item.value, label: item.name }));

  return (
    <Card
      variant="outlined"
      sx={{ display: 'flex', flexDirection: 'column', gap: '8px', flexGrow: 1 }}
    >
      <CardContent>
        <Typography component="h2" variant="subtitle2">
          场地类型占比
        </Typography>
        {!total && <Typography color="text.secondary">暂无场地记录</Typography>}
        {total > 0 && (
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <PieChart
              colors={colors}
              margin={{ left: 0, right: 0, top: 0, bottom: 0 }}
              series={[
                {
                  data: pieData,
                  innerRadius: '68%',
                  outerRadius: '90%',
                  paddingAngle: 0,
                  highlightScope: { highlight: 'item', fade: 'global' },
                },
              ]}
              height={188}
              hideLegend
            >
              <PieCenterLabel primaryText={String(total)} secondaryText="总场次" />
            </PieChart>
          </Box>
        )}
        {items.map((item, index) => (
          <Stack
            key={index}
            direction="row"
            sx={{ alignItems: 'center', gap: 2, pb: 2 }}
          >
            <Box
              aria-hidden="true"
              sx={{ width: 14, height: 14, borderRadius: '50%', bgcolor: item.color, flexShrink: 0 }}
            />
            <Stack sx={{ gap: 1, flexGrow: 1 }}>
              <Stack
                direction="row"
                sx={{
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 2,
                }}
              >
                <Typography variant="body2" sx={{ fontWeight: '500' }}>
                  {item.name}
                </Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                  {item.pct}%
                </Typography>
              </Stack>
              <LinearProgress
                variant="determinate"
                aria-label="各类型场地占比"
                value={item.pct}
                sx={{
                  [`& .${linearProgressClasses.bar}`]: {
                    backgroundColor: item.color,
                  },
                }}
              />
            </Stack>
          </Stack>
        ))}
      </CardContent>
    </Card>
  );
}
