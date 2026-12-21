import { createContext, useContext } from 'react'

export const CascadeContext = createContext(null)

export function useCascade() {
  const ctx = useContext(CascadeContext)
  if (!ctx) {
    throw new Error('useCascade must be used within CascadeProvider')
  }
  return ctx
}
