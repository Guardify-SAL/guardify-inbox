import { SAAS_MODE } from '@/lib/saas/mode'
import type { MetadataRoute } from 'next'

/** Lets the team install Guardify Inbox on their phone's home screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Guardify Inbox',
    short_name: 'Inbox',
    description: SAAS_MODE
      ? "Team inbox, sales pipeline and automations for WhatsApp."
      : "Guardify SAL's WhatsApp inbox for Tapmetic and Guardify.",
    id: '/inbox',
    start_url: '/inbox',
    scope: '/',
    display: 'standalone',
    background_color: '#f7f7fb',
    theme_color: '#7c4deb',
    icons: [
      { src: '/pwa/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/pwa/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/pwa/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
