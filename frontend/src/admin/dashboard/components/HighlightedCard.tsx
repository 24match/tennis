
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import BackupRoundedIcon from '@mui/icons-material/BackupRounded';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import { familyScope, useAppStore } from '../../../store/useAppStore';

/** 高亮卡：引导导出 JSON 备份 */
export default function HighlightedCard() {
  const scope = useAppStore(familyScope);
  const theme = useTheme();
  const isSmallScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const exportJSON = useAppStore((s) => s.exportJSON);

  return (
    <Card sx={{ height: '100%' }}>
      <CardContent>
        <BackupRoundedIcon />
        <Typography
          component="h2"
          variant="subtitle2"
          gutterBottom
          sx={{ fontWeight: '600' }}
        >
          导出数据库备份
        </Typography>
        <Typography sx={{ color: 'text.secondary', mb: '8px' }}>
          导出{scope}的课程、场地、装备和教练学时账户等数据。
        </Typography>
        <Button
          variant="contained"
          size="small"
          color="primary"
          endIcon={<ChevronRightRoundedIcon />}
          fullWidth={isSmallScreen}
          onClick={() => exportJSON()}
        >
          导出 JSON
        </Button>
      </CardContent>
    </Card>
  );
}
