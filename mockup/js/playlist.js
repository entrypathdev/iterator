/*
 * Review playlist, written by the coding agent alongside its change.
 *
 * In the eventual package the agent would write this as a file in the repo
 * and the dev-server plugin would inject it with the runtime. Step IDs are
 * stable: feedback refers to them, so the agent can match each verdict back
 * to the work it did, even after it edits the step text.
 */
window.ITERATOR_PLAYLIST = {
  id: 'order-dispatch',
  title: 'Order dispatch improvements',
  version: {
    rev: 3,
    commit: 'a1c9e4f',
    branch: 'feat/order-dispatch',
    preparedAt: '2026-12-11T14:02:00Z',
  },
  steps: [
    {
      id: 'orders.status-filter',
      title: 'Filter orders by status',
      route: '/orders',
      target: '[data-testid="status-filter"]',
      instructions: [
        'Click <b>Awaiting dispatch</b>.',
        'Then click <b>All</b> to clear the filter.',
      ],
      expected:
        'The table narrows to the five orders awaiting dispatch and that option shows as selected. The address bar gains <code>?status=awaiting-dispatch</code>. <b>All</b> brings every order back.',
      before: 'shots/orders.status-filter.before.png',
      files: ['src/orders/StatusFilter.tsx', 'src/orders/useOrderQuery.ts'],
    },
    {
      id: 'orders.bulk-dispatch',
      title: 'Dispatch several orders at once',
      route: '/orders',
      target: '[data-testid="orders-toolbar"]',
      instructions: [
        'Tick two orders that are <b>Awaiting dispatch</b>.',
        'Press <b>Mark dispatched</b> in the bar above the table.',
        'Try <b>Undo</b> on the confirmation.',
      ],
      expected:
        'Both orders switch to <b>Dispatched</b> straight away. A confirmation offers <b>Undo</b> for six seconds, and Undo puts both orders back.',
      files: ['src/orders/OrdersToolbar.tsx', 'src/orders/actions/dispatch.ts'],
    },
    {
      id: 'stock.low-stock-badge',
      title: 'Low-stock badge on titles',
      route: '/stock',
      target: '[data-testid="low-stock-9781916042208"]',
      instructions: [
        'Find <b>A Field Guide to Small Weather</b>.',
        'Hover over or focus the amber <b>Low</b> badge.',
      ],
      expected:
        'Titles at or below their reorder point show an amber <b>Low</b> badge beside the count. The tooltip gives the reorder point and the supplier’s lead time. Out-of-stock titles keep their existing label.',
      before: 'shots/stock.low-stock-badge.before.png',
      beforeFocus: 'center', // which part of the shot the thumbnail shows
      files: ['src/stock/StockRow.tsx', 'src/stock/LowStockBadge.tsx'],
    },
    {
      id: 'customers.notes-autosave',
      title: 'Customer notes save as you type',
      route: '/customers/c-1042',
      target: '#customer-notes',
      instructions: [
        'Add a line to Margaret’s notes.',
        'Stop typing for a second.',
      ],
      expected:
        'The label beside <b>Notes</b> changes to <b>Saving…</b>, then <b>Saved</b> with the time. There is no Save button any more.',
      files: ['src/customers/CustomerNotes.tsx'],
    },
    {
      id: 'settings.gift-wrap',
      title: 'Gift wrap option at checkout',
      route: '/settings/checkout',
      target: '[data-testid="gift-wrap-toggle"]',
      instructions: [
        'Turn on <b>Offer gift wrap</b>.',
        'Set the fee to £2.50 and save.',
      ],
      expected:
        'The fee field appears only while gift wrap is on. Saving shows a confirmation and the setting sticks after a reload.',
      files: ['src/settings/CheckoutSettings.tsx', 'src/settings/GiftWrap.tsx'],
    },
  ],
};
