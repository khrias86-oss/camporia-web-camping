import { createContext, useContext, type RefObject } from 'react'
import type { CampEngine } from './CampEngine'

/** Lets any part of the interface ask the running engine for something, without passing a dozen callbacks down. */
export const EngineContext = createContext<RefObject<CampEngine | null>>({ current: null })

export const useEngine = (): RefObject<CampEngine | null> => useContext(EngineContext)
