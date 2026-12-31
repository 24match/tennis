
import MuiAvatar from '@mui/material/Avatar';
import MuiListItemAvatar from '@mui/material/ListItemAvatar';
import MenuItem from '@mui/material/MenuItem';
import ListItemText from '@mui/material/ListItemText';
import ListSubheader from '@mui/material/ListSubheader';
import Select, { selectClasses, SelectChangeEvent } from '@mui/material/Select';
import Divider from '@mui/material/Divider';
import { styled } from '@mui/material/styles';
import HomeRoundedIcon from '@mui/icons-material/HomeRounded';
import GroupRoundedIcon from '@mui/icons-material/GroupRounded';
import { useAppStore } from '../../../store/useAppStore';

const Avatar = styled(MuiAvatar)(({ theme }) => ({
  width: 28,
  height: 28,
  backgroundColor: (theme.vars || theme).palette.background.paper,
  color: (theme.vars || theme).palette.text.secondary,
  border: `1px solid ${(theme.vars || theme).palette.divider}`,
}));

const ListItemAvatar = styled(MuiListItemAvatar)({
  minWidth: 0,
  marginRight: 12,
});

/** 家庭数据范围切换（模板里的 workspace 切换器） */
export default function SelectContent() {
  const families = useAppStore((s) => s.data.families);
  const familyView = useAppStore((s) => s.familyView);
  const switchFamily = useAppStore((s) => s.switchFamily);

  const handleChange = (event: SelectChangeEvent) => {
    switchFamily(event.target.value);
  };

  return (
    <Select
      value={familyView}
      onChange={handleChange}
      displayEmpty
      inputProps={{ 'aria-label': '选择家庭数据范围' }}
      fullWidth
      sx={{
        maxHeight: 56,
        width: '100%',
        '&.MuiList-root': {
          p: '8px',
        },
        [`& .${selectClasses.select}`]: {
          display: 'flex',
          alignItems: 'center',
          gap: '2px',
          pl: 1,
        },
      }}
    >
      <ListSubheader sx={{ pt: 0 }}>数据范围</ListSubheader>
      <MenuItem value="">
        <ListItemAvatar>
          <Avatar alt="全部家庭">
            <HomeRoundedIcon sx={{ fontSize: '1rem' }} />
          </Avatar>
        </ListItemAvatar>
        <ListItemText primary="全部家庭" secondary="所有家庭的合计" />
      </MenuItem>
      {families.map((f) => (
        <MenuItem key={f.id} value={f.id}>
          <ListItemAvatar>
            <Avatar alt={f.name}>
              <GroupRoundedIcon sx={{ fontSize: '1rem' }} />
            </Avatar>
          </ListItemAvatar>
          <ListItemText
            primary={f.name}
            secondary={f.members ? `${f.members} 位成员` : undefined}
          />
        </MenuItem>
      ))}
      <Divider sx={{ mx: -1 }} />
    </Select>
  );
}
