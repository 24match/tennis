import { List, ListItemButton, ListItemIcon, ListItemText, Stack, Typography } from '@mui/material';
import DashboardRounded from '@mui/icons-material/DashboardRounded';
import PeopleRounded from '@mui/icons-material/PeopleRounded';
import StorageRounded from '@mui/icons-material/StorageRounded';
import MenuBookRounded from '@mui/icons-material/MenuBookRounded';
import EventNoteRounded from '@mui/icons-material/EventNoteRounded';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import MonitorHeartRounded from '@mui/icons-material/MonitorHeartRounded';
import { pageLabels, type AdminPage } from '../pages';
import { useAppStore } from '../../../store/useAppStore';

const icons = { overview: DashboardRounded, families: PeopleRounded, lessons: EventNoteRounded,
  hours: ScheduleRounded, data: StorageRounded, status: MonitorHeartRounded };

export default function MenuContent({ page, onNavigate }: {
  page: AdminPage; onNavigate: (page: AdminPage) => void;
}) {
  const setAdminMode = useAppStore(s => s.setAdminMode);
  function item(key: AdminPage) {
    const Icon = icons[key];
    return <ListItemButton selected={key === page} onClick={() => onNavigate(key)}>
      <ListItemIcon><Icon /></ListItemIcon><ListItemText primary={pageLabels[key]} />
    </ListItemButton>;
  }
  return (
    <Stack sx={{ flexGrow: 1, p: 1, justifyContent: 'space-between',
      '& .MuiListItemIcon-root': { minWidth: 32 },
      '& .MuiListItemButton-root': { borderRadius: 1, minHeight: 40 },
      '& .MuiTypography-overline': { display: 'block', mt: 1.5 } }}>
      <List dense>
        {item('overview')}
        <Typography variant="overline" sx={{ px: 1.5, color: 'text.secondary' }}>管理</Typography>
        {item('families')}
        {item('lessons')}
        {item('hours')}
        <Typography variant="overline" sx={{ px: 1.5, color: 'text.secondary' }}>系统</Typography>
        {item('data')}
        {item('status')}
      </List>
      <ListItemButton sx={{ flexGrow: 0 }} onClick={() => setAdminMode(false)}>
        <ListItemIcon><MenuBookRounded /></ListItemIcon>
        <ListItemText primary="返回家庭课记" />
      </ListItemButton>
    </Stack>
  );
}
