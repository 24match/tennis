import * as React from 'react';
import clsx from 'clsx';
import { animated, useSpring } from '@react-spring/web';
import { TransitionProps } from '@mui/material/transitions';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Collapse from '@mui/material/Collapse';
import Typography from '@mui/material/Typography';
import { RichTreeView } from '@mui/x-tree-view/RichTreeView';
import { useTreeItem, UseTreeItemParameters } from '@mui/x-tree-view/useTreeItem';
import {
  TreeItemContent,
  TreeItemIconContainer,
  TreeItemLabel,
  TreeItemRoot,
} from '@mui/x-tree-view/TreeItem';
import { TreeItemIcon } from '@mui/x-tree-view/TreeItemIcon';
import { TreeItemProvider } from '@mui/x-tree-view/TreeItemProvider';
import { useTreeItemModel } from '@mui/x-tree-view/hooks';
import { useTheme } from '@mui/material/styles';
import { useAppStore } from '../../../store/useAppStore';

type Color = 'blue' | 'green';

type SkillItemProps = {
  color?: Color;
  id: string;
  label: string;
  children?: SkillItemProps[];
};

function DotIcon({ color }: { color: string }) {
  return (
    <Box sx={{ marginRight: 1, display: 'flex', alignItems: 'center' }}>
      <svg width={6} height={6}>
        <circle cx={3} cy={3} r={3} fill={color} />
      </svg>
    </Box>
  );
}

const AnimatedCollapse = animated(Collapse);

function TransitionComponent(props: TransitionProps) {
  const style = useSpring({
    to: {
      opacity: props.in ? 1 : 0,
      transform: `translate3d(0,${props.in ? 0 : 20}px,0)`,
    },
  });

  return <AnimatedCollapse style={style} {...props} />;
}

interface CustomLabelProps {
  children: React.ReactNode;
  color?: Color;
  expandable?: boolean;
}

function CustomLabel({ color, expandable, children, ...other }: CustomLabelProps) {
  const theme = useTheme();
  const colors = {
    blue: (theme.vars || theme).palette.primary.main,
    green: (theme.vars || theme).palette.success.main,
  };

  const iconColor = color ? colors[color] : null;
  return (
    <TreeItemLabel {...other} sx={{ display: 'flex', alignItems: 'center' }}>
      {iconColor && <DotIcon color={iconColor} />}
      <Typography
        className="labelText"
        variant="body2"
        sx={{ color: 'text.primary' }}
      >
        {children}
      </Typography>
    </TreeItemLabel>
  );
}

interface CustomTreeItemProps
  extends Omit<UseTreeItemParameters, 'rootRef'>,
    Omit<React.HTMLAttributes<HTMLLIElement>, 'onFocus'> {}

const CustomTreeItem = React.forwardRef(function CustomTreeItem(
  props: CustomTreeItemProps,
  ref: React.Ref<HTMLLIElement>,
) {
  const { id, itemId, label, disabled, children, ...other } = props;

  const {
    getRootProps,
    getContentProps,
    getIconContainerProps,
    getLabelProps,
    getGroupTransitionProps,
    status,
  } = useTreeItem({ id, itemId, children, label, disabled, rootRef: ref });

  const item = useTreeItemModel<SkillItemProps>(itemId);
  const color = item?.color;
  return (
    <TreeItemProvider itemId={itemId} id={id}>
      <TreeItemRoot {...getRootProps(other)}>
        <TreeItemContent
          status={status}
          {...getContentProps({
            className: clsx('content', {
              expanded: status.expanded,
              selected: status.selected,
              focused: status.focused,
              disabled: status.disabled,
            }),
          })}
        >
          {status.expandable && (
            <TreeItemIconContainer {...getIconContainerProps()}>
              <TreeItemIcon status={status} />
            </TreeItemIconContainer>
          )}

          <CustomLabel {...getLabelProps({ color })} />
        </TreeItemContent>
        {children && (
          <TransitionComponent
            {...getGroupTransitionProps({ className: 'groupTransition' })}
          />
        )}
      </TreeItemRoot>
    </TreeItemProvider>
  );
});

/** 动作库分类树（真实数据：metrics.skills 按大类分组） */
export default function CustomizedTreeView() {
  const skills = useAppStore((s) => s.data.metrics?.skills) ?? [];

  const byCategory = new Map<string, typeof skills>();
  for (const skill of skills) {
    const key = skill.category || '未分类';
    const list = byCategory.get(key) ?? [];
    list.push(skill);
    byCategory.set(key, list);
  }

  const items: SkillItemProps[] = Array.from(byCategory, ([category, list], index) => ({
    id: `cat-${index}`,
    label: `${category}（${list.length}）`,
    children: list.map((skill) => ({
      id: `skill-${skill.id}`,
      label: `${skill.name} · 掌握 ${skill.count}/${skill.target}`,
      color: 'green' as Color,
    })),
  }));

  return (
    <Card
      variant="outlined"
      sx={{ display: 'flex', flexDirection: 'column', gap: '8px', flexGrow: 1 }}
    >
      <CardContent>
        <Typography component="h2" variant="subtitle2">
          动作库
        </Typography>
        {items.length > 0 ? (
          <RichTreeView<SkillItemProps>
            items={items}
            aria-label="动作库分类"
            defaultExpandedItems={items.slice(0, 2).map((i) => i.id)}
            sx={{
              m: '0 -8px',
              pb: '8px',
              height: 'fit-content',
              flexGrow: 1,
              overflowY: 'auto',
            }}
            slots={{ item: CustomTreeItem }}
          />
        ) : (
          <Typography variant="body2" sx={{ color: 'text.secondary', py: 2 }}>
            数据库里还没有动作记录。
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}
