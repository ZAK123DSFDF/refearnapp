"use client"

import { RichTextEditor } from "@/components/ui-custom/RichTextEditor"
import { useEffect, useState } from "react"
import { Pencil } from "lucide-react"
import { IsRichTextEmpty } from "@/util/IsRichTextEmpty"
import { useAtom } from "jotai"
import { notesCustomizationAtom } from "@/store/AuthCustomizationAtom"
import { Button } from "@/components/arc/button/button"
import styles from "@/components/Auth/auth.module.css"

type NotesKey =
  | "customNotesLogin"
  | "customNotesSignup"
  | "customNotesOnboarding"

const DefaultAuthHeader = ({ name }: { name: NotesKey }) => {
  if (name === "customNotesLogin") {
    return (
      <header className={styles.cardHeader}>
        <h1 className={styles.title}>Welcome back</h1>
        <p className={styles.subtitle}>
          Enter your credentials to access your account.
        </p>
      </header>
    )
  }

  if (name === "customNotesOnboarding") {
    return (
      <header className={styles.cardHeader}>
        <h1 className={styles.title}>Complete application</h1>
        <p className={styles.subtitle}>
          Finalize your profile to get started.
        </p>
      </header>
    )
  }

  return (
    <header className={styles.cardHeader}>
      <h1 className={styles.title}>Create an account</h1>
      <p className={styles.subtitle}>
        Enter your details to join the program.
      </p>
    </header>
  )
}

export const InlineNotesEditor = ({ name }: { name: NotesKey }) => {
  const [notes, setNotes] = useAtom(notesCustomizationAtom)
  const currentContent = notes[name] || ""

  const [isEditing, setIsEditing] = useState(false)
  const [tempContent, setTempContent] = useState<string>(currentContent)

  useEffect(() => {
    setTempContent(currentContent)
  }, [currentContent])

  if (isEditing) {
    return (
      <div className={styles.notesEditorBox}>
        <RichTextEditor content={tempContent} onChange={setTempContent} />
        <div className={styles.notesActions}>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setTempContent(currentContent)
              setIsEditing(false)
            }}
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setNotes({
                ...notes,
                [name]: tempContent,
              })
              setIsEditing(false)
            }}
          >
            Apply changes
          </Button>
        </div>
      </div>
    )
  }

  const showDefault = IsRichTextEmpty(currentContent)

  return (
    <div className={styles.notesWrap}>
      {showDefault ? (
        <DefaultAuthHeader name={name} />
      ) : (
        <div
          className="rich-text-preview"
          dangerouslySetInnerHTML={{ __html: currentContent }}
        />
      )}
      <button
        type="button"
        className={styles.notesEditBtn}
        onClick={() => setIsEditing(true)}
        aria-label="Edit header copy"
      >
        <Pencil size={16} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </div>
  )
}
