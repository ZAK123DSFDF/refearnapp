"use client"

import { useState } from "react"
import { Play } from "lucide-react"
import { Button } from "@/components/arc/button/button"
import { AppDialog } from "@/components/ui-custom/AppDialog"
import styles from "./ui-chunk1.module.css"

interface FeatureDemoProps {
  videoId: string
  title: string
  description?: string
  affiliate?: boolean
}

export function FeatureDemo({
  videoId,
  title,
  description,
  affiliate = false,
}: FeatureDemoProps) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        iconOnly
        aria-label={`Watch demo: ${title}`}
        onClick={() => setOpen(true)}
      >
        <Play size={15} strokeWidth={1.75} aria-hidden="true" />
      </Button>

      <AppDialog
        open={open}
        onOpenChange={setOpen}
        title={title}
        description={description}
        affiliate={affiliate}
        showFooter={false}
        maxWidth={680}
      >
        <div className={styles.videoFrame}>
          <iframe
            src={`https://www.loom.com/embed/${videoId}`}
            title={title}
            allowFullScreen
            className={styles.videoIframe}
          />
        </div>
      </AppDialog>
    </>
  )
}
