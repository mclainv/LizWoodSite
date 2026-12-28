// Today's menu, standing in until the final design (issue #14).
import type { Ref } from 'react'

export function Menu({ ref }: { ref: Ref<HTMLDialogElement> }) {
  return <dialog ref={ref} />
}
