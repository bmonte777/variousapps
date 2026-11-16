// Today's Plan v7 meal day on the clock Shifts (ShiftClock) gives: the day's kind and the five
// slots at Shifts' own meal times (plan.ts › mealDayFrom, pure, the same the tests run), fed with
// the Shifts store's plans.

import { daySummary } from '../../../lib/clock.svelte';
import { mealDayFrom, type MealDay } from './plan';

export type { MealDay };

export function mealDay(date: string): MealDay {
  return mealDayFrom(date, daySummary);
}
