"use client"

import * as Menu from "@radix-ui/react-dropdown-menu"
import { Check, ChevronsUpDown, Plus } from "lucide-react"
import styles from "./DropDownInput.module.css"

type DropdownInputProps = {
  label: string
  value: string
  options: { label: string; value: string; logoUrl?: string | null }[]
  onChange?: (val: string) => void
  disabled?: boolean
  placeholder?: string
  width?: string
  selectOpen?: boolean
  setSelectOpen?: (open: boolean) => void
  includeFooter?: boolean
  onFooterClick?: () => void
}

function OrgMark({ name, logoUrl }: { name?: string; logoUrl?: string | null }) {
  return (
    <span className={styles.mark} data-image={!!logoUrl} aria-hidden="true">
      {logoUrl ? (
        <img src={logoUrl} alt="" />
      ) : (
        name?.charAt(0).toUpperCase() ?? "?"
      )}
    </span>
  )
}

export const DropdownInput = ({
  label,
  value,
  options,
  onChange,
  disabled,
  placeholder = "Select an option",
  selectOpen,
  setSelectOpen,
  includeFooter = false,
  onFooterClick,
}: DropdownInputProps) => {
  const selected = options.find((opt) => opt.value === value)

  return (
    <div className={styles.root}>
      {label && <span className={styles.label}>{label}</span>}
      <Menu.Root open={selectOpen} onOpenChange={setSelectOpen} modal={false}>
        <Menu.Trigger className={styles.trigger} disabled={disabled}>
          <OrgMark name={selected?.label} logoUrl={selected?.logoUrl} />
          <span className={styles.name}>{selected?.label ?? placeholder}</span>
          <ChevronsUpDown size={14} className={styles.chevron} />
        </Menu.Trigger>

        <Menu.Portal>
          <Menu.Content className={styles.menu} align="start" sideOffset={6}>
            <Menu.RadioGroup value={value} onValueChange={onChange}>
              {options.map((opt) => (
                <Menu.RadioItem
                  key={opt.value}
                  value={opt.value}
                  className={styles.item}
                >
                  <OrgMark name={opt.label} logoUrl={opt.logoUrl} />
                  <span className={styles.name}>{opt.label}</span>
                  <Menu.ItemIndicator>
                    <Check size={15} />
                  </Menu.ItemIndicator>
                </Menu.RadioItem>
              ))}
            </Menu.RadioGroup>

            {includeFooter && (
              <>
                <Menu.Separator className={styles.separator} />
                <Menu.Item
                  className={styles.item}
                  onSelect={() => onFooterClick?.()}
                >
                  <span className={styles.addMark} aria-hidden="true">
                    <Plus size={14} />
                  </span>
                  Add organization
                </Menu.Item>
              </>
            )}
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
    </div>
  )
}
