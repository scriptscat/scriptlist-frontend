'use client';

import React, { createContext, useContext, useMemo } from 'react';
import type { GlobalConfig } from '@/lib/api/services/system';

const GlobalConfigContext = createContext<GlobalConfig | undefined>(undefined);

export function GlobalConfigProvider({
  children,
  config,
}: {
  children: React.ReactNode;
  config: GlobalConfig;
}) {
  const value = useMemo(() => config, [config]);

  return (
    <GlobalConfigContext.Provider value={value}>
      {children}
    </GlobalConfigContext.Provider>
  );
}

/**
 * Same read as `useGlobalConfig`, but returns `undefined` outside a provider
 * instead of throwing.
 *
 * Only for render paths that have a defined fail-safe behaviour without the
 * config — today that is the Markdown external-link rewrite, whose fallback is
 * design decision 10 (switch on, empty whitelist, so every external link gets
 * the warning page rather than slipping through). It also lets a component
 * unit test render such a component without wrapping the root provider.
 */
export function useGlobalConfigOptional(): GlobalConfig | undefined {
  return useContext(GlobalConfigContext);
}

export function useGlobalConfig(): GlobalConfig {
  const context = useContext(GlobalConfigContext);
  if (context === undefined) {
    throw new Error(
      'useGlobalConfig must be used within a GlobalConfigProvider',
    );
  }
  return context;
}
