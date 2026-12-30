import {
  detectDateFormat,
  detectDelimiter,
  findTable,
  guessMapping,
  parseAmount,
  parseCsv,
  parseDate,
  readTransactions,
} from "../services/csv"

const TODAY = "2026-12-30"

// A typical Nigerian bank statement: account details, then debit and credit
// columns with a running balance
const BANK_STATEMENT = [
  "Account Name,ADA OBI",
  "Account Number,0123456789",
  "Period,01-Nov-2026 to 30-Nov-2026",
  "",
  "Trans. Date,Value Date,Narration,Debit,Credit,Balance",
  '02-Nov-2026,02-Nov-2026,"POS PURCHASE SHOPRITE, LEKKI","12,500.00",,"187,500.00"',
  "05-Nov-2026,05-Nov-2026,MTN AIRTIME,1000,,186500",
  '25-Nov-2026,25-Nov-2026,SALARY NOV ACME LTD,,"350,000.00","536,500.00"',
  "30-Nov-2026,30-Nov-2026,Closing Balance,,,536500",
].join("\r\n")

const load = (text: string) => findTable(parseCsv(text))

describe("parseCsv", () => {
  it("handles quotes, doubled quotes and line breaks inside quotes", () => {
    const text = 'a,"b, c","say ""hi""","two\nlines"\r\n1,2,3,4\n'
    expect(parseCsv(text)).toEqual([
      ["a", "b, c", 'say "hi"', "two\nlines"],
      ["1", "2", "3", "4"],
    ])
  })

  it("drops a byte-order mark and keeps blank rows so row numbers match", () => {
    expect(parseCsv("\uFEFFDate,Amount\n\n1/1/2026,5")).toEqual([
      ["Date", "Amount"],
      [""],
      ["1/1/2026", "5"],
    ])
  })

  it("detects semicolon and tab delimiters", () => {
    expect(detectDelimiter("Date;Amount;Note\n1/1/2026;5,50;Bread")).toBe(";")
    expect(detectDelimiter("Date\tAmount\n1/1/2026\t5")).toBe("\t")
    // Commas inside quotes don't count
    expect(detectDelimiter('Date;Note\n1/1/2026;"a, b, c"')).toBe(";")
    expect(parseCsv("Date;Amount\n1/1/2026;5,50")).toEqual([
      ["Date", "Amount"],
      ["1/1/2026", "5,50"],
    ])
  })
})

describe("finding the columns", () => {
  it("skips account details before the header of a bank statement", () => {
    const table = load(BANK_STATEMENT)
    expect(table.header).toEqual([
      "Trans. Date",
      "Value Date",
      "Narration",
      "Debit",
      "Credit",
      "Balance",
    ])
    expect(table.rows[0]).toEqual({
      line: 6,
      cells: expect.arrayContaining(["POS PURCHASE SHOPRITE, LEKKI"]),
    })
    expect(guessMapping(table)).toEqual({
      date: 0,
      description: 2,
      amountMode: "split",
      debit: 3,
      credit: 4,
      amount: null,
      sign: "negative-expense",
      type: null,
      dateFormat: "DMY",
    })
  })

  it("uses one signed amount column when there is one", () => {
    const table = load("Date,Description,Amount\n2026-11-02,Bread,-1200\n2026-11-03,Refund,500")
    expect(guessMapping(table)).toMatchObject({
      date: 0,
      description: 1,
      amountMode: "single",
      amount: 2,
      sign: "negative-expense",
      dateFormat: "YMD",
    })
  })

  it("reads debit/credit markers from a type column", () => {
    const table = load(
      "Transaction Date,Details,Amount,Debit/Credit\n02/11/2026,Bread,1200,DR\n03/11/2026,Gift,5000,CR"
    )
    expect(guessMapping(table)).toMatchObject({
      amountMode: "single",
      amount: 2,
      debit: null,
      credit: null,
      type: 3,
      sign: "type-column",
    })
  })

  it("treats positive-only amounts without a type column as spending", () => {
    const table = load("Date,Item,Amount\n02/11/2026,Bread,1200")
    expect(guessMapping(table).sign).toBe("all-expenses")
  })

  it("names columns by position when there's no header", () => {
    const table = load("02/11/2026,Bread,1200\n03/11/2026,Eggs,900")
    expect(table.header).toEqual(["Column 1", "Column 2", "Column 3"])
    expect(table.rows).toHaveLength(2)
    expect(table.rows[0].line).toBe(1)
  })
})

describe("parseDate", () => {
  it("reads day-first, month-first and year-first dates", () => {
    expect(parseDate("05/11/2026", "DMY")).toBe("2026-11-05")
    expect(parseDate("05/11/2026", "MDY")).toBe("2026-05-11")
    expect(parseDate("2026-11-05", "DMY")).toBe("2026-11-05")
    expect(parseDate("5.11.26", "DMY")).toBe("2026-11-05")
  })

  it("reads month names whatever the format, ignoring a time", () => {
    expect(parseDate("05-Nov-2026", "MDY")).toBe("2026-11-05")
    expect(parseDate("5 November 2026 14:32", "DMY")).toBe("2026-11-05")
    expect(parseDate("Nov 5, 2026", "DMY")).toBe("2026-11-05")
    expect(parseDate("2026-11-05T09:15:00", "DMY")).toBe("2026-11-05")
  })

  it("rejects dates that don't exist and text that isn't a date", () => {
    expect(parseDate("31/02/2026", "DMY")).toBeNull()
    expect(parseDate("05-Foo-2026", "DMY")).toBeNull()
    expect(parseDate("Opening balance", "DMY")).toBeNull()
    expect(parseDate("", "DMY")).toBeNull()
  })

  it("detects the order from values that can only be one way", () => {
    expect(detectDateFormat(["01/02/2026", "13/02/2026"])).toBe("DMY")
    expect(detectDateFormat(["02/13/2026", "02/01/2026"])).toBe("MDY")
    // Ambiguous: day first, as Nigerian banks write dates
    expect(detectDateFormat(["01/02/2026"])).toBe("DMY")
    expect(detectDateFormat(["2026/02/01"])).toBe("YMD")
  })
})

describe("parseAmount", () => {
  it.each([
    ["1200", 1200],
    ["1,250.50", 1250.5],
    ["₦12,500", 12500],
    ["NGN 3,000.00", 3000],
    ["N1,500", 1500],
    ["-800", -800],
    ["-₦800", -800],
    ["(1,200.00)", -1200],
    ["5,000.00 DR", -5000],
    ["5,000.00 CR", 5000],
    ["+75", 75],
    ["1.234,56", 1234.56],
    ["12,50", 12.5],
    [".5", 0.5],
  ])("reads %s", (text, amount) => {
    expect(parseAmount(text)).toBe(amount)
  })

  it.each(["", "-", "abc", "12a", "1.2.3", "CR"])("rejects %p", (text) => {
    expect(parseAmount(text)).toBeNull()
  })
})

describe("readTransactions", () => {
  it("reads a bank statement, skipping rows without an amount", () => {
    const table = load(BANK_STATEMENT)
    const { transactions, skipped } = readTransactions(table, guessMapping(table), TODAY)
    expect(transactions).toEqual([
      { line: 6, kind: "expense", name: "POS PURCHASE SHOPRITE, LEKKI", amount: 12500, date: "2026-11-02" },
      { line: 7, kind: "expense", name: "MTN AIRTIME", amount: 1000, date: "2026-11-05" },
      { line: 8, kind: "income", name: "SALARY NOV ACME LTD", amount: 350000, date: "2026-11-25" },
    ])
    expect(skipped).toEqual([{ line: 9, reason: "No amount" }])
  })

  it("explains every row it can't use", () => {
    const table = load(
      [
        "Date,Description,Debit,Credit",
        "03/12/2026,Fine,100,",
        "tomorrow,Bad date,100,",
        ",No date,100,",
        "31/12/2026,Future,100,",
        "01/01/1999,Too old,100,",
        "04/12/2026,Both,100,50",
      ].join("\n")
    )
    const { transactions, skipped } = readTransactions(table, guessMapping(table), TODAY)
    expect(transactions.map((t) => t.name)).toEqual(["Fine"])
    expect(skipped).toEqual([
      { line: 3, reason: '"tomorrow" isn\'t a date' },
      { line: 4, reason: "No date" },
      { line: 5, reason: "Date is in the future" },
      { line: 6, reason: "Date is before 2000" },
      { line: 7, reason: "Has both a debit and a credit" },
    ])
  })

  it("follows the chosen sign mode for a single amount column", () => {
    const table = load(
      "Date,Item,Amount,Type\n02/11/2026,Bread,-1200,DR\n03/11/2026,Gift,5000,CR\n04/11/2026,Odd,300,X"
    )
    const mapping = guessMapping(table)
    // One marker in three is unreadable, too many to guess it's a type column
    expect(mapping.type).toBeNull()
    const kinds = (sign: typeof mapping.sign) =>
      readTransactions(table, { ...mapping, sign, type: 3 }, TODAY).transactions.map(
        (t) => `${t.kind} ${t.amount}`
      )
    expect(kinds("negative-expense")).toEqual(["expense 1200", "income 5000", "income 300"])
    expect(kinds("all-expenses")).toEqual(["expense 1200", "expense 5000", "expense 300"])
    expect(kinds("all-income")).toEqual(["income 1200", "income 5000", "income 300"])
    expect(kinds("type-column")).toEqual(["expense 1200", "income 5000"])
  })

  it("tidies names and fills in missing ones", () => {
    const long = "x".repeat(150)
    const table = load(`Date,Narration,Amount\n02/11/2026,"  POS   PURCHASE  ",-50\n03/11/2026,,25\n04/11/2026,${long},-1`)
    const { transactions } = readTransactions(table, guessMapping(table), TODAY)
    expect(transactions.map((t) => t.name)).toEqual(["POS PURCHASE", "Money in", "x".repeat(100)])
  })
})
