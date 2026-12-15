export const DEPTS = ['Zöldség', 'Gyümölcs', 'Pékáru', 'Hús', 'Tejtermék', 'Italok', 'Fűszer', 'Egyéb', 'Háztartás'] as const
export type Dept = typeof DEPTS[number]
