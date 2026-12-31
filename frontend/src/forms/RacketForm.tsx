import { useState } from 'react'
import { HintBox } from '../components/ui/HintBox'
import { Modal } from '../components/ui/Modal'
import { SubmitButton } from '../components/ui/SubmitButton'
import { SelectInput, TextArea, TextInput } from '../components/ui/fields'
import { useAppStore } from '../store/useAppStore'
import type { Racket } from '../types'
import { num, todayStr } from '../utils/format'
import { Button, ButtonBase } from '@mui/material'
import { BrandLogo } from '../components/ui/BrandLogo'
import { brands, findBrand } from '../utils/brands'

export function RacketForm({ id }: { id?: string }) {
  const existing = useAppStore((s) => s.modal?.racket)
  const closeModal = useAppStore((s) => s.closeModal)
  const saveRacket = useAppStore((s) => s.saveRacket)


  const [category, setCategory] = useState(existing?.category || '网球拍')
  const isRacket = category === '网球拍'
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
      category,
      buyDate,
      brand: brand.trim(),
      model: model.trim(),
      cost: num(cost),
      shop: shop.trim(),
      strings: isRacket ? strings.trim() : '',
      notes: notes.trim(),
      createdAt: new Date().toISOString(),
    }
    await saveRacket(rec, id)
  }

  return (
    <Modal
      title={existing ? '编辑装备花费' : '记录装备花费'}
      eyebrow={existing ? 'EDIT EQUIPMENT' : 'NEW EQUIPMENT'}
      onClose={closeModal}
      onSubmit={onSubmit}
      footer={
        <>
          <Button variant="outlined" type="button" onClick={closeModal}>
            取消
          </Button>
          <SubmitButton>
            {existing ? '保存修改' : '保存记录'}
          </SubmitButton>
        </>
      }
    >
      <div className="form-grid">
        <SelectInput
          label="装备类别"
          name="category"
          value={category}
          onChange={setCategory}
          options={['网球拍', '网球鞋', '网球服装', '网球', '球包', '球线', '配件', '其他']}
          required
          full
        />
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
        <div className="full brand-options" role="group" aria-label="常用品牌">
          {brands.map((item) => (
            <ButtonBase key={item.name} type="button" aria-pressed={findBrand(brand) === item}
              onClick={() => setBrand(item.name)} title={item.cn}>
              <BrandLogo name={item.name} />
              {item.name}
            </ButtonBase>
          ))}
        </div>
        <TextInput
          label="品牌"
          name="brand"
          value={brand}
          onChange={setBrand}
          placeholder="点选上方品牌或手动输入"
        />
        <TextInput
          label="名称或型号"
          name="model"
          value={model}
          onChange={setModel}
          placeholder={isRacket ? '如：VCORE 100' : '如：速干上衣、硬地网球鞋'}
        />
        <TextInput
          label="购买渠道"
          name="shop"
          value={shop}
          onChange={setShop}
          placeholder="如：京东自营 / 线下门店"
        />
        {isRacket && (
          <TextInput
            label="穿线 / 磅数"
            name="strings"
            value={strings}
            onChange={setStrings}
            placeholder="如：58 磅"
          />
        )}
        <TextArea
          label="备注"
          name="notes"
          value={notes}
          onChange={setNotes}
          placeholder="尺码、颜色、使用感受…"
        />
      </div>
      <HintBox>这笔花费会按购买日期计入总览。</HintBox>
    </Modal>
  )
}
