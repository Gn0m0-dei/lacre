// #region quick-start
import { createLacre } from '@gn0m0-dei/lacre'
// #endregion

export const quickStart = async () => {
  // #region quick-start
  const lacre = createLacre({ passphrase: process.env.LACRE_PASSPHRASE })

  const token = await lacre.seal({
    status: ['active', 'pending'],
    minPrice: 20,
    search: 'lamp',
    page: 3,
  })

  const { value } = await lacre.open(token)
  // #endregion
  return value
}
