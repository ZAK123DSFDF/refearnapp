"use client"

import { useEffect, useState } from "react"
import { HexColorPicker } from "react-colorful"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/arc/popover/popover"
import { Button } from "@/components/arc/button/button"
import { cn } from "@/lib/utils"
import styles from "./ColorControls.module.css"

type ResettableColorInputProps = {
  label: string
  value: string
  onChange: (val: string) => void
  disabled?: boolean
  showLabel?: boolean
  buttonSize?: string
}

export const ResettableColorInput = ({
  label,
  value,
  onChange,
  disabled = false,
  showLabel = true,
  buttonSize = "w-6 h-6",
}: ResettableColorInputProps) => {
  const [open, setOpen] = useState(false)
  const [color, setColor] = useState(value || "#84C5F4")

  useEffect(() => {
    setColor(value || "#84C5F4")
  }, [value])

  const handleChange = (next: string) => {
    setColor(next)
    onChange(next)
  }

  const picker = (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(styles.swatch, buttonSize)}
          style={{ backgroundColor: color }}
          disabled={disabled}
          aria-label={`Select ${label} color`}
          title={label}
        />
      </PopoverTrigger>
      <PopoverContent className={styles.picker}>
        <HexColorPicker color={color} onChange={handleChange} />
        <div className={styles.footer}>
          <input
            type="text"
            className={styles.hex}
            value={color}
            onChange={(e) => handleChange(e.target.value)}
            aria-label={`${label} hex value`}
          />
          {value && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                onChange("")
                setOpen(false)
              }}
            >
              Reset
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )

  if (!showLabel) return <div className="inline-flex">{picker}</div>

  return (
    <div className={styles.row}>
      <span className={styles.rowLabel}>{label}</span>
      {picker}
    </div>
  )
}
