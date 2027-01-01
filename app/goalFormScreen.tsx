import React, { useState } from "react"
import { Alert, ScrollView } from "react-native"
import { Stack, useLocalSearchParams, useRouter } from "expo-router"
import { useBudget } from "../context/BudgetContext"
import { Button, Card, ErrorState, Field, LoadingState } from "../components/ui"
import DateField from "../components/DateField"
import { makeStyles } from "../theme"

// Creates a goal, or edits the one given by the `id` param
export default function GoalFormScreen() {
  const params = useLocalSearchParams<{ id?: string }>()
  const router = useRouter()
  const { goals, isLoading, error, refreshData, addNewGoal, editGoal, addToGoal } =
    useBudget()
  const styles = useStyles()
  const existing = params.id
    ? goals.find((goal) => goal.id === Number(params.id))
    : undefined

  const [name, setName] = useState(existing?.name ?? "")
  const [target, setTarget] = useState(
    existing ? String(existing.target_amount) : ""
  )
  // YYYY-MM-DD, or null for no target date
  const [targetDate, setTargetDate] = useState<string | null>(
    existing?.target_date ?? null
  )
  const [alreadySaved, setAlreadySaved] = useState("")
  const [saving, setSaving] = useState(false)

  const handleSave = async () => {
    const targetAmount = parseFloat(target)
    if (!name.trim()) {
      Alert.alert("Error", "Please give the goal a name.")
      return
    }
    if (isNaN(targetAmount) || targetAmount <= 0) {
      Alert.alert("Error", "Please enter a valid target amount.")
      return
    }
    const startingAmount = alreadySaved.trim() ? parseFloat(alreadySaved) : 0
    if (isNaN(startingAmount) || startingAmount < 0) {
      Alert.alert("Error", "Please enter a valid amount already saved.")
      return
    }

    setSaving(true)
    try {
      if (existing) {
        const success = await editGoal(existing.id, name, targetAmount, targetDate)
        if (success) router.back()
        return
      }
      const id = await addNewGoal(name, targetAmount, targetDate)
      if (id === null) return
      if (startingAmount > 0) {
        await addToGoal(id, startingAmount, undefined, "Already saved")
      }
      // Back to the goals list, where the new goal now appears
      router.back()
    } finally {
      setSaving(false)
    }
  }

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

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled">
      <Stack.Screen
        options={{ title: existing ? "Edit Goal" : "New Savings Goal" }}
      />
      <Card>
        <Field
          label="What are you saving for?"
          value={name}
          onChangeText={setName}
          placeholder="e.g. Emergency fund"
          maxLength={60}
        />
        <Field
          label="Target amount (₦)"
          value={target}
          onChangeText={setTarget}
          placeholder="0"
          keyboardType="numeric"
        />
        <DateField
          label="Target date (optional)"
          value={targetDate}
          onChange={setTargetDate}
          minimumDate={new Date()}
          optional
          placeholder="No target date"
          hint="Shows how much to save each month to get there in time"
        />
        {!existing && (
          <Field
            label="Already saved (₦, optional)"
            value={alreadySaved}
            onChangeText={setAlreadySaved}
            placeholder="0"
            keyboardType="numeric"
            hint="Money you've already put aside for this goal"
          />
        )}
        <Button
          title={existing ? "Save Changes" : "Create Goal"}
          onPress={handleSave}
          disabled={saving}
        />
      </Card>
    </ScrollView>
  )
}

const useStyles = makeStyles(({ colors, spacing }) => ({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
  },
}))
