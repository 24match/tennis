import { useState } from 'react'
import { HintBox } from '../components/ui/HintBox'
import { Modal } from '../components/ui/Modal'
import { SubmitButton } from '../components/ui/SubmitButton'
import { SelectInput, TextInput } from '../components/ui/fields'
import { useAppStore } from '../store/useAppStore'
import { Button } from '@mui/material'

/** 添加家庭成员 */
export function MemberForm({ familyId }: { familyId?: string }) {
  const families = useAppStore((s) => s.data.families)
  const closeModal = useAppStore((s) => s.closeModal)
  const createMember = useAppStore((s) => s.createMember)

  const [selFamily, setSelFamily] = useState(familyId || families[0]?.id || '')
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')

  const onSubmit = async () => {
    await createMember({
      familyId: selFamily,
      username: username.trim(),
      displayName: displayName.trim(),
      password,
    })
  }

  return (
    <Modal
      title="添加家庭成员"
      eyebrow="NEW MEMBER"
      onClose={closeModal}
      onSubmit={onSubmit}
      footer={
        <>
          <Button variant="outlined" type="button" onClick={closeModal}>
            取消
          </Button>
          <SubmitButton>
            创建账号
          </SubmitButton>
        </>
      }
    >
      <div className="form-grid">
        <SelectInput
          label="所属家庭"
          name="familyId"
          value={selFamily}
          onChange={setSelFamily}
          options={families.map((f) => ({ v: f.id, t: f.name }))}
        />
        <TextInput
          label="用户名"
          name="username"
          value={username}
          onChange={setUsername}
          required
          placeholder="登录用，字母或数字"
        />
        <TextInput
          label="显示名称"
          name="displayName"
          value={displayName}
          onChange={setDisplayName}
          placeholder="如：小明"
        />
        <TextInput
          label="初始密码"
          name="password"
          value={password}
          onChange={setPassword}
          type="password"
          required
          placeholder="至少 6 位"
        />
      </div>
      <HintBox>成员登录后只能看到自己的记录；家庭合计仍会把该成员的消费算进去。</HintBox>
    </Modal>
  )
}
