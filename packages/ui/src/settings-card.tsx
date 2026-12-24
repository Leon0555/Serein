/** @jsxRuntime automatic */
import { useId, type ReactNode } from 'react'

export type SettingsCardProps={
  title:string
  icon?:ReactNode
  action?:ReactNode
  description?:ReactNode
  children:ReactNode
  footer?:ReactNode
}

/** A named group, with the action outside the fields it can disable. */
export function SettingsCard({title,icon,action,description,children,footer}:SettingsCardProps){
  const id=useId()
  return <section className="sr-settings-card" aria-labelledby={id}>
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
