import { useEffect, useState } from 'react'
import { Modal } from '../components/ui/Modal'
import { fetchUsers } from '../api/client'
import { useAppStore } from '../store/useAppStore'
import { Button } from '@mui/material'

interface MemberRow {
  id: string
  username: string
  displayName: string
  role: string
}

/** 家庭成员列表（只读） */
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
          <p className="hint" style={{ margin: 0 }}>
            正在读取成员…
          </p>
        ) : list.length === 0 ? (
          <p className="hint" style={{ margin: 0 }}>
            这个家庭还没有成员。
          </p>
        ) : (
          list.map((u) => (
            <div className="member-row" key={u.id}>
              <span>
                <b>{u.displayName || u.username}</b> <code>{u.username}</code>
              </span>
              <span className="member-role">{u.role === 'super' ? '超级管理员' : '成员'}</span>
            </div>
          ))
        )}
      </div>
      <p className="hint">成员账号由超级管理员创建，密码需要线下告知本人。</p>
    </Modal>
  )
}
