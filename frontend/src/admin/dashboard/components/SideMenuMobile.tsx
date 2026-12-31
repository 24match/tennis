import OptionsMenu from './OptionsMenu';
import Avatar from '@mui/material/Avatar';
import Divider from '@mui/material/Divider';
import Drawer, { drawerClasses } from '@mui/material/Drawer';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import SelectContent from './SelectContent';
import MenuContent from './MenuContent';
import CardAlert from './CardAlert';
import type { AdminPage } from '../pages';
import { useAppStore } from '../../../store/useAppStore';

interface SideMenuMobileProps {
  page: AdminPage;
  onNavigate: (page: AdminPage) => void;
  open: boolean | undefined;
  toggleDrawer: (newOpen: boolean) => () => void;
}

export default function SideMenuMobile({
  page,
  onNavigate,
  open,
  toggleDrawer,
}: SideMenuMobileProps) {
  const me = useAppStore((s) => s.data.me);


  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={toggleDrawer(false)}
      sx={{
        zIndex: (theme) => theme.zIndex.drawer + 1,
        [`& .${drawerClasses.paper}`]: {
          backgroundImage: 'none',
          backgroundColor: 'background.paper',
        },
      }}
    >
      <Stack
        sx={{
          width: 'min(300px, 92dvw)',
          height: '100%',
        }}
      >
        <Stack direction="row" sx={{ p: 2, pb: 0, gap: 1 }}>
          <Stack
            direction="row"
            sx={{ gap: 1, alignItems: 'center', flexGrow: 1, p: 1 }}
          >
            <Avatar
              sizes="small"
              sx={{ width: 24, height: 24, bgcolor: 'primary.main' }}
            >
              {(me?.displayName || me?.username || 'A').slice(0, 1)}
            </Avatar>
            <Typography component="p" variant="h6">
              {me?.displayName || me?.username || '超级管理员'}
            </Typography>
          </Stack>
          <OptionsMenu onAction={toggleDrawer(false)} />
        </Stack>
        <Stack sx={{ p: 2 }}><SelectContent /></Stack>
        <Divider />
        <Stack sx={{ flexGrow: 1 }}>
          <MenuContent
            page={page}
            onNavigate={(next) => {
              onNavigate(next);
              toggleDrawer(false)();
            }}
          />
          <Divider />
        </Stack>
        <CardAlert />
      </Stack>
    </Drawer>
  );
}
