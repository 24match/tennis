import { cloneElement, forwardRef, useRef, type CSSProperties, type ReactElement } from 'react'
import Transition, { type TransitionProps } from 'react-transition-group/Transition'
import { useForkRef } from '@mui/material/utils'
import { easeOut } from './tokens'

/**
 * 弹窗与提示的入场/退场过渡。
 * 统一用「淡入 + 轻微位移 + 微缩放」，缓动走 easeOut，
 * 入场略慢、退场略快，避免 MUI 默认 Fade 那种生硬的整体闪烁。
 */

type Timeout = TransitionProps['timeout']

/** 把 MUI 传进来的 timeout 归一化成 { enter, exit }，缺省按 280/200 */
function resolveTiming(timeout: Timeout): { enter: number; exit: number } {
  if (typeof timeout === 'number') return { enter: timeout, exit: timeout }
  if (timeout && typeof timeout === 'object') {
    return { enter: timeout.enter ?? 280, exit: timeout.exit ?? 200 }
  }
  return { enter: 280, exit: 200 }
}

/**
 * 弹窗过渡：从上方 10px 处落下并轻微放大，退场反向收回。
 * 配合 MUI Dialog 的「纸张落下」观感，比默认 Fade 更有层次。
 */
export const DialogTransition = forwardRef<HTMLDivElement, TransitionProps<HTMLDivElement>>(
  function DialogTransition(props, forwardedRef) {
    const { children, in: inProp, timeout, appear = true, ...rest } = props
    const nodeRef = useRef<HTMLDivElement>(null)
    const child = children as ReactElement<{ style?: CSSProperties }> | undefined
    const handleRef = useForkRef(
      nodeRef,
      (child as unknown as { ref?: React.Ref<HTMLDivElement> } | undefined)?.ref ?? null,
      forwardedRef,
    )
    const { enter, exit } = resolveTiming(timeout)

    return (
      <Transition nodeRef={nodeRef} in={inProp} timeout={{ enter, exit }} appear={appear} {...rest}>
        {(state) => {
          const shown = state === 'entering' || state === 'entered'
          const ms = state === 'exiting' || state === 'exited' ? exit : enter
          return cloneElement(child as ReactElement<Record<string, unknown>>, {
            ref: handleRef,
            style: {
              ...child?.props.style,
              opacity: shown ? 1 : 0,
              transform: shown ? 'none' : 'translateY(10px) scale(.985)',
              transition: `opacity ${ms}ms ${easeOut}, transform ${ms}ms ${easeOut}`,
              willChange: 'opacity, transform',
            },
          })
        }}
      </Transition>
    )
  },
)

/**
 * 提示条过渡：自下而上 18px 滑入并淡入，与 Snackbar 底部锚点一致。
 */
export const ToastTransition = forwardRef<HTMLDivElement, TransitionProps<HTMLDivElement>>(
  function ToastTransition(props, forwardedRef) {
    const { children, in: inProp, timeout, appear = true, ...rest } = props
    const nodeRef = useRef<HTMLDivElement>(null)
    const child = children as ReactElement<{ style?: CSSProperties }> | undefined
    const handleRef = useForkRef(
      nodeRef,
      (child as unknown as { ref?: React.Ref<HTMLDivElement> } | undefined)?.ref ?? null,
      forwardedRef,
    )
    const { enter, exit } = resolveTiming(timeout)

    return (
      <Transition nodeRef={nodeRef} in={inProp} timeout={{ enter, exit }} appear={appear} {...rest}>
        {(state) => {
          const shown = state === 'entering' || state === 'entered'
          const ms = state === 'exiting' || state === 'exited' ? exit : enter
          return cloneElement(child as ReactElement<Record<string, unknown>>, {
            ref: handleRef,
            style: {
              ...child?.props.style,
              opacity: shown ? 1 : 0,
              transform: shown ? 'none' : 'translateY(18px)',
              transition: `opacity ${ms}ms ${easeOut}, transform ${ms}ms ${easeOut}`,
              willChange: 'opacity, transform',
            },
          })
        }}
      </Transition>
    )
  },
)
