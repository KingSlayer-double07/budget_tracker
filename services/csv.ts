// Reading transactions from CSV files, such as bank statements exported from
// internet banking. Pure functions: the file is picked and the rows saved
// elsewhere.

// ---- Parsing ----

const DELIMITERS = [",", ";", "\t", "|"]

// Split one line on a delimiter, ignoring delimiters inside quotes; only used
// to guess the delimiter, so quotes spanning lines don't matter here
const countFields = (line: string, delimiter: string) => {
  let count = 1
  let quoted = false
  for (const char of line) {
    if (char === '"') quoted = !quoted
    else if (char === delimiter && !quoted) count++
  }
  return count
}

// The delimiter that splits the first lines into the most, and most
// consistent, columns
export const detectDelimiter = (text: string): string => {
  const lines = text
    .split(/\r\n|\n|\r/)
    .filter((line) => line.trim())
    .slice(0, 30)
  let best = ","
  let bestScore = 0
  for (const delimiter of DELIMITERS) {
    const counts = lines.map((line) => countFields(line, delimiter))
    // Lines with the most common column count, weighted by that count
    const frequency = new Map<number, number>()
    for (const count of counts) {
      frequency.set(count, (frequency.get(count) ?? 0) + 1)
    }
    for (const [columns, lineCount] of frequency) {
      if (columns < 2) continue
      const score = lineCount * columns
      if (score > bestScore) {
        bestScore = score
        best = delimiter
      }
    }
  }
  return best
}

// Parse CSV text into rows of cells (RFC 4180: quoted fields may contain
// delimiters, line breaks and doubled quotes). Every record is kept, blank
// ones included, so row numbers match the file.
export const parseCsv = (text: string, delimiter = detectDelimiter(text)) => {
  // Drop the byte-order mark spreadsheet apps often add
  const input = text.replace(/^\uFEFF/, "")
  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let quoted = false

  for (let i = 0; i < input.length; i++) {
    const char = input[i]
    if (quoted) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          cell += '"'
          i++
        } else {
          quoted = false
        }
      } else {
        cell += char
      }
    } else if (char === '"' && cell.trim() === "") {
      cell = ""
      quoted = true
    } else if (char === delimiter) {
      row.push(cell)
      cell = ""
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && input[i + 1] === "\n") i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ""
    } else {
      cell += char
    }
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell)
    rows.push(row)
  }
  return rows.map((cells) => cells.map((value) => value.trim()))
}

const isBlank = (row: string[]) => row.every((cell) => cell === "")

// ---- Finding the columns ----

export type AmountMode = "split" | "single"

// How a single amount column says whether money went out or came in
export type SignMode = "negative-expense" | "type-column" | "all-expenses" | "all-income"

export type DateFormat = "DMY" | "MDY" | "YMD"

export interface ColumnMapping {
  date: number | null
  description: number | null
  // "split": separate debit (money out) and credit (money in) columns;
  // "single": one amount column, read according to `sign`
  amountMode: AmountMode
  debit: number | null
  credit: number | null
  amount: number | null
  sign: SignMode
  // Column saying debit/credit for each row, used with sign "type-column"
  type: number | null
  dateFormat: DateFormat
}

export interface CsvTable {
  // Column names; "Column 1", "Column 2"... when the file has no header row
  header: string[]
  // Data rows after the header, with their 1-based row number in the file
  rows: { line: number; cells: string[] }[]
}

const normalise = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()

type Role = "date" | "description" | "debit" | "credit" | "amount" | "type"

// Header names for each role, best match first
const ROLE_PATTERNS: Record<Role, RegExp[]> = {
  date: [
    /^(trans(action)?|txn|tran) date/,
    /^(date|posting date|posted date|booking date|entry date|trans date)$/,
    /date/,
    /^time|posted/,
  ],
  description: [
    /narration|naration|narrative|description|details|particulars/,
    /remarks?|memo|payee|merchant|beneficiary/,
    /^(item|name|transaction)$/,
    /reference|ref/,
  ],
  debit: [
    /^(debit|debits|dr|withdrawals?|money out|paid out|outflow)( amount)?$/,
    /debit|withdraw|money out|paid out|outflow/,
  ],
  credit: [
    /^(credit|credits|cr|deposits?|lodgements?|money in|paid in|inflow)( amount)?$/,
    /credit|deposit|lodg|money in|paid in|inflow/,
  ],
  amount: [/^(amount|amt|value|transaction amount|amount ngn)$/, /amount|amt/],
  type: [
    /^(type|dr cr|cr dr|debit credit|txn type|transaction type|trans type|d c)$/,
  ],
}

// How well a header name fits a role: higher is better, 0 is no match
const roleScore = (name: string, role: Role) => {
  const normalised = normalise(name)
  if (!normalised || /balance/.test(normalised)) return 0
  // A value date usually trails the transaction date
  if (role === "date" && /value/.test(normalised)) return 1
  // "Debit/Credit" says which a row is; it isn't a debit or credit amount
  if (
    (role === "debit" || role === "credit") &&
    ROLE_PATTERNS.type.some((pattern) => pattern.test(normalised))
  ) {
    return 0
  }
  const patterns = ROLE_PATTERNS[role]
  const index = patterns.findIndex((pattern) => pattern.test(normalised))
  return index === -1 ? 0 : patterns.length - index + 1
}

const bestColumn = (header: string[], role: Role, taken: Set<number>) => {
  let best: number | null = null
  let bestScore = 0
  header.forEach((name, index) => {
    const score = roleScore(name, role)
    if (score > bestScore && !taken.has(index)) {
      best = index
      bestScore = score
    }
  })
  return best
}

// Bank statements often start with account details before the header row:
// the header is the first row naming a date and an amount column
export const findTable = (records: string[][]): CsvTable => {
  let headerIndex = -1
  for (let i = 0; i < Math.min(records.length, 40); i++) {
    const row = records[i]
    const has = (role: Role) => row.some((cell) => roleScore(cell, role) > 0)
    if (has("date") && (has("amount") || has("debit") || has("credit"))) {
      headerIndex = i
      break
    }
  }

  if (headerIndex === -1) {
    // No header: name the columns by position
    const width = Math.max(0, ...records.map((row) => row.length))
    return {
      header: Array.from({ length: width }, (_, i) => `Column ${i + 1}`),
      rows: records
        .map((cells, i) => ({ line: i + 1, cells }))
        .filter((row) => !isBlank(row.cells)),
    }
  }
  return {
    header: records[headerIndex].map(
      (name, i) => name || `Column ${i + 1}`
    ),
    rows: records
      .slice(headerIndex + 1)
      .map((cells, i) => ({ line: headerIndex + i + 2, cells }))
      .filter((row) => !isBlank(row.cells)),
  }
}

// Whether most values in a column read as debit/credit markers
const looksLikeTypeColumn = (table: CsvTable, column: number) => {
  const values = table.rows
    .map((row) => row.cells[column] ?? "")
    .filter(Boolean)
    .slice(0, 50)
  return (
    values.length > 0 &&
    values.filter((value) => readType(value) !== null).length >=
      values.length * 0.8
  )
}

// Guess which column is which from the header names and the values
export const guessMapping = (table: CsvTable): ColumnMapping => {
  const taken = new Set<number>()
  const pick = (role: Role) => {
    const column = bestColumn(table.header, role, taken)
    if (column !== null) taken.add(column)
    return column
  }
  const date = pick("date")
  const debit = pick("debit")
  const credit = pick("credit")
  const amount = pick("amount")
  let type = pick("type")
  if (type !== null && !looksLikeTypeColumn(table, type)) type = null
  const description = pick("description")

  const amountMode: AmountMode =
    (debit !== null || credit !== null) && amount === null ? "split" : "single"

  // With one amount column, negatives usually mean money out; if there are
  // none, a debit/credit column says which is which, or else assume spending
  let sign: SignMode = "negative-expense"
  if (amountMode === "single" && amount !== null) {
    const anyNegative = table.rows.some(
      (row) => (parseAmount(row.cells[amount] ?? "") ?? 0) < 0
    )
    if (!anyNegative) sign = type !== null ? "type-column" : "all-expenses"
  }

  return {
    date,
    description,
    amountMode,
    debit,
    credit,
    amount,
    sign,
    type,
    dateFormat: detectDateFormat(
      date === null ? [] : table.rows.map((row) => row.cells[date] ?? "")
    ),
  }
}

// ---- Values ----

const MONTHS = [
  "jan", "feb", "mar", "apr", "may", "jun",
  "jul", "aug", "sep", "oct", "nov", "dec",
]

const monthNumber = (name: string) => {
  const index = MONTHS.indexOf(name.slice(0, 3).toLowerCase())
  return index === -1 ? null : index + 1
}

const NUMERIC_DATE = /^(\d{1,4})[-/.](\d{1,2})[-/.](\d{1,4})(?:$|[\sT])/
const DAY_MONTH_NAME = /^(\d{1,2})[-/. ]([A-Za-z]{3,9})[-/., ]+(\d{2,4})(?:$|[\sT])/
const MONTH_NAME_DAY = /^([A-Za-z]{3,9})[-/. ](\d{1,2}),?[-/. ]+(\d{2,4})(?:$|[\sT])/

// Which order numeric dates are in: day first unless a value can only be
// month first (a second part over 12), as Nigerian banks write DD/MM/YYYY
export const detectDateFormat = (values: string[]): DateFormat => {
  let dayFirst = false
  let monthFirst = false
  for (const value of values) {
    const match = value.trim().match(NUMERIC_DATE)
    if (!match) continue
    if (match[1].length === 4) return "YMD"
    if (Number(match[1]) > 12) dayFirst = true
    if (Number(match[2]) > 12) monthFirst = true
  }
  return monthFirst && !dayFirst ? "MDY" : "DMY"
}

const toIsoDate = (year: number, month: number, day: number) => {
  const fullYear = year < 100 ? 2000 + year : year
  const date = new Date(fullYear, month - 1, day)
  if (
    date.getFullYear() !== fullYear ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null
  }
  return `${fullYear}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

// Read a date cell as YYYY-MM-DD, or null. Month names ("05-Nov-2026",
// "Nov 5, 2026") work whatever the format; a time after the date is ignored.
export const parseDate = (value: string, format: DateFormat): string | null => {
  const text = value.trim()
  let match = text.match(DAY_MONTH_NAME)
  if (match) {
    const month = monthNumber(match[2])
    return month ? toIsoDate(Number(match[3]), month, Number(match[1])) : null
  }
  match = text.match(MONTH_NAME_DAY)
  if (match) {
    const month = monthNumber(match[1])
    return month ? toIsoDate(Number(match[3]), month, Number(match[2])) : null
  }
  match = text.match(NUMERIC_DATE)
  if (!match) return null
  const [a, b, c] = [Number(match[1]), Number(match[2]), Number(match[3])]
  if (match[1].length === 4) return toIsoDate(a, b, c)
  if (match[3].length !== 4 && match[3].length !== 2) return null
  return format === "MDY" ? toIsoDate(c, a, b) : toIsoDate(c, b, a)
}

// Read an amount cell, e.g. "₦1,250.50", "-800", "(1,200.00)" or
// "5,000.00 DR" (negative). Returns null for blanks and non-numbers.
export const parseAmount = (value: string): number | null => {
  let text = value.trim().replace(/[\s\u00A0]/g, "")
  if (!text || text === "-") return null

  let negative = false
  const marker = text.match(/(DR|CR)\.?$/i)
  if (marker) {
    negative = marker[1].toUpperCase() === "DR"
    text = text.slice(0, -marker[0].length)
  }
  if (/^\(.*\)$/.test(text)) {
    negative = true
    text = text.slice(1, -1)
  }
  if (text.startsWith("-")) {
    negative = !negative
    text = text.slice(1)
  } else if (text.startsWith("+")) {
    text = text.slice(1)
  }
  // Currency symbols and codes, before or after the number
  text = text.replace(/^(₦|NGN|N(?=\d)|\$|£|€)/i, "").replace(/(₦|NGN)$/i, "")
  if (text.startsWith("-")) {
    negative = !negative
    text = text.slice(1)
  }

  // "1.234,56" or "12,50" use a decimal comma
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(text) || /^\d+,\d{1,2}$/.test(text)) {
    text = text.replace(/\./g, "").replace(",", ".")
  } else {
    text = text.replace(/,/g, "")
  }
  if (!/^(\d+\.?\d*|\.\d+)$/.test(text)) return null
  const amount = parseFloat(text)
  return negative ? -amount : amount
}

// Read a debit/credit marker such as "DR", "Debit" or "C"
const readType = (value: string): "expense" | "income" | null => {
  const text = value.trim().toLowerCase()
  if (/^(dr|d|debit|withdrawal|out|outflow)$/.test(text)) return "expense"
  if (/^(cr|c|credit|deposit|in|inflow)$/.test(text)) return "income"
  return null
}

// ---- Transactions ----

export interface CsvTransaction {
  // 1-based row number in the file
  line: number
  kind: "income" | "expense"
  name: string
  amount: number
  // YYYY-MM-DD
  date: string
}

export interface SkippedRow {
  line: number
  reason: string
}

const MAX_NAME_LENGTH = 100

// Read the table's rows as transactions with the given mapping. `today`
// (YYYY-MM-DD) rules out future dates, which the app doesn't allow.
export const readTransactions = (
  table: CsvTable,
  mapping: ColumnMapping,
  today: string
): { transactions: CsvTransaction[]; skipped: SkippedRow[] } => {
  const transactions: CsvTransaction[] = []
  const skipped: SkippedRow[] = []
  const cell = (cells: string[], column: number | null) =>
    column === null ? "" : cells[column] ?? ""

  for (const { line, cells } of table.rows) {
    const skip = (reason: string) => skipped.push({ line, reason })

    const dateText = cell(cells, mapping.date)
    const date = parseDate(dateText, mapping.dateFormat)
    if (!date) {
      skip(dateText ? `"${dateText}" isn't a date` : "No date")
      continue
    }
    if (date > today) {
      skip("Date is in the future")
      continue
    }
    if (date < "2000-01-01") {
      skip("Date is before 2000")
      continue
    }

    let kind: "income" | "expense"
    let amount: number
    if (mapping.amountMode === "split") {
      const debit = Math.abs(parseAmount(cell(cells, mapping.debit)) ?? 0)
      const credit = Math.abs(parseAmount(cell(cells, mapping.credit)) ?? 0)
      if (debit > 0 && credit > 0) {
        skip("Has both a debit and a credit")
        continue
      }
      if (debit === 0 && credit === 0) {
        skip("No amount")
        continue
      }
      kind = debit > 0 ? "expense" : "income"
      amount = debit || credit
    } else {
      const value = parseAmount(cell(cells, mapping.amount))
      if (!value) {
        skip("No amount")
        continue
      }
      amount = Math.abs(value)
      if (mapping.sign === "all-expenses") kind = "expense"
      else if (mapping.sign === "all-income") kind = "income"
      else if (mapping.sign === "type-column") {
        const type = readType(cell(cells, mapping.type))
        if (!type) {
          skip("Type isn't debit or credit")
          continue
        }
        kind = type
      } else {
        kind = value < 0 ? "expense" : "income"
      }
    }
    if (amount > Number.MAX_SAFE_INTEGER) {
      skip("Amount is too large")
      continue
    }

    const name =
      cell(cells, mapping.description).replace(/\s+/g, " ").trim() ||
      (kind === "income" ? "Money in" : "Money out")
    transactions.push({
      line,
      kind,
      name: name.slice(0, MAX_NAME_LENGTH),
      amount: Math.round(amount * 100) / 100,
      date,
    })
  }
  return { transactions, skipped }
}
