import { useState } from 'react'
import { HintBox } from '../components/ui/HintBox'
import { Modal } from '../components/ui/Modal'
import { SubmitButton } from '../components/ui/SubmitButton'
import { TextInput } from '../components/ui/fields'
import { useAppStore } from '../store/useAppStore'
import { Button } from '@mui/material'

/** 修改自己的密码 */
export function PasswordForm() {
  const closeModal = useAppStore((s) => s.closeModal)
  const updatePassword = useAppStore((s) => s.updatePassword)

  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')

  const onSubmit = async () => {
    await updatePassword(oldPassword, newPassword)
  }

  return (
    <Modal
      title="修改密码"
      eyebrow="CHANGE PASSWORD"
      onClose={closeModal}
      onSubmit={onSubmit}
      footer={
        <>
          <Button variant="outlined" type="button" onClick={closeModal}>
            取消
          </Button>
          <SubmitButton>
            保存
          </SubmitButton>
        </>
      }
    >
      <div className="form-grid">
        <TextInput
          label="当前密码"
          name="oldPassword"
          value={oldPassword}
          onChange={setOldPassword}
          type="password"
          required
        />
        <TextInput
          label="新密码"
          name="newPassword"
          value={newPassword}
          onChange={setNewPassword}
          type="password"
          required
          placeholder="至少 6 位"
        />
      </div>
      <HintBox>改完密码后，其他设备上的登录会失效，当前页面不受影响。</HintBox>
    </Modal>
  )
}
