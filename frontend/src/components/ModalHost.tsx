import { useAppStore } from '../store/useAppStore'
import { FamilyForm } from '../forms/FamilyForm'
import { HoursForm } from '../forms/HoursForm'
import { MemberForm } from '../forms/MemberForm'
import { MembersList } from '../forms/MembersList'
import { PasswordForm } from '../forms/PasswordForm'
import { RacketForm } from '../forms/RacketForm'
import { SessionForm } from '../forms/SessionForm'
import { SkillForm } from '../forms/SkillForm'

/** 弹窗路由：按 kind 决定渲染哪个表单组件 */
export function ModalHost() {
  const modal = useAppStore((s) => s.modal)
  if (!modal) return null

  switch (modal.kind) {
    case 'lesson':
      return <SessionForm source="lesson" id={modal.id} />
    case 'booking':
      return <SessionForm source="booking" id={modal.id} />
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
