/** @jsxRuntime automatic */
import { useId, type ReactNode, type Ref } from 'react'

export type SettingsCardProps={
  /** Optional focus destination when a transient action disappears. Not a Tab stop. */
  focusRef?:Ref<HTMLElement>
  title:string
  icon?:ReactNode
  action?:ReactNode
  description?:ReactNode
  children:ReactNode
  footer?:ReactNode
}

/** A named group, with the action outside the fields it can disable. */
export function SettingsCard({title,icon,action,description,children,footer,focusRef}:SettingsCardProps){
  const id=useId()
  return <section ref={focusRef} tabIndex={focusRef?-1:undefined} className="sr-settings-card" aria-labelledby={id}>
    <header>
      {icon&&<span className="sr-settings-icon" aria-hidden="true">{icon}</span>}
      <div className="sr-settings-title">
        <h3 id={id}>{title}</h3>
        {description&&<div>{description}</div>}
      </div>
      {action}
    </header>
    <div className="sr-settings-fields">{children}</div>
    {footer&&<footer>{footer}</footer>}
  </section>
}
