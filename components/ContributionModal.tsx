import React, { useEffect, useState } from "react"
import { Alert, Modal, ScrollView, Text, View } from "react-native"
import { toLocalDateString } from "../services/database"
import DateField from "./DateField"
import { Button, Field } from "./ui"
import { useModalStyles } from "./ConfirmationModal"
import { makeStyles } from "../theme"

interface ContributionModalProps {
  visible: boolean
  mode: "add" | "withdraw"
  goalName: string
  // `amount` is always positive; `date` is YYYY-MM-DD
  onSave: (amount: number, date: string, note: string) => void
  onCancel: () => void
}

// Add money to a savings goal by hand, or take some out
export default function ContributionModal({
  visible,
  mode,
  goalName,
  onSave,
  onCancel,
}: ContributionModalProps) {
  const [amount, setAmount] = useState("")
  const [date, setDate] = useState(toLocalDateString(new Date()))
  const [note, setNote] = useState("")
  const modalStyles = useModalStyles()
  const styles = useStyles()

  // The modal stays mounted, so reset the form each time it opens
  useEffect(() => {
    if (visible) {
      setAmount("")
      setDate(toLocalDateString(new Date()))
      setNote("")
    }
  }, [visible])

  const handleSave = () => {
    const numAmount = parseFloat(amount)
    if (isNaN(numAmount) || numAmount <= 0) {
      Alert.alert("Error", "Please enter a valid amount")
      return
    }
    onSave(numAmount, date, note)
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}>
      <View style={modalStyles.overlay}>
        <View style={[modalStyles.content, styles.content]}>
          <Text style={modalStyles.title}>
            {mode === "add" ? "Add Money" : "Withdraw"}
          </Text>
          <ScrollView
            style={styles.scroll}
            keyboardShouldPersistTaps="handled">
            <Text style={styles.note}>
              {mode === "add"
                ? `Money you've put aside for "${goalName}" outside the app. To count money you spend on saving, add it as a Savings & Investments expense and choose this goal.`
                : `Money taken out of "${goalName}". This only changes the goal, not your income or expenses.`}
            </Text>
            <Field
              label="Amount (₦)"
              value={amount}
              onChangeText={setAmount}
              keyboardType="numeric"
              placeholder="0"
              autoFocus
            />
            <DateField
              label="Date"
              value={date}
              onChange={(value) => value && setDate(value)}
              maximumDate={new Date()}
            />
            <Field
              label="Note (optional)"
              value={note}
              onChangeText={setNote}
              placeholder={mode === "add" ? "e.g. Opening balance" : "e.g. Car repair"}
              maxLength={100}
            />
          </ScrollView>
          <View style={[modalStyles.buttons, styles.buttons]}>
            <Button
              title="Cancel"
              variant="ghost"
              onPress={onCancel}
            />
            <Button
              title={mode === "add" ? "Add" : "Withdraw"}
              onPress={handleSave}
            />
          </View>
        </View>
      </View>
    </Modal>
  )
}

const useStyles = makeStyles(({ colors, spacing, font }) => ({
  content: {
    maxHeight: "85%",
  },
  scroll: {
    flexGrow: 0,
  },
  note: {
    fontSize: font.caption + 1,
    lineHeight: 18,
    color: colors.textMuted,
    marginBottom: spacing.md,
  },
  buttons: {
    marginTop: spacing.lg,
  },
}))
