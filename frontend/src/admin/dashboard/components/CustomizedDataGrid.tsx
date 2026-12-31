import * as React from 'react';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import { usePagination } from '../../../hooks/usePagination';
import { useAppStore } from '../../../store/useAppStore';

const columns: GridColDef[] = [
  { field: 'date', headerName: '日期', width: 108 },
  { field: 'family', headerName: '家庭', minWidth: 100, flex: 1 },
  { field: 'kind', headerName: '类型', width: 100 },
  { field: 'coach', headerName: '教练', width: 100 },
  { field: 'duration', headerName: '时长（分钟）', width: 106, type: 'number' },
  { field: 'hours', headerName: '计入学时', width: 86 },
  { field: 'time', headerName: '时间', width: 82 },
];

export default function CustomizedDataGrid() {
  const families = useAppStore(s => s.data.families);
  const [query, setQuery] = React.useState('');
  const { listRef, list, status, pager } = usePagination('lessons', { q: query.trim() });
  const names = new Map(families.map(f => [f.id, f.name]));
  const rows = list.map(l => ({
    ...l,
    family: names.get(l.familyId ?? '') ?? '—',
    coach: l.coach || '—',
    hours: l.countHours && l.kind !== '体验课' && l.kind !== '自主练习' ? '是' : '否',
  }));

  return (
    <Stack ref={listRef} spacing={1.5} sx={{ minWidth: 0 }}>
      <TextField size="small" placeholder="搜索日期、课程类型、教练或动作" slotProps={{ htmlInput: { 'aria-label': '搜索课程' } }}
        value={query} onChange={event => setQuery(event.target.value)} />
      {status ?? (
        <DataGrid
          rows={rows}
          columns={columns}
          disableColumnMenu
          disableColumnSorting
          disableRowSelectionOnClick
          hideFooter
          density="compact"
          localeText={{ noRowsLabel: query.trim() ? '没有匹配的课程' : '还没有课程记录' }}
          sx={{ minHeight: 160 }}
        />
      )}
      {pager}
    </Stack>
  );
}
