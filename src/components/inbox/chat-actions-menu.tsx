'use client'

import { useState } from 'react'
import { EyeOff, Eye, MoreHorizontal, Trash2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'

import { createClient } from '@/lib/supabase/client'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

/**
 * Admin-only chat actions: hide a chat (reversible — it moves to the
 * "Hidden" filter and comes back when unhidden or when the customer writes
 * again) or delete it permanently (asks first; messages can't be restored).
 */
export function ChatActionsMenu({
  conversationId,
  hiddenAt,
  onHiddenChange,
  onDeleted,
}: {
  conversationId: string
  hiddenAt: string | null | undefined
  onHiddenChange?: (hiddenAt: string | null) => void
  onDeleted?: () => void
}) {
  const t = useTranslations('Inbox.chatActions')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const hidden = !!hiddenAt

  const setHidden = async (hide: boolean) => {
    const value = hide ? new Date().toISOString() : null
    const { error } = await createClient()
      .from('conversations')
      .update({ hidden_at: value })
      .eq('id', conversationId)
    if (error) {
      toast.error(error.message)
      return
    }
    onHiddenChange?.(value)
    toast.success(hide ? t('hidden') : t('unhidden'))
  }

  const remove = async () => {
    setDeleting(true)
    try {
      const res = await fetch(`/api/conversations/${conversationId}`, { method: 'DELETE' })
      if (!res.ok) {
        const body = await res.json().catch(() => null)
        toast.error(body?.error ?? t('deleteFailed'))
        return
      }
      setConfirmOpen(false)
      toast.success(t('deleted'))
      onDeleted?.()
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={t('label')}
          title={t('label')}
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <MoreHorizontal className="h-3.5 w-3.5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="border-border bg-popover">
          <DropdownMenuItem onClick={() => setHidden(!hidden)} className="text-sm">
            {hidden ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
            {hidden ? t('unhide') : t('hide')}
          </DropdownMenuItem>
          <DropdownMenuSeparator className="bg-border" />
          <DropdownMenuItem
            onClick={() => setConfirmOpen(true)}
            className="text-sm text-destructive focus:text-destructive"
          >
            <Trash2 className="size-3.5" />
            {t('delete')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={confirmOpen} onOpenChange={(o) => !deleting && setConfirmOpen(o)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('confirmTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('confirmBody')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault()
                void remove()
              }}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {deleting ? t('deleting') : t('confirmDelete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
