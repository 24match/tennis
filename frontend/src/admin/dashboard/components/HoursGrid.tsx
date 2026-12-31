import { Stack } from '@mui/material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import { usePagination } from '../../../hooks/usePagination';
import { useAppStore } from '../../../store/useAppStore';
import { fmtHours, money } from '../../../utils/format';

const columns: GridColDef[] = [
  { field: 'family', headerName: '家庭', flex: 1, minWidth: 120 },
  { field: 'displayName', headerName: '成员', flex: 1, minWidth: 110 },
  { field: 'coach', headerName: '教练', flex: 1, minWidth: 110 },
  { field: 'totalHours', headerName: '总学时', type: 'number', valueFormatter: fmtHours },
  { field: 'usedHours', headerName: '已用学时', type: 'number', valueFormatter: fmtHours },
  { field: 'remainingHours', headerName: '剩余学时', type: 'number', valueFormatter: fmtHours },
  { field: 'lessonCount', headerName: '计入课程数', type: 'number', width: 110 },
  { field: 'totalCost', headerName: '累计充值', type: 'number', width: 130, valueFormatter: money },
];

export default function HoursGrid() {
  const { list, pager, status, listRef } = usePagination('hours');
  const families = useAppStore(s => s.data.families);
  const names = new Map(families.map(f => [f.id, f.name]));
  const rows = list.map(a => ({ ...a, family: names.get(a.familyId ?? '') ?? '—' }));
  return <Stack ref={listRef} spacing={2}>
    {status ?? <DataGrid columns={columns} rows={rows} disableColumnMenu disableColumnSorting
      hideFooter disableRowSelectionOnClick sx={{ minHeight: 160 }}
      localeText={{ noRowsLabel: '当前范围还没有学时账户' }} />}
    {pager}
  </Stack>;
}
