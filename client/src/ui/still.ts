import { createContext, useContext } from 'react';
import { useReducedMotion } from 'motion/react';

/** Set around small pictures that should hold a pose instead of moving. */
export const Still = createContext(false);
/** True when a picture should hold its most telling pose: it's a thumbnail, or the visitor prefers less motion. */
export const useStill = (): boolean => {
  const still = useContext(Still);
  return useReducedMotion() || still;
};
