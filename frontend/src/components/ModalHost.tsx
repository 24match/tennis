import { useAppStore } from '../store/useAppStore'
import { BookingForm } from '../forms/BookingForm'
import { FamilyForm } from '../forms/FamilyForm'
import { HoursForm } from '../forms/HoursForm'
import { LessonForm } from '../forms/LessonForm'
import { MemberForm } from '../forms/MemberForm'
import { MembersList } from '../forms/MembersList'
import { PasswordForm } from '../forms/PasswordForm'
import { RacketForm } from '../forms/RacketForm'
import { SkillForm } from '../forms/SkillForm'

/** 弹窗路由：按 kind 决定渲染哪个表单 */
export function ModalHost() {
  const modal = useAppStore((s) => s.modal)
  if (!modal) return null

  switch (modal.kind) {
    case 'lesson':
      return <LessonForm id={modal.id} />
    case 'booking':
      return <BookingForm id={modal.id} />
    case 'skill':
      return <SkillForm id={modal.id} />
    case 'racket':
      return <RacketForm id={modal.id} />
    case 'hours':
      return <HoursForm id={modal.id} addRecharge={modal.addRecharge} />
    case 'family':
      return <FamilyForm />
    case 'member':
      return <MemberForm familyId={modal.familyId} />
    case 'password':
      return <PasswordForm />
    case 'members':
      return <MembersList familyId={modal.familyId ?? ''} familyName={modal.familyName} />
    default:
      return null
  }
}
