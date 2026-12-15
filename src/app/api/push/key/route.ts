import { NextResponse } from 'next/server'

/** The public VAPID key, read at runtime so no rebuild is needed when it's set. */
export async function GET() {
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || null
  return NextResponse.json({ key }, { headers: { 'Cache-Control': 'public, max-age=3600' } })
}
