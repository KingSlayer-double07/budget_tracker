// Progress of a savings goal towards its target, for display

export interface GoalStatus {
  // Share of the target saved, from 0 to 1
  progress: number
  // Amount still to save; 0 once reached
  remaining: number
  reached: boolean
  // The target date has passed without reaching the target
  overdue: boolean
  // Months left to save in, counting the current one; null without a date
  monthsLeft: number | null
  // What to save each month to reach the target by its date; null when
  // there's no date, it has passed, or the goal is reached
  monthlyNeeded: number | null
}

// Whole months from `from` to `to` (both YYYY-MM-DD), not counting a final
// part month: 30 Dec to 30 Jun is 6, 30 Dec to 29 Jun is 5
const monthsBetween = (from: string, to: string) => {
  const [fromYear, fromMonth, fromDay] = from.split("-").map(Number)
  const [toYear, toMonth, toDay] = to.split("-").map(Number)
  return (
    (toYear - fromYear) * 12 +
    (toMonth - fromMonth) -
    (toDay < fromDay ? 1 : 0)
  )
}

// `today` is YYYY-MM-DD in local time
export const getGoalStatus = (
  saved: number,
  target: number,
  targetDate: string | null,
  today: string
): GoalStatus => {
  const remaining = Math.max(target - saved, 0)
  const reached = target > 0 && remaining === 0
  const progress = target > 0 ? Math.min(Math.max(saved / target, 0), 1) : 0

  if (!targetDate) {
    return {
      progress,
      remaining,
      reached,
      overdue: false,
      monthsLeft: null,
      monthlyNeeded: null,
    }
  }

  const overdue = !reached && targetDate < today
  // A date later this month still leaves this month to save in
  const monthsLeft = targetDate < today ? 0 : Math.max(monthsBetween(today, targetDate), 1)
  return {
    progress,
    remaining,
    reached,
    overdue,
    monthsLeft,
    monthlyNeeded: reached || overdue ? null : remaining / monthsLeft,
  }
}
