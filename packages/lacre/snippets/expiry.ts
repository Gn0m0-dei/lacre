import type { Lacre } from '@gn0m0-dei/lacre'

export const expiry = async (lacre: Lacre) => {
  // #region expiry
  const token = await lacre.seal({ invoice: 1042 }, { expiresIn: 7 * 24 * 60 * 60 })

  const { value, expiresAt } = await lacre.open(token)
  // #endregion
  return { value, expiresAt }
}
