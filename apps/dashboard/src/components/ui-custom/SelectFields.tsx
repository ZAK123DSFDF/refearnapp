"use client"

import React from "react"
import {
  FormControl,
  FormField,
  FormItem,
} from "@/components/ui/form"
import { Select } from "@/components/arc/select/select"
import { Button } from "@/components/arc/button/button"

export type SelectFieldProps = {
  control: any
  name: string
  label: string
  placeholder?: string
  options: { value: string; label: string }[]
  affiliate: boolean
  icon?: React.ElementType
  hasNext?: boolean
  onLoadMore?: (e: React.MouseEvent) => void
  isLoading?: boolean
  showDefault?: boolean
  disabled?: boolean
}

export const SelectField = ({
  control,
  name,
  label,
  placeholder = "Select an option",
  options,
  hasNext,
  onLoadMore,
  isLoading,
  disabled = false,
}: SelectFieldProps) => {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <FormItem>
          <FormControl>
            <div style={{ display: "grid", gap: 6 }}>
              <Select
                label={label}
                placeholder={placeholder}
                options={options}
                value={field.value ?? ""}
                onValueChange={field.onChange}
                disabled={disabled}
                aria-describedby={
                  fieldState.error ? `${name}-error` : undefined
                }
              />
              {hasNext && onLoadMore && (
                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    loading={isLoading}
                    onClick={onLoadMore}
                  >
                    Load more options
                  </Button>
                </div>
              )}
            </div>
          </FormControl>
          {fieldState.error && (
            <p
              id={`${name}-error`}
              role="alert"
              style={{
                margin: "4px 0 0",
                fontSize: "var(--text-xs)",
                color: "var(--danger)",
              }}
            >
              {fieldState.error.message}
            </p>
          )}
        </FormItem>
      )}
    />
  )
}
