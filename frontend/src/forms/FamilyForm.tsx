import { useState } from 'react'
import { HintBox } from '../components/ui/HintBox'
import { Modal } from '../components/ui/Modal'
import { SubmitButton } from '../components/ui/SubmitButton'
import { TextInput } from '../components/ui/fields'
import { useAppStore } from '../store/useAppStore'
import { Button } from '@mui/material'

/** 新建家庭 */
export function FamilyForm() {
  const closeModal = useAppStore((s) => s.closeModal)
  const createFamily = useAppStore((s) => s.createFamily)
  const [name, setName] = useState('')

  const onSubmit = async () => {
    await createFamily(name.trim())
  }

  return (
    <Modal
      title="新建家庭"
      eyebrow="NEW FAMILY"
      onClose={closeModal}
      onSubmit={onSubmit}
      footer={
        <>
          <Button variant="outlined" type="button" onClick={closeModal}>
            取消
          </Button>
          <SubmitButton>
            创建家庭
          </SubmitButton>
        </>
      }
    >
      <div className="form-grid">
        <TextInput
          label="家庭名称"
          name="name"
          value={name}
          onChange={setName}
          required
          placeholder="如：李家 / 王家"
        />
      </div>
      <HintBox>家庭是最高一层：一个家庭下可以有多个成员，家庭合计会统计全家花费。</HintBox>
    </Modal>
  )
}
