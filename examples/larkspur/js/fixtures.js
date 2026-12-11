/*
 * Fixture data for the fictional host app, "Larkspur", a back office for an
 * independent bookshop. Every name, title, ISBN and number here is made up.
 */
window.LARKSPUR_DATA = {
  today: 'Friday 11 December',

  orders: [
    { no: 'LB-2041', customer: 'Imogen Hale', cid: 'c-1043', items: 2, total: 24.98, placed: 'Today, 09:14', status: 'awaiting-dispatch' },
    { no: 'LB-2040', customer: 'Tomasz Wierzbicki', cid: 'c-1051', items: 1, total: 12.99, placed: 'Today, 08:52', status: 'awaiting-dispatch' },
    { no: 'LB-2039', customer: 'Priya Raman', cid: 'c-1037', items: 3, total: 41.47, placed: 'Yesterday, 17:30', status: 'awaiting-payment' },
    { no: 'LB-2038', customer: 'Callum Fraser', cid: 'c-1060', items: 1, total: 9.99, placed: 'Yesterday, 16:05', status: 'awaiting-dispatch' },
    { no: 'LB-2037', customer: 'Ada Mensah', cid: 'c-1012', items: 4, total: 58.96, placed: 'Yesterday, 11:41', status: 'dispatched' },
    { no: 'LB-2036', customer: 'Grace Whitlock', cid: 'c-1078', items: 2, total: 27.98, placed: '9 Dec, 15:22', status: 'awaiting-dispatch' },
    { no: 'LB-2035', customer: 'Owen Pryce', cid: 'c-1003', items: 1, total: 14.99, placed: '9 Dec, 10:03', status: 'dispatched' },
    { no: 'LB-2034', customer: 'Margaret Oduya', cid: 'c-1042', items: 2, total: 22.48, placed: '8 Dec, 18:47', status: 'awaiting-dispatch' },
    { no: 'LB-2033', customer: 'Felix Amberley', cid: 'c-1090', items: 1, total: 18.0, placed: '8 Dec, 12:10', status: 'returned' },
    { no: 'LB-2032', customer: 'Hana Sato', cid: 'c-1088', items: 3, total: 36.97, placed: '7 Dec, 14:55', status: 'dispatched' },
    { no: 'LB-2031', customer: 'Saoirse Byrne', cid: 'c-1071', items: 1, total: 10.99, placed: '7 Dec, 09:31', status: 'awaiting-payment' },
    { no: 'LB-2030', customer: 'Jonah Whitfield', cid: 'c-1066', items: 2, total: 25.98, placed: '6 Dec, 16:18', status: 'dispatched' },
  ],

  statuses: [
    { key: 'all', label: 'All' },
    { key: 'awaiting-payment', label: 'Awaiting payment' },
    { key: 'awaiting-dispatch', label: 'Awaiting dispatch' },
    { key: 'dispatched', label: 'Dispatched' },
    { key: 'returned', label: 'Returned' },
  ],

  books: [
    { isbn: '9781916040112', title: 'The Lantern Keeper’s Daughter', author: 'Elspeth Moray', format: 'Paperback', price: 9.99, stock: 18, reorder: 6, colour: '#2F4A6B', colour2: '#E9C46A' },
    { isbn: '9781916040129', title: 'Notes from the Allotment', author: 'Tobias Fenwick', format: 'Hardback', price: 18.99, stock: 7, reorder: 4, colour: '#5C7A3A', colour2: '#F2E8CF' },
    { isbn: '9781916040136', title: 'Saltmarsh', author: 'Nadia Okafor', format: 'Paperback', price: 10.99, stock: 1, reorder: 4, colour: '#7FA7A3', colour2: '#1F3B3A' },
    { isbn: '9781916040143', title: 'Bread & Bramble', author: 'Mira Castell', format: 'Hardback', price: 22.0, stock: 11, reorder: 3, colour: '#8C3B3B', colour2: '#F4D9C6' },
    { isbn: '9781916040150', title: 'The Cartographer’s Cat', author: 'Hugh Llewellyn', format: 'Paperback', price: 8.99, stock: 0, reorder: 5, colour: '#C98B2B', colour2: '#2B2118' },
    { isbn: '9781916040167', title: 'Under the Viaduct', author: 'Rhiannon Price', format: 'Paperback', price: 9.99, stock: 24, reorder: 8, colour: '#3B3B4F', colour2: '#D97757' },
    { isbn: '9781916040174', title: 'Midnight at the Lido', author: 'Josie Achterberg', format: 'Paperback', price: 9.99, stock: 4, reorder: 5, colour: '#1D5C7A', colour2: '#F7D488' },
    { isbn: '9781916040181', title: 'Small Hours', author: 'Dev Malhotra', format: 'Hardback', price: 16.99, stock: 9, reorder: 4, colour: '#262626', colour2: '#E8E1D3' },
    { isbn: '9781916042208', title: 'A Field Guide to Small Weather', author: 'Wren Atherton', format: 'Hardback', price: 16.99, stock: 2, reorder: 5, colour: '#A7B8C9', colour2: '#30475E' },
    { isbn: '9781916040198', title: 'The Long Way Round the Moor', author: 'Callum Reid', format: 'Paperback', price: 10.99, stock: 13, reorder: 5, colour: '#6B5B3E', colour2: '#EADBC8' },
    { isbn: '9781916040204', title: 'Thirteen Kinds of Rain', author: 'Inés Valcárcel', format: 'Paperback', price: 9.99, stock: 6, reorder: 4, colour: '#4E6E8E', colour2: '#F0F4F8' },
    { isbn: '9781916040211', title: 'The Quiet Shipyard', author: 'Peter Gallagher', format: 'Hardback', price: 20.0, stock: 5, reorder: 3, colour: '#2E3A2F', colour2: '#C2A878' },
    { isbn: '9781916040228', title: 'Fieldfare', author: 'Annika Holm', format: 'Paperback', price: 8.99, stock: 15, reorder: 6, colour: '#B5603E', colour2: '#FBEFE3' },
    { isbn: '9781916040235', title: 'How to Mend a Jumper', author: 'Beth Ollerenshaw', format: 'Paperback', price: 12.99, stock: 8, reorder: 4, colour: '#D4A5A5', colour2: '#5B2E2E' },
  ],
  supplier: { name: 'Northdown Distribution', lead: 3 },

  customers: [
    { id: 'c-1042', name: 'Margaret Oduya', town: 'Hebden Bridge', orders: 14, spent: 412.6, since: 'March 2021', email: 'm.oduya@example.com', phone: '07700 900142', note: 'Prefers paperbacks. Collects in person on Saturday mornings.', noteSaved: '10 Dec, 16:20' },
    { id: 'c-1043', name: 'Imogen Hale', town: 'Todmorden', orders: 6, spent: 148.9, since: 'June 2023', email: 'imogen.hale@example.com', phone: '07700 900318', note: '', noteSaved: null },
    { id: 'c-1051', name: 'Tomasz Wierzbicki', town: 'Halifax', orders: 3, spent: 52.97, since: 'October 2024', email: 'tomasz.w@example.com', phone: '07700 900571', note: '', noteSaved: null },
    { id: 'c-1037', name: 'Priya Raman', town: 'Mytholmroyd', orders: 9, spent: 233.4, since: 'January 2022', email: 'priya.raman@example.com', phone: '07700 900226', note: 'Book group organiser. Order 8 copies for the January pick.', noteSaved: '2 Dec, 11:04' },
    { id: 'c-1060', name: 'Callum Fraser', town: 'Heptonstall', orders: 2, spent: 19.98, since: 'November 2025', email: 'callum.fraser@example.com', phone: '07700 900690', note: '', noteSaved: null },
    { id: 'c-1012', name: 'Ada Mensah', town: 'Hebden Bridge', orders: 21, spent: 688.15, since: 'May 2019', email: 'ada.mensah@example.com', phone: '07700 900119', note: 'Signed copies where possible.', noteSaved: '28 Nov, 09:40' },
    { id: 'c-1078', name: 'Grace Whitlock', town: 'Sowerby Bridge', orders: 4, spent: 96.44, since: 'August 2024', email: 'grace.whitlock@example.com', phone: '07700 900784', note: '', noteSaved: null },
    { id: 'c-1003', name: 'Owen Pryce', town: 'Littleborough', orders: 11, spent: 301.2, since: 'September 2020', email: 'owen.pryce@example.com', phone: '07700 900035', note: '', noteSaved: null },
  ],

  checkout: {
    standard: true,
    nextDay: true,
    collect: true,
    standardPrice: '3.20',
    nextDayPrice: '6.50',
    freeOver: '25.00',
    card: true,
    bank: false,
  },
};
