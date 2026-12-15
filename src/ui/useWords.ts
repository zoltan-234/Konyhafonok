import { useLiveQuery } from 'dexie-react-hooks'
import type { AppDb } from '../data/db'
import { addWord, listWords } from '../data/words'

/** A szókincs nevei és a megjegyzés, a NameField-hez. */
export function useWords(db: AppDb): { words: string[] | undefined; onLearn(name: string): void } {
  const words = useLiveQuery(async () => (await listWords(db)).map((w) => w.name), [db])
  return { words, onLearn: (name) => void addWord(db, name) }
}
