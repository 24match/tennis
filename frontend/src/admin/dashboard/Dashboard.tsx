import * as React from 'react';
import type {} from '@mui/x-date-pickers/themeAugmentation';
import type {} from '@mui/x-charts/themeAugmentation';
import type {} from '@mui/x-data-grid/themeAugmentation';
import type {} from '@mui/x-tree-view/themeAugmentation';
import { alpha } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import 'dayjs/locale/zh-cn';
import Header from './components/Header';
import MainGrid from './components/MainGrid';
import FamiliesGrid from './components/FamiliesGrid';
import DataConnection from './components/DataConnection';
import SideMenu from './components/SideMenu';
import AppTheme from '../shared-theme/AppTheme';
import {
  chartsCustomizations,
  dataGridCustomizations,
  datePickersCustomizations,
  treeViewCustomizations,
} from './theme/customizations';

import { currentPage, pageLabels, type AdminPage } from './pages';
import { familyScope, useAppStore } from '../../store/useAppStore';
import { Typography } from '@mui/material';
import CustomizedDataGrid from './components/CustomizedDataGrid';
import HoursGrid from './components/HoursGrid';

const xThemeComponents = {
  ...chartsCustomizations,
  ...dataGridCustomizations,
  ...datePickersCustomizations,
  ...treeViewCustomizations,
};

export default function Dashboard() {
  const [page, setPage] = React.useState(currentPage);
  const scope = useAppStore(familyScope);
  React.useEffect(() => {
    const update = () => setPage(currentPage());
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  React.useEffect(() => { window.scrollTo(0, 0); }, [page]);
  function navigate(next: AdminPage) {
    window.location.hash = 'admin/' + next;
    setPage(next);
  }

  return (
    <AppTheme themeComponents={xThemeComponents}>
      <LocalizationProvider dateAdapter={AdapterDayjs} adapterLocale="zh-cn">
        <CssBaseline enableColorScheme />
        <Box sx={{ display: 'flex' }}>
          <SideMenu page={page} onNavigate={navigate} />
          {/* 主内容区 */}
          <Box
            component="main"
            sx={(theme) => ({
              flexGrow: 1,
              backgroundColor: theme.vars
                ? `rgba(${theme.vars.palette.background.defaultChannel} / 1)`
                : alpha(theme.palette.background.default, 1),
              overflow: 'auto',
            })}
          >
            <Stack
              spacing={2}
              sx={{
                alignItems: 'center',
                mx: 3,
                minWidth: 960,
                pb: 5,
              }}
            >
              <Header page={page} />
              {page === 'overview' && <MainGrid onNavigate={navigate} />}
              {page === 'families' && <FamiliesGrid />}
              {(page === 'lessons' || page === 'hours') && (
                <Stack spacing={2} sx={{ width: '100%', maxWidth: 1700 }}>
                  <Typography variant="h6" component="h2">{pageLabels[page]} · {scope}</Typography>
                  {page === 'lessons' ? <CustomizedDataGrid /> : <HoursGrid />}
                </Stack>
              )}
              {(page === 'data' || page === 'status') && <DataConnection status={page === 'status'} />}
            </Stack>
          </Box>
        </Box>
      </LocalizationProvider>
    </AppTheme>
  );
}
