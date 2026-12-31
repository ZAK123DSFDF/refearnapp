"use client"

import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
} from "@/components/ui/form"
import { Badge } from "@/components/arc/badge/badge"
import { Switch } from "@/components/arc/switch/switch"
import styles from "./ui-chunk3.module.css"

type SwitchFieldProps = {
  control: any
  name: string
  label: string
  description?: string
  disabled?: boolean
  premiumBadge?: string
  className?: string
}

export const SwitchField = ({
  control,
  name,
  label,
  description,
  disabled = false,
  premiumBadge,
  className,
}: SwitchFieldProps) => {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem
          className={[
            styles.switchRow,
            disabled ? styles.switchRowDisabled : "",
            className,
          ]
            .filter(Boolean)
            .join(" ")}
        >
          <div className={styles.switchText}>
            <FormLabel
              style={{
                fontSize: "var(--text-sm)",
                fontWeight: 500,
                color: "var(--foreground)",
                cursor: disabled ? "not-allowed" : "pointer",
              }}
            >
              {label}
            </FormLabel>
            {description && (
              <FormDescription
                style={{
                  fontSize: "var(--text-xs)",
                  color: "var(--text-secondary)",
                  lineHeight: "var(--leading-body)",
                  maxWidth: "60ch",
                }}
              >
                {description}
              </FormDescription>
            )}
          </div>
          <FormControl>
            <div className={styles.switchControl}>
              <Switch
                checked={Boolean(field.value)}
                onCheckedChange={field.onChange}
                disabled={disabled}
                aria-label={label}
              />
              {disabled && premiumBadge && (
                <Badge tone="info" size="sm">
                  {premiumBadge}
                </Badge>
              )}
            </div>
          </FormControl>
        </FormItem>
      )}
    />
  )
}
