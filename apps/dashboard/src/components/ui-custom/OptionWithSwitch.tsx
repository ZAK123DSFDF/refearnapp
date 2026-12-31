"use client"

import { Settings } from "lucide-react"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/arc/popover/popover"
import { Switch } from "@/components/arc/switch/switch"
import { Select } from "@/components/arc/select/select"
import { cn } from "@/lib/utils"
import { ResettableColorInput } from "./ResettableColorInput"
import styles from "./ColorControls.module.css"

type ColorProperty = {
  label: string
  value: string
  onChange: (val: string) => void
}

type SwitchProperty = {
  label: string
  enabled: boolean
  onToggle: (val: boolean) => void
  children?: Record<string, ColorProperty | SwitchProperty | DropdownProperty>
}

type DropdownProperty = {
  label: string
  value: string
  options: { label: string; value: string }[]
  onChange: (val: string) => void
  size?: string
}

type Property = ColorProperty | SwitchProperty | DropdownProperty

type OptionProps<T> = {
  properties: T
  triggerSize?: string
  dropdownSize?: string
}

const renderProperty = (key: string, prop: Property) => {
  if ("options" in prop) {
    return (
      <Select
        key={key}
        label={prop.label}
        value={prop.value}
        options={prop.options}
        onValueChange={prop.onChange}
      />
    )
  }

  if ("value" in prop) {
    return (
      <ResettableColorInput
        key={key}
        label={prop.label}
        value={prop.value}
        onChange={prop.onChange}
      />
    )
  }

  return (
    <div key={key} className={styles.group}>
      <div className={styles.row}>
        <span className={styles.rowLabel}>{prop.label}</span>
        <Switch
          checked={prop.enabled}
          onCheckedChange={prop.onToggle}
          aria-label={prop.label}
        />
      </div>
      {prop.enabled && prop.children && (
        <div className={styles.nested}>
          {Object.entries(prop.children).map(([childKey, child]) =>
            renderProperty(childKey, child)
          )}
        </div>
      )}
    </div>
  )
}

export const OptionWithSwitch = <T extends Record<string, Property>>({
  properties,
  triggerSize = "w-8 h-8",
}: OptionProps<T>) => (
  <Popover>
    <PopoverTrigger asChild>
      <button
        type="button"
        className={cn(styles.gear, triggerSize)}
        aria-label="Customize"
      >
        <Settings strokeWidth={1.75} aria-hidden="true" />
      </button>
    </PopoverTrigger>
    <PopoverContent className={styles.panel}>
      <div className={styles.stack}>
        {Object.entries(properties).map(([key, prop]) =>
          renderProperty(key, prop)
        )}
      </div>
    </PopoverContent>
  </Popover>
)
