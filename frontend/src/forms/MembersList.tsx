import { useEffect, useState } from 'react'
import { HintBox } from '../components/ui/HintBox'
import { Icon } from '../components/ui/Icon'
import { Modal } from '../components/ui/Modal'
import { fetchUsers } from '../api/client'
import { useAppStore } from '../store/useAppStore'
import { askConfirm } from '../store/useConfirmStore'
import { Button } from '@mui/material'

interface MemberRow {
  id: string
  username: string
  displayName: string
  role: string
}

/** 家庭成员列表（超级管理员可重置成员密码） */
export function MembersList({ familyId, familyName }: { familyId: string; familyName?: string }) {
  const closeModal = useAppStore((s) => s.closeModal)
  const showToast = useAppStore((s) => s.showToast)
  const [list, setList] = useState<MemberRow[] | null>(null)

  useEffect(() => {
    let alive = true
    fetchUsers(familyId)
      .then((rows) => {
        if (alive) setList(rows as MemberRow[])
      })
      .catch((err) => {
        if (!alive) return
        setList([])
        showToast('读取成员失败：' + (err instanceof Error ? err.message : '未知错误'), 'error')
      })
    return () => {
      alive = false
    }
  }, [familyId, showToast])

  return (
    <Modal
      title={`${familyName || '家庭'} · 成员`}
      eyebrow="MEMBERS"
      onClose={closeModal}
      footer={
        <Button variant="outlined" type="button" onClick={closeModal}>
          关闭
        </Button>
      }
    >
      <div className="member-list">
        {list === null ? (
          <HintBox sx={{ mt: 0 }}>正在读取成员…</HintBox>
        ) : list.length === 0 ? (
          <HintBox sx={{ mt: 0 }}>这个家庭还没有成员。</HintBox>
        ) : (
          list.map((u) => (
            <div className="member-row" key={u.id}>
              <span>
                <b>{u.displayName || u.username}</b> <code>{u.username}</code>
              </span>
              <span className="member-ops">
                <span className="member-role">{u.role === 'super' ? '超级管理员' : '成员'}</span>
                <ResetMemberButton member={u} />
              </span>
            </div>
          ))
        )}
      </div>
      <HintBox>成员账号由超级管理员创建；重置后密码统一为 123456，且该账号现有登录会话会失效。</HintBox>
    </Modal>
  )
}

export function ResetMemberButton({ member }: { member: MemberRow }) {
  const resetMemberPassword = useAppStore(s => s.resetMemberPassword)
  const onResetPassword = async (u: MemberRow) => {
    const name = u.displayName || u.username
    const ok = await askConfirm(
      `确定把「${name}」（${u.username}）的密码重置为 123456 吗？重置后该账号已登录的设备会立即退出。`,
      { title: '重置密码', confirmText: '重置密码' },
    )
    if (ok) await resetMemberPassword(u.id)
  }

  return (
    <Button startIcon={<Icon name="key" size={14} />} variant="outlined" size="small"
      onClick={() => onResetPassword(member)}>
      重置密码
    </Button>
  )
}
