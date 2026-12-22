// #region errors
import { ExpiredError, LacreError } from '@gn0m0-dei/lacre'
// #endregion
import type { Lacre } from '@gn0m0-dei/lacre'

export const errors = (lacre: Lacre) => {
  // #region errors
  const openFilters = async (token: string) => {
    try {
      const { value } = await lacre.open(token)
      return Response.json(value)
    } catch (error) {
      if (error instanceof ExpiredError) {
        return new Response('This link has expired', { status: 410 })
      }
      if (error instanceof LacreError) {
        return new Response('Not found', { status: 404 })
      }
      throw error
    }
  }
  // #endregion
  return openFilters
}
