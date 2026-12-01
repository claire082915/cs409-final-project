import Loan from '../models/loan.js'
import Notification from '../models/notification.js'
import { isDuplicateKeyError } from './duplicateKey.js'
import { campusDayStart, campusToday } from './dueDate.js'

export const DUE_SOON_DAYS = 3
export const MS_PER_DAY = 24 * 60 * 60 * 1000
// Due dates are saved as midnight UTC of the picked day
const dateFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
})

function personName(person) {
  return person.displayName || `@${person.username}`
}

const LOAN_MESSAGES = {
  'borrow-request': {
    to: 'owner',
    preference: 'borrowRequests',
    title: 'New borrow request',
    text: ({ item, borrower }) => `${borrower} requested ${item}.`,
  },
  cancelled: {
    to: 'owner',
    preference: 'borrowRequests',
    title: 'Request cancelled',
    text: ({ item, borrower }) => `${borrower} cancelled their request for ${item}.`,
  },
  'auto-approved': {
    to: 'owner',
    title: 'Request auto-approved',
    text: ({ item, borrower }) => `${item} lent to ${borrower}.`,
  },
  approved: {
    to: 'borrower',
    preference: 'requestUpdates',
    title: 'Request approved',
    text: ({ item, owner }) => `${owner} approved your request for ${item}.`,
  },
  rejected: {
    to: 'borrower',
    preference: 'requestUpdates',
    title: 'Request declined',
    text: ({ item, owner }) => `${owner} declined your request for ${item}.`,
  },
  'item-removed': {
    to: 'borrower',
    preference: 'requestUpdates',
    title: 'Request declined',
    text: ({ item, owner }) => `${owner} removed ${item}, so your request was declined.`,
  },
  returned: {
    to: 'owner',
    preference: 'returnUpdates',
    title: 'Item returned',
    text: ({ item, borrower }) => `${borrower} returned ${item}, check the photo and confirm.`,
  },
  confirmed: {
    to: 'borrower',
    preference: 'returnUpdates',
    title: 'Return confirmed',
    text: ({ item, owner }) => `${owner} confirmed ${item} is back.`,
  },
  'lent-overdue': {
    to: 'owner',
    preference: 'returnUpdates',
    title: 'Not returned yet',
    text: ({ item, borrower, dueDate }) => `${borrower} was due to return ${item} on ${dueDate}.`,
  },
  'due-soon': {
    to: 'borrower',
    preference: 'dueDateReminders',
    title: 'Due soon',
    text: ({ item, owner, dueDate }) => `${item} is due back to ${owner} on ${dueDate}.`,
  },
  overdue: {
    to: 'borrower',
    preference: 'dueDateReminders',
    title: 'Overdue',
    text: ({ item, owner, dueDate }) => `${item} was due back to ${owner} on ${dueDate}.`,
  },
}

// Loads its own copy so the caller's loan isn't populated with the other user's preferences
export async function notifyLoan(loanId, kind, createdAt) {
  const message = LOAN_MESSAGES[kind]
  const loan = await Loan.findById(loanId).populate([
    { path: 'item', select: 'name' },
    { path: 'owner', select: 'username displayName preferences' },
    { path: 'borrower', select: 'username displayName preferences' },
  ])
  const recipient = loan[message.to]
  if (message.preference && !recipient.preferences[message.preference]) {
    return
  }
  const names = {
    item: loan.item.name,
    owner: personName(loan.owner),
    borrower: personName(loan.borrower),
    dueDate: dateFormat.format(loan.dueDate),
  }
  await Notification.create({
    user: recipient._id,
    kind,
    title: message.title,
    text: message.text(names),
    loan: loan._id,
    createdAt,
  })
}

// Another tab loading at the same moment might have made it, the unique index catches that
async function remindOnce(loanId, kind, createdAt) {
  try {
    await notifyLoan(loanId, kind, createdAt)
  } catch (err) {
    if (!isDuplicateKeyError(err)) {
      throw err
    }
  }
}

// Dated the day the reminder started to apply, so a late visit still shows the right day
function reminderDate(loan, kind) {
  if (kind === 'overdue' || kind === 'lent-overdue') {
    return campusDayStart(new Date(loan.dueDate.getTime() + MS_PER_DAY))
  }
  const windowStart = campusDayStart(new Date(loan.dueDate.getTime() - DUE_SOON_DAYS * MS_PER_DAY))
  return windowStart > loan.approvedAt ? windowStart : loan.approvedAt
}

// Run when the user loads notifications, so reminders appear without a scheduled job
export async function createDueReminders(userId) {
  const today = campusToday()
  const dueSoonCutoff = new Date(today.getTime() + DUE_SOON_DAYS * MS_PER_DAY)
  const [borrowed, lentOverdue, made] = await Promise.all([
    Loan.find({ borrower: userId, status: 'approved', dueDate: { $lte: dueSoonCutoff } }),
    Loan.find({ owner: userId, status: 'approved', dueDate: { $lt: today } }),
    Notification.find({
      user: userId,
      kind: { $in: ['due-soon', 'overdue', 'lent-overdue'] },
    }).select('loan kind'),
  ])
  const madeReminders = new Set(made.map((reminder) => `${reminder.loan} ${reminder.kind}`))

  const reminders = []
  for (const loan of borrowed) {
    reminders.push({ loan, kind: loan.dueDate < today ? 'overdue' : 'due-soon' })
  }
  for (const loan of lentOverdue) {
    reminders.push({ loan, kind: 'lent-overdue' })
  }
  const newReminders = []
  for (const { loan, kind } of reminders) {
    if (!madeReminders.has(`${loan._id} ${kind}`)) {
      newReminders.push(remindOnce(loan._id, kind, reminderDate(loan, kind)))
    }
  }
  await Promise.all(newReminders)
}

export async function notifyDetection(userId, taskId, { kind, title, text }) {
  await Notification.create({ user: userId, kind, title, text, taskId })
}
