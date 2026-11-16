// The ingredient table for the device (data/foods.json, written by scripts/recipes/build.ts from
// the committed USDA / Open Food Facts snapshot): loaded the first time Discover or the Add recipe
// form needs it, as its own small file, then kept.
import { tableOf, type FoodsFile, type Table } from './foodtable';

let p: Promise<Table> | null = null;
export function loadTable(): Promise<Table> {
  return (p ??= import('../data/foods.json').then((m) => tableOf((m.default as unknown as FoodsFile).foods)));
}
