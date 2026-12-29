import React, { createContext, useContext } from 'react';
import { useI18n } from 'fumadocs-ui/contexts/i18n';

interface RecipeContextValue {
  locale?: string;
  renders: Record<string, string>;
}

const RecipeContext = createContext<RecipeContextValue>({
  locale: undefined,
  renders: {},
});

export function RecipeLocaleProvider({
  locale,
  renders = {},
  children,
}: {
  locale?: string;
  renders?: Record<string, string>;
  children: React.ReactNode;
}) {
  return (
    <RecipeContext.Provider value={{ locale, renders }}>
      {children}
    </RecipeContext.Provider>
  );
}

export function useRecipeLocale(override?: string): string | undefined {
  const { locale: local } = useContext(RecipeContext);
  const { locale: fumadocsLocale } = useI18n();
  return override ?? local ?? fumadocsLocale;
}

export function useRecipeRenders(): Record<string, string> {
  return useContext(RecipeContext).renders;
}