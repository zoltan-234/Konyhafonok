export const CATEGORIES = ['Főétel', 'Leves', 'Desszert'] as const
export type Category = typeof CATEGORIES[number]
