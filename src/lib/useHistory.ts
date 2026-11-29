import { useCallback, useReducer } from 'react'

interface State<T> {
  past: T[]
  present: T
  future: T[]
}

type Action<T> =
  | { type: 'commit'; update: (current: T) => T }
  | { type: 'reset'; value: T }
  | { type: 'undo' }
  | { type: 'redo' }

const LIMIT = 200

function reducer<T>(state: State<T>, action: Action<T>): State<T> {
  switch (action.type) {
    case 'commit': {
      const next = action.update(state.present)
      if (next === state.present) return state
      return { past: [...state.past, state.present].slice(-LIMIT), present: next, future: [] }
    }
    case 'reset':
      return { past: [], present: action.value, future: [] }
    case 'undo': {
      if (!state.past.length) return state
      return {
        past: state.past.slice(0, -1),
        present: state.past[state.past.length - 1],
        future: [state.present, ...state.future],
      }
    }
    case 'redo': {
      if (!state.future.length) return state
      return {
        past: [...state.past, state.present],
        present: state.future[0],
        future: state.future.slice(1),
      }
    }
  }
}

/** State with undo/redo. `commit` takes an updater so edits never use stale state. */
export function useHistory<T>(initial: T) {
  const [state, dispatch] = useReducer(reducer<T>, { past: [], present: initial, future: [] })
  return {
    value: state.present,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    commit: useCallback((update: (current: T) => T) => dispatch({ type: 'commit', update }), []),
    reset: useCallback((value: T) => dispatch({ type: 'reset', value }), []),
    undo: useCallback(() => dispatch({ type: 'undo' }), []),
    redo: useCallback(() => dispatch({ type: 'redo' }), []),
  }
}
