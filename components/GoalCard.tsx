import React from "react"
import { Pressable, Text, View } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { SavingsGoal, toLocalDateString } from "../services/database"
import { GoalStatus, getGoalStatus } from "../services/goals"
import { formatDate, formatNaira, makeStyles, useTheme } from "../theme"

// One line on how a goal is going, e.g. "₦25,000 a month to reach it by 30 Jun 2027"
export const describeGoal = (goal: SavingsGoal, status: GoalStatus): string => {
  if (status.reached) return "Target reached"
  if (status.overdue && goal.target_date) {
    return `${formatNaira(status.remaining)} to go · target date was ${formatDate(goal.target_date)}`
  }
  if (status.monthlyNeeded !== null && goal.target_date) {
    return `${formatNaira(Math.ceil(status.monthlyNeeded))} a month to reach it by ${formatDate(goal.target_date)}`
  }
  return `${formatNaira(status.remaining)} to go`
}

interface GoalCardProps {
  goal: SavingsGoal
  onPress?: () => void
  // Smaller, without a card border, for lists inside another card
  compact?: boolean
}

// A savings goal's progress towards its target
export default function GoalCard({ goal, onPress, compact }: GoalCardProps) {
  const styles = useStyles()
  const { colors } = useTheme()
  const status = getGoalStatus(
    goal.saved,
    goal.target_amount,
    goal.target_date,
    toLocalDateString(new Date())
  )
  const percent = Math.floor(status.progress * 100)

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      style={({ pressed }) => [
        compact ? styles.compact : styles.card,
        pressed && styles.pressed,
      ]}>
      <View style={styles.header}>
        <Text
          style={styles.name}
          numberOfLines={1}>
          {goal.name}
        </Text>
        {status.reached ? (
          <Ionicons
            name="checkmark-circle"
            size={20}
            color={colors.income}
          />
        ) : (
          <Text style={styles.percent}>{percent}%</Text>
        )}
      </View>
      <Text style={styles.amounts}>
        <Text style={styles.saved}>{formatNaira(goal.saved)}</Text> of{" "}
        {formatNaira(goal.target_amount)}
      </Text>
      <View style={styles.track}>
        <View
          style={[
            styles.bar,
            status.reached && styles.barReached,
            status.overdue && styles.barOverdue,
            { width: `${status.progress * 100}%` },
          ]}
        />
      </View>
      <Text
        style={[
          styles.status,
          status.reached && styles.statusReached,
          status.overdue && styles.statusOverdue,
        ]}>
        {describeGoal(goal, status)}
      </Text>
    </Pressable>
  )
}

const useStyles = makeStyles(({ colors, spacing, radius, font }) => ({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.md,
  },
  compact: {
    paddingVertical: spacing.sm,
  },
  pressed: {
    opacity: 0.85,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  name: {
    flex: 1,
    fontSize: font.body,
    fontWeight: "700",
    color: colors.text,
  },
  percent: {
    fontSize: font.label,
    fontWeight: "600",
    color: colors.textMuted,
    fontVariant: ["tabular-nums"],
  },
  amounts: {
    fontSize: font.label,
    color: colors.textMuted,
    marginTop: 2,
    marginBottom: spacing.sm,
    fontVariant: ["tabular-nums"],
  },
  saved: {
    fontWeight: "700",
    color: colors.text,
  },
  track: {
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    overflow: "hidden",
  },
  bar: {
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  barReached: {
    backgroundColor: colors.income,
  },
  barOverdue: {
    backgroundColor: colors.warning,
  },
  status: {
    fontSize: font.caption + 1,
    color: colors.textMuted,
    marginTop: spacing.sm,
  },
  statusReached: {
    color: colors.income,
    fontWeight: "600",
  },
  statusOverdue: {
    color: colors.warning,
  },
}))
