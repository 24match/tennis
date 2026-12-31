
import Stack from '@mui/material/Stack';
import NavbarBreadcrumbs from './NavbarBreadcrumbs';
import ColorModeIconDropdown from '../../shared-theme/ColorModeIconDropdown';
import type { AdminPage } from '../pages';

export default function Header({ page }: { page: AdminPage }) {
  return (
    <Stack
      direction="row"
      sx={{
        width: '100%',
        alignItems: 'center',
        justifyContent: 'space-between',
        maxWidth: 1700,
        pt: 1.5,
      }}
      spacing={2}
    >
      <NavbarBreadcrumbs page={page} />
      <Stack direction="row" sx={{ gap: 1 }}>
        <ColorModeIconDropdown />
      </Stack>
    </Stack>
  );
}
