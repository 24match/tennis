import { useState } from 'react'
import { Modal } from '../components/ui/Modal'
import { SubmitButton } from '../components/ui/SubmitButton'
import { TextArea, TextInput } from '../components/ui/fields'
import { useAppStore } from '../store/useAppStore'
import type { Racket } from '../types'
import { num, todayStr } from '../utils/format'
import { Button } from '@mui/material'

export function RacketForm({ id }: { id?: string }) {
  const rackets = useAppStore((s) => s.data.rackets)
  const closeModal = useAppStore((s) => s.closeModal)
  const saveRacket = useAppStore((s) => s.saveRacket)

  const existing = id ? rackets.find((x) => x.id === id) : undefined

  const [buyDate, setBuyDate] = useState(existing?.buyDate ?? todayStr())
  const [cost, setCost] = useState(String(existing?.cost ?? 0))
  const [brand, setBrand] = useState(existing?.brand ?? '')
  const [model, setModel] = useState(existing?.model ?? '')
  const [shop, setShop] = useState(existing?.shop ?? '')
  const [strings, setStrings] = useState(existing?.strings ?? '')
  const [notes, setNotes] = useState(existing?.notes ?? '')

  const onSubmit = async () => {
    const rec: Racket = {
      id: existing?.id ?? '',
      buyDate,
      brand: brand.trim(),
      model: model.trim(),
      cost: num(cost),
      shop: shop.trim(),
      strings: strings.trim(),
      notes: notes.trim(),
      createdAt: new Date().toISOString(),
    }
    await saveRacket(rec, id)
  }

  return (
    <Modal
      title={existing ? '编辑球拍记录' : '记一支球拍'}
      eyebrow={existing ? 'EDIT RACKET' : 'NEW RACKET'}
      onClose={closeModal}
      onSubmit={onSubmit}
      footer={
        <>
          <Button variant="outlined" type="button" onClick={closeModal}>
            取消
          </Button>
          <SubmitButton>
            {existing ? '保存修改' : '记下这支球拍'}
          </SubmitButton>
        </>
      }
    >
      <div className="form-grid">
        <TextInput
          label="购买日期"
          name="buyDate"
          value={buyDate}
          onChange={setBuyDate}
          type="date"
          required
        />
        <TextInput
          label="价格（元）"
          name="cost"
          value={cost}
          onChange={setCost}
          type="number"
          min={0}
          step="0.01"
          required
        />
        <TextInput
          label="品牌"
          name="brand"
          value={brand}
          onChange={setBrand}
          placeholder="如：Yonex / Wilson / Head"
        />
        <TextInput
          label="型号"
          name="model"
          value={model}
          onChange={setModel}
          placeholder="如：VCORE 100"
        />
        <TextInput
          label="购买渠道"
          name="shop"
          value={shop}
          onChange={setShop}
          placeholder="如：京东自营 / 线下球拍店"
        />
        <TextInput
          label="穿线 / 磅数"
          name="strings"
          value={strings}
          onChange={setStrings}
          placeholder="如：58 磅"
        />
        <TextArea
          label="备注"
          name="notes"
          value={notes}
          onChange={setNotes}
          placeholder="手感、适配打法、使用感受…"
        />
      </div>
      <p className="hint">价格会累加到总览与各页的「累计总花费」中。</p>
    </Modal>
  )
}
