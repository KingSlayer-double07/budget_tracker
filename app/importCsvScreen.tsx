import React, { useEffect, useMemo, useState } from "react"
import { Alert, FlatList, Pressable, Switch, Text, View } from "react-native"
import { useRouter } from "expo-router"
import { File } from "expo-file-system"
import { useBudget } from "../context/BudgetContext"
import {
  UNCATEGORIZED,
  findPossibleDuplicates,
  getPastExpenseDetails,
  importEntries,
  toLocalDateString,
  undoImport,
} from "../services/database"
import {
  ColumnMapping,
  CsvTable,
  CsvTransaction,
  DateFormat,
  SignMode,
  findTable,
  guessMapping,
  parseCsv,
  readTransactions,
} from "../services/csv"
import { CategoryChips, OptionChips } from "../components/CategoryPicker"
import TransactionRow from "../components/TransactionRow"
import { Button, Card, EmptyState } from "../components/ui"
import { makeStyles, useTheme } from "../theme"

const DATE_FORMATS: { format: DateFormat; label: string }[] = [
  { format: "DMY", label: "Day/Month/Year" },
  { format: "MDY", label: "Month/Day/Year" },
  { format: "YMD", label: "Year-Month-Day" },
]

const SIGN_MODES: { sign: SignMode; label: string }[] = [
  { sign: "negative-expense", label: "Negative amounts" },
  { sign: "type-column", label: "From a debit/credit column" },
  { sign: "all-expenses", label: "All of them" },
  { sign: "all-income", label: "None (all income)" },
]

const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`

type PastDetails = Awaited<ReturnType<typeof getPastExpenseDetails>>

// Import income and expenses from a CSV file, such as a bank statement
export default function ImportCsvScreen() {
  const router = useRouter()
  const { categories, goals, refreshData } = useBudget()
  const styles = useStyles()
  const { colors } = useTheme()

  const [fileName, setFileName] = useState<string | null>(null)
  const [table, setTable] = useState<CsvTable | null>(null)
  const [mapping, setMapping] = useState<ColumnMapping | null>(null)
  // Possible duplicate flags, by position in the transactions
  const [duplicates, setDuplicates] = useState<boolean[]>([])
  // Row numbers left out of the import
  const [excluded, setExcluded] = useState<Set<number>>(new Set())
  // Category for imported expenses not matched to a past expense
  const [categoryId, setCategoryId] = useState<number | null>(null)
  const [matchPast, setMatchPast] = useState(true)
  const [pastDetails, setPastDetails] = useState<PastDetails>(new Map())
  const [showSkipped, setShowSkipped] = useState(false)
  const [busy, setBusy] = useState(false)

  const parsed = useMemo(
    () =>
      table && mapping
        ? readTransactions(table, mapping, toLocalDateString(new Date()))
        : null,
    [table, mapping]
  )

  // Check new rows against what's recorded, leaving possible duplicates out
  useEffect(() => {
    if (!parsed) return
    let cancelled = false
    findPossibleDuplicates(parsed.transactions).then((flags) => {
      if (cancelled) return
      setDuplicates(flags)
      setExcluded(
        new Set(
          parsed.transactions
            .filter((_, index) => flags[index])
            .map((transaction) => transaction.line)
        )
      )
    })
    return () => {
      cancelled = true
    }
  }, [parsed])

  const handlePick = async () => {
    try {
      const picked = await File.pickFileAsync({ mimeTypes: ["*/*"] })
      if (picked.canceled) return
      const found = findTable(parseCsv(await picked.result.text()))
      if (found.rows.length === 0 || found.header.length < 2) {
        Alert.alert(
          "Can't import this file",
          "No rows of data were found in it. Choose a CSV file, such as a statement exported from your bank."
        )
        return
      }
      setPastDetails(await getPastExpenseDetails())
      setFileName(picked.result.name)
      setTable(found)
      setMapping(guessMapping(found))
      setShowSkipped(false)
    } catch (error) {
      console.error("Error reading CSV file:", error)
      Alert.alert("Error", "The file couldn't be read.")
    }
  }

  // The category and goal an imported expense gets
  const detailsFor = (transaction: CsvTransaction) => {
    if (transaction.kind === "income") return { categoryId: null, goalId: null }
    const past = matchPast
      ? pastDetails.get(transaction.name.trim().toLowerCase())
      : undefined
    return past ?? { categoryId, goalId: null }
  }

  const included =
    parsed?.transactions.filter(
      (transaction) => !excluded.has(transaction.line)
    ) ?? []

  const handleImport = async () => {
    setBusy(true)
    try {
      const result = await importEntries(
        included.map((transaction) => ({
          kind: transaction.kind,
          name: transaction.name,
          amount: transaction.amount,
          date: transaction.date,
          ...detailsFor(transaction),
        }))
      )
      if (!result) return
      await refreshData()
      Alert.alert(
        "Import complete",
        `Added ${plural(result.expenses, "expense", "expenses")} and ${plural(result.income, "income entry", "income entries")}. You can undo this from Settings.`,
        [
          {
            text: "Undo",
            style: "destructive",
            onPress: async () => {
              await undoImport(result.batch)
              await refreshData()
              router.back()
            },
          },
          { text: "Done", onPress: () => router.back() },
        ]
      )
    } finally {
      setBusy(false)
    }
  }

  const toggle = (line: number) => {
    setExcluded((current) => {
      const next = new Set(current)
      if (next.has(line)) next.delete(line)
      else next.add(line)
      return next
    })
  }

  if (!table || !mapping || !parsed) {
    return (
      <View style={styles.container}>
        <View style={styles.content}>
          <Card>
            <Text style={styles.title}>Import from a CSV file</Text>
            <Text style={styles.text}>
              Most banks let you download a statement as a CSV file from
              internet banking or their app. Choose the file and check how its
              columns are read; you'll see every row before anything is
              added.
            </Text>
            <Button
              title="Choose CSV File"
              onPress={handlePick}
            />
          </Card>
        </View>
      </View>
    )
  }

  const columns = table.header.map((name, index) => ({ id: index, name }))
  const optionalColumns = [...columns, { id: null, name: "None" }]
  const update = (changes: Partial<ColumnMapping>) =>
    setMapping({ ...mapping, ...changes })
  const duplicateCount = duplicates.filter(Boolean).length
  const expenseCount = included.filter((t) => t.kind === "expense").length

  const header = (
    <View>
      <Card style={styles.card}>
        <Text
          style={styles.fileName}
          numberOfLines={1}>
          {fileName}
        </Text>
        <Text style={styles.text}>
          {plural(table.rows.length, "row", "rows")} of data found.
        </Text>
        <Pressable
          onPress={handlePick}
          hitSlop={8}>
          <Text style={styles.link}>Choose another file</Text>
        </Pressable>
      </Card>

      <Text style={styles.groupLabel}>Columns</Text>
      <Card style={styles.card}>
        <Text style={styles.label}>Date</Text>
        <OptionChips
          options={columns}
          selectedId={mapping.date}
          onSelect={(date) => update({ date })}
          layout="wrap"
        />
        <Text style={[styles.label, styles.spaced]}>Dates are written</Text>
        <OptionChips
          options={DATE_FORMATS.map((option, index) => ({
            id: index,
            name: option.label,
          }))}
          selectedId={DATE_FORMATS.findIndex(
            (option) => option.format === mapping.dateFormat
          )}
          onSelect={(index) =>
            index !== null && update({ dateFormat: DATE_FORMATS[index].format })
          }
          layout="wrap"
        />
        <Text style={[styles.label, styles.spaced]}>Description</Text>
        <OptionChips
          options={optionalColumns}
          selectedId={mapping.description}
          onSelect={(description) => update({ description })}
          layout="wrap"
        />
        <Text style={[styles.label, styles.spaced]}>Amounts are in</Text>
        <OptionChips
          options={[
            { id: 0, name: "Debit and credit columns" },
            { id: 1, name: "One amount column" },
          ]}
          selectedId={mapping.amountMode === "split" ? 0 : 1}
          onSelect={(id) => update({ amountMode: id === 0 ? "split" : "single" })}
          layout="wrap"
        />
        {mapping.amountMode === "split" ? (
          <>
            <Text style={[styles.label, styles.spaced]}>
              Money out (debit)
            </Text>
            <OptionChips
              options={optionalColumns}
              selectedId={mapping.debit}
              onSelect={(debit) => update({ debit })}
              layout="wrap"
            />
            <Text style={[styles.label, styles.spaced]}>Money in (credit)</Text>
            <OptionChips
              options={optionalColumns}
              selectedId={mapping.credit}
              onSelect={(credit) => update({ credit })}
              layout="wrap"
            />
          </>
        ) : (
          <>
            <Text style={[styles.label, styles.spaced]}>Amount</Text>
            <OptionChips
              options={columns}
              selectedId={mapping.amount}
              onSelect={(amount) => update({ amount })}
              layout="wrap"
            />
            <Text style={[styles.label, styles.spaced]}>
              Which amounts are spending?
            </Text>
            <OptionChips
              options={SIGN_MODES.map((option, index) => ({
                id: index,
                name: option.label,
              }))}
              selectedId={SIGN_MODES.findIndex(
                (option) => option.sign === mapping.sign
              )}
              onSelect={(index) =>
                index !== null && update({ sign: SIGN_MODES[index].sign })
              }
              layout="wrap"
            />
            {mapping.sign === "type-column" && (
              <>
                <Text style={[styles.label, styles.spaced]}>
                  Debit/credit column (DR or CR)
                </Text>
                <OptionChips
                  options={columns}
                  selectedId={mapping.type}
                  onSelect={(type) => update({ type })}
                  layout="wrap"
                />
              </>
            )}
          </>
        )}
      </Card>

      <Text style={styles.groupLabel}>Categories</Text>
      <Card style={styles.card}>
        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>
            Use the category of past expenses with the same name
          </Text>
          <Switch
            value={matchPast}
            onValueChange={setMatchPast}
            trackColor={{ false: colors.border, true: colors.primarySoft }}
            thumbColor={matchPast ? colors.primary : colors.surfaceMuted}
          />
        </View>
        <Text style={[styles.label, styles.spaced]}>
          {matchPast ? "Category for other expenses" : "Category for expenses"}
        </Text>
        <CategoryChips
          categories={categories}
          selectedId={categoryId}
          onSelect={setCategoryId}
          layout="wrap"
        />
      </Card>

      <Text style={styles.summary}>
        {plural(included.length, "entry", "entries")} to import:{" "}
        {plural(expenseCount, "expense", "expenses")} and{" "}
        {plural(included.length - expenseCount, "income entry", "income entries")}
        .
        {duplicateCount > 0 &&
          ` ${plural(duplicateCount, "row looks", "rows look")} already recorded, so ${duplicateCount === 1 ? "it's" : "they're"} left out.`}
      </Text>
      {parsed.skipped.length > 0 && (
        <Pressable
          onPress={() => setShowSkipped(!showSkipped)}
          hitSlop={8}>
          <Text style={styles.link}>
            {showSkipped ? "Hide" : "Show"}{" "}
            {plural(parsed.skipped.length, "row", "rows")} that can't be
            imported
          </Text>
        </Pressable>
      )}
      {showSkipped &&
        parsed.skipped.map((row) => (
          <Text
            key={row.line}
            style={styles.skipped}>
            Row {row.line}: {row.reason}
          </Text>
        ))}
      {parsed.transactions.length > 0 && (
        <Text style={styles.hint}>Tap a row to leave it out or put it back</Text>
      )}
    </View>
  )

  const tagFor = (transaction: CsvTransaction, index: number) => {
    if (excluded.has(transaction.line)) {
      return {
        label: duplicates[index] ? "Possible duplicate" : "Left out",
        muted: true,
      }
    }
    if (transaction.kind === "income") return undefined
    const details = detailsFor(transaction)
    const goal = goals.find((item) => item.id === details.goalId)
    if (goal) return { label: `Goal: ${goal.name}` }
    const category = categories.find((item) => item.id === details.categoryId)
    return { label: category?.name ?? UNCATEGORIZED, muted: !category }
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={parsed.transactions}
        keyExtractor={(transaction) => String(transaction.line)}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <EmptyState message="No rows can be imported with these columns. Check the choices above." />
        }
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item, index }) => (
          <View style={excluded.has(item.line) && styles.excluded}>
            <TransactionRow
              title={item.name}
              amount={item.amount}
              kind={item.kind}
              date={item.date}
              tag={tagFor(item, index)}
              onPress={() => toggle(item.line)}
            />
          </View>
        )}
      />
      <View style={styles.footer}>
        <Button
          title={`Import ${plural(included.length, "Entry", "Entries")}`}
          onPress={handleImport}
          disabled={busy || included.length === 0}
        />
      </View>
    </View>
  )
}

const useStyles = makeStyles(({ colors, spacing, font }) => ({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xl,
  },
  card: {
    marginBottom: spacing.xl,
  },
  title: {
    fontSize: font.heading,
    fontWeight: "700",
    color: colors.text,
    marginBottom: spacing.sm,
  },
  text: {
    fontSize: font.label,
    lineHeight: 20,
    color: colors.textMuted,
    marginBottom: spacing.md,
  },
  fileName: {
    fontSize: font.body,
    fontWeight: "700",
    color: colors.text,
    marginBottom: 2,
  },
  link: {
    fontSize: font.label,
    fontWeight: "600",
    color: colors.primary,
  },
  groupLabel: {
    fontSize: font.caption,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: colors.textMuted,
    marginBottom: spacing.sm,
    marginLeft: spacing.xs,
  },
  label: {
    fontSize: font.label,
    fontWeight: "500",
    color: colors.textMuted,
    marginBottom: 6,
  },
  spaced: {
    marginTop: spacing.md,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  switchLabel: {
    flex: 1,
    fontSize: font.body,
    color: colors.text,
  },
  summary: {
    fontSize: font.label,
    lineHeight: 20,
    color: colors.text,
    marginBottom: spacing.sm,
  },
  skipped: {
    fontSize: font.caption + 1,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },
  hint: {
    fontSize: font.caption,
    color: colors.textSubtle,
    marginTop: spacing.md,
    marginBottom: spacing.md,
  },
  excluded: {
    opacity: 0.45,
  },
  footer: {
    padding: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
}))
