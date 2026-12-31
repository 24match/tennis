import { useEffect, useMemo, useState } from 'react';
import { Alert, Button, IconButton, Menu, MenuItem, Stack,
  TextField, Typography } from '@mui/material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import { zhCN } from '@mui/x-data-grid/locales';
import MoreHorizRounded from '@mui/icons-material/MoreHorizRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import { fetchUsers, type FamilyUser } from '../../../api/client';
import { ResetMemberButton } from '../../../forms/MembersList';
import { useAppStore } from '../../../store/useAppStore';
import { askConfirm } from '../../../store/useConfirmStore';
import type { Family } from '../../../types';

function MemberRows({ users }: { users: FamilyUser[] }) {
  return <Stack spacing={1.5} sx={{ py: 1.5, width: '100%' }}>
    {!users.length && <Typography variant="body2">这个家庭还没有成员</Typography>}
    {users.map(u => <Stack key={u.id} direction="row" sx={{ alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
      <Typography variant="body2" sx={{ flexGrow: 1, overflowWrap: 'anywhere' }}>
        {u.displayName || u.username} · @{u.username}
      </Typography>
      <ResetMemberButton member={u} />
    </Stack>)}
  </Stack>;
}

export default function FamiliesGrid() {
  const families = useAppStore(s => s.data.families);
  const openModal = useAppStore(s => s.openModal);
  const removeFamily = useAppStore(s => s.removeFamily);
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState('');
  const [menu, setMenu] = useState<{ anchor: HTMLElement; family: Family }>();
  const [users, setUsers] = useState<FamilyUser[]>([]);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    fetchUsers('').then(list => {
      if (active) setUsers(list.filter(u => u.role === 'member'));
    }).catch(() => {
      if (active) { setUsers([]); setError(true); }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [families, retry]);

  const members = useMemo(() => {
    const map = new Map<string, FamilyUser[]>();
    for (const u of users) {
      const group = map.get(u.familyId) ?? [];
      group.push(u);
      map.set(u.familyId, group);
    }
    return map;
  }, [users]);
  const q = query.trim().toLowerCase();
  const rows = families.filter(f => f.name.toLowerCase().includes(q) ||
    members.get(f.id)?.some(u => [u.displayName, u.username].some(s => s.toLowerCase().includes(q))));
  const empty = q ? '没有匹配的家庭或成员' : '还没有家庭，请先新建家庭';
  const deleteFamily = async (family: Family) => {
    setMenu(undefined);
    if (await askConfirm('删除「' + family.name + '」会同时删除成员和全部记录，且不可恢复。确定继续吗？',
      { title: '删除家庭', confirmText: '删除家庭', destructive: true })) await removeFamily(family.id);
  };
  function actions(f: Family) {
    return <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
      <Button size="small" disabled={loading} onClick={() => error
        ? openModal({ kind: 'members', familyId: f.id, familyName: f.name })
        : setExpanded(expanded === f.id ? '' : f.id)}>
        {expanded === f.id ? '收起成员' : '查看成员'}
      </Button>
      <Button size="small" variant="outlined" onClick={() => openModal({ kind: 'member', familyId: f.id })}>添加成员</Button>
      <IconButton size="small" aria-label={f.name + '更多操作'} onClick={e => setMenu({ anchor: e.currentTarget, family: f })}>
        <MoreHorizRounded />
      </IconButton>
    </Stack>;
  }
  const columns: GridColDef<Family>[] = [
    { field: 'name', headerName: '家庭名称', minWidth: 180, flex: 1,
      renderCell: ({ row }) => <Stack sx={{ py: 1.5, width: '100%', whiteSpace: 'normal' }}>
        <Typography variant="subtitle2">{row.name}</Typography>
        {expanded === row.id && !loading && <MemberRows users={members.get(row.id) ?? []} />}
      </Stack> },
    { field: 'members', headerName: '成员数', width: 100, type: 'number' },
    { field: 'actions', headerName: '成员管理', width: 252, sortable: false, renderCell: ({ row }) => actions(row) },
  ];
  return <Stack spacing={2} sx={{ width: '100%', maxWidth: 1700 }}>
    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
      <Typography component="h2" variant="h6">家庭与成员</Typography>
      <Button variant="contained" size="small" startIcon={<AddRounded />} onClick={() => openModal({ kind: 'family' })}>新建家庭</Button>
    </Stack>
    <Typography variant="body2" color="text.secondary">全部 {families.length} 个家庭 · {families.reduce((n, f) => n + (f.members ?? 0), 0)} 位成员</Typography>
    <TextField size="small" placeholder="搜索家庭名称、成员昵称或账号" slotProps={{ htmlInput: { 'aria-label': '搜索家庭或成员' } }} value={query} onChange={e => setQuery(e.target.value)} />
    {error && <Alert severity="warning" action={<Button onClick={() => setRetry(retry + 1)}>重试</Button>}>成员列表读取失败，暂时只能按家庭搜索。</Alert>}
    <DataGrid columns={columns} rows={rows} loading={loading} disableColumnMenu disableRowSelectionOnClick
      getRowHeight={({ id }) => expanded === id ? 'auto' : 58}
      localeText={{ ...zhCN.components.MuiDataGrid.defaultProps.localeText, noRowsLabel: empty }}
      initialState={{ pagination: { paginationModel: { page: 0, pageSize: 10 } } }}
      pageSizeOptions={[10, 20, 50]} hideFooter={rows.length <= 10}
      sx={{ minHeight: 160, flex: 'none', '& .MuiDataGrid-cell': { display: 'flex', alignItems: 'center' } }} />
    <Menu open={Boolean(menu)} anchorEl={menu?.anchor} onClose={() => setMenu(undefined)}>
      <MenuItem sx={{ color: 'error.main' }} onClick={() => menu && deleteFamily(menu.family)}>删除家庭</MenuItem>
    </Menu>
  </Stack>;
}
