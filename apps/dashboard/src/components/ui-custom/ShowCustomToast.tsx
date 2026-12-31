"use client"

import { useCallback } from "react"
import { useSetAtom } from "jotai"
import { useToastStack } from "@/components/arc/toast-stack/toast-stack"
import {
  activeToastThemeAtom,
  type CustomToastType,
} from "@/components/ui-custom/ArcToastHost"

export const useCustomToast = () => {
  const { toast } = useToastStack()
  const setActiveToastTheme = useSetAtom(activeToastThemeAtom)

  const showCustomToast = useCallback(
    ({
      type,
      title,
      description,
      affiliate,
    }: {
      type: CustomToastType
      title: string
      description: string
      affiliate: boolean
    }) => {
      setActiveToastTheme({ affiliate, type })
      toast({
        type,
        title,
        description,
      })
    },
    [setActiveToastTheme, toast]
  )

  return { showCustomToast }
}
