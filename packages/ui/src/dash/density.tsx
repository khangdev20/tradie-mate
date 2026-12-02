"use client";

// Shell density (ADR-0033): "os" = compact control-panel shell from the
// Site* boards; "comfortable" = builder/customer screens and web sign-in.
import { createContext, useContext, type ReactNode } from "react";

export type DashDensity = "comfortable" | "os";

const DashDensityContext = createContext<DashDensity>("comfortable");

export function DashDensityProvider({ value, children }: { value: DashDensity; children: ReactNode }) {
  return <DashDensityContext.Provider value={value}>{children}</DashDensityContext.Provider>;
}

export function useDashDensity(): DashDensity {
  return useContext(DashDensityContext);
}