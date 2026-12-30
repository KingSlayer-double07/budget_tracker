import React, { useEffect, useState } from "react"
import { Alert, FlatList, Pressable, Text, View } from "react-native"
import { Stack, useLocalSearchParams, useRouter } from "expo-router"
import { Ionicons } from "@expo/vector-icons"
import { useBudget } from "../context/BudgetContext"
import { GoalActivity, getGoalActivity } from "../services/database"
import GoalCard from "../components/GoalCard"
import ContributionModal from "../components/ContributionModal"
import TransactionRow from "../components/TransactionRow"
import {
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  SectionTitle,
} from "../components/ui"
import { makeStyles, useTheme } from "../theme"

// One savings goal: its progress, the money that went into it, and changes
export default function GoalScreen() {
  const params = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const {
    goals,
    isLoading,
    error,
    refreshData,
    addToGoal,
    removeGoal,
    removeGoalContribution,
  } = useBudget()
  const [activity, setActivity] = useState<GoalActivity[]>([])
  const [contributing, setContributing] = useState<"add" | "withdraw" | null>(
    null
  )
  const styles = useStyles()
  const { colors } = useTheme()
  const goal = goals.find((item) => item.id === Number(params.id))

  // Reload the history after every data change (the goals list is refreshed
  // each time), which covers linked expenses added or edited elsewhere
  useEffect(() => {
    if (goal) getGoalActivity(goal.id).then(setActivity)
  }, [goal?.id, goals])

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

  if (!goal) {
    return <EmptyState message="This goal no longer exists." />
  }

  const handleContribution = async (amount: number, date: string, note: string) => {
    const signed = contributing === "withdraw" ? -amount : amount
    const success = await addToGoal(goal.id, signed, date, note)
    if (success) setContributing(null)
  }

  const handleDeleteContribution = (entry: GoalActivity) => {
    Alert.alert(
      entry.amount < 0 ? "Delete Withdrawal" : "Delete Contribution",
      "Remove this from the goal?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => removeGoalContribution(entry.id),
        },
      ]
    )
  }

  const handleDeleteGoal = () => {
    Alert.alert(
      "Delete Goal",
      `Delete "${goal.name}"? Money added to it by hand is removed. Linked expenses stay in your expenses but no longer count towards a goal.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            if (await removeGoal(goal.id)) router.back()
          },
        },
      ]
    )
  }

  const editButton = () => (
    <Pressable
      onPress={() =>
        router.push({
          pathname: "/goalFormScreen",
          params: { id: String(goal.id) },
        })
      }
      accessibilityRole="button"
      accessibilityLabel="Edit goal"
      hitSlop={10}
      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
      <Ionicons
        name="create-outline"
        size={24}
        color={colors.headerText}
      />
    </Pressable>
  )

  const header = (
    <View>
      <GoalCard goal={goal} />
      <View style={styles.actions}>
        <Button
          title="Add Money"
          onPress={() => setContributing("add")}
          style={styles.action}
        />
        <Button
          title="Withdraw"
          variant="secondary"
          onPress={() => setContributing("withdraw")}
          disabled={goal.saved <= 0}
          style={styles.action}
        />
      </View>
      <SectionTitle title="History" />
      {activity.length > 0 && (
        <Text style={styles.hint}>
          Swipe left to delete money added by hand. Linked expenses are
          changed on the Expenses tab.
        </Text>
      )}
    </View>
  )

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: goal.name, headerRight: editButton }} />
      <FlatList
        data={activity}
        keyExtractor={(entry) => `${entry.kind}-${entry.id}`}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <EmptyState message="Nothing saved yet. Add money, or link a Savings & Investments expense to this goal." />
        }
        ListFooterComponent={
          <Pressable
            onPress={handleDeleteGoal}
            hitSlop={8}
            style={styles.deleteGoal}>
            <Text style={styles.deleteGoalText}>Delete goal</Text>
          </Pressable>
        }
        contentContainerStyle={styles.content}
        renderItem={({ item }) =>
          item.kind === "expense" ? (
            <TransactionRow
              title={item.label ?? "Expense"}
              amount={item.amount}
              kind="income"
              date={item.date}
              tag={{ label: "From expenses" }}
            />
          ) : (
            <TransactionRow
              title={item.label ?? (item.amount < 0 ? "Withdrawal" : "Added")}
              amount={Math.abs(item.amount)}
              kind={item.amount < 0 ? "expense" : "income"}
              date={item.date}
              tag={{
                label: item.amount < 0 ? "Withdrawn" : "Added by hand",
                muted: true,
              }}
              onDelete={() => handleDeleteContribution(item)}
            />
          )
        }
      />

      <ContributionModal
        visible={contributing !== null}
        mode={contributing ?? "add"}
        goalName={goal.name}
        onSave={handleContribution}
        onCancel={() => setContributing(null)}
      />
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
    paddingBottom: spacing.xl * 2,
  },
  actions: {
    flexDirection: "row",
    gap: spacing.md,
    marginBottom: spacing.xl,
  },
  action: {
    flex: 1,
  },
  hint: {
    fontSize: font.caption,
    color: colors.textSubtle,
    marginTop: -spacing.sm,
    marginBottom: spacing.md,
  },
  deleteGoal: {
    alignSelf: "center",
    marginTop: spacing.xl,
  },
  deleteGoalText: {
    fontSize: font.label,
    fontWeight: "600",
    color: colors.danger,
  },
}))
