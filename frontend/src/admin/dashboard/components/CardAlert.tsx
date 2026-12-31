import { Chip } from '@mui/material';
import { useAppStore } from '../../../store/useAppStore';

export default function CardAlert() {
  const online = useAppStore(s => s.online);
  return <Chip size="small" variant="outlined" sx={{ mx: 2, mb: 1.5, alignSelf: 'start', flexShrink: 0 }}
    color={online ? 'success' : 'error'} label={online ? '数据库已连接' : '数据库未连接'} />;
}
