// #region errors
import { decode, idSet, LacreError, Mode } from '@gn0m0-dei/lacre'
// #endregion
import type { Keyring } from '@gn0m0-dei/lacre'

export const errors = (keys: Keyring) => {
  // #region errors
  const openFavorites = async (token: string) => {
    try {
      const { value } = await decode(token, {
        codecs: { favorites: idSet },
        mode: Mode.Seal,
        keys,
        purpose: 'favorites',
      })
      return Response.json(value)
    } catch (error) {
      if (error instanceof LacreError) {
        return new Response('Not found', { status: 404 })
      }
      throw error
    }
  }
  // #endregion
  return openFavorites
}
