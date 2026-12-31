import { fitPriceItems, type Fit, type FitPriceItem } from "@eveshipfit/fitting";
import type { Pricer, PriceSnapshot } from "@eveshipfit/pricing";
import type { Sde } from "@eveshipfit/sde-loader";
import { useContext, useEffect, useSyncExternalStore } from "react";

import { PricerContext } from "../context.js";
import { useShownSnapshot, useSnapshot } from "./fit.js";
import { useEngine } from "./sde.js";

export interface FitPriceValue {
  /** In ISK; undefined without a pricer, or until its bulk prices are in. */
  readonly value: number | undefined;
  /** How a preview would change the price, if it would; cheaper is better. */
  readonly change: "better" | "worse" | undefined;
  /** What `value` adds up; undefined like `value`. */
  readonly items: readonly FitPriceItem[] | undefined;
}

/** The shown fit's estimated price, from the provider's `pricer`. */
export function useFitPrice(): FitPriceValue {
  const engine = useEngine();
  const shown = useShownSnapshot();
  const current = useSnapshot();
  const pricer = useContext(PricerContext);
  const snapshot = usePriceSnapshot(pricer);
  const ready = snapshot?.ready ?? false;

  const priced = ready && snapshot !== undefined ? priceFits(engine.sde, shown.fit, current.fit, snapshot) : undefined;
  const unsettled = priced?.unsettled.join(",") ?? "";

  useEffect(() => {
    if (pricer === undefined) return;
    if (!ready) pricer.request();
    else if (unsettled !== "") pricer.request(unsettled.split(",").map(Number));
  }, [pricer, ready, unsettled]);

  if (priced === undefined) return { value: undefined, change: undefined, items: undefined };
  const { value, before, guessed, items } = priced;
  if (guessed || before === value) return { value, change: undefined, items };
  return { value, change: value < before ? "better" : "worse", items };
}

/** A type's estimated price in ISK, priced like the fit; undefined until known. */
export function useTypePrice(typeId: number): number | undefined {
  const pricer = useContext(PricerContext);
  const snapshot = usePriceSnapshot(pricer);
  const ready = snapshot?.ready ?? false;
  const settled = snapshot?.has(typeId) ?? false;

  useEffect(() => {
    if (pricer === undefined) return;
    if (!ready) pricer.request();
    else if (!settled) pricer.request([typeId]);
  }, [pricer, ready, settled, typeId]);

  return snapshot?.price(typeId);
}

/** Prices both fits; `unsettled` is what they have that the pricer has not answered for yet. */
function priceFits(sde: Sde, shown: Fit, current: Fit, snapshot: PriceSnapshot) {
  const unsettled = new Set<number>();
  const priceOf = (typeId: number) => {
    if (!snapshot.has(typeId)) unsettled.add(typeId);
    return snapshot.price(typeId);
  };
  const currentItems = fitPriceItems(sde, current, priceOf);
  const known = unsettled.size;
  const items = shown === current ? currentItems : fitPriceItems(sde, shown, priceOf);
  const guessed = unsettled.size > known;
  const value = totalPrice(items);
  const before = totalPrice(currentItems);
  return { value, before, guessed, items, unsettled: [...unsettled].toSorted((a, b) => a - b) };
}

function totalPrice(items: readonly FitPriceItem[]): number {
  return items.reduce((total, item) => total + (item.price ?? 0) * item.quantity, 0);
}

function usePriceSnapshot(pricer: Pricer | undefined): PriceSnapshot | undefined {
  return useSyncExternalStore(
    pricer?.subscribe ?? noSubscribe,
    pricer?.getSnapshot ?? noSnapshot,
    pricer?.getSnapshot ?? noSnapshot,
  );
}

const noSubscribe = () => () => {};
const noSnapshot = () => undefined;
