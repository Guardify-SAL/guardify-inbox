/**
 * Tapmetic order form — a WhatsApp Flow (native form inside WhatsApp).
 * Navigate-only (no data endpoint): screen 1 collects what goes on the
 * card, screen 2 the card type and quantity; "Send order" completes the
 * flow and Meta delivers the answers to our webhook as an `nfm_reply`.
 */

export const ORDER_FLOW_NAME = 'Tapmetic order form'
export const ORDER_FLOW_FIRST_SCREEN = 'CARD_DETAILS'

/** Card types and prices (USD) — the same prices the Tapmetic sales menu quotes. */
export const CARD_OPTIONS = [
  { id: 'metal_black', title: 'Metal · black', price: 60 },
  { id: 'metal_silver', title: 'Metal · silver', price: 60 },
  { id: 'metal_gold', title: 'Metal · gold', price: 70 },
  { id: 'metal_rose_gold', title: 'Metal · rose gold', price: 70 },
  { id: 'pvc', title: 'PVC (plan included)', price: 45 },
] as const

const TEXT_FIELDS = [
  { name: 'full_name', label: 'Full name', required: true, type: 'text', example: 'Rami Haddad' },
  { name: 'job_title', label: 'Job title', required: false, type: 'text', example: 'CEO' },
  { name: 'company', label: 'Company', required: false, type: 'text', example: 'Haddad & Co' },
  { name: 'phone', label: 'Phone on the card', required: false, type: 'phone', example: '+961 3 123 456' },
  { name: 'email', label: 'Email on the card', required: false, type: 'email', example: 'rami@example.com' },
  { name: 'website', label: 'Website or Instagram', required: false, type: 'text', example: 'example.com' },
] as const

/** Flow JSON (version 7.1) submitted to Meta when the form is set up. */
export function buildOrderFlowJson() {
  const passOn = Object.fromEntries(TEXT_FIELDS.map((f) => [f.name, `\${form.${f.name}}`]))
  const received = Object.fromEntries(
    TEXT_FIELDS.map((f) => [f.name, { type: 'string', __example__: f.example }]),
  )
  const fromData = Object.fromEntries(TEXT_FIELDS.map((f) => [f.name, `\${data.${f.name}}`]))
  return {
    version: '7.1',
    screens: [
      {
        id: ORDER_FLOW_FIRST_SCREEN,
        title: 'Your card details',
        data: {},
        layout: {
          type: 'SingleColumnLayout',
          children: [
            { type: 'TextSubheading', text: 'What should be on your Tapmetic card?' },
            ...TEXT_FIELDS.map((f) => ({
              type: 'TextInput',
              name: f.name,
              label: f.label,
              'input-type': f.type,
              required: f.required,
            })),
            {
              type: 'Footer',
              label: 'Next',
              'on-click-action': {
                name: 'navigate',
                next: { type: 'screen', name: 'CARD_TYPE' },
                payload: passOn,
              },
            },
          ],
        },
      },
      {
        id: 'CARD_TYPE',
        title: 'Card type',
        terminal: true,
        data: received,
        layout: {
          type: 'SingleColumnLayout',
          children: [
            {
              type: 'RadioButtonsGroup',
              name: 'card_type',
              label: 'Choose your card',
              required: true,
              'data-source': CARD_OPTIONS.map((o) => ({ id: o.id, title: o.title, description: `$${o.price}` })),
            },
            { type: 'TextInput', name: 'quantity', label: 'How many cards?', 'input-type': 'number', required: true },
            {
              type: 'TextArea',
              name: 'notes',
              label: 'Anything else? (logo, colours, delivery area)',
              required: false,
            },
            {
              type: 'Footer',
              label: 'Send order',
              'on-click-action': {
                name: 'complete',
                payload: {
                  ...fromData,
                  card_type: '${form.card_type}',
                  quantity: '${form.quantity}',
                  notes: '${form.notes}',
                },
              },
            },
          ],
        },
      },
    ],
  }
}

export interface OrderAnswers {
  full_name: string
  job_title: string
  company: string
  phone: string
  email: string
  website: string
  card_type: string
  card_label: string
  unit_price: number | null
  quantity: number
  notes: string
  total: number | null
}

const str = (v: unknown, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : typeof v === 'number' ? String(v) : '')

/** Parses the `response_json` string from an nfm_reply. Null if it isn't our order form. */
export function parseOrderResponse(responseJson: unknown): OrderAnswers | null {
  let raw: Record<string, unknown>
  try {
    raw = typeof responseJson === 'string' ? JSON.parse(responseJson) : (responseJson as Record<string, unknown>)
  } catch {
    return null
  }
  if (!raw || typeof raw !== 'object') return null
  const cardType = str(raw.card_type, 64)
  const option = CARD_OPTIONS.find((o) => o.id === cardType)
  if (!option && !str(raw.full_name)) return null
  const qty = Math.max(1, Math.min(10_000, Math.floor(Number(str(raw.quantity, 12)) || 1)))
  const unit = option?.price ?? null
  return {
    full_name: str(raw.full_name),
    job_title: str(raw.job_title),
    company: str(raw.company),
    phone: str(raw.phone, 40),
    email: str(raw.email),
    website: str(raw.website),
    card_type: cardType,
    card_label: option?.title ?? cardType,
    unit_price: unit,
    quantity: qty,
    notes: str(raw.notes, 1000),
    total: unit != null ? unit * qty : null,
  }
}

/** One-line summary shown in the chat bubble and last-message preview. */
export function orderSummaryLine(a: OrderAnswers): string {
  const who = [a.full_name, a.job_title].filter(Boolean).join(', ')
  const price = a.total != null ? ` · $${a.total}` : ''
  return `📝 Order form: ${a.quantity} × ${a.card_label}${price}${who ? ` — ${who}` : ''}`
}

/** Multi-line text saved on the deal's notes. */
export function orderNotes(a: OrderAnswers): string {
  const lines = [
    `Order form (WhatsApp)`,
    `Card: ${a.quantity} × ${a.card_label}${a.unit_price != null ? ` @ $${a.unit_price}` : ''}`,
    a.full_name && `Name: ${a.full_name}`,
    a.job_title && `Title: ${a.job_title}`,
    a.company && `Company: ${a.company}`,
    a.phone && `Phone: ${a.phone}`,
    a.email && `Email: ${a.email}`,
    a.website && `Web: ${a.website}`,
    a.notes && `Notes: ${a.notes}`,
  ]
  return lines.filter(Boolean).join('\n')
}
