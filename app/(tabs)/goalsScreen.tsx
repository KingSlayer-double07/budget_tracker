import React from "react"
import { ScrollView, Text, View } from "react-native"
import { useRouter } from "expo-router"
import { useBudget } from "../../context/BudgetContext"
import { SavingsGoal } from "../../services/database"
import GoalCard from "../../components/GoalCard"
import {
  Button,
  Card,
  ErrorState,
  LoadingState,
  SectionTitle,
} from "../../components/ui"
import { formatNaira, makeStyles } from "../../theme"

const isReached = (goal: SavingsGoal) => goal.saved >= goal.target_amount

export default function GoalsScreen() {
  const router = useRouter()
  const { goals, isLoading, error, refreshData } = useBudget()
  const styles = useStyles()

  if (isLoading) {
    return <LoadingState />
  }

  if (error) {
    return (
      <ErrorState
        message={error}
        onRetry={refreshData}
      />
    )
  }

  const openGoal = (goal: SavingsGoal) =>
    router.push({ pathname: "/goalScreen", params: { id: String(goal.id) } })
  const newGoal = () => router.push("/goalFormScreen")

  if (goals.length === 0) {
    return (
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}>
        <Card>
          <Text style={styles.emptyTitle}>Save towards something</Text>
          <Text style={styles.emptyText}>
            Set a target, like an emergency fund or a new laptop, and see how
            close you are. Money you spend on saving counts when you add it as
            a Savings & Investments expense and choose the goal, and you can
            add money saved elsewhere by hand.
          </Text>
          <Button
            title="Create a Goal"
            onPress={newGoal}
          />
        </Card>
      </ScrollView>
    )
  }

  const active = goals.filter((goal) => !isReached(goal))
  const reached = goals.filter(isReached)
  const totalSaved = goals.reduce((sum, goal) => sum + goal.saved, 0)
  const totalTarget = goals.reduce((sum, goal) => sum + goal.target_amount, 0)

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}>
      <Text style={styles.summary}>
        Saved across your goals:{" "}
        <Text style={styles.summaryValue}>{formatNaira(totalSaved)}</Text> of{" "}
        {formatNaira(totalTarget)}
      </Text>

      {active.map((goal) => (
        <GoalCard
          key={goal.id}
          goal={goal}
          onPress={() => openGoal(goal)}
        />
      ))}

      {reached.length > 0 && (
        <View style={styles.reached}>
          <SectionTitle title="Reached" />
          {reached.map((goal) => (
            <GoalCard
              key={goal.id}
              goal={goal}
              onPress={() => openGoal(goal)}
            />
          ))}
        </View>
      )}

      <Text style={styles.hint}>
        Expenses in Savings & Investments can count towards a goal: choose it
        when you add the expense.
      </Text>
    </ScrollView>
  )
}

const useStyles = makeStyles(({ colors, spacing, font }) => ({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xl * 2,
  },
  summary: {
    fontSize: font.label,
    color: colors.textMuted,
    marginBottom: spacing.md,
    marginLeft: spacing.xs,
  },
  summaryValue: {
    fontWeight: "700",
    color: colors.text,
  },
  reached: {
    marginTop: spacing.lg,
  },
  hint: {
    fontSize: font.caption,
    color: colors.textSubtle,
    textAlign: "center",
    marginTop: spacing.lg,
  },
  emptyTitle: {
    fontSize: font.heading,
    fontWeight: "700",
    color: colors.text,
    marginBottom: spacing.sm,
  },
  emptyText: {
    fontSize: font.label,
    lineHeight: 20,
    color: colors.textMuted,
    marginBottom: spacing.lg,
  },
}))
