import React from "react"
import styles from "./ui-chunk3.module.css"

export const FormSection = ({
  title,
  description,
  children,
  borderTop = false,
  borderBottom = false,
}: {
  title: string
  description?: string
  children: React.ReactNode
  borderTop?: boolean
  borderBottom?: boolean
}) => {
  return (
    <div
      className={[
        styles.formSection,
        borderTop ? styles.formSectionTop : "",
        borderBottom ? styles.formSectionBottom : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div>
        <h3 className={styles.formSectionTitle}>{title}</h3>
        {description && (
          <p className={styles.formSectionDesc}>{description}</p>
        )}
      </div>
      <div className={styles.formSectionBody}>{children}</div>
    </div>
  )
}
