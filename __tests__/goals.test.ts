import { getGoalStatus } from "../services/goals"

const TODAY = "2026-12-30"

describe("getGoalStatus", () => {
  it("shows progress and what's left for a goal without a date", () => {
    expect(getGoalStatus(25000, 100000, null, TODAY)).toEqual({
      progress: 0.25,
      remaining: 75000,
      reached: false,
      overdue: false,
      monthsLeft: null,
      monthlyNeeded: null,
    })
  })

  it("works out what to save each month to reach the target by its date", () => {
    const status = getGoalStatus(40000, 100000, "2027-06-30", TODAY)
    expect(status.monthsLeft).toBe(6)
    expect(status.monthlyNeeded).toBe(10000)
  })

  it("doesn't count a final part month", () => {
    expect(getGoalStatus(0, 50000, "2027-06-29", TODAY).monthsLeft).toBe(5)
  })

  it("asks for the whole remainder when the date is this month", () => {
    const status = getGoalStatus(10000, 30000, "2026-12-31", TODAY)
    expect(status.monthsLeft).toBe(1)
    expect(status.monthlyNeeded).toBe(20000)
  })

  it("is overdue once the date passes without reaching the target", () => {
    const status = getGoalStatus(10000, 30000, "2026-12-01", TODAY)
    expect(status.overdue).toBe(true)
    expect(status.monthsLeft).toBe(0)
    expect(status.monthlyNeeded).toBeNull()
  })

  it("is reached at or above the target, capping progress at 100%", () => {
    const status = getGoalStatus(120000, 100000, "2026-12-01", TODAY)
    expect(status).toMatchObject({
      progress: 1,
      remaining: 0,
      reached: true,
      overdue: false,
      monthlyNeeded: null,
    })
  })

  it("keeps progress at zero when withdrawals leave nothing saved", () => {
    expect(getGoalStatus(0, 100000, null, TODAY).progress).toBe(0)
  })
})
