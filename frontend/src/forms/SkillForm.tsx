import { useMemo, useState } from 'react'
import { HintBox } from '../components/ui/HintBox'
import { Modal } from '../components/ui/Modal'
import { SubmitButton } from '../components/ui/SubmitButton'
import { SelectInput, TextArea, TextInput } from '../components/ui/fields'
import { LEVELS } from '../constants'
import { useAppStore } from '../store/useAppStore'
import type { Skill } from '../types'
import { num } from '../utils/format'
import { Autocomplete, Button, TextField } from '@mui/material'

export function SkillForm({ id }: { id?: string }) {
  const skills = useAppStore((s) => s.data.metrics?.skills) ?? []
  const closeModal = useAppStore((s) => s.closeModal)
  const saveSkill = useAppStore((s) => s.saveSkill)
  const showToast = useAppStore((s) => s.showToast)

  const existing = useAppStore((s) => s.modal?.skill)

  const [name, setName] = useState(existing?.name ?? '')
  const [category, setCategory] = useState(existing?.category || '技术大类')
  const [target, setTarget] = useState(String(existing?.target ?? 5))
  const [note, setNote] = useState(existing?.note ?? '')

  /** 已有大类分类，作为输入建议 */
  const categories = useMemo(
    () => [...new Set(skills.map((x) => x.category).filter(Boolean))],
    [skills],
  )

  const onSubmit = async () => {
    if (!name.trim()) {
      showToast('请填写动作名称', 'info')
      return
    }
    const rec: Skill = {
      id: existing?.id ?? '',
      name: name.trim(),
      category: category.trim() || '自定义动作',
      target: num(target) || 5,
      note: note.trim(),
      order: skills.length,
    }
    await saveSkill(rec, id)
  }

  return (
    <Modal
      title={existing ? '编辑技术大类' : '添加技术大类'}
      eyebrow={existing ? 'EDIT GROUP' : 'NEW GROUP'}
      onClose={closeModal}
      onSubmit={onSubmit}
      footer={
        <>
          <Button variant="outlined" type="button" onClick={closeModal}>
            取消
          </Button>
          <SubmitButton>
            {existing ? '保存修改' : '添加动作'}
          </SubmitButton>
        </>
      }
    >
      <div className="form-grid">
        <TextInput
          label="大类名称"
          name="name"
          value={name}
          onChange={setName}
          required
          placeholder="如：正手 / 发球 / 步伐与移动"
        />
        <SelectInput
          label="目标掌握度"
          name="target"
          value={target}
          onChange={setTarget}
          options={LEVELS.map((l) => ({ v: l.v, t: l.label }))}
        />
        <Autocomplete
          className="full"
          freeSolo
          options={categories}
          inputValue={category}
          onInputChange={(_, value) => setCategory(value)}
          renderInput={(params) => (
            <TextField
              {...params}
              label="所属分类"
              name="category"
              placeholder="如：技术大类 / 底线技术"
              autoComplete="off"
            />
          )}
        />
        <TextArea
          label="要点 / 备注"
          name="note"
          value={note}
          onChange={setNote}
          placeholder="这个大类下重点练什么、教练强调的要点…"
        />
      </div>
      <HintBox>
        课程里只选大类，具体技术点可以写在大类备注或课堂笔记里。已记录的大类名称以快照保存，改名不会丢历史。
      </HintBox>
    </Modal>
  )
}
