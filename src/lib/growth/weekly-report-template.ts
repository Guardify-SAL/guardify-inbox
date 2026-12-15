/** The Meta template the weekly report is sent with (submit it once from Settings › Growth). Browser-safe. */
export const WEEKLY_REPORT_TEMPLATE = {
  name: 'gi_weekly_report',
  category: 'Utility' as const,
  language: 'en',
  body_text:
    'Your Guardify Inbox weekly report ({{1}}):\n' +
    '• New chats: {{2}} ({{3}} Tapmetic, {{4}} Guardify)\n' +
    '• Paid orders: {{5}} worth {{6}}\n' +
    '• WhatsApp spend: {{7}}\n' +
    '• Customer rating: {{8}}\n' +
    'Open the dashboard for the full picture.',
  footer_text: 'Guardify Inbox',
  sample_values: { body: ['8–14 Dec', '47', '32', '15', '6', '$420', '$8.76', '4.6/5 (12)'] },
}
