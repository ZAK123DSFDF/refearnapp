"use client"

import React, { type CSSProperties } from "react"
import { useAtomValue } from "jotai"
import { FormField, FormItem, FormControl } from "@/components/ui/form"
import { Input } from "@/components/arc/input/input"
import { PasswordField } from "@/components/arc/password-field/password-field"
import { Checkbox } from "@/components/arc/checkbox/checkbox"
import {
  checkboxCustomizationAtom,
  inputCustomizationAtom,
} from "@/store/AuthCustomizationAtom"
import styles from "./auth.module.css"

type InputFieldProps = {
  control: any
  name: string
  label: string
  placeholder: string
  type: "email" | "password" | "text" | "number"
  icon?: React.ElementType
  showPasswordToggle?: boolean
  profile?: boolean
  affiliate: boolean
  disabled?: boolean
  leading?: string
  trailing?: string
  autoComplete?: string
}

function buildInputVars(
  affiliate: boolean,
  hasError: boolean,
  colors: ReturnType<typeof useAtomValue<typeof inputCustomizationAtom>>
): CSSProperties | undefined {
  if (!affiliate) return undefined

  const vars: Record<string, string> = {}
  const border = hasError
    ? colors.inputErrorBorderColor
    : colors.inputBorderColor
  const text = hasError ? colors.inputErrorTextColor : colors.inputTextColor

  if (colors.inputLabelColor && !hasError) {
    vars["--foreground"] = colors.inputLabelColor
  }
  if (hasError && colors.inputLabelErrorColor) {
    vars["--danger"] = colors.inputLabelErrorColor
  }
  if (text) {
    vars["--auth-input-text"] = text
  }
  if (border) {
    vars["--border-strong"] = border
  }
  if (colors.inputBorderFocusColor) {
    vars["--accent"] = colors.inputBorderFocusColor
  }
  if (colors.inputPlaceholderTextColor) {
    vars["--text-muted"] = colors.inputPlaceholderTextColor
  }

  return vars as CSSProperties
}

export const InputField = ({
  control,
  name,
  label,
  placeholder,
  type,
  showPasswordToggle = false,
  profile = false,
  affiliate,
  disabled = false,
  leading,
  trailing,
  autoComplete,
}: InputFieldProps) => {
  const colors = useAtomValue(inputCustomizationAtom)

  return (
    <FormField
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        const errorMessage = fieldState.error?.message
        const styleVars = buildInputVars(affiliate, !!errorMessage, colors)
        const textStyle: CSSProperties | undefined =
          affiliate && (errorMessage ? colors.inputErrorTextColor : colors.inputTextColor)
            ? {
                color: errorMessage
                  ? colors.inputErrorTextColor
                  : colors.inputTextColor,
              }
            : undefined

        if (showPasswordToggle || type === "password") {
          return (
            <FormItem>
              <div className={styles.fieldWrap} style={styleVars}>
                <FormControl>
                  <PasswordField
                    {...field}
                    label={label}
                    placeholder={placeholder}
                    disabled={disabled}
                    autoComplete={autoComplete}
                    aria-invalid={errorMessage ? true : undefined}
                    aria-describedby={
                      errorMessage ? `${field.name}-error` : undefined
                    }
                    className={profile ? styles.profileInput : undefined}
                    style={textStyle}
                  />
                </FormControl>
                {errorMessage && (
                  <p
                    id={`${field.name}-error`}
                    className={styles.fieldError}
                    role="alert"
                    style={
                      affiliate && colors.inputLabelErrorColor
                        ? { color: colors.inputLabelErrorColor }
                        : undefined
                    }
                  >
                    {errorMessage}
                  </p>
                )}
              </div>
            </FormItem>
          )
        }

        if (leading || trailing) {
          return (
            <FormItem>
              <div className={styles.fieldWrap} style={styleVars}>
                <label
                  htmlFor={field.name}
                  className={`${styles.fieldLabel} ${errorMessage ? styles.fieldLabelError : ""}`}
                  style={{
                    color: errorMessage
                      ? (affiliate && colors.inputLabelErrorColor) || undefined
                      : (affiliate && colors.inputLabelColor) || undefined,
                  }}
                >
                  {label}
                </label>
                <FormControl>
                  <div
                    className={styles.affixShell}
                    data-invalid={errorMessage ? "true" : undefined}
                  >
                    {leading && (
                      <span className={styles.affixText}>{leading}</span>
                    )}
                    <input
                      {...field}
                      id={field.name}
                      type={type}
                      placeholder={placeholder}
                      disabled={disabled}
                      autoComplete={autoComplete}
                      aria-invalid={errorMessage ? true : undefined}
                      aria-describedby={
                        errorMessage ? `${field.name}-error` : undefined
                      }
                      className={`${styles.affixInput} ${profile ? styles.profileInput : ""}`}
                      style={textStyle}
                    />
                    {trailing && (
                      <span className={styles.affixText}>{trailing}</span>
                    )}
                  </div>
                </FormControl>
                {errorMessage && (
                  <p
                    id={`${field.name}-error`}
                    className={styles.fieldError}
                    role="alert"
                  >
                    {errorMessage}
                  </p>
                )}
              </div>
            </FormItem>
          )
        }

        return (
          <FormItem>
            <div style={styleVars}>
              <FormControl>
                <Input
                  {...field}
                  label={label}
                  type={type}
                  placeholder={placeholder}
                  disabled={disabled}
                  autoComplete={autoComplete}
                  error={errorMessage}
                  className={profile ? styles.profileInput : undefined}
                  style={textStyle}
                />
              </FormControl>
            </div>
          </FormItem>
        )
      }}
    />
  )
}

type TextareaFieldProps = {
  control: any
  name: string
  label: string
  placeholder?: string
  rows?: number
  affiliate: boolean
  disabled?: boolean
}

export const TextareaField = ({
  control,
  name,
  label,
  placeholder = "",
  rows = 4,
  affiliate,
  disabled = false,
}: TextareaFieldProps) => {
  const colors = useAtomValue(inputCustomizationAtom)

  return (
    <FormField
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        const errorMessage = fieldState.error?.message
        const styleVars = buildInputVars(affiliate, !!errorMessage, colors)
        return (
          <FormItem>
            <div className={styles.fieldWrap} style={styleVars}>
              <label
                htmlFor={field.name}
                className={`${styles.fieldLabel} ${errorMessage ? styles.fieldLabelError : ""}`}
                style={{
                  color: errorMessage
                    ? (affiliate && colors.inputLabelErrorColor) || undefined
                    : (affiliate && colors.inputLabelColor) || undefined,
                }}
              >
                {label}
              </label>
              <FormControl>
                <textarea
                  {...field}
                  id={field.name}
                  placeholder={placeholder}
                  rows={rows}
                  disabled={disabled}
                  aria-invalid={errorMessage ? true : undefined}
                  aria-describedby={
                    errorMessage ? `${field.name}-error` : undefined
                  }
                  className={styles.textarea}
                  style={
                    affiliate &&
                    (errorMessage
                      ? colors.inputErrorTextColor
                      : colors.inputTextColor)
                      ? {
                          color: errorMessage
                            ? colors.inputErrorTextColor
                            : colors.inputTextColor,
                        }
                      : undefined
                  }
                />
              </FormControl>
              {errorMessage && (
                <p
                  id={`${field.name}-error`}
                  className={styles.fieldError}
                  role="alert"
                >
                  {errorMessage}
                </p>
              )}
            </div>
          </FormItem>
        )
      }}
    />
  )
}

type CheckboxFieldProps = {
  control: any
  name: string
  label: string
  affiliate?: boolean
}

export const CheckboxField = ({
  control,
  name,
  label,
  affiliate = false,
}: CheckboxFieldProps) => {
  const { checkboxActiveColor, checkboxInactiveColor, checkboxLabelColor } =
    useAtomValue(checkboxCustomizationAtom)

  const styleVars: CSSProperties | undefined = affiliate
    ? ({
        ...(checkboxActiveColor ? { "--control-on": checkboxActiveColor } : {}),
        ...(checkboxInactiveColor
          ? { "--border-strong": checkboxInactiveColor }
          : {}),
        ...(checkboxLabelColor ? { "--foreground": checkboxLabelColor } : {}),
      } as CSSProperties)
    : undefined

  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <div style={styleVars}>
            <FormControl>
              <Checkbox
                label={label}
                checked={!!field.value}
                onCheckedChange={(checked) => field.onChange(checked === true)}
              />
            </FormControl>
          </div>
        </FormItem>
      )}
    />
  )
}
