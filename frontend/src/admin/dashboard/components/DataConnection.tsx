import * as React from 'react';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Grid from '@mui/material/Grid';
import Button from '@mui/material/Button';
import Alert from '@mui/material/Alert';
import CloudDoneRoundedIcon from '@mui/icons-material/CloudDoneRounded';
import CloudOffRoundedIcon from '@mui/icons-material/CloudOffRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import UploadRoundedIcon from '@mui/icons-material/UploadRounded';
import PlayCircleOutlineRoundedIcon from '@mui/icons-material/PlayCircleOutlineRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import StorageRoundedIcon from '@mui/icons-material/StorageRounded';
import Copyright from '../internals/components/Copyright';
import { familyScope, useAppStore } from '../../../store/useAppStore';

export default function DataConnection({ status }: { status: boolean }) {
  const version = useAppStore(s => s.appVersion);
  const scope = useAppStore(familyScope)
  const hasFamily = useAppStore(s => Boolean(s.familyView))
  const metrics = useAppStore((s) => s.data.metrics);
  const online = useAppStore((s) => s.online);
  const lastError = useAppStore((s) => s.lastError);
  const dbInfo = useAppStore((s) => s.dbInfo);
  const countsText = useAppStore((s) => s.countsText);
  const exportJSON = useAppStore((s) => s.exportJSON);
  const importJSON = useAppStore((s) => s.importJSON);
  const loadDemo = useAppStore((s) => s.loadDemo);
  const clearAll = useAppStore((s) => s.clearAll);
  const testConnection = useAppStore((s) => s.testConnection);

  React.useEffect(() => {
    if (status) void testConnection(true);
  }, [status, testConnection]);

  const fileRef = React.useRef<HTMLInputElement>(null);

  const stats: Array<[string, number]> = [
    ['课程', metrics?.summary.familyTotals.lessons ?? 0],
    ['场地', metrics?.bookingCount ?? 0],
    ['装备', metrics?.summary.familyTotals.rackets ?? 0],
    ['大类', metrics?.skills.length ?? 0],
  ];

  return (
    <Stack sx={{ width: '100%', maxWidth: 1700 }} spacing={2}>
      <Typography component="h2" variant="h6" sx={{ mb: 1 }}>
        {status ? '系统状态' : '数据维护'}
      </Typography>

      <Grid container spacing={2} columns={12}>
        {status ? (
        <Grid size={12}>
          <Card variant="outlined" sx={{ height: '100%' }}>
            <CardContent>
              <Stack direction="row" sx={{ alignItems: 'center', gap: 1.5, mb: 2 }}>
                <StorageRoundedIcon fontSize="small" />
                <Typography variant="subtitle2" sx={{ fontWeight: 600, flexGrow: 1 }}>
                  数据库状态
                </Typography>
                <Chip
                  size="small"
                  color={online ? 'success' : 'error'}
                  variant="outlined"
                  icon={online ? <CloudDoneRoundedIcon /> : <CloudOffRoundedIcon />}
                  label={online ? '已连接' : '未连接'}
                />
              </Stack>
              <Alert severity={online ? 'success' : 'error'} variant="outlined">
                {online ? (
                  <>
                    连接正常 · {dbInfo || 'PostgreSQL'}
                    {countsText ? `（${countsText}）` : ''}
                  </>
                ) : lastError || '尚未连接'}
              </Alert>
              <Typography variant="body2" sx={{ color: 'text.secondary', mt: 2 }}>
                服务版本 {version || '未知'}
              </Typography>
              <Button
                size="small"
                variant="outlined"
                sx={{ mt: 2 }}
                onClick={() => testConnection()}
              >
                重新测试连接
              </Button>
            </CardContent>
          </Card>
        </Grid>

        ) : (
        <Grid size={12}>
          <Card variant="outlined" sx={{ height: '100%' }}>
            <CardContent>
              <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 2 }}>
                备份与维护 · {scope}
              </Typography>
              {!hasFamily && <Alert severity="info" sx={{ mb: 2 }}>导入和写入演示数据前，请在导航菜单选择一个家庭。</Alert>}
              <Stack direction="row" spacing={1.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
                <Button
                  startIcon={<DownloadRoundedIcon />}
                  variant="outlined"
                  onClick={() => exportJSON()}
                >
                  导出 JSON
                </Button>
                <Button
                  startIcon={<UploadRoundedIcon />}
                  variant="outlined"
                  disabled={!hasFamily} onClick={() => fileRef.current?.click()}
                >
                  导入 JSON
                </Button>
              </Stack>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) importJSON(f);
                  e.target.value = '';
                }}
              />
              <Divider sx={{ my: 2 }} />
              <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1.5 }}>
                当前范围记录
              </Typography>
              <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
                {stats.map(([k, v]) => (
                  <Chip
                    key={k}
                    variant="outlined"
                    label={`${k} ${v}`}
                    sx={{ fontWeight: 600 }}
                  />
                ))}
              </Stack>
            </CardContent>
          </Card>
          <Card variant="outlined" sx={{ mt: 2, borderColor: 'error.main' }}>
            <CardContent>
              <Typography variant="subtitle2" color="error" sx={{ mb: 1.5 }}>危险操作 · {scope}</Typography>
              <Stack direction="row" spacing={1.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
                <Button
                  startIcon={<PlayCircleOutlineRoundedIcon />}
                  variant="outlined"
                  disabled={!hasFamily} onClick={() => loadDemo()}
                >
                  写入演示数据
                </Button>
                <Button
                  startIcon={<DeleteOutlineRoundedIcon />}
                  variant="outlined"
                  color="error"
                  onClick={() => clearAll()}
                >
                  清空业务数据
                </Button>
              </Stack>
              <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1.5 }}>
                清空将永久删除{scope}的课程、场地、装备和教练学时账户，保留动作库。请先导出备份。
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        )}
      </Grid>
      <Copyright sx={{ my: 4 }} />
    </Stack>
  );
}
