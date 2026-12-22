import type { Lacre } from '@gn0m0-dei/lacre'

export const purpose = async (lacre: Lacre) => {
  // #region purpose
  const token = await lacre.seal({ invoice: 1042 }, { purpose: 'invoice' })

  const { value } = await lacre.open(token, { purpose: 'invoice' })
  // #endregion
  return { token, value }
}
