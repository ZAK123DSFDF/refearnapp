"use client"

import { useState, useEffect, useRef } from "react"
import { parse } from "tldts"
import { Alert } from "@/components/arc/alert/alert"
import { InputField } from "@/components/Auth/FormFields"
import { generateUniqueSubdomain } from "@/util/GenerateUniqueDomain"

export function DomainInputField({
  control,
  form,
  createMode,
  onDomainTypeChange,
}: {
  control: any
  form: any
  createMode?: boolean
  onDomainTypeChange?: (
    type: "platform" | "custom-main" | "custom-subdomain" | null
  ) => void
}) {
  const baseDomain = process.env.NEXT_PUBLIC_APP_DOMAIN || "refearnapp.com"
  const [domainType, setDomainType] = useState<
    "platform" | "custom-main" | "custom-subdomain" | null
  >(null)
  const companyName = form.watch("name")?.trim() || ""
  const domainValue = form.watch("defaultDomain")?.trim() || ""
  const lastGeneratedName = useRef("")

  useEffect(() => {
    if (!createMode) return
    if (companyName.length === 0) {
      form.setValue("defaultDomain", "")
      lastGeneratedName.current = ""
      return
    }
    if (companyName.length > 2 && companyName !== lastGeneratedName.current) {
      lastGeneratedName.current = companyName
      const generated = generateUniqueSubdomain(companyName)
      form.setValue("defaultDomain", generated)
    }
  }, [companyName, createMode, form])

  const normalized = domainValue.replace(/^https?:\/\//, "").toLowerCase()

  useEffect(() => {
    const clean = domainValue.replace(/^https?:\/\//, "").toLowerCase()
    let newType: "platform" | "custom-main" | "custom-subdomain" | null = null

    if (!clean) newType = null
    else if (clean.endsWith(`.${baseDomain}`) || !clean.includes(".")) {
      newType = "platform"
    } else {
      const parsed = parse(clean)
      if (parsed.domain) {
        newType = parsed.subdomain ? "custom-subdomain" : "custom-main"
      }
    }

    setDomainType(newType)
    onDomainTypeChange?.(newType)
  }, [domainValue, baseDomain, onDomainTypeChange])

  const displayDomain =
    !domainValue || !normalized
      ? ""
      : domainType === "platform"
        ? normalized.endsWith(`.${baseDomain}`)
          ? normalized
          : `${normalized}.${baseDomain}`
        : normalized

  return (
    <div style={{ display: "grid", gap: 8 }}>
      <InputField
        control={control}
        name="defaultDomain"
        label="Default domain"
        placeholder="your-subdomain or customdomain.com"
        type="text"
        affiliate={false}
        leading="https://"
      />

      <p
        style={{
          margin: 0,
          fontSize: "var(--text-xs)",
          color: "var(--text-secondary)",
        }}
      >
        {!domainValue
          ? "Enter a subdomain or custom domain."
          : domainType === "platform"
            ? `Subdomain: https://${displayDomain}`
            : domainType === "custom-main"
              ? `Custom main domain: https://${displayDomain}`
              : domainType === "custom-subdomain"
                ? `Custom subdomain: https://${displayDomain}`
                : ""}
      </p>

      {process.env.NEXT_PUBLIC_SELF_HOSTED === "true" &&
        domainType !== null &&
        domainType !== "platform" &&
        domainValue !== "" && (
          <Alert tone="info" title="Self-hosted mode">
            Point this domain&apos;s A or CNAME record to your server (DNS only
            on Cloudflare), then click Verify DNS. Docker with Caddy issues SSL
            automatically; on Coolify or Traefik, add the domain in your proxy
            dashboard too.
          </Alert>
        )}
    </div>
  )
}
